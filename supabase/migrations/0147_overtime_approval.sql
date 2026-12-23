-- 0147 (شادي ٢٣ ديسمبر): الوقت الإضافي مش بيتحسب في المرتب غير بعد تأكيد هدير (الموارد البشرية).
-- أي انصراف بعد ٩ ساعات من الحضور بـ ot_min دقيقة أو أكتر → طلب «وقت إضافي» في الموافقات؛ المرتب بياخد الأقل من (المحسوب، المتأكد).
create table if not exists ot_approvals (
  id bigserial primary key,
  user_id uuid not null references profiles(id),
  day date not null,
  out_id bigint references attendance(id),
  minutes_claimed int not null,
  minutes int,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by uuid references profiles(id),
  decided_at timestamptz,
  note text,
  at timestamptz not null default now(),
  unique (user_id, day)
);
alter table ot_approvals enable row level security;

create or replace function attendance_ot_claim()
returns trigger language plpgsql security definer set search_path = public as $$
declare c attendance; due timestamptz; lm int; cfg jsonb := (select value from settings where key = 'hr.payroll'); v_day date;
begin
  if new.kind <> 'out' or new.status = 'rejected' then return new; end if;
  select * into c from attendance a where a.user_id = new.user_id and a.kind = 'in' and a.status <> 'rejected' and a.at < new.at order by a.at desc limit 1;
  if c.id is null then return new; end if;
  due := c.at + make_interval(mins => att_day_minutes());
  lm := floor(extract(epoch from (new.at - due)) / 60);
  if lm < coalesce((cfg->>'ot_min')::int, 30) then return new; end if;
  v_day := (c.at at time zone 'Africa/Cairo')::date;
  insert into ot_approvals (user_id, day, out_id, minutes_claimed) values (new.user_id, v_day, new.id, lm)
    on conflict (user_id, day) do update set out_id = excluded.out_id, minutes_claimed = excluded.minutes_claimed, status = 'pending', minutes = null, decided_by = null, decided_at = null;
  perform staff_note(p.id, 'وقت إضافي محتاج تأكيد', format('%s اشتغل %s ساعة و%s دقيقة بعد الـ ٩ ساعات يوم %s. أكّد أو ارفض من «الموافقات».',
      (select name from profiles where id = new.user_id), lm / 60, lm % 60, to_char(v_day, 'DD/MM')))
    from profiles p where p.active and p.name = 'هدير ابراهيم';
  return new;
end $$;
create or replace trigger attendance_ot_claim after insert on attendance for each row execute function attendance_ot_claim();

create or replace function ot_decide(p_id bigint, p_ok boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare r ot_approvals;
begin
  if not (is_owner() or has_perm('hr.shifts') or has_perm('hr.pay')) then raise exception 'تأكيد الإضافي للموارد البشرية'; end if;
  select * into r from ot_approvals where id = p_id for update;
  if not found then raise exception 'الطلب مش موجود'; end if;
  if exists (select 1 from payroll_runs where month = date_trunc('month', r.day)::date and status = 'approved') then raise exception 'مرتبات الشهر ده اتعتمدت'; end if;
  update ot_approvals set status = case when p_ok then 'approved' else 'rejected' end, minutes = case when p_ok then minutes_claimed else 0 end,
    decided_by = auth.uid(), decided_at = now(), note = nullif(trim(coalesce(p_note, '')), '') where id = p_id;
  perform staff_note(r.user_id, case when p_ok then '✓ الإضافي اتأكد' else '✗ الإضافي اترفض' end,
    format('يوم %s — %s ساعة و%s دقيقة%s', to_char(r.day, 'DD/MM'), r.minutes_claimed / 60, r.minutes_claimed % 60, coalesce(' — ' || nullif(trim(p_note), ''), '')));
end $$;
revoke all on function ot_decide(bigint, boolean, text) from public, anon;
grant execute on function ot_decide(bigint, boolean, text) to authenticated;

do $$ declare d text := pg_get_functiondef('public.approval_decide(text,text,boolean,text,boolean)'::regprocedure);
  o text := $q$    else raise exception 'نوع غير معروف';$q$;
begin
  if position(o in d) = 0 then raise exception 'approval_decide changed'; end if;
  execute replace(d, o, $q$    when 'overtime' then perform ot_decide(p_ref::bigint, p_ok, p_note);
$q$ || o);
end $$;

do $$ declare d text := pg_get_functiondef('public.my_approvals()'::regprocedure);
  o text := $q$  return (select coalesce(jsonb_agg(x order by (x->>'at')), '[]'::jsonb) from jsonb_array_elements(out) x);$q$;
begin
  if position(o in d) = 0 then raise exception 'my_approvals changed'; end if;
  execute replace(d, o, $q$  if has_perm('hr.shifts') or has_perm('hr.pay') then
    out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'overtime', 'ref', r.id::text, 'at', r.at, 'who', p.name,
        'title', 'وقت إضافي: ' || p.name, 'sub', to_char(r.day, 'DD/MM') || ' · ' || (r.minutes_claimed / 60) || ' ساعة و' || (r.minutes_claimed % 60) || ' دقيقة بعد الـ ٩ ساعات') order by r.at)
      from ot_approvals r join profiles p on p.id = r.user_id where r.status = 'pending' and not coalesce(p.demo, false)), '[]'::jsonb);
  end if;

$q$ || o);
end $$;

-- المرتب: الإضافي = الأقل من (المحسوب من الوردية، اللي اتأكد)
do $$ declare d text := pg_get_functiondef('public.payroll_calc(date)'::regprocedure);
  o text := $q$        lm := floor(extract(epoch from (lo - t_end)) / 60);
        if lm >= coalesce((cfg->>'ot_min')::int, 30) then ot_min := ot_min + lm; end if;$q$;
begin
  if position(o in d) = 0 then raise exception 'payroll_calc changed'; end if;
  execute replace(d, o, $q$        lm := floor(extract(epoch from (lo - t_end)) / 60);
        if lm >= coalesce((cfg->>'ot_min')::int, 30) then
          ot_min := ot_min + least(lm, coalesce((select oa.minutes from ot_approvals oa where oa.user_id = e.user_id and oa.day = d and oa.status = 'approved'), 0));
        end if;$q$);
end $$;

-- شهر مرتباته اتعتمدت: مفيش طلب إضافي جديد عليه
do $$ declare d text := pg_get_functiondef('public.attendance_ot_claim()'::regprocedure);
  o text := $q$  v_day := (c.at at time zone 'Africa/Cairo')::date;$q$;
begin
  if position(o in d) = 0 then raise exception 'changed'; end if;
  execute replace(d, o, o || $q$
  if exists (select 1 from payroll_runs where month = date_trunc('month', v_day)::date and status = 'approved') then return new; end if;$q$);
end $$;
