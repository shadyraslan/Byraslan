/** قايمة السيستم: كل قسم ليه صفحة رئيسية (/sec/id) بأيقوناته وأرقامه ورسومه، وكل رابط بالصلاحيات اللي تفتحه (فاضي = أي موظف). المالك بيشوف كله. */
export type NavLink = { href: string; label: string; icon: string; color: string; perms?: string[] };
export type NavGroup = { id: string; title: string; icon: string; color: string; links: NavLink[] };

export const NAV: NavGroup[] = [
  { id: "live", title: "لايف", icon: "reports", color: "#e11d48", links: [
    { href: "/live", label: "لايف: المبيعات والفلوس والإنتاج الآن", icon: "reports", color: "#e11d48", perms: ["acc.view", "pos.shift", "money.view", "prod.orders", "prod.pack", "stock.view", "stock.waste", "hr.attendance"] },
  ] },
  { id: "chat", title: "المحادثات", icon: "chat", color: "#16a34a", links: [
    { href: "/chat", label: "المحادثات (فردي وجروبات)", icon: "chat", color: "#16a34a" },
  ] },
  { id: "projects", title: "المشاريع", icon: "reports", color: "#0f766e", links: [
    { href: "/calendar", label: "تقويمي ومهامي", icon: "calendar", color: "#ca8a04" },
    { href: "/projects", label: "المشاريع وشغلي", icon: "reports", color: "#0f766e" },
    { href: "/projects/calendar", label: "تقويم المشاريع", icon: "calendar", color: "#7c3aed" },
    { href: "/projects/people", label: "متابعة الناس في المشاريع", icon: "hr", color: "#e11d48" },
  ] },
  { id: "cs", title: "خدمة العملاء", icon: "chat", color: "#16a34a", links: [
    { href: "/cs", label: "الرسايل والتذاكر", icon: "chat", color: "#16a34a", perms: ["cs.agent", "cs.manage"] },
    { href: "/cs/new", label: "طلب أو حجز جديد", icon: "phone", color: "#059669", perms: ["cs.agent", "orders.handle"] },
    { href: "/cs/orders", label: "متابعة الطلبات وتعديل الحجوزات", icon: "search", color: "#0ea5e9", perms: ["cs.agent", "orders.handle"] },
    { href: "/cs/customers", label: "العملاء", icon: "hr", color: "#7c3aed", perms: ["cs.agent", "orders.handle"] },
    { href: "/cs/balances", label: "أرصدة العملاء والتعويضات", icon: "money", color: "#16a34a", perms: ["cs.agent", "orders.handle", "acc.view", "cust.settle", "comp.money"] },
    { href: "/credit", label: "حسابات الآجل (جملة وشركات)", icon: "wallet", color: "#2563eb", perms: ["credit.view", "credit.open", "credit.collect"] },
    { href: "/loyalty", label: "نقاط العملاء", icon: "star", color: "#ca8a04", perms: ["loyalty.edit", "loyalty.adjust", "cs.agent"] },
    { href: "/complaints", label: "الشكاوى والتعويضات", icon: "warning", color: "#e11d48", perms: ["orders.handle", "cs.agent", "complaints.add", "complaints.resolve", "complaints.close"] },
  ] },
  { id: "orders", title: "الطلبات والتوصيل", icon: "app", color: "#0ea5e9", links: [
    { href: "/dispatch", label: "ديسباتشر السوبر ماركت الخاص بنا", icon: "box", color: "#f97316", perms: ["orders.dispatch", "orders.handle"] },
    { href: "/orders", label: "طلبات الأونلاين", icon: "orders", color: "#0ea5e9", perms: ["orders.handle"] },
    { href: "/riders", label: "الطيارين وكاشهم", icon: "orders", color: "#7c3aed", perms: ["riders.manage", "riders.settle", "orders.handle", "acc.view", "tudzi.manage"] },
    { href: "/bookings", label: "تقارير الحجوزات", icon: "calendar", color: "#7c3aed", perms: ["orders.handle", "orders.booking", "cs.agent"] },
    { href: "/zones", label: "التوصيل (المسافة ومكان الفروع)", icon: "map", color: "#0891b2", perms: ["settings.edit"] },
    { href: "/notify", label: "إشعارات ورسايل العملاء", icon: "bell", color: "#f59e0b", perms: ["notify.send"] },
  ] },
  { id: "branches", title: "الفروع والكاشير", icon: "store", color: "#16a34a", links: [
    { href: "/cashier", label: "الكاشير", icon: "pos", color: "#16a34a", perms: ["pos.sell"] },
    { href: "/reports-center", label: "مركز التقارير (مقارنة الفروع، الأكتر مبيعًا، الشكاوى، الطلب المفقود، الثلاجات)", icon: "reports", color: "#ca8a04", perms: ["reports.branch", "reports.all"] },
    { href: "/sales", label: "المبيعات بالتفصيل (يوماً بيوم، كل طلب)", icon: "reports", color: "#4f46e5", perms: ["pos.shift", "acc.view"] },
    { href: "/returns", label: "تقرير المرتجعات (مرتجع من المبيعات)", icon: "reports", color: "#e11d48", perms: ["pos.return", "pos.shift", "acc.view"] },
    { href: "/prices", label: "الأسعار", icon: "tag", color: "#059669", perms: ["prices.edit"] },
    { href: "/prices/compare", label: "مقارنة الأسعار", icon: "tag", color: "#0f766e", perms: ["prices.compare", "prices.edit"] },
    { href: "/offers", label: "العروض والبروموكود", icon: "star", color: "#e11d48", perms: ["promo.edit", "prices.edit"] },
    { href: "/offers/ranking", label: "ترتيب المنتجات في التطبيق", icon: "star", color: "#7c3aed", perms: ["app.ranking"] },
    { href: "/offers/campaigns", label: "مهرجانات التخفيضات", icon: "tag", color: "#ea580c", perms: ["promo.edit", "promo.approve", "promo.colors", "labels.hang", "pos.shift", "prices.edit"] },
  ] },
  { id: "factory", title: "المصنع والمخزون", icon: "factory", color: "#dc2626", links: [
    { href: "/wholesale", label: "طلبيات الجملة", icon: "truck", color: "#0369a1", perms: ["wholesale.orders", "prod.orders"] },
    { href: "/production/plan", label: "خطة الإنتاج (من طلبات الفروع)", icon: "factory", color: "#7c2d12", perms: ["prod.orders", "stock.view", "trips.load"] },
    { href: "/production/recipes", label: "الوصفات وتكلفة الإنتاج", icon: "factory", color: "#9a3412", perms: ["items.edit", "prod.orders", "acc.pnl"] },
    { href: "/production", label: "أوامر الإنتاج", icon: "orders", color: "#b91c1c", perms: ["prod.orders"] },
    { href: "/station", label: "تابلت الغرف", icon: "factory", color: "#ea580c", perms: ["prod.orders"] },
    { href: "/pack", label: "محطة التغليف", icon: "box", color: "#dc2626", perms: ["prod.pack"] },
    { href: "/station/store", label: "التسكين", icon: "box", color: "#0891b2", perms: ["stock.putaway", "prod.pack", "stock.edit"] },
    { href: "/trips", label: "تحميل العربيات", icon: "truck", color: "#0891b2", perms: ["trips.load"] },
    { href: "/fleet", label: "العربيات: سولار وزيت وصيانة وحرارة", icon: "truck", color: "#0e7490", perms: ["fleet.manage", "trips.load", "stock.view"] },
    { href: "/stock", label: "المخزون", icon: "stock", color: "#d97706", perms: ["stock.view"] },
    { href: "/stock/stores", label: "مخازن المصنع", icon: "stock", color: "#0891b2", perms: ["stock.view", "stock.edit"] },
    { href: "/stock/market", label: "كميات السوبر ماركت", icon: "stock", color: "#65a30d", perms: ["market.stock", "stock.view", "stock.adjust", "partner.manage", "partner.upload"] },
    { href: "/stock/cold", label: "الثلاجات والفريزرات (رصيد كل واحدة)", icon: "stock", color: "#0891b2", perms: ["stock.view", "stock.count", "cold.units"] },
    { href: "/stock/count", label: "الجرد", icon: "count", color: "#0d9488", perms: ["stock.count", "stock.adjust", "stock.view"] },
    { href: "/transfers", label: "التحويلات", icon: "transfer", color: "#7c3aed", perms: ["stock.view", "stock.edit"] },
    { href: "/stock/dispose", label: "هالك وتبرعات", icon: "trash", color: "#dc2626", perms: ["stock.waste"] },
    { href: "/stock/expiry", label: "الصلاحية (منتهية / قاربت)", icon: "warning", color: "#dc2626", perms: ["stock.view", "stock.waste", "stock.donate"] },
    { href: "/stock/expiry/raw", label: "صلاحية الخامات", icon: "warning", color: "#b45309", perms: ["stock.view", "stock.waste", "purchase.edit", "prod.orders"] },
    { href: "/stock/low", label: "النواقص (تحت الحد الأدنى)", icon: "stock", color: "#d97706", perms: ["stock.view", "prod.orders"] },
    { href: "/stock/replenish", label: "طلبات الفروع (أوتوماتيك + يدوي)", icon: "truck", color: "#0d9488", perms: ["stock.view", "prod.orders", "trips.load", "replenish.manage", "replenish.approve", "replenish.request"] },
    { href: "/boxes", label: "تتبّع العلبة", icon: "search", color: "#0891b2", perms: ["stock.view"] },
    { href: "/trace", label: "التتبّع باللوط (من المورد للعميل)", icon: "search", color: "#0e7490", perms: ["stock.view", "prod.orders", "stock.recall"] },
  ] },
  { id: "purchasing", title: "المشتريات", icon: "purchase", color: "#7c3aed", links: [
    { href: "/purchasing", label: "أوامر التوريد والاستلام", icon: "purchase", color: "#7c3aed" },
    { href: "/purchasing/specs", label: "كارت الصنف", icon: "count", color: "#9333ea" },
    { href: "/purchasing/suppliers", label: "الموردين", icon: "partner", color: "#0d9488" },
    { href: "/overrides", label: "التجاوزات", icon: "shield", color: "#e11d48" },
  ] },
  { id: "partner", title: "الماركت الشريك", icon: "partner", color: "#0d9488", links: [
    { href: "/partner", label: "الشركاء والفروع والخصومات", icon: "partner", color: "#0d9488", perms: ["partner.manage", "partner.upload", "partner.settle", "partner.dispatch"] },
    { href: "/partner/upload", label: "رفع ملف الصبح", icon: "upload", color: "#65a30d", perms: ["partner.upload"] },
    { href: "/partner/dispatch", label: "ديسباتشر الماركت الشريك", icon: "box", color: "#ea580c", perms: ["partner.dispatch", "partner.manage"] },
    { href: "/partner/account", label: "الحساب الجاري والمطابقة", icon: "wallet", color: "#2563eb", perms: ["partner.settle", "acc.view"] },
  ] },
  { id: "accounts", title: "الحسابات", icon: "accounts", color: "#2563eb", links: [
    { href: "/accounts", label: "الملخص اليومي", icon: "reports", color: "#2563eb", perms: ["acc.view"] },
    { href: "/accounts/money", label: "الخزن والحسابات (خزن، بنوك، محافظ، ماكينات)", icon: "wallet", color: "#0f766e", perms: ["money.view", "money.move", "money.manage"] },
    { href: "/accounts/my-payments", label: "مصروفاتي (المؤسس) والترحيل", icon: "wallet", color: "#b45309", perms: ["acc.founder", "acc.post", "acc.close"] },
    { href: "/accounts/expenses", label: "المصروفات", icon: "wallet", color: "#1d4ed8", perms: ["acc.view", "acc.post", "acc.approve"] },
    { href: "/accounts/suppliers", label: "حسابات الموردين", icon: "partner", color: "#0f766e", perms: ["acc.view", "acc.pay"] },
    { href: "/accounts/ledger", label: "كارت الحساب (مورد/موظف/شريك/عميل)", icon: "scroll", color: "#7c3aed", perms: ["acc.view", "hr.pay", "partner.settle", "purchase.edit", "acc.pay", "cs.agent", "credit.view", "credit.collect"] },
    { href: "/credit", label: "حسابات الآجل والمتأخرات", icon: "wallet", color: "#2563eb", perms: ["credit.view", "credit.open", "credit.collect"] },
    { href: "/accounts/gl", label: "الدفتر العام (ميزان المراجعة، الميزانية، قائمة الدخل، القيود)", icon: "scroll", color: "#1e40af", perms: ["acc.view"] },
    { href: "/accounts/boxes", label: "ربح العلبة وأمر الإنتاج", icon: "reports", color: "#15803d", perms: ["acc.view", "acc.pnl", "prod.orders"] },
    { href: "/accounts/pnl", label: "الأرباح والخسائر وتقارير الفروع", icon: "reports", color: "#16a34a", perms: ["acc.view", "acc.pnl"] },
    { href: "/accounts/below-cost", label: "بيع أقل من التكلفة (أسعار وعروض ومبيعات)", icon: "tag", color: "#dc2626", perms: ["acc.view", "acc.pnl", "prices.edit", "promo.approve"] },
    { href: "/accounts/promo-costs", label: "مصروفات العروض والهدايا والتعويضات", icon: "tag", color: "#db2777", perms: ["acc.view", "acc.pnl"] },
    { href: "/statistics", label: "تقارير وإحصائيات النظام (رسوم + تصدير)", icon: "reports", color: "#0ea5e9", perms: ["acc.view", "pos.shift", "orders.handle", "stock.view", "prod.orders", "prod.pack", "trips.load", "purchase.edit", "stock.edit"] },
    { href: "/shifts", label: "تقارير الورديات (المالك)", icon: "money", color: "#0f766e", perms: ["owner.only"] },
    { href: "/cancellations", label: "الإلغاءات وأسبابها", icon: "reports", color: "#dc2626", perms: ["cancels.view"] },
    { href: "/statistics/items", label: "نصيب كل صنف ومنحناه على السنة", icon: "reports", color: "#0284c7", perms: ["acc.view", "acc.pnl"] },
  ] },
  { id: "items", title: "الأصناف", icon: "items", color: "#ca8a04", links: [
    { href: "/items", label: "الأصناف والعائلات", icon: "items", color: "#ca8a04", perms: ["items.edit"] },
    { href: "/items/merges", label: "مطابقة الأصناف (ملف الأسعار)", icon: "items", color: "#0891b2", perms: ["items.edit"] },
    { href: "/items/photos", label: "مراجعة صور الأصناف", icon: "items", color: "#0891b2", perms: ["items.edit"] },
    { href: "/items/google", label: "صور الأصناف", icon: "items", color: "#0891b2", perms: ["items.edit"] },
    { href: "/items/import", label: "رفع وتنزيل إكسل", icon: "upload", color: "#65a30d", perms: ["items.edit"] },
    { href: "/items/labels", label: "ملصقات الباركود والأسعار", icon: "tag", color: "#0d0d0d", perms: ["prices.edit", "items.edit", "pos.shift"] },
    { href: "/items/unknown", label: "باركودات غير معروفة", icon: "search", color: "#e11d48", perms: ["items.edit", "pos.shift"] },
  ] },
  { id: "hr", title: "الموظفين", icon: "hr", color: "#db2777", links: [
    { href: "/hr", label: "الحضور اليوم", icon: "finger", color: "#db2777", perms: ["hr.view", "hr.attendance"] },
    { href: "/hr/hours", label: "الساعات والأيام", icon: "clock", color: "#9333ea" },
    { href: "/hr/shifts", label: "الورديات والأذون", icon: "shifts", color: "#0891b2" },
    { href: "/hr/rest-days", label: "أيام الراحة المرنة", icon: "shifts", color: "#0f766e" },
    { href: "/hr/shift-templates", label: "الورديات الثابتة", icon: "shifts", color: "#0e7490", perms: ["hr.shifts", "hr.view"] },
    { href: "/hr/attendance-rules", label: "قواعد الحضور (المواعيد والمكان)", icon: "pin", color: "#be185d", perms: ["hr.shifts", "hr.view"] },
    { href: "/hr/leaves", label: "الإجازات والسلف", icon: "calendar", color: "#16a34a", perms: ["hr.view", "hr.leaves"] },
    { href: "/hr/days", label: "أيام الإجازة والرسمية", icon: "star", color: "#f59e0b", perms: ["hr.view", "hr.days"] },
    { href: "/hr/payroll", label: "المرتبات", icon: "tag", color: "#059669", perms: ["hr.view", "hr.pay"] },
    { href: "/hr/appraisals", label: "تقييم الأداء", icon: "star", color: "#ea580c" },
    { href: "/hr/custody", label: "العهد النقدية", icon: "wallet", color: "#2563eb", perms: ["col.adv", "col.approve", "acc.view"] },
    { href: "/hr/assets", label: "العهد العينية", icon: "box", color: "#0d9488", perms: ["hr.assets", "hr.settle"] },
    { href: "/hr/penalties", label: "الجزاءات", icon: "warning", color: "#e11d48" },
    { href: "/hr/staffdocs", label: "الشهادات والمستندات", icon: "file", color: "#0891b2", perms: ["hr.staffdocs", "hr.view"] },
    { href: "/hr/presence", label: "تأكيد التواجد", icon: "pin", color: "#7c3aed" },
    { href: "/hr/settle", label: "مخالصة نهاية الخدمة", icon: "scroll", color: "#475569", perms: ["hr.settle", "hr.pay"] },
    { href: "/hr/requests", label: "الاعتراضات والأوراق", icon: "file", color: "#475569", perms: ["hr.pay", "hr.docs"] },
    { href: "/hr/messages", label: "رسايل الموظفين", icon: "mail", color: "#0ea5e9", perms: ["hr.messages"] },
    { href: "/hr/policy", label: "نص اللايحة", icon: "scroll", color: "#7c3aed", perms: ["hr.view", "settings.edit"] },
    { href: "/hr/rules", label: "اللايحة والأرصدة (الأرقام)", icon: "settings", color: "#525252", perms: ["settings.edit"] },
  ] },
  { id: "setup", title: "الإعداد", icon: "settings", color: "#525252", links: [
    { href: "/users", label: "الموظفين والصلاحيات", icon: "key", color: "#475569", perms: ["users.manage", "users.delete"] },
    { href: "/users/report", label: "تقرير الصلاحيات", icon: "reports", color: "#475569", perms: ["users.manage"] },
    { href: "/locations", label: "المواقع والفروع", icon: "pin", color: "#059669", perms: ["stock.edit", "settings.edit"] },
    { href: "/settings", label: "الإعدادات", icon: "settings", color: "#525252", perms: ["settings.edit"] },
    { href: "/settings/payments", label: "حسابات الدفع (إنستاباي والمحافظ)", icon: "settings", color: "#525252", perms: ["settings.edit"] },
  ] },
];

/** أطول رابط بيطابق الصفحة الحالية (أو صفحة القسم نفسه) */
export function activeLink(path: string, groups: NavGroup[]) {
  let best: { g: NavGroup; l: NavLink | null } | null = null;
  for (const g of groups) {
    if (path === `/sec/${g.id}`) return { g, l: null };
    for (const l of g.links)
      if ((path === l.href || path.startsWith(l.href + "/")) && (!best || !best.l || l.href.length > best.l.href.length)) best = { g, l };
  }
  return best;
}
