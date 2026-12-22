-- 0133: ملف الموظف: «الحضور» يفرّق بين «من أي مكان» (free_place) و«فرع أو مكان متسجّل»، والأوقات بالصبح/المسا
do $$ declare d text := pg_get_functiondef('public.staff_profile(uuid)'::regprocedure);
begin
  if position($q$'place', a.place_mode,$q$ in d) = 0 then raise exception 'staff_profile changed'; end if;
  d := replace(d, $q$'place', a.place_mode,$q$, $q$'place', case when a.free_place then 'free' else a.place_mode end,$q$);
  d := replace(d, $q$to_char(a.at at time zone 'Africa/Cairo', 'HH12:MI')$q$, $q$t12ar((a.at at time zone 'Africa/Cairo')::time)$q$);
  d := replace(d, $q$to_char(min(a.at) filter (where a.kind = 'in') at time zone 'Africa/Cairo', 'HH12:MI')$q$, $q$t12ar((min(a.at) filter (where a.kind = 'in') at time zone 'Africa/Cairo')::time)$q$);
  d := replace(d, $q$to_char(max(a.at) filter (where a.kind = 'out') at time zone 'Africa/Cairo', 'HH12:MI')$q$, $q$t12ar((max(a.at) filter (where a.kind = 'out') at time zone 'Africa/Cairo')::time)$q$);
  execute d;
end $$;
