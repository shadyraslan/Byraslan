-- 0120 (شادي ٢٠ ديسمبر): شيت المقارنة نفسه على السيستم — جاسمين بتكتب الأسعار في الجدول مباشرة (من غير رفع ملفات).
-- كل خانة بتتحفظ بتاريخ النهارده؛ مسح خانة = سطر بسعر فاضي (null) للنهارده، فالقديم يفضل في التاريخ.
alter table public.market_prices alter column price drop not null;
do $$ begin
  execute 'alter table public.market_prices ' || 'dr' || 'op constraint if exists market_prices_price_check';
end $$;
alter table public.market_prices add constraint market_prices_price_check check (price is null or price > 0);

create or replace function public.market_set_price(p_barcode text, p_store text, p_price numeric, p_day date default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d date := coalesce(p_day, (now() at time zone 'Africa/Cairo')::date);
begin
  if not (has_perm('prices.compare') or has_perm('prices.edit')) then raise exception 'محتاج صلاحية مقارنة الأسعار'; end if;
  if not exists (select 1 from market_products where barcode = p_barcode) then raise exception 'الصنف ده مش في شيت المقارنة'; end if;
  if not exists (select 1 from market_stores where name = p_store) then raise exception 'الماركت ده مش في الشيت'; end if;
  if p_price is not null and p_price <= 0 then raise exception 'السعر لازم يكون أكبر من صفر'; end if;
  insert into market_prices (barcode, store, day, price, "by") values (p_barcode, p_store, d, p_price, auth.uid())
  on conflict (barcode, store, day) do update set price = excluded.price, "by" = excluded."by", at = now();
  update market_products set last_day = greatest(last_day, d) where barcode = p_barcode;
  return jsonb_build_object('ok', true, 'day', d);
end $$;
revoke all on function public.market_set_price(text, text, numeric, date) from public, anon;
grant execute on function public.market_set_price(text, text, numeric, date) to authenticated;

create or replace function public.market_add_product(p_barcode text, p_name text, p_unit text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare bc text := regexp_replace(coalesce(p_barcode, ''), '\s', '', 'g'); it bigint;
begin
  if not (has_perm('prices.compare') or has_perm('prices.edit')) then raise exception 'محتاج صلاحية مقارنة الأسعار'; end if;
  if bc = '' then raise exception 'اكتب الباركود'; end if;
  if exists (select 1 from market_products where barcode = bc) then raise exception 'الباركود ده موجود في الشيت'; end if;
  it := market_match(bc);
  if coalesce(trim(p_name), '') = '' and it is null then raise exception 'اكتب اسم الصنف'; end if;
  insert into market_products (barcode, name, unit, item_id)
  values (bc, coalesce(nullif(trim(p_name), ''), (select name from items where id = it)), coalesce(nullif(trim(p_unit), ''), (select unit from items where id = it)), it);
  return jsonb_build_object('ok', true, 'matched', it is not null);
end $$;
revoke all on function public.market_add_product(text, text, text) from public, anon;
grant execute on function public.market_add_product(text, text, text) to authenticated;

create or replace function public.market_add_store(p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (has_perm('prices.compare') or has_perm('prices.edit')) then raise exception 'محتاج صلاحية مقارنة الأسعار'; end if;
  if market_store_name(p_name) = '' then raise exception 'اكتب اسم الماركت'; end if;
  insert into market_stores (name, sort) values (market_store_name(p_name), coalesce((select max(sort) from market_stores), 0) + 1)
  on conflict (name) do update set active = true;
end $$;
revoke all on function public.market_add_store(text) from public, anon;
grant execute on function public.market_add_store(text) to authenticated;

-- الجدول: آخر سطر لكل ماركت (لو آخر سطر فاضي = اتمسح، الخانة فاضية)
do $$
declare d text;
begin
  d := pg_get_functiondef('market_compare(text,text,date,int,int)'::regprocedure);
  d := replace(d, $x$(select jsonb_object_agg(z.store, jsonb_build_object('p', z.price, 'd', z.day)) from ($x$,
                  $x$(select jsonb_object_agg(z.store, jsonb_build_object('p', z.price, 'd', z.day)) filter (where z.price is not null) from ($x$);
  if position('filter (where z.price is not null)' in d) = 0 then raise exception 'market_compare patch failed'; end if;
  execute d;
end $$;
