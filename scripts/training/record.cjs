// تسجيل فيديوهات التدريب من الـ ERP نفسه: Playwright بيدخل بحساب التدريب، يمشي الخطوات، ويحط ترجمة بالمصري تحت الشاشة.
// كل خطوة = صورة (أو كذا صورة للكتابة) ومدة، وفي الآخر ffmpeg بيعمل منها MP4 واحد.
// الاستخدام: BASE=https://byraslan.vercel.app TRAIN_USER=... TRAIN_PW=... node record.cjs v1
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const BASE = process.env.BASE || 'https://byraslan.vercel.app';
const which = process.argv[2] || 'v1';
const out = path.resolve(process.env.OUT || 'out'); fs.mkdirSync(path.join(out, which), { recursive: true });
const frames = []; let n = 0;

async function shot(p, sec) {
  const f = path.join(out, which, String(n++).padStart(4, '0') + '.jpg');
  await p.screenshot({ path: f, type: 'jpeg', quality: 92 });
  frames.push({ f, sec });
}
// الترجمة تحت + تحديد العنصر اللي بنتكلم عنه
async function cap(p, text, sel) {
  await p.evaluate(({ text, sel }) => {
    let c = document.getElementById('__cap');
    if (!c) { c = document.createElement('div'); c.id = '__cap'; document.body.appendChild(c); }
    c.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:14px;pointer-events:none;z-index:2147483647;max-width:88vw;background:rgba(10,10,10,.88);color:#fff;font:700 24px/1.55 Cairo,Tahoma,sans-serif;padding:12px 26px;border-radius:16px;border:2px solid #F5C800;direction:rtl;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.35);white-space:pre-line';
    c.textContent = text; c.style.display = text ? 'block' : 'none';
    document.querySelectorAll('.__hl').forEach((e) => e.remove());
    if (sel) {
      // يدعم 'selector:has-text("كلام")' زي Playwright
      let el = null; const m = sel.match(/^(.*):has-text\("(.*)"\)$/);
      try { el = m ? [...document.querySelectorAll(m[1] || '*')].find((x) => x.textContent.includes(m[2])) : document.querySelector(sel); } catch (e) { el = null; }
      if (el) { el.scrollIntoView({ block: 'center', inline: 'center' }); const r = el.getBoundingClientRect(); const h = document.createElement('div'); h.className = '__hl';
        h.style.cssText = `position:fixed;left:${r.left - 8}px;top:${r.top - 8}px;width:${r.width + 16}px;height:${r.height + 16}px;border:4px solid #F5C800;border-radius:14px;box-shadow:0 0 0 9999px rgba(0,0,0,.28);z-index:2147483646;pointer-events:none`; document.body.appendChild(h); }
    }
  }, { text, sel });
}
async function clearHl(p) { await p.evaluate(() => document.querySelectorAll('.__hl').forEach((e) => e.remove())); }
async function card(p, title, sub, sec = 4) {
  await p.setContent(`<html dir="rtl"><head><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@600;800&display=swap" rel="stylesheet"></head><body style="margin:0;height:100vh;display:grid;place-items:center;background:#111;font-family:Cairo,Tahoma,sans-serif">
    <div style="text-align:center"><div style="display:inline-block;background:#F5C800;color:#111;font-weight:800;border-radius:999px;padding:6px 22px;font-size:22px">باي رسلان · تدريب</div>
    <div style="color:#fff;font-size:54px;font-weight:800;margin-top:22px">${title}</div><div style="color:#F5C800;font-size:28px;margin-top:10px;font-weight:600">${sub}</div></div></body></html>`);
  await p.waitForTimeout(1500); await shot(p, sec);
}
async function go(p, url) { await p.goto(BASE + url, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {}); await p.waitForTimeout(2500); }
async function typeIn(p, sel, text, masked) {
  await p.click(sel); let cur = '';
  for (let i = 0; i < text.length; i += 2) { cur = text.slice(0, i + 2); await p.fill(sel, cur); await shot(p, 0.22); }
}

const VIDEOS = {
  // إدارة المشاريع — للكوردينيتور: يفتح مشروع، يوزّع، يتابع، ويقفل
  async vpm1(p) {
    const T = async (fn) => { try { await fn(); } catch (e) { console.log('step skipped:', String(e).split('\n')[0]); for (let i = 0; i < 2 && await p.locator('.pm-sh').count(); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(500); } await clearHl(p); } };
    p.setDefaultTimeout(12000);
    const iso = (d) => new Date(Date.now() + d * 864e5 + 2 * 3600e3).toISOString().slice(0, 10);
    await card(p, 'إدارة المشاريع', 'فيديو الكوردينيتور — تفتح مشروع وتوزّعه وتتابعه لحد ما يخلص', 5);
    await go(p, '/login');
    await cap(p, 'ادخل السيستم باسم المستخدم والرقم السري بتوعك', 'input[autocomplete=username]'); await shot(p, 3);
    await clearHl(p); await typeIn(p, 'input[autocomplete=username]', process.env.TRAIN_USER);
    await typeIn(p, 'input[type=password]', process.env.TRAIN_PW, true); await cap(p, '');
    await Promise.all([p.waitForURL((u) => !String(u).includes('/login'), { timeout: 60000 }).catch(() => {}), p.click('button.btn.pri')]);
    await p.waitForTimeout(3000);
    await go(p, '/projects');
    await cap(p, 'من القايمة: «المشاريع». دي الصفحة اللي هتعيش فيها كل يوم'); await shot(p, 5);
    await T(async () => { await cap(p, 'فوق: «شغلي» — كل حاجة مطلوبة منك أنت، مترتبة بالميعاد.\n«الأسبوع ده» و«متأخر» و«الكل»', '.chips'); await shot(p, 6); });
    await T(async () => { await cap(p, 'وتحت: كروت المشاريع — كل كارت فيه نسبة الإنجاز واللي متأخر فيه', '.pc'); await shot(p, 5); });
    await T(async () => { await cap(p, '«📅 التقويم» و«👥 الناس» — هنرجعلهم في الآخر', 'a[href="/projects/calendar"]'); await shot(p, 4); });

    // ===== فتح مشروع =====
    await clearHl(p);
    await cap(p, 'نفتح مشروع جديد: دوس «＋ مشروع جديد»', 'button.b.y'); await shot(p, 3.5);
    await clearHl(p); await cap(p, ''); await p.locator('button.b.y').first().click(); await p.waitForTimeout(1200);
    await cap(p, 'الفتح ٣ خطوات: الأساسيات ← الفريق ← الخطة'); await shot(p, 4);
    const sh = '.pm-sh .sh-bd';
    await T(async () => { await cap(p, 'اسم المشروع — واضح وقصير', `${sh} input`); await shot(p, 2.5); await clearHl(p); await typeIn(p, `${sh} input >> nth=0`, '[تدريب] حملة رمضان على السوشيال'); });
    await T(async () => { await cap(p, 'الهدف: لما المشروع يخلص، إيه اللي لازم يكون حصل؟ اكتبه برقم وميعاد', `${sh} textarea`); await shot(p, 3); await clearHl(p);
      await p.fill(`${sh} textarea`, 'نزّل ١٢ بوست و٤ فيديوهات قبل أول رمضان، والطلبات من الأوفرز تزيد ٢٠٪'); await shot(p, 2.5); });
    await T(async () => { await p.fill(`${sh} input[list="pm-depts"]`, 'التسويق'); await p.fill(`${sh} input[type=date] >> nth=0`, iso(0)); await p.fill(`${sh} input[type=date] >> nth=1`, iso(30));
      await cap(p, 'القسم، ويبدأ إمتى، وآخر ميعاد — وتختار لون يميّزه'); await shot(p, 4); });
    await clearHl(p); await p.locator('.pm-sh .sh-ft .b.k').click(); await p.waitForTimeout(800);
    await cap(p, 'الخطوة ٢: الفريق. أنت مدير المشروع تلقائي.\nدوّر على الناس وضيفهم، ولكل واحد اختار دوره'); await shot(p, 5.5);
    await T(async () => { await cap(p, 'مدير: يوزّع ويقبل التسليمات — عضو: يشتغل ويسلّم — متابع: يشوف بس', `${sh} .box`); await shot(p, 5.5); });
    await clearHl(p); await p.locator('.pm-sh .sh-ft .b.k').click(); await p.waitForTimeout(800);
    await cap(p, 'الخطوة ٣: الخطة. اختار قالب مراحل جاهز أو اكتب مراحلك'); await shot(p, 4);
    await T(async () => { await p.locator(`${sh} .chip`).nth(2).click(); await p.waitForTimeout(500); await cap(p, 'اخترنا: تخطيط ← تصميم ← تنفيذ ← إطلاق — وتقدر تعدّل أي اسم', `${sh} .chips`); await shot(p, 4.5); });
    await T(async () => { await clearHl(p); await cap(p, '«المخرجات» = الحاجات اللي لازم تتسلّم فعلًا. كل مخرج: مين المسؤول، وإمتى، وفي أنهي مرحلة، وأولويته');
      await shot(p, 5.5);
      const t = `${sh} .box input:not([type])`;
      await p.fill(t, 'خطة المحتوى للشهر كله'); await p.locator(`${sh} .box select`).nth(0).selectOption({ index: 1 }); await p.fill(`${sh} .box input[type=date]`, iso(5));
      await p.locator(`${sh} .box select`).nth(1).selectOption('0'); await p.locator(`${sh} .box select`).nth(2).selectOption('high'); await shot(p, 3.5);
      await p.locator(`${sh} .box button.b.sm`).last().click(); await p.waitForTimeout(400);
      await p.fill(t, 'تصميم ١٢ بوست'); await p.fill(`${sh} .box input[type=date]`, iso(12)); await p.locator(`${sh} .box select`).nth(1).selectOption('1'); await p.locator(`${sh} .box select`).nth(2).selectOption('normal');
      await p.locator(`${sh} .box button.b.sm`).last().click(); await p.waitForTimeout(400);
      await cap(p, 'ضفنا مخرجين. «＋ ضيف المخرج» لكل واحد — وتقدر تكمّل الخطة بعدين', `${sh} .box`); await shot(p, 4.5); });
    await clearHl(p); await cap(p, 'وفي الآخر: «✓ افتح المشروع»', '.pm-sh .sh-ft .b.y'); await shot(p, 3);
    await clearHl(p); await cap(p, '');
    await Promise.all([p.waitForURL(/\/projects\/\d+/, { timeout: 30000 }).catch(() => {}), p.locator('.pm-sh .sh-ft .b.y').click()]);
    await p.waitForTimeout(3500);
    const pid = (p.url().match(/projects\/(\d+)/) || [])[1]; console.log('PROJECT_ID', pid);

    // ===== صفحة المشروع =====
    await cap(p, 'دي صفحة المشروع: الاسم والهدف، والدايرة = نسبة الإنجاز، وتحت عدد المخرجات واللي متأخر'); await shot(p, 6);
    await T(async () => { await cap(p, 'التبويبات: المهام — الخطة — النقاش — الفريق — الملفات — النشاط', '.tabs'); await shot(p, 5); });
    await T(async () => { await clearHl(p); await cap(p, '«المهام» لوحة: كل عمود حالة (لسه، شغال، اتسلّم، اتقبل…). المخرج بيتنقل لوحده مع الشغل', '.board'); await shot(p, 6); });
    await T(async () => { await clearHl(p); await cap(p, 'دوس على أي مخرج يفتح تفاصيله', '.card2'); await shot(p, 3); await clearHl(p); await cap(p, ''); await p.locator('.card2').first().click(); await p.waitForTimeout(1200);
      await cap(p, 'هنا التفاصيل والمسؤول والميعاد. والمسؤول بيقسّمه «خطوات» صغيرة'); await shot(p, 5);
      await p.fill('.pm-sh input[placeholder^="＋ خطوة"]', 'أفكار البوستات الأسبوع الأول'); await p.press('.pm-sh input[placeholder^="＋ خطوة"]', 'Enter'); await p.waitForTimeout(1500);
      await p.fill('.pm-sh input[placeholder^="＋ خطوة"]', 'مراجعة مع شادي'); await p.press('.pm-sh input[placeholder^="＋ خطوة"]', 'Enter'); await p.waitForTimeout(1500);
      await cap(p, 'كل خطوة يخلّصها يعلّم عليها ✓'); await shot(p, 4);
      if (await p.locator('.pm-sh button:has-text("بدأت فيه")').count()) { await cap(p, 'لما يبدأ يدوس «▶ بدأت فيه» — فأنت تعرف إن الشغل ماشي', '.pm-sh button:has-text("بدأت فيه")'); await shot(p, 4); await clearHl(p); await p.locator('.pm-sh button:has-text("بدأت فيه")').click(); await p.waitForTimeout(2000); }
      if (await p.locator('.pm-sh textarea[placeholder="عملت إيه؟"]').count()) {
        await cap(p, 'ولما يخلص: «📤 سلّم» — يكتب عمل إيه، ويرفع ملفات أو صور، أو يحط لينك', '.pm-sh textarea[placeholder="عملت إيه؟"]'); await shot(p, 5); await clearHl(p);
        await p.fill('.pm-sh textarea[placeholder="عملت إيه؟"]', 'الخطة جاهزة: ٣٠ يوم، بوست كل يومين وفيديو كل أسبوع'); await shot(p, 2.5);
        await p.locator('.pm-sh button.b.y:has-text("سلّم")').first().click(); await p.waitForTimeout(2500);
        await cap(p, 'التسليم بيوصل لمدير المشروع إشعار، والمخرج يتنقل لـ«اتسلّم»'); await shot(p, 4.5); }
      if (await p.locator('.pm-sh button:has-text("اقبل")').count()) {
        await cap(p, 'وأنت كمدير: تقبله ✅ — أو ترجّعه للتعديل ↩️ بملاحظة واضحة', '.pm-sh button:has-text("اقبل")'); await shot(p, 5); await clearHl(p);
        await p.locator('.pm-sh button:has-text("اقبل")').click(); await p.waitForTimeout(2500); await cap(p, 'اتقبل ✅ — والنسبة بتطلع لوحدها'); await shot(p, 3.5); } else {
        await cap(p, 'المخرج بقى «مستني المراجعة». مدير المشروع (أو أنت كمتابع) يفتحه ويشوف التسليم:\n✅ «اقبل» — أو ↩️ «رجّعه للتعديل» بملاحظة واضحة. والنسبة بتطلع مع كل قبول'); await shot(p, 7); }
      await p.keyboard.press('Escape'); await p.waitForTimeout(800); await clearHl(p); await shot(p, 3); });
    await T(async () => { await cap(p, 'مخرج جديد في أي وقت: زرار «＋» تحت', '.fab'); await shot(p, 3); await clearHl(p); await cap(p, ''); await p.locator('.fab').click(); await p.waitForTimeout(900);
      await p.fill('.pm-sh .sh-bd input >> nth=0', 'تصوير ٤ فيديوهات'); await cap(p, 'اسم المخرج، والتفاصيل، والمسؤول، والميعاد، والمرحلة، والأولوية — وبعدين «حفظ»'); await shot(p, 5);
      await p.locator('.pm-sh .sh-ft .b.y').click(); await p.waitForTimeout(2500); await shot(p, 2.5); });

    await T(async () => { await p.locator('.tabs .chip:has-text("الخطة")').click(); await p.waitForTimeout(1500);
      await cap(p, '«الخطة»: المراحل بتواريخها، والمعالم ◆ (لحظات مهمة زي «أول بوست نزل»)، والاجتماعات'); await shot(p, 6);
      await p.locator('button:has-text("مَعلَم")').first().click(); await p.waitForTimeout(800); await p.fill('.pm-sh .sh-bd input >> nth=0', 'أول بوست نزل'); await shot(p, 3);
      await p.locator('.pm-sh .sh-ft .b.y').click(); await p.waitForTimeout(2000);
      await p.locator('button:has-text("ميعاد")').first().click(); await p.waitForTimeout(800); await p.fill('.pm-sh .sh-bd input >> nth=0', 'اجتماع متابعة أسبوعي');
      await cap(p, 'اجتماع المتابعة بيظهر في تقويم كل الفريق'); await shot(p, 4); await p.locator('.pm-sh .sh-ft .b.y').click(); await p.waitForTimeout(2000); await shot(p, 3); });
    await T(async () => { await p.locator('.tabs .chip:has-text("النقاش")').click(); await p.waitForTimeout(1200);
      await cap(p, '«النقاش»: كل كلام المشروع في مكان واحد بدل الواتساب — وتقدر ترفع صور وملفات'); await shot(p, 5);
      await p.fill('textarea[placeholder="اكتب رسالة…"]', 'يا جماعة الخطة اتقبلت ✅ نبدأ التصميم من بكرة'); await shot(p, 2.5);
      await p.locator('button:has-text("ابعت")').first().click(); await p.waitForTimeout(2000); await shot(p, 3); });
    await T(async () => { await p.locator('.tabs .chip:has-text("الفريق")').click(); await p.waitForTimeout(1200);
      await cap(p, '«الفريق»: تضيف ناس، تغيّر دور حد، أو تشيله', 'button:has-text("ضيف ناس")'); await shot(p, 5); await clearHl(p); });
    await T(async () => { await p.locator('.tabs .chip:has-text("الملفات")').click(); await p.waitForTimeout(1200); await cap(p, '«الملفات»: كل الملفات اللي اترفعت في المشروع'); await shot(p, 4); });
    await T(async () => { await p.locator('.tabs .chip:has-text("النشاط")').click(); await p.waitForTimeout(1200); await cap(p, '«النشاط»: مين عمل إيه وإمتى — من أول ما المشروع اتفتح'); await shot(p, 5); });
    await T(async () => { await cap(p, 'إعدادات المشروع ⚙️: تعدّل البيانات، أو توقّفه، أو تقفله «خلص» أو «اتلغى».\nالمشروع المقفول بيبقى للقراءة بس', 'button[aria-label="الإعدادات"]'); await shot(p, 6); await clearHl(p); });

    // ===== المتابعة =====
    await go(p, '/projects/calendar');
    await cap(p, 'المتابعة كل يوم — «📅 التقويم»: مواعيد التسليم والمعالم والاجتماعات لكل المشاريع'); await shot(p, 6);
    await go(p, '/projects/people');
    await cap(p, '«👥 الناس»: كل واحد معاه كام مخرج، وكام متأخر — تعرف مين مضغوط ومين فاضي'); await shot(p, 6);
    await go(p, '/projects');
    await cap(p, 'روتين الكوردينيتور:\n١) الصبح: «متأخر» — كلّم صاحبه  ٢) راجع التسليمات واقبل أو رجّع\n٣) آخر الأسبوع: اجتماع المتابعة'); await shot(p, 8);
    await cap(p, 'والسيستم بيبعت لوحده تذكير الصبح بالمطلوب، وتنبيه بالليل باللي اتأخر'); await shot(p, 5);
    await card(p, 'خلصنا ✓', 'افتح مشروعك الأول وجرّب', 4);
  },
  async v1(p) {
    await card(p, 'أول دخول والشاشة الرئيسية', 'فيديو ١ — خدمة العملاء');
    await go(p, '/login');
    await cap(p, 'افتح لينك السيستم على الموبايل أو الكمبيوتر:\nbyraslan.vercel.app'); await shot(p, 4.5);
    await cap(p, 'اكتب اسم المستخدم اللي اداهولك المدير (أو رقم موبايلك)', 'input[autocomplete=username]'); await shot(p, 2.5);
    await clearHl(p); await typeIn(p, 'input[autocomplete=username]', process.env.TRAIN_USER); await shot(p, 1);
    await cap(p, 'واكتب الرقم السري بتاعك — محدش غيرك يعرفه', 'input[type=password]'); await shot(p, 2.5);
    await clearHl(p); await typeIn(p, 'input[type=password]', process.env.TRAIN_PW, true); await shot(p, 1);
    await cap(p, 'ودوس «دخول»', 'button.btn.pri'); await shot(p, 2.5);
    await clearHl(p); await cap(p, '');
    await Promise.all([p.waitForURL((u) => !String(u).includes('/login'), { timeout: 60000 }).catch(() => {}), p.click('button.btn.pri')]);
    await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForTimeout(3000);
    await cap(p, 'أول مرة تدخل: السيستم هيطلب منك تغيّر الرقم السري.\nاختار رقم سهل عليك وصعب على غيرك.'); await shot(p, 5);
    await cap(p, 'دي الصفحة الرئيسية — فيها الأرقام والتنبيهات اللي تخص شغلك'); await shot(p, 5);
    await cap(p, 'على اليمين القايمة: فيها الصفحات اللي معاك صلاحيتها بس', 'nav.side'); await shot(p, 5);
    await cap(p, 'مش لاقي صفحة؟ اكتب اسمها هنا وهتظهرلك', '.nsearch'); await shot(p, 3);
    await clearHl(p); await typeIn(p, '.nsearch', 'شكاوى'); await shot(p, 2.5);
    await p.fill('.nsearch', '');
    const pages = [
      ['/cs', '«الرسايل والتذاكر»: كل رسايل العملاء من التطبيق والواتساب بتيجي هنا، وبترد عليها من نفس المكان'],
      ['/cs/new', '«طلب أو حجز جديد»: تسجّل طلب العميل اللي جاي من التليفون أو الواتساب'],
      ['/cs/orders', '«متابعة الطلبات»: تدوّر على أي طلب برقمه أو موبايل العميل وتعرف هو فين'],
      ['/cs/customers', '«العملاء»: بيانات كل عميل وعناوينه وطلباته'],
      ['/complaints', '«الشكاوى»: تسجّل الشكوى وتتابعها لحد ما العميل يرضى'],
      ['/cs/balances', '«الأرصدة والتعويضات»: العملاء اللي ليهم أو عليهم فلوس، والتعويضات'],
    ];
    for (const [u, t] of pages) { await go(p, u); await cap(p, t); await shot(p, 5); }
    await go(p, '/dashboard');
    await cap(p, 'لما تخلّص شغلك دوس «خروج» — وماتسيبش حسابك مفتوح على جهاز حد تاني', 'nav.side form button'); await shot(p, 5);
    await card(p, 'خلصنا الفيديو الأول ✓', 'الجاي: الرسايل والتذاكر', 3.5);
  },
};

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5, locale: 'ar-EG', timezoneId: 'Africa/Cairo' });
  const p = await ctx.newPage();
  const logs = [];
  const _log = console.log; console.log = (...a) => { logs.push(a.join(' ')); _log(...a); };
  p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
  try { await (VIDEOS[which] || VIDEOS[which.replace(/\d+$/, '1')])(p); } catch (e) { logs.push('CRASH ' + String(e && e.stack || e).slice(0, 1500)); try { await p.screenshot({ path: path.join(out, which, 'crash.png') }); } catch {} }
  await b.close();
  fs.writeFileSync(path.join(out, which, 'log.txt'), logs.join('\n') || 'ok');
  // صور + مدد ← فيديو واحد
  const list = path.join(out, which + '.txt');
  fs.writeFileSync(list, frames.map((x) => `file '${x.f}'\nduration ${x.sec}`).join('\n') + `\nfile '${frames[frames.length - 1].f}'\n`);
  const tmp = path.join(out, which + '.part.mp4');
  execFileSync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', list, '-vf', 'scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', '-movflags', '+faststart', tmp], { stdio: 'inherit' });
  fs.renameSync(tmp, path.join(out, which + '.mp4'));
  console.log('done', which, frames.length, 'frames');
  // الفيديو + اللوج في ملف واحد
  const pk = path.join(out, 'pack_' + which); fs.mkdirSync(pk, { recursive: true });
  fs.copyFileSync(path.join(out, which + '.mp4'), path.join(pk, which + '.mp4')); fs.copyFileSync(path.join(out, which, 'log.txt'), path.join(pk, 'log.txt'));
  if (fs.existsSync(path.join(out, which, 'crash.png'))) fs.copyFileSync(path.join(out, which, 'crash.png'), path.join(pk, 'crash.png'));
  execFileSync('tar', ['-cf', path.join(out, which + '.tar'), '-C', pk, '.']);
})();
