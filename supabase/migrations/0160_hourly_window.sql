-- 0160 (شادي + عمر ٢٣ ديسمبر): اللي شغال بالساعة (الطيارين) بيتحسبله وقت ورديته بس؛ أي وقت قبل بداية الوردية أو بعد آخرها
-- (١٠ دقايق وأكتر) بيروح طلب لهدير في «الموافقات» (ot_approvals.kind = 'hourly') ومايتحسبش غير لما توافق. أقل من ١٠ دقايق بيتحسب عادي.
-- الحضور والانصراف نفسه مابيتعدّلش.
alter table ot_approvals add column if not exists kind text not null default 'ot';

create or replace function public.hourly_window(p_user uuid, p_day date, out s timestamptz, out e timestamptz)
language plpgsql stable security definer set search_path to 'public' as $$
declare pl shift_plans%rowtype; st time; cfg jsonb := (select value from settings where key = 'hr.payroll');
begin
  select * into pl from shift_plans where user_id = p_user and day = p_day;
  st := coalesce(pl.start_at, (select shift_start from employee_pay where user_id = p_user), '09:00');
  s := (p_day + st) at time zone 'Africa/Cairo';
  e := case when pl.end_at is not null then (p_day + pl.end_at + case when pl.end_at <= st then interval '1 day' else interval '0' end) at time zone 'Africa/Cairo'
            else s + make_interval(mins => (coalesce((cfg->>'day_hours')::numeric, 8) * 60 + coalesce((cfg->>'break_min')::numeric, 0))::int) end;
end $$;

-- طلب الموافقة وقت الانصراف
do $$ declare d text := pg_get_functiondef('public.attendance_ot_claim()'::regprocedure);
  o text := $q$  if c.id is null then return new; end if;
  due := c.at + make_interval(mins => att_day_minutes());$q$;
begin
  if position(o in d) = 0 then raise exception 'attendance_ot_claim changed'; end if;
  execute replace(d, o, $q$  if c.id is null then return new; end if;
  if (select pay_type from employee_pay where user_id = new.user_id) = 'hourly' then
    declare w record; fi timestamptz; ext int;
    begin
      v_day := (c.at at time zone 'Africa/Cairo')::date;
      if exists (select 1 from payroll_runs where month = date_trunc('month', v_day)::date and status = 'approved') then return new; end if;
      select min(at) into fi from attendance where user_id = new.user_id and kind = 'in' and status <> 'rejected' and (at at time zone 'Africa/Cairo')::date = v_day;
      select * into w from hourly_window(new.user_id, v_day);
      ext := greatest(0, floor(extract(epoch from (w.s - fi)) / 60))::int + greatest(0, floor(extract(epoch from (new.at - w.e)) / 60))::int;
      ext := least(ext, floor(extract(epoch from (new.at - fi)) / 60)::int);
      if ext < 10 then return new; end if;
      insert into ot_approvals (user_id, day, out_id, minutes_claimed, kind) values (new.user_id, v_day, new.id, ext, 'hourly')
        on conflict (user_id, day) do update set out_id = excluded.out_id, minutes_claimed = excluded.minutes_claimed, kind = 'hourly', status = 'pending', minutes = null, decided_by = null, decided_at = null;
      perform staff_note(p.id, 'ساعات برّه الوردية محتاجة تأكيد', format('%s (بالساعة) سجّل %s ساعة و%s دقيقة برّه ورديته (%s – %s) يوم %s. مش هتتحسب غير لما توافق من «الموافقات».',
          (select name from profiles where id = new.user_id), ext / 60, ext % 60, to_char(w.s at time zone 'Africa/Cairo', 'HH12:MI'), to_char(w.e at time zone 'Africa/Cairo', 'HH12:MI'), to_char(v_day, 'DD/MM')))
        from profiles p where p.active and p.id = coalesce(hr_approver(), p.id) and (hr_approver() is not null or p.name = 'هدير ابراهيم');
      return new;
    end;
  end if;
  due := c.at + make_interval(mins => att_day_minutes());$q$);
end $$;

-- المرتب: ساعات الوردية + الزيادة الصغيرة (< ١٠ دقايق) + اللي هدير وافقت عليه
do $$ declare d text := pg_get_functiondef('public.payroll_calc(date)'::regprocedure);
  o text := $q$      select coalesce(sum(m), 0) into lm from (
        select greatest(floor(extract(epoch from (max(at) filter (where kind = 'out') - min(at) filter (where kind = 'in'))) / 60), 0) m
          from attendance where user_id = e.user_id and status <> 'rejected' and (at at time zone 'Africa/Cairo')::date between greatest(m0, v_start) and upto
          group by (at at time zone 'Africa/Cairo')::date
          having min(at) filter (where kind = 'in') is not null and max(at) filter (where kind = 'out') > min(at) filter (where kind = 'in')) z;$q$;
  n text := $q$      select coalesce(sum(least(q.tot, q.inside + case when q.ext < 10 then q.ext else q.ok end)), 0) into lm from (
        select z.tot, greatest(floor(extract(epoch from (least(z.lo, w.e) - greatest(z.fi, w.s))) / 60), 0) inside,
               greatest(0, floor(extract(epoch from (w.s - z.fi)) / 60)) + greatest(0, floor(extract(epoch from (z.lo - w.e)) / 60)) ext,
               coalesce((select oa.minutes from ot_approvals oa where oa.user_id = e.user_id and oa.day = z.d and oa.status = 'approved' and oa.kind = 'hourly'), 0) ok
        from (select (at at time zone 'Africa/Cairo')::date d, min(at) filter (where kind = 'in') fi, max(at) filter (where kind = 'out') lo,
                     greatest(floor(extract(epoch from (max(at) filter (where kind = 'out') - min(at) filter (where kind = 'in'))) / 60), 0) tot
          from attendance where user_id = e.user_id and status <> 'rejected' and (at at time zone 'Africa/Cairo')::date between greatest(m0, v_start) and upto
          group by (at at time zone 'Africa/Cairo')::date
          having min(at) filter (where kind = 'in') is not null and max(at) filter (where kind = 'out') > min(at) filter (where kind = 'in')) z
        cross join lateral hourly_window(e.user_id, z.d) w) q;$q$;
begin
  if position(o in d) = 0 then raise exception 'payroll_calc changed'; end if;
  execute replace(d, o, n);
end $$;

-- الموافقات: اسم الطلب حسب نوعه
do $$ declare d text := pg_get_functiondef('public.my_approvals()'::regprocedure);
  o text := $q$'title', 'وقت إضافي: ' || p.name, 'sub', to_char(r.day, 'DD/MM') || ' · ' || (r.minutes_claimed / 60) || ' ساعة و' || (r.minutes_claimed % 60) || ' دقيقة بعد الـ ٩ ساعات')$q$;
begin
  if position(o in d) = 0 then raise exception 'my_approvals changed'; end if;
  execute replace(d, o, $q$'title', case when r.kind = 'hourly' then 'ساعات برّه الوردية: ' else 'وقت إضافي: ' end || p.name, 'sub', to_char(r.day, 'DD/MM') || ' · ' || (r.minutes_claimed / 60) || ' ساعة و' || (r.minutes_claimed % 60) || ' دقيقة ' || case when r.kind = 'hourly' then 'برّه ميعاد ورديته (بالساعة)' else 'بعد الـ ٩ ساعات' end)$q$);
end $$;

do $$ declare d text := pg_get_functiondef('public.ot_decide(bigint,boolean,text)'::regprocedure);
begin
  d := replace(d, $q$case when p_ok then '✓ الإضافي اتأكد' else '✗ الإضافي اترفض' end$q$, $q$case when r.kind = 'hourly' then case when p_ok then '✓ الساعات الزيادة اتحسبت' else '✗ الساعات الزيادة ماتحسبتش' end when p_ok then '✓ الإضافي اتأكد' else '✗ الإضافي اترفض' end$q$);
  execute d;
end $$;
