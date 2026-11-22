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
