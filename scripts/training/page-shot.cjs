// صورة لأي صفحة بحساب التجربة: SHOT_PATHS="/a,/b" (للمراجعة فقط، مابيعملش أي حركة)
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const BASE = process.env.BASE || 'https://byraslan.vercel.app';
const which = process.argv[2]; const out = path.resolve(process.env.OUT || 'out'); const dir = path.join(out, which); fs.mkdirSync(dir, { recursive: true });
const logs = [];
(async () => {
  const b = await chromium.launch();
  for (const [tag, vp] of [['desk', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, locale: 'ar-EG', timezoneId: 'Africa/Cairo' });
    const p = await ctx.newPage(); p.on('pageerror', (e) => logs.push(tag + ' PAGEERROR ' + e.message));
    for (let t = 0; t < 3; t++) {
      await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1500);
      await p.fill('input[autocomplete=username]', process.env.TRAIN_USER); await p.fill('input[type=password]', process.env.TRAIN_PW);
      await Promise.all([p.waitForURL((u) => !String(u).includes('/login'), { timeout: 40000 }).catch(() => {}), p.click('button.btn.pri')]);
      if (!p.url().includes('/login')) break;
      logs.push(tag + ' login retry ' + t + ': ' + (await p.locator('.badmsg, .err, [role=alert]').first().textContent().catch(() => '')));
      await p.waitForTimeout(5000);
    }
    let i = 0;
    for (const u of (process.env.SHOT_PATHS || '/dashboard').split(',')) {
      await p.goto(BASE + u, { waitUntil: 'domcontentloaded' }).catch(() => {}); await p.waitForTimeout(5000);
      // اختيار أول منتج في البحث لو فيه خانة بحث منتجات
      const s = p.locator('input[placeholder^="🔍 أضف منتجاً"]');
      if (await s.count()) { await s.fill('صدور'); await p.waitForTimeout(800); const btn = p.locator('button:has-text("＋ ")').first(); if (await btn.count()) await btn.click(); await p.waitForTimeout(500); }
      await p.screenshot({ path: path.join(dir, `${tag}-${i++}.png`), fullPage: true });
      logs.push(tag + ' ' + u + ' ' + p.url());
    }
    await ctx.close();
  }
  await b.close();
  fs.writeFileSync(path.join(dir, 'log.txt'), logs.join('\n'));
  execFileSync('tar', ['-cf', path.join(out, which + '.tar'), '-C', dir, '.']);
})();
