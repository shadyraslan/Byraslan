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
