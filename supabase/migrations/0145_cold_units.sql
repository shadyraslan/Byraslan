-- 0145 (شادي ٢٣ ديسمبر): رصيد كل ثلاجة وفريزر لوحدها بالاسم.
-- شادي أو مدير المصنع (صلاحية cold.units) بيضيفوا ويسمّوا الثلاجات والفريزرات في أي فرع أو المصنع.
-- ثلاجات المصنع المربوطة بمخزن (store_loc) رصيدها من حركة المخزون نفسها؛ ثلاجات الفروع رصيدها من آخر عدّ ليها.
insert into permissions (id, grp, label) values ('cold.units', 'المخزون', 'إضافة وتسمية الثلاجات والفريزرات') on conflict (id) do nothing;
insert into grants (user_id, perm, granted_by) select id, 'cold.units', (select id from profiles where is_owner order by created_at limit 1)
  from profiles where name = 'ايمن جابر' and not exists (select 1 from grants g where g.user_id = profiles.id and g.perm = 'cold.units');

create table if not exists cold_units (
  id bigserial primary key,
  location_id text not null references locations(id),
  name text not null,
  kind text not null check (kind in ('fridge', 'freezer')),
  store_loc text references locations(id),
  active boolean not null default true,
  sort int not null default 0,
  by uuid references profiles(id),
  at timestamptz not null default now()
);
alter table cold_units enable row level security;

create table if not exists cold_counts (
  id bigserial primary key,
  unit_id bigint not null references cold_units(id),
  item_id bigint not null references items(id),
  qty numeric not null check (qty >= 0),
  at timestamptz not null default now(),
  by uuid references profiles(id)
);
create index if not exists cold_counts_unit_item on cold_counts (unit_id, item_id, at desc);
alter table cold_counts enable row level security;

-- ثلاجات وفريزرات المصنع الموجودة كمخازن
insert into cold_units (location_id, name, kind, store_loc, sort)
select 'factory', l.name, case when l.temp = 'freeze' then 'freezer' else 'fridge' end, l.id, l.sort
  from locations l where l.parent = 'factory' and l.active and l.temp in ('chill', 'freeze') and l.type = 'warehouse'
   and not exists (select 1 from cold_units u where u.store_loc = l.id);

create or replace function cold_unit_save(p_id bigint, p_loc text, p_name text, p_kind text, p_active boolean default true)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if not (is_owner() or has_perm('cold.units')) then raise exception 'إضافة الثلاجات لشادي ومدير المصنع بس'; end if;
  if length(btrim(coalesce(p_name, ''))) < 2 then raise exception 'اكتب اسم الثلاجة'; end if;
  if p_kind not in ('fridge', 'freezer') then raise exception 'ثلاجة ولا فريزر؟'; end if;
  if p_id is null then
    if not exists (select 1 from locations where id = p_loc and active) then raise exception 'اختار الفرع'; end if;
    insert into cold_units (location_id, name, kind, by, sort) values (p_loc, btrim(p_name), p_kind, auth.uid(), (select coalesce(max(sort), 0) + 1 from cold_units where location_id = p_loc)) returning id into v;
  else
    update cold_units set name = btrim(p_name), kind = p_kind, active = coalesce(p_active, true) where id = p_id returning id into v;
    if v is null then raise exception 'الثلاجة مش موجودة'; end if;
  end if;
  return v;
end $$;

-- عدّ ثلاجة فرع: [{item_id, qty}] — اللي مش في القايمة بيتحسب صفر
create or replace function cold_count_save(p_unit bigint, p_rows jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare u cold_units; n int := 0; r jsonb;
begin
  select * into u from cold_units where id = p_unit and active;
  if not found then raise exception 'الثلاجة مش موجودة'; end if;
  if u.store_loc is not null then raise exception 'رصيد الثلاجة دي بيتحسب لوحده من حركة المخزون'; end if;
  if not (is_owner() or has_perm('cold.units') or has_perm('stock.count')) then raise exception 'محتاج صلاحية الجرد'; end if;
  -- الأصناف اللي كانت فيها ومش في العدّ الجديد = صفر
  insert into cold_counts (unit_id, item_id, qty, by)
  select p_unit, x.item_id, 0, auth.uid() from (
    select distinct on (item_id) item_id, qty from cold_counts where unit_id = p_unit order by item_id, at desc) x
   where x.qty > 0 and not exists (select 1 from jsonb_array_elements(p_rows) e where (e->>'item_id')::bigint = x.item_id);
  for r in select * from jsonb_array_elements(p_rows) loop
    insert into cold_counts (unit_id, item_id, qty, by) values (p_unit, (r->>'item_id')::bigint, greatest(coalesce((r->>'qty')::numeric, 0), 0), auth.uid());
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function cold_report(p_loc text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not (is_owner() or has_read('stock.view') or has_perm('cold.units') or has_perm('stock.count') or has_perm('reports.branch')) then raise exception 'مش مسموح'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'loc', u.location_id, 'loc_name', l.name, 'name', u.name, 'kind', u.kind, 'linked', u.store_loc is not null, 'active', u.active,
      'updated', case when u.store_loc is not null then (select max(m.at) from stock_moves m where m.location_id = u.store_loc) else (select max(c.at) from cold_counts c where c.unit_id = u.id) end,
      'items', coalesce(case when u.store_loc is not null then
          (select jsonb_agg(jsonb_build_object('item_id', s.item_id, 'name', i.name, 'unit', i.unit, 'qty', round(s.q::numeric, 3)) order by i.name)
             from (select m.item_id, sum(m.qty) q from stock_moves m where m.location_id = u.store_loc group by m.item_id having sum(m.qty) > 0.0005) s join items i on i.id = s.item_id)
        else
          (select jsonb_agg(jsonb_build_object('item_id', x.item_id, 'name', i.name, 'unit', i.unit, 'qty', x.qty) order by i.name)
             from (select distinct on (item_id) item_id, qty from cold_counts where unit_id = u.id order by item_id, at desc) x join items i on i.id = x.item_id where x.qty > 0)
        end, '[]'::jsonb)) order by l.sort, u.sort, u.name)
    from cold_units u join locations l on l.id = u.location_id
    where (p_loc is null or u.location_id = p_loc) and (u.active or is_owner())), '[]'::jsonb);
end $$;
revoke all on function cold_unit_save(bigint, text, text, text, boolean), cold_count_save(bigint, jsonb), cold_report(text) from public, anon;
grant execute on function cold_unit_save(bigint, text, text, text, boolean), cold_count_save(bigint, jsonb), cold_report(text) to authenticated;
