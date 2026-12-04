// V4.10 (NHỎ-2 của kiểm tra độc lập NV-Q4): N5 trên giao diện khi DANH SÁCH YÊU CẦU TẢI LỖI (không phải chậm).
// Lỗi cũ: requestsKnown() coi "tải lỗi" là "đã biết" nên nút gửi vẫn bấm được →
//   A. khách có đăng ký trước cũ (id ngẫu nhiên, trước V4.10) bấm gửi → 2 đăng ký đang mở cho cùng khóa;
//   B. đã có <uid>_<planId> đang mở → luật chặn nhưng khách thấy câu lỗi quyền;
//   C. đăng ký trước "Hoàn thành" kèm ghi chú quản trị → giao diện ghi đè thành "new", mất ghi chú.
// Nay: danh sách tải lỗi thì KHÓA nút gửi / đăng ký, hiện thông báo (vi + en) kèm nút "Thử lại", không ghi gì.
// Dựa trên kịch bản kiem-q4/q4-ui-n5.cjs của NV-Q4 (ca A–E), thêm ca F–H.
// Chạy trong emulators:exec (từ thư mục firebase/), cần bản build đang được phục vụ:
//   npx firebase --config ../firebase.json emulators:exec --only firestore --project demo-ads-nolimit \
//     "WEB_PORT=4330 EMU_PORT=8080 node ../e2e/dang-ky-truoc/e2e-danh-sach-loi.cjs"
const H = __dirname + '/../pwa/';
const { BASE, setupContext, chromium, emu, signIn, FakeAuth } = require(H + 'harness.cjs');
const { seedGlobal, ago } = require(H + 'seed.cjs');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('ĐẠT  ', m); } else { fail++; console.log('KHÔNG', m); } };

const detail = (page) => page.evaluate(() => {
  const b = document.querySelector('#request-form button[type="submit"]');
  const n = document.querySelector('#svc-detail-body [data-requests-error]');
  return {
    button: (document.querySelector('#request-form .svc-send-label')?.textContent ?? b.textContent).trim(),
    disabled: b.disabled,
    status: document.getElementById('request-status').textContent.trim(),
    alert: document.getElementById('request-alert').textContent.trim(),
    notice: n ? n.textContent.trim() : '',
    retry: n ? (n.querySelector('button')?.textContent.trim() ?? '') : '',
    toggle: [...document.querySelectorAll('#svc-detail-body button')].some((x) => /Gửi yêu cầu tư vấn|Request a consultation/.test(x.textContent)),
  };
});
const mine = async (u, planId) => (await emu.all('requests')).filter((d) => d.uid === u.uid && (!planId || d.planId === planId));

/** Ngắt mạng truy vấn DANH SÁCH YÊU CẦU; trả về công tắc (`.on = false` để nối lại). */
const breakRequestsList = async (page) => {
  const sw = { on: true };
  await page.route('**/firestore.googleapis.com/**', async (route) => {
    const req = route.request();
    if (sw.on && req.url().includes(':runQuery') && (req.postData() || '').includes('"collectionId":"requests"')) return route.abort('internetdisconnected');
    return route.fallback();
  });
  return sw;
};
const open = async (page, target) => {
  await page.goto(BASE + target, { waitUntil: 'load' });
  await page.waitForSelector('#acc-app:not([hidden])');
  await page.waitForSelector('#svc-detail-body .svc-summary');
};

(async () => {
  await emu.clear();
  await seedGlobal();
  const browser = await chromium.launch();
  const fake = new FakeAuth();
  let n = 0;
  const newUser = async () => {
    const u = fake.addUser({ email: `loi-${++n}@example.com`, password: 'pass-12345', displayName: 'Lan', emailVerified: true });
    await emu.set(`users/${u.uid}`, { displayName: 'Lan', email: u.email, createdAt: ago(3), updatedAt: ago(1) });
    return u;
  };
  const session = async (u, broken, next = '/tai-khoan/') => {
    const ctx = await setupContext(browser, { fake, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    ctx.setDefaultTimeout(10000);
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 150)));
    await signIn(page, u.email, 'pass-12345', next);
    await page.waitForSelector('#acc-app:not([hidden])');
    const sw = broken ? await breakRequestsList(page) : null;
    return { ctx, page, errs, sw };
  };
  const part = async (name, fn) => {
    try { await fn(); } catch (e) { ok(false, `${name}: kịch bản dừng giữa chừng — ${String(e.message || e).split('\n')[0].slice(0, 160)}`); }
  };

  /* A. Đăng ký trước cũ id ngẫu nhiên + danh sách lỗi → khóa, không ghi; "Thử lại" khi mạng đã nối → đúng trạng thái */
  await part('A', async () => {
    const u = await newUser();
    await emu.set('requests/cuLoiAbc', { uid: u.uid, planId: 'khoa-ai-agent', note: 'từ V4.9', contact: '', lang: 'vi', status: 'new', createdAt: ago(2) });
    const { ctx, page, errs, sw } = await session(u, true);
    await open(page, '/tai-khoan/?plan=khoa-ai-agent#dich-vu');
    await page.waitForTimeout(1500);
    const d0 = await detail(page);
    ok(d0.disabled, `A. danh sách tải LỖI → nút "${d0.button}" bị khóa (disabled=${d0.disabled})`);
    ok(d0.notice.includes('Chưa tải được danh sách yêu cầu') && d0.retry === 'Thử lại', `A. có thông báo tiếng Việt + nút "Thử lại" ("${d0.notice}")`);
    await page.$eval('#request-form', (f) => { f.requestSubmit(); f.requestSubmit(); });
    await page.waitForTimeout(2500);
    const docs = await mine(u, 'khoa-ai-agent');
    ok(docs.length === 1 && docs[0].id === 'cuLoiAbc', `A. gửi bằng mã khi danh sách lỗi → KHÔNG ghi gì (còn ${docs.length}: ${docs.map((x) => x.id).join(', ')})`);
    const d1 = await detail(page);
    ok(!d1.status.includes('Đã ghi nhận') && !/Chưa có quyền/.test(d1.alert), `A. không báo "Đã ghi nhận", không báo lỗi quyền ("${d1.status || d1.alert}")`);
    // mạng nối lại → bấm "Thử lại"
    sw.on = false;
    await page.locator('#svc-detail-body [data-requests-error] button').click();
    await page.waitForTimeout(2000);
    const d2 = await detail(page);
    ok(!d2.notice && d2.button === 'Đã đăng ký trước' && d2.disabled, `A. bấm "Thử lại" (mạng đã nối) → hết thông báo, nút "${d2.button}" khóa đúng lý do`);
    ok((await page.locator('#req-list li[data-id="cuLoiAbc"]').count()) === 1, 'A. danh sách yêu cầu hiện đăng ký cũ');
    ok(!errs.length, `A. không lỗi JS ${errs.join(' | ')}`);
    await ctx.close();
  });

  /* B. Đã có <uid>_<planId> đang mở + danh sách lỗi → không gửi, không câu lỗi quyền */
  await part('B', async () => {
    const u = await newUser();
    await emu.set(`requests/${u.uid}_khoa-ai-agent`, { uid: u.uid, planId: 'khoa-ai-agent', note: 'đã gửi', contact: '', lang: 'vi', status: 'new', createdAt: ago(1) });
    const { ctx, page, errs } = await session(u, true);
    await open(page, '/tai-khoan/?plan=khoa-ai-agent#dich-vu');
    await page.waitForTimeout(1500);
    const d0 = await detail(page);
    if (!d0.disabled) { await page.click('#request-form button[type="submit"]'); await page.waitForTimeout(3000); }
    const d1 = await detail(page);
    ok((await mine(u, 'khoa-ai-agent')).length === 1, 'B. vẫn 1 tài liệu');
    ok(d0.disabled && !d1.alert, `B. nút khóa, không câu lỗi quyền (alert="${d1.alert}")`);
    ok(!errs.length, `B. không lỗi JS ${errs.join(' | ')}`);
    await ctx.close();
  });

  /* C. Đăng ký trước "done" + ghi chú quản trị + danh sách lỗi → không bị ghi đè */
  await part('C', async () => {
    const u = await newUser();
    const rid = `${u.uid}_khoa-me-bim-tiktok`;
    await emu.set(`requests/${rid}`, { uid: u.uid, planId: 'khoa-me-bim-tiktok', note: 'đk', contact: '', lang: 'vi', status: 'done', adminNote: 'Đã báo lịch, đã nhận cọc', updatedAt: ago(1), createdAt: ago(2) });
    const { ctx, page } = await session(u, true);
    await open(page, '/tai-khoan/?plan=khoa-me-bim-tiktok#dich-vu');
    await page.waitForTimeout(1500);
    const d0 = await detail(page);
    if (!d0.disabled) { await page.click('#request-form button[type="submit"]'); await page.waitForTimeout(2500); }
    await page.$eval('#request-form', (f) => f.requestSubmit());
    await page.waitForTimeout(2000);
    const d = await emu.obj(`requests/${rid}`);
    ok(d.status === 'done' && d.adminNote === 'Đã báo lịch, đã nhận cọc', `C. đăng ký trước "Hoàn thành" không bị ghi đè (status=${d.status}, adminNote ${'adminNote' in d ? 'còn' : 'MẤT'})`);
    await ctx.close();
  });

  /* D. Bấm đúp thật nhanh (mạng bình thường) → 1 tài liệu */
  await part('D', async () => {
    const u = await newUser();
    const { ctx, page } = await session(u, false);
    await open(page, '/tai-khoan/?plan=khoa-ai-agent#dich-vu');
    await page.waitForFunction(() => !document.querySelector('#request-form button[type="submit"]').disabled, null, { timeout: 8000 });
    await page.dblclick('#request-form button[type="submit"]');
    await page.click('#request-form button[type="submit"]', { force: true }).catch(() => {});
    await page.waitForTimeout(2500);
    const d = await detail(page);
    ok((await mine(u)).length === 1 && !d.alert, `D. bấm đúp + bấm thêm → 1 tài liệu, nút "${d.button}", không báo lỗi`);
    await ctx.close();
  });

  /* E. Hai thẻ trình duyệt cùng tài khoản cùng gửi → 1 tài liệu, không thẻ nào báo lỗi quyền */
  await part('E', async () => {
    const u = await newUser();
    const s1 = await session(u, false), s2 = await session(u, false);
    for (const s of [s1, s2]) {
      await open(s.page, '/tai-khoan/?plan=khoa-me-bim-tiktok#dich-vu');
      await s.page.waitForFunction(() => !document.querySelector('#request-form button[type="submit"]').disabled, null, { timeout: 8000 });
    }
    await Promise.all([s1.page.click('#request-form button[type="submit"]'), s2.page.click('#request-form button[type="submit"]')]);
    await s1.page.waitForTimeout(3000);
    const d1 = await detail(s1.page), d2 = await detail(s2.page);
    ok((await mine(u)).length === 1, 'E. hai thẻ cùng gửi → 1 tài liệu');
    ok(!d1.alert && !d2.alert, `E. không thẻ nào báo lỗi quyền ("${d1.status || d1.alert}" / "${d2.status || d2.alert}")`);
    await s1.ctx.close();
    await s2.ctx.close();
  });

  /* F. Gói thường + thẻ workshop (có thanh toán bằng số dư) khi danh sách lỗi; "Thử lại" khi mạng vẫn lỗi */
  await part('F', async () => {
    const u = await newUser();
    const { ctx, page, errs } = await session(u, true);
    await open(page, '/tai-khoan/?plan=web#dich-vu');
    await page.waitForTimeout(1500);
    const d0 = await detail(page);
    ok(d0.disabled && d0.notice.includes('Chưa tải được danh sách yêu cầu'), `F. gói thường (website): nút "${d0.button}" khóa, có thông báo`);
    await page.locator('#svc-detail-body [data-requests-error] button').click();
    await page.waitForTimeout(2000);
    const d1 = await detail(page);
    ok(d1.disabled && d1.notice.includes('Chưa tải được danh sách yêu cầu') && d1.retry === 'Thử lại', 'F. bấm "Thử lại" khi mạng VẪN lỗi → vẫn khóa, vẫn có thông báo + nút "Thử lại"');
    await page.$eval('#request-form', (f) => f.requestSubmit());
    await page.waitForTimeout(1500);
    ok((await mine(u)).length === 0, 'F. không ghi yêu cầu nào');
    await page.click('#svc-picker [data-card="training"]');
    await page.waitForSelector('#svc-detail-body .buy-item');
    await page.waitForTimeout(300);
    const d2 = await detail(page);
    ok(!d2.toggle && d2.notice.includes('Chưa tải được danh sách yêu cầu'), 'F. thẻ workshop: không có nút "Gửi yêu cầu tư vấn", thay bằng thông báo');
    ok((await page.locator('#svc-detail-body .buy-item button.btn-primary').count()) === 1, 'F. thẻ workshop: nút thanh toán bằng số dư vẫn còn');
    ok(!errs.length, `F. không lỗi JS ${errs.join(' | ')}`);
    await ctx.close();
  });

  /* G. Trang tiếng Anh */
  await part('G', async () => {
    const u = await newUser();
    const { ctx, page, errs } = await session(u, true, '/en/account/');
    await open(page, '/en/account/?plan=khoa-ai-agent#services');
    await page.waitForTimeout(1500);
    const d = await detail(page);
    ok(d.disabled && /could not be loaded/i.test(d.notice) && d.retry === 'Try again', `G. EN: nút khóa, thông báo tiếng Anh + "Try again" ("${d.notice}")`);
    ok(!errs.length, `G. không lỗi JS ${errs.join(' | ')}`);
    await ctx.close();
  });

  await browser.close();
  console.log(`\nKết quả: ${pass} đạt, ${fail} không đạt`);
  process.exitCode = fail ? 1 : 0;
})();
