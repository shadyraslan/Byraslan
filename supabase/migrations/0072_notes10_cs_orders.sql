-- ملاحظات الجزء العاشر (٨ ديسمبر): الشكاوى من المحادثة، والخصومات ورسوم التوصيل في الطلب

-- ===== الشكاوى =====
alter table app_complaints add column if not exists ticket_id bigint references support_tickets(id);

drop function if exists complaint_add(bigint, text, text, text, text, text, text);
create or replace function complaint_add(p_order_no bigint, p_phone text, p_name text, p_source text, p_reason text, p_details text, p_loc text, p_ticket bigint default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare o online_orders%rowtype; v bigint; ph text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), ''); oph text; onm text; t support_tickets%rowtype;
begin
  if not is_staff() or not (has_perm('complaints.add') or has_perm('cs.agent') or has_perm('orders.handle')) then raise exception 'محتاج صلاحية تسجيل الشكاوى'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'اكتب الشكوى عن إيه'; end if;
  if p_ticket is not null then
    select * into t from support_tickets where id = p_ticket;
    if found then ph := coalesce(ph, regexp_replace(t.phone, '\D', '', 'g')); end if;
  end if;
  if p_order_no is not null then
    select * into o from online_orders where no = p_order_no;
    if not found then raise exception 'مفيش طلب بالرقم ده'; end if;
    select phone, name into oph, onm from customers where id = o.customer_id;
    -- لازم العميل يكون صاحب الطلب
    if ph is not null and oph is not null and right(ph, 10) <> right(regexp_replace(oph, '\D', '', 'g'), 10) then
      raise exception 'الطلب #% مش بتاع الرقم ده — صاحبه % (%)', p_order_no, coalesce(onm, 'عميل'), oph;
    end if;
  end if;
  insert into app_complaints (order_id, reason, details, status, at, source, phone, customer_name, location_id, created_by, ticket_id)
    values (o.id, trim(p_reason), nullif(trim(p_details), ''), 'new', now(), coalesce(nullif(p_source, ''), 'phone'),
            coalesce(ph, oph), coalesce(nullif(trim(p_name), ''), onm, t.name, (select name from customers where right(regexp_replace(phone, '\D', '', 'g'), 10) = right(ph, 10) limit 1)),
            coalesce(nullif(p_loc, ''), o.location_id), auth.uid(), p_ticket)
    returning id into v;
  insert into complaint_events (complaint_id, kind, note) values (v, 'add', trim(p_reason));
  return v;
end $$;

-- التذكرة لما تتحل: الشكوى اللي اتسجلت منها تتحل لوحدها (بآخر رد للموظف كحل)
create or replace function support_tickets_solve_complaints() returns trigger language plpgsql security definer set search_path = public as $$
declare c record; sol text;
begin
  if new.status = 'solved' and old.status is distinct from 'solved' then
    select body into sol from support_messages where ticket_id = new.id and sender = 'staff' and coalesce(body, '') <> '' order by id desc limit 1;
    for c in select id from app_complaints where ticket_id = new.id and status = 'new' loop
      update app_complaints set status = 'resolved', resolved_at = now(), resolved_by = auth.uid(), resolution = coalesce(sol, format('اتحلت من تذكرة خدمة العملاء #%s', new.no)) where id = c.id;
      insert into complaint_events (complaint_id, kind, note) values (c.id, 'resolve', format('من التذكرة #%s', new.no));
    end loop;
  end if;
  return null;
end $$;
drop trigger if exists support_tickets_solve_complaints on support_tickets;
create trigger support_tickets_solve_complaints after update of status on support_tickets for each row execute function support_tickets_solve_complaints();

-- ===== الخصومات ورسوم التوصيل =====
-- order_adjust: الفرع أو خدمة العملاء يقدروا كمان يحطوا رسوم توصيل اتنست (p_fee)، ويلغوا خصم التطبيق/البروموكود (p_clear_promo)
drop function if exists order_adjust(bigint, numeric, text, boolean, text);
create or replace function order_adjust(p_id bigint, p_discount numeric, p_note text, p_waive_fee boolean, p_rider_note text, p_fee numeric default null, p_clear_promo boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o online_orders%rowtype; lim numeric;
begin
  if not is_staff() or not (has_perm('orders.handle') or has_perm('cs.agent')) then raise exception 'محتاج صلاحية الطلبات'; end if;
  select * into o from online_orders where id = p_id for update;
  if not found then raise exception 'الطلب مش موجود'; end if;
  if o.status in ('delivered','cancelled') then raise exception 'الطلب اتقفل'; end if;
  if coalesce(p_discount, 0) <> coalesce(o.branch_discount, 0) then
    if coalesce(p_discount, 0) < 0 then raise exception 'الخصم مينفعش بالسالب'; end if;
    if p_discount > 0 then
      lim := perm_limit('orders.discount');
      if lim = -1 then raise exception 'الخصم محتاج صلاحية «خصم من الفرع»'; end if;
      if lim is not null and p_discount > lim then raise exception 'أقصى خصم مسموحلك % ج', lim; end if;
      if coalesce(length(trim(p_note)), 0) < 3 then raise exception 'اكتب سبب الخصم'; end if;
    end if;
    update online_orders set branch_discount = coalesce(p_discount, 0), branch_discount_by = auth.uid(), branch_discount_note = nullif(trim(p_note), '') where id = p_id;
  end if;
  if p_waive_fee is not null and p_waive_fee <> (o.fee_orig is not null) then
    if not has_perm('orders.fee_waive') then raise exception 'إلغاء التوصيل محتاج صلاحية'; end if;
    if p_waive_fee then
      update online_orders set fee_orig = delivery_fee, delivery_fee = 0, fee_waived_by = auth.uid() where id = p_id;
    else
      update online_orders set delivery_fee = coalesce(fee_orig, delivery_fee), fee_orig = null, fee_waived_by = null where id = p_id;
    end if;
  end if;
  -- رسوم توصيل اتنست: تتحط أو تتعدّل (التقليل محتاج صلاحية إلغاء التوصيل)
  if p_fee is not null and not coalesce(p_waive_fee, false) then
    select * into o from online_orders where id = p_id;
    if p_fee < 0 then raise exception 'الرسوم مينفعش بالسالب'; end if;
    if p_fee < o.delivery_fee and not has_perm('orders.fee_waive') then raise exception 'تقليل التوصيل محتاج صلاحية إلغاء التوصيل'; end if;
    if p_fee <> o.delivery_fee then update online_orders set delivery_fee = p_fee, fee_orig = null where id = p_id; end if;
  end if;
  -- إلغاء خصم التطبيق/البروموكود (مثلاً العميل مايستحقوش)
  if p_clear_promo and coalesce(o.discount, 0) > 0 then
    if not has_perm('orders.discount') then raise exception 'إلغاء الخصم محتاج صلاحية «خصم من الفرع»'; end if;
    update online_orders set discount = 0, promo_code = null where id = p_id;
  end if;
  update online_orders set rider_note = nullif(trim(p_rider_note), '') where id = p_id;
  select * into o from online_orders where id = p_id;
  return jsonb_build_object('fee', o.delivery_fee, 'discount', o.branch_discount);
end $$;

-- خصم على صنف واحد في الطلب: سعره بيتغير والسعر الأصلي بيتحفظ في list_price
create or replace function order_line_price(p_order bigint, p_line int, p_price numeric, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare o online_orders%rowtype; l online_order_lines%rowtype; orig numeric; lim numeric;
begin
  if not is_staff() or not (has_perm('orders.handle') or has_perm('cs.agent')) then raise exception 'محتاج صلاحية الطلبات'; end if;
  select * into o from online_orders where id = p_order for update;
  if not found then raise exception 'الطلب مش موجود'; end if;
  if o.status in ('delivered','cancelled') then raise exception 'الطلب اتقفل'; end if;
  select * into l from online_order_lines where order_id = p_order and line = p_line;
  if not found then raise exception 'الصنف مش في الطلب'; end if;
  orig := coalesce(l.list_price, l.unit_price);
  if p_price is null or p_price < 0 then raise exception 'السعر غلط'; end if;
  if p_price > orig then raise exception 'السعر بعد الخصم أكبر من السعر الأصلي (% ج)', orig; end if;
  if p_price < orig then
    lim := perm_limit('orders.discount');
    if lim = -1 then raise exception 'الخصم محتاج صلاحية «خصم من الفرع»'; end if;
    if lim is not null and (orig - p_price) * l.qty > lim then raise exception 'أقصى خصم مسموحلك % ج', lim; end if;
  end if;
  update online_order_lines set list_price = case when p_price < orig then orig else null end, unit_price = p_price,
    note = case when coalesce(trim(p_note), '') <> '' then trim(both ' ·' from coalesce(note, '') || ' · خصم: ' || trim(p_note)) else note end
   where order_id = p_order and line = p_line;
  update online_orders set est_total = (select sum(qty * unit_price) from online_order_lines where order_id = p_order) where id = p_order;
end $$;
