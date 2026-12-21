-- 0126: التقويم يعرض الوردية المعتادة (من بيانات المرتب) لو مفيش خطة لليوم، والعطلات الرسمية/الهدايا، وراحة الأيام المرنة
create or replace function my_cal_shifts(p_user uuid, p_from date, p_to date)
returns table (d date, tm time, kind text, title text, sub text)
language plpgsql stable security definer set search_path = public as $$
declare e record; g date; pl shift_plans%rowtype; has_pl boolean; cd company_days%rowtype; v_fx numeric; dh numeric; brk numeric; st time; en time;
begin
  select ep.shift_start, ep.rest_day, p.home_loc, p.name into e from profiles p left join employee_pay ep on ep.user_id = p.id where p.id = p_user;
  select coalesce((value->>'day_hours')::numeric, 8), coalesce((value->>'break_min')::numeric, 0) into dh, brk from settings where key = 'hr.payroll';
  v_fx := att_flex(p_user);
  for g in select generate_series(p_from, p_to, interval '1 day')::date loop
    select * into pl from shift_plans where user_id = p_user and day = g; has_pl := found;
    if exists (select 1 from leave_requests r where r.user_id = p_user and r.status = 'approved' and r.kind <> 'advance' and g between r.from_date and coalesce(r.to_date, r.from_date)) then continue; end if;
    if (has_pl and pl.off) or (not has_pl and e.rest_day is not null and e.rest_day >= 0 and extract(dow from g) = e.rest_day) then
      d := g; tm := null; kind := 'off'; title := 'راحة'; sub := null; return next; continue;
    end if;
    cd := company_day_for(p_user, e.home_loc, g);
    if cd.id is not null then
      d := g; tm := null; kind := 'off'; title := coalesce(cd.name, case when cd.kind = 'holiday' then 'إجازة رسمية' else 'يوم هدية' end); sub := null; return next; continue;
    end if;
    st := coalesce(case when has_pl then pl.start_at end, e.shift_start);
    if coalesce(case when has_pl then pl.flex_hours end, v_fx) is not null and not (has_pl and pl.start_at is not null) then
      d := g; tm := null; kind := 'shift'; title := 'الوردية'; sub := 'مرن ' || trim(to_char(coalesce(case when has_pl then pl.flex_hours end, v_fx), 'FM90.##')) || ' ساعات'; return next; continue;
    end if;
    st := coalesce(st, '09:00');
    en := coalesce(case when has_pl then pl.end_at end, st + make_interval(mins => (dh * 60 + brk)::int));
    d := g; tm := st; kind := 'shift'; title := 'الوردية';
    sub := to_char(st, 'HH12:MI') || ' ← ' || to_char(en, 'HH12:MI') || coalesce(' · ' || (select name from locations where id = coalesce(case when has_pl then pl.location_id end, e.home_loc)), '');
    return next;
  end loop;
end $$;
revoke all on function my_cal_shifts(uuid, date, date) from public, anon, authenticated;

create or replace function my_calendar(p_from date, p_to date)
returns jsonb language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() u),
  items as (
    select t.due_day d, t.due_time tm, 'todo' kind, t.id, t.title, coalesce(t.note, t.from_text) sub, t.done_at is not null done, null::bigint project_id,
           (t.done_at is null and t.due_day < (now() at time zone 'Africa/Cairo')::date) late
      from todos t, me where t.user_id = me.u and t.deleted_at is null and t.due_day between p_from and p_to
    union all
    select k.due, null, 'task', k.id, k.title, p.name, k.done_at is not null, p.id, (k.done_at is null and k.due < (now() at time zone 'Africa/Cairo')::date)
      from project_tasks k join projects p on p.id = k.project_id, me
     where k.assignee = me.u and k.removed_at is null and p.status = 'active' and k.due between p_from and p_to
    union all
    select d.due, null, 'deliverable', d.id, d.title, p.name || ' · ' || case d.status when 'accepted' then 'اتقبل' when 'submitted' then 'مستني المراجعة' when 'returned' then 'رجع للتعديل' else 'مطلوب تسليمه' end,
           d.status in ('accepted','submitted'), p.id, (d.status not in ('accepted','submitted') and d.due < (now() at time zone 'Africa/Cairo')::date)
      from project_deliverables d join projects p on p.id = d.project_id, me
     where d.assignee = me.u and d.removed_at is null and p.status = 'active' and d.due between p_from and p_to
    union all
    select x.d, x.tm, x.kind, null, x.title, x.sub, false, null, false from me, my_cal_shifts(me.u, p_from, p_to) x
    union all
    select g::date, null, 'leave', r.id,
           case when r.auto_rest then 'راحة' else case r.kind when 'annual' then 'إجازة سنوية' when 'casual' then 'إجازة عارضة' when 'sick' then 'إجازة مرضي' else 'إجازة' end end,
           case when r.status = 'pending' then 'مستنية الموافقة' end, false, null, false
      from leave_requests r, me, generate_series(greatest(r.from_date, p_from), least(coalesce(r.to_date, r.from_date), p_to), interval '1 day') g
     where r.user_id = me.u and r.kind <> 'advance' and r.status in ('approved','pending')
       and r.from_date <= p_to and coalesce(r.to_date, r.from_date) >= p_from
  )
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('d', d, 'tm', to_char(tm, 'HH24:MI'), 'kind', kind, 'id', id, 'title', title, 'sub', sub, 'done', done, 'project_id', project_id, 'late', late)
                       order by d, kind in ('shift','off','leave') desc, tm nulls last, id) from items), '[]'::jsonb),
    -- المهام اللي ملهاش يوم + المتأخرة من قبل الفترة
    'undated', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'sub', coalesce(t.note, t.from_text), 'd', t.due_day, 'tm', to_char(t.due_time, 'HH24:MI'), 'late', t.due_day is not null) order by t.due_day nulls last, t.id)
                         from todos t, me where t.user_id = me.u and t.deleted_at is null and t.done_at is null
                          and (t.due_day is null or (t.due_day < p_from and t.due_day < (now() at time zone 'Africa/Cairo')::date))), '[]'::jsonb)
  )
$$;

