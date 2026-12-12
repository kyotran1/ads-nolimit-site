// E2E "Phần mềm xây kênh lên web" (12/12/2026): mục tài khoản Phần mềm xây kênh (mở + khóa), Key & máy hiện sản phẩm,
// quản trị cấp key có ô Sản phẩm, trang giới thiệu + thẻ trên /phan-mem/, sitemap; tấn công đọc/ghi channelBoards từ trình duyệt.
// Đăng nhập giả + Firestore emulator chạy luật thật (e2e/pwa/harness.cjs); trạm (Apps Script) giả bằng cách ghi thẳng vào emulator.
//
// Biến môi trường: WEB_PORT, EMU_PORT, W (độ rộng), THEME=toi|sang, SHOTS_DIR, CONTRAST=1,
//   LUAT=moi|cu  (luật đang nạp vào emulator — chay.sh lo), WEB=moi|cu (bản web đang phục vụ).
// Tổ hợp: moi/moi = đầy đủ; LUAT=cu + WEB=moi = web mới với luật cũ; LUAT=moi + WEB=cu = web cũ với luật mới.
const H = '../pwa/';
const { SHOTS, setupContext, chromium, emu, signIn, watchConsole, FakeAuth, BASE } = require(H + 'harness.cjs');
const { seedGlobal, seedCustomer } = require(H + 'seed.cjs');
const { auditPage } = require('../sang-toi/tuong-phan.cjs');
const path = require('path');

const W = Number(process.env.W || 390);
const THEME = process.env.THEME || 'toi';
const CONTRAST = process.env.CONTRAST === '1';
const LUAT = process.env.LUAT || 'moi';
const WEB = process.env.WEB || 'moi';
const NO_ANIM = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';
const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : detail);
};
const MIN = 60e3;
/** N6: dò giá, ngày / thời hạn, "100%" trong chữ trang công khai (không phân biệt hoa thường, đủ dấu tiếng Việt). */
const PRICE_DATE = [
  /100\s*%/,
  /\d[\d.,]*\s*(?:đ|₫|vnđ|vnd|usd|triệu|nghìn|ngàn|tr|k)(?![\p{L}\d])/iu,
  /\$/,
  /(?<![\p{L}])(?:USD|VNĐ|VND)(?![\p{L}])/iu,
  /tháng\s*\d{1,2}(?:\s*[\/-]\s*\d{2,4})?/iu,
  /quý\s*(?:[1-4]|I{1,3}|IV)(?![\p{L}])/iu,
  /(?<![\p{L}\d])Q[1-4](?![\p{L}\d])/u,
  /(?<!\d)(?:19|20)\d{2}(?!\d)/,
  /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/,
  /\b(?:Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+\d/,
  /cuối năm|đầu năm|năm nay|năm sau|tuần sau|tháng sau|trước Tết|sau Tết|next (?:week|month|year)|this year|end of (?:the )?year/iu,
];
const lightInit = THEME === 'sang' ? "try{ localStorage.setItem('adsnl-theme','light'); }catch(e){}" : '';

const K1 = 'AINO-XK7P-2MQA-4RTW'; // Lan — Xây kênh, có bảng
const K2 = 'AINO-XK9B-3NHC-5SUV'; // Lan — Xây kênh, chưa báo về (chưa có bảng)
const K3 = 'AINO-XKRV-6PQD-7TWX'; // Lan — Xây kênh ĐÃ THU HỒI, có bảng cũ (không được hiện)
const KH = 'AINO-XKHH-8RSE-9UYZ'; // Hoa — Xây kênh, có bảng (Lan không được thấy)
const KAIO = 'AINO-K7QP-2XRT-9MZA'; // Lan — AI Office cũ (seedCustomer), không có product
const KT = 'AINO-AQ2T-3UAN-4AIO'; // Tuấn — CHỈ có key AI Office (đang dùng)
const KM = 'AINO-XKMM-5AIR-6RVK'; // Mai — CHỈ có key Xây kênh ĐÃ THU HỒI (có bảng cũ)

/** Giờ đăng: giờ Việt Nam cố định để so chữ hiện ra (máy chạy thử đặt múi giờ New York). */
const VN = (d, hm) => `2026-12-${d}T${hm}:00+07:00`;
const posts = [
  { id: 'p6', channel: 'adsnolimit', title: 'Mẹo tối ưu ngân sách quảng cáo cuối năm', kind: 'anh', images: 1, scheduledAt: VN(14, '20:00'), status: 'cho-duyet', postedAt: '', url: '', note: '' },
  { id: 'p1', channel: 'adsnolimit', title: 'ADS-Nolimit: 5 lỗi khiến tài khoản quảng cáo bị khóa', kind: 'anh', images: 1, scheduledAt: VN(12, '09:00'), status: 'da-dang', postedAt: VN(12, '09:00'), url: 'https://www.facebook.com/adsnolimit.agency2610/posts/123', note: '' },
  { id: 'p2', channel: 'adsnolimit', title: 'AI Agent trả lời tin nhắn lúc 2 giờ sáng', kind: 'album', images: 4, scheduledAt: VN(12, '20:00'), status: 'loi', postedAt: '', url: '', note: 'Meta trả lỗi mạng, sẽ thử lại nhịp sau.' },
  { id: 'p3', channel: 'adsnolimit', title: 'Bảng giá dịch vụ tháng 12', kind: 'anh', images: 1, scheduledAt: VN(13, '09:00'), status: 'tu-choi', postedAt: '', url: '', note: '' },
  { id: 'p4', channel: 'adsnolimit', title: 'Câu chuyện khách hàng: shop mỹ phẩm Thanh Hóa', kind: 'anh', images: 2, scheduledAt: VN(13, '20:00'), status: 'da-duyet', postedAt: '', url: '', note: '' },
  { id: 'p5', channel: 'adsnolimit', title: 'Hỏi đáp: chạy quảng cáo với ngân sách nhỏ', kind: 'chu', images: 0, scheduledAt: VN(14, '09:00'), status: 'da-gui-duyet', postedAt: '', url: '', note: '' },
];
const board = (kid, uid, extra = {}) => ({
  uid,
  key: kid,
  product: 'xay-kenh',
  version: '0.6.0',
  mode: 'duyet',
  live: true,
  machineName: 'PC văn phòng ADS',
  channels: [{ id: 'adsnolimit', name: 'ADS-Nolimit', platform: 'facebook' }],
  posts,
  lastBeat: new Date(Date.now() - 5 * MIN).toISOString(),
  updatedAt: new Date(Date.now() - 5 * MIN),
  ...extra,
});
const keyDoc = (kid, uid, email, extra = {}) => ({
  uid, email, key: kid, product: 'xay-kenh', plan: 'Xây kênh', maxMachines: 1,
  machines: [{ id: 'a'.repeat(32), name: 'PC văn phòng ADS', activatedAt: new Date(Date.now() - 86400e3) }],
  status: 'active', createdAt: new Date(Date.now() - 2 * 86400e3), updatedAt: new Date(Date.now() - 86400e3), issuedBy: 'owner-test', ...extra,
});

(async () => {
  console.log(`=== xây kênh: W=${W} ${THEME} LUAT=${LUAT} WEB=${WEB} ===`);
  await emu.clear();
  await seedGlobal();
  const browser = await chromium.launch();
  const fake = new FakeAuth();
  const owner = fake.addUser({ email: 'owner@example.com', password: 'owner-pass-1234', displayName: 'Chủ ADS', emailVerified: true });
  const lan = fake.addUser({ email: 'lan@example.com', password: 'pass-12345', displayName: 'Lan Nguyễn', emailVerified: true });
  const nam = fake.addUser({ email: 'nam@example.com', password: 'pass-12345', displayName: 'Nam Trần', emailVerified: true });
  const hoa = fake.addUser({ email: 'hoa@example.com', password: 'pass-12345', displayName: 'Hoa Lê', emailVerified: true });
  await emu.set(`admins/${owner.uid}`, { name: 'Chủ' });
  await seedCustomer(lan.uid, lan.email); // có key AI Office cũ KAIO (không có product)
  await seedCustomer(nam.uid, nam.email, { rich: false });
  await emu.set(`users/${hoa.uid}`, { displayName: 'Hoa Lê', email: hoa.email, createdAt: new Date(), updatedAt: new Date() });
  await emu.set(`keys/${K1}`, keyDoc(K1, lan.uid, lan.email));
  await emu.set(`keys/${K2}`, keyDoc(K2, lan.uid, lan.email, { machines: [], plan: 'Xây kênh (máy 2)' }));
  await emu.set(`keys/${K3}`, keyDoc(K3, lan.uid, lan.email, { status: 'revoked' }));
  await emu.set(`keys/${KH}`, keyDoc(KH, hoa.uid, hoa.email));
  await emu.set(`channelBoards/${K1}`, board(K1, lan.uid));
  await emu.set(`channelBoards/${K3}`, board(K3, lan.uid, { machineName: 'MÁY KEY THU HỒI' }));
  await emu.set(`channelBoards/${KH}`, board(KH, hoa.uid, { machineName: 'MÁY CỦA HOA' }));
  // N5: 2 tài khoản phải bị khóa mục — chỉ key AI Office (cả có product 'ai-office' lẫn không có) / chỉ key Xây kênh đã thu hồi
  const tuan = fake.addUser({ email: 'tuan@example.com', password: 'pass-12345', displayName: 'Tuấn Phạm', emailVerified: true });
  const mai = fake.addUser({ email: 'mai@example.com', password: 'pass-12345', displayName: 'Mai Đỗ', emailVerified: true });
  await seedCustomer(tuan.uid, tuan.email, { rich: false });
  await seedCustomer(mai.uid, mai.email, { rich: false });
  await emu.set(`keys/${KT}`, keyDoc(KT, tuan.uid, tuan.email, { product: 'ai-office', plan: 'AI Office' }));
  const { product: _bo, ...oldAio } = keyDoc('AINO-AQ2T-7UAN-8AIO', tuan.uid, tuan.email, { plan: 'AI Office cũ' }); // key cũ: không có trường product
  await emu.set('keys/AINO-AQ2T-7UAN-8AIO', oldAio);
  await emu.set(`keys/${KM}`, keyDoc(KM, mai.uid, mai.email, { status: 'revoked' }));
  await emu.set(`channelBoards/${KM}`, board(KM, mai.uid, { machineName: 'MÁY CỦA MAI' }));

  const logs = [];
  const mkCtx = async () => {
    const ctx = await setupContext(browser, { fake, viewport: { width: W, height: W > 600 ? 900 : 844 }, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block', timezoneId: 'America/New_York' });
    await ctx.addInitScript(lightInit);
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
    return ctx;
  };
  const tag = `${W}-${THEME}${LUAT === 'cu' ? '-luat-cu' : ''}${WEB === 'cu' ? '-web-cu' : ''}`;
  // Ảnh chụp riêng một khối: thanh dính (đầu trang, thanh mục, thanh liên hệ, nút trợ lý) để tĩnh / ẩn để khỏi đè giữa ảnh
  const STATIC = '.site-header,.side-nav,.dash-side,.adm-top{position:static!important}.contact-bar,.trl,.toasts{display:none!important}';
  const shot = async (page, name, sel) => {
    await page.addStyleTag({ content: NO_ANIM + STATIC }).catch(() => {});
    await page.waitForTimeout(300);
    const box = page.locator(sel).first();
    await box.screenshot({ path: path.join(SHOTS, `${name}-${tag}.png`) });
  };
  const audit = async (page, name) => {
    if (!CONTRAST) return;
    const loi = await auditPage(page);
    check(`${name}: tương phản chữ đạt — ${loi.length} lỗi`, loi.length === 0, JSON.stringify(loi.slice(0, 4)));
  };
  const noOverflow = async (page, name) => {
    const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    check(`${name}: không tràn ngang (${o.sw} ≤ ${o.iw})`, o.sw <= o.iw);
  };
  const noJsError = (bucket, name) => {
    const bad = bucket.filter((l) => /pageerror|Uncaught/i.test(l));
    check(`${name}: không có lỗi JS`, bad.length === 0, bad.slice(0, 3).join(' | '));
  };
  const rest = (page, method, p, token, body) =>
    page.evaluate(
      async ([m, pth, tk, b]) => {
        const r = await fetch(`https://firestore.googleapis.com/v1/projects/ads-nolimit-web/databases/(default)/documents/${pth}`, {
          method: m,
          headers: { authorization: `Bearer ${tk}`, 'content-type': 'application/json' },
          body: b ? JSON.stringify(b) : undefined,
        });
        return r.status;
      },
      [method, p, token, body],
    );
  /** Ghi lại mọi truy vấn Firestore (runQuery) của trang: thân yêu cầu + mã trả về (đường dẫn không chứa tên bộ sưu tập). */
  const watchQueries = (page) => {
    const q = [];
    page.on('response', (r) => {
      if (/:runQuery/.test(r.url())) q.push({ body: r.request().postData() || '', status: r.status() });
    });
    return q;
  };
  const askedBoards = (q) => q.filter((x) => /"channelBoards"/.test(x.body));
  const openSection = async (page, hash, view, pathName = '/tai-khoan/') => {
    await page.goto(`${BASE}${pathName}${hash}`);
    await page.waitForSelector('#acc-app:not([hidden])');
    await page.waitForSelector(`[data-view="${view}"]:not([hidden])`);
  };

  /* =================== WEB CŨ + LUẬT MỚI: chỉ ca tương thích =================== */
  if (WEB === 'cu') {
    const c = await mkCtx();
    const p = await c.newPage();
    const l = [];
    watchConsole(p, l);
    await signIn(p, lan.email, 'pass-12345', '/tai-khoan/');
    await openSection(p, '#key-may', 'keys');
    await p.waitForSelector('#key-list .key-card');
    const n = await p.locator('#key-list .key-card').count();
    check(`C1. web cũ + luật mới: Key & máy của khách đọc được cả key Xây kênh (có trường product) — ${n} key`, n === 4, String(n));
    await p.goto(`${BASE}/tai-khoan/#tong-quan`);
    await p.waitForSelector('#acc-app:not([hidden])');
    await p.waitForTimeout(1200);
    const alerts = await p.locator('.auth-alert[data-kind="error"]:not(:empty)').count();
    check('C2. web cũ + luật mới: Tổng quan tải không lỗi', alerts === 0, String(alerts));
    noJsError(l, 'C3. web cũ + luật mới (khách)');
    await c.close();

    const ca = await mkCtx();
    const a = await ca.newPage();
    const al = [];
    watchConsole(a, al);
    await signIn(a, owner.email, 'owner-pass-1234', '/quan-tri/');
    await a.goto(`${BASE}/quan-tri/#key-may`);
    await a.waitForSelector(`.adm-item[data-key="${K1}"]`, { timeout: 15000 });
    check('C4. web cũ + luật mới: quản trị đọc được danh sách key (cả key Xây kênh)', (await a.locator('.adm-item[data-key]').count()) >= 5);
    const form = a.locator('form.admin-form').first();
    await form.locator('input[name="email"]').fill(nam.email);
    await form.locator('button[type="submit"]').click();
    await a.waitForSelector('.adm-issued .auth-alert[data-kind="success"]', { timeout: 15000 });
    const issued = (await emu.all('keys')).filter((k) => k.uid === nam.uid);
    check('C5. web cũ + luật mới: quản trị cấp key kiểu cũ (không có product) được, = AI Office', issued.length === 1 && !('product' in issued[0]), JSON.stringify(issued));
    // Thu hồi / mở lại key Xây kênh bằng web cũ (không đụng product)
    const item = a.locator(`.adm-item[data-key="${K2}"]`);
    await item.locator('button', { hasText: 'Thu hồi' }).click();
    await a.locator('dialog[open] button', { hasText: 'Thu hồi' }).click();
    await a.waitForFunction((k) => document.querySelector(`.adm-item[data-key="${k}"] .badge`)?.textContent?.includes('thu hồi') || document.querySelector(`.adm-item[data-key="${k}"]`)?.innerText.includes('Mở lại'), K2, { timeout: 15000 });
    const k2 = await emu.obj(`keys/${K2}`);
    check('C6. web cũ + luật mới: quản trị thu hồi key Xây kênh được, product giữ nguyên', k2.status === 'revoked' && k2.product === 'xay-kenh', JSON.stringify({ s: k2.status, p: k2.product }));
    noJsError(al, 'C7. web cũ + luật mới (quản trị)');
    await ca.close();
    await browser.close();
    const pass = results.filter(Boolean).length;
    console.log(`\nTONG ${tag}: ${pass}/${results.length} đạt`);
    process.exit(pass === results.length ? 0 : 1);
  }

  /* =================== KHÁCH CÓ KEY XÂY KÊNH (Lan) =================== */
  const c1 = await mkCtx();
  const p1 = await c1.newPage();
  watchConsole(p1, logs);
  const q1 = watchQueries(p1);
  await signIn(p1, lan.email, 'pass-12345', '/tai-khoan/');
  await p1.waitForSelector('#acc-app:not([hidden])');
  const navOrder = await p1.locator('.side-nav [data-route]').evaluateAll((as) => as.map((a) => a.dataset.route));
  check('1. menu có "Phần mềm xây kênh" ngay sau "Key & máy"', navOrder.indexOf('channel') === navOrder.indexOf('keys') + 1, JSON.stringify(navOrder));
  await openSection(p1, '#xay-kenh', 'channel');
  await p1.waitForSelector('#ch-boards[aria-busy="false"]', { timeout: 15000 });
  await p1.waitForTimeout(300);
  const lockHidden = await p1.locator('[data-lock="channel"]').evaluate((e) => e.hidden);
  check('2. menu: mục không có biểu tượng khóa (có key Xây kênh đang hoạt động)', lockHidden);
  const cards = await p1.locator('.ch-board').evaluateAll((els) => els.map((e) => [e.dataset.key, e.dataset.board]));
  const view = p1.locator('[data-view="channel"]');
  const vtext = await view.innerText();
  const noteKind = await p1.locator('#ch-note').evaluate((e) => [e.dataset.kind || '', e.textContent.trim()]);

  if (LUAT === 'cu') {
    // ---------- WEB MỚI + LUẬT CŨ: đọc channelBoards bị từ chối → hướng dẫn kích hoạt, không vỡ trang, không báo lỗi đỏ ----------
    check('L1. luật cũ: mục vẫn mở, đủ 2 key Xây kênh đang hoạt động, cả hai hiện hướng dẫn kích hoạt', JSON.stringify([...cards].sort()) === JSON.stringify([[K1, 'no'], [K2, 'no']].sort()), JSON.stringify(cards));
    check('L2. luật cũ: hướng dẫn 3 bước có tên tệp "3 - KICH HOAT KEY.bat" và nút chép key', (await view.locator('.ch-guide').count()) === 2 && vtext.includes('3 - KICH HOAT KEY.bat') && (await view.locator('.ch-copy .copy-btn').count()) === 2);
    check('L3. luật cũ: không có khung lỗi đỏ (#ch-note trống, không .auth-alert[data-kind=error] nào có chữ)', noteKind[1] === '' && (await p1.locator('.auth-alert[data-kind="error"]:not(:empty)').count()) === 0, JSON.stringify(noteKind));
    check('L4. luật cũ: Firestore thật sự từ chối truy vấn channelBoards (403) — trang vẫn đứng', askedBoards(q1).length > 0 && askedBoards(q1).every((x) => x.status === 403), JSON.stringify(askedBoards(q1).map((x) => x.status)));
    await noOverflow(p1, 'L5. luật cũ');
    await shot(p1, 'xay-kenh-luat-cu', '[data-view="channel"]');
    await p1.locator(`.ch-board[data-key="${K1}"] .ch-copy .copy-btn`).click();
    const clip = await p1.evaluate(() => navigator.clipboard.readText());
    check('L6. luật cũ: nút chép trong hướng dẫn chép đúng key đầy đủ của thẻ đó', clip === K1, clip);
    await openSection(p1, '#key-may', 'keys');
    await p1.waitForSelector('#key-list .key-card');
    check('L7. luật cũ: Key & máy vẫn chạy (3 key: 2 Xây kênh đang dùng + 1 thu hồi + AI Office)', (await p1.locator('#key-list .key-card').count()) === 4);
    noJsError(logs, 'L8. luật cũ (khách)');
    // Quản trị (web mới) khi luật còn cũ: cấp key AI Office vẫn được; cấp key Xây kênh bị luật cũ chặn (vì vậy luật phải lên trước)
    const ca = await mkCtx();
    const a = await ca.newPage();
    const al = [];
    watchConsole(a, al);
    await signIn(a, owner.email, 'owner-pass-1234', '/quan-tri/');
    await a.goto(`${BASE}/quan-tri/#key-may`);
    const form = a.locator('form.admin-form').first();
    await form.locator('input[name="email"]').waitFor();
    await form.locator('input[name="email"]').fill(nam.email);
    await form.locator('button[type="submit"]').click();
    await a.waitForSelector('.adm-issued .auth-alert[data-kind="success"]', { timeout: 15000 });
    const k = (await emu.all('keys')).filter((x) => x.uid === nam.uid);
    check('L9. luật cũ + web mới: quản trị cấp key AI Office được (không ghi trường product)', k.length === 1 && !('product' in k[0]), JSON.stringify(k));
    await form.locator('select[name="product"]').selectOption('xay-kenh');
    await form.locator('button[type="submit"]').click();
    await a.waitForFunction(() => (document.querySelector('form.admin-form .auth-alert[role="alert"]')?.textContent || '').length > 0, null, { timeout: 15000 });
    const msg = await form.locator('.auth-alert[role="alert"]').innerText();
    const k2 = (await emu.all('keys')).filter((x) => x.uid === nam.uid);
    check('L10. luật cũ + web mới: cấp key Xây kênh bị luật cũ chặn, báo rõ, không ghi gì', k2.length === 1 && /luật bảo mật/.test(msg), msg);
    noJsError(al, 'L11. luật cũ (quản trị)');
    await ca.close();
    await c1.close();
    await browser.close();
    const pass = results.filter(Boolean).length;
    console.log(`\nTONG ${tag}: ${pass}/${results.length} đạt`);
    process.exit(pass === results.length ? 0 : 1);
  }

  // ---------- LUẬT MỚI ----------
  check('3. hai bảng theo đúng 2 key Xây kênh đang hoạt động: K1 có bảng, K2 hướng dẫn; key thu hồi K3 và bảng của Hoa không hiện', JSON.stringify([...cards].sort()) === JSON.stringify([[K1, 'yes'], [K2, 'no']].sort()), JSON.stringify(cards));
  check('4. không lộ dữ liệu bảng của key thu hồi / của người khác', !vtext.includes('MÁY KEY THU HỒI') && !vtext.includes('MÁY CỦA HOA'));
  const b1 = p1.locator(`.ch-board[data-key="${K1}"]`);
  const facts = await b1.locator('.ch-facts').innerText();
  check('5. thẻ trạng thái: bản 0.6.0, chế độ "Duyệt từng bài", đăng thật "Bật", tên máy, "Báo về lần cuối"', /0\.6\.0/.test(facts) && /Duyệt từng bài/.test(facts) && /Đăng thật\s*Bật/.test(facts) && /PC văn phòng ADS/.test(facts) && /Báo về lần cuối/.test(facts), facts);
  check('6. báo về 5 phút trước → KHÔNG có cảnh báo', (await b1.locator('.ch-warn').count()) === 0);
  check('7. danh sách kênh: "ADS-Nolimit · Trang Facebook"', /ADS-Nolimit/.test(await b1.locator('.ch-channels').innerText()) && /Trang Facebook/.test(await b1.locator('.ch-channels').innerText()));
  const rows = await b1.locator('.ch-post').evaluateAll((els) =>
    els.map((e) => ({ t: e.querySelector('.ch-post-time').textContent, s: e.dataset.status, l: e.querySelector('.badge').textContent, a: e.querySelector('a') ? [e.querySelector('a').href, e.querySelector('a').target, e.querySelector('a').rel] : null })),
  );
  check('8. 6 bài xếp theo giờ đăng tăng dần, giờ Việt Nam (máy thử ở New York)', JSON.stringify(rows.map((r) => r.t)) === JSON.stringify(['09:00 12/12/2026', '20:00 12/12/2026', '09:00 13/12/2026', '20:00 13/12/2026', '09:00 14/12/2026', '20:00 14/12/2026']), JSON.stringify(rows.map((r) => r.t)));
  const want = { 'da-dang': 'Đã đăng', loi: 'Lỗi', 'tu-choi': 'Đã bỏ', 'da-duyet': 'Đã duyệt, chờ giờ đăng', 'da-gui-duyet': 'Đang chờ bạn duyệt', 'cho-duyet': 'Chờ gửi duyệt' };
  check('9. nhãn trạng thái đúng hợp đồng cho 6 trạng thái', rows.every((r) => want[r.s] === r.l), JSON.stringify(rows.map((r) => [r.s, r.l])));
  const linked = rows.filter((r) => r.a);
  check('10. chỉ bài đã đăng có đường dẫn: https, mở tab mới, rel noopener noreferrer', linked.length === 1 && linked[0].a[0] === 'https://www.facebook.com/adsnolimit.agency2610/posts/123' && linked[0].a[1] === '_blank' && /noopener/.test(linked[0].a[2]) && /noreferrer/.test(linked[0].a[2]), JSON.stringify(linked));
  check('11. bài lỗi hiện ghi chú; bài có loại + số hình ("Nhiều ảnh · 4 hình")', /Meta trả lỗi mạng/.test(await b1.innerText()) && /Nhiều ảnh · 4 hình/.test(await b1.innerText()));
  const g = p1.locator(`.ch-board[data-key="${K2}"]`);
  check('12. key chưa báo về: hướng dẫn 3 bước (cài, chép key, bấm đúp "3 - KICH HOAT KEY.bat")', (await g.locator('.step3').count()) === 3 && /3 - KICH HOAT KEY\.bat/.test(await g.innerText()));
  await g.locator('.copy-btn').click();
  check('13. nút chép trong hướng dẫn chép đúng key K2 (màn hình chỉ hiện key che)', (await p1.evaluate(() => navigator.clipboard.readText())) === K2 && !(await g.innerText()).includes(K2));
  check('14. không có khung lỗi trong mục', (await p1.locator('#ch-note').innerText()).trim() === '');
  await noOverflow(p1, '15. mục Phần mềm xây kênh (mở)');
  await shot(p1, 'xay-kenh-mo', '[data-view="channel"]');
  await audit(p1, '16. mục Phần mềm xây kênh');

  // Quá 30 phút chưa báo về → cảnh báo
  await emu.set(`channelBoards/${K1}`, board(K1, lan.uid, { updatedAt: new Date(Date.now() - 125 * MIN), lastBeat: new Date(Date.now() - 125 * MIN).toISOString() }));
  await p1.click('#acc-refresh');
  await p1.waitForSelector(`.ch-board[data-key="${K1}"] .ch-warn`, { timeout: 15000 });
  check('17. báo về 2 giờ trước → cảnh báo "phần mềm chưa báo về… kiểm tra máy tính còn bật không"', /chưa báo về hơn 30 phút, kiểm tra máy tính còn bật không/.test(await p1.locator(`.ch-board[data-key="${K1}"] .ch-warn`).innerText()));
  await shot(p1, 'xay-kenh-qua-30-phut', `.ch-board[data-key="${K1}"]`);

  // Dữ liệu độc từ trạm: đường dẫn javascript:, tiêu đề chứa HTML, trạng thái lạ
  await p1.evaluate(() => (window.__xss = 0));
  await emu.set(`channelBoards/${K1}`, board(K1, lan.uid, {
    posts: [
      { id: 'x1', channel: 'adsnolimit', title: '<img src=x onerror="window.__xss=1">Bài độc', kind: 'anh', images: 1, scheduledAt: VN(15, '09:00'), status: 'trang-thai-moi', postedAt: '', url: 'javascript:window.__xss=2', note: '<b>đậm</b>' },
      { id: 'x2', channel: 'adsnolimit', title: 'Bài http', kind: 'anh', images: 1, scheduledAt: VN(15, '10:00'), status: 'da-dang', postedAt: '', url: 'http://example.com/khong-an-toan', note: '' },
    ],
  }));
  await p1.click('#acc-refresh');
  await p1.waitForFunction(() => document.querySelectorAll('.ch-post').length === 2, null, { timeout: 15000 });
  const evil = await p1.evaluate(() => ({ xss: window.__xss, imgs: document.querySelectorAll('.ch-post img').length, links: document.querySelectorAll('.ch-post a').length, title: document.querySelector('.ch-post .ch-post-title').textContent, badge: document.querySelector('.ch-post .badge').textContent }));
  check('18. dữ liệu độc: tiêu đề HTML hiện như chữ, không chạy; javascript: / http: không thành liên kết; trạng thái lạ hiện nguyên văn', evil.xss === 0 && evil.imgs === 0 && evil.links === 0 && evil.title.startsWith('<img') && evil.badge === 'trang-thai-moi', JSON.stringify(evil));

  // N1 + N2 + N11: chuỗi dài không dấu cách, giờ thiếu múi giờ, trạng thái sai kiểu
  const LONG = (c, n) => c.repeat(n);
  await emu.set(`channelBoards/${K1}`, board(K1, lan.uid, {
    machineName: LONG('M', 80),
    version: LONG('9', 20),
    mode: LONG('m', 20),
    channels: [{ id: 'kenh-dai', name: LONG('K', 80), platform: LONG('p', 30) }],
    posts: [
      { id: 'n2', channel: 'kenh-dai', title: LONG('T', 120), kind: LONG('k', 30), images: 2, scheduledAt: '2026-12-14T09:00:00', status: 5, postedAt: '', url: '', note: LONG('N', 200) },
      { id: 'n2b', channel: 'kenh-dai', title: 'Giờ thiếu giây', kind: 'anh', images: 1, scheduledAt: '2026-12-14T20:30', status: '', postedAt: '', url: '', note: '' },
    ],
  }));
  await p1.click('#acc-refresh');
  await p1.waitForFunction(() => document.querySelectorAll('.ch-post').length === 2 && document.querySelector('.ch-post .ch-post-title')?.textContent.startsWith('TTTT'), null, { timeout: 15000 });
  await p1.waitForTimeout(200);
  await noOverflow(p1, 'N1. tên máy 80 ký tự liền (cắt còn 60), bản / chế độ / tên kênh / tiêu đề / ghi chú dài không dấu cách');
  const n2 = await p1.locator('.ch-post').evaluateAll((els) => els.map((e) => [e.querySelector('.ch-post-time').textContent, e.querySelector('.badge').textContent]));
  check('N2. giờ đăng thiếu múi giờ hiểu là giờ Việt Nam (trình duyệt ở New York): "09:00 14/12/2026", "20:30 14/12/2026"', n2[0][0] === '09:00 14/12/2026' && n2[1][0] === '20:30 14/12/2026', JSON.stringify(n2));
  check('N11b. trạng thái sai kiểu (số) / rỗng → huy hiệu "Không rõ", không rỗng', n2.every((r) => r[1] === 'Không rõ'), JSON.stringify(n2));
  await shot(p1, 'xay-kenh-chuoi-dai', `.ch-board[data-key="${K1}"]`);

  // Tài liệu tối thiểu từ trạm bản mới: chỉ {uid, key, product, lastBeat, updatedAt}
  await emu.set(`channelBoards/${K2}`, { uid: lan.uid, key: K2, product: 'xay-kenh', lastBeat: new Date(Date.now() - 3 * MIN).toISOString(), updatedAt: new Date(Date.now() - 3 * MIN) });
  await p1.click('#acc-refresh');
  await p1.waitForSelector(`.ch-board[data-key="${K2}"][data-board="yes"]`, { timeout: 15000 });
  const b2 = p1.locator(`.ch-board[data-key="${K2}"]`);
  const b2t = await b2.innerText();
  check('M1. bảng tối thiểu {uid, key, product, lastBeat, updatedAt}: vẫn có thẻ trạng thái (thiếu "live" → "Đăng thật —", không ghi "Tắt") + "Báo về lần cuối" có giờ, không cảnh báo',
    (await b2.locator('.ch-facts').count()) === 1 && /Đăng thật\s*—/.test(b2t) && !/Tắt/.test(b2t) && /Báo về lần cuối\s*\d{2}:\d{2} \d{2}\/\d{2}\/\d{4}/.test(b2t) && (await b2.locator('.ch-warn').count()) === 0, b2t.slice(0, 300));
  check('M2. bảng tối thiểu: lịch bài hiện "Phần mềm chưa gửi lịch bài.", kênh hiện "Chưa có kênh nào.", không có hướng dẫn kích hoạt', /Phần mềm chưa gửi lịch bài\./.test(b2t) && /Chưa có kênh nào\./.test(b2t) && (await b2.locator('.ch-guide').count()) === 0, b2t.slice(0, 300));
  await shot(p1, 'xay-kenh-bang-toi-thieu', `.ch-board[data-key="${K2}"]`);

  // N3: thiếu updatedAt, lastBeat ở tương lai (đồng hồ PC chạy nhanh) → không tin, có cảnh báo
  await emu.set(`channelBoards/${K2}`, { uid: lan.uid, key: K2, product: 'xay-kenh', lastBeat: '2099-01-01T00:00:00+07:00' });
  await p1.click('#acc-refresh');
  await p1.waitForSelector(`.ch-board[data-key="${K2}"] .ch-warn`, { timeout: 15000 });
  check('N3. thiếu updatedAt, lastBeat năm 2099 → "Báo về lần cuối —" + cảnh báo chưa báo về', !/2099/.test(await b2.innerText()) && /Báo về lần cuối\s*—/.test(await b2.innerText()));
  await emu.set(`channelBoards/${K2}`, { uid: lan.uid, key: K2, product: 'xay-kenh', lastBeat: new Date(Date.now() - 3 * MIN).toISOString(), updatedAt: new Date(Date.now() - 3 * MIN) });

  // N7, N8: chữ hướng dẫn / đoạn mở đầu
  const lead = await p1.locator('[data-view="channel"] .view-lead').innerText();
  const guideTpl = await p1.locator('#ch-guide-tpl').evaluate((t) => t.content.textContent);
  check('N7. hướng dẫn không dựa vào chữ "Làm mới" (điện thoại chỉ có biểu tượng): ghi "nút làm mới (biểu tượng mũi tên xoay)"', !/Làm mới/.test(guideTpl) && /nút làm mới \(biểu tượng mũi tên xoay\)/.test(guideTpl), guideTpl.slice(-200));
  check('N8. đoạn mở đầu: có "đang chạy nội bộ cho Trang ADS-Nolimit, chưa mở cho khách tự nối Trang", không còn "như trước"', /đang chạy nội bộ cho Trang ADS-Nolimit, chưa mở cho khách tự nối Trang của mình/.test(lead) && !/như trước/.test(lead), lead);

  // Key & máy: tên sản phẩm từng key + nút mở bảng
  await openSection(p1, '#key-may', 'keys');
  await p1.waitForSelector('#key-list .key-card');
  const prods = await p1.locator('#key-list .key-card').evaluateAll((els) => els.map((e) => e.querySelector('.key-facts dd').textContent));
  check('19. Key & máy hiện sản phẩm từng key (3 Xây kênh + 1 AI Office cũ)', prods.filter((x) => x === 'Xây kênh').length === 3 && prods.filter((x) => x === 'AI Office').length === 1, JSON.stringify(prods));
  await p1.locator('#key-list .key-card').filter({ hasText: 'Mở bảng theo dõi' }).first().locator('button', { hasText: 'Mở bảng theo dõi' }).click();
  await p1.waitForSelector('[data-view="channel"]:not([hidden])');
  check('20. nút "Mở bảng theo dõi" chuyển sang #xay-kenh', new URL(p1.url()).hash === '#xay-kenh', p1.url());

  // Tiếng Anh: neo #xay-kenh trên trang EN đổi thành #channel-builder; nhãn EN
  await emu.set(`channelBoards/${K1}`, board(K1, lan.uid));
  await p1.goto(`${BASE}/en/account/#xay-kenh`);
  await p1.waitForSelector('[data-view="channel"]:not([hidden])');
  await p1.waitForSelector('#ch-boards[aria-busy="false"]', { timeout: 15000 });
  await p1.click('#acc-refresh');
  await p1.waitForFunction(() => document.querySelectorAll('.ch-post').length === 6, null, { timeout: 15000 });
  const en = await p1.locator('[data-view="channel"]').innerText();
  check('21. EN: neo đổi thành #channel-builder; nhãn "Posted", "Waiting for your approval", "Approve each post", "Last report"', new URL(p1.url()).hash === '#channel-builder' && /Posted/.test(en) && /Waiting for your approval/.test(en) && /Approve each post/.test(en) && /Last report/.test(en) && !/Đã đăng/.test(en), p1.url());
  check('21b. EN: bảng tối thiểu hiện "The software has not sent its post schedule yet."; lời mở đầu có "in-house" + "not yet open", không "as before"', /The software has not sent its post schedule yet\./.test(en) && /runs in-house for the ADS-Nolimit Page and is not yet open for customers to connect their own Page/.test(en) && !/as before/.test(en));
  await noOverflow(p1, '22. EN mục Channel Builder');
  await shot(p1, 'xay-kenh-mo-en', '[data-view="channel"]');

  // Tấn công từ trình duyệt bằng token thật của khách / quản trị
  const tkLan = fake.token(lan).idToken;
  const tkOwner = fake.token(owner).idToken;
  const fields = { fields: { uid: { stringValue: lan.uid }, live: { booleanValue: false } } };
  const atk = {
    docHoa: await rest(p1, 'GET', `channelBoards/${KH}`, tkLan),
    keyHoa: await rest(p1, 'GET', `keys/${KH}`, tkLan),
    patchOwn: await rest(p1, 'PATCH', `channelBoards/${K1}?updateMask.fieldPaths=live`, tkLan, fields),
    createOwn: await rest(p1, 'PATCH', `channelBoards/${K2}`, tkLan, fields),
    delOwn: await rest(p1, 'DELETE', `channelBoards/${K1}`, tkLan),
    adminPatch: await rest(p1, 'PATCH', `channelBoards/${K1}?updateMask.fieldPaths=live`, tkOwner, fields),
    adminRead: await rest(p1, 'GET', `channelBoards/${KH}`, tkOwner),
    selfKey: await rest(p1, 'PATCH', `keys/AINO-XKZZ-2222-3333`, tkLan, { fields: { uid: { stringValue: lan.uid }, product: { stringValue: 'xay-kenh' }, status: { stringValue: 'active' } } }),
    changeProduct: await rest(p1, 'PATCH', `keys/${KAIO}?updateMask.fieldPaths=product`, tkLan, { fields: { product: { stringValue: 'xay-kenh' } } }),
    anon: await p1.evaluate(async (k) => (await fetch(`https://firestore.googleapis.com/v1/projects/ads-nolimit-web/databases/(default)/documents/channelBoards/${k}`)).status, K1),
  };
  check('23. TẤN CÔNG REST: khách đọc bảng / key của Hoa, sửa / tạo / xóa bảng, tự tạo key, đổi product; quản trị ghi bảng; chưa đăng nhập đọc → đều 403 (quản trị đọc được 200)',
    atk.docHoa === 403 && atk.keyHoa === 403 && atk.patchOwn === 403 && atk.createOwn === 403 && atk.delOwn === 403 && atk.adminPatch === 403 && atk.selfKey === 403 && atk.changeProduct === 403 && atk.anon === 403 && atk.adminRead === 200,
    JSON.stringify(atk));
  noJsError(logs, '24. khách có key');
  await c1.close();

  /* =================== KHÁCH KHÔNG CÓ KEY (Nam) =================== */
  const c2 = await mkCtx();
  const p2 = await c2.newPage();
  const l2 = [];
  watchConsole(p2, l2);
  const q2 = watchQueries(p2);
  await signIn(p2, nam.email, 'pass-12345', '/tai-khoan/');
  await openSection(p2, '#xay-kenh', 'channel');
  await p2.waitForSelector('[data-view="channel"] .locked-view', { timeout: 15000 });
  const lv = p2.locator('[data-view="channel"] .locked-view');
  const lvText = await lv.innerText();
  const more = await lv.locator('a.btn-ghost').getAttribute('href');
  check('25. không có key: mục bị khóa — giới thiệu ngắn + nút liên hệ + "Tìm hiểu phần mềm" → /phan-mem/xay-kenh/', /Phần mềm xây kênh/.test(lvText) && /Liên hệ để mở/.test(lvText) && more === '/phan-mem/xay-kenh/', JSON.stringify({ lvText, more }));
  check('26. menu có biểu tượng khóa ở mục Phần mềm xây kênh', !(await p2.locator('[data-lock="channel"]').evaluate((e) => e.hidden)));
  check('27. không có key thì không truy vấn channelBoards', askedBoards(q2).length === 0 && q2.length > 0, JSON.stringify(q2.map((x) => x.body.slice(0, 80))));
  await noOverflow(p2, '28. mục bị khóa');
  await shot(p2, 'xay-kenh-khoa', '[data-view="channel"]');
  await audit(p2, '29. mục bị khóa');
  check('N8b. lời mục bị khóa có "đang chạy nội bộ cho Trang ADS-Nolimit, chưa mở cho khách tự nối Trang"', /đang chạy nội bộ cho Trang ADS-Nolimit, chưa mở cho khách tự nối Trang của mình/.test(lvText), lvText);

  // N5: chỉ có key AI Office (Tuấn) / chỉ có key Xây kênh đã thu hồi (Mai) → mục bị khóa, không truy vấn channelBoards, không lộ bảng
  for (const [u, name, leak] of [[tuan, 'N5a. chỉ có key AI Office', 'PC văn phòng ADS'], [mai, 'N5b. chỉ có key Xây kênh đã thu hồi (có bảng cũ)', 'MÁY CỦA MAI']]) {
    const cx = await mkCtx();
    const px = await cx.newPage();
    const lx = [];
    watchConsole(px, lx);
    const qx = watchQueries(px);
    await signIn(px, u.email, 'pass-12345', '/tai-khoan/');
    await openSection(px, '#xay-kenh', 'channel');
    // chờ mục ngã ngũ: bị khóa HOẶC (nếu lỗi) đã vẽ bảng — để ca trượt rõ ràng thay vì dừng kịch bản
    await px.waitForSelector('[data-view="channel"] .locked-view, #ch-boards[aria-busy="false"]', { timeout: 15000 }).catch(() => {});
    await px.waitForTimeout(800);
    const t = await px.locator('[data-view="channel"]').innerText();
    check(`${name}: mục bị khóa, menu có khóa, không truy vấn channelBoards, không lộ chữ của bảng`,
      (await px.locator('[data-view="channel"] .locked-view').count()) === 1 && (await px.locator('.ch-board').count()) === 0 && !(await px.locator('[data-lock="channel"]').evaluate((e) => e.hidden)) && askedBoards(qx).length === 0 && qx.length > 0 && !t.includes(leak),
      JSON.stringify({ boards: askedBoards(qx).length, q: qx.length }));
    // Key & máy theo luật mở / khóa sẵn có: có key đang dùng (Tuấn) → hiện key; chỉ có key đã thu hồi (Mai) → mục Key & máy cũng khóa như trước
    await openSection(px, '#key-may', 'keys');
    await px.waitForSelector('#key-list .key-card, [data-view="keys"] .locked-view', { timeout: 15000 });
    const keyCards = await px.locator('#key-list .key-card').count();
    check(`${name}: Key & máy giữ hành vi cũ (${u === tuan ? 'hiện 2 key AI Office' : 'mục khóa vì không có key đang dùng'})`, u === tuan ? keyCards === 2 : (await px.locator('[data-view="keys"] .locked-view').count()) === 1, String(keyCards));
    noJsError(lx, name);
    await cx.close();
  }

  /* =================== QUẢN TRỊ CẤP KEY XÂY KÊNH =================== */
  const ca = await mkCtx();
  const a = await ca.newPage();
  const al = [];
  watchConsole(a, al);
  await signIn(a, owner.email, 'owner-pass-1234', '/quan-tri/');
  await a.goto(`${BASE}/quan-tri/#key-may`);
  const form = a.locator('form.admin-form').first();
  await form.locator('select[name="product"]').waitFor();
  const opts = await form.locator('select[name="product"] option').evaluateAll((os) => os.map((o) => [o.value, o.textContent]));
  const note = form.locator('.adm-product-note');
  check('N4a. đang chọn AI Office: không có dòng nhắc', !(await note.isVisible()));
  check('30. ô "Sản phẩm": AI Office / Xây kênh', JSON.stringify(opts) === JSON.stringify([['ai-office', 'AI Office'], ['xay-kenh', 'Xây kênh']]), JSON.stringify(opts));
  await form.locator('select[name="product"]').selectOption('xay-kenh');
  const def = [await form.locator('input[name="plan"]').inputValue(), await form.locator('input[name="maxMachines"]').inputValue()];
  check('31. chọn Xây kênh → gói mặc định "Xây kênh", số máy 1', def[0] === 'Xây kênh' && def[1] === '1', JSON.stringify(def));
  const noteBox = await note.boundingBox();
  const btnBox = await form.locator('button[type="submit"]').boundingBox();
  check('N4b. chọn Xây kênh → dòng nhắc "Sản phẩm không đổi được sau khi cấp" hiện ngay trên nút "Cấp key"',
    (await note.isVisible()) && /Sản phẩm không đổi được sau khi cấp/.test(await note.innerText()) && noteBox && btnBox && btnBox.y >= noteBox.y + noteBox.height - 1 && btnBox.y - (noteBox.y + noteBox.height) < 40,
    JSON.stringify({ noteBox, btnBox }));
  await form.locator('input[name="email"]').fill(nam.email);
  await a.waitForSelector(`.adm-item[data-key="${K1}"]`, { timeout: 15000 });
  await shot(a, 'quan-tri-cap-key-xay-kenh', '#adm-view');
  await form.locator('button[type="submit"]').click();
  await a.waitForSelector('.adm-issued .auth-alert[data-kind="success"]', { timeout: 15000 });
  const nk = (await emu.all('keys')).filter((k) => k.uid === nam.uid);
  check('32. cấp key Xây kênh cho Nam: keys/{kid}.product = "xay-kenh", gói "Xây kênh", 1 máy', nk.length === 1 && nk[0].product === 'xay-kenh' && nk[0].plan === 'Xây kênh' && nk[0].maxMachines === 1, JSON.stringify(nk));
  const after = [await form.locator('select[name="product"]').inputValue(), await form.locator('input[name="plan"]').inputValue(), await form.locator('input[name="maxMachines"]').inputValue(), await note.isVisible()];
  check('N4c. cấp xong: ô Sản phẩm tự về AI Office, gói "AI Office", 1 máy, dòng nhắc ẩn', JSON.stringify(after) === JSON.stringify(['ai-office', 'AI Office', '1', false]), JSON.stringify(after));
  await a.waitForSelector(`.adm-item[data-key="${nk[0]?.id}"]`, { timeout: 15000 });
  check('33. danh sách key hiện Sản phẩm (key mới "Xây kênh", key cũ không có product = "AI Office")',
    /Sản phẩm\s*Xây kênh/.test(await a.locator(`.adm-item[data-key="${nk[0]?.id}"]`).innerText()) && /Sản phẩm\s*AI Office/.test(await a.locator(`.adm-item[data-key="${KAIO}"]`).innerText()));
  await noOverflow(a, '34. quản trị Key');
  await shot(a, 'quan-tri-da-cap-key-xay-kenh', '#adm-view');
  noJsError(al, '35. quản trị');
  await ca.close();

  // Nam vừa được cấp key → mục mở, hiện hướng dẫn kích hoạt (chưa báo về)
  await p2.reload();
  await p2.waitForSelector('[data-view="channel"]:not([hidden])');
  await p2.waitForSelector('#ch-boards[aria-busy="false"]', { timeout: 15000 });
  await p2.waitForSelector('.ch-board .ch-guide');
  check('36. Nam sau khi được cấp key: mục mở, 1 bảng hướng dẫn kích hoạt, hết biểu tượng khóa', (await p2.locator('.ch-board').count()) === 1 && (await p2.locator('[data-lock="channel"]').evaluate((e) => e.hidden)));
  await shot(p2, 'xay-kenh-chua-kich-hoat', '[data-view="channel"]');
  noJsError(l2, '37. khách không có key');
  await c2.close();

  /* =================== TRANG CÔNG KHAI =================== */
  // N6: bộ dò giá / ngày / "100%" — tự kiểm trước trên các mẫu phải bắt được và các câu sạch không được bắt nhầm
  const mustCatch = ['199.000đ', '199.000 đ', '199.000 ₫', '199,000 VND', '2 triệu', '1.5tr', '1,5 tr', '500k', '$49', '49$', 'giá 49 USD', 'USD', 'VNĐ', 'tháng 1/2027', 'tháng 12', 'quý 1', 'Quý II', 'Q1 2027', 'January 2027', 'in March', 'năm 2027', 'cuối năm nay', '100%', '100 %', 'trước Tết'];
  const mustPass = ['Mỗi bài có giờ đăng, kênh, loại bài và số hình.', 'key bản quyền dạng AINO-XXXX-XXXX-XXXX', 'Một bài không bị đăng hai lần.', 'theo giờ Việt Nam (UTC+7)', 'Posting to a YouTube channel.', '3 bước', 'Each post has a time, a channel, a post type and an image count.'];
  const caught = (txt) => [...PRICE_DATE].some((re) => re.test(txt));
  const miss = mustCatch.filter((t) => !caught(t));
  const wrong = mustPass.filter((t) => caught(t));
  check('N6. bộ dò giá / ngày bắt đủ mẫu và không bắt nhầm câu sạch', miss.length === 0 && wrong.length === 0, JSON.stringify({ miss, wrong }));
  const c3 = await mkCtx();
  const p3 = await c3.newPage();
  const l3 = [];
  watchConsole(p3, l3);
  await p3.goto(`${BASE}/phan-mem/`);
  const cardHref = await p3.locator('a[href="/phan-mem/xay-kenh/"]').count();
  check('38. /phan-mem/ có thẻ dẫn tới /phan-mem/xay-kenh/', cardHref >= 1);
  await shot(p3, 'phan-mem-the-xay-kenh', '[data-xay-kenh-card]');
  for (const [url, lang] of [['/phan-mem/xay-kenh/', 'vi'], ['/en/software/channel-builder/', 'en']]) {
    const resp = await p3.goto(`${BASE}${url}`);
    check(`38b-${lang}. ${url}: trang có (HTTP 200)`, resp && resp.status() === 200, String(resp && resp.status()));
    const body = await p3.locator('main').innerText();
    const soonSec = await p3.locator('section[aria-labelledby="xk-soon"]').innerText().catch(() => '');
    const soonHead = (await p3.locator('#xk-soon').innerText().catch(() => '')).trim();
    const haveSec = await p3.locator('section[aria-labelledby="xk-have"]').innerText().catch(() => '');
    check(`39-${lang}. ${url}: YouTube, TikTok, tự viết bài / tạo ảnh / dựng video nằm trong mục "${lang === 'vi' ? 'Sắp có' : 'Coming soon'}", không nằm trong mục đã có`,
      soonHead === (lang === 'vi' ? 'Sắp có' : 'Coming soon') && /YouTube/.test(soonSec) && /TikTok/.test(soonSec) && (lang === 'vi' ? /dựng video/ : /videos/).test(soonSec) && !/YouTube|TikTok/.test(haveSec), JSON.stringify({ soonHead }));
    const hits = [...PRICE_DATE].map((re) => (body.match(re) || [])[0]).filter(Boolean);
    check(`40-${lang}. ${url}: không ghi giá, không "100%", không hứa ngày (dò cả "199.000đ", "2 triệu", "1.5tr", "$", "USD", "tháng 1/2027", "quý 1", "Q1 2027"…)`, hits.length === 0, JSON.stringify(hits));
    if (lang === 'en') check('N9. EN: "A post is not published twice." (khớp mức chữ bản VI), không "never published twice"', /A post is not published twice\./.test(body) && !/never published twice/i.test(body));
    const alt = await p3.locator('link[rel="alternate"][hreflang]').evaluateAll((ls) => ls.map((l) => [l.hreflang, new URL(l.href).pathname]));
    check(`41-${lang}. ${url}: hreflang vi/en trỏ đúng cặp trang`, alt.some(([h, p]) => h === 'vi' && p === '/phan-mem/xay-kenh/') && alt.some(([h, p]) => h === 'en' && p === '/en/software/channel-builder/'), JSON.stringify(alt));
    await noOverflow(p3, `42-${lang}. ${url}`);
    await p3.addStyleTag({ content: NO_ANIM + STATIC });
    await p3.waitForTimeout(300);
    await p3.screenshot({ path: path.join(SHOTS, `gioi-thieu-${lang}-${tag}.png`), fullPage: true });
    await audit(p3, `43-${lang}. ${url}`);
  }
  const sm = await (await p3.request.get(`${BASE}/sitemap.xml`)).text();
  check('44. sitemap.xml có cả /phan-mem/xay-kenh/ và /en/software/channel-builder/', sm.includes('/phan-mem/xay-kenh/</loc>') && sm.includes('/en/software/channel-builder/</loc>'));
  noJsError(l3, '45. trang công khai');
  await c3.close();

  await browser.close();
  const pass = results.filter(Boolean).length;
  console.log(`\nTONG ${tag}: ${pass}/${results.length} đạt`);
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => {
  console.error('LOI KICH BAN', e);
  process.exit(2);
});
