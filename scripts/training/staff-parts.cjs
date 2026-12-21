// فيديوهات قصيرة لكل جزء في تطبيق الموظفين (vstp) — نفس أدوات staff-app.cjs
// فيديو تدريب تطبيق الموظفين (طولي للموبايل): التطبيق نفسه متبني ويب (expo export) وشغّال على السيرفر الحقيقي بحساب «موظف تدريب».
// الحضور والانصراف، الإجازة والسلفة والإذن، العهدة، ساعاتي ومرتبي وأوراقي.
// الاستخدام: APP=http://localhost:8099 TRAIN_USER=01099990003 TRAIN_PW=... node staff-app.cjs vst1
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path'); const http = require('http'); const { execFileSync } = require('child_process');
const APP = process.env.APP || 'http://localhost:8099';
const WEB = process.env.WEBDIR || 'staffweb';
const which = 'vstp';
const out = path.resolve(process.env.OUT || 'out'); let dir = path.join(out, 'p0');
const VW = 390, VH = 693, OW = 1080, OH = 1920; // 9:16
let frames = []; let n = 0; const logs = [];
const log = (...a) => { logs.push(a.join(' ')); console.log(...a); };

// سيرفر صغير للتطبيق (أي مسار مش ملف ← index.html)
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.json': 'application/json', '.ico': 'image/x-icon' };
const srv = http.createServer((q, r) => {
  let f = path.join(WEB, decodeURIComponent(q.url.split('?')[0]));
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


const pk = path.join(out, 'pack_vstp'); fs.mkdirSync(pk, { recursive: true });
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
  try {
    // ١) التنزيل والدخول
    begin('vstp1');
    await card(e, 'تطبيق الموظفين\nالتنزيل والدخول', N(1), 4);
    await card(e, 'نزّل التطبيق', 'من الموبايل افتح الرابط ده:\nbyraslan.vercel.app/staff\n\nوبعد التنزيل اضغط «تثبيت»\n(أول مرة بس: «السماح» بالتثبيت)', 7);
    await T('login', () => login(process.env.TRAIN_USER, process.env.TRAIN_PW, true));
    await T('home', async () => {
      await cap(e, 'دي الرئيسية: اسمك ووظيفتك وفرعك فوق، وزرار الحضور الكبير في النص'); await shot(e, 5.5);
      await e.mouse.wheel(0, 500); await e.waitForTimeout(800);
      await cap(e, 'وتحت: كل حاجة تخصّك — مرتبك، ساعاتك، الطلبات، العهدة، الجزاءات وأوراقك.\nكل جزء منهم ليه فيديو لوحده'); await shot(e, 7); await clear(e);
    });
    await card(e, 'مهم', 'كل واحد يدخل بحسابه هو بس\nومحدش يدّي الرقم السري لحد\n\nنسيت الرقم السري؟ كلّم هدير', 6);
    finish('vstp1');

    // ٢) الحضور والانصراف
    begin('vstp2');
    await card(e, 'الحضور والانصراف', N(2) + '\n\nأول ما توصل: «حضور»\nآخر اليوم: «انصراف»', 5);
    await home();
    await T('in', async () => {
      await cap(e, 'وصلت الشغل؟ اضغط «حضور»', tx('حضور')); await shot(e, 3.5); await clear(e);
      await tap('حضور'); await e.waitForTimeout(2500);
      await cap(e, 'التطبيق بيحدد مكانك لوحده — لازم الـ GPS يبقى شغال', tx('تم تحديد موقعك', false)); await shot(e, 5); await clear(e);
      await cap(e, 'وبعدين «صوّر سيلفي» — ده اللي بيثبت إنك إنت اللي حضرت', tx('صوّر سيلفي')); await shot(e, 4.5); await clear(e);
      await upload(() => tx('صوّر سيلفي').last().click(), selfie, 'selfie.jpg'); await shot(e, 2);
      await cap(e, 'واضغط «تسجيل حضور»', tx('تسجيل حضور').last()); await shot(e, 3); await clear(e);
      await tx('تسجيل حضور').last().click(); await e.waitForTimeout(4000);
      await cap(e, '✅ اتسجّل حضورك بالساعة.\nلو كنت برّه مكان شغلك أو من موبايل جديد، التسجيل بيروح للمدير يوافق عليه'); await shot(e, 7); await clear(e);
      await tap('تمام'); await e.waitForTimeout(2500);
      await cap(e, 'الرئيسية دلوقتي مكتوب فيها «حاضر من…»، والزرار بقى «انصراف»', tx('حاضر من', false)); await shot(e, 5); await clear(e);
    });
    await card(e, 'مواعيد اليوم', 'اليوم ٩ ساعات منهم ساعة راحة\n(مثلاً من ٩ الصبح لـ ٦)\n\nالمشي قبل الميعاد = خصم\nإلا بإذن من المدير', 7);
    await T('out', async () => {
      await home();
      await cap(e, 'آخر اليوم: اضغط «انصراف»', tx('انصراف')); await shot(e, 3.5); await clear(e);
      await tap('انصراف'); await e.waitForTimeout(2500);
      await upload(() => tx('صوّر سيلفي').last().click(), selfie, 'selfie2.jpg');
      await ph('ماذا عملت اليوم؟').fill('قفلت الوردية واستلمت البضاعة وجردت التلاجة');
      await cap(e, 'نفس الخطوات: المكان والسيلفي — واكتب تقرير قصير عن يومك', ph('ماذا عملت اليوم؟')); await shot(e, 6); await clear(e);
      await tx('تسجيل انصراف').last().click(); await e.waitForTimeout(4000);
      await cap(e, '✅ اتسجّل انصرافك — وساعاتك بتتحسب لوحدها'); await shot(e, 5); await clear(e);
      await tap('تمام');
    });
    finish('vstp2');

    // ٣) الطلبات
    begin('vstp3');
    await card(e, 'الطلبات', N(3) + '\n\nإجازة · سلفة · إذن · تغيير وردية', 5);
    await T('open', async () => { await tile('إجازة أو سلفة');
      await cap(e, 'من «إجازة أو سلفة»: اختار نوع الطلب', tx('إجازة سنوية')); await shot(e, 5); await clear(e); });
    await T('annual', async () => {
      await tap('إجازة سنوية');
      await ph('2026-11-20').fill(iso(10)); await ph('2026-11-21').fill(iso(11)); await ph('السبب (اختياري)').fill('فرح أخويا');
      await cap(e, 'إجازة: من يوم كام لحد يوم كام (السنة-الشهر-اليوم)، والسبب', ph('2026-11-20')); await shot(e, 6); await clear(e);
      await tap('أرسل الطلب'); await e.waitForTimeout(1500);
      await cap(e, 'اتبعت لمديرك المباشر ✓ ولما يوافق بيروح للموارد البشرية. الرد بيوصلك إشعار'); await shot(e, 6); await clear(e);
    });
    await T('advance', async () => {
      await tap('سلفة');
      await ph('جنيه').fill('1000'); await e.locator('input').nth(1).fill('2'); await ph('السبب (اختياري)').fill('مصاريف مدارس');
      await cap(e, 'سلفة: المبلغ وعلى كام قسط يتخصم من المرتب', ph('جنيه')); await shot(e, 6); await clear(e);
      await tap('أرسل الطلب'); await e.waitForTimeout(1500); await shot(e, 1.5);
    });
    await T('permit', async () => {
      await tap('إذن انصراف بدري');
      await ph('2026-11-20').fill(iso(2)); await ph('15:00').fill('15:00'); await ph('السبب (اختياري)').fill('ميعاد دكتور');
      await cap(e, 'إذن انصراف بدري أو تأخير: اليوم والساعة والسبب', ph('15:00')); await shot(e, 6); await clear(e);
      await tap('أرسل الطلب'); await e.waitForTimeout(1800);
      await cap(e, 'لو المدير وافق، الوقت ده بيتسجّل عليك «رصيد ساعات» تعوّضه بعدين — أو بيسامحك فيه'); await shot(e, 6.5); await clear(e);
    });
    await T('shift', async () => {
      await tap('تغيير وردية'); await e.waitForTimeout(1200);
      await cap(e, 'تغيير وردية: «ورديتك دلوقتي» مكتوبة، واختار الوردية اللي عايزها', tx('مسائي', false)); await shot(e, 5.5); await clear(e);
      await tx('مسائي', false).first().click(); await e.waitForTimeout(500);
      await ph('2026-11-20').fill(iso(5)); await ph('2026-11-21').fill(iso(9));
      await cap(e, '«لفترة» من يوم لحد يوم، أو «على طول»', tx('لفترة')); await shot(e, 5); await clear(e);
      await tap('أرسل الطلب'); await e.waitForTimeout(1800); await shot(e, 2);
    });
    await T('list', async () => {
      await e.mouse.wheel(0, 900); await e.waitForTimeout(800);
      await cap(e, 'وتحت: كل طلباتك وحالتها — «في الانتظار» لحد ما يتردّ عليها، وبعدها «تمت الموافقة» أو «تم الرفض» والرد مكتوب', tx('طلباتي')); await shot(e, 7); await clear(e);
      await cap(e, 'غيّرت رأيك قبل الرد؟ «إلغاء الطلب»', tx('إلغاء الطلب')); await shot(e, 4); await clear(e);
    });
    finish('vstp3');

    // ٤) العهدة
    begin('vstp4');
    await card(e, 'العهدة', N(4) + '\n\nالفلوس اللي معاك من الشركة\nصرفت منها · سلّمت الباقي', 5);
    await T('custody', async () => {
      await tile('عهدتي');
      await cap(e, '«عهدتي»: الرقم الكبير = الباقي معاك دلوقتي'); await shot(e, 5);
      await cap(e, 'صرفت منها؟ «صرفت من العهدة»', tx('صرفت من العهدة')); await shot(e, 3.5); await clear(e);
      await tap('صرفت من العهدة');
      await ph('المبلغ (جنيه)').fill('120');
      await tx('مستلزمات وأدوات نظافة').first().click(); await e.waitForTimeout(500);
      await ph('التفاصيل (مثلاً: بنزين العربية 3)').fill('أكياس وشنط للفرع');
      await cap(e, 'اكتب المبلغ، واختار صرفت في إيه وعلى أنهي فرع', ph('المبلغ (جنيه)')); await shot(e, 6); await clear(e);
      await upload(() => tx('📷 صوّر الفاتورة / الإيصال').click(), receipt, 'receipt.jpg');
      await cap(e, 'وصوّر الفاتورة — من غير صورة مش هيتسجّل'); await shot(e, 5);
      await tap('سجّل'); await e.waitForTimeout(2000);
      await cap(e, 'اتخصم من عهدتك ✓ — ولو المبلغ أكبر من الحد بيستنى موافقة المدير'); await shot(e, 5.5); await clear(e);
      await cap(e, 'فاضل معاك باقي؟ سلّمه واضغط «سلّمت الباقي»', tx('سلّمت الباقي')); await shot(e, 4); await clear(e);
      await tap('سلّمت الباقي'); await ph('سلّمت لمين؟').fill('مدير الفرع');
      await cap(e, 'المبلغ بيتكتب لوحده، واكتب سلّمته لمين', ph('سلّمت لمين؟')); await shot(e, 5); await clear(e);
      await tap('سجّل'); await e.waitForTimeout(2000);
      await e.mouse.wheel(0, 600); await e.waitForTimeout(800);
      await cap(e, 'التسليم بيستنى اللي استلم يأكد — وكل الحركات متسجّلة تحت'); await shot(e, 6); await clear(e);
    });
    finish('vstp4');

    // ٥) ساعاتي ومرتبي وجزاءاتي وأوراقي
    begin('vstp5');
    await card(e, 'ساعاتي · مرتبي\nجزاءاتي · أوراقي', N(5), 5);
    await T('hours', async () => { await tile('ساعاتي');
      await cap(e, '«ساعاتي»: اشتغلت كام ساعة وكام يوم الشهر ده، والتأخير والغياب لو فيه'); await shot(e, 6); await clear(e); });
    await T('salary', async () => { await tile('مرتبي');
      await cap(e, '«مرتبي»: كشف كل شهر بالتفصيل — الأساسي والإضافي والخصومات والسلف'); await shot(e, 6); await clear(e); });
    await T('pen', async () => { await tile('جزاءاتي');
      await cap(e, '«جزاءاتي»: أي جزاء عليك بسببه — لفت نظر، إنذار، خصم أيام، خصم مبلغ، أو أيام من راحتك الأسبوعية بقت شغل'); await shot(e, 7.5); await clear(e);
      await cap(e, 'اقرا الجزاء واضغط «استلمت الجزاء»', tx('استلمت الجزاء')); await shot(e, 4); await clear(e);
      await tap('استلمت الجزاء'); await e.waitForTimeout(1500);
      await cap(e, 'الاستلام معناه إنك قريته بس — لو عندك اعتراض كلّم مديرك'); await shot(e, 5); await clear(e); });
    await T('docs', async () => { await tile('أوراقي');
      await tap('شهادة مرتب'); await ph('موجّهة لمين؟ (مثلاً: بنك مصر، السفارة…)').fill('بنك مصر'); await ph('الغرض (مثلاً: قرض، فيزا…)').fill('قرض');
      await cap(e, '«أوراقي»: عايز شهادة مرتب أو شهادة إنك شغال هنا؟ اختار الورقة ولمين والغرض و«أرسل الطلب»'); await shot(e, 7); await clear(e);
      await cap(e, 'ولما تجهز بتلاقيها هنا «جاهزة» وتفتحها من الموبايل'); await shot(e, 4.5); await clear(e); });
    finish('vstp5');

    // ٦) للمديرين
    begin('vstp6');
    await card(e, 'للمديرين', N(6) + '\n\nموافقاتي · طلب لحد من فريقك', 5);
    await ctx.close(); ({ ctx, e } = await mk());
    await T('mlogin', () => login(process.env.TRAIN_USER2, process.env.TRAIN_PW2, false));
    await T('tile', async () => { await home(); await e.mouse.wheel(0, 500); await e.waitForTimeout(700);
      await cap(e, 'لو إنت مدير، هتلاقي «موافقاتي» — والرقم عليها = طلبات مستنياك', tx('موافقاتي')); await shot(e, 5); await clear(e);
      await tap('موافقاتي'); await e.waitForTimeout(2000);
      await cap(e, 'كل طلبات فريقك هنا: إجازات، سلف، أذون، تغيير ورديات…'); await shot(e, 5); await clear(e); });
    await T('permit', async () => {
      await tx('إذن', false).first().click(); await e.waitForTimeout(1200);
      await cap(e, 'اضغط على الطلب يفتح. في الإذن عندك اختيارين:\n«الوقت رصيد ساعات» يعوّضه بعدين، أو «مسامح»', tx('✓ موافقة — الوقت رصيد ساعات')); await shot(e, 7); await clear(e);
      await tap('✓ موافقة — الوقت رصيد ساعات'); await e.waitForTimeout(2000); await shot(e, 2);
    });
    await T('shift', async () => {
      await tx('وردية', false).first().click(); await e.waitForTimeout(1200);
      await cap(e, 'تغيير الوردية: وافق أو ارفض', tx('✓ موافقة')); await shot(e, 4.5); await clear(e);
      await tap('✓ موافقة'); await e.waitForTimeout(2000); await shot(e, 2);
    });
    await T('leave', async () => {
      await tx('موافقة المدير المباشر', false).first().click(); await e.waitForTimeout(1200);
      await cap(e, 'الإجازة والسلفة: موافقتك بتبعتها للموارد البشرية للموافقة النهائية', tx('✓ موافقة')); await shot(e, 6); await clear(e);
      await ph('ملاحظتك (إجبارية عند الرفض)').fill('الأسبوع ده جرد، أجّلها أسبوع').catch(() => ph('ملاحظة (اختياري)').fill('الأسبوع ده جرد، أجّلها أسبوع'));
      await cap(e, 'ولو هترفض اكتب السبب — بيوصل للموظف', tx('✕ رفض')); await shot(e, 5); await clear(e);
      await tap('✕ رفض'); await e.waitForTimeout(2000); await shot(e, 2);
    });
    await T('forteam', async () => {
      await tile('إجازة أو سلفة');
      await cap(e, 'عايز تطلب حاجة لحد من فريقك (مثلاً تعبان ومش قادر يفتح التطبيق)؟ من «الطلب لـ» اختار اسمه', tx('الطلب لـ')); await shot(e, 6.5); await clear(e);
      await tx('موظف تدريب').first().click(); await e.waitForTimeout(500);
      await tap('عارضة'); await ph('2026-11-20').fill(iso(1)); await ph('2026-11-21').fill(iso(1)); await ph('السبب (اختياري)').fill('تعبان');
      await cap(e, 'وكمّل الطلب عادي و«أرسل الطلب» — بيروح للموارد البشرية على طول', tx('أرسل الطلب')); await shot(e, 6); await clear(e);
    });
    await card(e, 'خلاص كده ✓', 'أي سؤال: «المحادثات» ← هدير', 4);
    finish('vstp6');
  } catch (err) { log('CRASH ' + String(err && err.stack || err).slice(0, 1500)); try { await e.screenshot({ path: path.join(pk, 'crash.png') }); } catch {} }
  await b.close(); srv.close();
  fs.writeFileSync(path.join(pk, 'log.txt'), logs.join('\n') || 'ok');
  execFileSync('tar', ['-cf', path.join(out, 'vstp.tar'), '-C', pk, '.']);
})();
