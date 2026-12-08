-- ============ 0078 المشاريع v2 (شادي ٨ ديسمبر: «التصميم مش سلس… صممه كأحسن برنامج إدارة مشاريع») ============
-- لون لكل مشروع، أولوية لكل مخرج، وفتح المشروع كله في خطوة واحدة (البيانات + الفريق بأدوارهم + المراحل + المخرجات)
-- من project_create_full — كله في نفس الـtransaction (لو حاجة غلط مفيش حاجة بتتحفظ).

alter table public.projects add column if not exists color text not null default '#f5c800';
alter table public.project_deliverables add column if not exists priority text not null default 'normal';
do $$ begin
  alter table public.project_deliverables add constraint project_deliverables_priority check (priority in ('low','normal','high','urgent'));
exception when duplicate_object then null; end $$;

create or replace function public.project_style(p_id bigint, p_color text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not proj_mgr(p_id) then raise exception 'مدير المشروع بس'; end if;
  if p_color !~ '^#[0-9a-fA-F]{6}$' then raise exception 'لون غلط'; end if;
  update projects set color = p_color where id = p_id;
end $$;

create or replace function public.deliverable_priority(p_id bigint, p_priority text) returns void language plpgsql security definer set search_path = public as $$
declare pr bigint;
begin
  select project_id into pr from project_deliverables where id = p_id and removed_at is null;
  if pr is null or not proj_mgr(pr) then raise exception 'مدير المشروع بس'; end if;
  if p_priority not in ('low','normal','high','urgent') then raise exception 'أولوية غلط'; end if;
  update project_deliverables set priority = p_priority where id = p_id;
  perform proj_log_add(pr, 'deliverable', p_id, 'غيّر الأولوية');
end $$;

-- p: {name, goal, dept, starts, due, color, members:[{user, role}], phases:[name…], deliverables:[{title, details, assignee, due, phase (رقم المرحلة من 0), priority}]}
create or replace function public.project_create_full(p jsonb) returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint; m jsonb; d jsonb; ph text; ids bigint[] := '{}'; x bigint; i int := 0;
begin
  v := project_save(null, p->>'name', p->>'goal', p->>'dept', nullif(p->>'starts', '')::date, nullif(p->>'due', '')::date, null);
  if coalesce(p->>'color', '') ~ '^#[0-9a-fA-F]{6}$' then update projects set color = p->>'color' where id = v; end if;
  for m in select * from jsonb_array_elements(coalesce(p->'members', '[]')) loop
    if (m->>'user')::uuid is distinct from auth.uid() then
      perform project_member_set(v, (m->>'user')::uuid, coalesce(nullif(m->>'role', ''), 'member'));
    end if;
  end loop;
  for ph in select jsonb_array_elements_text(coalesce(p->'phases', '[]')) loop
    i := i + 1;
    if length(trim(ph)) > 1 then
      x := phase_save(null, v, ph, null, null, i, false);
      ids := ids || x;
    end if;
  end loop;
  for d in select * from jsonb_array_elements(coalesce(p->'deliverables', '[]')) loop
    if length(trim(coalesce(d->>'title', ''))) > 1 then
      x := deliverable_save(null, v, d->>'title', coalesce(d->>'details', ''), nullif(d->>'assignee', '')::uuid, nullif(d->>'due', '')::date, null,
                            case when d->>'phase' ~ '^\d+$' and (d->>'phase')::int < coalesce(array_length(ids, 1), 0) then ids[(d->>'phase')::int + 1] end);
      if d->>'priority' in ('low','high','urgent') then update project_deliverables set priority = d->>'priority' where id = x; end if;
    end if;
  end loop;
  return v;
end $$;
