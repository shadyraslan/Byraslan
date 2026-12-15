-- 0098: طلب يدوي من الفرع — الفرع يختار الأصناف والكمية ويوم العربية.
-- بيتسجّل على نفس جدول طلبات الفروع (branch_requests) فيدخل خطة الإنتاج والتحميل والاعتماد زي الأوتوماتيك.
-- الكمية اليدوية (manual_qty) فوق اللي السيستم بيحسبه، والحساب الأوتوماتيك مابيلغيهاش ولا بيقلّلها.

alter table public.branch_requests add column if not exists manual_qty numeric;
alter table public.branch_requests add column if not exists manual_by uuid references public.profiles(id);
alter table public.branch_requests add column if not exists manual_note text;
alter table public.branch_requests add column if not exists manual_at timestamptz;

insert into public.permissions (id, grp, label) values
  ('replenish.request', 'المخزون', 'طلب يدوي من الفرع (أصناف وكمية ويوم العربية)')
on conflict (id) do nothing;

-- مواعيد العربيات المتاحة للفرع في الأيام الجاية (بعد ميعاد القفل)
create or replace function public.branch_order_slots(p_loc text, p_days int default 21) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare bl branch_lines%rowtype; d int; t text; ts timestamptz; cut int := coalesce((replenish_cfg()->>'cutoff_min')::int, 60);
  today date := (now() at time zone 'Africa/Cairo')::date; out jsonb := '[]'::jsonb;
begin
  if not is_staff() then raise exception 'غير مسموح'; end if;
  select * into bl from branch_lines where loc = p_loc and active;
  if not found or coalesce(array_length(bl.departs, 1), 0) = 0 then return out; end if;
  for d in 0..least(greatest(p_days, 1), 60) loop
    foreach t in array bl.departs loop
      ts := ((today + d) + t::time) at time zone 'Africa/Cairo';
      if ts - make_interval(mins => cut) > now() then out := out || jsonb_build_array(ts); end if;
    end loop;
  end loop;
  return (select coalesce(jsonb_agg(x order by x), '[]'::jsonb) from jsonb_array_elements(out) x);
end $$;

-- تسجيل طلب يدوي: p_lines = [{item_id, qty}]
create or replace function public.branch_order_add(p_loc text, p_trip_at timestamptz, p_lines jsonb, p_note text) returns int
language plpgsql security definer set search_path = public as $$
declare l jsonb; it items%rowtype; q numeric; ex branch_requests%rowtype; n int := 0;
  appr text := coalesce(replenish_cfg()->>'approve', 'none');
begin
  if not (has_perm('replenish.request') or has_perm('replenish.manage')) then raise exception 'تحتاج صلاحية «طلب يدوي من الفرع»'; end if;
  if not loc_ok(p_loc) then raise exception 'هذا الفرع ليس من صلاحيتك'; end if;
  if not exists (select 1 from jsonb_array_elements(branch_order_slots(p_loc, 60)) s where (s #>> '{}')::timestamptz = p_trip_at) then
    raise exception 'اختر موعد عربية صحيحاً (ولم يُغلق بعد)';
  end if;
  if coalesce(length(trim(p_note)), 0) < 3 then raise exception 'اكتب سبب الطلب (مثلاً: عزومة، عرض، طلبية عميل)'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'أضف صنفاً واحداً على الأقل'; end if;
  for l in select * from jsonb_array_elements(p_lines) loop
    select * into it from items where id = (l->>'item_id')::bigint;
    if not found or not it.active or it.kind <> 'product' then raise exception 'الطلب اليدوي لمنتجات المصنع فقط'; end if;
    q := (l->>'qty')::numeric;
    if q is null or q <= 0 then raise exception 'اكتب كمية صحيحة لـ «%»', it.name; end if;
    select * into ex from branch_requests where loc = p_loc and item_id = it.id and trip_at = p_trip_at and status <> 'cancelled' for update;
    if found then
      if ex.status not in ('open', 'approved') then raise exception 'عربية هذا الموعد أُغلقت لـ «%»', it.name; end if;
      update branch_requests set qty = qty + q, manual_qty = coalesce(manual_qty, 0) + q, manual_by = auth.uid(), manual_at = now(),
        manual_note = trim(both ' · ' from coalesce(manual_note, '') || ' · ' || trim(p_note)), updated_at = now(),
        status = case when status = 'approved' and appr <> 'none' then 'open' else status end,
        approved_by = case when status = 'approved' and appr <> 'none' then null else approved_by end
        where id = ex.id;
    else
      insert into branch_requests (loc, item_id, trip_at, qty, auto_qty, manual_qty, manual_by, manual_note, manual_at)
        values (p_loc, it.id, p_trip_at, q, null, q, auth.uid(), trim(p_note), now());
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- إلغاء الجزء اليدوي من طلب (والأوتوماتيك يفضل زي ما هو)
create or replace function public.branch_order_cancel(p_id bigint, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare r branch_requests%rowtype;
begin
  select * into r from branch_requests where id = p_id for update;
  if not found or r.manual_qty is null then raise exception 'هذا ليس طلباً يدوياً'; end if;
  if not (has_perm('replenish.request') or has_perm('replenish.manage')) or not loc_ok(r.loc) then raise exception 'غير مسموح'; end if;
  if r.status not in ('open', 'approved') then raise exception 'عربية هذا الطلب أُغلقت'; end if;
  if coalesce(length(trim(p_note)), 0) < 3 then raise exception 'اكتب سبب الإلغاء'; end if;
  if r.qty - r.manual_qty > 0.0009 then
    update branch_requests set qty = qty - manual_qty, manual_qty = null, note = trim(p_note), updated_at = now() where id = p_id;
  else
    update branch_requests set status = 'cancelled', note = trim(p_note), edited_by = auth.uid(), updated_at = now() where id = p_id;
  end if;
end $$;

revoke execute on function public.branch_order_slots(text, int) from anon;
revoke execute on function public.branch_order_add(text, timestamptz, jsonb, text) from anon;
revoke execute on function public.branch_order_cancel(bigint, text) from anon;

-- الحساب الأوتوماتيك: الكمية = اليدوي + اللي السيستم محتاجه، ومايلغيش طلب فيه يدوي
do $$
declare src text := pg_get_functiondef('public.replenish_tick'::regproc); dst text;
begin
  dst := replace(src,
    $a$      if q <= 0 and ex.status = 'open' then$a$,
    $a$      if ex.manual_qty is not null then
        if abs(ex.manual_qty + greatest(q, 0) - ex.qty) > 0.009 then
          update branch_requests set qty = ex.manual_qty + greatest(q, 0), auto_qty = greatest(q, 0), calc = r, updated_at = now() where id = ex.id;
        else update branch_requests set calc = r where id = ex.id; end if;
      elsif q <= 0 and ex.status = 'open' then$a$);
  if dst = src then raise exception 'replenish_tick: patch did not apply'; end if;
  execute dst;
end $$;

-- الطلب اليدوي بتاع عربية بدري مايتحسبش «بضاعة جاية» للبيع العادي (هو لغرض معيّن)
do $$
declare src text := pg_get_functiondef('public.replenish_calc_inner'::regproc); dst text;
begin
  dst := replace(src, $a$coalesce((select sum(r.qty) from branch_requests r$a$, $a$coalesce((select sum(r.qty - coalesce(r.manual_qty, 0)) from branch_requests r$a$);
  if dst = src then raise exception 'replenish_calc_inner: patch did not apply'; end if;
  execute dst;
end $$;

-- خطة الإنتاج: طلبات الفروع اللي جاية بعد أيام كتير مابتدخلش الخطة غير قبل ميعادها بنفس أيام الجملة
do $$
declare src text := pg_get_functiondef('public.prod_plan'::regproc); dst text;
begin
  dst := replace(src, $a$where r.status in ('open', 'approved', 'locked')$a$,
    $a$where r.status in ('open', 'approved', 'locked') and r.trip_at < ((current_date + pd + 1)::timestamp at time zone 'Africa/Cairo')$a$);
  if dst = src then raise exception 'prod_plan: patch did not apply'; end if;
  execute dst;
end $$;
