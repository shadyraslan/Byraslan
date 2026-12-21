-- 0124 (شادي ٢١ ديسمبر): ملف الموظف — لما تدوس على اسم موظف (تطبيق المؤسس أو الموقع) يفتح ملفه.
create or replace function public.staff_profile(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t date := (now() at time zone 'Africa/Cairo')::date; m0 date := date_trunc('month', (now() at time zone 'Africa/Cairo')::date)::date;
        money boolean := is_owner() or has_perm('acc.founder') or has_read('hr.view') or has_perm('hr.payroll');
begin
  if not (is_owner() or has_perm('acc.founder') or has_read('hr.view') or manages(p_user) or p_user = auth.uid()) then raise exception 'مش مسموح'; end if;
  return jsonb_build_object(
    'id', p.id, 'name', p.name, 'phone', p.phone, 'job', p.job, 'active', p.active,
    'loc', (select name from locations where id = p.home_loc),
    'manager', (select name from profiles where id = e.manager_id),
    'hire_date', e.hire_date, 'rest_day', e.rest_day, 'shift_start', to_char(e.shift_start, 'HH24:MI'),
    'pay', case when money and e.user_id is not null then jsonb_build_object('type', e.pay_type, 'base', e.base, 'allowances', e.allowances, 'per_order', e.per_order) end,
    'rules', (select jsonb_build_object('hours', a.hours_mode, 'flex', a.flex_hours, 'place', a.place_mode, 'template', (select name from shift_templates where id = a.template_id)) from employee_attendance a where a.user_id = p.id),
    'today', (select coalesce(jsonb_agg(jsonb_build_object('kind', a.kind, 'at', to_char(a.at at time zone 'Africa/Cairo', 'HH12:MI'), 'loc', (select name from locations where id = a.location_id), 'status', a.status) order by a.at), '[]')
              from attendance a where a.user_id = p.id and (a.at at time zone 'Africa/Cairo')::date = t and a.status <> 'rejected'),
    'month', att_summary(p.id, m0, t),
    'days', (select coalesce(jsonb_agg(z order by z.d desc), '[]') from (
        select (a.at at time zone 'Africa/Cairo')::date d,
          to_char(min(a.at) filter (where a.kind = 'in') at time zone 'Africa/Cairo', 'HH12:MI') i,
          to_char(max(a.at) filter (where a.kind = 'out') at time zone 'Africa/Cairo', 'HH12:MI') o
        from attendance a where a.user_id = p.id and a.status <> 'rejected' and (a.at at time zone 'Africa/Cairo')::date > t - 14 group by 1) z),
    'annual_left', annual_left(p.id),
    'custody', custody_balance(p.id),
    'penalties', (select jsonb_build_object('n', count(*), 'month', count(*) filter (where month = m0)) from penalties where user_id = p.id and status not in ('cancelled', 'proposed')),
    'leaves_pending', (select count(*) from leave_requests where user_id = p.id and status = 'pending'),
    'sales_month', (select jsonb_build_object('n', count(*), 'v', coalesce(sum(total), 0)) from sales where cashier = p.id and voided_at is null and (at at time zone 'Africa/Cairo')::date >= m0),
    'projects', (select coalesce(jsonb_agg(jsonb_build_object('id', pr.id, 'name', pr.name, 'role', m.role) order by pr.name), '[]') from project_members m join projects pr on pr.id = m.project_id and pr.status = 'active' where m.user_id = p.id and m.removed_at is null))
  from profiles p left join employee_pay e on e.user_id = p.id where p.id = p_user;
end $$;
revoke all on function public.staff_profile(uuid) from public, anon;
grant execute on function public.staff_profile(uuid) to authenticated;

-- «مين فين دلوقتي» يرجّع id كل واحد عشان يتفتح ملفه
do $$ declare d text; begin
  d := pg_get_functiondef('founder_insights(int)'::regprocedure);
  d := replace(d, $x$jsonb_agg(jsonb_build_object('name', p.name, 'since',$x$, $x$jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'since',$x$);
  if position($x$'id', p.id, 'name', p.name, 'since'$x$ in d) = 0 then raise exception 'patch'; end if;
  execute d;
end $$;

-- الكاشير وأيام الحضور كمان برجعوا id
do $$ declare d text; begin
  d := pg_get_functiondef('founder_insights(int)'::regprocedure);
  d := replace(d, $x$select p.name, count(*) n, sum(s.total) v from sales s join profiles p on p.id = s.cashier
        where s.voided_at is null and (s.at at time zone 'Africa/Cairo')::date >= d0 group by p.name$x$,
     $x$select p.id, p.name, count(*) n, sum(s.total) v from sales s join profiles p on p.id = s.cashier
        where s.voided_at is null and (s.at at time zone 'Africa/Cairo')::date >= d0 group by p.id, p.name$x$);
  d := replace(d, $x$select p.name, count(distinct (a.at at time zone 'Africa/Cairo')::date) days$x$, $x$select p.id, p.name, count(distinct (a.at at time zone 'Africa/Cairo')::date) days$x$);
  d := replace(d, $x$>= d0 group by p.name order by 2 desc limit 15$x$, $x$>= d0 group by p.id, p.name order by 3 desc limit 15$x$);
  execute d;
end $$;
