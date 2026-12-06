-- تكلفة العلبة الفعلية (شادي ٦ ديسمبر): كل خامة داخلة المصنع ليها رقم لوت بسعرها، والعلبة بتتبع أمرها ولوتاته.
-- تكلفة الأمر = اللوتات اللي اتمسحت عليه فعلاً (الكمية × سعر اللوت) + أي خامة في الوصفة مش ملوّتة (تتبيلة، علب) بمتوسطها + التشغيل.
-- العلبة = وزنها × تكلفة كيلو أمرها، وده اللي بيتسجل على سطر البيع بتاعها.
-- (اتطبّقت على قاعدة البيانات بنفس النص؛ الدوال: prod_cost, line_cost_stamp, box_profit, prod_order_profit)
create or replace function prod_cost(p_order bigint) returns jsonb language plpgsql security definer set search_path = public as $$
declare po prod_orders%rowtype; outq numeric; inq numeric; nnull int; mat numeric := 0; ovh numeric; u numeric; r record; c numeric; rate numeric; has_lots boolean;
begin
  select * into po from prod_orders where id = p_order;
  if po.id is null or po.costed_at is not null then return null; end if;
  select coalesce(sum(b.weight), 0) into outq from boxes b where b.prod_order = po.id::text;
  if outq <= 0 then select coalesce(max(out_weight), 0) into outq from prod_steps where order_id = po.id; end if;
  has_lots := exists (select 1 from prod_lots where order_id = po.id);
  if outq <= 0 or not (has_lots or exists (select 1 from item_recipes where product_id = po.item_id)) then return jsonb_build_object('skipped', true); end if;
  select coalesce((value->>'overhead_per_kg')::numeric, 0) into rate from settings where key = 'prod.cost';
  select coalesce((select in_weight from prod_steps where order_id = po.id order by step limit 1), 0) - coalesce(sum(qty), 0), count(*) filter (where qty is null)
    into inq, nnull from prod_lots where order_id = po.id;
  for r in select l.item_id, coalesce(pl.qty, greatest(inq, 0) / nullif(nnull, 0), 0) q, coalesce(l.cost, i.cost, 0) cst, l.code
           from prod_lots pl join lots l on l.code = pl.lot_code join items i on i.id = l.item_id where pl.order_id = po.id loop
    continue when r.q <= 0;
    insert into stock_moves(item_id, location_id, qty, kind, reason, ref, unit_cost, by)
     values (r.item_id, 'factory', -r.q, 'consume', 'أمر إنتاج ' || po.no || ' لوت ' || r.code, 'P' || po.no, r.cst, auth.uid());
    mat := mat + r.q * r.cst;
  end loop;
  for r in select ir.raw_item_id, ir.qty_per_unit * outq q, coalesce(i.cost, 0) cst from item_recipes ir join items i on i.id = ir.raw_item_id
           where ir.product_id = po.item_id and not exists (select 1 from prod_lots pl join lots l on l.code = pl.lot_code where pl.order_id = po.id and l.item_id = ir.raw_item_id) loop
    insert into stock_moves(item_id, location_id, qty, kind, reason, ref, unit_cost, by)
     values (r.raw_item_id, 'factory', -r.q, 'consume', 'استهلاك أمر إنتاج ' || po.no, 'P' || po.no, r.cst, auth.uid());
    mat := mat + r.q * r.cst;
  end loop;
  ovh := outq * coalesce(rate, 0);
  u := round((mat + ovh) / outq, 4);
  update prod_orders set out_qty = outq, material_cost = round(mat, 2), overhead_cost = round(ovh, 2), unit_cost = u, costed_at = now() where id = po.id;
  update stock_moves set unit_cost = u where kind = 'pack' and box_sn in (select sn from boxes where prod_order = po.id::text);
  update sale_lines set unit_cost = u where box_sn in (select sn from boxes where prod_order = po.id::text);
  c := item_onhand(po.item_id);
  update items set cost = round(case when c - outq <= 0 or coalesce(cost, 0) <= 0 then u else ((c - outq) * cost + outq * u) / c end, 4) where id = po.item_id;
  return jsonb_build_object('out', outq, 'material', round(mat, 2), 'overhead', round(ovh, 2), 'unit_cost', u);
end $$;

create or replace function line_cost_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.unit_cost is null and (to_jsonb(new) ? 'box_sn') and (to_jsonb(new)->>'box_sn') is not null then
    select po.unit_cost into new.unit_cost from boxes b join prod_orders po on po.id::text = b.prod_order where b.sn = (to_jsonb(new)->>'box_sn')::bigint;
  end if;
  if new.unit_cost is null then select cost into new.unit_cost from items where id = new.item_id; end if;
  return new;
end $$;

create or replace function box_profit(p_sn bigint) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'sn', b.sn, 'item', i.name, 'weight', b.weight, 'packed_at', b.packed_at, 'status', b.status, 'location', b.location_id,
    'order', jsonb_build_object('no', po.no, 'out', po.out_qty, 'material', po.material_cost, 'overhead', po.overhead_cost, 'unit_cost', po.unit_cost, 'costed', po.costed_at is not null),
    'lots', (select coalesce(jsonb_agg(jsonb_build_object('lot', l.code, 'item', li.name, 'supplier', s.name, 'qty', pl.qty, 'cost', l.cost, 'received_at', l.at) order by l.code), '[]')
             from prod_lots pl join lots l on l.code = pl.lot_code join items li on li.id = l.item_id left join suppliers s on s.id = l.supplier_id where pl.order_id = po.id),
    'cost', round(b.weight * coalesce(po.unit_cost, i.cost, 0), 2), 'cost_basis', case when po.unit_cost is not null then 'order' else 'average' end,
    'sale', (select jsonb_build_object('no', s.no, 'at', s.at, 'location', s.location_id, 'total', sl.total) from sale_lines sl join sales s on s.id = sl.sale_id where sl.box_sn = b.sn order by s.at desc limit 1),
    'profit', (select round(sl.total - b.weight * coalesce(po.unit_cost, sl.unit_cost, i.cost, 0), 2) from sale_lines sl where sl.box_sn = b.sn limit 1))
  from boxes b join items i on i.id = b.item_id left join prod_orders po on po.id::text = b.prod_order
  where b.sn = p_sn and is_staff() and (has_perm('acc.view') or has_perm('acc.pnl') or has_perm('prod.orders'))
$$;

create or replace function prod_order_profit(p_from date, p_to date) returns table(no bigint, item text, out_qty numeric, unit_cost numeric, boxes int, sold int, sold_kg numeric, revenue numeric, cost numeric, profit numeric)
language sql stable security definer set search_path = public as $$
  select po.no, i.name, po.out_qty, po.unit_cost, count(b.sn)::int, count(sl.box_sn)::int, round(sum(case when sl.box_sn is not null then b.weight end), 3),
    round(sum(sl.total), 2), round(sum(case when sl.box_sn is not null then b.weight * coalesce(po.unit_cost, i.cost, 0) end), 2),
    round(sum(sl.total) - sum(case when sl.box_sn is not null then b.weight * coalesce(po.unit_cost, i.cost, 0) end), 2)
  from prod_orders po join items i on i.id = po.item_id left join boxes b on b.prod_order = po.id::text left join sale_lines sl on sl.box_sn = b.sn
  where po.status = 'done' and po.created_at::date between p_from and p_to and is_staff() and (has_perm('acc.view') or has_perm('acc.pnl'))
  group by po.no, i.name, po.out_qty, po.unit_cost order by po.no desc
$$;
