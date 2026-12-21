-- 0122 (شادي ٢١ ديسمبر): تطبيق المؤسس — لوحة واحدة: الخزن والبنوك، أرباح وخسائر الشهر لكل فرع، المرتبات، والمستني (موافقات وصرفيات).
create or replace function public.founder_board(p_month date default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m0 date := date_trunc('month', coalesce(p_month, (now() at time zone 'Africa/Cairo')::date))::date; m1 date; run payroll_runs%rowtype;
begin
  if not (is_owner() or has_perm('acc.founder')) then raise exception 'التطبيق ده للمؤسس بس'; end if;
  m1 := (m0 + interval '1 month' - interval '1 day')::date;
  select * into run from payroll_runs where month = m0;
  return jsonb_build_object(
    'month', m0,
    -- الفلوس: أرصدة حسابات النقدية في الدفتر العام لحد النهارده
    'money', (select coalesce(jsonb_agg(jsonb_build_object('code', a.code, 'name', a.name, 'bal', b.bal) order by a.code), '[]')
      from gl_accounts a join lateral (select coalesce(sum(l.debit - l.credit), 0) bal from gl_lines l where l.account = a.code) b on true
      where a.postable and a.code like '11%' and a.code not like '115%' and a.code not like '116%' and a.code not like '117%' and a.code not like '119%'),
    'receivable', (select jsonb_build_object('customers', coalesce(sum(debit - credit) filter (where account = '1150'), 0),
                                              'custody', coalesce(sum(debit - credit) filter (where account = '1160'), 0),
                                              'online', coalesce(sum(debit - credit) filter (where account = '1170'), 0),
                                              'suppliers', coalesce(sum(credit - debit) filter (where account = '2110'), 0),
                                              'stock', coalesce(sum(debit - credit) filter (where account like '124%'), 0)) from gl_lines),
    -- أرباح وخسائر الشهر: إجمالي ولكل فرع
    'pnl', (select jsonb_build_object(
        'sales', coalesce(sum(l.credit - l.debit) filter (where l.account like '4%'), 0),
        'cogs', coalesce(sum(l.debit - l.credit) filter (where l.account like '51%'), 0),
        'opex', coalesce(sum(l.debit - l.credit) filter (where l.account like '52%'), 0))
      from gl_lines l join gl_entries e on e.id = l.entry_id where e.day between m0 and m1),
    'branches', (select coalesce(jsonb_agg(jsonb_build_object('loc', z.loc, 'name', coalesce(lo.name, 'عام'), 'sales', z.sales, 'cogs', z.cogs, 'opex', z.opex) order by z.sales desc), '[]') from (
        select coalesce(l.location_id, e.location_id) loc,
          coalesce(sum(l.credit - l.debit) filter (where l.account like '4%'), 0) sales,
          coalesce(sum(l.debit - l.credit) filter (where l.account like '51%'), 0) cogs,
          coalesce(sum(l.debit - l.credit) filter (where l.account like '52%'), 0) opex
        from gl_lines l join gl_entries e on e.id = l.entry_id where e.day between m0 and m1 and (l.account like '4%' or l.account like '5%')
        group by 1) z left join locations lo on lo.id = z.loc),
    'expenses', (select coalesce(jsonb_agg(jsonb_build_object('name', a.name, 'v', z.v) order by z.v desc), '[]') from (
        select l.account, sum(l.debit - l.credit) v from gl_lines l join gl_entries e on e.id = l.entry_id
        where e.day between m0 and m1 and l.account like '52%' group by 1 having sum(l.debit - l.credit) <> 0) z join gl_accounts a on a.code = z.account),
    -- المرتبات: كشف الشهر لو اتحسب
    'payroll', case when run.id is null then null else jsonb_build_object('status', run.status,
        'people', (select count(*) from payslips s where s.run_id = run.id and s.ver = run.ver),
        'gross', (select coalesce(sum(gross), 0) from payslips s where s.run_id = run.id and s.ver = run.ver),
        'deductions', (select coalesce(sum(deductions), 0) from payslips s where s.run_id = run.id and s.ver = run.ver),
        'net', (select coalesce(sum(net), 0) from payslips s where s.run_id = run.id and s.ver = run.ver),
        'by_loc', (select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(lo.name, '—'), 'n', z.n, 'net', z.net) order by z.net desc), '[]') from (
            select s.location_id, count(*) n, sum(s.net) net from payslips s where s.run_id = run.id and s.ver = run.ver group by 1) z left join locations lo on lo.id = z.location_id)) end,
    'waiting', jsonb_build_object(
        'approvals', jsonb_array_length(my_approvals()),
        'payments_new', (select count(*) from founder_payments where "by" = auth.uid() and status = 'new'),
        'payments_returned', (select count(*) from founder_payments where "by" = auth.uid() and status = 'returned')),
    'at', now());
end $$;
revoke all on function public.founder_board(date) from public, anon;
grant execute on function public.founder_board(date) to authenticated;

-- (نفس اليوم، شادي) «صرفياتي» اسمها «مصروفاتي»
do $$ declare f text; d text; begin
  foreach f in array array['founder_pay_save(bigint,date,numeric,text,text,text[])','founder_pay_post(bigint,text,text,text,text)','founder_pay_return(bigint,text)','founder_pay_cancel(bigint)'] loop
    d := pg_get_functiondef(f::regprocedure);
    d := replace(d, 'صرفية جديدة محتاجة ترحيل', 'مصروف جديد محتاج ترحيل');
    d := replace(d, 'اترحّلت صرفيتك ✅', 'اترحّل مصروفك ✅');
    d := replace(d, 'المحاسب عنده سؤال على صرفية', 'المحاسب عنده سؤال على مصروف');
    d := replace(d, 'صرفية مؤسس %s', 'مصروف مؤسس %s');
    d := replace(d, 'مش لاقي الصرفية دي', 'مش لاقي المصروف ده');
    d := replace(d, 'الصرفية دي مش مستنية ترحيل', 'المصروف ده مش مستني ترحيل');
    d := replace(d, 'محتاج صلاحية «صرفياتي»', 'محتاج صلاحية «مصروفاتي»');
    execute d;
  end loop;
  update permissions set label = 'مصروفاتي: تسجيل اللي دفعته كمؤسس/شريك (المحاسب يرحّله)' where id = 'acc.founder';
end $$;
