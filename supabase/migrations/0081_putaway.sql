-- ============ 0081 قسم التسكين (شادي ١٠ ديسمبر، من «خطة تشغيل السيستم الجديد بالمصنع») ============
-- العلبة اللي بتتغلّف بتنزل في 'factory' (= مستنية تسكين). التسكين بيمسحها ويحطها في مخزن من مخازن المصنع (تام الصنع، الثلاجات،
-- الفريزرات، تحت التشغيل، الهالك) — حركتين transfer (− من مكانها، + في المخزن الجديد) والعلبة location_id بيتغيّر.
-- اللي مش متعبّي في علب (تحت التشغيل / هالك من الأقسام) بيتسجّل بالوزن في المخزن.
-- «المصنع» في الحسابات بقى = 'factory' + كل مخازنه (in_factory): خطة الإنتاج، تحميل العربيات، قايمة التحميل، تغطية الصنف، خروج الرحلة.

insert into permissions (id, grp, label) values
  ('stock.putaway', 'الإنتاج', 'التسكين — توزيع الإنتاج على المخازن والثلاجات وعربيات التحميل')
on conflict (id) do nothing;

create or replace function public.in_factory(loc text) returns boolean language sql stable security definer set search_path = public as $$
  select loc is not null and (loc = 'factory' or exists (select 1 from locations where id = loc and parent = 'factory' and type in ('warehouse','donation','sub')))
$$;

create or replace function public.putaway_ok() returns boolean language sql stable security definer set search_path = public as $$
  select is_owner() or has_perm('stock.putaway') or has_perm('stock.edit') or has_perm('prod.pack')
$$;

-- المصنع = factory + مخازنه في كل الحسابات اللي كانت بتبص على 'factory' بس
do $$
declare r record; d text; n text;
begin
  for r in select p.oid, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
           and p.proname in ('load_box','trip_loading_list','prod_plan','item_cover','trip_depart') loop
    d := pg_get_functiondef(r.oid);
    n := d;
    n := replace(n, 'b.location_id <> ''factory''', 'not in_factory(b.location_id)');
    n := replace(n, 'b.location_id = ''factory''', 'in_factory(b.location_id)');
    n := replace(n, 'from stock_moves where location_id = ''factory'' group by 1', 'from stock_moves where in_factory(location_id) group by 1');
    n := replace(n, 's.item_id = p_item and l.type = ''factory'')', 's.item_id = p_item and in_factory(l.id))');
    n := replace(n, 'select b.item_id, ''factory'', -b.weight, ''transfer''', 'select b.item_id, coalesce(b.location_id, ''factory''), -b.weight, ''transfer''');
    if n = d then raise exception 'putaway patch: % unchanged', r.proname; end if;
    execute n;
  end loop;
end $$;

-- العلب المستنية تسكين (اتغلّفت ولسه في 'factory')
create or replace function public.putaway_queue() returns table (sn bigint, item_id bigint, name text, unit text, weight numeric, packed_at timestamptz, expires_at timestamptz, prod_order text)
language sql stable security definer set search_path = public as $$
  select b.sn, b.item_id, i.name, i.unit, b.weight, b.packed_at, b.expires_at, b.prod_order
  from boxes b join items i on i.id = b.item_id
  where b.status = 'stock' and b.location_id = 'factory' and putaway_ok()
  order by i.name, b.packed_at
$$;

-- سكّن علب في مخزن (أو انقلها من مخزن لمخزن جوه المصنع). بيرجع {moved, skipped:[...]}
create or replace function public.putaway_boxes(p_sns bigint[], p_to text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare dst locations; b boxes; moved int := 0; bad jsonb := '[]'; s bigint; fromname text;
begin
  if not putaway_ok() then raise exception 'محتاج صلاحية التسكين'; end if;
  select * into dst from locations where id = p_to;
  if dst.id is null or not in_factory(dst.id) or dst.id = 'factory' or not dst.active then raise exception 'اختار مخزن من مخازن المصنع'; end if;
  if coalesce(array_length(p_sns, 1), 0) = 0 then raise exception 'امسح أو اختار علب الأول'; end if;
  foreach s in array p_sns loop
    select * into b from boxes where sn = s for update;
    if b.sn is null then bad := bad || jsonb_build_object('sn', s, 'why', 'مش متسجّلة'); continue; end if;
    if b.status <> 'stock' or not in_factory(b.location_id) then bad := bad || jsonb_build_object('sn', s, 'why', 'مش في مخزون المصنع'); continue; end if;
    if b.location_id = p_to then bad := bad || jsonb_build_object('sn', s, 'why', 'موجودة في المخزن ده أصلًا'); continue; end if;
    select name into fromname from locations where id = b.location_id;
    insert into stock_moves (item_id, location_id, qty, kind, reason, ref, box_sn, by)
    values (b.item_id, b.location_id, -b.weight, 'transfer', 'تسكين → ' || dst.name, 'PUT', b.sn, auth.uid()),
           (b.item_id, dst.id, b.weight, 'transfer', 'تسكين من ' || coalesce(fromname, b.location_id), 'PUT', b.sn, auth.uid());
    update boxes set location_id = dst.id where sn = b.sn;
    moved := moved + 1;
  end loop;
  return jsonb_build_object('moved', moved, 'skipped', bad);
end $$;

-- استلام بالوزن من قسم (تحت التشغيل أو هالك) في مخزن
create or replace function public.putaway_bulk(p_section text, p_item bigint, p_qty numeric, p_kind text, p_to text, p_note text default '') returns void
language plpgsql security definer set search_path = public as $$
declare dst locations; sec text; it items;
begin
  if not putaway_ok() then raise exception 'محتاج صلاحية التسكين'; end if;
  if p_kind not in ('wip','waste') then raise exception 'اختار: تحت التشغيل ولا هالك'; end if;
  if coalesce(p_qty, 0) <= 0 or p_qty > 5000 then raise exception 'اكتب الوزن صح'; end if;
  select * into dst from locations where id = p_to;
  if dst.id is null or not in_factory(dst.id) or dst.id = 'factory' or not dst.active then raise exception 'اختار مخزن من مخازن المصنع'; end if;
  select name into sec from locations where id = p_section and type = 'section';
  if sec is null then raise exception 'اختار القسم اللي جاي منه'; end if;
  select * into it from items where id = p_item;
  if it.id is null then raise exception 'اختار الصنف'; end if;
  insert into stock_moves (item_id, location_id, qty, kind, reason, ref, by)
  values (p_item, dst.id, round(p_qty, 3), 'production',
          case p_kind when 'wip' then 'تحت التشغيل من ' else 'هالك من ' end || sec || coalesce(nullif(' — ' || trim(p_note), ' — '), ''),
          'PUT-' || upper(p_kind) || ':' || p_section, auth.uid());
end $$;

-- سجل التسكين (آخر حركات الدخول للمخازن)
create or replace function public.putaway_log(p_limit int default 120) returns table (at timestamptz, who text, item text, unit text, qty numeric, store text, reason text, box_sn bigint)
language sql stable security definer set search_path = public as $$
  select m.at, p.name, i.name, i.unit, m.qty, l.name, m.reason, m.box_sn
  from stock_moves m join items i on i.id = m.item_id join locations l on l.id = m.location_id left join profiles p on p.id = m.by
  where (m.ref = 'PUT' or m.ref like 'PUT-%') and m.qty > 0 and putaway_ok()
  order by m.at desc limit greatest(least(p_limit, 500), 1)
$$;
