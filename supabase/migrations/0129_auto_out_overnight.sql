-- 0129: المتابعة ماتقفش الساعة ١٢ بالليل: الحضور المفتوح = آخر «حضور» في آخر ٢٠ ساعة من غير انصراف بعده
create or replace function open_checkin(p_user uuid)
returns attendance language sql stable security definer set search_path = public as $$
  select a.* from attendance a where a.user_id = p_user and a.kind = 'in' and a.status <> 'rejected' and a.at > now() - interval '20 hours'
     and not exists (select 1 from attendance o where o.user_id = a.user_id and o.kind = 'out' and o.status <> 'rejected' and o.at > a.at)
   order by a.at desc limit 1
$$;
revoke all on function open_checkin(uuid) from public, anon, authenticated;

create or replace function my_track_needed()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select (value->>'on')::boolean from settings where key = 'hr.auto_out'), true) and (open_checkin(auth.uid())).id is not null
$$;

create or replace function fence_of(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_last attendance; v_mode text; c record;
begin
  select coalesce(a.place_mode, case when p.work_place = 'outside' then 'any' when p.job ilike '%طيار%' then 'pilot' else 'branch' end) into v_mode
    from profiles p left join employee_attendance a on a.user_id = p.id where p.id = p_user;
  if v_mode = 'pilot' then return null; end if;
  v_last := open_checkin(p_user);
  if v_last.id is null then return null; end if;
  select null::text name, null::float8 lat, null::float8 lng, null::int radius into c;
  if v_last.place_id is not null then select name, lat, lng, radius into c from employee_places where id = v_last.place_id;
  elsif v_last.location_id is not null then
    select name, lat, lng, radius_m radius into c from locations where id = v_last.location_id and lat is not null
       and dist_m(v_last.lat, v_last.lng, lat, lng) <= radius_m + least(coalesce(v_last.accuracy, 0), 100) + 50;
  end if;
  if c.lat is null then return null; end if;
  return jsonb_build_object('name', c.name, 'lat', c.lat, 'lng', c.lng, 'radius', c.radius, 'day', (v_last.at at time zone 'Africa/Cairo')::date);
end $$;

create or replace function my_fence()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cfg jsonb := coalesce((select value from settings where key = 'hr.auto_out'), '{"on": true, "break_min": 60}'); f jsonb; used int;
begin
  if not coalesce((cfg->>'on')::boolean, true) then return null; end if;
  f := fence_of(auth.uid());
  if f is null then return null; end if;
  select coalesce(sum(floor(extract(epoch from (coalesce(back_at, now()) - left_at)) / 60)), 0) into used
    from att_away where user_id = auth.uid() and day = (f->>'day')::date;
  return f || jsonb_build_object('break_min', (cfg->>'break_min')::int, 'used_min', used);
end $$;

-- الخروج/الرجوع: يوم البريك = يوم الحضور المفتوح
create or replace function staff_geo_event(p_kind text, p_at timestamptz)
returns void language plpgsql security definer set search_path = public as $$
declare v_at timestamptz := least(coalesce(p_at, now()), now()); c attendance;
begin
  if my_fence() is null then return; end if;
  c := open_checkin(auth.uid());
  if p_kind = 'exit' then
    if not exists (select 1 from att_away where user_id = auth.uid() and back_at is null) then
      insert into att_away (user_id, day, left_at) values (auth.uid(), (c.at at time zone 'Africa/Cairo')::date, greatest(v_at, now() - interval '2 hours', c.at));
    end if;
  elsif p_kind = 'enter' then
    update att_away set back_at = greatest(v_at, left_at) where user_id = auth.uid() and back_at is null;
  end if;
end $$;

create or replace function staff_track(p_lat float8, p_lng float8, p_acc float8, p_perm text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c attendance; v_day date; f jsonb; v_in boolean; d int;
begin
  if auth.uid() is null or not my_track_needed() then return jsonb_build_object('track', false); end if;
  c := open_checkin(auth.uid()); v_day := (c.at at time zone 'Africa/Cairo')::date;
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

create or replace function att_away_tick()
returns integer language plpgsql security definer set search_path = public as $$
declare cfg jsonb := coalesce((select value from settings where key = 'hr.auto_out'), '{"on": true, "break_min": 60, "offline_min": 30}'); w record; used int; n int := 0;
        v_off int := coalesce((cfg->>'offline_min')::int, 30); c attendance;
begin
  if not coalesce((cfg->>'on')::boolean, true) then return 0; end if;
  for w in select * from att_away where back_at is null loop
    c := open_checkin(w.user_id);
    if c.id is null then update att_away set back_at = left_at where id = w.id; continue; end if;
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
  for w in select t.* from att_track t where t.day >= (now() at time zone 'Africa/Cairo')::date - 1 and t.last_at < now() - make_interval(mins => v_off)
            and not exists (select 1 from att_away x where x.user_id = t.user_id and x.back_at is null)
  loop
    c := open_checkin(w.user_id);
    if c.id is null or c.at > w.last_at or (c.at at time zone 'Africa/Cairo')::date <> w.day then continue; end if;
    insert into attendance (user_id, kind, at, lat, lng, status, flags, report)
      values (w.user_id, 'out', w.last_at, w.lat, w.lng, 'ok', array['انصراف أوتوماتيك — الموبايل فصل'], null);
    perform staff_note(w.user_id, 'اتسجّلك انصراف أوتوماتيك', format('الموبايل ما بعتش مكانك من الساعة %s (أكتر من %s دقيقة) — اتسجّل انصرافك بالساعة دي. لو كنت لسه في الشغل كلّم مديرك.',
      to_char(w.last_at at time zone 'Africa/Cairo', 'HH12:MI'), v_off));
    n := n + 1;
  end loop;
  return n;
end $$;
