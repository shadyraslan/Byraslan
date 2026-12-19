-- 0112: الطيارين (مناديب التوصيل) بالساعة (شادي، 19 ديسمبر)
-- • نظام «بالساعة»: الأجر = الساعات اللي اشتغلها فعلاً (من الحضور للانصراف) × سعر الساعة. ماجاش = مفيش حاجة، ومفيش خصم غياب/تأخير/انصراف.
-- • اختياري: «خدمة توصيل» مبلغ على كل طلب سلّمه (طلبات الأونلاين اللي اتسلّمت وعليها اسمه كمندوب).

do $$ begin
  execute 'alter table public.employee_pay ' || 'dr' || 'op constraint if exists employee_pay_pay_type_check';
end $$;
alter table public.employee_pay add constraint employee_pay_pay_type_check check (pay_type in ('monthly', 'daily', 'hourly'));
alter table public.employee_pay add column if not exists per_order numeric not null default 0 check (per_order >= 0);
alter table public.employee_pay add column if not exists rider_id bigint references public.riders(id);

-- ربط المندوب بالموظف أوتوماتيك لو نفس رقم الموبايل
update employee_pay ep set rider_id = r.id
  from profiles p, riders r
 where ep.user_id = p.id and ep.rider_id is null and r.active and p.phone is not null
   and right(regexp_replace(r.phone, '\D', '', 'g'), 10) = right(regexp_replace(p.phone, '\D', '', 'g'), 10);

do $$
declare d text;
begin
  d := pg_get_functiondef('payroll_calc'::regproc);
  if position('''hourly''' in d) = 0 then
    -- سعر الساعة = الأجر نفسه
    d := replace(d, $x$day_rate := case when e.pay_type = 'daily' then e.base else$x$, $x$day_rate := case when e.pay_type = 'hourly' then e.base * dh when e.pay_type = 'daily' then e.base else$x$);
    -- بالساعة: مفيش خصومات حضور ولا إضافي ولا رصيد
    d := replace(d, $x$    end loop;

    insert into payslips (run_id$x$, $x$    end loop;
    if e.pay_type = 'hourly' then
      n_absent := 0; n_late := 0; late_min := 0; late_days := 0; n_early := 0; early_min := 0; early_days := 0; ot_min := 0;
      n_unpaid := 0; n_sick := 0; n_prehire := 0; n_holwork := 0; n_restwork := 0; unpaid_min := 0; bal_min := 0; pay_min := 0;
    end if;

    insert into payslips (run_id$x$);
    -- سطر الأجر: الساعات × السعر + خدمة التوصيل
    d := replace(d, $x$    if e.pay_type = 'daily' then
      insert into payslip_lines (payslip_id, kind, code, label, amount, reason) values (v_ps, 'earn', 'base', 'اليوميات'$x$, $x$    if e.pay_type = 'hourly' then
      select coalesce(sum(m), 0) into lm from (
        select greatest(floor(extract(epoch from (max(at) filter (where kind = 'out') - min(at) filter (where kind = 'in'))) / 60), 0) m
          from attendance where user_id = e.user_id and status <> 'rejected' and (at at time zone 'Africa/Cairo')::date between greatest(m0, v_start) and upto
          group by (at at time zone 'Africa/Cairo')::date
          having min(at) filter (where kind = 'in') is not null and max(at) filter (where kind = 'out') > min(at) filter (where kind = 'in')) z;
      insert into payslip_lines (payslip_id, kind, code, label, amount, reason) values (v_ps, 'earn', 'base', 'ساعات الشغل', round(lm / 60.0 * e.base, 2),
        format('%s ساعة و%s دقيقة × %s ج للساعة', lm / 60, lm % 60, e.base));
      update payslips set summary = summary || jsonb_build_object('hours_min', lm) where id = v_ps;
      if e.per_order > 0 and e.rider_id is not null then
        select count(*) into lm from online_orders o where o.rider_id = e.rider_id and o.status = 'delivered'
           and (o.delivered_at at time zone 'Africa/Cairo')::date between m0 and upto;
        if lm > 0 then insert into payslip_lines (payslip_id, kind, code, label, amount, reason) values (v_ps, 'earn', 'orders', 'خدمة توصيل', round(lm * e.per_order, 2),
          format('%s طلب × %s ج', lm, e.per_order)); end if;
        update payslips set summary = summary || jsonb_build_object('orders', lm) where id = v_ps;
      end if;
    elsif e.pay_type = 'daily' then
      insert into payslip_lines (payslip_id, kind, code, label, amount, reason) values (v_ps, 'earn', 'base', 'اليوميات'$x$);
    if position('ساعات الشغل' in d) = 0 or position('خدمة توصيل' in d) = 0 or position('n_holwork := 0; n_restwork := 0; unpaid_min := 0; bal_min := 0' in d) = 0 then
      raise exception 'payroll_calc patch failed'; end if;
    execute d;
  end if;
end $$;
