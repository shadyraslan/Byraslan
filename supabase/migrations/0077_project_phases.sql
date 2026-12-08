-- ============ 0077 مراحل ومعالم المشروع (شادي ٨ ديسمبر: «ولو مشروع ليه phases و milestones؟») ============
-- المرحلة: اسم + من/لحد + ترتيب؛ المخرجات بتتحط جوه مرحلة (أو من غير مرحلة). إنجاز المرحلة = مخرجاتها اللي اتقبلت.
-- المَعلَم (milestone): نقطة مهمة بميعاد (مثلاً «افتتاح الفرع») — اختياري تابع لمرحلة. مدير المشروع بيعلّمه «اتحقق»
-- (ولو تابع لمرحلة لسه فيها مخرجات ماتقبلتش لازم يكتب سبب). الفريق كله بيوصله إشعار لما يتحقق.

create table if not exists public.project_phases (
  id bigint generated always as identity primary key,
  project_id bigint not null references public.projects,
  name text not null check (length(trim(name)) > 1),
  starts date,
  due date,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  removed_at timestamptz
);
create index if not exists project_phases_p on public.project_phases(project_id);

create table if not exists public.project_milestones (
  id bigint generated always as identity primary key,
  project_id bigint not null references public.projects,
  phase_id bigint references public.project_phases,
  title text not null check (length(trim(title)) > 1),
  due date,
  reached_at timestamptz,
  reached_by uuid references public.profiles,
  note text not null default '',
  created_at timestamptz not null default now(),
  removed_at timestamptz
);
create index if not exists project_milestones_p on public.project_milestones(project_id);

alter table public.project_deliverables add column if not exists phase_id bigint references public.project_phases;

alter table public.project_phases enable row level security;
alter table public.project_milestones enable row level security;
drop policy if exists project_phases_read on public.project_phases;
create policy project_phases_read on public.project_phases for select to authenticated using (proj_see(project_id));
drop policy if exists project_milestones_read on public.project_milestones;
create policy project_milestones_read on public.project_milestones for select to authenticated using (proj_see(project_id));

create or replace function public.phase_save(p_id bigint, p_project bigint, p_name text, p_starts date, p_due date, p_sort int default null, p_remove boolean default false)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint; pr bigint := p_project;
begin
  if p_id is not null then select project_id into pr from project_phases where id = p_id and removed_at is null; end if;
  if pr is null then raise exception 'المرحلة مش موجودة'; end if;
  if not proj_mgr(pr) then raise exception 'مدير المشروع بس اللي يحدد المراحل'; end if;
  if p_remove then
    update project_phases set removed_at = now() where id = p_id;
    update project_deliverables set phase_id = null where phase_id = p_id;
    update project_milestones set phase_id = null where phase_id = p_id;
    perform proj_log_add(pr, 'phase', p_id, 'شال مرحلة');
    return p_id;
  end if;
  if p_due is not null and p_starts is not null and p_due < p_starts then raise exception 'نهاية المرحلة قبل بدايتها'; end if;
  if p_id is null then
    insert into project_phases(project_id, name, starts, due, sort)
    values (pr, trim(p_name), p_starts, p_due, coalesce(p_sort, (select coalesce(max(sort), 0) + 1 from project_phases where project_id = pr and removed_at is null)))
    returning id into v;
    perform proj_log_add(pr, 'phase', v, 'ضاف مرحلة: ' || trim(p_name));
  else
    update project_phases set name = trim(p_name), starts = p_starts, due = p_due, sort = coalesce(p_sort, sort) where id = p_id;
    v := p_id;
    perform proj_log_add(pr, 'phase', v, 'عدّل مرحلة: ' || trim(p_name));
  end if;
  return v;
end $$;

create or replace function public.milestone_save(p_id bigint, p_project bigint, p_phase bigint, p_title text, p_due date, p_remove boolean default false)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint; pr bigint := p_project;
begin
  if p_id is not null then select project_id into pr from project_milestones where id = p_id and removed_at is null; end if;
  if pr is null then raise exception 'المَعلَم مش موجود'; end if;
  if not proj_mgr(pr) then raise exception 'مدير المشروع بس اللي يحدد المعالم'; end if;
  if p_remove then
    update project_milestones set removed_at = now() where id = p_id;
    perform proj_log_add(pr, 'milestone', p_id, 'شال مَعلَم');
    return p_id;
  end if;
  if p_phase is not null and not exists (select 1 from project_phases where id = p_phase and project_id = pr and removed_at is null) then
    raise exception 'المرحلة مش تبع المشروع ده';
  end if;
  if p_id is null then
    insert into project_milestones(project_id, phase_id, title, due) values (pr, p_phase, trim(p_title), p_due) returning id into v;
    perform proj_log_add(pr, 'milestone', v, 'ضاف مَعلَم: ' || trim(p_title));
  else
    update project_milestones set phase_id = p_phase, title = trim(p_title), due = p_due where id = p_id;
    v := p_id;
    perform proj_log_add(pr, 'milestone', v, 'عدّل مَعلَم: ' || trim(p_title));
  end if;
  return v;
end $$;

create or replace function public.milestone_reach(p_id bigint, p_reached boolean, p_note text default '') returns void
language plpgsql security definer set search_path = public as $$
declare ms project_milestones; open_n int; m record;
begin
  select * into ms from project_milestones where id = p_id and removed_at is null;
  if ms.id is null then raise exception 'المَعلَم مش موجود'; end if;
  if not proj_mgr(ms.project_id) then raise exception 'مدير المشروع بس'; end if;
  if p_reached then
    select count(*) into open_n from project_deliverables where phase_id = ms.phase_id and ms.phase_id is not null and removed_at is null and status <> 'accepted';
    if open_n > 0 and coalesce(trim(p_note), '') = '' then
      raise exception 'لسه فيه % مخرج في المرحلة دي ماتقبلش — اكتب سبب لو هتعلّمه اتحقق برضه', open_n;
    end if;
    update project_milestones set reached_at = now(), reached_by = auth.uid(), note = coalesce(trim(p_note), '') where id = p_id;
    perform proj_log_add(ms.project_id, 'milestone', p_id, 'اتحقق المَعلَم: ' || ms.title);
    for m in select user_id from project_members where project_id = ms.project_id and removed_at is null loop
      perform proj_tell(ms.project_id, m.user_id, '🏁 اتحقق مَعلَم في المشروع', ms.title || '.');
    end loop;
  else
    update project_milestones set reached_at = null, reached_by = null, note = coalesce(trim(p_note), '') where id = p_id;
    perform proj_log_add(ms.project_id, 'milestone', p_id, 'رجّع المَعلَم مش متحقق: ' || ms.title);
  end if;
end $$;

-- deliverable_save بقى ياخد المرحلة
drop function if exists public.deliverable_save(bigint, bigint, text, text, uuid, date, int);
create or replace function public.deliverable_save(p_id bigint, p_project bigint, p_title text, p_details text, p_assignee uuid, p_due date, p_sort int default null, p_phase bigint default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint; old uuid; pr bigint := p_project;
begin
  if p_id is not null then select project_id, assignee into pr, old from project_deliverables where id = p_id and removed_at is null; end if;
  if pr is null then raise exception 'المخرج مش موجود'; end if;
  if not proj_mgr(pr) then raise exception 'مدير المشروع بس اللي يحدد المخرجات'; end if;
  if p_assignee is not null and not exists (select 1 from project_members where project_id = pr and user_id = p_assignee and role in ('manager','member') and removed_at is null) then
    raise exception 'المسؤول لازم يكون في فريق المشروع (مدير أو عضو)';
  end if;
  if p_phase is not null and not exists (select 1 from project_phases where id = p_phase and project_id = pr and removed_at is null) then
    raise exception 'المرحلة مش تبع المشروع ده';
  end if;
  if p_id is null then
    insert into project_deliverables(project_id, phase_id, title, details, assignee, due, sort)
    values (pr, p_phase, trim(p_title), coalesce(trim(p_details), ''), p_assignee, p_due, coalesce(p_sort, (select coalesce(max(sort), 0) + 1 from project_deliverables where project_id = pr)))
    returning id into v;
    perform proj_log_add(pr, 'deliverable', v, 'ضاف مخرج: ' || trim(p_title));
  else
    update project_deliverables set phase_id = p_phase, title = trim(p_title), details = coalesce(trim(p_details), ''), assignee = p_assignee, due = p_due, sort = coalesce(p_sort, sort) where id = p_id;
    v := p_id;
    perform proj_log_add(pr, 'deliverable', v, 'عدّل مخرج: ' || trim(p_title));
  end if;
  if p_assignee is not null and p_assignee is distinct from old then
    perform proj_tell(pr, p_assignee, '🎯 مطلوب منك تسلّم', trim(p_title) || coalesce(' — آخر ميعاد ' || to_char(p_due, 'DD/MM'), '') || '.');
  end if;
  return v;
end $$;

-- قايمة المشاريع + المرحلة الحالية والمَعلَم الجاي
drop function if exists public.projects_list(boolean);
create or replace function public.projects_list(p_all boolean default false) returns table (
  id bigint, name text, goal text, dept text, status text, starts date, due date, my_role text, managers text,
  members int, d_total int, d_done int, d_waiting int, d_late int, t_open int, t_late int, last_at timestamptz, progress int,
  phase text, phases int, next_ms text, next_ms_due date, ms_late int)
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
       from project_deliverables d where d.project_id = p.id and d.removed_at is null),
    -- المرحلة الحالية = أول مرحلة (بالترتيب) لسه فيها مخرج ماتقبلش، وإلا اللي التاريخ النهارده جواها
    (select ph.name from project_phases ph where ph.project_id = p.id and ph.removed_at is null
       and (exists (select 1 from project_deliverables d where d.phase_id = ph.id and d.removed_at is null and d.status <> 'accepted')
            or (current_date between coalesce(ph.starts, current_date) and coalesce(ph.due, current_date)))
     order by ph.sort, ph.id limit 1),
    (select count(*)::int from project_phases ph where ph.project_id = p.id and ph.removed_at is null),
    (select ms.title from project_milestones ms where ms.project_id = p.id and ms.removed_at is null and ms.reached_at is null order by ms.due nulls last, ms.id limit 1),
    (select ms.due from project_milestones ms where ms.project_id = p.id and ms.removed_at is null and ms.reached_at is null order by ms.due nulls last, ms.id limit 1),
    (select count(*)::int from project_milestones ms where ms.project_id = p.id and ms.removed_at is null and ms.reached_at is null and ms.due < current_date)
  from projects p
  where proj_see(p.id) and (p_all and proj_all() or exists (select 1 from project_members m where m.project_id = p.id and m.user_id = auth.uid() and m.removed_at is null))
  order by p.status <> 'active', p.due nulls last, p.id desc
$$;
