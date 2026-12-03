// V4.9: đăng ký trước 2 khóa học → yêu cầu (requests) xuất hiện trên Firestore emulator và trong trang tài khoản.
// Luồng: trang khóa học → nút "Đăng ký trước" (/tai-khoan/?plan=<id>#dich-vu) → đăng nhập → thẻ khóa học được chọn sẵn
// → gửi yêu cầu → requests/{id} có planId đúng, status 'new'; danh sách "Yêu cầu tư vấn đã gửi" hiện tên khóa học.
// Không có nút mua / thanh toán bằng số dư cho khóa học (chưa thu tiền).
// Chạy trong emulators:exec (từ thư mục firebase/), cần bản build đang được phục vụ (vd python3 -m http.server 4330 trong dist/):
//   npx firebase --config ../firebase.json emulators:exec --only firestore --project demo-ads-nolimit "WEB_PORT=4330 EMU_PORT=8080 SHOTS_DIR=<thư mục ảnh> node ../e2e/dang-ky-truoc/e2e-dang-ky-truoc.cjs"
const H = __dirname + '/../pwa/';
const { BASE, setupContext, chromium, emu, signIn, FakeAuth } = require(H + 'harness.cjs');
const { seedGlobal } = require(H + 'seed.cjs');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('ĐẠT  ', m); } else { fail++; console.log('KHÔNG', m); } };

const cases = [
  { lang: 'vi', page: '/khoa-hoc/lam-chu-ai-agent/', id: 'khoa-ai-agent', name: 'Làm chủ AI Agent trong 14 ngày', account: '/tai-khoan/', price: ['899.000đ', '350.000đ/tháng'] },
  { lang: 'vi', page: '/khoa-hoc/me-bim-xay-kenh-tiktok/', id: 'khoa-me-bim-tiktok', name: 'Mẹ bỉm xây kênh TikTok cùng AI', account: '/tai-khoan/', price: ['2.999.999đ', '699.999đ/tháng'] },
  { lang: 'en', page: null, id: 'khoa-me-bim-tiktok', name: 'Moms Building a TikTok Channel with AI', account: '/en/account/', price: ['2,999,999 VND', '699,999 VND/month'] },
];
// Chữ mong đợi ở khung đặt của thẻ khóa học (Q1 kiểm tra độc lập V4.9)
const T = {
  vi: { label: 'Đang mở đăng ký trước — chưa thu tiền', priceLabel: 'Học phí khi mở bán', button: 'Đăng ký trước', done: 'Đã đăng ký trước', sent: 'Đã ghi nhận đăng ký trước. ADS-Nolimit sẽ báo ngày mở học cho bạn.', quote: 'báo giá theo nhu cầu' },
  en: { label: 'Pre-registration open — no payment taken yet', priceLabel: 'Fee when sales open', button: 'Pre-register', done: 'Already pre-registered', sent: 'Your pre-registration is recorded. ADS-Nolimit will tell you the start date.', quote: 'quoted to fit your needs' },
};
const detail = (page) => page.evaluate(() => ({
  text: document.getElementById('svc-detail').innerText,
  title: document.querySelector('#request-form .svc-consult-title').textContent.trim(),
  button: document.querySelector('#request-form .svc-send-label').textContent.trim(),
  disabled: document.querySelector('#request-form button[type="submit"]').disabled,
  status: document.getElementById('request-status').textContent.trim(),
}));

(async () => {
  await emu.clear();
  await seedGlobal();
  const browser = await chromium.launch();
  const fake = new FakeAuth();
  let n = 0;
  for (const c of cases) {
    n++;
    const ctx = await setupContext(browser, { fake, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 150)));
    const u = fake.addUser({ email: `dkt-${n}@example.com`, password: 'pass-12345', displayName: 'Hoa', emailVerified: true });
    await emu.set(`users/${u.uid}`, { displayName: 'Hoa', email: u.email, createdAt: new Date(), updatedAt: new Date() });

    let target = `${c.account}?plan=${c.id}#${c.lang === 'en' ? 'services' : 'dich-vu'}`;
    if (c.page) {
      // 1) Trang khóa học: nút "Đăng ký trước" trỏ đúng luồng gửi yêu cầu, không có nút mua
      await page.goto(BASE + c.page, { waitUntil: 'load' });
      const r = await page.evaluate(() => ({
        hrefs: [...document.querySelectorAll('main a')].filter((a) => a.textContent.trim().startsWith('Đăng ký trước')).map((a) => a.getAttribute('href')),
        buy: /Thanh toán|Mua ngay|Chuyển khoản|số tài khoản/i.test(document.querySelector('main').innerText),
        status: document.querySelector('main').innerText.includes('Đang mở đăng ký trước — chưa thu tiền'),
      }));
      ok(r.hrefs.length >= 2 && r.hrefs.every((h) => h === `/tai-khoan/?plan=${c.id}#dich-vu`), `${c.page}: nút "Đăng ký trước" → /tai-khoan/?plan=${c.id}#dich-vu (${r.hrefs.length} nút)`);
      ok(!r.buy, `${c.page}: không có nút mua / thanh toán / thông tin chuyển khoản`);
      ok(r.status, `${c.page}: có nhãn "Đang mở đăng ký trước — chưa thu tiền"`);
      target = r.hrefs[0];
    }

    // 2) Đăng nhập rồi vào đúng link đăng ký trước
    await signIn(page, u.email, 'pass-12345', target);
    await page.waitForSelector('#acc-app:not([hidden])');
    await page.waitForTimeout(1500);
    const sel = await page.evaluate(() => ({
      checked: [...document.querySelectorAll('#svc-picker [aria-checked="true"]')].map((e) => e.dataset.card),
      formShown: !document.getElementById('request-form').hidden,
      buyButtons: document.querySelectorAll('#svc-detail-body .buy-list button').length,
      plan: document.getElementById('r-plan').value,
    }));
    ok(sel.checked.join() === c.id && sel.formShown && sel.plan === c.id, `${c.lang}: thẻ ${c.id} được chọn sẵn, hiện khung gửi yêu cầu (planId=${sel.plan})`);
    ok(sel.buyButtons === 0, `${c.lang}: không có nút thanh toán bằng số dư cho khóa học`);
    const tt = T[c.lang];
    const d0 = await detail(page);
    ok(d0.text.includes(tt.label) && !d0.text.includes(tt.quote), `${c.lang}: khung đặt ghi "${tt.label}", không còn câu "báo giá theo nhu cầu"`);
    ok(d0.text.includes(tt.priceLabel) && c.price.every((p) => d0.text.includes(p)) && !/\$|USD/.test(d0.text), `${c.lang}: "${tt.priceLabel}" ${c.price.join(' + ')}, không USD`);
    ok(d0.title === tt.button && d0.button === tt.button && !d0.disabled, `${c.lang}: tiêu đề khung và nút ghi "${tt.button}" (${d0.title} / ${d0.button})`);

    // 3) Gửi yêu cầu
    await page.fill('#r-note', 'Đăng ký trước khóa học (kiểm thử)');
    await page.click('#request-form button[type="submit"]');
    await page.waitForTimeout(2500);
    const reqs = (await emu.all('requests')).filter((d) => d.uid === u.uid);
    ok(reqs.length === 1 && reqs[0].planId === c.id && reqs[0].status === 'new' && reqs[0].lang === c.lang, `${c.lang}: Firestore requests/ có 1 yêu cầu planId=${reqs[0]?.planId} status=${reqs[0]?.status} lang=${reqs[0]?.lang}`);
    const listed = await page.evaluate(() => document.getElementById('req-list').innerText);
    ok(listed.includes(c.name), `${c.lang}: "Yêu cầu tư vấn đã gửi" hiện tên khóa "${c.name}"`);
    const d1 = await detail(page);
    ok(d1.status === tt.sent, `${c.lang}: câu xác nhận "${d1.status}"`);
    ok(d1.button === tt.done && d1.disabled, `${c.lang}: nút thành "${tt.done}" và bị khóa`);
    // bấm lại (gửi trùng) → không có yêu cầu thứ hai
    await page.$eval('#request-form', (f) => f.requestSubmit());
    await page.waitForTimeout(1500);
    ok((await emu.all('requests')).filter((x) => x.uid === u.uid).length === 1, `${c.lang}: gửi lại không tạo yêu cầu trùng`);
    // mở lại trang: vẫn "Đã đăng ký trước"
    await page.goto(BASE + target, { waitUntil: 'load' });
    await page.waitForSelector('#acc-app:not([hidden])');
    await page.waitForTimeout(2000);
    const d2 = await detail(page);
    ok(d2.button === tt.done && d2.disabled, `${c.lang}: mở lại trang vẫn "${tt.done}"`);
    ok(!errs.length, `${c.lang}: không lỗi JS ${errs.join(' | ')}`);
    await ctx.close();
  }
  await browser.close();
  console.log(`\nKết quả: ${pass} đạt, ${fail} không đạt`);
  process.exitCode = fail ? 1 : 0;
})();
