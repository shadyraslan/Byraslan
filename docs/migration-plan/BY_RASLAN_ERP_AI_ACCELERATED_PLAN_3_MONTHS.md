# BY RASLAN ERP — خطة الترحيل المعجّلة بالذكاء الاصطناعي (3 شهور)
## AI-Accelerated Laravel Migration Plan — 13 أسبوعًا (~65 يوم عمل)

> **المرجع التفصيلي:** `BY_RASLAN_ERP_LARAVEL_MIGRATION_MASTER_PLAN.md` (النطاق الكامل: 522 يوم عمل لمطوّر واحد).
> **هذا الملف = نسخة تشغيلية مضغوطة** للمدة المستهدفة. لا تعديل كود ولا داتابيز — تخطيط فقط.

---

## 1. الفرضيات (Assumptions)

| العامل | القيمة | ملاحظة |
|---|---|---|
| **مسارات الذكاء الاصطناعي المتوازية (AI Lanes)** | **4** | تشتغل في وقت واحد عبر عدة Editors/Agents |
| **معامل تسريع الذكاء الاصطناعي** | ≈ **2.2×** | أقوى في CRUD/الواجهات/الاختبارات، أضعف في منطق الأعمال |
| **أيام العمل** | 5 أيام/أسبوع | 13 أسبوعًا = **65 يوم عمل** ≈ **3 شهور** |
| **الهدف الأدنى** | **3 شهور** | و**2.5 شهر (11 أسبوعًا)** ممكن لكن بـ 5 مسارات ومخاطرة أعلى |

**معامل الذكاء الاصطناعي حسب نوع العمل (مهم للصدق):**

| نوع العمل | التسريع | السبب |
|---|---|---|
| CRUD / Migrations / Models / CRUD APIs | **2.5–3×** | نمطي وقابل للتوليد |
| الواجهة الأمامية / النماذج / الاستبدال الآلي | **2.5–3×** | تحويل ميكانيكي |
| الاختبارات (Unit/Feature) | **2–2.5×** | توليد حالات سريع |
| **إعادة بناء منطق الأعمال الحرج** (`pos_sale`, `receive_po`, `order_deliver`) | **1.5–2×** | مطابقة سلوك دقيقة — تحتاج تدقيق بشري |
| Migration بيانات + مطابقة أرصدة | **1.2–1.5×** | مُقيّدة بالداتابيز والتحقق |
| Discovery / قرارات / UAT / قبول | **1.2–1.5×** | مُقيّدة بالإنسان والقرار |

---

## 2. الطاقات والأرقام المضغوطة

**معادلة الطلب:** 522 يوم (بلا AI) ÷ 2.2 ≈ **235 يوم-مسار (Lane-Days)** بعد التسريع.

| المؤشّر | الحساب | القيمة |
|---|---|---|
| الطلب المضغوط | 522 ÷ 2.2 | ≈ **235** يوم-مسار |
| الطاقة (3 شهور / 4 مسارات) | 65 × 4 | = **260** يوم-مسار |
| **الفائض (Buffer)** | 260 − 235 | ≈ **25 يومًا (~10%)** ✅ |
| الطاقة (2.5 شهر / 4 مسارات) | 55 × 4 | = 220 ← **غير كافٍ** |
| الطاقة (2.5 شهر / 5 مسارات) | 55 × 5 | = 275 ← كافٍ بمخاطرة أعلى |

### إعادة توزيع كل Workstream (قبل ← بعد)

| Workstream | أيام (بلا AI) | **أيام (مع AI)** | المسار |
|---|---|---|---|
| Discovery | 8 | **5** | A |
| Foundation | 15 | **7** | A |
| Auth & Authorization | 25 | **11** | A |
| Catalog | 30 | **13** | B |
| Inventory & Boxes | 32 | **14** | A |
| Transfers | 16 | **7** | C |
| Trips & Loading | 26 | **11** | C |
| POS & Shifts & Sales | 34 | **15** | B |
| Purchasing | 44 | **20** | B |
| Accounts | 24 | **11** | A |
| Production | 26 | **11** | C |
| Packing | 12 | **5** | C |
| Orders & Delivery + Customer API | 28 | **12** | B |
| Dashboard / Reports / Settings / Audit | 40 | **17** | C |
| Frontend Integration | 45 | **18** | D |
| DB Migration & Validation | 25 | **14** | D |
| Security & Performance | 32 | **14** | D |
| Testing / UAT | 30 | **15** | D |
| Deployment & Stabilization | 18 | **10** | D |
| Documentation | 12 | **5** | الجميع |
| **الإجمالي** | **522** | **≈ 235** | — |

---

## 3. المسارات الأربعة (4 AI Lanes)

| المسار | النطاق | ناتج التسليم |
|---|---|---|
| **A — Core Backend** | Foundation, Auth, Catalog, Inventory, Accounts | الهوية + المخزون + الحسابات |
| **B — Commercial Backend** | POS, Purchasing, Orders/Delivery | البيع + المشتريات + الطلبات |
| **C — Ops Backend** | Transfers, Trips, Production, Packing, Dashboard/Reports/Settings/Audit | العمليات الثانوية + التقارير |
| **D — Frontend / QA / DevOps** | Frontend Integration, DB Migration, Security, Testing, Deploy | الواجهة + الأمان + الإنتاج |

**قواعد تشغيل المسارات:**
1. **تجميد العقود (API + DB Schema) قبل التوازي** — أي تغيير لاحق يكلّف ×3.
2. المسار D لا يبدأ الواجهة إلا بعد نضج APIs المسارات A/B/C.
3. **QA مستمر (Shift-Left):** كل مسار يسلّم اختبارات مع كل وحدة، لا في النهاية.
4. نقاط مزامنة يومية قصيرة + دمج أسبوعي إلزامي.

---

## 4. الخطة بالأسابيع (13 أسبوعًا)

| الأسبوع | A — Core | B — Commercial | C — Ops | D — Frontend/QA/DevOps | مُنجز (Milestone) |
|---|---|---|---|---|---|
| **W1** | Discovery + Scaffold + اتصال DB + RLS session + CI | تجميد Schema/العقود | مساندة Discovery + Settings API | إعداد API client + Auth flow | — |
| **W2** | Foundation كامل (Idempotency) + بدء Auth | Catalog (Models/Migrations/CRUD) | Settings + Audit skeleton | Frontend: Permissions + Errors | **G1: RLS تعمل ✅** |
| **W3** | Auth كامل + اختبارات | Catalog كامل (PLU/Prices) | Inventory: Models + Box + Balance | Frontend: Pagination + Forms | **M2: الهوية ✅** |
| **W4** | Inventory (adjust/waste/donate/count) | POS (shift + lookup + pos_sale) | Transfers + بدء Trips | Frontend: POS + Inventory | — |
| **W5** | Accounts (expenses/pay/ledger) | Purchasing (suppliers/specs/PO) | Trips كامل + بدء Production | Frontend: Purchasing | **M3: المخزون/المستودع ✅** |
| **W6** | Dashboard/Reports/Settings API | Purchasing: receive_po + Overrides | Production + Packing | Frontend: Production/Packing | — |
| **W7** | RLS hardening (إزالة using(true)) | Orders (place/scan/deliver) | Orders: app_* + Notify Job | Frontend: Orders + Trips | **M4: قلب المال ✅** |
| **W8** | Security fixes 1 (rate-limit/session/uploads) | Purchasing كامل + تكامل الحسابات | DB: snapshot + integrity + idempotency schema | Frontend: Accounts + Reports | — |
| **W9** | Testing: Unit suite | Testing: Feature suite | DB Migration dry-run + جداول جديدة | Frontend: الصفحات المتبقية + QA | **M5: كل الموديولات ✅** |
| **W10** | Integration + Race/Duplicate tests | UAT (أعمال) + إصلاحات | تنفيذ Migration + مطابقة أرصدة | دمج نهائي + إصلاح Regression | **M6: الواجهة موصولة ✅** |
| **W11** | Security suite + Performance | Security suite (مساندة) | Rollback + Backup/Recovery test | E2E + Regression شامل | **M7: البيانات مطابقة ✅** |
| **W12** | Staging deploy + UAT على Staging | اختبار حمل + إصلاح | تحقق بيانات نهائي | Smoke + إصلاحات مكثّفة | **G4: صفر Critical/High ✅** |
| **W13** | Cutover + Production + Stabilization + Monitoring + Docs/Training | ← | ← | ← | **🚀 الإنتاج** |

> **المسار الحرج الإلزامي:** Discovery → Foundation → Auth → Catalog → Inventory → (POS‖Purchasing) → Accounts → Orders → Dashboard → Frontend → Migration → Testing → Deploy. **لا يمكن كسره.**

---

## 5. سيناريو 2.5 شهر (11 أسبوعًا / 55 يوم عمل)

- **الفريق:** **5 مسارات** (نفس A/B/C/D + مسار E للتكامل/الاختبار).
- **التغييرات المطلوبة:** بدء الواجهة مبكرًا بعقود Mock، ودمج W12 مع W11، وتقليص UAT إلى جلستين مكثّفتين.
- **الطاقة:** 55 × 5 = 275 يوم-مسار مقابل طلب 235 ⇒ فائض أوفر لكن التنسيق يستهلكه.
- **المخاطرة:** **أعلى بكثير** — أي تعطّل في مطابقة منطق `pos_sale`/`receive_po` أو تعارض في الدمج يستهلك الفائض فورًا.

| السيناريو | المسارات | الأيام | تقويميًا | المخاطرة |
|---|---|---|---|---|
| **3 شهور** | 4 | 65 | ≈ 13 أسبوعًا | متوسطة ✅ (موصى به) |
| **2.5 شهر** | 5 | 55 | ≈ 11 أسبوعًا | عالية ⚠️ |

---

## 6. ما لا يمكن ضغطه (القيد الحقيقي)

| البند | لماذا لا يُضغط |
|---|---|
| **كسر RLS** (بوابة G1) | يُعطّل النظام كله؛ يحتاج تحققًا يدويًا |
| **مطابقة منطق `pos_sale` / `receive_po` / `order_deliver`** | سلوك مالي/مخزني دقيق — الذكاء الاصطناعي يسرّع الكتابة لا القرار |
| **Migration بيانات + مطابقة أرصدة 100%** | مقيّدة بالداتابيز والتحقق العددي |
| **UAT والقرارات التجارية** | مقيّدة بالإنسان |
| **Race Conditions / Idempotency** | تحتاج اختبار تزامن فعلي لا توليدًا |

> **قاعدة:** الذكاء الاصطناعي يضخّم السرعة على **الكتابة النمطية**، لكن **بوابات الجودة (G1/G2/G3/G4)** تبقى إلزامية ولا تُختصر — خطّها الأحمر.

---

## 7. شروط القبول (مختصرة — إلزامية)

1. كل العمليات القديمة تعمل وبنفس النتائج المالية/المخزنية.
2. الصلاحيات (Gates + الحدود المالية) مطابقة لـ `grants` و`perm_limit`.
3. بيانات مطابقة 100% + لا Duplicate Transactions.
4. لا Critical/High أمنية مفتوحة + RLS بلا `using(true)` بالقراءة.
5. Frontend يعمل بلا Supabase مباشر + لا Regression.
6. Backup/Recovery مُجرَّبان + Audit Trail شغّال.
7. `app.test_mode` **معطَّل** في الإنتاج.

---

## 8. توصيات تشغيل AI (لتقليل الهدر)
- **عقود أولًا:** ولّد OpenAPI/DB Schema في W1 وشاركها لكل المسارات.
- **Golden Cases:** قبل كل عملية حرجة، ثبّت مُدخلات/مخرجات النظام الحالي كمرجع للاختبار الآلي.
- **Isolate per lane:** لكل مسار فرع/مجلد مستقل لتقليل تعارض الدمج.
- **اختبار مصاحب:** لا يُدمج أي كود بلا اختبار (يمنع تراكم الدَّين).
- **مراجعة بشرية للحرج فقط:** ركّز جهدك على منطق الأعمال والأمان والبيانات — لا على الكود النمطي.

> **الخلاصة:** **3 شهور بـ 4 مسارات AI = الهدف الأدنى الموصى به** (بهامش ~10%). **2.5 شهر = ممكن بـ 5 مسارات لكن بمخاطرة عالية.** المقايضة الحقيقية ليست السرعة، بل **صفر تنازل عن بوابات الجودة والأمان والبيانات**.
