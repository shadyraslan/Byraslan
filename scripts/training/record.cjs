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
    c.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:22px;z-index:2147483647;max-width:88vw;background:rgba(10,10,10,.88);color:#fff;font:700 24px/1.55 Cairo,Tahoma,sans-serif;padding:12px 26px;border-radius:16px;border:2px solid #F5C800;direction:rtl;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.35);white-space:pre-line';
    c.textContent = text; c.style.display = text ? 'block' : 'none';
    document.querySelectorAll('.__hl').forEach((e) => e.remove());
    if (sel) {
      const el = document.querySelector(sel);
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
  await VIDEOS[which](p);
  await b.close();
  // صور + مدد ← فيديو واحد
  const list = path.join(out, which + '.txt');
  fs.writeFileSync(list, frames.map((x) => `file '${x.f}'\nduration ${x.sec}`).join('\n') + `\nfile '${frames[frames.length - 1].f}'\n`);
  const tmp = path.join(out, which + '.part.mp4');
  execFileSync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', list, '-vf', 'scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', '-movflags', '+faststart', tmp], { stdio: 'inherit' });
  fs.renameSync(tmp, path.join(out, which + '.mp4'));
  console.log('done', which, frames.length, 'frames');
})();
