-- 0102: «لايف» — المبيعات والإنتاج والفلوس والمخزون والناس دلوقتي، كل واحد حسب صلاحيته وفروعه.
-- الموقع والتطبيق بيسألوا كل ١٥ ثانية.
create or replace function public.live_board() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  t0 timestamptz := ((now() at time zone 'Africa/Cairo')::date)::timestamp at time zone 'Africa/Cairo';
  own boolean := is_owner();
  s_sales boolean := own or has_perm('acc.view') or has_perm('pos.shift');
  s_prod boolean := own or has_perm('prod.orders') or has_perm('prod.pack') or has_perm('stock.view');
  s_money boolean := own or has_perm('acc.view') or has_perm('money.view');
  s_stock boolean := own or has_perm('stock.view') or has_perm('stock.waste');
  s_people boolean := own or has_perm('hr.attendance');
  locs text[]; out jsonb := jsonb_build_object('at', now());
begin
  if not is_staff() then raise exception 'غير مسموح'; end if;
  select array_agg(id) into locs from locations where active and loc_ok(id);
  out := out || jsonb_build_object('see', jsonb_build_object('sales', s_sales, 'prod', s_prod, 'money', s_money, 'stock', s_stock, 'people', s_people));

  if s_sales then
    out := out || jsonb_build_object('sales', jsonb_build_object(
      'total', (select coalesce(round(sum(total), 2), 0) from sales where voided_at is null and at >= t0 and location_id = any(locs)),
      'n', (select count(*) from sales where voided_at is null and at >= t0 and location_id = any(locs)),
      'last_hour', (select coalesce(round(sum(total), 2), 0) from sales where voided_at is null and at >= now() - interval '1 hour' and location_id = any(locs)),
      'online', (select coalesce(round(sum(total), 2), 0) from online_orders where delivered_at >= t0 and location_id = any(locs)),
      'by_branch', (select coalesce(jsonb_agg(x order by x->>'name'), '[]') from (
          select jsonb_build_object('loc', l.id, 'name', l.name,
            'pos', coalesce((select round(sum(total), 2) from sales s where s.location_id = l.id and s.voided_at is null and s.at >= t0), 0),
            'n', (select count(*) from sales s where s.location_id = l.id and s.voided_at is null and s.at >= t0),
            'online', coalesce((select round(sum(total), 2) from online_orders o where o.location_id = l.id and o.delivered_at >= t0), 0),
            'last_at', (select max(at) from sales s where s.location_id = l.id and s.voided_at is null and s.at >= t0)) x
          from locations l where l.id = any(locs) and l.type in ('dark', 'shop')) q),
      'hours', (select coalesce(jsonb_agg(jsonb_build_object('h', h, 'v', v) order by h), '[]') from (
          select extract(hour from at at time zone 'Africa/Cairo')::int h, round(sum(total), 2) v from sales
          where voided_at is null and at >= t0 and location_id = any(locs) group by 1) q),
      'recent', (select coalesce(jsonb_agg(x order by x->>'at' desc), '[]') from (
          select jsonb_build_object('no', s.no, 'at', s.at, 'total', s.total, 'branch', l.name, 'cashier', p.name,
            'pay', case when coalesce(s.paid_card, 0) > 0 and coalesce(s.paid_cash, 0) > 0 then 'مقسّم' when coalesce(s.paid_card, 0) > 0 then 'إلكتروني' when coalesce(s.paid_credit, 0) > 0 then 'آجل' else 'كاش' end) x
          from sales s join locations l on l.id = s.location_id left join profiles p on p.id = s.cashier
          where s.voided_at is null and s.at >= t0 and s.location_id = any(locs) order by s.at desc limit 12) q),
      'orders', (select jsonb_object_agg(status, n) from (select status, count(*) n from online_orders
          where location_id = any(locs) and (created_at >= t0 or status not in ('delivered', 'cancelled')) and (not is_booking or release_at <= now()) group by 1) q)));
  end if;

  if s_prod then
    out := out || jsonb_build_object('prod', jsonb_build_object(
      'boxes', (select count(*) from boxes where packed_at >= t0),
      'kg', (select coalesce(round(sum(weight), 1), 0) from boxes where packed_at >= t0),
      'last_at', (select max(packed_at) from boxes where packed_at >= t0),
      'running', (select count(*) from prod_orders where status = 'running'),
      'by_item', (select coalesce(jsonb_agg(x order by (x->>'n')::int desc), '[]') from (
          select jsonb_build_object('name', i.name, 'n', count(*), 'kg', round(sum(b.weight), 1)) x from boxes b join items i on i.id = b.item_id
          where b.packed_at >= t0 group by i.name order by count(*) desc limit 8) q)));
  end if;

  if s_money then
    out := out || jsonb_build_object('money', jsonb_build_object(
      'drawers', (select coalesce(jsonb_agg(x order by x->>'branch'), '[]') from (
          select jsonb_build_object('branch', l.name, 'cashier', p.name, 'since', sh.opened_at,
            'cash', round(coalesce(sh.opening_cash, 0)
              + coalesce((select sum(coalesce(s.paid_cash, 0) - coalesce(s.change, 0)) from sales s where s.shift_id = sh.id and s.voided_at is null), 0)
              + coalesce(shift_drawer_net(sh.id), 0), 2)) x
          from shifts sh join locations l on l.id = sh.location_id left join profiles p on p.id = sh.cashier
          where sh.closed_at is null and sh.location_id = any(locs)) q),
      'expenses', (select coalesce(round(sum(amount), 2), 0) from expenses where day = (now() at time zone 'Africa/Cairo')::date and status <> 'rejected' and (location_id is null or location_id = any(locs))),
      'expenses_pending', (select count(*) from expenses where status = 'pending'),
      'electronic', (select coalesce(round(sum(paid_card), 2), 0) from sales where voided_at is null and at >= t0 and location_id = any(locs)),
      'credit', (select coalesce(round(sum(paid_credit), 2), 0) from sales where voided_at is null and at >= t0 and location_id = any(locs)),
      'voids', (select count(*) from sales where voided_at >= t0 and location_id = any(locs))));
  end if;

  if s_stock then
    out := out || jsonb_build_object('stock', jsonb_build_object(
      'waste', (select coalesce(round(sum(-qty * coalesce(unit_cost, 0)), 2), 0) from stock_moves where kind = 'waste' and at >= t0 and location_id = any(locs)),
      'transit', (select count(*) from transfers where status = 'transit' and (from_loc = any(locs) or to_loc = any(locs))),
      'received', (select count(*) from stock_moves where kind = 'receive' and at >= t0 and location_id = any(locs))));
  end if;

  if s_people then
    out := out || jsonb_build_object('people', jsonb_build_object(
      'came', (select count(distinct user_id) from attendance where kind = 'in' and at >= t0 and status <> 'rejected' and location_id = any(locs)),
      'now_in', (select count(distinct a.user_id) from attendance a where a.kind = 'in' and a.at >= t0 and a.status <> 'rejected' and a.location_id = any(locs)
                   and not exists (select 1 from attendance b where b.user_id = a.user_id and b.kind = 'out' and b.at > a.at))));
  end if;
  return out;
end $$;
revoke execute on function public.live_board() from anon;
