-- ============ 0097 فاتورة الكاشير بشكل فاتورة الطلبات ٨٠ مم + عنوان التوصيل ============
-- sales.delivery_addr (بيتسجّل مع رسوم التوصيل). pos_snapshot بيرجّع إعداد receipt (الشكر، السياسة، خدمة العملاء، الملف الضريبي، السجل التجاري) عشان يتطبع تحت الفاتورة.
alter table sales add column if not exists delivery_addr text;
do $$ declare d text; o text; begin
d := pg_get_functiondef('pos_sync'::regproc); o := d;
d := replace(d, 'then update sales set delivery_fee = round(greatest((x->>''delivery_fee'')::numeric, 0), 2) where id = v_sale; end if;',
 'then update sales set delivery_fee = round(greatest((x->>''delivery_fee'')::numeric, 0), 2), delivery_addr = nullif(trim(x->>''delivery_addr''), '''') where id = v_sale; end if;');
if d = o then raise exception 'pos_sync patch did not match'; end if;
execute d;
d := pg_get_functiondef('pos_snapshot(text)'::regprocedure); o := d;
d := replace(d, '''can_discount'',', '''receipt'', (select value from settings where key = ''receipt''), ''can_discount'',');
if d = o then raise exception 'pos_snapshot patch did not match'; end if;
execute d;
end $$;
