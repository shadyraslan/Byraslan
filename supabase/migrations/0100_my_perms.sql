-- 0100: صلاحيات الشخص الفعّالة (للتطبيق: كل واحد يشوف الشاشات اللي تخصّه بس). المالك = '*'.
create or replace function public.my_perms() returns text[]
language sql stable security definer set search_path = public as $$
  select case when public.is_owner() then array['*']
    else coalesce((select array_agg(distinct g.perm) from grants g where g.user_id = auth.uid() and not g.paused and (g.until is null or g.until >= current_date)), '{}') end
$$;
revoke execute on function public.my_perms() from anon;
