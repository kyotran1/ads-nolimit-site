// V4.10 (N5 của kiểm tra độc lập V4.9): không gửi trùng yêu cầu / đăng ký trước.
//   - Kẽ hở giao diện còn lại ở V4.9: TRƯỚC KHI danh sách yêu cầu tải xong, nút "Đăng ký trước" vẫn bấm được → bấm thật
//     nhanh sau khi tải lại trang tạo thêm một bản trùng.
//   - Tầng luật: id tài liệu = "<uid>_<planId>" nên mỗi khách chỉ có một yêu cầu cho mỗi gói (ca gọi thẳng API:
//     firebase/test/v410-ton-dong.test.mjs).
// Kịch bản này chạy trên trình duyệt thật (Chromium) + Firestore emulator với luật thật của kho, tài khoản giả:
//   1. Mạng chậm (truy vấn danh sách yêu cầu bị giữ 5 giây), khách ĐÃ đăng ký trước (tài liệu cũ id ngẫu nhiên) → mở lại
//      trang và gửi ngay: nút chưa bấm được, gửi bằng mã cũng không tạo bản thứ hai.
//   2. Mạng chậm, khách CHƯA đăng ký → gửi 3 lần liên tiếp trước khi danh sách tải xong: đúng 1 yêu cầu.
//   3. Gói tư vấn thường (website): gửi xong nút khóa "Đã gửi yêu cầu"; hủy rồi gửi lại được (vẫn 1 tài liệu);
//      quản trị đánh dấu hoàn thành thì gửi lại được.
//   4. Thẻ có thanh toán bằng số dư (workshop): gửi yêu cầu tư vấn một lần, sau đó thay nút bằng dòng báo.
//   5. Trang tiếng Anh: nhãn khóa nút bằng tiếng Anh.
//   6. (NV-G3) Id <uid>_<planId> đã bị người khác tạo trước khi luật V4.10 chạy: khách vẫn đăng ký trước được.
// Chạy trong emulators:exec (từ thư mục firebase/), cần bản build đang được phục vụ:
//   npx firebase --config ../firebase.json emulators:exec --only firestore --project demo-ads-nolimit \
//     "WEB_PORT=4330 EMU_PORT=8080 node ../e2e/dang-ky-truoc/e2e-gui-trung.cjs"
const H = __dirname + '/../pwa/';
const { BASE, setupContext, chromium, emu, signIn, FakeAuth } = require(H + 'harness.cjs');
const { seedGlobal, ago } = require(H + 'seed.cjs');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('ĐẠT  ', m); } else { fail++; console.log('KHÔNG', m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const detail = (page) => page.evaluate(() => {
  const b = document.querySelector('#request-form button[type="submit"]');
  return {
    formShown: !document.getElementById('request-form').hidden,
    button: (document.querySelector('#request-form .svc-send-label')?.textContent ?? b.textContent).trim(),
    disabled: b.disabled,
    status: document.getElementById('request-status').textContent.trim(),
    alert: document.getElementById('request-alert').textContent.trim(),
    notice: document.querySelector('#svc-detail-body [data-request-open]')?.textContent.trim() ?? '',
    toggle: [...document.querySelectorAll('#svc-detail-body button')].some((x) => /Gửi yêu cầu tư vấn|Request a consultation/.test(x.textContent)),
  };
});
const mine = async (u, planId) => (await emu.all('requests')).filter((d) => d.uid === u.uid && (!planId || d.planId === planId));

/**
 * Giữ truy vấn DANH SÁCH YÊU CẦU (runQuery trên requests/) lại `ms` mili giây, các yêu cầu khác đi bình thường.
 * Trả về công tắc: đặt `.ms = 0` để thôi giữ (không dùng page.unroute giữa chừng: yêu cầu đang bị giữ sẽ bị xử lý hai lần).
 */
const slowRequestsList = async (page, ms) => {
  const slow = { ms };
  await page.route('**/firestore.googleapis.com/**', async (route) => {
    const req = route.request();
    if (slow.ms && req.url().includes(':runQuery') && (req.postData() || '').includes('"collectionId":"requests"')) await sleep(slow.ms);
    await route.fallback();
  });
  return slow;
};
const openAccount = async (page, target) => {
  await page.goto(BASE + target, { waitUntil: 'load' });
  await page.waitForSelector('#acc-app:not([hidden])');
  await page.waitForFunction(() => !document.getElementById('request-form').hidden, null, { timeout: 8000 });
};

(async () => {
  await emu.clear();
  await seedGlobal();
  const browser = await chromium.launch();
  const fake = new FakeAuth();
  let n = 0;
  const newUser = async () => {
    const u = fake.addUser({ email: `trung-${++n}@example.com`, password: 'pass-12345', displayName: 'Hoa', emailVerified: true });
    await emu.set(`users/${u.uid}`, { displayName: 'Hoa', email: u.email, createdAt: ago(3), updatedAt: ago(1) });
    return u;
  };
  const session = async (u, next = '/tai-khoan/') => {
    const ctx = await setupContext(browser, { fake, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    ctx.setDefaultTimeout(10000);
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 150)));
    await signIn(page, u.email, 'pass-12345', next);
    await page.waitForSelector('#acc-app:not([hidden])');
    return { ctx, page, errs };
  };
  const part = async (name, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, `${name}: kịch bản dừng giữa chừng — ${String(e.message || e).split('\n')[0].slice(0, 160)}`);
    }
  };

  /* ---------- 1. Mạng chậm + đã có đăng ký cũ (id ngẫu nhiên, trước V4.10) ---------- */
  await part('1', async () => {
    const u = await newUser();
    await emu.set('requests/cuAbc123', { uid: u.uid, planId: 'khoa-ai-agent', note: 'đăng ký từ bản V4.9', contact: '', lang: 'vi', status: 'new', createdAt: ago(1) });
    const { ctx, page, errs } = await session(u);
    await slowRequestsList(page, 5000);
    await openAccount(page, '/tai-khoan/?plan=khoa-ai-agent#dich-vu');
    const early = await detail(page);
    ok(early.disabled, `1. danh sách yêu cầu CHƯA tải xong → nút gửi chưa bấm được (nút "${early.button}", disabled=${early.disabled})`);
    // gửi bằng mã ngay lúc này (bỏ qua nút đang khóa), 2 lần liên tiếp
    await page.fill('#r-note', 'bấm thật nhanh sau khi tải lại trang');
    await page.$eval('#request-form', (f) => { f.requestSubmit(); f.requestSubmit(); });
    await page.waitForTimeout(8000);
    const docs = await mine(u, 'khoa-ai-agent');
    ok(docs.length === 1 && docs[0].id === 'cuAbc123', `1. gửi trước khi danh sách tải xong KHÔNG tạo bản trùng (còn ${docs.length} yêu cầu: ${docs.map((d) => d.id).join(', ')})`);
    const late = await detail(page);
    ok(late.button === 'Đã đăng ký trước' && late.disabled, `1. tải xong: nút "${late.button}" và bị khóa`);
    ok(late.status.includes('đã đăng ký trước khóa này rồi') && !late.alert, `1. báo rõ lý do, không báo lỗi quyền ("${late.status}")`);
    ok(!errs.length, `1. không lỗi JS ${errs.join(' | ')}`);
    await ctx.close();
  });

  /* ---------- 2. Mạng chậm + chưa đăng ký: gửi dồn 3 lần ---------- */
  await part('2', async () => {
    const u = await newUser();
    const { ctx, page, errs } = await session(u);
    const slow = await slowRequestsList(page, 5000);
    await openAccount(page, '/tai-khoan/?plan=khoa-me-bim-tiktok#dich-vu');
    await page.$eval('#request-form', (f) => { f.requestSubmit(); f.requestSubmit(); f.requestSubmit(); });
    await page.waitForTimeout(8500);
    const docs = await mine(u);
    ok(docs.length === 1 && docs[0].planId === 'khoa-me-bim-tiktok' && docs[0].status === 'new', `2. gửi dồn 3 lần trước khi danh sách tải xong → đúng 1 yêu cầu (${docs.length})`);
    ok(docs[0]?.id === `${u.uid}_khoa-me-bim-tiktok`, `2. id tài liệu = <uid>_<planId> (${docs[0]?.id === `${u.uid}_khoa-me-bim-tiktok` ? 'đúng' : docs[0]?.id})`);
    const d = await detail(page);
    ok(d.button === 'Đã đăng ký trước' && d.disabled && d.status.includes('Đã ghi nhận đăng ký trước'), `2. nút "${d.button}" bị khóa, câu xác nhận "${d.status}"`);
    // tải lại trang, gửi lại bằng mã → vẫn 1
    slow.ms = 0;
    await openAccount(page, '/tai-khoan/?plan=khoa-me-bim-tiktok#dich-vu');
    await page.waitForTimeout(1500);
    await page.$eval('#request-form', (f) => f.requestSubmit());
    await page.waitForTimeout(1500);
    ok((await mine(u)).length === 1, '2. tải lại trang rồi gửi lại → vẫn 1 yêu cầu');
    // hủy đăng ký trước ở danh sách → nút mở lại → đăng ký lại: vẫn đúng 1 tài liệu, trạng thái new
    const rid = `${u.uid}_khoa-me-bim-tiktok`;
    await page.locator(`#req-list li[data-id="${rid}"] button:has-text("Hủy yêu cầu")`).click();
    await page.locator(`#req-list li[data-id="${rid}"] button`).first().click(); // "Có, hủy"
    await page.waitForTimeout(1500);
    const dc = await detail(page);
    ok((await emu.obj(`requests/${rid}`)).status === 'cancelled' && dc.button === 'Đăng ký trước' && !dc.disabled, `2. hủy đăng ký trước → nút "${dc.button}" bấm lại được`);
    await page.click('#request-form button[type="submit"]');
    await page.waitForTimeout(2200);
    const re = await mine(u);
    const dr = await detail(page);
    ok(re.length === 1 && re[0].status === 'new' && dr.button === 'Đã đăng ký trước' && dr.disabled && !dr.alert, `2. đăng ký lại sau khi hủy → vẫn 1 tài liệu (status ${re[0]?.status}), nút khóa lại, không báo lỗi`);
    ok(!errs.length, `2. không lỗi JS ${errs.join(' | ')}`);
    await ctx.close();
  });

  /* ---------- 3. Gói tư vấn thường (website) ---------- */
  await part('3', async () => {
    const u = await newUser();
    const { ctx, page, errs } = await session(u);
    await openAccount(page, '/tai-khoan/?plan=web#dich-vu');
    await page.waitForTimeout(1200);
    const d0 = await detail(page);
    ok(d0.button === 'Gửi yêu cầu' && !d0.disabled && !d0.notice, `3. chưa có yêu cầu: nút "${d0.button}" bấm được`);
    await page.fill('#r-note', 'Cần làm website bán hàng');
    await page.click('#request-form button[type="submit"]');
    await page.waitForTimeout(2200);
    let docs = await mine(u, 'web');
    ok(docs.length === 1 && docs[0].id === `${u.uid}_web` && docs[0].note === 'Cần làm website bán hàng', `3. gửi lần đầu → 1 yêu cầu id <uid>_web`);
    const d1 = await detail(page);
    ok(d1.button === 'Đã gửi yêu cầu' && d1.disabled, `3. sau khi gửi: nút "${d1.button}" và bị khóa`);
    ok(d1.notice.includes('Bạn đã gửi yêu cầu cho gói này') && d1.status.length > 0, '3. có dòng báo "Bạn đã gửi yêu cầu cho gói này…" và câu xác nhận đã gửi');
    await page.$eval('#request-form', (f) => { f.requestSubmit(); f.requestSubmit(); });
    await page.waitForTimeout(1500);
    ok((await mine(u, 'web')).length === 1, '3. gửi lại bằng mã khi yêu cầu đang mở → vẫn 1 yêu cầu');
    // gói khác vẫn gửi được
    await page.click('#svc-picker [data-card="automation"]');
    await page.waitForTimeout(300);
    const dAuto = await detail(page);
    ok(dAuto.button === 'Gửi yêu cầu' && !dAuto.disabled, '3. gói KHÁC (tự động hóa) vẫn gửi được');
    await page.fill('#r-note', 'Tự động báo cáo');
    await page.click('#request-form button[type="submit"]');
    await page.waitForTimeout(2000);
    ok((await mine(u)).length === 2, '3. mỗi gói một yêu cầu: tổng 2 yêu cầu cho 2 gói');
    // hủy yêu cầu website trong danh sách → gửi lại được, vẫn là 1 tài liệu
    await page.click('#svc-picker [data-card="web"]');
    await page.locator(`#req-list li[data-id="${u.uid}_web"] button:has-text("Hủy yêu cầu")`).click();
    await page.locator(`#req-list li[data-id="${u.uid}_web"] button`).first().click(); // "Có, hủy"
    await page.waitForTimeout(1500);
    ok((await emu.obj(`requests/${u.uid}_web`)).status === 'cancelled', '3. hủy yêu cầu website → trạng thái cancelled');
    const d2 = await detail(page);
    ok(d2.button === 'Gửi yêu cầu' && !d2.disabled && !d2.notice, `3. sau khi hủy: nút "${d2.button}" bấm lại được`);
    await page.fill('#r-note', 'Gửi lại sau khi hủy');
    await page.click('#request-form button[type="submit"]');
    await page.waitForTimeout(2200);
    docs = await mine(u, 'web');
    ok(docs.length === 1 && docs[0].status === 'new' && docs[0].note === 'Gửi lại sau khi hủy', `3. gửi lại sau khi hủy → vẫn 1 tài liệu, trạng thái ${docs[0]?.status}, ghi chú mới`);
    const d3 = await detail(page);
    ok(!d3.alert && d3.button === 'Đã gửi yêu cầu' && d3.disabled, `3. gửi lại không báo lỗi quyền (${d3.alert || 'không lỗi'})`);
    // quản trị đánh dấu hoàn thành → khách gửi yêu cầu mới cho cùng gói được
    await emu.set(`requests/${u.uid}_web`, { ...(await emu.obj(`requests/${u.uid}_web`)), status: 'done', updatedAt: new Date(), adminNote: 'xong đợt 1' });
    await openAccount(page, '/tai-khoan/?plan=web#dich-vu');
    await page.waitForTimeout(1500);
    const d4 = await detail(page);
    ok(d4.button === 'Gửi yêu cầu' && !d4.disabled, '3. yêu cầu cũ đã Hoàn thành → nút gửi mở lại');
    await page.fill('#r-note', 'Đợt 2');
    await page.click('#request-form button[type="submit"]');
    await page.waitForTimeout(2200);
    const again = await emu.obj(`requests/${u.uid}_web`);
    ok(again.status === 'new' && again.note === 'Đợt 2' && !('adminNote' in again) && (await mine(u, 'web')).length === 1, `3. gửi lại sau Hoàn thành → tài liệu thành yêu cầu mới (status ${again.status}), không mang ghi chú của quản trị`);
    ok(!errs.length, `3. không lỗi JS ${errs.join(' | ')}`);
    await ctx.close();
  });

  /* ---------- 4. Thẻ có thanh toán bằng số dư (workshop): yêu cầu tư vấn ---------- */
  await part('4', async () => {
    const u = await newUser();
    const { ctx, page, errs } = await session(u);
    await page.goto(BASE + '/tai-khoan/?plan=training#dich-vu', { waitUntil: 'load' });
    await page.waitForSelector('#acc-app:not([hidden])');
    await page.waitForSelector('#svc-detail-body .buy-item');
    await page.waitForTimeout(1200);
    const d0 = await detail(page);
    ok(d0.toggle && !d0.formShown, '4. thẻ workshop: có nút "Gửi yêu cầu tư vấn", khung gửi đang ẩn');
    await page.locator('#svc-detail-body button:has-text("Gửi yêu cầu tư vấn")').click();
    await page.fill('#r-note', 'Hỏi lịch workshop');
    await page.click('#request-form button[type="submit"]');
    await page.waitForTimeout(2200);
    ok((await mine(u, 'training')).length === 1, '4. gửi yêu cầu tư vấn workshop → 1 yêu cầu');
    const d1 = await detail(page);
    ok(!d1.toggle && d1.notice.includes('Bạn đã gửi yêu cầu cho gói này'), '4. sau khi gửi: nút mở khung gửi được thay bằng dòng báo đã gửi');
    ok((await page.locator('#svc-detail-body .buy-item button.btn-primary').count()) === 1, '4. nút thanh toán bằng số dư vẫn còn');
    ok(!errs.length, `4. không lỗi JS ${errs.join(' | ')}`);
    await ctx.close();
  });

  /* ---------- 5. Trang tiếng Anh ---------- */
  await part('5', async () => {
    const u = await newUser();
    await emu.set(`requests/${u.uid}_web`, { uid: u.uid, planId: 'web', note: 'x', lang: 'en', status: 'contacted', createdAt: ago(1) });
    await emu.set(`requests/${u.uid}_khoa-ai-agent`, { uid: u.uid, planId: 'khoa-ai-agent', note: '', lang: 'en', status: 'new', createdAt: ago(1) });
    const { ctx, page, errs } = await session(u, '/en/account/');
    await openAccount(page, '/en/account/?plan=web#services');
    await page.waitForTimeout(1500);
    const d = await detail(page);
    ok(d.button === 'Request sent' && d.disabled && d.notice.includes('You already have a request for this plan'), `5. EN gói thường đang "Contacted": nút "${d.button}" bị khóa, có dòng báo tiếng Anh`);
    await page.click('#svc-picker [data-card="khoa-ai-agent"]');
    await page.waitForTimeout(300);
    const p = await detail(page);
    ok(p.button === 'Already pre-registered' && p.disabled, `5. EN khóa học đã đăng ký: nút "${p.button}" bị khóa`);
    await page.$eval('#request-form', (f) => f.requestSubmit());
    await page.waitForTimeout(1500);
    const p2 = await detail(page);
    ok(p2.status.includes('You have already pre-registered') && (await mine(u)).length === 2, `5. EN gửi bằng mã → báo "${p2.status}", không thêm yêu cầu`);
    ok(!errs.length, `5. không lỗi JS ${errs.join(' | ')}`);
    await ctx.close();
  });

  /* ---------- 6. Id bị người khác chiếm trước khi luật V4.10 chạy (NV-G3) ---------- */
  // Luật V4.9 không kiểm id: người biết uid của khách (vd cùng xem một TKQC) tạo được requests/<uid khách>_<gói> mang uid
  // của mình. Danh sách của khách không thấy tài liệu đó; khách bấm "Đăng ký trước" phải vẫn được, không gặp lỗi quyền.
  await part('6', async () => {
    const u = await newUser();
    const rid = `${u.uid}_khoa-ai-agent`;
    await emu.set(`requests/${rid}`, { uid: 'ke-chiem-cho', planId: 'khoa-ai-agent', note: 'chiếm chỗ', lang: 'vi', status: 'new', createdAt: ago(1) });
    const { ctx, page, errs } = await session(u);
    await openAccount(page, '/tai-khoan/?plan=khoa-ai-agent#dich-vu');
    await page.waitForTimeout(1500);
    const d0 = await detail(page);
    ok(d0.button === 'Đăng ký trước' && !d0.disabled, `6. id đã bị người khác chiếm (khách không thấy): nút "${d0.button}" bấm được`);
    await page.click('#request-form button[type="submit"]');
    await page.waitForTimeout(2200);
    const got = await emu.obj(`requests/${rid}`);
    const d1 = await detail(page);
    ok(got && got.uid === u.uid && got.status === 'new' && got.note !== 'chiếm chỗ', `6. gửi → tài liệu ${rid} thành của khách (uid ${got?.uid === u.uid ? 'đúng' : got?.uid}, status ${got?.status})`);
    ok(!d1.alert && d1.button === 'Đã đăng ký trước' && d1.disabled && d1.status.includes('Đã ghi nhận đăng ký trước'), `6. không báo lỗi quyền (${d1.alert || 'không lỗi'}), nút "${d1.button}" khóa`);
    ok((await mine(u)).length === 1, '6. khách có đúng 1 yêu cầu');
    ok(!errs.length, `6. không lỗi JS ${errs.join(' | ')}`);
    await ctx.close();
  });

  await browser.close();
  console.log(`\nKết quả: ${pass} đạt, ${fail} không đạt`);
  process.exitCode = fail ? 1 : 0;
})();
