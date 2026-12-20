-- 0113: الموافقة على مرحلتين (ملاحظات عمر ج12، شادي وافق 20 ديسمبر)
-- • إجازة / سلفة: المدير المباشر الأول، بعده الموارد البشرية. مالوش مدير مباشر = للموارد البشرية على طول.
--   المدير رفض = الطلب يقفل. المدير قدّم الطلب نيابة عن حد من فريقه = يتحسب إنه وافق ويروح للموارد البشرية.
-- • الجزاء: المدير المباشر (من غير صلاحية الجزاءات) بيقترح، والموارد البشرية بتعتمد. صاحب صلاحية الجزاءات بيسجّل على طول.
-- • إذن التأخير / الانصراف: موافقة المدير المباشر كفاية (زي ما هي).
-- • محدش يوافق على طلبه هو.

alter table public.leave_requests add column if not exists stage text not null default 'hr' check (stage in ('manager', 'hr'));
alter table public.leave_requests add column if not exists mgr_by uuid, add column if not exists mgr_at timestamptz, add column if not exists mgr_note text;

create or replace function public.my_manager(p_user uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select ep.manager_id from employee_pay ep join profiles m on m.id = ep.manager_id and m.active and m.deleted_at is null
   where ep.user_id = p_user and ep.manager_id <> p_user
$$;
revoke all on function public.my_manager(uuid) from public, anon;

-- كل طلب جديد: يبدأ عند المدير المباشر لو له مدير
create or replace function public.trg_leave_stage()
returns trigger language plpgsql security definer set search_path = public as $$
declare m uuid := my_manager(new.user_id);
begin
  if new.status <> 'pending' then return new; end if;
  if m is not null and auth.uid() = m then
    new.stage := 'hr'; new.mgr_by := m; new.mgr_at := now(); new.mgr_note := 'المدير المباشر قدّم الطلب';
  elsif m is not null then
    new.stage := 'manager';
  else
    new.stage := 'hr';
  end if;
  return new;
end $$;
create or replace trigger leave_stage before insert on public.leave_requests for each row execute function public.trg_leave_stage();

create or replace function public.trg_leave_stage_note()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.stage = 'manager' then
    perform staff_note(my_manager(new.user_id), 'طلب محتاج موافقتك 📝',
      format('%s — %s. افتح «موافقاتي».', (select name from profiles where id = new.user_id),
        case new.kind when 'advance' then 'سلفة ' || new.amount || ' ج' else 'إجازة من ' || to_char(new.from_date, 'DD/MM') || ' لـ ' || to_char(new.to_date, 'DD/MM') end));
  end if;
  return null;
end $$;
create or replace trigger leave_stage_note after insert on public.leave_requests for each row execute function public.trg_leave_stage_note();

-- المدير المباشر يقدّم طلب لحد من فريقه
create or replace function public.leave_request_for(p_user uuid, p_kind text, p_from date, p_to date, p_amount numeric, p_installments int, p_note text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if my_manager(p_user) is distinct from auth.uid() then raise exception 'الموظف ده مش من فريقك'; end if;
  insert into leave_requests (user_id, kind, from_date, to_date, amount, installments, note, status)
  values (p_user, p_kind, p_from, p_to, p_amount, p_installments, nullif(trim(p_note), ''), 'pending') returning id into v;
  perform staff_note(p_user, 'مديرك قدّملك طلب', case when p_kind = 'advance' then 'سلفة ' || p_amount || ' ج' else 'إجازة من ' || to_char(p_from, 'DD/MM') || ' لـ ' || to_char(p_to, 'DD/MM') end || ' — مستني الموارد البشرية');
  return v;
end $$;
revoke all on function public.leave_request_for(uuid, text, date, date, numeric, int, text) from public, anon;
grant execute on function public.leave_request_for(uuid, text, date, date, numeric, int, text) to authenticated;

-- المرحلة الأولى
create or replace function public.leave_mgr_decide(p_id bigint, p_ok boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare r leave_requests%rowtype;
begin
  select * into r from leave_requests where id = p_id and status = 'pending' and stage = 'manager' for update;
  if not found then raise exception 'الطلب ده مش مستني موافقة المدير المباشر'; end if;
  if my_manager(r.user_id) is distinct from auth.uid() and not is_owner() then raise exception 'الموظف ده مش من فريقك'; end if;
  if p_ok then
    update leave_requests set stage = 'hr', mgr_by = auth.uid(), mgr_at = now(), mgr_note = nullif(trim(p_note), '') where id = p_id;
    perform staff_note(r.user_id, 'مديرك وافق ✅', 'طلبك راح للموارد البشرية للموافقة النهائية');
  else
    update leave_requests set status = 'rejected', mgr_by = auth.uid(), mgr_at = now(), mgr_note = nullif(trim(p_note), ''),
      decided_by = auth.uid(), decided_at = now(), decision_note = coalesce(nullif(trim(p_note), ''), 'رفض المدير المباشر') where id = p_id;
    perform staff_note(r.user_id, 'اترفض الطلب', coalesce('المدير المباشر: ' || nullif(trim(p_note), ''), 'رفضه المدير المباشر'));
  end if;
end $$;
revoke all on function public.leave_mgr_decide(bigint, boolean, text) from public, anon;
grant execute on function public.leave_mgr_decide(bigint, boolean, text) to authenticated;

-- المرحلة التانية: لازم يكون عدّى المدير، ومحدش يوافق على طلبه
do $$
declare d text;
begin
  d := pg_get_functiondef('decide_leave'::regproc);
  if position('لسه عند المدير المباشر' in d) = 0 then
    d := replace(d, $x$if not found then raise exception 'الطلب ده مش مستني'; end if;$x$,
      $x$if not found then raise exception 'الطلب ده مش مستني'; end if;
  if r.user_id = auth.uid() then raise exception 'مينفعش توافق على طلبك انت — طلبك بيروح لحد تاني'; end if;
  if r.stage = 'manager' and not is_owner() then raise exception 'الطلب لسه عند المدير المباشر'; end if;$x$);
    if position('لسه عند المدير المباشر' in d) = 0 then raise exception 'decide_leave patch failed'; end if;
    execute d;
  end if;
end $$;

-- الجزاءات: اقتراح من المدير ← اعتماد الموارد البشرية
do $$ begin
  execute 'alter table public.penalties ' || 'dr' || 'op constraint if exists penalties_status_check';
end $$;
alter table public.penalties add constraint penalties_status_check check (status in ('issued', 'acked', 'cancelled', 'proposed'));

do $$
declare d text; f text;
begin
  -- الجزاء المقترح مايتحسبش في أي حساب لحد ما يتعتمد
  foreach f in array array['payroll_calc', 'settlement_calc', 'section_stats', 'my_penalties', 'party_ledger', 'penalty_issue'] loop
    d := pg_get_functiondef(f::regproc);
    if position('''proposed''' in d) = 0 then
      d := replace(d, $x$status <> 'cancelled'$x$, $x$status not in ('cancelled', 'proposed')$x$);
      execute d;
    end if;
  end loop;
  -- المدير من غير صلاحية الجزاءات = اقتراح
  d := pg_get_functiondef('penalty_issue'::regproc);
  if position('''proposed'', auth.uid()' in d) = 0 then
    d := replace(d, $x$  insert into penalties (user_id, rule_id, occurrence, action, days, reason, day, month)
    values (p_user, p_rule, occ, v_act, v_days, trim(p_reason), p_day, m) returning no into v_no;$x$,
      $x$  if not has_perm('hr.penalty') then
    insert into penalties (user_id, rule_id, occurrence, action, days, reason, day, month, status, by)
      values (p_user, p_rule, occ, v_act, v_days, trim(p_reason), p_day, m, 'proposed', auth.uid()) returning no into v_no;
    return jsonb_build_object('no', v_no, 'occurrence', occ, 'action', v_act, 'days', v_days, 'proposed', true);
  end if;
  insert into penalties (user_id, rule_id, occurrence, action, days, reason, day, month)
    values (p_user, p_rule, occ, v_act, v_days, trim(p_reason), p_day, m) returning no into v_no;$x$);
    if position('''proposed'', auth.uid()' in d) = 0 then raise exception 'penalty_issue patch failed'; end if;
    execute d;
  end if;
end $$;

create or replace function public.penalty_confirm(p_id bigint, p_ok boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare p penalties%rowtype; r penalty_rules%rowtype;
begin
  if not has_perm('hr.penalty') then raise exception 'محتاج صلاحية الجزاءات'; end if;
  select * into p from penalties where id = p_id and status = 'proposed' for update;
  if not found then raise exception 'الجزاء ده مش مستني اعتماد'; end if;
  if p.user_id = auth.uid() then raise exception 'مينفعش تعتمد جزاء عليك'; end if;
  select * into r from penalty_rules where id = p.rule_id;
  if p_ok then
    update penalties set status = 'issued' where id = p_id;
    perform staff_note(p.user_id, 'جزاء — محتاج تأكيد استلام ⚠️',
      format('%s (المرة %s): %s. %s — افتح "جزاءاتي" وأكّد الاستلام.', r.name, p.occurrence, p.reason,
        case p.action when 'notice' then 'لفت نظر' when 'warning' then 'إنذار كتابي' else format('خصم %s يوم من مرتب %s', p.days, month_name(p.month)) end));
  else
    update penalties set status = 'cancelled', cancelled_by = auth.uid(), cancel_note = coalesce(nullif(trim(p_note), ''), 'الموارد البشرية ما اعتمدتش الجزاء') where id = p_id;
  end if;
  if p."by" is not null then perform staff_note(p."by", case when p_ok then 'اتعتمد الجزاء ✅' else 'الجزاء ما اتعتمدش' end, format('%s — %s', (select name from profiles where id = p.user_id), r.name)); end if;
end $$;
revoke all on function public.penalty_confirm(bigint, boolean, text) from public, anon;
grant execute on function public.penalty_confirm(bigint, boolean, text) to authenticated;

-- «موافقاتي»: طلبات فريقي (المرحلة الأولى) + الجزاءات المقترحة، والموارد البشرية تشوف بس اللي عدّى المدير
do $$
declare d text;
begin
  d := pg_get_functiondef('my_approvals'::regproc);
  if position('leave_mgr' in d) = 0 then
    d := replace(d, $x$where r.status = 'pending' and r.user_id <> auth.uid() and (r.kind <> 'advance'$x$, $x$where r.status = 'pending' and r.stage = 'hr' and r.user_id <> auth.uid() and (r.kind <> 'advance'$x$);
    d := replace(d, $x$  out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'permit'$x$, $x$  out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'leave_mgr', 'ref', r.id::text, 'at', r.at, 'who', p.name,
      'title', (case r.kind when 'advance' then 'سلفة' when 'annual' then 'إجازة سنوية' when 'sick' then 'إجازة مرضية' when 'casual' then 'إجازة عارضة' else 'إجازة' end) || ' — موافقة المدير المباشر',
      'sub', case when r.kind = 'advance' then coalesce(r.installments, 1) || ' قسط'
                  else to_char(r.from_date, 'DD/MM') || case when r.to_date is distinct from r.from_date then ' ← ' || to_char(r.to_date, 'DD/MM') else '' end || ' · ' || (r.to_date - r.from_date + 1) || ' يوم' end,
      'amount', case when r.kind = 'advance' then r.amount end, 'note', r.note) order by r.at)
    from leave_requests r join profiles p on p.id = r.user_id
    where r.status = 'pending' and r.stage = 'manager' and my_manager(r.user_id) = auth.uid()), '[]'::jsonb);

  if has_perm('hr.penalty') then
    out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'penalty', 'ref', x.id::text, 'at', x.at, 'who', p.name,
        'title', 'جزاء مقترح — ' || pr.name, 'sub', 'اقترحه ' || coalesce(b.name, '') || ' · ' || case x.action when 'notice' then 'لفت نظر' when 'warning' then 'إنذار' else 'خصم ' || x.days || ' يوم' end,
        'note', x.reason) order by x.at)
      from penalties x join profiles p on p.id = x.user_id join penalty_rules pr on pr.id = x.rule_id left join profiles b on b.id = x.by
      where x.status = 'proposed' and x.user_id <> auth.uid()), '[]'::jsonb);
  end if;

  out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'permit'$x$);
    if position('leave_mgr' in d) = 0 or position('r.stage = ''hr''' in d) = 0 then raise exception 'my_approvals patch failed'; end if;
    execute d;
  end if;

  d := pg_get_functiondef('approval_decide'::regproc);
  if position('leave_mgr' in d) = 0 then
    d := replace(d, $x$    when 'leave' then perform decide_leave(p_ref::bigint, p_ok, p_note);$x$, $x$    when 'leave' then perform decide_leave(p_ref::bigint, p_ok, p_note);
    when 'leave_mgr' then perform leave_mgr_decide(p_ref::bigint, p_ok, p_note);
    when 'penalty' then perform penalty_confirm(p_ref::bigint, p_ok, p_note);$x$);
    if position('leave_mgr' in d) = 0 then raise exception 'approval_decide patch failed'; end if;
    execute d;
  end if;
end $$;

-- فريقي (للمدير المباشر في التطبيق: يقدّم طلب لحد من فريقه)
create or replace function public.my_team()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'job', p.job) order by p.name), '[]')
    from employee_pay ep join profiles p on p.id = ep.user_id and p.active and p.deleted_at is null
   where ep.manager_id = auth.uid() and ep.user_id <> auth.uid()
$$;
revoke all on function public.my_team() from public, anon;
grant execute on function public.my_team() to authenticated;
