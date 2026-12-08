-- ============ 0079 المشروع المقفول للقراءة بس (شادي ٩ ديسمبر: «مشروع حالته اتلغى ولسه أقدر أضيف ناس وأكتب… ده مش صح») ============
-- أي مشروع حالته مش «شغال» (متوقف / خلص / اتلغى): مفيش أي إضافة أو تعديل في الفريق والمخرجات والمهام والتسليمات والنقاش
-- والمواعيد والمراحل والمعالم ولا رفع ملفات. الحاجة الوحيدة المسموحة: مدير المشروع يرجّعه «شغال» (project_save).

create or replace function public.proj_live(p bigint) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from projects where id = p and status = 'active')
$$;

create or replace function public.proj_guard_live() returns trigger language plpgsql security definer set search_path = public as $$
declare pr bigint;
begin
  if TG_TABLE_NAME = 'project_submissions' then
    select project_id into pr from project_deliverables where id = new.deliverable_id;
  else
    pr := new.project_id;
  end if;
  if not proj_live(pr) then
    raise exception 'المشروع ده مقفول (%) — رجّعه «شغال» الأول من الإعدادات',
      (select case status when 'paused' then 'متوقف' when 'done' then 'خلص' when 'cancelled' then 'اتلغى' else status end from projects where id = pr);
  end if;
  return new;
end $$;

do $$ declare t text; begin
  foreach t in array array['project_members','project_deliverables','project_tasks','project_submissions','project_messages','project_events','project_phases','project_milestones'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_live', t);
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.proj_guard_live()', t || '_live', t);
  end loop;
end $$;

drop policy if exists projects_files_ins on storage.objects;
create policy projects_files_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'projects' and public.proj_member(public.proj_path(name)) and public.proj_live(public.proj_path(name)));
