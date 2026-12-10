-- ============ 0084 التسليم بين الأقسام والهالك (شادي ١٠ ديسمبر: «بالترتيب» — البند التالت) ============
-- الموجود: كل غرفة بتسجّل الوزن اللي داخل (مقترح = اللي طلع من الغرفة اللي قبلها) والطالع والهالك.
-- الجديد: (١) سبب الهالك (عضم، دهن، جلد، تالف…). (٢) لو الغرفة استلمت أقل من اللي اتسلّم لها بأكتر من prod.handover gap_pct (٢٪)
-- → الأمر بيتعلّم «فرق تسليم» وبيروح إشعار لمسؤولي الإنتاج. (٣) هالك كل غرفة بيظهر في التسكين «هالك مستني استلام» —
-- التسكين يوزنه ويستلمه في مخزن الهالك والتبرعات (لو الوزن مختلف بيتسجّل الفرق).

alter table public.prod_steps add column if not exists waste_reason text;
alter table public.prod_steps add column if not exists in_gap numeric;
alter table public.prod_steps add column if not exists waste_received numeric;
alter table public.prod_steps add column if not exists waste_received_at timestamptz;
alter table public.prod_steps add column if not exists waste_received_by uuid references public.profiles;

insert into settings (key, value) values ('prod.handover', '{"gap_pct": 2}') on conflict (key) do nothing;

create or replace function public.prod_waste_reason(p_order bigint, p_step int, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (is_owner() or has_perm('prod.orders')) then raise exception 'محتاج صلاحية أوامر التشغيل'; end if;
  update prod_steps set waste_reason = nullif(trim(p_reason), '') where order_id = p_order and step = p_step;
end $$;

-- فرق التسليم بين غرفة والتانية
create or replace function public.prod_steps_gap() returns trigger language plpgsql security definer set search_path = public as $$
declare prev prod_steps; pct numeric := coalesce((select (value->>'gap_pct')::numeric from settings where key = 'prod.handover'), 2);
  po prod_orders; nm text; secn text; prevn text; u record;
begin
  if new.in_weight is null or (tg_op = 'UPDATE' and old.in_weight is not distinct from new.in_weight) then return new; end if;
  select * into prev from prod_steps where order_id = new.order_id and step < new.step order by step desc limit 1;
  if prev.out_weight is null or prev.out_weight <= 0 then return new; end if;
  new.in_gap := round(prev.out_weight - new.in_weight, 3);
  if new.in_gap > prev.out_weight * pct / 100 then
    select * into po from prod_orders where id = new.order_id;
    select name into nm from items where id = po.item_id;
    select name into secn from locations where id = new.section_id;
    select name into prevn from locations where id = prev.section_id;
    for u in select p.id from profiles p where p.active and p.deleted_at is null and coalesce(p.is_test, false) = false
             and (p.is_owner or exists (select 1 from grants g where g.user_id = p.id and g.perm in ('prod.orders') and (g.until is null or g.until >= current_date))) loop
      perform staff_note(u.id, '⚖️ فرق في التسليم بين الأقسام',
        'أمر #' || po.no || ' (' || coalesce(nm, '') || '): ' || coalesce(prevn, '') || ' سلّم ' || prev.out_weight || ' كجم، و' || coalesce(secn, '') || ' استلم ' || new.in_weight || ' كجم — ناقص ' || new.in_gap || ' كجم.');
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists prod_steps_gap on public.prod_steps;
create trigger prod_steps_gap before insert or update of in_weight on public.prod_steps for each row execute function public.prod_steps_gap();

-- هالك الأقسام المستني استلام في التسكين (آخر ٧ أيام)
create or replace function public.putaway_waste_pending() returns table (order_id bigint, step int, no bigint, item_id bigint, item text, section text, waste numeric, reason text, ended_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.order_id, s.step, po.no::bigint, po.item_id, i.name, l.name, s.waste, s.waste_reason, s.ended_at
  from prod_steps s join prod_orders po on po.id = s.order_id join items i on i.id = po.item_id left join locations l on l.id = s.section_id
  where s.waste > 0 and s.waste_received_at is null and s.ended_at > now() - interval '7 days' and putaway_ok()
  order by s.ended_at
$$;

create or replace function public.putaway_waste_receive(p_order bigint, p_step int, p_qty numeric, p_to text) returns void
language plpgsql security definer set search_path = public as $$
declare s prod_steps; po prod_orders; dst locations; secn text;
begin
  if not putaway_ok() then raise exception 'محتاج صلاحية التسكين'; end if;
  select * into s from prod_steps where order_id = p_order and step = p_step for update;
  if s.order_id is null or coalesce(s.waste, 0) <= 0 then raise exception 'مفيش هالك متسجّل للخطوة دي'; end if;
  if s.waste_received_at is not null then raise exception 'الهالك ده اتستلم قبل كده'; end if;
  if coalesce(p_qty, 0) <= 0 then raise exception 'اكتب الوزن اللي استلمته'; end if;
  select * into dst from locations where id = coalesce(nullif(p_to, ''), 'donate');
  if dst.id is null or not in_factory(dst.id) or dst.id = 'factory' then raise exception 'اختار مخزن الهالك'; end if;
  select * into po from prod_orders where id = p_order;
  select name into secn from locations where id = s.section_id;
  insert into stock_moves (item_id, location_id, qty, kind, reason, ref, by)
  values (po.item_id, dst.id, round(p_qty, 3), 'production',
          'هالك من ' || coalesce(secn, s.section_id) || ' — أمر #' || po.no || coalesce(' (' || s.waste_reason || ')', '')
            || case when abs(p_qty - s.waste) > 0.0005 then ' — القسم كتب ' || s.waste || ' كجم' else '' end,
          'PUT-WASTE:' || s.section_id, auth.uid());
  update prod_steps set waste_received = round(p_qty, 3), waste_received_at = now(), waste_received_by = auth.uid() where order_id = p_order and step = p_step;
end $$;
