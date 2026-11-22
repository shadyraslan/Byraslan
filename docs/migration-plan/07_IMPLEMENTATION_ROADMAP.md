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
