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
  log.push(`${name} text: ${(await p.locator('body').innerText()).slice(0, 1500).replace(/\n+/g, ' / ')}`);
  await b.close();
}
(async () => {
  await run('phone', { ...devices['Pixel 7'] });
  await run('tablet', { viewport: { width: 1024, height: 768 } });
  await run('desk', { viewport: { width: 1366, height: 860 } });
  fs.writeFileSync(`${dir}/log.txt`, log.join('\n') || 'no errors');
  execSync(`tar -cf ${OUT}/${V}.tar -C ${OUT} ${V}`);
})();
