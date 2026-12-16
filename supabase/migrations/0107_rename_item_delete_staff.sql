-- 0107: صلاحيتين جداد (طلب عمر، 16 ديسمبر)
-- ١) تعديل اسم الصنف — كانت مفيش أي شاشة تغيّر الاسم
-- ٢) حذف حسابات الموظفين لغير المالك — ماعدا المالك، ونفسه، وأي حد معاه نفس الصلاحية

insert into permissions (id, grp, label) values
  ('items.rename', 'الأصناف', 'تعديل اسم الصنف'),
  ('users.delete', 'الإعداد', 'حذف حسابات الموظفين (ماعدا المالك ومن معه نفس الصلاحية)')
on conflict (id) do nothing;

create or replace function public.item_rename(p_id bigint, p_name text)
returns text language plpgsql security definer set search_path = public as $$
declare v_old text; v_new text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if not (has_perm('items.rename') or has_perm('items.edit')) then raise exception 'مش معاك صلاحية تعديل اسم الصنف'; end if;
  if v_new = '' then raise exception 'اكتب اسم الصنف'; end if;
  if length(v_new) > 150 then raise exception 'الاسم طويل قوي (أقصى حاجة ١٥٠ حرف)'; end if;
  select name into v_old from items where id = p_id;
  if not found then raise exception 'الصنف مش موجود'; end if;
  if v_old = v_new then return v_new; end if;
  update items set name = v_new where id = p_id;
  return v_new;
end $$;
revoke all on function public.item_rename(bigint, text) from public, anon;
grant execute on function public.item_rename(bigint, text) to authenticated;

-- مين يقدر يحذف مين: المالك أي حد (غير المالك ونفسه)، وصاحب users.delete أي حد مش معاه نفس الصلاحية
create or replace function public.staff_can_remove(p_target uuid)
returns text language plpgsql stable security definer set search_path = public as $$
begin
  if p_target = auth.uid() then return 'مينفعش تحذف حسابك'; end if;
  if exists (select 1 from profiles where id = p_target and is_owner) then return 'مينفعش حذف حساب المالك'; end if;
  if is_owner() then return null; end if;
  if not has_perm('users.delete') then return 'الحذف للمالك أو اللي معاه صلاحية حذف الحسابات'; end if;
  if exists (select 1 from grants g where g.user_id = p_target and g.perm = 'users.delete' and not g.paused and (g.until is null or g.until >= current_date))
    then return 'الحساب ده معاه صلاحية حذف الحسابات — المالك بس اللي يقدر يحذفه'; end if;
  return null;
end $$;
revoke all on function public.staff_can_remove(uuid) from public, anon;
grant execute on function public.staff_can_remove(uuid) to authenticated;

-- حذف ناعم أو استرجاع: الحساب بيتقفل ويختفي، وحركاته القديمة بتفضل (قفل الدخول نفسه بيتعمل من السيرفر)
create or replace function public.staff_remove(p_target uuid, p_restore boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare v_why text := staff_can_remove(p_target);
begin
  if v_why is not null then raise exception '%', v_why; end if;
  update profiles set active = p_restore, deleted_at = case when p_restore then null else now() end
   where id = p_target and is_owner = false;
  insert into audit_log (at, by, tbl, row_id, action, old, new)
  values (now(), auth.uid(), 'profiles', p_target::text, case when p_restore then 'restore' else 'remove' end, null, jsonb_build_object('active', p_restore));
end $$;
revoke all on function public.staff_remove(uuid, boolean) from public, anon;
grant execute on function public.staff_remove(uuid, boolean) to authenticated;
