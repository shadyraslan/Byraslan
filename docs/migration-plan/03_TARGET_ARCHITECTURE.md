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
