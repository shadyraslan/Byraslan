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
