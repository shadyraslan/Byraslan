-- ============ 0090 طرق الدفع الإلكتروني في الكاشير ============
-- sales.pay_detail: تفاصيل الدفع الإلكتروني [{m: card|instapay|vfcash, amount, ref}]؛ مجموعها = paid_card (اللي بيتحسب «إلكتروني» في التقارير زي ما هو).
-- إنستاباي وفودافون كاش لازم رقم مرجع (٤ حروف/أرقام على الأقل). pos_sync بيتحقق ويسجّل.
alter table sales add column if not exists pay_detail jsonb;

do $$ declare d text; o text; begin
d := pg_get_functiondef('pos_sync'::regproc); o := d;
d := replace(d, '    update sales set balance_customer = v_bc, paid_balance = v_bu, due_amount = v_bd, over_amount = v_bo where id = v_sale;',
'    update sales set balance_customer = v_bc, paid_balance = v_bu, due_amount = v_bd, over_amount = v_bo where id = v_sale;
    if jsonb_typeof(x->''pay_detail'') = ''array'' and jsonb_array_length(x->''pay_detail'') > 0 then
      if exists (select 1 from jsonb_array_elements(x->''pay_detail'') e where e->>''m'' not in (''card'', ''instapay'', ''vfcash'')) then raise exception ''طريقة دفع مش معروفة''; end if;
      if exists (select 1 from jsonb_array_elements(x->''pay_detail'') e where e->>''m'' in (''instapay'', ''vfcash'') and length(regexp_replace(coalesce(e->>''ref'', ''''), ''\s'', '''', ''g'')) < 4) then
        raise exception ''اكتب رقم العملية (المرجع) لإنستاباي / فودافون كاش''; end if;
      if abs((select coalesce(sum((e->>''amount'')::numeric), 0) from jsonb_array_elements(x->''pay_detail'') e) - coalesce((x->>''card'')::numeric, 0)) > 0.01 then
        raise exception ''تفاصيل الدفع الإلكتروني مش مساوية للمبلغ''; end if;
      update sales set pay_detail = x->''pay_detail'' where id = v_sale;
    end if;');
if d = o then raise exception 'pos_sync patch did not match'; end if;
execute d;
end $$;
