// E2E giao diện "Xây kênh AI" (#xay-kenh-ai). Chạy trong emulators:exec (xem e2e/pwa/README.md), web build với
//   PUBLIC_XKAI_ENDPOINT=https://trạm-giả.example/exec
// Mọi yêu cầu tới trạm bị chặn và trả lời GIẢ bằng page.route (không gọi mạng thật). Ảnh kho trả ảnh nhỏ giả.
// Bộ dựng video là bản giả (src/lib/studio/render-stub.ts). THEME=toi|sang. Ảnh chụp: SHOTS_DIR (ghi rõ là dữ liệu giả).
const path = require('path');
const fs = require('fs');
const H = path.join(__dirname, '../pwa/');
const { SHOTS, setupContext, chromium, emu, signIn, watchConsole, step, assert, eq, has, results, FakeAuth, BASE } = require(H + 'harness.cjs');
const { seedGlobal } = require(H + 'seed.cjs');

const THEME = process.env.THEME === 'sang' ? 'sang' : 'toi';
const tinyPng = fs.readFileSync(path.join(__dirname, '../../public/favicon-32.png'));
const now = new Date();

/* ---------- Trạm giả ---------- */
const SCRIPT = {
  title: '5 mẹo giữ rau tươi lâu (dữ liệu giả)',
  hook: 'Rau mua về hai ngày đã héo?',
  scenes: [
    { text: 'Mẹo một: bọc rau bằng khăn giấy khô trước khi cất tủ lạnh.', keywords: ['vegetables', 'paper towel'], imagePrompt: 'fresh vegetables wrapped in paper towel' },
    { text: 'Mẹo hai: không rửa rau trước khi cất.', keywords: ['washing vegetables'], imagePrompt: 'unwashed leafy greens in a fridge drawer' },
    { text: 'Mẹo ba: để rau thơm đứng trong cốc nước như bó hoa.', keywords: ['herbs', 'glass of water'], imagePrompt: 'herbs in a glass of water' },
    { text: 'Mẹo bốn: tách riêng trái cây chín khỏi rau.', keywords: ['fruits', 'fridge'], imagePrompt: 'ripe fruits separated from vegetables' },
  ],
  cta: 'Theo dõi kênh để xem thêm mẹo bếp mỗi ngày.',
  caption: 'Giữ rau tươi cả tuần với vài mẹo đơn giản.',
  hashtags: ['meobep', 'rautuoi', '#nautan'],
};
const station = { calls: [], errors: {}, delay: {}, ready: { script: true, tts: true, stock: true, aiImage: true }, used: 3 };
const ok = (route, obj, ms = 0) =>
  new Promise((r) => setTimeout(r, ms)).then(() =>
    route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(obj) }),
  );
const stockItems = (q, kind, page) =>
  Array.from({ length: 6 }, (_, i) => ({
    id: `${page}${i}`,
    kind: kind === 'video' ? 'video' : 'photo',
    src: `https://anh-gia.example/${encodeURIComponent(q)}/${kind}-${page}-${i}.${kind === 'video' ? 'mp4' : 'png'}`,
    thumb: `https://anh-gia.example/${encodeURIComponent(q)}/thumb-${page}-${i}.png`,
    width: 1080,
    height: 1920,
    author: `Tác giả ${i + 1}`,
    authorUrl: `https://www.pexels.com/@tac-gia-${i + 1}`,
    pageUrl: `https://www.pexels.com/photo/${page}${i}/`,
  }));
const attachStation = async (page) => {
  await page.route(
    (u) => u.hostname.endsWith('.example') && u.pathname === '/exec',
    async (route) => {
      const req = route.request();
      let body = {};
      try {
        body = JSON.parse(req.postData() || '{}');
      } catch {}
      station.calls.push({ ct: req.headers()['content-type'] || '', method: req.method(), ...body });
      const err = station.errors[body.action];
      if (err) return ok(route, { ok: false, code: err }, station.delay[body.action] || 0);
      const ms = station.delay[body.action] || 0;
      switch (body.action) {
        case 'status':
          return ok(route, { ok: true, quota: { month: '2026-12', used: station.used, limit: 30 }, ready: station.ready }, ms);
        case 'script':
          station.used += 1;
          return ok(route, { ok: true, script: SCRIPT }, ms);
        case 'stock':
          return ok(route, { ok: true, items: stockItems(body.query, body.kind, body.page) }, ms);
        case 'tts':
          return ok(route, { ok: true, audio: Buffer.from('ID3 am thanh gia').toString('base64'), mime: 'audio/mpeg' }, ms);
        case 'aiImage':
          return ok(route, { ok: true, image: tinyPng.toString('base64'), mime: 'image/png' }, ms);
        default:
          return ok(route, { ok: false, code: 'bad' });
      }
    },
  );
  await page.route((u) => u.hostname === 'anh-gia.example', (route) => route.fulfill({ status: 200, headers: { 'content-type': 'image/png' }, body: tinyPng }));
};
const calls = (action) => station.calls.filter((c) => c.action === action);

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const shot = (page, name, full = true) => page.screenshot({ path: path.join(SHOTS, `${THEME}-${name}.png`), fullPage: full });
const stageStep = (page) => page.locator('#xk-stage').getAttribute('data-step');
const waitStep = (page, n) => page.waitForSelector(`#xk-stage[data-step="${n}"]`, { timeout: 10000 });
const alertText = (page) => page.locator('#xk-alert').innerText();

(async () => {
  await emu.clear();
  await seedGlobal();
  const logs = [];
  const browser = await chromium.launch();
  const fake = new FakeAuth();
  const mk = async (email, width, withKey) => {
    const ctx = await setupContext(browser, { fake, viewport: { width, height: width < 600 ? 844 : 900 }, deviceScaleFactor: 1, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
    if (THEME === 'sang') await ctx.addInitScript(() => { try { localStorage.setItem('adsnl-theme', 'light'); } catch {} });
    const u = fake.addUser({ email, password: 'pass-12345', displayName: 'Khách Thử', emailVerified: true });
    await emu.set(`users/${u.uid}`, { displayName: 'Khách Thử', email, createdAt: now, updatedAt: now });
    if (withKey) {
      const kid = 'AINO-XKAI-TEST-0001';
      await emu.set(`keys/${kid}`, { uid: u.uid, email, key: kid, product: 'xay-kenh', plan: 'Xây kênh', maxMachines: 1, machines: [], status: 'active', createdAt: now, updatedAt: now, issuedBy: 'owner-test' });
    }
    const page = await ctx.newPage();
    watchConsole(page, logs);
    return { u, page, ctx };
  };

  /* ===== Ca 1: không có key → mục khóa ===== */
  const A = await mk('khong-key@example.com', 1440, false);
  await attachStation(A.page);
  await signIn(A.page, A.u.email, 'pass-12345', '/tai-khoan/');
  await A.page.waitForSelector('#acc-app:not([hidden])');
  await A.page.evaluate(() => (location.hash = 'xay-kenh-ai'));
  await step('không key: mục "Xây kênh AI" bị khóa, menu có biểu tượng khóa, không gọi trạm', async () => {
    await A.page.waitForSelector('[data-view="studio"] .locked-view[data-locked="studio"]', { timeout: 10000 });
    has(await A.page.locator('[data-view="studio"]').innerText(), 'Chưa mở cho tài khoản của bạn', 'thẻ khóa');
    eq(await A.page.locator('.side-lock[data-lock="studio"]').isHidden(), false, 'khóa trên menu đang ẩn');
    eq(await A.page.locator('#dash-title').innerText(), 'Xây kênh AI', 'tiêu đề');
    eq(station.calls.length, 0, 'số lần gọi trạm');
  });
  await step('menu: "Xây kênh AI" nằm ngay trên "Phần mềm xây kênh" trong nhóm Dịch vụ & học tập', async () => {
    const order = await A.page.$$eval('.side-group', (gs) => gs.map((g) => [g.querySelector('.side-group-label').textContent, [...g.querySelectorAll('[data-route]')].map((a) => a.dataset.route)]));
    const g = order.find((x) => x[1].includes('studio'));
    eq(g[0], 'Dịch vụ & học tập', 'nhóm');
    eq(g[1].indexOf('studio') + 1, g[1].indexOf('channel'), 'đứng ngay trên channel');
  });
  await shot(A.page, '1440-khoa');

  /* ===== Ca 2: có key → đi đủ 5 bước ===== */
  const B = await mk('co-key@example.com', 1440, true);
  const P = B.page;
  await attachStation(P);
  await signIn(P, B.u.email, 'pass-12345', '/tai-khoan/');
  await P.waitForSelector('#acc-app:not([hidden])');
  await P.evaluate(() => (location.hash = 'xay-kenh-ai'));
  await step('có key: mở bước 1, hiện "Còn 27/30 lượt video", gọi status đúng hợp đồng', async () => {
    await waitStep(P, 1);
    await P.waitForFunction(() => /Còn 27\/30/.test(document.querySelector('#xk-quota')?.textContent || ''), null, { timeout: 8000 });
    const c = calls('status')[0];
    assert(c, 'không có lời gọi status');
    eq(c.method, 'POST', 'method');
    has(c.ct, 'text/plain', 'Content-Type');
    assert(typeof c.idToken === 'string' && c.idToken.split('.').length === 3, 'idToken: ' + c.idToken);
    eq(await P.locator('.xk-step[aria-current="step"]').getAttribute('data-step'), '1', 'bước hiện tại');
    eq(await P.locator('.xk-step[data-step="2"]').isDisabled(), true, 'bước 2 chưa có kịch bản phải khóa');
  });
  await shot(P, '1440-b1');

  await step('B1: bỏ trống chủ đề → báo lỗi tại ô, không gọi trạm', async () => {
    await P.click('#xk-write');
    eq(await P.locator('#xk-topic').getAttribute('aria-invalid'), 'true', 'aria-invalid');
    has(await P.locator('#xk-topic-err').innerText(), 'Bạn nhập chủ đề', 'lỗi');
    eq(calls('script').length, 0, 'không gọi script');
  });

  await step('B1: đếm ký tự, chọn kiểu/độ dài; đang viết thì khóa nút + chỉ báo; ra bước 2', async () => {
    await P.fill('#xk-topic', '5 mẹo giữ rau tươi lâu');
    await P.fill('#xk-source', 'Rau củ dễ héo khi để tủ lạnh sai cách.');
    has(await P.locator('#xk-source-count').innerText(), '38/6.000', 'bộ đếm');
    await P.locator('.xk-opt', { hasText: 'Review sản phẩm' }).click();
    await P.locator('.xk-opt', { hasText: '90 giây' }).click();
    station.delay.script = 1500;
    await P.click('#xk-write');
    await P.waitForSelector('#xk-write[aria-busy="true"]');
    eq(await P.locator('#xk-write').isDisabled(), true, 'nút viết bị khóa');
    has(await P.locator('#xk-write').innerText(), 'AI đang viết kịch bản', 'chỉ báo');
    await P.locator('#xk-write .spinner').waitFor();
    eq(await P.locator('.xk-step[data-step="1"]').getAttribute('aria-current'), 'step', 'vẫn ở bước 1');
    await waitStep(P, 2);
    delete station.delay.script;
    const c = calls('script')[0];
    eq(c.style, 'review', 'style');
    eq(c.lengthSec, 90, 'lengthSec');
    eq(c.topic, '5 mẹo giữ rau tươi lâu', 'topic');
    has(c.source, 'Rau củ', 'source');
  });

  await step('B2: hiện hook, 4 cảnh, CTA, chú thích, hashtag, lượt còn lại', async () => {
    eq(await P.locator('#xk-hook').inputValue(), SCRIPT.hook, 'hook');
    eq(await P.locator('.xk-scene').count(), 4, 'số cảnh');
    eq(await P.locator('#xk-cta').inputValue(), SCRIPT.cta, 'cta');
    eq(await P.locator('#xk-tags').inputValue(), '#meobep #rautuoi #nautan', 'hashtag (bỏ # thừa)');
    await P.waitForFunction(() => /còn 26 lượt/.test(document.querySelector('.xk-quota-line')?.textContent || '') || /Còn 26\/30/.test(document.querySelector('#xk-quota')?.textContent || ''));
    has(await P.locator('#xk-quota').innerText(), 'Còn 26/30', 'lượt sau khi viết');
  });
  await shot(P, '1440-b2');

  await step('B2: sửa lời, đổi thứ tự bằng nút lên/xuống, xóa, thêm cảnh', async () => {
    await P.fill('#xk-sc-0', 'Mẹo một (đã sửa): bọc rau bằng khăn giấy.');
    await P.click('[data-move="1"][data-i="0"]'); // cảnh 1 xuống
    eq(await P.locator('#xk-sc-1').inputValue(), 'Mẹo một (đã sửa): bọc rau bằng khăn giấy.', 'cảnh 1 xuống vị trí 2');
    eq(await P.evaluate(() => document.activeElement?.getAttribute('data-move')), '1', 'giữ con trỏ ở nút xuống');
    await P.click('[data-move="-1"][data-i="1"]'); // lên lại
    eq(await P.locator('#xk-sc-0').inputValue(), 'Mẹo một (đã sửa): bọc rau bằng khăn giấy.', 'lên lại vị trí 1');
    await P.locator('.xk-scene').nth(3).locator('.xk-del').click();
    eq(await P.locator('.xk-scene').count(), 3, 'sau khi xóa');
    await P.click('#xk-add');
    eq(await P.locator('.xk-scene').count(), 4, 'sau khi thêm');
    eq(await P.locator('#xk-sc-3').inputValue(), '', 'cảnh mới trống');
    await P.click('#xk-next-2');
    eq(await stageStep(P), '2', 'cảnh trống: chưa cho qua bước 3');
    has(await alertText(P), 'chưa có lời đọc', 'báo cảnh trống');
    await P.fill('#xk-sc-3', 'Mẹo bốn: dùng hộp kín có lỗ thoáng khí.');
    await P.fill('#xk-kw-3', 'storage box, vegetables');
  });

  await step('B3: mỗi cảnh tự tìm hình Pexels, chọn sẵn hình đầu, ghi nguồn tác giả', async () => {
    await P.click('#xk-next-2');
    await waitStep(P, 3);
    await P.waitForFunction(() => document.querySelectorAll('.xk-mcard .xk-preview img').length === 4, null, { timeout: 15000 });
    eq(calls('stock').length, 4, 'số lời gọi stock');
    eq(calls('stock')[3].query, 'storage box vegetables', 'từ khóa cảnh 4');
    eq(calls('stock')[0].kind, 'photo', 'kind');
    has(await P.locator('.xk-mcard').first().locator('.xk-credit').innerText(), 'Tác giả 1 / Pexels', 'ghi nguồn');
    has(await P.locator('.xk-pexels').innerText(), 'Pexels', 'dòng nguồn chung');
  });
  await step('B3: đổi hình (bấm hình 3), tìm từ khóa khác, "Hình khác" sang trang 2', async () => {
    const card = P.locator('.xk-mcard').first();
    await card.locator('.xk-thumb').nth(2).click();
    eq(await P.locator('.xk-mcard').first().locator('.xk-thumb').nth(2).getAttribute('aria-pressed'), 'true', 'hình 3 được chọn');
    has(await P.locator('.xk-mcard').first().locator('.xk-credit').innerText(), 'Tác giả 3', 'ghi nguồn đổi theo');
    const card2 = P.locator('.xk-mcard').nth(1);
    await card2.locator('input[type=search]').fill('kitchen sink');
    await card2.locator('form button[type=submit]').click();
    await P.waitForFunction(() => document.querySelectorAll('.xk-mcard')[1]?.getAttribute('aria-busy') === 'false');
    eq(calls('stock').at(-1).query, 'kitchen sink', 'tìm từ khóa mới');
    await P.locator('.xk-mcard').nth(1).getByRole('button', { name: 'Hình khác' }).click();
    await P.waitForFunction(() => document.querySelectorAll('.xk-mcard')[1]?.getAttribute('aria-busy') === 'false');
    eq(calls('stock').at(-1).page, 2, 'trang 2');
  });
  await step('B3: "Tạo ảnh AI" hỏi trước (tốn 1 lượt ảnh) rồi dùng ảnh AI', async () => {
    await P.locator('.xk-mcard').nth(2).locator('[data-ai]').click();
    await P.waitForSelector('dialog.confirm-dialog');
    has(await P.locator('dialog.confirm-dialog').innerText(), '1 lượt ảnh', 'báo tốn lượt');
    await P.locator('dialog.confirm-dialog button[type=submit]').click();
    await P.waitForFunction(() => document.querySelectorAll('.xk-mcard')[2]?.querySelector('.xk-preview img')?.getAttribute('src')?.startsWith('blob:'), null, { timeout: 8000 });
    eq(calls('aiImage').length, 1, 'số lời gọi aiImage');
    assert(calls('aiImage')[0].prompt.includes('herbs'), 'prompt dùng imagePrompt: ' + calls('aiImage')[0].prompt);
    has(await P.locator('.xk-mcard').nth(2).locator('.xk-credit').innerText(), 'Ảnh tạo bằng AI', 'nhãn ảnh AI');
  });
  await step('B3: "Nghe thử giọng" gọi tts cả kịch bản, có trình phát; bấm lại không gọi lại; đổi giọng thì gọi lại', async () => {
    await P.click('#xk-listen');
    await P.waitForSelector('audio.xk-audio', { timeout: 8000 });
    eq(calls('tts').length, 1, 'tts lần 1');
    const t = calls('tts')[0];
    has(t.text, SCRIPT.hook, 'có hook');
    has(t.text, SCRIPT.cta, 'có cta');
    has(t.text, 'Mẹo bốn: dùng hộp kín', 'có cảnh vừa thêm');
    eq(t.voice, 'vi-VN-Neural2-A', 'giọng mặc định');
    await P.click('#xk-listen');
    await P.waitForTimeout(400);
    eq(calls('tts').length, 1, 'không gọi lại khi không đổi');
    await P.selectOption('#xk-voice3', 'vi-VN-Wavenet-B');
    eq(await P.evaluate(() => document.activeElement?.id), 'xk-voice3', 'giữ con trỏ ở ô giọng');
    await P.click('#xk-listen');
    await P.waitForSelector('audio.xk-audio');
    eq(calls('tts').length, 2, 'đổi giọng → gọi lại');
    eq(calls('tts')[1].voice, 'vi-VN-Wavenet-B', 'giọng mới');
  });
  await shot(P, '1440-b3');

  await step('B4: tùy chọn tên kênh + phụ đề; dựng (bản giả) có tiến độ, Hủy được', async () => {
    await P.click('#xk-next-3');
    await waitStep(P, 4);
    await P.fill('#xk-brand', 'Bếp Nhà Lan');
    eq(await P.locator('#xk-sub').isChecked(), true, 'phụ đề mặc định bật');
    has(await P.locator('.xk-notes').innerText(), 'Nội dung tạo bằng AI', 'nhãn AI');
    await P.evaluate(() => (window.__xkaiStubMs = 4000));
    await P.click('#xk-render');
    await P.waitForSelector('#xk-progress');
    eq(await P.locator('.xk-step[data-step="3"]').isDisabled(), true, 'đang dựng: khóa thanh bước');
    await P.waitForFunction(() => Number(document.querySelector('#xk-progress')?.value) > 0);
    await P.click('#xk-cancel');
    await P.waitForFunction(() => /Đã hủy dựng video/.test(document.querySelector('#xk-alert')?.textContent || ''));
    eq(await P.locator('#xk-progress').count(), 0, 'thanh tiến độ đã tắt');
    eq(calls('tts').length, 2, 'giọng đã có trong bộ nhớ, không gọi tts lại');
  });
  await step('B4: dựng xong → xem trước video + "Tải video" tải được tệp', async () => {
    await P.evaluate(() => (window.__xkaiStubMs = 900));
    await P.click('#xk-render');
    await P.waitForSelector('#xk-progress');
    await P.screenshot({ path: path.join(SHOTS, `${THEME}-1440-b4-dang-dung.png`), fullPage: true });
    await P.waitForSelector('video.xk-video', { timeout: 10000 });
    has(await alertText(P), 'Video đã xong', 'báo xong');
    const [dl] = await Promise.all([P.waitForEvent('download'), P.click('#xk-download')]);
    assert(/^xay-kenh-ai-5-meo-giu-rau-tuoi-lau-du-lieu-gia\.(mp4|webm)$/.test(dl.suggestedFilename()), 'tên tệp: ' + dl.suggestedFilename());
    const saved = path.join(SHOTS, `${THEME}-video-tai-ve-gia.bin`);
    await dl.saveAs(saved);
    has(fs.readFileSync(saved, 'utf8'), 'video gia', 'nội dung tệp giả');
  });
  await shot(P, '1440-b4');
  await step('B4: đổi tên kênh sau khi dựng → nhắc "Dựng lại", con trỏ vẫn ở ô đang gõ', async () => {
    await P.fill('#xk-brand', 'Bếp Nhà Lan 2');
    await P.waitForSelector('#xk-stale');
    eq(await P.evaluate(() => document.activeElement?.id), 'xk-brand', 'con trỏ');
    has(await P.locator('#xk-render').innerText(), 'Dựng lại', 'nút');
  });

  await step('B5: chú thích + hashtag, nút Chép, tải video, 5 nút mở trang đăng, dòng giải thích', async () => {
    await P.click('#xk-next-4');
    await waitStep(P, 5);
    const v = await P.locator('#xk-post').inputValue();
    has(v, SCRIPT.caption, 'chú thích');
    has(v, '#meobep #rautuoi #nautan', 'hashtag');
    await P.locator('.xk-copy .copy-btn').click();
    await P.waitForFunction(() => /Đã chép/.test(document.querySelector('.xk-copy .copy-btn')?.textContent || ''));
    const clip = await P.evaluate(() => navigator.clipboard.readText().catch(() => ''));
    has(clip, '#rautuoi', 'bộ nhớ tạm');
    const links = await P.$$eval('.xk-platform', (as) => as.map((a) => [a.dataset.platform, a.getAttribute('href'), a.target, a.rel]));
    eq(JSON.stringify(links.map((l) => l[1])), JSON.stringify(['https://www.tiktok.com/upload', 'https://studio.youtube.com', 'https://www.facebook.com/reels/create', 'https://www.instagram.com', 'https://www.threads.net']), 'đường dẫn');
    assert(links.every((l) => l[2] === '_blank' && l[3].includes('noopener')), 'mở thẻ mới an toàn');
    has(await P.locator('#xk-autopost').innerText(), 'Đăng tự động thẳng lên 5 nền tảng', 'giải thích');
    eq(await P.locator('#xk-download5').count(), 1, 'nút tải ở bước 5');
  });
  await shot(P, '1440-b5');

  await step('bàn phím: Tab tới thanh bước có viền chọn rõ', async () => {
    await P.focus('#xk-reset');
    await P.keyboard.press('Tab');
    const f = await P.evaluate(() => {
      const a = document.activeElement;
      const cs = getComputedStyle(a);
      return { cls: a.className, style: cs.outlineStyle, width: cs.outlineWidth };
    });
    has(f.cls, 'xk-step', 'đang ở nút bước');
    assert(f.style !== 'none' && parseFloat(f.width) >= 2, 'viền chọn: ' + JSON.stringify(f));
    await P.keyboard.press('Enter');
    await waitStep(P, 1);
  });
  await P.locator('.xk-step[data-step="1"]').screenshot({ path: path.join(SHOTS, `${THEME}-1440-vien-chon-ban-phim.png`) }).catch(() => {});

  await step('tải lại trang: bản nháp còn (bước, kịch bản, hình kho đã chọn)', async () => {
    await P.locator('.xk-step[data-step="3"]').click();
    await waitStep(P, 3);
    await P.reload();
    await waitStep(P, 3);
    await P.waitForFunction(() => document.querySelectorAll('.xk-mcard .xk-preview img').length >= 3, null, { timeout: 10000 });
    has(await P.locator('.xk-mcard').first().locator('.xk-credit').innerText(), 'Tác giả 3', 'hình đã chọn còn');
    await P.locator('.xk-step[data-step="2"]').click();
    eq(await P.locator('#xk-sc-0').inputValue(), 'Mẹo một (đã sửa): bọc rau bằng khăn giấy.', 'chữ đã sửa còn');
  });

  /* ===== Ca 3: từng mã lỗi ===== */
  const EXPECT = {
    auth: ['Phiên đăng nhập đã hết hạn', 'Tải lại trang'],
    nokey: ['chưa có key Xây kênh đang hoạt động', 'Liên hệ ADS-Nolimit'],
    quota: ['dùng hết lượt video của tháng này', 'Liên hệ ADS-Nolimit'],
    budget: ['Hệ thống tạm hết lượt tháng này, liên hệ ADS-Nolimit.', 'Liên hệ ADS-Nolimit'],
    bad: ['chưa hợp lệ', null],
    upstream: ['Dịch vụ AI đang trục trặc tạm thời', 'Thử lại'],
    off: ['đang được ADS-Nolimit cài đặt', null],
    busy: ['Đợi khoảng một phút', 'Thử lại'],
  };
  for (const [code, [text, action]] of Object.entries(EXPECT)) {
    await step(`lỗi "${code}" khi viết kịch bản → câu tiếng Việt đúng${action ? ` + "${action}"` : ''}`, async () => {
      station.errors.script = code;
      await P.locator('.xk-step[data-step="1"]').click();
      await waitStep(P, 1);
      await P.click('#xk-write');
      await P.locator('dialog.confirm-dialog button[type=submit]').click();
      await P.waitForSelector(`#xk-alert[data-code="${code}"]`, { timeout: 8000 });
      has(await alertText(P), text, 'câu báo');
      if (action) has(await P.locator('#xk-alert .xk-alert-actions').innerText(), action, 'hướng làm tiếp');
      eq(await P.locator('#xk-write').isDisabled(), false, 'nút mở lại sau lỗi');
      eq(await stageStep(P), '1', 'ở lại bước 1');
    });
    if (code === 'budget') await shot(P, '1440-loi-budget', false);
  }
  await step('lỗi "busy" rồi bấm "Thử lại" → viết lại được', async () => {
    delete station.errors.script;
    await P.locator('#xk-alert').getByRole('button', { name: 'Thử lại' }).click();
    await waitStep(P, 2);
  });
  await step('lỗi "quota" ở ảnh AI → câu riêng về lượt ảnh', async () => {
    station.errors.aiImage = 'quota';
    await P.locator('.xk-step[data-step="3"]').click();
    await waitStep(P, 3);
    await P.locator('.xk-mcard').first().locator('[data-ai]').click();
    await P.locator('dialog.confirm-dialog button[type=submit]').click();
    await P.waitForSelector('#xk-alert[data-code="quota"]');
    has(await alertText(P), 'hết lượt ảnh AI', 'câu báo');
    delete station.errors.aiImage;
  });
  await step('mạng lỗi (trạm không trả lời) → câu "Không kết nối được"', async () => {
    await P.route((u) => u.hostname.endsWith('.example') && u.pathname === '/exec', (r) => r.abort('internetdisconnected'));
    await P.click('#xk-listen');
    await P.waitForSelector('#xk-alert[data-code="net"]');
    has(await alertText(P), 'Không kết nối được', 'câu báo');
  });

  /* ===== Ca 4: 390 & 1440, không tràn ngang ở cả 5 bước ===== */
  await P.unrouteAll({ behavior: 'ignoreErrors' });
  await attachStation(P);
  for (const w of [390, 1440]) {
    await P.setViewportSize({ width: w, height: w < 600 ? 844 : 900 });
    for (const n of [1, 2, 3, 4, 5]) {
      await step(`${w}px bước ${n}: không tràn ngang`, async () => {
        await P.locator(`.xk-step[data-step="${n}"]`).click();
        await waitStep(P, n);
        await P.waitForTimeout(n === 3 ? 900 : 250);
        eq(await overflow(P), 0, 'tràn ngang (px)');
        const wide = await P.evaluate(() => [...document.querySelectorAll('#xk *')].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).map((e) => e.tagName + '.' + e.className).slice(0, 3));
        eq(wide.length, 0, 'phần tử vượt mép: ' + wide.join(', '));
      });
      if (w === 390) await shot(P, `390-b${n}`);
    }
  }

  /* ===== Ca 5: tiếng Anh ===== */
  await step('tiếng Anh (/en/account/#ai-studio): nhãn menu + chữ bước bằng tiếng Anh', async () => {
    await P.goto(BASE + '/en/account/#ai-studio');
    await P.waitForSelector('#acc-app:not([hidden])');
    await P.waitForSelector('#xk-stage');
    eq((await P.locator('.side-link[data-route="studio"] .side-link-text').innerText()).trim(), 'AI Channel Studio', 'menu');
    eq(await P.locator('#dash-title').innerText(), 'AI Channel Studio', 'tiêu đề');
    has(await P.locator('.xk-steps').innerText(), 'Images & voice', 'thanh bước');
    eq(await overflow(P), 0, 'tràn ngang');
  });
  await shot(P, '1440-en');

  await step('không lỗi JS / cảnh báo console', async () => {
    const bad = logs.filter((l) => /pageerror|\[error\]/i.test(l) && !/internetdisconnected|ERR_INTERNET_DISCONNECTED|Failed to load resource/i.test(l));
    eq(bad.length, 0, 'lỗi: ' + bad.join(' | '));
  });
  console.log('Lời gọi trạm:', JSON.stringify(station.calls.reduce((m, c) => ((m[c.action] = (m[c.action] || 0) + 1), m), {})));
  console.log('Console (mọi dòng):', logs.length ? '\n  ' + logs.join('\n  ') : 'không có');
  await browser.close();
  const bad = results.filter((r) => !r.ok);
  console.log(`KET QUA (${THEME}): ${results.length - bad.length}/${results.length} DAT`);
  process.exit(bad.length ? 1 : 0);
})();
