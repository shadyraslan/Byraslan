// صور مراجعة شكل الكاشير (موبايل + تابلت + كمبيوتر) بحساب التجربة — من غير ما نفتح وردية.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const { execSync } = require('child_process');
const BASE = process.env.BASE || 'https://byraslan.vercel.app';
const OUT = process.env.OUT || 'out';
const V = process.argv[2] || 'pos1';
const dir = `${OUT}/${V}`;
fs.mkdirSync(dir, { recursive: true });
const log = [];
async function run(name, ctxOpts) {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...ctxOpts, locale: 'ar-EG' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => log.push(`${name} PAGEERROR: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && log.push(`${name} console: ${m.text()}`));
  let n = 0;
  const shot = async (label, full = false) => { await p.waitForTimeout(1500); await p.screenshot({ path: `${dir}/${name}-${String(++n).padStart(2, '0')}-${label}.png`, fullPage: full }); };
  await p.goto(BASE + '/cashier', { waitUntil: 'networkidle', timeout: 90000 });
  await shot('before-login');
  if (p.url().includes('/login') || await p.locator('input[type=password]').count()) {
    await p.fill('input[autocomplete=username]', process.env.TRAIN_USER);
    await p.fill('input[type=password]', process.env.TRAIN_PW);
    await Promise.all([p.waitForURL((u) => !String(u).includes('/login'), { timeout: 60000 }).catch(() => {}), p.locator('button[type=submit], button.btn.pri').first().click()]);
    await p.waitForTimeout(3000);
    if (!p.url().includes('/cashier')) await p.goto(BASE + '/cashier', { waitUntil: 'networkidle' });
  }
  log.push(`${name} url: ${p.url()}`);
  await shot('cashier'); await shot('cashier-full', true);
  const opts = await p.locator('select option').allTextContents().catch(() => []);
  log.push(`${name} options: ${opts.join(' | ')}`);
  log.push(`${name} text: ${(await p.locator('body').innerText()).slice(0, 600).replace(/\n+/g, ' / ')}`);
  if (process.env.SELL === '1') {
    const c = async (sel) => { try { await p.locator(sel).first().click({ timeout: 8000 }); return true; } catch (e) { log.push(`${name} click fail ${sel}: ${e.message.split('\n')[0]}`); return false; } };
    if (!(await p.locator('button:has-text("أكمل في هذه الوردية")').count())) { await c('button:has-text("افتح الوردية")'); await p.waitForTimeout(4000); }
    if (await p.locator('button:has-text("أكمل في هذه الوردية")').count()) await c('button:has-text("أكمل في هذه الوردية")');
    await p.waitForTimeout(3000);
    await shot('sell'); 
    await c('.chip:has-text("كل الأصناف")'); await shot('all-items');
    const tiles = p.locator('.tile2');
    for (let i = 0; i < Math.min(3, await tiles.count()); i++) { await tiles.nth(i).click(); await p.waitForTimeout(500); if (await p.locator('.sheet-box input').count()) { await p.locator('.sheet-box input').first().fill('0.5'); await shot('weight'); await c('.sheet-box button:has-text("ضيف")'); } }
    await shot('lines'); await shot('lines-full', true);
    await c('button:has-text("علّق")'); await shot('held');
    await c('.held-tab:not(.on)'); await shot('resumed');
    await c('button.btn.pri:has-text("ادفع")'); await shot('pay'); await shot('pay-full', true);
    await p.keyboard.press('Escape');
    await c('button:has-text("الأكثر مبيعاً")');
    log.push(`${name} sell text: ${(await p.locator('body').innerText()).slice(0, 900).replace(/\n+/g, ' / ')}`);
    if (process.env.CLOSE === '1') { await c('button:has-text("اقفل الوردية")'); await p.waitForTimeout(2000); await c('button:has-text("اقفل الوردية — ")'); await p.waitForTimeout(3000); await shot('closed'); }
  }
  await b.close();
}
(async () => {
  await run('phone', { ...devices['Pixel 7'] });
  await run('tablet', { viewport: { width: 1024, height: 768 } });
  process.env.CLOSE = process.env.SELL;
  await run('desk', { viewport: { width: 1366, height: 860 } });
  fs.writeFileSync(`${dir}/log.txt`, log.join('\n') || 'no errors');
  execSync(`tar -cf ${OUT}/${V}.tar -C ${OUT} ${V}`);
})();
