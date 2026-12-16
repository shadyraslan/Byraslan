-- 0106: صفحة الأسعار كانت بتجيب أول ١٠٠٠ صنف و١٠٠٠ سعر بس (حد الـAPI) — العدّ والنقل بقوا في الداتابيز.
create or replace function public.price_gaps(p_channel text default 'direct') returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'no_app', (select count(distinct d.item_id) from prices d join items i on i.id = d.item_id and i.active and i.deleted_at is null
               where d.channel = 'direct' and not exists (select 1 from prices a where a.channel = 'app' and a.item_id = d.item_id and a.location_id = d.location_id)),
    'no_price', (select count(*) from items i where i.active and i.deleted_at is null and i.kind not in ('pack', 'mix')
               and not exists (select 1 from prices p where p.item_id = i.id and p.channel = p_channel)))
  where is_staff()
$$;

create or replace function public.items_without_price(p_channel text, p_offset int default 0, p_limit int default 150) returns jsonb
language sql stable security definer set search_path = public as $$
  with x as (select i.id, i.name from items i where i.active and i.deleted_at is null and i.kind not in ('pack', 'mix')
             and not exists (select 1 from prices p where p.item_id = i.id and p.channel = p_channel))
  select jsonb_build_object('total', (select count(*) from x),
    'ids', coalesce((select jsonb_agg(id) from (select id from x order by name, id offset greatest(p_offset, 0) limit least(greatest(p_limit, 1), 500)) y), '[]'::jsonb))
  where is_staff()
$$;

create or replace function public.prices_copy_direct_to_app() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not has_perm('prices.edit') then raise exception 'تحتاج صلاحية الأسعار'; end if;
  insert into prices (item_id, location_id, channel, price, updated_by, updated_at)
    select d.item_id, d.location_id, 'app', d.price, auth.uid(), now() from prices d
    where d.channel = 'direct' and not exists (select 1 from prices a where a.channel = 'app' and a.item_id = d.item_id and a.location_id = d.location_id)
  on conflict (item_id, location_id, channel) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function public.price_gaps(text) from anon;
revoke execute on function public.items_without_price(text, int, int) from anon;
revoke execute on function public.prices_copy_direct_to_app() from anon;
