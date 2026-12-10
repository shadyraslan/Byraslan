-- ============ 0083 الوصفات من إكسل + السحب من المخزن الصح (شادي ١٠ ديسمبر: «بالترتيب» — البند التاني) ============
-- شادي: مفيش أودو — كل منتجات روستوز وخاماتها ووصفاتها بتتدخل هنا. recipes_import بياخد سطور (المنتج، الخامة، الكمية لكل ١ وحدة منتج)
-- ويعمل المنتج لو مش موجود (روستوز)، والخامة لو مش موجودة (خامة / تغليف، ومخزنها بيتحدد لوحده من الاسم)، ويستبدل وصفة كل منتج في الملف.
-- أمر الإنتاج لما يخلص بيسحب كل خامة من مخزنها (مخزن الفراخ، التوابل، المستهلكات…) بدل «المصنع».

do $$
declare d text; n text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'prod_cost';
  n := replace(d, 'values (r.item_id, ''factory'', -r.q, ''consume''', 'values (r.item_id, recv_loc(r.item_id, ''factory''), -r.q, ''consume''');
  n := replace(n, 'values (r.raw_item_id, ''factory'', -r.q, ''consume''', 'values (r.raw_item_id, recv_loc(r.raw_item_id, ''factory''), -r.q, ''consume''');
  if (length(n) - length(replace(n, 'recv_loc(', ''))) / length('recv_loc(') <> 2 then raise exception 'prod_cost patch failed'; end if;
  execute n;
end $$;

-- p_rows: [{product, product_unit, raw, raw_unit, raw_kind ('raw'|'pack'), qty, raw_cost}]
create or replace function public.recipes_import(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; pid bigint; rid bigint; pn text; rn text; q numeric; np int := 0; nr int := 0; touched bigint[] := '{}'; bad jsonb := '[]'; i int := 0;
begin
  if not (is_owner() or has_perm('items.edit') or has_perm('prod.orders')) then raise exception 'محتاج صلاحية تعديل الأصناف أو أوامر الإنتاج'; end if;
  create temp table if not exists _rec (product_id bigint, raw_item_id bigint, qty numeric) on commit drop;
  for r in select * from jsonb_array_elements(coalesce(p_rows, '[]')) loop
    i := i + 1;
    pn := trim(regexp_replace(coalesce(r->>'product', ''), '\s+', ' ', 'g'));
    rn := trim(regexp_replace(coalesce(r->>'raw', ''), '\s+', ' ', 'g'));
    q := nullif(regexp_replace(coalesce(r->>'qty', ''), '[^0-9.]', '', 'g'), '')::numeric;
    if pn = '' and rn = '' then continue; end if;
    if length(pn) < 2 or length(rn) < 2 or coalesce(q, 0) <= 0 then
      bad := bad || jsonb_build_object('row', i + 1, 'why', 'ناقص المنتج أو الخامة أو الكمية'); continue;
    end if;
    select id into pid from items where deleted_at is null and arm <> 'market' and kind = 'product' and trim(name) = pn limit 1;
    if pid is null then
      insert into items (name, arm, kind, unit, sold_by, active)
      values (pn, 'rostos', 'product', coalesce(nullif(trim(r->>'product_unit'), ''), 'كجم'),
              case when coalesce(nullif(trim(r->>'product_unit'), ''), 'كجم') in ('كجم','كيلو','جم') then 'weight' else 'unit' end, true)
      returning id into pid;
      np := np + 1;
    end if;
    select id into rid from items where deleted_at is null and kind in ('raw','pack','mix') and trim(name) = rn limit 1;
    if rid is null then
      insert into items (name, arm, kind, unit, sold_by, active, cost)
      values (rn, 'rostos', case when r->>'raw_kind' = 'pack' or rn ~ '(طبق|أطباق|اطباق|استرتش|فاكيوم|كيس|أكياس|اكياس|مناديل|ملصق|ليبل|علبة|علب|كرتون)' then 'pack' else 'raw' end,
              coalesce(nullif(trim(r->>'raw_unit'), ''), 'كجم'), 'weight', true,
              nullif(regexp_replace(coalesce(r->>'raw_cost', ''), '[^0-9.]', '', 'g'), '')::numeric)
      returning id into rid;
      nr := nr + 1;
    end if;
    insert into _rec values (pid, rid, q);
    if not pid = any(touched) then touched := touched || pid; end if;
  end loop;
  -- كل منتج في الملف: وصفته = سطوره في الملف بس (نفس الخامة مرتين بتتجمع)
  perform save_recipe(t.pid, coalesce((select jsonb_agg(jsonb_build_object('raw', x.raw_item_id, 'qty', x.q)) from
           (select raw_item_id, sum(qty) q from _rec where product_id = t.pid group by 1) x), '[]'))
  from unnest(touched) as t(pid);
  return jsonb_build_object('products', coalesce(array_length(touched, 1), 0), 'new_products', np, 'new_raws', nr, 'bad', bad);
end $$;
