-- 0149: شاشة «الفريق والمراحل» في تطبيق المؤسس — قراية أعضاء المشروع ومراحله (التعديل بنفس project_member_set و phase_save).
create or replace function project_team(p bigint)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not proj_see(p) then raise exception 'مش مسموح'; end if;
  return jsonb_build_object(
    'can_edit', proj_mgr(p),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'name', pr.name, 'job', pr.job, 'role', m.role,
        'open', (select count(*) from project_deliverables d where d.project_id = p and d.assignee = m.user_id and d.removed_at is null and d.status not in ('accepted', 'submitted'))) order by case m.role when 'manager' then 0 when 'member' then 1 else 2 end, pr.name)
      from project_members m join profiles pr on pr.id = m.user_id where m.project_id = p and m.removed_at is null), '[]'::jsonb),
    'phases', coalesce((select jsonb_agg(jsonb_build_object('id', ph.id, 'name', ph.name, 'starts', ph.starts, 'due', ph.due, 'sort', ph.sort,
        'total', (select count(*) from project_deliverables d where d.phase_id = ph.id and d.removed_at is null),
        'done', (select count(*) from project_deliverables d where d.phase_id = ph.id and d.removed_at is null and d.status = 'accepted')) order by ph.sort, ph.id)
      from project_phases ph where ph.project_id = p and ph.removed_at is null), '[]'::jsonb));
end $$;
revoke all on function project_team(bigint) from public, anon;
grant execute on function project_team(bigint) to authenticated;
