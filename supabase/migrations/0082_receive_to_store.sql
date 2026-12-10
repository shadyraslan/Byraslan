-- ============ 0082 الاستلام على المخزن الصح (شادي ١٠ ديسمبر: «بالترتيب» — أول بند من اللي فاضل في خطة المصنع) ============
-- كل خامة/مستهلك ليه «مخزن الاستلام» (items.store_id). لما أمر شراء للمصنع (المخزن الرئيسي / المصنع) يتستلم، كل سطر بينزل
-- في مخزن الصنف بتاعه (الفراخ → مخزن الفراخ، التوابل → مخزن التوابل…)، واللوط بيتسجّل هناك. الصنف اللي ملوش مخزن يفضل في
-- مخزن الأمر زي الأول. أوامر الفروع زي ما هي. الأصناف الجديدة بتاخد مخزن من اسمها/نوعها لوحدها (وتتعدّل من صفحة الصنف).

alter table public.items add column if not exists store_id text references public.locations;

create or replace function public.item_guess_store(p_name text, p_kind text) returns text language sql immutable as $$
  select case
    when p_kind = 'pack' then 'st-cons'
    when p_name ~ '(فراخ|دجاج|لحم|بقري|ضاني|عجل|دهن|كبد|كبدة|ممبار|كوارع|لحمة|مفروم|صدور|أوراك|وراك|أجنحة|قوانص|عضم|سجق|سمك)' then 'st-meat'
    when p_name ~ '(بهار|توابل|ملح|كمون|كزبرة ناشفة|فلفل اسود|فلفل أسود|بابريكا|كاري|قرفة|حبهان|جوزة|زعتر|اوريجانو|أوريجانو|شطة|تتبيلة|خلطة)' then 'st-spice'
    when p_name ~ '(بصل|ثوم|طماطم|خيار|فلفل|بقدونس|شبت|كزبرة|نعناع|كرنب|ورق عنب|كوسة|باذنجان|جزر|بطاطس|ليمون|خس|كرفس|بسلة|فاصوليا)' then 'st-veg'
    when p_name ~ '(طبق|أطباق|اطباق|استرتش|فاكيوم|كيس|أكياس|اكياس|مناديل|ملصق|ليبل|علبة|علب|كرتون)' then 'st-cons'
    when p_kind in ('raw','mix') then null
    else null end
$$;

update public.items set store_id = item_guess_store(name, kind)
where store_id is null and kind in ('raw','pack','mix') and deleted_at is null and item_guess_store(name, kind) is not null;

create or replace function public.items_default_store() returns trigger language plpgsql as $$
begin
  if new.store_id is null and new.kind in ('raw','pack','mix') then new.store_id := item_guess_store(new.name, new.kind); end if;
  return new;
end $$;
drop trigger if exists items_default_store on public.items;
create trigger items_default_store before insert on public.items for each row execute function public.items_default_store();

-- مكان الاستلام الفعلي لسطر: لو الأمر للمصنع والصنف ليه مخزن شغال جوه المصنع → مخزن الصنف
create or replace function public.recv_loc(p_item bigint, p_po_loc text) returns text language sql stable security definer set search_path = public as $$
  select case when in_factory(p_po_loc) and exists (select 1 from items i join locations l on l.id = i.store_id and l.active and in_factory(l.id) where i.id = p_item)
    then (select store_id from items where id = p_item) else p_po_loc end
$$;

do $$
declare d text; n text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'receive_po';
  n := replace(d, 'pr, (l->>''expires'')::date, po.location_id);', 'pr, (l->>''expires'')::date, recv_loc(it.id, po.location_id));');
  n := replace(n, 'values (it.id, po.location_id, acc, ''receive''', 'values (it.id, recv_loc(it.id, po.location_id), acc, ''receive''');
  if (length(n) - length(replace(n, 'recv_loc(', ''))) / length('recv_loc(') <> 2 then raise exception 'receive_po patch failed'; end if;
  execute n;
end $$;
