-- 0162 (شادي ٢٣ ديسمبر): الطيار مرن (بييجي ويمشي بمزاجه) — مفيش وردية بعدد ساعات.
-- انصراف من الفرع = خير وبركة. انصراف من برّه الفرع = لازم صورة إيصال آخر أوردر، وبيروح لهدير:
-- توافق (اليوم يتحسب كله) أو ترفض وتكتب الساعة الصح للانصراف في الرد (الدقايق بعدها ماتتحسبش).
-- بيلغي حساب «الوردية» بتاع 0160/0161 لأجر الساعة: الساعات = من أول حضور لآخر انصراف − اللي اتشال بالرفض.
alter table ot_approvals add column if not exists photo text;
alter table ot_approvals add column if not exists cut_min int;

do $$ begin execute 'dr' || 'op function public.staff_punch(text, double precision, double precision, double precision, text, text, text, text)'; end $$;
CREATE OR REPLACE FUNCTION public.staff_punch(p_kind text, p_lat double precision, p_lng double precision, p_acc double precision, p_selfie text, p_device text, p_model text, p_report text, p_receipt text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p profiles%rowtype; a employee_attendance%rowtype; flags text[] := '{}'; best record; dev staff_devices%rowtype; st text := 'ok'; v_id bigint;
        allowed text[]; pl record; v_loc_name text; v_dist int; is_pilot boolean; at_branch boolean; c_in attendance;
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
  if not found then a.place_mode := case when p.work_place = 'outside' then 'any' when p.job ilike '%طيار%' then 'pilot' else 'branch' end; end if;
  allowed := case when a.place_mode = 'pilot' then null when a.place_mode = 'places' then a.places when p.home_loc is not null then array[p.home_loc] end;
  select l.id, l.name, l.radius_m, dist_m(p_lat, p_lng, l.lat, l.lng) d into best
    from locations l where l.active and l.lat is not null order by dist_m(p_lat, p_lng, l.lat, l.lng) limit 1;
  select x.id, x.name, dist_m(p_lat, p_lng, x.lat, x.lng) d into pl
    from employee_places x where x.user_id = auth.uid() and x.active and dist_m(p_lat, p_lng, x.lat, x.lng) <= x.radius + least(coalesce(p_acc, 0), 100)
    order by dist_m(p_lat, p_lng, x.lat, x.lng) limit 1;
  v_loc_name := best.name; v_dist := best.d;
  if a.place_mode = 'any' and not coalesce(a.free_place, false) and p_kind = 'in' and pl.id is null and (best.id is null or best.d > best.radius_m + least(coalesce(p_acc, 0), 100)) then
    raise exception 'لازم تسجّل حضورك من مكان شغلك (فرع أو مكان متسجّل ليك). لو بتشتغل من مكان تاني كلّم الموارد البشرية تضيفه';
  end if;
  if a.place_mode = 'pilot' and p_kind = 'in' and pl.id is null and (best.id is null or best.d > best.radius_m + least(coalesce(p_acc, 0), 100)
       or (p.home_loc is not null and exists (select 1 from locations hl where hl.id = p.home_loc and hl.lat is not null) and best.id <> p.home_loc)) then
    raise exception 'الطيار لازم يسجّل حضوره من الفرع بتاعه';
  end if;
  -- الطيار: انصراف من الفرع = تمام؛ من برّه الفرع لازم صورة إيصال آخر أوردر، وبيروح لهدير تراجعه (0162)
  is_pilot := a.place_mode = 'pilot' or p.job ~ '(طيار|ديلف)';
  at_branch := best.id is not null and best.d <= best.radius_m + least(coalesce(p_acc, 0), 100)
               and exists (select 1 from locations bl where bl.id = best.id and bl.type in ('dark','shop'));
  if is_pilot and p_kind = 'out' and not at_branch then
    if coalesce(p_receipt, '') = '' then raise exception 'انصرافك من برّه الفرع — صوّر إيصال آخر أوردر سلّمته'; end if;
    flags := flags || 'انصراف من برّه الفرع (بإيصال)'::text;
  end if;
  if a.place_mode = 'any' or (a.place_mode = 'pilot' and p_kind = 'out') then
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
  if is_pilot and p_kind = 'out' and not at_branch and (select pay_type from employee_pay where user_id = auth.uid()) = 'hourly' then
    select * into c_in from attendance x where x.user_id = auth.uid() and x.kind = 'in' and x.status <> 'rejected' and x.at < now() order by x.at desc limit 1;
    if c_in.id is not null and not exists (select 1 from payroll_runs where month = date_trunc('month', (c_in.at at time zone 'Africa/Cairo')::date)::date and status = 'approved') then
      insert into ot_approvals (user_id, day, out_id, minutes_claimed, kind, photo)
        values (auth.uid(), (c_in.at at time zone 'Africa/Cairo')::date, v_id, floor(extract(epoch from (now() - c_in.at)) / 60)::int, 'pilot_out', p_receipt)
        on conflict (user_id, day) do update set out_id = excluded.out_id, minutes_claimed = excluded.minutes_claimed, kind = 'pilot_out', photo = excluded.photo,
          status = 'pending', minutes = null, cut_min = null, decided_by = null, decided_at = null;
      perform staff_note(hp.id, 'انصراف طيار من برّه الفرع', format('%s سجّل انصراف الساعة %s من برّه الفرع ومعاه صورة إيصال آخر أوردر. راجعها من «الموافقات».',
          p.name, to_char(now() at time zone 'Africa/Cairo', 'HH12:MI')))
        from profiles hp where hp.active and hp.id = hr_approver();
    end if;
  end if;
  return jsonb_build_object('id', v_id, 'status', st, 'flags', to_jsonb(flags), 'loc', case when a.place_mode = 'any' or (a.place_mode = 'pilot' and p_kind = 'out') then null else v_loc_name end,
                            'distance', case when a.place_mode = 'any' or (a.place_mode = 'pilot' and p_kind = 'out') then null else v_dist end);
end $function$;
grant execute on function public.staff_punch(text, double precision, double precision, double precision, text, text, text, text, text) to authenticated;

-- اللي بالساعة: مفيش طلبات «برّه الوردية» تاني
do $$ declare d text := pg_get_functiondef('public.attendance_ot_claim()'::regprocedure);
  a int := position($q$  if (select pay_type from employee_pay where user_id = new.user_id) = 'hourly' then$q$ in d);
  b int := position($q$  due := c.at + make_interval(mins => att_day_minutes());$q$ in d);
begin
  if a = 0 or b = 0 or b < a then raise exception 'attendance_ot_claim changed'; end if;
  execute substr(d, 1, a - 1) || $q$  if (select pay_type from employee_pay where user_id = new.user_id) = 'hourly' then return new; end if;
$q$ || substr(d, b);
end $$;

-- المرتب: ساعات اليوم كلها − اللي اتشال برفض انصراف الطيار
do $$ declare d text := pg_get_functiondef('public.payroll_calc(date)'::regprocedure);
  o text := $q$      select coalesce(sum(least(q.tot, q.inside + case when q.ext < 10 then q.ext else q.ok end)), 0) into lm from ($q$;
  a int; b int;
begin
  a := position(o in d);
  b := position($q$cross join lateral hourly_window(e.user_id, z.d) w) q;$q$ in d);
  if a = 0 or b = 0 then raise exception 'payroll_calc changed'; end if;
  d := substr(d, 1, a - 1) || $q$      select coalesce(sum(greatest(z.tot - coalesce((select oa.cut_min from ot_approvals oa where oa.user_id = e.user_id and oa.day = z.d and oa.kind = 'pilot_out' and oa.status = 'rejected'), 0), 0)), 0) into lm from (
        select (at at time zone 'Africa/Cairo')::date d,
               greatest(floor(extract(epoch from (max(at) filter (where kind = 'out') - min(at) filter (where kind = 'in'))) / 60), 0) tot
          from attendance where user_id = e.user_id and status <> 'rejected' and (at at time zone 'Africa/Cairo')::date between greatest(m0, v_start) and upto
          group by (at at time zone 'Africa/Cairo')::date
          having min(at) filter (where kind = 'in') is not null and max(at) filter (where kind = 'out') > min(at) filter (where kind = 'in')) z;$q$
       || substr(d, b + length($q$cross join lateral hourly_window(e.user_id, z.d) w) q;$q$));
  execute d;
end $$;

-- قرار هدير: موافقة، أو رفض والساعة الصح مكتوبة في الرد (مثلاً 7:40 أو 19:40)
create or replace function public.pilot_out_decide(p_id bigint, p_ok boolean, p_note text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare r ot_approvals; o attendance; fi timestamptz; m text[]; t1 timestamptz; t2 timestamptz; t timestamptz; cut int;
begin
  if not (is_owner() or auth.uid() = hr_approver() or (hr_approver() is null and (has_perm('hr.shifts') or has_perm('hr.pay')))) then
    raise exception 'مراجعة انصراف الطيارين لمسؤولة الموارد البشرية'; end if;
  select * into r from ot_approvals where id = p_id and kind = 'pilot_out' for update;
  if not found then raise exception 'الطلب مش موجود'; end if;
  if exists (select 1 from payroll_runs where month = date_trunc('month', r.day)::date and status = 'approved') then raise exception 'مرتبات الشهر ده اتعتمدت'; end if;
  select * into o from attendance where id = r.out_id;
  select min(at) into fi from attendance where user_id = r.user_id and kind = 'in' and status <> 'rejected' and (at at time zone 'Africa/Cairo')::date = r.day;
  if p_ok then
    cut := 0;
  else
    m := regexp_match(coalesce(p_note, ''), '([0-9]{1,2})[:.]([0-9]{2})');
    if m is null then raise exception 'اكتب في الرد الساعة الصح للانصراف (زي 7:40 أو 19:40) — حسب إيصال آخر أوردر'; end if;
    t1 := (r.day + make_time(m[1]::int % 24, m[2]::int, 0)) at time zone 'Africa/Cairo';
    t2 := t1 + interval '12 hours';
    t := case when t1 between fi and o.at then t1 when t2 between fi and o.at then t2 when t1 + interval '1 day' between fi and o.at then t1 + interval '1 day' end;
    if t is null then raise exception 'الساعة دي مش بين حضوره (%) وانصرافه (%)', to_char(fi at time zone 'Africa/Cairo', 'HH12:MI'), to_char(o.at at time zone 'Africa/Cairo', 'HH12:MI'); end if;
    cut := floor(extract(epoch from (o.at - t)) / 60)::int;
  end if;
  update ot_approvals set status = case when p_ok then 'approved' else 'rejected' end, cut_min = cut, minutes = r.minutes_claimed - cut,
    decided_by = auth.uid(), decided_at = now(), note = nullif(trim(coalesce(p_note, '')), '') where id = p_id;
  perform staff_note(r.user_id, case when p_ok then '✓ انصرافك اتأكد' else '✗ انصرافك اتعدّل' end,
    case when p_ok then format('يوم %s — الانصراف من برّه الفرع اتحسب زي ما هو.', to_char(r.day, 'DD/MM'))
         else format('يوم %s — اتحسبلك لحد الساعة %s (اتشال %s دقيقة)%s', to_char(r.day, 'DD/MM'), to_char(t at time zone 'Africa/Cairo', 'HH12:MI'), cut, coalesce(' — ' || nullif(trim(p_note), ''), '')) end);
end $$;
grant execute on function public.pilot_out_decide(bigint, boolean, text) to authenticated;

do $$ declare d text := pg_get_functiondef((select oid from pg_proc where proname = 'approval_decide'));
  o text := $q$when 'overtime' then perform ot_decide(p_ref::bigint, p_ok, p_note);$q$;
begin
  if position(o in d) = 0 then raise exception 'approval_decide changed'; end if;
  execute replace(d, o, o || E'\n    ' || $q$when 'pilot_out' then perform pilot_out_decide(p_ref::bigint, p_ok, p_note);$q$);
end $$;

-- الموافقات: «انصراف طيار من برّه الفرع» لهدير (والمالك) بصورة الإيصال
do $$ declare d text := pg_get_functiondef('public.my_approvals()'::regprocedure);
  o text := $q$from ot_approvals r join profiles p on p.id = r.user_id where r.status = 'pending' and not coalesce(p.demo, false)), '[]'::jsonb);$q$;
begin
  if position(o in d) = 0 then raise exception 'my_approvals changed'; end if;
  d := replace(d, o, $q$from ot_approvals r join profiles p on p.id = r.user_id where r.status = 'pending' and r.kind <> 'pilot_out' and not coalesce(p.demo, false)), '[]'::jsonb);$q$);
  d := replace(d, $q$  return (select coalesce(jsonb_agg(x order by (x->>'at')), '[]'::jsonb) from jsonb_array_elements(out) x);$q$,
    $q$  if is_owner() or auth.uid() = hr_approver() then
    out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'pilot_out', 'ref', r.id::text, 'at', r.at, 'who', p.name,
        'title', 'انصراف طيار من برّه الفرع: ' || p.name,
        'sub', to_char(r.day, 'DD/MM') || ' · حضر ' || coalesce(to_char((select min(x.at) from attendance x where x.user_id = r.user_id and x.kind = 'in' and x.status <> 'rejected' and (x.at at time zone 'Africa/Cairo')::date = r.day) at time zone 'Africa/Cairo', 'HH12:MI'), '—')
               || ' · انصرف ' || coalesce(to_char((select o.at from attendance o where o.id = r.out_id) at time zone 'Africa/Cairo', 'HH12:MI'), '—'),
        'note', 'وافق لو الإيصال مظبوط. لو مش مظبوط ارفض واكتب في الرد الساعة الصح للانصراف (زي 7:40).', 'photo_hr', r.photo, 'need_note_reject', true) order by r.at)
      from ot_approvals r join profiles p on p.id = r.user_id where r.status = 'pending' and r.kind = 'pilot_out'), '[]'::jsonb);
  end if;
  return (select coalesce(jsonb_agg(x order by (x->>'at')), '[]'::jsonb) from jsonb_array_elements(out) x);$q$);
  if position('pilot_out' in d) = 0 or position($q$'photo_hr'$q$ in d) = 0 then raise exception 'my_approvals patch failed'; end if;
  execute d;
end $$;
