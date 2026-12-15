-- 0104: الشات الداخلي — فردي، وجروب لكل فرع/المصنع (تلقائي بمكان الشغل)، جروب المديرين، جروب كل الشركة، وجروبات يعملها المالك/المديرين.
-- المالك يقرأ كل المحادثات (قرار شادي ١٥ ديسمبر) — ومكتوب للموظفين في شاشة الشات.
create table if not exists public.chat_rooms (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('dm', 'group', 'loc', 'managers', 'all')),
  title text,
  loc_id text references public.locations,
  dm_key text unique,                    -- للفردي: الاتنين مترتبين
  created_by uuid references public.profiles,
  created_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index if not exists chat_rooms_loc on public.chat_rooms (loc_id) where kind = 'loc';
create table if not exists public.chat_members (
  room_id bigint not null references public.chat_rooms,
  user_id uuid not null references public.profiles,
  added_by uuid references public.profiles,
  added_at timestamptz not null default now(),
  removed_at timestamptz,
  primary key (room_id, user_id)
);
create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  room_id bigint not null references public.chat_rooms,
  by uuid not null default auth.uid() references public.profiles,
  body text,
  files text[] not null default '{}',
  reply_to bigint references public.chat_messages,
  at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists chat_messages_room on public.chat_messages (room_id, id desc);
create table if not exists public.chat_reads (
  room_id bigint not null references public.chat_rooms,
  user_id uuid not null references public.profiles,
  last_id bigint not null default 0,
  at timestamptz not null default now(),
  primary key (room_id, user_id)
);
alter table public.chat_rooms enable row level security;
alter table public.chat_members enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_reads enable row level security;
-- مفيش قراءة مباشرة: كله من خلال الدوال تحت

insert into public.permissions (id, grp, label) values ('chat.groups', 'الموظفين', 'الشات: عمل جروبات وإضافة ناس')
on conflict (id) do nothing;

-- مدير = عنده موظفين أو صلاحية الورديات
create or replace function public.is_mgr() returns boolean
language sql stable security definer set search_path = public as $$
  select is_owner() or has_perm('hr.shifts') or exists (select 1 from employee_pay where manager_id = auth.uid())
$$;

-- مين يقدر يدخل الأوضة
create or replace function public.chat_can(p_room bigint, p_write boolean default false) returns boolean
language sql stable security definer set search_path = public as $$
  select is_staff() and exists (select 1 from chat_rooms r where r.id = p_room and r.archived_at is null and (
    is_owner()
    or (r.kind in ('dm', 'group') and exists (select 1 from chat_members m where m.room_id = r.id and m.user_id = auth.uid() and m.removed_at is null))
    or (r.kind = 'loc' and exists (select 1 from profiles p where p.id = auth.uid() and p.home_loc = r.loc_id))
    or (r.kind = 'loc' and not p_write and my_scope() is null and has_perm('loc.all'))
    or (r.kind = 'managers' and is_mgr())
    or (r.kind = 'all' and (not p_write or is_mgr()))))
$$;

-- الأوض التلقائية: فرع/مصنع، المديرين، كل الشركة
create or replace function public.chat_ensure_rooms() returns void
language sql security definer set search_path = public as $$
  insert into chat_rooms (kind, title, loc_id) select 'loc', l.name, l.id from locations l
    where l.active and l.type in ('dark', 'shop', 'factory') and not exists (select 1 from chat_rooms r where r.kind = 'loc' and r.loc_id = l.id);
  insert into chat_rooms (kind, title) select 'managers', 'المديرين' where not exists (select 1 from chat_rooms where kind = 'managers');
  insert into chat_rooms (kind, title) select 'all', 'كل الشركة' where not exists (select 1 from chat_rooms where kind = 'all');
$$;
select public.chat_ensure_rooms();

-- محادثاتي: آخر رسالة وغير المقروء
create or replace function public.chat_my_rooms() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by (x->>'last_at') desc), '[]'::jsonb) from (
    select jsonb_build_object('id', r.id, 'kind', r.kind,
      'title', case when r.kind = 'dm' then coalesce((select string_agg(p.name, ' و ') from chat_members m join profiles p on p.id = m.user_id
                    where m.room_id = r.id and m.user_id <> auth.uid() and m.removed_at is null), 'محادثة') else r.title end,
      'mine', r.kind not in ('dm', 'group') or exists (select 1 from chat_members m where m.room_id = r.id and m.user_id = auth.uid() and m.removed_at is null),
      'last_at', coalesce(lm.at, r.created_at), 'last', lm.body, 'last_by', lp.name, 'last_files', coalesce(array_length(lm.files, 1), 0),
      'unread', (select count(*) from chat_messages c where c.room_id = r.id and c.deleted_at is null and c.by <> auth.uid()
                   and c.id > coalesce((select last_id from chat_reads cr where cr.room_id = r.id and cr.user_id = auth.uid()), 0)),
      'write', chat_can(r.id, true)) x
    from chat_rooms r
    left join lateral (select body, at, by, files from chat_messages c where c.room_id = r.id and c.deleted_at is null order by c.id desc limit 1) lm on true
    left join profiles lp on lp.id = lm.by
    where chat_can(r.id) and (r.kind <> 'dm' or lm.at is not null or exists (select 1 from chat_members m where m.room_id = r.id and m.user_id = auth.uid()))) q
$$;

create or replace function public.chat_unread() returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum((x->>'unread')::int) filter (where (x->>'mine')::boolean), 0)::int from jsonb_array_elements(chat_my_rooms()) x
$$;

-- فتح محادثة فردية
create or replace function public.chat_open_dm(p_user uuid) returns bigint
language plpgsql security definer set search_path = public as $$
declare k text; rid bigint;
begin
  if not is_staff() then raise exception 'غير مسموح'; end if;
  if p_user = auth.uid() then raise exception 'اختر شخصاً آخر'; end if;
  if not exists (select 1 from profiles where id = p_user and active and deleted_at is null) then raise exception 'الموظف غير موجود'; end if;
  k := least(auth.uid()::text, p_user::text) || ':' || greatest(auth.uid()::text, p_user::text);
  select id into rid from chat_rooms where dm_key = k;
  if rid is null then
    insert into chat_rooms (kind, dm_key, created_by) values ('dm', k, auth.uid()) returning id into rid;
    insert into chat_members (room_id, user_id, added_by) values (rid, auth.uid(), auth.uid()), (rid, p_user, auth.uid());
  end if;
  return rid;
end $$;

-- جروب جديد (المالك، أو صلاحية الجروبات، أو أي مدير)
create or replace function public.chat_group_save(p_id bigint, p_title text, p_users uuid[]) returns bigint
language plpgsql security definer set search_path = public as $$
declare rid bigint := p_id; u uuid;
begin
  if not (is_owner() or has_perm('chat.groups') or is_mgr()) then raise exception 'تحتاج صلاحية عمل الجروبات'; end if;
  if coalesce(length(trim(p_title)), 0) < 2 then raise exception 'اكتب اسم الجروب'; end if;
  if rid is null then
    insert into chat_rooms (kind, title, created_by) values ('group', trim(p_title), auth.uid()) returning id into rid;
  else
    if not exists (select 1 from chat_rooms where id = rid and kind = 'group') then raise exception 'الجروب غير موجود'; end if;
    update chat_rooms set title = trim(p_title) where id = rid;
    update chat_members set removed_at = now() where room_id = rid and removed_at is null and not (user_id = any(coalesce(p_users, '{}')) or user_id = auth.uid());
  end if;
  foreach u in array (coalesce(p_users, '{}') || auth.uid()) loop
    insert into chat_members (room_id, user_id, added_by) values (rid, u, auth.uid())
      on conflict (room_id, user_id) do update set removed_at = null;
  end loop;
  return rid;
end $$;

-- الرسايل (والقراءة بتتسجّل)
create or replace function public.chat_messages_list(p_room bigint, p_before bigint default null, p_limit int default 50) returns jsonb
language plpgsql security definer set search_path = public as $$
declare out jsonb; mx bigint; seen bigint;
begin
  if not chat_can(p_room) then raise exception 'غير مسموح'; end if;
  select coalesce(jsonb_agg(x order by (x->>'id')::bigint), '[]'::jsonb) into out from (
    select jsonb_build_object('id', c.id, 'by', c.by, 'name', p.name, 'body', case when c.deleted_at is null then c.body end, 'deleted', c.deleted_at is not null,
      'files', case when c.deleted_at is null then c.files else '{}' end, 'at', c.at,
      'reply', (select jsonb_build_object('id', r.id, 'name', rp.name, 'body', left(r.body, 120)) from chat_messages r left join profiles rp on rp.id = r.by where r.id = c.reply_to)) x
    from chat_messages c left join profiles p on p.id = c.by
    where c.room_id = p_room and (p_before is null or c.id < p_before) order by c.id desc limit least(greatest(p_limit, 1), 200)) q;
  select max(id) into mx from chat_messages where room_id = p_room;
  if mx is not null and p_before is null then
    insert into chat_reads (room_id, user_id, last_id) values (p_room, auth.uid(), mx)
      on conflict (room_id, user_id) do update set last_id = greatest(chat_reads.last_id, excluded.last_id), at = now();
  end if;
  -- آخر رسالة اتقرت من حد تاني (للصح الأزرق في الفردي)
  select max(last_id) into seen from chat_reads where room_id = p_room and user_id <> auth.uid();
  return jsonb_build_object('messages', out, 'seen', coalesce(seen, 0), 'write', chat_can(p_room, true), 'me', auth.uid());
end $$;

create or replace function public.chat_send(p_room bigint, p_body text, p_files text[] default '{}', p_reply bigint default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare id bigint;
begin
  if not chat_can(p_room, true) then raise exception 'لا يمكنك الكتابة في هذه المحادثة'; end if;
  if coalesce(length(trim(p_body)), 0) = 0 and coalesce(array_length(p_files, 1), 0) = 0 then raise exception 'اكتب رسالة'; end if;
  if length(p_body) > 4000 then raise exception 'الرسالة طويلة جداً'; end if;
  insert into chat_messages (room_id, body, files, reply_to) values (p_room, nullif(trim(p_body), ''), coalesce(p_files, '{}'),
    (select r.id from chat_messages r where r.id = p_reply and r.room_id = p_room)) returning chat_messages.id into id;
  update chat_rooms set last_at = now() where chat_rooms.id = p_room;
  insert into chat_reads (room_id, user_id, last_id) values (p_room, auth.uid(), id)
    on conflict (room_id, user_id) do update set last_id = excluded.last_id, at = now();
  return id;
end $$;

-- مسح رسالتي (بتفضل «رسالة محذوفة»)
create or replace function public.chat_delete(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  update chat_messages set deleted_at = now() where id = p_id and deleted_at is null and (by = auth.uid() or is_owner());
  if not found then raise exception 'لا يمكنك حذف هذه الرسالة'; end if;
end $$;

-- أعضاء أوضة (للعرض)
create or replace function public.chat_room_people(p_room bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'job', p.job) order by p.name), '[]'::jsonb) from profiles p
  where chat_can(p_room) and p.active and p.deleted_at is null and p.is_test is not true and exists (select 1 from chat_rooms r where r.id = p_room and (
    (r.kind in ('dm', 'group') and exists (select 1 from chat_members m where m.room_id = r.id and m.user_id = p.id and m.removed_at is null))
    or (r.kind = 'loc' and p.home_loc = r.loc_id)
    or (r.kind = 'managers' and (p.is_owner or exists (select 1 from employee_pay e where e.manager_id = p.id)))
    or r.kind = 'all'))
$$;

-- الملفات: bucket «chat»، المسار <رقم الأوضة>/…
insert into storage.buckets (id, name, public) values ('chat', 'chat', false) on conflict (id) do nothing;
create or replace function public.chat_path_room(p_name text) returns bigint language sql immutable set search_path = public as $$
  select case when split_part(p_name, '/', 1) ~ '^[0-9]+$' then split_part(p_name, '/', 1)::bigint end
$$;
create policy chat_files_ins on storage.objects for insert to authenticated with check (bucket_id = 'chat' and public.chat_can(public.chat_path_room(name), true));
create policy chat_files_read on storage.objects for select to authenticated using (bucket_id = 'chat' and public.chat_can(public.chat_path_room(name)));

revoke execute on function public.chat_can(bigint, boolean) from anon;
revoke execute on function public.is_mgr() from anon;
revoke execute on function public.chat_ensure_rooms() from anon, authenticated;
revoke execute on function public.chat_my_rooms() from anon;
revoke execute on function public.chat_unread() from anon;
revoke execute on function public.chat_open_dm(uuid) from anon;
revoke execute on function public.chat_group_save(bigint, text, uuid[]) from anon;
revoke execute on function public.chat_messages_list(bigint, bigint, int) from anon;
revoke execute on function public.chat_send(bigint, text, text[], bigint) from anon;
revoke execute on function public.chat_delete(bigint) from anon;
revoke execute on function public.chat_room_people(bigint) from anon;
