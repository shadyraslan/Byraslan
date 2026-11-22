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
