-- 0118 (ملاحظات عمر ١٢ — النقطة ٦، شادي ٢٠ ديسمبر): إخفاء موظفين التجربة الـ١٢ «(تجربة)» وكل بياناتهم من شؤون العاملين والمرتبات.
-- مفيش مسح: profiles.demo = true، وسياسة RLS «restrictive» على جداول شؤون العاملين بتخفي صفوفهم عن الكل.
-- + (شادي) اللي على ساعات مرنة ٨ بقوا ٩ (اليوم ٩ ساعات منهم ساعة راحة)؛ اللي على ٧ زي ما هم.
alter table public.profiles add column if not exists demo boolean not null default false;
update public.profiles set demo = true where name like '%(تجربة)%' and not active;

create or replace function public.not_demo(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_user is null or not exists (select 1 from profiles where id = p_user and demo)
$$;
grant execute on function public.not_demo(uuid) to authenticated, anon;

do $$
declare t text;
begin
  foreach t in array array['advance_installments','appraisals','att_away','attendance','attendance_permits','custody_assets','custody_moves','doc_requests',
    'employee_attendance','employee_pay','employee_places','hour_balance','leave_requests','payroll_adjustments','payslip_disputes','payslips','penalties',
    'presence_checks','settlements','shift_change_requests','shift_plans','staff_docs'] loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'hide_demo_staff') then
      execute format('create policy hide_demo_staff on public.%I as restrictive for all to authenticated using (public.not_demo(user_id))', t);
    end if;
  end loop;
end $$;

update public.employee_attendance a set flex_hours = 9, updated_at = now()
 where a.hours_mode = 'flex' and a.flex_hours = 8
   and exists (select 1 from profiles p where p.id = a.user_id and p.active and not p.is_test and not p.demo);

-- «موافقاتي» ما تعرضش طلبات موظفين التجربة
do $$ declare d text; n int; begin
  d := pg_get_functiondef('my_approvals'::regproc);
  if position('d.demo' in d) = 0 then
    n := length(d);
    d := replace(d, $x$  return (select coalesce(jsonb_agg(x order by (x->>'at')), '[]'::jsonb) from jsonb_array_elements(out) x);$x$,
                    $x$  return (select coalesce(jsonb_agg(x order by (x->>'at')), '[]'::jsonb) from jsonb_array_elements(out) x
                   where not exists (select 1 from profiles d where d.demo and d.name = x->>'who'));$x$);
    if length(d) = n then raise exception 'my_approvals patch failed'; end if;
    execute d;
  end if;
end $$;
