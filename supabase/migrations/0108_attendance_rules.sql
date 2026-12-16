-- 0108: قواعد الحضور لكل موظف (هدير — شؤون العاملين، 16 ديسمبر)
-- • الساعات: ثابتة (ميعاد بداية) أو مرنة (يحضر في أي وقت ويكمّل عدد ساعات) — المرن مفيش عليه تأخير
-- • المكان: فرعه بس، أو فروع معيّنة، أو من أي مكان — وممكن كمان من البيت (أيام معيّنة أو كل الأيام)

create table if not exists public.employee_attendance (
  user_id uuid primary key references public.profiles(id),
  hours_mode text not null default 'fixed' check (hours_mode in ('fixed', 'flex')),
  flex_hours numeric(4,1) check (flex_hours is null or (flex_hours > 0 and flex_hours <= 16)),
  place_mode text not null default 'branch' check (place_mode in ('branch', 'places', 'any')),
  places text[] not null default '{}',
  home_ok boolean not null default false,
  home_lat double precision, home_lng double precision,
  home_radius int not null default 150 check (home_radius between 20 and 2000),
  home_days smallint[],            -- أيام الأسبوع (0 = الأحد … 6 = السبت)؛ فاضي = أي يوم
  note text,
  updated_by uuid, updated_at timestamptz not null default now()
);
alter table public.employee_attendance enable row level security;

-- عدد ساعات المرن (null = مواعيد ثابتة)
create or replace function public.att_flex(p_user uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select case when hours_mode = 'flex' then coalesce(flex_hours, coalesce((select (value->>'day_hours')::numeric from settings where key = 'hr.payroll'), 8)) end
    from employee_attendance where user_id = p_user
$$;
revoke all on function public.att_flex(uuid) from public, anon;
grant execute on function public.att_flex(uuid) to authenticated;

-- القائمة لصفحة «قواعد الحضور»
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
        'home_ok', coalesce(a.home_ok, false), 'home_lat', a.home_lat, 'home_lng', a.home_lng, 'home_radius', coalesce(a.home_radius, 150), 'home_days', a.home_days,
        'saved', a.user_id is not null) order by p.name)
      from profiles p left join employee_pay ep on ep.user_id = p.id left join employee_attendance a on a.user_id = p.id
      where p.active and p.deleted_at is null and not p.is_owner and not p.is_test), '[]'),
    'locs', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'type', type, 'lat', lat, 'lng', lng, 'radius', radius_m) order by sort)
      from locations where active and type in ('dark', 'shop', 'factory', 'warehouse') and (type <> 'warehouse' or id = 'main')), '[]'),
    'day_hours', coalesce((select (value->>'day_hours')::numeric from settings where key = 'hr.payroll'), 8));
end $$;
revoke all on function public.att_rules_list() from public, anon;
grant execute on function public.att_rules_list() to authenticated;

create or replace function public.att_rule_save(p_user uuid, p_hours_mode text, p_flex_hours numeric, p_place_mode text, p_places text[],
  p_home_ok boolean, p_home_lat double precision, p_home_lng double precision, p_home_radius int, p_home_days smallint[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not has_perm('hr.shifts') then raise exception 'محتاج صلاحية «الورديات والأذون لكل الموظفين»'; end if;
  if p_hours_mode = 'flex' and coalesce(p_flex_hours, 0) <= 0 then raise exception 'اكتب عدد الساعات المطلوبة في اليوم'; end if;
  if p_place_mode = 'places' and coalesce(array_length(p_places, 1), 0) = 0 then raise exception 'اختار الفروع اللي يحضر منها'; end if;
  if p_home_ok and (p_home_lat is null or p_home_lng is null) then raise exception 'حط مكان البيت (لينك جوجل مابس أو الإحداثيات)'; end if;
  insert into employee_attendance (user_id, hours_mode, flex_hours, place_mode, places, home_ok, home_lat, home_lng, home_radius, home_days, updated_by, updated_at)
  values (p_user, p_hours_mode, case when p_hours_mode = 'flex' then p_flex_hours end, p_place_mode, case when p_place_mode = 'places' then p_places else '{}' end,
          coalesce(p_home_ok, false), p_home_lat, p_home_lng, coalesce(p_home_radius, 150), nullif(p_home_days, '{}'), auth.uid(), now())
  on conflict (user_id) do update set hours_mode = excluded.hours_mode, flex_hours = excluded.flex_hours, place_mode = excluded.place_mode, places = excluded.places,
    home_ok = excluded.home_ok, home_lat = excluded.home_lat, home_lng = excluded.home_lng, home_radius = excluded.home_radius, home_days = excluded.home_days,
    updated_by = excluded.updated_by, updated_at = excluded.updated_at;
end $$;
revoke all on function public.att_rule_save(uuid, text, numeric, text, text[], boolean, double precision, double precision, int, smallint[]) from public, anon;
grant execute on function public.att_rule_save(uuid, text, numeric, text, text[], boolean, double precision, double precision, int, smallint[]) to authenticated;

-- مكان الفرع للحضور (شؤون العاملين تقدر تظبطه من نفس الصفحة)
create or replace function public.att_loc_set(p_loc text, p_lat double precision, p_lng double precision, p_radius int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (has_perm('hr.shifts') or has_perm('settings.edit') or has_perm('stock.edit')) then raise exception 'مش مسموح'; end if;
  update locations set lat = p_lat, lng = p_lng, radius_m = greatest(coalesce(p_radius, 150), 20) where id = p_loc;
end $$;
revoke all on function public.att_loc_set(text, double precision, double precision, int) from public, anon;
grant execute on function public.att_loc_set(text, double precision, double precision, int) to authenticated;

-- التسجيل: يتأكد من المكان حسب قاعدة الموظف
create or replace function public.staff_punch(p_kind text, p_lat double precision, p_lng double precision, p_acc double precision, p_selfie text, p_device text, p_model text, p_report text)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare p profiles%rowtype; a employee_attendance%rowtype; flags text[] := '{}'; best record; dev staff_devices%rowtype; st text := 'ok'; v_id bigint;
        allowed text[]; home_d int; at_home boolean := false; v_loc_name text;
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
  if not found then a.place_mode := case when p.work_place = 'outside' then 'any' else 'branch' end; a.home_ok := false; end if;
  allowed := case when a.place_mode = 'places' then a.places when p.home_loc is not null then array[p.home_loc] end;
  select l.id, l.name, l.radius_m, dist_m(p_lat, p_lng, l.lat, l.lng) d into best
    from locations l where l.active and l.lat is not null order by dist_m(p_lat, p_lng, l.lat, l.lng) limit 1;
  v_loc_name := best.name;
  -- البيت (لو مسموح النهارده)
  if a.home_ok and a.home_lat is not null
     and (a.home_days is null or extract(dow from (now() at time zone 'Africa/Cairo'))::smallint = any (a.home_days)) then
    home_d := dist_m(p_lat, p_lng, a.home_lat, a.home_lng);
    at_home := home_d <= a.home_radius + least(coalesce(p_acc, 0), 100);
  end if;
  if a.place_mode = 'any' then
    null; -- من أي مكان: مفيش تحقق مكان
  elsif at_home then
    flags := flags || 'من البيت'::text; v_loc_name := 'البيت';
  elsif best.id is null then flags := flags || 'مفيش مواقع متحدد لها إحداثيات'::text;
  elsif best.d > best.radius_m + least(coalesce(p_acc, 0), 100) then flags := flags || format('برّه النطاق (%s متر من %s)', best.d, best.name);
  elsif allowed is not null and not (best.id = any (allowed)) then flags := flags || format('سجّل في %s مش مكانه', best.name);
  end if;
  if coalesce((select value::text::boolean from settings where key = 'hr.one_device'), true) then
    select * into dev from staff_devices where user_id = auth.uid();
    if not found then insert into staff_devices (user_id, device_id, model) values (auth.uid(), coalesce(p_device, ''), p_model);
    elsif dev.device_id = '*' then update staff_devices set device_id = coalesce(p_device, ''), model = p_model, at = now() where user_id = auth.uid();  -- اتعمله "موبايل جديد" من السيستم
    elsif dev.device_id <> coalesce(p_device, '') then flags := flags || 'موبايل جديد'::text;
    end if;
  end if;
  if exists (select 1 from unnest(flags) f where f like 'برّه النطاق%' or f = 'موبايل جديد') then st := 'pending'; end if;
  insert into attendance (user_id, kind, location_id, lat, lng, accuracy, distance_m, selfie, device_id, report, status, flags)
    values (auth.uid(), p_kind, case when at_home then null else best.id end, p_lat, p_lng, p_acc, case when at_home then home_d else best.d end, p_selfie, p_device, nullif(trim(p_report), ''), st, flags) returning id into v_id;
  return jsonb_build_object('id', v_id, 'status', st, 'flags', to_jsonb(flags), 'loc', case when a.place_mode = 'any' and not at_home then null else v_loc_name end,
                            'distance', case when at_home then home_d when a.place_mode = 'any' then null else best.d end);
end $function$;

-- الساعات المرنة في الحسابات: البداية = أول حضور، والنهاية = بعدها بعدد الساعات (فمفيش تأخير، والانصراف بدري = نقص ساعات)
do $$
declare d text; f text;
begin
  foreach f in array array['att_summary', 'payroll_calc'] loop
    d := pg_get_functiondef(f::regproc);
    if position('att_flex(' in d) > 0 then continue; end if;
    if f = 'att_summary' then
      d := replace(d, $x$else t_start + make_interval(mins => (dh * 60)::int) end;$x$,
        $x$else t_start + make_interval(mins => (dh * 60)::int) end;
    if att_flex(p_user) is not null then t_start := coalesce(fi, t_start); t_end := t_start + make_interval(mins => (att_flex(p_user) * 60)::int); end if;$x$);
    else
      d := replace(d, $x$else t_start + make_interval(mins => (dh * 60)::int) end;$x$,
        $x$else t_start + make_interval(mins => (dh * 60)::int) end;
      if att_flex(e.user_id) is not null then t_start := coalesce(fi, t_start); t_end := t_start + make_interval(mins => (att_flex(e.user_id) * 60)::int); end if;$x$);
    end if;
    if position('att_flex(' in d) = 0 then raise exception 'patch % failed', f; end if;
    execute d;
  end loop;
end $$;
