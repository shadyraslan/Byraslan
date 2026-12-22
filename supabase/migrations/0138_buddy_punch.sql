-- 0138 (شادي ٢٢ ديسمبر): اللي موبايله فاصل يسجّل حضور/انصراف من موبايل زميل أو تابلت الفرع،
-- من غير ما يدخل على حسابه: يختار اسمه + رقمه السري (٤ أرقام) + سيلفي. مفيش تعديل يدوي من الموارد البشرية.
create table if not exists att_pins (
  user_id uuid primary key references profiles(id),
  pin_hash text not null,
  set_at timestamptz not null default now(),
  tries int not null default 0,
  locked_until timestamptz
);
alter table att_pins enable row level security;
alter table attendance add column if not exists via_user uuid references profiles(id);

create or replace function my_att_pin()
returns jsonb language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object('set', exists (select 1 from att_pins where user_id = auth.uid()))
$$;

create or replace function set_att_pin(p_pin text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then raise exception 'سجّل دخول الأول'; end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4}$' then raise exception 'الرقم السري لازم يبقى ٤ أرقام'; end if;
  if p_pin ~ '^(.)\1{3}$' or p_pin in ('1234', '4321', '0123', '9876') then raise exception 'اختار رقم أصعب من كده'; end if;
  insert into att_pins (user_id, pin_hash) values (auth.uid(), crypt(p_pin, gen_salt('bf')))
    on conflict (user_id) do update set pin_hash = excluded.pin_hash, set_at = now(), tries = 0, locked_until = null;
end $$;

-- أسماء الزملاء للاختيار (نفس الفرع الأول)
create or replace function buddy_list()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'job', p.job, 'loc', l.name, 'pin', exists (select 1 from att_pins x where x.user_id = p.id))
           order by (p.home_loc is not distinct from me.home_loc) desc, p.name), '[]')
  from profiles p left join locations l on l.id = p.home_loc, (select home_loc from profiles where id = auth.uid()) me
  where p.active and not p.is_test and not p.is_owner and coalesce(p.demo, false) = false and p.id <> auth.uid() and p.deleted_at is null
    and exists (select 1 from employee_pay e where e.user_id = p.id)
$$;

create or replace function buddy_punch(p_user uuid, p_pin text, p_kind text, p_lat float8, p_lng float8, p_acc float8, p_selfie text, p_model text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare helper uuid := auth.uid(); k att_pins; old_claims text; r jsonb; v_dev text; hname text; tname text;
begin
  if helper is null or not exists (select 1 from profiles where id = helper and active) then raise exception 'سجّل دخول الأول'; end if;
  if p_user = helper then raise exception 'سجّل لنفسك من زرار الحضور العادي'; end if;
  if coalesce(p_selfie, '') = '' then raise exception 'لازم سيلفي للزميل'; end if;
  select name into hname from profiles where id = helper;
  select name into tname from profiles where id = p_user and active;
  if tname is null then raise exception 'الموظف ده مش موجود'; end if;
  select * into k from att_pins where user_id = p_user for update;
  if not found then raise exception '% لسه ما عملش رقم سري — يعمله من تطبيقه لما موبايله يشتغل', tname; end if;
  if k.locked_until > now() then raise exception 'الرقم السري اتقفل بعد محاولات غلط — جرّب بعد % دقيقة', ceil(extract(epoch from (k.locked_until - now())) / 60); end if;
  if crypt(coalesce(p_pin, ''), k.pin_hash) <> k.pin_hash then
    update att_pins set tries = tries + 1, locked_until = case when tries + 1 >= 5 then now() + interval '15 minutes' end where user_id = p_user;
    if k.tries + 1 >= 5 then
      perform staff_note(p_user, '⚠️ محاولات على رقمك السري', format('حد حاول يسجّل حضور باسمك من موبايل %s بالرقم السري غلط ٥ مرات. الرقم اتقفل ١٥ دقيقة.', hname));
    end if;
    -- مش raise عشان عدّاد المحاولات يتحفظ
    return jsonb_build_object('error', case when k.tries + 1 >= 5 then 'الرقم السري غلط — اتقفل ١٥ دقيقة' else 'الرقم السري غلط (فاضل ' || (5 - (k.tries + 1)) || ' محاولات)' end);
  end if;
  update att_pins set tries = 0, locked_until = null where user_id = p_user;
  select device_id into v_dev from staff_devices where user_id = p_user;
  old_claims := current_setting('request.jwt.claims', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  begin
    r := staff_punch(p_kind, p_lat, p_lng, p_acc, p_selfie, v_dev, p_model, null);
  exception when others then
    perform set_config('request.jwt.claims', coalesce(old_claims, ''), true);
    raise;
  end;
  perform set_config('request.jwt.claims', coalesce(old_claims, ''), true);
  update attendance set via_user = helper, flags = flags || ('من موبايل ' || hname) where id = (r->>'id')::bigint;
  perform staff_note(p_user, case when p_kind = 'out' then 'اتسجّل انصرافك من موبايل زميل' else 'اتسجّل حضورك من موبايل زميل' end,
    format('اتسجّل من موبايل %s الساعة %s. لو مش إنت كلّم مديرك فورًا.', hname, t12ar((now() at time zone 'Africa/Cairo')::time)));
  return r || jsonb_build_object('name', tname, 'flags', coalesce(r->'flags', '[]'::jsonb) || to_jsonb('من موبايل ' || hname));
end $$;
revoke all on function my_att_pin(), set_att_pin(text), buddy_list(), buddy_punch(uuid, text, text, float8, float8, float8, text, text) from public, anon;
grant execute on function my_att_pin(), set_att_pin(text), buddy_list(), buddy_punch(uuid, text, text, float8, float8, float8, text, text) to authenticated;
