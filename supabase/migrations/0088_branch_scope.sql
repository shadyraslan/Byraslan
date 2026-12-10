-- ============ 0088 الموظف يشوف فرعه بس في صفحات التشغيل (شادي ١٠ ديسمبر) ============
-- القرار: صفحات التشغيل بس — الطلبات، الكاشير، المخزون، الحضور، الشكاوى — على فرعه. التقارير والحسابات حسب صلاحيته.
-- «مقصور على فرعه» = مكان شغله فرع/المصنع (profiles.home_loc)، مش المالك، وماعندوش «كل الفروع» (loc.all).
-- المصنع = المصنع + مخازنه وأقسامه. حاجاته هو (حضوره، ورديته، بيعه) بتفضل ظاهرة له في كل الأحوال.
-- (my_scope() جوه select عشان يتحسب مرة واحدة في الاستعلام مش مع كل صف)
-- التطبيق: سياسة RESTRICTIVE إضافية على جداول التشغيل (فوق صلاحيات القراية الموجودة) — طلبات الفروع للمصنع (branch_requests)
-- والحسابات (gl/expenses/payslips) مش متقيدة.

insert into permissions (id, grp, label) values ('loc.all', 'الإدارة', 'كل الفروع — يشوف بيانات تشغيل كل الفروع مش فرعه بس')
on conflict (id) do nothing;

create or replace function public.my_scope() returns text language sql stable security definer set search_path = public as $$
  select p.home_loc from profiles p
  where p.id = auth.uid() and p.home_loc is not null and coalesce(p.work_place, 'branch') = 'branch'
    and not p.is_owner and not has_perm('loc.all')
$$;

create or replace function public.loc_ok(loc text) returns boolean language sql stable security definer set search_path = public as $$
  select case when my_scope() is null then true
    when loc is null then false
    else loc = my_scope() or exists (select 1 from locations where id = loc and parent = my_scope()) end
$$;

do $$
declare t record;
begin
  for t in select * from (values
      ('online_orders',  '((select my_scope()) is null or location_id = (select my_scope()) or location_id in (select l.id from locations l where l.parent = (select my_scope())))'),
      ('sales',          '((select my_scope()) is null or location_id = (select my_scope()) or location_id in (select l.id from locations l where l.parent = (select my_scope()))) or cashier = auth.uid()'),
      ('sale_returns',   '((select my_scope()) is null or location_id = (select my_scope()) or location_id in (select l.id from locations l where l.parent = (select my_scope()))) or by = auth.uid()'),
      ('shifts',         '((select my_scope()) is null or location_id = (select my_scope()) or location_id in (select l.id from locations l where l.parent = (select my_scope()))) or cashier = auth.uid()'),
      ('stock_moves',    '((select my_scope()) is null or location_id = (select my_scope()) or location_id in (select l.id from locations l where l.parent = (select my_scope())))'),
      ('stock_counts',   '((select my_scope()) is null or location_id = (select my_scope()) or location_id in (select l.id from locations l where l.parent = (select my_scope())))'),
      ('boxes',          '((select my_scope()) is null or location_id = (select my_scope()) or location_id in (select l.id from locations l where l.parent = (select my_scope())))'),
      ('lots',           '((select my_scope()) is null or location_id = (select my_scope()) or location_id in (select l.id from locations l where l.parent = (select my_scope())))'),
      ('transfers',      '((select my_scope()) is null or from_loc = (select my_scope()) or from_loc in (select l.id from locations l where l.parent = (select my_scope()))) or ((select my_scope()) is null or to_loc = (select my_scope()) or to_loc in (select l.id from locations l where l.parent = (select my_scope())))'),
      ('attendance',     '((select my_scope()) is null or location_id = (select my_scope()) or location_id in (select l.id from locations l where l.parent = (select my_scope()))) or user_id = auth.uid()'),
      ('shift_plans',    '((select my_scope()) is null or location_id = (select my_scope()) or location_id in (select l.id from locations l where l.parent = (select my_scope()))) or user_id = auth.uid()'),
      ('app_complaints', '((select my_scope()) is null or location_id = (select my_scope()) or location_id in (select l.id from locations l where l.parent = (select my_scope())))'),
      ('compensations',  '((select my_scope()) is null or location_id = (select my_scope()) or location_id in (select l.id from locations l where l.parent = (select my_scope())))'),
      ('cust_balance',   '((select my_scope()) is null or location_id = (select my_scope()) or location_id in (select l.id from locations l where l.parent = (select my_scope())))'),
      ('cancellations',  '((select my_scope()) is null or location_id = (select my_scope()) or location_id in (select l.id from locations l where l.parent = (select my_scope())))'),
      ('rider_cash',     '((select my_scope()) is null or location_id = (select my_scope()) or location_id in (select l.id from locations l where l.parent = (select my_scope())))')
    ) v(tbl, expr) loop
    execute format('drop policy if exists loc_scope on public.%I', t.tbl);
    execute format('create policy loc_scope on public.%I as restrictive for select to authenticated using (%s)', t.tbl, t.expr);
  end loop;
end $$;
