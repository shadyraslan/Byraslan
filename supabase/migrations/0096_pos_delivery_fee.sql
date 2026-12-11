-- ============ 0096 توصيل على فاتورة الكاشير (اختياري، الرسوم بيكتبها الكاشير) ============
-- sales.delivery_fee بيتضاف على الإجمالي (tot) في pos_sync. shift_report: delivery_fees.
alter table sales add column if not exists delivery_fee numeric not null default 0 check (delivery_fee >= 0);
do $$ declare d text; o text; begin
d := pg_get_functiondef('pos_sync'::regproc); o := d;
d := replace(d, '    tot := greatest(sub - coalesce((x->>''discount'')::numeric, 0), 0);',
'    tot := greatest(sub - coalesce((x->>''discount'')::numeric, 0), 0) + greatest(coalesce((x->>''delivery_fee'')::numeric, 0), 0);
    if greatest(coalesce((x->>''delivery_fee'')::numeric, 0), 0) > 0 then update sales set delivery_fee = round(greatest((x->>''delivery_fee'')::numeric, 0), 2) where id = v_sale; end if;');
if d = o then raise exception 'pos_sync patch did not match'; end if;
execute d;
d := pg_get_functiondef('shift_report(bigint)'::regprocedure); o := d;
d := replace(d, '    ''flags'', shift_flags(p_shift),', '    ''flags'', shift_flags(p_shift),
    ''delivery_fees'', round(coalesce((select sum(delivery_fee) from sales where shift_id = p_shift and voided_at is null), 0), 2),');
if d = o then raise exception 'shift_report patch did not match'; end if;
execute d;
end $$;
