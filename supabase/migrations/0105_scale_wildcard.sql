-- 0105: باركود الميزان (شادي ١٦ ديسمبر): ١٣ رقم = أول رقم مهمَل + ٦ كود الصنف + ٥ وزن (٢ كيلو + ٣ جرام) + رقم تحقق مهمَل.
-- مثال: اسكالوب بانيه كود 000123، طبق 0.525 كجم → 5000123005258. البادئة «?» = أي رقم.
-- الباركود المسجّل على صنف بيكسب (عشان باركودات المنتجات الـ١٣ رقم ماتتقريش كميزان).
create or replace function public.parse_scale_label(p_code text)
 returns table(item_id bigint, item_name text, item_kind text, weight numeric)
 language plpgsql stable set search_path to 'public'
as $function$
declare s jsonb; pre text; pd int; wd int; dc int; v_plu text; n int; rx text;
begin
  select value into s from settings where key = 'scale_barcode';
  pre := s->>'prefix'; pd := (s->>'plu_digits')::int; wd := (s->>'weight_digits')::int; dc := (s->>'decimals')::int;
  n := length(pre) + pd + wd;
  rx := '^' || replace(pre, '?', '\d');
  if p_code !~ '^\d+$' or length(p_code) not in (n, n + 1) or p_code !~ rx then
    raise exception 'هذا ليس ملصق ميزان — يجب أن يكون طوله % أو % رقم (من الإعدادات)', n, n + 1;
  end if;
  v_plu := substr(p_code, length(pre) + 1, pd);
  return query select i.id, i.name, i.kind, round(substr(p_code, length(pre) + pd + 1, wd)::numeric / (10::numeric ^ dc), dc)
    from items i where ltrim(i.scale_plu, '0') = ltrim(v_plu, '0') and i.active is not false limit 1;
  if not found then raise exception 'كود الصنف % غير مسجّل', v_plu; end if;
end $function$;

update public.settings set value = value || '{"prefix": "?", "plu_digits": 6, "weight_digits": 5, "decimals": 3, "type": "weight"}'::jsonb where key = 'scale_barcode';
