-- ملاحظات الجزء العاشر: مسح طبق اتكوّد غلط في محطة التغليف (شادي ٨ ديسمبر)
-- العلبة بتتعلّم «اتلغت» (voided) ورصيدها بيخرج من مخزن المصنع بحركة عكسية — بس لو لسه في المصنع ومااتباعتش ولا اتحركت، وفي نفس اليوم.
alter table boxes drop constraint if exists boxes_status_check;
alter table boxes add constraint boxes_status_check check (status = any (array['stock','transit','loaded','sold','waste','donated','missing','recalled','voided']));

create or replace function pack_undo(p_sn bigint, p_reason text default null) returns text
language plpgsql security definer set search_path = public as $$
declare b boxes%rowtype; it items%rowtype; q numeric;
begin
  if not is_staff() or not has_perm('prod.pack') then raise exception 'محتاج صلاحية التغليف'; end if;
  select * into b from boxes where sn = p_sn for update;
  if not found then raise exception 'العلبة دي مش موجودة'; end if;
  if b.status <> 'stock' or coalesce(b.location_id, 'factory') <> 'factory' then raise exception 'العلبة دي اتحركت أو اتباعت — مينفعش تتمسح'; end if;
  if (b.packed_at at time zone 'Africa/Cairo')::date < (now() at time zone 'Africa/Cairo')::date and not is_owner() then raise exception 'المسح في نفس يوم التغليف بس'; end if;
  if exists (select 1 from prod_orders po where po.id::text = b.prod_order and po.status = 'done') and not is_owner() then raise exception 'أمر الإنتاج بتاعها اتقفل — كلّم المدير'; end if;
  select * into it from items where id = b.item_id;
  q := case when it.sold_by = 'piece' or it.unit = 'قطعة' then 1 else b.weight end;
  insert into stock_moves (item_id, location_id, qty, kind, ref, box_sn, reason) values (b.item_id, 'factory', -q, 'pack', 'B' || b.sn || '-X', b.sn, coalesce(nullif(trim(p_reason), ''), 'طبق اتكوّد غلط'));
  update boxes set status = 'voided' where sn = p_sn;
  return format('علبة #%s اتمسحت (%s %s)', p_sn, b.weight, it.unit);
end $$;

-- العلب الملغية متتحسبش في المتغلّف ولا في وزن الأمر وتكلفته
do $$
declare def text;
begin
  def := pg_get_functiondef('prod_cost(bigint)'::regprocedure);
  def := replace(def, 'from boxes b where b.prod_order = po.id::text;', 'from boxes b where b.prod_order = po.id::text and b.status <> ''voided'';');
  execute def;
  def := pg_get_functiondef((select oid from pg_proc where proname = 'prod_pack_finish' limit 1));
  def := replace(def, 'from boxes where prod_order = p_order::text;', 'from boxes where prod_order = p_order::text and status <> ''voided'';');
  execute def;
  def := pg_get_viewdef('pack_ready'::regclass);
  def := replace(def, 'WHERE (b.prod_order = (o.id)::text)', 'WHERE ((b.prod_order = (o.id)::text) AND (b.status <> ''voided''::text))');
  execute 'create or replace view pack_ready as ' || def;
end $$;
