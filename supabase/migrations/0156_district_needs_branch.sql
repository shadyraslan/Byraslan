-- 0156 (شادي ٢٣ ديسمبر): «التجمع الخامس» اتقفلت (مالهاش فرع)، وأي منطقة شغالة لازم يكون ليها فرع.
update districts set active = false where id = 20 and branch is null;
alter table districts add constraint districts_active_needs_branch check (not active or branch is not null);
