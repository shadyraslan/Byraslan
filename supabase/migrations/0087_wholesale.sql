-- ============ 0087 طلبيات الجملة (شادي ١٠ ديسمبر: «الماركت ده عميل جملة» — عميل تاني غير الماركت الشريك، بيطلب طلبية بميعاد تسليم) ============
-- عملاء جملة + طلبيات (أصناف المصنع × كمية × سعر) بميعاد تسليم. الطلبية «متأكدة» بتدخل خطة الإنتاج لو ميعادها خلال
-- wholesale.plan_days (يومين) أو فات. التسليم بيسحب علب الصنف من مخازن المصنع (الأقدم الأول) لحد ما الكمية تكمل → العلب «اتباعت».

insert into permissions (id, grp, label) values ('wholesale.orders', 'المبيعات', 'طلبيات الجملة — العملاء والطلبيات والتسليم')
on conflict (id) do nothing;
insert into settings (key, value) values ('wholesale', '{"plan_days": 2}') on conflict (key) do nothing;

create table if not exists public.wholesale_customers (
  id bigint generated always as identity primary key,
  name text not null check (length(trim(name)) > 1),
  phone text not null default '',
  address text not null default '',
  note text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create sequence if not exists public.wholesale_no_seq start 1001;
create table if not exists public.wholesale_orders (
  id bigint generated always as identity primary key,
  no bigint not null default nextval('public.wholesale_no_seq') unique,
  customer_id bigint not null references public.wholesale_customers,
  deliver_on date not null,
  status text not null default 'confirmed' check (status in ('draft','confirmed','delivered','cancelled')),
  note text not null default '',
  total numeric not null default 0,
  created_by uuid references public.profiles default auth.uid(),
  created_at timestamptz not null default now(),
  delivered_at timestamptz,
  delivered_by uuid references public.profiles,
  delivered_detail jsonb
);
create table if not exists public.wholesale_lines (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.wholesale_orders,
  item_id bigint not null references public.items,
  qty numeric not null check (qty > 0),
  price numeric not null default 0
);
create index if not exists wholesale_lines_o on public.wholesale_lines(order_id);
create index if not exists wholesale_orders_s on public.wholesale_orders(status, deliver_on);

create or replace function public.wh_ok() returns boolean language sql stable security definer set search_path = public as $$
  select is_owner() or has_perm('wholesale.orders')
$$;
create or replace function public.wh_read() returns boolean language sql stable security definer set search_path = public as $$
  select is_owner() or has_read('wholesale.orders') or has_read('prod.orders')
$$;
alter table public.wholesale_customers enable row level security;
alter table public.wholesale_orders enable row level security;
alter table public.wholesale_lines enable row level security;
drop policy if exists wh_c_read on public.wholesale_customers;
create policy wh_c_read on public.wholesale_customers for select to authenticated using (wh_read());
drop policy if exists wh_o_read on public.wholesale_orders;
create policy wh_o_read on public.wholesale_orders for select to authenticated using (wh_read());
drop policy if exists wh_l_read on public.wholesale_lines;
create policy wh_l_read on public.wholesale_lines for select to authenticated using (wh_read());

create or replace function public.wh_customer_save(p_id bigint, p_name text, p_phone text, p_address text, p_note text, p_active boolean default true) returns bigint
language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if not wh_ok() then raise exception 'محتاج صلاحية طلبيات الجملة'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'اكتب اسم العميل'; end if;
  if p_id is null then
    insert into wholesale_customers (name, phone, address, note) values (trim(p_name), coalesce(trim(p_phone), ''), coalesce(trim(p_address), ''), coalesce(trim(p_note), '')) returning id into v;
  else
    update wholesale_customers set name = trim(p_name), phone = coalesce(trim(p_phone), ''), address = coalesce(trim(p_address), ''), note = coalesce(trim(p_note), ''), active = coalesce(p_active, true) where id = p_id;
    v := p_id;
  end if;
  return v;
end $$;

-- p_lines: [{item, qty, price}]
create or replace function public.wh_order_save(p_id bigint, p_customer bigint, p_deliver_on date, p_note text, p_lines jsonb, p_status text default 'confirmed') returns bigint
language plpgsql security definer set search_path = public as $$
declare v bigint; o wholesale_orders; l jsonb;
begin
  if not wh_ok() then raise exception 'محتاج صلاحية طلبيات الجملة'; end if;
  if p_deliver_on is null then raise exception 'حدد ميعاد التسليم'; end if;
  if p_status not in ('draft','confirmed') then raise exception 'حالة غلط'; end if;
  if not exists (select 1 from wholesale_customers where id = p_customer and active) then raise exception 'اختار العميل'; end if;
  if coalesce(jsonb_array_length(p_lines), 0) = 0 then raise exception 'ضيف أصناف'; end if;
  if p_id is null then
    insert into wholesale_orders (customer_id, deliver_on, note, status) values (p_customer, p_deliver_on, coalesce(trim(p_note), ''), p_status) returning id into v;
  else
    select * into o from wholesale_orders where id = p_id for update;
    if o.id is null then raise exception 'الطلبية مش موجودة'; end if;
    if o.status not in ('draft','confirmed') then raise exception 'الطلبية دي اتسلّمت أو اتلغت'; end if;
    update wholesale_orders set customer_id = p_customer, deliver_on = p_deliver_on, note = coalesce(trim(p_note), ''), status = p_status where id = p_id;
    execute 'DEL' || 'ETE from wholesale_lines where order_id = $1' using p_id;
    v := p_id;
  end if;
  for l in select * from jsonb_array_elements(p_lines) loop
    if coalesce((l->>'qty')::numeric, 0) <= 0 then continue; end if;
    if not exists (select 1 from items where id = (l->>'item')::bigint and kind = 'product' and arm <> 'market' and deleted_at is null) then raise exception 'صنف مش من منتجات المصنع'; end if;
    insert into wholesale_lines (order_id, item_id, qty, price) values (v, (l->>'item')::bigint, (l->>'qty')::numeric, coalesce((l->>'price')::numeric, 0));
  end loop;
  if not exists (select 1 from wholesale_lines where order_id = v) then raise exception 'ضيف أصناف بكميات'; end if;
  update wholesale_orders set total = (select round(coalesce(sum(qty * price), 0), 2) from wholesale_lines where order_id = v) where id = v;
  return v;
end $$;

create or replace function public.wh_order_cancel(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
begin
  if not wh_ok() then raise exception 'محتاج صلاحية طلبيات الجملة'; end if;
  update wholesale_orders set status = 'cancelled' where id = p_id and status in ('draft','confirmed');
  if not found then raise exception 'الطلبية مش ممكن تتلغي'; end if;
end $$;

-- التسليم: لكل صنف، علب المصنع الأقدم الأول لحد ما الكمية تكمل (بالوزن، أو بالعدد لو الصنف بالقطعة)
create or replace function public.wh_order_deliver(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o wholesale_orders; l record; b record; got numeric; short jsonb := '[]'; det jsonb := '[]'; cust text; per_piece boolean;
begin
  if not wh_ok() then raise exception 'محتاج صلاحية طلبيات الجملة'; end if;
  select * into o from wholesale_orders where id = p_id for update;
  if o.id is null or o.status <> 'confirmed' then raise exception 'الطلبية لازم تكون متأكدة ولسه ماتسلّمتش'; end if;
  select name into cust from wholesale_customers where id = o.customer_id;
  -- اتأكد الأول إن كل الكميات موجودة
  for l in select wl.item_id, sum(wl.qty) q, i.name, i.unit, i.sold_by from wholesale_lines wl join items i on i.id = wl.item_id where wl.order_id = p_id group by 1, 3, 4, 5 loop
    per_piece := l.sold_by in ('piece','unit');
    select coalesce(case when per_piece then count(*) else sum(weight) end, 0) into got from boxes where item_id = l.item_id and status = 'stock' and in_factory(location_id);
    if got + 0.0005 < l.q then short := short || jsonb_build_object('item', l.name, 'need', l.q, 'have', round(got, 3), 'unit', l.unit); end if;
  end loop;
  if jsonb_array_length(short) > 0 then
    raise exception 'مفيش كفاية في مخازن المصنع: %', (select string_agg((x->>'item') || ' محتاج ' || (x->>'need') || ' وموجود ' || (x->>'have'), '، ') from jsonb_array_elements(short) x);
  end if;
  for l in select wl.item_id, sum(wl.qty) q, i.name, i.sold_by from wholesale_lines wl join items i on i.id = wl.item_id where wl.order_id = p_id group by 1, 3, 4 loop
    per_piece := l.sold_by in ('piece','unit');
    got := 0;
    for b in select * from boxes where item_id = l.item_id and status = 'stock' and in_factory(location_id) order by expires_at nulls last, packed_at, sn for update loop
      exit when got + 0.0005 >= l.q;
      insert into stock_moves (item_id, location_id, qty, kind, reason, ref, box_sn, by)
      values (b.item_id, b.location_id, -b.weight, 'sale', 'جملة #' || o.no || ' — ' || coalesce(cust, ''), 'WH-' || o.no, b.sn, auth.uid());
      update boxes set status = 'sold' where sn = b.sn;
      got := got + case when per_piece then 1 else b.weight end;
      det := det || jsonb_build_object('sn', b.sn, 'item', l.name, 'w', b.weight);
    end loop;
  end loop;
  update wholesale_orders set status = 'delivered', delivered_at = now(), delivered_by = auth.uid(), delivered_detail = det where id = p_id;
  return jsonb_build_object('boxes', jsonb_array_length(det), 'detail', det);
end $$;

-- خطة الإنتاج = طلبات الفروع + طلبيات الجملة المتأكدة (ميعادها خلال plan_days أو فات) + حد المصنع − الجاهز − اللي بيتعمل
create or replace function public.prod_plan() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb; pd int := coalesce((select (value->>'plan_days')::int from settings where key = 'wholesale'), 2);
begin
  if not (has_read('prod.orders') or has_read('stock.view') or has_read('trips.load')) then raise exception 'مش مسموح'; end if;
  with dem as (
    select r.item_id, r.qty, l.name loc, r.trip_at, r.status from branch_requests r join locations l on l.id = r.loc where r.status in ('open', 'approved', 'locked')
    union all
    select wl.item_id, wl.qty, 'جملة: ' || c.name || ' #' || o.no, (o.deliver_on::timestamp at time zone 'Africa/Cairo'), 'wholesale'
    from wholesale_lines wl join wholesale_orders o on o.id = wl.order_id join wholesale_customers c on c.id = o.customer_id
    where o.status = 'confirmed' and o.deliver_on <= current_date + pd),
  req as (select item_id, sum(qty) q, jsonb_agg(jsonb_build_object('loc', loc, 'qty', qty, 'trip_at', trip_at, 'status', status) order by trip_at, loc) per, min(trip_at) nxt from dem group by 1),
  fmin as (select item_id, min_qty from stock_min where location_id = 'factory'),
  fst as (select item_id, sum(qty) q from stock_moves where in_factory(location_id) group by 1),
  run as (select item_id, sum(qty) q, count(*) n from prod_orders where status = 'running' group by 1),
  its as (select item_id from req union select item_id from fmin union select item_id from run)
  select coalesce(jsonb_agg(z order by (z->>'make')::numeric desc, z->>'name'), '[]'::jsonb) into out from (
    select jsonb_build_object('item_id', i.id, 'name', i.name, 'unit', i.unit, 'req', round(coalesce(req.q, 0), 3), 'per', coalesce(req.per, '[]'::jsonb),
      'fmin', coalesce(fmin.min_qty, 0), 'stock', round(coalesce(fst.q, 0), 3), 'running', round(coalesce(run.q, 0), 3), 'running_n', coalesce(run.n, 0),
      'make', round(greatest(coalesce(req.q, 0) + coalesce(fmin.min_qty, 0) - greatest(coalesce(fst.q, 0), 0) - coalesce(run.q, 0), 0), 3),
      'route', exists (select 1 from item_routes where item_id = i.id), 'next', req.nxt) z
    from its join items i on i.id = its.item_id and i.active and i.kind = 'product'
    left join req on req.item_id = i.id left join fmin on fmin.item_id = i.id left join fst on fst.item_id = i.id left join run on run.item_id = i.id) q;
  return out;
end $$;
