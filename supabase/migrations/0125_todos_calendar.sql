-- 0125: مهام كل موظف لنفسه + تقويم بيجمع المهام والمشاريع والورديات والإجازات + تذكير
create table if not exists todos (
  id bigserial primary key,
  user_id uuid not null references profiles(id) default auth.uid(),
  title text not null,
  note text,
  due_day date,
  due_time time,
  done_at timestamptz,
  from_msg bigint references chat_messages(id),
  from_text text,
  remind_1h_at timestamptz,
  remind_at timestamptz,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists todos_user_day on todos (user_id, due_day) where deleted_at is null;
create index if not exists todos_due_open on todos (due_day, due_time) where deleted_at is null and done_at is null;
alter table todos enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'todos' and policyname = 'todos_own') then
    create policy todos_own on todos for select to authenticated using (user_id = auth.uid());
  end if;
end $$;

create table if not exists todo_morning_sent (user_id uuid not null, day date not null, primary key (user_id, day));
alter table todo_morning_sent enable row level security;

-- إضافة أو تعديل مهمة
create or replace function todo_save(p_id bigint, p_title text, p_note text, p_day date, p_time time, p_msg bigint default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_text text; old todos;
begin
  if auth.uid() is null then raise exception 'سجّل دخول الأول'; end if;
  if length(trim(coalesce(p_title, ''))) < 2 then raise exception 'اكتب المهمة'; end if;
  if p_time is not null and p_day is null then raise exception 'اختار اليوم الأول'; end if;
  if p_msg is not null then
    select left(m.body, 300) into v_text from chat_messages m
      join chat_members cm on cm.room_id = m.room_id and cm.user_id = auth.uid() and cm.removed_at is null
     where m.id = p_msg and m.deleted_at is null;
    if not found then raise exception 'الرسالة دي مش عندك'; end if;
  end if;
  if p_id is null then
    insert into todos (user_id, title, note, due_day, due_time, from_msg, from_text)
    values (auth.uid(), trim(p_title), nullif(trim(coalesce(p_note, '')), ''), p_day, p_time, p_msg, v_text)
    returning id into v_id;
  else
    select * into old from todos where id = p_id and user_id = auth.uid() and deleted_at is null;
    if not found then raise exception 'المهمة مش موجودة'; end if;
    update todos set title = trim(p_title), note = nullif(trim(coalesce(p_note, '')), ''), due_day = p_day, due_time = p_time,
      remind_1h_at = case when old.due_day is distinct from p_day or old.due_time is distinct from p_time then null else remind_1h_at end,
      remind_at = case when old.due_day is distinct from p_day or old.due_time is distinct from p_time then null else remind_at end
     where id = p_id;
    v_id := p_id;
  end if;
  return v_id;
end $$;

create or replace function todo_done(p_id bigint, p_done boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update todos set done_at = case when p_done then now() end where id = p_id and user_id = auth.uid() and deleted_at is null;
  if not found then raise exception 'المهمة مش موجودة'; end if;
end $$;

create or replace function todo_remove(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  update todos set deleted_at = now() where id = p_id and user_id = auth.uid() and deleted_at is null;
  if not found then raise exception 'المهمة مش موجودة'; end if;
end $$;

-- التقويم: كل حاجة تخص الموظف بين يومين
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
    select s.day, case when s.off then null else s.start_at end, case when s.off then 'off' else 'shift' end, null,
           case when s.off then 'راحة' else 'الوردية' end,
           case when s.off then null else to_char(s.start_at, 'HH12:MI') || ' ← ' || to_char(coalesce(s.end_at, s.start_at + interval '9 hours'), 'HH12:MI') || coalesce(' · ' || l.name, '') end,
           false, null, false
      from shift_plans s left join locations l on l.id = s.location_id, me
     where s.user_id = me.u and s.day between p_from and p_to
    union all
    select g::date, null, 'leave', r.id,
           case r.kind when 'annual' then 'إجازة سنوية' when 'casual' then 'إجازة عارضة' when 'sick' then 'إجازة مرضي' else 'إجازة' end,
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

-- إرسال تذكير: رسالة في التطبيق + إشعار لأي جهاز مسجّل للشخص
create or replace function todo_ping(p_user uuid, p_title text, p_body text)
returns void language plpgsql security definer set search_path = public as $$
declare toks text[];
begin
  perform staff_note(p_user, p_title, p_body);
  select array_agg(token) into toks from push_devices where user_id = p_user and app <> 'staff';
  if toks is not null then perform push_to(toks, p_title, left(p_body, 180), jsonb_build_object('todo', true)); end if;
end $$;

create or replace function todo_tick()
returns void language plpgsql security definer set search_path = public as $$
declare r record; v_now timestamp := now() at time zone 'Africa/Cairo'; v_today date := (now() at time zone 'Africa/Cairo')::date;
begin
  -- قبلها بساعة
  for r in select * from todos where deleted_at is null and done_at is null and due_time is not null and remind_1h_at is null
            and (due_day + due_time) - interval '60 minutes' <= v_now and (due_day + due_time) > v_now + interval '5 minutes'
  loop
    update todos set remind_1h_at = now() where id = r.id;
    perform todo_ping(r.user_id, '⏰ كمان ساعة: ' || r.title, 'الساعة ' || to_char(r.due_time, 'HH12:MI') || coalesce(E'\n' || r.note, ''));
  end loop;
  -- في ميعادها
  for r in select * from todos where deleted_at is null and done_at is null and due_time is not null and remind_at is null
            and (due_day + due_time) <= v_now and (due_day + due_time) > v_now - interval '30 minutes'
  loop
    update todos set remind_at = now(), remind_1h_at = coalesce(remind_1h_at, now()) where id = r.id;
    perform todo_ping(r.user_id, '🔔 دلوقتي: ' || r.title, coalesce(r.note, r.from_text, 'ميعاد المهمة دلوقتي'));
  end loop;
  -- الصبح ٧:٣٠ بتوقيت القاهرة: قايمة مهام النهارده
  if v_now::time >= '07:30' and v_now::time < '09:00' then
    for r in
      with items as (
        select user_id u, due_time tm, title || case when due_day < v_today then ' (متأخرة)' else '' end line
          from todos where deleted_at is null and done_at is null and due_day <= v_today
        union all
        select k.assignee, null, k.title || ' — ' || p.name from project_tasks k join projects p on p.id = k.project_id
         where k.removed_at is null and k.done_at is null and p.status = 'active' and k.due = v_today and k.assignee is not null
        union all
        select d.assignee, null, d.title || ' — ' || p.name from project_deliverables d join projects p on p.id = d.project_id
         where d.removed_at is null and p.status = 'active' and d.status not in ('accepted','submitted') and d.due = v_today and d.assignee is not null)
      select i.u, count(*) n, string_agg('• ' || coalesce(to_char(i.tm, 'HH12:MI') || ' ', '') || i.line, E'\n' order by i.tm nulls last) lines
        from items i join profiles pr on pr.id = i.u and pr.active
       where not exists (select 1 from todo_morning_sent s where s.user_id = i.u and s.day = v_today)
       group by i.u
    loop
      insert into todo_morning_sent values (r.u, v_today) on conflict do nothing;
      perform todo_ping(r.u, '📋 مهامك النهارده (' || r.n || ')', r.lines);
    end loop;
  end if;
end $$;

revoke all on function todo_save(bigint, text, text, date, time, bigint), todo_done(bigint, boolean), todo_remove(bigint), my_calendar(date, date) from public, anon;
grant execute on function todo_save(bigint, text, text, date, time, bigint), todo_done(bigint, boolean), todo_remove(bigint), my_calendar(date, date) to authenticated;
revoke all on function todo_ping(uuid, text, text), todo_tick() from public, anon, authenticated;

select cron.schedule('todo-tick', '* * * * *', 'select public.todo_tick()');
