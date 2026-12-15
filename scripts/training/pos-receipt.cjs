// شكل قايمة الكاشير على الموبايل (عادي و«نسخة الكمبيوتر») والكمبيوتر — من غير أي بيع، وبيقفل وردية التجربة في الآخر.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const { execSync } = require('child_process');
const BASE = process.env.BASE || 'https://byraslan.vercel.app';
const OUT = process.env.OUT || 'out';
const V = process.argv[2] || 'posr7';
const dir = `${OUT}/${V}`; fs.mkdirSync(dir, { recursive: true });
const T0 = Date.now(); const log = []; const L = (s) => { s = `[${Math.round((Date.now() - T0) / 1000)}s] ${s}`; log.push(s); console.log(s); };
const finish = () => { fs.writeFileSync(`${dir}/log.txt`, log.join('\n')); execSync(`tar -cf ${OUT}/${V}.tar -C ${OUT} ${V}`); };
setTimeout(() => { L('WATCHDOG'); finish(); process.exit(0); }, 8 * 60 * 1000);
async function run(name, opts, closeAtEnd) {
  const b = await chromium.launch(); const ctx = await b.newContext({ ...opts, locale: 'ar-EG' });
  await ctx.route('**/rest/v1/rpc/pos_sync', (route) => { let x = {}; try { x = JSON.parse(route.request().postData() || '{}'); } catch {} if ((x.p_sales || []).length) { L(`${name} FAKE sale (not sent to the server)`); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ shifts: [], sales: x.p_sales.map((q) => ({ client_id: q.client_id, no: 100999, conflicts: [] })) }) }); } return route.continue(); });
  // عرض وهمي في نسخة الفرع (على المتصفح بس) عشان نشوف توفير كل صنف في الفاتورة
  await ctx.route('**/rest/v1/rpc/pos_snapshot', async (route) => { const r = await route.fetch(); let j = await r.json(); j.promos = [{ id: 0, name: 'عرض الويك إند ١٠٪', auto: true, kind: 'pct', value: 10, min_order: 0, max_off: null, families: null, stackable: false, code: null, ends_at: null }]; return route.fulfill({ response: r, json: j }); });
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
  const tiles = p.locator('.tile2');
  for (let i = 0; i < Math.min(3, await tiles.count()); i++) { await tiles.nth(i).click(); await p.waitForTimeout(500); if (await p.locator('.sheet-box .btn.pri').count()) { await p.locator('.sheet-box input').first().fill('0.75'); await p.locator('.sheet-box .btn.pri').click(); } }
  await p.locator('button:has-text("＋ توصيل")').click(); await p.locator('input[placeholder="0"]').fill('20'); await p.locator('input[placeholder^="عنوان التوصيل"]').fill('سموحة — شارع فوزي معاذ، عمارة ١٢');
  await shot('invoice');
  await p.locator('button.btn.pri:has-text("ادفع")').first().click(); await p.waitForTimeout(800);
  await p.locator('.paybox2 button.btn.pri:has-text("ادفع")').click(); await p.waitForTimeout(2500);
  L(`${name} receipt present: ${await p.locator('.rc2').count()}`);
  await p.emulateMedia({ media: 'print' }); await p.waitForTimeout(800);
  if (await p.locator('.rc2').count()) await p.locator('.rc2').screenshot({ path: `${dir}/${name}-receipt.png` });
  try { const buf = await p.pdf({ path: `${dir}/${name}-print.pdf`, preferCSSPageSize: true, printBackground: true }); const pages = (buf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length; L(`${name} PRINT PAGES = ${pages}`); } catch (e) { L(`${name} pdf fail ${e.message}`); }
  await p.emulateMedia({ media: 'screen' });
  if (closeAtEnd) { for (let k = 0; k < 20 && await p.locator('.ln button[aria-label="شيل"]').count(); k++) await p.locator('.ln button[aria-label="شيل"]').first().click().catch(() => {});
    await p.locator('button:has-text("اقفل الوردية")').first().click().catch(() => {}); await p.waitForTimeout(2500); await p.locator('button:has-text("اقفل الوردية — ")').click().catch(() => L('no close btn')); await p.waitForTimeout(3000); L(`${name} closed`); }
  await b.close();
}
(async () => {
  for (const [nm, o, c] of [
    ['desk', { viewport: { width: 1366, height: 860 }, deviceScaleFactor: 2 }, false]]) { try { await run(nm, o, c); } catch (e) { L(`${nm} CRASH ${String(e).slice(0, 400)}`); } }
  finish(); process.exit(0);
})();
