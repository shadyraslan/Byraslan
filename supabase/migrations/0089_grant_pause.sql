-- ============ 0089 إيقاف الصلاحيات من غير سحبها (شادي ١١ ديسمبر: «اعملي زرار ايقاف صلاحيات او ايقاف موظف») ============
-- grants.paused: الصلاحية بتفضل متسجلة بس مش شغالة لحد ما ترجع. ينفع صلاحية واحدة أو كل صلاحيات الموظف مرة واحدة.
-- has_perm / has_read / perm_limit بيتجاهلوا الموقوف. (إيقاف الموظف نفسه = «وقّف الحساب» الموجود.)

alter table public.grants add column if not exists paused boolean not null default false;

create or replace function public.has_perm(p text) returns boolean language sql stable security definer set search_path = public as $$
  select public.is_staff() and (public.is_owner() or exists (select 1 from grants g where g.user_id = auth.uid() and g.perm = p and not g.paused and (g.until is null or g.until >= current_date)))
$$;
create or replace function public.has_read(p text) returns boolean language sql stable security definer set search_path = public as $$
  select public.has_perm(p) or (public.is_staff() and exists (
    select 1 from grants g where g.user_id = auth.uid() and g.perm = public.view_perm_of(p) and not g.paused and (g.until is null or g.until >= current_date)))
$$;
create or replace function public.perm_limit(p text) returns numeric language sql stable security definer set search_path = public as $$
  select case when public.is_owner() then null
    else (select case when g.perm is null then -1 else g.max_amount end
          from (select 1) x left join grants g on g.user_id = auth.uid() and g.perm = p and not g.paused and (g.until is null or g.until >= current_date)) end
$$;

-- وقّف / رجّع صلاحية واحدة (p_perm) أو كل صلاحيات الموظف (p_perm null)
create or replace function public.grant_pause(p_target uuid, p_perm text, p_pause boolean) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not (is_owner() or has_perm('users.manage')) then raise exception 'محتاج صلاحية إدارة المستخدمين'; end if;
  if p_target = auth.uid() then raise exception 'مينفعش توقّف صلاحياتك'; end if;
  if exists (select 1 from profiles where id = p_target and is_owner) then raise exception 'مينفعش توقّف صلاحيات المالك'; end if;
  update grants set paused = p_pause where user_id = p_target and (p_perm is null or perm = p_perm) and paused <> p_pause;
  get diagnostics n = row_count;
  return n;
end $$;
