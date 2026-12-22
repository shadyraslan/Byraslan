-- 0142 (شادي ٢٣ ديسمبر): مكان لشادي في تطبيقه يدّي فيه جزاءات ومكافآت.
-- الجزاءات بنفس جزاءات اللايحة (penalty_issue) أو جزاء خاص (penalty_issue_custom). المكافأة = إضافة على مرتب الشهر (payroll_adjustments earn) + رسالة للموظف.
create or replace function reward_give(p_user uuid, p_amount numeric, p_reason text)
returns bigint language plpgsql security definer set search_path = public as $$
declare m date := date_trunc('month', (now() at time zone 'Africa/Cairo'))::date; v bigint;
begin
  if not exists (select 1 from profiles where id = auth.uid() and is_owner) then raise exception 'المكافآت من هنا لشادي بس'; end if;
  if exists (select 1 from payroll_runs where month = m and status = 'approved') then m := (m + interval '1 month')::date; end if;
  v := payroll_adjust(p_user, m, 'earn', 'مكافأة', p_amount, p_reason);
  update payroll_adjustments set "by" = auth.uid() where id = v;
  perform staff_note(p_user, '🎉 مكافأة ' || trim(to_char(p_amount, 'FM999G999G990')) || ' ج', trim(p_reason) || E'\nهتنزل مع مرتب ' || to_char(m, 'MM/YYYY') || '.');
  return v;
end $$;

create or replace function founder_discipline()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = auth.uid() and is_owner) then raise exception 'مش مسموح'; end if;
  return jsonb_build_object(
    'rules', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by sort, id) from penalty_rules where active), '[]'),
    'recent', coalesce((select jsonb_agg(x order by x->>'at' desc) from (
        select jsonb_build_object('t', 'penalty', 'id', p.id, 'at', p.at, 'name', pr.name, 'what', penalty_label(p), 'reason', p.reason, 'status', p.status) x
          from penalties p join profiles pr on pr.id = p.user_id where p.status not in ('cancelled') order by p.id desc limit 25) a), '[]')
      || coalesce((select jsonb_agg(jsonb_build_object('t', 'reward', 'id', a.id, 'at', a.at, 'name', pr.name, 'what', 'مكافأة ' || trim(to_char(a.amount, 'FM999G999G990')) || ' ج', 'reason', a.reason, 'status', case when a.cancelled then 'cancelled' else 'issued' end) order by a.id desc)
          from (select * from payroll_adjustments where kind = 'earn' and label = 'مكافأة' order by id desc limit 25) a join profiles pr on pr.id = a.user_id), '[]'));
end $$;
revoke all on function reward_give(uuid, numeric, text), founder_discipline() from public, anon;
grant execute on function reward_give(uuid, numeric, text), founder_discipline() to authenticated;
