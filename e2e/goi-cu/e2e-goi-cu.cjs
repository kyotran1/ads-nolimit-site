// V4.8: gói cũ "AI Agent Khởi đầu" (ai-starter, pricing.ts `retired`) không còn cho đặt mới ở /tai-khoan/#dich-vu,
// nhưng đơn hàng và yêu cầu tư vấn cũ của gói đó vẫn hiện đúng tên; ?plan=ai-starter và ?plan=ai-chot-don-* không chọn
// được gói, chỉ hiện dòng báo đặt qua tư vấn (3 gói AI chốt đơn chưa có trong catalog / planIds()).
// Chạy trong emulators:exec (từ thư mục firebase/), cần bản build đang được phục vụ (vd python3 -m http.server 4330 trong dist/):
//   npx firebase --config ../firebase.json emulators:exec --only firestore --project demo-ads-nolimit "WEB_PORT=4330 EMU_PORT=8080 SHOTS_DIR=<thư mục ảnh> node ../e2e/goi-cu/e2e-goi-cu.cjs"
const H = __dirname + '/../pwa/';
const { BASE, setupContext, chromium, emu, signIn, FakeAuth } = require(H + 'harness.cjs');
const { seedGlobal, seedCustomer, ago } = require(H + 'seed.cjs');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('ĐẠT  ', m); } else { fail++; console.log('KHÔNG', m); } };

(async () => {
  await emu.clear();
  await seedGlobal();
  const browser = await chromium.launch();
  const fake = new FakeAuth();
  for (const [lang, path, hashSvc, hashOrd] of [['vi', '/tai-khoan/', 'dich-vu', 'don-hang'], ['en', '/en/account/', 'services', 'orders']]) {
    const ctx = await setupContext(browser, { fake, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 150)));
    const u = fake.addUser({ email: `goicu-${lang}@example.com`, password: 'pass-12345', displayName: 'Lan', emailVerified: true });
    await seedCustomer(u.uid, u.email);
    // yêu cầu tư vấn cũ của gói đã thay
    await emu.set('requests/req-goi-cu-' + lang, { uid: u.uid, planId: 'ai-starter', note: 'Yêu cầu cũ gói Khởi đầu', contact: '', lang, status: 'new', createdAt: ago(9) });
    await signIn(page, u.email, 'pass-12345', path);
    await page.waitForSelector('#acc-app:not([hidden])');

    // 1) Ô chọn dịch vụ: không có thẻ ai-starter, các thẻ khác còn đủ
    await page.evaluate((h) => (location.hash = h), hashSvc);
    await page.waitForTimeout(1500);
    const cards = await page.evaluate(() => [...document.querySelectorAll('#svc-picker [data-card]')].map((e) => e.dataset.card));
    ok(!cards.includes('ai-starter'), `${lang}: ô chọn dịch vụ không có gói cũ ai-starter (${cards.join(', ')})`);
    const expected = ['ai-sales', 'ads', 'agency-account', 'agency-bm10000', 'ad-budget', 'automation', 'web', 'training', 'khoa-ai-agent', 'khoa-me-bim-tiktok', 'other'];
    ok(expected.every((id) => cards.includes(id)) && cards.length === expected.length, `${lang}: còn đủ ${expected.length} thẻ khác (kể cả 2 khóa học V4.9)`);

    // 2) Yêu cầu cũ hiện đúng tên gói (không hiện id thô)
    const reqText = await page.evaluate(() => document.querySelector('[data-view="services"]').innerText);
    const oldName = lang === 'en' ? 'AI Agent Starter' : 'AI Agent Khởi đầu';
    ok(reqText.includes(oldName) && !/\bai-starter\b/.test(reqText), `${lang}: yêu cầu tư vấn cũ hiện tên "${oldName}"`);

    // 3) Đơn hàng cũ (ai-starter-monthly) hiện đúng tên
    await page.evaluate((h) => (location.hash = h), hashOrd);
    await page.waitForTimeout(1500);
    const ordText = await page.evaluate(() => document.querySelector('[data-view="orders"]')?.innerText ?? document.body.innerText);
    ok(ordText.includes(oldName), `${lang}: đơn cũ gói Khởi đầu vẫn hiện tên "${oldName}"`);

    // 4) Link tới gói không đặt trên trang (gói cũ ai-starter, 3 gói AI chốt đơn chỉ đặt qua tư vấn):
    //    mở mục Dịch vụ, không chọn gói nào, hiện một dòng báo đặt qua tư vấn; ?plan=ai-sales vẫn chọn được
    for (const id of ['ai-starter', 'ai-chot-don-a', 'ai-chot-don-b', 'ai-chot-don-c']) {
      await page.goto(BASE + path + '?plan=' + id, { waitUntil: 'load' });
      await page.waitForSelector('#acc-app:not([hidden])');
      await page.waitForTimeout(1500);
      const r1 = await page.evaluate(() => ({
        sel: [...document.querySelectorAll('#svc-picker [aria-checked="true"]')].map((e) => e.dataset.card),
        title: document.getElementById('svc-detail-title').textContent.trim(),
        notice: (document.getElementById('acc-notice')?.textContent || '').trim(),
        services: !document.querySelector('[data-view="services"]').hidden,
      }));
      ok(!r1.sel.length && !r1.title && r1.services, `${lang}: ?plan=${id} mở mục Dịch vụ, không chọn gói nào (chọn: ${r1.sel.join(',') || 'không'})`);
      ok(/tư vấn|consultation/.test(r1.notice), `${lang}: ?plan=${id} có dòng báo đặt qua tư vấn ("${r1.notice.slice(0, 60)}")`);
    }
    await page.goto(BASE + path + '?plan=ai-sales', { waitUntil: 'load' });
    await page.waitForSelector('#acc-app:not([hidden])');
    await page.waitForTimeout(1500);
    const sel2 = await page.evaluate(() => [...document.querySelectorAll('#svc-picker [aria-checked="true"]')].map((e) => e.dataset.card));
    ok(sel2.join() === 'ai-sales', `${lang}: ?plan=ai-sales vẫn chọn sẵn gói (chọn: ${sel2.join(',')})`);
    await page.goto(BASE + path + '?plan=other', { waitUntil: 'load' });
    await page.waitForSelector('#acc-app:not([hidden])');
    await page.waitForTimeout(1500);
    const sel3 = await page.evaluate(() => [...document.querySelectorAll('#svc-picker [aria-checked="true"]')].map((e) => e.dataset.card));
    ok(sel3.join() === 'other', `${lang}: ?plan=other chọn thẻ Khác`);

    ok(!errs.length, `${lang}: không lỗi JS ${errs.join(' | ')}`);
    await ctx.close();
  }
  await browser.close();
  console.log(`\nKết quả: ${pass} đạt, ${fail} không đạt`);
  process.exitCode = fail ? 1 : 0;
})();
