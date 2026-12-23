-- 0148 (شادي ٢٣ ديسمبر): العارضة ما تعدّيش الـ ٧ أيام (ولا رصيد السنوي اللي فاضل، لأنها جزء منه) — وقت الطلب ووقت الموافقة.
create or replace function leave_casual_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare cap numeric := coalesce((select (value->>'casual')::numeric from settings where key = 'hr.leave'), 7);
        y0 date; y1 date; used numeric; days numeric; left_ numeric;
begin
  if new.kind <> 'casual' or new.status in ('rejected', 'cancelled') then return new; end if;
  if tg_op = 'UPDATE' and not (new.status = 'approved' and old.status is distinct from 'approved') then return new; end if;
  y0 := date_trunc('year', new.from_date)::date; y1 := (y0 + interval '1 year' - interval '1 day')::date;
  days := coalesce(new.to_date, new.from_date) - new.from_date + 1;
  select coalesce(sum(least(to_date, y1) - greatest(from_date, y0) + 1), 0) into used from leave_requests
   where user_id = new.user_id and kind = 'casual' and status = 'approved' and id is distinct from new.id and to_date >= y0 and from_date <= y1;
  left_ := least(cap - used, annual_left(new.user_id, new.from_date) + case when tg_op = 'UPDATE' and old.status = 'approved' then days else 0 end);
  if days > left_ then
    raise exception 'العارضة اللي فاضلة % يوم بس (من % في السنة، ومن رصيد السنوي)', greatest(left_, 0), cap;
  end if;
  return new;
end $$;
create or replace trigger leave_casual_guard before insert or update of status on leave_requests for each row execute function leave_casual_guard();
