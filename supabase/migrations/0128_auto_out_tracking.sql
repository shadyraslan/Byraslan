-- 0128 (شادي ٢٢ ديسمبر): الانصراف الأوتوماتيك يشتغل بجد
-- ١) التطبيق بيبعت مكان الموظف كل ٥ دقايق طول ما هو حاضر (staff_track)، والسيرفر هو اللي يحسب خرج ولا رجع.
-- ٢) لو الموبايل فصل أكتر من ٣٠ دقيقة (hr.auto_out.offline_min) والموظف مش في البريك → انصراف بوقت آخر إشارة.
-- ٣) مفيش موظف من غير مكان: «من أي مكان» لازم يسجّل حضور من فرع أو مكان متسجّل ليه (البيت مثلاً).
-- ٤) المكان اللي بيتراقب = المكان اللي سجّل منه حضور (فرع في نطاقه أو مكان متسجّل ليه) لكل الموظفين ما عدا الطيارين.

update settings set value = value || '{"offline_min": 30}'::jsonb where key = 'hr.auto_out' and not (value ? 'offline_min');
insert into settings (key, value) values ('hr.auto_out', '{"on": true, "break_min": 60, "offline_min": 30}'::jsonb) on conflict (key) do nothing;

create table if not exists att_track (
  user_id uuid not null references profiles(id),
  day date not null,
  since timestamptz not null default now(),
  last_at timestamptz not null default now(),
  lat float8, lng float8, acc float8,
  inside boolean,
  perm text,
  pings int not null default 0,
  primary key (user_id, day)
);
alter table att_track enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'att_track' and policyname = 'att_track_read') then
    create policy att_track_read on att_track for select to authenticated using (user_id = auth.uid() or manages(user_id) or has_read('hr.view'));
  end if;
end $$;

-- المكان اللي بيتراقب للموظف النهارده (آخر حضور مفتوح)
create or replace function fence_of(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_last attendance%rowtype; v_mode text; c record;
begin
  select coalesce(a.place_mode, case when p.work_place = 'outside' then 'any' when p.job ilike '%طيار%' then 'pilot' else 'branch' end) into v_mode
    from profiles p left join employee_attendance a on a.user_id = p.id where p.id = p_user;
  if v_mode = 'pilot' then return null; end if;
  select * into v_last from attendance where user_id = p_user and status <> 'rejected' and (at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
   order by at desc limit 1;
  if not found or v_last.kind <> 'in' then return null; end if;
  select null::text name, null::float8 lat, null::float8 lng, null::int radius into c;
  if v_last.place_id is not null then select name, lat, lng, radius into c from employee_places where id = v_last.place_id;
  elsif v_last.location_id is not null then
    select name, lat, lng, radius_m radius into c from locations where id = v_last.location_id and lat is not null
       and dist_m(v_last.lat, v_last.lng, lat, lng) <= radius_m + least(coalesce(v_last.accuracy, 0), 100) + 50;
  end if;
  if c.lat is null then return null; end if;
  return jsonb_build_object('name', c.name, 'lat', c.lat, 'lng', c.lng, 'radius', c.radius);
end $$;
revoke all on function fence_of(uuid) from public, anon, authenticated;

create or replace function my_fence()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cfg jsonb := coalesce((select value from settings where key = 'hr.auto_out'), '{"on": true, "break_min": 60}'); f jsonb; used int;
begin
  if not coalesce((cfg->>'on')::boolean, true) then return null; end if;
  f := fence_of(auth.uid());
  if f is null then return null; end if;
  select coalesce(sum(floor(extract(epoch from (coalesce(back_at, now()) - left_at)) / 60)), 0) into used
    from att_away where user_id = auth.uid() and day = (now() at time zone 'Africa/Cairo')::date;
  return f || jsonb_build_object('break_min', (cfg->>'break_min')::int, 'used_min', used);
end $$;

-- هل الموظف حاضر دلوقتي (يعني التطبيق لازم يتابع مكانه)
create or replace function my_track_needed()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select (value->>'on')::boolean from settings where key = 'hr.auto_out'), true)
     and exists (select 1 from attendance a where a.user_id = auth.uid() and a.kind = 'in' and a.status <> 'rejected'
                  and (a.at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
                  and not exists (select 1 from attendance o where o.user_id = a.user_id and o.kind = 'out' and o.status <> 'rejected' and o.at > a.at))
$$;

-- إشارة من الموبايل (كل ٥ دقايق تقريبًا)
create or replace function staff_track(p_lat float8, p_lng float8, p_acc float8, p_perm text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_day date := (now() at time zone 'Africa/Cairo')::date; f jsonb; v_in boolean; d int;
begin
  if auth.uid() is null then return jsonb_build_object('track', false); end if;
  if not my_track_needed() then return jsonb_build_object('track', false); end if;
  f := fence_of(auth.uid());
  if f is not null and p_lat is not null then
    d := dist_m(p_lat, p_lng, (f->>'lat')::float8, (f->>'lng')::float8);
    v_in := d <= (f->>'radius')::int + least(coalesce(p_acc, 0), 100);
  end if;
  insert into att_track as t (user_id, day, lat, lng, acc, inside, perm, pings) values (auth.uid(), v_day, p_lat, p_lng, p_acc, v_in, p_perm, 1)
    on conflict (user_id, day) do update set last_at = now(), lat = coalesce(excluded.lat, t.lat), lng = coalesce(excluded.lng, t.lng), acc = excluded.acc,
      inside = coalesce(excluded.inside, t.inside), perm = coalesce(excluded.perm, t.perm), pings = t.pings + 1;
  if v_in is false then perform staff_geo_event('exit', now());
  elsif v_in is true then perform staff_geo_event('enter', now()); end if;
  return jsonb_build_object('track', true, 'inside', v_in, 'distance', d);
end $$;
revoke all on function staff_track(float8, float8, float8, text), my_track_needed() from public, anon;
grant execute on function staff_track(float8, float8, float8, text), my_track_needed() to authenticated;

-- البريك + الموبايل اللي فصل
create or replace function att_away_tick()
returns integer language plpgsql security definer set search_path = public as $$
declare cfg jsonb := coalesce((select value from settings where key = 'hr.auto_out'), '{"on": true, "break_min": 60, "offline_min": 30}'); w record; used int; n int := 0;
        v_off int := coalesce((cfg->>'offline_min')::int, 30); v_day date := (now() at time zone 'Africa/Cairo')::date;
begin
  if not coalesce((cfg->>'on')::boolean, true) then return 0; end if;
  for w in select * from att_away where back_at is null loop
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
  -- الموبايل فصل أكتر من offline_min والموظف مش في البريك
  for w in select t.* from att_track t where t.day = v_day and t.last_at < now() - make_interval(mins => v_off)
            and not exists (select 1 from att_away x where x.user_id = t.user_id and x.back_at is null)
            and exists (select 1 from attendance a where a.user_id = t.user_id and a.kind = 'in' and a.status <> 'rejected' and (a.at at time zone 'Africa/Cairo')::date = v_day
                         and a.at <= t.last_at and not exists (select 1 from attendance o where o.user_id = t.user_id and o.kind = 'out' and o.status <> 'rejected' and o.at > a.at))
  loop
    insert into attendance (user_id, kind, at, lat, lng, status, flags, report)
      values (w.user_id, 'out', w.last_at, w.lat, w.lng, 'ok', array['انصراف أوتوماتيك — الموبايل فصل'], null);
    perform staff_note(w.user_id, 'اتسجّلك انصراف أوتوماتيك', format('الموبايل ما بعتش مكانك من الساعة %s (أكتر من %s دقيقة) — اتسجّل انصرافك بالساعة دي. لو كنت لسه في الشغل كلّم مديرك.',
      to_char(w.last_at at time zone 'Africa/Cairo', 'HH12:MI'), v_off));
    n := n + 1;
  end loop;
  return n;
end $$;

-- «من أي مكان»: الحضور لازم يبقى من فرع في نطاقه أو مكان متسجّل للموظف
do $$ declare d text := pg_get_functiondef('public.staff_punch'::regproc); o text := $q$  if a.place_mode = 'any' or (a.place_mode = 'pilot' and p_kind = 'out') then$q$;
begin
  if position(o in d) = 0 then raise exception 'staff_punch changed'; end if;
  execute replace(d, o, $q$  if a.place_mode = 'any' and p_kind = 'in' and pl.id is null and (best.id is null or best.d > best.radius_m + least(coalesce(p_acc, 0), 100)) then
    raise exception 'لازم تسجّل حضورك من مكان شغلك (فرع أو مكان متسجّل ليك). لو بتشتغل من مكان تاني كلّم الموارد البشرية تضيفه';
  end if;
$q$ || o);
end $$;
