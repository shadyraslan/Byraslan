# تقرير التدقيق التقني الشامل لمنظومة BY RASLAN ERP ومقترح الترحيل إلى Laravel
## BY RASLAN ERP — Complete Technical Audit & Laravel Backend Migration Proposal

> **نوع المستند:** تقرير تدقيق هندسي مبني على الأدلة (Evidence-based Engineering Audit)
> **تاريخ التدقيق:** 2026-11-21
> **نطاق العمل:** تدقيق للقراءة فقط (READ-ONLY). لم يتم تعديل أو حذف أو ترحيل أي ملف أو كائن قاعدة بيانات.
> **إعداد:** فريق التدقيق التقني (معماري برمجيات رئيسي + مهندس Backend + معمار قاعدة بيانات + مهندس أمن + مهندس أداء + استشاري ERP).

---

## 0. تنبيه منهجي حول الأدلة (Methodology & Evidence Disclaimer)

- كل نتيجة في هذا التقرير مبنية على **قراءة فعلية للملفات** داخل المستودع: `src/`, `supabase/migrations/`, `mobile/`, `package.json`, وملفات النشر.
- المصطلحات المستخدمة:
  - **CONFIRMED** = مشكلة مؤكدة بالكود أو بكائن قاعدة بيانات.
  - **POTENTIAL RISK** = مخاطرة محتملة مبنية على نمط تنفيذ (ليست ثغرة مؤكدة الاستغلال).
  - **NOT VERIFIED** = لم يمكن التحقق منها من المستودع (تحتاج فحصاً على بيئة الإنتاج/الاستخدام الفعلي).
- **لم يتم اختبار حمل (Load Testing) أو تنفيذ `EXPLAIN ANALYZE` على أي قاعدة بيانات**. كل ما يخص الأداء هو تحليل لنمط الاستعلامات وحجمها، لا قياسات إنتاج فعلية.
- لا يحتوي هذا التقرير على أي أرقام تكاليف مُختلقة؛ حيث تُقارن التكاليف بإطار عوامل (Cost Factors) دون أسعار مزعومة.
- التقرير يفصل بوضوح بين: **قيود إطار العمل (Framework)**، **قرارات معمارية (Architecture)**، **أخطاء تنفيذ (Implementation)**، **مشاكل تصميم قاعدة بيانات (DB Design)**، و**مشاكل بنية تحتية (Infrastructure)**.

---

## 1. الملخص التنفيذي (Executive Summary)

منظومة **BY RASLAN ERP** هي تطبيق ERP متكامل مبني على **Next.js 15 (App Router) + React 19 + TypeScript + Supabase (PostgreSQL + Auth + RLS + RPC)**، ويخدم وحدات تشغيلية مترابطة: نقطة بيع (POS)، مبيعات، مخزون بعلب مسلسلة (Serialized Boxes)، مشتريات، استلام (GRN)، إنتاج، تعبئة، تحويلات بين المواقع، شحن/رحلات، حسابات ومصروفات، مدفوعات موردين، طلبات أونلاين وتطبيق عميل (Expo/React Native)، صلاحيات متقدمة (زمنية وبحد مبلغ)، وسجل تدقيق.

### الحكم العام باختصار

النظام **ليس نظاماً ضعيفاً**؛ بالعكس، هناك **انضباط هندسي واضح** لاحظناه فعلياً:

- جميع عمليات الكتابة الحساسة تمر عبر **Server Actions** تتحقق من الجلسة والصلاحية قبل التنفيذ (`getMe()` + `can()`).
- معظم العمليات المعقدة متعددة الجداول مُنفّذة داخل **دوال PostgreSQL (RPC)** أي أنها **ذرّية (Atomic)** بحكم أنها استدعاء دالة واحدة = معاملة واحدة.
- هناك **طبقة أمان حقيقية** داخل قاعدة البيانات (RLS + سياسة `staff_only` تقييدية + دوال `SECURITY DEFINER` مع `search_path`).
- توجد **إصلاحات أمنية متعمدة** في تجريدات حديثة (0026 hardening و 0027 security_fixes): إصلاح سباق البيع المزدوج، منع تصعيد الصلاحيات عبر `secure_grant()`، حد الخصم في POS، و Rate Limiting لتسجيل الدخول.

في المقابل، هناك **قيود هيكلية جوهرية** تجعل النظام صعب التوسع والصيانة كـ ERP كبير:

1. **لا توجد طبقة خدمة (Service Layer)**: منطق الأعمال موزّع بين TypeScript في Server Actions وPL/pgSQL في قاعدة البيانات وTriggers وViews وRLS — أي أن **قواعد العمل موزّعة في 6 أماكن مختلفة**، وهذا أكبر عائق للصيانة والاختبار.
2. **الارتباط Tight Coupling بـ Supabase**: قاعدة البيانات والصلاحيات ومنطق الأعمال كلها **داخل Supabase**، مما يمنع أي تطبيق آخر (موبايل/تكامل/نظام مراسلات) من مشاركة نفس الخدمات دون إعادة تطبيق المنطق.
3. **عمليات كتابة غير ذرّية (Non-atomic)** في عدد محدود من الـ Actions (6 حالات مؤكدة) — مخاطرة سلامة بيانات حقيقية.
4. **ذاكرة تحميل ثقيلة في التقارير**: صفحة الإحصائيات تجلب حتى **50,000 صف لكل استعلام** من ~16 استعلاماً وتجمّعها في Node.js.
5. **غياب الاختبارات الآلية والمراقبة (Testing & APM)**: لا توجد اختبارات، لا Linting، لا تتبّع أخطاء/مراقبة أداء إنتاجية.
6. **سياسات RLS قراءة واسعة (`using(true)`)** تجعل أي موظف مُصادق يقرأ بيانات كل الوحدات، والحماية الفعلية تعتمد على فحص الصلاحية في الطبقة التطبيقية فقط.

### هل يُوصى بالانتقال إلى Laravel Backend؟

**نعم، بشرط معماري واضح.** Laravel يقدّم بيئة Backend مكتملة (Controllers / Services / Form Requests / Policies / Jobs / Queues / API Resources / Migrations / Testing) **تحل تحديداً** مشكلة توزّع منطق الأعمال وتوفّر التوثيق والاختبار وقابلية التوسع الأفقي. **لكن**:

- Laravel **لا يحل** تلقائياً مشاكل تصميم قاعدة البيانات (الفهارس الناقصة، RLS الواسعة، سباقات التزامن) — يجب إصلاحها كجزء من الترحيل.
- الانتقال **ليس حلاً سحرياً** ولا يعني إعادة كتابة كل شيء دفعة واحدة؛ المطلوب **ترحيل تدريجي (Incremental)**.
- **الاحتفاظ بـ PostgreSQL أفضل من تغييره**؛ لا يوجد دليل يدعم التحول إلى MySQL، بل على العكس النظام يستفيد من مزايا PostgreSQL (Partial Indexes، RLS، JSONB، Window Functions).
- يبقى **Next.js** كواجهة أمامية ممتازة كما هو.

**التوصية التنفيذية المختصرة:** تنفيذ **Phase 1** (تأسيس Laravel + Auth + Authorization مركزي + معايير API + بيئة Staging + Testing) ثم ترحيل **وحدة تجريبية واحدة (Pilot)** — نرشّح **Orders / Delivery** أو **Accounts** — وقياس النتائج قبل القرار النهائي بالترحيل الكامل. (بالتفصيل في الأقسام 18–20.)

---

## 2. نظرة عامة على المشروع (Project Overview)

| البند | القيمة |
|---|---|
| اسم النظام | BY RASLAN ERP (روستو + رسلان ماركت) |
| الواجهة الأمامية | Next.js 15 (App Router), React 19, TypeScript 5.6 |
| الـ Backend الحالي | Next.js Server Actions + Supabase RPC (PL/pgSQL) |
| قاعدة البيانات | PostgreSQL (مستضافة Supabase — Region Frankفورت وفق README) |
| المصادقة | Supabase Auth (`signInWithPassword`) + جلسات Cookie عبر `@supabase/ssr` |
| الصلاحيات | جدول `grants` مخصّص + `RLS` + فحص تطبيقي (`perms.ts`) |
| تطبيق العميل | Expo / React Native (طلب أونلاين + إشعارات) |
| الاستضافة المفترضة | Vercel (ويب) + Supabase (DB/Auth/Storage) |
| مشروع Supabase | `univnbcayoizvtfwfugn` |
| عدد الترحيلات | 26 ملف SQL (0001 → 0027، والرقم 0011 مفقود عمداً) |

المنظومة تعمل كـ **Monolith دارج على Serverless**، حيث تلعب Server Actions دور طبقة الـ Backend، وSupabase يلعب دور قاعدة البيانات + طبقة الصلاحيات + مزوّد المصادقة.

---

## 3. الجرد الكامل للمشروع (Complete Project Inventory)

### 3.1 جدول الجرد

| الفئة | العدد الكلي | تم فحصه | مشاكل موجودة |
|---|---:|---:|---:|
| الصفحات والمسارات (page.tsx) | 41 | 41 | 8 مسارات بلا Pagination (Full-scan) |
| مكوّنات React (ملفات .tsx) | 77 إجمالاً (≈25 مكوّن عميل) | 77 | 7 قوائم كبيرة بلا Virtualization |
| Server Actions (دوال) | ≈55 دالة في 15 ملف + 1 Inline | ≈55 | 6 عمليات كتابة غير ذرّية |
| API Routes (route.ts) | 0 | — | لا يوجد REST API موحّد |
| دوال الـ Backend (منطق) | مدمجة في Actions (لا Service Layer) | — | توزّع منطق الأعمال |
| جداول قاعدة البيانات | 48 | 48 | فهارس FK ناقصة |
| Views | 9 | 9 | منطق مكرّر بين View/دالة |
| دوال/RPC | ≈58 | ≈58 | دوال PL/pgSQL طويلة غير مُختبرة |
| Triggers | 13 | 13 | تغطية Audit غير شاملة |
| سياسات RLS | 30+ سياسة | متعدّدة | سياسات قراءة `using(true)` واسعة |
| الترحيلات (Migrations) | 26 | 26 | منطق DB غير مُختبر |
| التبعيات (Runtime) | 8 | 8 | لا مكتبة Validation/Test |
| الاختبارات | 0 | — | لا اختبارات آلية إطلاقاً |
| Linting | 0 | — | لا ESLint/Prettier |

### 3.2 التبعيات (package.json)

| الحزمة | الإصدار |
|---|---|
| next | ^15.5.0 |
| react / react-dom | ^19.1.0 |
| @supabase/ssr | ^0.7.0 |
| @supabase/supabase-js | ^2.57.0 |
| qrcode.react | ^4.2.0 |
| react-icons | ^5.5.0 |
| typescript (dev) | ^5.6.0 |
| @types/node / @types/react | ^22 / ^19 |

**ملاحظات:** لا توجد مكتبة تحقق من المدخلات (Zod/Yup)، لا مكتبة اختبار، لا مكتبة حالة/استعلام (React Query)، لا مكتبة تسجيل/مراقبة.

### 3.3 الملفات الرئيسية المفحوصة

- التكوين: `package.json`, `next.config.ts`, `tsconfig.json`, `.env.example`, `README.md`, `.github/workflows/*.yml`
- Middleware والأمان: `src/middleware.ts`, `src/lib/supabase/*`, `src/lib/perms.ts`, `src/lib/roles.ts`, `src/lib/rate-limit.ts`, `src/lib/password-policy.ts`, `src/lib/perf.ts`
- الـ Backend: كل ملفات `actions.ts` (15 ملف) + `login-action.ts` + `order/actions.ts`
- الواجهة: 41 `page.tsx` + مكوّنات العميل المرافقة
- قاعدة البيانات: كل ملفات `supabase/migrations/0001 → 0027`
- تطبيق العميل: `mobile/**`

---

## 4. التدقيق الكامل وحدة بوحدة (Full Module-by-Module Audit)

> **النمط العام المكتشف:** كل الصفحات تقريباً هي **Server Components** تقرأ البيانات من Supabase على السيرفر، ثم تُمرّر لمنطق تفاعلي في **Client Components** التي تستدعي **Server Actions**. النمط صحيح وحديث (Idiomatic Next.js). المشاكل أدناه هي في **التفاصيل** لا في النمط.

### 4.1 لوحة القيادة (Dashboard)

**التنفيذ الحالي:** Server Component ينفّذ 5 استعلامات متوازية (`locations`, `sales` لليوم, `boxes` لليوم, `transfers` الواردة, `prod_orders` المفتوحة) ثم يجمّع المبيعات لكل فرع في JS.
**الملفات:** [dashboard/page.tsx](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/app/(app)/dashboard/page.tsx)
**Dependencies:** `locations`, `sales`, `boxes`, `transfers`, `prod_orders`.
**مشاكل مؤكدة:** التجميع يتم في JS بدل SQL `GROUP BY`. لا حدود (`limit`) على `sales`/`locations` — تتحمّل اليوم الحالي فقط لكنها نمط قابل للتدهور.
**مخاطر أداء:** تُظهر تقارير سابقة (مؤجّلة) وجود خطأ في عدم تصفية الفرع في بطاقات المؤشرات — **NOT VERIFIED** في الكود الحالي.
**مخاطر أمنية:** فحص الصلاحية لكل بطاقة عبر `can()` — سليم.
**Laravel:** `DashboardController` + `DashboardService` + استعلام `GROUP BY` واحد. **تعقيد الترحيل:** Low. **الأولوية:** Medium.

### 4.2 المصادقة وتسجيل الدخول (Auth & Login)

**التنفيذ الحالي:** `signInWithPassword` مع تحويل الموبايل إلى إيميل داخلي (`{phone}@staff.byraslan.app`)، Rate Limiting مبنية على قاعدة البيانات (`login_rate_check`)، رسائل خطأ عامة، `updateSession()` في Middleware يجدّد الجلسة ويعيد التوجيه إلى `/login`.
**الملفات:** [login-action.ts](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/app/login/login-action.ts), [middleware.ts](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/middleware.ts), [supabase/middleware.ts](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/lib/supabase/middleware.ts)
**مشاكل مؤكدة:** لا يوجد MFA، لا Account Lockout دائم، Rate Limit **fail-open** (يسمح بالدخول عند تعذّر قاعدة البيانات).
**مخاطر أمنية (POTENTIAL):** `fail-open` يمكن استغلاله نظرياً عند تعطّل DB؛ عدم دعم MFA للمالك/المدير.
**Laravel:** Sanctum + RateLimiter middleware + 2FA اختياري + `attempt()` مع قفل الحساب. **تعقيد الترحيل:** Medium. **الأولوية:** High.

### 4.3 المستخدمون والصلاحيات (Users, Roles & Permissions)

**التنفيذ الحالي:** جدول `grants` يربط `user_id × perm` مع `until` (زمني) و`max_amount` (بحد مبلغ). `secure_grant()` (0027) يمنع تصعيد الصلاحيات (لا تمنح لنفسك، لا تمنح صلاحية لا تملكها، لا تتجاوز سقف مبلغك). `createStaff` يستخدم **Service Role Admin Client** لإنشاء الحساب.
**الملفات:** [users/actions.ts](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/app/(app)/users/actions.ts), [users/staff.ts](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/app/(app)/users/staff.ts), [roles.ts](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/lib/roles.ts), [perms.ts](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/lib/perms.ts)
**مشاكل مؤكدة:** `createStaff()` ينفّذ **3 عمليات متتالية** (إنشاء Auth user → تحديث profile → إدراج grants) **بدون معاملة** → احتمال حالة جزئية. `setStaffActive()` عمليتان بدون ذرّية.
**مخاطر أمنية:** إعدادات `active` على مستوى Auth + profile قد تتعارض مؤقتاً عند فشل إحدى الخطوتين.
**Laravel:** `UserController` + `UserService` + Transaction + `Permission` package (spatie) أو Gate مخصّص + Form Request. **تعقيد الترحيل:** Medium. **الأولوية:** High.

### 4.4 نقطة البيع (POS)

**التنفيذ الحالي:** `pos_open_shift` / `pos_lookup` / `pos_sale` / `pos_close_shift` كدوال RPC ذرّية. `pos_sale` (0026) يضيف `SELECT ... FOR UPDATE` على صف العلبة لمنع البيع المزدوج، و(0027) يفرض حد الخصم `perm_limit('pos.discount')` ويرفض الخصم السالب.
**الملفات:** [pos/actions.ts](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/app/(app)/pos/actions.ts), migration 0015/0026/0027
**مشاكل مؤكدة:** للبنود المُباعة بالوزن (غير العلب) **لا يوجد فحص مخزون ولا قفل صف** → احتمال البيع بأكثر من الرصيد (Oversell) — **POTENTIAL RISK** (لكن بنية النظام تعتمد غالباً على العلب المسلسلة لكل بيع فعلي).
**Laravel:** `PosController` + `SaleService` + DB Transaction + `lockForUpdate()` + `FormRequest` + Event `SaleCompleted`. **تعقيد الترحيل:** High (منطق حرج). **الأولوية:** High.

### 4.5 المبيعات وورديات الكاشير (Sales & Shifts)

**التنفيذ الحالي:** صفحة تقارير يومية تقرأ `sales` + `shifts` + `locations` + `profiles` (4 استعلامات)، وتجميع بالـ JS.
**الملفات:** [sales/page.tsx](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/app/(app)/sales/page.tsx)
**مشاكل:** فهرس ناقص على `sales.shift_id` (يُستخدم في `pos_close_shift`) و`sales.cashier`.
**Laravel:** `ShiftService` + تقرير مُجمّع في SQL. **تعقيد الترحيل:** Medium. **الأولوية:** Medium.

### 4.6 المخزون (Inventory) والعلب المسلسلة

**التنفيذ الحالي:** المخزون كـ "دفتر حركات" (`stock_moves`) + علب مسلسلة (`boxes` تسلسل يبدأ من 1201) + Views (`stock_balance`, `stock_by_location`, `box_history`). `transfer_stock`, `pack_box`, `dispose_boxes`, `resolve_missing` كدوال RPC.
**الملفات:** migrations 0003/0010/0012, [stock/page.tsx](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/app/(app)/stock/page.tsx), [boxes/actions.ts](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/app/(app)/boxes/actions.ts)
**مشاكل مؤكدة:**
- `transfer_stock()` **لا يتحقق من كفاية الرصيد** في المصدر → مخزون سالب ممكن (CONFIRMED).
- فهرس ناقص على `boxes.item_id` — عمود ساخن يُستخدم في Views والدوال.
**Laravel:** `InventoryService` + `StockMove` model + `lockForUpdate()` + Transaction + Eloquent relationships. **تعقيد الترحيل:** High. **الأولوية:** High.

### 4.7 الأصناف والعائلات والأسعار (Items, Families, Prices)

**التنفيذ الحالي:** `addItem` + `addFamily` + `updateItem` في `items/actions.ts`; `savePrice` upsert مباشر؛ سجل أسعار عبر Trigger `log_price`.
**الملفات:** [items/actions.ts](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/app/(app)/items/actions.ts), [prices/actions.ts](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/app/(app)/prices/actions.ts), [prices/page.tsx](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/app/(app)/prices/page.tsx)
**مشاكل مؤكدة:** `addItem()` عمليتان متتاليتان (items ثم item_barcodes) **بدون معاملة** → احتمال صنف بلا باركود عند الفشل. شبكة الأسعار بلا Virtualization. `.limit(300)` على الأصناف.
**Laravel:** `ItemService` + `PriceService` + Transaction + Form Request + Observer للأسعار. **تعقيد الترحيل:** Medium. **الأولوية:** Medium.

### 4.8 المواقع (Locations) والفروع (Branches)

**التنفيذ الحالي:** إضافة/تبديل حالة المواقع؛ صفحة تفاصيل فرع تعرض البلاطات.
**مشاكل مؤكدة:** `toggleLocation()` تنفّذ قراءة ثم تحديث **بدون معاملة** (سباق محتمل). **POTENTIAL RISK**.
**Laravel:** `LocationService` مع تحديث ذرّي. **تعقيد الترحيل:** Low. **الأولوية:** Low.

### 4.9 المشتريات والموردون والمواصفات (Purchasing, Suppliers, Specs)

**التنفيذ الحالي:** `createPo` / `cancelPo` / `saveSpec` / `approveSpec` / `saveItemSupplier` / `addAltBrand` / `receivePo` (RPC ذرّي كبير) / `requestOverride` / `decideOverride`.
**الملفات:** [purchasing/actions.ts](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/app/(app)/purchasing/actions.ts), migration 0006/0007/0018
**مشاكل مؤكدة:** `createPo()` عمليتان (PO header ثم po_lines) **بدون معاملة** → أمر شراء بلا بنود محتمل. `addAltBrand()` عمليتان (insert ثم update) بدون معاملة.
**مخاطر أداء:** `receive_po()` دالة PL/pgSQL طويلة جداً (تُنشئ receipts + lines + lots + stock_moves + checks + docs + تُحدّث po_lines + purchase_orders + override_requests) — صعبة الاختبار والصيانة.
**Laravel:** `PurchaseOrderService` + `ReceivingService` (Transaction) + `GoodsReceiptService` + Events/Jobs. **تعقيد الترحيل:** High. **الأولوية:** High.

### 4.10 الإنتاج والتعبئة (Production & Packing)

**التنفيذ الحالي:** `prod_create` / `prod_start` / `prod_finish` / `prod_pack_finish` / `set_route` / `pack_box` كدوال RPC. `prod_start`/`prod_finish` يستخدمان `FOR UPDATE`.
**الملفات:** [production/actions.ts](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/app/(app)/production/actions.ts), [pack/actions.ts](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/app/(app)/pack/actions.ts), migration 0016/0017
**مشاكل مؤكدة:** `pack_box()` يستخدم نافذة زمنية (`double_read_sec`) لمنع القراءة المزدوجة — أي **منع الازدواج على مستوى التطبيق/الزمن** لا على مستوى قفل صف؛ إذا قرأت محطتان الملصق نفسه في النافذة نفسها قد يُنشأ صندوقان (POTENTIAL RISK).
**Laravel:** `ProductionService` + `PackingService` + حجز فريد + Jobs. **تعقيد الترحيل:** High. **الأولوية:** Medium.

### 4.11 التحويلات بين المواقع (Transfers)

**التنفيذ الحالي:** `transfer_boxes` / `receive_transfer` (الأخير يستخدم `FOR UPDATE`).
**مشاكل مؤكدة:** `transfer_stock` لا يتحقق من الرصيد (مذكور أعلاه). فهارس ناقصة على `transfers.from_loc/to_loc`.
**Laravel:** `TransferService`. **تعقيد الترحيل:** Medium. **الأولوية:** Medium.

### 4.12 الرحلات والشحن (Trips & Delivery)

**التنفيذ الحالي:** `createTrip` / `crateOpen` / `loadBox` / `unloadBox` / `tripDepart`. `trip_depart` يستخدم `FOR UPDATE`.
**مشاكل مؤكدة:** `load_box()` و`unload_box()` يفحصان حالة العلبة (`status='stock'`, `location='factory'`) **بدون قفل صف** → احتمال ازدواج التحميل بين رحلتين (POTENTIAL RISK). فهرس ناقص على `trip_boxes.box_sn`.
**مخاطر أداء:** `Loading.tsx` ينفّذ استدعاءً لكل عملية مسح + `tripState` كامل بعد كل عملية (تكرار شبكي).
**Laravel:** `TripService` + `Job` للتحميل الجماعي + قواعد تحقق. **تعقيد الترحيل:** Medium. **الأولوية:** Medium.

### 4.13 الحسابات والمصروفات ومدفوعات الموردين (Accounts & Finance)

**التنفيذ الحالي:** `add_expense` / `decide_expense` (FOR UPDATE) / `pay_supplier` (RPC). Views: `supplier_ledger`, `supplier_balances`, `daily_summary`.
**الملفات:** [accounts/actions.ts](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/app/(app)/accounts/actions.ts), migration 0019
**مشاكل مؤكدة:** `addCategory()` إدراج مباشر بلا معالجة أخطاء. لا **قيد محاسبي مزدوج (Double-entry)** صريح — الأرصدة تُحسب من Views. `pay_supplier` لا يملك **مفتاح Idempotency** → إعادة المحاولة قد تسجّل دفعة مكرّرة (POTENTIAL RISK). فهارس ناقصة على `expenses.shift_id`, `expenses.category_id`, `supplier_payments.supplier_id`.
**Laravel:** `ExpenseService` + `SupplierPaymentService` + Transaction + `LedgerService` + Idempotency keys + Jobs للتقارير المالية. **تعقيد الترحيل:** High. **الأولوية:** High.

### 4.14 الطلبات الأونلاين (Online Orders) وتطبيق العميل

**التنفيذ الحالي:** `online_orders` + `online_order_lines` + `online_order_boxes`. دوال عامة (anon): `public_menu`, `public_branches`, `place_order`, `track_order`. دوال تطبيق: `app_*` (SECURITY DEFINER). Rate Limiting للطلبات عبر Trigger `rate_limit_orders_trg`. إشعارات Push عبر Trigger `notify_order_status` يستدعي `net.http_post` (pg_net).
**الملفات:** [orders/actions.ts](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/app/(app)/orders/actions.ts), [order/actions.ts](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/app/order/actions.ts), migration 0020/0022/0025/0026, `mobile/**`
**مشاكل مؤكدة:**
- **`app.test_mode` = 'true' افتراضياً في الترحيل 0025** (سطر 3) → يسمح بتسجيل دخول تجريبي بالهاتف. **يجب تعطيله قبل الإطلاق للإنتاج** — POTENTIAL RISK أمني.
- Polling كل 15 ثانية على لوحة الطلبات و20 ثانية على صفحة التتبع (`Refresh.tsx`) → إعادة جلب كامل لبيانات السيرفر.
**Laravel:** `OrderService` (State machine lifecycle) + `Job` للإشعارات + `Broadcasting` بدل Polling + Rate Limiter middleware. **تعقيد الترحيل:** Medium. **الأولوية:** High.

### 4.15 الإحصائيات والتقارير (Statistics & Reports)

**التنفيذ الحالي:** Server Component يبني حتى **16 استعلاماً متوازياً** عبر Helper `readAll` الذي يُرقّم الصفحات بـ 1000 صف/صفحة وحتى 50 صفحة = **50,000 صف لكل استعلام**، ثم يجمّع كل شيء في JS ويبني رسومات SVG.
**المفتاح:** [statistics/page.tsx](file:///d:/Bay%20Raslan/Byraslan_app/Byraslan/src/app/(app)/statistics/page.tsx)
**مشاكل مؤكدة:** سحب عشرات الآلاف من الصفوف إلى Node.js وتجميعها في الذاكرة = استهلاك ذاكرة عالٍ واحتمال تجاوز Timeout على Serverless مع نمو البيانات. جدول `supplier_ledger` أيضاً بلا حد.
**Laravel:** `ReportService` + استعلامات `GROUP BY` في SQL + **Jobs + Queues** للتقارير الثقيلة (توليدها في الخلفية) + Cache/Redis للتقارير المتكرّرة. **تعقيد الترحيل:** High. **الأولوية:** Critical (عند نمو البيانات).

### 4.16 الإعدادات والتجاوزات وسجل التدقيق (Settings, Overrides, Audit)

**التنفيذ الحالي:** `settings` (key/value JSONB)، `override_requests` (موافقة تجاوزات الجودة/الاستلام)، `audit_log` عبر Triggers على بعض الجداول فقط.
**مشاكل مؤكدة:** تغطية Audit **غير شاملة** (لا تدقيق على `profiles`, `sales`, `boxes`, `stock_moves`, `online_orders`, `customers`, `prices` كتدقيق عام — الأسعار لها `price_log` فقط). استخراج `row_id` في دالة `audit()` يعتمد على وجود عمود `id` أو `key`، لذا جداول مثل `boxes` (PK=sn) و`lots` (PK=code) تُسجّل `row_id = null`.
**Laravel:** `AuditObserver` + مكتبة Activity Log موحّدة + `SettingsService`. **تعقيد الترحيل:** Medium. **الأولوية:** Medium.

---

## 5. تدقيق معمارية الـ Backend (Backend Architecture Audit)

### A. الارتباط بين الواجهة والـ Backend (Frontend/Backend Coupling)

- **الارتباط بـ Next.js: قوي جداً (CONFIRMED).** منطق الأعمال الحقيقي يعيش في:
  - **TypeScript داخل Server Actions** (مثال: `createPo`, `addItem`, `addAltBrand`)، و
  - **PL/pgSQL داخل Supabase** (مثال: `pos_sale`, `receive_po`).
- لا يمكن للـ Backend أن يعمل **مستقلاً** عن الواجهة: لا يوجد API مستقل؛ الـ Server Actions مكّيّفة لـ React Server Actions protocol وليست REST/GraphQL.
- **تطبيق الموبايل** يستهلك Supabase **مباشرةً** عبر دوال `app_*` وليس عبر واجهة موحّدة → المنطق مُطبّق مرّتين (مرة لـ Web في TS/RLS، ومرة للـ App في PL/pgSQL).
- لا يمكن لتطبيق ثالث أن يستهلك نفس الخدمات دون إعادة تطبيق منطق `app_*`.

### B. غياب طبقة الخدمة (Missing Service Layer) — CONFIRMED

- لا توجد طبقة Service/Repository. كل Server Action يقوم بنفسه بـ: التحقق + فحص الصلاحية + القراءة/الكتابة + معالجة الخطأ.
- **النتيجة:** تكرار واضح (Result pattern, FormData parsing, dbMsg) في ≈30 دالة، وقواعد عمل حرجة معزولة داخل دوال DB طويلة بلا اختبارات.

### C. توزّع منطق الأعمال (Distributed Business Logic) — CONFIRMED

منطق الأعمال موزّع على 6 أماكن:
`TypeScript (Actions)` + `Client Components` + `PostgreSQL Functions/RPC` + `Triggers` + `Views` + `RLS Policies`.
**الأثر:** تتبّع أي عملية تجارية يتطلب فحص عدّة لغات/tقنيات؛ التصحيح معقّد؛ الاختبار شبه مستحيل الآن.

**دليل تكرار حقيقي:** حساب المخزون المتاح مُكرّر بين `public_menu()` و`app_menu()` (متطابقان تقريباً إلا في عمود الماركة)، وحساب السعر مُكرّر في `pos_price()` + `pos_lookup()` + `place_order()` + `public_menu()` + `app_menu()`.

### D. التبعية والاقتران (Dependency & Coupling)

- اقتران قوي بـ **Supabase SDK** في كل مكان، وقيم مضمّنة صلبة (`'factory'`, `'main'`, `'donate'`, `'Africa/Cairo'`).
- لا يوجد تجريد لمزوّد المصادقة/التخزين → تغيير المزوّد يتطلب تعديلات واسعة.
- لا توجد دوال مساعدة مشتركة موحّدة للتحقق من المدخلات (`pluOf/intOf/tagsOf` محلية داخل `items/actions.ts`).

### E. جاهزية المعمارية للمؤسسات (Enterprise Readiness)

| المتطلب | الحالة |
|---|---|
| Modular Architecture | جزئية (تقسيم بالمجلدات فقط، لا حدود Domain واضحة) |
| Separation of Concerns | ضعيفة (لا Service Layer) |
| Centralized Business Rules | غائبة (منطق موزّع) |
| Reusable Services | غائبة |
| API Versioning | غائب (لا API) |
| Consistent Error Responses | جزئية (`Result<>` pattern غير موحّد تماماً) |
| Centralized Logging | ضعيفة (console فقط + `perf.ts`) |
| Automated Tests | **غائبة تماماً** |
| API Documentation | غائبة |

**كيف يحل Laravel ذلك:** Controllers رقيقة + Services لمنطق الأعمال + Form Requests للتحقق + Policies/Gates للتفويض + Middleware متقاطع + Events/Listeners للآثار الجانبية + Jobs/Queues للعمليات غير المتزامنة + API Resources لعقد استجابة موحّد + Migrations لإدارة المخطط + Pest/PHPUnit للاختبار. **لا نقترح أنماطاً غير ضرورية** (مثل CQRS/DDD كامل) — فقط ما تحتاجه المنظومة فعلاً.

---

## 6. تدقيق معمارية قاعدة البيانات (Database Architecture Audit)

### A. البنية

- **48 جدولاً**، **9 Views**، **≈58 دالة/RPC**، **13 Trigger**، **30+ سياسة RLS**.
- أنواع رئيسية: الهويات (`profiles`,`grants`,`permissions`)، الكتالوج (`items`,`families`,`prices`,`item_barcodes`)، المخزون (`boxes`,`stock_moves`)، التحويلات/الشحن (`transfers`,`trips`,`crates`)، البيع (`shifts`,`sales`,`sale_lines`)، الإنتاج (`prod_orders`,`prod_steps`,`item_routes`)، المشتريات (`purchase_orders`,`po_lines`,`receipts`,`receipt_lines`,`lots`)، المالية (`expenses`,`supplier_payments`,`expense_categories`)، الأونلاين (`customers`,`online_orders`,`online_order_lines`,`online_order_boxes`,`customer_addresses`,`push_tokens`)، الحماية (`rate_limits`).
- قيود CHECK جيدة على الحالات (`status`) والكميات (`qty > 0`) والمبالغ (`amount > 0`).
- صعوبة مؤكدة: ترحيل 0026 يحاول تحويل 25+ عموداً مالي إلى `numeric(12,2)` لكن **العديد سيفشل بسبب تبعية الـ Views** (مُوثّق في تعليق الملف) → أي أن دقة العملة لم تُطبّق بالكامل بعد.

### B. الفهرسة والأداء — مشاكل مؤكدة (CONFIRMED)

**فهارس مفقودة على أعمدة ساخنة (FK/Filters):**

| الجدول.العمود | الاستخدام | خطورة |
|---|---|---|
| `boxes.item_id` | Views المخزون، `public_menu`/`app_menu` | High |
| `sales.shift_id` | `pos_close_shift` | High |
| `expenses.shift_id` | `pos_close_shift` | High |
| `online_orders.customer_id` | `app_my_orders`, Trigger Rate-Limit | High |
| `trip_boxes.box_sn` | `crate_busy` | Medium |
| `push_tokens.customer_id` | `notify_order_status` | Medium |
| `customer_addresses.customer_id` | `app_me`, `app_save_address` | Medium |
| `lots.item_id` / `receipts.po_id` / `po_lines.item_id` | تقارير المشتريات | Medium |
| `supplier_payments.supplier_id` / `expenses.category_id` | التقارير المالية | Medium |

**مشاكل استعلام مؤكدة:**
- `SELECT *` مُتكرّر (نمط `.select()` بلا تحديد أعمدة في غالبية الصفحات) → تحميل زائد.
- بحث `ILIKE` غير مُفهرس على الأسماء (بحث الأصناف في العميل).
- تجميعات على جداول كبيرة (`sales`, `stock_moves`) تُنفّذ في JS/Node لا في SQL.

### C. قابلية التوسع (Scalability)

- النظام **مُهيّأ منطقياً** (دفتر حركات، Views مجمّعة، فهارس جزئية)، لكن:
  - غياب فهارس على أعمدة التجميع يهدّد أداء التقارير مع ملايين السجلات.
  - صفحة الإحصائيات ستكون **أول نقطة انهيار** (سحب 50k صف/استعلام).
- **لا يمكن الجزم بسعة قصوى** — يجب إجراء **Benchmark** على أحجام بيانات واقعية (ملايين `stock_moves`/`sales`) وقياس زمن استعلامات التقارير وعمليات POS المتزامنة. (NOT VERIFIED)

### D. المعاملات وسلامة البيانات (Transactions & Integrity)

**إيجابي (CONFIRMED):** كل عمليات الـ RPC متعددة الجداول ذرّية بحكم أنها استدعاء دالة واحد (معاملة واحدة): `receive_po`, `transfer_boxes`, `receive_transfer`, `trip_depart`, `pos_sale`, `prod_*`, `order_*`, `place_order`, `decide_*`.

**سلبي (CONFIRMED):** عمليات TypeScript متعددة الخطوات **بلا معاملة** (خطر حالة جزئية):
1. `items/actions.ts → addItem` (items + item_barcodes)
2. `purchasing/actions.ts → createPo` (purchase_orders + po_lines)
3. `purchasing/actions.ts → addAltBrand` (item_alt_brands + item_specs)
4. `users/staff.ts → createStaff` (auth + profiles + grants)
5. `users/staff.ts → setStaffActive` (auth + profiles)
6. `locations/actions.ts → toggleLocation` (read + write — سباق)

**التزامن (Concurrency) — POTENTIAL RISK:**
- دوال بلا `FOR UPDATE`: `load_box`, `unload_box`, `dispose_boxes`, `transfer_stock`.
- `pack_box` يعتمد على نافذة زمنية لا قفل صف.

**Idempotency:** لا يوجد مفتاح Idempotency لأي عملية (بيع/استلام/دفعة) → إعادة المحاولة الشبكية قد تُنشئ عمليات مالية/مخزنية مكرّرة (POTENTIAL RISK). بعض الحمايات موجودة عبر قيود UNIQUE (مثل `one_open_shift`, `oob_active`, `customers.phone`).

**سجل التدقيق:** Trigger-based لكن **غير شامل** (تفاصيل في 4.16).

### E. الدوال و RPCs

- كل الدوال `SECURITY DEFINER` تضبط `search_path`; الأحدث (`secure_grant`, `login_rate_*`) يضيف `pg_temp` (ممارسة أفضل).
- معظم الكائنات **موجودة في المستودع ومُصدّرة بالترحيلات** (جيد للـ Version Control).
- **لكن:** لا توجد اختبارات لأي دالة؛ بعضها طويل جداً (خاصة `receive_po`)؛ المنطق يداخل التحقق والتفويض والكتابة.
- **NOT VERIFIED:** هل توجد دوال/كائنات في الإنتاج غير موجودة في المستودع (يحتاج مطابقة فعليّة مع DB الإنتاج).

### F. نمو البيانات والتكلفة

عوامل التكلفة التي **يجب** قياسها فعلياً بدل افتراضها: حجم جدول `stock_moves` و`audit_log` و`sales`، حجم الفهارس، النسخ الاحتياطي، حدود الاتصالات (Connection Limits) عبر PgBouncer، حجم النقل الشبكي (Network Egress)، وسعر خطة Supabase عند تجاوز الحدود. **لا نُقدّم أسعاراً مُختلقة**؛ نجمع فواتير فعلية/مقاييس استخدام للتحليل.

### G. معمارية قاعدة البيانات في Laravel

- **Migrations** منظّمة قابلة للتراجع، **Eloquent** بعلاقات واضحة، **Transactions** و**lockForUpdate()** في الطبقة التطبيقية، **Validation** عبر Form Requests، **Seeders** للبيانات المرجعية، **Testing** عبر قاعدة بيانات اختبار.
- **مقارنة PostgreSQL vs MySQL:** لا يوجد دليل يبرّر تغيير المحرّك. النظام يعتمد فعلياً على **RLS + Views + Partial Indexes + JSONB + PL/pgSQL** — أي مزايا PostgreSQL. **التوصية: الاحتفاظ بـ PostgreSQL.**

---

## 7. أداء قاعدة البيانات وقابلية التوسع (DB Performance & Scalability)

| المنطقة | النمط الحالي | المخاطرة | ما يلزم قياسه |
|---|---|---|---|
| `stock_moves` (دفتر الحركات) | ينمو خطياً مع كل عملية | تجميع `stock_balance` يصبح مكلفاً | عدد الصفوف + زمن الـ View |
| `boxes` | View + دوال تُفلتر بـ `item_id` بلا فهرس | Full scan | فهرس `boxes.item_id` |
| `sales`/`sale_lines` | تقارير يومية/شهرية | سكان جدول كبير | فهارس `at`, `shift_id`, `cashier` |
| `statistics` | حتى 16 استعلام × 50k صف | استهلاك ذاكرة/Timeout | زمن التنفيذ + الذاكرة |
| `online_orders` | Polling كل 15/20 ثانية | إعادة جلب متكرّرة | معدل الطلبات المتزامنة |
| `audit_log` | 7 جداول فقط | نمو غير محدود | سياسة أرشفة/احتفاظ |

**الخلاصة:** المشاكل الأكيدة هي **الفهارس الناقصة** و**التجميع في التطبيق** و**Polling المتكرّر**. أمّا "كم يتحمّل النظام" فهو **NOT VERIFIED** ويتطلب اختبار حمل حقيقي.

---

## 8. تدقيق الأمان (Security Audit)

### A. المصادقة

- `signInWithPassword` + جلسة Cookie (`@supabase/ssr`); تجديد في Middleware؛ تسجيل خروج فعّال.
- سياسة كلمة مرور: ≥8 أحرف + حرف كبير + صغير + رقم (`password-policy.ts`) — تُطبّق في الواجهة والسيرفر.
- Rate Limiting لتسجيل الدخول: **مبني على قاعدة البيانات** (10 محاولات/15 دقيقة) — جيد ويعمل على أي عدد Instances.
- **POTENTIAL RISK:** `fail-open` عند تعطّل DB؛ لا MFA؛ لا قفل حساب دائم.

### B. التفويض

- موديل صلاحيات متقدّم: `grant(user, perm, until, max_amount)` بدعم **زمني** و**حد مبلغ** + `is_owner` يتجاوز الكل + فحص في السيرفر لكل Action.
- `secure_grant()` يمنع تصعيد الصلاحيات — **إصلاح أمني ممتاز (0027)**.
- **CONFIRMED — أهم ملاحظة:** سياسات RLS للقراءة واسعة (`using(true)`) على غالبية الجداول + سياسة `staff_only` تقييدية. النتيجة: **أي موظف مُصادق يمكنه قراءة بيانات كل الوحدات** (موردين، مصروفات، تدقيق، أوامر شراء، إلخ) عبر `anon key` مباشرةً، وليس فقط ما تسمح به صلاحياته. الحماية الفعلية للـ *كتابة* قوية، لكن **قراءة البيانات العرضية (Horizontal read)** مكشوفة لـ RLS. **هذه فجوة تصميم مؤكدة.**

### C. الثغرات الشائعة (OWASP Top 10 Mapping)

| البند | الحالة | الدليل |
|---|---|---|
| Broken Access Control / BOLA | POTENTIAL RISK | RLS قراءة واسعة `using(true)` على جداول حساسة |
| Privilege Escalation | معالَج | `secure_grant()` migration 0027 |
| SQL Injection | غير مرجّح | الاستخدام عبر Supabase SDK/RPC مع بارامترات |
| XSS | منخفض | لا `dangerouslySetInnerHTML` ملحوظ؛ React يهرّب تلقائياً |
| CSRF | محمي افتراضياً | Server Actions + تحقق Origin (لا يوجد Token صريح — مقبول) |
| Secrets Exposure | سليم | Service Role لا يظهر في الكود، فقط Env؛ الـ anon key عام بالتصميم |
| Weak Password Policy | مقبول | ≥8 + تعقيد؛ ينقص منع الكلمات الشائعة |
| Rate Limit | جزئي | DB-backed للدخول؛ **in-memory** لطلبات الأونلاين (قابل للتجاوز على Vercel متعدد Instances) — CONFIRMED |
| Improper Error Handling | مقبول | رسائل مُنقّاة عبر `dbMsg` وتعميم أخطاء الدخول |
| Misconfigured CORS / Headers | سليم نسبياً | رؤوس أمنية في Middleware (nosniff, DENY frame, HSTS…) |
| Test-mode Exposure | POTENTIAL RISK | `app.test_mode='true'` افتراضياً (0025) — يجب تعطيله قبل الإنتاج |

### D. أمان Supabase

- الـ **anon key** عام بالتصميم (موجود في `.env.example` و`mobile/app.json`) — التقييم يعتمد على قوّة RLS.
- **Service Role Key**: لا يظهر في المستودع؛ يُستخدم فقط في `users/staff.ts` لعمليات Auth Admin. سليم.
- دوال `SECURITY DEFINER` مضبوطة `search_path`. جداول مثل `rate_limits` بلا RLS policies = Deny-all (مقصود، وتُستخدم عبر دوال SECURITY DEFINER).
- Storage bucket `docs` له سياسات + `docs_staff_only`.

### E. خريطة حماية Laravel

لكل مشكلة أعلاه، الحماية المقابلة في Laravel:
- المصادقة → **Sanctum** + RateLimiter + 2FA اختياري.
- التفويض → **Policies + Gates** + Middleware `can:`.
- RLS للقراءة الواسعة → **Policy على مستوى Model** + **Global Scopes على الفرع** (بديل مركزي لتفادي الاعتماد على فحص مطبّق متناثر).
- التحقق → **Form Requests**.
- CSRF → Middleware (افتراضي في الويب).
- الأسرار → `config/` + `.env` غير مُصدَّر.
- التدقيق → **Observers + Activity Log**.
- **تحذير:** Laravel **لا يضمن 100% أمان**؛ يجب كتابة السياسات والأقفال و Idempotency فعلياً.

---

## 9. تدقيق المصادقة والصلاحيات (Auth & Permissions Audit)

| البند | الحالة الحالية | التقييم |
|---|---|---|
| Role-Based | قوالب أدوار في `roles.ts` (9 قوالب) | جيد |
| Permission-Based | `grants` بصلاحيات فردية | جيد |
| Time-limited perms | `grants.until` يُفلتر في `getMe` | جيد |
| Amount-limited perms | `grants.max_amount` عبر `secure_grant`/`perm_limit` | جيد |
| Branch-level perms | `profiles.home_loc` يُستخدم في دوال | جزئي — لا عزل قراءة مركزي |
| Owner bypass | `is_owner` | جيد |
| Server-side checks | كل Server Actions | ممتاز |
| Client-side checks | إخفاء عناصر UI فقط | مقبول (لا يعتمد عليها للأمان) |
| RLS coverage | موجودة لكن قراءة واسعة | **يحتاج تضييقاً** |

**هل يمكن تجاوز الواجهة لاستدعاء عملية حساسة؟** الكتابة: لا (فحص Action + RLS + RPC). القراءة: **نعم جزئياً** — بمفتاح anon وجلسة موظف يمكن قراءة جداول حساسة مباشرةً (بسبب RLS `using(true)`).

---

## 10. تدقيق العمليات التجارية المعقّدة (Business Operations Audit)

| العملية | ذرّية؟ | آمنة تزامنياً؟ | Idempotent؟ | قابلة للتدقيق؟ |
|---|---|---|---|---|
| إنشاء بيع POS | ✅ (داخل `pos_sale`) | ✅ بعد إصلاح 0026 (`FOR UPDATE`) | ❌ | جزئي |
| تحديث المخزون | ✅ (دفتر حركات) | ⚠️ `transfer_stock` بلا فحص رصيد | ❌ | ❌ (لا Audit) |
| استلام مشتريات | ✅ (`receive_po`) | ✅ (`FOR UPDATE`) | ❌ | ✅ (Trigger) |
| تحويل مخزون | ✅ | ⚠️ `transfer_boxes` بلا قفل صناديق | ❌ | ❌ |
| إغلاق وردية | ✅ (`pos_close_shift`) | ⚠️ يقرأ sales/expenses بلا قفل | ❌ | ❌ |
| إنشاء قيد مالي (مصروف) | ✅ (`add_expense`) | ✅ (`decide_expense` FOR UPDATE) | ❌ | ✅ (Trigger) |
| دفعة مورد | ✅ (`pay_supplier`) | ✅ | ❌ | ✅ (Trigger) |
| أمر إنتاج | ✅ | ✅ (`prod_*` FOR UPDATE) | ❌ | ❌ |
| دورة حياة الطلب | ✅ | ✅ (`order_*` FOR UPDATE) | ❌ | ❌ (تواريخ فقط) |

**الخلاصة:** الذرّية على مستوى RPC جيدة جداً. الفجوات المؤكدة: **Idempotency غائب** في العمليات المالية/المخزنية، و**أقفال ناقصة** في تحميل/تفريغ/تحويل العلب، و**تدقيق غير شامل**.

**Laravel:** `Service` + `DB::transaction()` + `lockForUpdate()` + **Events** + **Jobs** للآثار الجانبية (إشعارات، توليد مستندات) + Idempotency keys على الطلبات المالية.

---

## 11. تدقيق الأداء (Performance Audit)

**نقاط الاختناق المؤكدة:**
1. **صفحة الإحصائيات:** 16 استعلاماً × حتى 50k صف → ذاكرة Node.js عالية + احتمال Timeout.
2. **Polling:** 15s/20s `router.refresh()` يعيد جلب بيانات Server Components كاملة.
3. **`SELECT *`/بلا `limit`** في مسارات stock/prices/supplier ledger.
4. **تجميع/حسابات في JS** (dashboard, sales, statistics, supplier balance) بدل SQL.
5. **نقص الفهارس** على أعمدة التقارير.
6. **Harness تحميل ثقيل** لكل عملية مسح في Tracks (call + refresh كامل).

**سيناريوهات يجب اختبارها (لا نفترض قيمتها):**
- 10 / 50 / 100 مستخدم متزامن على POS.
- عدة فروع تعدّل المخزون في اللحظة نفسها.
- عدة مستخدمين يولّدون تقارير في نفس الوقت.
- تعديلات مالية متزامنة على نفس المورد/الوردية.

**قياسات سابقة (من مستندات المشروع — غير إنتاجية):** Cold start ≈ 1528ms، استعلامات Warm ≈ 132–155ms، TTFB صفحة الدخول ≈ 243–386ms. **هذه قياسات بيئة تطوير/بيانات فارغة — NOT VERIFIED للإنتاج.**

**Laravel Performance:** Redis Cache، Query Optimization، Indexing (نفس فهارس PostgreSQL)، Queue Workers + Horizon، Pagination، `preventLazyLoading()`، Background Reports، Connection Pooling، Horizontal Scaling. **ملاحظة:** Redis **لا يجعل النظام سريعاً تلقائياً**؛ هو أداة عند وجود عبء قابل للتخزين المؤقت.

---

## 12. تدقيق البنية التحتية والنشر (Infrastructure & Deployment Audit)

| البند | الحالة |
|---|---|
| الاستضافة | Vercel (مُستنتج؛ لا `vercel.json` صريح) |
| DB/Auth/Storage | Supabase (Region Frankفورت) |
| CI/CD | 4 ملفات GitHub Actions: `web.yml` (typecheck + build)، `mobile.yml` (typecheck + expo-doctor + EAS اختياري)، `android-apk.yml`، `publish-apk.yml` |
| خطوة الاختبار في CI | **غائبة** (لا تشغيل اختبارات) |
| Staging | **غير موجود** (CONFIRMED) |
| المراقبة/APM | **غائبة** — تسجيل `console` فقط عبر `perf.ts` |
| تتبّع الأخطاء | غير موجود (لا Sentry) |
| النسخ الاحتياطي/الاستعادة | يعتمد على مزوّد Supabase — لم يُتحقق من الإعداد (NOT VERIFIED) |
| إدارة الأسرار | Env على Vercel + Service Role سيرفر فقط (جيد) |
| Connection Pooling | غير مُعدّ ظاهرياً (نقطة يجب التحقق منها مع Serverless) |

**مخاطر الفصل بين الخدمات:** زمن انتقال (Latency) بين Vercel و Supabase عبر المناطق + حد الاتصالات على Serverless + حدود تنفيذ الدوال (Timeouts) تتعارض مع التقارير الثقيلة.

**نموذج مقارنة تكلفة (إطار عوامل، بلا أسعار مفترضة):**
- الحالي: تكلفة ثابتة لخطة Supabase + تكلفة Vercel + تكلفة نمو البيانات (Storage/Egress/Connections).
- Laravel: VPS/Cloud (Nginx + PHP-FPM + PostgreSQL + Redis + Queue Workers + Scheduler + Object Storage + Monitoring + Backups) → تكلفة شبه ثابتة قابلة للتوقّع، لكن **تتطلب عبء تشغيلي (Ops) أعلى**. **لا نفترض أن الاستضافة الذاتية أرخص دائماً.**

---

## 13. تحليل تكلفة التشغيل (Operating Cost Analysis)

**عوامل التكلفة الواجب جمعها فعلياً (بدل الافتراض):**
1. حجم قاعدة البيانات الفعلي + معدل النمو الشهري.
2. حجم `stock_moves` + `audit_log` + `sales` (القابلة للنمو اللانهائي).
3. حجم الفهارس والنسخ الاحتياطي.
4. Egress (نقل الشبكة) — يتضخّم مع Polling والتقارير.
5. عدد الاتصالات المتزامنة وسلوك Pooling.
6. تكلفة ساعات Vercel / استدعاءات الدوال.

**الاستنتاج:** النموذج الحالي **قابل للتنبؤ نظرياً لكنه يتأثر بثلاثة عوامل خطرة عند النمو**: (Storage كبير + Egress من Polling + اتصالات Serverless). إطار Laravel يمنح تحكّماً أكبر في التكلفة عند أحجام كبيرة، لكنه يستبدل "تكلفة متغيّرة" بـ"تكلفة ثابتة + عبء تشغيلي". **القرار يتطلب أرقاماً فعلية.**

---

## 14. تقييم Next.js و Supabase (Next.js & Supabase Assessment)

### Next.js
- **ممتاز للواجهة الأمامية:** App Router، Server Components، Server Actions، تحسين الصور، تقسيم الحزم.
- **قادر على الـ Backend:** عبر Server Actions و Route Handlers — لكن عندما تتضخم المنظومة وتتوزّع قواعد العمل والصلاحيات والوصول للبيانات في أماكن متعددة (كما هنا)، **يصبح التنظيم صعباً** وهذا **قيد معماري وليس قيد إطار عمل**.

### Supabase
- يوفّر Postgres قوي + Auth + RLS + RPC + Storage + Realtime بسرعة تطوير عالية.
- **لا يصح اعتباره غير آمن أو غير قادر على دعم ERP.** مشكلات هذا المشروع تحديداً هي:
  - **قرارات معمارية:** وضع منطق أعمال حرج في PL/pgSQL وعزله عن طبقة اختبار.
  - **مشاكل تصميم DB:** فهارس ناقصة، RLS قراءة واسعة، منطق مكرّر.
  - **تكوين/تنفيذ:** `test_mode` مفعّل، Rate Limit in-memory، غياب Idempotency.
  - **بنية تحتية:** لا Staging، لا مراقبة، Polling ثقيل.

---

## 15. تقييم Backend في Laravel (Laravel Backend Assessment)

**ما يقدّمه Laravel فعلياً لهذه المنظومة:**
- **مركزية منطق الأعمال** في Services → ينهي التوزّع على 6 أماكن.
- **API موحّد** (REST/Resources) → Web + Mobile + تكاملات تستهلك نفس الخدمات.
- **تفويض مركزي** (Policies/Gates) + **تحقق مركزي** (Form Requests).
- **Jobs + Queues + Scheduler** → التقارير الثقيلة والإشعارات خارج مسار الطلب.
- **Migrating + Seeders + Testing** → قاعدة بيانات قابلة للسيطرة والاختبار.
- **Logging/Events/Observers** → تدقيق ومراقبة منظمة.

**ما لا يقدّمه Laravel:** لا يصلح تصميم DB تلقائياً، ولا يمنع السباقات، ولا يوفّر أماناً بنسبة 100%، ولا يجعل النظام سريعاً وحده.

---

## 16. المقارنة التقنية التفصيلية (Detailed Technical Comparison)

| المجال | التنفيذ الحالي (Next.js + Supabase) | التنفيذ بـ Laravel | المنفعة المتوقعة |
|---|---|---|---|
| بنية الـ Backend | Server Actions + PL/pgSQL موزّع | Controllers + Services | مركزية ووضوح الحدود |
| منطق الأعمال | 6 أماكن | Services + Events | صيانة واختبار أسهل |
| المصادقة | Supabase Auth | Sanctum + JWT | تحكّم كامل + 2FA |
| الصلاحيات | grants + RLS + فحص تطبيقي | Policies/Gates + Scopes | تفويض مركزي |
| الوصول للبيانات | Supabase SDK مباشر | Eloquent/Query Builder | علاقات واضحة + التحكم بالاستعلام |
| المعاملات | RPC ذرّي (جيد) + 6 حالات بلا معاملة | `DB::transaction()` موحّد | إزالة الحالات الجزئية |
| الترحيلات | SQL يدوي (26 ملف) | Migrations + Seeders | قابلية تراجع وبيئات |
| التحقق | يدوي متفرّق | Form Requests | تحقق موحّد |
| الأمان | قوي مع RLS واسعة القراءة | Policies + Middleware | تضييق المقروء |
| التخزين المؤقت | لا يوجد | Redis | استجابة أسرع عند الحاجة |
| المهام الخلفية | Triggers محدودة (pg_net) | Queues + Scheduler | لا حجب لمسار الطلب |
| تصميم API | لا يوجد | REST + Resources | تكامل Web/Mobile |
| الاختبار | لا يوجد | Pest/PHPUnit | ثقة بالنشر |
| التسجيل | console فقط | Monolog + Channels | مراقبة فعلية |
| المراقبة | غائبة | Telescope/Horizon + APM | رؤية تشغيلية |
| قابلية التوسع | جيدة نظرياً | أفقية عبر Workers/Redis | تحكم بالنمو |
| التحكم بالبنية التحتية | محدود بـ Vercel+Supabase | كامل (VPS/Cloud) | مرونة |
| الصيانة | صعبة عند التوسع | منظمة | كلفة أقل طويلة المدى |
| تكلفة التشغيل | متغيّرة مع النمو | ثابتة + عبء Ops | قابلية تنبؤ (بشرط إدارة) |
| إنتاجية المطور | عالية للبداية | عالية للـ Backend المنظم | تسريع الميزات المعقدة |
| التكاملات المستقبلية | صعبة (منطق داخل DB) | سهلة (API/Jobs) | جاهزية أعمال |

**إجابات الأسئلة السبعة المطلوبة:**
1. **Next.js ممتاز للواجهة** — لا خلاف.
2. **Next.js قادر على الـ Backend** (Server Actions/Route Handlers) لكن التوسع التنظيمي صعب.
3. **تستخدم Server Actions/RPC لمنظومة ERP كبيرة يصبح صعباً** عندما تتوزّع الصلاحيات والبيانات — كما يحدث هنا فعلاً.
4. **Laravel يقدّم بيئة Backend أكثر اكتمالاً** لهذا المشروع تحديداً (خدمات، اختبار، مهام، API).
5. **Laravel لا يحل تلقائياً:** تصميم DB، الفهارس، السباقات، Idempotency، الأمان.
6. **مشاكل سببها Supabase/تكوين:** RLS واسعة، test_mode، Rate limit in-memory، اقتران SDK — قابلة للإصلاح حتى دون تغيير الإطار.
7. **مشاكل سببها تصميم DB / إطار / بنية تحتية:** فهارس + منطق مكرّر (تصميم)، توزّع المنطق (إطار)، عدم وجود Staging/مراقبة (بنية تحتية).

---

## 17. سجل المشاكل المرتّب بالأولوية (Complete Problem Register)

| ID | الوحدة | المشكلة | الدليل | الفئة | الخطورة | الأثر التجاري | حل Laravel | الأولوية |
|---|---|---|---|---|---|---|---|---|
| ARC-01 | عام | منطق أعمال موزّع على 6 أماكن (TS/Actions/Client/RPC/Trigger/View/RLS) | `actions.ts` متعدّدة + 0018 `receive_po` | Architecture | Critical | صيانة وتصحيح واستقطاب مطوّرين صعب | Services + Events | P1 |
| ARC-02 | عام | لا Service Layer / لا API موحّد | غياب طبقة خدمات/route.ts | Architecture | High | استحالة مشاركة الخدمات مع الموبايل/تكاملات | Controllers/Services/API Resources | P1 |
| BE-01 | Items | `addItem` كتابتان بلا معاملة | `items/actions.ts` | Data Integrity | High | صنف بلا باركود عند الفشل | Transaction | P2 |
| BE-02 | Purchasing | `createPo` عمليتان بلا معاملة | `purchasing/actions.ts` | Data Integrity | High | أمر شراء بلا بنود | Transaction | P2 |
| BE-03 | Purchasing | `addAltBrand` عمليتان بلا معاملة | `purchasing/actions.ts` | Data Integrity | Medium | ماركة بلا تحديث spec | Transaction | P3 |
| BE-04 | Users | `createStaff` 3 عمليات بلا معاملة | `users/staff.ts` | Data Integrity | High | موظف بلا صلاحيات/بروفايل | Transaction | P2 |
| BE-05 | Users | `setStaffActive` عمليتان بلا معاملة | `users/staff.ts` | Data Integrity | Medium | تعارض حالة الحساب | Transaction | P3 |
| BE-06 | Locations | `toggleLocation` قراءة+كتابة (سباق) | `locations/actions.ts` | Data Integrity | Low | حالة موقع غير متّسقة | تحديث ذرّي | P3 |
| DB-01 | المخزون | `transfer_stock` بلا فحص رصيد → مخزون سالب | migration 0003 | Data Integrity | High | تقارير مخزون غير دقيقة | InventoryService + check | P1 |
| DB-02 | المخزون | فهرس مفقود `boxes.item_id` | migration 0003/0026 | Performance | High | بطء Views/القوائم | Index | P1 |
| DB-03 | POS | فهرس مفقود `sales.shift_id` | migration 0015 | Performance | High | بطء إغلاق الوردية | Index | P2 |
| DB-04 | Accounts | فهارس مفقودة (`expenses.shift_id/category_id`, `supplier_payments.supplier_id`) | migration 0019 | Performance | Medium | بطء التقارير المالية | Index | P2 |
| DB-05 | Orders | فهرس مفقود `online_orders.customer_id` | migration 0020 | Performance | High | بطء `app_my_orders` | Index | P2 |
| DB-06 | التنانكر/الشحن | فهرس مفقود `trip_boxes.box_sn` | migration 0013 | Performance | Medium | بطء `crate_busy` | Index | P3 |
| DB-07 | المالية | دقة العملة `numeric(12,2)` لم تُطبّق كاملة | migration 0026 تعليق | Data Integrity | Medium | فروق تقريب | migration نظيف | P2 |
| DB-08 | التدقيق | Audit غير شامل (profiles/sales/boxes/orders) | migrations | Data Integrity | High | غياب أثر تدقيق للعمليات الحساسة | Observers | P2 |
| DB-09 | عام | منطق مكرّر (stock/price) بين دوال/Views | `public_menu`≈`app_menu` | Maintenance | Medium | تعديل يتطلب أكثر من مكان | Service واحد | P2 |
| SEC-01 | عام | RLS قراءة واسعة `using(true)` على جداول حساسة | migrations 0001..0019 | Security/Permissions | Critical | موظف يقرأ بيانات كل الوحدات | Policies + Scopes | P1 |
| SEC-02 | التطبيق | `app.test_mode='true'` افتراضياً | migration 0025:3 | Security | High | دخول تجريبي مفتوح في الإنتاج | Config + تعطيل | P1 |
| SEC-03 | الأونلاين | Rate Limit in-memory لطلبات الأونلاين | `order/actions.ts` + `rate-limit.ts` | Security | Medium | تجاوز الحد على Vercel متعدد Instances | RateLimiter middleware (Redis) | P2 |
| SEC-04 | المصادقة | Rate Limit fail-open + لا MFA/قفل | `rate-limit.ts`, `login-action.ts` | Security | Medium | هجوم تخمين عند تعطّل DB | Sanctum + 2FA | P2 |
| SEC-05 | المصادقة | تحويل الموبايل لإيميل داخلي (تصادم هوية) | `admin.ts`, migration 0024 | Security | Low | تسرّب/تصادم هويات staff | Auth مركزي | P3 |
| PERF-01 | الإحصائيات | 16 استعلام × حتى 50k صف + تجميع JS | `statistics/page.tsx` | Performance | Critical | Timeout/ذاكرة عند النمو | SQL GROUP BY + Queues | P1 |
| PERF-02 | عام | `SELECT *` وغياب `limit` في مسارات حيوية | صفحات متعدّدة | Performance | High | نقل بيانات زائد + بطء | Resources/Pagination | P2 |
| PERF-03 | Orders/تتبع | Polling 15s/20s يعيد جلب الصفحة كاملة | `Refresh.tsx`, orders page | Performance | Medium | حمل زائد على DB | Broadcasting/Realtime | P2 |
| PERF-04 | المخزون/الأسعار | قوائم ضخمة بلا Virtualization | `PriceGrid`, `stock/page` | Performance | Medium | تجمّد المتصفح | Pagination/Virtualize | P3 |
| INF-01 | النشر | لا بيئة Staging | `.github/workflows` | Infrastructure | High | مخاطر الإطلاق المباشر | Staging | P1 |
| INF-02 | المراقبة | لا APM/تتبّع أخطاء (console فقط) | `perf.ts` | Infrastructure | High | لا رؤية للأخطاء الإنتاجية | Telescope/Sentry | P1 |
| INF-03 | CI | لا خطوة اختبار | `web.yml` | Maintenance | High | انحدارات غير مكتشفة | Pest في CI | P1 |
| TEST-01 | عام | صفر اختبارات آلية | المشروع كامل | Maintenance | Critical | مخاطرة كسر العمليات عند أي تعديل | Pest/PHPUnit | P1 |
| COST-01 | البنية | نموذج تكلفة متغيّر مع النمو | عوامل Storage/Egress/Connections | Operating Cost | Medium | تكلفة غير متوقّعة عند التوسع | إطار تكلفة واضح | P3 |

---

## 18. المعمارية المستهدفة لـ Laravel (Laravel Target Architecture)

```
[ Next.js 15 Frontend ]
        │  (REST/JSON عبر HTTPS + Sanctum Token)
        ▼
[ Laravel API Backend ]
   ├── Routes (api.php) — versioned: /api/v1/...
   ├── Controllers (رقيقة)
   ├── FormRequests (تحقق)
   ├── Services (منطق الأعمال المركزي)
   ├── Models (Eloquent + Relations + Global Scopes للفرع)
   ├── Policies / Gates (تفويض مركزي)
   ├── Events / Listeners (آثار جانبية)
   ├── Jobs / Queues (تقارير، إشعارات)
   ├── API Resources (عقد استجابة موحّد)
   ├── Observers (تدقيق شامل)
   └── Migrations / Seeders (مخطط قابل للتحكّم)
        │
        ▼
[ PostgreSQL ]  ← الاحتفاظ به كما هو
[ Redis ]       ← Cache + Queues + Rate limiting (حيث يلزم)
[Nginx + PHP-FPM] [Queue Worker] [Scheduler]
[ Object Storage ] (مستندات/صور)
[ Monitoring: Telescope/Horizon + APM ]
```

**قرارات معمارية:** لا نُدخل أنماطاً زائدة (لا DDD كامل، لا CQRS)؛ فقط Controllers+Services+Policies+Jobs كما تحتاج المنظومة فعلاً.

---

## 19. خريطة الترحيل وحدة بوحدة (Module-by-Module Laravel Mapping)

| الوحدة | Controller | Service | Models | FormRequest | Policy | Resources | Events/Jobs | Dependencies |
|---|---|---|---|---|---|---|---|---|
| المصادقة | AuthController | AuthService | User | LoginRequest | — | UserResource | LoginEvent | users, sessions |
| المستخدمون والصلاحيات | UserController | UserService, GrantService | User, Grant, Permission | StoreStaffRequest, GrantRequest | UserPolicy | UserResource, GrantResource | GrantChanged | profiles, grants, permissions |
| لوحة القيادة | DashboardController | DashboardService | (Read Models) | — | DashboardPolicy | DashboardResource | — | sales, boxes, transfers |
| الأصناف | ItemController | ItemService | Item, Family, Barcode | ItemRequest | ItemPolicy | ItemResource | ItemUpdated | items, families, item_barcodes |
| الأسعار | PriceController | PriceService | Price | PriceRequest | PricePolicy | PriceResource | — | prices, price_log |
| المخزون | StockController | InventoryService | Box, StockMove | AdjustStockRequest | StockPolicy | StockMoveResource | StockAdjusted | boxes, stock_moves |
| POS | PosController | PosService, ShiftService | Shift, Sale, SaleLine | SaleRequest, ShiftRequest | SalePolicy | SaleResource | SaleCompleted | shifts, sales, sale_lines, boxes |
| المبيعات | SalesController | SalesReportService | Sale | — | ReportPolicy | — | GenerateReport | sales, shifts |
| المشتريات | PurchaseOrderController | PurchaseOrderService | PurchaseOrder, PoLine | StorePoRequest | PoPolicy | PoResource | PoCreated | purchase_orders, po_lines |
| الموردون | SupplierController | SupplierService | Supplier | SupplierRequest | SupplierPolicy | SupplierResource | — | suppliers |
| الاستلام/GRN | ReceivingController | ReceivingService | Receipt, ReceiptLine, Lot | ReceiveRequest | ReceiptPolicy | ReceiptResource | GoodsReceived | receipts, receipt_lines, lots |
| الإنتاج | ProductionController | ProductionService | ProdOrder, ProdStep, Route | ProdOrderRequest, StepRequest | ProdPolicy | ProdOrderResource | StepFinished | prod_orders, prod_steps |
| التعبئة | PackingController | PackingService | Box, PackOrder | PackRequest | PackPolicy | BoxResource | OrderPacked | boxes, prod_orders |
| التحويلات | TransferController | TransferService | Transfer, TransferBox | TransferRequest | TransferPolicy | TransferResource | TransferSent/Received | transfers, transfer_boxes |
| الشحن/الرحلات | TripController | TripService | Trip, Crate, TripBox | TripRequest, LoadRequest | TripPolicy | TripResource | TripDeparted | trips, crates, trip_boxes |
| الحسابات | AccountController | ExpenseService, SupplierPaymentService | Expense, SupplierPayment | ExpenseRequest, PaymentRequest | AccountPolicy | ExpenseResource | ExpenseApproved | expenses, supplier_payments |
| التقارير | ReportController | ReportService | — | ReportRequest | ReportPolicy | — | GenerateReport (Queued) | كل الجداول |
| الطلبات الأونلاين | OrderController | OrderService | Order, OrderLine, OrderBox, Customer | PlaceOrderRequest, StatusRequest | OrderPolicy | OrderResource | OrderStatusChanged, NotifyCustomer | online_orders, customers |
| الإعدادات | SettingController | SettingService | Setting | SettingRequest | SettingPolicy | — | — | settings |
| سجل التدقيق | AuditController | AuditService | AuditLog | — | AuditPolicy | AuditResource | — | audit_log |

*(مكوّنات تُقدّم فقط عند الحاجة الفعلية، تجنّباً للتعقيد غير الضروري.)*

---

## 20. خارطة طريق الترحيل (Migration Roadmap)

> **قاعدة ذهبية:** **لا تُعد كتابة كل شيء دفعة واحدة.** ترحيل تدريجي مع الحفاظ على تشغيل النظام الحالي وتجنّب الكتابة المزدوجة (Dual-write) قدر الإمكان.

### Phase 1 — التأسيس (Backend Foundation)
- إنشاء مشروع Laravel، ربط PostgreSQL الحالي (قراءة في البداية).
- بناء **المصادقة المركزية** (Sanctum) + **التفويض المركزي** (Policies/Gates) مطابق لمنطق `grants/perms`.
- تحديد **معايير API** (نسخ `/api/v1`، استجابات موحّدة، معالجة أخطاء، Pagination).
- إعداد **Migrations** مطابقة للمخطط الحالي، و**اختبارات** أساسية، و**Logging**.
- إنشاء **Staging + CI اختبارات + مراقبة**.
- **لا ترحيل منطق أعمال بعد.**

### Phase 2 — الوحدة التجريبية (Pilot)
- اختيار وحدة واحدة: **مقترح: Accounts/Expenses أو Orders/Delivery** (منخفضة المخاطر العابرة للوحدات).
- تنفيذها كاملة في Laravel (Service + Transaction + Policy + Jobs).
- ربط Next.js بها عبر API، مع الحفاظ على الوحدات الأخرى على المسار القديم.
- اختبار منطق الأعمال + الأمان + الأداء، **ومقارنة النتائج** مع التنفيذ الحالي.

### Phase 3 — الترحيل التدريجي
- ترحيل الوحدات على مراحل مضبوطة (مثلاً: Catalog → Inventory → Purchasing → Production → Transfers → Trips → POS/Sales → Reports).
- **مالك واحد لكل عملية تجارية** (مصدر حقيقة واحد) لتجنّب الكتابة المزدوجة.
- تحديد **إجراءات تراجع (Rollback)** لكل مرحلة.

### Phase 4 — توحيد المنطق الحرج والمهام
- نقل المنطق الحرج نهائياً إلى Laravel Services.
- إزالة المنطق المكرّر فقط بعد نجاح التحقق والتحويل.
- مراجعة دوال PL/pgSQL و RLS وتضييق سياسات القراءة.
- إدخال **Redis + Queues** حيث يثبت الحاجة، وتحسين الفهارس، واختبار الحمل والأمان.

### Phase 5 — الإطلاق
- نشر إنتاجي، مراقبة، تحقّق من النسخ الاحتياطي والاستعادة، ضبط الأداء، وتوثيق.

**ضمانات ضد الفقد/التعطّل/التكرار:** مصدر حقيقة واحد لكل عملية، معاملات ذرّية، مفاتيح Idempotency للمالية، اختبارات قبل كل مرحلة، وتراجع جاهز.

---

## 21. تقييم المخاطر (Risk Assessment)

| المخاطرة | الاحتمال | الأثر | التخفيف |
|---|---|---|---|
| فقدان/اختلاف بيانات أثناء الترحيل | Medium | Critical | مصدر واحد للحقيقة + بروفة + Rollback |
| تعطّل خدمة خلال الانتقال | Medium | High | ترحيل تدريجي + Blue/Green |
| كتابة مزدوجة تُنشئ سجلات مكرّرة | Medium | High | Idempotency + مالك عملية واحد |
| عدم تكافؤ الميزات (Feature parity) | High | Medium | اختبار مقارنة وحدة بوحدة |
| منحنى تعلّم الفريق (Laravel) | Medium | Medium | تدريب + معايير موحّدة |
| انحدار الأداء في التقارير | Medium | High | SQL GROUP BY + Queues + Benchmark |
| ثغرات أمنية جديدة أثناء الانتقال | Low | Critical | مراجعة أمنية لكل مرحلة + Policies |

---

## 22. استراتيجية الاختبار والتحقق (Testing & Validation Strategy)

- **Backend (Laravel):** Pest/PHPUnit — اختبارات وحدات للـ Services + اختبارات تكامل للـ API + اختبارات Transactions/Concurrency (سباقات الرصيد).
- **قاعدة البيانات:** اختبارات على بيانات شبيهة بالإنتاج؛ قياس `EXPLAIN ANALYZE` للاستعلامات الحرجة في بيئة آمنة.
- **الأمن:** اختبار تجاوز الصلاحيات (BOLA/IDOR) خاصةً بعد تضييق RLS؛ فحص أسرار؛ اختبار Rate Limiting موزّع.
- **الأداء:** سيناريوهات متزامنة (10/50/100 مستخدم)، تقارير ثقيلة، عمليات POS متزامنة.
- **قبول الأعمال (UAT):** مقارنة مخرجات الوحدة المرحّلة مع الحالية 1:1 قبل الاعتماد.

---

## 23. التوصية التقنية النهائية (Final Technical Recommendation)

**إجابات الأسئلة الـ15:**

1. **هل المعمارية الحالية مناسبة لحجم ERP المستقبلي؟** جزئياً — الأساس قوي لكن توزّع المنطق وضعف الأدوات التشغيلية يحدّان التوسع.
2. **أخطر المشاكل:** توزّع منطق الأعمال (ARC-01)، RLS قراءة واسعة (SEC-01)، تقارير الإحصائيات (PERF-01)، غياب الاختبارات (TEST-01).
3. **عاجل:** SEC-01/SEC-02، TEST-01، INF-01/02/03، DB-01.
4. **يزداد تكلفةً بالتأجيل:** الفهارس، Idempotency، توحيد المنطق، بيئة Staging.
5. **مخاطر الاستمرار:** تعقيد صيانة تصاعدي، بطء تقارير، مخاطر سلامة بيانات، صعوبة تكامل.
6. **هل الـ Backend منفصل عن الواجهة؟** لا — مرتبط بـ Next.js/Supabase.
7. **هل قاعدة البيانات محكومة ومُصدّرة؟** مُصدّرة في المستودع (جيد)، لكن منطقها غير مُختبر وبعض الكائنات/الإعدادات تحتاج تحققاً إنتاجياً.
8. **هل نموذج الأمان مركزي؟** الكتابة نعم؛ القراءة لا (RLS واسعة).
9. **هل العمليات الحرجة آمنة معاملياً؟** غالباً نعم (RPC ذرّي)؛ مع 6 استثناءات بلا معاملة.
10. **هل نموذج التكلفة متوقّع؟** جزئياً — يتأثر بالنمو/Egress/الاتصالات.
11. **هل يقدّم Laravel معمارية أفضل لهذا المشروع؟** نعم — لمركزة المنطق والاختبار والتوسع.
12. **ما يبقى في Next.js؟** الواجهة الأمامية بالكامل + بلاطات العرض + تفاعل المستخدم.
13. **هل يُحتفظ بـ PostgreSQL؟** نعم — لا يوجد دليل يدعم التغيير.
14. **أأمن استراتيجية ترحيل؟** الترحيل التدريجي بمصدر حقيقة واحد + Pilot قبل الالتزام الكامل.
15. **ما الأولوية الفورية للشركة؟** إصلاحات الأمان/السلامة السريعة (اختصار test_mode، تضييق RLS، فهارس، معاملات، إزالة Polling) + تأسيس Testing/Staging/المراقبة — بالتوازي مع Phase 1 من Laravel.

**التوصية:** **المضي قدماً في ترحيل Backend إلى Laravel تدريجياً**، مع **الاحتفاظ بـ Next.js وPostgreSQL**، وإصلاح مشاكل الأمان/قاعدة البيانات **مباشرةً** (فهي مستقلّة عن قرار الترحيل ومعالجة أي مسار). Laravel هو **الأنسب هندسياً** لتحويل هذا النظام من "نموذج واعد" إلى "منظومة ERP مؤسسية قابلة للتحكم والنمو".

---

## 24. خلاصة للإدارة (Conclusion for Management)

النظام الحالي **مبني بجودة أعلى من المتوقع**: هناك انضباط في الأمان (فحص صلاحيات لكل عملية، دوال ذرّية، إصلاحات أمنية متعمّدة). لكنه **بدأ يتجاوز حدّ التعقيد المقبول**: قواعد العمل موزّعة في أماكن كثيرة، والتقارير ستُصبح بطيئة مع نمو البيانات، ولا توجد اختبارات أو مراقبة تحمي العمليات المالية والمخزنية.

**القرار المقترح:** ليس "إعادة بناء كاملة"، بل **مسار مزدوج**:
- **(أ) إصلاحات فورية** (أسابيع): أمان RLS، تعطيل وضع التجربة، فهارس، معاملات، أداء التقارير.
- **(ب) تأسيس Laravel + Pilot** لمجموعة واحدة ثم التوسّع تدريجياً بعد قياس النتائج.

هذا المسار **يقلّل المخاطر**، **يحافظ على استمرارية التشغيل**، و**يمنح الشركة تحكّماً وقابلية تنبؤ** مع نمو الأعمال.

---

## 25. الملحق: الأدلة والمسارات والكائنات وبنود غير محققة (Appendix)

### 25.1 ملفات مفتاحية مفحوصة (مسارات)
- الواجهة/الـBackend: `src/app/**/page.tsx` (41), `src/app/**/actions.ts` (15), `src/app/login/login-action.ts`, `src/app/order/actions.ts`
- المكتبات: `src/lib/perms.ts`, `src/lib/roles.ts`, `src/lib/rate-limit.ts`, `src/lib/password-policy.ts`, `src/lib/supabase/{client,server,admin,middleware}.ts`, `src/lib/perf.ts`
- Middleware: `src/middleware.ts`
- قاعدة البيانات: `supabase/migrations/0001..0027` (26 ملفاً)
- تطبيق العميل: `mobile/**`
- النشر/CI: `.github/workflows/{web,mobile,android-apk,publish-apk}.yml`

### 25.2 كائنات قاعدة البيانات (مُلخّص)
- الجداول: 48 → منها `profiles, permissions, grants, locations, settings, audit_log, families, items, item_barcodes, prices, price_log, boxes, stock_moves, transfers, transfer_boxes, suppliers, item_specs, item_suppliers, item_alt_brands, item_spec_versions, receipt_checks, receipt_docs, override_requests, crates, trips, trip_crates, trip_boxes, shifts, sales, sale_lines, item_routes, prod_orders, prod_steps, purchase_orders, po_lines, receipts, receipt_lines, lots, expense_categories, expenses, supplier_payments, customers, online_orders, online_order_lines, online_order_boxes, customer_addresses, push_tokens, rate_limits`.
- Views: `stock_balance, stock_by_location, box_history, current_routes, pack_ready, spec_current, supplier_ledger, supplier_balances, daily_summary` (9).
- دوال/RPC حساسة: `pos_sale, receive_po, transfer_boxes, receive_transfer, trip_depart, prod_start/finish, place_order, order_*, decide_override, decide_expense, pay_supplier, secure_grant, login_rate_check/clear, hit_rate_limit, app_*، public_*`.
- Triggers: `on_auth_user_created, audit_* (grants/locations/settings/items/item_specs/overrides/expenses/supplier_payments), prices_log, order_push, rate_limit_orders_trg`.
- ترحيلات أمنية: `0009_lock_functions` (تقييد EXECUTE)، `0021_staff_only` (سياسة تقييدية على كل الجداول)، `0026_hardening` (Rate limit + إصلاح سباق البيع + FK + فهارس)، `0027_security_fixes` (`secure_grant` + حد الخصم + Rate limit للدخول).

### 25.3 بنود غير محققة (NOT VERIFIED) — تتطلب فحصاً إنتاجياً
- حجم البيانات الفعلي في الإنتاج (`boxes`, `stock_moves`, `sales`, `audit_log`).
- وجود كائنات قاعدة بيانات في الإنتاج غير موجودة في المستودع.
- إعداد النسخ الاحتياطي/الاستعادة/Connection Pooling في Supabase.
- قياسات أداء إنتاجية حقيقية (القياسات المتاحة من بيئة تطوير/بيانات فارغة).
- إعدادات RLS/Storage الفعلية على مشروع Supabase الإنتاجي.
- هل `app.test_mode` ما زال مفعّلاً في الإنتاج.

### 25.4 ملاحظة ختامية
- **لم يتم تعديل التطبيق ولا تنفيذ أي ترحيل.** هذا المستند هو مخرج التدقيق الوحيد.
- المستند مكتوب بلغة هندسية مباشرة، ويُفرّق بوضوح بين **مشكلة مؤكدة**، **مخاطرة محتملة**، **ضعف معماري**، **قدرة مفقودة**، **توصية**، و**بند يحتاج تحققاً إنتاجياً**.

---

### ملخص التنفيذ (Execution Summary)

- **عدد ملفات التطبيق المفحوصة:** 41 صفحة + 15 ملف Server Actions + 9 ملفات مكتبات/أمان + Middleware + ملفات التكوين والـ CI (≈75 ملف تطبيق).
- **عدد الترحيلات المفحوصة:** 26 ملف SQL (كاملة).
- **الوحدات المدقّقة:** Dashboard, Auth, Users/Roles, POS, Sales, Inventory, Items/Prices, Locations/Branches, Purchasing/Suppliers/Specs, Receiving/GRN, Production, Packing, Transfers, Trips/Delivery, Accounts/Expenses, Online Orders + Mobile, Statistics/Reports, Settings/Overrides/Audit.
- **كائنات قاعدة البيانات المفحوصة:** 48 جدولاً + 9 Views + ≈58 دالة/RPC + 13 Trigger + 30+ سياسة RLS.
- **المشاكل Critical المؤكدة:** 4 (ARC-01, SEC-01, PERF-01, TEST-01).
- **المشاكل High المؤكدة:** 14 (منها DB-01, DB-02, DB-05, DB-08, SEC-02, INF-01, INF-02, INF-03، والكتابات غير الذرّية).
- **مناطق تعذّر التحقق منها:** أحجام بيانات الإنتاج، قياسات الأداء الإنتاجية، إعدادات Supabase التشغيلية، ووجود كائنات خارج المستودع.
- **مسار التقرير النهائي:** `BY_RASLAN_ERP_COMPLETE_TECHNICAL_AUDIT_AND_LARAVEL_MIGRATION_PROPOSAL.md` في جذر المشروع.
