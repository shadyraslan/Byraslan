-- ============ 0085 صلاحية الخامات (شادي ١٠ ديسمبر: «بالترتيب» — البند الرابع) ============
-- اللوط بيتسجّل وقت الاستلام بتاريخ صلاحيته. اللي فاضل من كل لوط بيتحسب «الأقدم يتصرف الأول»: رصيد الصنف في المخزن بيتوزّع على
-- أحدث اللوطات، والباقي (الأقدم) يبقى اتصرف. اللوط اللي فاضل منه حاجة وصلاحيته خلصت أو هتخلص خلال raw_warn_days (٣ أيام)
-- بيظهر في «صلاحية الخامات» ويتبعت عنه إشعار كل يوم الصبح. ومن الصفحة يتحوّل هالك (− من مخزنه، kind waste).

update settings set value = value || '{"raw_warn_days": 3}'::jsonb where key = 'expiry' and not (value ? 'raw_warn_days');

create or replace function public.raw_lots_expiring(p_days int default null) returns table (
  code text, item_id bigint, item text, unit text, location_id text, store text, supplier text, expires date, days_left int, received numeric, remaining numeric, cost numeric)
language sql stable security definer set search_path = public as $$
  with cfg as (select coalesce(p_days, (select (value->>'raw_warn_days')::int from settings where key = 'expiry'), 3) d),
  lt as (
    select l.*, i.name iname, i.unit, coalesce(s.qty, 0) stock,
      coalesce(sum(l.qty) over (partition by l.item_id, l.location_id order by l.at desc, l.code desc rows between unbounded preceding and 1 preceding), 0) newer
    from lots l join items i on i.id = l.item_id
    left join (select item_id, location_id, sum(qty) qty from stock_moves group by 1, 2) s on s.item_id = l.item_id and s.location_id = l.location_id
    where coalesce(l.status, '') not in ('recalled')
  )
  select lt.code, lt.item_id, lt.iname, lt.unit, lt.location_id, loc.name, sp.name, lt.expires, (lt.expires - current_date)::int, lt.qty,
    round(least(lt.qty, greatest(lt.stock - lt.newer, 0)), 3), lt.cost
  from lt left join locations loc on loc.id = lt.location_id left join suppliers sp on sp.id = lt.supplier_id
  where lt.expires is not null and lt.expires <= current_date + (select d from cfg) and least(lt.qty, greatest(lt.stock - lt.newer, 0)) > 0.0005
    and (is_owner() or has_read('stock.view') or has_read('stock.waste') or has_read('purchase.edit') or has_read('prod.orders'))
  order by lt.expires, lt.iname
$$;

create or replace function public.raw_lot_waste(p_code text, p_qty numeric, p_reason text default '') returns void
language plpgsql security definer set search_path = public as $$
declare l lots; r record;
begin
  if not (is_owner() or has_perm('stock.waste')) then raise exception 'محتاج صلاحية تحويل لهالك'; end if;
  select * into l from lots where code = p_code;
  if l.code is null then raise exception 'اللوط مش موجود'; end if;
  select * into r from raw_lots_expiring(36500) x where x.code = p_code;
  if coalesce(p_qty, 0) <= 0 then raise exception 'اكتب الكمية'; end if;
  if r.remaining is not null and p_qty > r.remaining + 0.0005 then raise exception 'الكمية أكبر من اللي فاضل من اللوط (% %)', r.remaining, r.unit; end if;
  insert into stock_moves (item_id, location_id, qty, kind, reason, ref, unit_cost, by)
  values (l.item_id, l.location_id, -round(p_qty, 3), 'waste', 'صلاحية خامة خلصت — لوط ' || l.code || coalesce(nullif(' — ' || trim(p_reason), ' — '), ''), 'LOT-' || l.code, l.cost, auth.uid());
end $$;

create or replace function public.raw_expiry_notify() returns int language plpgsql security definer set search_path = public as $$
declare u record; n int := 0; body text; cnt int;
begin
  if not coalesce((select (value->>'notify')::boolean from settings where key = 'expiry'), true) then return 0; end if;
  select string_agg('• ' || item || ' — ' || remaining || ' ' || unit || ' في ' || coalesce(store, location_id) || ' — '
           || case when days_left < 0 then 'خلصت من ' || (-days_left) || ' يوم' when days_left = 0 then 'بتخلص النهارده' else 'باقي ' || days_left || ' يوم' end,
           E'\n' order by expires), count(*) into body, cnt
  from raw_lots_expiring(null);
  if body is null then return 0; end if;
  for u in select p.id from profiles p where p.active and p.deleted_at is null and coalesce(p.is_test, false) = false
           and (p.is_owner or exists (select 1 from grants g where g.user_id = p.id and g.perm in ('stock.waste','purchase.edit','prod.orders') and (g.until is null or g.until >= current_date))) loop
    perform staff_note(u.id, '⏳ خامات صلاحيتها خلصت أو قربت', body || E'\nافتح «صلاحية الخامات»: /stock/expiry/raw');
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.raw_expiry_notify() from public, anon, authenticated;

do $$ begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'raw-expiry-notify';
  perform cron.schedule('raw-expiry-notify', '23 6 * * *', $c$select public.raw_expiry_notify()$c$);
exception when others then raise notice 'cron: %', sqlerrm; end $$;
