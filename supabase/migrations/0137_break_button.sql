-- 0137 (شادي ٢٢ ديسمبر): زرار «توقف للراحة» ↔ «عودة للعمل».
-- ساعة الراحة (hr.auto_out.break_min) على أكتر من مرة في اليوم (بتتجمع)، والخروج من المكان بيتحسب منها كمان.
-- قاعدة «الموبايل فصل ٣٠ دقيقة» برّه وقت الراحة بس.
alter table att_away add column if not exists manual boolean not null default false;
alter table att_away add column if not exists warned boolean not null default false;

create or replace function my_break()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cfg jsonb := coalesce((select value from settings where key = 'hr.auto_out'), '{}'); c attendance; v_day date; used int; o att_away; lim int;
begin
  c := open_checkin(auth.uid());
  if c.id is null then return jsonb_build_object('in', false); end if;
  v_day := (c.at at time zone 'Africa/Cairo')::date; lim := coalesce((cfg->>'break_min')::int, 60);
  select * into o from att_away where user_id = auth.uid() and back_at is null order by left_at desc limit 1;
  select coalesce(sum(floor(extract(epoch from (coalesce(back_at, now()) - left_at)) / 60)), 0) into used from att_away where user_id = auth.uid() and day = v_day;
  return jsonb_build_object('in', true, 'on', o.id is not null, 'manual', coalesce(o.manual, false), 'since', o.left_at,
    'used_min', used, 'break_min', lim, 'left_min', greatest(lim - used, 0), 'times', (select count(*) from att_away where user_id = auth.uid() and day = v_day));
end $$;

create or replace function break_start()
returns jsonb language plpgsql security definer set search_path = public as $$
declare c attendance := open_checkin(auth.uid()); v_day date; used int; lim int := coalesce((select (value->>'break_min')::int from settings where key = 'hr.auto_out'), 60);
begin
  if c.id is null then raise exception 'سجّل حضور الأول'; end if;
  if exists (select 1 from att_away where user_id = auth.uid() and back_at is null) then raise exception 'إنت في الراحة دلوقتي'; end if;
  v_day := (c.at at time zone 'Africa/Cairo')::date;
  select coalesce(sum(floor(extract(epoch from (back_at - left_at)) / 60)), 0) into used from att_away where user_id = auth.uid() and day = v_day;
  if used >= lim then raise exception 'خلّصت ساعة الراحة النهارده (% دقيقة)', lim; end if;
  insert into att_away (user_id, day, left_at, manual) values (auth.uid(), v_day, now(), true);
  return my_break();
end $$;

create or replace function break_end()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update att_away set back_at = now() where user_id = auth.uid() and back_at is null;
  if not found then raise exception 'إنت مش في الراحة'; end if;
  update att_track set last_at = now() where user_id = auth.uid() and day >= (now() at time zone 'Africa/Cairo')::date - 1;
  return my_break();
end $$;
revoke all on function my_break(), break_start(), break_end() from public, anon;
grant execute on function my_break(), break_start(), break_end() to authenticated;

-- الرجوع للمكان (Geofence/الإشارة) بيقفل الخروج الأوتوماتيك بس، مش الراحة اللي الموظف داسها بنفسه
do $$ declare d text := pg_get_functiondef('public.staff_geo_event(text,timestamp with time zone)'::regprocedure);
  o text := $q$    update att_away set back_at = greatest(v_at, left_at) where user_id = auth.uid() and back_at is null;$q$;
begin
  if position(o in d) = 0 then raise exception 'staff_geo_event changed'; end if;
  execute replace(d, o, $q$    update att_away set back_at = greatest(v_at, left_at) where user_id = auth.uid() and back_at is null and not manual;$q$);
end $$;

-- التيك: الـ ٣٠ دقيقة برّه الراحة بس، وتنبيه قبل ما الراحة تخلص بـ ٥ دقايق
do $$ declare d text := pg_get_functiondef('public.att_away_tick()'::regprocedure);
  o1 text := $q$ and t.pings >= 3$q$;
  o2 text := $q$    if used > coalesce((cfg->>'break_min')::int, 60) then$q$;
begin
  if position(o1 in d) = 0 or position(o2 in d) = 0 then raise exception 'att_away_tick changed'; end if;
  d := replace(d, o1, $q$ and t.pings >= 3
            and not exists (select 1 from att_away x where x.user_id = t.user_id and x.back_at is null)
            and not exists (select 1 from att_away x where x.user_id = t.user_id and x.back_at > now() - make_interval(mins => v_off))$q$);
  d := replace(d, o2, $q$    if not w.warned and used >= coalesce((cfg->>'break_min')::int, 60) - 5 and used <= coalesce((cfg->>'break_min')::int, 60) then
      update att_away set warned = true where id = w.id;
      perform staff_note(w.user_id, '⏰ الراحة هتخلص', 'فاضل حوالي ٥ دقايق من ساعة الراحة. دوس «عودة للعمل» أو ارجع مكان الشغل، وإلا هيتسجّل انصرافك من وقت ما بدأت الراحة.');
    end if;
$q$ || o2);
  execute d;
end $$;
