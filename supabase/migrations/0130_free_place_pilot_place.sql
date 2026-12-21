-- 0130 (شادي ٢٢ ديسمبر): حازم (سائق) يسجّل من أي مكان (free_place)، الطيار لازم يسجّل حضور من مكان محدد،
-- وفصل الموبايل ٣٠ دقيقة = انصراف حتى لو في البريك (ملوش علاقة بالبريك)
alter table employee_attendance add column if not exists free_place boolean not null default false;
update employee_attendance a set free_place = true, place_mode = 'any' from profiles p where p.id = a.user_id and p.name = 'حازم كحيل';

do $$ declare d text := pg_get_functiondef('public.staff_punch'::regproc);
  o1 text := $q$  if a.place_mode = 'any' and p_kind = 'in' and pl.id is null$q$;
  o2 text := $q$  if a.place_mode = 'any' or (a.place_mode = 'pilot' and p_kind = 'out') then$q$;
begin
  if position(o1 in d) = 0 or position(o2 in d) = 0 then raise exception 'staff_punch changed'; end if;
  d := replace(d, o1, $q$  if a.place_mode = 'any' and not coalesce(a.free_place, false) and p_kind = 'in' and pl.id is null$q$);
  d := replace(d, o2, $q$  if a.place_mode = 'pilot' and p_kind = 'in' and pl.id is null and (best.id is null or best.d > best.radius_m + least(coalesce(p_acc, 0), 100)
       or (p.home_loc is not null and exists (select 1 from locations hl where hl.id = p.home_loc and hl.lat is not null) and best.id <> p.home_loc)) then
    raise exception 'الطيار لازم يسجّل حضوره من الفرع بتاعه';
  end if;
$q$ || o2);
  execute d;
end $$;

do $$ declare d text := pg_get_functiondef('public.fence_of(uuid)'::regprocedure);
  o text := $q$  if v_mode = 'pilot' then return null; end if;$q$;
begin
  if position(o in d) = 0 then raise exception 'fence_of changed'; end if;
  execute replace(d, o, $q$  if v_mode = 'pilot' or exists (select 1 from employee_attendance where user_id = p_user and free_place) then return null; end if;$q$);
end $$;

do $$ declare d text := pg_get_functiondef('public.att_away_tick()'::regprocedure);
  o text := $q$            and not exists (select 1 from att_away x where x.user_id = t.user_id and x.back_at is null)
$q$;
begin
  if position(o in d) = 0 then raise exception 'att_away_tick changed'; end if;
  d := replace(d, o, '');
  d := replace(d, $q$      values (w.user_id, 'out', w.last_at, w.lat, w.lng, 'ok', array['انصراف أوتوماتيك — الموبايل فصل'], null);$q$,
                  $q$      values (w.user_id, 'out', w.last_at, w.lat, w.lng, 'ok', array['انصراف أوتوماتيك — الموبايل فصل'], null);
    update att_away set back_at = greatest(left_at, least(w.last_at, now())) where user_id = w.user_id and back_at is null;$q$);
  execute d;
end $$;

-- صفحة قواعد الحضور: اختيار «من أي مكان خالص» = place_mode 'free' من الصفحة → any + free_place
do $$ declare d text := pg_get_functiondef('public.att_rule_save(uuid,text,numeric,text,text[],boolean,double precision,double precision,integer,smallint[])'::regprocedure);
begin
  if position('updated_by = excluded.updated_by, updated_at = excluded.updated_at;' in d) = 0 then raise exception 'att_rule_save changed'; end if;
  d := replace(d, $q$begin
  if not has_perm('hr.shifts')$q$, $q$declare v_free boolean := p_place_mode = 'free';
begin
  if v_free then p_place_mode := 'any'; end if;
  if not has_perm('hr.shifts')$q$);
  d := replace(d, 'updated_by = excluded.updated_by, updated_at = excluded.updated_at;', 'updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  update employee_attendance set free_place = v_free where user_id = p_user;');
  execute d;
end $$;

-- قايمة قواعد الحضور بترجّع 'free' للي بيحضر من أي مكان خالص
do $$ declare d text := pg_get_functiondef('public.att_rules_list()'::regprocedure);
  o text := $q$'place_mode', coalesce(a.place_mode,$q$;
begin
  if position(o in d) = 0 then raise exception 'att_rules_list changed'; end if;
  execute replace(d, o, $q$'place_mode', coalesce(case when a.free_place then 'free' end, a.place_mode,$q$);
end $$;
