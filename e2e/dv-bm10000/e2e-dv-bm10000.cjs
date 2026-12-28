// 28/12/2026: dịch vụ mới "Thuê Tài Khoản Quảng Cáo AGENCY FB ADS (BM10.000)" (planId agency-bm10000) ở /tai-khoan/#dich-vu:
// có thẻ trong nhóm Quảng cáo, chọn được qua ?plan=, gửi yêu cầu tư vấn tạo đúng 1 tài liệu requests/ (luật cho phép).
// Chạy trong emulators:exec (từ firebase/): "WEB_PORT=4337 EMU_PORT=8080 SHOTS_DIR=<thư mục ảnh> node ../e2e/dv-bm10000/e2e-dv-bm10000.cjs"
const H = __dirname + '/../pwa/';
const { BASE, setupContext, chromium, emu, signIn, FakeAuth } = require(H + 'harness.cjs');
const { seedGlobal, seedCustomer } = require(H + 'seed.cjs');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('ĐẠT  ', m); } else { fail++; console.log('KHÔNG', m); } };
const SHOTS = process.env.SHOTS_DIR;
(async () => {
  await emu.clear();
  await seedGlobal();
  const browser = await chromium.launch();
  const fake = new FakeAuth();
  for (const [lang, path, ten, w] of [['vi', '/tai-khoan/', 'Thuê Tài Khoản Quảng Cáo AGENCY FB ADS (BM10.000)', 1440], ['en', '/en/account/', 'Rent an AGENCY FB Ads account (BM10,000)', 390]]) {
    const ctx = await setupContext(browser, { fake, viewport: { width: w, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 150)));
    const u = fake.addUser({ email: `bm10k-${lang}@example.com`, password: 'pass-12345', displayName: 'Lan', emailVerified: true });
    await seedCustomer(u.uid, u.email);
    await signIn(page, u.email, 'pass-12345', path);
    await page.waitForSelector('#acc-app:not([hidden])');
    await page.goto(BASE + path + '?plan=agency-bm10000#' + (lang === 'vi' ? 'dich-vu' : 'services'), { waitUntil: 'load' });
    await page.waitForSelector('#acc-app:not([hidden])');
    await page.waitForFunction(() => !document.getElementById('request-form').hidden, null, { timeout: 8000 });
    const body = await page.locator('#acc-app').innerText();
    ok(body.includes(ten), `${lang}: thẻ "${ten}" có trong mục Dịch vụ`);
    ok(body.includes(lang === 'vi' ? 'Liên hệ báo giá' : 'Quote on request'), `${lang}: thẻ ghi giá liên hệ báo giá`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/dich-vu-${lang}-${w}.png`, fullPage: false });
    await page.$eval('#request-form', (f) => f.requestSubmit());
    await page.waitForTimeout(2500);
    const docs = (await emu.all('requests')).filter((d) => d.uid === u.uid && d.planId === 'agency-bm10000'); // seedCustomer đã có sẵn 1 yêu cầu gói khác
    ok(docs.length === 1 && docs[0].planId === 'agency-bm10000' && docs[0].status === 'new', `${lang}: gửi yêu cầu → 1 tài liệu requests/ planId agency-bm10000 (${docs.map((d) => d.planId).join(',')})`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/dich-vu-${lang}-${w}-da-gui.png`, fullPage: false });
    ok(!errs.length, `${lang}: không lỗi JS ${errs.join(' | ')}`);
    await ctx.close();
  }
  await browser.close();
  console.log(`\nTỔNG: ${pass} đạt, ${fail} không`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
