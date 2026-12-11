-- ============ 0092 حسابات الدفع: كذا إنستاباي وكذا محفظة، كل واحد باسمه ============
-- pay_accounts: kind instapay | wallet، اسم بيظهر للكاشير، الرقم (اختياري)، الفروع (فاضي = كل الفروع).
-- pos_snapshot بيرجّع pay_accounts للفرع. pay_detail في الفاتورة: {m: card|instapay|wallet, acc, amount, ref} — الرقم المرجعي إجباري للإنستاباي والمحافظ.
-- shift_report: by_account = المحصّل على كل حساب في الوردية.
create table if not exists pay_accounts (
  id serial primary key, kind text not null check (kind in ('instapay', 'wallet')), name text not null, number text,
  locations text[], active boolean not null default true, sort int not null default 0, created_at timestamptz not null default now());
alter table pay_accounts enable row level security;
create policy pay_accounts_read on pay_accounts for select using (auth.uid() is not null);
create policy pay_accounts_write on pay_accounts for all using (has_perm('settings.edit')) with check (has_perm('settings.edit'));
insert into pay_accounts (kind, name, sort) select 'instapay', 'إنستاباي', 1 where not exists (select 1 from pay_accounts);
insert into pay_accounts (kind, name, sort) select 'wallet', 'فودافون كاش', 2 where not exists (select 1 from pay_accounts where kind = 'wallet');

do $$ declare d text; o text; begin
d := pg_get_functiondef('pos_snapshot(text)'::regprocedure); o := d;
d := replace(d, '''can_discount'',', '''pay_accounts'', coalesce((select jsonb_agg(jsonb_build_object(''id'', a.id, ''kind'', a.kind, ''name'', a.name, ''number'', a.number) order by a.sort, a.id) from pay_accounts a where a.active and (a.locations is null or cardinality(a.locations) = 0 or p_loc = any(a.locations))), ''[]''::jsonb), ''can_discount'',');
if d = o then raise exception 'pos_snapshot patch did not match'; end if;
execute d;

d := pg_get_functiondef('pos_sync'::regproc); o := d;
d := replace(d, 'e->>''m'' not in (''card'', ''instapay'', ''vfcash'')) then raise exception ''طريقة دفع مش معروفة''; end if;',
 'e->>''m'' not in (''card'', ''instapay'', ''wallet'', ''vfcash'')) then raise exception ''طريقة دفع مش معروفة''; end if;
      if exists (select 1 from jsonb_array_elements(x->''pay_detail'') e where e->>''m'' in (''instapay'', ''wallet'') and nullif(e->>''acc'', '''') is not null
                 and not exists (select 1 from pay_accounts a where a.id = (e->>''acc'')::int and a.kind = e->>''m'')) then raise exception ''حساب الدفع ده مش موجود''; end if;');
d := replace(d, 'e->>''m'' in (''instapay'', ''vfcash'') and length(', 'e->>''m'' in (''instapay'', ''wallet'', ''vfcash'') and length(');
d := replace(d, 'لإنستاباي / فودافون كاش', 'لإنستاباي / المحفظة');
if d = o or position('pay_accounts a where' in d) = 0 then raise exception 'pos_sync patch did not match'; end if;
execute d;

d := pg_get_functiondef('shift_report(bigint)'::regprocedure); o := d;
d := replace(d, '    ''flags'', shift_flags(p_shift),',
'    ''flags'', shift_flags(p_shift),
    ''by_account'', coalesce((select jsonb_agg(jsonb_build_object(''name'', nm, ''amount'', round(amt, 2), ''count'', n) order by nm) from (
        select coalesce((select a.name from pay_accounts a where a.id = nullif(e->>''acc'', '''')::int), case e->>''m'' when ''card'' then ''كارت'' when ''instapay'' then ''إنستاباي'' else ''محفظة'' end) nm,
               sum((e->>''amount'')::numeric) amt, count(*) n
        from sales x, jsonb_array_elements(coalesce(x.pay_detail, ''[]''::jsonb)) e where x.shift_id = p_shift and x.voided_at is null group by 1) q), ''[]''::jsonb),');
if d = o then raise exception 'shift_report patch did not match'; end if;
execute d;
end $$;
