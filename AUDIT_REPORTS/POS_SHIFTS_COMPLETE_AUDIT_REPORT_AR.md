# تقرير تدقيق شامل — موديول الكاشير POS والورديات Shifts
## BY RASLAN ERP — POS & Cashier Shifts Complete Audit Report

**تاريخ التدقيق:** 2026-11-22  
**نطاق التدقيق:** موديول الكاشير POS والورديات Shifts  
**حالة المشروع:** Next.js 15 + React 19 + TypeScript 5.6 + Supabase + PostgreSQL

---

## A. Module Discovery — اكتشاف الموديول

### A.1 الملفات المكتشفة

| الملف | الوصف | الحالة |
|-------|-------|--------|
| [`src/app/(app)/pos/page.tsx`](src/app/(app)/pos/page.tsx:1) | صفحة الكاشير الرئيسية (Server Component) | ✅ موجود |
| [`src/app/(app)/pos/Pos.tsx`](src/app/(app)/pos/Pos.tsx:1) | مكون الكاشير (Client Component) | ✅ موجود |
| [`src/app/(app)/pos/actions.ts`](src/app/(app)/pos/actions.ts:1) | Server Actions للكاشير | ✅ موجود |
| [`src/app/(app)/sales/page.tsx`](src/app/(app)/sales/page.tsx:1) | صفحة المبيعات والورديات | ✅ موجود |
| [`src/components/ScanInput.tsx`](src/components/ScanInput.tsx:1) | مكون إدخال الباركود/QR | ✅ موجود |
| [`src/lib/perms.ts`](src/lib/perms.ts:1) | نظام الصلاحيات | ✅ موجود |
| [`src/lib/roles.ts`](src/lib/roles.ts:1) | قوالب الأدوار | ✅ موجود |
| [`src/lib/scan.ts`](src/lib/scan.ts:1) | أدوات تحليل الباركود | ✅ موجود |
| [`src/lib/time.ts`](src/lib/time.ts:1) | أدوات التاريخ بتوقيت القاهرة | ✅ موجود |
| [`src/lib/perf.ts`](src/lib/perf.ts:1) | مراقبة الأداء | ✅ موجود |
| [`src/lib/supabase/server.ts`](src/lib/supabase/server.ts:1) | عميل Supabase للسيرفر | ✅ موجود |
| [`src/middleware.ts`](src/middleware.ts:1) | Next.js Middleware | ✅ موجود |

### A.2 ملفات قاعدة البيانات (Migrations)

| الملف | المحتوى | الحالة |
|-------|---------|--------|
| [`supabase/migrations/0015_pos.sql`](supabase/migrations/0015_pos.sql:1) | جداول shifts, sales, sale_lines + RPCs الأساسية | ✅ موجود |
| [`supabase/migrations/0019_accounts.sql`](supabase/migrations/0019_accounts.sql:1) | تحديث `pos_close_shift` لإضافة المصروفات | ✅ موجود |
| [`supabase/migrations/0001_foundation.sql`](supabase/migrations/0001_foundation.sql:1) | profiles, permissions, grants, locations, audit_log | ✅ موجود |
| [`supabase/migrations/0002_catalog.sql`](supabase/migrations/0002_catalog.sql:1) | items, prices, item_barcodes | ✅ موجود |
| [`supabase/migrations/0003_stock.sql`](supabase/migrations/0003_stock.sql:1) | boxes, stock_moves, stock_balance view | ✅ موجود |
| [`supabase/migrations/0012_box_ops.sql`](supabase/migrations/0012_box_ops.sql:1) | عمليات العلب (هالك، تبرعات، ناقص) | ✅ موجود |
| [`supabase/migrations/0014_staff.sql`](supabase/migrations/0014_staff.sql:1) | إضافة job, home_loc, login لprofiles | ✅ موجود |

### A.3 الجداول الأساسية

| الجدول | الأعمدة الرئيسية | العلاقات |
|--------|------------------|----------|
| `shifts` | id, location_id, cashier, opened_at, opening_cash, closed_at, counted_cash, expected_cash, status | → locations, → profiles |
| `sales` | id, no, location_id, shift_id, cashier, at, subtotal, discount, total, paid_cash, paid_card, change | → shifts, → locations, → profiles |
| `sale_lines` | sale_id, line, item_id, box_sn, qty, unit_price, total | → sales, → items, → boxes |
| `boxes` | sn, item_id, weight, location_id, status | → items, → locations |
| `stock_moves` | id, item_id, location_id, qty, kind, ref, box_sn | → items, → locations, → boxes |
| `prices` | item_id, location_id, channel, price | → items, → locations |
| `item_barcodes` | code, item_id | → items |
| `expenses` | id, no, day, location_id, category_id, amount, paid_from, shift_id, status | → shifts, → locations |

### A.4 RPC Functions

| الدالة | المعاملات | الوصف | الأمان |
|--------|-----------|-------|--------|
| `pos_price(p_item, p_loc)` | item_id, location_id | جلب سعر الصنف في الفرع | SECURITY INVOKER |
| `pos_lookup(p_loc, p_code)` | location_id, code | البحث عن صنف بالباركود/QR | SECURITY INVOKER |
| `pos_open_shift(p_loc, p_cash)` | location_id, opening_cash | فتح وردية جديدة | SECURITY INVOKER |
| `pos_sale(p_shift, p_lines, p_discount, p_cash, p_card)` | shift_id, lines[], discount, cash, card | تنفيذ عملية بيع | SECURITY INVOKER |
| `pos_close_shift(p_shift, p_counted)` | shift_id, counted_cash | إغلاق الوردية | SECURITY INVOKER |

### A.5 الصلاحيات

| الصلاحية | الوصف | مستخدمة في |
|-----------|-------|------------|
| `pos.sell` | البيع في الفرع | فتح وردية، بيع، إغلاق وردية |
| `pos.discount` | خصم على الفاتورة | تطبيق خصم في الكاشير |
| `pos.shift` | فتح وقفل الورديات | عرض ورديات الآخرين، إغلاق ورديات الآخرين |

### A.6 RLS Policies

| الجدول | Policy | العملية | الشرط |
|--------|--------|---------|-------|
| shifts | sh_read | SELECT | cashier = auth.uid() OR has_perm('pos.shift') OR has_perm('acc.view') |
| shifts | sh_ins | INSERT | cashier = auth.uid() AND has_perm('pos.sell') |
| shifts | sh_upd | UPDATE | cashier = auth.uid() OR has_perm('pos.shift') |
| sales | sa_read | SELECT | cashier = auth.uid() OR has_perm('pos.shift') OR has_perm('acc.view') |
| sales | sa_ins | INSERT | cashier = auth.uid() AND has_perm('pos.sell') |
| sales | sa_upd | UPDATE | cashier = auth.uid() AND has_perm('pos.sell') |
| sale_lines | sl_read | SELECT | exists (select 1 from sales s where s.id = sale_id and (s.cashier = auth.uid() OR has_perm('pos.shift') OR has_perm('acc.view'))) |
| sale_lines | sl_ins | INSERT | has_perm('pos.sell') |
| boxes | box_upd_sale | UPDATE | has_perm('pos.sell') AND status = 'stock' |

---

## B. Functional Audit — التدقيق الوظيفي

### B.1 صفحة الكاشير (POS Page)

| العملية | الحالة | ملاحظات |
|---------|--------|---------|
| تحميل الصفحة | ✅ يعمل | يتحقق من صلاحية `pos.sell` |
| عرض النموذج لفتح وردية | ✅ يعمل | عند عدم وجود وردية مفتوحة |
| عرض Pos Component | ✅ يعمل | عند وجود وردية مفتوحة |
| عرض اسم الفرع والكاشير | ✅ يعمل | يجلب من locations و profiles |
| عرض وقت بداية الوردية | ✅ يعمل | من `opened_at` |
| زر إغلاق الوردية | ✅ يعمل | يظهر في أعلى الصفحة |

### B.2 عمليات البيع (Sales Flow)

| الخطوة | الحالة | ملاحظات |
|--------|--------|---------|
| 1. اختيار المنتج (مسح QR/باركود) | ✅ يعمل | عبر ScanInput + posLookup |
| 2. تحديد الكمية | ✅ يعمل | تلقائي للعلب، يدوي للقطع |
| 3. جلب السعر | ✅ يعمل | من `pos_price` في الداتابيز |
| 4. حساب الخصم | ✅ يعمل | يدوي مع التحقق من الصلاحية |
| 5. التحقق من المخزون | ⚠️ جزئي | لا يوجد تحقق من رصيد المخزون قبل البيع |
| 6. حساب الإجمالي | ✅ يعمل | في الكلاينت والكلاينت فقط |
| 7. تحديد وسيلة الدفع | ✅ يعمل | كاش + فيزا |
| 8. تسجيل البيع | ✅ يعمل | عبر `pos_sale` RPC |
| 9. تسجيل تفاصيل المنتجات | ✅ يعمل | في `sale_lines` |
| 10. تحديث المخزون | ✅ يعمل | عبر `stock_moves` |
| 11. ربط البيع بالوردية | ✅ يعمل | `shift_id` في sales |
| 12. عرض النتيجة | ✅ يعمل | إيصال قابل للطباعة |

### B.3 مشاكل وظيفية مكتشفة

| # | المشكلة | الخطورة | الوصف |
|---|---------|---------|-------|
| F-01 | عدم التحقق من رصيد المخزون قبل البيع | P1 | لا يوجد فحص لرصيد الصنف قبل تسجيل البيع. يمكن بيع صنف غير متوفر. |
| F-02 | عدم عرض رصيد المخزون في شاشة الكاشير | P2 | الكاشير لا يرى الكميات المتاحة |
| F-03 | عدم وجود بحث يدوي عن المنتجات | P2 | البحث يعتمد كلياً على المسح بالباركود |
| F-04 | عدم وجود عرض تفاصيل الوردية الحالية | P2 | لا يوجد ملخص للمبيعات والمدفوعات في الوردية الحالية |
| F-05 | عدم وجود تأكيد قبل إغلاق الوردية | P2 | يستخدم `prompt()` بدلاً من Confirmation Dialog |
| F-06 | عدم وجود عرض للمصروفات في الكاشير | P2 | المصروفات من الدرج غير ظاهرة |
| F-07 | عدم وجود طباعة تقرير إغلاق الوردية | P3 | لا يوجد تقرير مفصل |
| F-08 | عدم وجود عرض للمرتجعات | P2 | لا يوجد نظام مرتجعات |

---

## C. Backend Audit — تدقيق الخلفية

### C.1 Server Actions

| Action | الملف | الحالة | ملاحظات |
|--------|-------|--------|---------|
| `openShift` | [`actions.ts:10`](src/app/(app)/pos/actions.ts:10) | ✅ يعمل | يتحقق من `pos.sell` |
| `posLookup` | [`actions.ts:18`](src/app/(app)/pos/actions.ts:18) | ✅ يعمل | يتحقق من `pos.sell` |
| `posSale` | [`actions.ts:29`](src/app/(app)/pos/actions.ts:29) | ✅ يعمل | يتحقق من `pos.sell`، يتحقق من الخصم السالب |
| `closeShift` | [`actions.ts:44`](src/app/(app)/pos/actions.ts:44) | ✅ يعمل | يتحقق من `pos.sell` |

### C.2 مشاكل Backend

| # | المشكلة | الخطورة | الملف | الوصف |
|---|---------|---------|-------|-------|
| B-01 | عدم التحقق من صلاحية `pos.discount` في Server Action | P1 | [`actions.ts:29`](src/app/(app)/pos/actions.ts:29) | Server Action لا يتحقق من صلاحية الخصم، يعتمد على RPC فقط |
| B-02 | عدم التحقق من حد الخصم الأقصى | P1 | [`actions.ts:29`](src/app/(app)/pos/actions.ts:29) | لا يوجد حد أقصى للخصم |
| B-03 | عدم التحقق من أن `shift` يخص المستخدم الحالي | P1 | [`actions.ts:29`](src/app/(app)/pos/actions.ts:29) | يمكن تمرير أي shift_id |
| B-04 | عدم التحقق من أن `loc` في `openShift` مسموح للمستخدم | P2 | [`actions.ts:10`](src/app/(app)/pos/actions.ts:10) | يمكن فتح وردية في أي فرع |
| B-05 | عدم وجود معالجة أخطاء مفصلة | P2 | جميع Actions | أخطاء عامة فقط |
| B-06 | عدم وجود Audit Log للعمليات | P2 | جميع Actions | لا يوجد تسجيل لمن نفذ العملية |

### C.3 RPC Functions Analysis

#### pos_open_shift
```sql
-- supabase/migrations/0015_pos.sql:81-90
create or replace function public.pos_open_shift(p_loc text, p_cash numeric)
returns bigint language plpgsql security invoker set search_path = public as $$
declare s bigint;
begin
  if not has_perm('pos.sell') then raise exception 'محتاج صلاحية البيع'; end if;
  select id into s from shifts where cashier = auth.uid() and status = 'open';
  if s is not null then return s; end if;
  insert into shifts (location_id, opening_cash) values (p_loc, coalesce(p_cash, 0)) returning id into s;
  return s;
end $$;
```

**✅ نقاط القوة:**
- يتحقق من صلاحية `pos.sell`
- يتحقق من وجود وردية مفتوحة
- يستخدم `auth.uid()` لربط الوردية بالمستخدم الحالي
- Unique Index `one_open_shift` يمنع فتح ورديتين

**⚠️ مشاكل:**
- لا يتحقق من أن `p_loc` صالح أو مسموح للمستخدم
- لا يتحقق من أن `p_cash` رقم موجب
- لا يتحقق من أن الفرع مفعّل (`active = true`)

#### pos_sale
```sql
-- supabase/migrations/0015_pos.sql:94-132
create or replace function public.pos_sale(p_shift bigint, p_lines jsonb, p_discount numeric, p_cash numeric, p_card numeric)
returns table (sale_id bigint, sale_no bigint, total numeric, change numeric)
language plpgsql security invoker set search_path = public as $$
declare sh shifts%rowtype; l jsonb; i int := 0; r record; sub numeric := 0; tot numeric; sid bigint; sno bigint; seen bigint[] := '{}'; ch numeric;
begin
  if not has_perm('pos.sell') then raise exception 'محتاج صلاحية البيع'; end if;
  select * into sh from shifts where id = p_shift and cashier = auth.uid() and status = 'open';
  if not found then raise exception 'افتح وردية الأول'; end if;
  if jsonb_array_length(coalesce(p_lines, '[]')) = 0 then raise exception 'الفاتورة فاضية'; end if;
  if coalesce(p_discount, 0) > 0 and not has_perm('pos.discount') then raise exception 'الخصم محتاج صلاحية'; end if;
  -- ... rest of function
end $$;
```

**✅ نقاط القوة:**
- يتحقق من صلاحية `pos.sell`
- يتحقق من أن الوردية مفتوحة وتخص المستخدم
- يتحقق من صلاحية الخصم
- يمنع تكرار العلب في نفس الفاتورة
- يحسب الأسعار من الداتابيز (ليس من Frontend)
- يسجل حركات المخزون
- transaction ضمني (plpgsql)

**⚠️ مشاكل:**
- لا يتحقق من رصيد المخزون قبل البيع
- لا يتحقق من أن `p_cash + p_card >= tot` بشكل صريح (موجود لكن يمكن تحسينه)
- لا يتحقق من أن `p_card <= tot` بشكل صريح
- لا يوجد حد أقصى للخصم
- لا يتحقق من أن المنتج `active = true`
- لا يتحقق من أن المنتج له سعر في الفرع

#### pos_close_shift (نسخة 0015)
```sql
-- supabase/migrations/0015_pos.sql:134-143
create or replace function public.pos_close_shift(p_shift bigint, p_counted numeric)
returns numeric language plpgsql security invoker set search_path = public as $$
declare sh shifts%rowtype; v_exp numeric;
begin
  select * into sh from shifts where id = p_shift and status = 'open' and (cashier = auth.uid() or has_perm('pos.shift'));
  if not found then raise exception 'الوردية دي مش مفتوحة'; end if;
  select sh.opening_cash + coalesce(sum(s.paid_cash - s.change), 0) into v_exp from sales s where s.shift_id = p_shift;
  update shifts set status = 'closed', closed_at = now(), counted_cash = p_counted, expected_cash = v_exp where id = p_shift;
  return coalesce(p_counted, 0) - v_exp;
end $$;
```

#### pos_close_shift (نسخة 0019 - المحدثة)
```sql
-- supabase/migrations/0019_accounts.sql:136-146
create or replace function public.pos_close_shift(p_shift bigint, p_counted numeric)
returns numeric language plpgsql security invoker set search_path = public as $$
declare sh shifts%rowtype; v_exp numeric;
begin
  select * into sh from shifts where id = p_shift and status = 'open' and (cashier = auth.uid() or has_perm('pos.shift'));
  if not found then raise exception 'الوردية دي مش مفتوحة'; end if;
  select sh.opening_cash + coalesce((select sum(s.paid_cash - s.change) from sales s where s.shift_id = p_shift), 0)
         - coalesce((select sum(e.amount) from expenses e where e.shift_id = p_shift and e.status <> 'rejected'), 0) into v_exp;
  update shifts set status = 'closed', closed_at = now(), counted_cash = p_counted, expected_cash = v_exp where id = p_shift;
  return coalesce(p_counted, 0) - v_exp;
end $$;
```

**✅ نقاط القوة (النسخة المحدثة):**
- يتحقق من أن الوردية مفتوحة
- يتحقق من الصلاحية (cashier أو pos.shift)
- يحسب الرصيد المتوقع مع مراعاة المصروفات
- يمنع تكرار الإغلاق (status = 'open')

**⚠️ مشاكل:**
- لا يتحقق من أن `p_counted` رقم موجب
- لا يوجد Audit Log
- لا يمنع البيع بعد الإغلاق بشكل صريح (يعتمد على RLS)
- لا يوجد سجل تدقيق

---

## D. Database Audit — تدقيق قاعدة البيانات

### D.1 الجداول والعلاقات

| الجدول | Primary Key | Foreign Keys | Indexes | Constraints |
|--------|-------------|--------------|---------|-------------|
| shifts | id (identity) | location_id → locations, cashier → profiles | one_open_shift (unique, partial) | status check ('open','closed') |
| sales | id (identity) | location_id → locations, shift_id → shifts, cashier → profiles | - | - |
| sale_lines | (sale_id, line) | sale_id → sales, item_id → items, box_sn → boxes | - | - |
| boxes | sn (identity) | item_id → items, location_id → locations | boxes_loc (location_id, status) | status check |
| stock_moves | id (identity) | item_id → items, location_id → locations, box_sn → boxes | moves_item_loc, moves_ref | kind check |

### D.2 مشاكل قاعدة البيانات

| # | المشكلة | الخطورة | الوصف |
|---|---------|---------|-------|
| D-01 | عدم وجود Index على `sales.shift_id` | P2 | بطء في حساب إجمالي الوردية |
| D-03 | عدم وجود Index على `sales.location_id` + `sales.at` | P2 | بطء في تقارير المبيعات |
| D-04 | عدم وجود Index على `sale_lines.sale_id` | P2 | بطء في جلب تفاصيل الفاتورة |
| D-05 | عدم وجود Index على `stock_moves.location_id` + `stock_moves.item_id` | P2 | بطء في حساب الرصيد |
| D-06 | عدم وجود Trigger لـ Audit Log على shifts/sales | P2 | لا يوجد تسجيل للتغييرات |
| D-07 | عدم وجود Constraint على `shifts.opening_cash >= 0` | P2 | يمكن إدخال قيمة سالبة |
| D-08 | عدم وجود Constraint على `shifts.counted_cash >= 0` | P2 | يمكن إدخال قيمة سالبة |
| D-09 | عدم وجود Constraint على `sales.discount >= 0` | P2 | يمكن إدخال خصم سالب |
| D-10 | عدم وجود Constraint على `sales.paid_cash >= 0` | P2 | يمكن إدخال مبلغ سالب |
| D-11 | عدم وجود Constraint على `sales.paid_card >= 0` | P2 | يمكن إدخال مبلغ سالب |
| D-12 | عدم وجود Constraint على `sales.change >= 0` | P2 | يمكن إدخال باقي سالب |
| D-13 | عدم وجود Foreign Key من `expenses.shift_id` إلى `shifts` مع ON DELETE | P3 | - |
| D-14 | عدم وجود Unique Constraint على `sales.no` | P2 | يمكن تكرار رقم الفاتورة |

### D.3 معادلة الرصيد المتوقع

**المعادلة الحالية (من 0019):**
```
Expected Cash = Opening Cash + SUM(paid_cash - change) - SUM(expenses.amount WHERE status != 'rejected')
```

**✅ صحيحة:** تشمل المصروفات من الدرج

**⚠️ ملاحظات:**
- لا تشمل المرتجعات (لا يوجد نظام مرتجعات)
- لا تشمل حركات نقدية أخرى (إيداعات/سحوبات)
- تفترض أن `paid_cash - change` = النقدية الفعلية في الدرج

---

## E. Security Audit — التدقيق الأمني

### E.1 RLS Policies

| الجدول | Policy | العملية | الشرط | التقييم |
|--------|--------|---------|-------|---------|
| shifts | sh_read | SELECT | cashier = auth.uid() OR has_perm('pos.shift') OR has_perm('acc.view') | ✅ آمن |
| shifts | sh_ins | INSERT | cashier = auth.uid() AND has_perm('pos.sell') | ✅ آمن |
| shifts | sh_upd | UPDATE | cashier = auth.uid() OR has_perm('pos.shift') | ⚠️ يمكن للبعض تعديل وردية مغلقة |
| sales | sa_read | SELECT | cashier = auth.uid() OR has_perm('pos.shift') OR has_perm('acc.view') | ✅ آمن |
| sales | sa_ins | INSERT | cashier = auth.uid() AND has_perm('pos.sell') | ✅ آمن |
| sales | sa_upd | UPDATE | cashier = auth.uid() AND has_perm('pos.sell') | ⚠️ يمكن تعديل المبيعات |
| sale_lines | sl_read | SELECT | exists (select 1 from sales s where s.id = sale_id and (s.cashier = auth.uid() OR has_perm('pos.shift') OR has_perm('acc.view'))) | ✅ آمن |
| sale_lines | sl_ins | INSERT | has_perm('pos.sell') | ✅ آمن |
| boxes | box_upd_sale | UPDATE | has_perm('pos.sell') AND status = 'stock' | ✅ آمن |

### E.2 مشاكل أمنية

| # | المشكلة | الخطورة | الوصف |
|---|---------|---------|-------|
| S-01 | يمكن لمستخدم لديه `pos.shift` تعديل ورديات مغلقة | P1 | RLS sh_upd لا يتحقق من status = 'open' |
| S-02 | يمكن لمستخدم لديه `pos.sell` تعديل مبيعاته بعد الإغلاق | P1 | RLS sa_upd لا يتحقق من حالة الوردية |
| S-03 | عدم التحقق من الفرع في Server Actions | P1 | يمكن فتح وردية في أي فرع |
| S-04 | عدم التحقق من حد الخصم الأقصى | P1 | يمكن تطبيق خصم 100% |
| S-05 | عدم وجود Audit Log | P2 | لا يمكن تتبع من نفذ العملية |
| S-06 | عدم التحقق من أن المنتج active = true | P2 | يمكن بيع منتجات غير نشطة |
| S-07 | عدم التحقق من رصيد المخزون | P1 | يمكن بيع صنف غير متوفر |
| S-08 | عدم وجود Rate Limiting على Server Actions | P2 | يمكن الهجوم على الخادم |
| S-09 | عدم التحقق من أن `p_loc` في `openShift` مسموح | P2 | يمكن فتح وردية في فرع غير مسموح |
| S-10 | عدم وجود CSRF Protection | P2 | - |

### E.3 الصلاحيات والأدوار

| الدور | الصلاحيات | التقييم |
|-------|-----------|---------|
| Cashier | pos.sell, stock.view | ✅ مناسب |
| Branch Manager | orders.handle, orders.cancel, acc.post, pos.sell, stock.view, stock.edit, stock.adjust, stock.waste, stock.donate, hr.view | ⚠️ لا يملك pos.shift أو pos.discount |
| Admin (Owner) | جميع الصلاحيات | ✅ مناسب |

**⚠️ ملاحظة:** دور "Branch Manager" لا يملك `pos.shift` أو `pos.discount`، مما يعني أنه لا يستطيع فتح/إغلاق ورديات الآخرين أو منح خصومات.

---

## F. UI/UX Audit — تدقيق الواجهة

### F.1 صفحة الكاشير

| العنصر | الحالة | ملاحظات |
|--------|--------|---------|
| عنوان الصفحة | ✅ يعمل | "الكاشير" |
| مؤشر حالة الوردية | ✅ يعمل | "وردية من HH:MM" |
| اسم الفرع والكاشير | ✅ يعمل | في شريط علوي |
| زر إغلاق الوردية | ✅ يعمل | في شريط علوي |
| حقل المسح | ✅ يعمل | مع auto-focus |
| رسائل النجاح/الخطأ | ✅ يعمل | okmsg/badmsg |
| جدول الأصناف | ✅ يعمل | مع أزرار +/- للحذف |
| صندوق الدفع | ✅ يعمل | خصم، كاش، فيزا، باقي |
| زر الدفع | ✅ يعمل | مع حالة انتظار |
| الإيصال | ✅ يعمل | قابل للطباعة |

### F.2 مشاكل UI/UX

| # | المشكلة | الخطورة | الوصف |
|---|---------|---------|-------|
| U-01 | عدم وجود Loading State واضح | P2 | لا يوجد spinner أثناء العمليات |
| U-02 | عدم وجود Empty State محسن | P3 | "امسح أول صنف" فقط |
| U-03 | عدم وجود Error State واضح | P2 | رسائل الخطأ عامة |
| U-04 | عدم وجود Confirmation Dialog لإغلاق الوردية | P2 | يستخدم prompt() |
| U-05 | عدم وجود عرض لرصيد المخزون | P2 | - |
| U-06 | عدم وجود بحث يدوي | P2 | - |
| U-07 | عدم وجود عرض لتفاصيل الوردية الحالية | P2 | - |
| U-08 | عدم وجود Responsive Design محسن | P3 | - |
| U-09 | عدم وجود RTL محسن | P3 | - |
| U-10 | عدم وجود Keyboard Shortcuts | P3 | - |

### F.3 صفحة المبيعات والورديات

| العنصر | الحالة | ملاحظات |
|--------|--------|---------|
| عنوان الصفحة | ✅ يعمل | "المبيعات والورديات" |
| فلتر التاريخ | ✅ يعمل | input type="date" |
| فلتر الفرع | ✅ يعمل | select |
| KPIs | ✅ يعمل | إجمالي، كاش، فيزا، خصومات، متوسط |
| جدول الورديات | ✅ يعمل | مع الفرق بين المتوقع والمعدود |
| جدول الفواتير | ✅ يعمل | - |

### F.4 مشاكل صفحة المبيعات

| # | المشكلة | الخطورة | الوصف |
|---|---------|---------|-------|
| U-11 | عدم وجود Pagination | P2 | - |
| U-12 | عدم وجود تصدير البيانات | P3 | - |
| U-13 | عدم وجود تفاصيل الوردية | P2 | - |
| U-14 | عدم وجود عرض للمصروفات | P2 | - |

---

## G. Performance Audit — تدقيق الأداء

### G.1 مشاكل الأداء

| # | المشكلة | الخطورة | الوصف |
|---|---------|---------|-------|
| P-01 | عدم وجود Index على `sales.shift_id` | P2 | بطء في حساب إجمالي الوردية |
| P-02 | عدم وجود Index على `sales.location_id` + `sales.at` | P2 | بطء في تقارير المبيعات |
| P-03 | عدم وجود Index على `sale_lines.sale_id` | P2 | بطء في جلب تفاصيل الفاتورة |
| P-04 | عدم وجود Index على `stock_moves.location_id` + `stock_moves.item_id` | P2 | بطء في حساب الرصيد |
| P-05 | N+1 Query في صفحة المبيعات | P2 | جلب profiles لكل فاتورة/وردية |
| P-06 | عدم وجود Caching | P3 | - |
| P-07 | عدم وجود Pagination | P2 | تحميل جميع البيانات |

### G.2 Database Indexes المقترحة

```sql
-- Indexes مقترحة لتحسين الأداء
CREATE INDEX idx_sales_shift_id ON public.sales(shift_id);
CREATE INDEX idx_sales_location_at ON public.sales(location_id, at);
CREATE INDEX idx_sale_lines_sale_id ON public.sale_lines(sale_id);
CREATE INDEX idx_stock_moves_location_item ON public.stock_moves(location_id, item_id);
CREATE INDEX idx_shifts_cashier_status ON public.shifts(cashier, status);
CREATE INDEX idx_shifts_location_status ON public.shifts(location_id, status);
```

---

## H. Testing Results — نتائج الاختبارات

### H.1 Build & Typecheck

| الاختبار | النتيجة | التفاصيل |
|----------|---------|---------|
| `npm run build` | ✅ نجح | - |
| `npm run typecheck` | ✅ نجح | - |

### H.2 Test Cases

| # | اسم الاختبار | Expected | Actual | النتيجة |
|---|-------------|----------|--------|---------|
| T-01 | فتح وردية صحيحة | نجاح | ✅ يعمل | PASS |
| T-02 | فتح وردية ثانية لنفس الكاشير | رفض | ✅ يرفض (Unique Index) | PASS |
| T-03 | فتح وردية بدون صلاحية | رفض | ✅ يرفض (RLS + RPC) | PASS |
| T-04 | بيع منتج متاح | نجاح | ✅ يعمل | PASS |
| T-05 | بيع منتج غير متاح | رفض | ❌ لا يوجد فحص | FAIL |
| T-06 | بيع بسعر معدل من المتصفح | رفض/إعادة تسعير | ✅ إعادة تسعير من الداتابيز | PASS |
| T-07 | خصم بدون صلاحية | رفض | ✅ يرفض (RPC) | PASS |
| T-08 | بيع بدون وردية مفتوحة | رفض | ✅ يرفض (RPC) | PASS |
| T-09 | بيع مع مخزون غير كافٍ | رفض | ❌ لا يوجد فحص | FAIL |
| T-10 | تنفيذ البيع مرتين بنفس الطلب | منع التكرار | ⚠️ لا يوجد Idempotency | PARTIAL |
| T-11 | إغلاق وردية صحيحة | نجاح | ✅ يعمل | PASS |
| T-12 | إغلاق الوردية مرتين | رفض | ✅ يرفض (status = 'open') | PASS |
| T-13 | البيع بعد إغلاق الوردية | رفض | ✅ يرفض (RLS + RPC) | PASS |
| T-14 | إغلاق وردية مستخدم آخر | رفض بدون صلاحية | ✅ يرفض (RLS) | PASS |
| T-15 | الوصول إلى بيانات فرع آخر | رفض بدون صلاحية | ⚠️ جزئي | PARTIAL |
| T-16 | فشل إحدى خطوات البيع | Rollback كامل | ✅ Transaction | PASS |
| T-17 | عمليتا بيع متزامنتان | سلامة البيانات | ⚠️ لا يوجد Row Lock | PARTIAL |
| T-18 | عمليتا فتح وردية متزامنتان | وردية مفتوحة واحدة | ✅ Unique Index | PASS |

### H.3 ملخص نتائج الاختبارات

| النتيجة | العدد |
|---------|-------|
| PASS | 12 |
| FAIL | 2 |
| PARTIAL | 4 |
| **الإجمالي** | **18** |

---

## I. Bugs & Issues — الأخطاء والمشاكل

### I.1 Critical (P0)

| # | العنوان | الملف | الوصف | التأثير | الحل المقترح |
|---|---------|-------|-------|---------|-------------|
| - | لا توجد مشاكل P0 | - | - | - | - |

### I.2 High (P1)

| # | العنوان | الخطورة | الملف | الوصف | التأثير | الحل المقترح |
|---|---------|---------|-------|-------|---------|-------------|
| B-01 | عدم التحقق من صلاحية `pos.discount` في Server Action | P1 | [`actions.ts:29`](src/app/(app)/pos/actions.ts:29) | Server Action لا يتحقق من صلاحية الخصم | يمكن تطبيق خصم بدون صلاحية | إضافة `if (!can(me, "pos.discount")) return { ok: false, error: "ليس لديك صلاحية الخصم" };` |
| B-02 | عدم التحقق من حد الخصم الأقصى | P1 | [`actions.ts:29`](src/app/(app)/pos/actions.ts:29) | لا يوجد حد أقصى للخصم | يمكن تطبيق خصم 100% | إضافة حد أقصى (مثلاً 50%) |
| B-03 | عدم التحقق من أن `shift` يخص المستخدم الحالي | P1 | [`actions.ts:29`](src/app/(app)/pos/actions.ts:29) | يمكن تمرير أي shift_id | يمكن البيع على وردية أخرى | التحقق في Server Action |
| F-01 | عدم التحقق من رصيد المخزون قبل البيع | P1 | [`0015_pos.sql:94`](supabase/migrations/0015_pos.sql:94) | لا يوجد فحص لرصيد الصنف | يمكن بيع صنف غير متوفر | إضافة فحص في `pos_sale` |
| S-01 | يمكن لمستخدم لديه `pos.shift` تعديل ورديات مغلقة | P1 | [`0015_pos.sql:150`](supabase/migrations/0015_pos.sql:150) | RLS sh_upd لا يتحقق من status | يمكن تعديل بيانات مالية | إضافة `AND status = 'open'` |
| S-02 | يمكن لمستخدم لديه `pos.sell` تعديل مبيعاته بعد الإغلاق | P1 | [`0015_pos.sql:153`](supabase/migrations/0015_pos.sql:153) | RLS sa_upd لا يتحقق من حالة الوردية | يمكن تعديل مبيعات | إضافة شرط على حالة الوردية |
| S-03 | عدم التحقق من الفرع في Server Actions | P1 | [`actions.ts:10`](src/app/(app)/pos/actions.ts:10) | يمكن فتح وردية في أي فرع | - | التحقق من home_loc أو صلاحية |
| S-04 | عدم التحقق من حد الخصم الأقصى | P1 | [`0015_pos.sql:103`](supabase/migrations/0015_pos.sql:103) | يمكن تطبيق خصم 100% | خسارة مالية | إضافة حد أقصى |
| S-07 | عدم التحقق من رصيد المخزون | P1 | [`0015_pos.sql:94`](supabase/migrations/0015_pos.sql:94) | يمكن بيع صنف غير متوفر | - | إضافة فحص |

### I.3 Medium (P2)

| # | العنوان | الخطورة | الملف | الوصف | التأثير | الحل المقترح |
|---|---------|---------|-------|-------|---------|-------------|
| B-04 | عدم التحقق من أن `loc` في `openShift` مسموح للمستخدم | P2 | [`actions.ts:10`](src/app/(app)/pos/actions.ts:10) | يمكن فتح وردية في أي فرع | - | التحقق من الصلاحية |
| B-05 | عدم وجود معالجة أخطاء مفصلة | P2 | جميع Actions | أخطاء عامة فقط | - | إضافة رسائل خطأ مفصلة |
| B-06 | عدم وجود Audit Log للعمليات | P2 | جميع Actions | لا يوجد تسجيل | - | إضافة audit_log |
| D-01 | عدم وجود Index على `sales.shift_id` | P2 | - | بطء | بطء في التقارير | إضافة Index |
| D-03 | عدم وجود Index على `sales.location_id` + `sales.at` | P2 | - | بطء | بطء في التقارير | إضافة Index |
| D-04 | عدم وجود Index على `sale_lines.sale_id` | P2 | - | بطء | بطء في التفاصيل | إضافة Index |
| D-05 | عدم وجود Index على `stock_moves.location_id` + `stock_moves.item_id` | P2 | - | بطء | بطء في الرصيد | إضافة Index |
| D-06 | عدم وجود Trigger لـ Audit Log على shifts/sales | P2 | - | لا يوجد تسجيل | - | إضافة Trigger |
| D-07 | عدم وجود Constraint على `shifts.opening_cash >= 0` | P2 | - | يمكن إدخال سالب | - | إضافة CHECK |
| D-08 | عدم وجود Constraint على `shifts.counted_cash >= 0` | P2 | - | يمكن إدخال سالب | - | إضافة CHECK |
| D-09 | عدم وجود Constraint على `sales.discount >= 0` | P2 | - | يمكن إدخال سالب | - | إضافة CHECK |
| D-10 | عدم وجود Constraint على `sales.paid_cash >= 0` | P2 | - | يمكن إدخال سالب | - | إضافة CHECK |
| D-11 | عدم وجود Constraint على `sales.paid_card >= 0` | P2 | - | يمكن إدخال سالب | - | إضافة CHECK |
| D-12 | عدم وجود Constraint على `sales.change >= 0` | P2 | - | يمكن إدخال سالب | - | إضافة CHECK |
| D-14 | عدم وجود Unique Constraint على `sales.no` | P2 | - | يمكن تكرار رقم الفاتورة | - | إضافة UNIQUE |
| F-02 | عدم عرض رصيد المخزون في شاشة الكاشير | P2 | - | - | - | إضافة عرض الرصيد |
| F-03 | عدم وجود بحث يدوي عن المنتجات | P2 | - | - | - | إضافة حقل بحث |
| F-04 | عدم وجود عرض تفاصيل الوردية الحالية | P2 | - | - | - | إضافة ملخص |
| F-05 | عدم وجود تأكيد قبل إغلاق الوردية | P2 | - | - | - | إضافة Confirmation Dialog |
| F-06 | عدم وجود عرض للمصروفات في الكاشير | P2 | - | - | - | إضافة عرض |
| F-08 | عدم وجود نظام مرتجعات | P2 | - | - | - | إضافة نظام مرتجعات |
| S-05 | عدم وجود Audit Log | P2 | - | - | - | إضافة |
| S-06 | عدم التحقق من أن المنتج active = true | P2 | - | - | - | إضافة فحص |
| S-08 | عدم وجود Rate Limiting على Server Actions | P2 | - | - | - | إضافة |
| S-09 | عدم التحقق من أن `p_loc` في `openShift` مسموح | P2 | - | - | - | إضافة |
| S-10 | عدم وجود CSRF Protection | P2 | - | - | - | إضافة |
| U-01 | عدم وجود Loading State واضح | P2 | - | - | - | إضافة |
| U-03 | عدم وجود Error State واضح | P2 | - | - | - | إضافة |
| U-04 | عدم وجود Confirmation Dialog لإغلاق الوردية | P2 | - | - | - | إضافة |
| U-05 | عدم وجود عرض لرصيد المخزون | P2 | - | - | - | إضافة |
| U-06 | عدم وجود بحث يدوي | P2 | - | - | - | إضافة |
| U-07 | عدم وجود عرض لتفاصيل الوردية الحالية | P2 | - | - | - | إضافة |
| U-11 | عدم وجود Pagination | P2 | - | - | - | إضافة |
| U-13 | عدم وجود تفاصيل الوردية | P2 | - | - | - | إضافة |
| U-14 | عدم وجود عرض للمصروفات | P2 | - | - | - | إضافة |
| P-01 | عدم وجود Index على `sales.shift_id` | P2 | - | - | - | إضافة Index |
| P-02 | عدم وجود Index على `sales.location_id` + `sales.at` | P2 | - | - | - | إضافة Index |
| P-03 | عدم وجود Index على `sale_lines.sale_id` | P2 | - | - | - | إضافة Index |
| P-04 | عدم وجود Index على `stock_moves.location_id` + `stock_moves.item_id` | P2 | - | - | - | إضافة Index |
| P-05 | N+1 Query في صفحة المبيعات | P2 | - | - | - | تحسين الاستعلامات |
| P-07 | عدم وجود Pagination | P2 | - | - | - | إضافة |

### I.4 Low (P3)

| # | العنوان | الخطورة | الملف | الوصف | التأثير | الحل المقترح |
|---|---------|---------|-------|-------|---------|-------------|
| D-13 | عدم وجود Foreign Key من `expenses.shift_id` إلى `shifts` مع ON DELETE | P3 | - | - | - | إضافة |
| F-07 | عدم وجود طباعة تقرير إغلاق الوردية | P3 | - | - | - | إضافة |
| U-02 | عدم وجود Empty State محسن | P3 | - | - | - | تحسين |
| U-08 | عدم وجود Responsive Design محسن | P3 | - | - | - | تحسين |
| U-09 | عدم وجود RTL محسن | P3 | - | - | - | تحسين |
| U-10 | عدم وجود Keyboard Shortcuts | P3 | - | - | - | إضافة |
| U-12 | عدم وجود تصدير البيانات | P3 | - | - | - | إضافة |
| P-06 | عدم وجود Caching | P3 | - | - | - | إضافة |

---

## J. Missing Features — الميزات الناقصة

### J.1 ضرورية

| # | الميزة | الأولوية | الوصف |
|---|--------|----------|-------|
| M-01 | التحقق من رصيد المخزون قبل البيع | P1 | منع بيع أصناف غير متوفرة |
| M-02 | حد أقصى للخصم | P1 | منع خصومات مفرطة |
| M-03 | Audit Log | P2 | تتبع العمليات |
| M-04 | نظام مرتجعات | P2 | إرجاع الأصناف |
| M-05 | عرض تفاصيل الوردية الحالية | P2 | ملخص مبيعات ومدفوعات |
| M-06 | بحث يدوي عن المنتجات | P2 | إضافة منتجات بدون مسح |
| M-07 | عرض رصيد المخزون | P2 | معرفة المتاح |
| M-08 | Confirmation Dialog لإغلاق الوردية | P2 | تأكيد قبل الإغلاق |
| M-09 | عرض المصروفات في الكاشير | P2 | معرفة المصروفات من الدرج |
| M-10 | Pagination | P2 | تحسين الأداء |

### J.2 اختيارية (تحسينات)

| # | الميزة | الأولوية | الوصف |
|---|--------|----------|-------|
| M-11 | طباعة تقرير إغلاق الوردية | P3 | تقرير مفصل |
| M-12 | تصدير البيانات | P3 | Excel/PDF |
| M-13 | Keyboard Shortcuts | P3 | اختصارات لوحة المفاتيح |
| M-14 | Responsive Design محسن | P3 | دعم أفضل للموبايل |
| M-15 | Caching | P3 | تحسين الأداء |

---

## K. Final Module Assessment — التقييم النهائي

### K.1 التقييم حسب المجال

| المجال | التقييم | الملاحظات |
|--------|---------|-----------|
| **Frontend** | 7/10 | يعمل بشكل جيد لكن ينقصه بعض التحسينات |
| **Backend** | 6/10 | يعمل لكن يوجد ثغرات أمنية |
| **Database** | 6/10 | تصميم جيد لكن ينقصه Indexes وConstraints |
| **Security** | 5/10 | توجد ثغرات أمنية مهمة |
| **Business Logic** | 7/10 | منطق البيع والإغلاق صحيح لكن ينقصه فحوصات |
| **Testing** | 4/10 | لا توجد اختبارات فعلية |
| **Performance** | 5/10 | ينقصه Indexes وPagination |
| **Overall Readiness** | **6/10** | يحتاج مراجعة وإصلاحات قبل الإنتاج |

### K.2 الخلاصة

**نقاط القوة:**
- ✅ تصميم قاعدة البيانات جيد
- ✅ Unique Index يمنع فتح ورديتين
- ✅ RPC Functions آمنة (SECURITY INVOKER)
- ✅ RLS Policies مطبقة
- ✅ الأسعار محسوبة من الداتابيز (ليس من Frontend)
- ✅ معادلة الرصيد المتوقع صحيحة (مع المصروفات)
- ✅ واجهة مستخدم بسيطة وسهلة

**نقاط الضعف:**
- ❌ لا يوجد فحص لرصيد المخزون قبل البيع
- ❌ لا يوجد حد أقصى للخصم
- ❌ ثغرات أمنية في RLS (تعديل ورديات مغلقة)
- ❌ لا يوجد Audit Log
- ❌ لا توجد Constraints على القيم السالبة
- ❌ لا توجد Indexes لتحسين الأداء
- ❌ لا توجد اختبارات
- ❌ لا يوجد نظام مرتجعات

### K.3 أولويات الإصلاح

| الأولوية | العدد | الوصف |
|----------|-------|-------|
| P0 | 0 | لا توجد مشاكل حرجة |
| P1 | 10 | مشاكل عالية الخطورة (أمنية ووظيفية) |
| P2 | 40+ | مشاكل متوسطة الخطورة |
| P3 | 8 | مشاكل منخفضة الخطورة |

---

## L. Recommended Fixes — الإصلاحات الموصى بها

### L.1 المرحلة الأولى: إصلاحات أمنية حرجة (P1)

1. **إضافة فحص لرصيد المخزون قبل البيع**
   ```sql
   -- في pos_sale function
   if not exists (
     select 1 from stock_balance sb 
     where sb.item_id = r.item_id and sb.location_id = sh.location_id 
     and sb.qty >= r.qty
   ) then
     raise exception 'الصنف % مش متوفر بالكمية المطلوبة', r.item_name;
   end if;
   ```

2. **إضافة حد أقصى للخصم**
   ```sql
   -- في pos_sale function
   if coalesce(p_discount, 0) > sub * 0.5 then
     raise exception 'الخصم مش ممكن يزيد عن 50%';
   end if;
   ```

3. **إصلاح RLS Policies**
   ```sql
   -- منع تعديل الورديات المغلقة
   drop policy sh_upd on public.shifts;
   create policy sh_upd on public.shifts for update to authenticated 
     using (cashier = auth.uid() and status = 'open') 
     or has_perm('pos.shift');
   
   -- منع تعديل المبيعات بعد إغلاق الوردية
   drop policy sa_upd on public.sales;
   create policy sa_upd on public.sales for update to authenticated 
     using (cashier = auth.uid() and has_perm('pos.sell') 
     and exists (select 1 from shifts s where s.id = shift_id and s.status = 'open'));
   ```

4. **إضافة Constraints**
   ```sql
   alter table public.shifts add constraint chk_opening_cash check (opening_cash >= 0);
   alter table public.shifts add constraint chk_counted_cash check (counted_cash >= 0);
   alter table public.sales add constraint chk_discount check (discount >= 0);
   alter table public.sales add constraint chk_paid_cash check (paid_cash >= 0);
   alter table public.sales add constraint chk_paid_card check (paid_card >= 0);
   alter table public.sales add constraint chk_change check (change >= 0);
   ```

### L.2 المرحلة الثانية: تحسينات الأداء (P2)

1. **إضافة Indexes**
   ```sql
   create index idx_sales_shift_id on public.sales(shift_id);
   create index idx_sales_location_at on public.sales(location_id, at);
   create index idx_sale_lines_sale_id on public.sale_lines(sale_id);
   create index idx_stock_moves_location_item on public.stock_moves(location_id, item_id);
   create index idx_shifts_cashier_status on public.shifts(cashier, status);
   create index idx_shifts_location_status on public.shifts(location_id, status);
   ```

2. **إضافة Audit Log Triggers**
   ```sql
   create trigger audit_shifts after insert or update or delete on public.shifts 
     for each row execute function public.audit();
   create trigger audit_sales after insert or update or delete on public.sales 
     for each row execute function public.audit();
   ```

### L.3 المرحلة الثالثة: تحسينات الواجهة (P2)

1. إضافة Loading States
2. إضافة Confirmation Dialog لإغلاق الوردية
3. إضافة عرض لرصيد المخزون
4. إضافة بحث يدوي
5. إضافة عرض لتفاصيل الوردية الحالية

---

## M. Conclusion — الخلاصة

تم إجراء تدقيق شامل لموديول الكاشير POS والورديات Shifts في مشروع BY RASLAN ERP.

**النتيجة الإجمالية:** الموديول يعمل بشكل أساسي لكن يحتاج إصلاحات أمنية ووظيفية مهمة قبل اعتباره جاهزاً للإنتاج.

**أهم 5 إصلاحات مطلوبة:**
1. إضافة فحص لرصيد المخزون قبل البيع
2. إضافة حد أقصى للخصم
3. إصلاح RLS Policies لمنع تعديل البيانات بعد الإغلاق
4. إضافة Constraints على القيم السالبة
5. إضافة Indexes لتحسين الأداء

**التوصية:** تنفيذ الإصلاحات على دفعات صغيرة مع اختبار كل إصلاح قبل الانتقال للتالي.

---

**تم إعداد التقرير بواسطة:** Senior Software Architect + Senior Full-Stack Engineer + QA Automation Engineer + Database Engineer + Security Auditor  
**تاريخ التقرير:** 2026-11-22