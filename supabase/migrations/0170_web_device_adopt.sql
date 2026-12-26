-- 0170 (٢٦ ديسمبر): نسخة المتصفح /m (آيفون + أندرويد أقدم من ٧ اللي الـAPK مابيتسطّبش عليه) بتبعت رقم جهاز ثابت 'web-…' محفوظ في المتصفح
-- بدل 'unknown'. staff_punch: الموبايل المتسجّل '*' / 'unknown' / 'ios' / '' ياخد الرقم الجديد أول مرة من غير علامة «موبايل جديد».
do $$ declare d text := pg_get_functiondef('public.staff_punch(text,double precision,double precision,double precision,text,text,text,text,text)'::regprocedure);
  o text := $q$elsif dev.device_id = '*' then$q$;
begin
  if position(o in d) = 0 then raise exception 'staff_punch changed'; end if;
  execute replace(d, o, $q$elsif dev.device_id in ('*', 'unknown', 'ios', '') then$q$);
end $$;
