-- 0114: ورديات بأسماء (ملاحظات عمر ج12 — ٣، شادي 20 ديسمبر)
-- • وردية جاهزة: اسم + ثابتة (بداية ونهاية) أو مرنة (عدد ساعات). كل موظف على وردية واحدة.
--   تعيين الوردية بيظبط بيانات الصرف (ميعاد البداية) وقواعد الحضور (ثابتة/مرنة) لوحده — نفس البيانات في الصفحتين.
-- • أول كل شهر: تنبيه للموارد البشرية تأكّد الورديات. لو ما اتأكدتش، بتفضل شغّالة زي الشهر اللي فات.
-- • الموظف يطلب تغيير ورديته (لفترة أو على طول) — يوافق المدير المباشر أو الموارد البشرية (موافقة واحدة).
-- • الميعاد اللي بيتحدد من بليل لليوم بيغلب على الوردية في اليوم ده (زي ما هو). يوم الراحة لسه لكل موظف.

create table if not exists public.shift_templates (
  id bigserial primary key,
  name text not null,
  kind text not null default 'fixed' check (kind in ('fixed', 'flex')),
  start_at time, end_at time,
  flex_hours numeric(4,1) check (flex_hours is null or (flex_hours > 0 and flex_hours <= 16)),
  active boolean not null default true,
  by uuid, at timestamptz not null default now(),
  check (kind = 'flex' or start_at is not null)
);
alter table public.shift_templates enable row level security;

alter table public.employee_attendance add column if not exists template_id bigint references public.shift_templates(id);
alter table public.shift_plans add column if not exists flex_hours numeric(4,1);

create table if not exists public.shift_confirms (
  month date primary key,
  by uuid, at timestamptz not null default now()
);
alter table public.shift_confirms enable row level security;

create table if not exists public.shift_change_requests (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id),
  template_id bigint not null references public.shift_templates(id),
  from_date date not null, to_date date,            -- to_date فاضي = على طول
  reason text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  applied boolean not null default false,
  decided_by uuid, decided_at timestamptz, decision_note text,
  by uuid, at timestamptz not null default now()
);
alter table public.shift_change_requests enable row level security;

-- تعيين وردية لموظف = يظبط بيانات الصرف + قواعد الحضور
create or replace function public.shift_template_apply(p_user uuid, p_template bigint)
returns void language plpgsql security definer set search_path = public as $$
declare t shift_templates%rowtype;
begin
  select * into t from shift_templates where id = p_template;
  if not found then raise exception 'الوردية مش موجودة'; end if;
  insert into employee_attendance (user_id, template_id, hours_mode, flex_hours, updated_by, updated_at)
  values (p_user, t.id, t.kind, case when t.kind = 'flex' then t.flex_hours end, auth.uid(), now())
  on conflict (user_id) do update set template_id = t.id, hours_mode = t.kind, flex_hours = case when t.kind = 'flex' then t.flex_hours end, updated_by = auth.uid(), updated_at = now();
  if t.kind = 'fixed' then
    insert into employee_pay (user_id, shift_start) values (p_user, t.start_at) on conflict (user_id) do update set shift_start = t.start_at, updated_at = now();
  end if;
end $$;
revoke all on function public.shift_template_apply(uuid, bigint) from public, anon, authenticated;

create or replace function public.shift_template_save(p_id bigint, p_name text, p_kind text, p_start time, p_end time, p_flex numeric, p_active boolean)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint := p_id; u uuid;
begin
  if not has_perm('hr.shifts') then raise exception 'محتاج صلاحية «الورديات والأذون لكل الموظفين»'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'اكتب اسم الوردية'; end if;
  if p_kind = 'fixed' and p_start is null then raise exception 'اكتب ميعاد البداية'; end if;
  if p_kind = 'flex' and coalesce(p_flex, 0) <= 0 then raise exception 'اكتب عدد الساعات'; end if;
  if v is null then
    insert into shift_templates (name, kind, start_at, end_at, flex_hours, active, by)
    values (trim(p_name), p_kind, case when p_kind = 'fixed' then p_start end, case when p_kind = 'fixed' then p_end end, case when p_kind = 'flex' then p_flex end, coalesce(p_active, true), auth.uid())
    returning id into v;
  else
    update shift_templates set name = trim(p_name), kind = p_kind, start_at = case when p_kind = 'fixed' then p_start end, end_at = case when p_kind = 'fixed' then p_end end,
      flex_hours = case when p_kind = 'flex' then p_flex end, active = coalesce(p_active, true) where id = v;
    -- التعديل بيوصل لكل اللي عليها
    for u in select user_id from employee_attendance where template_id = v loop perform shift_template_apply(u, v); end loop;
  end if;
  return v;
end $$;
revoke all on function public.shift_template_save(bigint, text, text, time, time, numeric, boolean) from public, anon;
grant execute on function public.shift_template_save(bigint, text, text, time, time, numeric, boolean) to authenticated;

create or replace function public.shift_template_assign(p_user uuid, p_template bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (has_perm('hr.shifts') or my_manager(p_user) = auth.uid()) then raise exception 'مش مسموح'; end if;
  if p_template is null then
    update employee_attendance set template_id = null where user_id = p_user;
  else
    perform shift_template_apply(p_user, p_template);
    perform staff_note(p_user, 'ورديتك اتحددت', (select name || case when kind = 'flex' then ' — مرنة ' || flex_hours || ' ساعة' else ' — من ' || to_char(start_at, 'HH12:MI') || coalesce(' لـ ' || to_char(end_at, 'HH12:MI'), '') end from shift_templates where id = p_template));
  end if;
end $$;
revoke all on function public.shift_template_assign(uuid, bigint) from public, anon;
grant execute on function public.shift_template_assign(uuid, bigint) to authenticated;

create or replace function public.shift_templates_list()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m0 date := date_trunc('month', now() at time zone 'Africa/Cairo')::date;
begin
  if not is_staff() then raise exception 'مش مسموح'; end if;
  return jsonb_build_object(
    'templates', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'kind', t.kind, 'start', to_char(t.start_at, 'HH24:MI'), 'end', to_char(t.end_at, 'HH24:MI'),
        'flex', t.flex_hours, 'active', t.active, 'n', (select count(*) from employee_attendance a join profiles p on p.id = a.user_id and p.active where a.template_id = t.id)) order by t.active desc, t.name)
      from shift_templates t), '[]'),
    'staff', case when has_perm('hr.shifts') or has_read('hr.view') then coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'job', p.job, 'template_id', a.template_id) order by p.name)
      from profiles p left join employee_attendance a on a.user_id = p.id where p.active and p.deleted_at is null and not p.is_owner and not p.is_test), '[]') else '[]' end,
    'requests', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'user_id', r.user_id, 'name', p.name, 'template', t.name, 'from', r.from_date, 'to', r.to_date, 'reason', r.reason,
        'status', r.status, 'at', r.at, 'note', r.decision_note) order by r.at desc)
      from shift_change_requests r join profiles p on p.id = r.user_id join shift_templates t on t.id = r.template_id
      where (has_perm('hr.shifts') or my_manager(r.user_id) = auth.uid() or r.user_id = auth.uid()) and r.at > now() - interval '60 days'), '[]'),
    'month', m0,
    'confirmed', (select jsonb_build_object('by', (select name from profiles where id = c.by), 'at', c.at) from shift_confirms c where c.month = m0));
end $$;
revoke all on function public.shift_templates_list() from public, anon;
grant execute on function public.shift_templates_list() to authenticated;

create or replace function public.shift_month_confirm()
returns void language plpgsql security definer set search_path = public as $$
begin
  if not has_perm('hr.shifts') then raise exception 'مش مسموح'; end if;
  insert into shift_confirms (month, by) values (date_trunc('month', now() at time zone 'Africa/Cairo')::date, auth.uid())
  on conflict (month) do update set by = excluded.by, at = now();
end $$;
revoke all on function public.shift_month_confirm() from public, anon;
grant execute on function public.shift_month_confirm() to authenticated;

-- طلب تغيير وردية (الموظف، أو المدير/الموارد البشرية لحد)
create or replace function public.shift_change_request(p_template bigint, p_from date, p_to date, p_reason text, p_user uuid default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint; u uuid := coalesce(p_user, auth.uid()); m uuid;
begin
  if not is_staff() then raise exception 'مش مسموح'; end if;
  if u <> auth.uid() and not (has_perm('hr.shifts') or my_manager(u) = auth.uid()) then raise exception 'الموظف ده مش من فريقك'; end if;
  if not exists (select 1 from shift_templates where id = p_template and active) then raise exception 'اختار الوردية'; end if;
  if p_from is null then raise exception 'اختار من إمتى'; end if;
  if p_to is not null and p_to < p_from then raise exception 'النهاية لازم تكون بعد البداية'; end if;
  insert into shift_change_requests (user_id, template_id, from_date, to_date, reason, by) values (u, p_template, p_from, p_to, nullif(trim(p_reason), ''), auth.uid()) returning id into v;
  -- المدير أو الموارد البشرية قدّمه = موافقة على طول
  if u <> auth.uid() then perform shift_change_decide(v, true, null); return v; end if;
  m := my_manager(u);
  if m is not null then perform staff_note(m, 'طلب تغيير وردية 📝', format('%s — افتح «موافقاتي».', (select name from profiles where id = u))); end if;
  return v;
end $$;
revoke all on function public.shift_change_request(bigint, date, date, text, uuid) from public, anon;
grant execute on function public.shift_change_request(bigint, date, date, text, uuid) to authenticated;

-- تطبيق طلب موافَق عليه: لفترة = ورديات أيام الفترة، على طول = تعيين الوردية من أول يوم
create or replace function public.shift_change_apply(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare r shift_change_requests%rowtype; t shift_templates%rowtype; d date; today date := (now() at time zone 'Africa/Cairo')::date;
begin
  select * into r from shift_change_requests where id = p_id and status = 'approved' and not applied for update;
  if not found then return; end if;
  select * into t from shift_templates where id = r.template_id;
  if r.to_date is null then
    if r.from_date > today then return; end if;   -- لسه ميعاده مجاش (shift_change_tick هيطبّقه)
    perform shift_template_apply(r.user_id, r.template_id);
  else
    for d in select generate_series(greatest(r.from_date, today), r.to_date, interval '1 day')::date loop
      insert into shift_plans (user_id, day, start_at, end_at, off, flex_hours, note, late_change, notified, by, at)
      values (r.user_id, d, case when t.kind = 'fixed' then t.start_at end, case when t.kind = 'fixed' then t.end_at end, false, case when t.kind = 'flex' then t.flex_hours end,
              'تغيير وردية: ' || t.name, false, true, coalesce(r.decided_by, r."by"), now())
      on conflict (user_id, day) do update set start_at = excluded.start_at, end_at = excluded.end_at, off = false, flex_hours = excluded.flex_hours, note = excluded.note, by = excluded.by, at = now()
      where not shift_plans.off;   -- يوم الراحة يفضل راحة
    end loop;
  end if;
  update shift_change_requests set applied = true where id = p_id;
end $$;
revoke all on function public.shift_change_apply(bigint) from public, anon, authenticated;

create or replace function public.shift_change_decide(p_id bigint, p_ok boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare r shift_change_requests%rowtype;
begin
  select * into r from shift_change_requests where id = p_id and status = 'pending' for update;
  if not found then raise exception 'الطلب ده مش مستني'; end if;
  if r.user_id = auth.uid() and not is_owner() then raise exception 'مينفعش توافق على طلبك انت'; end if;
  if not (has_perm('hr.shifts') or my_manager(r.user_id) = auth.uid()) then raise exception 'مش من فريقك'; end if;
  update shift_change_requests set status = case when p_ok then 'approved' else 'rejected' end, decided_by = auth.uid(), decided_at = now(), decision_note = nullif(trim(p_note), '') where id = p_id;
  if p_ok then perform shift_change_apply(p_id); end if;
  perform staff_note(r.user_id, case when p_ok then 'اتوافق على تغيير الوردية ✅' else 'اترفض تغيير الوردية' end,
    format('%s من %s%s%s', (select name from shift_templates where id = r.template_id), to_char(r.from_date, 'DD/MM'), coalesce(' لـ ' || to_char(r.to_date, 'DD/MM'), ' وعلى طول'), coalesce(' — ' || nullif(trim(p_note), ''), '')));
end $$;
revoke all on function public.shift_change_decide(bigint, boolean, text) from public, anon;
grant execute on function public.shift_change_decide(bigint, boolean, text) to authenticated;

create or replace function public.shift_change_cancel(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  update shift_change_requests set status = 'cancelled' where id = p_id and user_id = auth.uid() and status = 'pending';
  if not found then raise exception 'الطلب ده مش مستني'; end if;
end $$;
revoke all on function public.shift_change_cancel(bigint) from public, anon;
grant execute on function public.shift_change_cancel(bigint) to authenticated;

-- كل يوم: طبّق التغييرات اللي ميعادها جه، وأول الشهر نبّه الموارد البشرية تأكّد الورديات
create or replace function public.shift_change_tick()
returns void language plpgsql security definer set search_path = public as $$
declare r record; m0 date := date_trunc('month', now() at time zone 'Africa/Cairo')::date;
begin
  for r in select id from shift_change_requests where status = 'approved' and not applied and to_date is null and from_date <= (now() at time zone 'Africa/Cairo')::date loop
    perform shift_change_apply(r.id);
  end loop;
  if extract(day from now() at time zone 'Africa/Cairo') = 1 and not exists (select 1 from shift_confirms where month = m0) then
    for r in select distinct g.user_id from grants g join profiles p on p.id = g.user_id and p.active where g.perm = 'hr.shifts' and not g.paused and (g.until is null or g.until >= current_date) loop
      perform staff_note(r.user_id, 'أكّد ورديات الشهر الجديد', 'افتح «الورديات الثابتة» وراجع مين على أنهي وردية واضغط «تأكيد». لو ما اتأكدتش، الورديات بتفضل زي الشهر اللي فات.');
    end loop;
  end if;
end $$;
revoke all on function public.shift_change_tick() from public, anon, authenticated;
select cron.schedule('shift-change-tick', '15 6 * * *', 'select public.shift_change_tick()');

-- الحسابات: يوم وردية مرنة من طلب تغيير = مرن اليوم ده بس
do $$
declare d text;
begin
  d := pg_get_functiondef('payroll_calc'::regproc);
  if position('pl.flex_hours' in d) = 0 then
    d := replace(d, 'v_fg int; v_dd int;', 'v_fg int; v_dd int; v_fx numeric;');
    d := replace(d, 'if att_flex(e.user_id) is not null then if not (has_pl and pl.start_at is not null)',
                    'v_fx := coalesce(case when has_pl then pl.flex_hours end, att_flex(e.user_id)); if v_fx is not null then if not (has_pl and pl.start_at is not null)');
    d := replace(d, 'make_interval(mins => (att_flex(e.user_id) * 60)::int)', 'make_interval(mins => (v_fx * 60)::int)');
    if position('pl.flex_hours' in d) = 0 or position('att_flex(e.user_id) * 60' in d) > 0 then raise exception 'payroll_calc patch failed'; end if;
    execute d;
  end if;
  d := pg_get_functiondef('att_summary'::regproc);
  if position('pl.flex_hours' in d) = 0 then
    d := regexp_replace(d, '(declare )', '\1v_fx numeric; ');
    d := replace(d, 'if att_flex(p_user) is not null then if not (has_pl and pl.start_at is not null)',
                    'v_fx := coalesce(case when has_pl then pl.flex_hours end, att_flex(p_user)); if v_fx is not null then if not (has_pl and pl.start_at is not null)');
    d := replace(d, 'make_interval(mins => (att_flex(p_user) * 60)::int)', 'make_interval(mins => (v_fx * 60)::int)');
    if position('pl.flex_hours' in d) = 0 or position('att_flex(p_user) * 60' in d) > 0 then raise exception 'att_summary patch failed'; end if;
    execute d;
  end if;

  -- «موافقاتي» + approval_decide
  d := pg_get_functiondef('my_approvals'::regproc);
  if position('shift_change' in d) = 0 then
    d := replace(d, $x$  out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'permit'$x$, $x$  out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'shift_change', 'ref', r.id::text, 'at', r.at, 'who', p.name,
      'title', 'تغيير وردية ← ' || t.name, 'sub', 'من ' || to_char(r.from_date, 'DD/MM') || coalesce(' لـ ' || to_char(r.to_date, 'DD/MM'), ' وعلى طول'), 'note', r.reason) order by r.at)
    from shift_change_requests r join profiles p on p.id = r.user_id join shift_templates t on t.id = r.template_id
    where r.status = 'pending' and r.user_id <> auth.uid() and (has_perm('hr.shifts') or my_manager(r.user_id) = auth.uid())), '[]'::jsonb);

  out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'permit'$x$);
    if position('shift_change' in d) = 0 then raise exception 'my_approvals patch failed'; end if;
    execute d;
  end if;
  d := pg_get_functiondef('approval_decide'::regproc);
  if position('shift_change' in d) = 0 then
    d := replace(d, $x$    when 'leave_mgr' then$x$, $x$    when 'shift_change' then perform shift_change_decide(p_ref::bigint, p_ok, p_note);
    when 'leave_mgr' then$x$);
    if position('shift_change' in d) = 0 then raise exception 'approval_decide patch failed'; end if;
    execute d;
  end if;
end $$;

-- التطبيق: الورديات المتاحة + ورديتي + طلباتي
create or replace function public.my_shift_info()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'mine', (select jsonb_build_object('id', t.id, 'name', t.name) from employee_attendance a join shift_templates t on t.id = a.template_id where a.user_id = auth.uid()),
    'templates', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'kind', kind, 'start', to_char(start_at, 'HH24:MI'), 'end', to_char(end_at, 'HH24:MI'), 'flex', flex_hours) order by name) from shift_templates where active), '[]'),
    'requests', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'template', t.name, 'from', r.from_date, 'to', r.to_date, 'status', r.status, 'note', r.decision_note) order by r.at desc)
      from shift_change_requests r join shift_templates t on t.id = r.template_id where r.user_id = auth.uid() and r.at > now() - interval '60 days'), '[]'))
$$;
revoke all on function public.my_shift_info() from public, anon;
grant execute on function public.my_shift_info() to authenticated;
