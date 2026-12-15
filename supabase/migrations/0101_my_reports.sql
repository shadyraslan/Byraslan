-- 0101: «تقاريري» في تطبيق الموظفين — أهم الأرقام، وكل واحد يشوف اللي تسمح بيه صلاحيته وفروعه بس.
create or replace function public.my_reports() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  t0 timestamptz := ((now() at time zone 'Africa/Cairo')::date)::timestamp at time zone 'Africa/Cairo';
  see_sales boolean := is_owner() or has_perm('acc.view') or has_perm('pos.shift');
  see_stock boolean := is_owner() or has_perm('stock.view') or has_perm('stock.waste');
  see_people boolean := is_owner() or has_perm('hr.attendance') or exists (select 1 from profiles x where manages(x.id) limit 1);
  see_orders boolean := is_owner() or has_perm('orders.handle');
  out jsonb;
begin
  if not is_staff() then raise exception 'غير مسموح'; end if;
  with L as (select id, name, type, sort from locations where active and type in ('dark', 'shop', 'factory') and loc_ok(id)),
  s as (select location_id loc,
          sum(total) filter (where at >= t0) today, count(*) filter (where at >= t0) n_today,
          sum(total) filter (where at >= t0 - interval '1 day' and at < t0) yday,
          sum(total) filter (where at >= t0 - interval '6 days') w7
        from sales where see_sales and voided_at is null and at >= t0 - interval '6 days' and location_id in (select id from L) group by 1),
  o as (select location_id loc, sum(total) filter (where delivered_at >= t0) on_today,
          count(*) filter (where status not in ('delivered', 'cancelled') and (not is_booking or release_at <= now())) open_n
        from online_orders where (see_sales or see_orders) and location_id in (select id from L)
          and (delivered_at >= t0 or status not in ('delivered', 'cancelled')) group by 1),
  w as (select location_id loc, sum(-qty * coalesce(unit_cost, 0)) waste7 from stock_moves
        where see_stock and kind = 'waste' and at >= t0 - interval '6 days' and location_id in (select id from L) group by 1),
  sh as (select m.location_id loc, count(*) short from stock_min m
         where see_stock and m.location_id in (select id from L) and m.min_qty > 0
           and coalesce((select sum(qty) from stock_moves x where x.location_id = m.location_id and x.item_id = m.item_id), 0) < m.min_qty group by 1),
  a as (select location_id loc, count(distinct user_id) came,
          count(distinct user_id) filter (where kind = 'in' and not exists (select 1 from attendance b where b.user_id = attendance.user_id and b.kind = 'out' and b.at > attendance.at)) now_in
        from attendance where see_people and at >= t0 and status <> 'rejected' and location_id in (select id from L) group by 1)
  select jsonb_build_object(
    'see', jsonb_build_object('sales', see_sales, 'stock', see_stock, 'people', see_people, 'orders', see_orders),
    'branches', coalesce(jsonb_agg(jsonb_build_object('loc', L.id, 'name', L.name, 'type', L.type,
        'today', round(coalesce(s.today, 0) + coalesce(o.on_today, 0), 2), 'pos_today', round(coalesce(s.today, 0), 2), 'online_today', round(coalesce(o.on_today, 0), 2),
        'n_today', coalesce(s.n_today, 0), 'yday', round(coalesce(s.yday, 0), 2), 'w7', round(coalesce(s.w7, 0), 2),
        'open_orders', coalesce(o.open_n, 0), 'waste7', round(coalesce(w.waste7, 0), 2), 'short', coalesce(sh.short, 0),
        'came', coalesce(a.came, 0), 'now_in', coalesce(a.now_in, 0)) order by L.sort, L.name), '[]'::jsonb),
    'days', case when see_sales then (select coalesce(jsonb_agg(jsonb_build_object('d', (d at time zone 'Africa/Cairo')::date, 'v', round(coalesce(
        (select sum(total) from sales where voided_at is null and location_id in (select id from L) and at >= d and at < d + interval '1 day'), 0), 2)) order by d), '[]'::jsonb)
      from generate_series(t0 - interval '6 days', t0, interval '1 day') d) end)
  into out
  from L left join s on s.loc = L.id left join o on o.loc = L.id left join w on w.loc = L.id left join sh on sh.loc = L.id left join a on a.loc = L.id;
  return out;
end $$;
revoke execute on function public.my_reports() from anon;
