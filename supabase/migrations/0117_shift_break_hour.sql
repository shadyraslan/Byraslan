-- 0117 (شادي ٢٠ ديسمبر): اليوم ٩ ساعات منهم ساعة راحة.
-- الوردية من غير ميعاد نهاية = البداية + day_hours (٨ شغل) + break_min (٦٠ راحة) = ٩ ساعات حضور.
-- سعر الساعة يفضل المرتب ÷ ٣٠ ÷ ٨ (ساعات الشغل)؛ الإضافي بيبدأ بعد الـ٩ ساعات مش بعد ٨.
update public.settings set value = value || '{"break_min": 60}'::jsonb where key = 'hr.payroll' and not (value ? 'break_min');

do $$
declare f text; d text; n int;
begin
  foreach f in array array['payroll_calc', 'att_summary'] loop
    d := pg_get_functiondef(f::regproc);
    if position('break_min' in d) = 0 then
      n := length(d);
      d := replace(d, 'else t_start + make_interval(mins => (dh * 60)::int) end;',
                      'else t_start + make_interval(mins => (dh * 60 + coalesce((cfg->>''break_min'')::numeric, 0))::int) end;');
      if length(d) = n then raise exception '% patch failed', f; end if;
      execute d;
    end if;
  end loop;
  d := pg_get_functiondef('shift_text'::regproc);
  if position('break_min' in d) = 0 then
    n := length(d);
    d := replace(d, $x$(coalesce((select (value->>'day_hours')::numeric from settings where key = 'hr.payroll'), 8) * 60)::int$x$,
                    $x$(coalesce((select (value->>'day_hours')::numeric * 60 + coalesce((value->>'break_min')::numeric, 0) from settings where key = 'hr.payroll'), 540))::int$x$);
    if length(d) = n then raise exception 'shift_text patch failed'; end if;
    execute d;
  end if;
  d := pg_get_functiondef('att_flex'::regproc);
  if position('break_min' in d) = 0 then
    n := length(d);
    d := replace(d, $x$coalesce((select (value->>'day_hours')::numeric from settings where key = 'hr.payroll'), 8)$x$,
                    $x$coalesce((select (value->>'day_hours')::numeric + coalesce((value->>'break_min')::numeric, 0) / 60 from settings where key = 'hr.payroll'), 9)$x$);
    if length(d) = n then raise exception 'att_flex patch failed'; end if;
    execute d;
  end if;
end $$;
