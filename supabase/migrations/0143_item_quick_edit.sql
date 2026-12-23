-- 0143 (الجزء ١٣ نقطة ٥، شادي وافق): تعديل اسم الصنف وحذفه من قايمة الأصناف على طول.
-- عمر عصام (settings items.approver) بيعدّل على طول، وأي حد تاني معاه صلاحية items.quick تعديله بيروح طلب لعمر يوافق عليه.
-- الحذف من هنا = قفل الصنف (active=false + deleted_at)، مش مسح.
insert into permissions (id, grp, label) values ('items.quick', 'الأصناف', 'تعديل اسم وحذف الأصناف من القايمة (بموافقة عمر)') on conflict (id) do nothing;
insert into settings (key, value) values ('items.approver', to_jsonb((select id::text from profiles where name = 'عمر عصام' limit 1))) on conflict (key) do nothing;

create table if not exists item_change_requests (
  id bigserial primary key,
  item_id bigint not null references items(id),
  kind text not null check (kind in ('rename', 'delete')),
  new_name text,
  old_name text,
  by uuid references profiles(id),
  at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by uuid references profiles(id),
  decided_at timestamptz,
  note text
);
alter table item_change_requests enable row level security;

create or replace function items_approver() returns uuid language sql stable set search_path = public as $$
  select nullif(value #>> '{}', '')::uuid from settings where key = 'items.approver'
$$;

create or replace function item_apply_change(p_item bigint, p_kind text, p_name text)
returns void language plpgsql security definer set search_path = public as $$
declare v_new text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if p_kind = 'rename' then
    if v_new = '' then raise exception 'اكتب اسم الصنف'; end if;
    if length(v_new) > 150 then raise exception 'الاسم طويل قوي (أقصى حاجة ١٥٠ حرف)'; end if;
    update items set name = v_new where id = p_item;
  else
    update items set active = false, deleted_at = coalesce(deleted_at, now()), deleted_by = coalesce(deleted_by, auth.uid()) where id = p_item;
  end if;
end $$;
revoke all on function item_apply_change(bigint, text, text) from public, anon, authenticated;

create or replace function item_quick(p_item bigint, p_kind text, p_name text default null)
returns text language plpgsql security definer set search_path = public as $$
declare it items; ap uuid := items_approver(); v_id bigint; v_new text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if p_kind not in ('rename', 'delete') then raise exception 'نوع غلط'; end if;
  select * into it from items where id = p_item and deleted_at is null;
  if not found then raise exception 'الصنف مش موجود'; end if;
  if p_kind = 'rename' and v_new = it.name then return 'same'; end if;
  if p_kind = 'rename' and v_new = '' then raise exception 'اكتب اسم الصنف'; end if;
  if auth.uid() = ap then
    perform item_apply_change(p_item, p_kind, v_new);
    return 'done';
  end if;
  if not has_perm('items.quick') then raise exception 'محتاج صلاحية تعديل الأصناف من القايمة'; end if;
  update item_change_requests set status = 'cancelled' where item_id = p_item and "by" = auth.uid() and status = 'pending';
  insert into item_change_requests (item_id, kind, new_name, old_name, "by") values (p_item, p_kind, nullif(v_new, ''), it.name, auth.uid()) returning id into v_id;
  if ap is not null then
    perform staff_note(ap, case when p_kind = 'rename' then 'طلب تعديل اسم صنف' else 'طلب حذف صنف' end,
      coalesce((select name from profiles where id = auth.uid()), '') || ': ' || it.name || case when p_kind = 'rename' then ' ← ' || v_new else ' (حذف)' end || E'\nوافق أو ارفض من «الموافقات».');
  end if;
  return 'requested';
end $$;

create or replace function item_change_decide(p_id bigint, p_ok boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare r item_change_requests;
begin
  if auth.uid() is distinct from items_approver() then raise exception 'الموافقة دي لعمر بس'; end if;
  select * into r from item_change_requests where id = p_id and status = 'pending' for update;
  if not found then raise exception 'الطلب ده اتقفل'; end if;
  if p_ok then perform item_apply_change(r.item_id, r.kind, r.new_name); end if;
  update item_change_requests set status = case when p_ok then 'approved' else 'rejected' end, decided_by = auth.uid(), decided_at = now(), note = nullif(trim(coalesce(p_note, '')), '') where id = p_id;
  if r."by" is not null then
    perform staff_note(r."by", case when p_ok then '✓ اتوافق على تعديل الصنف' else '✗ اترفض تعديل الصنف' end,
      r.old_name || case when r.kind = 'rename' then ' ← ' || r.new_name else ' (حذف)' end || coalesce(E'\n' || nullif(trim(p_note), ''), ''));
  end if;
end $$;
revoke all on function item_quick(bigint, text, text), item_change_decide(bigint, boolean, text) from public, anon;
grant execute on function item_quick(bigint, text, text), item_change_decide(bigint, boolean, text) to authenticated;

do $$ declare d text := pg_get_functiondef('public.approval_decide(text,text,boolean,text,boolean)'::regprocedure);
  o text := $q$    else raise exception 'نوع غير معروف';$q$;
begin
  if position(o in d) = 0 then raise exception 'approval_decide changed'; end if;
  execute replace(d, o, $q$    when 'item_change' then perform item_change_decide(p_ref::bigint, p_ok, p_note);
$q$ || o);
end $$;

do $$ declare d text := pg_get_functiondef('public.my_approvals()'::regprocedure);
  o text := $q$  return (select coalesce(jsonb_agg(x order by (x->>'at')), '[]'::jsonb) from jsonb_array_elements(out) x);$q$;
begin
  if position(o in d) = 0 then raise exception 'my_approvals changed'; end if;
  execute replace(d, o, $q$  if auth.uid() = items_approver() then
    out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'item_change', 'ref', r.id::text, 'at', r.at, 'who', b.name,
        'title', case when r.kind = 'rename' then 'تعديل اسم صنف: ' || r.old_name else 'حذف صنف: ' || r.old_name end,
        'sub', case when r.kind = 'rename' then '← ' || r.new_name else 'هيتقفل ويختفي من القوايم' end || ' · من ' || coalesce(b.name, '—')) order by r.at)
      from item_change_requests r left join profiles b on b.id = r."by" where r.status = 'pending'), '[]'::jsonb);
  end if;

$q$ || o);
end $$;

create or replace function items_approver() returns uuid language sql stable security definer set search_path = public as $$
  select nullif(value #>> '{}', '')::uuid from settings where key = 'items.approver'
$$;
revoke all on function items_approver() from public, anon;
grant execute on function items_approver() to authenticated;
