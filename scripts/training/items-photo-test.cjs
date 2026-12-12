// اختبار مسح صورة غلط من صفحة الأصناف ← تظهر اختيارات جوجل ← لزق لينك صورة ← تتحفظ. (الصورة الأصلية بترجع بعدها من الداتابيز)
const { chromium } = require('playwright');
const fs = require('fs'); const { execSync } = require('child_process');
const BASE = process.env.BASE || 'https://byraslan.vercel.app'; const OUT = process.env.OUT || 'out'; const V = process.argv[2] || 'itm2';
const dir = `${OUT}/${V}`; fs.mkdirSync(dir, { recursive: true }); const log = []; const L = (s) => { log.push(s); console.log(s); };
const finish = () => { fs.writeFileSync(`${dir}/log.txt`, log.join('\n')); execSync(`tar -cf ${OUT}/${V}.tar -C ${OUT} ${V}`); };
setTimeout(() => { L('WATCHDOG'); finish(); process.exit(0); }, 6 * 60 * 1000);
(async () => {
  try {
    const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ar-EG' }); const p = await ctx.newPage(); p.setDefaultTimeout(15000);
    p.on('pageerror', (e) => L(`PAGEERROR ${e.message}`));
    p.on('dialog', async (d) => { L(`dialog: ${d.message()}`); await d.accept(); });
    await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2500);
    await p.fill('input[autocomplete=username]', process.env.TRAIN_USER); await p.fill('input[type=password]', process.env.TRAIN_PW);
    await Promise.all([p.waitForURL((u) => !String(u).includes('/login'), { timeout: 60000 }).catch(() => {}), p.locator('button.btn.pri').first().click()]);
    await p.goto(BASE + '/items?fam=20', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(5000);
    const card = p.locator('.itemgrid > div').first();
    L(`cards=${await p.locator('.itemgrid > div').count()} first="${(await card.innerText()).split('\n')[0]}"`);
    L(`before: img=${await card.locator('img').count()} buttons=${(await card.locator('button').allInnerTexts()).join(' | ')}`);
    await p.screenshot({ path: `${dir}/1-gallery.png` });
    const url = await card.locator('img').first().getAttribute('src');
    await card.locator('button:has-text("امسحها")').click(); await p.waitForTimeout(3000);
    L(`after delete: img=${await card.locator('img').count()} buttons=${(await card.locator('button').allInnerTexts()).join(' | ')} upload=${await card.locator('input[type=file]').count()}`);
    await card.screenshot({ path: `${dir}/2-after-delete.png` });
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForTimeout(5000);
    L(`after reload: img=${await p.locator('.itemgrid > div').first().locator('img').count()} google=${await p.locator('.itemgrid > div').first().locator('button:has-text("دوّر في جوجل")').count()}`);
    const c2 = p.locator('.itemgrid > div').first();
    await c2.locator('input[placeholder="أو الصق لينك الصورة"]').fill(url); await c2.locator('input[placeholder="أو الصق لينك الصورة"]').press('Enter');
    await p.waitForTimeout(8000);
    L(`after paste link: img=${await c2.locator('img').count()} text=${(await c2.innerText()).replace(/\n+/g, ' / ').slice(0, 200)}`);
    await c2.screenshot({ path: `${dir}/3-after-paste.png` });
    await b.close();
  } catch (e) { L(`CRASH ${String(e).slice(0, 400)}`); }
  finish(); process.exit(0);
})();
