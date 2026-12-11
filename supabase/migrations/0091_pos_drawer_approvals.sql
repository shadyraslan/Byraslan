-- ============ 0091 الدرج وموافقة المدير وتقرير التلاعب ============
-- drawer_moves: إيداع / صرف من الدرج بسبب، و«فتح الدرج من غير بيع». الصرف فوق pos.drawer.out_max محتاج موافقة مدير.
-- pos_pins: رقم سري للمدير (صلاحية pos.approve) بيكتبه على جهاز الكاشير. pos_approve → توكن صالح ١٠ دقايق لنفس الكاشير.
-- pos_sync: الخصم من كاشير ماعندوش pos.discount بيعدّي لو معاه توكن موافقة «discount». المتوقع في الدرج بيشمل الإيداع والصرف.
-- shift_report: drawer_in / drawer_out / flags (إلغاءات، خصومات، مرتجعات، فتح درج من غير بيع، موافقات).
insert into permissions (id, grp, label) values ('pos.approve', 'الكاشير', 'موافقة المدير على جهاز الكاشير (خصم / صرف من الدرج) برقمه السري')
  on conflict (id) do nothing;
insert into settings (key, value) values ('pos.drawer', '{"out_max": 200}') on conflict (key) do nothing;

create table if not exists pos_pins (user_id uuid primary key references profiles(id), pin_hash text not null, updated_at timestamptz not null default now());
alter table pos_pins enable row level security;
create table if not exists pos_approvals (
  id uuid primary key default gen_random_uuid(), cashier uuid not null references profiles(id), approver uuid references profiles(id),
  kind text not null, note text, ok boolean not null, at timestamptz not null default now());
alter table pos_approvals enable row level security;
drop policy if exists pos_approvals_read on pos_approvals;
create policy pos_approvals_read on pos_approvals for select using (is_owner() or has_perm('audit.view') or cashier = auth.uid());
create table if not exists drawer_moves (
  id bigserial primary key, shift_id bigint not null references shifts(id), location_id text not null references locations(id),
  kind text not null check (kind in ('in', 'out', 'nosale')), amount numeric not null default 0 check (amount >= 0), reason text,
  by uuid not null default auth.uid() references profiles(id), approval uuid references pos_approvals(id), at timestamptz not null default now());
alter table drawer_moves enable row level security;
drop policy if exists drawer_moves_read on drawer_moves;
create policy drawer_moves_read on drawer_moves for select using (is_owner() or has_perm('money.view') or has_perm('audit.view') or by = auth.uid());
create index if not exists drawer_moves_shift on drawer_moves (shift_id);

create or replace function set_pos_pin(p_pin text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not (is_owner() or has_perm('pos.approve')) then raise exception 'الرقم السري للموافقة للمديرين بس'; end if;
  if p_pin !~ '^\d{4,6}$' then raise exception 'الرقم السري ٤ لـ ٦ أرقام'; end if;
  if p_pin ~ '^(\d)\1+$' or '0123456789' like '%' || p_pin || '%' or '9876543210' like '%' || p_pin || '%' then raise exception 'الرقم ده سهل — اختار أرقام مش متسلسلة ومش متكررة'; end if;
  insert into pos_pins (user_id, pin_hash) values (auth.uid(), extensions.crypt(p_pin, extensions.gen_salt('bf'))) on conflict (user_id) do update set pin_hash = excluded.pin_hash, updated_at = now();
end $$;

create or replace function has_pos_pin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from pos_pins where user_id = auth.uid()) $$;

create or replace function pos_approve(p_pin text, p_kind text, p_note text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare a uuid; t uuid; n text;
begin
  if p_kind not in ('discount', 'drawer', 'void') then raise exception 'نوع موافقة مش معروف'; end if;
  if (select count(*) from pos_approvals where cashier = auth.uid() and not ok and at > now() - interval '15 minutes') >= 5 then
    raise exception 'رقم غلط كتير — استنى ربع ساعة'; end if;
  select p.user_id into a from pos_pins p join profiles pr on pr.id = p.user_id
   where pr.active and p.pin_hash = extensions.crypt(coalesce(p_pin, ''), p.pin_hash) and p.user_id <> auth.uid()
     and (pr.is_owner or exists (select 1 from grants g where g.user_id = p.user_id and g.perm = 'pos.approve' and not coalesce(g.paused, false) and (g.until is null or g.until >= current_date)))
   limit 1;
  insert into pos_approvals (cashier, approver, kind, note, ok) values (auth.uid(), a, p_kind, p_note, a is not null) returning id into t;
  if a is null then return jsonb_build_object('ok', false); end if;
  select name into n from profiles where id = a;
  return jsonb_build_object('ok', true, 'token', t, 'name', n);
end $$;

create or replace function pos_token_ok(p_token uuid, p_kind text) returns boolean language sql stable security definer set search_path = public as $$
  select p_token is not null and exists (select 1 from pos_approvals where id = p_token and kind = p_kind and ok and cashier = auth.uid() and at > now() - interval '10 minutes') $$;

create or replace function pos_drawer(p_shift_client uuid, p_kind text, p_amount numeric, p_reason text, p_token uuid default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare s shifts%rowtype; v bigint; mx numeric := coalesce((select (value->>'out_max')::numeric from settings where key = 'pos.drawer'), 200);
begin
  select * into s from shifts where client_id = p_shift_client and status = 'open' and cashier = auth.uid();
  if not found then raise exception 'مفيش وردية مفتوحة'; end if;
  if p_kind not in ('in', 'out', 'nosale') then raise exception 'نوع حركة مش معروف'; end if;
  if p_kind <> 'nosale' and not (coalesce(p_amount, 0) > 0) then raise exception 'اكتب المبلغ'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'اكتب السبب'; end if;
  if p_kind = 'out' and p_amount > mx and not pos_token_ok(p_token, 'drawer') then raise exception 'الصرف فوق % ج محتاج موافقة المدير', mx; end if;
  insert into drawer_moves (shift_id, location_id, kind, amount, reason, approval)
    values (s.id, s.location_id, p_kind, case when p_kind = 'nosale' then 0 else p_amount end, trim(p_reason), case when pos_token_ok(p_token, 'drawer') then p_token end) returning id into v;
  return v;
end $$;

create or replace function shift_drawer_net(p_shift bigint) returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(case kind when 'in' then amount when 'out' then -amount else 0 end), 0) from drawer_moves where shift_id = p_shift $$;

create or replace function shift_flags(p_shift bigint) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'voids', (select count(*) from sales where shift_id = p_shift and voided_at is not null),
    'discounts', (select count(*) from sales where shift_id = p_shift and voided_at is null and discount > 0),
    'discount_sum', (select coalesce(sum(discount), 0) from sales where shift_id = p_shift and voided_at is null),
    'returns', (select count(*) from sale_returns where shift_id = p_shift),
    'returns_sum', (select coalesce(sum(total), 0) from sale_returns where shift_id = p_shift),
    'nosale', (select count(*) from drawer_moves where shift_id = p_shift and kind = 'nosale'),
    'approvals', (select count(*) from pos_approvals a join shifts s on s.id = p_shift where a.cashier = s.cashier and a.ok and a.at >= s.opened_at and a.at < coalesce(s.closed_at, now())),
    'bad_pins', (select count(*) from pos_approvals a join shifts s on s.id = p_shift where a.cashier = s.cashier and not a.ok and a.at >= s.opened_at and a.at < coalesce(s.closed_at, now())),
    'drawer', coalesce((select jsonb_agg(jsonb_build_object('kind', kind, 'amount', amount, 'reason', reason, 'at', at, 'approved', approval is not null) order by at) from drawer_moves where shift_id = p_shift), '[]'::jsonb)) $$;

revoke all on function set_pos_pin(text), has_pos_pin(), pos_approve(text, text, text), pos_token_ok(uuid, text), pos_drawer(uuid, text, numeric, text, uuid), shift_drawer_net(bigint), shift_flags(bigint) from anon;

do $$ declare d text; o text; begin
-- الخصم بموافقة المدير
d := pg_get_functiondef('pos_sync'::regproc); o := d;
d := replace(d, 'if coalesce((x->>''discount'')::numeric, 0) > 0 and not has_perm(''pos.discount'')',
                'if coalesce((x->>''discount'')::numeric, 0) > 0 and not has_perm(''pos.discount'') and not pos_token_ok(nullif(x->>''approval'', '''')::uuid, ''discount'')');
d := replace(d, '               + coalesce((select sum(m.cash) from cust_balance m where m.shift_id = sh.id), 0)
          into v_exp',
'               + coalesce((select sum(m.cash) from cust_balance m where m.shift_id = sh.id), 0)
               + shift_drawer_net(sh.id)
          into v_exp');
if d = o or position('shift_drawer_net' in d) = 0 or position('pos_token_ok' in d) = 0 then raise exception 'pos_sync patch did not match'; end if;
execute d;
-- تقرير الوردية
d := pg_get_functiondef('shift_report(bigint)'::regprocedure); o := d;
d := replace(d, '    ''count'', (select count(*) from al),',
'    ''count'', (select count(*) from al),
    ''drawer_in'', round(coalesce((select sum(amount) from drawer_moves where shift_id = p_shift and kind = ''in''), 0), 2),
    ''drawer_out'', round(coalesce((select sum(amount) from drawer_moves where shift_id = p_shift and kind = ''out''), 0), 2),
    ''flags'', shift_flags(p_shift),');
d := replace(d, '- coalesce((select sum(refund_cash) from sale_returns where shift_id = p_shift), 0) end, 2),',
                '- coalesce((select sum(refund_cash) from sale_returns where shift_id = p_shift), 0) + shift_drawer_net(p_shift) end, 2),');
if d = o or position('shift_drawer_net(p_shift) end' in d) = 0 then raise exception 'shift_report patch did not match'; end if;
execute d;
end $$;
