-- تنبيه فوري «سعر تحت التكلفة» (شادي ٦ ديسمبر)
-- أي سعر يتحط أقل من تكلفة الصنف، أو عرض سعره أقل من التكلفة، أو تكلفة الصنف تعلى بعد استلام فتعدّي سعره،
-- بيتسجل في below_cost_alerts، وكل ٥ دقايق بيتبعت إشعار واحد مجمّع (staff_note) للمالك وللي معاه
-- صلاحية الحسابات أو الأرباح أو الأسعار أو اعتماد العروض. التفاصيل في /accounts/below-cost.

create table if not exists below_cost_alerts (
  id bigserial primary key, item_id bigint not null references items(id), location_id text, channel text,
  price numeric, cost numeric, source text not null, by uuid, at timestamptz not null default now(), sent_at timestamptz
);
create index if not exists below_cost_alerts_unsent on below_cost_alerts(at) where sent_at is null;
alter table below_cost_alerts enable row level security;
drop policy if exists below_cost_alerts_read on below_cost_alerts;
create policy below_cost_alerts_read on below_cost_alerts for select using (below_cost_ok());

-- سعر الفرع/التطبيق
create or replace function prices_below_cost_trg() returns trigger language plpgsql security definer set search_path = public as $$
declare c numeric;
begin
  select cost into c from items where id = new.item_id and active and deleted_at is null;
  if coalesce(c, 0) > 0 and new.price < c and (tg_op = 'INSERT' or old.price is distinct from new.price) then
    insert into below_cost_alerts(item_id, location_id, channel, price, cost, source, by) values (new.item_id, new.location_id, new.channel, new.price, c, 'سعر', auth.uid());
  end if;
  return null;
end $$;
drop trigger if exists prices_below_cost on prices;
create trigger prices_below_cost after insert or update of price on prices for each row execute function prices_below_cost_trg();

-- سعر عرض في مهرجان
create or replace function campaign_prices_below_cost_trg() returns trigger language plpgsql security definer set search_path = public as $$
declare c numeric; nm text;
begin
  select cost into c from items where id = new.item_id and deleted_at is null;
  if coalesce(c, 0) > 0 and new.offer_price < c and (tg_op = 'INSERT' or old.offer_price is distinct from new.offer_price) then
    select name into nm from campaigns where id = new.campaign_id;
    insert into below_cost_alerts(item_id, location_id, channel, price, cost, source, by) values (new.item_id, new.location_id, new.channel, new.offer_price, c, 'عرض: ' || coalesce(nm, ''), auth.uid());
  end if;
  return null;
end $$;
drop trigger if exists campaign_prices_below_cost on campaign_prices;
create trigger campaign_prices_below_cost after insert or update of offer_price on campaign_prices for each row execute function campaign_prices_below_cost_trg();

-- التكلفة علت (استلام بسعر أعلى أو أمر إنتاج) فعدّت سعر البيع
create or replace function items_cost_below_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.cost, 0) > coalesce(old.cost, 0) and new.active and new.deleted_at is null then
    insert into below_cost_alerts(item_id, location_id, channel, price, cost, source)
     select new.id, p.location_id, p.channel, p.price, new.cost, 'التكلفة علت' from prices p
      where p.item_id = new.id and p.price < new.cost and p.price >= coalesce(old.cost, 0);
  end if;
  return null;
end $$;
drop trigger if exists items_cost_below on items;
create trigger items_cost_below after update of cost on items for each row execute function items_cost_below_trg();

-- كل ٥ دقايق: إشعار واحد لكل شخص فيه أول ٥ أصناف وعددهم
create or replace function below_cost_alert_tick() returns int language plpgsql security definer set search_path = public as $$
declare n int; body text; u record;
begin
  select count(distinct item_id) into n from below_cost_alerts where sent_at is null;
  if coalesce(n, 0) = 0 then return 0; end if;
  select string_agg(line, E'\n') into body from (
    select format('• %s: %s ج والتكلفة %s ج (%s)', i.name, trim(to_char(a.price, 'FM999999990.##')), trim(to_char(a.cost, 'FM999999990.##')), a.source) line
    from (select distinct on (item_id) * from below_cost_alerts where sent_at is null order by item_id, at desc) a join items i on i.id = a.item_id
    order by (a.cost - a.price) / a.cost desc limit 5) x;
  if n > 5 then body := body || E'\n' || format('و%s صنف تاني', n - 5); end if;
  body := body || E'\nالتفاصيل: /accounts/below-cost';
  for u in select p.id from profiles p where p.active and not coalesce(p.is_test, false)
            and (p.is_owner or exists (select 1 from grants g where g.user_id = p.id and g.perm in ('acc.view', 'acc.pnl', 'prices.edit', 'promo.approve') and (g.until is null or g.until >= current_date))) loop
    perform staff_note(u.id, format('⚠️ %s صنف سعره بقى أقل من تكلفته', n), body);
  end loop;
  update below_cost_alerts set sent_at = now() where sent_at is null;
  return n;
end $$;

select cron.unschedule('below-cost-alert') where exists (select 1 from cron.job where jobname = 'below-cost-alert');
select cron.schedule('below-cost-alert', '*/5 * * * *', 'select public.below_cost_alert_tick()');
