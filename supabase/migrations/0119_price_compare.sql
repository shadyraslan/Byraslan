-- 0119 (شادي ٢٠ ديسمبر): «مقارنة الأسعار» — أسعار المنافسين في السوق جنب أسعارنا على التطبيق.
-- ملف ياسمين اليومي (الصنف، الباركود، الوحدة، وعمود لكل ماركت) بيترفع من الصفحة؛ الأصناف بتتطابق مع أصنافنا بالباركود.
-- أعمدة الملف «الاجمالي» و«سعر التكلفه» و«الرصيد» بتتجاهل. كل رفع بيتسجّل بتاريخه (تاريخ الأسعار محفوظ).

insert into permissions (id, grp, label) values
  ('prices.compare', 'الأسعار', 'مقارنة الأسعار: رفع أسعار المنافسين ومشاهدتها')
on conflict (id) do nothing;

create table if not exists public.market_stores (
  name text primary key,
  sort int not null default 0,
  active boolean not null default true
);

create table if not exists public.market_products (
  barcode text primary key,
  name text not null,
  unit text,
  item_id bigint references public.items(id),
  first_day date not null default (now() at time zone 'Africa/Cairo')::date,
  last_day date not null default (now() at time zone 'Africa/Cairo')::date
);
create index if not exists market_products_item on public.market_products(item_id);

create table if not exists public.market_prices (
  barcode text not null references public.market_products(barcode),
  store text not null references public.market_stores(name),
  day date not null,
  price numeric not null check (price > 0),
  "by" uuid,
  at timestamptz not null default now(),
  primary key (barcode, store, day)
);

alter table public.market_stores enable row level security;
alter table public.market_products enable row level security;
alter table public.market_prices enable row level security;
create policy market_stores_read on public.market_stores for select to authenticated using (has_perm('prices.compare') or has_perm('prices.edit'));
create policy market_products_read on public.market_products for select to authenticated using (has_perm('prices.compare') or has_perm('prices.edit'));
create policy market_prices_read on public.market_prices for select to authenticated using (has_perm('prices.compare') or has_perm('prices.edit'));

-- اسم الماركت زي ما مكتوب في الملف ← اسم واحد ثابت
create or replace function public.market_store_name(p text)
returns text language sql immutable as $$
  select case regexp_replace(trim(coalesce(p, '')), '\s+', ' ', 'g')
    when 'بيمBim' then 'بيم' when 'بيم Bim' then 'بيم' when 'Bim' then 'بيم'
    when 'بيت الجمله' then 'بيت الجملة'
    else regexp_replace(trim(coalesce(p, '')), '\s+', ' ', 'g') end
$$;

-- الباركود ← صنفنا
create or replace function public.market_match(p_barcode text)
returns bigint language sql stable security definer set search_path = public as $$
  select coalesce(
    (select b.item_id from item_barcodes b join items i on i.id = b.item_id where b.code = p_barcode and i.deleted_at is null order by i.provisional nulls first, i.id limit 1),
    (select i.id from items i where i.code = p_barcode and i.deleted_at is null order by i.provisional nulls first, i.id limit 1))
$$;

-- رفع: p_rows = [{barcode, name, unit, prices: {"كارفور": 65.5, ...}}]، p_stores = ترتيب الماركتات في الملف
create or replace function public.market_import(p_rows jsonb, p_stores text[], p_day date default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d date := coalesce(p_day, (now() at time zone 'Africa/Cairo')::date); r jsonb; bc text; s text; k text; v text; n_rows int := 0; n_prices int := 0; n_new int := 0; i int := 0; x numeric;
begin
  if not (has_perm('prices.compare') or has_perm('prices.edit')) then raise exception 'محتاج صلاحية مقارنة الأسعار'; end if;
  foreach s in array coalesce(p_stores, '{}') loop
    i := i + 1;
    if market_store_name(s) <> '' then
      insert into market_stores (name, sort) values (market_store_name(s), i) on conflict (name) do update set sort = excluded.sort, active = true;
    end if;
  end loop;
  for r in select * from jsonb_array_elements(coalesce(p_rows, '[]')) loop
    bc := regexp_replace(coalesce(r->>'barcode', ''), '\s', '', 'g');
    if bc = '' or coalesce(trim(r->>'name'), '') = '' then continue; end if;
    n_rows := n_rows + 1;
    insert into market_products (barcode, name, unit, item_id, first_day, last_day)
    values (bc, trim(r->>'name'), nullif(trim(r->>'unit'), ''), market_match(bc), d, d)
    on conflict (barcode) do update set name = excluded.name, unit = coalesce(excluded.unit, market_products.unit),
      item_id = coalesce(market_products.item_id, excluded.item_id), last_day = greatest(market_products.last_day, excluded.last_day)
    returning (xmax = 0)::int + n_new into n_new;
    for k, v in select * from jsonb_each_text(coalesce(r->'prices', '{}')) loop
      begin x := nullif(trim(v), '')::numeric; exception when others then x := null; end;
      if x is null or x <= 0 or market_store_name(k) = '' then continue; end if;
      insert into market_stores (name, sort) values (market_store_name(k), 99) on conflict (name) do nothing;
      insert into market_prices (barcode, store, day, price, "by") values (bc, market_store_name(k), d, x, auth.uid())
      on conflict (barcode, store, day) do update set price = excluded.price, "by" = excluded."by", at = now();
      n_prices := n_prices + 1;
    end loop;
  end loop;
  return jsonb_build_object('rows', n_rows, 'new', n_new, 'prices', n_prices, 'day', d,
    'matched', (select count(*) from market_products where item_id is not null), 'total', (select count(*) from market_products));
end $$;
revoke all on function public.market_import(jsonb, text[], date) from public, anon;
grant execute on function public.market_import(jsonb, text[], date) to authenticated;

-- الجدول: كل صنف + سعرنا على التطبيق + آخر سعر لكل ماركت (لحد يوم p_day)
create or replace function public.market_compare(p_q text default null, p_only text default null, p_day date default null, p_offset int default 0, p_limit int default 200)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d date := coalesce(p_day, (now() at time zone 'Africa/Cairo')::date); q text := nullif(trim(coalesce(p_q, '')), '');
begin
  if not (has_perm('prices.compare') or has_perm('prices.edit')) then raise exception 'محتاج صلاحية مقارنة الأسعار'; end if;
  return (
    with base as (
      select m.barcode, m.name, m.unit, m.item_id, i.name item_name,
        (select min(p.price) from prices p where p.item_id = m.item_id and p.channel = 'app') app_min,
        (select max(p.price) from prices p where p.item_id = m.item_id and p.channel = 'app') app_max,
        (select jsonb_object_agg(z.store, jsonb_build_object('p', z.price, 'd', z.day)) from (
           select distinct on (mp.store) mp.store, mp.price, mp.day from market_prices mp
            where mp.barcode = m.barcode and mp.day <= d order by mp.store, mp.day desc) z) mk
      from market_products m left join items i on i.id = m.item_id
      where (q is null or m.name ilike '%' || q || '%' or m.barcode = q or i.name ilike '%' || q || '%')
        and (p_only is null or (p_only = 'ours' and m.item_id is not null) or (p_only = 'missing' and m.item_id is null))
    )
    select jsonb_build_object(
      'day', d,
      'stores', (select coalesce(jsonb_agg(name order by sort, name), '[]') from market_stores where active),
      'days', (select coalesce(jsonb_agg(day order by day desc), '[]') from (select distinct day from market_prices order by day desc limit 30) z),
      'total', (select count(*) from base),
      'ours', (select count(*) from base where item_id is not null),
      'rows', coalesce((select jsonb_agg(to_jsonb(b) order by b.name) from (select * from base order by name offset greatest(p_offset, 0) limit least(greatest(p_limit, 1), 1000)) b), '[]')));
end $$;
revoke all on function public.market_compare(text, text, date, int, int) from public, anon;
grant execute on function public.market_compare(text, text, date, int, int) to authenticated;

-- أسعار المنافسين القديمة (ملف ٣ ديسمبر، كانت على الأصناف) تدخل في نفس التاريخ
insert into market_stores (name, sort)
  select distinct market_store_name(store), 99 from competitor_prices where market_store_name(store) <> ''
on conflict (name) do nothing;
insert into market_products (barcode, name, unit, item_id, first_day, last_day)
  select distinct on (b.code) b.code, i.name, i.unit, i.id, min(c.at) over (partition by b.code), max(c.at) over (partition by b.code)
  from competitor_prices c join items i on i.id = c.item_id join item_barcodes b on b.item_id = c.item_id
  order by b.code, i.provisional nulls first
on conflict (barcode) do nothing;
insert into market_prices (barcode, store, day, price)
  select distinct on (b.code, market_store_name(c.store), c.at) b.code, market_store_name(c.store), c.at, c.price
  from competitor_prices c join item_barcodes b on b.item_id = c.item_id
  where c.price > 0 and exists (select 1 from market_products m where m.barcode = b.code)
  order by b.code, market_store_name(c.store), c.at
on conflict do nothing;
