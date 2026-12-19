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
    <div style="color:#fff;font-size:46px;font-weight:800;margin-top:22px">${title}</div><div style="color:#F5C800;font-size:24px;line-height:1.6;margin-top:12px;font-weight:600;white-space:pre-line">${sub}</div></div></body></html>`);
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
  // قواعد الحضور — لشؤون العاملين: أماكن الفروع، مواعيد ثابتة أو مرنة، يحضر منين، ومن البيت
  async vhr1(p) {
    p.setDefaultTimeout(15000);
    const T = async (fn) => { try { await fn(); } catch (err) { console.log('step skipped:', String(err).split('\n')[0]); await clearHl(p); } };
    const R = `#u-${process.env.ROW_ID || '2ceabe39-134b-4907-bb8d-44a117e37ba8'}`;
    const chip = (t) => `${R} label.chip-r:has-text("${t}")`;
    const click = async (sel) => { await p.locator(sel).first().click(); await p.waitForTimeout(600); };
    const findRow = async () => { await p.fill('input[name=q]', 'Claude'); await p.click('button:has-text("دوّر")'); await p.waitForTimeout(2500); };
    await card(p, 'قواعد الحضور ورصيد الساعات', 'لكل موظف: مواعيده، ويحضر منين، وأماكنه، والانصراف الأوتوماتيك\nوإزاي تروّحي مجموعة بدري ويتسجّل رصيد ساعات', 6);
    await card(p, 'الخطة في الفيديو', '١ أماكن الفروع  ←  ٢ الانصراف الأوتوماتيك  ←  ٣ المواعيد  ←  ٤ يحضر منين (والطيارين)\n←  ٥ أماكن تانية (البيت)  ←  ٦ ميعاد لمجموعة وتروّيح بدري  ←  ٧ الرصيد في المرتب', 8);
    await go(p, '/login');
    await p.fill('input[autocomplete=username]', process.env.TRAIN_USER); await p.fill('input[type=password]', process.env.TRAIN_PW);
    await Promise.all([p.waitForURL((u) => !String(u).includes('/login'), { timeout: 60000 }).catch(() => {}), p.click('button.btn.pri')]);
    await p.waitForTimeout(3000);
    await go(p, '/hr/attendance-rules');
    await T(async () => { await cap(p, 'من القايمة: «الموظفين» ← «قواعد الحضور (المواعيد والمكان)»', 'a[href="/hr/attendance-rules"]'); await shot(p, 5); await clearHl(p); });

    // ١) أماكن الفروع
    await T(async () => {
      await cap(p, 'أول حاجة: «أماكن الفروع على الخريطة». من غيرها التطبيق مش هيعرف الموظف في الفرع ولا لأ', 'details.card > summary'); await shot(p, 6); await clearHl(p);
      await card(p, 'تجيبي المكان إزاي؟', 'افتحي جوجل مابس ← دوّري على المكان ← كليك يمين عليه (أو دوسي عليه جامد من الموبايل)\n← أول سطر فيه أرقام زي 31.2346, 29.9590 ← اضغطي عليها تتنسخ', 8);
      await go(p, '/hr/attendance-rules');
      const inp = p.locator('details.card tr:has-text("رشدي") input[name=geo]');
      if (!(await inp.inputValue())) await inp.type('31.2346, 29.9590', { delay: 40 });
      await cap(p, 'والصقيها قدام الفرع. النطاق = المسافة المسموحة حوالين الفرع (150 متر مناسبة)، وبعدين «احفظ» قدامه', 'details.card tr:has-text("رشدي")'); await shot(p, 7); await clearHl(p);
      await go(p, '/hr/attendance-rules');
    });

    // ٢) الانصراف الأوتوماتيك
    await T(async () => {
      await cap(p, '🚶 «الانصراف الأوتوماتيك»: التطبيق بيراقب المكان اللي الموظف سجّل منه.\nالبريك ساعة في اليوم برّه المكان عادي (ممكن تتقسم) — لو عدّاها وهو لسه برّه، بيتسجّله انصراف بالساعة اللي خرج فيها', 'form:has(input[name=break_min])'); await shot(p, 9); await clearHl(p);
    });

    // ٣) المواعيد
    await findRow();
    await T(async () => { await cap(p, 'تحت: كل موظف في كارت — دوّري باسمه. الكارت فيه: المواعيد، ويحضر منين، والأماكن التانية', R); await shot(p, 6); await clearHl(p); });
    await T(async () => {
      await cap(p, '⏰ «ثابتة»: له ميعاد بداية، والتأخير بيتخصم باللايحة', chip('ثابتة')); await shot(p, 5); await clearHl(p);
      await click(chip('مرنة'));
      const fh = `${R} input[name=flex_hours]`; await p.fill(fh, '8');
      await cap(p, '«مرنة»: يحضر في أي وقت ويكمّل عدد ساعات — مفيش تأخير، إلا لو حددتي له ميعاد اليوم من «الورديات» من بليل', fh); await shot(p, 8); await clearHl(p);
    });
    // ٤) يحضر منين
    await T(async () => {
      await cap(p, '📍 «فرعه بس» = الفرع المتسجّل عليه', chip('فرعه بس')); await shot(p, 4.5); await clearHl(p);
      await click(chip('فروع معيّنة'));
      for (const b of ['رشدي', 'العجمي']) { const c = p.locator(`${R} label:has-text("${b}") input[name=places]`); if (!(await c.isChecked())) await c.check(); }
      await cap(p, '«فروع معيّنة»: علّمي على الفروع اللي مسموح يحضر منها', `${R} input[name=places]`); await shot(p, 6); await clearHl(p);
      await cap(p, '«أي مكان»: مفيش تحقق مكان ولا انصراف أوتوماتيك', chip('أي مكان')); await shot(p, 5); await clearHl(p);
      await cap(p, '«🛵 طيار»: الحضور من أي فرع لنا، والانصراف من أي مكان، ومفيش انصراف أوتوماتيك.\n(اللي وظيفته «طيار» بيبدأ عليها لوحده)', chip('طيار')); await shot(p, 8); await clearHl(p);
      await cap(p, 'خلصتي؟ «احفظ» اللي فوق الكارت', `${R} button.btn.pri`); await shot(p, 4); await clearHl(p);
      await p.locator(`${R} button.btn.pri`).click(); await p.waitForTimeout(4000); await findRow();
    });
    // ٥) أماكن تانية
    await T(async () => {
      await p.fill(`${R} input[name=pname]`, 'البيت');
      await p.locator(`${R} input[name=geo]`).type('31.2201, 29.9412', { delay: 40 });
      await cap(p, '🏠 «أماكن تانية»: البيت، بيت العيلة… اكتبي الاسم والصقي اللوكيشن (الموظف يبعتهولك) و«＋ ضيف».\nيقدر يسجّل من أي مكان فيهم في أي يوم', `${R} input[name=pname]`); await shot(p, 8); await clearHl(p);
      await click(`${R} button:has-text("ضيف")`); await p.waitForTimeout(3500); await findRow();
      await cap(p, 'اتضاف ✓ — وتقدري تضيفي أكتر من مكان، أو تشيلي أي واحد بـ ✕', `${R} form.chip-r`); await shot(p, 6); await clearHl(p);
    });

    // ٦) الورديات: مجموعة + تروّيح بدري
    await go(p, '/hr/shifts');
    await T(async () => {
      await cap(p, '«الورديات والأذون» ← «ميعاد لمجموعة مرة واحدة»: المصنع كله، أو قسم، أو فرع، أو الشركة كلها — اليوم والساعة.\nاليوم اللي له ميعاد، التأخير فيه بيتخصم', '.card:has(select[name=mode])'); await shot(p, 9); await clearHl(p);
      await p.locator('.card:has(select[name=mode]) select[name=mode]').selectOption('payback');
      await cap(p, '«يوم سداد رصيد»: لو الناس عليهم ساعات، تطلبيهم اليوم ده وساعاته بتسدّ اللي عليهم', '.card:has(select[name=mode]) select[name=mode]'); await shot(p, 7); await clearHl(p);
      await p.locator('.card:has(select[name=mode]) select[name=mode]').selectOption('work');
    });
    await T(async () => {
      await cap(p, '«روّح مجموعة بدري»: الإنتاج خلص؟ اختاري المكان والساعة — كل اللي حاضر بيتسجّله انصراف من غير خصم،\nوالوقت الناقص بيتسجّل رصيد ساعات عليهم (أو اختاري «مسامح»)', '.card:has(input[placeholder="مثلاً: الإنتاج خلص"])'); await shot(p, 10); await clearHl(p);
      await cap(p, 'ولو موظف واحد عايز يمشي: يطلب من التطبيق والمسؤول يوافق — ومن غير موافقة الانصراف البدري بيتخصم باللايحة', '.card:has(select[name=user])'); await shot(p, 8); await clearHl(p);
    });
    // ٧) المرتب
    await card(p, 'رصيد الساعات في المرتب', '«المرتبات» ← جدول «رصيد الساعات»: لكل موظف اللي عليه والإضافي اللي سدّه.\nوقدامه: الإضافي يسدّ ولا يتقبض، وكام ساعة عفو وكام خصم — الخصم بقيمة الساعة (المرتب ÷ 30 ÷ 8)\nوالباقي يترحّل للشهر الجاي', 11);
    await card(p, 'ملخص لهدير', '١ املي مكان كل فرع\n٢ لكل موظف: ثابتة ولا مرنة، ويحضر منين (أو طيار)\n٣ أماكن البيت لمين محتاجها\n٤ ميعاد بكرة للمجموعة من بليل، وروّحيهم بدري من نفس الصفحة\n٥ آخر الشهر: قرار الرصيد في المرتبات', 10);
    await card(p, 'انتهى الفيديو ✓', 'أي موظف جديد: ابدئي بيه من «قواعد الحضور»', 4);
  },
  // إدارة المشاريع — للعضو: يعرف المطلوب منه، يقراه، يقسّمه بمواعيده، يسلّم، ولو رجع يعدّل ويسلّم تاني
  async vpm2(p, b, ctx) {
    p.setDefaultTimeout(15000);
    const iso = (d) => new Date(Date.now() + d * 864e5 + 2 * 3600e3).toISOString().slice(0, 10);
    const sh = '.pm-sh .sh-bd';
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
    // صورة تجربة للرفع (بتتعمل هنا، مش من ملف)
    const pic = async (label, bg) => { const t = await ctx2.newPage(); await t.setViewportSize({ width: 640, height: 400 });
      await t.setContent(`<body style="margin:0;height:100vh;display:grid;place-items:center;background:${bg};font:800 48px Tahoma;color:#111">${label}</body>`);
      const buf = await t.screenshot({ type: 'png' }); await t.close(); return buf; };

    // ===== تجهيز (مش بيتصوّر): الكوردينيتور يفتح المشروع ويوزّع على الموظف =====
    let pid = null;
    try {
      await login(p, process.env.TRAIN_USER, process.env.TRAIN_PW);
      await go(p, '/projects'); await p.locator('button.b.y').first().click(); await p.waitForTimeout(1200);
      await p.fill(`${sh} input >> nth=0`, '[تدريب] فيديو المنتج الجديد');
      await p.fill(`${sh} textarea`, 'فيديو ٣٠ ثانية وصور للمنتج الجديد قبل الإطلاق على السوشيال');
      await p.fill(`${sh} input[list="pm-depts"]`, 'التسويق'); await p.fill(`${sh} input[type=date] >> nth=0`, iso(0)); await p.fill(`${sh} input[type=date] >> nth=1`, iso(14));
      await p.locator('.pm-sh .sh-ft .b.k').click(); await p.waitForTimeout(1000);
      await p.fill('.pm-sh input[placeholder^="🔍"]', 'موظف'); await p.waitForTimeout(600);
      await p.locator('.pm-sh .person:has-text("موظف تجربة")').first().click(); await p.waitForTimeout(600);
      await p.locator('.pm-sh .sh-ft .b.k').click(); await p.waitForTimeout(1000);
      await p.locator(`${sh} .chip`).nth(2).click(); await p.waitForTimeout(500);
      const t = `${sh} input[placeholder^="مثلاً"]`; const sel = (i) => p.locator(`${sh} select`).nth(i);
      const add = async (title, who2, d, ph, pr) => { await p.locator(t).last().fill(title); await sel(0).selectOption({ label: who2 }); await p.locator(`${sh} input[type=date]`).last().fill(iso(d));
        await sel(1).selectOption(ph); await sel(2).selectOption(pr); await p.locator(`${sh} button:has-text("＋ أضف المخرج"), ${sh} button:has-text("＋ ضيف المخرج")`).first().click(); await p.waitForTimeout(500); };
      await add('تصوير صور المنتج', 'موظف تجربة', 3, '1', 'high');
      await add('مونتاج فيديو ٣٠ ثانية', 'موظف تجربة', 8, '2', 'normal');
      await add('تقرير الأسبوع', 'Claude (تجربة)', 7, '0', 'normal');
      await Promise.all([p.waitForURL(/\/projects\/\d+/, { timeout: 30000 }).catch(() => {}), p.locator('.pm-sh .sh-ft .b.y').click()]);
      await p.waitForTimeout(4000);
      pid = (p.url().match(/projects\/(\d+)/) || [])[1]; console.log('PROJECT_ID', pid);
      await openItem(p, 'تصوير صور المنتج');
      await p.fill('.pm-sh textarea >> nth=0', '٦ صور للمنتج على خلفية بيضاء، ومن ٣ زوايا.\nالمقاس مربع ١٠٨٠×١٠٨٠، واللوجو صغير في الركن.');
      await p.locator('.pm-sh button:has-text("حفظ التعديلات")').click(); await p.waitForTimeout(2000); await esc(p);
    } catch (err) { console.log('setup failed:', String(err).split('\n')[0]); }

    // ===== الفيديو =====
    await card(e, 'لما تكون عضو في مشروع', 'تعرف المطلوب منك، تقراه، تقسّمه بمواعيدك، تسلّم، وتعدّل لو رجع لك', 5);
    await card(e, 'الخطة في الفيديو', '١ تعرف المطلوب منك  ←  ٢ تقرا المهمة  ←  ٣ تقسّمها بمواعيدك  ←  ٤ تسلّم  ←  ٥ لو رجعت: تعدّل وتسلّم تاني', 6.5);
    await login(e, process.env.TRAIN_USER2, process.env.TRAIN_PW2, 'ادخل باسم المستخدم والرقم السري بتوعك');
    await cap(e, 'أول ما المدير يحطّك في مشروع ويدّيك مهمة، بيوصلك إشعار «🎯 مطلوب منك تسلّم» على الموبايل'); await shot(e, 5);

    // ١) المطلوب منك ومواعيده
    await go(e, '/projects');
    await cap(e, 'من القائمة: «المشاريع». فوق خالص «شغلي» = كل اللي مطلوب منك إنت بس'); await shot(e, 5);
    await T(e, async () => { await e.locator('.chips').first().locator('.chip:has-text("الكل")').click(); await e.waitForTimeout(800);
      await cap(e, 'كل سطر = مهمة عليك: اسمها، والمشروع، وآخر موعد. «هذا الأسبوع» = اللي معادها قرّب، و«متأخر» = اللي معادها فات', '.chips'); await shot(e, 7); await clearHl(e); });
    await T(e, async () => { await cap(e, 'وعايز تشوف مواعيدك كلها على الشهر؟ «📅 التقويم»', 'a[href="/projects/calendar"]'); await shot(e, 4); await clearHl(e);
      await go(e, '/projects/calendar'); await cap(e, 'التقويم: كل يوم عليه مواعيد التسليم — تعرف أسبوعك شكله إيه من نظرة'); await shot(e, 5.5); });

    // ٢) تقرا المشروع والمهمة
    await go(e, `/projects/${pid}`);
    await cap(e, 'ده المشروع: الهدف فوق — ده اللي كل الشغل رايح له. والدايرة = الفريق خلّص كام في المية'); await shot(e, 6);
    await T(e, async () => { await cap(e, 'وشريط الوقت: الخط الأسود = الوقت اللي فات، والأصفر = اللي اتعمل. لو الأسود سابق الأصفر يبقى في تأخير', '.tbar.big'); await shot(e, 6.5); await clearHl(e); });
    await T(e, async () => { await e.locator('.tabs .chip:has-text("الخط الزمني")').click(); await e.waitForTimeout(1800);
      await cap(e, '«📅 الخط الزمني»: مهمتك فين في المشروع، وقبلها إيه وبعدها إيه، والخط الأحمر = النهارده', '.gantt'); await shot(e, 6.5); await clearHl(e);
      await e.locator('.tabs .chip:has-text("المهام")').click(); await e.waitForTimeout(1200); });
    await T(e, async () => { await openItem(e, 'تصوير صور المنتج');
      await cap(e, 'افتح مهمتك واقرا كويس: المسؤول (إنت)، وآخر موعد، والأولوية — «مهم» يعني تبدأ بيها'); await shot(e, 6.5);
      await cap(e, 'و«التفاصيل والمطلوب بالظبط»: ده المقياس اللي هيتقبل أو يرجع عليه شغلك. اقراه قبل ما تبدأ', '.pm-sh label.f'); await shot(e, 6.5); await clearHl(e);
      await e.fill('.pm-sh textarea[placeholder="اكتب رسالة…"]', 'الخلفية بيضاء سادة ولا ممكن رخام فاتح؟');
      await cap(e, 'مش فاهم حاجة؟ اسأل تحت في «💬 النقاش حول هذا المخرج» — المدير بيوصله ويرد عليك هنا', '.pm-sh textarea[placeholder="اكتب رسالة…"]'); await shot(e, 6); await clearHl(e);
      await e.locator('.pm-sh button:has-text("إرسال")').click(); await e.waitForTimeout(2000); });

    // ٣) تبدأ وتقسّمها بمواعيدك
    await T(e, async () => {
      await cap(e, 'هتبدأ؟ اضغط «▶ بدأت فيه» — كده المدير شايف إن الشغل ماشي', '.pm-sh button:has-text("بدأت فيه")'); await shot(e, 4.5); await clearHl(e);
      await e.locator('.pm-sh button:has-text("بدأت فيه")').click(); await e.waitForTimeout(2000);
      await cap(e, 'دلوقتي قسّم المهمة لخطوات صغيرة، ولكل خطوة ميعاد إنت تحدده', '.pm-sh input[placeholder^="＋ خطوة"]'); await shot(e, 5); await clearHl(e);
      const step = async (txt, d) => { await e.fill('.pm-sh input[placeholder^="＋ خطوة"]', txt); await e.waitForTimeout(400);
        const dt = e.locator('.pm-sh input[type=date]'); if (await dt.count()) await dt.last().fill(iso(d)); await shot(e, 2);
        const btn = e.locator('.pm-sh button:has-text("ضيف")'); if (await btn.count()) await btn.first().click(); else await e.press('.pm-sh input[placeholder^="＋ خطوة"]', 'Enter'); await e.waitForTimeout(1500); };
      await step('تجهيز الخلفية والإضاءة', 1); await step('التصوير من ٣ زوايا', 2); await step('اختيار أحسن ٦ صور وتعديلها', 3);
      await cap(e, 'كده عملت خطتك بمواعيدها — ولو خطوة اتأخرت عن ميعادها بتنوّر أحمر'); await shot(e, 5);
      await e.locator('.pm-sh .ck').first().click(); await e.waitForTimeout(1500);
      await cap(e, 'وكل ما تخلّص خطوة اضغط ✓ جنبها — العدّاد فوق بيقول خلّصت كام من كام', '.pm-sh .ck'); await shot(e, 5); await clearHl(e);
      for (let i = 0; i < 2; i++) { const u = e.locator('.pm-sh .ck:not(.on)'); if (await u.count()) { await u.first().click(); await e.waitForTimeout(1200); } } });

    // ٤) التسليم
    await T(e, async () => {
      await cap(e, 'خلصت؟ انزل لـ «📤 سلّم»: اكتب عملت إيه بالظبط', '.pm-sh textarea[placeholder="عملت إيه؟"]'); await shot(e, 4.5); await clearHl(e);
      await e.fill('.pm-sh textarea[placeholder="عملت إيه؟"]', '٦ صور على خلفية بيضاء من ٣ زوايا، مقاس ١٠٨٠×١٠٨٠'); await shot(e, 2.5);
      await e.locator('.pm-sh input[type=file]').first().setInputFiles([{ name: 'صورة-١.png', mimeType: 'image/png', buffer: await pic('صورة المنتج ١', '#fff6cc') }, { name: 'صورة-٢.png', mimeType: 'image/png', buffer: await pic('صورة المنتج ٢', '#e8f0ff') }]);
      await e.waitForTimeout(5000);
      await cap(e, 'وارفع الشغل نفسه من «📎 ملفات أو صور» — أو حط لينك لو الملفات على Drive', '.pm-sh label:has-text("ملفات أو صور")'); await shot(e, 5.5); await clearHl(e);
      await cap(e, 'وبعدين «سلّم»', '.pm-sh button.b.y:has-text("سلّم")'); await shot(e, 3); await clearHl(e);
      await e.locator('.pm-sh button.b.y:has-text("سلّم")').first().click(); await e.waitForTimeout(2500);
      await cap(e, 'اتسلّم ✓ — المهمة بقت «في انتظار المراجعة»، والمدير وصله إشعار'); await shot(e, 4.5); await esc(e); });

    // المدير بيرجّعها (مش بيتصوّر)
    try { await go(p, `/projects/${pid}`); await openItem(p, 'تصوير صور المنتج');
      await p.fill('.pm-sh textarea[placeholder^="ملاحظتك"]', 'الصور حلوة، بس اللوجو مش باين — حطه في الركن اليمين تحت وكبّره شوية');
      await p.locator('.pm-sh button:has-text("رجّعه للتعديل")').click(); await p.waitForTimeout(2500); await esc(p); } catch (err) { console.log('return failed:', String(err).split('\n')[0]); }

    // ٥) رجعت لك: تعدّل وتسلّم تاني
    await card(e, 'لو المهمة رجعت لك', 'ده عادي — اقرا الملاحظة، عدّل، وسلّم تاني', 4.5);
    await go(e, '/projects');
    await T(e, async () => { await e.locator('.chips').first().locator('.chip:has-text("الكل")').click(); await e.waitForTimeout(800);
      await cap(e, 'بيوصلك إشعار، والمهمة في «شغلي» مكتوب عليها «رجع للتعديل»', '.it:has-text("تصوير")'); await shot(e, 5); await clearHl(e); });
    await go(e, `/projects/${pid}`);
    await T(e, async () => { await openItem(e, 'تصوير صور المنتج');
      await cap(e, 'افتحها وشوف «التسليمات»: تحت تسليمك مكتوب «↩️ رجع» وملاحظة المدير بالظبط', '.pm-sh b:has-text("التسليمات")'); await shot(e, 6.5); await clearHl(e);
      await cap(e, 'عدّل اللي اتطلب بس، واكتب عدّلت إيه، وارفع النسخة الجديدة', '.pm-sh textarea[placeholder="عملت إيه؟"]'); await shot(e, 5); await clearHl(e);
      await e.fill('.pm-sh textarea[placeholder="عملت إيه؟"]', 'تم التعديل: اللوجو في الركن اليمين تحت وأكبر');
      await e.locator('.pm-sh input[type=file]').first().setInputFiles([{ name: 'صورة-١-معدلة.png', mimeType: 'image/png', buffer: await pic('صورة المنتج ١ — معدّلة', '#fff6cc') }]);
      await e.waitForTimeout(5000); await shot(e, 3);
      await e.locator('.pm-sh button.b.y:has-text("سلّم")').first().click(); await e.waitForTimeout(2500);
      await cap(e, 'اتسلّمت تاني ✓ — والتسليمتين محفوظين بالترتيب، فالمدير شايف إيه اللي اتغيّر'); await shot(e, 5); await esc(e); });

    // المدير بيقبل (مش بيتصوّر)
    try { await go(p, `/projects/${pid}`); await openItem(p, 'تصوير صور المنتج');
      await p.fill('.pm-sh textarea[placeholder^="ملاحظتك"]', 'تمام كده ✅'); await p.locator('.pm-sh button:has-text("اقبل")').click(); await p.waitForTimeout(2500); await esc(p); } catch (err) { console.log('accept failed:', String(err).split('\n')[0]); }

    await go(e, `/projects/${pid}`);
    await T(e, async () => { await openItem(e, 'تصوير صور المنتج');
      await cap(e, 'ولما يتقبل: «✅ تم القبول» — ونسبة إنجاز المشروع بتزيد لوحدها'); await shot(e, 5.5); await esc(e); });
    await T(e, async () => { await cap(e, 'وتبدأ في اللي بعدها: «مونتاج فيديو ٣٠ ثانية» — بنفس الطريقة', '.card2:has-text("مونتاج")'); await shot(e, 5); await clearHl(e); });

    await go(e, '/projects');
    await cap(e, 'يومك كعضو:\n١) الصبح: افتح «شغلي» وابدأ بـ«متأخر» وبعدين «هذا الأسبوع»\n٢) قسّم كل مهمة لخطوات بمواعيد، وعلّم ✓ أول بأول\n٣) سلّم بالملف أو اللينك — ولو رجعت، عدّل وسلّم تاني'); await shot(e, 9);
    await cap(e, 'محتاج وقت زيادة؟ اكتبها في نقاش المهمة بدري، قبل الميعاد — المدير هو اللي بيغيّر الميعاد'); await shot(e, 5.5);
    await card(e, 'ومن الموبايل كمان', 'في تطبيق الموظفين ← «مشاريعي»: تشوف مهامك ومواعيدها، وتسلّم بصورة من الكاميرا على طول', 6);
    await card(e, 'انتهى الفيديو ✓', 'افتح «شغلي» دلوقتي وشوف المطلوب منك', 4);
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
