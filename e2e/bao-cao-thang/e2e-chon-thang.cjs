// E2E: chọn tháng ở danh sách Báo cáo quảng cáo (#bao-cao-ads). Chạy trong emulators:exec (xem README).
const path = require('path');
const H = path.join(__dirname, '../pwa/');
const { SHOTS, setupContext, chromium, emu, signIn, watchConsole, step, assert, eq, has, results } = require(H + 'harness.cjs');
const { seedGlobal } = require(H + 'seed.cjs');

const mkDays = (ym, n, base) => Array.from({ length: n }, (_, k) => { const s = base + k * 10000; return { date: `${ym}-${String(k + 1).padStart(2, '0')}`, comment: 3, inbox: 10, data: 13, cpd: Math.round(s / 13), spend: s }; });
const now = new Date();
const rep = (actId, uid, ym, topup, base, n) => {
  const days = mkDays(ym, n, base);
  const spend = days.reduce((a, x) => a + x.spend, 0);
  return { uid, actId, month: ym, tab: 'BC ' + ym, accountName: actId, note: '', topups: [{ date: `${ym}-02`, label: '', amount: topup }], days, totals: { topup, spend, balance: topup - spend, comment: 0, inbox: 0, data: n * 13, cpd: 0 }, updatedAt: now };
};

(async () => {
  await emu.clear();
  await seedGlobal();
  const logs = [];
  const browser = await chromium.launch();
  const fake = new (require(H + 'harness.cjs').FakeAuth)();
  const mk = async (email, width) => {
    const ctx = await setupContext(browser, { fake, viewport: { width, height: width < 600 ? 844 : 900 }, deviceScaleFactor: 1 });
    const u = fake.byEmail(email) || fake.addUser({ email, password: 'pass-12345', displayName: 'Khách Thử', emailVerified: true });
    await emu.set(`users/${u.uid}`, { displayName: 'Khách Thử', email, createdAt: now, updatedAt: now });
    const page = await ctx.newPage();
    watchConsole(page, logs);
    return { u, page };
  };
  const A = await mk('khach@example.com', 1440);
  const uid = A.u.uid;
  const r10 = rep('act_11111', uid, '2026-10', 30000000, 900000, 31);
  const r11 = rep('act_11111', uid, '2026-11', 25000000, 700000, 30);
  const r12 = rep('act_11111', uid, '2026-12', 20000000, 500000, 13);
  const acct = (label, latest) => ({ uid, customerEmail: A.u.email, accountName: label + ' (TK)', label, service: 'ads', tabPattern: 'x', lowVnd: 0, lowDays: 0, emailAlerts: false, active: true, memberUids: [uid], updatedAt: now, latest });
  const latest12 = { month: '2026-12', balance: r12.totals.balance, totalTopup: r12.totals.topup, totalSpend: r12.totals.spend, spendYesterday: 620000, spendToday: 630000, avg7: 600000, daysLeft: 9, low: false, updatedAt: now };
  await emu.set('adAccounts/act_11111', acct('K-Aura', latest12));
  await emu.set('adAccounts/act_22222', acct('Spa Mới', { ...latest12 }));
  for (const r of [r10, r11, r12]) await emu.set(`adReports/act_11111_${r.month}`, { ...r, memberUids: [uid] });
  await emu.set('adReports/act_22222_2026-12', { ...rep('act_22222', uid, '2026-12', 10000000, 300000, 13), memberUids: [uid] });

  await signIn(A.page, A.u.email, 'pass-12345', '/tai-khoan/');
  await A.page.waitForSelector('#acc-app:not([hidden])');
  await A.page.evaluate(() => (location.hash = 'bao-cao-ads'));
  await A.page.waitForSelector('.rpt-card', { timeout: 10000 });
  await A.page.waitForTimeout(1200);
  const btns = () => A.page.locator('.rpt-month-btn');
  const fmt = (n) => new Intl.NumberFormat('vi-VN').format(n);

  await step('có 3 nút tháng, mới nhất trước, đang chọn 12/2026', async () => {
    eq(await btns().count(), 3, 'số nút');
    eq((await btns().allInnerTexts()).join('|'), 'Tháng 12/2026|Tháng 11/2026|Tháng 10/2026', 'thứ tự');
    eq(await btns().nth(0).getAttribute('aria-pressed'), 'true', 'nút 12 đang chọn');
    has(await A.page.locator('.rpt-card').first().innerText(), 'Chi tiêu hôm nay', 'thẻ tháng này');
  });
  await A.page.screenshot({ path: path.join(SHOTS, 'thang-12-1440.png'), fullPage: true });

  await step('bấm Tháng 11/2026: thẻ K-Aura hiện số chốt tháng 11, Spa Mới báo chưa có', async () => {
    await btns().nth(1).click();
    eq(await btns().nth(1).getAttribute('aria-pressed'), 'true', 'nút 11 đang chọn');
    const t = await A.page.locator('.rpt-cards > li').nth(0).innerText();
    has(t, 'Số dư cuối tháng', 'nhãn');
    has(t, fmt(r11.totals.balance), 'số dư cuối T11');
    has(t, fmt(r11.totals.spend), 'chi tiêu T11');
    has(t, fmt(r11.totals.topup), 'nạp T11');
    assert(!t.includes('Chi tiêu hôm nay'), 'không được hiện số hôm nay ở tháng cũ');
    has(await A.page.locator('.rpt-cards > li').nth(1).innerText(), 'Chưa có báo cáo', 'thẻ không có tháng 11');
  });
  await A.page.screenshot({ path: path.join(SHOTS, 'thang-11-1440.png'), fullPage: true });

  await step('bấm thẻ tháng 11 → mở đúng báo cáo tháng 11', async () => {
    await A.page.locator('a.rpt-card').first().click();
    await A.page.waitForSelector('.rpt-month', { timeout: 8000 });
    eq(await A.page.locator('select.rpt-month').inputValue(), '2026-11', 'tháng trong báo cáo');
  });
  await step('quay lại danh sách: vẫn giữ tháng 11; bấm Tháng 12 trở về số liệu hôm nay', async () => {
    await A.page.locator('#rpt-back').click();
    await A.page.waitForSelector('.rpt-month-btn');
    eq(await btns().nth(1).getAttribute('aria-pressed'), 'true', 'vẫn tháng 11');
    await btns().nth(0).click();
    has(await A.page.locator('.rpt-card').first().innerText(), 'Chi tiêu hôm nay', 'về tháng này');
  });
  await step('không tràn ngang ở 1440', async () => {
    eq(await A.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'tràn');
  });
  await A.page.setViewportSize({ width: 390, height: 844 });
  await A.page.waitForTimeout(600);
  await step('điện thoại 390: không tràn ngang, hàng nút cuộn ngang được', async () => {
    eq(await A.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'tràn');
    const ov = await A.page.evaluate(() => getComputedStyle(document.querySelector('.rpt-months')).overflowX);
    eq(ov, 'auto', 'overflow-x');
  });
  await btns().nth(1).click();
  await A.page.locator('.rpt-months').screenshot({ path: path.join(SHOTS, 'nut-390.png') });
  await A.page.screenshot({ path: path.join(SHOTS, 'thang-11-390.png'), fullPage: false });
  await step('không lỗi JS', async () => { eq(logs.filter((l) => /error/i.test(l)).length, 0, 'lỗi: ' + logs.join(' | ')); });
  await browser.close();
  const bad = results.filter((r) => !r.ok); console.log(`KET QUA: ${results.length - bad.length}/${results.length} DAT`); process.exit(bad.length ? 1 : 0);
})();
