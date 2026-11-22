-- POS and cashier-shift integrity. Keep the existing branch-selection and
-- discount-limit policies; enforce their invariants at the database boundary.

alter table public.sales
  add column idempotency_key uuid,
  add column request_payload jsonb,
  add column discount_by uuid references public.profiles;

create unique index sales_cashier_idempotency_key
  on public.sales (cashier, idempotency_key)
  where idempotency_key is not null;
create index idx_sales_shift_id on public.sales (shift_id);
create index idx_sales_location_at on public.sales (location_id, at);
create index idx_expenses_shift_id on public.expenses (shift_id) where shift_id is not null;

-- Revoke direct writes that could bypass the validated POS RPCs. Existing
-- readers remain governed by their original SELECT policies.
drop policy if exists sh_ins on public.shifts;
drop policy if exists sh_upd on public.shifts;
drop policy if exists sa_ins on public.sales;
drop policy if exists sa_upd on public.sales;
drop policy if exists sl_ins on public.sale_lines;
drop policy if exists box_upd_sale on public.boxes;
drop policy if exists ex_ins on public.expenses;
drop policy if exists ex_upd on public.expenses;

drop policy if exists mv_ins on public.stock_moves;
create policy mv_ins on public.stock_moves for insert to authenticated with check (
  case kind
    when 'adjust' then has_perm('stock.adjust')
    when 'waste' then has_perm('stock.waste')
    when 'donate' then has_perm('stock.donate')
    when 'pack' then has_perm('prod.pack')
    when 'sale' then false
    else has_perm('stock.edit')
  end
);

-- Preserve the audit schema while giving composite sale-line keys a useful
-- row identifier. POS records already include branch, cashier, and operation IDs.
create or replace function public.audit() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  insert into public.audit_log (tbl, row_id, action, old, new)
  values (
    tg_table_name,
    coalesce(
      to_jsonb(new)->>'id',
      to_jsonb(old)->>'id',
      to_jsonb(new)->>'key',
      to_jsonb(old)->>'key',
      to_jsonb(new)->>'sn',
      to_jsonb(old)->>'sn',
      case when tg_table_name = 'sale_lines' then
        coalesce(to_jsonb(new)->>'sale_id', to_jsonb(old)->>'sale_id') || ':' ||
        coalesce(to_jsonb(new)->>'line', to_jsonb(old)->>'line')
      end
    ),
    tg_op,
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce((select p.is_owner from public.profiles p where p.id = auth.uid()), false)
$$;

create or replace function public.has_perm(p text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select public.is_owner() or exists (
    select 1 from public.grants g where g.user_id = auth.uid() and g.perm = p
      and (g.until is null or g.until >= current_date)
  )
$$;

create or replace function public.perm_limit(p text)
returns numeric language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select case when public.is_owner() then null
    else (
      select case when g.perm is null then -1 else g.max_amount end
      from (select 1) x
      left join public.grants g
        on g.user_id = auth.uid() and g.perm = p
        and (g.until is null or g.until >= current_date)
    )
  end
$$;

drop trigger if exists audit_pos_shifts on public.shifts;
create trigger audit_pos_shifts after insert or update or delete on public.shifts
  for each row execute function public.audit();
drop trigger if exists audit_pos_sales on public.sales;
create trigger audit_pos_sales after insert or update or delete on public.sales
  for each row execute function public.audit();
drop trigger if exists audit_pos_sale_lines on public.sale_lines;
create trigger audit_pos_sale_lines after insert or update or delete on public.sale_lines
  for each row execute function public.audit();

create or replace function public.pos_lookup(p_loc text, p_code text)
returns table (item_id bigint, item_name text, unit text, box_sn bigint, qty numeric, unit_price numeric)
language plpgsql stable security invoker set search_path = pg_catalog, public, pg_temp as $$
declare
  v text := upper(trim(p_code));
  v_sn bigint;
  b public.boxes%rowtype;
  it public.items%rowtype;
  pr numeric;
begin
  if not exists (
    select 1 from public.locations
    where id = p_loc and active and type in ('dark', 'shop')
  ) then
    raise exception 'الفرع غير متاح للبيع';
  end if;

  if v ~ '^R?[0-9]{3,9}(\|.*)?$' and not exists (
    select 1 from public.item_barcodes where code = trim(p_code)
  ) then
    v_sn := substring(split_part(v, '|', 1) from '[0-9]+')::bigint;
    select * into b from public.boxes x where x.sn = v_sn;
    if found then
      if b.status <> 'stock' then
        raise exception 'العلبة #% %', v_sn,
          case b.status
            when 'sold' then 'اتباعت قبل كده'
            when 'transit' then 'لسه في الطريق — استلمها الأول'
            when 'loaded' then 'على عربية'
            when 'waste' then 'متسجّلة هالك'
            when 'missing' then 'متسجّلة ناقصة'
            else 'مش متاحة للبيع'
          end;
      end if;
      if b.location_id <> p_loc then raise exception 'العلبة #% مش في الفرع ده', v_sn; end if;
      select * into it from public.items where id = b.item_id;
      if not found or not it.active then raise exception 'الصنف غير فعال'; end if;
      if b.weight <= 0 or b.weight::text in ('NaN', 'Infinity', '-Infinity') then
        raise exception 'وزن العلبة غير صحيح';
      end if;
      pr := public.pos_price(it.id, p_loc);
      if pr is null or pr < 0 or pr::text in ('NaN', 'Infinity', '-Infinity') then
        raise exception 'مفيش سعر صالح لـ % في الفرع ده', it.name;
      end if;
      return query
        select it.id, it.name, it.unit, b.sn,
          case when it.unit = 'قطعة' or it.sold_by = 'piece' then 1::numeric else b.weight end,
          pr;
      return;
    end if;
  end if;

  select i.* into it
  from public.item_barcodes c
  join public.items i on i.id = c.item_id
  where c.code = trim(p_code);
  if not found then raise exception 'الكود ده مش متسجّل'; end if;
  if not it.active then raise exception 'الصنف غير فعال'; end if;
  if it.arm = 'rostos' and it.kind = 'product' then
    raise exception '% بيتباع بالعلبة — امسح QR العلبة', it.name;
  end if;
  pr := public.pos_price(it.id, p_loc);
  if pr is null or pr < 0 or pr::text in ('NaN', 'Infinity', '-Infinity') then
    raise exception 'مفيش سعر صالح لـ % في الفرع ده', it.name;
  end if;
  return query select it.id, it.name, it.unit, null::bigint, 1::numeric, pr;
end $$;

create or replace function public.pos_open_shift(p_loc text, p_cash numeric)
returns bigint
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_user uuid := auth.uid();
  s bigint;
begin
  if v_user is null or not exists (
    select 1 from public.profiles where id = v_user and active
  ) then
    raise exception 'سجّل دخول بحساب فعال';
  end if;
  if not public.has_perm('pos.sell') then raise exception 'محتاج صلاحية البيع'; end if;
  if p_cash is null or p_cash < 0 or p_cash > 9999999999.99
    or p_cash::text in ('NaN', 'Infinity', '-Infinity')
    or p_cash <> round(p_cash, 2) then
    raise exception 'رصيد بداية الوردية غير صحيح';
  end if;
  if not exists (
    select 1 from public.locations
    where id = p_loc and active and type in ('dark', 'shop')
  ) then
    raise exception 'الفرع غير متاح للبيع';
  end if;

  insert into public.shifts (location_id, cashier, opening_cash)
  values (p_loc, v_user, p_cash)
  on conflict (cashier) where status = 'open' do nothing
  returning id into s;
  if s is null then
    select id into s from public.shifts where cashier = v_user and status = 'open';
  end if;
  if s is null then raise exception 'تعذر فتح الوردية'; end if;
  return s;
end $$;

drop function if exists public.pos_sale(bigint, jsonb, numeric, numeric, numeric);
create function public.pos_sale(
  p_shift bigint,
  p_lines jsonb,
  p_discount numeric,
  p_cash numeric,
  p_card numeric,
  p_idempotency_key uuid
)
returns table (sale_id bigint, sale_no bigint, total numeric, change numeric)
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_user uuid := auth.uid();
  sh public.shifts%rowtype;
  l jsonb;
  r record;
  b public.boxes%rowtype;
  v_box_ids bigint[] := '{}';
  v_item_ids bigint[] := '{}';
  v_seen bigint[] := '{}';
  v_sn bigint;
  v_item_id bigint;
  v_qty numeric;
  v_available numeric;
  v_sub numeric := 0;
  v_total numeric;
  v_change numeric;
  v_request_payload jsonb;
  v_existing_payload jsonb;
  sid bigint;
  sno bigint;
  lim numeric;
  i int := 0;
begin
  if v_user is null or not exists (
    select 1 from public.profiles where id = v_user and active
  ) then
    raise exception 'سجّل دخول بحساب فعال';
  end if;
  if not public.has_perm('pos.sell') then raise exception 'محتاج صلاحية البيع'; end if;
  if p_shift is null or p_shift <= 0 or p_idempotency_key is null then
    raise exception 'بيانات عملية البيع غير صحيحة';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'الفاتورة غير صحيحة'; end if;
  if jsonb_array_length(p_lines) = 0 then raise exception 'الفاتورة فاضية'; end if;
  if p_discount is null or p_cash is null or p_card is null
    or p_discount < 0 or p_cash < 0 or p_card < 0
    or greatest(p_discount, p_cash, p_card) > 9999999999.99
    or p_discount::text in ('NaN', 'Infinity', '-Infinity')
    or p_cash::text in ('NaN', 'Infinity', '-Infinity')
    or p_card::text in ('NaN', 'Infinity', '-Infinity')
    or p_discount <> round(p_discount, 2)
    or p_cash <> round(p_cash, 2)
    or p_card <> round(p_card, 2) then
    raise exception 'راجع قيم الخصم والمدفوع';
  end if;

  -- Validate the complete payload, then acquire box and item locks in sorted order.
  for l in select value from jsonb_array_elements(p_lines) as x(value) loop
    if jsonb_typeof(l) is distinct from 'object' then raise exception 'سطر الفاتورة غير صحيح'; end if;
    if l ? 'box_sn' then
      if (select count(*) from jsonb_object_keys(l)) <> 1
        or jsonb_typeof(l->'box_sn') <> 'number'
        or (l->>'box_sn') !~ '^[1-9][0-9]*$' then
        raise exception 'رقم العلبة غير صحيح';
      end if;
      v_sn := (l->>'box_sn')::bigint;
      if v_sn = any(v_seen) then raise exception 'العلبة #% متكررة في الفاتورة', v_sn; end if;
      v_seen := array_append(v_seen, v_sn);
      v_box_ids := array_append(v_box_ids, v_sn);
    else
      if (select count(*) from jsonb_object_keys(l)) <> 2
        or not (l ? 'item_id') or not (l ? 'qty')
        or jsonb_typeof(l->'item_id') <> 'number'
        or (l->>'item_id') !~ '^[1-9][0-9]*$'
        or jsonb_typeof(l->'qty') <> 'number' then
        raise exception 'الصنف أو الكمية غير صحيحة';
      end if;
      v_item_id := (l->>'item_id')::bigint;
      v_qty := (l->>'qty')::numeric;
      if v_qty <= 0 or v_qty::text in ('NaN', 'Infinity', '-Infinity') then
        raise exception 'الكمية لازم تكون أكبر من صفر';
      end if;
      if not (v_item_id = any(v_item_ids)) then v_item_ids := array_append(v_item_ids, v_item_id); end if;
    end if;
  end loop;

  for v_sn in
    select x from unnest(v_box_ids) as boxes_to_lock(x) order by x
  loop
    select item_id into v_item_id from public.boxes where sn = v_sn for update;
    if not found then raise exception 'العلبة #% مش موجودة', v_sn; end if;
    if not (v_item_id = any(v_item_ids)) then v_item_ids := array_append(v_item_ids, v_item_id); end if;
  end loop;

  for v_item_id in
    select distinct x from unnest(v_item_ids) as items_to_lock(x) order by x
  loop
    perform 1 from public.items where id = v_item_id for update;
    if not found then raise exception 'الصنف مش موجود'; end if;
  end loop;

  v_request_payload := jsonb_build_object(
    'shift', p_shift, 'lines', p_lines, 'discount', p_discount, 'cash', p_cash, 'card', p_card
  );
  select s.id, s.no, s.total, s.change, s.request_payload
    into sid, sno, v_total, v_change, v_existing_payload
    from public.sales s
    where s.cashier = v_user and s.idempotency_key = p_idempotency_key
    for update;
  if found then
    if v_existing_payload is distinct from v_request_payload then
      raise exception 'مفتاح العملية مستخدم لطلب بيع مختلف';
    end if;
    return query select sid, sno, v_total, v_change;
    return;
  end if;

  select * into sh
    from public.shifts
    where id = p_shift and cashier = v_user and status = 'open'
    for update;
  if not found then raise exception 'افتح وردية الأول'; end if;
  if not exists (
    select 1 from public.locations
    where id = sh.location_id and active and type in ('dark', 'shop')
  ) then
    raise exception 'فرع الوردية غير متاح للبيع';
  end if;

  if p_discount > 0 then
    lim := public.perm_limit('pos.discount');
    if lim = -1 then raise exception 'الخصم محتاج صلاحية'; end if;
    if lim is not null and p_discount > lim then
      raise exception 'الخصم (% ج) أكبر من حدك (% ج)', p_discount, lim;
    end if;
  end if;

  insert into public.sales (
    location_id, shift_id, cashier, subtotal, discount, total,
    idempotency_key, request_payload
  )
  values (sh.location_id, sh.id, v_user, 0, 0, 0, p_idempotency_key, v_request_payload)
  on conflict (cashier, idempotency_key) where idempotency_key is not null do nothing
  returning id, no into sid, sno;

  if sid is null then
    select s.id, s.no, s.total, s.change, s.request_payload
      into sid, sno, v_total, v_change, v_existing_payload
      from public.sales s
      where s.cashier = v_user and s.idempotency_key = p_idempotency_key
      for update;
    if not found then raise exception 'تعذر تأكيد عملية البيع'; end if;
    if v_existing_payload is distinct from v_request_payload then
      raise exception 'مفتاح العملية مستخدم لطلب بيع مختلف';
    end if;
    return query select sid, sno, v_total, v_change;
    return;
  end if;

  for l in select value from jsonb_array_elements(p_lines) as x(value) loop
    i := i + 1;
    if l ? 'box_sn' then
      select * into r from public.pos_lookup(sh.location_id, l->>'box_sn');
      select * into b from public.boxes where sn = r.box_sn;
      v_qty := r.qty;
    else
      v_item_id := (l->>'item_id')::bigint;
      v_qty := (l->>'qty')::numeric;
      select it.id as item_id, it.name as item_name, it.unit,
        null::bigint as box_sn, v_qty as qty, p.price as unit_price
        into r
        from public.items it
        left join public.prices p
          on p.item_id = it.id and p.location_id = sh.location_id and p.channel = 'direct'
        where it.id = v_item_id;
      if not found then raise exception 'الصنف مش موجود'; end if;
      if not exists (select 1 from public.items where id = r.item_id and active) then
        raise exception 'الصنف غير فعال';
      end if;
      if r.unit_price is null or r.unit_price < 0
        or r.unit_price::text in ('NaN', 'Infinity', '-Infinity') then
        raise exception 'مفيش سعر صالح لـ % في الفرع ده', r.item_name;
      end if;
    end if;

    select
      coalesce((
        select sum(case when it.sold_by = 'piece' or it.unit = 'قطعة' then 1::numeric else bx.weight end)
        from public.boxes bx
        where bx.item_id = r.item_id and bx.location_id = sh.location_id and bx.status = 'stock'
      ), 0)
      + coalesce((
        select sum(m.qty) from public.stock_moves m
        where m.item_id = r.item_id and m.location_id = sh.location_id and m.box_sn is null
      ), 0)
      into v_available
      from public.items it where it.id = r.item_id;
    if v_available is null or v_available::text in ('NaN', 'Infinity', '-Infinity') then
      raise exception 'رصيد المخزون غير صالح للصنف %', r.item_name;
    end if;
    if v_available < v_qty then
      raise exception 'المخزون غير كافٍ للصنف % (المتاح %)', r.item_name, v_available;
    end if;

    if r.box_sn is not null then
      update public.boxes set status = 'sold'
        where sn = r.box_sn and location_id = sh.location_id and status = 'stock';
      if not found then raise exception 'العلبة #% لم تعد متاحة للبيع', r.box_sn; end if;
      insert into public.stock_moves (item_id, location_id, qty, kind, ref, box_sn)
        values (r.item_id, sh.location_id, -b.weight, 'sale', 'S' || sno, r.box_sn);
    else
      insert into public.stock_moves (item_id, location_id, qty, kind, ref)
        values (r.item_id, sh.location_id, -v_qty, 'sale', 'S' || sno);
    end if;

    insert into public.sale_lines (sale_id, line, item_id, box_sn, qty, unit_price, total)
      values (sid, i, r.item_id, r.box_sn, v_qty, r.unit_price, round(v_qty * r.unit_price, 2));
    v_sub := v_sub + round(v_qty * r.unit_price, 2);
  end loop;

  if p_discount > v_sub then raise exception 'الخصم أكبر من قيمة الفاتورة'; end if;
  v_total := v_sub - p_discount;
  if p_cash + p_card < v_total then raise exception 'المدفوع أقل من الإجمالي (% ج)', v_total; end if;
  if p_card > v_total then raise exception 'الفيزا أكتر من الإجمالي'; end if;
  v_change := p_cash + p_card - v_total;
  if v_change > 9999999999.99 then raise exception 'الباقي أكبر من الحد المالي المسموح'; end if;

  update public.sales
    set subtotal = v_sub, discount = p_discount, total = v_total,
        paid_cash = p_cash, paid_card = p_card, change = v_change,
        discount_by = case when p_discount > 0 then v_user end
    where id = sid;
  return query select sid, sno, v_total, v_change;
end $$;

create or replace function public.pos_close_shift(p_shift bigint, p_counted numeric)
returns numeric
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_user uuid := auth.uid();
  sh public.shifts%rowtype;
  v_expected numeric;
begin
  if v_user is null or not exists (
    select 1 from public.profiles where id = v_user and active
  ) then
    raise exception 'سجّل دخول بحساب فعال';
  end if;
  if p_shift is null or p_shift <= 0 or p_counted is null
    or p_counted < 0 or p_counted > 9999999999.99
    or p_counted::text in ('NaN', 'Infinity', '-Infinity')
    or p_counted <> round(p_counted, 2) then
    raise exception 'مبلغ الإغلاق غير صحيح';
  end if;

  select * into sh
    from public.shifts
    where id = p_shift and status = 'open'
      and (cashier = v_user or public.has_perm('pos.shift'))
    for update;
  if not found then raise exception 'الوردية دي مش مفتوحة أو مش مسموح بإغلاقها'; end if;

  select round(
      sh.opening_cash
      + coalesce((select sum(s.paid_cash - s.change) from public.sales s where s.shift_id = p_shift), 0)
      - coalesce((
        select sum(e.amount) from public.expenses e
        where e.shift_id = p_shift and e.paid_from = 'shift' and e.status <> 'rejected'
      ), 0),
      2
    ) into v_expected;

  update public.shifts
    set status = 'closed', closed_at = now(), counted_cash = p_counted, expected_cash = v_expected
    where id = p_shift and status = 'open';
  if not found then raise exception 'الوردية اتقفلت بالفعل'; end if;
  return p_counted - v_expected;
end $$;

create or replace function public.add_expense(
  p_loc text, p_cat bigint, p_amount numeric, p_from text, p_note text,
  p_photo text, p_day date default null
)
returns table (expense_no bigint, exp_status text)
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  lim numeric := public.perm_limit('acc.post');
  st text := 'ok';
  v_no bigint;
  v_shift bigint;
  v_shift_loc text;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles where id = auth.uid() and active
  ) then raise exception 'سجّل دخول بحساب فعال'; end if;
  if lim = -1 then raise exception 'محتاج صلاحية تسجيل المصروفات'; end if;
  if p_amount is null or p_amount <= 0 or p_amount::text in ('NaN', 'Infinity', '-Infinity') then
    raise exception 'اكتب مبلغاً صحيحاً';
  end if;
  if p_from is null or p_from not in ('cash', 'bank', 'shift') then
    raise exception 'وسيلة الدفع غير صحيحة';
  end if;
  if lim is not null and p_amount > lim then st := 'pending'; end if;
  if p_from = 'shift' then
    select id, location_id into v_shift, v_shift_loc
      from public.shifts where cashier = auth.uid() and status = 'open'
      for update;
    if v_shift is null then raise exception 'مفيش وردية مفتوحة باسمك'; end if;
    if v_shift_loc <> p_loc then raise exception 'مصروف الدرج لازم يكون من فرع الوردية'; end if;
  end if;
  insert into public.expenses (day, location_id, category_id, amount, paid_from, shift_id, note, photo, status, by)
    values (
      coalesce(p_day, (now() at time zone 'Africa/Cairo')::date), p_loc, p_cat, p_amount,
      p_from, v_shift, nullif(trim(p_note), ''), p_photo, st, auth.uid()
    )
    returning no into v_no;
  return query select v_no, st;
end $$;

create or replace function public.decide_expense(p_id bigint, p_approve boolean, p_note text)
returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  e public.expenses%rowtype;
  lim numeric := public.perm_limit('acc.approve');
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles where id = auth.uid() and active
  ) then raise exception 'سجّل دخول بحساب فعال'; end if;
  if p_approve is null then raise exception 'قرار الموافقة غير صحيح'; end if;
  select * into e from public.expenses where id = p_id for update;
  if not found or e.status <> 'pending' then raise exception 'المصروف ده مش مستني موافقة'; end if;
  if lim = -1 then raise exception 'محتاج صلاحية الموافقة على المصروفات'; end if;
  if p_approve and lim is not null and e.amount > lim then
    raise exception 'المبلغ أكبر من حد موافقتك (% ج)', lim;
  end if;
  update public.expenses
    set status = case when p_approve then 'ok' else 'rejected' end,
        decided_by = auth.uid(), decided_at = now(), decision_note = p_note
    where id = p_id;
end $$;

revoke execute on function public.pos_open_shift(text, numeric) from public, anon;
grant execute on function public.pos_open_shift(text, numeric) to authenticated;
revoke execute on function public.pos_sale(bigint, jsonb, numeric, numeric, numeric, uuid) from public, anon;
grant execute on function public.pos_sale(bigint, jsonb, numeric, numeric, numeric, uuid) to authenticated;
revoke execute on function public.pos_close_shift(bigint, numeric) from public, anon;
grant execute on function public.pos_close_shift(bigint, numeric) to authenticated;
revoke execute on function public.perm_limit(text) from public, anon;
grant execute on function public.perm_limit(text) to authenticated;
revoke execute on function public.add_expense(text, bigint, numeric, text, text, text, date) from public, anon;
grant execute on function public.add_expense(text, bigint, numeric, text, text, text, date) to authenticated;
revoke execute on function public.decide_expense(bigint, boolean, text) from public, anon;
grant execute on function public.decide_expense(bigint, boolean, text) to authenticated;
