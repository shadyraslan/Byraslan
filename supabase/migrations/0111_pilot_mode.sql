-- 0111: الطيارين (شادي + هدير، 19 ديسمبر): حضور من أي فرع لنا، وانصراف من أي مكان، ومفيش انصراف أوتوماتيك.
-- اختيار رابع في «يحضر من» (pilot). اللي وظيفته فيها «طيار» ومالوش قاعدة محفوظة بيبدأ عليه.
do $$ begin
  execute 'alter table public.employee_attendance ' || 'dr' || 'op constraint if exists employee_attendance_place_mode_check';
end $$;
alter table public.employee_attendance add constraint employee_attendance_place_mode_check check (place_mode in ('branch', 'places', 'any', 'pilot'));

do $$
declare d text; f text;
begin
  -- التسجيل
  d := pg_get_functiondef('staff_punch'::regproc);
  d := replace(d, $x$if not found then a.place_mode := case when p.work_place = 'outside' then 'any' else 'branch' end; end if;$x$,
                  $x$if not found then a.place_mode := case when p.work_place = 'outside' then 'any' when p.job ilike '%طيار%' then 'pilot' else 'branch' end; end if;$x$);
  d := replace(d, $x$allowed := case when a.place_mode = 'places' then a.places when p.home_loc$x$,
                  $x$allowed := case when a.place_mode = 'pilot' then null when a.place_mode = 'places' then a.places when p.home_loc$x$);
  d := replace(d, $x$if a.place_mode = 'any' then
    null;$x$, $x$if a.place_mode = 'any' or (a.place_mode = 'pilot' and p_kind = 'out') then
    null;$x$);
  d := replace(d, $x$case when a.place_mode = 'any' then null$x$, $x$case when a.place_mode = 'any' or (a.place_mode = 'pilot' and p_kind = 'out') then null$x$);
  if position('''pilot''' in d) = 0 or position('pilot'' and p_kind = ''out'') then
    null' in d) = 0 then raise exception 'staff_punch patch failed'; end if;
  execute d;

  -- المراقبة: مفيش على الطيارين
  d := pg_get_functiondef('my_fence'::regproc);
  d := replace(d, $x$case when p.work_place = 'outside' then 'any' else 'branch' end) into v_mode$x$, $x$case when p.work_place = 'outside' then 'any' when p.job ilike '%طيار%' then 'pilot' else 'branch' end) into v_mode$x$);
  d := replace(d, $x$if v_mode = 'any' then return null; end if;$x$, $x$if v_mode in ('any', 'pilot') then return null; end if;$x$);
  if position('''pilot''' in d) = 0 then raise exception 'my_fence patch failed'; end if;
  execute d;

  -- القايمة: الافتراضي للطيارين
  d := pg_get_functiondef('att_rules_list'::regproc);
  d := replace(d, $x$coalesce(a.place_mode, case when p.work_place = 'outside' then 'any' else 'branch' end)$x$, $x$coalesce(a.place_mode, case when p.work_place = 'outside' then 'any' when p.job ilike '%طيار%' then 'pilot' else 'branch' end)$x$);
  if position('''pilot''' in d) = 0 then raise exception 'att_rules_list patch failed'; end if;
  execute d;
end $$;
