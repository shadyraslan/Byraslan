// صور صفحة الأصناف (أقسام بالصور ← أصناف بالصور) — قراية بس
const { chromium, devices } = require('playwright');
const fs = require('fs'); const { execSync } = require('child_process');
const BASE = process.env.BASE || 'https://byraslan.vercel.app'; const OUT = process.env.OUT || 'out'; const V = process.argv[2] || 'itm1';
const dir = `${OUT}/${V}`; fs.mkdirSync(dir, { recursive: true }); const log = []; const L = (s) => { log.push(s); console.log(s); };
const finish = () => { fs.writeFileSync(`${dir}/log.txt`, log.join('\n')); execSync(`tar -cf ${OUT}/${V}.tar -C ${OUT} ${V}`); };
setTimeout(() => { L('WATCHDOG'); finish(); process.exit(0); }, 6 * 60 * 1000);
(async () => {
  for (const [nm, o] of [['desk', { viewport: { width: 1366, height: 900 } }], ['phone', { ...devices['Pixel 7'] }]]) {
    try {
      const b = await chromium.launch(); const ctx = await b.newContext({ ...o, locale: 'ar-EG' }); const p = await ctx.newPage(); p.setDefaultTimeout(15000);
      p.on('pageerror', (e) => L(`${nm} PAGEERROR ${e.message}`));
      await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2500);
      await p.fill('input[autocomplete=username]', process.env.TRAIN_USER); await p.fill('input[type=password]', process.env.TRAIN_PW);
      await Promise.all([p.waitForURL((u) => !String(u).includes('/login'), { timeout: 60000 }).catch(() => {}), p.locator('button.btn.pri').first().click()]);
      await p.goto(BASE + '/items', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(4000);
      L(`${nm} tiles=${await p.locator('.famtile').count()}`); await p.screenshot({ path: `${dir}/${nm}-1-cats.png` });
      await p.locator('.famtile').nth(1).click(); await p.waitForTimeout(5000);
      L(`${nm} items=${await p.locator('.itemcard').count()} url=${p.url()}`); await p.screenshot({ path: `${dir}/${nm}-2-items.png` });
      await b.close();
    } catch (e) { L(`${nm} CRASH ${String(e).slice(0, 300)}`); }
  }
  finish(); process.exit(0);
})();
