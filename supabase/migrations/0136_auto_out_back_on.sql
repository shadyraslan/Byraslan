-- 0136 (شادي ٢٢ ديسمبر ١٢:٢٥م: ملاحظات الجزء ١٣ مش قراراته): الانصراف الأوتوماتيك يرجع زي ما قرر بالليل.
-- بس عشان الموبايلات اللي المتابعة فيها ما اشتغلتش ما يتسجّلهاش انصراف غلط:
-- قاعدة «الموبايل فصل ٣٠ دقيقة» تتطبق بس لو الموبايل ده بعت ٣ إشارات على الأقل في اليوم ده (يعني المتابعة شغالة فعلًا عنده).
update settings set value = value || '{"on": true}'::jsonb where key = 'hr.auto_out';

do $$ declare d text := pg_get_functiondef('public.staff_track(double precision,double precision,double precision,text)'::regprocedure);
  o text := $q$  c := open_checkin(auth.uid()); v_day := (c.at at time zone 'Africa/Cairo')::date;$q$;
begin
  if position(o in d) = 0 then raise exception 'staff_track changed'; end if;
  execute replace(d, o, o || $q$
  if p_lat is null then
    -- الموبايل بيبلّغ إن المتابعة ما اشتغلتش عنده: نسجّل السبب بس، من غير ما نحسبها إشارة
    insert into att_track as t (user_id, day, last_at, perm, pings) values (auth.uid(), v_day, now(), p_perm, 0)
      on conflict (user_id, day) do update set perm = excluded.perm;
    return jsonb_build_object('track', true);
  end if;$q$);
end $$;

do $$ declare d text := pg_get_functiondef('public.att_away_tick()'::regprocedure);
  o text := $q$  for w in select t.* from att_track t where t.day >= (now() at time zone 'Africa/Cairo')::date - 1 and t.last_at < now() - make_interval(mins => v_off)$q$;
begin
  if position(o in d) = 0 then raise exception 'att_away_tick changed'; end if;
  execute replace(d, o, o || ' and t.pings >= 3');
end $$;

-- المتابعة كانت واقفة وهي مقفولة: نبدأ العدّ من الأول عشان محدش يتسجّل له انصراف على إشارة قديمة
update att_track set pings = 0, last_at = now() where day >= current_date - 1;
