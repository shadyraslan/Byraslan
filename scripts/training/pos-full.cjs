// اختبار الكاشير كله بحساب التجربة: وردية تجربة، أصناف، تعليق، دفع (من غير ما نكمّل بيع)، الدرج، شاشة العميل، عدّ الدرج والقفل، صفحة حسابات الدفع.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const { execSync } = require('child_process');
const BASE = process.env.BASE || 'https://byraslan.vercel.app';
const OUT = process.env.OUT || 'out';
const V = process.argv[2] || 'pos3';
const dir = `${OUT}/${V}`;
fs.mkdirSync(dir, { recursive: true });
const log = [];
const T0 = Date.now(); const L = (s) => { s = `[${Math.round((Date.now() - T0) / 1000)}s] ${s}`; log.push(s); console.log(s); };
async function run(name, ctxOpts, full) {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...ctxOpts, locale: 'ar-EG' });
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  // أمان: الاختبار عمره ما يسجّل فاتورة بيع حقيقية — أي pos_sync فيه فواتير بيتقفل قبل ما يوصل
  await ctx.route('**/rest/v1/rpc/pos_sync', (route) => { let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch {} if ((b.p_sales || []).length) { L(`${name} BLOCKED a real sale (test safety)`); return route.abort(); } return route.continue(); });
  p.on('pageerror', (e) => L(`${name} PAGEERROR: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && L(`${name} console: ${m.text()}`));
  let n = 0;
  const shot = async (label, fullPage = false, pg = p) => { await pg.waitForTimeout(1200); await pg.screenshot({ path: `${dir}/${name}-${String(++n).padStart(2, '0')}-${label}.png`, fullPage }); };
  const c = async (sel, pg = p) => { try { await pg.locator(sel).first().click({ timeout: 8000 }); return true; } catch (e) { L(`${name} FAIL click ${sel}: ${e.message.split('\n')[0]}`); return false; } };
  const msg = async (label) => { const t = await p.locator('.okmsg, .badmsg').allInnerTexts().catch(() => []); L(`${name} ${label}: ${t.join(' | ').slice(0, 300)}`); };
  L(`${name} start`); await p.goto(BASE + '/cashier', { waitUntil: 'domcontentloaded', timeout: 60000 }); await p.waitForTimeout(4000); L(`${name} loaded ${p.url()}`);
  if (await p.locator('input[type=password]').count() || p.url().includes('/login')) {
    if (!p.url().includes('/login')) await p.goto(BASE + '/login', { waitUntil: 'networkidle' });
    await p.fill('input[autocomplete=username]', process.env.TRAIN_USER);
    await p.fill('input[type=password]', process.env.TRAIN_PW);
    await Promise.all([p.waitForURL((u) => !String(u).includes('/login'), { timeout: 60000 }).catch(() => {}), p.locator('button.btn.pri').first().click()]);
    await p.waitForTimeout(2500);
    await p.goto(BASE + '/cashier', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(4000);
  }
  L(`${name} logged in`);
  if (await p.locator('button:has-text("أكمل في هذه الوردية")').count()) await c('button:has-text("أكمل في هذه الوردية")');
  else { await c('button:has-text("افتح الوردية")'); await p.waitForTimeout(3000); if (await p.locator('button:has-text("أكمل في هذه الوردية")').count()) await c('button:has-text("أكمل في هذه الوردية")'); }
  await p.locator('.chip:has-text("كل الأصناف")').first().click({ timeout: 20000 }).catch(() => L(`${name} FAIL no chips`));
  const ok = await p.locator('.tile2').first().waitFor({ timeout: 30000 }).then(() => true).catch(() => false);
  L(`${name} tiles loaded: ${ok} count=${await p.locator('.tile2').count()}`);
  await shot('sell');
  // شاشة العميل
  let disp = null;
  if (full) { const [pop] = await Promise.all([p.waitForEvent('popup', { timeout: 10000 }).catch(() => null), c('button:has-text("شاشة العميل")')]); disp = pop; if (disp) await disp.waitForLoadState('networkidle').catch(() => {}); L(`${name} display popup: ${!!disp}`); }
  // أصناف بالقطعة
  await c('.chip:has-text("بالقطعة")');
  for (let i = 0; i < 2; i++) { await p.locator('.tile2').nth(i).click().catch(() => {}); await p.waitForTimeout(400); }
  await p.locator('.tile2').nth(0).click().catch(() => {}); await p.waitForTimeout(400);
  // صنف بالوزن
  await c('.chip:has-text("بالوزن")');
  if (await p.locator('.tile2').count()) { await p.locator('.tile2').first().click(); await p.waitForTimeout(500); await c('.sheet-box .btn:has-text("0.5")'); await shot('weight-ask'); await c('.sheet-box .btn.pri'); }
  await msg('after add');
  L(`${name} lines=${await p.locator('.ln').count()} total=${await p.locator('.tot').innerText().catch(() => '')}`.replace(/\n/g, ' '));
  await shot('lines');
  if (disp) await shot('customer-display', false, disp);
  // تعليق ورجوع
  await c('button:has-text("علّق")'); await msg('hold');
  L(`${name} after hold lines=${await p.locator('.ln').count()} heldTabs=${await p.locator('.held-tab').count()}`);
  await shot('held');
  await c('.held-tab:not(.on)');
  L(`${name} after resume lines=${await p.locator('.ln').count()} heldTabs=${await p.locator('.held-tab').count()}`);
  // الدفع: حساب من غير رقم عملية → لازم يرفض
  await c('button.btn.pri:has-text("ادفع")'); await p.waitForTimeout(800);
  const accLabels = await p.locator('.paym .fld').allInnerTexts();
  L(`${name} pay accounts: ${accLabels.map((x) => x.split('\n')[0]).join(' | ')}`);
  await shot('pay');
  const accInputs = p.locator('.paym input');
  if (await accInputs.count() > 2) { await accInputs.nth(1).fill('10'); await c('.paybox2 button.btn.pri:has-text("ادفع")'); await p.waitForTimeout(800); await msg('pay without ref'); await shot('pay-noref'); await accInputs.nth(1).fill(''); }
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  if (full) {
    // الدرج
    const drawer = async (btn, amount, reason, label) => {
      await c(`button:has-text("${btn}")`); await p.waitForTimeout(500);
      if (amount) await p.locator('.sheet-box input').first().fill(amount);
      await p.locator('.sheet-box input[placeholder="السبب"]').fill(reason);
      await shot('drawer-' + label);
      await c('.sheet-box button.btn.pri:has-text("سجّل")'); await p.waitForTimeout(1500);
      const err = await p.locator('.sheet-box .badmsg').allInnerTexts().catch(() => []);
      L(`${name} drawer ${label}: ${err.length ? 'ERR ' + err.join(' ') : 'saved'}`); await msg('drawer ' + label);
      if (err.length) { await shot('drawer-' + label + '-err'); await p.keyboard.press('Escape'); }
    };
    await drawer('إيداع في الدرج', '50', 'فكة الصبح', 'in50');
    await drawer('صرف من الدرج', '300', 'مشتريات للفرع', 'out300-nopin');
    await drawer('صرف من الدرج', '300', 'مشتريات للفرع', 'out300-badpin').catch(() => {});
    await drawer('صرف من الدرج', '20', 'مواصلات', 'out20');
    await drawer('فتح الدرج بدون بيع', '', 'فكة لعميل', 'nosale');
    // خصم بموافقة المدير برقم غلط
    await c('button.btn.pri:has-text("ادفع")'); await p.waitForTimeout(600);
    if (await c('summary:has-text("خصم بموافقة المدير")')) {
      await p.locator('input[placeholder="الخصم (ج)"]').fill('5'); await p.locator('input[placeholder="رقم المدير السري"]').fill('4826');
      await c('button:has-text("وافق")'); await p.waitForTimeout(1500); await msg('discount bad pin'); await shot('discount-badpin');
    }
    await p.keyboard.press('Escape');
    // شيل الأصناف قبل القفل
    for (let k = 0; k < 20 && await p.locator('.ln button[aria-label="شيل"]').count(); k++) await p.locator('.ln button[aria-label="شيل"]').first().click().catch(() => {});
    // القفل
    await c('button:has-text("اقفل الوردية")'); await p.waitForTimeout(3000);
    const rows = p.locator('.den-row input');
    L(`${name} den rows=${await rows.count()}`);
    if (await rows.count()) { await rows.nth(2).fill('1'); }
    await p.waitForTimeout(800);
    await shot('close', true);
    L(`${name} close text: ${(await p.locator('.card').last().innerText()).slice(0, 900).replace(/\n+/g, ' / ')}`);
    await c('button:has-text("اقفل الوردية — ")'); await p.waitForTimeout(4000); await msg('closed'); await shot('closed');
    // صفحة حسابات الدفع
    await p.goto(BASE + '/settings/payments', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(3000); await shot('payments-page', true);
    L(`${name} payments page: ${(await p.locator('main, body').first().innerText()).slice(0, 500).replace(/\n+/g, ' / ')}`);
  }
  await b.close();
}
const finish = () => { fs.writeFileSync(`${dir}/log.txt`, log.join('\n') || 'no log'); execSync(`tar -cf ${OUT}/${V}.tar -C ${OUT} ${V}`); };
setTimeout(() => { L('WATCHDOG: stopped after 9 minutes'); finish(); process.exit(0); }, 9 * 60 * 1000);
(async () => {
  for (const [nm, o, f] of [['desk', { viewport: { width: 1366, height: 860 } }, true], ['phone', { ...devices['Pixel 7'] }, false]]) {
    try { await run(nm, o, f); } catch (e) { L(`${nm} CRASH: ${String(e && e.stack || e).slice(0, 800)}`); }
  }
  finish(); process.exit(0);
})();
