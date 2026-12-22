-- 0134 (شادي ٢٢ ديسمبر): «الحضور من أي مكان» لأي موظف ممنوع غير بموافقة شادي من تطبيقه.
-- الموارد البشرية تختار «من أي مكان خالص» → طلب بيروح لموافقات المؤسس؛ لحد ما يوافق الموظف بيفضل «فرع أو مكان متسجّل».
create table if not exists place_free_requests (
  id bigserial primary key,
  user_id uuid not null references profiles(id),
  by uuid references profiles(id),
  at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  decided_at timestamptz,
  decided_by uuid references profiles(id),
  note text
);
alter table place_free_requests enable row level security;

-- مفيش أي طريق يفعّل free_place غير موافقة المؤسس
create or replace function employee_attendance_free_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.free_place and (tg_op = 'INSERT' or not coalesce(old.free_place, false)) and coalesce(current_setting('app.free_ok', true), '') <> '1' then
    raise exception 'الحضور من أي مكان محتاج موافقة شادي من تطبيقه';
  end if;
  return new;
end $$;
create or replace trigger employee_attendance_free_guard before insert or update of free_place on employee_attendance
  for each row execute function employee_attendance_free_guard();

do $$ declare d text := pg_get_functiondef('public.att_rule_save(uuid,text,numeric,text,text[],boolean,double precision,double precision,integer,smallint[])'::regprocedure);
  o text := 'update employee_attendance set free_place = v_free where user_id = p_user;';
begin
  if position(o in d) = 0 then raise exception 'att_rule_save changed'; end if;
  execute replace(d, o, $q$if v_free then
    if not exists (select 1 from employee_attendance where user_id = p_user and free_place)
       and not exists (select 1 from place_free_requests where user_id = p_user and status = 'pending') then
      insert into place_free_requests (user_id, by) values (p_user, auth.uid());
      perform staff_note(o.id, 'موافقة مطلوبة: حضور من أي مكان', (select name from profiles where id = p_user) || ' — طلب من ' || coalesce((select name from profiles where id = auth.uid()), '')
                         || '. وافق أو ارفض من «الموافقات» في تطبيقك.')
        from profiles o where o.is_owner and o.active;
    end if;
  else
    update employee_attendance set free_place = false where user_id = p_user;
    update place_free_requests set status = 'cancelled', decided_at = now(), decided_by = auth.uid() where user_id = p_user and status = 'pending';
  end if;$q$);
end $$;

create or replace function free_place_decide(p_id bigint, p_ok boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare r place_free_requests;
begin
  if not exists (select 1 from profiles where id = auth.uid() and is_owner) then raise exception 'الموافقة دي لشادي بس'; end if;
  select * into r from place_free_requests where id = p_id and status = 'pending' for update;
  if not found then raise exception 'الطلب ده اتقفل'; end if;
  update place_free_requests set status = case when p_ok then 'approved' else 'rejected' end, decided_at = now(), decided_by = auth.uid(), note = nullif(trim(coalesce(p_note, '')), '') where id = p_id;
  if p_ok then
    perform set_config('app.free_ok', '1', true);
    insert into employee_attendance (user_id, place_mode, free_place, updated_by, updated_at) values (r.user_id, 'any', true, auth.uid(), now())
      on conflict (user_id) do update set place_mode = 'any', free_place = true, updated_by = auth.uid(), updated_at = now();
    perform set_config('app.free_ok', '', true);
  end if;
  if r."by" is not null then
    perform staff_note(r."by", case when p_ok then '✓ اتوافق: حضور من أي مكان' else '✗ اترفض: حضور من أي مكان' end,
      (select name from profiles where id = r.user_id) || coalesce(' — ' || nullif(trim(p_note), ''), ''));
  end if;
end $$;
revoke all on function free_place_decide(bigint, boolean, text) from public, anon;
grant execute on function free_place_decide(bigint, boolean, text) to authenticated;

do $$ declare d text := pg_get_functiondef('public.approval_decide(text,text,boolean,text,boolean)'::regprocedure);
  o text := $q$    else raise exception 'نوع غير معروف';$q$;
begin
  if position(o in d) = 0 then raise exception 'approval_decide changed'; end if;
  execute replace(d, o, $q$    when 'free_place' then perform free_place_decide(p_ref::bigint, p_ok, p_note);
$q$ || o);
end $$;

do $$ declare d text := pg_get_functiondef('public.my_approvals()'::regprocedure);
  o text := $q$  return (select coalesce(jsonb_agg(x order by (x->>'at')), '[]'::jsonb) from jsonb_array_elements(out) x);$q$;
begin
  if position(o in d) = 0 then raise exception 'my_approvals changed'; end if;
  execute replace(d, o, $q$  if exists (select 1 from profiles where id = auth.uid() and is_owner) then
    out := out || coalesce((select jsonb_agg(jsonb_build_object('k', 'free_place', 'ref', r.id::text, 'at', r.at, 'who', b.name,
        'title', 'حضور من أي مكان: ' || p.name, 'sub', coalesce(p.job, '') || ' · طلب من ' || coalesce(b.name, '—'),
        'note', 'هيقدر يسجّل حضور وانصراف من أي مكان، ومش هيتسجّل له انصراف لو ساب مكان الشغل (بس لو الموبايل فصل ٣٠ دقيقة).') order by r.at)
      from place_free_requests r join profiles p on p.id = r.user_id left join profiles b on b.id = r.by where r.status = 'pending'), '[]'::jsonb);
  end if;

$q$ || o);
end $$;

-- صفحة قواعد الحضور تعرف إن فيه طلب مستني
do $$ declare d text := pg_get_functiondef('public.att_rules_list()'::regprocedure);
  o text := $q$'places', coalesce(a.places, '{}'),$q$;
begin
  if position(o in d) = 0 then raise exception 'att_rules_list changed'; end if;
  execute replace(d, o, o || $q$ 'free_pending', exists (select 1 from place_free_requests f where f.user_id = p.id and f.status = 'pending'),$q$);
end $$;
