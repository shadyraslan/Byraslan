-- 0165 (٢٥ ديسمبر): att_end_tick كانت بتقع من ٢٣ ديسمبر ٥:١٠ م («cannot cast type record to attendance» عند att_is_remote(r))
-- أول ما أي حد يعدّي ٩ ساعات — فمحدش وصله سؤال «لسه شغال؟» ولا اتقفل يوم بعد نص الليل. r بقى من نوع attendance.
do $$ declare d text := pg_get_functiondef('public.att_end_tick()'::regprocedure);
begin
  if position('declare r record;' in d) = 0 then raise exception 'att_end_tick changed'; end if;
  execute replace(d, 'declare r record;', 'declare r attendance;');
end $$;
