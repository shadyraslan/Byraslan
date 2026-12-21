-- 0123 (شادي ٢١ ديسمبر): تطبيق المؤسس — المبيعات (الفروع والتطبيق لوحده) بالرسم، الحضور دلوقتي لكل مكان، إنتاجية الناس، والمخزون لكل مكان.
create or replace function public.founder_insights(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t date := (now() at time zone 'Africa/Cairo')::date; d0 date; dd int := least(greatest(coalesce(p_days, 30), 7), 120);
begin
  if not (is_owner() or has_perm('acc.founder')) then raise exception 'التطبيق ده للمؤسس بس'; end if;
  d0 := t - dd + 1;
  return jsonb_build_object(
    'days', dd, 'from', d0, 'to', t,
    -- كل يوم: مبيعات الفروع (الكاشير) ومبيعات تطبيق باي رسلان وباقي الطلبات الأونلاين
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('d', g.d,
        'pos', (select coalesce(sum(s.total), 0) from sales s where s.voided_at is null and (s.at at time zone 'Africa/Cairo')::date = g.d),
        'app', (select coalesce(sum(o.total), 0) from online_orders o where o.status = 'delivered' and o.from_app and (o.created_at at time zone 'Africa/Cairo')::date = g.d),
        'other', (select coalesce(sum(o.total), 0) from online_orders o where o.status = 'delivered' and not o.from_app and (o.created_at at time zone 'Africa/Cairo')::date = g.d)) order by g.d), '[]')
      from generate_series(d0, t, interval '1 day') as g(d)),
    'by_loc', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name,
        'pos', (select coalesce(sum(s.total), 0) from sales s where s.voided_at is null and s.location_id = l.id and (s.at at time zone 'Africa/Cairo')::date >= d0),
        'pos_n', (select count(*) from sales s where s.voided_at is null and s.location_id = l.id and (s.at at time zone 'Africa/Cairo')::date >= d0),
        'online', (select coalesce(sum(o.total), 0) from online_orders o where o.status = 'delivered' and o.location_id = l.id and (o.created_at at time zone 'Africa/Cairo')::date >= d0)) order by l.sort), '[]')
      from locations l where l.active and l.type in ('dark', 'branch', 'store')),
    -- تطبيق باي رسلان لوحده
    'app', (select jsonb_build_object(
        'orders', count(*), 'delivered', count(*) filter (where status = 'delivered'), 'cancelled', count(*) filter (where status = 'cancelled'),
        'sales', coalesce(sum(total) filter (where status = 'delivered'), 0),
        'avg', coalesce(round(avg(total) filter (where status = 'delivered'), 2), 0),
        'customers', count(distinct customer_id), 'delivery_fees', coalesce(sum(delivery_fee) filter (where status = 'delivered'), 0))
      from online_orders where from_app and (created_at at time zone 'Africa/Cairo')::date >= d0),
    'app_top', (select coalesce(jsonb_agg(z order by z.v desc), '[]') from (
        select i.name, sum(ol.qty) q, sum(ol.qty * ol.unit_price) v from online_order_lines ol join online_orders o on o.id = ol.order_id join items i on i.id = ol.item_id
        where o.from_app and o.status = 'delivered' and (o.created_at at time zone 'Africa/Cairo')::date >= d0 group by i.name order by sum(ol.qty * ol.unit_price) desc limit 8) z),
    -- الحضور دلوقتي: آخر حركة النهارده لكل واحد
    'now', (select coalesce(jsonb_agg(jsonb_build_object('loc', z.loc, 'name', coalesce(l.name, 'برّه الفروع'), 'people', z.people) order by l.sort nulls last), '[]') from (
        select a.location_id loc, jsonb_agg(jsonb_build_object('name', p.name, 'since', to_char(a.at at time zone 'Africa/Cairo', 'HH12:MI')) order by a.at) people
        from (select distinct on (user_id) * from attendance where status <> 'rejected' and (at at time zone 'Africa/Cairo')::date = t order by user_id, at desc) a
        join profiles p on p.id = a.user_id and p.active and not p.is_test where a.kind = 'in' group by a.location_id) z left join locations l on l.id = z.loc),
    'staff_total', (select count(*) from profiles p where p.active and not p.is_test and not p.is_owner and exists (select 1 from employee_pay e where e.user_id = p.id)),
    -- إنتاجية: الكاشير (فواتير ومبيعات)، الطيارين (طلبات اتسلمت)، وأيام الحضور
    'cashiers', (select coalesce(jsonb_agg(z order by z.v desc), '[]') from (
        select p.name, count(*) n, sum(s.total) v from sales s join profiles p on p.id = s.cashier
        where s.voided_at is null and (s.at at time zone 'Africa/Cairo')::date >= d0 group by p.name order by sum(s.total) desc limit 10) z),
    'riders', (select coalesce(jsonb_agg(z order by z.n desc), '[]') from (
        select r.name, count(*) n, round(avg(extract(epoch from (o.delivered_at - o.out_at)) / 60)) mins from online_orders o join riders r on r.id = o.rider_id
        where o.status = 'delivered' and (o.created_at at time zone 'Africa/Cairo')::date >= d0 group by r.name order by count(*) desc limit 10) z),
    'attendance', (select coalesce(jsonb_agg(z order by z.days desc), '[]') from (
        select p.name, count(distinct (a.at at time zone 'Africa/Cairo')::date) days from attendance a join profiles p on p.id = a.user_id and p.active and not p.is_test
        where a.kind = 'in' and a.status <> 'rejected' and (a.at at time zone 'Africa/Cairo')::date >= d0 group by p.name order by 2 desc limit 15) z),
    -- المخزون لكل مكان: القيمة بالتكلفة، عدد الأصناف، واللي تحت الحد الأدنى
    'stock', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'type', l.type,
        'value', (select coalesce(sum(b.qty * coalesce(i.cost, 0)), 0) from stock_balance b join items i on i.id = b.item_id where b.location_id = l.id and b.qty > 0),
        'items', (select count(*) from stock_balance b where b.location_id = l.id and b.qty > 0),
        'low', (select count(*) from stock_min m left join stock_balance b on b.item_id = m.item_id and b.location_id = m.location_id where m.location_id = l.id and m.min_qty > 0 and coalesce(b.qty, 0) < m.min_qty),
        'neg', (select count(*) from stock_balance b where b.location_id = l.id and b.qty < 0)) order by l.sort), '[]')
      from locations l where l.active));
end $$;
revoke all on function public.founder_insights(int) from public, anon;
grant execute on function public.founder_insights(int) to authenticated;

-- أقل مخزون في مكان (للمؤسس): الأصناف اللي تحت الحد الأدنى
create or replace function public.founder_low_stock(p_loc text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not (is_owner() or has_perm('acc.founder')) then raise exception 'التطبيق ده للمؤسس بس'; end if;
  return (select coalesce(jsonb_agg(z order by z.gap desc), '[]') from (
    select i.name, coalesce(b.qty, 0) qty, m.min_qty, m.min_qty - coalesce(b.qty, 0) gap from stock_min m join items i on i.id = m.item_id
    left join stock_balance b on b.item_id = m.item_id and b.location_id = m.location_id
    where m.location_id = p_loc and m.min_qty > 0 and coalesce(b.qty, 0) < m.min_qty order by m.min_qty - coalesce(b.qty, 0) desc limit 60) z);
end $$;
revoke all on function public.founder_low_stock(text) from public, anon;
grant execute on function public.founder_low_stock(text) to authenticated;
