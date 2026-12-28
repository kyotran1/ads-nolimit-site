// Bản xem trước "khách thuê TKQC" (reportKind 'rent', phí nạp riêng 5%). Chạy trong emulators:exec (từ firebase/):
//   "WEB_PORT=4338 EMU_PORT=8080 SHOTS_DIR=<thư mục ảnh> node ../e2e/thue-tkqc/xem-truoc.cjs"
const path = require('path');
const H = path.join(__dirname, '../pwa/');
const { BASE, setupContext, chromium, emu, signIn, FakeAuth, toValue } = require(H + 'harness.cjs');
const { seedGlobal } = require(H + 'seed.cjs');
const SHOTS = process.env.SHOTS_DIR || '/tmp';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('ĐẠT  ', m); } else { fail++; console.log('KHÔNG', m); } };
const now = new Date();
// Ghi thẳng lệnh nạp vào emulator bằng REST với quyền của KHÁCH (token không ký — emulator không kiểm chữ ký,
// nhưng VẪN chạy firestore.rules): để chứng minh luật tự từ chối phí sai, không chỉ giao diện chặn.
const EMU = 'http://127.0.0.1:' + (process.env.EMU_PORT || '8080');
const DOCS = 'projects/demo-ads-nolimit/databases/(default)/documents';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const userToken = (u) => {
  const t = Math.floor(Date.now() / 1000);
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
    iss: 'https://securetoken.google.com/demo-ads-nolimit', aud: 'demo-ads-nolimit', auth_time: t, iat: t, exp: t + 3600,
    user_id: u.uid, sub: u.uid, email: u.email, email_verified: true, firebase: { identities: { email: [u.email] }, sign_in_provider: 'password' },
  })}.`;
};
const restTopup = async (u, code, extra = {}) => {
  const f = {
    uid: u.uid, email: u.email, name: 'Khách Thuê', actId: 'act_100000000001111', accountLabel: 'Khách Thuê · TK1 (1111)',
    amount: 2625000, budget: 2500000, feePercent: 5, day: '2026-12-28', code, status: 'pending', lang: 'vi', ...extra,
  };
  const r = await fetch(`${EMU}/v1/${DOCS}:commit`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${userToken(u)}` },
    body: JSON.stringify({
      writes: [{
        update: { name: `${DOCS}/adTopups/${code}`, fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, toValue(v)])) },
        updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
        currentDocument: { exists: false },
      }],
    }),
  });
  return r.status;
};
const NOTE = 'CHUYỂN KHOẢN TOPUP NGÂN SÁCH CHẠY ADS + 5% PHÍ (ĐÃ BAO GỒM PHÍ THUÊ TÀI KHOẢN , THUẾ FB , PHÍ THẺ NGÂN HÀNG )\n\nCẢM ƠN QUÝ KHÁCH HÀNG ĐỐI TÁC ĐÃ TIN TƯỞNG SỬ DỤNG DỊCH VỤ CỦA ĐỘI NGŨ [ ADS-NOLIMIT.AGENCY ]';
const DATES = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'];
// Số liệu: nạp đúng trang tính của khách (28/12: 2.500.000đ mỗi TKQC). Chi tiêu 28/12 là SỐ MẪU để xem giao diện.
const rep = (uid, actId, name, spend28) => ({
  uid, memberUids: [uid], actId, month: '2026-12', tab: `BÁO CÁO T12 ${name}`, accountName: name, note: NOTE,
  topups: [{ date: '', label: 'SỐ DƯ T11', amount: 0 }, { date: DATES[0], label: '', amount: 2500000, blank: false }, ...DATES.slice(1).map((d) => ({ date: d, label: '', amount: 0, blank: true }))],
  dayDates: DATES, bank: { name: 'MB BANK', holder: 'TRAN VAN NHAT', account: '1112289999' },
  days: [{ date: DATES[0], comment: 0, inbox: 0, data: 0, cpd: 0, spend: spend28 }],
  totals: { topup: 2500000, spend: spend28, balance: 2500000 - spend28, comment: 0, inbox: 0, data: 0, cpd: 0 }, updatedAt: now,
});
(async () => {
  await emu.clear();
  await seedGlobal();
  const browser = await chromium.launch();
  const fake = new FakeAuth();
  const u = fake.addUser({ email: 'khachthue@example.com', password: 'pass-12345', displayName: 'Khách Thuê', emailVerified: true });
  await emu.set(`users/${u.uid}`, { displayName: 'Khách Thuê', email: u.email, createdAt: now, updatedAt: now });
  const acct = (name, label, r) => ({
    uid: u.uid, customerEmail: u.email, viewerUids: [], viewerEmails: [], memberUids: [u.uid], accountName: name, label, service: 'agency-bm10000' === 'x' ? '' : 'agency-account',
    tabPattern: name, reportKind: 'rent', sheetId: '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdE', topupFee: 5, topupMin: 1050000, topupPresets: [2625000, 5250000, 10500000],
    lowVnd: 500000, lowDays: 2, emailAlerts: true, active: true, updatedAt: now,
    latest: { month: '2026-12', balance: r.totals.balance, totalTopup: r.totals.topup, totalSpend: r.totals.spend, spendYesterday: 0, spendToday: r.totals.spend, avg7: r.totals.spend, daysLeft: null, low: false, updatedAt: now },
  });
  const r1 = rep(u.uid, 'act_100000000001111', '1111 TK1 ( ADS_0000 ) 01-12-2026 - Khách Thuê', 812450);
  const r2 = rep(u.uid, 'act_100000000002222', '2222 TK2 ( ADS_0000 ) 01-12-2026 - Khách Thuê', 645300);
  await emu.set('adAccounts/act_100000000001111', acct(r1.accountName, 'Khách Thuê · TK1 (1111)', r1));
  await emu.set('adAccounts/act_100000000002222', acct(r2.accountName, 'Khách Thuê · TK2 (2222)', r2));
  await emu.set('adReports/act_100000000001111_2026-12', r1);
  await emu.set('adReports/act_100000000002222_2026-12', r2);

  for (const [w, theme] of [[1440, 'dark'], [390, 'dark']]) {
    const ctx = await setupContext(browser, { fake, viewport: { width: w, height: w < 600 ? 844 : 900 }, deviceScaleFactor: 2, colorScheme: theme });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
    await signIn(page, u.email, 'pass-12345', '/tai-khoan/');
    await page.waitForSelector('#acc-app:not([hidden])');
    await page.evaluate(() => (location.hash = 'bao-cao-ads'));
    await page.waitForSelector('.rpt-card', { timeout: 10000 });
    await page.waitForTimeout(1200);
    const txt = await page.locator('#rpt-list-view').innerText();
    ok(txt.includes('Tổng 2 tài khoản quảng cáo'), `${w}: có dải tổng 2 tài khoản`);
    ok(txt.includes('5.000.000'), `${w}: tổng nạp 2 tài khoản 5.000.000đ`);
    ok(txt.includes('Tổng tiền nạp tháng 12'), `${w}: thẻ có Tổng tiền nạp tháng 12`);
    await page.screenshot({ path: `${SHOTS}/1-danh-sach-${w}.png`, fullPage: true });
    await page.locator('a.rpt-card').first().click();
    await page.waitForSelector('.xl-days--rent', { timeout: 8000 });
    await page.waitForTimeout(1500);
    const cols = await page.locator('.xl-days--rent thead tr').nth(1).innerText();
    ok(/CHI TIÊU/.test(cols) && !/COMMENT/.test(cols), `${w}: bảng ngày chỉ có cột CHI TIÊU`);
    await page.screenshot({ path: `${SHOTS}/2-bao-cao-${w}.png`, fullPage: true });
    const btn = page.locator('button', { hasText: 'Nạp thêm ngân sách' }).first();
    if (await btn.count()) {
      await btn.click();
      await page.waitForSelector('.at-dialog', { timeout: 5000 });
      await page.locator('.at-dialog .amount-chip').first().click();
      await page.waitForTimeout(500);
      const d = await page.locator('.at-dialog').innerText();
      ok(d.includes('2.625.000') && d.includes('2.500.000') && /5\s?%/.test(d), `${w}: khung nạp: 2.625.000đ → 2.500.000đ vào TKQC, phí 5%`);
      await page.screenshot({ path: `${SHOTS}/3-nap-them-${w}.png` });
      if (w === 1440) {
        // Khách bấm "Tạo lệnh nạp" thật → tài liệu adTopups/ADSB… qua luật trên emulator.
        await page.locator('.at-dialog button[type="submit"]').click();
        await page.waitForSelector('.at-dialog .at-pay-head', { timeout: 10000 }).catch(() => {});
        const mine = (await emu.all('adTopups')).filter((t) => t.uid === u.uid);
        const t = mine[0];
        ok(mine.length === 1 && /^ADSB[A-HJ-NP-Z2-9]{6}$/.test(t.id) && t.code === t.id, `${w}: tạo lệnh nạp thật → adTopups/${t ? t.id : '—'}`);
        ok(t && t.amount === 2625000 && t.feePercent === 5 && t.budget === 2500000 && t.status === 'pending' && t.actId === 'act_100000000001111',
          `${w}: lệnh nạp amount 2.625.000 · feePercent 5 · budget 2.500.000 · pending (${t ? `${t.amount}/${t.feePercent}/${t.budget}/${t.status}` : '—'})`);
        await page.screenshot({ path: `${SHOTS}/3b-lenh-nap-${w}.png` });
      }
    } else ok(false, `${w}: không thấy nút Nạp thêm ngân sách`);
    ok(!errs.length, `${w}: không lỗi JS ${errs.join(' | ')}`);
    await ctx.close();
  }
  // Luật (REST, quyền khách): đúng phí 5% được; phí 10% / dưới tối thiểu riêng bị từ chối.
  const sOk = await restTopup(u, 'ADSBRESTA2');
  ok(sOk === 200, `REST: lệnh 2.625.000đ phí 5% được luật cho qua (HTTP ${sOk})`);
  const s10 = await restTopup(u, 'ADSBRESTA3', { feePercent: 10, budget: 2386364 });
  ok(s10 === 403, `REST: lệnh phí 10% (budget 2.386.364đ) bị luật từ chối (HTTP ${s10})`);
  const sLow = await restTopup(u, 'ADSBRESTA4', { amount: 1000000, budget: 952381 });
  ok(sLow === 403, `REST: lệnh 1.000.000đ (dưới tối thiểu riêng 1.050.000đ) bị luật từ chối (HTTP ${sLow})`);
  ok(!(await emu.all('adTopups')).some((t) => t.id === 'ADSBRESTA3' || t.id === 'ADSBRESTA4'), 'REST: không có lệnh sai nào được ghi');

  // Quản trị: form có các ô mới
  const owner = fake.addUser({ email: 'owner@example.com', password: 'owner-pass-1234', displayName: 'Chủ ADS', emailVerified: true });
  await emu.set(`admins/${owner.uid}`, { name: 'Chủ' });
  const ctx = await setupContext(browser, { fake, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: 'dark' });
  await ctx.route('**/script.google.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{"ok":true,"soTk":0}' }));
  const page = await ctx.newPage();
  await signIn(page, owner.email, 'owner-pass-1234', '/tai-khoan/');
  await page.goto(BASE + '/quan-tri/#tai-khoan-quang-cao');
  await page.waitForSelector('#adm-app:not([hidden])');
  await page.waitForSelector('.adm-item', { timeout: 10000 });
  await page.locator('.adm-item', { hasText: 'TK1 (1111)' }).locator('button', { hasText: 'Sửa' }).first().click();
  await page.waitForTimeout(800);
  const form = page.locator('form', { has: page.locator('[name="reportKind"]') });
  ok((await page.locator('[name="reportKind"]').inputValue()) === 'rent', 'quản trị: kiểu báo cáo = Khách thuê TKQC');
  ok((await page.locator('[name="topupFee"]').inputValue()) === '5', 'quản trị: phí nạp riêng 5');
  await form.screenshot({ path: `${SHOTS}/4-quan-tri-1440.png` });
  // Lưu thật qua luật: TK2 để trống phí / tối thiểu / mức gợi ý (→ null, null, []), dán LINK trang tính (→ mã trang tính).
  await page.locator('.adm-item', { hasText: 'TK2 (2222)' }).locator('button', { hasText: 'Sửa' }).first().click();
  await page.waitForTimeout(800);
  await page.locator('[name="topupFee"]').fill('');
  await page.locator('[name="topupMin"]').fill('');
  await page.locator('[name="topupPresets"]').fill('');
  await page.locator('[name="sheetId"]').fill('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdE/edit?gid=0#gid=0');
  await form.locator('button[type="submit"]').click();
  let a2 = null;
  for (let i = 0; i < 40 && !(a2 && a2.topupFee === null); i++) { await page.waitForTimeout(250); a2 = await emu.obj('adAccounts/act_100000000002222'); }
  ok(a2 && a2.topupFee === null && a2.topupMin === null && Array.isArray(a2.topupPresets) && a2.topupPresets.length === 0
    && a2.reportKind === 'rent' && a2.sheetId === '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdE',
    `quản trị: lưu TK2 với phí/tối thiểu để trống → null/null/[], trang tính lấy đúng mã (${a2 ? JSON.stringify({ f: a2.topupFee, m: a2.topupMin, p: a2.topupPresets, s: a2.sheetId }) : '—'})`);
  const alertTxt = await form.locator('.auth-alert, [role="alert"]').allInnerTexts().catch(() => []);
  ok(!alertTxt.join('').trim(), `quản trị: không báo lỗi khi lưu ${alertTxt.join(' ')}`);
  await ctx.close();
  await browser.close();
  console.log(`\nTỔNG: ${pass} đạt, ${fail} không`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
