// V4.10 (N10 của kiểm tra độc lập V4.9): đối soát đơn hàng theo MÃ SẢN PHẨM, không theo tên đơn hay số tiền.
// Tình huống gốc: khách trả đơn workshop 990.000đ (hoặc nạp ngân sách quảng cáo) nhưng ghi tên đơn "Mẹ bỉm… — Học phí"
// rồi nhắn xin mở khóa 2.999.999đ; trang quản trị cũ lấy đúng chữ khách ghi làm tiêu đề đơn.
//
// Kiểm trên trình duyệt thật (Chromium) + Firestore emulator (luật thật của kho), tài khoản giả:
//   A. /quan-tri/#don-hang: tiêu đề đơn = tên chính thức tra theo mã; đơn mạo tên có cảnh báo + hiện mã sản phẩm.
//   B. Trang chi tiết khách → tab Đơn hàng: như A.
//   C. Cấp quyền học tay: khách không có đơn loại khóa học đúng mã → hộp cảnh báo liệt kê đơn khác (kèm chữ KHÔNG khớp).
//   D. Khách mua bằng số dư: tên lưu vào đơn lấy từ products/ trong Firestore (kể cả khi bảng giá Firestore chưa đồng bộ tên).
// Chạy trong emulators:exec (từ thư mục firebase/), cần bản build đang được phục vụ:
//   npx firebase --config ../firebase.json emulators:exec --only firestore --project demo-ads-nolimit \
//     "WEB_PORT=4330 EMU_PORT=8080 node ../e2e/doi-soat-don/e2e-doi-soat-don.cjs"
const H = __dirname + '/../pwa/';
const { BASE, setupContext, chromium, emu, signIn, FakeAuth } = require(H + 'harness.cjs');
const { seedGlobal, ago } = require(H + 'seed.cjs');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('ĐẠT  ', m); } else { fail++; console.log('KHÔNG', m); } };

const KHOA_1 = 'Làm chủ AI Agent trong 14 ngày';
const KHOA_2 = 'Mẹ bỉm xây kênh TikTok cùng AI';
const WORKSHOP = 'Đào tạo AI cho chủ shop — Học phí';
const MAO_TEN = `${KHOA_2} — Học phí`;

const order = (u, extra) => ({
  uid: u.uid, email: u.email, type: 'service', productId: 'training-workshop', name: WORKSHOP, qty: 1, unitPrice: 990000, total: 990000,
  status: 'paid', lang: 'vi', createdAt: ago(1), updatedAt: ago(1), ...extra,
});

/** Đọc một thẻ đơn ở trang quản trị. */
const card = (page, id) =>
  page.evaluate((oid) => {
    const el = document.querySelector(`article.adm-item[data-order="${oid}"]`);
    if (!el) return null;
    const warn = el.querySelector('[data-order-warn]');
    return {
      title: el.querySelector('.adm-title')?.textContent.trim() ?? '',
      amount: el.querySelector('.adm-amount')?.textContent.trim() ?? '',
      warn: warn ? warn.textContent.trim() : '',
      product: el.querySelector('[data-order-product]')?.textContent.trim() ?? '',
      text: el.innerText,
    };
  }, id);

const checkCards = async (page, where, ids) => {
  const a = await card(page, ids.maoTen);
  ok(a && a.title === WORKSHOP, `${where}: đơn workshop mạo tên khóa 2 → tiêu đề "${a?.title}" (tên chính thức theo mã, không phải chữ khách ghi)`);
  ok(a && !a.title.includes('Mẹ bỉm'), `${where}: tiêu đề đơn mạo tên KHÔNG chứa "Mẹ bỉm"`);
  ok(a && a.warn.includes('KHÔNG khớp') && a.warn.includes(MAO_TEN), `${where}: có cảnh báo lệch tên, nêu đúng chữ khách ghi`);
  ok(a && a.product === 'training-workshop' && a.amount.replace(/\s/g, '') === '990.000đ', `${where}: hiện mã sản phẩm ${a?.product} và ${a?.amount}`);
  const b = await card(page, ids.dung);
  ok(b && b.title === WORKSHOP && !b.warn, `${where}: đơn workshop ghi đúng tên → không cảnh báo`);
  const c = await card(page, ids.qc);
  ok(c && c.title === 'Nạp ngân sách quảng cáo' && c.warn.includes('KHÔNG khớp') && c.product === 'ad-budget', `${where}: nạp ngân sách 3.000.000đ mạo tên khóa 2 → tiêu đề "${c?.title}", có cảnh báo`);
  const d = await card(page, ids.khoa);
  ok(d && d.title === KHOA_1 && !d.warn && d.product === 'khoa-ai-agent' && d.text.includes('Khóa học'), `${where}: đơn khóa học thật → tên tra trong courses/ ("${d?.title}"), loại Khóa học, không cảnh báo`);
  const e = await card(page, ids.la);
  ok(e && e.title.includes('không có trong bảng giá') && e.title.includes('khong-co') && e.warn.includes('KHÔNG khớp'), `${where}: mã sản phẩm lạ → không nhận là sản phẩm nào ("${e?.title}")`);
};

(async () => {
  await emu.clear();
  await seedGlobal();
  // Giai đoạn mở bán (giả lập): 2 khóa học đã "Đăng" trong courses/ đúng giá
  await emu.set('courses/khoa-ai-agent', { title: KHOA_1, price: 899000, published: true, sort: 5, outline: [], updatedAt: ago(1) });
  await emu.set('courses/khoa-me-bim-tiktok', { title: KHOA_2, titleEn: 'Moms Building a TikTok Channel with AI', price: 2999999, published: true, sort: 6, outline: [], updatedAt: ago(1) });

  const browser = await chromium.launch();
  const fake = new FakeAuth();
  const mk = async (email, name) => {
    const u = fake.addUser({ email, password: 'pass-12345', displayName: name, emailVerified: true });
    await emu.set(`users/${u.uid}`, { displayName: name, email, createdAt: ago(20), updatedAt: ago(1) });
    return u;
  };
  const owner = fake.addUser({ email: 'owner@example.com', password: 'owner-pass-1234', displayName: 'Chủ ADS', emailVerified: true });
  await emu.set(`admins/${owner.uid}`, { name: 'Chủ' });
  const k1 = await mk('mao-ten@example.com', 'Khách Mạo Tên');
  const k2 = await mk('mua-that@example.com', 'Khách Mua Thật');
  const k3 = await mk('tu-mua@example.com', 'Khách Tự Mua');

  // Đơn có từ TRƯỚC khi luật V4.10 chặn tên (gieo bằng quyền chủ, bỏ qua luật)
  const ids = { maoTen: 'o-mao-ten', dung: 'o-dung', qc: 'o-qc', khoa: 'o-khoa', la: 'o-la' };
  await emu.set('orders/o-mao-ten', order(k1, { name: MAO_TEN }));
  await emu.set('orders/o-dung', order(k1, {}));
  await emu.set('orders/o-qc', order(k1, { type: 'ad_budget', productId: 'ad-budget', name: MAO_TEN, unitPrice: 3000000, total: 3000000, adAccountId: 'act_123456789' }));
  await emu.set('orders/o-khoa', order(k1, { type: 'course', productId: 'khoa-ai-agent', name: KHOA_1, unitPrice: 899000, total: 899000 }));
  await emu.set('orders/o-la', order(k1, { productId: 'khong-co', name: MAO_TEN }));
  // Khách 2 mua khóa 2 thật (đơn loại course đúng mã); quyền học đã bị thu hồi nhầm → cần cấp lại
  await emu.set('orders/o-k2', order(k2, { type: 'course', productId: 'khoa-me-bim-tiktok', name: KHOA_2, unitPrice: 2999999, total: 2999999 }));
  await emu.set(`wallets/${k3.uid}`, { uid: k3.uid, balance: 3000000, updatedAt: ago(1), lastTx: 'seed-k3' });
  await emu.set('transactions/seed-k3', { uid: k3.uid, type: 'adjust', amount: 3000000, balanceAfter: 3000000, note: 'seed', createdAt: ago(1), by: owner.uid });

  /* ===================== A, B, C: trang quản trị ===================== */
  // Mỗi phần bọc try/catch: thiếu một phần tử (vd bản web cũ không có hộp cảnh báo) thì ghi KHÔNG rồi chạy tiếp, không treo.
  try {
    const ctx = await setupContext(browser, { fake, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    ctx.setDefaultTimeout(8000);
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 150)));
    await signIn(page, owner.email, 'owner-pass-1234', '/tai-khoan/');
    await page.goto(BASE + '/quan-tri/#don-hang');
    await page.waitForSelector('#adm-app:not([hidden])');
    await page.waitForSelector('article.adm-item[data-order]');
    await checkCards(page, 'A. Đơn hàng', ids);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: require('path').join(process.env.SHOTS_DIR, 'n10-quan-tri-don-hang-1440.png'), fullPage: false });

    // Hộp hoàn tiền cũng ghi tên theo mã
    await page.locator(`article.adm-item[data-order="${ids.maoTen}"] button:has-text("Hoàn tiền")`).click();
    const dlg = page.locator('dialog.confirm-dialog');
    await dlg.waitFor();
    const refundText = await dlg.innerText();
    ok(refundText.includes(WORKSHOP) && !refundText.includes('Mẹ bỉm'), 'A. hộp Hoàn tiền ghi tên chính thức của sản phẩm, không ghi chữ khách đặt');
    await dlg.locator('button.btn-ghost').click();

    await page.goto(BASE + `/quan-tri/#khach-hang/${k1.uid}/don-hang`);
    await page.waitForSelector(`article.adm-item[data-order="${ids.maoTen}"]`);
    await checkCards(page, 'B. Chi tiết khách', ids);

    // C. Cấp quyền học tay cho khóa 2
    await page.goto(BASE + '/quan-tri/#noi-dung');
    await page.waitForSelector('article.adm-item[data-course="khoa-me-bim-tiktok"]');
    await page.locator('article.adm-item[data-course="khoa-me-bim-tiktok"] button').click();
    const grant = async (email) => {
      const form = page.locator('.adm-editor form.admin-form', { has: page.locator('input[name=email]') });
      await form.locator('input[name=email]').fill(email);
      await form.locator('button[type=submit]').click();
    };
    await page.waitForSelector('.adm-editor input[name=email]');
    await grant(k1.email);
    await dlg.waitFor();
    const t1 = await dlg.innerText();
    ok(t1.includes('CHƯA có đơn nào của khóa học này') && t1.includes('khoa-me-bim-tiktok'), 'C. khách chỉ có đơn mạo tên → hộp cảnh báo "CHƯA có đơn nào của khóa học này" (đối soát theo mã khoa-me-bim-tiktok)');
    ok(t1.includes(WORKSHOP) && t1.includes('training-workshop') && t1.includes('KHÔNG khớp') && t1.includes(MAO_TEN), 'C. hộp liệt kê đơn workshop theo tên chính thức + mã, ghi rõ chữ khách đặt KHÔNG khớp');
    ok(t1.includes('Nạp ngân sách quảng cáo') && t1.includes('(5)') && t1.includes('và 1 đơn khác'), 'C. hộp đếm đủ 5 đơn đã trả khác, đơn lệch tên (kể cả nạp ngân sách 3.000.000đ) đứng đầu, phần còn lại ghi "… và 1 đơn khác"');
    if (process.env.SHOTS_DIR) await page.screenshot({ path: require('path').join(process.env.SHOTS_DIR, 'n10-quan-tri-cap-quyen-1440.png'), fullPage: false });
    await dlg.locator('button.btn-ghost').click();
    await page.waitForTimeout(800);
    ok((await emu.obj(`courseAccess/${k1.uid}_khoa-me-bim-tiktok`)) === null, 'C. bấm Quay lại → KHÔNG tạo quyền học');
    await grant(k1.email);
    await dlg.waitFor();
    await dlg.locator('button[type=submit]').click();
    await page.waitForTimeout(1500);
    const a1 = await emu.obj(`courseAccess/${k1.uid}_khoa-me-bim-tiktok`);
    ok(a1 && a1.source === 'admin' && a1.by === owner.uid, 'C. bấm "Vẫn cấp quyền học" → quyền học nguồn admin (chủ chủ động cấp)');
    // Khách 2 có đơn loại khóa học đúng mã → cấp thẳng, không hỏi
    await page.waitForSelector('.adm-editor input[name=email]');
    await grant(k2.email);
    await page.waitForTimeout(1800);
    ok((await page.locator('dialog.confirm-dialog').count()) === 0, 'C. khách có đơn đã trả đúng mã khóa 2 → không hiện hộp cảnh báo');
    const a2 = await emu.obj(`courseAccess/${k2.uid}_khoa-me-bim-tiktok`);
    ok(a2 && a2.source === 'admin', 'C. khách mua thật được cấp lại quyền học');
    ok(!errs.length, `quản trị: không lỗi JS ${errs.join(' | ')}`);
    await ctx.close();
  } catch (e) {
    ok(false, `quản trị: kịch bản dừng giữa chừng — ${String(e.message || e).split('\n')[0].slice(0, 160)}`);
  }

  /* ===================== D: khách mua bằng số dư ===================== */
  try {
    const ctx = await setupContext(browser, { fake, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    ctx.setDefaultTimeout(8000);
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 150)));
    const buy = async () => {
      await page.goto(BASE + '/tai-khoan/?plan=training#dich-vu', { waitUntil: 'load' });
      await page.waitForSelector('#acc-app:not([hidden])');
      await page.waitForSelector('#svc-detail-body .buy-item button.btn-primary:not([disabled])');
      await page.locator('#svc-detail-body .buy-item button.btn-primary').click();
      const d = page.locator('dialog.confirm-dialog');
      await d.waitFor();
      await d.locator('button[type=submit]').click();
      await page.waitForTimeout(2500);
    };
    await signIn(page, k3.email, 'pass-12345', '/tai-khoan/');
    await buy();
    let mine = (await emu.all('orders')).filter((o) => o.uid === k3.uid);
    ok(mine.length === 1 && mine[0].name === WORKSHOP && mine[0].productId === 'training-workshop' && mine[0].total === 990000, `D. mua workshop bằng số dư → đơn "${mine[0]?.name}" (mã ${mine[0]?.productId}, ${mine[0]?.total}đ) qua được luật mới`);
    // Bảng giá trong Firestore CHƯA đồng bộ tên với bản web (vd tên gói đã đổi trong mã): đơn vẫn tạo được, tên theo Firestore
    const TEN_FS = 'Workshop AI cho chủ shop (tên đang có trong Firestore) — Học phí';
    const p = await emu.obj('products/training-workshop');
    await emu.set('products/training-workshop', { ...p, name: { vi: TEN_FS, en: 'AI workshop (name in Firestore) — Fee' } });
    await buy();
    mine = (await emu.all('orders')).filter((o) => o.uid === k3.uid);
    ok(mine.length === 2 && mine.some((o) => o.name === TEN_FS), `D. bảng giá Firestore lệch tên với bản web → vẫn mua được, tên đơn lấy từ Firestore (${mine.map((o) => o.name).join(' | ')})`);
    const w = await emu.obj(`wallets/${k3.uid}`);
    ok(w.balance === 3000000 - 2 * 990000, `D. ví trừ đúng 2 × 990.000đ (còn ${w.balance})`);
    ok(!errs.length, `khách: không lỗi JS ${errs.join(' | ')}`);
    await ctx.close();
  } catch (e) {
    ok(false, `khách: kịch bản dừng giữa chừng — ${String(e.message || e).split('\n')[0].slice(0, 160)}`);
  }

  await browser.close();
  console.log(`\nKết quả: ${pass} đạt, ${fail} không đạt`);
  process.exitCode = fail ? 1 : 0;
})();
