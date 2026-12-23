-- 0150 (عمر ج١٢ نقطة ٧): الطلب على حساب موظف بيتخصم من مرتبه باسم «مشتريات من الشركة»،
-- و«خصم موظفين» بقى خصم لوحده غير الخصم العادي (الاتنين مع بعض في الكاشير)، ومتسجّل في الفاتورة لوحده.
alter table sales add column if not exists staff_discount numeric not null default 0;

do $$ declare d text := pg_get_functiondef('public.pos_sync(text,jsonb,jsonb)'::regprocedure);
  o1 text := $q$    tot := greatest(sub - coalesce((x->>'discount')::numeric, 0), 0) + greatest(coalesce((x->>'delivery_fee')::numeric, 0), 0);$q$;
  sd text := $q$least(greatest(coalesce((x->>'staff_discount')::numeric, 0), 0), case when v_sid is not null then round(sub * coalesce((select (value->>'discount_pct')::numeric from settings where key = 'hr.staff_credit'), 0) / 100, 2) + 0.01 else 0 end)$q$;
  o2 text := $q$    update sales set subtotal = sub, total = tot,$q$;
begin
  if position(o1 in d) = 0 or position(o2 in d) = 0 then raise exception 'pos_sync changed'; end if;
  d := replace(d, o1, $q$    tot := greatest(sub - coalesce((x->>'discount')::numeric, 0) - $q$ || sd || $q$, 0) + greatest(coalesce((x->>'delivery_fee')::numeric, 0), 0);$q$);
  d := replace(d, o2, $q$    update sales set subtotal = sub, total = tot, staff_discount = $q$ || sd || $q$,$q$);
  execute d;
end $$;

-- اسم بند المرتب
do $$ declare d text := pg_get_functiondef('public.payroll_calc(date)'::regprocedure);
begin
  if position($q$'مشتريات آجل'$q$ in d) = 0 then raise exception 'payroll_calc changed'; end if;
  execute replace(d, $q$'مشتريات آجل'$q$, $q$'مشتريات من الشركة'$q$);
end $$;
update payslip_lines set label = 'مشتريات من الشركة' where label = 'مشتريات آجل'
  and payslip_id in (select ps.id from payslips ps join payroll_runs r on r.id = ps.run_id where r.status <> 'approved');
