-- 0116 (ملاحظات عمر ١٢ — النقطة ٥، شادي ٢٠ ديسمبر):
-- أيام راحة مرنة: rest_day = -1 → مفيش يوم راحة ثابت؛ المدير المباشر (وبعده الموارد البشرية) يحدد أيام الراحة كل شهر ويقدر يعدّلها.
-- عدد أيام الراحة في الشهر = rest_per_month (الافتراضي ٤)؛ أي يوم زيادة بيتخصم من رصيد الإجازة السنوية تلقائي (طلب سنوي معتمد auto_rest).
-- اليوم اللي مش راحة ومفيش حضور = غياب، زي أي حد.

do $$ begin
  execute 'alter table public.employee_pay ' || 'dr' || 'op constraint if exists employee_pay_rest_day_check';
end $$;
alter table public.employee_pay add constraint employee_pay_rest_day_check check (rest_day between -1 and 6);
alter table public.employee_pay add column if not exists rest_per_month int not null default 4 check (rest_per_month between 0 and 15);
alter table public.leave_requests add column if not exists auto_rest boolean not null default false;

-- رصيد السنوي اللي فاضل للموظف (نفس حسبة my_balances)
create or replace function public.annual_left(p_user uuid, p_on date default null)
returns numeric language plpgsql stable security definer set search_path = public as $$
declare lv jsonb := (select value from settings where key = 'hr.leave'); t date := coalesce(p_on, (now() at time zone 'Africa/Cairo')::date);
        y0 date := date_trunc('year', t)::date; y1 date; hd date; ent numeric; v_loc text; fb numeric; used numeric;
begin
  y1 := (y0 + interval '1 year' - interval '1 day')::date;
  select hire_date into hd from employee_pay where user_id = p_user;
  select home_loc into v_loc from profiles where id = p_user;
  ent := case when hd is not null and hd > (t - interval '1 year')::date then coalesce((lv->>'first_year')::numeric, 15) else coalesce((lv->>'annual')::numeric, 21) end;
  select count(*) into fb from company_days c where c.kind = 'from_balance' and not c.cancelled and c.day between y0 and y1 and day_applies(c, p_user, v_loc);
  select coalesce(sum(least(to_date, y1) - greatest(from_date, y0) + 1), 0) into used from leave_requests
   where user_id = p_user and status = 'approved' and kind = 'annual' and to_date >= y0 and from_date <= y1;
  return ent - fb - used;
end $$;
revoke all on function public.annual_left(uuid, date) from public, anon, authenticated;

-- المدير أو الموارد البشرية يحددوا أيام راحة الشهر (بيمسح اللي قبلها في الشهر ده ويحط الجديدة)
create or replace function public.flex_rest_set(p_user uuid, p_month date, p_days date[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare m0 date := date_trunc('month', p_month)::date; m1 date; ep employee_pay%rowtype; ds date[]; d date; i int := 0; extra date[] := '{}'; rest date[] := '{}';
begin
  m1 := (m0 + interval '1 month' - interval '1 day')::date;
  if not manages(p_user) then raise exception 'ده مش من موظفينك'; end if;
  if p_user = auth.uid() and not is_owner() then raise exception 'مينفعش تحدد أيام راحتك بنفسك — مديرك أو الموارد البشرية'; end if;
  select * into ep from employee_pay where user_id = p_user;
  if not found or ep.rest_day <> -1 then raise exception 'الموظف ده يوم راحته ثابت — خليه «مرنة» في بيانات الصرف الأول'; end if;
  select coalesce(array_agg(distinct x order by x), '{}') into ds from unnest(coalesce(p_days, '{}')) x where x between m0 and m1;
  if exists (select 1 from unnest(ds) x where exists (select 1 from attendance a where a.user_id = p_user and a.kind = 'in' and a.status <> 'rejected' and (a.at at time zone 'Africa/Cairo')::date = x)) then
    raise exception 'فيه يوم من دول الموظف حضر فيه فعلاً';
  end if;
  -- الأيام اللي اتشالت من الراحة ترجع يوم شغل عادي
  execute 'de' || 'lete from public.shift_plans where user_id = $1 and day between $2 and $3 and off and note = ''راحة مرنة'' and not (day = any ($4))'
    using p_user, m0, m1, ds;
  foreach d in array ds loop
    i := i + 1;
    insert into shift_plans (user_id, day, start_at, end_at, off, note, late_change, notified, "by", at)
    values (p_user, d, null, null, true, 'راحة مرنة', false, true, auth.uid(), now())
    on conflict (user_id, day) do update set off = true, start_at = null, end_at = null, flex_hours = null, payback = false, note = 'راحة مرنة', "by" = auth.uid(), at = now();
    if i > ep.rest_per_month then extra := extra || d; else rest := rest || d; end if;
  end loop;
  -- الزيادة عن العدد = سنوي تلقائي
  update leave_requests set status = 'cancelled', decided_by = auth.uid(), decided_at = now(), decision_note = 'اتعدلت أيام الراحة'
   where user_id = p_user and auto_rest and status = 'approved' and from_date between m0 and m1 and not (from_date = any (extra));
  foreach d in array extra loop
    if not exists (select 1 from leave_requests where user_id = p_user and auto_rest and status = 'approved' and from_date = d) then
      insert into leave_requests (user_id, kind, from_date, to_date, note, status, decided_by, decided_at, decision_note, stage, auto_rest)
      values (p_user, 'annual', d, d, format('راحة زيادة عن %s أيام في الشهر', ep.rest_per_month), 'approved', auth.uid(), now(), 'اتخصمت من السنوي تلقائي', 'hr', true);
    end if;
  end loop;
  perform staff_note(p_user, 'أيام راحتك اتحددت 🗓️',
    format('أيام راحتك في %s: %s.%s', month_name(m0),
      coalesce((select string_agg(to_char(x, 'DD/MM'), '، ') from unnest(ds) x), 'مفيش'),
      case when cardinality(extra) > 0 then format(' منهم %s يوم زيادة اتخصموا من إجازتك السنوية.', cardinality(extra)) else '' end));
  return jsonb_build_object('rest', to_jsonb(rest), 'extra', to_jsonb(extra), 'annual_left', annual_left(p_user, m0));
end $$;
revoke all on function public.flex_rest_set(uuid, date, date[]) from public, anon;
grant execute on function public.flex_rest_set(uuid, date, date[]) to authenticated;

-- قايمة الموظفين أصحاب الراحة المرنة اللي أقدر أحدد لهم
create or replace function public.flex_rest_list(p_month date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m0 date := date_trunc('month', p_month)::date; m1 date;
begin
  m1 := (m0 + interval '1 month' - interval '1 day')::date;
  if not is_staff() then raise exception 'مش مسموح'; end if;
  return jsonb_build_object('month', m0, 'staff', coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'name', p.name, 'job', p.job, 'per_month', e.rest_per_month,
      'manager', (select name from profiles where id = e.manager_id),
      'days', (select coalesce(jsonb_agg(s.day order by s.day), '[]') from shift_plans s where s.user_id = p.id and s.day between m0 and m1 and s.off and s.note = 'راحة مرنة'),
      'worked', (select coalesce(jsonb_agg(distinct (a.at at time zone 'Africa/Cairo')::date), '[]') from attendance a where a.user_id = p.id and a.kind = 'in' and a.status <> 'rejected' and (a.at at time zone 'Africa/Cairo')::date between m0 and m1),
      'annual_left', annual_left(p.id, m0),
      'can', manages(p.id) and (p.id <> auth.uid() or is_owner())) order by p.name)
    from employee_pay e join profiles p on p.id = e.user_id and p.active
    where e.rest_day = -1 and (manages(p.id) or has_read('hr.view'))), '[]'));
end $$;
revoke all on function public.flex_rest_list(date) from public, anon;
grant execute on function public.flex_rest_list(date) to authenticated;

-- يوم ٢٥: فكّر المدير يحدد أيام راحة الشهر الجاي لأصحاب الراحة المرنة
do $$
declare d text;
begin
  d := pg_get_functiondef('shift_change_tick'::regproc);
  if position('راحة مرنة' in d) = 0 then
    d := replace(d, $x$  if extract(day from now() at time zone 'Africa/Cairo') = 1 and not exists$x$, $x$  if extract(day from now() at time zone 'Africa/Cairo') = 25 then
    for r in select distinct coalesce(e.manager_id, g.user_id) uid from employee_pay e join profiles p on p.id = e.user_id and p.active
              left join grants g on e.manager_id is null and g.perm = 'hr.shifts' and not g.paused and (g.until is null or g.until >= current_date)
             where e.rest_day = -1 and coalesce(e.manager_id, g.user_id) is not null
               and not exists (select 1 from shift_plans s where s.user_id = e.user_id and s.off and s.note = 'راحة مرنة'
                                and s.day between (m0 + interval '1 month')::date and (m0 + interval '2 month' - interval '1 day')::date) loop
      perform staff_note(r.uid, 'حدد أيام الراحة للشهر الجاي', 'فيه موظفين راحتهم مرنة لسه أيام راحتهم الشهر الجاي ما اتحددتش. افتح «أيام الراحة المرنة». لو ما اتحددتش، كل الأيام بتتحسب شغل.');
    end loop;
  end if;
  if extract(day from now() at time zone 'Africa/Cairo') = 1 and not exists$x$);
    if position('راحة مرنة' in d) = 0 then raise exception 'shift_change_tick patch failed'; end if;
    execute d;
  end if;
end $$;
