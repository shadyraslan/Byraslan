-- 0140 (شادي ٢٣ ديسمبر): اللي قال «وقت إضافي» وعدّى ١٢ بالليل من غير ما يسجّل انصراف = انصراف محسوب ٩ ساعات وملوش إضافي.
do $$ declare d text := pg_get_functiondef('public.att_end_tick()'::regprocedure);
  o1 text := $q$      if e.answer = 'overtime' then v_out := ((r.at at time zone 'Africa/Cairo')::date + 1)::timestamp at time zone 'Africa/Cairo';
      else v_out := least(due, now()); end if;$q$;
  o2 text := $q$array[case when e.answer = 'overtime' then 'انصراف ١٢ بالليل — وقت إضافي محتاج تأكيد' else 'انصراف أوتوماتيك — ما ردّش (محسوب ٩ ساعات)' end]$q$;
  o3 text := $q$      if e.answer = 'overtime' then
        perform staff_note(h, 'وقت إضافي محتاج تأكيد'$q$;
begin
  if position(o1 in d) = 0 or position(o2 in d) = 0 or position(o3 in d) = 0 then raise exception 'att_end_tick changed'; end if;
  d := replace(d, o1, $q$      v_out := least(due, now());$q$);
  d := replace(d, o2, $q$array[case when e.answer = 'overtime' then 'انصراف أوتوماتيك — قال وقت إضافي وما سجّلش انصراف (محسوب ٩ ساعات، ملوش إضافي)' else 'انصراف أوتوماتيك — ما ردّش (محسوب ٩ ساعات)' end]$q$);
  d := replace(d, o3, $q$      if false then
        perform staff_note(h, 'وقت إضافي محتاج تأكيد'$q$);
  execute d;
end $$;
