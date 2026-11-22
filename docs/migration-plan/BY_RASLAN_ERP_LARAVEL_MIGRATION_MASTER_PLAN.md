# BY RASLAN ERP — خطة الترحيل إلى Laravel (Master Plan)

> ملف موحّد يجمع كل مخرجات خطة الترحيل (14 قسماً) — تحليل فقط، بلا تعديل على الكود أو الداتابيز.
> المصدر: docs/migration-plan/ — تاريخ الإعداد: 2026-11-21

## فهرس المحتويات
1. الملخص التنفيذي (Executive Summary)
2. تحليل النظام الحالي (Current System Audit)
3. جرد الموديولات (Modules Inventory)
4. المعمارية المستهدفة (Target Laravel Architecture)
5. خطة الداتابيز (Database Migration Plan)
6. تحليل الأمان والصلاحيات (Security Audit)
7. المواعيد التفصيلية لكل Module وTask (Module Deadlines)
8. مراحل التنفيذ (Implementation Roadmap)
9. تقدير الفريق (Team Estimation)
10. سجل المخاطر (Risk Register)
11. خطة الاختبار وشروط التسليم (Testing & Acceptance)
12. الجدول الزمني النهائي (Master Timeline)
13. تفصيل المهام CSV (Task Breakdown)
14. مخطط جانت (Gantt Chart)

---

# 00 — الملخص التنفيذي (Executive Summary)
## BY RASLAN ERP — Laravel Migration Audit & Detailed Timeline

> **تاريخ الإعداد:** 2026-11-21
> **نوع الوثيقة:** تحليل فقط (Audit) — **لا تنفيذ** ولا تعديل على الكود أو قاعدة البيانات.
> **نقطة البداية:** نظرًا لعدم تحديد تاريخ بداية رسمي، تُعبَّر المدد بـ **أيام عمل (Working Days)** ويُرمز للبداية بـ **Day 1**.

---

## 1. القرار المقترح (مبني على الأدلة)

الجرد الفعلي أثبت أن النظام **متين على مستوى قاعدة البيانات** (48 جدولًا، ~58 دالة، 9 Views، ~13 Trigger، أكثر من 100 سياسة RLS)، ومنطق العمل الحرج معزول داخل PostgreSQL. وعلى الجانب الآخر، النظام **فقير في الاختبارات الآلية** (لا يوجد أي إطار اختبار) وفي **تحصين Edge** (لا Security Headers/CSP)، وفيه **فجوات وظيفية ERP** (لا ضريبة، لا محاسبة قيد مزدوج، لا مرتجعات، لا BOM، لا جرد).

**الاستنتاج:** الترحيل الكامل إلى Laravel **مشروع إعادة بناء كبيرة** (≈ **522 يوم عمل** تقدير واقعي)، ولا يوجد دليل على مشكلة حالية مسببة من Next.js/Supabase تبرر هذه الكلفة. **التوصية: تجميد قرار الترحيل الكامل الآن**، وتنفيذ برنامج سدّ فجوات (اختبارات + تحصين + وظائف ERP) بنفس ميزانية أقل بكثير، مع إعادة تقييم لاحقة.

---

## 2. حجم المشروع الحقيقي (أرقام مؤكدة من الفحص)

| العنصر | العدد | الدليل |
|---|---|---|
| ملفات الترحيل (Migrations) | 27 (`0001..0027`، فجوة `0011` مقصودة) | `supabase/migrations/` |
| الجداول (Tables) | 48 | جرّد بـ `create table public.*` |
| الدوال / RPC (Unique) | ~58 | `create or replace function public.*` |
| الـ Views | 9 | `stock_balance, stock_by_location, box_history, pack_ready, current_routes, spec_current, supplier_ledger, supplier_balances, daily_summary` |
| الـ Triggers | ~13 | ملفات `0001,0002,0006,0007,0008,0020,0022,0026` |
| سياسات RLS | 100+ | عبر كل ملفات الترحيل |
| صفحات الويب (page.tsx) | ~42 | `src/app/**` |
| Server Actions | 53 | `src/app/**/actions.ts` |
| مكونات (React) | 7+ | `src/components/` |
| صفحات التطبيق الجوّال | 8 | `mobile/app/` |
| ملفات الواجهة المكتبية | ~15 | `src/lib/` |

> راجع التفصيل الكامل في `01_CURRENT_SYSTEM_AUDIT.md` و`02_MODULES_INVENTORY.md`.

---

## 3. المدة الإجمالية (Realistic)

| البند | أيام عمل |
|---|---|
| التحليل والتجهيز (Discovery) | 8 |
| تأسيس Laravel Backend | 15 |
| Auth & Authorization | 25 |
| الموديولات التشغيلية (Catalog / Inventory / Transfers / Trips / POS / Purchasing / Production / Packing / Accounts / Orders) | 272 |
| Dashboard / Statistics / Settings / Audit | 40 |
| Frontend Integration | 45 |
| Database Migration & Reconciliation | 25 |
| Security & Performance Testing | 32 |
| Full Testing / UAT | 30 |
| Deployment & Stabilization | 18 |
| Documentation & Training | 12 |
| **الإجمالي (Realistic)** | **≈ 522 يوم عمل** |
| Optimistic (~0.76×) | ≈ 395 |
| Pessimistic (~1.35×) | ≈ 705 |

**المعادل التقويمي (تقريبي):** 522 يوم عمل ≈ **104 أسابيع عمل** ≈ **24 شهرًا** لمطوّر واحد (واقعيًا أقل بسبب الاجتماعات/التعطّل ⇒ أطول). راجع `08_TEAM_ESTIMATION.md` للسيناريوهات.

---

## 4. الفريق وسيناريوهات التسليم

| السيناريو | الفريق | المدة (واقعي) | التسليم التقويمي التقريبي |
|---|---|---|---|
| A | مطوّر Full-Stack واحد | ≈ 522 يوم | ≈ 24 شهرًا |
| B | Backend + Frontend | ≈ 330 يوم | ≈ 15 شهرًا |
| C | فريق متكامل (Backend×2 + Frontend + QA + DevOps جزئي) | ≈ 205 يوم | ≈ 10–11 شهرًا |

> إضافة مطوّرين **لا تقلّل المدة بنفس النسبة** بسبب التبعيات ومهام الـ Integration (راجع `08_TEAM_ESTIMATION.md`).

---

## 5. ما هو ممكن التوازي وما هو مرتبط تسلسليًا

- **متوازٍ:** Catalog / Settings / Audit / Locations (مستقلة نسبيًا).
- **تسلسلي إجباري:** Database Foundation → Auth/Permissions → (Inventory + Catalog) → POS/Purchasing → Accounts → Orders/Delivery.
- **لا يمكن البدء قبل اكتمال سابقه:** كل موديول مالي أو مخزني يعتمد على الـ Models والعلاقات والصلاحيات.

---

## 6. أكبر المخاطر

1. إعادة بناء منطق `PLpgSQL` الحرج (بيع، استلام، حزم، تحويل، تسليم) قد يُدخل انحرافًا سلوكيًا.
2. كسر جسر `auth.uid()` ⇒ انهيار كل RLS.
3. غياب الاختبارات الحالية يجعل «التحقق من التطابق» مكلفًا.
4. ازدواج مصدر الكتابة أثناء الترحيل ⇒ تضارب بيانات.
5. نقل الإشعارات/التكاملات (Expo Push عبر `pg_net`) بلا إعادة محاولة.

---

## 7. القرار المطلوب من الإدارة الآن

| القرار | التوصية |
|---|---|
| هل نبدأ الترحيل الكامل الآن؟ | **لا** — لأسباب هندسية موثّقة. |
| هل نبدأ سدّ الفجوات الآن؟ | **نعم** — اختبارات + Headers + فجوات ERP المطلوبة عملًا. |
| هل نُبقي Supabase Auth و PostgreSQL؟ | **نعم**. |
| هل نُدخل Redis؟ | **لاحقًا عند حاجة مثبتة**. |
| أعلى أولوية إصلاح | الاختبارات الآلية + إغلاق `app.test_mode` + Security Headers. |

> **ملاحظة:** كل الأرقام أعلاه **تقديرات مبنية على تحليل الكود**، ومستوى الثقة موضّح لكل بند في `06_MODULE_DEADLINES.md`. لم تُخترع أي أرقام تكلفة أو مواعيد تقويمية.


---

# 01 — تحليل النظام الحالي (Current System Audit)
## BY RASLAN ERP — Next.js 15 + Supabase (PostgreSQL)

> تحليل مبني على الفحص الفعلي للكود. تصنيف الأدلة: `VERIFIED` / `PARTIALLY VERIFIED` / `NOT VERIFIED`.

---

## 1. نظرة عامة على المعمارية

| الطبقة | التقنية | الدليل |
|---|---|---|
| الواجهة | Next.js 15 (App Router) + React 19 + TypeScript 5.6 | `package.json` |
| الـ Backend | Server Actions + RPC مباشر إلى Supabase | `src/app/**/actions.ts` |
| قاعدة البيانات | PostgreSQL (Supabase Managed) + RLS + PL/pgSQL | `supabase/migrations/*` |
| المصادقة | Supabase Auth (Password للموظفين، OTP للعملاء) | `login-action.ts`, `mobile/app/login.tsx` |
| التخزين | Supabase Storage (bucket `docs` خاص) | `0018_purchasing.sql`, `src/lib/img.ts` |
| التطبيق الجوّال | Expo / React Native | `mobile/` |
| CI/CD | GitHub Actions | `.github/workflows/` |
| اختبارات | **لا توجد** (`VERIFIED`) | لا ملفات `*.test.*`، CI بلا test step |

**الخصيصة المعمارية الأساسية (`VERIFIED`):** منطق العمل الحرج **معزول داخل PostgreSQL** (دوال `security definer`/`invoker` + RLS)، والواجهة طبقة عرض/تنسيق. هذا يجعل «الترحيل إلى Laravel» = **إعادة بناء منطق قائم بالفعل** وليس مجرد نقل مسؤولية.

---

## 2. هيكل المجلدات

```
Byraslan/
├── src/
│   ├── app/
│   │   ├── (app)/            # 30+ صفحة محمية + actions.ts لكل موديول
│   │   ├── login/            # صفحة + login-action.ts
│   │   ├── order/            # طلب العميل من الويب (Shop.tsx + actions)
│   │   ├── t/[token]/        # تتبّع الطلب
│   │   └── layout.tsx, page.tsx
│   ├── components/           # AppSidebar, AppTopbar, Icon, PasswordInput, ScanInput, ThemeToggle, Tile
│   ├── lib/                  # supabase/*, perms, roles, nav, apps, scan, img, rate-limit, password-policy, perf, time
│   └── middleware.ts
├── mobile/                   # Expo app (تطبيق العملاء)
├── supabase/migrations/      # 27 ملف SQL
├── .github/workflows/        # web, mobile, android-apk, publish-apk
├── next.config.ts, package.json, tsconfig.json, .env.example
```

---

## 3. المصادقة والجلسات — `VERIFIED`

- **الموظفون:** `signInWithPassword` بإيميل داخلي `{phone}@staff.byraslan.app` (`src/app/login/login-action.ts`).
- **العملاء:** OTP بالهاتف (`signInWithOtp` + `verifyOtp type:'sms'`) (`mobile/app/login.tsx`).
- **الفصل:** `handle_new_user()` يوجّه بلا-إيميل ⇒ `customers`، وبإيميل ⇒ `profiles` (`0021`, `0025`).
- **الجلسة:** كوكيز عبر `@supabase/ssr` (ويب) + SecureStore مقسّم chunks (موبايل).
- **Rate Limiting:** DB-backed `login_rate_check` 10 محاولات/15 دقيقة، **fail-open** (`src/lib/rate-limit.ts`, `0027`).
- **غياب (`VERIFIED`):** لا Email Verification ولا 2FA/MFA ولا إدارة أجهزة/جلسات ولا Token Revocation صريح.
- **Service Role:** يُستخدم حصرًا في `src/app/(app)/users/staff.ts` عبر `src/lib/supabase/admin.ts`.

---

## 4. الصلاحيات — `VERIFIED`

- **النموذج:** `profiles` + `grants` (perm, until, max_amount, granted_by). المالك يتخطى الكل (`is_owner`).
- **الفرض المزدوج:** الواجهة (`can()` في `src/lib/perms.ts`) + DB (`has_perm`, `perm_limit`, سياسة `staff_only` RESTRICTIVE على كل الجداول — `0021`).
- **القوالب:** 9 أدوار في `src/lib/roles.ts`.
- **حماية التصعيد:** `secure_grant()` (`0027`) مع «سقف التفويض» ومنع منح الذات و`users.manage`.
- **تدقيق:** `audit()` trigger يسجّل على `grants, locations, settings, items, item_specs, override_requests` في جدول `audit_log`.
- **`getMe()`** يقرأ grants حيًّا لكل طلب ⇒ سحب الصلاحية نافذ من الطلب التالي.

---

## 5. قاعدة البيانات — الجداول (48) مجمّعة بالمجال

| المجال | الجداول |
|---|---|
| النواة | `profiles, permissions, grants, locations, settings, audit_log` |
| الكتالوج | `families, items, item_barcodes, prices, price_log` |
| المخزون | `boxes, stock_moves` |
| التحويلات | `transfers, transfer_boxes` |
| المواصفات/الجودة | `suppliers, item_specs, item_suppliers, item_alt_brands, item_spec_versions, receipt_checks, receipt_docs` |
| التجاوز | `override_requests` |
| الميزان | (أعمدة على `items`: `kind, scale_plu`) |
| الإنتاج | `item_routes, prod_orders, prod_steps` |
| المشتريات | `purchase_orders, po_lines, receipts, receipt_lines, lots` |
| الحسابات | `expense_categories, expenses, supplier_payments` |
| الطلبات | `customers, online_orders, online_order_lines, online_order_boxes` |
| التطبيق | `customer_addresses, push_tokens` |
| الرحلات | `crates, trips, trip_crates, trip_boxes` |
| الكاشير | `shifts, sales, sale_lines` |
| تحصين | `rate_limits` |

## 5.1 الـ Views (9) — `VERIFIED`
`stock_balance`، `stock_by_location`، `box_history`، `pack_ready`، `current_routes`، `spec_current`، `supplier_ledger`، `supplier_balances`، `daily_summary` (كلها `security_invoker = true` عدا ما يستدعي `security definer`).

## 5.2 الدوال/RPC (~58) — `VERIFIED` (أمثلة بالمجال)
- النواة/الصلاحيات: `handle_new_user, is_owner, has_perm, is_staff, perm_limit, secure_grant, audit, log_price, can_override, decide_override`.
- المخزون: `transfer_stock, resolve_missing, dispose_boxes, parse_scale_label`.
- التحويلات: `transfer_boxes, receive_transfer`.
- الرحلات: `crate_busy, crate_open, load_box, unload_box, trip_depart`.
- الكاشير: `pos_price, pos_lookup, pos_open_shift, pos_sale, pos_close_shift`.
- الإنتاج/الحزم: `set_route, prod_create, prod_start, prod_finish, pack_box, prod_pack_finish`.
- المشتريات: `receive_po`.
- الحسابات: `add_expense, decide_expense, pay_supplier`.
- الطلبات: `public_menu, public_branches, place_order, track_order, order_status, order_scan, order_unscan, order_deliver`.
- التطبيق: `app_customer, app_me, app_save_name, app_save_address, app_remove_address, app_menu, app_config, app_place_order, app_my_orders, app_register_push, app_request_delete, app_test_login`.
- تحصين: `hit_rate_limit, rate_limit_orders, login_rate_check, login_rate_clear`.

## 5.3 الـ Triggers (~13) — `VERIFIED`
`on_auth_user_created`, `audit_grants`, `audit_locations`, `audit_settings`, `audit_items`, `audit_item_specs`, `audit_overrides`, `prices_log`, `order_push` (إشعار الطلب)، `rate_limit_orders_trg`.

## 5.4 قيود وضمانات مهمة — `VERIFIED`
- `stock_moves` **دفتر غير قابل للتعديل** (التصحيح بحركة عكسية) — تعليق صريح في `0003`.
- `one_open_shift` (فهرس فريد جزئي) يمنع ورديتين مفتوحتين لنفس الكاشير (`0015`).
- `oob_active` (فهرس فريد جزئي) يمنع حجز نفس العلبة في طلبين (`0020`).
- قفل `for update` في `pos_sale`, `receive_po`, `order_*`, `prod_*`, `crate_open`, `trip_depart`.
- قيود `numeric(12,2)` + منع السالب (بـ `NOT VALID`) في `0026`.

---

## 6. التخزين والملفات — `VERIFIED`
- bucket `docs` **خاص**، سياسة `docs_staff_only` (`0021`).
- الرفع من الواجهة بضغط Canvas ⇒ JPEG ثم `createSignedUrl(path, 3600)` (`src/lib/img.ts`).
- **لا تحقق MIME/server-side** ولا فحص محتوى.

---

## 7. Realtime / Background — `VERIFIED` (حالة الغياب/النقص)
- لا استخدام لـ Supabase Realtime في الكود المفحوص؛ التحديث عبر `revalidatePath` بعد الـ Server Actions.
- المهمة الخلفية الوحيدة: إرسال إشعار الدفع عبر `net.http_post` إلى `exp.host` داخل `notify_order_status` (`0022`) — **بلا إعادة محاولة/تسجيل نتيجة**.
- لا Cron Jobs ولا Queues.

---

## 8. التكاملات الخارجية — `VERIFIED`
- **Expo Push** (`https://exp.host/--/api/v2/push/send`) عبر `pg_net` (`0022`).
- **Supabase Auth** كمزوّد هوية.
- لا تكاملات دفع إلكتروني ولا SMS مزوّد خارجي في الكود (OTP يتم داخل Supabase Auth) — `PARTIALLY VERIFIED` (قد يكون مزوّد SMS مضبوطًا في لوحة Supabase).

---

## 9. متغيّرات البيئة — `VERIFIED`
`.env.example` يحتوي: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
مفاتيح سيرفرية مُشار إليها في الكود: `SUPABASE_SERVICE_ROLE_KEY` (`src/lib/supabase/admin.ts`)، ومتغيّرات التطبيق عبر `Constants.expoConfig.extra` (`mobile/lib/supabase.ts`).

---

## 10. معالجة الأخطاء والتسجيل — `PARTIALLY VERIFIED`
- رسائل أخطاء عربية من الـ DB تُمرَّر للواجهة عبر `dbMsg()` (`src/lib/scan.ts`) و`errMsg()` (`mobile/lib/supabase.ts`).
- `src/lib/perf.ts` يقيس زمن طلبات `getMe` (تتبّع أداء بسيط).
- **لا** Error Tracking/Pointer مركزي، ولا Structured Logging، ولا Alerting (`NOT VERIFIED` لوجودها في الإنتاج).

---

## 11. سجل التدقيق — `PARTIALLY VERIFIED`
- يوجد `audit_log` + trigger `audit()` لكنه يُطبَّق على **مجموعة جزئية** من الجداول (`grants, locations, settings, items, item_specs, override_requests`).
- `stock_moves` دفتر تدقيق مخزني غير قابل للتعديل.
- لا سجل موحّد لكل تغييرات الحالة (خصوصًا البيع، الحسابات، الطلبات).

---

## 12. المشاكل المؤكدة (ملخّص)

| # | المشكلة | الشدة | الدليل |
|---|---|---|---|
| A1 | لا اختبارات آلية على الإطلاق | High | `package.json`, CI |
| A2 | لا Security Headers/CSP | High | `next.config.ts` |
| A3 | `app.test_mode` افتراضيًا مُفعَّل | Critical (إنتاج) | `0025_app_test_mode` |
| A4 | Rate limit fail-open | Medium | `rate-limit.ts` |
| A5 | لا فجوة ترقيم ترحيلات مسجّلة… (فجوة `0011` مقصودة) | Info | `0026` (DB-007) |
| A6 | اقتران العملاء بأسماء الجداول/RPC | High | `mobile/lib/supabase.ts`, `src/app/**/actions.ts` |
| A7 | إشعارات Push بلا إعادة محاولة | Medium | `0022` |
| A8 | لا محاسبة قيد مزدوج | High (وظيفي) | لا جداول COA/journal |
| A9 | لا ضريبة/VAT | High (وظيفي) | كل المخططات |
| A10 | لا مرتجعات بيع/شراء | High (وظيفي) | لا دوال/جداول |
| A11 | لا تقييم مخزون/جرد فعلي | Medium | `stock_balance` كميات فقط |


---

# 02 — جرد الموديولات والصفحات والعمليات (Modules Inventory)

> كل موديول موثّق بعدد الصفحات/العمليات/الجداول/RPC/Server Actions/Policies، مستخرَج من الكود الفعلي.
> المصادر: `src/app/**/page.tsx`, `src/app/**/actions.ts`, `supabase/migrations/*`, `src/lib/*`.

## جدول الموديولات المكتشفة فعليًا

| # | Module | Pages | Operations | Server Actions | Tables | RPC | Triggers | Policies | Complexity | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Auth & User Management | 2 | 6 | 3 (+`staff.ts`) | 2 | 1 | 1 | 2 | High | ✅ مكتمل |
| 2 | Roles & Permissions | 1 | 6 | 3 | 3 | 6 | 1 | 4 | High | ✅ مكتمل |
| 3 | Locations/Branches | 2 | 4 | 2 | 1 | 0 | 1 | 2 | Medium | ✅ مكتمل |
| 4 | Items & Families & Barcodes | 1 | 7 | 3 | 5 | 0 | 2 | 10 | High | ✅ مكتمل |
| 5 | Prices | 1 | 4 | 1 | 2 | 1 | 1 | 2 | Medium | ✅ مكتمل |
| 6 | Inventory & Boxes | 2 | 8 | 3 | 2 | 3 | 0 | 6 | Very High | ✅ مكتمل |
| 7 | Stock Ops (adjust/waste/donate/dispose/missing) | 2 | 5 | 3 | 1 | 2 | 0 | 3 | High | ✅ مكتمل |
| 8 | Transfers | 3 | 4 | 3 | 2 | 2 | 0 | 5 | High | ✅ مكتمل |
| 9 | Trips & Loading | 2 | 6 | 6 | 4 | 5 | 0 | 12 | Very High | ✅ مكتمل |
| 10 | POS & Shifts & Sales | 1 | 6 | 4 | 3 | 5 | 0 | 7 | Very High | ✅ مكتمل |
| 11 | Purchasing (PO/Receiving/QA/Lots/Overrides) | 6 | 16 | 13 | 8 | 5 | 1 | 15 | Very High | ✅ مكتمل |
| 12 | Production & Routes | 2 | 6 | 4 | 3 | 5 | 0 | 6 | High | ✅ مكتمل |
| 13 | Packing Station | 1 | 3 | 2 | 1 | 2 | 0 | 1 | High | ✅ مكتمل |
| 14 | Accounts (Expenses/Supplier Payments) | 3 | 6 | 4 | 3 | 5 | 0 | 6 | High | ⚠️ جزئي (بلا قيد مزدوج) |
| 15 | Online Orders & Delivery | 3 | 12 | 4 | 4 | 9 | 2 | 12 | Very High | ✅ مكتمل |
| 16 | Customer App (Mobile API) | (8 mobile) | 12 | 0 (RPC مباشر) | 2 | 12 | 1 | 4 | High | ✅ مكتمل |
| 17 | Statistics & Reports | 1 | 4 | 0 | (views) | 0 | 0 | 0 | Medium | ✅ مكتمل |
| 18 | Settings | 1 | 3 | 0 | 5 | 0 | 1 | 2 | Medium | ✅ مكتمل |
| 19 | Audit Log | 1 | 2 | 0 | 1 | 1 | 6 | 1 | Low | ⚠️ جزئي (تغطية محدودة) |
| 20 | Dashboard | 1 | 2 | 0 | (views) | 0 | 0 | 0 | Low | ✅ مكتمل |

> «✅ مكتمل» = يعمل وظيفيًا. «⚠️ جزئي» = يعمل لكن ناقص ميزات ERP قياسية.

---

## تفصيل العمليات لكل موديول (Operations Breakdown)

### 1. Auth & User Management
- تسجيل دخول موظف (موبايل/إيميل + كلمة مرور).
- تسجيل خروج.
- إنشاء موظف (`createStaff` — Service Role).
- إعادة تعيين كلمة مرور (`resetStaffPassword`).
- تفعيل/تعطيل موظف (`setStaffActive`).
- تسجيل دخول عميل (OTP) + دخول تجريبي (`app_test_login`).

### 2. Roles & Permissions
- عرض قوالب الأدوار (9).
- منح صلاحية (`grant`) — عبر `secure_grant` في `0027`.
- سحب صلاحية (`revoke`).
- حد مبلغ + صلاحية زمنية (`until`, `max_amount`).
- عرض سجل التعديلات على الصلاحيات.
- تقييم الصلاحية (`has_perm`, `perm_limit`).

### 3. Locations / Branches
- عرض الفروع (`/branches/[id]`).
- إضافة موقع (`addLocation`).
- تفعيل/تعطيل موقع (`toggleLocation`).
- أنواع المواقع (factory/section/warehouse/sub/dark/shop/partner/donation).

### 4. Items & Families & Barcodes
- إضافة صنف (`addItem`).
- تعديل صنف (`updateItem`).
- إضافة عائلة (`addFamily`).
- ربط باركود (`item_barcodes`).
- كود الميزان PLU (`scale_plu`, `parse_scale_label`).
- تصنيف النوع (`kind`: product/semi/raw/mix/pack).
- عائلات إضافية (`also_families`, `tags`).

### 5. Prices
- عرض شبكة الأسعار (`/prices`).
- حفظ سعر (صنف × موقع × قناة) (`savePrice`).
- سجل تغييرات الأسعار (`price_log` trigger).
- قنوات: `direct` (فرع) / `app` (تطبيق).

### 6. Inventory & Boxes
- بحث عن علبة (`getBox` → `BoxLookup`).
- تتبّع تاريخ العلبة (`box_history`).
- رصيد المخزون (`stock_balance` / `stock_by_location`).
- تسجيل مفقود/موجود (`resolveMissing`).
- قفل العلبة عند البيع (`pos_lookup` + `for update`).
- تعليم حالة العلبة (stock/loaded/sold/waste/donated).
- منع القراءة المزدوجة (`double_read_sec`).
- ربط العلبة بأمر الإنتاج.

### 7. Stock Operations
- تسوية يدوية (`adjust` — صلاحية `stock.adjust`).
- تحويل لهالك (`waste`).
- خروج تبرعات (`donate`).
- إتلاف علب (`disposeBoxes`).
- دعم `kind='count'` (جرد) — **معرّف بلا دالة/واجهة** (`PARTIALLY VERIFIED`).

### 8. Transfers
- إنشاء تحويل بين موقعين (`transfer_boxes`).
- استلام التحويل (`receiveTransfer`).
- فحص علبة قبل الإرسال (`checkBox`).
- حالات التحويل (transit/received) + ربط برحلة.

### 9. Trips & Loading
- إنشاء رحلة (`createTrip`).
- فتح صندوق/تحديد فرع (`crateOpen`).
- تحميل علبة (`loadBox`).
- إلغاء تحميل (`unloadBox`).
- خروج العربية (`tripDepart` ⇒ إنشاء تحويلات transit).
- حالة الصناديق (`tripState`, `crate_busy`).

### 10. POS & Shifts & Sales
- فتح وردية (`openShift`).
- قراءة كود البيع (`posLookup`).
- إتمام البيع (`posSale` — قفل علبة + خصم مخزون).
- خصم بصلاحية + حد مبلغ (`perm_limit('pos.discount')`).
- قفل الوردية/تسوية النقد (`closeShift`).
- عرض المبيعات (`/sales`).

### 11. Purchasing & QA
- إضافة/تعديل مورد (`addSupplier`, `updateSupplier`).
- إنشاء أمر توريد (`createPo`).
- إلغاء أمر توريد (`cancelPo`).
- مواصفات الصنف (`saveSpec`, `approveSpec`).
- ربط مورد بالصنف (`saveItemSupplier`) + براندات بديلة (`addAltBrand`).
- استلام بفحص جودة (`receivePo` ⇒ `receive_po`).
- تسجيل Lot خام (`RM-...`).
- طلب/قرار تجاوز (`requestOverride`, `decideOverride`).
- طباعة ملصقات الاستلام (`Labels`).
- فتحات الاستلام (`goReceive`).

### 12. Production & Routes
- تعريف مسار الإنتاج (`saveRoute` → `set_route`).
- إنشاء أمر إنتاج (`createOrder` → `prod_create`).
- بدء خطوة (`stepStart` → `prod_start`).
- إنهاء خطوة (`stepFinish` → `prod_finish`).
- عرض المسارات الحالية (`current_routes`).
- ربط التعبئة بالأمر.

### 13. Packing Station
- مسح علبة للتغليف (`packBox` → `pack_box`).
- إنهاء التغليف (`packFinish` → `prod_pack_finish`).
- قائمة الجاهز للتغليف (`pack_ready`).

### 14. Accounts
- إضافة مصروف (`addExpense`) — بحد مبلغ/موافقة.
- قرار مصروف (`decideExpense`).
- تصنيف مصروفات (`addCategory`).
- دفع مورد (`paySupplier`).
- كشف حساب مورد (`supplier_ledger`, `supplier_balances`).
- ملخص يومي (`daily_summary`).
- **ناقص:** قيد مزدوج، COA، دفتر أستاذ، AR، إقفال فترة، قسائم قبض/صرف.

### 15. Online Orders & Delivery
- منيو الفرع (`public_menu`).
- إنشاء طلب (`place_order`).
- تتبّع طلب (`track_order`).
- تغيير حالة (`order_status`: new/accepted/preparing/ready/out/delivered/cancelled).
- مسح علبة للطلب (`order_scan`).
- إلغاء مسح (`order_unscan`).
- تسليم وتحصيل (`order_deliver` ⇒ بيع العلبة + حركة مخزون).
- إلغاء طلب بصلاحية (`orders.cancel`).
- حد طلبات (10/ساعة/عميل) + منع تكرار (`rate_limit_orders`).
- إشعار حالة الطلب (`order_push`).

### 16. Customer App (Mobile)
- تسجيل دخول OTP / تجريبي.
- حفظ الاسم (`app_save_name`).
- إدارة العناوين (`app_save_address`, `app_remove_address`).
- منيو بالبراند (`app_menu`).
- إنشاء طلب (`app_place_order`).
- طلباتي (`app_my_orders`).
- تسجيل Push token (`app_register_push`).
- طلب حذف الحساب (`app_request_delete`).
- إعدادات التطبيق (`app_config`).
- تتبّع الطلب عبر token.

### 17. Statistics & Reports
- لوحة إحصائيات (`/statistics`, `ReportExport`).
- تقارير مبيعات/مخزون/مشتريات.
- تصدير تقارير.

### 18. Settings
- إعدادات أنظمة الأرقام (`settings` jsonb).
- إعدادات أسعار/توصيل/مواعيد.
- إعدادات أونلاين + ميزان + ألوان.

### 19. Audit Log
- عرض سجل التعديلات (`/overrides`, `audit_log`).
- تغطية محدودة (6 جداول فقط).

### 20. Dashboard
- نظرة عامة (`/dashboard`).
- مؤشرات مجمّعة من الـ Views.

---

## العلاقات بين الموديولات (Dependencies)

```
Auth/Permissions ──► (كل الموديولات)
Catalog (Items/Prices) ──► Inventory ──► { Transfers, Trips, POS, Packing }
Production ──► Packing ──► Inventory
Purchasing ──► Inventory (lots/stock_moves) ──► Accounts (supplier ledger)
POS ──► Shifts ──► Accounts (daily_summary)
Online Orders ──► Inventory (boxes) ──► Delivery/Trips
Accounts ──► (يقرأ من Sales + Purchases)
Statistics/Dashboard ──► (كل المجالات)
```

**ترتيب التنفيذ الإلزامي (وليس الاختياري):**
النواة → الصلاحيات → الكتالوج → المخزون → (المشتريات ‖ الإنتاج) → (الكاشير ‖ الرحلات ‖ التحويلات) → الحسابات → الطلبات/التوصيل → التقارير.


---

# 03 — المعمارية المستهدفة (Target Laravel Architecture)

> **ملاحظة:** هذا تصميم مقترح (RECOMMENDATION) يظهر في حال اعتماد الترحيل. ليس وصفًا للوضع الحالي.

---

## 1. الشكل العام

```
┌─────────────────────────────┐        ┌──────────────────────────────┐
│  Next.js 15 Frontend        │  HTTP  │  Laravel Backend (API)       │
│  (Web Dashboard + SSR)      │◄──────►│  Modular Monolith            │
└─────────────────────────────┘  JSON  │  - Routes/API v1             │
                                        │  - Controllers (thin)        │
┌─────────────────────────────┐        │  - Form Requests             │
│  Expo Mobile App (Customers)│◄──────►│  - Services / Actions        │
└─────────────────────────────┘        │  - Policies / Gates          │
                                        │  - Events / Listeners        │
                                        │  - Jobs / Queues             │
                                        └──────────────┬───────────────┘
                                                       │ Eloquent / Query
                                                       ▼
                                        ┌──────────────────────────────┐
                                        │  PostgreSQL (نفس القاعدة)     │
                                        │  RLS + Functions + Views      │
                                        └──────────────────────────────┘
```

**الخيار المعماري:** **Modular Monolith** (تطبيق واحد بوحدات معزولة). **لا Microservices** في المرحلة الأولى — لا حاجة مثبتة، والتكلفة أعلى من الفائدة.

---

## 2. مسؤولية كل طبقة

| الطبقة | المسؤولية | ما لا تفعله |
|---|---|---|
| Routes/API | تعريف الـ Endpoints + Versioning | لا منطق أعمال |
| Controllers | تنسيق فقط | لا استعلامات ولا قواعد |
| Form Requests | التحقق من المدخلات | لا قواعد عمل |
| Policies/Gates | التفويض | لا حساب مبالغ |
| Services/Actions | منطق الأعمال والمعاملات | لا معرفة بـ HTTP |
| Repositories | عزل الوصول للبيانات **عند الحاجة الفعلية فقط** | لا تُضاف بلا داعٍ |
| Events/Listeners | ردود فعل غير متزامنة | لا بديل عن المعاملة الأساسية |
| Jobs/Queues | عمليات خلفية | لا عمليات مالية حرجة متزامنة |
| Models | العلاقات والـ casts | لا منطق أعمال معقّد |

---

## 3. الوحدات (Modules) المقترحة

```
app/
├── Modules/
│   ├── Identity/        (Auth, Users, Roles, Permissions)
│   ├── Catalog/         (Families, Items, Barcodes, Prices)
│   ├── Inventory/       (Boxes, Moves, Stock Ops)
│   ├── Transfers/
│   ├── Distribution/    (Trips, Crates, Loading)
│   ├── Sales/           (POS, Shifts, Invoices)
│   ├── Purchasing/      (PO, Receiving, QA Specs, Lots, Overrides)
│   ├── Production/      (Routes, Orders, Steps)
│   ├── Packing/
│   ├── Accounting/      (Expenses, Supplier Payments, [Ledger لاحقًا])
│   ├── Orders/          (Online Orders, Delivery, Customer API)
│   └── Reporting/       (Statistics, Dashboard)
└── Shared/              (Base classes, Contracts, Exceptions)
```

كل وحدة تحتوي على `Http`, `Models`, `Services`, `Policies`, `Requests`, `Events`, `Jobs`, `Tests`.

---

## 4. جدول التحويل (Current → Laravel)

| الحالي | Laravel المقترح | ملاحظة مهمة |
|---|---|---|
| Supabase Auth | Supabase Auth + تحقق JWT في Laravel (أو Hybrid) | **الحفاظ على `auth.uid()`** |
| Server Actions | API Endpoints (Controllers + Services) | تحقق عبر Form Requests |
| RLS Policies | Laravel Policies/Gates **+ إبقاء RLS** كطبقة دفاع ثانية | لا تُلغِ RLS إن أمكن |
| Supabase RPC (منطق) | Laravel Services | إعادة بناء + اختبارات مطابقة |
| Database Triggers (`audit`, `log_price`, `notify_order_status`) | إبقاء Triggers للتدقيق + Events/Listeners للباقي | حسب طبيعة كل Trigger |
| Supabase Storage | نفس Storage أو S3 متوافق | يبقى الفحص server-side مضافًا |
| Cron | Laravel Scheduler | — |
| عمليات خلفية | Laravel Queues/Jobs | للعمليات غير الحساسة |
| `revalidatePath` | API + refetch/revalidate من الـ Frontend | — |
| `pg_net` Push | Job + HTTP Client + إعادة محاولة | يحل مشكلة GAP-18 |

### ما يمكن أن يبقى داخل PostgreSQL — `RECOMMENDATION`
- **الـ RLS** كطبقة أمان ثانية (تُستهلك مع تمرير `request.jwt.claims`).
- **الـ Views** (`daily_summary`, `supplier_ledger`, `stock_balance`...) — لإعادة استخدام المنطق المُثبت.
- **Triggers التدقيق** (`audit`, `log_price`) — لضمان عدم فقد أثر التجريب.
- **القيود والفهارس** — تبقى كما هي.

### ما يجب أن ينتقل إلى Laravel
- منطق العمليات المركّب (بيع، استلام، حزم، تحويل، تسليم، إقفال وردية).
- التحقق من المدخلات (Form Requests).
- التفويض المفهومي (Policies) **فوق** RLS.
- متن الـ API والتوثيق والـ Idempotency.

---

## 5. نموذج المصادقة (Authentication Model)

- **الخيار الموصى به:** Supabase Auth كمرجع هوية + Laravel يتحقق من JWT (JWKS) ويمرّر الـ claims للـ DB.
- **لا** نقل كلمات المرور؛ لا إعادة تسجيل مستخدمين.
- **فصل المسارين:** مسار Web (كوكيز) ومسار Mobile (Bearer) بنفس مصدر الهوية.

---

## 6. التفويض (Authorization)

- **Gate لكل `perm`** + **Middleware** `perm:xxx` و`perm_amount:xxx` (يقرأ `max_amount`).
- **Policy للتفرّع/الموقع** (`home_loc`).
- **مرآة لـ `secure_grant`** بنفس قواعد منع التصعيد.
- **مصدر الحقيقة للحدود المالية يبقى DB** (`perm_limit`) لتفادي تباعد المنطق.

---

## 7. المعاملات والتزامن (Transactions & Concurrency)

| العملية | المعاملة | القفل |
|---|---|---|
| بيع | `DB::transaction` | `lockForUpdate` على `boxes` |
| استلام | `DB::transaction` | `lockForUpdate` على `purchase_orders` |
| تحويل/رحلة | `DB::transaction` | قفل على `boxes`/`trip_boxes` |
| إقفال وردية | `DB::transaction` | قفل على `shifts` |
| تسليم طلب | `DB::transaction` | قفل على `online_orders` + `boxes` |

**Idempotency:** مفتاح `Idempotency-Key` للعمليات المالية/المخزنية + قيد فريد.

---

## 8. Background & Scheduling

- **Jobs:** إشعارات الدفع، إشعارات حالة الطلب (بديل `notify_order_status`)، توليد تقارير، إعادة محاولة التكاملات.
- **Scheduler:** تجميع الملخصات، تنظيف المهام الفاشلة، فحوصات التكامل.
- **Redis:** يُضاف فقط عند وجود Queue حقيقي أو قفل موزع أو كاش مثبت (`RECOMMENDATION`).

---

## 9. Logging / Monitoring / Audit

- Structured Logging + Correlation ID.
- Audit Trail موحّد يغطي كل تغييرات الحالة الحساسة (يكمل `audit_log`).
- Error Tracking + Uptime + DB Metrics.

---

## 10. الاختبارات (Automated Testing)

- **Unit:** Services/Helpers.
- **Feature:** كل Endpoint + الصلاحيات + القيود.
- **Integration:** عمليات عبر موديولات (بيع ⇒ مخزون ⇒ حسابات).
- **Security/Performance:** مستقلة (راجع `10_TESTING_AND_ACCEPTANCE.md`).

---

## 11. Backup & Recovery

- نسخ آلية + Retention + اختبار استرجاع دوري.
- RPO/RTO تُحدَّد بقرار عمل (بيانات مفقودة — Open Questions).


---

# 04 — خطة الداتابيز ونقل البيانات (Database Migration Plan)

> **قيد إلزامي:** لا تغيير فعلي على الداتابيز ولا تنفيذ Migration أثناء مرحلة التحليل.

---

## 1. الوضع الحالي (مؤكد)

| العنصر | العدد/الحالة | الدليل |
|---|---|---|
| الجداول | 48 | `supabase/migrations/*` |
| الـ Views | 9 (`security_invoker`) | `0003,0010,0012,0016,0017,0018,0019,0020` |
| الدوال/RPC | ~58 | كل ملفات الترحيل |
| الـ Triggers | ~13 | `0001,0002,0006,0007,0008,0016,0020,0022,0026` |
| سياسات RLS | 100+ | كل ملفات الترحيل |
| قيود الدقة/السالبة | `numeric(12,2)` + `>=0` NOT VALID | `0026` |
| فهارس مُضافة لاحقًا | `idx_stock_moves_at, idx_sales_at, idx_expenses_day, idx_online_orders_created_at, idx_boxes_status` | `0026` |
| فجوة ترقيم | `0011` غائب (مقصود) | `0026` (DB-007) |

---

## 2. المشاكل والقواعد المؤكدة

- **الدفتر المخزني غير قابل للتعديل** — التصحيح بحركة عكسية (`0003`). يجب الحفاظ على هذا السلوك.
- **الأرصدة محسوبة لا مخزّنة:** `stock_balance`, `supplier_balances`, `daily_summary` تُشتق من الحركات ⇒ **لا تُنقل كأرقام جاهزة**.
- **حقول مالية مرتبطة بـ Views:** تغيير نوع عمود مستخدم بواسطة View ممنوع في Postgres ⇒ عولج بـ `notice` وتسجيل التخطي (`0026`). **يجب الانتباه عند أي ALTER لاحق.**
- **لا محاسبة قيد مزدوج** ⇒ لا أرصدة افتتاحية محاسبية.

## 2.1 مشاكل سلامة محتملة (`PARTIALLY VERIFIED`)
- لا قيد فيزيائي يمنع `stock_balance.qty < 0` (الدفتر يقبل سالبًا؛ المنع منطقي فقط).
- قيود عدم السالب `NOT VALID` لم تُعمَّد بـ `VALIDATE CONSTRAINT` ⇒ قد تُوجد بيانات قديمة سالبة.
- لا قيد يمنع تكرار عملية مالية عند إعادة المحاولة (لا Idempotency).

---

## 3. هل نبقى على PostgreSQL الحالية؟

**نعم (`RECOMMENDATION`).** القاعدة تحتوي منطقًا مُثبتًا وقيودًا وفهارس وRLS. تغييرها = مخاطرة عالية بلا فائدة. التغييرات المطلوبة محدودة (قيود/فهارس)، لا إعادة بناء.

---

## 4. خطة نقل مسؤولية التعامل إلى Laravel

### 4.1 Database Preparation
- جرد مرجعي: عدد صفوف كل جدول + لقطة أرصدة (`stock_balance`, `supplier_balances`, `daily_summary`).
- فحص سلامة: يتيمة/تكرار/قيود ناقصة.
- فهارس مقترحة إضافية حسب استعلامات Laravel الفعلية.

### 4.2 Schema Changes (مقترحة، بلا تنفيذ الآن)
- **Idempotency:** جدول `idempotency_keys` أو أعمدة فريدة.
- **محاسبة (إن طُلبت):** `chart_of_accounts`, `journal_entries`, `journal_lines` + أرصدة افتتاحية.
- **مرتجعات:** `sales_returns`, `purchase_returns`.
- **جرد:** `stock_counts`, `stock_count_lines`.
- **تقييم مخزون:** View/دالة FIFO أو المتوسط المرجّح.
- **تدقيق موسّع:** توصيل `audit()` بجداول أكثر.
- **إشعارات:** جدول `notification_outbox` + حالة/إعادة محاولة.
- لا تحذف أي عمود/جدول قائم.

### 4.3 Data Migration
- **الكتابة تبقى في نفس القاعدة** ⇒ لا نقل كتلي للجداول التشغيلية (ميزة تنافسية كبيرة).
- النقل يقتصر على ما يُضاف (جداول جديدة) + تعبئة الأرصدة الافتتاحية عند إدخال المحاسبة.

### 4.4 Data Validation
- مطابقة عدد الصفوف لكل جدول قبل/بعد أي خطوة.
- مطابقة الأرصدة المحسوبة (مالي/مخزني) كاملة.

### 4.5 Referential Integrity
- فحص FK اليتيمة (`boxes.item_id`, `stock_moves.*`, `transfer_boxes.box_sn`) بعد `0026`.
- تعميد `NOT VALID` constraints بعد تنظيف البيانات.

### 4.6 Rollback Strategy
- خطة عودة للنظام الحالي (Next.js مباشر على Supabase) — ممكنة لأن القاعدة لا تتغير هيكليًا بشكل كاسر.

### 4.7 Backup Strategy
- Snapshot كامل قبل كل خطوة + Retention محدد + اختبار استرجاع موثّق.

### 4.8 Downtime Estimate
- **`NOT VERIFIED`** — يتحدد بعد معرفة مستوى الوصول ونافذة السماح. لا يُخترع تقدير.

---

## 5. مبدأ مصدر الحقيقة للكتابة (إلزامي)

> **ممنوع** تشغيل Laravel والنظام القديم ككاتبَين متزامنين لنفس الجدول.

| الجدول | مصدر الكتابة في كل مرحلة |
|---|---|
| تشغيلي (sales, stock_moves, boxes...) | **واحد فقط** لكل مرحلة |
| جديد (idempotency, outbox...) | Laravel فقط |
| قراءة | الاثنان (Dual-Read للمقارنة فقط) |

---

## 6. بنود غير محققة (`NOT VERIFIED`)
- حجم البيانات الفعلي ومعّدل النمو.
- تباين الإصدارات بين قاعدة الإنتاج والملفات.
- وجود تعديلات RLS يدوية خارج الـ migrations.
- سياسة النسخ الاحتياطي الحالية ومدة الاحتفاظ.


---

# 05 — تحليل الأمان والصلاحيات (Security Audit)
## BY RASLAN ERP — Next.js 15 + Supabase

> **نوع الوثيقة:** تحليل فقط — لا تعديل على الكود ولا الداتابيز.
> **تصنيف الأدلة:** `VERIFIED` (مؤكد بالكود) / `PARTIALLY VERIFIED` (جزئي) / `NOT FOUND` (لم يُعثر على الدليل = لا خلل ظاهر) / `RECOMMENDATION`.
> **قاعدة:** لا نقول «المشروع آمن» لمجرد استخدام تقنية؛ الأمان يُقاس بالتنفيذ والاختبار.

---

## 1. المنهجية

- فحص `src/app/**/actions.ts`, `src/lib/*`, `src/middleware.ts`, `mobile/lib/*`.
- فحص كل سياسات RLS والدوال في `supabase/migrations/*` (خصوصًا `0009`, `0021`, `0026`, `0027`).
- لم تُجرَ اختبارات اختراق فعلية (Pen-Test) — **هذا تحليل ثابت (Static Review)** وليس بديلًا عن اختبار حقيقي.

---

## 2. جدول الفحص الشامل

| # | النوع | موجود فعلاً؟ | المكان (الدليل) | الخطورة | طريقة الإصلاح | إصلاح (يوم) | اختبار (يوم) |
|---|---|---|---|---|---|---|---|
| S1 | Authentication Bypass | `NOT FOUND` | `login-action.ts` (تحقق عبر `signInWithPassword`) | Low | الاستمرار؛ إضافة MFA لاحقًا | 0.5 | 0 |
| S2 | Authorization — سياسات قراءة مفتوحة (`using(true)`) | `VERIFIED` | سياسات `select` في `0001/0002/0008/0020` | Medium | تقييد القراءة بالصلاحية/الموقع (`has_perm`, `home_loc`) | 4 | 1 |
| S3 | Broken Access Control | `PARTIALLY VERIFIED` | فرض مزدوج UI (`can()`) + DB (`staff_only` RESTRICTIVE في `0021`) | Medium | مراجعة سياسة-سياسة + إضافة اختبارات صلاحيات | 3 | 1 |
| S4 | IDOR | `PARTIALLY VERIFIED` | أغلب الاستعلامات مرتبطة بـ `auth.uid()`؛ بعض الـ Views `security_invoker` | Medium | تدقيق كل Endpoint + اختبار وصول عبر معرّف آخر | 2 | 1 |
| S5 | SQL Injection | `NOT FOUND` | لا SQL ديناميكي في TS؛ الاستعلامات عبر Supabase/Parameters | Low | لا إجراء (يُحافَظ عليه في Laravel عبر Bindings) | 0.5 | 0 |
| S6 | XSS | `PARTIALLY VERIFIED` | React يهرّب افتراضيًا؛ **لا CSP** (`next.config.ts`) | Medium | إضافة CSP + تدقيق أي HTML خام | 1 | 0.5 |
| S7 | CSRF | `PARTIALLY VERIFIED` | Server Actions + كوكيز `@supabase/ssr` (SameSite) | Medium | تأكيد SameSite/Origin + تأكيد سلوك Actions | 1 | 0.5 |
| S8 | Rate Limiting | `VERIFIED` (fail-open) | `src/lib/rate-limit.ts` + `0027` (`login_rate_check`) | Medium | تحويله **fail-closed** + ضبط الحدود | 2 | 1 |
| S9 | Sensitive Data Exposure | `PARTIALLY VERIFIED` | Service Role في `src/lib/supabase/admin.ts` (server-only) | Medium | تدقيق متغيّرات البيئة والسجلات | 1 | 0.5 |
| S10 | API Security — انكشاف RPC | `PARTIALLY VERIFIED` | `0009` يسحب `execute` من بعض الدوال فقط | Medium | مراجعة `grants execute` على **كل** الدوال | 2 | 1 |
| S11 | Session Security | `PARTIALLY VERIFIED` | كوكيز `ssr`؛ **لا إبطال/مهلة صريحة** | Medium | إبطال جلسات + مهلة خمول | 1.5 | 0.5 |
| S12 | Token Security | `PARTIALLY VERIFIED` | JWT من Supabase؛ لا تدوير صريح | Low | مراجعة مدة الصلاحية والتدوير | 1 | 0 |
| S13 | Mass Assignment | `NOT FOUND` | الكتابة عبر RPC مع تحقق داخلي | Low | لا إجراء | 0.5 | 0 |
| S14 | Financial Manipulation | `PARTIALLY VERIFIED` | `perm_limit('pos.discount')` + `secure_grant` (`0027`) | High | إضافة Idempotency + تدقيق مالي شامل | 1.5 | 0.5 |
| S15 | Race Conditions | `PARTIALLY VERIFIED` | قفل `for update` في `pos_sale/receive_po/order_*/trip_depart` | High | تعميم الأقفال على كل عملية مالية/مخزنية | 1 | 0.5 |
| S16 | Duplicate Transactions | `VERIFIED` | **لا Idempotency** (إعادة الإرسال = تكرار) | High | مفاتيح `Idempotency-Key` + قيود فريدة | 0.5 | 0.5 |
| S17 | Insecure File Uploads | `VERIFIED` | `src/lib/img.ts` + bucket `docs`؛ **لا تحقق MIME/حجم server-side** | Medium | تحقق النوع/الحجم على السيرفر | 0.5 | 0.5 |

> **إجمالي جهد الأمان (إصلاح + اختبار) = 32 يوم عمل** — وهو نفس رقم بند Security في `00_EXECUTIVE_SUMMARY.md`.
> (يُخصّص ~23.5 يوم إصلاح + ~8.5 يوم اختبار.)

---

## 3. تفصيل أهم البنود

### S2 — سياسات قراءة مفتوحة (`using(true)`) — `VERIFIED`
عدد من سياسات `select` تسمح لأي مستخدم `authenticated` بقراءة الجدول بلا قيد. **الخطر:** انكشاف بيانات بين الفروع/الأدوار.
**الإصلاح:** ربط القراءة بـ `has_perm()` أو الموقع (`home_loc`)، مع إبقاء سياسات المالك. يُنفَّذ عبر `migration` جديدة (لا تُنفَّذ الآن).

### S8 — Rate Limiting بنمط fail-open — `VERIFIED`
`checkLoginRateLimit` يعيد «السماح» عند فشل الاستعلام على الداتابيز ⇒ عند تعطّل `rate_limits` يُلغى الحد بالكامل.
**الإصلاح:** العكس (Deny on error) + تسجيل الحدث + قناة تنبيه.

### S14/S16 — التلاعب المالي وتكرار المعاملات — `VERIFIED`/`PARTIALLY VERIFIED`
لا يوجد مفتاح Idempotency ⇒ إعادة إرسال طلب بيع/استلام/دفع قد تُنشئ حركتين.
**الإصلاح:** `Idempotency-Key` في الـ API + قيد فريد على (مفتاح، عملية). **هذا بند أساسي في تصميم Laravel** (`03_TARGET_ARCHITECTURE.md` §7).

### S17 — رفع الملفات — `VERIFIED`
الضغط والتحويل يحدثان في المتصفح (`Canvas ⇒ JPEG`)؛ لا تحقق سيرفري للنوع أو الحجم.
**الإصلاح:** فحص `mime/content-type` + حد حجم + إعادة ترميز على السيرفر.

---

## 4. الفجوات المتعلقة بالتفويض (Authorization) — من منظور الترحيل

| البند | الوضع الحالي | المطلوب في Laravel |
|---|---|---|
| نموذج الصلاحيات | `profiles` + `grants` (perm, until, max_amount) | Gate لكل `perm` + Middleware `perm`/`perm_amount` |
| الحد المالي | `perm_limit()` في DB | **يبقى مصدر الحقيقة في DB** (تفادي تباعد المنطق) |
| منع التصعيد | `secure_grant()` | مرآة بنفس القواعد تمامًا |
| العزل بالموقع | `staff_only` RESTRICTIVE + `home_loc` | Policy للتفرّع + `request.jwt.claims` لتفعيل RLS |
| تدقيق | `audit()` على 6 جداول | **Audit موسّع** ليشمل كل تغييرات الحالة |

> **تحذير معماري (`RECOMMENDATION`):** أي كسر لجسر `auth.uid()` بين Laravel وPostgreSQL سيُعطّل RLS بالكامل ⇒ يجب تمرير الـ JWT claims لكل اتصال.

---

## 5. ما هو **مؤكد أنه سليم** (نقاط قوة)

- فرض **مزدوج** للصلاحيات (واجهة + DB) وليس واجهة فقط (`VERIFIED`).
- دفتر المخزون **غير قابل للتعديل** (تصحيح بحركة عكسية) — `0003`.
- أقفال `for update` في العمليات الحرجة الكبرى.
- `revoke execute` على الدوال عالية الصلاحية (`0009`) + `secure_grant` لمنع التصعيد (`0027`).
- قيود `numeric(12,2)` ومنع السالب (جزئيًا) في `0026`.

---

## 6. بنود غير محققة (`NOT VERIFIED` / Open Questions)

1. هل مفعّل مزوّد OTP فعليًا في لوحة Supabase أم لا؟
2. هل توجد تعديلات سياسات RLS يدوية خارج الـ migrations؟
3. هل `SUPABASE_SERVICE_ROLE_KEY` محفوظ في بيئة الإنتاج بأمان؟
4. هل يوجد WAF/CDN أمام الإنتاج؟
5. هل هناك متطلبات امتثال (PCI-DSS لأي دفع إلكتروني)؟

> **قاعدة الامتثال (تذكير):** تعطيل `app.test_mode` (`0025`) **إلزامي قبل الإنتاج** — بند أمني حرج مصنّف Critical في `01_CURRENT_SYSTEM_AUDIT.md` (A3).

---

## 7. الخلاصة

- **لا توجد ثغرة «اختراق مباشر» مؤكدة** (لا Authentication Bypass، لا SQLi، لا Mass Assignment).
- الأخطر عمليًا: **Idempotency مفقود**، **Race Conditions غير مغطاة كليًا**، **سياسات قراءة مفتوحة**، **رفع ملفات بلا تحقق**، **Rate limit fail-open**.
- جهد الأمان المطلوب (منفصل عن الموديولات) ≈ **32 يوم عمل** (إصلاح + اختبار)، بثقة **متوسطة-عالية** (مبني على فحص كود فعلي، بلا Pen-Test).


---

# 06 — المواعيد التفصيلية لكل Module وكل Task (Module-by-Module Deadlines)

> **نوع الوثيقة:** تقديرات مبنية على فحص الكود الفعلي (`01_CURRENT_SYSTEM_AUDIT.md`, `02_MODULES_INVENTORY.md`).
> **وحدة القياس:** **أيام عمل فعلية (Working Days)** وليست أيام تقويمية. البداية تُرمز بـ **Day 1** (لا تاريخ تقويمي — راجع Open Questions).
> **لا توجد أيام عشوائية:** كل Task مفكّك إلى `Development + Testing + Review + Integration = Total`.

---

## 0. المنهجية ومستويات التقدير

### 0.1 تعريف المستويات
| المستوى | المعامل | المعنى |
|---|---|---|
| **Optimistic** | ≈ 0.76× | بلا مفاجآت، كود نظيف، تبعيات مستقرّة |
| **Realistic** | 1.00× | **الأساس الرسمي** — يشمل الـ Integration والمراجعة والاختبار |
| **Pessimistic** | ≈ 1.35× | اكتشافات منطق مخفي، اختلاف سلوك، تعطّلات بيانات |

> كل رقم `Total` في جداول المهام هو **Realistic**. الأرقام المكافئتان تُعرض في §4.

### 0.2 مستوى الثقة وأسباب التقدير
| الموديول | الثقة | سبب التقدير |
|---|---|---|
| Catalog / Inventory / Transfers | **عالية** | كود واضح الحجم، اعتماديات محددة |
| POS / Purchasing / Orders | **متوسطة** | منطق `PLpgSQL` ضخم (`pos_sale`, `receive_po`) يحتاج مطابقة سلوك دقيقة |
| Production / Packing / Trips | **متوسطة** | سلاسل حالة + أقفال؛ احتمال حالات حافة غير موثّقة |
| Accounts | **متوسطة** | يفتقر لقيد مزدوج ⇒ جزء من العمل «بناء وظيفة جديدة» لا «نقل» |
| Dashboard/Reports/Settings | **عالية** | طبقة قراءة عبر Views |

---

## 1. الجدول الملخّص لكل Module

| Module | Tasks Count | Development | Testing | Integration | Total | Start | End | Priority |
|---|---|---|---|---|---|---|---|---|
| Catalog (Items/Families/Barcodes/Prices) | 7 | 15 | 7.5 | 4.25 | **30** | D49 | D78 | High |
| Inventory & Boxes + Stock Ops | 7 | 16 | 8 | 5 | **32** | D79 | D110 | Critical |
| Transfers | 5 | 8.5 | 4 | 1.75 | **16** | D111 | D126 | High |
| Trips & Loading | 6 | 16.5 | 6.5 | 0.25 | **26** | D127 | D152 | High |
| POS & Shifts & Sales | 7 | 22.5 | 7.5 | 0 | **34** | D153 | D186 | Critical |
| Purchasing (PO/Receiving/QA/Lots/Overrides) | 8 | 30 | 9 | 0.5 | **44** | D187 | D230 | Critical |
| Accounts (Expenses/Supplier Payments) | 7 | 19.5 | 3 | 0 | **24** | D231 | D254 | High |
| Production & Routes | 6 | 20 | 3 | 0 | **26** | D255 | D280 | Medium |
| Packing Station | 4 | 8 | 2.5 | 0 | **12** | D281 | D292 | Medium |
| Online Orders & Delivery + Customer API | 7 | 22.5 | 3.5 | 0 | **28** | D293 | D320 | High |
| **إجمالي الموديولات** | **64** | **178** | **54** | **11.75** | **272** | — | — | — |

> ملاحظة: «Integration» في بعض الموديولات = 0 لأن الدمج مع الحسابات/التقارير يظهر في بند Frontend والمكوّنات المستقلة (§3).

---

## 2. تفصيل كل Module (Task-by-Task)

> **الأعمدة:** Dev = Development، Test = Testing، Rev = Code Review، Int = Integration، Tot = Total. كلها بأيام عمل.

### 2.1 Catalog — 7 Tasks / 30 يوم
| # | Task | Dev | Test | Rev | Int | Tot | Priority | Complexity | Dependencies | Role | Deliverable |
|---|---|---|---|---|---|---|---|---|---|---|---|
| C1 | Schema review + Models (Item, Family, ItemBarcode, Price) | 2 | 1 | 0.5 | 0.5 | 4 | High | High | Foundation | Backend | Eloquent Models + علاقات |
| C2 | Migrations/Relationships/casts | 1 | 0.5 | 0.5 | 0 | 2 | High | Medium | C1 | Backend | migrations + casts |
| C3 | Item CRUD (add/update) + Validation | 3 | 1.5 | 0.5 | 1 | 6 | High | High | C1,C2 | Backend | Service + FormRequests + API |
| C4 | Family CRUD | 1 | 0.5 | 0.25 | 0.25 | 2 | Medium | Low | C1 | Backend | API + Service |
| C5 | Barcodes + `scale_plu` + `parse_scale_label` | 2 | 1 | 0.5 | 0.5 | 4 | High | High | C1 | Backend | Service محلّل الميزان |
| C6 | Prices grid (item×loc×channel) + save + `price_log` | 3 | 1.5 | 0.5 | 1 | 6 | High | High | C1,C3 | Backend | API + تدقيق سعر |
| C7 | List/search/pagination + Frontend integration | 3 | 1.5 | 0.5 | 1 | 6 | Medium | Medium | C3,C6 | Full | API + صفحة موصولة |

### 2.2 Inventory & Boxes + Stock Ops — 7 Tasks / 32 يوم
| # | Task | Dev | Test | Rev | Int | Tot | Priority | Complexity | Dependencies | Role | Deliverable |
|---|---|---|---|---|---|---|---|---|---|---|---|
| I1 | Schema/Models (Box, StockMove) | 2 | 1 | 0.5 | 0.5 | 4 | Critical | High | Catalog | Backend | Models + علاقات |
| I2 | Box lookup & history (`getBox`, `box_history`) | 2 | 1 | 0.5 | 0.5 | 4 | High | High | I1 | Backend | API + استعلام history |
| I3 | Stock balance views (read-only) | 2 | 1 | 0.5 | 0.5 | 4 | High | Medium | I1 | Backend | Riders على `stock_balance` |
| I4 | Stock adjust (`stock.adjust` perm) | 3 | 1.5 | 0.5 | 1 | 6 | High | High | I1,I3 | Backend | Service + تدقيق |
| I5 | Waste/Donate/Dispose flows | 3 | 1.5 | 0.5 | 1 | 6 | Medium | High | I4 | Backend | Services + API |
| I6 | `resolveMissing` + double-read guard | 2 | 1 | 0.5 | 0.5 | 4 | Medium | Medium | I1 | Backend | Service + حماية التكرار |
| I7 | Stock count (`kind='count'`) — **[GAP]** | 2 | 1 | 0 | 1 | 4 | Medium | Medium | I1 | Backend | تدفّق جرد جديد |

### 2.3 Transfers — 5 Tasks / 16 يوم
| # | Task | Dev | Test | Rev | Int | Tot | Priority | Complexity | Dependencies | Role | Deliverable |
|---|---|---|---|---|---|---|---|---|---|---|---|
| T1 | Schema/Models (Transfer, TransferBox) | 1 | 0.5 | 0.25 | 0.25 | 2 | High | Medium | Inventory | Backend | Models |
| T2 | `transfer_boxes` + authorization | 2 | 1 | 0.5 | 0.5 | 4 | High | High | T1 | Backend | Service + Policy |
| T3 | `receive_transfer` + locks | 2 | 1 | 0.5 | 0.5 | 4 | High | High | T2 | Backend | Service (tx) |
| T4 | `checkBox` + states + trip link | 2 | 1 | 0.5 | 0.5 | 4 | High | High | T2 | Backend | Service + API |
| T5 | Frontend integration (3 صفحات) | 1.5 | 0.5 | 0 | 0 | 2 | Medium | Low | T2,T3,T4 | Full | صفحات موصولة |

### 2.4 Trips & Loading — 6 Tasks / 26 يوم
| # | Task | Dev | Test | Rev | Int | Tot | Priority | Complexity | Dependencies | Role | Deliverable |
|---|---|---|---|---|---|---|---|---|---|---|---|
| R1 | Schema/Models (Crate, Trip, TripCrate, TripBox) | 2 | 0.5 | 0.25 | 0.25 | 3 | High | High | Transfers | Backend | Models |
| R2 | `crate_open` / `crate_busy` | 2.5 | 1 | 0.5 | 0 | 4 | High | High | R1 | Backend | Service + API |
| R3 | `load_box` / `unload_box` | 3 | 1.5 | 0.5 | 0 | 5 | High | High | R1 | Backend | Service (tx) + API |
| R4 | `trip_depart` (إنشاء تحويلات + أقفال) | 4 | 1.5 | 0.5 | 0 | 6 | Critical | Very High | R3,T2 | Backend | Service (tx) |
| R5 | `tripState` + crate status views | 2.5 | 1 | 0.5 | 0 | 4 | Medium | High | R1..R4 | Backend | API + read |
| R6 | Frontend (2 صفحات، 6 actions) | 2.5 | 1 | 0.5 | 0 | 4 | Medium | Medium | R4,R5 | Full | صفحات موصولة |

### 2.5 POS & Shifts & Sales — 7 Tasks / 34 يوم
| # | Task | Dev | Test | Rev | Int | Tot | Priority | Complexity | Dependencies | Role | Deliverable |
|---|---|---|---|---|---|---|---|---|---|---|---|
| P1 | Schema/Models (Shift, Sale, SaleLine) | 2 | 0.5 | 0.5 | 0 | 3 | Critical | High | Catalog,Inventory | Backend | Models |
| P2 | open/close shift + `one_open_shift` | 3 | 1.5 | 0.5 | 0 | 5 | Critical | High | P1 | Backend | Service + قيد فريد |
| P3 | `pos_lookup` + `pos_price` | 2.5 | 1 | 0.5 | 0 | 4 | High | Medium | P1,C6 | Backend | API + Service |
| P4 | `pos_sale` (قفل + خصم صلاحية + خصم مخزون) | 5 | 2 | 1 | 0 | 8 | Critical | Very High | P1,P2,P3,I1 | Backend | Service (tx + lock) |
| P5 | Sales list + `daily_summary` | 3.5 | 1 | 0.5 | 0 | 5 | High | High | P4,Accounts | Backend | API + read |
| P6 | Rate limit / hardening port | 3 | 0.5 | 0.5 | 0 | 4 | High | Medium | Foundation | Backend | Middleware + DB |
| P7 | Frontend POS integration | 3.5 | 1 | 0.5 | 0 | 5 | High | High | P4 | Full | صفحة POS موصولة |

### 2.6 Purchasing (PO/Receiving/QA/Lots/Overrides) — 8 Tasks / 44 يوم
| # | Task | Dev | Test | Rev | Int | Tot | Priority | Complexity | Dependencies | Role | Deliverable |
|---|---|---|---|---|---|---|---|---|---|---|---|
| U1 | Schema/Models (PO, PoLine, Receipt, ReceiptLine, Lot, Supplier, Specs) | 3 | 1 | 0.5 | 0.5 | 5 | Critical | Very High | Catalog | Backend | Models + علاقات |
| U2 | Suppliers CRUD + item_suppliers + alt brands | 3 | 1.5 | 0.5 | 0 | 5 | High | Medium | U1 | Backend | API + Service |
| U3 | Specs save/approve + versions | 4 | 1.5 | 0.5 | 0 | 6 | High | High | U1 | Backend | Service + API |
| U4 | `createPo` / `cancelPo` | 4 | 1.5 | 0.5 | 0 | 6 | High | High | U1 | Backend | Service (tx) |
| U5 | `receive_po` (QA + Lots + Override + locks) | 7 | 2 | 1 | 0 | 10 | Critical | Very High | U3,U4,I1 | Backend | Service (tx + lock) |
| U6 | Overrides request/decide | 3 | 0.5 | 0.5 | 0 | 4 | High | High | Foundation | Backend | Service + API |
| U7 | Labels / receipt docs / storage | 3 | 0.5 | 0.5 | 0 | 4 | Medium | Medium | U5 | Backend | خدمة ملفات + API |
| U8 | Frontend (6 صفحات، 13 actions) | 3 | 0.5 | 0.5 | 0 | 4 | High | High | U2,U4,U5 | Full | صفحات موصولة |

### 2.7 Accounts (Expenses/Supplier Payments) — 7 Tasks / 24 يوم
| # | Task | Dev | Test | Rev | Int | Tot | Priority | Complexity | Dependencies | Role | Deliverable |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A1 | Schema/Models + views (`supplier_ledger`, `supplier_balances`) | 2 | 0.5 | 0.5 | 0 | 3 | High | Medium | Foundation | Backend | Models + read |
| A2 | `addExpense` + approval (max_amount) | 4 | 0.5 | 0.5 | 0 | 5 | High | High | A1 | Backend | Service + Policy |
| A3 | `decide_expense` | 2.5 | 0.5 | 0 | 0 | 3 | High | Medium | A2 | Backend | Service |
| A4 | `pay_supplier` + ledger/balances | 4 | 0.5 | 0.5 | 0 | 5 | High | High | A1 | Backend | Service (tx) |
| A5 | `daily_summary` integration | 2.5 | 0.5 | 0 | 0 | 3 | Medium | Medium | A1,P5 | Backend | read |
| A6 | Frontend (3 صفحات) | 2.5 | 0.5 | 0 | 0 | 3 | Medium | Medium | A2,A4 | Full | صفحات موصولة |
| A7 | **[GAP]** COA foundation (اختياري/معلّم) | 2 | 0 | 0 | 0 | 2 | Medium | High | A1 | Backend | تصميم COA |

### 2.8 Production & Routes — 6 Tasks / 26 يوم
| # | Task | Dev | Test | Rev | Int | Tot | Priority | Complexity | Dependencies | Role | Deliverable |
|---|---|---|---|---|---|---|---|---|---|---|---|
| M1 | Schema/Models (ItemRoute, ProdOrder, ProdStep) | 2 | 0.5 | 0.5 | 0 | 3 | High | High | Catalog | Backend | Models |
| M2 | `set_route` | 3 | 0.5 | 0.5 | 0 | 4 | High | High | M1 | Backend | Service + API |
| M3 | `prod_create` | 3 | 0.5 | 0.5 | 0 | 4 | High | High | M1 | Backend | Service (tx) |
| M4 | `prod_start` / `prod_finish` | 4 | 0.5 | 0.5 | 0 | 5 | High | Very High | M3 | Backend | Services (tx) |
| M5 | `current_routes` + step tracking | 4 | 0.5 | 0.5 | 0 | 5 | Medium | High | M4 | Backend | read + API |
| M6 | Frontend (2 صفحات) | 4 | 0.5 | 0.5 | 0 | 5 | Medium | Medium | M2,M4 | Full | صفحات موصولة |

### 2.9 Packing Station — 4 Tasks / 12 يوم
| # | Task | Dev | Test | Rev | Int | Tot | Priority | Complexity | Dependencies | Role | Deliverable |
|---|---|---|---|---|---|---|---|---|---|---|---|
| K1 | Schema check + `pack_box` | 2 | 0.5 | 0.5 | 0 | 3 | High | High | Inventory,Production | Backend | Service (tx) |
| K2 | `pack_ready` + `packFinish`/`prod_pack_finish` | 3 | 0.5 | 0.5 | 0 | 4 | High | High | K1 | Backend | Service + read |
| K3 | Frontend packing station | 1.5 | 0.5 | 0 | 0 | 2 | Medium | Low | K1 | Full | صفحة موصولة |
| K4 | Tests (double-pack، wrong-route) | 1.5 | 1 | 0.5 | 0 | 3 | High | Medium | K2 | QA | حالات حافة |

### 2.10 Online Orders & Delivery + Customer API — 7 Tasks / 28 يوم
| # | Task | Dev | Test | Rev | Int | Tot | Priority | Complexity | Dependencies | Role | Deliverable |
|---|---|---|---|---|---|---|---|---|---|---|---|
| O1 | Schema/Models (Customer, OnlineOrder, lines, boxes) | 2 | 0.5 | 0.5 | 0 | 3 | High | High | Catalog,Inventory | Backend | Models |
| O2 | `public_menu` / `public_branches` | 2.5 | 0.5 | 0 | 0 | 3 | Medium | Medium | O1 | Backend | API عام (rate-limited) |
| O3 | `place_order` + rate_limit + `oob_active` | 4 | 0.5 | 0.5 | 0 | 5 | High | High | O1 | Backend | Service + قيد فريد |
| O4 | `order_status` / `order_scan` / `order_unscan` | 4 | 0.5 | 0.5 | 0 | 5 | High | High | O3,I1 | Backend | Services (tx) |
| O5 | `order_deliver` (بيع + حركة مخزون) | 5 | 0.5 | 0.5 | 0 | 6 | Critical | Very High | O4,P4 | Backend | Service (tx + lock) |
| O6 | `app_*` RPCs (تطبيق العميل) | 2.5 | 0.5 | 0 | 0 | 3 | High | Medium | O1 | Backend | Services + API |
| O7 | `notify_order_status` → Job + Retry — **[GAP-18]** | 2.5 | 0.5 | 0 | 0 | 3 | High | Medium | Foundation | Backend | Job + Outbox |

---

## 3. المكوّنات غير الموديولية (Cross-cutting Workstreams)

| Workstream | Tasks Count | Total | Start | End | Notes |
|---|---|---|---|---|---|
| Discovery & Technical Audit | 4 | **8** | D1 | D8 | جرد كود + DB + Routes/Actions + التقرير |
| Backend Foundation | 7 | **15** | D9 | D23 | Scaffold + اتصال DB + RLS session + CI + Idempotency |
| Auth & Authorization | 8 | **25** | D24 | D48 | JWT verify + Gates + secure_grant mirror |
| Dashboard/Statistics/Settings/Audit | 7 | **40** | D321 | D360 | يشمل تقوية RLS وتكامل Views |
| Frontend Integration | 12 | **45** | D361 | D405 | استبدال 53 Server Action + 164 استدعاء `sb.*` |
| Database Migration & Reconciliation | 7 | **25** | D406 | D430 | Snapshot + فحص سلامة + Idempotency schema |
| Security & Performance Testing | 17 | **32** | D431 | D462 | راجع `05_SECURITY_AUDIT.md` |
| Full Testing / UAT | 5 | **30** | D463 | D492 | Unit + Feature + Integration + UAT |
| Deployment & Stabilization | 6 | **18** | D493 | D510 | Staging + Cutover + Stabilization |
| Documentation & Training | 4 | **12** | D511 | D522 | API Docs + Runbook + تدريب |

### 3.1 تفصيل سريع للمكوّنات
- **Discovery (8):** مسح المشروع (3)، جرد DB (2)، جرد Routes/Actions (2)، كتابة التقرير (1).
- **Foundation (15):** scaffold (2)، config/env (1)، اتصال DB + تمرير `request.jwt.claims` (3)، Base exceptions/logging (2)، CI (2)، Shared contracts (2)، Idempotency infra (3).
- **Auth (25):** JWKS verify (5)، Web login (4)، Mobile OTP (3)، Session/cookie (3)، Logout/revocation (2)، Gates/perms mirror (4)، secure_grant mirror (2)، Tests (2).
- **Dashboards (40):** Dashboard (4)، Statistics (6)، Reports/Export (6)، Settings (4)، Audit integration (5)، RLS hardening (5)، View integrations (6)، Global search/nav (4).
- **Frontend (45):** API client (4)، Auth flow (4)، Error/validation (3)، Loading (2)، Permissions (3)، Pagination (2)، Uploads (3)، Refetch (3)، Forms (4)، Replace 53 Actions (10)، Replace 164 `sb.*` (5)، QA per-page (2).
- **DB Migration (25):** Snapshot (4)، Integrity checks (4)، Idempotency schema (3)، جداول جديدة (returns/count/COA) (6)، VALIDATE constraints (3)، Rollback (2)، Backup/Recovery test (3).
- **Testing (30):** Unit (8)، Feature (8)، Integration (6)، UAT (4)، Regression (4).
- **Deploy (18):** Environments (3)، Staging (3)، Cutover plan (2)، Prod deploy (4)، Stabilization (4)، Training (2).
- **Docs (12):** API docs (4)، Runbook/Ops (3)، Architecture docs (3)، User guides (2).

---

## 4. سيناريوهات التقدير (Optimistic / Realistic / Pessimistic)

| المكوّن | Optimistic (≈0.76×) | Realistic | Pessimistic (≈1.35×) |
|---|---|---|---|
| Catalog | 23 | 30 | 41 |
| Inventory | 24 | 32 | 43 |
| Transfers | 12 | 16 | 22 |
| Trips | 20 | 26 | 35 |
| POS | 26 | 34 | 46 |
| Purchasing | 33 | 44 | 59 |
| Accounts | 18 | 24 | 32 |
| Production | 20 | 26 | 35 |
| Packing | 9 | 12 | 16 |
| Orders/Delivery | 21 | 28 | 38 |
| Dashboard/Reports/Settings/Audit | 30 | 40 | 54 |
| Frontend | 34 | 45 | 61 |
| Database Migration | 19 | 25 | 34 |
| Security/Performance | 24 | 32 | 43 |
| Testing/UAT | 23 | 30 | 41 |
| Foundation | 11 | 15 | 20 |
| Auth | 19 | 25 | 34 |
| Discovery | 6 | 8 | 11 |
| Deployment | 14 | 18 | 24 |
| Docs | 9 | 12 | 16 |
| **الإجمالي** | **≈ 395** | **522** | **≈ 705** |

> **ملاحظة دقّة:** الرقم الرسمي = **522 يوم عمل (Realistic)**. التواريخ التقويمية النهائية تُشتق في `11_MASTER_TIMELINE.md` بعد معرفة تاريخ البداية وعدد المطورين.

---

## 5. Open Questions (لتفادي الافتراضات)
1. **تاريخ البداية الرسمي** غير محدد ⇒ استُخدم **Day 1**.
2. **حجم بيانات الإنتاج ومعدّل النمو** غير معروف ⇒ يؤثر على مدد DB Migration/Testing.
3. هل **محاسبة القيد المزدوج (COA)** مطلوبة ضمن النطاق أم لا؟ (لو نعم، +15 يوم عمل تقديرية غير مضمّنة).
4. هل **الضريبة/VAT** مطلوبة؟ (غير مضمّنة؛ تعيد فتح تقديرات POS/Purchasing).
5. هل **المرتجعات (بيع/شراء)** ضمن النطاق؟ (غير مضمّنة).
6. هل سيُستخدم **Supabase Auth** كمزوّد هوية نهائي أم Laravel-native؟
7. هل توجد نافذة Downtime مسموحة للإنتاج؟

> أي بند من (3–6) عند إقراره يضيف مددًا **خارج** الـ 522، ولن تُخترع أرقام بلا قرار.


---

# 07 — مراحل التنفيذ (Implementation Roadmap)

> **ترتيب المراحل معاد ترتيبه حسب التبعيات الحقيقية** في الكود (لا الترتيب النظري فقط).
> **الوحدة:** أيام عمل فعلية. **البداية:** Day 1 (لا تاريخ تقويمي — Open Questions).
> **الترتيب أدناه = مسار مطوّر واحد (Single-Thread Critical Path).** يتغيّر المسار مع الفريق (راجع `08_TEAM_ESTIMATION.md` و`13_GANTT_CHART.md`).

---

## نظرة عامة على المراحل

| # | Phase | Start | End | Duration | Depends On |
|---|---|---|---|---|---|
| 1 | Discovery & Technical Audit | D1 | D8 | 8 | — |
| 2 | Backend Foundation | D9 | D23 | 15 | P1 |
| 3 | Authentication & Authorization | D24 | D48 | 25 | P2 |
| 4 | Catalog & Master Data | D49 | D78 | 30 | P3 |
| 5 | Inventory & Warehouse | D79 | D152 | 74 | P4 |
| 6 | Sales & Purchases | D153 | D230 | 78 | P5 |
| 7 | Accounting & Financial Ops | D231 | D254 | 24 | P6 |
| 8 | Production & Packing | D255 | D292 | 38 | P5 |
| 9 | Orders, Delivery & Customer API | D293 | D320 | 28 | P5,P6,P7 |
| 10 | Reports, Dashboard, Settings & Audit | D321 | D360 | 40 | P3..P9 |
| 11 | Frontend Integration | D361 | D405 | 45 | P4..P10 |
| 12 | Data Migration & Validation | D406 | D430 | 25 | P4..P11 |
| 13 | Full Testing, Security & Performance | D431 | D492 | 62 | P4..P12 |
| 14 | Deployment, Monitoring & Stabilization | D493 | D522 | 30 | P13 |
| | **الإجمالي** | | | **522** | |

> **ملاحظة:** P4..P10 يمكن أن تتوازى جزئيًا مع فريق >1 (مثلًا P6 ‖ P8) بحسب `13_GANTT_CHART.md`.

---

## Phase 1 — Discovery & Technical Audit (D1–D8)
- **Tasks:** فحص البنية، جرد DB، جرد Routes/Server Actions/RPC، كتابة التقارير.
- **Deliverables:** مخرجات `docs/migration-plan/00..04` + قوائم Open Questions.
- **Dependencies:** لا شيء.
- **Acceptance:** جرد كامل موثّق لكل الجداول/الدوال/السياسات، بلا أرقام غير مؤكدة.
- **Risks:** ظهور Features غير مكتشفة ⇒ يرفع الـ Pessimistic.

## Phase 2 — Backend Foundation (D9–D23)
- **Tasks:** مشروع Laravel، config/env، اتصال PostgreSQL، **تمرير `request.jwt.claims` لتفعيل RLS**، Base Exceptions/Logging، CI، Shared Contracts، بنية Idempotency.
- **Deliverables:** مشروع يعمل + Pipeline + هيئة Idempotency.
- **Dependencies:** P1.
- **Acceptance:** اختبار اتصال يمرّر claims ويقرأ تحت RLS صحيحة؛ CI أخضر.
- **Risks:** كسر جسر `auth.uid()` ⇒ **خطر حرج** (كل RLS يتعطّل).

## Phase 3 — Authentication & Authorization (D24–D48)
- **Tasks:** تحقق JWT (JWKS)، Login (Web/Mobile)، Session/Cookie، Logout/Revocation، Gates لكل `perm`، Middleware `perm`/`perm_amount`، مرآة `secure_grant`.
- **Deliverables:** حزمة Auth/Authorization + اختبارات.
- **Dependencies:** P2.
- **Acceptance:** كل صلاحية قائمة (`grants`) تُفرض بنفس سلوك النظام الحالي؛ منع التصعيد مثبت باختبار.
- **Risks:** اختلاف سلوك الحدود المالية ⇒ يبقى `perm_limit` مصدر حقيقة في DB.

## Phase 4 — Catalog & Master Data (D49–D78)
- **Tasks:** Models/Migrations، Item/Family/Barcodes CRUD، PLU/`parse_scale_label`، Prices + `price_log`.
- **Deliverables:** API الكتالوج + اختبارات.
- **Dependencies:** P3.
- **Acceptance:** مطابقة سلوك `addItem/updateItem/savePrice` + تسجيل السعر.
- **Risks:** تعقيد Barcodes/PLU.

## Phase 5 — Inventory & Warehouse (D79–D152)
- **Tasks:** Inventory (32) ‖ Transfers (16) ‖ Trips (26).
- **Deliverables:** خدمات المخزون/التحويلات/الرحلات + اختبارات tx.
- **Dependencies:** P4.
- **Acceptance:** مطابقة `transfer_stock/resolve_missing/dispose_boxes/transfer_boxes/receive_transfer/*_box/trip_depart`.
- **Risks:** Race Conditions (أقفال) + دفتر المخزون غير القابل للتعديل.

## Phase 6 — Sales & Purchases (D153–D230)
- **Tasks:** POS (34) ‖ Purchasing (44).
- **Deliverables:** `pos_*` + `receive_po` (QA/Lots/Overrides) + اختبارات.
- **Dependencies:** P5.
- **Acceptance:** نفس نتائج `pos_sale` و`receive_po` ماليًا/مخزنيًا؛ أقفال مثبتة.
- **Risks:** أعقد منطق في المشروع · احتمال Idempotency مفقود.

## Phase 7 — Accounting & Financial Ops (D231–D254)
- **Tasks:** Expenses/approvals، `pay_supplier`، ledger/balances، `daily_summary`، (COA اختياري).
- **Deliverables:** API الحسابات + اختبارات.
- **Dependencies:** P6.
- **Acceptance:** تطابق كشوف الموردين والملخص اليومي.
- **Risks:** غياب القيد المزدوج ⇒ «بناء وظيفة» لا «نقل» (بند اختياري A7).

## Phase 8 — Production & Packing (D255–D292)
- **Tasks:** Production (26) ‖ Packing (12).
- **Deliverables:** `set_route/prod_*/pack_*` + اختبارات حافة.
- **Dependencies:** P5.
- **Acceptance:** تتبّع خطوات الإنتاج + منع double-pack.
- **Risks:** سلاسل حالة حساسة.

## Phase 9 — Orders, Delivery & Customer API (D293–D320)
- **Tasks:** `place_order`، `order_*`، `order_deliver`، `app_*`، إشعار Push كـ Job+Retry.
- **Deliverables:** API الطلبات + تطبيق العميل + Job إشعار.
- **Dependencies:** P5,P6,P7.
- **Acceptance:** دورة طلب كاملة (new→delivered) + عدم تكرار الحجز (`oob_active`).
- **Risks:** `order_deliver` يلمس المخزون والبيع معًا ⇒ معاملة مركّبة.

## Phase 10 — Reports, Dashboard, Settings & Audit (D321–D360)
- **Tasks:** Dashboard/Statistics/Reports/Settings/Audit + **تقوية RLS (إزالة `using(true)`) ** + تكامل Views.
- **Deliverables:** طبقة قراءة + Audit موسّع.
- **Dependencies:** P3..P9.
- **Acceptance:** الأرقام مطابقة للـ Views الحالية + لا سياسة قراءة مفتوحة.
- **Risks:** بطء استعلامات التقارير.

## Phase 11 — Frontend Integration (D361–D405)
- **Tasks:** API Client، Auth Flow، Error/Validation، Permissions، Pagination، Uploads، Refetch، استبدال 53 Server Action و164 استدعاء `sb.*`، QA لكل صفحة.
- **Deliverables:** Next.js موصول بـ Laravel API.
- **Dependencies:** P4..P10.
- **Acceptance:** كل الصفحات تعمل بلا Supabase مباشر؛ نفس السلوك الظاهر.
- **Risks:** **ممنوع إعادة تصميم UI** — الخطر هو الانحدار الوظيفي (Regression).

## Phase 12 — Data Migration & Validation (D406–D430)
- **Tasks:** Snapshot، فحص سلامة، Idempotency schema، جداول جديدة، VALIDATE constraints، Rollback، Backup/Recovery.
- **Deliverables:** خطة نقل موثّقة + تقرير مطابقة أرصدة.
- **Dependencies:** P4..P11.
- **Acceptance:** تطابق عدد الصفوف والأرصدة المحسوبة 100%.
- **Risks:** بيانات قديمة سالبة · تكرار · تعديلات RLS يدوية.

## Phase 13 — Full Testing, Security & Performance (D431–D492)
- **Tasks:** Unit/Feature/Integration/UAT/Regression + كل بنود `05_SECURITY_AUDIT.md` + Performance.
- **Deliverables:** تقرير اختبار + تقرير أمان + تقرير أداء.
- **Dependencies:** P4..P12.
- **Acceptance:** بلا Critical/High مفتوحة + بلا Regression.
- **Risks:** غياب اختبارات سابقة ⇒ تكلفة بناء شبكة أمان من الصفر.

## Phase 14 — Deployment, Monitoring & Stabilization (D493–D522)
- **Tasks:** Environments، Staging، Cutover، Prod deploy، Stabilization، Training/Docs.
- **Deliverables:** نظام في الإنتاج + Runbook.
- **Dependencies:** P13.
- **Acceptance:** تحقق RPO/RTO + بلا تراجع بعد الإطلاق.
- **Risks:** Cutover · نافذة Downtime · Rollback.

---

## نقاط القرار (Go/No-Go)
| البوابة | بعد المرحلة | القرار |
|---|---|---|
| G1 | P2 (Foundation) | هل RLS تعمل من Laravel بأمان؟ لو لا ⇒ **توقف**. |
| G2 | P6 (Sales/Purchases) | هل النتائج المالية مطابقة؟ لو لا ⇒ لا تُكمل. |
| G3 | P12 (Data Migration) | هل الأرصدة مطابقة 100%؟ لو لا ⇒ **لا Cutover**. |
| G4 | P13 (Testing/Security) | هل توجد Critical/High مفتوحة؟ لو نعم ⇒ **لا إنتاج**. |

> **تذكير:** هذه المراحل **تصميم مقترح** — لا تنفيذ. البوابة G1 هي الأخطر لأن كسر RLS يُعطّل النظام كله.


---

# 08 — تقدير الفريق والمدة حسب عدد المطورين (Team & Resource Estimation)

> **الأساس:** إجمالي **522 يوم عمل (Realistic)** من `06_MODULE_DEADLINES.md`.
> **تحذير منهجي:** **إضافة مطوّرين لا تقلّل المدة بنفس النسبة**، لأن جزءًا كبيرًا من العمل تسلسلي (Foundation → Auth → DB Migration → Testing → Deployment) والتنسيق/الدمج يستهلك وقتًا.

---

## 1. تحليل قابلية التوازي (Parallelizability)

| الفئة | أيام عمل | قابلة للتوازي؟ |
|---|---|---|
| Foundation + Auth + Data Migration + Security + Testing + Deployment | ≈ 165 | **تسلسليّة أساسًا** (نقاط تزامن إجبارية) |
| الموديولات (272) + Dashboard/Reports (40) + Frontend (45) | ≈ 357 | **قابلة للتوازي جزئيًا** (تبعيات داخلية محدودة) |

**الخلاصة:** العامل المحدّد هو **المسار الحرج (Critical Path)** وليس مجموع الأيام. أقل زمن نظري = 165 + (357 ÷ عدد المسارات المتوازية).

---

## 2. السيناريو A — مطوّر Full-Stack واحد

| العنصر | التفصيل |
|---|---|
| **عدد الأشخاص** | 1 |
| **المسؤوليات** | Backend (Laravel) + Frontend Integration + DB + Testing + Deploy |
| **المدة (يوم عمل)** | **522** |
| **المدة التقويمية** | ≈ **104 أسابيع ≈ 24 شهرًا** (5 أيام/أسبوع) |
| **نقاط الاختناق** | كل شيء تسلسلي؛ أي غياب/مرض يوقف المشروع |
| **المخاطر** | **Single Point of Failure** · تراكم الدَّين التقني بلا مراجعة مستقلة |
| **هل التسليم ممكن؟** | ممكن تقنيًا، لكن **مخاطرة الاستمرارية عالية** وغير موصى به لمشروع بهذا الحجم |

---

## 3. السيناريو B — Backend + Frontend

| العنصر | التفصيل |
|---|---|
| **عدد الأشخاص** | 2 |
| **المسؤوليات** | **Backend/Dev:** Foundation, Auth, Modules, DB, Security | **Frontend Dev:** API Client, استبدال 53 Action، الصفحات |
| **المدة (يوم عمل)** | ≈ **330** (ليست 261 = 522÷2) |
| **المدة التقويمية** | ≈ **66 أسبوعًا ≈ 15 شهرًا** |
| **سبب الفرق عن 522÷2** | المسار الحرج (Backend) يبقى ≈ 477 يومًا، ويقلّصه توازي الـ Frontend والـ QA الجزئي إلى ≈ 330 |
| **نقاط الاختناق** | Integration بين الاثنين (تزامن عقد الـ API) · مراجعة كود متبادلة |
| **المخاطر** | بطء الـ Backend يعطّل الـ Frontend (انتظار العقود) |
| **هل التسليم ممكن؟** | **نعم** بحسبان ≈ 1–2 أسبوع Buffer للتكامل |

---

## 4. السيناريو C — فريق متكامل

| العنصر | التفصيل |
|---|---|
| **عدد الأشخاص** | 4.5 نظاميين |
| **التوزيع** | Backend×2 + Frontend×1 + QA×1 + DevOps×0.5 |
| **المسؤوليات** | Backend1: Identity/Catalog/Inventory · Backend2: POS/Purchasing/Orders · Frontend: التكامل · QA: شبكة الاختبار · DevOps: CI/Environments/Deploy |
| **المدة (يوم عمل)** | ≈ **205** |
| **المدة التقويمية** | ≈ **41 أسبوعًا ≈ 9.5–10.5 أشهر** |
| **سبب الفرق** | التوازي على الموديولات المستقلة (مثلًا Purchasing ‖ Production) مع بقاء Auth/DB/Testing تسلسليّة |
| **نقاط الاختناق** | **التنسيق** وتقاطع الـ Modules على `boxes`/`stock_moves` · اجتماعات ومزامنة العقود |
| **المخاطر** | تعارض في الملفات المشتركة · ازدياد تكلفة الدمج إن لم تُعزل الوحدات جيدًا |
| **هل التسليم ممكن؟** | **نعم** بشرط Modular Monolith فعلي + عقود API مجمّدة قبل التوازي |

---

## 5. مقارنة السيناريوهات

| السيناريو | الفريق | أيام عمل | أسابيع | تقويمي | المدة كنسبة من A |
|---|---|---|---|---|---|
| A | 1 | 522 | 104 | ≈ 24 شهرًا | 100% |
| B | 2 | ≈ 330 | 66 | ≈ 15 شهرًا | 63% |
| C | 4.5 | ≈ 205 | 41 | ≈ 9.5–10.5 شهرًا | 39% |

> **قانون التناقص:** من A→B وفّرنا 37% بمضاعفة الفريق؛ ومن B→C وفّرنا 38% بمضاعفة الفريق تقريبًا. **الحد الأدنى المفيد** لمشروع بهذا الحجم = **سيناريو C** إن كان الوقت أولوية، أو **B** إن كانت التكلفة أولوية.

---

## 6. الأدوار المطلوبة (مهارات)

| الدور | المهارات الأساسية |
|---|---|
| Senior Laravel Backend | Laravel 11, Eloquent, Queues, Policies, PostgreSQL/PLpgSQL, Tx/Locks |
| Next.js Frontend | Next 15 App Router, Server/Client Components, API Client, Auth flows |
| QA Engineer | Pest/PHPUnit, Feature/Integration tests, UAT، اختبار أمان |
| DevOps (جزئي) | CI/CD, Environments, Backups, Monitoring, Cutover |

> **قيد مرجعي:** كل مطوّر Backend يجب أن يفهم **`supabase/migrations/*`** جيدًا ليعيد بناء السلوك بدقة، لا ليكتب كودًا جديدًا مختلفًا.

---

## 7. مخرجات وحدود
- **لا تُعتمد** أرقام التكلفة المالية هنا (لا توجد أسعار ساعات في الكود) — تُحسب خارجيًا = `أيام عمل × تكلفة اليوم`.
- المدد أعلاه **تُفترض عملًا متواصلًا بلا تعطّل تقويمي**؛ العطل (أعياد/اجتماعات) يُضاف.
- أي بند من Open Questions في `06` (COA/VAT/Returns) **يزيد** المدة عن الأرقام أعلاه.


---

# 09 — سجل المخاطر (Risk Register)

> **Probability:** Low / Medium / High · **Impact:** Low / Medium / High / Critical.
> **Additional Time:** أيام عمل إضافية فوق الـ 522 الأساسية عند تحقق الخطر (معامل احتياطي).
> **الأساس:** فحص الكود في `01`, `02`, `05`.

---

## 1. جدول المخاطر

| ID | Risk | Probability | Impact | Mitigation | Additional Time |
|---|---|---|---|---|---|
| R01 | كسر جسر `auth.uid()` بين Laravel وPostgreSQL ⇒ تعطّل كل RLS | Medium | **Critical** | تمرير `request.jwt.claims` لكل اتصال + اختبار RLS في P2 (بوابة G1) | 10 |
| R02 | انحراف سلوك منطق `PLpgSQL` الحرج (`pos_sale`, `receive_po`, `order_deliver`) | **High** | High | اختبارات مطابقة (Golden Cases) لكل عملية + مراجعة سطر-بسطر | 25 |
| R03 | تعقيد العلاقات بين الموديولات (boxes ↔ orders ↔ transfers ↔ trips) | High | High | Modular Monolith معزول + عقود API مجمّدة + Integration Tests | 15 |
| R04 | فقدان أو تكرار معاملات مالية/مخزنية (لا Idempotency حاليًا) | High | **Critical** | Idempotency-Key + قيود فريدة + اختبار إعادة الإرسال | 12 |
| R05 | Race Conditions في العمليات المتوازية | Medium | High | تعميم `lockForUpdate` + اختبارات تزامن | 8 |
| R06 | اختلاف سلوك الصلاحيات (Gates مقابل `grants`/`perm_limit`) | Medium | High | إبقاء الحدود المالية مصدر حقيقتها DB + اختبارات صلاحية شاملة | 10 |
| R07 | مشاكل مصادقة عند الانتقال (Sessions/Tokens/كوكيز) | Medium | High | الحفاظ على Supabase Auth كمزوّد هوية + لا نقل كلمات مرور | 6 |
| R08 | مشاكل بيانات حالية (قيود `NOT VALID`، حالات سالبة، تكرار) | Medium | High | فحص سلامة قبل النقل + `VALIDATE CONSTRAINT` بعد التنظيف | 10 |
| R09 | Frontend Regression عند استبدال 53 Server Action / 164 استدعاء `sb.*` | High | High | حزمة Regression شاملة + QA لكل صفحة + عدم تغيير UI | 18 |
| R10 | فقدان/انكسار تكاملات خارجية (Expo Push عبر `pg_net`) | Medium | Medium | Job + HTTP Client + Retry/Outbox (يحل GAP-18) | 5 |
| R11 | مشاكل أداء (تقارير/استعلامات ثقيلة/N+1) | Medium | Medium | فهارس مناسبة + Eager Loading + اختبار أداء بأحمال واقعية | 10 |
| R12 | تعطّل Deployment / Cutover / الحاجة لـ Rollback | Medium | High | Staging + Cutover مُدرَّب + Rollback موثّق + Backup مُجرَّب | 8 |
| R13 | نقص التوثيق وانخفاض قابلية التتبع | High | Medium | توثيق API + Runbook + ADRs أثناء التنفيذ لا بعده | 8 |
| R14 | ظهور Features غير مكتشفة أثناء التنفيذ | Medium | High | Discovery موسّع + قائمة Open Questions + Buffer | 15 |
| R15 | دَين تقني متراكم (بلا مراجعة كود مستقلة في سيناريو A) | Medium | Medium | Code Review إلزامي + Quality Gates في CI | 6 |
| R16 | بطء إعادة بناء الاختبارات من الصفر (لا اختبارات قائمة) | High | High | بناء شبكة اختبار مبكرًا في P2/P3 لتفادي التراكم | 12 |

---

## 2. ملخص الاحتياطي (Contingency)

| البند | أيام |
|---|---|
| مجموع Additional Time (لو تحققت كل المخاطر) | ≈ 178 |
| **الاحتياطي الواقعي المعتمد (≈ 15–20%)** | **≈ 80–100 يوم عمل** |
| **الإجمالي الواقعي مع الاحتياطي** | **≈ 600–620 يوم عمل** |

> **الأرقام الثلاثة (395 / 522 / 705) في `06` تعبّر عن Uncertainty الكلي** (بما فيه جزء من هذه المخاطر عبر المعامل 1.35×). لا تُجمع المخاطر مرتين عند التخطيط — استخدم أما المعامل أو الاحتياطي، لا الاثنين.

---

## 3. أعلى 5 مخاطر (Top-5) — التتبّع الإجباري

| الترتيب | الخطر | لماذا في القمة |
|---|---|---|
| 1 | **R01 — كسر RLS** | يُسقط النظام كله (أمن + وظيفة) |
| 2 | **R04 — تكرار معاملات** | مباشر على المال والمخزون |
| 3 | **R02 — انحراف منطق حرج** | يُنتج نتائج مالية/مخزنية خاطئة صامتة |
| 4 | **R09 — Frontend Regression** | أكبر سطح تغيير (53 Action / 164 استدعاء) |
| 5 | **R14 — Features مخفية** | يفتح نطاقًا غير مُقدَّر |

---

## 4. بوابات إدارة المخاطر (Risk Gates)
- **G1 (بعد P2):** اختبار RLS من Laravel ⇒ لو فشل: **إيقاف**.
- **G2 (بعد P6):** مطابقة النتائج المالية/المخزنية ⇒ لو فشل: **لا تُكمل**.
- **G3 (بعد P12):** تطابق البيانات 100% ⇒ لو فشل: **لا Cutover**.
- **G4 (بعد P13):** صفر Critical/High مفتوحة ⇒ لو فشل: **لا إنتاج**.

> **قاعدة:** لا تُقلَّل أي مدة من مدد المخاطر العليا (Top-5) للتسريع؛ هذا يُخفي مخاطر حقيقية (مخالف لقاعدة 14 في الـ Master Prompt).


---

# 10 — خطة الاختبار وشروط التسليم (Testing & Acceptance)

> **سياق حرج:** لا يوجد في المشروع الحالي **أي إطار اختبار** (`VERIFIED` — `01_CURRENT_SYSTEM_AUDIT.md` A1) وCI بلا خطوة test. ⇒ جزء كبير من الجهد هو **بناء شبكة الأمان من الصفر** قبل الحكم على التطابق.

---

## 1. أهرام الاختبار (Test Pyramid)

| المستوى | النطاق | العدد المتوقّع | الأداة المقترحة |
|---|---|---|---|
| **Unit** | Services/Helpers/Calculations | ~200 حالة | Pest/PHPUnit |
| **Feature** | كل Endpoint + صلاحيات + قيود | ~150 حالة | Pest (HTTP) |
| **Integration** | عبر الموديولات (بيع ⇒ مخزون ⇒ حسابات) | ~60 سيناريو | Pest + DB Tx |
| **Security** | IDOR/Mass-Assignment/AuthZ/Rate-limit | ~40 حالة | Pest + أدوات خاصة |
| **Performance** | استعلامات ثقيلة/تقارير/تزامن | ~20 Benchmark | k6/artillery + EXPLAIN |
| **UAT** | سيناريوهات عمل حقيقية | ~25 سيناريو | يدوي موجّه |
| **Regression** | وظائف قديمة | حسب السطح | حزمة آلية + QA |

**تخصيص الجهد:** Testing/UAT = **30 يوم عمل** + Security/Performance = **32 يوم عمل** (راجع `00`/`06`).

---

## 2. مبدأ «Golden Cases» لمطابقة السلوك

لكل عملية قديمة حساسة، نُثبّت **حالات ذهبية** (مُدخلات ← مخرجات متوقعة من النظام الحالي) قبل إعادة البناء، ثم نختبر النظام الجديد عليها حرفيًا:

| العملية | Golden Case أساسي |
|---|---|
| `pos_sale` | بيع بخصم داخل/خارج حد الصلاحية + محاولة بيع علبة محجوزة |
| `receive_po` | استلام يرفض جودة + استلام بتجاوز + تسجيل Lot |
| `order_deliver` | تسليم يحصّل + يخصم مخزون + يمنع التكرار |
| `transfer_boxes`/`trip_depart` | تحويل/رحلة تُنشئ حركات transit صحيحة |
| `pack_box`/`prod_*` | تسلسل خطوات + منع double-pack |
| `secure_grant` | محاولة تصعيد صلاحية (يجب أن تُرفض) |
| `hit_rate_limit` | 11 طلبًا بعد الحد ⇒ رفض |

---

## 3. اختبارات الأمان (مرآة `05_SECURITY_AUDIT.md`)

| الاختبار | الغرض |
|---|---|
| IDOR لكل Endpoint | لا وصول بمعرّف كيان آخر |
| Authorized-by-perm | كل `perm` مفروض فعليًا |
| Amount-limit | الحدود المالية (`max_amount`) مثبتة |
| Privilege-escalation | `secure_grant` لا يُخترق |
| Rate-limit (fail-closed) | عند عطل الداتابيز ⇒ **رفض** لا سماح |
| Idempotency replay | إعادة نفس الطلب ⇒ لا تكرار معاملة |
| Concurrency | طلبان متزامنان على نفس العلبة ⇒ واحد يفوز |
| File upload | رفض نوع/حجم غير مسموح server-side |

---

## 4. شروط قبول كل Module (Definition of Done)

> لا يُعتبر أي Module «مكتملًا» إلا عند تحقّق **البنود الإلزامية** التالية (المشتقّة من §17 في الـ Master Prompt):

| # | شرط القبول | طريقة التحقق |
|---|---|---|
| AC1 | كل العمليات القديمة تعمل | Golden Cases + Regression |
| AC2 | نفس النتائج المالية والمحاسبية | مطابقة أرقام (`daily_summary`, `supplier_ledger`) |
| AC3 | الصلاحيات مطبّقة بشكل صحيح | Security tests لكل `perm` |
| AC4 | البيانات سليمة | فحص سلامة + Referential Integrity |
| AC5 | لا Duplicate Transactions | Idempotency replay test |
| AC6 | لا Regression في الوظائف القديمة | حزمة Regression خضراء |
| AC7 | الاختبارات الأساسية ناجحة | CI أخضر (Unit/Feature) |
| AC8 | API Documentation جاهزة | مراجعة OpenAPI/Postman |
| AC9 | Logging وAudit Trail شغّالان | تحقق من سجل التغييرات |
| AC10 | Backup وRecovery متجرَّبان | تمرين استرجاع موثّق |
| AC11 | Frontend Integration مكتمل | كل صفحة تعمل بلا Supabase مباشر |
| AC12 | لا Critical/High Security Issues مفتوحة | تقرير أمان نظيف |

---

## 5. Accept Criteria لكل Module (مختصر)

| Module | معيار القبول النوعي |
|---|---|
| Catalog | CRUD + PLU + prices مطابقة تمامًا |
| Inventory | دفتر مخزون غير قابل للتعديل + adjust/waste/donate صحيحة |
| Transfers/Trips | تسلسل transit→received صحيح + `oob_active`/أقفال |
| POS | بيع بخصم + إقفال وردية + تطابق ملخص يومي |
| Purchasing | رفض جودة + تجاوز + Lot + مستندات |
| Accounts | مطابقة كشوف الموردين + الملخص اليومي |
| Production/Packing | تسلسل خطوات + منع double-pack |
| Orders/Delivery | دورة طلب كاملة + `order_deliver` متزن |
| Reports/Dashboard | أرقام مطابقة للـ Views |
| Settings/Audit | تغييرات مُسجّلة + لا سياسة قراءة مفتوحة |
| Auth/Permissions | Gates مطابقة لـ `grants` + رفض التصعيد |

---

## 6. جدول زمني للاختبار داخل المسار
| المرحلة | نوع الاختبار |
|---|---|
| P2–P3 | وحدة + Feature للأساس وAuth (بناء الشبكة مبكرًا) |
| P4–P9 | Unit/Feature لكل موديول عند اكتماله (Shift-Left) |
| P11 | QA صفحة-بصفحة بعد التكامل |
| P12 | Integration + تطابق بيانات |
| P13 | Security + Performance + UAT + Regression شامل |
| P14 | Smoke + Monitoring بعد النشر |

> **قاعدة قبول نهائية:** **لا يُعلَن اكتمال التحويل** لمجرد انتهاء الـ Endpoints؛ لازم **العمليات + الاختبارات + التكامل + مطابقة البيانات** تكون مكتملة (قاعدة 18).


---

# 11 — الجدول الزمني النهائي (Master Timeline)

> **تاريخ البداية غير معروف** ⇒ تُستخدم **Day 1** لكل البدايات، وأي تاريخ تقويمي نهائي **يُحدَّد بعد اعتماد تاريخ البداية**.
> **الوحدة:** أيام عمل فعلية. الأسبوع = 5 أيام عمل.

---

## 1. مكوّنات المدة (Summary of Durations)

| # | المكوّن | أيام عمل |
|---|---|---|
| 1 | التحليل والتجهيز (Discovery) | 8 |
| 2 | تأسيس Laravel Backend (Foundation) | 15 |
| 3 | Authentication & Authorization | 25 |
| 4 | الموديولات التشغيلية (المجموع) | 272 |
| 5 | Dashboard/Reports/Settings/Audit | 40 |
| 6 | Frontend Integration | 45 |
| 7 | Database Migration & Validation | 25 |
| 8 | Security & Performance | 32 |
| 9 | Full Testing / UAT | 30 |
| 10 | Deployment | 18 |
| 11 | Documentation & Training | 12 |
| | **الإجمالي (Realistic)** | **522** |

### مدة كل Module (تفصيل البند 4)
| Module | أيام | Start | End |
|---|---|---|---|
| Catalog | 30 | D49 | D78 |
| Inventory | 32 | D79 | D110 |
| Transfers | 16 | D111 | D126 |
| Trips | 26 | D127 | D152 |
| POS | 34 | D153 | D186 |
| Purchasing | 44 | D187 | D230 |
| Accounts | 24 | D231 | D254 |
| Production | 26 | D255 | D280 |
| Packing | 12 | D281 | D292 |
| Orders/Delivery | 28 | D293 | D320 |
| **مجموع** | **272** | | |

> ملاحظة: Stabilization مضمّنة داخل Deployment (18). Performance Testing مضمّن داخل Security & Performance (32).

---

## 2. الإجماليات

| المؤشّر | القيمة |
|---|---|
| **Total Working Days (Realistic)** | **522** |
| **Total Working Weeks** | ≈ **104.4** |
| **Estimated Calendar Duration** | ≈ **24 شهرًا** (5 أيام/أسبوع بلا تعطّل) |
| Optimistic (≈0.76×) | ≈ **395 يوم عمل ≈ 79 أسبوعًا ≈ 18 شهرًا** |
| Pessimistic (≈1.35×) | ≈ **705 يوم عمل ≈ 141 أسبوعًا ≈ 32.5 شهرًا** |

> ⚠️ المدة التقويمية الفعلية **أطول** من القسمة على 5 بسبب الأعياد/الإجازات/الاجتماعات؛ الأرقام أعلاه حدّ أدنى نظري.

---

## 3. مواعيد التسليم (Delivery Dates)

| السيناريو | الأساس (يوم عمل) | تقويميًا (من Day 1) |
|---|---|---|
| **Earliest Possible Delivery** | 395 | ≈ الشهر 18 |
| **Realistic Delivery Date** | 522 | ≈ الشهر 24 |
| **Conservative Delivery Date** | 705 | ≈ الشهر 32–33 |

**مع سيناريوهات الفريق** (`08_TEAM_ESTIMATION.md`):
| السيناريو | أيام عمل | تقويميًا |
|---|---|---|
| A — مطوّر واحد | 522 | ≈ 24 شهرًا |
| B — Backend + Frontend | ≈ 330 | ≈ 15 شهرًا |
| C — فريق متكامل | ≈ 205 | ≈ 9.5–10.5 شهرًا |

> **التاريخ النهائي المُلزم** = `تاريخ البداية المعتمد + (أيام العمل ÷ أيام العمل الفعلية أسبوعيًا)` — يُحسم بعد قرار الإدارة بالبداية والفريق.

---

## 4. الخط الزمني (Timeline — مسار المطوّر الواحد)

```
Day  1 ───  8  │ Discovery & Technical Audit
Day  9 ─── 23  │ Backend Foundation
Day 24 ─── 48  │ Authentication & Authorization
Day 49 ─── 78  │ Catalog & Master Data
Day 79 ───152  │ Inventory & Warehouse (Inventory‖Transfers‖Trips)
Day153 ───230  │ Sales & Purchases (POS‖Purchasing)
Day231 ───254  │ Accounting & Financial Ops
Day255 ───292  │ Production & Packing
Day293 ───320  │ Orders, Delivery & Customer API
Day321 ───360  │ Reports, Dashboard, Settings & Audit
Day361 ───405  │ Frontend Integration
Day406 ───430  │ Data Migration & Validation
Day431 ───492  │ Full Testing, Security & Performance
Day493 ───522  │ Deployment, Monitoring & Stabilization
```

### نقاط التحقق (Milestones)
| Milestone | اليوم | الدلالة |
|---|---|---|
| M1 — أساس جاهز | D23 | البنية + Idempotency + CI |
| M2 — أمن الهوية | D48 | Auth/Authorization مطابق |
| M3 — نصف الموديولات | D152 | مخزون/تحويلات/رحلات مكتملة |
| M4 — قلب المال | D230 | بيع + مشتريات مكتملة |
| M5 — كل الموديولات | D320 | اكتمال الوظائف |
| M6 — واجهة موصولة | D405 | Frontend على Laravel API |
| M7 — بيانات مطابقة | D430 | 100% تطابق |
| M8 — جاهز للإنتاج | D492 | صفر Critical/High |
| M9 — إنتاج | D522 | بعد Stabilization |

---

## 5. الإجابة المباشرة على أسئلة القسم 20

| السؤال | الإجابة |
|---|---|
| حجم المشروع؟ | 48 جدول، ~58 دالة، 27 migration، 53 Server Action، ~42 صفحة، 164 استدعاء Supabase |
| كام Module؟ | 20 موديول (10 موديولات تشغيلية أساسية بأوزان زمنية كبيرة) |
| كام صفحة؟ | ~42 صفحة ويب + 8 صفحات موبايل |
| كام عملية Business Logic؟ | ~120+ عملية (64 مهمة موديولية مُقدّرة + عمليات مساندة) |
| كام API/Action/RPC محتاج نقل/مراجعة؟ | 53 Server Action + ~58 RPC + 164 استدعاء `sb.*` |
| كل Module كام يوم؟ | راجع §1 (من 12 إلى 44 يومًا) |
| كل Task كام يوم؟ | راجع `06_MODULE_DEADLINES.md` (من 2 إلى 10 أيام) |
| الموديولات الأولوية؟ | Foundation → Auth → Catalog → Inventory → (POS‖Purchasing) → Accounts |
| المتوازي؟ | Catalog‖Settings · Inventory‖Transfers‖Trips · POS‖Purchasing · Production‖Packing |
| اللي يعطّل التنفيذ؟ | كسر RLS، انحراف منطق `pos_sale/receive_po`، تكرار معاملات، Regression في الواجهة، Features مخفية |
| كام Developer؟ | حد أدنى مفيد = 3–4.5 (سيناريو C) |
| مطوّر واحد؟ | ≈ 522 يوم عمل ≈ 24 شهرًا |
| Backend+Frontend؟ | ≈ 330 يوم عمل ≈ 15 شهرًا |
| إمتى Testing؟ | من P2 (Shift-Left) والحزمة الكاملة في P13 (D431) |
| إمتى Production؟ | بعد P13 (D431–D492) في P14 (D493–D522) |
| إمتى نقول اكتمل التحويل؟ | عند تحقّق **كل** شروط القبول AC1..AC12 في `10_TESTING_AND_ACCEPTANCE.md` |

---

## 6. ملخص القرار
- **إجمالي واقعي = 522 يوم عمل** (≈ 24 شهرًا لمطوّر واحد، ≈ 9.5–10.5 أشهر لفريق متكامل).
- **لا تاريخ تقويمي نهائي** قبل اعتماد تاريخ البداية والفريق.
- **التوصية الاستراتيجية** (من `00_EXECUTIVE_SUMMARY.md`): **لا تبدأ الترحيل الكامل الآن**؛ ابدأ ببرنامج سدّ الفجوات (اختبارات + تحصين + وظائف ERP) بكلفة أقل بكثير، وأعد التقييم لاحقًا.


---

# 12 — تفصيل المهام (Task Breakdown)

```csv
ID,Module,Task,DevelopmentDays,TestingDays,ReviewDays,IntegrationDays,TotalDays,Priority,Complexity,Dependencies,Role,Deliverable,Phase
W1,Discovery,Project structure scan,3,0,0,0,3,High,Medium,-,Architect,Scan report,1
W2,Discovery,Database inventory,2,0,0,0,2,High,Medium,W1,Architect,DB inventory,1
W3,Discovery,Routes/Server Actions inventory,2,0,0,0,2,High,Medium,W1,Architect,Routes inventory,1
W4,Discovery,Write technical audit report,1,0,0,0,1,High,Low,"W2,W3",Architect,Audit report,1
F1,Foundation,Laravel scaffold,2,0,0,0,2,High,Low,-,Backend,Scaffold,2
F2,Foundation,Config and environment,1,0,0,0,1,Medium,Low,F1,Backend,Config,2
F3,Foundation,DB connection + JWT claims passthrough,2.5,0.5,0,0,3,Critical,Very High,F1,Backend,RLS session,2
F4,Foundation,Base exceptions and logging,2,0,0,0,2,Medium,Medium,F1,Backend,Base classes,2
F5,Foundation,CI pipeline,2,0,0,0,2,High,Medium,F1,DevOps,CI,2
F6,Foundation,Shared contracts/Base classes,2,0,0,0,2,Medium,Medium,F1,Backend,Contracts,2
F7,Foundation,Idempotency infrastructure,2.5,0.5,0,0,3,Critical,High,"F3,F6",Backend,Idempotency core,2
G1,Auth,JWT verification (JWKS),4.5,0.5,0,0,5,Critical,High,F3,Backend,JWKS verifier,3
G2,Auth,Web login flow,3.5,0.5,0,0,4,Critical,High,G1,Backend,Login,3
G3,Auth,Mobile OTP flow,2.5,0.5,0,0,3,High,High,G1,Backend,OTP,3
G4,Auth,Session and cookie handling,2.5,0.5,0,0,3,High,High,G1,Backend,Session,3
G5,Auth,Logout and token revocation,2,0,0,0,2,Medium,Medium,G4,Backend,Logout,3
G6,Auth,Gates and permissions mirror,3.5,0.5,0,0,4,Critical,High,"G1,F6",Backend,Gates,3
G7,Auth,secure_grant mirror,2,0,0,0,2,Critical,High,G6,Backend,Anti-escalation,3
G8,Auth,Auth tests,1.5,0.5,0,0,2,High,Medium,"G2,G6,G7",QA,Auth tests,3
C1,Catalog,Schema review + Models,2,1,0.5,0.5,4,High,High,Foundation,Backend,Models+relations,4
C2,Catalog,Migrations/Relationships/casts,1,0.5,0.5,0,2,High,Medium,C1,Backend,Migrations+casts,4
C3,Catalog,Item CRUD + Validation,3,1.5,0.5,1,6,High,High,"C1,C2",Backend,Service+FormRequest+API,4
C4,Catalog,Family CRUD,1,0.5,0.25,0.25,2,Medium,Low,C1,Backend,API+Service,4
C5,Catalog,Barcodes + scale PLU + parse_scale_label,2,1,0.5,0.5,4,High,High,C1,Backend,Scale service,4
C6,Catalog,Prices grid + save + price_log,3,1.5,0.5,1,6,High,High,"C1,C3",Backend,API+audit,4
C7,Catalog,List/search/pagination + FE integration,3,1.5,0.5,1,6,Medium,Medium,"C3,C6",Full,API+page,4
I1,Inventory,Schema/Models (Box StockMove),2,1,0.5,0.5,4,Critical,High,Catalog,Backend,Models,5
I2,Inventory,Box lookup and history,2,1,0.5,0.5,4,High,High,I1,Backend,API+history,5
I3,Inventory,Stock balance views (read),2,1,0.5,0.5,4,High,Medium,I1,Backend,Read layer,5
I4,Inventory,Stock adjust (perm),3,1.5,0.5,1,6,High,High,"I1,I3",Backend,Service+audit,5
I5,Inventory,Waste/Donate/Dispose flows,3,1.5,0.5,1,6,Medium,High,I4,Backend,Services+API,5
I6,Inventory,resolveMissing + double-read guard,2,1,0.5,0.5,4,Medium,Medium,I1,Backend,Service,5
I7,Inventory,Stock count [GAP],2,1,0,1,4,Medium,Medium,I1,Backend,New flow,5
T1,Transfers,Schema/Models,1,0.5,0.25,0.25,2,High,Medium,Inventory,Backend,Models,5
T2,Transfers,transfer_boxes + authorization,2,1,0.5,0.5,4,High,High,T1,Backend,Service+Policy,5
T3,Transfers,receive_transfer + locks,2,1,0.5,0.5,4,High,High,T2,Backend,Service(tx),5
T4,Transfers,checkBox + states + trip link,2,1,0.5,0.5,4,High,High,T2,Backend,Service+API,5
T5,Transfers,Frontend integration (3 pages),1.5,0.5,0,0,2,Medium,Low,"T2,T3,T4",Full,Pages,5
R1,Trips,Schema/Models (Crate Trip TripCrate TripBox),2,0.5,0.25,0.25,3,High,High,Transfers,Backend,Models,5
R2,Trips,crate_open / crate_busy,2.5,1,0.5,0,4,High,High,R1,Backend,Service+API,5
R3,Trips,load_box / unload_box,3,1.5,0.5,0,5,High,High,R1,Backend,Service(tx)+API,5
R4,Trips,trip_depart (auto-transfers + locks),4,1.5,0.5,0,6,Critical,Very High,"R3,T2",Backend,Service(tx),5
R5,Trips,tripState + crate status views,2.5,1,0.5,0,4,Medium,High,"R1,R2,R3,R4",Backend,API+read,5
R6,Trips,Frontend (2 pages 6 actions),2.5,1,0.5,0,4,Medium,Medium,"R4,R5",Full,Pages,5
P1,POS,Schema/Models (Shift Sale SaleLine),2,0.5,0.5,0,3,Critical,High,"Catalog,Inventory",Backend,Models,6
P2,POS,open/close shift + one_open_shift,3,1.5,0.5,0,5,Critical,High,P1,Backend,Service+unique,6
P3,POS,pos_lookup + pos_price,2.5,1,0.5,0,4,High,Medium,"P1,C6",Backend,API+Service,6
P4,POS,pos_sale (lock + discount perm + stock deduct),5,2,1,0,8,Critical,Very High,"P1,P2,P3,I1",Backend,Service(tx+lock),6
P5,POS,Sales list + daily_summary integration,3.5,1,0.5,0,5,High,High,"P4,Accounts",Backend,API+read,6
P6,POS,Rate limit / hardening port,3,0.5,0.5,0,4,High,Medium,Foundation,Backend,Middleware+DB,6
P7,POS,Frontend POS integration,3.5,1,0.5,0,5,High,High,P4,Full,Page,6
U1,Purchasing,Schema/Models (PO Receipts Lots Specs),3,1,0.5,0.5,5,Critical,Very High,Catalog,Backend,Models,6
U2,Purchasing,Suppliers CRUD + item_suppliers + alt brands,3,1.5,0.5,0,5,High,Medium,U1,Backend,API+Service,6
U3,Purchasing,Specs save/approve + versions,4,1.5,0.5,0,6,High,High,U1,Backend,Service+API,6
U4,Purchasing,createPo / cancelPo,4,1.5,0.5,0,6,High,High,U1,Backend,Service(tx),6
U5,Purchasing,receive_po (QA + Lots + Override + locks),7,2,1,0,10,Critical,Very High,"U3,U4,I1",Backend,Service(tx+lock),6
U6,Purchasing,Overrides request/decide,3,0.5,0.5,0,4,High,High,Foundation,Backend,Service+API,6
U7,Purchasing,Labels/receipt docs/storage,3,0.5,0.5,0,4,Medium,Medium,U5,Backend,Filestore+API,6
U8,Purchasing,Frontend (6 pages 13 actions),3,0.5,0.5,0,4,High,High,"U2,U4,U5",Full,Pages,6
A1,Accounts,Schema/Models + views,2,0.5,0.5,0,3,High,Medium,Foundation,Backend,Models+read,7
A2,Accounts,addExpense + approval (max_amount),4,0.5,0.5,0,5,High,High,A1,Backend,Service+Policy,7
A3,Accounts,decide_expense,2.5,0.5,0,0,3,High,Medium,A2,Backend,Service,7
A4,Accounts,pay_supplier + ledger/balances,4,0.5,0.5,0,5,High,High,A1,Backend,Service(tx),7
A5,Accounts,daily_summary integration,2.5,0.5,0,0,3,Medium,Medium,"A1,P5",Backend,Read,7
A6,Accounts,Frontend (3 pages),2.5,0.5,0,0,3,Medium,Medium,"A2,A4",Full,Pages,7
A7,Accounts [GAP],COA foundation (optional),2,0,0,0,2,Medium,High,A1,Backend,COA design,7
M1,Production,Schema/Models (ItemRoute ProdOrder ProdStep),2,0.5,0.5,0,3,High,High,Catalog,Backend,Models,8
M2,Production,set_route,3,0.5,0.5,0,4,High,High,M1,Backend,Service+API,8
M3,Production,prod_create,3,0.5,0.5,0,4,High,High,M1,Backend,Service(tx),8
M4,Production,prod_start / prod_finish,4,0.5,0.5,0,5,High,Very High,M3,Backend,Services(tx),8
M5,Production,current_routes + step tracking,4,0.5,0.5,0,5,Medium,High,M4,Backend,Read+API,8
M6,Production,Frontend (2 pages),4,0.5,0.5,0,5,Medium,Medium,"M2,M4",Full,Pages,8
K1,Packing,Schema check + pack_box,2,0.5,0.5,0,3,High,High,"Inventory,Production",Backend,Service(tx),8
K2,Packing,pack_ready + packFinish,3,0.5,0.5,0,4,High,High,K1,Backend,Service+read,8
K3,Packing,Frontend packing station,1.5,0.5,0,0,2,Medium,Low,K1,Full,Page,8
K4,Packing,Tests (double-pack wrong-route),1.5,1,0.5,0,3,High,Medium,K2,QA,Edge tests,8
O1,Orders,Schema/Models (Customer OnlineOrder lines boxes),2,0.5,0.5,0,3,High,High,"Catalog,Inventory",Backend,Models,9
O2,Orders,public_menu / public_branches,2.5,0.5,0,0,3,Medium,Medium,O1,Backend,Public API,9
O3,Orders,place_order + rate_limit + oob_active,4,0.5,0.5,0,5,High,High,O1,Backend,Service+unique,9
O4,Orders,order_status / order_scan / order_unscan,4,0.5,0.5,0,5,High,High,"O3,I1",Backend,Services(tx),9
O5,Orders,order_deliver (sale + stock move),5,0.5,0.5,0,6,Critical,Very High,"O4,P4",Backend,Service(tx+lock),9
O6,Orders,app_* RPCs (customer app),2.5,0.5,0,0,3,High,Medium,O1,Backend,Services+API,9
O7,Orders [GAP-18],notify_order_status -> Job + Retry,2.5,0.5,0,0,3,High,Medium,Foundation,Backend,Job+Outbox,9
D1,Dashboard,Dashboard page API,3.5,0.5,0,0,4,Medium,Medium,P4..P9,Backend,API,10
D2,Reports,Statistics API,5.5,0.5,0,0,6,High,High,P4..P9,Backend,API,10
D3,Reports,Reports and Export,5.5,0.5,0,0,6,High,High,P4..P9,Backend,Export,10
D4,Settings,Settings API,3.5,0.5,0,0,4,Medium,Medium,P2,Backend,API,10
D5,Audit,Audit log integration,4.5,0.5,0,0,5,High,High,P3,Backend,Audit,10
D6,Security,RLS hardening (remove using(true)),4.5,0.5,0,0,5,High,High,P3,Backend,RLS,10
D7,Reports,View integrations,5.5,0.5,0,0,6,High,High,P4..P9,Backend,Read,10
D8,Dashboard,Global search and navigation,4,0,0,0,4,Medium,Medium,P4..P9,Full,Search,10
N1,Frontend,API client,4,0,0,0,4,Critical,High,P10,Frontend,Client,11
N2,Frontend,Authentication flow,3.5,0.5,0,0,4,Critical,High,N1,Frontend,Auth flow,11
N3,Frontend,Error and validation handling,3,0,0,0,3,High,Medium,N1,Frontend,Errors,11
N4,Frontend,Loading states,2,0,0,0,2,Medium,Low,N1,Frontend,Loading,11
N5,Frontend,Permissions handling,3,0,0,0,3,High,Medium,N1,Frontend,Permissions,11
N6,Frontend,Pagination,2,0,0,0,2,Medium,Low,N1,Frontend,Pagination,11
N7,Frontend,File uploads,2.5,0.5,0,0,3,High,Medium,N1,Frontend,Uploads,11
N8,Frontend,Realtime/refetch,2.5,0.5,0,0,3,Medium,Medium,N1,Frontend,Refetch,11
N9,Frontend,Forms,3.5,0.5,0,0,4,High,Medium,N1,Frontend,Forms,11
N10,Frontend,Replace 53 Server Actions,10,0,0,0,10,Critical,Very High,N1..N9,Full,Server actions,11
N11,Frontend,Replace 164 Supabase calls,5,0,0,0,5,Critical,High,N10,Full,Supabase calls,11
N12,Frontend,Per-page QA,2,0,0,0,2,High,Medium,N11,QA,QA report,11
B1,DB Migration,Inventory and snapshot,4,0,0,0,4,Critical,High,P11,Backend,Snapshot,12
B2,DB Migration,Integrity checks,4,0,0,0,4,Critical,High,B1,Backend,Integrity report,12
B3,DB Migration,Idempotency schema,2.5,0.5,0,0,3,High,Medium,B1,Backend,Schema,12
B4,DB Migration,New tables (returns/count/COA),5.5,0.5,0,0,6,Medium,High,B2,Backend,Schema,12
B5,DB Migration,VALIDATE constraints,2.5,0.5,0,0,3,High,Medium,B2,Backend,Constraints,12
B6,DB Migration,Rollback strategy,2,0,0,0,2,High,Medium,B1,Architect,Rollback plan,12
B7,DB Migration,Backup and recovery test,2.5,0.5,0,0,3,Critical,High,B1,DevOps,Backup test,12
S1,Security,Authentication bypass review,0.5,0,0,0,0.5,Low,Low,P10,Backend,Review,13
S2,Security,Open RLS policies fix,4,1,0,0,5,High,High,P10,Backend,RLS fix,13
S3,Security,Broken access control,3,1,0,0,4,Medium,High,P10,Backend,Review,13
S4,Security,IDOR,2,1,0,0,3,Medium,High,P10,Backend,Tests,13
S5,Security,SQL injection review,0.5,0,0,0,0.5,Low,Low,P10,Backend,Review,13
S6,Security,XSS and CSP,1,0.5,0,0,1.5,Medium,Medium,P10,Backend,Headers,13
S7,Security,CSRF,1,0.5,0,0,1.5,Medium,Medium,P10,Backend,Review,13
S8,Security,Rate limit fail-closed,2,1,0,0,3,Medium,High,P10,Backend,Fix,13
S9,Security,Sensitive data exposure,1,0.5,0,0,1.5,Medium,Medium,P10,Backend,Review,13
S10,Security,API security (grants),2,1,0,0,3,Medium,High,P10,Backend,Grants,13
S11,Security,Session security,1.5,0.5,0,0,2,Medium,High,P10,Backend,Fix,13
S12,Security,Token security,1,0,0,0,1,Low,Medium,P10,Backend,Review,13
S13,Security,Mass assignment,0.5,0,0,0,0.5,Low,Low,P10,Backend,Review,13
S14,Security,Financial manipulation,1.5,0.5,0,0,2,High,High,P10,Backend,Idempotency,13
S15,Security,Race conditions,1,0.5,0,0,1.5,High,High,P10,Backend,Locks,13
S16,Security,Duplicate transactions,0.5,0.5,0,0,1,High,High,P10,Backend,Idempotency,13
S17,Security,Insecure file uploads,0.5,0.5,0,0,1,Medium,Medium,P10,Backend,Validation,13
Q1,Testing,Unit suite,8,0,0,0,8,High,High,P11,QA,Unit tests,13
Q2,Testing,Feature suite,8,0,0,0,8,High,High,P11,QA,Feature tests,13
Q3,Testing,Integration suite,6,0,0,0,6,High,High,P11,QA,Integration tests,13
Q4,Testing,UAT sessions,4,0,0,0,4,High,Medium,P11,QA/Business,UAT report,13
Q5,Testing,Regression,4,0,0,0,4,High,High,P11,QA,Regression suite,13
E1,Deployment,Environments,3,0,0,0,3,High,Medium,P13,DevOps,Environments,14
E2,Deployment,Staging deploy,3,0,0,0,3,High,Medium,E1,DevOps,Staging,14
E3,Deployment,Cutover plan,2,0,0,0,2,High,High,E1,Architect,Cutover plan,14
E4,Deployment,Production deploy,4,0,0,0,4,Critical,High,"E2,E3",DevOps,Production,14
E5,Deployment,Stabilization,4,0,0,0,4,High,High,E4,Full,Stabilization,14
E6,Deployment,Training,2,0,0,0,2,Medium,Low,E4,PM,Training,14
X1,Docs,API documentation,4,0,0,0,4,High,Medium,P11,Architect,API docs,14
X2,Docs,Runbook and Operations,3,0,0,0,3,Medium,Medium,P11,DevOps,Runbook,14
X3,Docs,Architecture docs and ADR,3,0,0,0,3,Medium,Medium,P11,Architect,ADRs,14
X4,Docs,User and training guides,2,0,0,0,2,Medium,Low,P11,PM,Guides,14

```

---

# 13 — مخطط جانت (Gantt Chart)

> **الوحدة:** أيام عمل من **Day 1** (لا تاريخ تقويمي — Open Questions).
> الأرقام على المحور = أيام عمل تجميعية (0 = Day 1).
> **ملاحظة:** مخططات Mermaid تعرض التبعيات والمهام المتوازية؛ إن لم يدعم العارض Mermaid تظهر الكتلة نصًّا.

---

## 1. المسار الحرج — مطوّر واحد (Single Developer)

```mermaid
gantt
    title BY RASLAN → Laravel (Single Dev, Critical Path, Working Days)
    dateFormat X
    axisFormat %s
    section Phase 1-3
    Discovery                 :a1, 0, 8d
    Backend Foundation        :a2, 8, 15d
    Auth & Authorization      :a3, 23, 25d
    section Phase 4-6
    Catalog                   :a4, 48, 30d
    Inventory                 :a5, 78, 32d
    Transfers                 :a6, 110, 16d
    Trips & Loading           :a7, 126, 26d
    POS & Shifts & Sales      :a8, 152, 34d
    Purchasing                :a9, 186, 44d
    section Phase 7-10
    Accounts                  :a10, 230, 24d
    Production                :a11, 254, 26d
    Packing                   :a12, 280, 12d
    Orders & Delivery         :a13, 292, 28d
    Dashboard/Reports/Settings :a14, 320, 40d
    section Phase 11-14
    Frontend Integration      :a15, 360, 45d
    Data Migration            :a16, 405, 25d
    Testing & Security        :a17, 430, 62d
    Deployment & Stabilize    :a18, 492, 30d
```

**المسار الحرج (بلا فجوات):** Discovery → Foundation → Auth → Catalog → Inventory → Transfers → Trips → POS → Purchasing → Accounts → Production → Packing → Orders → Dashboard → Frontend → Data Migration → Testing/Security → Deployment = **522 يوم عمل**.

---

## 2. مسار الفريق المتكامل — سيناريو C (توازٍ جزئي)

```mermaid
gantt
    title BY RASLAN → Laravel (Team Scenario C ~205 days)
    dateFormat X
    axisFormat %s
    section Backend-1
    Foundation                :b1, 0, 15d
    Auth                      :b2, 15, 25d
    Catalog                   :b3, 40, 30d
    Inventory                 :b4, 70, 32d
    Transfers                 :b5, 102, 16d
    Accounts                  :b6, 118, 24d
    section Backend-2
    Purchasing (Specs/PO)     :c1, 40, 26d
    receive_po (QA/Lots)      :c2, 66, 18d
    Production                :c3, 84, 26d
    Packing                   :c4, 110, 12d
    Orders & Delivery         :c5, 122, 28d
    section Shared / Frontend
    Trips & Loading           :d1, 118, 26d
    POS & Shifts & Sales      :d2, 118, 34d
    Dashboard/Reports/Settings:d3, 152, 40d
    Frontend Integration      :d4, 152, 45d
    section QA / DevOps
    Test bed build-up         :e1, 15, 60d
    Full Testing & Security   :e2, 165, 30d
    Data Migration            :e3, 160, 25d
    Deployment & Stabilize    :e4, 190, 15d
```

> **ملاحظة:** الأشرطة في السيناريو C **تقريبية للتوضيح**؛ التزامن الفعلي يتطلب **تجميد عقود API** قبل التوازي وإلا يرتفع معامل التكامل.

---

## 3. مناطق التوازي / الاعتماد (ASCII)

```
CRITICAL PATH (لا يمكن كسره):
Foundation ─► Auth ─► Catalog ─► Inventory ─► {POS, Purchasing} ─► Accounts
                                              │
                                              └─► Orders/Delivery ─► Dashboard ─► Frontend ─► Migration ─► Testing ─► Deploy

PARALLELIZABLE (مستقلة نسبيًا):
   ├─ Transfers  ‖ Trips  ‖ Packing  (بعد Inventory)
   ├─ Production ‖ Purchasing        (بعد Catalog)
   ├─ POS        ‖ Trips             (بعد Inventory)
   └─ Settings   ‖ Catalog           (بعد Foundation)

HARD SYNCS (نقاط التزامن الإجبارية):
   [S1] نهاية Foundation   → بداية كل شيء (فحص RLS = بوابة G1)
   [S2] نهاية Auth         → بداية أي موديول (الصلاحيات)
   [S3] نهاية Inventory    → بداية POS/Orders/Trips/Packing
   [S4] نهاية كل الموديولات→ بداية Frontend/Migration/Testing
```

---

## 4. مصفوفة التبعيات (Dependency Matrix)

| Task/Module | يعتمد على |
|---|---|
| Foundation | Discovery |
| Auth | Foundation |
| Catalog | Auth |
| Inventory | Catalog |
| Transfers | Inventory |
| Trips | Transfers |
| POS | Inventory + Catalog |
| Purchasing | Inventory + Catalog |
| Accounts | POS + Purchasing |
| Production | Catalog |
| Packing | Inventory + Production |
| Orders/Delivery | Inventory + POS + Accounts |
| Dashboard/Reports | كل الموديولات |
| Frontend | كل الموديولات |
| Data Migration | Frontend (لضمان مسار كتابة واحد) |
| Testing/Security | كل ما سبق |
| Deployment | Testing/Security |

---

## 5. خطوط التحقق (Milestone Lines)
| Line | اليوم | المعنى |
|---|---|---|
| G1 | D23 | RLS تعمل من Laravel — لو لا: **توقف** |
| G2 | D230 | مطابقة النتائج المالية/المخزنية |
| G3 | D430 | تطابق البيانات 100% |
| G4 | D492 | صفر Critical/High مفتوحة |
| 🚀 | D522 | الإنتاج بعد Stabilization |

> **ممنوع** «ضغط» الأشرطة الحمراء (Critical/High) لإظهار موعد أقرب؛ ذلك يُخفي مخاطر حقيقية ويخالف قواعد الـ Master Prompt (14/18).
