-- ============ 0075 إدارة المشاريع (شادي ٨ ديسمبر) ============
-- أي موظف يفتح مشروع (قرار شادي) ويبقى مديره. المدير يضيف الفريق (مدير / عضو / متابع)، ويقسّم المشروع لمخرجات
-- (حاجة لازم تتسلّم: مسؤول + ميعاد) وتحتها مهام. المسؤول يسلّم (ملاحظة + ملفات + لينك) → مدير المشروع يقبل أو يرجّع
-- بملاحظة (قرار شادي: مدير المشروع، والمالك يقدر في أي مشروع). نقاش لكل مشروع (ولكل مخرج/مهمة) بمنشن، ملفات، تقويم
-- (مواعيد التسليم + اجتماعات). projects.all = يشوف ويدير كل المشاريع (المالك دايمًا). كل الكتابة من الدوال بس.
-- السجل project_log = كل حركة (مين عمل إيه وإمتى) — منه «آخر حركة» لكل واحد في المتابعة.

insert into permissions(id, grp, label) values
 ('projects.all', 'الإدارة', 'المشاريع — يشوف ويتابع ويدير كل المشاريع (مش بس اللي هو فيها)')
on conflict (id) do nothing;

create table if not exists public.projects (
  id bigint generated always as identity primary key,
  name text not null check (length(trim(name)) > 1),
  goal text not null default '',
  dept text not null default '',
  status text not null default 'active' check (status in ('active','paused','done','cancelled')),
  starts date,
  due date,
  created_by uuid not null references public.profiles default auth.uid(),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);

create table if not exists public.project_members (
  project_id bigint not null references public.projects,
  user_id uuid not null references public.profiles,
  role text not null default 'member' check (role in ('manager','member','viewer')),
  added_by uuid references public.profiles,
  added_at timestamptz not null default now(),
  removed_at timestamptz,
  primary key (project_id, user_id)
);

create table if not exists public.project_deliverables (
  id bigint generated always as identity primary key,
  project_id bigint not null references public.projects,
  title text not null check (length(trim(title)) > 1),
  details text not null default '',
  assignee uuid references public.profiles,
  due date,
  status text not null default 'todo' check (status in ('todo','doing','submitted','accepted','returned')),
  sort int not null default 0,
  created_by uuid references public.profiles default auth.uid(),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  removed_at timestamptz
);
create index if not exists project_deliverables_p on public.project_deliverables(project_id);
create index if not exists project_deliverables_a on public.project_deliverables(assignee) where removed_at is null;

create table if not exists public.project_tasks (
  id bigint generated always as identity primary key,
  project_id bigint not null references public.projects,
  deliverable_id bigint references public.project_deliverables,
  title text not null check (length(trim(title)) > 1),
  assignee uuid references public.profiles,
  due date,
  done_at timestamptz,
  done_by uuid references public.profiles,
  created_by uuid references public.profiles default auth.uid(),
  created_at timestamptz not null default now(),
  removed_at timestamptz
);
create index if not exists project_tasks_p on public.project_tasks(project_id);
create index if not exists project_tasks_a on public.project_tasks(assignee) where removed_at is null and done_at is null;

create table if not exists public.project_submissions (
  id bigint generated always as identity primary key,
  deliverable_id bigint not null references public.project_deliverables,
  by uuid not null references public.profiles default auth.uid(),
  note text not null default '',
  files text[] not null default '{}',
  link text not null default '',
  at timestamptz not null default now(),
  decision text check (decision in ('accepted','returned')),
  reply text not null default '',
  decided_by uuid references public.profiles,
  decided_at timestamptz
);
create index if not exists project_submissions_d on public.project_submissions(deliverable_id);

create table if not exists public.project_messages (
  id bigint generated always as identity primary key,
  project_id bigint not null references public.projects,
  deliverable_id bigint references public.project_deliverables,
  task_id bigint references public.project_tasks,
  by uuid not null references public.profiles default auth.uid(),
  body text not null default '',
  files text[] not null default '{}',
  mentions uuid[] not null default '{}',
  at timestamptz not null default now()
);
create index if not exists project_messages_p on public.project_messages(project_id, at desc);

create table if not exists public.project_events (
  id bigint generated always as identity primary key,
  project_id bigint not null references public.projects,
  title text not null check (length(trim(title)) > 1),
  starts timestamptz not null,
  ends timestamptz,
  place text not null default '',
  by uuid references public.profiles default auth.uid(),
  created_at timestamptz not null default now(),
  removed_at timestamptz
);
create index if not exists project_events_s on public.project_events(starts);

create table if not exists public.project_log (
  id bigint generated always as identity primary key,
  project_id bigint not null references public.projects,
  by uuid references public.profiles default auth.uid(),
  kind text not null,
  ref bigint,
  text text not null default '',
  at timestamptz not null default now()
);
create index if not exists project_log_p on public.project_log(project_id, at desc);
create index if not exists project_log_by on public.project_log(by, at desc);

-- ===== مين يشوف ومين يدير =====
create or replace function public.proj_all() returns boolean language sql stable security definer set search_path = public as $$
  select public.is_owner() or public.has_read('projects.all')
$$;
create or replace function public.proj_role(p bigint) returns text language sql stable security definer set search_path = public as $$
  select case when public.is_owner() or public.has_perm('projects.all') then 'manager'
    else coalesce((select m.role from project_members m where m.project_id = p and m.user_id = auth.uid() and m.removed_at is null),
                  case when public.has_read('projects.all') then 'viewer' end) end
  where public.is_staff()
$$;
create or replace function public.proj_see(p bigint) returns boolean language sql stable security definer set search_path = public as $$
  select public.proj_role(p) is not null
$$;
create or replace function public.proj_mgr(p bigint) returns boolean language sql stable security definer set search_path = public as $$
  select public.proj_role(p) = 'manager'
$$;
create or replace function public.proj_member(p bigint) returns boolean language sql stable security definer set search_path = public as $$
  select public.proj_role(p) in ('manager','member')
$$;

alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.project_deliverables enable row level security;
alter table public.project_tasks enable row level security;
alter table public.project_submissions enable row level security;
alter table public.project_messages enable row level security;
alter table public.project_events enable row level security;
alter table public.project_log enable row level security;
drop policy if exists projects_read on public.projects;
create policy projects_read on public.projects for select to authenticated using (proj_see(id));
drop policy if exists project_members_read on public.project_members;
create policy project_members_read on public.project_members for select to authenticated using (proj_see(project_id));
drop policy if exists project_deliverables_read on public.project_deliverables;
create policy project_deliverables_read on public.project_deliverables for select to authenticated using (proj_see(project_id));
drop policy if exists project_tasks_read on public.project_tasks;
create policy project_tasks_read on public.project_tasks for select to authenticated using (proj_see(project_id));
drop policy if exists project_submissions_read on public.project_submissions;
create policy project_submissions_read on public.project_submissions for select to authenticated
  using (proj_see((select d.project_id from project_deliverables d where d.id = deliverable_id)));
drop policy if exists project_messages_read on public.project_messages;
create policy project_messages_read on public.project_messages for select to authenticated using (proj_see(project_id));
drop policy if exists project_events_read on public.project_events;
create policy project_events_read on public.project_events for select to authenticated using (proj_see(project_id));
drop policy if exists project_log_read on public.project_log;
create policy project_log_read on public.project_log for select to authenticated using (proj_see(project_id));

-- ملفات المشاريع: projects/<رقم المشروع>/… — يرفع العضو (مش المتابع)، ويقرا أي حد شايف المشروع
insert into storage.buckets (id, name, public) values ('projects', 'projects', false) on conflict do nothing;
create or replace function public.proj_path(name text) returns bigint language sql immutable as $$
  select case when split_part(name, '/', 1) ~ '^\d{1,12}$' then split_part(name, '/', 1)::bigint end
$$;
drop policy if exists projects_files_ins on storage.objects;
create policy projects_files_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'projects' and public.proj_member(public.proj_path(name)));
drop policy if exists projects_files_read on storage.objects;
create policy projects_files_read on storage.objects for select to authenticated
  using (bucket_id = 'projects' and public.proj_see(public.proj_path(name)));

-- ===== مساعدين =====
create or replace function public.proj_log_add(p bigint, k text, r bigint, t text) returns void
language sql security definer set search_path = public as $$
  insert into project_log(project_id, by, kind, ref, text) values (p, auth.uid(), k, r, t)
$$;
create or replace function public.proj_tell(p bigint, u uuid, t text, b text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if u is null or u = auth.uid() then return; end if;
  if not exists (select 1 from profiles where id = u and active and deleted_at is null) then return; end if;
  perform staff_note(u, t, b || E'\nالمشروع: ' || coalesce((select name from projects where id = p), '') || ' — افتحه من «مشاريعي».');
end $$;
create or replace function public.proj_name(u uuid) returns text language sql stable security definer set search_path = public as $$
  select coalesce(name, '') from profiles where id = u
$$;
revoke execute on function public.proj_log_add(bigint, text, bigint, text) from public, anon, authenticated;
revoke execute on function public.proj_tell(bigint, uuid, text, text) from public, anon, authenticated;

-- ===== المشروع =====
create or replace function public.project_save(p_id bigint, p_name text, p_goal text, p_dept text, p_starts date, p_due date, p_status text default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if not is_staff() then raise exception 'سجّل دخول الأول'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'اكتب اسم المشروع'; end if;
  if p_due is not null and p_starts is not null and p_due < p_starts then raise exception 'ميعاد النهاية قبل البداية'; end if;
  if p_id is null then
    insert into projects(name, goal, dept, starts, due) values (trim(p_name), coalesce(trim(p_goal), ''), coalesce(trim(p_dept), ''), coalesce(p_starts, current_date), p_due)
      returning id into v;
    insert into project_members(project_id, user_id, role, added_by) values (v, auth.uid(), 'manager', auth.uid());
    perform proj_log_add(v, 'project', v, 'فتح المشروع');
    return v;
  end if;
  if not proj_mgr(p_id) then raise exception 'مدير المشروع بس اللي يعدّله'; end if;
  if p_status is not null and p_status not in ('active','paused','done','cancelled') then raise exception 'حالة غلط'; end if;
  update projects set name = trim(p_name), goal = coalesce(trim(p_goal), ''), dept = coalesce(trim(p_dept), ''), starts = p_starts, due = p_due,
    status = coalesce(p_status, status), closed_at = case when coalesce(p_status, status) in ('done','cancelled') then coalesce(closed_at, now()) else null end
  where id = p_id;
  perform proj_log_add(p_id, 'project', p_id, 'عدّل بيانات المشروع' || case when p_status is not null then ' (' || p_status || ')' else '' end);
  return p_id;
end $$;

create or replace function public.project_member_set(p_project bigint, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare r text := nullif(p_role, '');
begin
  if not proj_mgr(p_project) then raise exception 'مدير المشروع بس اللي يضيف ويشيل'; end if;
  if r is not null and r not in ('manager','member','viewer') then raise exception 'دور غلط'; end if;
  if not exists (select 1 from profiles where id = p_user and active and deleted_at is null) then raise exception 'الموظف ده مش موجود أو موقوف'; end if;
  if r is null then
    if (select count(*) from project_members where project_id = p_project and role = 'manager' and removed_at is null and user_id <> p_user) = 0
       and exists (select 1 from project_members where project_id = p_project and user_id = p_user and role = 'manager' and removed_at is null) then
      raise exception 'لازم يفضل مدير واحد على الأقل للمشروع';
    end if;
    update project_members set removed_at = now() where project_id = p_project and user_id = p_user and removed_at is null;
    perform proj_log_add(p_project, 'member', null, 'شال ' || proj_name(p_user) || ' من الفريق');
    return;
  end if;
  if r <> 'manager' and (select count(*) from project_members where project_id = p_project and role = 'manager' and removed_at is null and user_id <> p_user) = 0 then
    raise exception 'لازم يفضل مدير واحد على الأقل للمشروع';
  end if;
  insert into project_members(project_id, user_id, role, added_by) values (p_project, p_user, r, auth.uid())
  on conflict (project_id, user_id) do update set role = excluded.role, removed_at = null, added_by = excluded.added_by;
  perform proj_log_add(p_project, 'member', null, 'ضاف ' || proj_name(p_user) || ' (' || case r when 'manager' then 'مدير' when 'member' then 'عضو' else 'متابع' end || ')');
  perform proj_tell(p_project, p_user, '📁 اتضفت لمشروع', 'اتضفت ' || case r when 'manager' then 'مدير للمشروع' when 'member' then 'عضو في الفريق' else 'متابع' end || '.');
end $$;

-- ===== المخرجات =====
create or replace function public.deliverable_save(p_id bigint, p_project bigint, p_title text, p_details text, p_assignee uuid, p_due date, p_sort int default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint; old uuid; pr bigint := p_project;
begin
  if p_id is not null then select project_id, assignee into pr, old from project_deliverables where id = p_id and removed_at is null; end if;
  if pr is null then raise exception 'المخرج مش موجود'; end if;
  if not proj_mgr(pr) then raise exception 'مدير المشروع بس اللي يحدد المخرجات'; end if;
  if p_assignee is not null and not exists (select 1 from project_members where project_id = pr and user_id = p_assignee and role in ('manager','member') and removed_at is null) then
    raise exception 'المسؤول لازم يكون في فريق المشروع (مدير أو عضو)';
  end if;
  if p_id is null then
    insert into project_deliverables(project_id, title, details, assignee, due, sort)
    values (pr, trim(p_title), coalesce(trim(p_details), ''), p_assignee, p_due, coalesce(p_sort, (select coalesce(max(sort), 0) + 1 from project_deliverables where project_id = pr)))
    returning id into v;
    perform proj_log_add(pr, 'deliverable', v, 'ضاف مخرج: ' || trim(p_title));
  else
    update project_deliverables set title = trim(p_title), details = coalesce(trim(p_details), ''), assignee = p_assignee, due = p_due, sort = coalesce(p_sort, sort) where id = p_id;
    v := p_id;
    perform proj_log_add(pr, 'deliverable', v, 'عدّل مخرج: ' || trim(p_title));
  end if;
  if p_assignee is not null and p_assignee is distinct from old then
    perform proj_tell(pr, p_assignee, '🎯 مطلوب منك تسلّم', trim(p_title) || coalesce(' — آخر ميعاد ' || to_char(p_due, 'DD/MM'), '') || '.');
  end if;
  return v;
end $$;

create or replace function public.deliverable_remove(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
declare pr bigint;
begin
  select project_id into pr from project_deliverables where id = p_id and removed_at is null;
  if pr is null or not proj_mgr(pr) then raise exception 'مدير المشروع بس'; end if;
  update project_deliverables set removed_at = now() where id = p_id;
  update project_tasks set removed_at = now() where deliverable_id = p_id and removed_at is null;
  perform proj_log_add(pr, 'deliverable', p_id, 'شال مخرج');
end $$;

-- المسؤول بيقول «بدأت فيه» (اختياري) — عشان المتابعة تعرف إنه شغال
create or replace function public.deliverable_start(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
declare d project_deliverables;
begin
  select * into d from project_deliverables where id = p_id and removed_at is null;
  if d.id is null then raise exception 'المخرج مش موجود'; end if;
  if d.assignee is distinct from auth.uid() and not proj_mgr(d.project_id) then raise exception 'ده مش مسؤوليتك'; end if;
  if d.status in ('todo','returned') then
    update project_deliverables set status = 'doing' where id = p_id;
    perform proj_log_add(d.project_id, 'deliverable', p_id, 'بدأ في: ' || d.title);
  end if;
end $$;

create or replace function public.deliverable_submit(p_id bigint, p_note text, p_files text[], p_link text) returns bigint
language plpgsql security definer set search_path = public as $$
declare d project_deliverables; v bigint; m record;
begin
  select * into d from project_deliverables where id = p_id and removed_at is null;
  if d.id is null then raise exception 'المخرج مش موجود'; end if;
  if d.assignee is distinct from auth.uid() and not proj_member(d.project_id) then raise exception 'ده مش مسؤوليتك'; end if;
  if d.status = 'accepted' then raise exception 'المخرج ده اتقبل خلاص'; end if;
  if coalesce(trim(p_note), '') = '' and coalesce(array_length(p_files, 1), 0) = 0 and coalesce(trim(p_link), '') = '' then
    raise exception 'سلّم بحاجة: ملف أو صورة أو لينك أو كلمتين عن اللي عملته';
  end if;
  if exists (select 1 from unnest(coalesce(p_files, '{}')) f where proj_path(f) is distinct from d.project_id) then raise exception 'ملف مش تبع المشروع ده'; end if;
  insert into project_submissions(deliverable_id, note, files, link) values (p_id, coalesce(trim(p_note), ''), coalesce(p_files, '{}'), coalesce(trim(p_link), ''))
  returning id into v;
  update project_deliverables set status = 'submitted' where id = p_id;
  perform proj_log_add(d.project_id, 'submit', v, 'سلّم: ' || d.title);
  for m in select user_id from project_members where project_id = d.project_id and role = 'manager' and removed_at is null loop
    perform proj_tell(d.project_id, m.user_id, '📥 تسليم مستني مراجعتك', proj_name(auth.uid()) || ' سلّم «' || d.title || '». اقبله أو رجّعه بملاحظة.');
  end loop;
  return v;
end $$;

create or replace function public.deliverable_decide(p_sub bigint, p_accept boolean, p_reply text) returns void
language plpgsql security definer set search_path = public as $$
declare s project_submissions; d project_deliverables;
begin
  select * into s from project_submissions where id = p_sub;
  select * into d from project_deliverables where id = s.deliverable_id;
  if s.id is null then raise exception 'التسليم مش موجود'; end if;
  if not proj_mgr(d.project_id) then raise exception 'مدير المشروع بس اللي يقبل أو يرجّع'; end if;
  if s.decision is not null then raise exception 'التسليم ده اتراجع قبل كده'; end if;
  if not p_accept and coalesce(trim(p_reply), '') = '' then raise exception 'اكتب ملاحظة بالمطلوب عشان يعدّل'; end if;
  update project_submissions set decision = case when p_accept then 'accepted' else 'returned' end, reply = coalesce(trim(p_reply), ''),
    decided_by = auth.uid(), decided_at = now() where id = p_sub;
  update project_deliverables set status = case when p_accept then 'accepted' else 'returned' end, accepted_at = case when p_accept then now() end where id = d.id;
  perform proj_log_add(d.project_id, 'decide', p_sub, case when p_accept then 'قبل: ' else 'رجّع: ' end || d.title);
  perform proj_tell(d.project_id, s.by, case when p_accept then '✅ تسليمك اتقبل' else '↩️ تسليمك رجع لك' end,
    '«' || d.title || '»' || case when coalesce(trim(p_reply), '') <> '' then E'\nالملاحظة: ' || trim(p_reply) else '' end);
end $$;

-- ===== المهام =====
create or replace function public.task_save(p_id bigint, p_project bigint, p_deliverable bigint, p_title text, p_assignee uuid, p_due date)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint; pr bigint := p_project; old uuid; mgr boolean;
begin
  if p_id is not null then select project_id, assignee into pr, old from project_tasks where id = p_id and removed_at is null; end if;
  if pr is null then raise exception 'المهمة مش موجودة'; end if;
  if not proj_member(pr) then raise exception 'لازم تكون في فريق المشروع'; end if;
  mgr := proj_mgr(pr);
  -- العضو يضيف مهام لنفسه بس؛ المدير يوزّع على أي حد في الفريق
  if not mgr and p_assignee is distinct from auth.uid() then raise exception 'تقدر تضيف مهام لنفسك بس — المدير هو اللي يوزّع على الباقي'; end if;
  if not mgr and p_id is not null and old is distinct from auth.uid() then raise exception 'دي مش مهمتك'; end if;
  if p_assignee is not null and not exists (select 1 from project_members where project_id = pr and user_id = p_assignee and role in ('manager','member') and removed_at is null) then
    raise exception 'المسؤول لازم يكون في فريق المشروع';
  end if;
  if p_deliverable is not null and not exists (select 1 from project_deliverables where id = p_deliverable and project_id = pr and removed_at is null) then
    raise exception 'المخرج مش تبع المشروع ده';
  end if;
  if p_id is null then
    insert into project_tasks(project_id, deliverable_id, title, assignee, due) values (pr, p_deliverable, trim(p_title), p_assignee, p_due) returning id into v;
    perform proj_log_add(pr, 'task', v, 'ضاف مهمة: ' || trim(p_title));
  else
    update project_tasks set deliverable_id = p_deliverable, title = trim(p_title), assignee = p_assignee, due = p_due where id = p_id;
    v := p_id;
  end if;
  if p_assignee is not null and p_assignee is distinct from old then
    perform proj_tell(pr, p_assignee, '📝 مهمة جديدة ليك', trim(p_title) || coalesce(' — آخر ميعاد ' || to_char(p_due, 'DD/MM'), '') || '.');
  end if;
  return v;
end $$;

create or replace function public.task_done(p_id bigint, p_done boolean) returns void language plpgsql security definer set search_path = public as $$
declare t project_tasks;
begin
  select * into t from project_tasks where id = p_id and removed_at is null;
  if t.id is null then raise exception 'المهمة مش موجودة'; end if;
  if t.assignee is distinct from auth.uid() and not proj_mgr(t.project_id) then raise exception 'دي مش مهمتك'; end if;
  update project_tasks set done_at = case when p_done then now() end, done_by = case when p_done then auth.uid() end where id = p_id;
  perform proj_log_add(t.project_id, 'task', p_id, case when p_done then 'خلّص مهمة: ' else 'رجّع مهمة مفتوحة: ' end || t.title);
  if p_done and t.deliverable_id is not null then
    update project_deliverables set status = 'doing' where id = t.deliverable_id and status = 'todo';
  end if;
end $$;

create or replace function public.task_remove(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
declare t project_tasks;
begin
  select * into t from project_tasks where id = p_id and removed_at is null;
  if t.id is null then raise exception 'المهمة مش موجودة'; end if;
  if not proj_mgr(t.project_id) and not (t.created_by = auth.uid() and t.assignee = auth.uid()) then raise exception 'مدير المشروع بس'; end if;
  update project_tasks set removed_at = now() where id = p_id;
  perform proj_log_add(t.project_id, 'task', p_id, 'شال مهمة: ' || t.title);
end $$;

-- ===== النقاش =====
create or replace function public.project_post(p_project bigint, p_body text, p_files text[], p_mentions uuid[], p_deliverable bigint default null, p_task bigint default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint; u uuid;
begin
  if not proj_see(p_project) then raise exception 'مش معاك المشروع ده'; end if;
  if coalesce(trim(p_body), '') = '' and coalesce(array_length(p_files, 1), 0) = 0 then raise exception 'اكتب رسالة أو ارفع ملف'; end if;
  if exists (select 1 from unnest(coalesce(p_files, '{}')) f where proj_path(f) is distinct from p_project) then raise exception 'ملف مش تبع المشروع ده'; end if;
  insert into project_messages(project_id, deliverable_id, task_id, body, files, mentions)
  values (p_project, p_deliverable, p_task, coalesce(trim(p_body), ''), coalesce(p_files, '{}'),
          coalesce((select array_agg(distinct m) from unnest(coalesce(p_mentions, '{}')) m
                    where exists (select 1 from project_members x where x.project_id = p_project and x.user_id = m and x.removed_at is null)), '{}'))
  returning id into v;
  perform proj_log_add(p_project, 'message', v, 'كتب في النقاش');
  for u in select unnest(mentions) from project_messages where id = v loop
    perform proj_tell(p_project, u, '💬 ' || proj_name(auth.uid()) || ' بيكلّمك', left(coalesce(trim(p_body), '(ملف)'), 300));
  end loop;
  return v;
end $$;

-- ===== التقويم =====
create or replace function public.project_event_save(p_id bigint, p_project bigint, p_title text, p_starts timestamptz, p_ends timestamptz, p_place text, p_remove boolean default false)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint; pr bigint := p_project; m record;
begin
  if p_id is not null then select project_id into pr from project_events where id = p_id and removed_at is null; end if;
  if pr is null then raise exception 'الميعاد مش موجود'; end if;
  if not proj_member(pr) then raise exception 'لازم تكون في فريق المشروع'; end if;
  if p_remove then
    update project_events set removed_at = now() where id = p_id;
    perform proj_log_add(pr, 'event', p_id, 'لغى ميعاد');
    return p_id;
  end if;
  if p_ends is not null and p_ends < p_starts then raise exception 'النهاية قبل البداية'; end if;
  if p_id is null then
    insert into project_events(project_id, title, starts, ends, place) values (pr, trim(p_title), p_starts, p_ends, coalesce(trim(p_place), '')) returning id into v;
  else
    update project_events set title = trim(p_title), starts = p_starts, ends = p_ends, place = coalesce(trim(p_place), '') where id = p_id;
    v := p_id;
  end if;
  perform proj_log_add(pr, 'event', v, 'حدد ميعاد: ' || trim(p_title));
  for m in select user_id from project_members where project_id = pr and role in ('manager','member') and removed_at is null loop
    perform proj_tell(pr, m.user_id, '📅 ميعاد في المشروع', trim(p_title) || ' — ' || to_char(p_starts at time zone 'Africa/Cairo', 'DD/MM HH24:MI') || coalesce(nullif(' — ' || trim(p_place), ' — '), '') || '.');
  end loop;
  return v;
end $$;

-- ===== القراءة: شغلي، المشاريع، المتابعة =====
-- كل اللي مطلوب مني (للتطبيق وللويب): المخرجات اللي أنا مسؤول عنها ولسه ماتقبلتش + مهامي المفتوحة + مواعيد الـ٣٠ يوم الجايين
create or replace function public.my_work() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'deliverables', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'project_id', p.id, 'project', p.name, 'title', d.title, 'details', d.details,
        'due', d.due, 'status', d.status, 'late', d.due < current_date,
        'last_reply', (select s.reply from project_submissions s where s.deliverable_id = d.id and s.decision = 'returned' order by s.id desc limit 1))
        order by d.due nulls last, d.id)
      from project_deliverables d join projects p on p.id = d.project_id
      where d.assignee = auth.uid() and d.removed_at is null and d.status <> 'accepted' and p.status = 'active'), '[]'),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'project_id', p.id, 'project', p.name, 'title', t.title, 'due', t.due,
        'late', t.due < current_date, 'deliverable', (select d.title from project_deliverables d where d.id = t.deliverable_id)) order by t.due nulls last, t.id)
      from project_tasks t join projects p on p.id = t.project_id
      where t.assignee = auth.uid() and t.removed_at is null and t.done_at is null and p.status = 'active'), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'project_id', p.id, 'project', p.name, 'title', e.title, 'starts', e.starts, 'ends', e.ends, 'place', e.place) order by e.starts)
      from project_events e join projects p on p.id = e.project_id join project_members m on m.project_id = p.id and m.user_id = auth.uid() and m.removed_at is null
      where e.removed_at is null and e.starts >= now() - interval '2 hours' and e.starts < now() + interval '30 days'), '[]'),
    'projects', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'role', m.role, 'status', p.status, 'due', p.due) order by p.status <> 'active', p.due nulls last)
      from projects p join project_members m on m.project_id = p.id and m.user_id = auth.uid() and m.removed_at is null), '[]'))
  where is_staff()
$$;

-- قايمة المشاريع اللي أشوفها بأرقامها
create or replace function public.projects_list(p_all boolean default false) returns table (
  id bigint, name text, goal text, dept text, status text, starts date, due date, my_role text, managers text,
  members int, d_total int, d_done int, d_waiting int, d_late int, t_open int, t_late int, last_at timestamptz, progress int)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.goal, p.dept, p.status, p.starts, p.due,
    (select m.role from project_members m where m.project_id = p.id and m.user_id = auth.uid() and m.removed_at is null),
    (select string_agg(pr.name, '، ') from project_members m join profiles pr on pr.id = m.user_id where m.project_id = p.id and m.role = 'manager' and m.removed_at is null),
    (select count(*)::int from project_members m where m.project_id = p.id and m.removed_at is null),
    (select count(*)::int from project_deliverables d where d.project_id = p.id and d.removed_at is null),
    (select count(*)::int from project_deliverables d where d.project_id = p.id and d.removed_at is null and d.status = 'accepted'),
    (select count(*)::int from project_deliverables d where d.project_id = p.id and d.removed_at is null and d.status = 'submitted'),
    (select count(*)::int from project_deliverables d where d.project_id = p.id and d.removed_at is null and d.status not in ('accepted','submitted') and d.due < current_date),
    (select count(*)::int from project_tasks t where t.project_id = p.id and t.removed_at is null and t.done_at is null),
    (select count(*)::int from project_tasks t where t.project_id = p.id and t.removed_at is null and t.done_at is null and t.due < current_date),
    (select max(l.at) from project_log l where l.project_id = p.id),
    (select case when count(*) = 0 then 0 else round(100.0 * count(*) filter (where d.status = 'accepted') / count(*))::int end
       from project_deliverables d where d.project_id = p.id and d.removed_at is null)
  from projects p
  where proj_see(p.id) and (p_all and proj_all() or exists (select 1 from project_members m where m.project_id = p.id and m.user_id = auth.uid() and m.removed_at is null))
  order by p.status <> 'active', p.due nulls last, p.id desc
$$;

-- متابعة الناس: لكل واحد في المشاريع اللي أشوفها — مفتوح، متأخر، اتقبل، اترجع، وآخر حركة (من كام يوم)
create or replace function public.projects_people(p_project bigint default null) returns table (
  user_id uuid, name text, job text, projects int, open_items int, late_items int, waiting int, accepted_30 int, returned_30 int,
  tasks_done_7 int, actions_7 int, last_at timestamptz, idle_days int)
language sql stable security definer set search_path = public as $$
  with vis as (select p.id from projects p where p.status = 'active' and proj_see(p.id) and (p_project is null or p.id = p_project)
                 and (proj_all() or proj_mgr(p.id))),
  ppl as (select distinct m.user_id from project_members m join vis on vis.id = m.project_id where m.removed_at is null and m.role in ('manager','member'))
  select u.user_id, pr.name, pr.job,
    (select count(*)::int from project_members m join vis on vis.id = m.project_id where m.user_id = u.user_id and m.removed_at is null),
    (select count(*)::int from project_deliverables d join vis on vis.id = d.project_id where d.assignee = u.user_id and d.removed_at is null and d.status not in ('accepted','submitted'))
      + (select count(*)::int from project_tasks t join vis on vis.id = t.project_id where t.assignee = u.user_id and t.removed_at is null and t.done_at is null),
    (select count(*)::int from project_deliverables d join vis on vis.id = d.project_id where d.assignee = u.user_id and d.removed_at is null and d.status not in ('accepted','submitted') and d.due < current_date)
      + (select count(*)::int from project_tasks t join vis on vis.id = t.project_id where t.assignee = u.user_id and t.removed_at is null and t.done_at is null and t.due < current_date),
    (select count(*)::int from project_deliverables d join vis on vis.id = d.project_id where d.assignee = u.user_id and d.removed_at is null and d.status = 'submitted'),
    (select count(*)::int from project_submissions s join project_deliverables d on d.id = s.deliverable_id join vis on vis.id = d.project_id where s.by = u.user_id and s.decision = 'accepted' and s.decided_at > now() - interval '30 days'),
    (select count(*)::int from project_submissions s join project_deliverables d on d.id = s.deliverable_id join vis on vis.id = d.project_id where s.by = u.user_id and s.decision = 'returned' and s.decided_at > now() - interval '30 days'),
    (select count(*)::int from project_tasks t join vis on vis.id = t.project_id where t.done_by = u.user_id and t.done_at > now() - interval '7 days'),
    (select count(*)::int from project_log l join vis on vis.id = l.project_id where l.by = u.user_id and l.at > now() - interval '7 days'),
    (select max(l.at) from project_log l join vis on vis.id = l.project_id where l.by = u.user_id),
    (select (current_date - max(l.at at time zone 'Africa/Cairo')::date)::int from project_log l join vis on vis.id = l.project_id where l.by = u.user_id)
  from ppl u join profiles pr on pr.id = u.user_id
  order by 7 desc, 13 desc nulls first
$$;

-- ===== التذكير والتقرير =====
-- ٩ الصبح: كل واحد عنده حاجة ميعادها النهارده أو فاتت → إشعار واحد. ٩ بالليل: كل مدير مشروع ياخد ملخص مشروعه
-- (اتسلّم إيه النهارده، مستني مراجعته، متأخر، ومين ماعملش حاجة من ٣ أيام) — والمالك ملخص كل المشاريع.
create or replace function public.projects_tick(p_kind text) returns void language plpgsql security definer set search_path = public as $$
declare r record; b text;
begin
  if p_kind = 'morning' then
    for r in
      with items as (
        select d.assignee u, d.title, d.due, p.name pn from project_deliverables d join projects p on p.id = d.project_id
         where d.removed_at is null and p.status = 'active' and d.status not in ('accepted','submitted') and d.due <= current_date and d.assignee is not null
        union all
        select t.assignee, t.title, t.due, p.name from project_tasks t join projects p on p.id = t.project_id
         where t.removed_at is null and p.status = 'active' and t.done_at is null and t.due <= current_date and t.assignee is not null)
      select u, string_agg('• ' || title || ' (' || pn || ')' || case when due < current_date then ' — متأخرة ' || (current_date - due) || ' يوم' else ' — النهارده' end, E'\n' order by due) lines, count(*) n
      from items group by u
    loop
      perform staff_note(r.u, '⏰ عندك ' || r.n || ' حاجة لازم تتسلّم', r.lines);
    end loop;
  elsif p_kind = 'night' then
    for r in
      select m.user_id u, string_agg(x.line, E'\n\n' order by x.name) lines
      from project_members m join lateral (
        select p.name, '📁 ' || p.name
          || E'\nاتقبل النهارده: ' || (select count(*) from project_submissions s join project_deliverables d on d.id = s.deliverable_id where d.project_id = p.id and s.decision = 'accepted' and s.decided_at::date = current_date)
          || ' — اتسلّم النهارده: ' || (select count(*) from project_submissions s join project_deliverables d on d.id = s.deliverable_id where d.project_id = p.id and s.at::date = current_date)
          || ' — مستني مراجعتك: ' || (select count(*) from project_deliverables d where d.project_id = p.id and d.removed_at is null and d.status = 'submitted')
          || ' — متأخر: ' || ((select count(*) from project_deliverables d where d.project_id = p.id and d.removed_at is null and d.status not in ('accepted','submitted') and d.due < current_date)
                              + (select count(*) from project_tasks t where t.project_id = p.id and t.removed_at is null and t.done_at is null and t.due < current_date))
          || coalesce(E'\nمعملوش أي حاجة من ٣ أيام: ' || (select string_agg(pr.name, '، ') from project_members mm join profiles pr on pr.id = mm.user_id
               where mm.project_id = p.id and mm.removed_at is null and mm.role = 'member' and mm.added_at < now() - interval '3 days'
                 and not exists (select 1 from project_log l where l.project_id = p.id and l.by = mm.user_id and l.at > now() - interval '3 days')), '') line
        from projects p where p.id = m.project_id and p.status = 'active') x on true
      where m.role = 'manager' and m.removed_at is null
      group by m.user_id
    loop
      perform staff_note(r.u, '🌙 ملخص مشاريعك النهارده', r.lines);
    end loop;
  end if;
end $$;
revoke execute on function public.projects_tick(text) from public, anon, authenticated;

do $$ begin
  perform cron.unschedule(jobid) from cron.job where jobname in ('projects-morning', 'projects-night');
  perform cron.schedule('projects-morning', '0 7 * * *', $c$select public.projects_tick('morning')$c$);
  perform cron.schedule('projects-night', '0 19 * * *', $c$select public.projects_tick('night')$c$);
exception when others then raise notice 'cron: %', sqlerrm;
end $$;
