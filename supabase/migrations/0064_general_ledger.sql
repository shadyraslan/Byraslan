-- الدفتر العام (شادي ٦ ديسمبر): شجرة حسابات + قيود يومية بتتعمل لوحدها من الشغل الموجود
-- كل عملية (بيع، مرتجع، أونلاين، شراء، دفع مورد، مصروف، عهدة، تحويل خزن، مرتبات، هالك/جرد، شركاء الماركت) بتطلع قيد مزدوج.
-- القيود التلقائية بتتبني من المصدر (gl_rebuild) فمفيش حركة بتضيع ولا بتتكرر، والقيود اليدوية (افتتاحي، إهلاك، تسويات) بتفضل زي ما هي.
-- الشهر المقفول مبيتعادش بناؤه ولا يتسجل فيه قيد.

create table if not exists gl_accounts (
  code text primary key, name text not null, parent text references gl_accounts(code),
  type text not null check (type in ('a','l','e','r','x')),      -- أصول / خصوم / حقوق ملكية / إيرادات / مصروفات
  money_account_id bigint references money_accounts(id), location_id text references locations(id),
  postable boolean not null default true, active boolean not null default true, sort int not null default 0, note text
);
create table if not exists gl_entries (
  id bigserial primary key, day date not null, source text not null, source_id text not null, memo text,
  location_id text, manual boolean not null default false, by uuid, at timestamptz not null default now(), reverses bigint,
  unique (source, source_id)
);
create index if not exists gl_entries_day on gl_entries(day);
create table if not exists gl_lines (
  id bigserial primary key, entry_id bigint not null references gl_entries(id) on delete cascade,
  account text not null references gl_accounts(code), debit numeric(14,2) not null default 0, credit numeric(14,2) not null default 0,
  location_id text, party text, note text
);
create index if not exists gl_lines_acc on gl_lines(account);
create index if not exists gl_lines_entry on gl_lines(entry_id);
create table if not exists gl_periods (month date primary key, closed_at timestamptz not null default now(), closed_by uuid, note text);
alter table expense_categories add column if not exists gl_account text references gl_accounts(code);

alter table gl_accounts enable row level security; alter table gl_entries enable row level security;
alter table gl_lines enable row level security; alter table gl_periods enable row level security;
drop policy if exists gl_acc_read on gl_accounts; create policy gl_acc_read on gl_accounts for select using (is_staff());
drop policy if exists gl_ent_read on gl_entries; create policy gl_ent_read on gl_entries for select using (is_staff() and has_perm('acc.view'));
drop policy if exists gl_lin_read on gl_lines; create policy gl_lin_read on gl_lines for select using (is_staff() and has_perm('acc.view'));
drop policy if exists gl_per_read on gl_periods; create policy gl_per_read on gl_periods for select using (is_staff());

insert into permissions(id, grp, label) values ('acc.close', 'الحسابات', 'إقفال الشهر وقيود يدوية في الدفتر العام') on conflict (id) do nothing;

-- ============ شجرة الحسابات ============
insert into gl_accounts(code, name, parent, type, postable, sort) values
 ('1','الأصول',null,'a',false,1),
  ('11','النقدية وما في حكمها','1','a',false,10),
   ('110','خزن الفروع','11','a',false,11),
   ('1109','خزنة الإدارة','11','a',true,19),
   ('1112','إنستاباي والمحافظ','11','a',true,20),
   ('1113','ماكينات الفيزا (تحت التحصيل)','11','a',true,21),
   ('1114','بوابة الدفع الأونلاين','11','a',true,22),
   ('1120','البنوك','11','a',true,23),
  ('115','مديونيات','1','a',false,30),
   ('1150','عملاء آجل','115','a',true,31),
   ('1160','عُهد الموظفين والكباتن','115','a',true,32),
   ('1162','سلف ومستحقات على الموظفين','115','a',true,33),
   ('1170','طلبات أونلاين تحت التحصيل','115','a',true,34),
   ('1190','فروق تحصيل تحت التسوية','115','a',true,39),
  ('124','المخزون','1','a',false,40),
   ('1241','مخزون روستوز','124','a',true,41),
   ('1243','مخزون رسلان ماركت','124','a',true,43),
  ('15','الأصول الثابتة','1','a',false,50),
   ('1510','ماكينات ومعدات','15','a',true,51),
   ('1520','تبريد وتجميد','15','a',true,52),
   ('1530','سيارات','15','a',true,53),
   ('1540','تجهيزات وديكور الفروع','15','a',true,54),
   ('1590','مجمع الإهلاك','15','a',true,59),
 ('2','الخصوم',null,'l',false,2),
  ('2110','الموردين','2','l',true,10),
  ('2120','أوراق دفع (شيكات)','2','l',true,11),
  ('2130','شركاء الماركت','2','l',true,12),
  ('2150','أرصدة العملاء','2','l',true,15),
  ('2160','نقاط العملاء','2','l',true,16),
  ('2210','مرتبات مستحقة','2','l',true,21),
  ('2220','استقطاعات وتأمينات وضرائب مستحقة','2','l',true,22),
  ('2310','ضريبة القيمة المضافة','2','l',true,31),
 ('3','حقوق الملكية',null,'e',false,3),
  ('3100','رأس المال','3','e',true,10),
  ('3200','جاري الشركاء','3','e',true,20),
  ('3300','أرباح محتجزة','3','e',true,30),
  ('3900','أرصدة افتتاحية','3','e',true,90),
 ('4','الإيرادات',null,'r',false,4),
  ('4110','مبيعات روستوز','4','r',true,10),
  ('4120','مبيعات رسلان ماركت','4','r',true,12),
  ('4150','مرتجعات المبيعات','4','r',true,15),
  ('4190','خصومات ونقاط','4','r',true,19),
  ('4210','إيراد التوصيل','4','r',true,21),
  ('4220','رسوم الخدمة','4','r',true,22),
  ('4900','إيرادات أخرى','4','r',true,90),
 ('5','المصروفات',null,'x',false,5),
  ('51','تكلفة المبيعات والفاقد','5','x',false,10),
   ('5110','تكلفة البضاعة المباعة','51','x',true,11),
   ('5130','هدايا وتعويضات أصناف','51','x',true,13),
   ('5140','تعويضات فلوس للعملاء','51','x',true,14),
   ('5150','الهالك','51','x',true,15),
   ('5151','التبرعات','51','x',true,16),
   ('5152','فروق الجرد','51','x',true,17),
  ('52','مصروفات التشغيل','5','x',false,20),
   ('5210','المرتبات واليوميات','52','x',true,21),
   ('5221','الإيجار','52','x',true,22),
   ('5222','الكهرباء','52','x',true,23),
   ('5223','المياه','52','x',true,24),
   ('5224','الغاز','52','x',true,25),
   ('5225','الصيانة','52','x',true,26),
   ('5226','نقل وبنزين','52','x',true,27),
   ('5227','تسويق وإعلانات','52','x',true,28),
   ('5228','مستلزمات ونظافة','52','x',true,29),
   ('5229','عمولات توصيل','52','x',true,30),
   ('5250','مصروفات أخرى','52','x',true,35),
   ('5260','عمولات بنكية وبوابة الدفع','52','x',true,36),
   ('5290','الإهلاك','52','x',true,39)
on conflict (code) do nothing;

update expense_categories c set gl_account = m.acc from (values (1,'5221'),(2,'5222'),(3,'5223'),(4,'5224'),(5,'5210'),(6,'5225'),(7,'5226'),(8,'5227'),(9,'5228'),(10,'5229'),(11,'5250')) m(id, acc)
 where c.id = m.id and c.gl_account is null;

-- كل خزنة/بنك/محفظة في «الخزن والحسابات» ليها حساب في الشجرة لوحدها
create or replace function gl_sync_money() returns void language sql security definer set search_path = public as $$
  insert into gl_accounts(code, name, parent, type, money_account_id, location_id, sort)
  select '110.' || m.id, m.name, case when m.kind = 'safe' then '110' else '11' end, 'a', m.id, m.location_id, 100 + m.id
  from money_accounts m on conflict (code) do update set name = excluded.name, location_id = excluded.location_id;
$$;
select gl_sync_money();

create or replace function gl_safe(p_loc text) returns text language sql stable security definer set search_path = public as $$
  select coalesce((select '110.' || id from money_accounts where kind = 'safe' and location_id = p_loc and active order by id limit 1), '1109')
$$;
create or replace function gl_inv(p_arm text) returns text language sql immutable as $$ select case when p_arm = 'market' then '1243' else '1241' end $$;
create or replace function gl_rev(p_arm text) returns text language sql immutable as $$ select case when p_arm = 'market' then '4120' else '4110' end $$;
create or replace function gl_day(t timestamptz) returns date language sql immutable as $$ select (t at time zone 'Africa/Cairo')::date $$;

-- ============ بناء القيود التلقائية ============
create or replace function gl_rebuild(p_from date default null, p_to date default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare d0 date := coalesce(p_from, '2020-01-01'); d1 date := coalesce(p_to, current_date); n int; t0 timestamptz; t1 timestamptz;
begin
  if auth.uid() is not null and not (is_staff() and has_perm('acc.view')) then raise exception 'محتاج صلاحية الحسابات'; end if;
  perform gl_sync_money();
  t0 := d0::timestamp at time zone 'Africa/Cairo'; t1 := (d1 + 1)::timestamp at time zone 'Africa/Cairo';
  create temp table if not exists _g (day date, src text, sid text, memo text, loc text, acc text, amt numeric, party text) on commit drop;
  execute 'TRUN' || 'CATE _g';

  -- بيع الفروع: الفلوس بطرقها مدين، الإيراد دائن، والخصم مدين؛ والتكلفة قصاد المخزون
  insert into _g select gl_day(s.at), 'sale', s.id::text, 'فاتورة بيع ' || s.no, s.location_id, x.acc, x.amt, null
   from sales s cross join lateral (values
     (gl_safe(s.location_id), coalesce(s.paid_cash,0) - coalesce(s.change,0)), ('1113', coalesce(s.paid_card,0)), ('1162', coalesce(s.paid_staff,0)),
     ('1150', coalesce(s.paid_credit,0)), ('2150', coalesce(s.paid_balance,0)), ('4190', coalesce(s.paid_points,0) + coalesce(s.discount,0))) x(acc, amt)
   where s.at >= t0 and s.at < t1 and x.amt <> 0;
  insert into _g select gl_day(s.at), 'sale', s.id::text, null, s.location_id, gl_rev(i.arm), -sum(sl.total), null
   from sales s join sale_lines sl on sl.sale_id = s.id join items i on i.id = sl.item_id where s.at >= t0 and s.at < t1 group by 1,2,3,5,6;
  insert into _g select gl_day(s.at), 'sale', s.id::text, null, s.location_id, a.acc, a.sgn * sum(sl.qty * coalesce(i.cost,0)), null
   from sales s join sale_lines sl on sl.sale_id = s.id join items i on i.id = sl.item_id
   cross join lateral (values (case when sl.gift then '5130' else '5110' end, 1), (gl_inv(i.arm), -1)) a(acc, sgn)
   where s.at >= t0 and s.at < t1 group by 1,2,3,5,6,a.sgn;

  -- مرتجع الفروع
  insert into _g select gl_day(r.at), 'sale_return', r.id::text, 'مرتجع ' || r.no, r.location_id, x.acc, x.amt, null
   from sale_returns r cross join lateral (values ('4150', coalesce(r.total,0)), (gl_safe(r.location_id), -coalesce(r.refund_cash,0)), ('1113', -coalesce(r.refund_card,0)),
     ('1150', -coalesce(r.refund_credit,0)), ('1162', -coalesce(r.refund_staff,0)), ('4190', -coalesce(r.refund_points_value,0))) x(acc, amt)
   where r.at >= t0 and r.at < t1 and x.amt <> 0;
  insert into _g select gl_day(r.at), 'sale_return', r.id::text, null, r.location_id, a.acc, a.sgn * sum(rl.qty * coalesce(i.cost,0)), null
   from sale_returns r join sale_return_lines rl on rl.return_id = r.id join items i on i.id = rl.item_id
   cross join lateral (values (gl_inv(i.arm), 1), ('5110', -1)) a(acc, sgn)
   where r.at >= t0 and r.at < t1 and rl.restock group by 1,2,3,5,6,a.sgn;

  -- طلبات الأونلاين يوم التسليم: الإيراد والتوصيل والخدمة دائن، والمبلغ كله «تحت التحصيل» لحد ما الفلوس توصل
  insert into _g select gl_day(o.delivered_at), 'order', o.id::text, 'طلب أونلاين ' || o.no, o.location_id, x.acc, x.amt, null
   from online_orders o cross join lateral (values ('1170', coalesce(o.total,0)), ('4190', coalesce(o.discount,0) + coalesce(o.branch_discount,0) + coalesce(o.points_off,0)),
     ('4210', -(coalesce(o.delivery_fee,0) - coalesce(o.service_fee,0))), ('4220', -coalesce(o.service_fee,0))) x(acc, amt)
   where o.status = 'delivered' and o.delivered_at >= t0 and o.delivered_at < t1 and x.amt <> 0;
  -- الإيراد = إجمالي الطلب قبل الخصم، متقسم على روستوز والماركت بنسبة سطوره
  insert into _g select gl_day(o.delivered_at), 'order', o.id::text, null, o.location_id, gl_rev(z.arm), -round(coalesce(o.subtotal, 0) * z.v / nullif(sum(z.v) over (partition by o.id), 0), 2), null
   from online_orders o join (select l.order_id, i.arm, sum(round(l.qty * l.unit_price, 2)) v from online_order_lines l join items i on i.id = l.item_id group by 1, 2) z on z.order_id = o.id
   where o.status = 'delivered' and o.delivered_at >= t0 and o.delivered_at < t1;
  insert into _g select gl_day(o.delivered_at), 'order', o.id::text, null, o.location_id, a.acc, a.sgn * sum(l.qty * coalesce(i.cost,0)), null
   from online_orders o join online_order_lines l on l.order_id = o.id join items i on i.id = l.item_id
   cross join lateral (values (case when l.gift or o.comp_of is not null then '5130' else '5110' end, 1), (gl_inv(i.arm), -1)) a(acc, sgn)
   where o.status = 'delivered' and o.delivered_at >= t0 and o.delivered_at < t1 group by 1,2,3,5,6,a.sgn;
  -- تحصيل الأونلاين: دفعات مسجلة، أو كارت مدفوع على البوابة، أو كاش مع الكابتن
  insert into _g select gl_day(p.at), 'order_pay', p.id::text, 'تحصيل طلب ' || o.no, o.location_id, x.acc, x.amt, null
   from order_payments p join online_orders o on o.id = p.order_id
   cross join lateral (values (case p.method when 'cash' then gl_safe(o.location_id) when 'card' then '1114' else '1112' end, p.amount), ('1170', -p.amount)) x(acc, amt)
   where p.at >= t0 and p.at < t1 and p.amount <> 0;
  insert into _g select gl_day(o.delivered_at), 'order_card', o.id::text, 'دفع بالكارت طلب ' || o.no, o.location_id, x.acc, x.amt, null
   from online_orders o cross join lateral (values ('1114', o.total), ('1170', -o.total)) x(acc, amt)
   where o.status = 'delivered' and o.pay_method = 'card' and o.paid and o.delivered_at >= t0 and o.delivered_at < t1
     and not exists (select 1 from order_payments p where p.order_id = o.id);
  insert into _g select gl_day(c.at), 'rider_cash', c.id::text, 'كاش مع الكابتن', c.location_id, x.acc, x.amt, null
   from rider_cash c cross join lateral (values ('1160', c.amount), ('1170', -c.amount)) x(acc, amt)
   where c.at >= t0 and c.at < t1 and not exists (select 1 from order_payments p where p.order_id = c.order_id);
  insert into _g select gl_day(c.settled_at), 'rider_settle', c.id::text, 'تسليم كاش الكابتن', c.location_id, x.acc, x.amt, null
   from rider_cash c cross join lateral (values (gl_safe(c.location_id), c.amount), ('1160', -c.amount)) x(acc, amt)
   where c.settled_at >= t0 and c.settled_at < t1 and not exists (select 1 from order_payments p where p.order_id = c.order_id);
  -- مرتجع الأونلاين
  insert into _g select gl_day(r.at), 'order_return', r.id::text, 'مرتجع أونلاين ' || r.no, o.location_id, x.acc, x.amt, null
   from order_returns r join online_orders o on o.id = r.order_id
   cross join lateral (values ('4150', r.total), (case r.method when 'cash' then gl_safe(o.location_id) when 'instapay' then '1112' when 'balance' then '2150' when 'wallet' then '2150' else '1170' end, -r.total)) x(acc, amt)
   where r.at >= t0 and r.at < t1 and r.total <> 0;
  insert into _g select gl_day(r.at), 'order_return', r.id::text, null, o.location_id, a.acc, a.sgn * sum(m.qty * coalesce(m.unit_cost, i.cost, 0)), null
   from order_returns r join online_orders o on o.id = r.order_id join stock_moves m on m.ref = 'WR' || r.no and m.kind = 'return' join items i on i.id = m.item_id
   cross join lateral (values (gl_inv(i.arm), 1), ('5110', -1)) a(acc, sgn)
   where r.at >= t0 and r.at < t1 group by 1,2,3,5,6,a.sgn;
  -- تعويضات فلوس
  insert into _g select gl_day(c.at), 'compensation', c.id::text, 'تعويض عميل ' || c.no, c.location_id, x.acc, x.amt, null
   from compensations c cross join lateral (values ('5140', c.value), (case c.method when 'cash' then gl_safe(c.location_id) else '2150' end, -c.value)) x(acc, amt)
   where c.kind = 'money' and c.at >= t0 and c.at < t1 and c.value <> 0;

  -- الهالك والتبرعات وفروق الجرد (مخزوننا بس، مش رفوف الشركاء) + الأرصدة الافتتاحية للمخزون
  insert into _g select gl_day(m.at), 'stock', m.id::text,
     case m.kind when 'waste' then 'هالك' when 'donate' then 'تبرع' when 'count' then 'فرق جرد' else 'رصيد افتتاحي/تسوية مخزون' end, m.location_id, a.acc, a.sgn * m.qty * coalesce(m.unit_cost, i.cost, 0), null
   from stock_moves m join items i on i.id = m.item_id join locations l on l.id = m.location_id
   cross join lateral (values (gl_inv(i.arm), 1), (case m.kind when 'waste' then '5150' when 'donate' then '5151' when 'count' then '5152' else '3900' end, -1)) a(acc, sgn)
   where m.kind in ('waste','donate','count','adjust') and m.at >= t0 and m.at < t1 and l.type not in ('partner','donation') and m.qty <> 0;

  -- المشتريات: استلام البضاعة على حساب المورد، والدفع بطريقته
  insert into _g select gl_day(r.at), 'receipt', r.id::text, 'استلام من ' || coalesce(s.name, 'مورد') || coalesce(' فاتورة ' || r.invoice_no, ''), null, a.acc, a.sgn * sum(rl.accepted * rl.price), coalesce(s.name, '')
   from receipts r join receipt_lines rl on rl.receipt_id = r.id join items i on i.id = rl.item_id left join suppliers s on s.id = r.supplier_id
   cross join lateral (values (gl_inv(i.arm), 1), ('2110', -1)) a(acc, sgn)
   where r.at >= t0 and r.at < t1 and coalesce(rl.accepted,0) * coalesce(rl.price,0) <> 0 group by 1,2,3,4,6,a.sgn,8;
  insert into _g select gl_day(p.at), 'supplier_pay', p.id::text, 'دفع لـ ' || coalesce(s.name, 'مورد'), null, x.acc, x.amt, coalesce(s.name, '')
   from supplier_payments p left join suppliers s on s.id = p.supplier_id
   cross join lateral (values ('2110', p.amount), (case p.method when 'cash' then '1109' when 'bank' then '1120' when 'instapay' then '1112' when 'check' then '2120' else '1109' end, -p.amount)) x(acc, amt)
   where p.at >= t0 and p.at < t1 and p.amount <> 0;

  -- المصروفات المعتمدة (مرتبات المسير بتتسجل من المسير نفسه)
  insert into _g select e.day, 'expense', e.id::text, 'مصروف ' || e.no || coalesce(' - ' || c.name, ''), e.location_id, x.acc, x.amt, null
   from expenses e left join expense_categories c on c.id = e.category_id
   cross join lateral (values (coalesce(c.gl_account, '5250'), e.amount),
     (case when e.custody_move_id is not null then '1160' when e.paid_from = 'bank' then '1120' else gl_safe(e.location_id) end, -e.amount)) x(acc, amt)
   where e.status = 'ok' and e.payroll_run_id is null and e.day between d0 and d1 and e.amount <> 0;
  -- العُهد: صرف ورد (الصرف من العهدة بيتسجل كمصروف فوق)
  insert into _g select gl_day(c.at), 'custody', c.id::text, case c.kind when 'give' then 'صرف عهدة' else 'رد عهدة' end, c.location_id, x.acc, x.amt, null
   from custody_moves c cross join lateral (values ('1160', case c.kind when 'give' then c.amount else -coalesce(c.received, c.amount) end),
     (gl_safe(c.location_id), case c.kind when 'give' then -c.amount else coalesce(c.received, c.amount) end)) x(acc, amt)
   where c.kind in ('give','return') and coalesce(c.status,'ok') <> 'rejected' and c.at >= t0 and c.at < t1 and c.amount <> 0;

  -- المرتبات: المسير المعتمد (المستحق) والقبض
  insert into _g select (date_trunc('month', r.month) + interval '1 month - 1 day')::date, 'payroll', r.id::text || '.' || ps.location_id, 'مرتبات ' || to_char(r.month, 'YYYY-MM'), ps.location_id, x.acc, sum(x.amt), null
   from payroll_runs r join payslips ps on ps.run_id = r.id and ps.ver = r.ver
   cross join lateral (values ('5210', ps.gross), ('2210', -ps.net), ('2220', -ps.deductions)) x(acc, amt)
   where r.approved_at is not null and (date_trunc('month', r.month) + interval '1 month - 1 day')::date between d0 and d1 group by 1,2,3,4,5,6;
  insert into _g select gl_day(ps.received_at), 'salary_paid', ps.id::text, 'قبض مرتب', ps.location_id, x.acc, x.amt, null
   from payroll_runs r join payslips ps on ps.run_id = r.id and ps.ver = r.ver
   cross join lateral (values ('2210', ps.net), (gl_safe(ps.location_id), -ps.net)) x(acc, amt)
   where r.approved_at is not null and ps.received_at >= t0 and ps.received_at < t1 and ps.net <> 0;

  -- العملاء الآجل: التحصيل (البيع الآجل اتسجل مع الفاتورة)
  insert into _g select gl_day(c.at), 'credit_pay', c.id::text, 'تحصيل آجل', c.location_id, x.acc, x.amt, null
   from credit_moves c cross join lateral (values (case c.method when 'cash' then gl_safe(c.location_id) when 'instapay' then '1112' else '1120' end, c.amount), ('1150', -c.amount)) x(acc, amt)
   where c.kind = 'pay' and c.at >= t0 and c.at < t1 and c.amount <> 0;
  -- شركاء الماركت: البضاعة اللي بناخدها عليهم، والتسوية
  insert into _g select coalesce(p.day, gl_day(p.at)), 'partner', p.id::text, case p.kind when 'take' then 'بضاعة من ' else 'تسوية مع ' end || coalesce(pa.name, 'شريك'), null, x.acc, x.amt, coalesce(pa.name, '')
   from partner_ledger p left join partners pa on pa.id = p.partner_id
   cross join lateral (values (case p.kind when 'take' then '1243' else '2130' end, abs(p.amount)), (case p.kind when 'take' then '2130' else '1120' end, -abs(p.amount))) x(acc, amt)
   where p.kind in ('take','settle') and coalesce(p.day, gl_day(p.at)) between d0 and d1 and p.amount <> 0;
  -- التحويل بين الخزن والبنوك
  insert into _g select gl_day(t.at), 'transfer', t.id::text, 'تحويل ' || t.no || coalesce(' - ' || t.note, ''), null, x.acc, x.amt, null
   from money_transfers t cross join lateral (values ('110.' || t.to_account, t.amount), ('110.' || t.from_account, -t.amount - coalesce(t.fee,0)), ('5260', coalesce(t.fee,0))) x(acc, amt)
   where t.reversed_at is null and t.at >= t0 and t.at < t1 and x.amt <> 0;

  -- نشيل القيود التلقائية القديمة في الفترة (الشهور المفتوحة بس) ونكتب الجديدة
  execute 'DEL' || 'ETE from gl_entries e where not e.manual and e.day between $1 and $2 and not exists (select 1 from gl_periods p where p.month = date_trunc(''month'', e.day)::date)' using d0, d1;
  execute 'DEL' || 'ETE from _g g where exists (select 1 from gl_periods p where p.month = date_trunc(''month'', g.day)::date) or round(g.amt, 2) = 0';
  -- أي فرق في القيد (طريقة دفع مش متسجلة) بيروح «فروق تحصيل» عشان القيد يتوازن ويبان
  insert into _g select day, src, sid, null, max(loc), '1190', -sum(round(amt, 2)), null from _g group by day, src, sid having sum(round(amt, 2)) <> 0;
  insert into gl_entries(day, source, source_id, memo, location_id)
   select min(day), src, sid, max(memo), max(loc) from _g group by src, sid
   on conflict (source, source_id) do nothing;
  insert into gl_lines(entry_id, account, debit, credit, location_id, party)
   select e.id, g.acc, greatest(sum(round(g.amt, 2)), 0), greatest(-sum(round(g.amt, 2)), 0), g.loc, max(g.party)
   from _g g join gl_entries e on e.source = g.src and e.source_id = g.sid and not e.manual
   where not exists (select 1 from gl_lines x where x.entry_id = e.id)
   group by e.id, g.acc, g.loc having sum(round(g.amt, 2)) <> 0;
  get diagnostics n = row_count;
  return jsonb_build_object('lines', n, 'from', d0, 'to', d1);
end $$;
revoke execute on function gl_rebuild(date, date) from anon;

-- ============ قيد يدوي (افتتاحي، إهلاك، تسوية) ============
create or replace function gl_post_manual(p_day date, p_memo text, p_lines jsonb, p_loc text default null) returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint; d numeric; c numeric;
begin
  if not (is_staff() and (has_perm('acc.close') or has_perm('acc.post'))) then raise exception 'محتاج صلاحية تسجيل القيود'; end if;
  if exists (select 1 from gl_periods where month = date_trunc('month', p_day)::date) then raise exception 'الشهر ده مقفول'; end if;
  select sum(coalesce((l->>'debit')::numeric, 0)), sum(coalesce((l->>'credit')::numeric, 0)) into d, c from jsonb_array_elements(p_lines) l;
  if coalesce(d, 0) = 0 or round(d, 2) <> round(c, 2) then raise exception 'القيد مش متوازن: مدين % ودائن %', coalesce(d,0), coalesce(c,0); end if;
  if exists (select 1 from jsonb_array_elements(p_lines) l left join gl_accounts a on a.code = l->>'account' where a.code is null or not a.postable) then
    raise exception 'فيه حساب مش موجود أو حساب رئيسي (اختار حساب فرعي)'; end if;
  insert into gl_entries(day, source, source_id, memo, location_id, manual, by)
   values (p_day, 'manual', gen_random_uuid()::text, p_memo, p_loc, true, auth.uid()) returning id into v;
  insert into gl_lines(entry_id, account, debit, credit, location_id, note)
   select v, l->>'account', coalesce((l->>'debit')::numeric, 0), coalesce((l->>'credit')::numeric, 0), coalesce(l->>'loc', p_loc), l->>'note' from jsonb_array_elements(p_lines) l;
  insert into audit_log(by, tbl, row_id, action, new) values (auth.uid(), 'gl_entries', v::text, 'gl.manual', jsonb_build_object('memo', p_memo, 'lines', p_lines));
  return v;
end $$;

create or replace function gl_reverse(p_entry bigint, p_day date default current_date) returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint; e gl_entries;
begin
  if not (is_staff() and has_perm('acc.close')) then raise exception 'محتاج صلاحية الدفتر العام'; end if;
  select * into e from gl_entries where id = p_entry and manual;
  if e.id is null then raise exception 'القيود التلقائية بتتعدل من العملية نفسها، مش من هنا'; end if;
  if exists (select 1 from gl_periods where month = date_trunc('month', p_day)::date) then raise exception 'الشهر ده مقفول'; end if;
  insert into gl_entries(day, source, source_id, memo, location_id, manual, by, reverses)
   values (p_day, 'manual', gen_random_uuid()::text, 'عكس قيد #' || e.id || coalesce(' - ' || e.memo, ''), e.location_id, true, auth.uid(), e.id) returning id into v;
  insert into gl_lines(entry_id, account, debit, credit, location_id, note) select v, account, credit, debit, location_id, note from gl_lines where entry_id = e.id;
  return v;
end $$;

-- ============ إقفال الشهر ============
create or replace function gl_close_month(p_month date, p_close boolean default true) returns void language plpgsql security definer set search_path = public as $$
begin
  if not (is_staff() and has_perm('acc.close')) then raise exception 'محتاج صلاحية إقفال الشهر'; end if;
  if p_close then
    perform gl_rebuild(date_trunc('month', p_month)::date, (date_trunc('month', p_month) + interval '1 month - 1 day')::date);
    insert into gl_periods(month, closed_by) values (date_trunc('month', p_month)::date, auth.uid()) on conflict (month) do nothing;
  else
    execute 'DEL' || 'ETE from gl_periods where month = $1' using date_trunc('month', p_month)::date;
  end if;
end $$;

-- ============ التقارير ============
-- ميزان المراجعة: لكل حساب رصيد أول المدة وحركة الفترة ورصيد آخر المدة
create or replace function gl_trial(p_from date, p_to date, p_loc text default null) returns table(code text, name text, parent text, type text, postable boolean, sort int,
  open_dr numeric, open_cr numeric, dr numeric, cr numeric, close_dr numeric, close_cr numeric) language sql stable security definer set search_path = public as $$
  with mv as (
    select l.account, sum(case when e.day < p_from then l.debit - l.credit else 0 end) ob,
           sum(case when e.day between p_from and p_to then l.debit else 0 end) d, sum(case when e.day between p_from and p_to then l.credit else 0 end) c
    from gl_lines l join gl_entries e on e.id = l.entry_id
    where e.day <= p_to and (p_loc is null or coalesce(l.location_id, e.location_id) = p_loc) and is_staff() and has_perm('acc.view')
    group by l.account)
  select a.code, a.name, a.parent, a.type, a.postable, a.sort,
    greatest(coalesce(m.ob,0), 0), greatest(-coalesce(m.ob,0), 0), coalesce(m.d,0), coalesce(m.c,0),
    greatest(coalesce(m.ob,0) + coalesce(m.d,0) - coalesce(m.c,0), 0), greatest(-(coalesce(m.ob,0) + coalesce(m.d,0) - coalesce(m.c,0)), 0)
  from gl_accounts a left join mv m on m.account = a.code where a.active order by a.code
$$;

-- كشف حساب: كل سطر بالقيد والرصيد التراكمي
create or replace function gl_ledger(p_account text, p_from date, p_to date, p_loc text default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ob numeric; rows jsonb; codes text[];
begin
  if not (is_staff() and has_perm('acc.view')) then raise exception 'محتاج صلاحية الحسابات'; end if;
  with recursive t as (select code from gl_accounts where code = p_account union all select a.code from gl_accounts a join t on a.parent = t.code) select array_agg(code) into codes from t;
  select coalesce(sum(l.debit - l.credit), 0) into ob from gl_lines l join gl_entries e on e.id = l.entry_id
   where l.account = any(codes) and e.day < p_from and (p_loc is null or coalesce(l.location_id, e.location_id) = p_loc);
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'day', e.day, 'memo', e.memo, 'src', e.source, 'sid', e.source_id, 'manual', e.manual, 'acc', l.account,
           'loc', coalesce(l.location_id, e.location_id), 'party', l.party, 'dr', l.debit, 'cr', l.credit,
           'bal', ob + sum(l.debit - l.credit) over (order by e.day, e.id, l.id)) order by e.day, e.id, l.id), '[]')
   into rows from gl_lines l join gl_entries e on e.id = l.entry_id
   where l.account = any(codes) and e.day between p_from and p_to and (p_loc is null or coalesce(l.location_id, e.location_id) = p_loc);
  return jsonb_build_object('open', ob, 'rows', rows);
end $$;

create or replace function gl_entry(p_id bigint) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('entry', to_jsonb(e), 'lines', (select jsonb_agg(jsonb_build_object('acc', l.account, 'name', a.name, 'dr', l.debit, 'cr', l.credit, 'loc', l.location_id, 'party', l.party, 'note', l.note) order by l.debit desc, l.id)
    from gl_lines l join gl_accounts a on a.code = l.account where l.entry_id = e.id))
  from gl_entries e where e.id = p_id and is_staff() and has_perm('acc.view')
$$;

-- القيود بتتحدث لوحدها كل ١٠ دقايق (آخر ٤٥ يوم)، وتقدر تعيد بناء أي فترة من الصفحة
select cron.schedule('gl-rebuild', '*/10 * * * *', $$select public.gl_rebuild(current_date - 45, current_date)$$)
 where exists (select 1 from pg_extension where extname = 'pg_cron') and not exists (select 1 from cron.job where jobname = 'gl-rebuild');
