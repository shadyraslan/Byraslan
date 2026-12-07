-- حذف حسابات التجربة من الـ ERP (عمر ٧ ديسمبر) — حذف ناعم: الحساب يتوقف (مايقدرش يدخل) ويختفي من «المستخدمين والصلاحيات»،
-- وحركاته القديمة (فواتير التجربة وسجل التعديلات) فاضلة زي ما هي عشان الأرقام متبوظش.
alter table profiles add column if not exists deleted_at timestamptz;

update profiles set active = false, deleted_at = now()
 where not is_owner and deleted_at is null and (is_test or name like '%(تجربة)%');

update auth.users u set banned_until = now() + interval '100 years'
 from profiles p where p.id = u.id and p.deleted_at is not null;
