-- 0155 (عمر ج? / شادي ٢٣ ديسمبر): طلبيات الجملة تتسجّل على حساب العميل وفي الحسابات.
-- الفاتورة وقت التسليم = الوزن (أو العدد) اللي اتسلّم فعلاً × سعر الطلبية. التحصيل على خزنة/بنك. كشف حساب لكل عميل.
insert into gl_accounts (code, name, parent, type, postable, active, sort)
values ('1151', 'عملاء الجملة', '115', 'a', true, true, 1151) on conflict (code) do nothing;

alter table wholesale_orders add column if not exists invoice_total numeric;

create table if not exists wholesale_payments (
  id bigserial primary key, no bigserial, customer_id bigint not null references wholesale_customers(id),
  amount numeric not null check (amount > 0), money_account_id bigint not null references money_accounts(id),
  day date not null, note text, by uuid default auth.uid(), at timestamptz not null default now(),
  reversed_at timestamptz, reversed_by uuid, reverse_note text);
alter table wholesale_payments enable row level security;
create policy wholesale_payments_read on wholesale_payments for select to authenticated using (wh_read() or has_perm('acc.view'));

-- سطور الفاتورة من العلب اللي خرجت فعلاً
create or replace function public.wh_invoice_lines(p_order bigint)
returns table (item_id bigint, arm text, qty numeric, price numeric, amount numeric, cost numeric)
language sql stable security definer set search_path to 'public' as $$
  with o as (select id, no from wholesale_orders where id = p_order),
  m as (select sm.item_id, count(*) n, sum(-sm.qty) w, sum(-sm.qty * coalesce(sm.unit_cost, i.cost, 0)) c, i.arm, i.sold_by
        from stock_moves sm join o on sm.ref = 'WH-' || o.no join items i on i.id = sm.item_id where sm.kind = 'sale' group by sm.item_id, i.arm, i.sold_by),
  p as (select wl.item_id, sum(wl.qty * wl.price) / nullif(sum(wl.qty), 0) pr from wholesale_lines wl where wl.order_id = p_order group by 1)
  select m.item_id, m.arm, case when m.sold_by in ('piece','unit') then m.n else round(m.w, 3) end,
         round(coalesce(p.pr, 0), 2), round(case when m.sold_by in ('piece','unit') then m.n else m.w end * coalesce(p.pr, 0), 2), round(m.c, 2)
  from m left join p on p.item_id = m.item_id
$$;

do $$ declare d text := pg_get_functiondef('public.wh_order_deliver(bigint)'::regprocedure);
  o text := $q$  update wholesale_orders set status = 'delivered', delivered_at = now(), delivered_by = auth.uid(), delivered_detail = det where id = p_id;$q$;
begin
  if position(o in d) = 0 then raise exception 'wh_order_deliver changed'; end if;
  execute replace(d, o, o || E'\n' || $q$  update wholesale_orders set invoice_total = (select coalesce(sum(amount), 0) from wh_invoice_lines(p_id)) where id = p_id;
  perform money_post((now() at time zone 'Africa/Cairo')::date);$q$);
end $$;

-- الحسابات: الفاتورة (عملاء الجملة / مبيعات + تكلفة) والتحصيل (خزنة / عملاء الجملة)
do $$ declare d text := pg_get_functiondef('public.gl_rebuild(date,date)'::regprocedure);
  o text := $q$  insert into _g select gl_day(p.costed_at), 'production'$q$;
  n text := $q$  insert into _g select gl_day(w.delivered_at), 'wholesale', w.id::text, 'فاتورة جملة ' || w.no || ' - ' || coalesce(c.name, ''), 'factory', x.acc, x.amt, coalesce(c.name, '')
   from wholesale_orders w left join wholesale_customers c on c.id = w.customer_id cross join lateral wh_invoice_lines(w.id) l
   cross join lateral (values ('1151', l.amount), (gl_rev(l.arm), -l.amount), ('5110', l.cost), (gl_inv(l.arm), -l.cost)) x(acc, amt)
   where w.status = 'delivered' and w.delivered_at >= t0 and w.delivered_at < t1 and x.amt <> 0;
  insert into _g select p.day, 'wh_pay', p.id::text, 'تحصيل جملة من ' || coalesce(c.name, ''), null, x.acc, x.amt, coalesce(c.name, '')
   from wholesale_payments p left join wholesale_customers c on c.id = p.customer_id
   cross join lateral (values (money_gl(p.money_account_id), p.amount), ('1151', -p.amount)) x(acc, amt)
   where p.reversed_at is null and p.day between d0 and d1;

$q$;
begin
  if position(o in d) = 0 then raise exception 'gl_rebuild changed'; end if;
  execute replace(d, o, n || o);
end $$;

create or replace function public.wh_balance(p_cust bigint) returns numeric language sql stable security definer set search_path to 'public' as $$
  select coalesce((select sum(invoice_total) from wholesale_orders where customer_id = p_cust and status = 'delivered'), 0)
       - coalesce((select sum(amount) from wholesale_payments where customer_id = p_cust and reversed_at is null), 0)
$$;

create or replace function public.wh_pay(p_cust bigint, p_amount numeric, p_account bigint, p_day date, p_note text) returns bigint
language plpgsql security definer set search_path to 'public' as $$
declare v wholesale_payments; dd date := coalesce(p_day, (now() at time zone 'Africa/Cairo')::date);
begin
  if not (wh_ok() or has_perm('acc.post') or has_perm('money.move')) then raise exception 'محتاج صلاحية طلبيات الجملة أو الحسابات'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'اكتب المبلغ'; end if;
  if not exists (select 1 from wholesale_customers where id = p_cust) then raise exception 'اختار العميل'; end if;
  if not exists (select 1 from money_accounts where id = p_account and active) then raise exception 'اختار الخزنة أو الحساب اللي الفلوس دخلته'; end if;
  if dd > (now() at time zone 'Africa/Cairo')::date then raise exception 'التاريخ لسه مجاش'; end if;
  if exists (select 1 from gl_periods where month = date_trunc('month', dd)::date) then raise exception 'الشهر ده اتقفل في الحسابات'; end if;
  insert into wholesale_payments (customer_id, amount, money_account_id, day, note) values (p_cust, p_amount, p_account, dd, nullif(btrim(p_note), '')) returning * into v;
  perform money_post(dd);
  return v.no;
end $$;

create or replace function public.wh_pay_reverse(p_id bigint, p_note text) returns void language plpgsql security definer set search_path to 'public' as $$
declare v wholesale_payments;
begin
  if not (has_perm('money.manage') or has_perm('acc.post')) then raise exception 'محتاج صلاحية إدارة الخزن أو القيود'; end if;
  if coalesce(length(btrim(p_note)), 0) < 3 then raise exception 'اكتب سبب العكس'; end if;
  select * into v from wholesale_payments where id = p_id for update;
  if v.id is null or v.reversed_at is not null then raise exception 'التحصيل ده مش موجود أو اتعكس قبل كده'; end if;
  if exists (select 1 from gl_periods where month = date_trunc('month', v.day)::date) then raise exception 'الشهر ده اتقفل في الحسابات'; end if;
  update wholesale_payments set reversed_at = now(), reversed_by = auth.uid(), reverse_note = btrim(p_note) where id = p_id;
  perform money_post(v.day);
end $$;

create or replace function public.wh_statement(p_cust bigint) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not (wh_read() or has_perm('acc.view')) then raise exception 'محتاج صلاحية طلبيات الجملة'; end if;
  return jsonb_build_object('balance', wh_balance(p_cust), 'lines', coalesce((select jsonb_agg(x order by x.day, x."at") from (
    select (delivered_at at time zone 'Africa/Cairo')::date as day, delivered_at as "at", 'invoice' as k, id, no, invoice_total debit, 0::numeric credit, null::text acc, null::text note, false rev
      from wholesale_orders where customer_id = p_cust and status = 'delivered'
    union all
    select p.day, p.at, 'pay', p.id, p.no, 0, p.amount, a.code, coalesce(p.note, '') || coalesce(' — اتعكس: ' || p.reverse_note, ''), p.reversed_at is not null
      from wholesale_payments p join money_accounts a on a.id = p.money_account_id where p.customer_id = p_cust) x), '[]'::jsonb));
end $$;

grant execute on function public.wh_pay(bigint, numeric, bigint, date, text), public.wh_pay_reverse(bigint, text), public.wh_statement(bigint), public.wh_balance(bigint) to authenticated;
revoke all on function public.wh_invoice_lines(bigint) from public, anon;
