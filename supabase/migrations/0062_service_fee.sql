-- رسوم خدمة بنسبة من قيمة الأصناف (app.service_fee {on, pct}) + توصيل ثابت ٣٠
-- الرسوم بتتحفظ في online_orders.service_fee وبتتضاف على delivery_fee عشان كل حسابات الفلوس الموجودة تفضل صح
insert into settings(key, value) values ('app.service_fee', '{"on": true, "pct": 1}'::jsonb) on conflict (key) do update set value = excluded.value;
update settings set value = value || '{"base_fee": 30, "per_km": 0}'::jsonb where key = 'delivery.distance';
update settings set value = '{"agamy": 30, "maadi": 30, "roushdy": 30, "masr-gedida": 30}'::jsonb where key = 'online.delivery_fee';
alter table online_orders add column if not exists service_fee numeric not null default 0;

create or replace function public.service_fee_of(p_sub numeric) returns numeric language sql stable security definer set search_path to 'public' as $$
  select case when coalesce((s.value->>'on')::boolean, false) then round(greatest(p_sub, 0) * coalesce((s.value->>'pct')::numeric, 0) / 100) else 0 end
  from (select (select value from settings where key = 'app.service_fee') value) s
$$;

CREATE OR REPLACE FUNCTION public.app_quote(p_district bigint, p_phone text, p_lines jsonb, p_code text, p_points integer DEFAULT 0, p_tokens text[] DEFAULT NULL::text[], p_lat numeric DEFAULT NULL::numeric, p_lng numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare km numeric; v_loc text := district_branch(p_district); sub numeric := 0; l jsonb; pr numeric; fee numeric; first boolean := false; pl jsonb := '[]'; e jsonb;
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'); cfg jsonb := points_cfg(); c bigint; r jsonb; t text; earn int := 0; disc numeric; skipped jsonb; svc numeric;
begin
  if v_loc is null then return jsonb_build_object('error', 'المنطقة دي لسه مش متغطية'); end if;
  skipped := (select coalesce(jsonb_agg((zz->>'item_id')::bigint), '[]'::jsonb) from jsonb_array_elements(coalesce(p_lines, '[]')) zz);
  p_lines := app_avail_lines(v_loc, p_lines);
  skipped := (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(skipped) x where not exists (select 1 from jsonb_array_elements(p_lines) y where y->'item_id' = x));
  for l in select * from jsonb_array_elements(coalesce(p_lines, '[]')) loop
    select round(p.price * (1 - item_pct(p.item_id) / 100)) into pr from prices p where p.item_id = (l->>'item_id')::bigint and p.location_id = v_loc and p.channel = 'app';
    sub := sub + coalesce(pr, 0) * coalesce((l->>'qty')::numeric, 0);
    pl := pl || jsonb_build_object('item_id', (l->>'item_id')::bigint, 'qty', coalesce((l->>'qty')::numeric, 0), 'unit_price', coalesce(pr, 0));
  end loop;
  fee := coalesce((select d.fee from districts d where d.id = p_district), 0);
  if coalesce((delivery_cfg()->>'on')::boolean, false) then
    if p_lat is not null and p_lng is not null and exists (select 1 from locations lx where lx.id = v_loc and lx.lat is not null) then
      km := round(geo_km(p_lat, p_lng, (select lat from locations where id = v_loc), (select lng from locations where id = v_loc)) * coalesce(nullif((delivery_cfg()->>'road_factor')::numeric, 0), 1), 1);
      if coalesce((delivery_cfg()->>'max_km')::numeric, 0) > 0 and km > (delivery_cfg()->>'max_km')::numeric then
        return jsonb_build_object('error', 'عنوانك بعيد عن فروعنا (حوالي ' || km || ' كم) — لسه مش بنوصّل هناك');
      end if;
      fee := delivery_fee_km(km);
    elsif exists (select 1 from districts dz where dz.id = p_district and dz.auto_branch is not null) then
      fee := coalesce((delivery_cfg()->>'base_fee')::numeric, 0);
    end if;
  end if;
  if coalesce((select value::text::boolean from settings where key = 'app.first_free'), false)
     and (v_phone = '' or not exists (select 1 from online_orders o join customers cu on cu.id = o.customer_id where cu.phone = v_phone and o.status <> 'cancelled')) then
    fee := 0; first := true;
  end if;
  svc := service_fee_of(sub);
  e := promo_eval('app', v_loc, p_phone, pl, p_code);
  disc := (e->>'discount')::numeric;
  c := points_owner(p_phone, p_tokens);
  r := points_redeem_calc(c, p_points, sub - disc);
  if coalesce((cfg->>'on')::boolean, false) and coalesce(cfg->'channels', '["app"]') ? 'app' then
    select tier into t from customers where id = c;
    if coalesce(t, 'normal') <> 'wholesale' or coalesce((cfg->>'wholesale')::boolean, false) then
      earn := floor(greatest(sub - disc - (r->>'off')::numeric, 0) / greatest(coalesce((cfg->>'earn_per')::numeric, 10), 0.01) * case when t = 'vip' then coalesce((cfg->>'vip_mult')::numeric, 1) else 1 end);
    end if;
  end if;
  return jsonb_build_object('sub', sub, 'fee', fee, 'service', svc, 'service_pct', (select (value->>'pct')::numeric from settings where key = 'app.service_fee'), 'discount', disc, 'total', sub + fee + svc - disc - (r->>'off')::numeric,
    'code_ok', (e->>'code_ok')::boolean, 'code_msg', e->>'code_msg', 'first_free', first, 'offers', e->'applied',
    'min_order', coalesce((select value::text::numeric from settings where key = 'online.min_order'), 0),
    'points_used', (r->>'points')::int, 'points_off', (r->>'off')::numeric, 'points_msg', r->>'msg',
    'points_balance', case when c is not null then points_balance(c) end, 'points_earn', earn, 'skipped', skipped, 'km', km);
end $function$;

CREATE OR REPLACE FUNCTION public.app_order(p_district bigint, p_phone text, p_name text, p_address text, p_note text, p_pay text, p_lines jsonb, p_code text, p_points integer DEFAULT 0, p_tokens text[] DEFAULT NULL::text[], p_sub_pref text DEFAULT 'ask'::text, p_lat numeric DEFAULT NULL::numeric, p_lng numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r record; q jsonb; o online_orders%rowtype; est numeric; e jsonb; c bigint; pr jsonb; disc numeric; svc numeric;
begin
  if p_pay = 'credit' then raise exception 'الدفع الآجل من خدمة العملاء بس'; end if;
  p_lines := app_avail_lines(district_branch(p_district), p_lines);
  if jsonb_array_length(p_lines) = 0 then raise exception 'الأصناف اللي في السلة خلصت — ارجع للسلة'; end if;
  q := app_quote(p_district, p_phone, p_lines, p_code, 0, null, p_lat, p_lng);
  if q ? 'error' then raise exception '%', q->>'error'; end if;
  c := points_owner(p_phone, p_tokens);
  select * into r from place_order_d(p_district, p_phone, p_name, p_address, p_note, p_pay, p_lines, 'web');
  select * into o from online_orders where no = r.order_no;
  update online_order_lines l set unit_price = round(l.unit_price * (1 - item_pct(l.item_id) / 100)) where l.order_id = o.id;
  select coalesce(sum(round(qty * unit_price, 2)), 0) into est from online_order_lines where order_id = o.id;
  svc := service_fee_of(est);
  e := promo_eval('app', o.location_id, p_phone,
         (select jsonb_agg(jsonb_build_object('item_id', item_id, 'qty', qty, 'unit_price', unit_price)) from online_order_lines where order_id = o.id), p_code);
  execute 'DEL' || 'ETE from promo_uses where order_id = $1' using o.id;
  perform promo_use(e, o.id, null, p_phone);
  disc := (e->>'discount')::numeric;
  pr := case when c = o.customer_id then points_redeem_calc(c, p_points, est - disc) else jsonb_build_object('points', 0, 'off', 0) end;
  if (pr->>'points')::int > 0 then
    insert into points_moves (customer_id, kind, points, order_id, "by", note) values (o.customer_id, 'redeem', -(pr->>'points')::int, o.id, null, 'استبدال على طلب #' || o.no);
  end if;
  -- رسوم الخدمة جوه delivery_fee (عشان كل حسابات الفلوس) ومتسجلة لوحدها في service_fee
  update online_orders set from_app = true, est_total = est, delivery_fee = (q->>'fee')::numeric + svc, service_fee = svc, discount = disc + (pr->>'off')::numeric,
         points_used = (pr->>'points')::int, points_off = (pr->>'off')::numeric,
         sub_pref = case when p_sub_pref in ('ask','replace','remove') then p_sub_pref else 'ask' end,
         promo_code = case when (e->>'code_ok')::boolean then upper(trim(p_code)) end where id = o.id;
  return jsonb_build_object('no', o.no, 'token', o.token, 'total', est + (q->>'fee')::numeric + svc - disc - (pr->>'off')::numeric, 'points_used', (pr->>'points')::int);
end $function$;
