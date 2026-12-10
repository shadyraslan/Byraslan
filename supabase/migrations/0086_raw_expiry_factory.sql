-- 0086: صلاحية الخامات = مخازن المصنع بس، والأصناف الشغالة بس (التجارب الموقوفة مابتبعتش إشعارات)
create or replace function public.raw_lots_expiring(p_days int default null) returns table (
  code text, item_id bigint, item text, unit text, location_id text, store text, supplier text, expires date, days_left int, received numeric, remaining numeric, cost numeric)
language sql stable security definer set search_path = public as $$
  with cfg as (select coalesce(p_days, (select (value->>'raw_warn_days')::int from settings where key = 'expiry'), 3) d),
  lt as (
    select l.*, i.name iname, i.unit, coalesce(s.qty, 0) stock,
      coalesce(sum(l.qty) over (partition by l.item_id, l.location_id order by l.at desc, l.code desc rows between unbounded preceding and 1 preceding), 0) newer
    from lots l join items i on i.id = l.item_id
    left join (select item_id, location_id, sum(qty) qty from stock_moves group by 1, 2) s on s.item_id = l.item_id and s.location_id = l.location_id
    where coalesce(l.status, '') not in ('recalled') and i.active and i.deleted_at is null and in_factory(l.location_id)
  )
  select lt.code, lt.item_id, lt.iname, lt.unit, lt.location_id, loc.name, sp.name, lt.expires, (lt.expires - current_date)::int, lt.qty,
    round(least(lt.qty, greatest(lt.stock - lt.newer, 0)), 3), lt.cost
  from lt left join locations loc on loc.id = lt.location_id left join suppliers sp on sp.id = lt.supplier_id
  where lt.expires is not null and lt.expires <= current_date + (select d from cfg) and least(lt.qty, greatest(lt.stock - lt.newer, 0)) > 0.0005
    and (is_owner() or has_read('stock.view') or has_read('stock.waste') or has_read('purchase.edit') or has_read('prod.orders'))
  order by lt.expires, lt.iname
$$;

