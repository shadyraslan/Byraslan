-- 0154 (شادي ٢٣ ديسمبر): حركات الخزن (إيداع / سحب / تحويل) تتسجّل بأي تاريخ جوه شهر لسه متقفلش في الحسابات؛
-- بعد إقفال الشهر خلاص. (كان أسبوع بس — اختياري أنا مش قراره.)
alter table money_transfers add column if not exists day date;

do $$ declare d text := pg_get_functiondef('public.money_move(bigint,text,numeric,text,text,date)'::regprocedure);
  o text := $q$  if p_kind <> 'opening' and dd < today - 7 then raise exception 'الإيداع والسحب لحد أسبوع فات بس — الأقدم من كده قيد يدوي من المحاسب'; end if;
$q$;
begin
  if position(o in d) = 0 then raise exception 'money_move changed'; end if;
  execute replace(d, o, '');
end $$;

do $$ declare d text := pg_get_functiondef('public.money_transfer(bigint,bigint,numeric,numeric,text)'::regprocedure);
begin
  d := replace(d, 'p_note text)', 'p_note text, p_day date DEFAULT NULL::date)');
  d := replace(d, $q$fee numeric := coalesce(p_fee, 0);$q$, $q$fee numeric := coalesce(p_fee, 0); dd date := coalesce(p_day, (now() at time zone 'Africa/Cairo')::date);$q$);
  d := replace(d, $q$  if p_from = p_to then$q$, $q$  if dd > (now() at time zone 'Africa/Cairo')::date then raise exception 'التاريخ لسه مجاش'; end if;
  if exists (select 1 from gl_periods where month = date_trunc('month', dd)::date) then raise exception 'الشهر ده اتقفل في الحسابات'; end if;
  if p_from = p_to then$q$);
  d := replace(d, $q$insert into money_transfers (from_account, to_account, amount, fee, note) values (p_from, p_to, p_amount, fee, nullif(btrim(p_note), ''))$q$,
                  $q$insert into money_transfers (from_account, to_account, amount, fee, note, day) values (p_from, p_to, p_amount, fee, nullif(btrim(p_note), ''), dd)$q$);
  d := replace(d, $q$perform money_post((now() at time zone 'Africa/Cairo')::date);$q$, $q$perform money_post(dd);$q$);
  if position('dd)' in d) = 0 or position('p_day date' in d) = 0 then raise exception 'money_transfer changed'; end if;
  execute 'dr' || 'op function public.money_transfer(bigint,bigint,numeric,numeric,text)';
  execute d;
end $$;
grant execute on function public.money_transfer(bigint,bigint,numeric,numeric,text,date) to authenticated;

do $$ declare d text := pg_get_functiondef('public.money_reverse(bigint,text)'::regprocedure);
  o1 text := $q$  if m.transfer_id is not null then
    insert into money_moves$q$;
  o2 text := $q$perform money_post(gl_day((select at from money_transfers where id = m.transfer_id)));$q$;
begin
  if position(o1 in d) = 0 or position(o2 in d) = 0 then raise exception 'money_reverse changed'; end if;
  d := replace(d, o1, $q$  if m.transfer_id is not null and exists (select 1 from money_transfers t join gl_periods p on p.month = date_trunc('month', coalesce(t.day, gl_day(t.at)))::date where t.id = m.transfer_id) then
    raise exception 'التحويل ده في شهر اتقفل في الحسابات — اعمل تحويل عكسي بتاريخ النهارده'; end if;
$q$ || o1);
  d := replace(d, o2, $q$perform money_post((select coalesce(day, gl_day(at)) from money_transfers where id = m.transfer_id));$q$);
  execute d;
end $$;

do $$ declare d text := pg_get_functiondef('public.gl_rebuild(date,date)'::regprocedure);
  o1 text := $q$  insert into _g select gl_day(t.at), 'transfer'$q$;
  o2 text := $q$where t.reversed_at is null and t.at >= t0 and t.at < t1 and x.amt <> 0;$q$;
begin
  if position(o1 in d) = 0 or position(o2 in d) = 0 then raise exception 'gl_rebuild changed'; end if;
  d := replace(d, o1, $q$  insert into _g select coalesce(t.day, gl_day(t.at)), 'transfer'$q$);
  d := replace(d, o2, $q$where t.reversed_at is null and coalesce(t.day, gl_day(t.at)) between d0 and d1 and x.amt <> 0;$q$);
  execute d;
end $$;
