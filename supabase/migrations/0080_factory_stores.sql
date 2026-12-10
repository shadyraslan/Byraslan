-- ============ 0080 مخازن المصنع (شادي ١٠ ديسمبر، من «خطة تشغيل السيستم الجديد بالمصنع») ============
-- كل مخزن = location تبع المصنع، بنوع (store_kind) ودرجة حرارة (temp). وشادي يقدر يفتح مخزن جديد من «مخازن المصنع».
-- «مخزن التبرعات» بقى «مخزن الهالك والتبرعات» (زي الملف). «المخزن الرئيسي» فضل مكان استلام المشتريات لحد ما الاستلام يروح للمخزن الصح.
-- قسم «التسكين» اتضاف كقسم مصنع (شاشته جاية في 0081).

alter table public.locations add column if not exists store_kind text;
alter table public.locations add column if not exists temp text;
do $$ begin
  alter table public.locations add constraint locations_store_kind check (store_kind is null or store_kind in
    ('raw_meat','veg','spice','consumables','wip','finished','waste','cold','receiving','other'));
  alter table public.locations add constraint locations_temp check (temp is null or temp in ('normal','chill','freeze'));
exception when duplicate_object then null; end $$;

insert into public.locations (id, name, type, parent, city, sort, store_kind, temp) values
  ('st-meat',    'مخزن الفراخ الفريش واللحوم',              'warehouse', 'factory', 'إسكندرية', 20, 'raw_meat',    'chill'),
  ('st-veg',     'مخزن الخضار',                              'warehouse', 'factory', 'إسكندرية', 21, 'veg',         'normal'),
  ('st-spice',   'مخزن التوابل',                             'warehouse', 'factory', 'إسكندرية', 22, 'spice',       'normal'),
  ('st-wip',     'مخزن الإنتاج تحت التشغيل',                 'warehouse', 'factory', 'إسكندرية', 23, 'wip',         'chill'),
  ('st-fg',      'مخزن تام الصنع (جاهز للبيع)',              'warehouse', 'factory', 'إسكندرية', 24, 'finished',    'freeze'),
  ('st-cons',    'مخزن المستهلكات (أطباق، استرتش، أكياس فاكيوم، مناديل)', 'warehouse', 'factory', 'إسكندرية', 26, 'consumables', 'normal'),
  ('cold-chill', 'ثلاجة التبريد',                            'warehouse', 'factory', 'إسكندرية', 30, 'cold',        'chill'),
  ('cold-freeze','ثلاجة التجميد',                            'warehouse', 'factory', 'إسكندرية', 31, 'cold',        'freeze'),
  ('frz-1',      'فريزر ١',                                  'warehouse', 'factory', 'إسكندرية', 32, 'cold',        'freeze'),
  ('frz-2',      'فريزر ٢',                                  'warehouse', 'factory', 'إسكندرية', 33, 'cold',        'freeze'),
  ('f-store',    'التسكين',                                  'section',   'factory', 'إسكندرية', 9,  null,          null)
on conflict (id) do nothing;

update public.locations set name = 'مخزن الهالك والتبرعات', store_kind = 'waste', temp = 'chill', sort = 25 where id = 'donate';
update public.locations set name = 'المخزن الرئيسي (استلام المشتريات)', store_kind = 'receiving', temp = 'normal' where id = 'main';

-- أرصدة كل مخزن (للصفحة): عدد الأصناف، الكمية، القيمة بالتكلفة
create or replace function public.factory_stores() returns table (
  id text, name text, type text, store_kind text, temp text, active boolean, sort int, items int, qty numeric, value numeric, last_move timestamptz)
language sql stable security definer set search_path = public as $$
  select l.id, l.name, l.type, l.store_kind, l.temp, l.active, l.sort,
    (select count(*)::int from (select m.item_id from stock_moves m where m.location_id = l.id group by m.item_id having abs(sum(m.qty)) > 0.0005) x),
    coalesce((select round(sum(m.qty)::numeric, 3) from stock_moves m where m.location_id = l.id), 0),
    coalesce((select round(sum(s.q * coalesce(i.cost, 0))::numeric, 2) from (select m.item_id, sum(m.qty) q from stock_moves m where m.location_id = l.id group by m.item_id) s join items i on i.id = s.item_id where s.q > 0), 0),
    (select max(m.at) from stock_moves m where m.location_id = l.id)
  from locations l
  where l.parent = 'factory' and l.type in ('warehouse','donation','sub')
    and (has_read('stock.view') or has_read('stock.edit') or is_owner())
  order by l.sort, l.name
$$;

-- فتح مخزن جديد (اسم عربي بس — الكود بيتعمل لوحده)
create or replace function public.store_create(p_name text, p_kind text, p_temp text) returns text
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if not (is_owner() or has_perm('stock.edit') or has_perm('settings.edit')) then raise exception 'محتاج صلاحية تعديل المخزون'; end if;
  if length(trim(coalesce(p_name, ''))) < 3 then raise exception 'اكتب اسم المخزن'; end if;
  if exists (select 1 from locations where parent = 'factory' and trim(name) = trim(p_name)) then raise exception 'فيه مخزن بنفس الاسم'; end if;
  v := 'st-' || to_char(now(), 'YYMMDDHH24MISS');
  insert into locations (id, name, type, parent, city, sort, store_kind, temp)
  values (v, trim(p_name), 'warehouse', 'factory', 'إسكندرية', 40 + (select count(*) from locations where parent = 'factory'),
          coalesce(nullif(p_kind, ''), 'other'), coalesce(nullif(p_temp, ''), 'normal'));
  return v;
end $$;

create or replace function public.store_update(p_id text, p_name text, p_kind text, p_temp text, p_active boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (is_owner() or has_perm('stock.edit') or has_perm('settings.edit')) then raise exception 'محتاج صلاحية تعديل المخزون'; end if;
  if not exists (select 1 from locations where id = p_id and parent = 'factory' and type in ('warehouse','donation','sub')) then raise exception 'المخزن مش موجود'; end if;
  if not p_active and exists (select 1 from (select item_id from stock_moves where location_id = p_id group by item_id having abs(sum(qty)) > 0.0005) x) then
    raise exception 'المخزن لسه فيه بضاعة — انقلها الأول وبعدين وقّفه';
  end if;
  update locations set name = trim(p_name), store_kind = coalesce(nullif(p_kind, ''), store_kind), temp = coalesce(nullif(p_temp, ''), temp), active = p_active where id = p_id;
end $$;
