create index if not exists idx_shifts_opened_at_id
  on public.shifts (opened_at desc, id desc);

create or replace function public.shift_management_report(
  p_from date,
  p_to date,
  p_location text default null,
  p_cashier uuid default null,
  p_status text default 'all',
  p_search text default '',
  p_reconcile text default 'all',
  p_sort text default 'opened',
  p_desc boolean default true,
  p_page integer default 1,
  p_page_size integer default 25
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if auth.uid() is null or not (public.has_perm('acc.view') or public.has_perm('pos.shift')) then
    raise exception 'محتاج صلاحية عرض الورديات';
  end if;
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'فترة التاريخ غير صحيحة';
  end if;
  if p_status not in ('all', 'open', 'closed')
    or p_reconcile not in ('all', 'short', 'over', 'match')
    or p_sort not in ('opened', 'sales', 'diff')
    or p_page < 1 or p_page_size < 1 or p_page_size > 50 then
    raise exception 'فلاتر الورديات غير صحيحة';
  end if;

  return (
    with filtered as (
      select
        sh.id, sh.location_id, loc.name as location_name, sh.cashier,
        prof.name as cashier_name, sh.opened_at, sh.closed_at,
        sh.opening_cash, sh.counted_cash, sh.expected_cash, sh.status
      from public.shifts sh
      left join public.locations loc on loc.id = sh.location_id
      left join public.profiles prof on prof.id = sh.cashier
      where sh.opened_at >= (p_from::timestamp at time zone 'Africa/Cairo')
        and sh.opened_at < ((p_to + 1)::timestamp at time zone 'Africa/Cairo')
        and (p_location is null or sh.location_id = p_location)
        and (p_cashier is null or sh.cashier = p_cashier)
        and (p_status = 'all' or sh.status = p_status)
        and (
          coalesce(trim(p_search), '') = ''
          or (trim(p_search) ~ '^[0-9]+$' and sh.id::text = trim(p_search))
          or prof.name ilike '%' || trim(p_search) || '%'
        )
    ),
    sales_by_shift as (
      select
        s.shift_id,
        count(*)::bigint as invoice_count,
        coalesce(sum(s.subtotal), 0)::numeric as sales_subtotal,
        coalesce(sum(s.discount), 0)::numeric as sales_discount,
        coalesce(sum(s.total), 0)::numeric as sales_total,
        coalesce(sum(s.paid_cash), 0)::numeric as cash_gross,
        coalesce(sum(s.change), 0)::numeric as cash_change,
        coalesce(sum(s.paid_cash - s.change), 0)::numeric as cash_net,
        coalesce(sum(s.paid_card), 0)::numeric as card_total
      from public.sales s
      join filtered f on f.id = s.shift_id
      group by s.shift_id
    ),
    expenses_by_shift as (
      select
        e.shift_id,
        coalesce(sum(e.amount) filter (where e.status <> 'rejected'), 0)::numeric as shift_expenses
      from public.expenses e
      join filtered f on f.id = e.shift_id
      where e.paid_from = 'shift' and public.has_perm('acc.view')
      group by e.shift_id
    ),
    enriched as (
      select
        f.*,
        coalesce(s.invoice_count, 0) as invoice_count,
        coalesce(s.sales_subtotal, 0) as sales_subtotal,
        coalesce(s.sales_discount, 0) as sales_discount,
        coalesce(s.sales_total, 0) as sales_total,
        coalesce(s.cash_gross, 0) as cash_gross,
        coalesce(s.cash_change, 0) as cash_change,
        coalesce(s.cash_net, 0) as cash_net,
        coalesce(s.card_total, 0) as card_total,
        coalesce(e.shift_expenses, 0) as shift_expenses,
        case when f.status = 'closed' and f.counted_cash is not null and f.expected_cash is not null
          then f.counted_cash - f.expected_cash end as difference
      from filtered f
      left join sales_by_shift s on s.shift_id = f.id
      left join expenses_by_shift e on e.shift_id = f.id
    ),
    selected as (
      select * from enriched e
      where p_reconcile = 'all'
        or (p_reconcile = 'short' and e.difference < 0)
        or (p_reconcile = 'over' and e.difference > 0)
        or (p_reconcile = 'match' and e.difference = 0)
    ),
    summary as (
      select
        count(*)::bigint as shift_count,
        count(*) filter (where status = 'open')::bigint as open_count,
        count(*) filter (where status = 'closed')::bigint as closed_count,
        coalesce(sum(invoice_count), 0)::bigint as invoice_count,
        coalesce(sum(sales_subtotal), 0)::numeric as sales_subtotal,
        coalesce(sum(sales_discount), 0)::numeric as sales_discount,
        coalesce(sum(sales_total), 0)::numeric as sales_total,
        coalesce(sum(cash_net), 0)::numeric as cash_net,
        coalesce(sum(card_total), 0)::numeric as card_total,
        coalesce(sum(shift_expenses), 0)::numeric as shift_expenses,
        coalesce(sum(-difference) filter (where difference < 0), 0)::numeric as shortage_total,
        coalesce(sum(difference) filter (where difference > 0), 0)::numeric as overage_total,
        count(*) filter (where difference <> 0)::bigint as mismatch_count
      from selected
    ),
    page_rows as (
      select * from selected e
      order by
        case when p_sort = 'opened' and p_desc then e.opened_at end desc nulls last,
        case when p_sort = 'opened' and not p_desc then e.opened_at end asc nulls last,
        case when p_sort = 'sales' and p_desc then e.sales_total end desc nulls last,
        case when p_sort = 'sales' and not p_desc then e.sales_total end asc nulls last,
        case when p_sort = 'diff' and p_desc then abs(e.difference) end desc nulls last,
        case when p_sort = 'diff' and not p_desc then abs(e.difference) end asc nulls last,
        e.id desc
      limit p_page_size
      offset (p_page - 1) * p_page_size
    )
    select jsonb_build_object(
      'summary', to_jsonb(summary),
      'rows', coalesce(
        (select jsonb_agg(to_jsonb(page_rows)) from page_rows),
        '[]'::jsonb
      )
    )
    from summary
  );
end
$$;

revoke execute on function public.shift_management_report(
  date, date, text, uuid, text, text, text, text, boolean, integer, integer
) from public, anon;
grant execute on function public.shift_management_report(
  date, date, text, uuid, text, text, text, text, boolean, integer, integer
) to authenticated;
