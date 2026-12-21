-- 0127: وقت الوردية في التقويم بالصبح/المسا («10:00 ص ← 7:00 م»)
create or replace function t12ar(t time) returns text language sql immutable set search_path = public as $$
  select case when t is null then null else ltrim(to_char(t, 'HH12'), '0') || ':' || to_char(t, 'MI') || case when t < '12:00' then ' ص' else ' م' end end
$$;
do $$ declare d text := pg_get_functiondef('public.my_cal_shifts(uuid,date,date)'::regprocedure);
begin
  if position($q$to_char(st, 'HH12:MI') || ' ← ' || to_char(en, 'HH12:MI')$q$ in d) = 0 then raise exception 'my_cal_shifts changed'; end if;
  execute replace(d, $q$to_char(st, 'HH12:MI') || ' ← ' || to_char(en, 'HH12:MI')$q$, $q$t12ar(st) || ' ← ' || t12ar(en)$q$);
end $$;
