-- تنبيه «بيع تحت التكلفة» (شادي ٦ ديسمبر، طلب المحاسب: منبعش حاجة بالرخيص)
-- التكلفة = items.cost (متوسط التكلفة الفعلية من 0065). ثلاث حاجات:
--  1) below_cost_prices: الأسعار الحالية (كل فرع وقناة) والعروض الشغالة/المستنية اللي سعرها أقل من التكلفة.
--  2) below_cost_sales: اللي اتباع فعلاً تحت تكلفته في فترة (كاشير بعد خصم السطر + أونلاين اتسلّم) والخسارة.
--  3) below_cost_count: عدد الأصناف للتنبيه في الرئيسية.

create or replace function below_cost_ok() returns boolean language sql stable security definer set search_path = public as $$
  select is_staff() and (has_perm('acc.view') or has_perm('acc.pnl') or has_perm('prices.edit') or has_perm('promo.approve'))
$$;

create or replace function below_cost_prices(p_loc text default null)
returns table(item_id bigint, name text, family text, location_id text, channel text, price numeric, cost numeric, gap numeric, gap_pct numeric, source text)
language sql stable security definer set search_path = public as $$
  select i.id, i.name, f.name, p.location_id, p.channel, p.price, round(i.cost, 2), round(i.cost - p.price, 2), round((i.cost - p.price) / i.cost * 100, 1), 'سعر'
  from prices p join items i on i.id = p.item_id left join families f on f.id = i.family_id
  where below_cost_ok() and i.deleted_at is null and i.active and coalesce(i.cost, 0) > 0 and p.price < i.cost
    and (p_loc is null or p.location_id = p_loc)
  union all
  select i.id, i.name, f.name, cp.location_id, cp.channel, cp.offer_price, round(i.cost, 2), round(i.cost - cp.offer_price, 2), round((i.cost - cp.offer_price) / i.cost * 100, 1),
         'عرض: ' || c.name || case when c.status = 'pending' then ' (مستني اعتماد)' else '' end
  from campaign_prices cp join campaigns c on c.id = cp.campaign_id join items i on i.id = cp.item_id left join families f on f.id = i.family_id
  where below_cost_ok() and c.status not in ('ended', 'cancelled', 'rejected') and (c.ends_at is null or c.ends_at > now())
    and i.deleted_at is null and coalesce(i.cost, 0) > 0 and cp.offer_price < i.cost
    and (p_loc is null or cp.location_id = p_loc)
$$;

create or replace function below_cost_sales(p_from date, p_to date, p_loc text default null)
returns table(at timestamptz, kind text, ref text, link text, location_id text, item_id bigint, name text, qty numeric, price numeric, cost numeric, loss numeric)
language sql stable security definer set search_path = public as $$
  select s.at, 'كاشير', 'فاتورة ' || s.no, '/sales?d=' || (s.at at time zone 'Africa/Cairo')::date || '&loc=' || s.location_id, s.location_id, l.item_id, i.name, l.qty,
         round(l.total / nullif(l.qty, 0), 2), round(l.unit_cost, 2), round((l.unit_cost - l.total / nullif(l.qty, 0)) * l.qty, 2)
  from sale_lines l join sales s on s.id = l.sale_id join items i on i.id = l.item_id
  where below_cost_ok() and s.voided_at is null and not coalesce(l.gift, false) and l.qty > 0 and coalesce(l.unit_cost, 0) > 0
    and l.total / l.qty < l.unit_cost
    and (s.at at time zone 'Africa/Cairo')::date between p_from and p_to and (p_loc is null or s.location_id = p_loc)
  union all
  select o.delivered_at, 'أونلاين', 'طلب ' || o.no, '/orders/' || o.id, o.location_id, l.item_id, i.name, coalesce(l.picked, l.qty),
         l.unit_price, round(l.unit_cost, 2), round((l.unit_cost - l.unit_price) * coalesce(l.picked, l.qty), 2)
  from online_order_lines l join online_orders o on o.id = l.order_id join items i on i.id = l.item_id
  where below_cost_ok() and o.status = 'delivered' and not coalesce(l.gift, false) and coalesce(l.picked, l.qty) > 0
    and coalesce(l.unit_cost, 0) > 0 and l.unit_price < l.unit_cost
    and (o.delivered_at at time zone 'Africa/Cairo')::date between p_from and p_to and (p_loc is null or o.location_id = p_loc)
$$;

create or replace function below_cost_count() returns int language sql stable security definer set search_path = public as $$
  select case when below_cost_ok() then (select count(distinct item_id)::int from below_cost_prices(null)) end
$$;
