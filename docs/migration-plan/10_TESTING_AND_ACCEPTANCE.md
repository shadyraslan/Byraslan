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
