# دراسة فنية: مقترح إعادة بناء الباك إند لنظام BY Raslan ERP بلارافيل (PHP Laravel)

**التاريخ:** 21 نوفمبر 2026  
**المستلم:** المهندس المشرف على النظام  
**المرسل:** فريق التطوير  
**الموضوع:** تقييم تحويل الباك إند الحالي إلى PHP Laravel وأسباب التوصية به

---

## 1. ملخص تحليلي للنظام الحالي (تحليل كامل للكودBASE)

نظام **BY Raslan ERP** هو نظام تخطيط موارد Institutions (ERP) متكامل يعمل حالياً على:

| المكون | التقنية الحالية | الدور |
|---|---|---|
| الواجهة الأمامية + الـ API | Next.js 15 (App Router + Server Actions) | شاشات المستخدم، منطق الخادم، التحقق من الصلاحيات |
| قاعدة البيانات + المصادقة | Supabase (PostgreSQL + Auth + RLS + Realtime + Storage) | تخزين البيانات، إدارة الجلسات، أمان مستوى السطر |
| الاستضافة | Vercel (Serverless / Edge) | نشر الواجهة والـ API Routes |
| المنطق business | دوال PostgreSQL (RPCs) + 억 Supabase | البيع، المخزون، التحويلات، الإنتاج، الحسابات |

### نطاق العمل المُنفذ حالياً (من الكود والمهاجرات):

1. **المستخدمين والصلاحيات** — جداول `profiles`، `permissions`، `grants` مع صلاحيات محددة بـ **تاريخ انتهاء** أو **حد أقصى للمبلغ** (`max_amount`). أدوار جاهزة (كاشير، مسؤول فرع، أمين مخزن، محاسب، مدير مصنع، إلخ).
2. **المواقع والفروع** — مصنع، أقسام، مخازن، دارك ستور، فروع بيع، مخزن شريك، مخزن تبرعات، مع هيكل عرضي (parent/child).
3. **الأصناف والكتالوج** — عائلات، هاشتاجات، باركود، PLU للميزان، فترة صلاحية، وحدة بيع (قطعة/وزن)، مواصفات وموردين.
4. **المخزون(serialized)** — علب بأرقام مسلسلة من 1201، سجل حركات، حالة العلبة (في المخزون، مباعة، هالك، تبرع، في التحويل، محمّلة).
5. **التحويلات بين المواقع** — مسح باركود، إرسال واستلام تحويل، تتبع العلب.
6. **نقاط البيع (POS)** — فتح/إغلاق وردية، بيع نقدي/كارت، خصم،arist look-up بالصنف أو العلبة.
7. **الإنتاج والتغليف** — أوامر تشغيل، محطة تغليف، طباعةetiketten.
8. **الشحن والتوزيع** — تحميل العربيات (trips)، استلام السائقين.
9. **المشتريات** — أوامر شراء، استلام فواتير، مواصفات المشتريات، دفع للموردين.
10. **الحسابات والمصروفات** — قيود، مصروفات، فواتير، תמונה للإيصالات.
11. **الطلبات الأونلاين** — تحضير طلبات، تسليم، حالة الطلب.
12. **التقارير والإحصائيات** — مبيعات، ورديات، جرد، تصدير تقارير.
13. **سجل التعديلات (Audit Log)** — déclencheurs على مستوى قاعدة البيانات تسجل كل تعديل.

### نقاط القوة في التصميم الحالي:
- منطق الأعمال 중심 في قاعدة البيانات (dös PL/pgSQL RPCs) — يعني المنطق محمي وقريب من البيانات.
- أمان RLS (Row Level Security) على مستوى السطر — كل مستخدم يرى فقط ما يسمح له به.
- سجل تعديل شامل (audit trail) لكل جدول مهم.
- arquitectura وحدات (modular) مع فصول واضحة.

### نقاط الضعف / المخاطر في التصميم الحالي:
- **الارتباط القوي بـ Supabase** (vendor lock-in): المصادقة، RLS، Realtime، Storage، Edge Functions كلها مرتبطة بالمنصة.
- **تكلفة Supabase تزداد مع النمو** (compute، bandwidth، connections، projects).
- **لا توجد سيطرة كاملة على البنية التحتية** — النشر على Vercel/serverless يعيق التحكم في الجداول المجدولة (cron)، المهام الطويلة، والqueues.
- **المنطق مقسم بين TypeScript (Next.js Server Actions) و PostgreSQL (RPCs)** — صيانة مزدوجة وصعبة على المطورين الجدد.
- **صعوبة في التوظيف والتدريب على Stack معين** (Next.js + Supabase + PostgreSQL PL/pgSQL معًا) مقارنة بـ PHP/Laravel المنتشر في السوق العربي.

---

## 2. لماذا PHP Laravel هو الخيار الأنسب للباك إند؟

laravel هو إطار عمل PHP حديث، ناضج، وشائع الانتشار في المنطقة العربية. بناء الباك إند الجديد على لارافيل يجلب الفوائد التالية للمهندس والشركة:

### أ. سيطرة كاملة وملكية تامة للكود
مع لارافيل، الكود كاملاً ملك الشركة. لا اعتماد على منصة خارجية (Supabase/Vercel) تحدد لك الأسعار أو تؤدي إلى停服 إذا تغيرت سياساتها. يمكن استضافة النظام على أي خادم Linux (VPS، استضافة مشتركة، أو 사내 سيرفر).

### ب. تكلفة تشغيل أقل على المدى الطويل
لارافيل يعمل على أي خادم يدعم PHP (معظم الاستضافات الرخيصة تدعمه). بعكس Supabase الذي تتزايد تكلفته مع نمو عدد المستخدمين، حجم البيانات، واتصالات realtime. مع لارافيل، التكلفة ثابتة ومتوقعة (تكلفة الخادم فقط).

### ج. نظام بيئي (Ecosystem) ضخم وجاهز
لارافيل يقدم حلولاً جاهزة لكل جزء من النظام الحالي:
- **المصادقة والجلسات:** Laravel Sanctum / Breeze / Jetstream / Fortify (بديل Supabase Auth).
- **التخزين والملفات:** Laravel Filesystem (محلي، S3، FTP) (بديل Supabase Storage).
- **المهام المجدولة:** Laravel Scheduler + Queues (بديل Vercel Cron / Edge Functions).
- **الإشعارات اللحظية:** Laravel Reverb / Soketi / Pusher + Laravel Echo (بديل Supabase Realtime).
- **API संसाधنات:** Laravel API Resources + Sanctum (بديل Next.js Server Actions).
- **التقارير والـ Excel/PDF:** حزم如 Maatwebsite Excel، Barryvdh DomPDF.
- **الدفع الإلكتروني:** حزم دفع مدمجة مع بوابات الدفع العربية والدولية.

### د. أمان ناضج وم염ح
لارافيل يأتي مدمجاً مع:
- حماية من CSRF، XSS، SQL Injection (via Eloquent query builder و prepared statements).
- نظام Gates و Policies للصلاحيات (بديل RLS في Supabase، لكن مع التحكم الكامل في الكود PHP).
- تشفير، تجزئة كلمات سر (bcrypt/argon2)، وتحقق مزدوج (2FA).

### ه. سهولة التوظيف والتدريب في السوق العربي
PHP ولارافيل من أكثر تقنيات الويب انتشاراً في العالم العربي. يمكن finding مطورين بديلين أو تدريب فريق داخلي بسرعة، بعكس stack Supabase/Next.js المتخصص والأقل انتشاراً محلياً.

### و. مرونة النشر والتحديث
يمكن نشر لارافيل على أي خادم، التحكم في إصدارات PHP، تثبيت إضافات (extensions)، إعداد نسخ احتياطية تلقائية، ومراقبة الأداء بأدوات مثل Laravel Telescope و Horizon.

### ز. تكامل مع الواجهة الحالية (Next.js) أو استبدالها تدريجياً
يمكن Keeping Next.js كواجهة أمامية (frontend) فقط، واستبدال الباك إند بـ Laravel API REST/GraphQL. هذا يقلل المخاطرة لأنه يمكن الترحيل module by module (وحدة وحدة) دون توقف النظام بالكامل.

---

## 3. مقارنة تقنية:mapping بين الميزات الحالية ومكافئها في لارافيل

| الميزة في النظام الحالي | التنفيذ الحالي | المكافئ في لارافيل |
|---|---|---|
| المصادقة والجلسات | Supabase Auth | Laravel Sanctum / Breeze |
| حماية على مستوى السطر (RLS) | PostgreSQL RLS Policies | Laravel Gates + Policies + Scopes |
| دوال المنطق (RPCs) | PostgreSQL PL/pgSQL | Laravel Controllers + Services + Eloquent |
| الجداول والمهاجرات | Supabase SQL Migrations | Laravel Migrations + Seeders |
| سجل التعديلات (audit) | PostgreSQL Triggers | Laravel Observers / Model Events |
| رفع الملفات والصور | Supabase Storage | Laravel Filesystem (S3/Local) |
| الإشعارات اللحظية | Supabase Realtime | Laravel Reverb + Echo |
| المهام المجدولة | Vercel Cron | Laravel Schedule + Cron |
| تخزين مؤقت (cache) | React cache + Supabase | Laravel Cache (Redis/Memcached/Database) |
| اختبار تلقائي | غير موجود بشكل واضح | PHPUnit + Pest + Laravel Dusk |
| توثيق API | غير موجود | Laravel Sanctum + Postman / Swagger |

---

## 4. المدة الواقعية لإعادة بناء الباك إند بلارافيل

النظام ERP كبير ومعقد (أكثر من 20 وحدة فرعية، dozens من الجداول، منطق معقد في المخزون والبيع والإنتاج والحسابات).

| حجم الفريق | المدة المتوقعة لبناء 핵 النظام | ملاحظات |
|---|---|---|
| مطور واحد بدوام كامل | 4 – 6 أشهر | بناء API + مصادقة + صلاحيات + الوحدات الأساسية |
| فريق صغير (مطوران + واجهة أمامية) | 2 – 3 أشهر | تسريع التطوير وتقسيم المهام |
| فريق متوسط (3–4 مطورين) | 6 – 8 أسابيع للنواة | بالإضافة لشهر للنقل واختبار القبول (UAT) |

**ملحوظة:** هذه المدة لبناء النواة فقط. نقل البيانات الفعلية من Supabase، اختبار القبول من المستخدم، تدريب الفريق، والنشر التشغيلي يحتاج شهراً إلى شهرين إضافيين.

---

## 5. استراتيجية الترحيل المقترحة (لتقليل المخاطرة)

بدلاً من "الإيقاف الكامل وإعادة البناء من الصفر"، نوصي بالترحيل التدريجي:

1. **المرحلة الأولى (Month 1):** إعداد بيئة لارافيل، بناء مصادقة المستخدمين والصلاحيات (Gates/Policies)، وربطها بقاعدة بيانات Postgres جديدة أو نفسها.
2. **المرحلة الثانية (Month 2–3):** نقل وحدات بسيطة أولاً (الإعدادات، المواقع، المستخدمين)، ثم الأصناف والمخزون.
3. **المرحلة الثالثة (Month 4–5):** نقل الوحدات المعقدة (POS، الإنتاج، التحويلات، الحسابات، الطلبات).
4. **المرحلة الرابعة (الشهر الأخير):** اختبار شامل، نقل البيانات التاريخية، تشغيل النظام الموازي (parallel run)، ثم التبديل النهائي.

بهذه الطريقة، يظل النظام الحالي يعمل أثناء بناء النظام الجديد، ولا يوجد توقف في العمل.

---

## 6. المخاطر الصادقة التي يجب إدراكها (للمهندس والإدارة)

- **فقدان مزايا Supabase الجاهزة:** RLS، Auth، Realtime، Storage ستحتاج لبنائها أو استبدالها بحزم لارافيل مناسبة.
- **إدارة الخادم تقع على عاتق الفريق:** مع فيريل + Supabase لا تدير خادم. مع لارافيل تصبح مسؤول عن التحديثات الأمنية، النسخ الاحتياطي، والمراقبة.
- **إعادة كتابة المنطق:** ليس "ترحيلاً" بل "إعادة بناء" لـ API والصلاحيات والمنطق، مما يعني التوقف عن إضافة ميزات جديدة لبضعة أشهر أثناء إعادة البناء.

---

## 7. التوصية النهائية

نوصي بإعادة بناء الباك إند على **PHP Laravel** في الحالات التالية:
- إذا كانت تكلفة Supabase/Vercel أصبحت مرتفعة ولا تناسب الميزانية.
- إذا طُلب من الشركة أن يكون الكود على خوادمها الخاصة وبتقنية PHP.
- إذا كانت هناك حاجة إلى سيطرة كاملة على البنية التحتية والبيانات.
- إذا كان هناك صعوبة في إيجاد مطورين للـ stack الحالي (Next.js + Supabase).

**بديل أكثر مرونة:** الاحتفاظ بـ Next.js كواجهة أمامية، وبناء API بلارافيل على مراحل (module by module) مع الاستعانة بـ Supabase مؤقتاً لقاعدة البيانات والمصادقة، ثم استبدالها تدريجياً. هذا يخفض المخاطرة ولا يتوقف عن تسليم الميزات.

---

## 8. ملخص تنفيذي للإدارة

| البند | القيمة |
|---|---|
| التقنية المقترحة للباك إند | PHP Laravel (إطار عمل حديث، مفتوح المصدر) |
| قاعدة البيانات المقترحة | PostgreSQL (نفسها، مع Eloquent instead of Supabase client) |
| المدة المتوقعة (فريق صغير) | 2 – 3 أشهر للنواة، 4 – 6 أشهر شامل النقل والاختبار |
| التكلفة المتوقعة | تكلفة خادم VPS ثابت (أقل من Supabase على المدى الطويل) |
| المخاطرة | متوسطة (إعادة بناء، وليس ترحيل بسيط) |
| التوصية | transición تدريجية unit by unit مع الاحتفاظ بالواجهة الأمامية الحالية |


---

## 9. ملحق تقني: أمثلة كود لارافيل مطابقة للنظام الحالي

يوضح هذا الجزء كيف تتم ترجمة مكونات النظام الحالي إلى لارافيل، كمرجع مباشر للمهندس عند البدء في التنفيذ.

### 9.1 هيكل المجلدات المقترح

```
app/
  Http/
    Controllers/Api/
      V1/
        AuthController.php
        UserController.php
        ItemController.php
        StockController.php
        PosController.php
        OrderController.php
        PurchaseController.php
        AccountController.php
        TransferController.php
        ProductionController.php
    Middleware/
      CheckPermission.php
      CheckTenant.php
    Resources/
      Json/
        UserResource.php
        ItemResource.php
        StockResource.php
  Models/
    User.php
    Profile.php
    Permission.php
    Grant.php
    Location.php
    Item.php
    Box.php
    Order.php
    PosShift.php
    PurchaseOrder.php
    AccountEntry.php
  Policies/
    UserPolicy.php
    ItemPolicy.php
    StockPolicy.php
    OrderPolicy.php
  Services/
    StockService.php
    PosService.php
    OrderService.php
  Repositories/
    EloquentItemRepository.php
database/
  migrations/
    create_profiles_table.php
    create_permissions_table.php
    create_grants_table.php
    create_locations_table.php
    create_items_table.php
    create_boxes_table.php
    ...
  seeders/
    PermissionsSeeder.php
    RolesSeeder.php
routes/
  api.php
  web.php
config/
  permissions.php
```

### 9.2 مثال على الموديل والمايغريشن (المستخدمين والصلاحيات)

**الموديل `Profile`:**
```php
namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class Profile extends Authenticatable
{
    use Notifiable;

    protected $fillable = ['name', 'phone', 'pin', 'is_owner', 'active', 'home_loc'];

    protected $casts = [
        'is_owner' => 'boolean',
        'active' => 'boolean',
    ];

    public function grants()
    {
        return $this->hasMany(Grant::class);
    }

    public function hasPermission(string $perm): bool
    {
        if ($this->is_owner) {
            return true;
        }

        return $this->grants()
            ->where('perm', $perm)
            ->where(function ($q) {
                $q->whereNull('until')
                  ->orWhere('until', '>=', today());
            })
            ->exists();
    }
}
```

**المايغريشن `create_profiles_table`:**
```php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('profiles', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name')->default('');
            $table->string('phone')->nullable();
            $table->string('pin')->nullable();
            $table->boolean('is_owner')->default(false);
            $table->boolean('active')->default(true);
            $table->string('home_loc')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('profiles');
    }
};
```

### 9.3 مثال على الـ Policy للصلاحيات (بديل RLS في Supabase)

```php
namespace App\Policies;

use App\Models\Profile;
use App\Models\Item;

class ItemPolicy
{
    public function view(Profile $user): bool
    {
        return $user->is_owner || $user->hasPermission('stock.view');
    }

    public function edit(Profile $user): bool
    {
        return $user->is_owner || $user->hasPermission('items.edit');
    }

    public function delete(Profile $user): bool
    {
        return $user->is_owner || $user->hasPermission('items.edit');
    }
}
```

**تسجيل الـ Policy في `AuthServiceProvider`:**
```php
protected $policies = [
    Item::class => ItemPolicy::class,
    Order::class => OrderPolicy::class,
    Stock::class => StockPolicy::class,
];
```

### 9.4 مثال على الـ Controller مع التحقق من الصلاحية

```php
namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Item;
use App\Http\Resources\ItemResource;
use App\Services\ItemService;
use Illuminate\Http\Request;

class ItemController extends Controller
{
    protected $itemService;

    public function __construct(ItemService $itemService)
    {
        $this->itemService = $itemService;
    }

    public function index(Request $request)
    {
        $this->authorize('view', Item::class);
        $items = $this->itemService->getAll();
        return ItemResource::collection($items);
    }

    public function store(Request $request)
    {
        $this->authorize('edit', Item::class);
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'unit' => 'required|in:piece,weight',
            'family_id' => 'nullable|exists:families,id',
            'scale_plu' => 'nullable|digits:5',
            'shelf_days' => 'nullable|integer|min:0',
        ]);

        $item = $this->itemService->create($validated);
        return new ItemResource($item);
    }

    public function update(Request $request, Item $item)
    {
        $this->authorize('edit', $item);
        $item = $this->itemService->update($item, $request->validated());
        return new ItemResource($item);
    }
}
```

### 9.5 مثال على المسارات (API Routes)

```php
use App\Http\Controllers\Api\V1\ItemController;
use App\Http\Controllers\Api\V1\AuthController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    // المصادقة
    Route::post('login', [AuthController::class, 'login']);
    Route::post('logout', [AuthController::class, 'logout'])->middleware('auth:sanctum');

    // الموارد المحمية بالصلاحيات
    Route::middleware(['auth:sanctum'])->group(function () {
        Route::apiResource('items', ItemController::class)->except(['create', 'edit']);
        Route::middleware('can:edit,item')->put('items/{item}', [ItemController::class, 'update']);
    });
});
```

### 9.6 مثال على الـ Service لمنطق المخزون (بديل RPC في Supabase)

```php
namespace App\Services;

use App\Models\Box;
use App\Models\Transfer;
use App\Models\Profile;
use Illuminate\Support\Facades\DB;

class StockService
{
    public function checkBox(int $sn, string $locationId, Profile $user): array
    {
        if (!$user->hasPermission('stock.view')) {
            return ['ok' => false, 'error' => 'ليس لديك صلاحية'];
        }

        $box = Box::with('item')->where('sn', $sn)->first();

        if (!$box) {
            return ['ok' => false, 'error' => "العلبة #{$sn} غير مسجلة"];
        }

        if ($box->status !== 'stock') {
            return ['ok' => false, 'error' => "العلبة #{$sn} حالتها {$box->status}"];
        }

        if ($box->location_id !== $locationId) {
            return ['ok' => false, 'error' => "العلبة #{$sn} ليست في هذا الموقع"];
        }

        if ($box->expires_at && $box->expires_at->isPast()) {
            return ['ok' => false, 'error' => "العلبة #{$sn} صلاحيتها انتهت"];
        }

        return [
            'ok' => true,
            'box' => [
                'sn' => $box->sn,
                'item' => $box->item?->name,
                'weight' => $box->weight,
                'unit' => $box->item?->unit,
            ],
        ];
    }

    public function sendTransfer(array $data, Profile $user): array
    {
        if (!$user->hasPermission('stock.edit')) {
            return ['ok' => false, 'error' => 'ليس لديك صلاحية'];
        }

        return DB::transaction(function () use ($data, $user) {
            $transfer = Transfer::create([
                'from_location' => $data['from'],
                'to_location' => $data['to'],
                'reason' => $data['reason'] ?? null,
                'note' => $data['note'] ?? null,
                'created_by' => $user->id,
                'status' => 'pending',
            ]);

            Box::whereIn('sn', $data['boxes'])
                ->where('location_id', $data['from'])
                ->where('status', 'stock')
                ->update([
                    'status' => 'transit',
                    'transfer_id' => $transfer->id,
                ]);

            return ['ok' => true, 'id' => $transfer->id];
        });
    }
}
```

### 9.7 مقارنة سريعة: Supabase RPC vs لارافيل Service

| العملية | Supabase (الحالي) | لارافيل (المقترح) |
|---|---|---|
| البيع في نقطة البيع | `pos_sale` RPC في PostgreSQL | `PosService::sell()` في PHP |
| نقل علب بين مخازن | `transfer_boxes` RPC | `StockService::sendTransfer()` |
| تغيير حالة طلب | `order_status` RPC | `OrderService::updateStatus()` |
| منح صلاحية لمستخدم | `secure_grant` RPC | `UserService::grantPermission()` + Policy |
| فحص صلاحية | `has_perm()` SQL دالة | `$user->hasPermission()` في موديل PHP |

### 9.8 خطوات البدء الفورية للمهندس

1. تثبيت لارافيل: `composer create-project laravel/laravel byraslan-api`
2. إعداد قاعدة بيانات PostgreSQL بنفس هيكل Supabase الحالي (أو استخدام نفس قاعدة البيانات مؤقتاً).
3. نشر مايجريشنز لجداول: `profiles`, `permissions`, `grants`, `locations`, `items`, `boxes`.
4. إنشاء الـ Seeder للبيانات الأولية (الصلاحات، المواقع، الأدوار الجاهزة).
5. إعداد Sanctum للمصادقة: `php artisan install:api`
6. بناء أول API (`items`, `users`) واختباره بواسطة Postman قبل نقل الوحدات المعقدة.

---

**ملف مرفق:** هذا المستند مرجع فني للمناقشة مع المهندس قبل اتخاذ قرار التحويل. يمكن تخصيص الجدول الزمني بناءً على حجم الفريق المتاح والميزانية المخصصة.
