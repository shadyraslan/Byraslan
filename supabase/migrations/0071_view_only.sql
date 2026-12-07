-- «عرض بس» لكل مجموعة صلاحيات (عمر ٧ ديسمبر، شادي: «اعملها لكله»)
-- كل مجموعة (الأصناف، الحسابات، المخزون، …) بقى ليها صلاحية view.<key> «عرض بس»: اللي معاه يفتح صفحات المجموعة ويشوف
-- كل حاجة فيها، بس أي تعديل بيترفض (السيرفر والداتابيز بيفحصوا صلاحية التعديل نفسها زي ما هي).
--  * has_read(p) = has_perm(p) أو معاه «عرض بس» لمجموعة p.
--  * دوال القراءة (STABLE) وسياسات القراءة (SELECT) اللي كانت بتفحص has_perm بقت بتفحص has_read.
--    دوال الكتابة وسياسات الكتابة متلمستش. ومستثنى من القراءة كمان: manages (مين مدير مين)، credit_check و pos_points_check
--    (فحوص قبل البيع)، order_pickup_code (كود استلام الطلب).

insert into permissions(id, grp, label) values
 ('view.items', 'الأصناف', 'عرض بس — يشوف صفحات الأصناف من غير تعديل'),
 ('view.admin', 'الإدارة', 'عرض بس — يشوف صفحات الإدارة من غير تعديل'),
 ('view.setup', 'الإعداد', 'عرض بس — يشوف صفحات الإعداد من غير تعديل'),
 ('view.prod', 'الإنتاج', 'عرض بس — يشوف صفحات الإنتاج من غير تعديل'),
 ('view.sales', 'البيع', 'عرض بس — يشوف صفحات البيع من غير تعديل'),
 ('view.override', 'التجاوز', 'عرض بس — يشوف صفحات التجاوز من غير تعديل'),
 ('view.pricing', 'التسعير', 'عرض بس — يشوف صفحات التسعير والعروض من غير تعديل'),
 ('view.app', 'التطبيق', 'عرض بس — يشوف صفحات التطبيق من غير تعديل'),
 ('view.trips', 'التوزيع', 'عرض بس — يشوف صفحات التوزيع من غير تعديل'),
 ('view.qa', 'الجودة', 'عرض بس — يشوف صفحات الجودة من غير تعديل'),
 ('view.acc', 'الحسابات', 'عرض بس — يشوف صفحات الحسابات من غير تعديل'),
 ('view.partner', 'الشريك', 'عرض بس — يشوف صفحات الشريك من غير تعديل'),
 ('view.orders', 'الطلبات', 'عرض بس — يشوف صفحات الطلبات من غير تعديل'),
 ('view.customers', 'العملاء', 'عرض بس — يشوف صفحات العملاء من غير تعديل'),
 ('view.branches', 'الفروع', 'عرض بس — يشوف صفحات الفروع من غير تعديل'),
 ('view.pos', 'الكاشير', 'عرض بس — يشوف صفحات الكاشير من غير تعديل'),
 ('view.stock', 'المخزون', 'عرض بس — يشوف صفحات المخزون من غير تعديل'),
 ('view.purchase', 'المشتريات', 'عرض بس — يشوف صفحات المشتريات من غير تعديل'),
 ('view.hr', 'الموارد البشرية', 'عرض بس — يشوف صفحات الموارد البشرية من غير تعديل'),
 ('view.cs', 'خدمة العملاء', 'عرض بس — يشوف صفحات خدمة العملاء من غير تعديل')
on conflict (id) do nothing;

-- صلاحية «عرض بس» بتاعة مجموعة الصلاحية p
create or replace function view_perm_of(p text) returns text language sql stable security definer set search_path = public as $$
  select v.id from permissions x join permissions v on v.grp = x.grp and v.id like 'view.%' where x.id = p and x.id not like 'view.%' limit 1
$$;

create or replace function has_read(p text) returns boolean language sql stable security definer set search_path = public as $$
  select public.has_perm(p) or (public.is_staff() and exists (
    select 1 from grants g where g.user_id = auth.uid() and g.perm = public.view_perm_of(p) and (g.until is null or g.until >= current_date)))
$$;

-- دوال القراءة: has_perm( → has_read(
do $$
declare r record; def text;
begin
  for r in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.provolatile = 's' and p.prosrc like '%has_perm(%'
              and p.proname not in ('has_perm', 'has_read', 'view_perm_of', 'manages', 'credit_check', 'pos_points_check', 'order_pickup_code') loop
    def := pg_get_functiondef(r.oid);
    execute replace(def, 'has_perm(', 'has_read(');
  end loop;
end $$;

-- سياسات القراءة: has_perm( → has_read(
do $$
declare r record;
begin
  for r in select tablename, policyname, qual from pg_policies where schemaname = 'public' and cmd = 'SELECT' and qual like '%has_perm(%' loop
    execute format('alter policy %I on public.%I using (%s)', r.policyname, r.tablename, replace(r.qual, 'has_perm(', 'has_read('));
  end loop;
end $$;
