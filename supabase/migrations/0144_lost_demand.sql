-- 0144 (شادي ٢٣ ديسمبر): «الطلب المفقود» — كل مرة عميل يطلب حاجة مش عندنا بتتسجّل من كل مكان:
-- الكاشير (pos)، خدمة العملاء (cs)، تطبيق العملاء: بحث من غير نتيجة (app_search) أو «اطلبه مننا» (app_request).
create table if not exists lost_demand (
  id bigserial primary key,
  at timestamptz not null default now(),
  source text not null check (source in ('pos', 'cs', 'app_search', 'app_request')),
  location_id text references locations(id),
  item_id bigint references items(id),
  text text not null,
  norm text not null,
  qty numeric,
  phone text,
  by uuid references profiles(id),
  note text
);
create index if not exists lost_demand_at on lost_demand (at desc);
create index if not exists lost_demand_norm on lost_demand (norm);
alter table lost_demand enable row level security;

create or replace function ar_norm(t text) returns text language sql immutable set search_path = public as $$
  select regexp_replace(regexp_replace(translate(lower(btrim(coalesce(t, ''))), 'أإآةىؤئ', 'اااهيوي'), '[ً-ْـ]', '', 'g'), '\s+', ' ', 'g')
$$;

create or replace function lost_demand_log(p_source text, p_loc text, p_item bigint default null, p_text text default null, p_qty numeric default null, p_phone text default null, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_text text := left(btrim(coalesce(p_text, '')), 120); v_norm text; v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
begin
  if p_source not in ('pos', 'cs', 'app_search', 'app_request') then raise exception 'مصدر غلط'; end if;
  if p_source in ('pos', 'cs') and not is_staff() then raise exception 'سجّل دخول الأول'; end if;
  if v_text = '' and p_item is not null then select name into v_text from items where id = p_item; end if;
  if length(coalesce(v_text, '')) < 2 then raise exception 'اكتب العميل طلب إيه'; end if;
  v_norm := ar_norm(v_text);
  -- بحث التطبيق: نفس الكلمة من نفس الفرع مرة كل نص ساعة، وحد أقصى في اليوم
  if p_source like 'app_%' then
    if exists (select 1 from lost_demand where source = p_source and norm = v_norm and location_id is not distinct from p_loc and coalesce(phone, '') = coalesce(v_phone, '') and at > now() - interval '30 minutes') then return; end if;
    if (select count(*) from lost_demand where source like 'app_%' and at > now() - interval '1 day') > 5000 then return; end if;
  end if;
  insert into lost_demand (source, location_id, item_id, text, norm, qty, phone, by, note)
  values (p_source, nullif(p_loc, ''), p_item, v_text, v_norm, p_qty, v_phone, auth.uid(), nullif(btrim(coalesce(p_note, '')), ''));
end $$;
revoke all on function lost_demand_log(text, text, bigint, text, numeric, text, text) from public;
grant execute on function lost_demand_log(text, text, bigint, text, numeric, text, text) to anon, authenticated;
