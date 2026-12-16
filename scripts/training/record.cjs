// تسجيل فيديوهات التدريب من الـ ERP نفسه: Playwright بيدخل بحساب التدريب، يمشي الخطوات، ويحط ترجمة بالمصري تحت الشاشة.
// كل خطوة = صورة (أو كذا صورة للكتابة) ومدة، وفي الآخر ffmpeg بيعمل منها MP4 واحد.
// الاستخدام: BASE=https://byraslan.vercel.app TRAIN_USER=... TRAIN_PW=... node record.cjs v1
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const BASE = process.env.BASE || 'https://byraslan.vercel.app';
const which = process.argv[2] || 'v1';
const out = path.resolve(process.env.OUT || 'out'); fs.mkdirSync(path.join(out, which), { recursive: true });
const frames = []; let n = 0;
// شاشة أصغر × تكبير أكبر = كلام أكبر في الفيديو (الناتج دايمًا 1920×1080)
const VW = +(process.env.VW || 960), VH = Math.round(VW * 9 / 16);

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
    c.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:18px;pointer-events:none;z-index:2147483647;max-width:94vw;background:rgba(10,10,10,.88);color:#fff;font:700 25px/1.5 Cairo,Tahoma,sans-serif;padding:10px 22px;border-radius:14px;border:2px solid #F5C800;direction:rtl;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.35);white-space:pre-line';
    c.textContent = text; c.style.display = text ? 'block' : 'none';
    document.querySelectorAll('.__hl').forEach((e) => e.remove());
    if (sel) {
      // يدعم 'selector:has-text("كلام")' زي Playwright
      let el = null; const m = sel.match(/^(.*):has-text\("(.*)"\)$/);
      try { el = m ? [...document.querySelectorAll(m[1] || '*')].find((x) => x.textContent.includes(m[2])) : document.querySelector(sel); } catch (e) { el = null; }
      if (el) { el.scrollIntoView({ block: 'center', inline: 'center' }); const r = el.getBoundingClientRect(); const h = document.createElement('div'); h.className = '__hl';
        h.style.cssText = `position:fixed;left:${r.left - 8}px;top:${r.top - 8}px;width:${r.width + 16}px;height:${r.height + 16}px;border:4px solid #F5C800;border-radius:14px;box-shadow:0 0 0 9999px rgba(0,0,0,.28);z-index:2147483646;pointer-events:none`; document.body.appendChild(h);
        if (r.bottom > innerHeight - 150) { c.style.bottom = 'auto'; c.style.top = '14px'; } }
    }
  }, { text, sel });
}
async function clearHl(p) { await p.evaluate(() => document.querySelectorAll('.__hl').forEach((e) => e.remove())); }
async function card(p, title, sub, sec = 4) {
  await p.goto('about:blank').catch(() => {});
  await p.setContent(`<html dir="rtl"><head><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@600;800&display=swap" rel="stylesheet"></head><body style="margin:0;height:100vh;display:grid;place-items:center;background:#111;font-family:Cairo,Tahoma,sans-serif">
    <div style="text-align:center;padding:0 40px;max-width:900px"><div style="display:inline-block;background:#F5C800;color:#111;font-weight:800;border-radius:999px;padding:6px 22px;font-size:22px">باي رسلان · تدريب</div>
    <div style="color:#fff;font-size:46px;font-weight:800;margin-top:22px">${title}</div><div style="color:#F5C800;font-size:24px;line-height:1.6;margin-top:12px;font-weight:600">${sub}</div></div></body></html>`);
  await p.waitForTimeout(1500); await shot(p, sec);
}
async function go(p, url) { await p.goto(BASE + url, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {}); await p.waitForTimeout(2500); }
async function typeIn(p, sel, text, masked) {
  await p.click(sel); let cur = '';
  for (let i = 0; i < text.length; i += 2) { cur = text.slice(0, i + 2); await p.fill(sel, cur); await shot(p, 0.22); }
}

const VIDEOS = {
  // إدارة المشاريع — للكوردينيتور: يوزّع المهام على الناس، يستلم منهم ويرجّع، ويرفع التقرير لشادي
  async vpm1(p, b, ctx) {
    p.setDefaultTimeout(15000);
    const iso = (d) => new Date(Date.now() + d * 864e5 + 2 * 3600e3).toISOString().slice(0, 10);
    const sh = '.pm-sh .sh-bd';
    // صفحة الموظف في متصفح تاني — نفس الإطار والتسجيل
    const ctx2 = await b.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1920 / VW, locale: 'ar-EG', timezoneId: 'Africa/Cairo' });
    const e = await ctx2.newPage(); e.setDefaultTimeout(15000);
    e.on('pageerror', (x) => console.log('PAGEERROR(emp) ' + x.message));
    const esc = async (q) => { for (let i = 0; i < 3 && await q.locator('.pm-sh').count(); i++) { await q.keyboard.press('Escape'); await q.waitForTimeout(500); } };
    const T = async (q, fn) => { try { await fn(); } catch (err) { console.log('step skipped:', String(err).split('\n')[0]); await esc(q); await clearHl(q); } };
    const login = async (q, user, pw, show) => {
      await go(q, '/login');
      if (show) { await cap(q, show, 'input[autocomplete=username]'); await shot(q, 3.5); await clearHl(q); await typeIn(q, 'input[autocomplete=username]', user); await typeIn(q, 'input[type=password]', pw, true); await cap(q, ''); }
      else { await q.fill('input[autocomplete=username]', user); await q.fill('input[type=password]', pw); }
      await Promise.all([q.waitForURL((u) => !String(u).includes('/login'), { timeout: 60000 }).catch(() => {}), q.click('button.btn.pri')]);
      await q.waitForTimeout(3000);
    };
    const openItem = async (q, title) => { await q.locator(`.card2:has-text("${title}")`).first().click(); await q.waitForTimeout(2000); };
    const who = async (q, text) => { await cap(q, text); await shot(q, 3.5); };

    await card(p, 'إدارة المشاريع', 'الكوردينيتور: يوزّع المهام، يستلم الشغل، ويرفع التقرير لشادي', 5);
    await card(p, 'الخطة في الفيديو', '١ توزيع المهام  ←  ٢ الموظف يستلم ويسلّم  ←  ٣ القبول أو الإرجاع  ←  ٤ التقرير لشادي', 6);

    // ===== ١) الكوردينيتور يفتح المشروع ويوزّع =====
    await login(p, process.env.TRAIN_USER, process.env.TRAIN_PW, 'أنت الكوردينيتور: ادخل باسم المستخدم والرقم السري الخاصين بك');
    await go(p, '/projects');
    await cap(p, 'من القائمة: «المشاريع». هنا كل شغلك اليومي'); await shot(p, 4.5);
    await T(p, async () => { await cap(p, 'أعلى الصفحة «شغلي»: كل ما هو مطلوب منك أنت — «هذا الأسبوع» و«متأخر» و«الكل»', '.chips'); await shot(p, 5.5); });
    await clearHl(p);
    await cap(p, 'نفتح مشروعاً جديداً: اضغط «＋ مشروع جديد»', 'button.b.y'); await shot(p, 3.5);
    await clearHl(p); await cap(p, ''); await p.locator('button.b.y').first().click(); await p.waitForTimeout(1200);
    await cap(p, 'فتح المشروع ٣ خطوات: الأساسيات ← الفريق ← الخطة'); await shot(p, 4);
    await T(p, async () => { await cap(p, 'اسم المشروع — واضح وقصير', `${sh} input`); await shot(p, 2.5); await clearHl(p); await typeIn(p, `${sh} input >> nth=0`, '[تدريب] حملة رمضان على السوشيال'); });
    await T(p, async () => { await cap(p, 'الهدف: ما الذي يجب أن يتحقق عند انتهاء المشروع؟ اكتبه برقم وموعد', `${sh} textarea`); await shot(p, 3.5); await clearHl(p);
      await p.fill(`${sh} textarea`, '١٢ بوست و٤ فيديوهات قبل أول رمضان، وزيادة طلبات العروض ٢٠٪'); await shot(p, 2.5); });
    await T(p, async () => { await p.fill(`${sh} input[list="pm-depts"]`, 'التسويق'); await p.fill(`${sh} input[type=date] >> nth=0`, iso(0)); await p.fill(`${sh} input[type=date] >> nth=1`, iso(30));
      await cap(p, 'القسم، وتاريخ البداية، وآخر موعد — ثم «التالي»'); await shot(p, 4); });
    await clearHl(p); await p.locator('.pm-sh .sh-ft .b.k').click(); await p.waitForTimeout(1000);

    await cap(p, 'الخطوة ٢: الفريق. أنت مدير المشروع تلقائياً.\nابحث عن كل شخص بالاسم واضغط عليه ليُضاف'); await shot(p, 5);
    await T(p, async () => { await p.fill('.pm-sh input[placeholder^="🔍"]', 'موظف'); await p.waitForTimeout(600); await shot(p, 1.5);
      await p.locator('.pm-sh .person:has-text("موظف تجربة")').first().click(); await p.waitForTimeout(600);
      await cap(p, 'أضفنا «موظف تجربة» بدور «عضو»: يعمل ويسلّم', '.pm-sh .mrow:has-text("موظف تجربة")'); await shot(p, 4.5); });
    await T(p, async () => { await clearHl(p); await p.fill('.pm-sh input[placeholder^="🔍"]', 'shady'); await p.waitForTimeout(600);
      await p.locator('.pm-sh .person:has-text("shady")').first().click(); await p.waitForTimeout(600);
      await p.locator('.pm-sh .mrow:has-text("shady") .seg button:has-text("مدير")').click(); await p.waitForTimeout(500);
      await cap(p, 'وأضفنا شادي بدور «مدير»: كل تسليم في المشروع يصله إشعار به، وهو الذي يستلم تقريرك في النهاية', '.pm-sh .mrow:has-text("shady")'); await shot(p, 6); });
    await T(p, async () => { await clearHl(p); await cap(p, 'الأدوار: مدير = يوزّع ويقبل · عضو = يعمل ويسلّم · متابع = عرض فقط'); await shot(p, 5); });
    await clearHl(p); await p.locator('.pm-sh .sh-ft .b.k').click(); await p.waitForTimeout(1000);

    await cap(p, 'الخطوة ٣: الخطة. اختر قالب مراحل جاهزاً أو اكتب مراحلك'); await shot(p, 4);
    await T(p, async () => { await p.locator(`${sh} .chip`).nth(2).click(); await p.waitForTimeout(500); await cap(p, 'اخترنا: تخطيط ← تصميم ← تنفيذ ← إطلاق', `${sh} .chips`); await shot(p, 4); });
    await T(p, async () => { await clearHl(p);
      await cap(p, 'هنا التوزيع: كل «مخرج» = شيء يجب تسليمه، له مسؤول وموعد ومرحلة وأولوية'); await shot(p, 5.5);
      const t = `${sh} input[placeholder^="مثلاً"]`; const sel = (i) => p.locator(`${sh} select`).nth(i);
      const add = async (title, who2, d, ph, pr) => { await p.locator(t).last().fill(title); await sel(0).selectOption({ label: who2 }); await p.locator(`${sh} input[type=date]`).last().fill(iso(d));
        await sel(1).selectOption(ph); await sel(2).selectOption(pr); await shot(p, 2.5); await p.locator(`${sh} button:has-text("＋ أضف المخرج"), ${sh} button:has-text("＋ ضيف المخرج")`).first().click(); await p.waitForTimeout(500); };
      await add('خطة المحتوى للشهر', 'موظف تجربة', 3, '0', 'high');
      await cap(p, 'المخرج الأول: «خطة المحتوى» على الموظف، أولوية «مهم»'); await shot(p, 3.5);
      await add('تصميم ١٢ بوست', 'موظف تجربة', 10, '1', 'normal');
      await add('تقرير الأسبوع لشادي', 'Claude (تجربة)', 7, '0', 'normal');
      await cap(p, 'وزّعنا ٣ مخرجات: اثنان على الموظف، والتقرير الأسبوعي عليك أنت — وتسلّمه لشادي', `${sh} .box`); await shot(p, 6); });
    await clearHl(p); await cap(p, 'وفي النهاية: «✓ افتح المشروع»', '.pm-sh .sh-ft .b.y'); await shot(p, 3);
    await clearHl(p); await cap(p, '');
    await Promise.all([p.waitForURL(/\/projects\/\d+/, { timeout: 30000 }).catch(() => {}), p.locator('.pm-sh .sh-ft .b.y').click()]);
    await p.waitForTimeout(4000);
    const pid = (p.url().match(/projects\/(\d+)/) || [])[1]; console.log('PROJECT_ID', pid);
    await cap(p, 'صفحة المشروع: الدائرة = نسبة الإنجاز. وكل شخص وصله إشعار «🎯 مطلوب منك تسلّم» بمهمته وموعدها'); await shot(p, 6);
    await T(p, async () => { await cap(p, 'شريط الوقت: الأصفر = نسبة الإنجاز، والخط الأسود = الوقت اللي فات من المشروع.\nوجنبه: ماشي في معاده ولا متأخر، وفاضل كام يوم', '.tbar.big'); await shot(p, 6.5); await clearHl(p); });
    await T(p, async () => { await cap(p, '«المهام» لوحة: كل عمود حالة. المخرج ينتقل بين الأعمدة وحده مع الشغل', '.board'); await shot(p, 5.5); await clearHl(p); });
    await T(p, async () => { await p.locator('.tabs .chip:has-text("الخط الزمني")').click(); await p.waitForTimeout(1800);
      await cap(p, '«📅 الخط الزمني»: كل مرحلة وكل مخرج على التقويم من أول يوم لآخر موعد', '.gantt'); await shot(p, 6); await clearHl(p);
      await cap(p, 'الخط الأحمر = النهارده. أي مخرج موعده فات ولسه ما خلصش بيبان أحمر — فتعرف المتأخر من نظرة', '.g-today'); await shot(p, 6); await clearHl(p);
      await p.locator('.tabs .chip:has-text("المهام")').click(); await p.waitForTimeout(1200); });

    // ===== ٢) الموظف يستلم ويسلّم =====
    await card(p, 'عند الموظف', 'نفس السيستم بحساب الموظف — هكذا يرى مهامه ويسلّمها', 4);
    await login(e, process.env.TRAIN_USER2, process.env.TRAIN_PW2);
    await go(e, '/projects');
    await cap(e, 'الموظف يفتح «المشاريع» فيجد في «شغلي» كل ما عليه بمواعيده — من غير أن يسأل أحداً', '.chips'); await shot(e, 6); await clearHl(e);
    await T(e, async () => { await go(e, `/projects/${pid}`); await openItem(e, 'خطة المحتوى');
      await cap(e, 'يفتح المهمة: التفاصيل والموعد. أول شيء يضغط «▶ بدأت فيه» — فتعرف أنت أن الشغل بدأ', '.pm-sh button:has-text("بدأت فيه")'); await shot(e, 5); await clearHl(e);
      await e.locator('.pm-sh button:has-text("بدأت فيه")').click(); await e.waitForTimeout(2000);
      await e.fill('.pm-sh input[placeholder^="＋ خطوة"]', 'أفكار بوستات الأسبوع الأول'); await e.press('.pm-sh input[placeholder^="＋ خطوة"]', 'Enter'); await e.waitForTimeout(1500);
      await e.fill('.pm-sh input[placeholder^="＋ خطوة"]', 'جدول النشر'); await e.press('.pm-sh input[placeholder^="＋ خطوة"]', 'Enter'); await e.waitForTimeout(1500);
      await cap(e, 'ويقسّمها لخطوات صغيرة ويعلّم ✓ على كل خطوة يُنهيها'); await shot(e, 4);
      await cap(e, 'عند الانتهاء: «📤 سلّم» — يكتب ما عمله ويرفع ملفاً أو صورة أو يضع لينك', '.pm-sh textarea[placeholder="عملت إيه؟"]'); await shot(e, 5); await clearHl(e);
      await e.fill('.pm-sh textarea[placeholder="عملت إيه؟"]', 'الخطة جاهزة: ٣٠ يوماً، بوست كل يومين وفيديو كل أسبوع'); await e.fill('.pm-sh input[placeholder^="لينك"]', 'https://docs.google.com/spreadsheets/d/plan'); await shot(e, 3);
      await e.locator('.pm-sh button.b.y:has-text("سلّم")').first().click(); await e.waitForTimeout(2500);
      await cap(e, 'تم التسليم ✓ — ووصل إشعار للكوردينيتور ولشادي'); await shot(e, 4); await esc(e); });
    await T(e, async () => { await openItem(e, 'تصميم ١٢ بوست');
      await e.fill('.pm-sh textarea[placeholder="عملت إيه؟"]', 'التصميمات جاهزة — ١٢ بوست'); await e.fill('.pm-sh input[placeholder^="لينك"]', 'https://www.figma.com/file/ramadan'); await shot(e, 2.5);
      await e.locator('.pm-sh button.b.y:has-text("سلّم")').first().click(); await e.waitForTimeout(2500); await esc(e);
      await cap(e, 'وسلّم التصميم أيضاً. المخرجان الآن في عمود «في انتظار المراجعة»', '.board'); await shot(e, 5); await clearHl(e); });

    // ===== ٣) الكوردينيتور يستلم: يقبل أو يرجّع =====
    await card(p, 'تستلم الشغل', 'تقبله ✅ أو ترجعه للتعديل ↩️ بملاحظة واضحة', 4);
    await go(p, '/projects');
    await T(p, async () => { await cap(p, 'عندك الآن: «📥 تسليم في انتظار مراجعتك» — ووصلك إشعار بكل تسليم', '.chips'); await shot(p, 5); await clearHl(p); });
    await go(p, `/projects/${pid}`);
    await T(p, async () => { await openItem(p, 'خطة المحتوى');
      await cap(p, 'افتح التسليم: تقرأ ما عمله وتفتح اللينك أو الملف', '.pm-sh b:has-text("التسليمات")'); await shot(p, 4.5); await clearHl(p);
      await p.fill('.pm-sh textarea[placeholder^="ملاحظتك"]', 'ممتاز — ابدأ التنفيذ على هذه الخطة'); await shot(p, 2.5);
      await cap(p, 'مطابق للمطلوب ← «✅ اقبل»', '.pm-sh button:has-text("اقبل")'); await shot(p, 3.5); await clearHl(p);
      await p.locator('.pm-sh button:has-text("اقبل")').click(); await p.waitForTimeout(2500);
      await cap(p, 'تم القبول ✅ — يصل الموظف إشعار، ونسبة إنجاز المشروع ترتفع وحدها'); await shot(p, 4.5); await esc(p); });
    await T(p, async () => { await openItem(p, 'تصميم ١٢ بوست');
      await p.fill('.pm-sh textarea[placeholder^="ملاحظتك"]', 'الألوان غير ألوان البراند — استخدم الأصفر والأسود، وكبّر اللوجو'); await shot(p, 2.5);
      await cap(p, 'غير مطابق ← اكتب الملاحظة بالتحديد واضغط «↩️ رجّعه للتعديل» (الملاحظة إلزامية هنا)', '.pm-sh button:has-text("رجّعه للتعديل")'); await shot(p, 5); await clearHl(p);
      await p.locator('.pm-sh button:has-text("رجّعه للتعديل")').click(); await p.waitForTimeout(2500); await esc(p);
      await cap(p, 'رجع إلى عمود «رجع للتعديل» — والموظف وصلته ملاحظتك', '.board'); await shot(p, 4.5); await clearHl(p); });

    // الموظف يعدّل ويسلّم مرة أخرى
    await go(e, '/projects');
    await T(e, async () => { await e.locator('.chips').first().locator('.chip:has-text("الكل")').click(); await e.waitForTimeout(800);
      await cap(e, 'عند الموظف: المهمة ظاهرة «رجع للتعديل» ومعها ملاحظتك', '.it:has-text("تصميم")'); await shot(e, 5); await clearHl(e);
      await go(e, `/projects/${pid}`); await openItem(e, 'تصميم ١٢ بوست');
      await e.fill('.pm-sh textarea[placeholder="عملت إيه؟"]', 'تم التعديل: ألوان البراند واللوجو أكبر'); await shot(e, 2.5);
      await e.locator('.pm-sh button.b.y:has-text("سلّم")').first().click(); await e.waitForTimeout(2500);
      await cap(e, 'عدّل وسلّم مرة أخرى — والتسليمات كلها محفوظة بالترتيب'); await shot(e, 4); await esc(e); });
    await go(p, `/projects/${pid}`);
    await T(p, async () => { await openItem(p, 'تصميم ١٢ بوست'); await p.fill('.pm-sh textarea[placeholder^="ملاحظتك"]', 'تمام كده ✅'); await p.locator('.pm-sh button:has-text("اقبل")').click(); await p.waitForTimeout(2500);
      await cap(p, 'والآن مطابق ← قبلته ✅'); await shot(p, 3.5); await esc(p); await shot(p, 3); });

    // ===== ٤) التقرير لشادي =====
    await card(p, 'التقرير لشادي', 'تقريرك نفسه مخرج عليك — تسلّمه، وشادي يقبله أو يرجعه', 4.5);
    await go(p, `/projects/${pid}`);
    await T(p, async () => { await openItem(p, 'تقرير الأسبوع');
      await cap(p, 'افتح «تقرير الأسبوع لشادي» واكتب: ما الذي تم، وما المتأخر ولماذا، وما المطلوب منه', '.pm-sh textarea[placeholder="عملت إيه؟"]'); await shot(p, 5.5); await clearHl(p);
      await p.fill('.pm-sh textarea[placeholder="عملت إيه؟"]', 'تم: خطة المحتوى وتصميم ١٢ بوست (اتقبلوا).\nالجاري: تصوير الفيديوهات — في الموعد.\nمطلوب منك: الموافقة على ميزانية الإعلانات.'); await shot(p, 4);
      await p.locator('.pm-sh button.b.y:has-text("سلّم")').first().click(); await p.waitForTimeout(2500);
      await cap(p, 'تم التسليم ✓ — شادي يصله إشعار «📥 تسليم في انتظار مراجعتك» فيقبله أو يرجعه بملاحظة'); await shot(p, 5.5); await esc(p); });
    await T(p, async () => { await p.locator('.tabs .chip:has-text("النشاط")').click(); await p.waitForTimeout(1500);
      await cap(p, '«النشاط»: من عمل ماذا ومتى — كل تسليم وقبول وإرجاع مسجّل'); await shot(p, 5.5); });
    await go(p, '/projects');
    await T(p, async () => { await cap(p, 'وفي صفحة المشاريع: كل كارت عليه نفس الشريط — تعرف أي مشروع متأخر عن وقته من غير ما تفتحه', '.tline'); await shot(p, 6); await clearHl(p); });
    await go(p, '/projects/people');
    await cap(p, '«👥 الناس»: كل شخص معه كم مخرج وكم متأخر، وآخر حركة له'); await shot(p, 5.5);
    await go(p, '/projects');
    await cap(p, 'روتينك اليومي:\n١) الصباح: «متأخر» — كلّم صاحبه  ٢) راجع التسليمات: اقبل أو أرجع\n٣) آخر الأسبوع: سلّم تقريرك لشادي'); await shot(p, 8);
    await cap(p, 'والسيستم يرسل وحده تذكيراً صباحاً بالمطلوب، وملخصاً للمديرين الساعة ٩ مساءً بالمتأخر'); await shot(p, 5.5);
    await card(p, 'ومن الموبايل كمان', 'في تطبيق الموظفين ← «مشاريعي»: الموظف يشوف مهامه والخط الزمني، ويسلّم بصورة من الكاميرا على طول', 6);
    await card(p, 'انتهى الفيديو ✓', 'افتح مشروعك الأول ووزّع أول مهمة', 4);
    await ctx2.close();
  },
  // إدارة المشاريع — للكوردينيتور: يفتح مشروع، يوزّع، يتابع، ويقفل
  async vpm_old(p) {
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
  const ctx = await b.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1920 / VW, locale: 'ar-EG', timezoneId: 'Africa/Cairo' });
  const p = await ctx.newPage();
  const logs = [];
  const _log = console.log; console.log = (...a) => { logs.push(a.join(' ')); _log(...a); };
  p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
  try { await (VIDEOS[which] || VIDEOS[which.replace(/\d+$/, '1')])(p, b, ctx); } catch (e) { logs.push('CRASH ' + String(e && e.stack || e).slice(0, 1500)); try { await p.screenshot({ path: path.join(out, which, 'crash.png') }); } catch {} }
  await b.close();
  fs.writeFileSync(path.join(out, which, 'log.txt'), logs.join('\n') || 'ok');
  // صور + مدد ← فيديو واحد
  const list = path.join(out, which + '.txt');
  fs.writeFileSync(list, frames.map((x) => `file '${x.f}'\nduration ${x.sec}`).join('\n') + `\nfile '${frames[frames.length - 1].f}'\n`);
  const tmp = path.join(out, which + '.part.mp4');
  execFileSync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', list, '-vf', 'scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,fps=30,scale=out_range=tv,format=yuv420p', '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-profile:v', 'main', '-movflags', '+faststart', tmp], { stdio: 'inherit' });
  fs.renameSync(tmp, path.join(out, which + '.mp4'));
  console.log('done', which, frames.length, 'frames');
  // الفيديو + اللوج في ملف واحد
  const pk = path.join(out, 'pack_' + which); fs.mkdirSync(pk, { recursive: true });
  fs.copyFileSync(path.join(out, which + '.mp4'), path.join(pk, which + '.mp4')); fs.copyFileSync(path.join(out, which, 'log.txt'), path.join(pk, 'log.txt'));
  if (fs.existsSync(path.join(out, which, 'crash.png'))) fs.copyFileSync(path.join(out, which, 'crash.png'), path.join(pk, 'crash.png'));
  execFileSync('tar', ['-cf', path.join(out, which + '.tar'), '-C', pk, '.']);
})();
