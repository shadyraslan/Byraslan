-- ترتيب أذكى جوه كل قسم فرعي (شادي ٥ ديسمبر): على طريقة ترتيب الرف (Brand blocking + Consumer Decision Tree)
-- الشركة مع بعضها (الأقوى الأول) ← الماركة ← نوع المنتج جوه الماركة (الخط الأكبر الأول) ← الحجم من الصغير ← الطعم (الأصلي الأول)
-- قوة الشركة = مبيعاتها آخر ٩٠ يوم، ولو مفيش مبيعات = عدد أصنافها في الكتالوج كله (الشركة الكبيرة عندها أصناف أكتر)

alter table items add column if not exists form_key text;

-- نوع المنتج = أول كلمة في الصنف (بعد الشركة) مش طعم ولا حشو زي «اورجينال»
create or replace function item_form(p_line text) returns text language sql immutable set search_path = public as $$
  select t from unnest(string_to_array(coalesce(p_line, ''), ' ')) with ordinality u(t, o)
  where length(t) >= 3 and t !~ '\d'
    and not exists (select 1 from unnest(array['مانجو','فراول','برتقال','تفاح','مشمش','اناناس','بطيخ','ليمون','شيكولا','شوكولا','فانيل','كراميل','نعناع','ياسمين','لافندر','ورد','بندق','جوز','موز','خوخ','توت','كرز','جواف','عنب','رمان','فلفل','شيدر','رومي','بسطرم','زيتون','دارك','لايت','دايت','زيرو','سكر','عسل','قرف','زنجبيل','بابونج','ينسون','كركديه','تين','بلح','تمر','لوز','فستق','جبن','كريم','لبن','حار','باربكيو','خل','طماطم','بصل','ثوم','دجاج','فراخ','لحم','بقر','جمبري','تونه','سردين','عود','مسك','ليلك','صنوبر','ازرق','احمر','اخضر','ابيض','اسود','وردي','اصفر','كلاسيك','اصلي','اورجينال','اوريجينال','بلس','سوبر','جامبو','ميني','مكس','مشكل','ملح','كباب','رانش','كاتشب','شط','بابريكا','حلو','طعم','نكه','سادة','ساده','طبيعي','بدون','خالي','قليل','كامل','منزوع','جديد','عرض']) f
                    where t like f || '%' or t like 'ب' || f || '%' or t like 'بال' || f || '%' or t like 'و' || f || '%' or t like 'ال' || f || '%')
  order by o limit 1
$$;

create or replace function items_parse_trg() returns trigger language plpgsql security definer set search_path = public as $$
declare j jsonb;
begin
  if new.sort_manual then new.form_key := coalesce(new.form_key, item_form(new.line_key)); return new; end if;
  j := item_parse(new.name);
  new.brand_id := (j->>'brand_id')::bigint; new.line_key := j->>'line'; new.size_q := (j->>'q')::numeric; new.size_u := j->>'u';
  new.form_key := item_form(new.line_key);
  return new;
end $$;

create or replace function public.app_catalog2(p_loc text)
 returns table(item_id bigint, name text, unit text, sold_by text, price numeric, old_price numeric, pct numeric, family text, brand text, available numeric, photo text, icon text, color text, sub text, badge text, featured boolean)
 language sql stable security definer set search_path to 'public'
as $function$
  with br as materialized (
    select id, coalesce(company, name) owner, generic from brands
  ), bs as materialized (  -- قوة الشركة: مبيعات آخر ٩٠ يوم + عدد أصنافها
    select b.owner, coalesce(sum(r.net), 0) net, count(distinct i.id) n
    from items i join br b on b.id = i.brand_id left join item_sales_rank r on r.item_id = i.id
    where i.active and i.deleted_at is null group by b.owner
  ), bo as materialized (    -- الرفع لفوق الشغال دلوقتي
    select b.*, (select array_agg(s.item_id) from item_suppliers s where s.supplier_id = b.supplier_id) sup_items
    from item_boosts b where b.active and b.starts_at <= now() and (b.ends_at is null or b.ends_at > now())
  ), base as (
    select i.*, f.id fid, f.name fname, f.sort fsort, f.icon ficon, f.color fcolor, pf.id pid, pf.name pname, pf.sort psort, pf.icon picon, pf.color pcolor, p.price pprice,
      case when i.always_available then 99 when i.partner_only then coalesce((select sum(m.qty) from stock_moves m join partner_branches pb2 on pb2.location_id = m.location_id and pb2.branch_id = p_loc
           where m.item_id = i.id and exists (select 1 from stock_moves a where a.item_id = i.id and a.location_id = m.location_id and a.kind = 'adjust')), 99) else coalesce((select sum(case when i.sold_by = 'piece' then 1 else b.weight end) from boxes b where b.item_id = i.id and b.location_id = p_loc and b.status = 'stock'), 0)
           + coalesce((select sum(m.qty) from stock_moves m where m.item_id = i.id and m.location_id = p_loc and m.box_sn is null), 0)
           + case when i.arm = 'market' and exists (select 1 from partner_branches pb3 join partner_items pi3 on pi3.partner_id = pb3.partner_id and pi3.item_id = i.id where pb3.branch_id = p_loc)
               then coalesce((select sum(m.qty) from stock_moves m join partner_branches pb4 on pb4.location_id = m.location_id and pb4.branch_id = p_loc
                    where m.item_id = i.id and exists (select 1 from stock_moves a where a.item_id = i.id and a.location_id = m.location_id and a.kind = 'adjust')), 99) else 0 end end avail,
      item_pct(i.id) ipct, brx.owner bowner, brx.generic bgeneric, coalesce(bsx.net, 0) bnet, coalesce(bsx.n, 0) bn
    from prices p join items i on i.id = p.item_id left join families f on f.id = i.family_id left join families pf on pf.id = f.parent_id
      left join br brx on brx.id = i.brand_id left join bs bsx on bsx.owner = brx.owner
    where p.location_id = p_loc and p.channel = 'app' and i.active and (not i.partner_only or exists (select 1 from partner_branches pb join partners pa on pa.id = pb.partner_id and pa.active where pb.branch_id = p_loc))
  ), m as (
    select bz.id, o.rank, o.kind, o.show_badge, o.family_id, o.id oid from base bz join bo o
      on (o.item_id = bz.id or o.brand_id = bz.brand_id or bz.id = any(o.sup_items) or o.owner = bz.bowner) and (o.family_id is null or o.family_id in (bz.fid, bz.pid))
  ), mm as (
    select id, min(rank) brank, bool_or(kind = 'sponsor' and show_badge) bbadge, bool_or(family_id is null) bglobal from m group by id
  ), x0 as (
    select bz.*, mm.brank, coalesce(mm.bbadge, false) bbadge, coalesce(mm.bglobal, false) bglobal,
      (coalesce(bz.size_u, '') = 'w' or bz.sold_by = 'weight') wt
    from base bz left join mm on mm.id = bz.id
  ), x1 as (  -- النوع بيتحسب مجموعة لوحده لو عند الماركة صنفين منه على الأقل في نفس القسم الفرعي
    select x0.*, case when x0.brand_id is not null and count(*) over (partition by x0.fid, x0.brand_id, x0.form_key) >= 2 then x0.form_key end fk
    from x0
  ), x as (
    select x1.*, count(*) over (partition by x1.fid, x1.brand_id, x1.fk) fkn from x1
  )
  select x.id, x.name, x.unit, x.sold_by,
         round(x.pprice * (1 - x.ipct / 100)), case when x.ipct > 0 then x.pprice end, x.ipct,
         coalesce(x.pname, x.fname), x.arm, x.avail, x.photo, coalesce(x.icon, x.ficon, x.picon), coalesce(x.fcolor, x.pcolor),
         case when x.pid is not null then x.fname end,
         case when x.bbadge then 'مميّز' end, x.bglobal
  from x
  order by coalesce(x.psort, x.fsort, 999), coalesce(x.pname, x.fname), case when x.pid is not null then x.fsort end nulls first, x.fname,
           coalesce(x.brank, 999999),            -- المرفوع لفوق
           (x.avail > 0) desc,                    -- المتاح قبل اللي خلص
           x.wt,                                  -- المعبّأ قبل اللي بالوزن
           coalesce(x.bgeneric, true),            -- اللي ليه ماركة قبل اللي من غير
           x.bnet desc, x.bn desc, x.bowner,      -- الشركة الأقوى الأول، وأصنافها مع بعض
           x.brand_id,                            -- ماركات نفس الشركة جنب بعض
           x.fkn desc, x.fk nulls first,          -- الخط الأساسي للماركة الأول، وكل نوع مع بعضه
           x.size_u nulls last, x.size_q nulls last,
           (coalesce(x.line_key, '') ~ '(اورجينال|اوريجينال|كلاسيك|اصلي|ساده|سادة|طبيعي)') desc,
           coalesce(x.line_key, ar_norm(x.name)), x.name
$function$;

-- (اتطبّق بعدها) قوة الشركة جوه القسم الرئيسي نفسه: عدد أصنافها في القسم ده قبل عددها في الكتالوج كله
-- wt: + case when bz.bowner is not null then count(*) over (partition by coalesce(bz.pid, bz.fid), bz.bowner) else 0 end bfam
-- order: x.bnet desc, x.bfam desc, x.bn desc, x.bowner
