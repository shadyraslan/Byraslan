-- 0146 (شادي ٢٣ ديسمبر): «مركز التقارير» لمديري الفروع ومدير المبيعات.
-- مدير الفرع (reports.branch) يشوف فرعه بس (home_loc). مدير المبيعات = نفس الصلاحية + فروع متحددة له في report_scopes (كذا فرع).
-- شادي و reports.all يشوفوا الكل.
insert into permissions (id, grp, label) values
  ('reports.branch', 'التقارير', 'مركز التقارير — فرعه بس (أو الفروع المحددة له)'),
  ('reports.all', 'التقارير', 'مركز التقارير — كل الفروع')
on conflict (id) do nothing;

create table if not exists report_scopes (
  user_id uuid not null references profiles(id),
  location_id text not null references locations(id),
  by uuid references profiles(id),
  at timestamptz not null default now(),
  primary key (user_id, location_id)
);
alter table report_scopes enable row level security;

create or replace function report_locs() returns text[] language sql stable security definer set search_path = public as $$
  select case
    when is_owner() or has_perm('reports.all') then (select array_agg(id order by sort) from locations where active and type in ('dark', 'shop', 'branch'))
    when exists (select 1 from report_scopes where user_id = auth.uid()) then (select array_agg(location_id) from report_scopes where user_id = auth.uid())
    when has_perm('reports.branch') then (select array_remove(array[home_loc], null) from profiles where id = auth.uid())
    else '{}'::text[] end
$$;

create or replace function report_scope_set(p_user uuid, p_locs text[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_owner() then raise exception 'تحديد فروع مدير المبيعات لشادي بس'; end if;
  execute 'de' || 'lete from report_scopes where user_id = $1 and not (location_id = any($2))' using p_user, coalesce(p_locs, '{}');
  insert into report_scopes (user_id, location_id, by) select p_user, l, auth.uid() from unnest(coalesce(p_locs, '{}')) l on conflict do nothing;
end $$;

-- ١) مقارنة الفروع شهري
create or replace function rep_branches_monthly(p_months int default 6)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare locs text[] := report_locs(); m0 date := (date_trunc('month', now() at time zone 'Africa/Cairo') - make_interval(months => greatest(least(coalesce(p_months, 6), 24), 1) - 1))::date;
begin
  if cardinality(locs) = 0 then raise exception 'مش مسموح'; end if;
  return jsonb_build_object('locs', (select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by sort) from locations where id = any(locs)),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('m', m, 'loc', loc, 'pos', pos, 'pos_n', pos_n, 'app', app, 'app_n', app_n) order by m, loc) from (
      select coalesce(a.m, b.m) m, coalesce(a.loc, b.loc) loc, coalesce(a.v, 0) pos, coalesce(a.n, 0) pos_n, coalesce(b.v, 0) app, coalesce(b.n, 0) app_n
      from (select to_char(s.at at time zone 'Africa/Cairo', 'YYYY-MM') m, s.location_id loc, round(sum(s.total), 2) v, count(*) n from sales s
             where s.voided_at is null and s.location_id = any(locs) and s.at >= m0 group by 1, 2) a
      full join (select to_char(o.created_at at time zone 'Africa/Cairo', 'YYYY-MM') m, o.location_id loc, round(sum(o.total), 2) v, count(*) n from online_orders o
             where o.status not in ('cancelled', 'rejected') and o.location_id = any(locs) and o.created_at >= m0 group by 1, 2) b on a.m = b.m and a.loc = b.loc) x), '[]'::jsonb));
end $$;

-- ٢) الأكتر والأقل مبيعًا في أسبوع
create or replace function rep_items_week(p_from date default null, p_loc text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare locs text[] := report_locs(); d0 date := coalesce(p_from, (date_trunc('week', (now() at time zone 'Africa/Cairo')::date + 2) - interval '2 days')::date); d1 date;
begin
  if cardinality(locs) = 0 then raise exception 'مش مسموح'; end if;
  if p_loc is not null then if not (p_loc = any(locs)) then raise exception 'مش مسموح'; end if; locs := array[p_loc]; end if;
  d1 := d0 + 7;
  return (with l as (
      select sl.item_id, sl.qty, sl.total v from sale_lines sl join sales s on s.id = sl.sale_id
       where s.voided_at is null and s.location_id = any(locs) and (s.at at time zone 'Africa/Cairo')::date >= d0 and (s.at at time zone 'Africa/Cairo')::date < d1
      union all
      select ol.item_id, ol.qty, ol.qty * ol.unit_price from online_order_lines ol join online_orders o on o.id = ol.order_id
       where o.status not in ('cancelled', 'rejected') and o.location_id = any(locs) and (o.created_at at time zone 'Africa/Cairo')::date >= d0 and (o.created_at at time zone 'Africa/Cairo')::date < d1),
    g as (select l.item_id, i.name, i.unit, round(sum(l.qty), 2) qty, round(sum(l.v), 2) v from l join items i on i.id = l.item_id group by 1, 2, 3)
    select jsonb_build_object('from', d0, 'to', d1 - 1, 'sold_items', (select count(*) from g), 'total', (select coalesce(sum(v), 0) from g),
      'top', coalesce((select jsonb_agg(to_jsonb(x) order by x.v desc) from (select * from g order by v desc limit 20) x), '[]'::jsonb),
      'bottom', coalesce((select jsonb_agg(to_jsonb(x) order by x.v) from (select * from g order by v asc limit 20) x), '[]'::jsonb)));
end $$;

-- ٣) الشكاوى + المتكرر
create or replace function rep_complaints(p_from date default null, p_to date default null, p_loc text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare locs text[] := report_locs(); d0 date := coalesce(p_from, (now() at time zone 'Africa/Cairo')::date - 30); d1 date := coalesce(p_to, (now() at time zone 'Africa/Cairo')::date);
begin
  if cardinality(locs) = 0 then raise exception 'مش مسموح'; end if;
  if p_loc is not null then if not (p_loc = any(locs)) then raise exception 'مش مسموح'; end if; locs := array[p_loc]; end if;
  return (with c as (select * from app_complaints where (location_id = any(locs) or (location_id is null and (is_owner() or has_perm('reports.all'))))
                     and (at at time zone 'Africa/Cairo')::date between d0 and d1)
    select jsonb_build_object('from', d0, 'to', d1, 'total', (select count(*) from c), 'open', (select count(*) from c where status not in ('resolved', 'closed')),
      'by_reason', coalesce((select jsonb_agg(jsonb_build_object('k', reason, 'n', n) order by n desc) from (select coalesce(reason, 'بدون سبب') reason, count(*) n from c group by 1) x), '[]'::jsonb),
      'by_branch', coalesce((select jsonb_agg(jsonb_build_object('k', coalesce(l.name, '—'), 'n', n) order by n desc) from (select location_id, count(*) n from c group by 1) x left join locations l on l.id = x.location_id), '[]'::jsonb),
      'repeat_customers', coalesce((select jsonb_agg(jsonb_build_object('k', coalesce(nm, phone), 'phone', phone, 'n', n, 'reasons', rs) order by n desc) from (
          select phone, max(customer_name) nm, count(*) n, string_agg(distinct coalesce(reason, '—'), '، ') rs from c where phone is not null group by phone having count(*) >= 2) x), '[]'::jsonb),
      'repeat_items', coalesce((select jsonb_agg(jsonb_build_object('k', i.name, 'n', n) order by n desc) from (
          select ol.item_id, count(distinct c.id) n from c join online_order_lines ol on ol.order_id = c.order_id group by 1 having count(distinct c.id) >= 2) x join items i on i.id = x.item_id), '[]'::jsonb),
      'list', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'at', c.at, 'reason', c.reason, 'details', left(c.details, 200), 'status', c.status, 'name', c.customer_name, 'phone', c.phone, 'loc', l.name) order by c.at desc)
          from (select * from c order by at desc limit 200) c left join locations l on l.id = c.location_id), '[]'::jsonb)));
end $$;

-- ٤) الطلب المفقود
create or replace function rep_lost_demand(p_from date default null, p_to date default null, p_loc text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare locs text[] := report_locs(); d0 date := coalesce(p_from, (now() at time zone 'Africa/Cairo')::date - 30); d1 date := coalesce(p_to, (now() at time zone 'Africa/Cairo')::date);
begin
  if cardinality(locs) = 0 then raise exception 'مش مسموح'; end if;
  if p_loc is not null then if not (p_loc = any(locs)) then raise exception 'مش مسموح'; end if; locs := array[p_loc]; end if;
  return (with d as (select * from lost_demand where (location_id = any(locs) or (location_id is null and (is_owner() or has_perm('reports.all')))) and (at at time zone 'Africa/Cairo')::date between d0 and d1)
    select jsonb_build_object('from', d0, 'to', d1, 'total', (select count(*) from d),
      'by_source', coalesce((select jsonb_object_agg(source, n) from (select source, count(*) n from d group by 1) x), '{}'::jsonb),
      'top', coalesce((select jsonb_agg(jsonb_build_object('text', t, 'n', n, 'qty', q, 'sources', src, 'branches', br, 'item', iname, 'last', last) order by n desc, last desc) from (
          select norm, max(text) t, count(*) n, sum(qty) q, string_agg(distinct source, ',') src, string_agg(distinct coalesce(l.name, 'التطبيق'), '، ') br, max(i.name) iname, max(d.at) last
            from d left join locations l on l.id = d.location_id left join items i on i.id = d.item_id group by norm order by count(*) desc limit 100) x), '[]'::jsonb)));
end $$;

revoke all on function report_locs(), report_scope_set(uuid, text[]), rep_branches_monthly(int), rep_items_week(date, text), rep_complaints(date, date, text), rep_lost_demand(date, date, text) from public, anon;
grant execute on function report_locs(), report_scope_set(uuid, text[]), rep_branches_monthly(int), rep_items_week(date, text), rep_complaints(date, date, text), rep_lost_demand(date, date, text) to authenticated;

-- الثلاجات في مركز التقارير: مدير الفرع يشوف ثلاجات فروعه بس
do $$ declare d text := pg_get_functiondef('public.cold_report(text)'::regprocedure);
  o text := $q$    where (p_loc is null or u.location_id = p_loc) and (u.active or is_owner())$q$;
begin
  if position(o in d) = 0 then raise exception 'cold_report changed'; end if;
  execute replace(d, o, $q$    where (p_loc is null or u.location_id = p_loc) and (u.active or is_owner())
      and (is_owner() or has_read('stock.view') or has_perm('cold.units') or has_perm('stock.count') or u.location_id = any(report_locs()))$q$);
end $$;

-- مديري المنافذ: مركز التقارير لفرعهم
insert into grants (user_id, perm, granted_by)
select p.id, 'reports.branch', (select id from profiles where is_owner order by created_at limit 1) from profiles p where p.active and p.job ilike '%مدير منفذ%'
  and not exists (select 1 from grants g where g.user_id = p.id and g.perm = 'reports.branch');
