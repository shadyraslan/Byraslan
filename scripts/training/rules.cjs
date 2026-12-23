// فيديوهات قواعد الحضور (vstr): vstr1 للموظفين، vstr2 للموارد البشرية (الموافقات) — نفس أدوات staff-parts.cjs
// فيديو تدريب تطبيق الموظفين (طولي للموبايل): التطبيق نفسه متبني ويب (expo export) وشغّال على السيرفر الحقيقي بحساب «موظف تدريب».
// الحضور والانصراف، الإجازة والسلفة والإذن، العهدة، ساعاتي ومرتبي وأوراقي.
// الاستخدام: APP=http://localhost:8099 TRAIN_USER=01099990003 TRAIN_PW=... node staff-app.cjs vst1
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path'); const http = require('http'); const { execFileSync } = require('child_process');
const APP = 'http://localhost:8099/m'; // التطبيق متبني على /m (baseUrl)
const WEB = process.env.WEBDIR || 'staffweb';
const which = 'vstr';
const out = path.resolve(process.env.OUT || 'out'); let dir = path.join(out, 'p0');
const VW = 390, VH = 693, OW = 1080, OH = 1920; // 9:16
let frames = []; let n = 0; const logs = [];
const log = (...a) => { logs.push(a.join(' ')); console.log(...a); };

// سيرفر صغير للتطبيق (أي مسار مش ملف ← index.html)
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.json': 'application/json', '.ico': 'image/x-icon' };
const srv = http.createServer((q, r) => {
  let f = path.join(WEB, decodeURIComponent(q.url.split('?')[0]).replace(/^\/m(?=\/|$)/, ''));
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(WEB, 'index.html');
  r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});

async function shot(p, sec) { const f = path.join(dir, String(n++).padStart(4, '0') + '.jpg'); await p.screenshot({ path: f, type: 'jpeg', quality: 92 }); frames.push({ f, sec }); }
// الكلام تحت (أو فوق لو العنصر تحت) + مربع أصفر على العنصر
async function cap(p, text, loc) {
  let box = null;
  if (loc) { try { const l = loc.first(); await l.scrollIntoViewIfNeeded({ timeout: 4000 }); await p.waitForTimeout(300); box = await l.boundingBox(); } catch { box = null; } }
  await p.evaluate(({ text, box }) => {
    let c = document.getElementById('__cap');
    if (!c) { c = document.createElement('div'); c.id = '__cap'; document.body.appendChild(c); }
    c.style.cssText = 'position:fixed;left:12px;right:12px;bottom:16px;pointer-events:none;z-index:2147483647;background:rgba(10,10,10,.9);color:#fff;font:700 19px/1.55 Cairo,Tahoma,sans-serif;padding:10px 14px;border-radius:14px;border:2px solid #F5C800;direction:rtl;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.35);white-space:pre-line';
    c.textContent = text; c.style.display = text ? 'block' : 'none';
    document.querySelectorAll('.__hl').forEach((e) => e.remove());
    if (box) { const h = document.createElement('div'); h.className = '__hl';
      h.style.cssText = `position:fixed;left:${box.x - 6}px;top:${box.y - 6}px;width:${box.width + 12}px;height:${box.height + 12}px;border:4px solid #F5C800;border-radius:14px;box-shadow:0 0 0 9999px rgba(0,0,0,.3);z-index:2147483646;pointer-events:none`;
      document.body.appendChild(h);
      if (box.y + box.height > innerHeight - 170) { c.style.bottom = 'auto'; c.style.top = '14px'; } }
  }, { text, box });
}
const clear = (p) => p.evaluate(() => { document.querySelectorAll('.__hl').forEach((e) => e.remove()); const c = document.getElementById('__cap'); if (c) c.style.display = 'none'; });
async function card(p, title, sub, sec = 4) {
  const q = await p.context().newPage(); await q.setViewportSize({ width: VW, height: VH });
  await q.setContent(`<html dir="rtl"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@600;800&display=swap" rel="stylesheet"></head><body style="margin:0;height:100vh;display:grid;place-items:center;background:#111;font-family:Cairo,Tahoma,sans-serif">
    <div style="text-align:center;padding:0 22px"><div style="display:inline-block;background:#F5C800;color:#111;font-weight:800;border-radius:999px;padding:4px 16px;font-size:15px">باي رسلان · تدريب</div>
    <div style="color:#fff;font-size:30px;font-weight:800;margin-top:18px;line-height:1.35">${title}</div><div style="color:#F5C800;font-size:18px;line-height:1.7;margin-top:12px;font-weight:600;white-space:pre-line">${sub}</div></div></body></html>`);
  await q.waitForTimeout(1500); await shot(q, sec); await q.close();
}
const iso = (d) => new Date(Date.now() + d * 864e5 + 2 * 3600e3).toISOString().slice(0, 10);
async function pic(ctx, label, bg, w = 600, h = 800) {
  const t = await ctx.newPage(); await t.setViewportSize({ width: w, height: h });
  await t.setContent(`<body style="margin:0;height:100vh;display:grid;place-items:center;background:${bg};font:800 44px Tahoma;color:#111;text-align:center">${label}</body>`);
  const buf = await t.screenshot({ type: 'jpeg', quality: 80 }); await t.close(); return buf;
}


const pk = path.join(out, 'pack_vstr'); fs.mkdirSync(pk, { recursive: true });
function begin(name) { dir = path.join(out, name); fs.mkdirSync(dir, { recursive: true }); frames = []; n = 0; log('== ' + name); }
function finish(name) {
  if (!frames.length) return;
  const list = path.join(out, name + '.txt');
  fs.writeFileSync(list, frames.map((x) => `file '${x.f}'\nduration ${x.sec}`).join('\n') + `\nfile '${frames[frames.length - 1].f}'\n`);
  const tmp = path.join(out, name + '.part.mp4');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=${OW}:${OH}:force_original_aspect_ratio=decrease,pad=${OW}:${OH}:(ow-iw)/2:(oh-ih)/2,fps=30,scale=out_range=tv,format=yuv420p`, '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-profile:v', 'main', '-movflags', '+faststart', tmp], { stdio: 'inherit' });
  fs.renameSync(tmp, path.join(pk, name + '.mp4'));
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.jpg')).filter((_, i) => i % 8 === 0)) fs.copyFileSync(path.join(dir, f), path.join(pk, name + '_' + f));
}

(async () => {
  await new Promise((r) => srv.listen(8099, r));
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const mk = async () => {
    const ctx = await b.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: OW / VW, locale: 'ar-EG', timezoneId: 'Africa/Cairo', permissions: ['geolocation', 'camera'], geolocation: { latitude: 31.22695, longitude: 29.94782, accuracy: 12 }, isMobile: true, hasTouch: true });
    const e = await ctx.newPage(); e.setDefaultTimeout(15000); e.on('pageerror', (x) => log('PAGEERROR ' + x.message)); return { ctx, e };
  };
  let { ctx, e } = await mk();
  const T = async (name, fn) => { try { await fn(); } catch (err) { log('step skipped [' + name + ']:', String(err).split('\n')[0]); try { await clear(e); } catch {} } };
  const tx = (t, exact = true) => e.getByText(t, { exact });
  const tap = async (t, exact = true) => { await tx(t, exact).last().click(); await e.waitForTimeout(1500); };
  const ph = (t) => e.getByPlaceholder(t);
  const home = async () => { await e.goto(APP + '/', { waitUntil: 'domcontentloaded' }); await e.waitForTimeout(3500); };
  const tile = async (t) => { await home(); await e.mouse.wheel(0, 500); await e.waitForTimeout(700); await tap(t); };
  const upload = async (clickFn, buf, name) => { const [fc] = await Promise.all([e.waitForEvent('filechooser', { timeout: 10000 }), clickFn()]); await fc.setFiles({ name, mimeType: 'image/jpeg', buffer: buf }); await e.waitForTimeout(2000); };
  const login = async (u, pw, show) => {
    await e.goto(APP + '/', { waitUntil: 'domcontentloaded' }); await e.waitForTimeout(5000);
    if (show) { await cap(e, 'ادخل باسم المستخدم بتاعك أو رقم موبايلك', ph('اسم المستخدم أو رقم الموبايل')); await shot(e, 4.5); await clear(e); }
    for (let i = 2; i < u.length + 2; i += 2) { await ph('اسم المستخدم أو رقم الموبايل').fill(u.slice(0, Math.min(i, u.length))); if (show) await shot(e, 0.15); }
    if (show) { await cap(e, 'ونفس الرقم السري بتاعك على السيستم', ph('الرقم السري')); await shot(e, 3); await clear(e); }
    for (let i = 1; i <= pw.length; i++) { await ph('الرقم السري').fill(pw.slice(0, i)); if (show) await shot(e, 0.15); }
    if (show) { await cap(e, 'واضغط «دخول»', tx('دخول')); await shot(e, 2.5); await clear(e); }
    await tap('دخول'); await e.waitForTimeout(4500);
    if (await tx('قريت اللايحة وموافق').count()) {
      if (show) { await cap(e, 'أول مرة بس: اقرا «لايحة الشغل» للآخر واضغط «قريت اللايحة وموافق»', tx('قريت اللايحة وموافق')); await shot(e, 5.5); await clear(e); }
      await tap('قريت اللايحة وموافق'); await e.waitForTimeout(3000); }
    if (await tx('هيا بنا').count()) { if (show) await shot(e, 2.5); await tap('هيا بنا'); }
  };
  const selfie = await pic(ctx, '🙂<br>سيلفي', '#fff6cc');
  const receipt = await pic(ctx, '🧾<br>فاتورة<br>١٢٠ ج', '#ffffff');
  const N = (i, all = 6) => `الجزء ${i} من ${all}`;
  const far = { latitude: 31.2601, longitude: 29.9952, accuracy: 15 }; // بعيد عن الفرع (لجزء الطيار)
  const hhmm = (ms) => new Date(ms + 2 * 3600e3).toISOString().slice(11, 16);
  let inAt = 0;
  try {
    const SP = String(process.env.SHOT_PATHS || ''); const only2 = SP.startsWith('only2'); const t2 = (SP.split('|')[1] || '').trim();
    if (!only2) {
    // ١) للموظفين
    begin('vstr1');
    await card(e, 'قواعد الحضور والانصراف', 'إزاي يومك بيتحسب\nعلى تطبيق الموظفين', 5);
    await T('login', () => login(process.env.TRAIN_USER, process.env.TRAIN_PW, false));
    await T('home', async () => {
      await home();
      await cap(e, 'كل يومك من هنا: الحضور والانصراف من التطبيق بس — ومحدش بيعدّل مواعيد بإيده'); await shot(e, 5.5); await clear(e);
      if (await tx('🔐 اعمل رقمك السري للحضور', false).count()) {
        await cap(e, 'أول حاجة: اعمل رقمك السري للحضور.\nلو موبايلك فصل، زميلك يسجّلك بيه', tx('🔐 اعمل رقمك السري للحضور', false)); await shot(e, 6); await clear(e); }
    });
    await T('punch-in', async () => {
      await cap(e, 'وصلت الشغل؟ «حضور»', tx('حضور')); await shot(e, 3); await clear(e);
      await tap('حضور'); await e.waitForTimeout(2500);
      await cap(e, 'لازم تكون في مكان شغلك (فرعك أو المكان المتسجّل ليك) — من أي مكان تاني مش هيتسجّل', tx('تم تحديد موقعك', false)); await shot(e, 6); await clear(e);
      await cap(e, 'والسيلفي إجباري في كل حضور وانصراف', tx('صوّر سيلفي')); await shot(e, 4); await clear(e);
      await upload(() => tx('صوّر سيلفي').last().click(), selfie, 'selfie.jpg');
      await tx('تسجيل حضور').last().click(); inAt = Date.now(); await e.waitForTimeout(4000);
      await cap(e, '✅ اتسجّل حضورك.\nمن موبايل جديد أو موبايل زميل؟ بيستنى موافقة الموارد البشرية'); await shot(e, 6); await clear(e);
      await tap('تمام'); await e.waitForTimeout(2500);
    });
    await T('break', async () => {
      await cap(e, 'ساعة الراحة: ساعة في اليوم، تاخدها على كذا مرة.\nدوس «توقف للراحة»', tx('توقف للراحة')); await shot(e, 6); await clear(e);
      await tap('توقف للراحة'); await e.waitForTimeout(2000);
      await cap(e, 'الوقت بيتحسب. وقبل ما الساعة تخلص بـ٥ دقايق بيوصلك تنبيه'); await shot(e, 5); await clear(e);
      await cap(e, 'رجعت؟ «عودة للعمل»', tx('عودة للعمل')); await shot(e, 3.5); await clear(e);
      await tap('عودة للعمل'); await e.waitForTimeout(2000); await shot(e, 2);
    });
    await card(e, 'الانصراف الأوتوماتيك', 'سبت مكان الشغل أكتر من ساعة الراحة\n← انصراف من ساعة ما خرجت\n\nالموبايل بطّل يبعت مكانك ٣٠ دقيقة\n← انصراف بآخر إشارة\n(قبلها بـ١٠ دقايق: «افتح التطبيق»)', 9);
    await card(e, 'خلّي التطبيق شغال', 'الإعدادات ← التطبيقات\n← تطبيق الموظفين ← البطارية\n← «بدون قيود»\n\nولو اتسجّلك انصراف وانت لسه شغال:\nسجّل حضور تاني على طول', 8);
    await card(e, 'بعد ٩ ساعات', 'التطبيق بيسألك «لسه شغال؟»\nانصراف أو إضافي\n\nالإضافي بموافقة الموارد البشرية بس\nعدّى ١٢ بالليل من غير انصراف\n← ٩ ساعات بس', 8);
    await T('buddy', async () => {
      await home();
      await cap(e, 'موبايلك فصل أو نسيته؟ زميلك يسجّلك من هنا', tx('موبايل زميلك فاصل؟ سجّل له حضور أو انصراف')); await shot(e, 5); await clear(e);
      await tap('موبايل زميلك فاصل؟ سجّل له حضور أو انصراف'); await e.waitForTimeout(2000);
      await cap(e, 'يختار اسمك ← انت تكتب رقمك السري ← سيلفي ليك.\nوبيتكتب مين اللي سجّلك'); await shot(e, 7); await clear(e);
    });
    await card(e, 'ممنوع', 'تدخل بحساب زميلك من موبايلك\n← بيتعلّم «موبايل زميل: فلان»\nويستنى موافقة الموارد البشرية بالسيلفي\n\n٥ مرات رقم سري غلط ← قفل ربع ساعة', 8);
    await card(e, 'للطيارين', 'الحضور من فرعك\nالانصراف من الفرع ← عادي\nالانصراف من برّه الفرع\n← صوّر إيصال آخر أوردر', 7);
    await T('pilot-out', async () => {
      await ctx.setGeolocation(far);
      while (Date.now() - inAt < 125000) await e.waitForTimeout(5000); // الانصراف بعد الحضور بدقيقتين على الأقل (عشان مثال الرفض)
      await home();
      await cap(e, 'مثال: طيار خلّص عند عميل وعايز يقفل انصراف', tx('انصراف')); await shot(e, 4); await clear(e);
      await tap('انصراف'); await e.waitForTimeout(3000);
      await upload(() => tx('صوّر سيلفي').last().click(), selfie, 'selfie2.jpg');
      await tx('تسجيل انصراف').last().click(); await e.waitForTimeout(4000);
      await cap(e, 'من برّه الفرع: التطبيق بيطلب صورة إيصال آخر أوردر', tx('🧾 صورة إيصال آخر أوردر', false)); await shot(e, 6); await clear(e);
      await upload(() => tx('صوّر الإيصال').last().click(), receipt, 'receipt.jpg'); await shot(e, 2.5);
      await tx('تسجيل انصراف').last().click(); await e.waitForTimeout(4500);
      await cap(e, '✅ اتسجّل — والإيصال راح للموارد البشرية تراجعه'); await shot(e, 5); await clear(e);
      await tap('تمام');
    });
    await card(e, 'التحديث', 'لما تنزل نسخة جديدة التطبيق بيقفل\nويطلب التحديث\n\nسطّبها فوق القديمة\nوافتح التطبيق على طول', 7);
    await card(e, 'الخلاصة', '١ حضور وانصراف من مكان شغلك + سيلفي\n٢ الراحة: «توقف للراحة» ← «عودة للعمل»\n٣ خلّي التطبيق شغال في الخلفية\n٤ الإضافي بموافقة الموارد البشرية\n٥ طيار من برّه؟ صوّر الإيصال', 9);
    finish('vstr1');
    }

    // ٢) للموارد البشرية: الموافقات
    begin('vstr2');
    await card(e, 'للموارد البشرية: الموافقات', 'إزاي تقرر في طلبات\nالحضور والانصراف', 5);
    await ctx.close(); ({ ctx, e } = await mk());
    await T('hlogin', () => login(process.env.TRAIN_USER2, process.env.TRAIN_PW2, false));
    await T('list', async () => {
      await e.goto(APP + '/approvals', { waitUntil: 'domcontentloaded' }); await e.waitForTimeout(5000);
      await cap(e, 'كل الطلبات في «موافقاتي» على تطبيق الموظفين'); await shot(e, 5); await clear(e);
    });
    await T('pilot', async () => {
      await tx('انصراف طيار من برّه الفرع', false).first().click(); await e.waitForTimeout(3500);
      await cap(e, 'انصراف طيار من برّه الفرع: ساعة حضوره وانصرافه وصورة الإيصال'); await shot(e, 6); await clear(e);
      await cap(e, 'الإيصال مظبوط؟ «موافقة» واليوم كله يتحسب', tx('✓ موافقة')); await shot(e, 5); await clear(e);
      const t = t2 || hhmm(inAt + 60000);
      await ph('لو هترفض: اكتب الساعة الصح للانصراف (زي 7:40)').fill(t + ' حسب الإيصال');
      await cap(e, 'مش مظبوط؟ اكتب ساعة الإيصال هنا واضغط «رفض» — الدقايق بعدها ماتتحسبش', tx('✕ رفض')); await shot(e, 7); await clear(e);
      await cap(e, 'والطيار بيوصله إشعار بقرارك والساعة اللي اتحسبت'); await shot(e, 4.5); await clear(e);
    });
    await card(e, 'باقي الطلبات', 'موبايل جديد / موبايل زميل\n← شوف السيلفي: هو؟ وافق. مش هو؟ ارفض\n\nوقت إضافي ← المدير طلب منه يكمّل؟\n\nإجازة أو سلفة ← فيه رصيد؟', 10);
    await card(e, 'مهم', 'مفيش تعديل مواعيد بالإيد\nاللي نسي ← زميله يسجّله بالرقم السري\n\nطلبات مسؤول الموارد البشرية\n← بتروح لشادي', 7);
    finish('vstr2');
  } catch (err) { log('CRASH ' + String(err && err.stack || err).slice(0, 1500)); try { await e.screenshot({ path: path.join(pk, 'crash.png') }); } catch {} }
  await b.close(); srv.close();
  fs.writeFileSync(path.join(pk, 'log.txt'), logs.join('\n') || 'ok');
  execFileSync('tar', ['-cf', path.join(out, 'vstr.tar'), '-C', pk, '.']);
})();
