-- 0103: العربيات — السولار والزيت والصيانة بالعدّاد، وحرارة التلاجة عند كل فرع (وصول وتحرّك).
create table if not exists public.vehicles (
  id bigint generated always as identity primary key,
  name text not null unique,              -- نفس اسم العربية في الرحلات (trips.truck)
  plate text,
  oil_every_km int not null default 10000,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.vehicle_logs (
  id bigint generated always as identity primary key,
  vehicle_id bigint not null references public.vehicles,
  kind text not null check (kind in ('fuel', 'oil', 'service', 'km')),
  km numeric not null,
  liters numeric,
  amount numeric,
  note text,
  photo text,
  trip_id bigint references public.trips,
  by uuid not null default auth.uid() references public.profiles,
  at timestamptz not null default now(),
  removed_at timestamptz
);
create index if not exists vehicle_logs_v on public.vehicle_logs (vehicle_id, at desc);
create table if not exists public.trip_temps (
  id bigint generated always as identity primary key,
  trip_id bigint not null references public.trips,
  loc text not null references public.locations,
  kind text not null check (kind in ('arrive', 'leave')),
  temp numeric not null,
  by uuid not null default auth.uid() references public.profiles,
  at timestamptz not null default now(),
  unique (trip_id, loc, kind)
);
alter table public.vehicles enable row level security;
alter table public.vehicle_logs enable row level security;
alter table public.trip_temps enable row level security;
create policy staff_read on public.vehicles for select using ((select is_staff()));
create policy staff_read on public.vehicle_logs for select using ((select is_staff()));
create policy staff_read on public.trip_temps for select using ((select is_staff()));

insert into public.permissions (id, grp, label) values ('fleet.manage', 'المصنع والمخزون', 'العربيات: إضافة عربية وتعديل كل كام كيلو يتغيّر الزيت')
on conflict (id) do nothing;
insert into public.settings (key, value) values ('fleet', '{"temp_max": 4, "temp_min": -2}') on conflict (key) do nothing;

-- العربيات الموجودة في الرحلات تتسجّل لوحدها
insert into public.vehicles (name) select distinct truck from public.trips where coalesce(trim(truck), '') <> '' on conflict (name) do nothing;

-- حالة كل عربية: آخر عدّاد، آخر تغيير زيت، فاضل كام على الزيت، سولار الشهر
create or replace function public.fleet_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'plate', v.plate, 'oil_every', v.oil_every_km,
      'km', x.km, 'km_at', x.at,
      'oil_km', o.km, 'oil_at', o.at, 'to_oil', case when o.km is not null and x.km is not null then v.oil_every_km - (x.km - o.km) end,
      'fuel_month_l', f.l, 'fuel_month_amount', f.a, 'fuel_month_km', f.km,
      'last_service', (select jsonb_build_object('at', s.at, 'note', s.note, 'km', s.km, 'amount', s.amount) from vehicle_logs s where s.vehicle_id = v.id and s.kind = 'service' and s.removed_at is null order by s.at desc limit 1))
    order by v.name), '[]'::jsonb)
  from vehicles v
  left join lateral (select km, at from vehicle_logs where vehicle_id = v.id and removed_at is null order by km desc, at desc limit 1) x on true
  left join lateral (select km, at from vehicle_logs where vehicle_id = v.id and kind = 'oil' and removed_at is null order by at desc limit 1) o on true
  left join lateral (select sum(liters) l, sum(amount) a, max(km) - min(km) km from vehicle_logs where vehicle_id = v.id and kind = 'fuel' and removed_at is null
                       and at >= date_trunc('month', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo') f on true
  where v.active and is_staff()
$$;

-- تسجيل: سولار / زيت / صيانة / قراءة عدّاد
create or replace function public.vehicle_log_add(p_vehicle bigint, p_kind text, p_km numeric, p_liters numeric default null, p_amount numeric default null,
  p_note text default null, p_photo text default null, p_trip bigint default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare last numeric; id bigint;
begin
  if not is_staff() then raise exception 'غير مسموح'; end if;
  if not exists (select 1 from vehicles where vehicles.id = p_vehicle and active) then raise exception 'اختر العربية'; end if;
  if p_kind not in ('fuel', 'oil', 'service', 'km') then raise exception 'نوع غير معروف'; end if;
  if p_km is null or p_km <= 0 then raise exception 'اكتب قراءة العدّاد'; end if;
  select max(km) into last from vehicle_logs where vehicle_id = p_vehicle and removed_at is null;
  if last is not null and p_km < last then raise exception 'العدّاد أقل من آخر قراءة (% كم) — راجع الرقم', last; end if;
  if last is not null and p_km - last > 3000 then raise exception 'العدّاد زاد % كم مرة واحدة — راجع الرقم', p_km - last; end if;
  if p_kind = 'fuel' and coalesce(p_liters, 0) <= 0 and coalesce(p_amount, 0) <= 0 then raise exception 'اكتب اللترات أو المبلغ'; end if;
  if p_kind = 'service' and coalesce(length(trim(p_note)), 0) < 3 then raise exception 'اكتب الصيانة التي تمت'; end if;
  insert into vehicle_logs (vehicle_id, kind, km, liters, amount, note, photo, trip_id)
    values (p_vehicle, p_kind, p_km, p_liters, p_amount, nullif(trim(p_note), ''), p_photo, p_trip) returning vehicle_logs.id into id;
  return id;
end $$;

create or replace function public.vehicle_logs_list(p_vehicle bigint, p_limit int default 60) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'kind', l.kind, 'km', l.km, 'liters', l.liters, 'amount', l.amount, 'note', l.note, 'photo', l.photo,
      'at', l.at, 'by', p.name, 'trip', t.no) order by l.at desc), '[]'::jsonb)
  from (select * from vehicle_logs where vehicle_id = p_vehicle and removed_at is null order by at desc limit least(p_limit, 300)) l
  left join profiles p on p.id = l.by left join trips t on t.id = l.trip_id
  where is_staff()
$$;

-- حرارة التلاجة عند الفرع: أول ما يوصل وأول ما يتحرّك (السواق بتاع الرحلة بس)
create or replace function public.trip_temp_set(p_trip bigint, p_loc text, p_kind text, p_temp numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cfg jsonb := (select value from settings where key = 'fleet'); bad boolean;
begin
  if not exists (select 1 from trips where id = p_trip and (driver_id = auth.uid() or is_owner() or has_perm('trips.load'))) then raise exception 'هذه ليست رحلتك'; end if;
  if p_kind not in ('arrive', 'leave') then raise exception 'نوع غير معروف'; end if;
  if p_temp is null or p_temp < -30 or p_temp > 40 then raise exception 'اكتب الحرارة صحيحة'; end if;
  if p_kind = 'leave' and not exists (select 1 from trip_temps where trip_id = p_trip and loc = p_loc and kind = 'arrive') then raise exception 'سجّل حرارة الوصول أولاً'; end if;
  insert into trip_temps (trip_id, loc, kind, temp) values (p_trip, p_loc, p_kind, p_temp)
    on conflict (trip_id, loc, kind) do update set temp = excluded.temp, at = now(), by = auth.uid();
  bad := p_temp > coalesce((cfg->>'temp_max')::numeric, 4) or p_temp < coalesce((cfg->>'temp_min')::numeric, -2);
  return jsonb_build_object('bad', bad, 'max', coalesce((cfg->>'temp_max')::numeric, 4), 'min', coalesce((cfg->>'temp_min')::numeric, -2));
end $$;

-- رحلات السواق ومعاها الحرارة لكل فرع واسم العربية المسجّلة
create or replace function public.driver_trips() returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'no', t.no, 'truck', t.truck, 'vehicle_id', (select v.id from vehicles v where v.name = t.truck),
    'status', t.status, 'left_at', t.left_at, 'loaded_ok_at', t.loaded_ok_at,
    'stops', (select coalesce(jsonb_agg(jsonb_build_object('loc', tc.to_loc, 'name', l.name, 'crates', tc.n, 'boxes', tc.b,
                 'transfer', (select jsonb_build_object('id', x.id, 'status', x.status) from transfers x where x.trip_id = t.id and x.to_loc = tc.to_loc limit 1),
                 'arrive', (select jsonb_build_object('temp', tt.temp, 'at', tt.at) from trip_temps tt where tt.trip_id = t.id and tt.loc = tc.to_loc and tt.kind = 'arrive'),
                 'leave', (select jsonb_build_object('temp', tt.temp, 'at', tt.at) from trip_temps tt where tt.trip_id = t.id and tt.loc = tc.to_loc and tt.kind = 'leave')) order by l.sort), '[]'::jsonb)
              from (select c.to_loc, count(distinct c.crate_id) n, count(b.box_sn) b from trip_crates c left join trip_boxes b on b.trip_id = c.trip_id and b.crate_id = c.crate_id and not b.removed
                    where c.trip_id = t.id group by c.to_loc) tc join locations l on l.id = tc.to_loc)) order by t.id desc), '[]'::jsonb)
  from trips t where t.driver_id = auth.uid() and (t.status <> 'done' or t.created_at > now() - interval '2 days')
$$;

-- للإدارة: إضافة/تعديل عربية
create or replace function public.vehicle_save(p_id bigint, p_name text, p_plate text, p_oil_every int, p_active boolean default true) returns bigint
language plpgsql security definer set search_path = public as $$
declare id bigint := p_id;
begin
  if not (is_owner() or has_perm('fleet.manage')) then raise exception 'تحتاج صلاحية «العربيات»'; end if;
  if coalesce(length(trim(p_name)), 0) < 2 then raise exception 'اكتب اسم العربية'; end if;
  if p_id is null then
    insert into vehicles (name, plate, oil_every_km, active) values (trim(p_name), nullif(trim(p_plate), ''), coalesce(p_oil_every, 10000), coalesce(p_active, true)) returning vehicles.id into id;
  else
    update vehicles set name = trim(p_name), plate = nullif(trim(p_plate), ''), oil_every_km = coalesce(p_oil_every, oil_every_km), active = coalesce(p_active, active) where vehicles.id = p_id;
  end if;
  return id;
end $$;

-- حرارة الرحلات للإدارة
create or replace function public.trip_temps_list(p_days int default 14) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('trip', t.no, 'truck', t.truck, 'driver', p.name, 'loc', l.name, 'kind', tt.kind, 'temp', tt.temp, 'at', tt.at,
      'bad', tt.temp > coalesce((s.value->>'temp_max')::numeric, 4) or tt.temp < coalesce((s.value->>'temp_min')::numeric, -2)) order by tt.at desc), '[]'::jsonb)
  from trip_temps tt join trips t on t.id = tt.trip_id join locations l on l.id = tt.loc left join profiles p on p.id = t.driver_id
  left join settings s on s.key = 'fleet'
  where is_staff() and tt.at > now() - make_interval(days => least(greatest(p_days, 1), 90))
$$;

revoke execute on function public.fleet_status() from anon;
revoke execute on function public.vehicle_log_add(bigint, text, numeric, numeric, numeric, text, text, bigint) from anon;
revoke execute on function public.vehicle_logs_list(bigint, int) from anon;
revoke execute on function public.trip_temp_set(bigint, text, text, numeric) from anon;
revoke execute on function public.vehicle_save(bigint, text, text, int, boolean) from anon;
revoke execute on function public.trip_temps_list(int) from anon;
