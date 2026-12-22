-- 0141 (شادي ٢٣ ديسمبر): سجل الإجازات لكل موظف. العارضة (٧ أيام) جزء من السنوي: بتتخصم من الـ ٢١.
create or replace function annual_left(p_user uuid, p_on date default null)
returns numeric language plpgsql stable security definer set search_path = public as $$
declare lv jsonb := (select value from settings where key = 'hr.leave'); t date := coalesce(p_on, (now() at time zone 'Africa/Cairo')::date);
        y0 date := date_trunc('year', t)::date; y1 date; hd date; ent numeric; v_loc text; fb numeric; used numeric;
begin
  y1 := (y0 + interval '1 year' - interval '1 day')::date;
  select hire_date into hd from employee_pay where user_id = p_user;
  select home_loc into v_loc from profiles where id = p_user;
  ent := case when hd is not null and hd > (t - interval '1 year')::date then coalesce((lv->>'first_year')::numeric, 15) else coalesce((lv->>'annual')::numeric, 21) end;
  select count(*) into fb from company_days c where c.kind = 'from_balance' and not c.cancelled and c.day between y0 and y1 and day_applies(c, p_user, v_loc);
  select coalesce(sum(least(to_date, y1) - greatest(from_date, y0) + 1), 0) into used from leave_requests
   where user_id = p_user and status = 'approved' and kind in ('annual', 'casual') and to_date >= y0 and from_date <= y1;
  return ent - fb - used;
end $$;

create or replace function leave_book(p_user uuid default null, p_year int default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := coalesce(p_user, auth.uid()); y int := coalesce(p_year, extract(year from (now() at time zone 'Africa/Cairo'))::int);
        y0 date := make_date(y, 1, 1); y1 date := make_date(y, 12, 31); lv jsonb := (select value from settings where key = 'hr.leave');
        hd date; ent numeric; fb numeric; v_loc text; left_ numeric; cas numeric; ann numeric; cap numeric := coalesce((lv->>'casual')::numeric, 7);
begin
  if not (u = auth.uid() or manages(u) or has_read('hr.view') or exists (select 1 from profiles where id = auth.uid() and is_owner)) then raise exception 'مش مسموح'; end if;
  select hire_date into hd from employee_pay where user_id = u;
  select home_loc into v_loc from profiles where id = u;
  ent := case when hd is not null and hd > (y1 - interval '1 year')::date then coalesce((lv->>'first_year')::numeric, 15) else coalesce((lv->>'annual')::numeric, 21) end;
  select count(*) into fb from company_days c where c.kind = 'from_balance' and not c.cancelled and c.day between y0 and y1 and day_applies(c, u, v_loc);
  select coalesce(sum(least(to_date, y1) - greatest(from_date, y0) + 1) filter (where kind = 'annual'), 0),
         coalesce(sum(least(to_date, y1) - greatest(from_date, y0) + 1) filter (where kind = 'casual'), 0)
    into ann, cas from leave_requests where user_id = u and status = 'approved' and kind in ('annual', 'casual') and to_date >= y0 and from_date <= y1;
  left_ := ent - fb - ann - cas;
  return jsonb_build_object('year', y, 'entitled', ent, 'company_days', fb, 'annual_used', ann, 'casual_used', cas, 'casual_cap', cap,
    'left', left_, 'casual_left', greatest(least(cap - cas, left_), 0),
    'sick_days', (select coalesce(sum(least(to_date, y1) - greatest(from_date, y0) + 1), 0) from leave_requests where user_id = u and status = 'approved' and kind = 'sick' and to_date >= y0 and from_date <= y1),
    'unpaid_days', (select coalesce(sum(least(to_date, y1) - greatest(from_date, y0) + 1), 0) from leave_requests where user_id = u and status = 'approved' and kind = 'unpaid' and to_date >= y0 and from_date <= y1),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind,
        'label', case when r.auto_rest then 'راحة' else case r.kind when 'annual' then 'سنوي' when 'casual' then 'عارضة' when 'sick' then 'مرضي' when 'unpaid' then 'بدون مرتب' else r.kind end end,
        'from', r.from_date, 'to', r.to_date, 'days', coalesce(r.to_date, r.from_date) - r.from_date + 1, 'status', r.status,
        'by', (select name from profiles where id = r.decided_by), 'note', coalesce(r.decision_note, r.note)) order by r.from_date desc)
      from leave_requests r where r.user_id = u and r.kind in ('annual', 'casual', 'sick', 'unpaid') and r.status in ('approved', 'pending', 'rejected')
        and r.to_date >= y0 and r.from_date <= y1), '[]'::jsonb));
end $$;
revoke all on function leave_book(uuid, int) from public, anon;
grant execute on function leave_book(uuid, int) to authenticated;
