-- 0099: «موافقاتي» — كل حاجة مستنية موافقة الشخص ده في قايمة واحدة (لتطبيق الموظفين)، وقرار بضغطة.
-- القايمة بتعرض بس اللي الشخص يقدر يوافق عليه (صلاحيته وحدّه)، والقرار بيعدّي على نفس دوال الموافقة الموجودة.

create or replace function public.my_approvals() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb := '[]'::jsonb; lim numeric; appr text := coalesce(replenish_cfg()->>'approve', 'none');
begin
  if not is_staff() then return out; end if;

  -- الإجازات والسلف
  lim := perm_limit('hr.leaves');
  if lim is distinct from -1 then
    out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'leave', 'ref', r.id::text, 'at', r.at, 'who', p.name,
        'title', case r.kind when 'advance' then 'سلفة' when 'annual' then 'إجازة سنوية' when 'sick' then 'إجازة مرضية' when 'casual' then 'إجازة عارضة' else 'إجازة' end,
        'sub', case when r.kind = 'advance' then coalesce(r.installments, 1) || ' قسط'
                    else to_char(r.from_date, 'DD/MM') || case when r.to_date is distinct from r.from_date then ' ← ' || to_char(r.to_date, 'DD/MM') else '' end || ' · ' || (r.to_date - r.from_date + 1) || ' يوم' end,
        'amount', case when r.kind = 'advance' then r.amount end, 'note', r.note) order by r.at)
      from leave_requests r join profiles p on p.id = r.user_id
      where r.status = 'pending' and r.user_id <> auth.uid() and (r.kind <> 'advance' or lim is null or r.amount <= lim)), '[]'::jsonb);
  end if;

  -- أذون التأخير والانصراف بدري
  out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'permit', 'ref', a.id::text, 'at', a.at, 'who', p.name,
      'title', case when a.kind = 'early' then 'إذن انصراف مبكر' else 'إذن تأخير' end,
      'sub', to_char(a.day, 'DD/MM') || coalesce(' · الساعة ' || to_char(a.at_time, 'HH24:MI'), ''), 'note', a.reason, 'opt', 'paid') order by a.at)
    from attendance_permits a join profiles p on p.id = a.user_id
    where a.status = 'pending' and a.user_id <> auth.uid() and (manages(a.user_id) or has_perm('hr.attendance'))), '[]'::jsonb);

  -- حضور محتاج موافقة (بعيد عن الموقع، موبايل جديد…)
  if has_perm('hr.attendance') then
    out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'attendance', 'ref', a.id::text, 'at', a.at, 'who', p.name,
        'title', case when a.kind = 'out' then 'تسجيل انصراف' else 'تسجيل حضور' end,
        'sub', coalesce(l.name, '') || coalesce(' · بعيد ' || a.distance_m || ' م', '') || coalesce(' · ' || array_to_string(a.flags, '، '), ''), 'note', a.report) order by a.at)
      from attendance a join profiles p on p.id = a.user_id left join locations l on l.id = a.location_id
      where a.status = 'pending' and a.user_id <> auth.uid()), '[]'::jsonb);
  end if;

  -- مصروفات
  lim := perm_limit('acc.approve');
  if lim is distinct from -1 then
    out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'expense', 'ref', e.id::text, 'at', e.at, 'who', p.name,
        'title', 'مصروف' || coalesce(' — ' || c.name, ''), 'sub', coalesce(l.name, ''), 'amount', e.amount, 'note', e.note, 'photo', e.photo is not null) order by e.at)
      from expenses e left join profiles p on p.id = e.by left join expense_categories c on c.id = e.category_id left join locations l on l.id = e.location_id
      where e.status = 'pending' and e.by is distinct from auth.uid() and (lim is null or e.amount <= lim)), '[]'::jsonb);
  end if;

  -- مصروف من العهدة
  lim := perm_limit('col.approve');
  if lim is distinct from -1 then
    out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'custody', 'ref', m.id::text, 'at', m.at, 'who', p.name,
        'title', 'مصروف عهدة' || coalesce(' — ' || c.name, ''), 'sub', 'رقم ' || m.no, 'amount', m.amount, 'note', m.note, 'photo', m.photo is not null) order by m.at)
      from custody_moves m join profiles p on p.id = m.user_id left join expense_categories c on c.id = m.category_id
      where m.kind = 'spend' and m.status = 'pending' and m.user_id <> auth.uid() and (lim is null or m.amount <= lim)), '[]'::jsonb);
  end if;

  -- تجاوزات (استلام برّه المواصفة…)
  out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'override', 'ref', o.id::text, 'at', o.requested_at, 'who', p.name,
      'title', case o.kind when 'recv' then 'تجاوز في الاستلام' else 'طلب تجاوز' end, 'sub', coalesce(o.ref, ''), 'amount', o.value, 'note', o.reason, 'need_note', true) order by o.requested_at)
    from override_requests o left join profiles p on p.id = o.requested_by
    where o.status = 'pending' and o.requested_by is distinct from auth.uid() and can_override(o.kind, o.value)), '[]'::jsonb);

  -- تسليمات المشاريع
  out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'deliverable', 'ref', s.id::text, 'at', s.at, 'who', p.name,
      'title', 'تسليم: ' || d.title, 'sub', pr.name, 'note', s.note, 'link', s.link, 'need_note_reject', true) order by s.at)
    from project_submissions s join project_deliverables d on d.id = s.deliverable_id and d.removed_at is null
    join projects pr on pr.id = d.project_id and pr.status not in ('cancelled', 'done') left join profiles p on p.id = s.by
    where s.decision is null and s.by is distinct from auth.uid() and proj_mgr(d.project_id)
      and s.id = (select max(x.id) from project_submissions x where x.deliverable_id = d.id)), '[]'::jsonb);

  -- أسعار اتغيّرت من الاستلام ومستنية موافقة
  if has_perm('prices.edit') then
    out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'price', 'ref', c.id::text, 'at', c.at, 'who', null,
        'title', 'سعر جديد: ' || i.name, 'sub', coalesce(l.name, 'كل الفروع') || ' · كان ' || c.old_price || ' ج', 'amount', c.new_price) order by c.at)
      from price_changes c join items i on i.id = c.item_id left join locations l on l.id = c.location_id where c.status = 'pending'), '[]'::jsonb);
  end if;

  -- طلبات الفروع (لو الاعتماد مطلوب) — كل فرع وعربية في سطر واحد
  if appr <> 'none' and has_perm('replenish.approve') then
    out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'replenish', 'ref', g.loc || '|' || g.trip_at, 'at', g.at, 'who', null,
        'title', 'طلب فرع ' || g.name, 'sub', g.n || ' صنف · عربية ' || to_char(g.trip_at at time zone 'Africa/Cairo', 'DD/MM HH24:MI'), 'note', g.lines) order by g.trip_at)
      from (select r.loc, l.name, r.trip_at, min(r.created_at) at, count(*) n,
              string_agg(i.name || ' ' || trim(to_char(r.qty, 'FM999990.###')) || ' ' || i.unit || case when r.manual_qty is not null then ' (يدوي)' else '' end, '، ' order by i.name) lines
            from branch_requests r join locations l on l.id = r.loc join items i on i.id = r.item_id
            where r.status = 'open' group by 1, 2, 3) g), '[]'::jsonb);
  end if;

  return (select coalesce(jsonb_agg(x order by (x->>'at')), '[]'::jsonb) from jsonb_array_elements(out) x);
end $$;

-- قرار واحد لأي نوع: p_opt = للإذن «من غير خصم»
create or replace function public.approval_decide(p_kind text, p_ref text, p_ok boolean, p_note text default null, p_opt boolean default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_loc text; tat timestamptz; r record;
begin
  if not is_staff() then raise exception 'غير مسموح'; end if;
  case p_kind
    when 'leave' then perform decide_leave(p_ref::bigint, p_ok, p_note);
    when 'permit' then perform permit_decide(p_ref::bigint, p_ok, coalesce(p_opt, true));
    when 'attendance' then perform decide_attendance(p_ref::bigint, p_ok, p_note);
    when 'expense' then perform decide_expense(p_ref::bigint, p_ok, p_note);
    when 'custody' then perform custody_decide(p_ref::bigint, p_ok, p_note);
    when 'override' then perform decide_override(p_ref::bigint, p_ok, p_note);
    when 'deliverable' then perform deliverable_decide(p_ref::bigint, p_ok, p_note);
    when 'price' then perform decide_price_change(p_ref::bigint, p_ok, null);
    when 'replenish' then
      v_loc := split_part(p_ref, '|', 1); tat := split_part(p_ref, '|', 2)::timestamptz;
      for r in select id from branch_requests where branch_requests.loc = v_loc and trip_at = tat and status = 'open' loop
        if p_ok then perform replenish_set(r.id, 'approve', null, null);
        else perform replenish_set(r.id, 'cancel', null, coalesce(nullif(trim(p_note), ''), 'رفض من موافقاتي')); end if;
      end loop;
    else raise exception 'نوع غير معروف';
  end case;
end $$;

revoke execute on function public.my_approvals() from anon;
revoke execute on function public.approval_decide(text, text, boolean, text, boolean) from anon;
