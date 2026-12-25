-- 0169 (شادي ٢٥ ديسمبر): الديلفيري = الطيار = المندوب. is_pilot_job(job) = طيار|ديلف|دليف|مندوب|delivery، وبقت هي الفحص الوحيد
-- في staff_punch، founder_insights، att_pilot_auto_review، fence_of، att_rules_list (بدل job ilike '%طيار%' و job ~ '(طيار|ديلف)').
-- محمد سعدالدين ومحمد جميل ومحمد عيد اتعملهم employee_attendance place_mode 'pilot' (ماكانش ليهم صف، فكانوا بيتعاملوا كموظفين فرع).
create or replace function public.is_pilot_job(j text) returns boolean language sql immutable as $$
  select coalesce(j, '') ~* '(طيار|ديلف|دليف|مندوب|delivery)'
$$;
do $$ declare f regprocedure; d text; n text;
begin
  foreach f in array array['public.staff_punch(text,double precision,double precision,double precision,text,text,text,text,text)'::regprocedure,
                           'public.founder_insights(integer)'::regprocedure, 'public.att_pilot_auto_review()'::regprocedure,
                           'public.fence_of(uuid)'::regprocedure, 'public.att_rules_list()'::regprocedure] loop
    d := pg_get_functiondef(f);
    n := replace(replace(d, $q$p.job ilike '%طيار%'$q$, 'is_pilot_job(p.job)'), $q$p.job ~ '(طيار|ديلف)'$q$, 'is_pilot_job(p.job)');
    if n = d then raise exception 'no change in %', f; end if;
    execute n;
  end loop;
end $$;
