-- 0115: نوعين جزاء جداد (ملاحظات عمر ج12 — ٤، شادي 20 ديسمبر)
-- • خصم مادي: مبلغ + سبب بيتكتبوا باليد، والمبلغ بيتخصم من مرتب الشهر.
-- • خصم من الإجازة الأسبوعية: عدد أيام + سبب — أيام الراحة الجاية بتتحول أيام شغل عادية (مش إضافي)، ولو ماجاش يتحسب غياب.
-- • مفيش تكرار أوتوماتيك للنوعين دول؛ بدله تقرير لكل موظف: تايم لاين بمخالفاته وجزاءاته + عدد كل نوع.
-- • نفس المشوار: المدير المباشر بيقترح والموارد البشرية بتعتمد، والموظف بيأكّد الاستلام.

do $$ begin
  execute 'alter table public.penalties alter column rule_id ' || 'dr' || 'op not null';
end $$;
alter table public.penalties add column if not exists kind text not null default 'rule' check (kind in ('rule', 'money', 'rest'));
alter table public.penalties add column if not exists amount numeric check (amount is null or amount > 0);
alter table public.penalties add column if not exists rest_days int check (rest_days is null or rest_days between 1 and 8);
alter table public.penalties add column if not exists rest_dates date[];

create or replace function public.penalty_label(p penalties)
returns text language sql stable security definer set search_path = public as $$
  select case p.kind when 'money' then 'خصم مادي' when 'rest' then 'خصم من الإجازة الأسبوعية' else (select name from penalty_rules where id = p.rule_id) end
$$;

-- أيام الراحة الجاية تبقى شغل
create or replace function public.penalty_apply_rest(p_id bigint)
returns date[] language plpgsql security definer set search_path = public as $$
declare p penalties%rowtype; ep employee_pay%rowtype; d date; got date[] := '{}'; pl shift_plans%rowtype; st time; a employee_attendance%rowtype; t shift_templates%rowtype;
begin
  select * into p from penalties where id = p_id and kind = 'rest';
  if not found or p.rest_dates is not null then return p.rest_dates; end if;
  select * into ep from employee_pay where user_id = p.user_id;
  select * into a from employee_attendance where user_id = p.user_id;
  if a.template_id is not null then select * into t from shift_templates where id = a.template_id; end if;
  st := coalesce(case when t.kind = 'fixed' then t.start_at end, ep.shift_start, '09:00');
  d := greatest(p.day, (now() at time zone 'Africa/Cairo')::date) + 1;
  while coalesce(array_length(got, 1), 0) < p.rest_days and d < (now() at time zone 'Africa/Cairo')::date + 120 loop
    select * into pl from shift_plans where user_id = p.user_id and day = d;
    if (found and pl.off) or (not found and extract(dow from d) = coalesce(ep.rest_day, 5)) then
      insert into shift_plans (user_id, day, start_at, end_at, off, flex_hours, note, late_change, notified, by, at)
      values (p.user_id, d, case when t.kind = 'flex' then null else st end, null, false, case when t.kind = 'flex' then t.flex_hours end, 'جزاء: خصم من الإجازة الأسبوعية', false, true, auth.uid(), now())
      on conflict (user_id, day) do update set start_at = excluded.start_at, end_at = null, off = false, flex_hours = excluded.flex_hours, note = excluded.note, by = excluded.by, at = now();
      got := got || d;
    end if;
    d := d + 1;
  end loop;
  update penalties set rest_dates = got where id = p_id;
  return got;
end $$;
revoke all on function public.penalty_apply_rest(bigint) from public, anon, authenticated;

create or replace function public.penalty_notify(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare p penalties%rowtype;
begin
  select * into p from penalties where id = p_id;
  perform staff_note(p.user_id, 'جزاء — محتاج تأكيد استلام ⚠️',
    format('%s: %s. %s — افتح "جزاءاتي" وأكّد الاستلام.', penalty_label(p), p.reason,
      case p.kind when 'money' then format('خصم %s ج من مرتب %s', p.amount, month_name(p.month))
                  when 'rest' then format('أيام راحتك دي بقت شغل: %s', (select string_agg(to_char(x, 'DD/MM'), '، ') from unnest(p.rest_dates) x)) end));
end $$;
revoke all on function public.penalty_notify(bigint) from public, anon, authenticated;

create or replace function public.penalty_issue_custom(p_user uuid, p_kind text, p_amount numeric, p_rest_days int, p_day date, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v bigint; v_no int; prop boolean := not has_perm('hr.penalty');
begin
  if not (has_perm('hr.penalty') or manages(p_user)) then raise exception 'محتاج صلاحية الجزاءات أو تكون مديره'; end if;
  if p_user = auth.uid() then raise exception 'مينفعش تسجّل جزاء لنفسك'; end if;
  if p_kind not in ('money', 'rest') then raise exception 'نوع غلط'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'اكتب السبب'; end if;
  if p_kind = 'money' and coalesce(p_amount, 0) <= 0 then raise exception 'اكتب المبلغ'; end if;
  if p_kind = 'rest' and coalesce(p_rest_days, 0) not between 1 and 8 then raise exception 'عدد الأيام من 1 لـ 8'; end if;
  insert into penalties (user_id, rule_id, occurrence, action, days, reason, day, month, status, "by", kind, amount, rest_days)
  values (p_user, null, 1, 'deduct', 0, trim(p_reason), p_day, date_trunc('month', p_day)::date, case when prop then 'proposed' else 'issued' end, auth.uid(), p_kind,
          case when p_kind = 'money' then p_amount end, case when p_kind = 'rest' then p_rest_days end)
  returning id, no into v, v_no;
  if not prop then
    if p_kind = 'rest' then perform penalty_apply_rest(v); end if;
    perform penalty_notify(v);
  end if;
  return jsonb_build_object('no', v_no, 'proposed', prop, 'rest_dates', (select rest_dates from penalties where id = v));
end $$;
revoke all on function public.penalty_issue_custom(uuid, text, numeric, int, date, text) from public, anon;
grant execute on function public.penalty_issue_custom(uuid, text, numeric, int, date, text) to authenticated;

-- اعتماد الجزاء المقترح (كل الأنواع)
create or replace function public.penalty_confirm(p_id bigint, p_ok boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare p penalties%rowtype; r penalty_rules%rowtype;
begin
  if not has_perm('hr.penalty') then raise exception 'محتاج صلاحية الجزاءات'; end if;
  select * into p from penalties where id = p_id and status = 'proposed' for update;
  if not found then raise exception 'الجزاء ده مش مستني اعتماد'; end if;
  if p.user_id = auth.uid() then raise exception 'مينفعش تعتمد جزاء عليك'; end if;
  if p_ok then
    update penalties set status = 'issued' where id = p_id;
    if p.kind = 'rest' then perform penalty_apply_rest(p_id); end if;
    if p.kind = 'rule' then
      select * into r from penalty_rules where id = p.rule_id;
      perform staff_note(p.user_id, 'جزاء — محتاج تأكيد استلام ⚠️',
        format('%s (المرة %s): %s. %s — افتح "جزاءاتي" وأكّد الاستلام.', r.name, p.occurrence, p.reason,
          case p.action when 'notice' then 'لفت نظر' when 'warning' then 'إنذار كتابي' else format('خصم %s يوم من مرتب %s', p.days, month_name(p.month)) end));
    else
      perform penalty_notify(p_id);
    end if;
  else
    update penalties set status = 'cancelled', cancelled_by = auth.uid(), cancel_note = coalesce(nullif(trim(p_note), ''), 'الموارد البشرية ما اعتمدتش الجزاء') where id = p_id;
  end if;
  if p."by" is not null then perform staff_note(p."by", case when p_ok then 'اتعتمد الجزاء ✅' else 'الجزاء ما اتعتمدش' end, format('%s — %s', (select name from profiles where id = p.user_id), penalty_label(p))); end if;
end $$;

-- «جزاءاتي»: كل الأنواع، ومن غير المقترح
create or replace function public.my_penalties()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'no', p.no, 'rule', penalty_label(p), 'kind', p.kind, 'occurrence', p.occurrence, 'action', p.action, 'days', p.days,
    'amount', p.amount, 'rest_days', p.rest_days, 'rest_dates', p.rest_dates,
    'reason', p.reason, 'day', p.day, 'month', p.month, 'status', p.status, 'acked_at', p.acked_at, 'cancel_note', p.cancel_note, 'by', (select name from profiles where id = p."by"))
    order by p.id desc), '[]'::jsonb)
  from penalties p where p.user_id = auth.uid() and p.status <> 'proposed'
$$;

-- تقرير الموظف: تايم لاين + عدد كل نوع
create or replace function public.penalty_timeline(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not (has_perm('hr.penalty') or has_read('hr.view') or manages(p_user) or p_user = auth.uid()) then raise exception 'مش مسموح'; end if;
  return jsonb_build_object(
    'name', (select name from profiles where id = p_user),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'no', p.no, 'label', penalty_label(p), 'kind', p.kind, 'occurrence', p.occurrence, 'action', p.action, 'days', p.days,
        'amount', p.amount, 'rest_days', p.rest_days, 'rest_dates', p.rest_dates, 'reason', p.reason, 'day', p.day, 'status', p.status, 'acked_at', p.acked_at, 'cancel_note', p.cancel_note,
        'by', (select name from profiles where id = p."by")) order by p.day desc, p.id desc) from penalties p where p.user_id = p_user), '[]'),
    'by_type', coalesce((select jsonb_agg(x order by (x->>'n')::int desc) from (
        select jsonb_build_object('label', penalty_label(p), 'n', count(*), 'n6', count(*) filter (where p.day > current_date - interval '6 months'), 'last', max(p.day),
          'days', sum(p.days), 'amount', sum(coalesce(p.amount, 0)), 'rest', sum(coalesce(p.rest_days, 0))) x
        from penalties p where p.user_id = p_user and p.status not in ('cancelled', 'proposed') group by penalty_label(p)) z), '[]'),
    'totals', (select jsonb_build_object('n', count(*), 'days', coalesce(sum(days), 0), 'amount', coalesce(sum(amount), 0), 'rest', coalesce(sum(rest_days), 0))
               from penalties where user_id = p_user and status not in ('cancelled', 'proposed')));
end $$;
revoke all on function public.penalty_timeline(uuid) from public, anon;
grant execute on function public.penalty_timeline(uuid) to authenticated;

-- المرتب: الخصم المادي
do $$
declare d text;
begin
  d := pg_get_functiondef('payroll_calc'::regproc);
  if position('pmoney:' in d) = 0 then
    d := replace(d, $x$      from penalties p join penalty_rules r on r.id = p.rule_id where p.user_id = e.user_id and p.month = m0 and p.status not in ('cancelled', 'proposed') and p.days > 0;
$x$, $x$      from penalties p join penalty_rules r on r.id = p.rule_id where p.user_id = e.user_id and p.month = m0 and p.status not in ('cancelled', 'proposed') and p.days > 0;
    insert into payslip_lines (payslip_id, kind, code, label, amount, reason)
      select v_ps, 'deduct', 'pmoney:' || p.id, 'جزاء: خصم مادي', p.amount, p.reason
      from penalties p where p.user_id = e.user_id and p.month = m0 and p.kind = 'money' and p.status not in ('cancelled', 'proposed') and p.amount > 0;
$x$);
    if position('pmoney:' in d) = 0 then raise exception 'payroll_calc patch failed'; end if;
    execute d;
  end if;
end $$;

-- «موافقاتي»: الجزاء المقترح من الأنواع الجديدة
do $$ declare d text; begin
  d := pg_get_functiondef('my_approvals'::regproc);
  d := replace(d, $x$'جزاء مقترح — ' || pr.name$x$, $x$'جزاء مقترح — ' || penalty_label(x)$x$);
  d := replace(d, $x$case x.action when 'notice' then 'لفت نظر' when 'warning' then 'إنذار' else 'خصم ' || x.days || ' يوم' end$x$,
                  $x$case when x.kind = 'money' then x.amount || ' ج' when x.kind = 'rest' then x.rest_days || ' يوم راحة' when x.action = 'notice' then 'لفت نظر' when x.action = 'warning' then 'إنذار' else 'خصم ' || x.days || ' يوم' end$x$);
  d := replace(d, 'join penalty_rules pr on pr.id = x.rule_id', 'left join penalty_rules pr on pr.id = x.rule_id');
  execute d;
end $$;

-- إلغاء خصم الإجازة الأسبوعية = أيام الراحة اللي لسه مجاتش ترجع راحة
create or replace function public.trg_penalty_rest_cancel()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'rest' and new.status = 'cancelled' and old.status <> 'cancelled' and new.rest_dates is not null then
    update shift_plans set off = true, start_at = null, end_at = null, flex_hours = null, note = 'اتلغى الجزاء — رجعت راحة', at = now()
     where user_id = new.user_id and day = any (new.rest_dates) and day > (now() at time zone 'Africa/Cairo')::date and note like 'جزاء%';
  end if;
  return new;
end $$;
create or replace trigger penalty_rest_cancel after update on public.penalties for each row execute function public.trg_penalty_rest_cancel();
