-- 0132: تطبيق المؤسس «الحضور والإنتاجية»: قايمة كل الموظفين (مش بس أكتر ١٥ حضور) عشان تفتح ملف أي حد
do $$ declare d text := pg_get_functiondef('public.founder_insights(integer)'::regprocedure);
  o text := $q$    'cashiers', (select coalesce(jsonb_agg(z order by z.v desc), '[]') from ($q$;
begin
  if position(o in d) = 0 then raise exception 'founder_insights changed'; end if;
  execute replace(d, o, $q$    'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'job', p.job, 'loc', l.name,
        'in', exists (select 1 from attendance a where a.user_id = p.id and a.kind = 'in' and a.status <> 'rejected' and a.at > now() - interval '20 hours'
                       and not exists (select 1 from attendance o where o.user_id = p.id and o.kind = 'out' and o.status <> 'rejected' and o.at > a.at))) order by l.sort nulls last, p.name), '[]')
      from profiles p left join locations l on l.id = p.home_loc
      where p.active and not p.is_test and not p.is_owner and exists (select 1 from employee_pay e where e.user_id = p.id)),
$q$ || o);
end $$;

-- ونوع مكان الحضور لكل موظف (مين بيحضر من أي مكان)
do $$ declare d text := pg_get_functiondef('public.founder_insights(integer)'::regprocedure);
  o text := $q$'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'job', p.job, 'loc', l.name,$q$;
begin
  if position(o in d) = 0 then raise exception 'founder_insights changed'; end if;
  execute replace(d, o, $q$'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'job', p.job, 'loc', l.name,
        'place', (select case when ea.free_place then 'من أي مكان' when ea.place_mode = 'pilot' then 'طيار: من فرعه' when ea.place_mode = 'any' then 'فرع أو مكان متسجّل' when ea.place_mode = 'places' then 'فروع معيّنة' else 'من فرعه' end
                  from (select coalesce(a.place_mode, case when p.work_place = 'outside' then 'any' when p.job ilike '%طيار%' then 'pilot' else 'branch' end) place_mode, coalesce(a.free_place, false) free_place
                          from (select 1) one left join employee_attendance a on a.user_id = p.id) ea),$q$);
end $$;
