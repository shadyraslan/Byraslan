// فيديو تدريب تطبيق الموظفين (طولي للموبايل): التطبيق نفسه متبني ويب (expo export) وشغّال على السيرفر الحقيقي بحساب «موظف تدريب».
// الحضور والانصراف، الإجازة والسلفة والإذن، العهدة، ساعاتي ومرتبي وأوراقي.
// الاستخدام: APP=http://localhost:8099 TRAIN_USER=01099990003 TRAIN_PW=... node staff-app.cjs vst1
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path'); const http = require('http'); const { execFileSync } = require('child_process');
const APP = process.env.APP || 'http://localhost:8099';
const WEB = process.env.WEBDIR || 'staffweb';
const which = process.argv[2] || 'vst1';
if (which === 'vstp') { require('./staff-parts.cjs'); return; }
if (which === 'vstr') { require('./rules.cjs'); return; }
const out = path.resolve(process.env.OUT || 'out'); const dir = path.join(out, which); fs.mkdirSync(dir, { recursive: true });
const VW = 390, VH = 693, OW = 1080, OH = 1920; // 9:16
const frames = []; let n = 0; const logs = [];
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

(async () => {
  await new Promise((r) => srv.listen(8099, r));
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  // مكان التجربة: إسكندرية (الفروع لسه من غير إحداثيات، فالتسجيل بيقبل ويكتب ملاحظة)
  const ctx = await b.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: OW / VW, locale: 'ar-EG', timezoneId: 'Africa/Cairo', permissions: ['geolocation', 'camera'], geolocation: { latitude: 31.2357, longitude: 29.9607, accuracy: 12 }, isMobile: true, hasTouch: true });
  const e = await ctx.newPage(); e.setDefaultTimeout(15000);
  e.on('pageerror', (x) => log('PAGEERROR ' + x.message));
  const T = async (name, fn) => { try { await fn(); } catch (err) { log('step skipped [' + name + ']:', String(err).split('\n')[0]); try { await clear(e); } catch {} } };
  const tx = (t, exact = true) => e.getByText(t, { exact });
  const tap = async (t, exact = true) => { await tx(t, exact).last().click(); await e.waitForTimeout(1500); };
  const ph = (t) => e.getByPlaceholder(t);
  const home = async () => { await e.goto(APP + '/', { waitUntil: 'domcontentloaded' }); await e.waitForTimeout(3500); };
  const upload = async (clickFn, buf, name) => { const [fc] = await Promise.all([e.waitForEvent('filechooser', { timeout: 10000 }), clickFn()]); await fc.setFiles({ name, mimeType: 'image/jpeg', buffer: buf }); await e.waitForTimeout(2000); };
  const selfie = await pic(ctx, '🙂<br>سيلفي', '#fff6cc');
  const receipt = await pic(ctx, '🧾<br>فاتورة<br>١٢٠ ج', '#ffffff');
  try {
    await card(e, 'تطبيق الموظفين\nالشؤون اليومية', 'الحضور والانصراف\nالإجازة والسلفة والإذن\nالعهدة\nساعاتي ومرتبي وأوراقي', 5);
    await card(e, 'نزّل التطبيق', 'من الموبايل افتح الرابط ده:\nbyraslan.vercel.app/staff\n\nوبعد التنزيل اضغط «تثبيت»\n(أول مرة بس: «السماح» بالتثبيت)', 7);

    // ١) الدخول
    await e.goto(APP + '/', { waitUntil: 'domcontentloaded' }); await e.waitForTimeout(5000);
    await T('login', async () => {
      await cap(e, 'ادخل بنفس اسم المستخدم والرقم السري بتوعك على الموقع (أو رقم موبايلك)', ph('اسم المستخدم أو رقم الموبايل')); await shot(e, 4.5); await clear(e);
      const u = process.env.TRAIN_USER; for (let i = 2; i < u.length + 2; i += 2) { await ph('اسم المستخدم أو رقم الموبايل').fill(u.slice(0, Math.min(i, u.length))); await shot(e, 0.2); }
      const pw = process.env.TRAIN_PW; for (let i = 1; i <= pw.length; i++) { await ph('الرقم السري').fill(pw.slice(0, i)); await shot(e, 0.2); }
      await tap('دخول'); await e.waitForTimeout(4000);
    });
    // أول مرة: اللايحة والترحيب
    await T('policy', async () => { if (await tx('قريت اللايحة وموافق').count()) {
      await cap(e, 'أول مرة بس: اقرا «لايحة الشغل» للآخر، واضغط «قريت اللايحة وموافق»', tx('قريت اللايحة وموافق')); await shot(e, 5.5); await clear(e);
      await tap('قريت اللايحة وموافق'); await e.waitForTimeout(3000); } });
    await T('welcome', async () => { if (await tx('هيا بنا').count()) { await shot(e, 3); await tap('هيا بنا'); } });

    // ٢) الحضور
    await T('home', async () => {
      await cap(e, 'دي الرئيسية: اسمك ووظيفتك وفرعك فوق، وزرار «حضور» الكبير في النص'); await shot(e, 5.5);
      await cap(e, 'وصلت الشغل؟ اضغط «حضور»', tx('حضور')); await shot(e, 3.5); await clear(e);
      await tap('حضور');
    });
    await T('punch-in', async () => {
      await e.waitForTimeout(2500);
      await cap(e, 'التطبيق بيحدد مكانك لوحده — لازم الـ GPS يبقى شغال', tx('تم تحديد موقعك', false)); await shot(e, 5); await clear(e);
      await cap(e, 'وبعدين «صوّر سيلفي» — ده اللي بيثبت إنك إنت اللي حضرت', tx('صوّر سيلفي')); await shot(e, 4.5); await clear(e);
      await upload(() => tx('صوّر سيلفي').last().click(), selfie, 'selfie.jpg'); await shot(e, 2.5);
      await cap(e, 'واضغط «تسجيل حضور»', tx('تسجيل حضور').last()); await shot(e, 3); await clear(e);
      await tx('تسجيل حضور').last().click(); await e.waitForTimeout(4000);
      await cap(e, '✅ اتسجّل حضورك بالساعة.\nلو كنت برّه الفرع أو من موبايل جديد، التسجيل بيروح للمدير يوافق عليه'); await shot(e, 7); await clear(e);
      await tap('تمام'); await e.waitForTimeout(2500);
    });
    await T('home-in', async () => {
      await cap(e, 'الرئيسية دلوقتي مكتوب فيها «حاضر من…»، والزرار بقى «انصراف»', tx('حاضر من', false)); await shot(e, 5.5); await clear(e);
      await e.mouse.wheel(0, 500); await e.waitForTimeout(800);
      await cap(e, 'وتحت: كل حاجة تخصّك — مرتبك، ساعاتك، الإجازات والسلف، العهدة، وأوراقك'); await shot(e, 6); await clear(e);
    });

    // ٣) إجازة / سلفة / إذن
    await T('leave', async () => {
      await tap('إجازة أو سلفة');
      await cap(e, 'من «إجازة أو سلفة»: اختار نوع الطلب', tx('إجازة سنوية')); await shot(e, 4.5); await clear(e);
      await tap('إجازة سنوية');
      await ph('2026-11-20').fill(iso(10)); await ph('2026-11-21').fill(iso(11)); await ph('السبب (اختياري)').fill('فرح أخويا');
      await cap(e, 'إجازة: اكتب من يوم كام لحد يوم كام (السنة-الشهر-اليوم)، والسبب', ph('2026-11-20')); await shot(e, 6); await clear(e);
      await tap('أرسل الطلب'); await e.waitForTimeout(1500);
      await cap(e, 'اتبعت للمدير ✓ والرد بيوصلك إشعار'); await shot(e, 4); await clear(e);
    });
    await T('advance', async () => {
      await tap('سلفة');
      await ph('جنيه').fill('1000'); const inst = e.locator('input').nth(1); await inst.fill('2');
      await ph('السبب (اختياري)').fill('مصاريف مدارس');
      await cap(e, 'سلفة: اكتب المبلغ وعلى كام قسط تتخصم من المرتب', ph('جنيه')); await shot(e, 6); await clear(e);
      await tap('أرسل الطلب'); await e.waitForTimeout(1500); await shot(e, 2);
    });
    await T('permit', async () => {
      await tap('إذن انصراف بدري');
      await ph('2026-11-20').fill(iso(2)); await ph('15:00').fill('15:00'); await ph('السبب (اختياري)').fill('ميعاد دكتور');
      await cap(e, 'إذن انصراف بدري أو تأخير: اليوم والساعة والسبب (السبب هنا لازم)', ph('15:00')); await shot(e, 6); await clear(e);
      await tap('أرسل الطلب'); await e.waitForTimeout(2000);
      await e.mouse.wheel(0, 700); await e.waitForTimeout(800);
      await cap(e, 'وتحت «طلباتي»: كل طلب وحالته — «في الانتظار» لحد ما المدير يرد، وبعدها «تمت الموافقة» أو «تم الرفض» والرد مكتوب', tx('طلباتي')); await shot(e, 7); await clear(e);
      await cap(e, 'غيّرت رأيك قبل الرد؟ «إلغاء الطلب»', tx('إلغاء الطلب')); await shot(e, 4); await clear(e);
    });

    // ٤) العهدة
    await home();
    await T('custody', async () => {
      await e.mouse.wheel(0, 500); await e.waitForTimeout(600); await tap('عهدتي');
      await cap(e, '«عهدتي»: الفلوس اللي معاك من الشركة — الرقم الكبير = الباقي معاك دلوقتي'); await shot(e, 5.5);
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
      await cap(e, 'وفاضل معاك باقي؟ سلّمه واضغط «سلّمت الباقي»', tx('سلّمت الباقي')); await shot(e, 4); await clear(e);
      await tap('سلّمت الباقي'); await ph('سلّمت لمين؟').fill('مدير الفرع');
      await cap(e, 'المبلغ بيتكتب لوحده، واكتب سلّمته لمين', ph('سلّمت لمين؟')); await shot(e, 5); await clear(e);
      await tap('سجّل'); await e.waitForTimeout(2000);
      await e.mouse.wheel(0, 600); await e.waitForTimeout(800);
      await cap(e, 'التسليم بيستنى اللي استلم يأكد إنه استلم المبلغ — وكل الحركات متسجّلة تحت'); await shot(e, 6); await clear(e);
    });

    // ٥) ساعاتي ومرتبي وأوراقي
    await home();
    await T('hours', async () => { await e.mouse.wheel(0, 500); await e.waitForTimeout(600); await tap('ساعاتي');
      await cap(e, '«ساعاتي»: اشتغلت كام ساعة وكام يوم الشهر ده، والتأخير والغياب لو فيه'); await shot(e, 6); await clear(e); });
    await home();
    await T('salary', async () => { await e.mouse.wheel(0, 500); await e.waitForTimeout(600); await tap('مرتبي');
      await cap(e, '«مرتبي»: كشف كل شهر بالتفصيل — الأساسي والإضافي والخصومات والسلف'); await shot(e, 6); await clear(e); });
    await home();
    await T('docs', async () => { await e.mouse.wheel(0, 500); await e.waitForTimeout(600); await tap('أوراقي');
      await tap('شهادة مرتب'); await ph('موجّهة لمين؟ (مثلاً: بنك مصر، السفارة…)').fill('بنك مصر'); await ph('الغرض (مثلاً: قرض، فيزا…)').fill('قرض');
      await cap(e, '«أوراقي»: عايز شهادة مرتب أو شهادة إنك شغال هنا؟ اختار الورقة، ولمين، والغرض، و«أرسل الطلب»'); await shot(e, 7); await clear(e);
      await cap(e, 'ولما تجهز بتلاقيها هنا «جاهزة» وتفتحها من الموبايل'); await shot(e, 4.5); await clear(e); });

    // ٦) الانصراف
    await home();
    await T('punch-out', async () => {
      await cap(e, 'آخر اليوم: اضغط «انصراف»', tx('انصراف')); await shot(e, 4); await clear(e);
      await tap('انصراف'); await e.waitForTimeout(2500);
      await upload(() => tx('صوّر سيلفي').last().click(), selfie, 'selfie2.jpg');
      await ph('ماذا عملت اليوم؟').fill('قفلت الوردية واستلمت البضاعة وجردت التلاجة');
      await cap(e, 'نفس الخطوات: المكان والسيلفي — وتقدر تكتب تقرير قصير عن يومك', ph('ماذا عملت اليوم؟')); await shot(e, 6); await clear(e);
      await tx('تسجيل انصراف').last().click(); await e.waitForTimeout(4000);
      await cap(e, '✅ اتسجّل انصرافك — وساعاتك بتتحسب لوحدها في «ساعاتي» و«مرتبي»'); await shot(e, 6); await clear(e);
      await tap('تمام');
    });

    await card(e, 'يومك على التطبيق', '١ أول ما توصل: «حضور» + سيلفي\n٢ أي طلب: «إجازة أو سلفة»\n٣ صرفت من العهدة؟ صوّر الفاتورة\n٤ آخر اليوم: «انصراف» + تقرير', 9);
    await card(e, 'انتهى الفيديو ✓', 'أي سؤال: «المحادثات» ← مديرك', 4);
  } catch (err) { log('CRASH ' + String(err && err.stack || err).slice(0, 1500)); try { await e.screenshot({ path: path.join(dir, 'crash.png') }); } catch {} }
  await b.close(); srv.close();
  fs.writeFileSync(path.join(dir, 'log.txt'), logs.join('\n') || 'ok');
  const list = path.join(out, which + '.txt');
  fs.writeFileSync(list, frames.map((x) => `file '${x.f}'\nduration ${x.sec}`).join('\n') + `\nfile '${frames[frames.length - 1].f}'\n`);
  const tmp = path.join(out, which + '.part.mp4');
  execFileSync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=${OW}:${OH}:force_original_aspect_ratio=decrease,pad=${OW}:${OH}:(ow-iw)/2:(oh-ih)/2,fps=30,scale=out_range=tv,format=yuv420p`, '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-profile:v', 'main', '-movflags', '+faststart', tmp], { stdio: 'inherit' });
  fs.renameSync(tmp, path.join(out, which + '.mp4'));
  const pk = path.join(out, 'pack_' + which); fs.mkdirSync(pk, { recursive: true });
  fs.copyFileSync(path.join(out, which + '.mp4'), path.join(pk, which + '.mp4')); fs.copyFileSync(path.join(dir, 'log.txt'), path.join(pk, 'log.txt'));
  if (fs.existsSync(path.join(dir, 'crash.png'))) fs.copyFileSync(path.join(dir, 'crash.png'), path.join(pk, 'crash.png'));
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.jpg')).filter((_, i) => i % 6 === 0)) fs.copyFileSync(path.join(dir, f), path.join(pk, 'f' + f));
  execFileSync('tar', ['-cf', path.join(out, which + '.tar'), '-C', pk, '.']);
})();
