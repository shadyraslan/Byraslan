-- 0076: deliverable_decide — s."by" (by كلمة محجوزة جوه plpgsql)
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
  perform proj_tell(d.project_id, s."by", case when p_accept then '✅ تسليمك اتقبل' else '↩️ تسليمك رجع لك' end,
    '«' || d.title || '»' || case when coalesce(trim(p_reply), '') <> '' then E'\nالملاحظة: ' || trim(p_reply) else '' end);
end $$;

