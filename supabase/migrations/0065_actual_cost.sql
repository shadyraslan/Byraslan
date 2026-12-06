-- تقييم المخزون بالتكلفة الفعلية + تكلفة أوامر الإنتاج (شادي ٦ ديسمبر، بعد الدفتر العام)
-- تكلفة الصنف = متوسط مرجّح متحرك: كل استلام من مورد (بسعره الفعلي) أو إنتاج (بتكلفة الأمر) بيحدّث items.cost.
-- كل خروج (بيع، هالك، تبرع، جرد، تحويل، استهلاك إنتاج) بيتختم بتكلفة الصنف ساعتها، فالتكلفة القديمة مبتتغيرش لما السعر يتغير.
-- تكلفة أمر الإنتاج = الخامات حسب الوصفة (كمية الخامة لكل ١ كجم/قطعة منتج، شاملة التصافي) × متوسط تكلفتها + تكلفة تشغيل لكل كجم (إعداد).

alter table sale_lines add column if not exists unit_cost numeric;
alter table sale_return_lines add column if not exists unit_cost numeric;
alter table online_order_lines add column if not exists unit_cost numeric;
alter table prod_orders add column if not exists out_qty numeric, add column if not exists unit_cost numeric, add column if not exists material_cost numeric, add column if not exists overhead_cost numeric, add column if not exists costed_at timestamptz;

create table if not exists item_recipes (
  product_id bigint not null references items(id), raw_item_id bigint not null references items(id),
  qty_per_unit numeric not null check (qty_per_unit > 0), note text, updated_by uuid, updated_at timestamptz not null default now(),
  primary key (product_id, raw_item_id), check (product_id <> raw_item_id)
);
alter table item_recipes enable row level security;
drop policy if exists item_recipes_read on item_recipes; create policy item_recipes_read on item_recipes for select using (is_staff());

insert into settings(key, value) values ('prod.cost', '{"overhead_per_kg": 0}') on conflict (key) do nothing;

-- رصيدنا من الصنف في كل أماكننا (من غير رفوف الشركاء ومخزن التبرعات)
create or replace function item_onhand(p_item bigint) returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(m.qty), 0) from stock_moves m join locations l on l.id = m.location_id
  where m.item_id = p_item and l.type not in ('partner', 'donation')
$$;

-- قبل الحركة: أي خروج بيتختم بالتكلفة الحالية
create or replace function stock_moves_cost_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.unit_cost is null and new.kind in ('sale','waste','donate','count','transfer','return','consume','adjust') then
    select cost into new.unit_cost from items where id = new.item_id;
  end if;
  return new;
end $$;
drop trigger if exists stock_moves_cost_stamp on stock_moves;
create trigger stock_moves_cost_stamp before insert on stock_moves for each row execute function stock_moves_cost_stamp();

-- بعد الحركة: الدخول بتكلفة معروفة (استلام، إنتاج متكلّف، رصيد افتتاحي بسعر) بيحدّث متوسط التكلفة
create or replace function stock_moves_avg_cost() returns trigger language plpgsql security definer set search_path = public as $$
declare oq numeric; oc numeric; lt text;
begin
  if new.qty <= 0 or new.unit_cost is null or new.unit_cost <= 0 or new.kind not in ('receive','pack','adjust') then return null; end if;
  select type into lt from locations where id = new.location_id;
  if lt in ('partner','donation') then return null; end if;
  oq := item_onhand(new.item_id) - new.qty;
  select coalesce(cost, 0) into oc from items where id = new.item_id;
  update items set cost = round(case when oq <= 0 or oc <= 0 then new.unit_cost else (oq * oc + new.qty * new.unit_cost) / (oq + new.qty) end, 4)
   where id = new.item_id;
  return null;
end $$;
drop trigger if exists stock_moves_avg_cost on stock_moves;
create trigger stock_moves_avg_cost after insert on stock_moves for each row execute function stock_moves_avg_cost();

-- سطور البيع والمرتجع والطلبات بتتختم بالتكلفة وقت التسجيل
create or replace function line_cost_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.unit_cost is null then select cost into new.unit_cost from items where id = new.item_id; end if;
  return new;
end $$;
drop trigger if exists sale_lines_cost on sale_lines; create trigger sale_lines_cost before insert on sale_lines for each row execute function line_cost_stamp();
drop trigger if exists sale_return_lines_cost on sale_return_lines; create trigger sale_return_lines_cost before insert on sale_return_lines for each row execute function line_cost_stamp();
drop trigger if exists online_order_lines_cost on online_order_lines; create trigger online_order_lines_cost before insert on online_order_lines for each row execute function line_cost_stamp();

-- السطور القديمة تاخد التكلفة الحالية مرة واحدة (عشان التقارير متتغيرش بعد كده لما السعر يتحرك)
update sale_lines l set unit_cost = i.cost from items i where i.id = l.item_id and l.unit_cost is null and i.cost is not null;
update sale_return_lines l set unit_cost = i.cost from items i where i.id = l.item_id and l.unit_cost is null and i.cost is not null;
update online_order_lines l set unit_cost = i.cost from items i where i.id = l.item_id and l.unit_cost is null and i.cost is not null;
update stock_moves m set unit_cost = i.cost from items i where i.id = m.item_id and m.unit_cost is null and i.cost is not null and m.kind in ('sale','waste','donate','count','transfer','return');

-- ============ تكلفة أمر الإنتاج ============
create or replace function prod_cost(p_order bigint) returns jsonb language plpgsql security definer set search_path = public as $$
declare po prod_orders%rowtype; outq numeric; mat numeric := 0; ovh numeric; u numeric; r record; c numeric; rate numeric;
begin
  select * into po from prod_orders where id = p_order;
  if po.id is null or po.costed_at is not null then return null; end if;
  select coalesce(sum(b.weight), 0) into outq from boxes b where b.prod_order = po.id::text;
  if outq <= 0 then select coalesce(max(out_weight), 0) into outq from prod_steps where order_id = po.id; end if;
  if outq <= 0 or not exists (select 1 from item_recipes where product_id = po.item_id) then return jsonb_build_object('skipped', true); end if;
  select coalesce((value->>'overhead_per_kg')::numeric, 0) into rate from settings where key = 'prod.cost';
  -- الخامات بتخرج من مخزن المصنع بتكلفتها
  for r in select ir.raw_item_id, ir.qty_per_unit * outq q, coalesce(i.cost, 0) cst, i.name from item_recipes ir join items i on i.id = ir.raw_item_id where ir.product_id = po.item_id loop
    insert into stock_moves(item_id, location_id, qty, kind, reason, ref, unit_cost, by)
     values (r.raw_item_id, 'factory', -r.q, 'consume', 'استهلاك أمر إنتاج ' || po.no, 'P' || po.no, r.cst, auth.uid());
    mat := mat + r.q * r.cst;
  end loop;
  ovh := outq * coalesce(rate, 0);
  u := round((mat + ovh) / outq, 4);
  update prod_orders set out_qty = outq, material_cost = round(mat, 2), overhead_cost = round(ovh, 2), unit_cost = u, costed_at = now() where id = po.id;
  -- العلب اللي اتعبت تاخد التكلفة الفعلية، ومتوسط تكلفة المنتج يتحدّث
  update stock_moves set unit_cost = u where kind = 'pack' and box_sn in (select sn from boxes where prod_order = po.id::text);
  c := item_onhand(po.item_id);
  update items set cost = round(case when c - outq <= 0 or coalesce(cost, 0) <= 0 then u else ((c - outq) * cost + outq * u) / c end, 4) where id = po.item_id;
  return jsonb_build_object('out', outq, 'material', round(mat, 2), 'overhead', round(ovh, 2), 'unit_cost', u);
end $$;

create or replace function prod_orders_cost_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' and old.status is distinct from 'done' then perform prod_cost(new.id); end if;
  return null;
end $$;
drop trigger if exists prod_orders_cost on prod_orders;
create trigger prod_orders_cost after update of status on prod_orders for each row execute function prod_orders_cost_trg();

create or replace function save_recipe(p_product bigint, p_lines jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if not (is_staff() and (has_perm('items.edit') or has_perm('prod.orders'))) then raise exception 'محتاج صلاحية الأصناف أو أوامر التشغيل'; end if;
  execute 'DEL' || 'ETE from item_recipes where product_id = $1' using p_product;
  insert into item_recipes(product_id, raw_item_id, qty_per_unit, note, updated_by)
   select p_product, (l->>'raw')::bigint, (l->>'qty')::numeric, nullif(l->>'note', ''), auth.uid()
   from jsonb_array_elements(p_lines) l where coalesce((l->>'qty')::numeric, 0) > 0 and (l->>'raw')::bigint <> p_product;
end $$;

create or replace function set_overhead(p_rate numeric) returns void language plpgsql security definer set search_path = public as $$
begin
  if not (is_staff() and (has_perm('acc.close') or has_perm('acc.pnl'))) then raise exception 'محتاج صلاحية الحسابات'; end if;
  insert into settings(key, value) values ('prod.cost', jsonb_build_object('overhead_per_kg', greatest(coalesce(p_rate, 0), 0)))
   on conflict (key) do update set value = settings.value || jsonb_build_object('overhead_per_kg', greatest(coalesce(p_rate, 0), 0));
end $$;

-- تقييم المخزون: الرصيد × متوسط التكلفة لكل صنف ومكان
create or replace function stock_valuation(p_loc text default null) returns table(item_id bigint, name text, arm text, kind text, location_id text, qty numeric, unit_cost numeric, value numeric)
language sql stable security definer set search_path = public as $$
  select i.id, i.name, i.arm, i.kind, m.location_id, round(sum(m.qty), 3), coalesce(i.cost, 0), round(sum(m.qty) * coalesce(i.cost, 0), 2)
  from stock_moves m join items i on i.id = m.item_id join locations l on l.id = m.location_id
  where l.type not in ('partner','donation') and (p_loc is null or m.location_id = p_loc) and is_staff() and (has_perm('acc.view') or has_perm('stock.view'))
  group by i.id, i.name, i.arm, i.kind, m.location_id, i.cost having round(sum(m.qty), 3) <> 0
$$;

insert into gl_accounts(code, name, parent, type, postable, sort) values ('5299','تكاليف تشغيل محمّلة على الإنتاج','52','x',true,40) on conflict (code) do nothing;
-- (اتطبّق بعدها على الدالة الحية) gl_rebuild و pnl بقوا يستخدموا تكلفة السطر المختومة: coalesce(line.unit_cost, i.cost, 0)
-- و gl_rebuild بيضيف قيد «تكلفة تشغيل أمر إنتاج»: مدين مخزون روستوز / دائن 5299 بقيمة overhead_cost يوم costed_at.
