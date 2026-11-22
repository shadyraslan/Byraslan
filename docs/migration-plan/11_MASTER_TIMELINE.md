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
