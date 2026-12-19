-- 0109: رصيد الساعات (شادي + هدير، 19 ديسمبر) — على كل الموظفين
-- • ميعاد اليوم من بليل (للشركة/مكان/قسم/فرد): التأخير بيتخصم باللايحة. من غير ميعاد ومواعيده مرنة: مفيش تأخير.
-- • الانصراف قبل ما يكمّل لازم بموافقة مسؤول (طلب من الموظف أو المسؤول يروّح قسم كامل): مفيش خصم، الوقت الناقص رصيد على الموظف.
--   الإذن «مسامح» = من غير رصيد. من غير موافقة = خصم انصراف بدري باللايحة (زي الأول).
-- • الشغل الزيادة يسدّ الرصيد الأول، والباقي إضافي — وينفع يتقبض كله إضافي والرصيد يترحّل.
-- • «يوم سداد رصيد»: ساعاته بتسدّ الرصيد بدل ما تتحسب شغل يوم راحة.
-- • في المرتب: صاحب الصلاحية يحدد كام ساعة يعفو وكام يخصم (بقيمة الساعة)، والباقي يترحّل.

insert into permissions (id, grp, label) values
  ('hr.hours', 'الموارد البشرية', 'رصيد الساعات: العفو والخصم في المرتب، وتسديد الرصيد من الإضافي')
on conflict (id) do nothing;

alter table public.shift_plans add column if not exists payback boolean not null default false;

create table if not exists public.hour_balance (
  user_id uuid not null references public.profiles(id),
  month date not null,
  opening_min int not null default 0,   -- مترحّل من الشهر اللي قبله
  short_min int not null default 0,     -- انصراف/تأخير بموافقة (اتسجّل رصيد)
  payback_min int not null default 0,   -- أيام سداد رصيد
  ot_min int not null default 0,        -- كل الإضافي
  offset_min int not null default 0,    -- الإضافي اللي سدّ الرصيد
  ot_paid_min int not null default 0,   -- الإضافي اللي اتقبض
  use_ot boolean not null default true, -- قرار: الإضافي يسدّ الرصيد؟
  forgive_req int not null default 0, deduct_req int not null default 0,   -- قرار صاحب الصلاحية
  forgive_min int not null default 0, deduct_min int not null default 0,   -- اللي اتطبّق فعلاً (في حدود الرصيد)
  closing_min int not null default 0,   -- يترحّل للشهر اللي بعده
  note text, decided_by uuid, decided_at timestamptz, calc_at timestamptz,
  primary key (user_id, month)
);
alter table public.hour_balance enable row level security;

-- الورديات: نفس الأول + «يوم سداد رصيد»
create or replace function public.shift_set(p_rows jsonb)
 returns integer language plpgsql security definer set search_path to 'public' as $function$
declare r jsonb; v_user uuid; v_day date; cutoff time := coalesce((select (value->>'cutoff')::time from settings where key = 'hr.shifts'), '20:00');
        now_c timestamp := now() at time zone 'Africa/Cairo'; late boolean; n int := 0; old shift_plans%rowtype; v_off boolean; v_s time; v_e time; v_pb boolean;
begin
  for r in select * from jsonb_array_elements(coalesce(p_rows, '[]')) loop
    v_user := (r->>'user')::uuid; v_day := (r->>'day')::date;
    if not manages(v_user) then raise exception 'مش من موظفينك'; end if;
    late := now_c >= (v_day - 1) + cutoff;
    if late and not has_perm('hr.shifts') then raise exception 'ورديات يوم % لازم تتحدد قبل الساعة % يوم قبلها — كلّم الموارد البشرية', v_day, to_char(cutoff, 'HH24:MI'); end if;
    v_off := coalesce((r->>'off')::boolean, false);
    v_pb := coalesce((r->>'payback')::boolean, false) and not v_off;
    v_s := nullif(r->>'start', '')::time; v_e := nullif(r->>'end', '')::time;
    if not v_off and v_s is null then raise exception 'اكتب ميعاد بداية الوردية أو اختار راحة'; end if;
    select * into old from shift_plans where user_id = v_user and day = v_day;
    if found and old.off = v_off and old.start_at is not distinct from v_s and old.end_at is not distinct from v_e and old.location_id is not distinct from nullif(r->>'loc', '') and old.payback = v_pb then continue; end if;
    insert into shift_plans (user_id, day, start_at, end_at, off, location_id, note, late_change, notified, by, at, payback)
      values (v_user, v_day, case when v_off then null else v_s end, case when v_off then null else v_e end, v_off, nullif(r->>'loc', ''), nullif(r->>'note', ''), late, false, auth.uid(), now(), v_pb)
      on conflict (user_id, day) do update set start_at = excluded.start_at, end_at = excluded.end_at, off = excluded.off, location_id = excluded.location_id,
        note = excluded.note, late_change = excluded.late_change or shift_plans.late_change, notified = false, by = excluded.by, at = excluded.at, payback = excluded.payback;
    if late or old.notified is true then
      perform staff_note(v_user, case when v_pb then 'يوم سداد رصيد ساعات' else 'ورديتك اتغيرت ⚠️' end, shift_text(v_user, v_day));
      update shift_plans set notified = true where user_id = v_user and day = v_day;
    end if;
    n := n + 1;
  end loop;
  return n;
end $function$;

-- مين في المجموعة: '*' = كل الشركة، أو مكان وأقسامه
create or replace function public.staff_in_group(p_loc text)
returns setof uuid language sql stable security definer set search_path = public as $$
  select p.id from profiles p
   where p.active and p.deleted_at is null and not p.is_owner and not p.is_test
     and (p_loc = '*' or p.home_loc = p_loc or p.home_loc in (select id from locations where parent = p_loc))
$$;
revoke all on function public.staff_in_group(text) from public, anon;

-- ميعاد يوم لمجموعة مرة واحدة (بيعدّي على shift_set عشان الإشعارات والصلاحيات)
create or replace function public.shift_group_set(p_loc text, p_day date, p_start time, p_end time, p_off boolean, p_payback boolean)
returns int language plpgsql security definer set search_path = public as $$
declare rows jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('user', u, 'day', p_day, 'start', p_start, 'end', p_end, 'off', coalesce(p_off, false), 'payback', coalesce(p_payback, false))), '[]')
    into rows from staff_in_group(p_loc) u where manages(u);
  if jsonb_array_length(rows) = 0 then raise exception 'مفيش موظفين تحت إدارتك في المكان ده'; end if;
  return shift_set(rows);
end $$;
revoke all on function public.shift_group_set(text, date, time, time, boolean, boolean) from public, anon;
grant execute on function public.shift_group_set(text, date, time, time, boolean, boolean) to authenticated;

-- المسؤول يروّح مجموعة بدري: إذن انصراف بموافقة لكل اللي حاضر النهارده (الوقت الناقص رصيد، أو مسامح)
create or replace function public.permit_group(p_loc text, p_day date, p_time time, p_reason text, p_forgive boolean)
returns int language plpgsql security definer set search_path = public as $$
declare u uuid; n int := 0;
begin
  for u in select g from staff_in_group(p_loc) g
            where exists (select 1 from attendance a where a.user_id = g and a.kind = 'in' and a.status <> 'rejected' and (a.at at time zone 'Africa/Cairo')::date = p_day)
              and not exists (select 1 from attendance_permits x where x.user_id = g and x.day = p_day and x.kind = 'early' and x.status = 'approved')
  loop
    if manages(u) or has_perm('hr.attendance') then perform permit_grant(u, p_day, 'early', p_time, coalesce(p_forgive, false), p_reason); n := n + 1; end if;
  end loop;
  if n = 0 then raise exception 'مفيش حد حاضر النهارده في المكان ده (أو كلهم معاهم إذن)'; end if;
  return n;
end $$;
revoke all on function public.permit_group(text, date, time, text, boolean) from public, anon;
grant execute on function public.permit_group(text, date, time, text, boolean) to authenticated;

-- رسايل الأذون: «بيتخصم وقته» بقت «وقته رصيد عليك»
do $$
declare f text; d text;
begin
  foreach f in array array['permit_grant', 'permit_decide'] loop
    d := pg_get_functiondef(f::regproc);
    d := replace(d, $x$'بيتخصم وقته'$x$, $x$'وقته بيتسجّل رصيد ساعات عليك'$x$);
    d := replace(d, $x$' — بيتخصم وقته'$x$, $x$' — وقته بيتسجّل رصيد ساعات عليك'$x$);
    execute d;
  end loop;
end $$;

-- قرار العفو/الخصم/الترحيل لموظف في شهر (بيتطبّق لما المرتبات تتحسب تاني)
create or replace function public.hour_balance_decide(p_user uuid, p_month date, p_use_ot boolean, p_forgive_min int, p_deduct_min int, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare m0 date := date_trunc('month', p_month)::date;
begin
  if not (has_perm('hr.hours') or has_perm('hr.pay')) then raise exception 'محتاج صلاحية «رصيد الساعات»'; end if;
  if exists (select 1 from payroll_runs where month = m0 and status <> 'draft') then raise exception 'مرتبات الشهر ده اتبعتت للاعتماد — رجّعها مسودة الأول'; end if;
  if coalesce(p_forgive_min, 0) < 0 or coalesce(p_deduct_min, 0) < 0 then raise exception 'الأرقام لازم تكون موجبة'; end if;
  insert into hour_balance (user_id, month, use_ot, forgive_req, deduct_req, note, decided_by, decided_at)
  values (p_user, m0, coalesce(p_use_ot, true), coalesce(p_forgive_min, 0), coalesce(p_deduct_min, 0), nullif(trim(p_note), ''), auth.uid(), now())
  on conflict (user_id, month) do update set use_ot = excluded.use_ot, forgive_req = excluded.forgive_req, deduct_req = excluded.deduct_req,
    note = excluded.note, decided_by = excluded.decided_by, decided_at = excluded.decided_at;
end $$;
revoke all on function public.hour_balance_decide(uuid, date, boolean, int, int, text) from public, anon;
grant execute on function public.hour_balance_decide(uuid, date, boolean, int, int, text) to authenticated;

create or replace function public.hour_balance_list(p_month date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cfg jsonb := (select value from settings where key = 'hr.payroll');
begin
  if not (has_perm('hr.hours') or has_perm('hr.pay') or has_read('hr.view')) then raise exception 'مش مسموح'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', h.user_id, 'name', p.name, 'job', p.job,
      'opening', h.opening_min, 'short', h.short_min, 'payback', h.payback_min, 'ot', h.ot_min, 'offset', h.offset_min, 'ot_paid', h.ot_paid_min,
      'use_ot', h.use_ot, 'forgive_req', h.forgive_req, 'deduct_req', h.deduct_req, 'forgive', h.forgive_min, 'deduct', h.deduct_min, 'closing', h.closing_min, 'note', h.note,
      'hour_rate', round(case when ep.pay_type = 'daily' then ep.base else ep.base / coalesce((cfg->>'divisor')::numeric, 30) end / coalesce((cfg->>'day_hours')::numeric, 8), 2)) order by p.name)
    from hour_balance h join profiles p on p.id = h.user_id left join employee_pay ep on ep.user_id = h.user_id
    where h.month = date_trunc('month', p_month)::date), '[]');
end $$;
revoke all on function public.hour_balance_list(date) from public, anon;
grant execute on function public.hour_balance_list(date) to authenticated;

-- الحسابات: المرتبات + «ساعاتي»
do $$
declare d text; n0 int;
begin
  -- ===== payroll_calc =====
  d := pg_get_functiondef('payroll_calc'::regproc);
  if position('hour_balance' in d) = 0 then
    n0 := length(d);
    d := replace(d, 'pm attendance_permits%rowtype; worked boolean; v_start date;',
                    'pm attendance_permits%rowtype; worked boolean; v_start date; bal_min int; pay_min int; hb hour_balance%rowtype; v_open int; v_debt int; v_off int; v_fg int; v_dd int;');
    d := replace(d, 'n_gift := 0; n_permit := 0; unpaid_min := 0;', 'n_gift := 0; n_permit := 0; unpaid_min := 0; bal_min := 0; pay_min := 0;');
    -- يوم سداد رصيد: ساعاته بتسدّ الرصيد، ومش بيتحسب يوم شغل ولا غياب
    d := replace(d, $x$      worked := fi is not null;
$x$, $x$      worked := fi is not null;
      if has_pl and pl.payback then
        if worked and lo is not null and d >= v_start then pay_min := pay_min + floor(extract(epoch from (lo - fi)) / 60); end if;
        continue;
      end if;
$x$);
    -- مرن: لو اليوم له ميعاد من بليل يتحسب بيه (والتأخير يتخصم)، غير كده البداية = أول حضور
    d := replace(d, 'if att_flex(e.user_id) is not null then t_start := coalesce(fi, t_start); t_end := t_start + make_interval(mins => (att_flex(e.user_id) * 60)::int); end if;',
      'if att_flex(e.user_id) is not null then if not (has_pl and pl.start_at is not null) then t_start := coalesce(fi, t_start); end if; if not (has_pl and pl.end_at is not null) then t_end := t_start + make_interval(mins => (att_flex(e.user_id) * 60)::int); end if; end if;');
    -- إذن بموافقة ومش «مسامح» = رصيد ساعات (مش خصم)
    d := replace(d, 'if not pm.paid then unpaid_min := unpaid_min + lm; end if;', 'if not pm.paid then bal_min := bal_min + lm; end if;');
    -- الرصيد قبل سطر الإضافي
    d := replace(d, $x$    if ot_min > 0 then
      insert into payslip_lines$x$, $x$    select * into hb from hour_balance where user_id = e.user_id and month = m0;
    v_open := coalesce((select h.closing_min from hour_balance h where h.user_id = e.user_id and h.month < m0 order by h.month desc limit 1), 0);
    v_debt := greatest(v_open + bal_min - pay_min, 0);
    v_off := case when coalesce(hb.use_ot, true) then least(v_debt, ot_min) else 0 end;
    v_fg := least(coalesce(hb.forgive_req, 0), v_debt - v_off);
    v_dd := least(coalesce(hb.deduct_req, 0), v_debt - v_off - v_fg);
    if hb.user_id is not null or v_open > 0 or bal_min > 0 or pay_min > 0 then
      insert into hour_balance (user_id, month, opening_min, short_min, payback_min, ot_min, offset_min, ot_paid_min, forgive_min, deduct_min, closing_min, calc_at)
      values (e.user_id, m0, v_open, bal_min, pay_min, ot_min, v_off, ot_min - v_off, v_fg, v_dd, v_debt - v_off - v_fg - v_dd, now())
      on conflict (user_id, month) do update set opening_min = excluded.opening_min, short_min = excluded.short_min, payback_min = excluded.payback_min, ot_min = excluded.ot_min,
        offset_min = excluded.offset_min, ot_paid_min = excluded.ot_paid_min, forgive_min = excluded.forgive_min, deduct_min = excluded.deduct_min, closing_min = excluded.closing_min, calc_at = excluded.calc_at;
      update payslips set summary = summary || jsonb_build_object('bal_open', v_open, 'bal_short', bal_min, 'bal_payback', pay_min, 'bal_offset', v_off, 'bal_forgive', v_fg, 'bal_deduct', v_dd, 'bal_close', v_debt - v_off - v_fg - v_dd) where id = v_ps;
    end if;
    ot_min := ot_min - v_off;
    if v_dd > 0 then insert into payslip_lines (payslip_id, kind, code, label, amount, reason) values (v_ps, 'deduct', 'hours', 'خصم من رصيد الساعات', round(v_dd / 60.0 * hour_rate, 2),
      format('%s ساعة و%s دقيقة × %s ج للساعة', v_dd / 60, v_dd % 60, round(hour_rate, 2))); end if;
    if ot_min > 0 then
      insert into payslip_lines$x$);
    d := replace(d, $x$code in ('late','early','permit','absent','unpaid','sick','prehire')$x$, $x$code in ('late','early','permit','absent','unpaid','sick','prehire','hours')$x$);
    if position('bal_min := bal_min + lm' in d) = 0 or position('pl.payback' in d) = 0 or position('v_dd / 60.0' in d) = 0 or position('''hours'')' in d) = 0 then raise exception 'payroll_calc patch failed'; end if;
    execute d;
  end if;

  -- ===== att_summary («ساعاتي» والتقارير) =====
  d := pg_get_functiondef('att_summary'::regproc);
  if position('pl.payback' in d) = 0 then
    d := replace(d, 'if att_flex(p_user) is not null then t_start := coalesce(fi, t_start); t_end := t_start + make_interval(mins => (att_flex(p_user) * 60)::int); end if;',
      'if att_flex(p_user) is not null then if not (has_pl and pl.start_at is not null) then t_start := coalesce(fi, t_start); end if; if not (has_pl and pl.end_at is not null) then t_end := t_start + make_interval(mins => (att_flex(p_user) * 60)::int); end if; end if;');
    d := replace(d, $x$      where user_id = p_user and status <> 'rejected' and (at at time zone 'Africa/Cairo')::date = d;
$x$, $x$      where user_id = p_user and status <> 'rejected' and (at at time zone 'Africa/Cairo')::date = d;
    if has_pl and pl.payback then
      if fi is not null and lo is not null then worked_min := worked_min + floor(extract(epoch from (lo - fi)) / 60); end if;
      continue;
    end if;
$x$);
    if position('pl.payback' in d) = 0 then raise exception 'att_summary patch failed'; end if;
    execute d;
  end if;
end $$;
