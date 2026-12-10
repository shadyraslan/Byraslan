// صور مراجعة شكل «المشاريع» بحساب التدريب (موبايل + كمبيوتر) — بتطلع tar متشفّر زي فيديوهات التدريب.
// PROJECT=رقم مشروع التجربة
const { chromium, devices } = require('playwright');
const fs = require('fs');
const { execSync } = require('child_process');
const BASE = process.env.BASE || 'https://byraslan.vercel.app';
const OUT = process.env.OUT || 'out';
const V = process.argv[2] || 'pm1';
const PRJ = process.env.PROJECT || '5';
const dir = `${OUT}/${V}`;
fs.mkdirSync(dir, { recursive: true });
const log = [];

async function login(p) {
  await p.goto(BASE + '/login', { waitUntil: 'networkidle', timeout: 90000 });
  await p.fill('input[autocomplete=username]', process.env.TRAIN_USER);
  await p.fill('input[type=password]', process.env.TRAIN_PW);
  await Promise.all([p.waitForURL((u) => !String(u).includes('/login'), { timeout: 60000 }).catch(() => {}), p.click('button.btn.pri')]);
  await p.waitForTimeout(2500);
}
async function run(name, ctxOpts) {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...ctxOpts, locale: 'ar-EG', colorScheme: 'dark' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => log.push(`${name} PAGEERROR: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && log.push(`${name} console: ${m.text()}`));
  let n = 0;
  const shot = async (label, full = false) => { await p.waitForTimeout(1200); await p.screenshot({ path: `${dir}/${name}-${String(++n).padStart(2, '0')}-${label}.png`, fullPage: full }); };
  const tryClick = async (sel) => { try { await p.locator(sel).first().click({ timeout: 8000 }); return true; } catch (e) { log.push(`${name} click fail ${sel}: ${e.message.split('\n')[0]}`); return false; } };
  await login(p);
  if (V.startsWith('pmst')) {
    await p.goto(BASE + '/station/store', { waitUntil: 'networkidle' }); await shot('putaway'); await shot('putaway-full', true);
    await tryClick('.chips >> text=بالوزن من الأقسام'); await shot('bulk', true);
    await tryClick('.chips >> text=السجل'); await shot('log');
    await p.goto(BASE + '/stock/stores', { waitUntil: 'networkidle' }); await shot('stores'); await shot('stores-full', true);
    await b.close(); return;
  }
  await p.goto(BASE + '/projects', { waitUntil: 'networkidle' }); await shot('home');
  await shot('home-full', true);
  if (await tryClick('text=＋ مشروع جديد')) {
    await shot('new-1');
    await p.fill('.pm-sh input >> nth=0', 'مشروع للتجربة');
    await tryClick('text=التالي ←'); await shot('new-2');
    await tryClick('.pm-sh .person >> nth=0'); await shot('new-2b');
    await tryClick('text=التالي ←'); await tryClick('text=تجهيز ← تنفيذ ← تسليم'); await shot('new-3');
    await p.keyboard.press('Escape');
  }
  await p.goto(`${BASE}/projects/${PRJ}`, { waitUntil: 'networkidle' }); await shot('board');
  await shot('board-full', true);
  if (await tryClick('.card2:has-text("تصميم واجهة المحل")')) { await shot('item'); await shot('item-full', true); await p.keyboard.press('Escape'); }
  await tryClick('.seg >> text=☰ قايمة'); await shot('list', true);
  await tryClick('.chips >> text=الخطة'); await shot('plan', true);
  await tryClick('.chips >> text=النقاش'); await shot('chat', true);
  await tryClick('.chips >> text=الفريق'); await shot('team');
  if (await tryClick('text=＋ ضيف ناس')) { await shot('add-people'); await p.keyboard.press('Escape'); }
  await tryClick('.fab'); await p.waitForTimeout(500);
  await tryClick('.chips >> text=المهام'); if (await tryClick('.fab')) { await shot('new-item'); await p.keyboard.press('Escape'); }
  await p.goto(BASE + '/projects/calendar', { waitUntil: 'networkidle' }); await shot('calendar');
  await p.goto(BASE + '/projects/people', { waitUntil: 'networkidle' }); await shot('people');
  await b.close();
}
(async () => {
  await run('phone', { ...devices['iPhone 13'] });
  await run('desk', { viewport: { width: 1366, height: 860 } });
  fs.writeFileSync(`${dir}/log.txt`, log.join('\n') || 'no errors');
  execSync(`tar -cf ${OUT}/${V}.tar -C ${OUT} ${V}`);
})();
