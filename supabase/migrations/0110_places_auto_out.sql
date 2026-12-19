-- 0110: أكتر من مكان للموظف + انصراف أوتوماتيك لما يسيب المكان (شادي + هدير، 19 ديسمبر)
-- • الأماكن بتضيفها شؤون العاملين أو المالك بس (اسم + لوكيشن + نطاق). الموظف يحضر من أي مكان فيهم، أي يوم.
-- • التطبيق بيراقب المكان اللي سجّل منه (فرع/مصنع/مكان مضاف). البريك ساعة في اليوم (ممكن تتقسم) برّه المكان عادي.
--   لو مجموع وقته برّه عدّى البريك وهو لسه برّه = انصراف أوتوماتيك بالساعة اللي خرج فيها.
-- • اللي «يحضر من أي مكان» (السواقين) مفيش عليهم مراقبة.

create table if not exists public.employee_places (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id),
  name text not null,
  lat double precision not null, lng double precision not null,
  radius int not null default 150 check (radius between 30 and 2000),
  active boolean not null default true,
  by uuid, at timestamptz not null default now()
);
create index if not exists employee_places_user on public.employee_places (user_id) where active;
alter table public.employee_places enable row level security;

-- البيت القديم (مكان واحد) بقى أول مكان في القايمة
insert into employee_places (user_id, name, lat, lng, radius, by)
select user_id, 'البيت', home_lat, home_lng, home_radius, updated_by from employee_attendance
 where home_ok and home_lat is not null and not exists (select 1 from employee_places p where p.user_id = employee_attendance.user_id);

alter table public.attendance add column if not exists place_id bigint references public.employee_places(id);

create table if not exists public.att_away (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id),
  day date not null,
  left_at timestamptz not null,
  back_at timestamptz,
  auto_out boolean not null default false
);
create index if not exists att_away_open on public.att_away (user_id) where back_at is null;
alter table public.att_away enable row level security;

insert into settings (key, value) values ('hr.auto_out', '{"on": true, "break_min": 60}') on conflict (key) do nothing;

-- الأماكن (شؤون العاملين)
create or replace function public.att_place_add(p_user uuid, p_name text, p_lat double precision, p_lng double precision, p_radius int)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if not has_perm('hr.shifts') then raise exception 'محتاج صلاحية «الورديات والأذون لكل الموظفين»'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'اكتب اسم المكان (مثلاً: البيت)'; end if;
  if p_lat is null or p_lng is null or p_lat not between 21 and 32 or p_lng not between 24 and 37 then raise exception 'اللوكيشن مش في مصر — اتأكد من الأرقام'; end if;
  insert into employee_places (user_id, name, lat, lng, radius, by) values (p_user, trim(p_name), p_lat, p_lng, greatest(coalesce(p_radius, 150), 30), auth.uid()) returning id into v;
  return v;
end $$;
revoke all on function public.att_place_add(uuid, text, double precision, double precision, int) from public, anon;
grant execute on function public.att_place_add(uuid, text, double precision, double precision, int) to authenticated;

create or replace function public.att_place_remove(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not has_perm('hr.shifts') then raise exception 'مش مسموح'; end if;
  update employee_places set active = false where id = p_id;
end $$;
revoke all on function public.att_place_remove(bigint) from public, anon;
grant execute on function public.att_place_remove(bigint) to authenticated;

create or replace function public.att_auto_set(p_on boolean, p_break_min int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not has_perm('hr.shifts') then raise exception 'مش مسموح'; end if;
  if coalesce(p_break_min, 0) < 0 or p_break_min > 240 then raise exception 'البريك من 0 لـ 240 دقيقة'; end if;
  insert into settings (key, value, updated_at) values ('hr.auto_out', jsonb_build_object('on', coalesce(p_on, true), 'break_min', coalesce(p_break_min, 60)), now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
end $$;
revoke all on function public.att_auto_set(boolean, int) from public, anon;
grant execute on function public.att_auto_set(boolean, int) to authenticated;

-- قايمة قواعد الحضور: + الأماكن + إعداد الانصراف الأوتوماتيك
create or replace function public.att_rules_list()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not (has_perm('hr.shifts') or has_read('hr.view')) then raise exception 'مش مسموح'; end if;
  return jsonb_build_object(
    'staff', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'job', p.job, 'home_loc', p.home_loc, 'work_place', p.work_place,
        'shift_start', to_char(ep.shift_start, 'HH24:MI'), 'rest_day', ep.rest_day,
        'hours_mode', coalesce(a.hours_mode, 'fixed'), 'flex_hours', a.flex_hours,
        'place_mode', coalesce(a.place_mode, case when p.work_place = 'outside' then 'any' else 'branch' end), 'places', coalesce(a.places, '{}'),
        'extra', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'lat', x.lat, 'lng', x.lng, 'radius', x.radius) order by x.id) from employee_places x where x.user_id = p.id and x.active), '[]'),
        'saved', a.user_id is not null) order by p.name)
      from profiles p left join employee_pay ep on ep.user_id = p.id left join employee_attendance a on a.user_id = p.id
      where p.active and p.deleted_at is null and not p.is_owner and not p.is_test), '[]'),
    'locs', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'type', type, 'lat', lat, 'lng', lng, 'radius', radius_m) order by sort)
      from locations where active and type in ('dark', 'shop', 'factory', 'warehouse') and (type <> 'warehouse' or id = 'main')), '[]'),
    'day_hours', coalesce((select (value->>'day_hours')::numeric from settings where key = 'hr.payroll'), 8),
    'auto', coalesce((select value from settings where key = 'hr.auto_out'), '{"on": true, "break_min": 60}'));
end $$;

-- التسجيل: الأماكن المضافة بدل البيت الواحد، وأي يوم
create or replace function public.staff_punch(p_kind text, p_lat double precision, p_lng double precision, p_acc double precision, p_selfie text, p_device text, p_model text, p_report text)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare p profiles%rowtype; a employee_attendance%rowtype; flags text[] := '{}'; best record; dev staff_devices%rowtype; st text := 'ok'; v_id bigint;
        allowed text[]; pl record; v_loc_name text; v_dist int;
begin
  select * into p from profiles where id = auth.uid() and active;
  if not found then raise exception 'الحساب ده مش شغال'; end if;
  if p_kind not in ('in','out') then raise exception 'نوع غلط'; end if;
  if p_kind = 'in' and exists (select 1 from jsonb_array_elements(docs_status(auth.uid())) x where (x->>'block')::boolean and x->>'state' = 'expired') then
    raise exception '% خلصت — جدّدها الأول قبل ما تسجّل حضور', (select string_agg(x->>'type_name', '، ') from jsonb_array_elements(docs_status(auth.uid())) x where (x->>'block')::boolean and x->>'state' = 'expired');
  end if;
  if p_lat is null or p_lng is null then raise exception 'شغّل الموقع (GPS) الأول'; end if;
  if coalesce((select value::text::boolean from settings where key = 'hr.selfie_required'), true) and coalesce(p_selfie, '') = '' then raise exception 'صوّر سيلفي الأول'; end if;
  select * into a from employee_attendance where user_id = auth.uid();
  if not found then a.place_mode := case when p.work_place = 'outside' then 'any' else 'branch' end; end if;
  allowed := case when a.place_mode = 'places' then a.places when p.home_loc is not null then array[p.home_loc] end;
  select l.id, l.name, l.radius_m, dist_m(p_lat, p_lng, l.lat, l.lng) d into best
    from locations l where l.active and l.lat is not null order by dist_m(p_lat, p_lng, l.lat, l.lng) limit 1;
  -- أقرب مكان مضاف للموظف، لو هو جوه نطاقه
  select x.id, x.name, dist_m(p_lat, p_lng, x.lat, x.lng) d into pl
    from employee_places x where x.user_id = auth.uid() and x.active and dist_m(p_lat, p_lng, x.lat, x.lng) <= x.radius + least(coalesce(p_acc, 0), 100)
    order by dist_m(p_lat, p_lng, x.lat, x.lng) limit 1;
  v_loc_name := best.name; v_dist := best.d;
  if a.place_mode = 'any' then
    null;
  elsif pl.id is not null and (best.id is null or best.d > best.radius_m + least(coalesce(p_acc, 0), 100) or not (best.id = any (coalesce(allowed, array[best.id])))) then
    flags := flags || ('من ' || pl.name); v_loc_name := pl.name; v_dist := pl.d;
  elsif best.id is null then flags := flags || 'مفيش مواقع متحدد لها إحداثيات'::text;
  elsif best.d > best.radius_m + least(coalesce(p_acc, 0), 100) then flags := flags || format('برّه النطاق (%s متر من %s)', best.d, best.name);
  elsif allowed is not null and not (best.id = any (allowed)) then flags := flags || format('سجّل في %s مش مكانه', best.name);
  end if;
  if coalesce((select value::text::boolean from settings where key = 'hr.one_device'), true) then
    select * into dev from staff_devices where user_id = auth.uid();
    if not found then insert into staff_devices (user_id, device_id, model) values (auth.uid(), coalesce(p_device, ''), p_model);
    elsif dev.device_id = '*' then update staff_devices set device_id = coalesce(p_device, ''), model = p_model, at = now() where user_id = auth.uid();
    elsif dev.device_id <> coalesce(p_device, '') then flags := flags || 'موبايل جديد'::text;
    end if;
  end if;
  if exists (select 1 from unnest(flags) f where f like 'برّه النطاق%' or f = 'موبايل جديد') then st := 'pending'; end if;
  insert into attendance (user_id, kind, location_id, place_id, lat, lng, accuracy, distance_m, selfie, device_id, report, status, flags)
    values (auth.uid(), p_kind, case when v_loc_name = pl.name and pl.id is not null then null else best.id end, case when v_loc_name = pl.name then pl.id end,
            p_lat, p_lng, p_acc, v_dist, p_selfie, p_device, nullif(trim(p_report), ''), st, flags) returning id into v_id;
  if p_kind = 'out' then update att_away set back_at = now() where user_id = auth.uid() and back_at is null; end if;
  return jsonb_build_object('id', v_id, 'status', st, 'flags', to_jsonb(flags), 'loc', case when a.place_mode = 'any' then null else v_loc_name end,
                            'distance', case when a.place_mode = 'any' then null else v_dist end);
end $function$;

-- التطبيق بيسأل: أراقب مكان إيه؟ (المكان اللي سجّلت منه حضور النهارده ولسه ماسجّلتش انصراف)
create or replace function public.my_fence()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cfg jsonb := coalesce((select value from settings where key = 'hr.auto_out'), '{"on": true, "break_min": 60}');
        v_last attendance%rowtype; v_mode text; c record; used int;
begin
  if not coalesce((cfg->>'on')::boolean, true) then return null; end if;
  select coalesce(a.place_mode, case when p.work_place = 'outside' then 'any' else 'branch' end) into v_mode
    from profiles p left join employee_attendance a on a.user_id = p.id where p.id = auth.uid();
  if v_mode = 'any' then return null; end if;
  select * into v_last from attendance where user_id = auth.uid() and status <> 'rejected' and (at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
   order by at desc limit 1;
  if not found or v_last.kind <> 'in' then return null; end if;
  select null::text name, null::float8 lat, null::float8 lng, null::int radius into c;
  if v_last.place_id is not null then select name, lat, lng, radius into c from employee_places where id = v_last.place_id;
  elsif v_last.location_id is not null then select name, lat, lng, radius_m radius into c from locations where id = v_last.location_id and lat is not null;
  end if;
  if c.lat is null then return null; end if;
  select coalesce(sum(floor(extract(epoch from (coalesce(back_at, now()) - left_at)) / 60)), 0) into used
    from att_away where user_id = auth.uid() and day = (now() at time zone 'Africa/Cairo')::date;
  return jsonb_build_object('name', c.name, 'lat', c.lat, 'lng', c.lng, 'radius', c.radius, 'break_min', (cfg->>'break_min')::int, 'used_min', used);
end $$;
revoke all on function public.my_fence() from public, anon;
grant execute on function public.my_fence() to authenticated;

-- التطبيق بيبلّغ: خرج / رجع
create or replace function public.staff_geo_event(p_kind text, p_at timestamptz)
returns void language plpgsql security definer set search_path = public as $$
declare v_at timestamptz := least(coalesce(p_at, now()), now()); v_day date := (now() at time zone 'Africa/Cairo')::date;
begin
  if my_fence() is null then return; end if;
  if p_kind = 'exit' then
    if not exists (select 1 from att_away where user_id = auth.uid() and back_at is null) then
      insert into att_away (user_id, day, left_at) values (auth.uid(), v_day, greatest(v_at, now() - interval '2 hours'));
    end if;
  elsif p_kind = 'enter' then
    update att_away set back_at = greatest(v_at, left_at) where user_id = auth.uid() and back_at is null;
  end if;
end $$;
revoke all on function public.staff_geo_event(text, timestamptz) from public, anon;
grant execute on function public.staff_geo_event(text, timestamptz) to authenticated;

-- كل 5 دقايق: اللي برّه وعدّى البريك = انصراف أوتوماتيك بساعة خروجه
create or replace function public.att_away_tick()
returns int language plpgsql security definer set search_path = public as $$
declare cfg jsonb := coalesce((select value from settings where key = 'hr.auto_out'), '{"on": true, "break_min": 60}'); w record; used int; n int := 0;
begin
  if not coalesce((cfg->>'on')::boolean, true) then return 0; end if;
  for w in select * from att_away where back_at is null loop
    -- لو سجّل انصراف خلاص، اقفل
    if not exists (select 1 from attendance a where a.user_id = w.user_id and a.kind = 'in' and a.status <> 'rejected' and (a.at at time zone 'Africa/Cairo')::date = w.day
                    and not exists (select 1 from attendance o where o.user_id = w.user_id and o.kind = 'out' and o.at > a.at)) then
      update att_away set back_at = left_at where id = w.id; continue;
    end if;
    select coalesce(sum(floor(extract(epoch from (coalesce(back_at, now()) - left_at)) / 60)), 0) into used from att_away where user_id = w.user_id and day = w.day;
    if used > coalesce((cfg->>'break_min')::int, 60) then
      insert into attendance (user_id, kind, at, lat, lng, status, flags, report)
        values (w.user_id, 'out', w.left_at, null, null, 'ok', array['انصراف أوتوماتيك — ساب المكان'], null);
      update att_away set back_at = left_at, auto_out = true where id = w.id;
      perform staff_note(w.user_id, 'اتسجّلك انصراف أوتوماتيك', format('خرجت من مكان الشغل الساعة %s وفضلت برّه أكتر من البريك (%s دقيقة) — اتسجّل انصرافك بالساعة دي.',
        to_char(w.left_at at time zone 'Africa/Cairo', 'HH12:MI'), cfg->>'break_min'));
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.att_away_tick() from public, anon, authenticated;

select cron.schedule('att-away-tick', '*/5 * * * *', 'select public.att_away_tick()');

-- الخروج مايتسجّلش قبل آخر حضور
do $$ declare d text; begin
  d := pg_get_functiondef('staff_geo_event(text,timestamptz)'::regprocedure);
  d := replace(d, $x$values (auth.uid(), v_day, greatest(v_at, now() - interval '2 hours'));$x$,
    $x$values (auth.uid(), v_day, greatest(v_at, now() - interval '2 hours', (select max(at) from attendance where user_id = auth.uid() and kind = 'in' and status <> 'rejected')));$x$);
  execute d;
end $$;
