-- الصنف ممكن يظهر في أكتر من قسم: قسمه الأساسي (items.family_id) + أقسام إضافية هنا (اتطبّق على القاعدة ٤ ديسمبر ٢٠٢٦)
create table if not exists item_extra_families (
  item_id bigint not null references items(id) on delete cascade,
  family_id bigint not null references families(id) on delete cascade,
  primary key (item_id, family_id)
);
alter table item_extra_families enable row level security;
create policy ief_read on item_extra_families for select to authenticated using (true);
create policy ief_write on item_extra_families for all to authenticated using (has_perm('items.edit')) with check (has_perm('items.edit'));
create policy staff_only on item_extra_families as restrictive for all to authenticated using (is_staff()) with check (is_staff());
revoke all on item_extra_families from anon;
-- app_catalog_rows: عمود 'also' = [[القسم, الفرعي], …] للأقسام الإضافية (التعريف الكامل في القاعدة)
