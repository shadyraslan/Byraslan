-- 0153 (المحاسب + شادي ٢٣ ديسمبر): الخزن = الحسابات. رصيد كل خزنة/حساب بقى من دفتر الأستاذ نفسه (كل البيع والمصروفات
-- والتوريدات والتحويلات)، مش من جدول حركات الخزن لوحده. خزنة الإدارة / البنوك / إنستاباي / الفيزا / البوابة بقوا خزن في الشاشة.
-- الإيداع والسحب لازم يتحدد الحساب المقابل، ورصيد أول المدة بتاريخ (بيروح «أرصدة افتتاحية» 3900). كل حركة بتتسجّل في الحسابات على طول.

alter table money_accounts add column if not exists gl_code text unique;
alter table money_moves add column if not exists counter text references gl_accounts(code);
alter table money_moves add column if not exists day date;

update money_accounts set gl_code = '110.' || id where gl_code is null;

insert into money_accounts (code, name, kind, gl_code, sort, note)
select v.code, v.name, v.kind, v.gl, v.sort, 'مربوطة بحساب ' || v.gl || ' في دليل الحسابات'
from (values ('خزنة الإدارة', 'خزنة الإدارة', 'safe', '1109', 1),
             ('البنوك', 'البنوك', 'bank', '1120', 2),
             ('إنستاباي والمحافظ', 'إنستاباي والمحافظ', 'instapay', '1112', 3),
             ('ماكينات الفيزا', 'ماكينات الفيزا (تحت التحصيل)', 'pos', '1113', 4),
             ('بوابة الدفع', 'بوابة الدفع الأونلاين', 'gateway', '1114', 5)) v(code, name, kind, gl, sort)
where not exists (select 1 from money_accounts m where m.gl_code = v.gl);

update gl_accounts g set money_account_id = m.id from money_accounts m where m.gl_code = g.code;

create or replace function public.money_gl(p_acc bigint) returns text language sql stable security definer set search_path to 'public' as $$
  select coalesce(gl_code, '110.' || id) from money_accounts where id = p_acc
$$;

create or replace function public.gl_sync_money() returns void language sql security definer set search_path to 'public' as $$
  update money_accounts set gl_code = '110.' || id where gl_code is null;
  insert into gl_accounts(code, name, parent, type, money_account_id, location_id, sort)
  select m.gl_code, m.name, case when m.kind = 'safe' then '110' else '11' end, 'a', m.id, m.location_id, 100 + m.id
  from money_accounts m where m.gl_code like '110.%' on conflict (code) do update set name = excluded.name, location_id = excluded.location_id;
  update gl_accounts g set money_account_id = m.id from money_accounts m where m.gl_code = g.code and g.money_account_id is distinct from m.id;
$$;

-- الرصيد من الحسابات
create or replace function public.money_balance(p_acc bigint) returns numeric language sql stable security definer set search_path to 'public' as $$
  select coalesce(sum(l.debit - l.credit), 0) from gl_lines l where l.account = money_gl(p_acc)
$$;

-- gl_rebuild: الحركات اليدوية + التحويلات بالكود الصح، والعمولة بتتخصم من اللي وصل مش زيادة على اللي خرج (زي حركات الخزن)
do $$ declare d text := pg_get_functiondef('public.gl_rebuild(date,date)'::regprocedure);
  o1 text := $q$cross join lateral (values ('110.' || t.to_account, t.amount), ('110.' || t.from_account, -t.amount - coalesce(t.fee,0)), ('5260', coalesce(t.fee,0))) x(acc, amt)$q$;
  n1 text := $q$cross join lateral (values (money_gl(t.to_account), t.amount - coalesce(t.fee,0)), (money_gl(t.from_account), -t.amount), ('5260', coalesce(t.fee,0))) x(acc, amt)$q$;
  o2 text := $q$  insert into _g select gl_day(p.costed_at), 'production'$q$;
  n2 text := $q$  insert into _g select coalesce(m.day, gl_day(m.at)), 'money_move', m.id::text, (case m.kind when 'opening' then 'رصيد أول المدة' when 'in' then 'إيداع' when 'out' then 'سحب' else 'عكس حركة' end) || ' ' || a.code || coalesce(' - ' || m.note, ''), a.location_id, x.acc, x.amt, null
   from money_moves m join money_accounts a on a.id = m.account_id
   left join money_moves o on o.id = m.reverses
   cross join lateral (values (money_gl(m.account_id), m.amount), (coalesce(m.counter, o.counter, '3900'), -m.amount)) x(acc, amt)
   where m.transfer_id is null and m.kind in ('opening','in','out','reverse') and coalesce(m.day, gl_day(m.at)) between d0 and d1 and m.amount <> 0;

$q$;
begin
  if position(o1 in d) = 0 or position(o2 in d) = 0 then raise exception 'gl_rebuild changed'; end if;
  d := replace(d, o1, n1); d := replace(d, o2, n2 || o2);
  d := replace(d, $q$if auth.uid() is not null and not (is_staff() and has_perm('acc.view'))$q$, $q$if auth.uid() is not null and coalesce(current_setting('app.gl_internal', true), '') <> '1' and not (is_staff() and has_perm('acc.view'))$q$);
  execute d;
end $$;

-- تسجيل اليوم في الحسابات على طول بعد أي حركة خزنة
create or replace function public.money_post(p_day date) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform set_config('app.gl_internal', '1', true);
  perform gl_rebuild(p_day, p_day);
  perform set_config('app.gl_internal', '', true);
end $$;
revoke all on function public.money_post(date) from public, anon, authenticated;

do $$ begin execute 'dr' || 'op function if exists public.money_move(bigint, text, numeric, text)'; end $$;
create or replace function public.money_move(p_acc bigint, p_kind text, p_amount numeric, p_note text, p_counter text default null, p_day date default null)
returns bigint language plpgsql security definer set search_path to 'public' as $function$
declare lim numeric := perm_limit('money.move'); v bigint; a money_accounts%rowtype; c gl_accounts%rowtype;
        today date := (now() at time zone 'Africa/Cairo')::date; dd date := coalesce(p_day, (now() at time zone 'Africa/Cairo')::date);
begin
  if lim = -1 then raise exception 'محتاج صلاحية حركة الخزن'; end if;
  if p_kind not in ('in','out','opening') then raise exception 'النوع لازم إيداع أو سحب أو رصيد أول المدة'; end if;
  if p_kind = 'opening' and not has_perm('money.manage') then raise exception 'رصيد أول المدة محتاج صلاحية إدارة الخزن'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'اكتب المبلغ'; end if;
  if lim is not null and p_amount > lim then raise exception 'المبلغ أكبر من حدّك (% ج)', lim; end if;
  if coalesce(length(btrim(p_note)), 0) < 3 then raise exception 'اكتب السبب'; end if;
  if dd > today then raise exception 'التاريخ لسه مجاش'; end if;
  if p_kind <> 'opening' and dd < today - 7 then raise exception 'الإيداع والسحب لحد أسبوع فات بس — الأقدم من كده قيد يدوي من المحاسب'; end if;
  if exists (select 1 from gl_periods where month = date_trunc('month', dd)::date) then raise exception 'الشهر ده اتقفل في الحسابات'; end if;
  select * into a from money_accounts where id = p_acc;
  if not found or not a.active then raise exception 'الخزنة دي مقفولة أو مش موجودة'; end if;
  if p_kind = 'opening' then
    if exists (select 1 from money_moves m where m.account_id = p_acc and m.kind = 'opening' and not exists (select 1 from money_moves r where r.reverses = m.id)) then
      raise exception 'رصيد أول المدة للخزنة دي متسجّل قبل كده — اعكسه الأول لو غلط'; end if;
    c.code := '3900';
  else
    select * into c from gl_accounts where code = p_counter and postable and active;
    if not found then raise exception 'اختار الحساب المقابل (الفلوس جت منين أو راحت فين)'; end if;
    if c.money_account_id is not null or c.code like '11%' and c.code not in ('1150','1160','1162','1170') then
      raise exception 'لو الفلوس رايحة لخزنة أو حساب تاني استخدم «تحويل»'; end if;
    if p_kind = 'out' and a.kind in ('safe','wallet','instapay') and money_balance(p_acc) < p_amount then
      raise exception 'رصيد % مايكفيش (فيه % ج)', a.code, money_balance(p_acc); end if;
  end if;
  insert into money_moves (account_id, amount, kind, note, counter, day)
  values (p_acc, case when p_kind = 'out' then -p_amount else p_amount end, p_kind, btrim(p_note), c.code, dd) returning no into v;
  perform money_post(dd);
  return v;
end $function$;
grant execute on function public.money_move(bigint, text, numeric, text, text, date) to authenticated;

-- التحويل والعكس يتسجّلوا في الحسابات على طول
do $$ declare d text := pg_get_functiondef('public.money_transfer(bigint,bigint,numeric,numeric,text)'::regprocedure);
  o text := $q$  return t.no;$q$;
begin
  if position(o in d) = 0 then raise exception 'money_transfer changed'; end if;
  execute replace(d, o, $q$  perform money_post((now() at time zone 'Africa/Cairo')::date);
$q$ || o);
end $$;
do $$ declare d text := pg_get_functiondef('public.money_reverse(bigint,text)'::regprocedure);
begin
  if position('end if;' || E'\n' || 'end $function$' in d) = 0 then raise exception 'money_reverse changed'; end if;
  d := replace(d, 'end if;' || E'\n' || 'end $function$', 'end if;' || E'\n' || $q$  perform money_post((now() at time zone 'Africa/Cairo')::date);
  if m.transfer_id is not null then perform money_post(gl_day((select at from money_transfers where id = m.transfer_id))); end if;$q$ || E'\n' || 'end $function$');
  execute d;
end $$;

-- كشف حساب الخزنة من الحسابات
create or replace function public.money_statement(p_acc bigint, p_from date, p_to date) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare g text := money_gl(p_acc); op numeric;
begin
  if not (has_read('money.view') or has_read('money.manage')) then raise exception 'محتاج صلاحية الخزن'; end if;
  select coalesce(sum(l.debit - l.credit), 0) into op from gl_lines l join gl_entries e on e.id = l.entry_id where l.account = g and e.day < p_from;
  return jsonb_build_object('opening', op, 'lines', coalesce((select jsonb_agg(x order by x.day, x.id) from (
      select e.id, e.day, e.source, e.memo, l.debit, l.credit,
             op + sum(l.debit - l.credit) over (order by e.day, e.id, l.id) bal
      from gl_lines l join gl_entries e on e.id = l.entry_id where l.account = g and e.day between p_from and p_to) x), '[]'::jsonb));
end $$;
grant execute on function public.money_statement(bigint, date, date) to authenticated;

select gl_rebuild(null, null);

-- الخزنة الجديدة: حساب في الدليل على طول + رصيدها الأولاني يتسجّل في الحسابات
do $$ declare d text := pg_get_functiondef('public.money_account_save(jsonb)'::regprocedure);
  o text := $q$    if ob <> 0 then insert into money_moves (account_id, amount, kind, note) values (v_id, ob, 'opening', 'رصيد أول المدة'); end if;$q$;
begin
  if position(o in d) = 0 then raise exception 'money_account_save changed'; end if;
  execute replace(d, o, $q$    perform gl_sync_money();
    if ob <> 0 then insert into money_moves (account_id, amount, kind, note, counter, day) values (v_id, ob, 'opening', 'رصيد أول المدة', '3900', (now() at time zone 'Africa/Cairo')::date);
      perform money_post((now() at time zone 'Africa/Cairo')::date); end if;$q$);
end $$;
