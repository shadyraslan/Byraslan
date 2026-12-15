// شكل قايمة الكاشير على الموبايل (عادي و«نسخة الكمبيوتر») والكمبيوتر — من غير أي بيع، وبيقفل وردية التجربة في الآخر.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const { execSync } = require('child_process');
const BASE = process.env.BASE || 'https://byraslan.vercel.app';
const OUT = process.env.OUT || 'out';
const V = process.argv[2] || 'posl1';
const dir = `${OUT}/${V}`; fs.mkdirSync(dir, { recursive: true });
const T0 = Date.now(); const log = []; const L = (s) => { s = `[${Math.round((Date.now() - T0) / 1000)}s] ${s}`; log.push(s); console.log(s); };
const finish = () => { fs.writeFileSync(`${dir}/log.txt`, log.join('\n')); execSync(`tar -cf ${OUT}/${V}.tar -C ${OUT} ${V}`); };
setTimeout(() => { L('WATCHDOG'); finish(); process.exit(0); }, 8 * 60 * 1000);
async function run(name, opts, closeAtEnd) {
  const b = await chromium.launch(); const ctx = await b.newContext({ ...opts, locale: 'ar-EG' });
  await ctx.route('**/rest/v1/rpc/pos_sync', (route) => { let x = {}; try { x = JSON.parse(route.request().postData() || '{}'); } catch {} if ((x.p_sales || []).length) { L(`${name} BLOCKED sale`); return route.abort(); } return route.continue(); });
  const p = await ctx.newPage(); p.setDefaultTimeout(10000);
  p.on('pageerror', (e) => L(`${name} PAGEERROR ${e.message}`));
  let n = 0; const shot = async (l, full = false) => { await p.waitForTimeout(1500); await p.screenshot({ path: `${dir}/${name}-${String(++n).padStart(2, '0')}-${l}.png`, fullPage: full }); };
  const over = async (l) => { const r = await p.evaluate(() => { const W = document.documentElement.clientWidth; const bad = []; document.querySelectorAll('body *').forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1)) bad.push(`${e.tagName}.${String(e.className).slice(0, 30)} ${Math.round(r.left)}..${Math.round(r.right)}`); }); return { W, sw: document.documentElement.scrollWidth, bad: bad.slice(0, 8) }; }); L(`${name} ${l} width=${r.W} scroll=${r.sw} over=${JSON.stringify(r.bad)}`); };
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2500);
  await p.fill('input[autocomplete=username]', process.env.TRAIN_USER); await p.fill('input[type=password]', process.env.TRAIN_PW);
  await Promise.all([p.waitForURL((u) => !String(u).includes('/login'), { timeout: 60000 }).catch(() => {}), p.locator('button.btn.pri').first().click()]);
  await p.goto(BASE + '/cashier', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(4000);
  if (await p.locator('button:has-text("أكمل في هذه الوردية")').count()) await p.locator('button:has-text("أكمل في هذه الوردية")').click();
  else if (await p.locator('button:has-text("افتح الوردية")').count()) { await p.locator('button:has-text("افتح الوردية")').last().click(); await p.waitForTimeout(3000); if (await p.locator('button:has-text("أكمل في هذه الوردية")').count()) await p.locator('button:has-text("أكمل في هذه الوردية")').click(); }
  await p.locator('.cat2').nth(1).waitFor({ timeout: 40000 }).catch(() => L(`${name} no categories`));
  L(`${name} categories=${await p.locator('.cat2').count()}`);
  await over('cats'); await shot('cats'); await shot('cats-full', true);
  if (await p.locator('.cat2').count() > 1) { await p.locator('.cat2').nth(1).click(); await p.waitForTimeout(1500); L(`${name} items=${await p.locator('.tile2').count()} imgs=${await p.locator('.tile2 img').count()}`); await over('items'); await shot('items'); }
  if (await p.locator('.tile2').count()) { await p.locator('.tile2').first().click(); await p.waitForTimeout(800); if (await p.locator('.sheet-box .btn.pri').count()) { await p.locator('.sheet-box input').first().fill('1'); await p.locator('.sheet-box .btn.pri').click(); } await over('with-line'); await shot('with-line'); }
  if (closeAtEnd) { for (let k = 0; k < 20 && await p.locator('.ln button[aria-label="شيل"]').count(); k++) await p.locator('.ln button[aria-label="شيل"]').first().click().catch(() => {});
    await p.locator('button:has-text("اقفل الوردية")').first().click().catch(() => {}); await p.waitForTimeout(2500); await p.locator('button:has-text("اقفل الوردية — ")').click().catch(() => L('no close btn')); await p.waitForTimeout(3000); L(`${name} closed`); }
  await b.close();
}
(async () => {
  for (const [nm, o, c] of [
    ['phone', { ...devices['Pixel 7'] }, false],
    ['phone-desktopsite', { viewport: { width: 980, height: 1800 }, deviceScaleFactor: 1.1, isMobile: false, hasTouch: true }, false],
    ['desk', { viewport: { width: 1366, height: 860 } }, true]]) { try { await run(nm, o, c); } catch (e) { L(`${nm} CRASH ${String(e).slice(0, 400)}`); } }
  finish(); process.exit(0);
})();
