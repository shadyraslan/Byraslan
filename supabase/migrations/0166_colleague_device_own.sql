-- 0166 (٢٥ ديسمبر): «موبايل زميل» (0163) كان بيعلّم حضور صحيح: تابلت مشترك متسجّل لأكتر من موظف، و«سجّل لزميل» اللي بيبعت موبايل الزميل
-- المتسجّل. دلوقتي لو الموبايل متسجّل للموظف نفسه مفيش علامة. (حضور دنيا جابر وداليا الصبح اتوافق عليه لأنه كان بالرقم السري من موبايلهم المتسجّل.)
do $$ declare d text := pg_get_functiondef('public.staff_punch(text,double precision,double precision,double precision,text,text,text,text,text)'::regprocedure);
  o text := $q$  if coalesce(p_device, '') not in ('', '*', 'unknown', 'ios') and exists ($q$;
begin
  if position(o in d) = 0 then raise exception 'staff_punch changed'; end if;
  execute replace(d, o, $q$  if coalesce(p_device, '') not in ('', '*', 'unknown', 'ios')
     and not exists (select 1 from staff_devices own where own.user_id = auth.uid() and own.device_id = p_device and coalesce(dev.device_id, '') = p_device)
     and exists ($q$);
end $$;
