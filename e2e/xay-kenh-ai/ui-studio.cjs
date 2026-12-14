// E2E giao diện "Xây kênh AI" (#xay-kenh-ai). Chạy trong emulators:exec (xem e2e/pwa/README.md), web build với
//   PUBLIC_XKAI_ENDPOINT=https://trạm-giả.example/exec
// Mọi yêu cầu tới trạm bị chặn và trả lời GIẢ bằng page.route (không gọi mạng thật). Ảnh kho trả ảnh nhỏ giả.
// Bộ dựng video là bản THẬT (src/lib/studio/render.ts qua render-entry.ts). Âm thanh / ảnh / clip giả được TỰ TẠO lúc chạy:
//   giọng đọc = WAV 6 giây (Node), ảnh kho = PNG dọc 540×960 có nhiễu (Node, zlib), clip = WebM VP8 2 giây (ffmpeg nếu có).
// THEME=toi|sang. Ảnh chụp + video dựng ra: SHOTS_DIR (ghi rõ là dữ liệu giả).
const path = require('path');
const fs = require('fs');
const H = path.join(__dirname, '../pwa/');
const { SHOTS, setupContext, chromium, emu, signIn, watchConsole, step, assert, eq, has, results, FakeAuth, BASE } = require(H + 'harness.cjs');
const { seedGlobal } = require(H + 'seed.cjs');

const THEME = process.env.THEME === 'sang' ? 'sang' : 'toi';
const zlib = require('zlib');
const { execFileSync } = require('child_process');
const tinyPng = fs.readFileSync(path.join(__dirname, '../../public/favicon-32.png'));

/* ---------- Tự tạo âm thanh / ảnh / clip giả ---------- */
const AUDIO_SEC = 6;
const makeWav = (sec, rate = 44100) => {
  const n = Math.round(sec * rate);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const v = Math.sin(2 * Math.PI * (220 + 60 * Math.sin(2 * Math.PI * 0.5 * t)) * t) * 0.3 * (0.6 + 0.4 * Math.sin(2 * Math.PI * 3 * t));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  return buf;
};
const makePng = (w, h, seed) => {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  let x = seed * 2654435761 >>> 0;
  for (let y = 0; y < h; y++) {
    const o = y * (w * 3 + 1);
    for (let i = 0; i < w; i++) {
      x = (x * 1664525 + 1013904223) >>> 0;
      const noise = (x >>> 24) & 63;
      raw[o + 1 + i * 3] = Math.min(255, ((y / h) * 200 + seed * 40) % 256 + noise);
      raw[o + 2 + i * 3] = Math.min(255, (i / w) * 180 + noise);
      raw[o + 3 + i * 3] = Math.min(255, 120 + ((i + y) % 64) + noise);
    }
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
};
const WAV = makeWav(AUDIO_SEC);
const BIG = [0, 1, 2, 3].map((k) => makePng(540, 960, k + 1));
const THUMB = makePng(90, 160, 7);
let CLIP = null;
try {
  const out = path.join(SHOTS, 'clip-gia.webm');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=360x640:rate=30', '-t', '2', '-c:v', 'libvpx', '-b:v', '600k', '-an', out]);
  CLIP = fs.readFileSync(out);
} catch (e) {
  console.log('  (không tạo được clip bằng ffmpeg, chỉ dùng ảnh)', e.message.split('\n')[0]);
}
const ffprobe = (file) => {
  try {
    return JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], { encoding: 'utf8' }));
  } catch {
    return null;
  }
};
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
const SCRIPT12 = {
  ...SCRIPT,
  title: 'Mười hai cảnh (dữ liệu giả)',
  scenes: Array.from({ length: 12 }, (_, i) => ({ text: `Cảnh số ${i + 1}: một câu đọc ngắn để thử.`, keywords: [`topic${i + 1}`], imagePrompt: `scene ${i + 1}` })),
};
// Kịch bản tiếng Anh (video tiếng Anh, 15/12) — dữ liệu giả
const SCRIPT_EN = {
  title: 'Three ways to keep greens fresh (fake data)',
  hook: 'Do your greens wilt in two days?',
  scenes: [
    { text: 'Tip one: wrap them in a dry paper towel before chilling.', keywords: ['vegetables', 'paper towel'], imagePrompt: 'fresh vegetables wrapped in paper towel' },
    { text: 'Tip two: Mr. Lee never washes greens before storing them.', keywords: ['leafy greens'], imagePrompt: 'unwashed leafy greens in a fridge drawer' },
    { text: 'Tip three: keep herbs upright in a glass of water, like flowers.', keywords: ['herbs', 'glass of water'], imagePrompt: 'herbs in a glass of water' },
  ],
  cta: 'Follow for more kitchen tips every day!',
  caption: 'Keep your greens fresh all week with a few simple tricks.',
  hashtags: ['kitchentips', '#freshgreens'],
};
// Danh sách giọng trạm mới trả trong status (trạm cũ không có trường voices → station.voices = null)
const VOICES_ALL = ['vi-VN-Neural2-A', 'vi-VN-Neural2-D', 'vi-VN-Wavenet-A', 'vi-VN-Wavenet-B', 'vi-VN-Wavenet-C', 'vi-VN-Wavenet-D',
  'en-US-Neural2-F', 'en-US-Neural2-J', 'en-US-Neural2-C', 'en-US-Neural2-D', 'en-US-Wavenet-F', 'en-US-Wavenet-D',
  'en-GB-Neural2-A', 'en-GB-Neural2-B', 'en-GB-Wavenet-A', 'en-GB-Wavenet-B'];
// enforce = trạm giả áp giới hạn THẬT 20 yêu cầu/phút/người (cửa sổ trượt 60 giây) và trả 'busy' khi vượt
const station = { fetched: [], broken: [], calls: [], errors: {}, delay: {}, ready: { script: true, tts: true, stock: true, aiImage: true }, used: 3, script: SCRIPT, enforce: false, times: [], busyHits: 0, voices: null };
const maxPerMinute = (ts) => ts.reduce((m, t, i) => Math.max(m, ts.filter((u) => u >= t && u - t < 60000).length), 0);
const ok = (route, obj, ms = 0) =>
  new Promise((r) => setTimeout(r, ms)).then(() =>
    route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(obj) }),
  );
const stockItems = (q, kind, page) =>
  Array.from({ length: 6 }, (_, i) => ({
    id: `${page}${i}`,
    kind: kind === 'video' ? 'video' : 'photo',
    // web chỉ nhận ảnh/clip từ images.pexels.com / videos.pexels.com (https) — trạm giả trả đúng máy chủ đó, page.route chặn trả lời giả
    src: kind === 'video' ? `https://videos.pexels.com/video-files/${encodeURIComponent(q)}/${kind}-${page}-${i}.webm` : `https://images.pexels.com/photos/${encodeURIComponent(q)}/${kind}-${page}-${i}.png`,
    thumb: `https://images.pexels.com/photos/${encodeURIComponent(q)}/thumb-${page}-${i}.png`,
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
      const at = Date.now();
      station.calls.push({ ct: req.headers()['content-type'] || '', method: req.method(), at, ...body });
      if (station.enforce) {
        station.times = station.times.filter((t) => at - t < 60000);
        if (station.times.length >= 20) {
          station.busyHits += 1;
          return ok(route, { ok: false, code: 'busy' });
        }
        station.times.push(at);
      }
      const err = station.errors[body.action];
      if (err) return ok(route, { ok: false, code: err }, station.delay[body.action] || 0);
      const ms = station.delay[body.action] || 0;
      switch (body.action) {
        case 'status':
          return ok(route, { ok: true, quota: { month: '2026-12', used: station.used, limit: 30 }, ready: station.ready, ...(station.voices ? { voices: station.voices } : {}) }, ms);
        case 'script':
          station.used += 1;
          return ok(route, { ok: true, script: station.script }, ms);
        case 'stock':
          return ok(route, { ok: true, items: body.kind === 'video' && !CLIP ? [] : stockItems(body.query, body.kind, body.page) }, ms);
        case 'tts':
          // hợp đồng ghi audio/mpeg; bộ dựng dùng decodeAudioData nên WAV tự tạo vẫn giải mã được
          return ok(route, { ok: true, audio: WAV.toString('base64'), mime: 'audio/mpeg' }, ms);
        case 'aiImage':
          return ok(route, { ok: true, image: makePng(540, 960, 9).toString('base64'), mime: 'image/png' }, ms);
        default:
          return ok(route, { ok: false, code: 'bad' });
      }
    },
  );
  await page.route(
    (u) => u.hostname === 'images.pexels.com' || u.hostname === 'videos.pexels.com' || u.hostname === 'evil.example',
    (route) => {
      const p = new URL(route.request().url()).pathname;
      const cors = { 'access-control-allow-origin': '*' };
      station.fetched.push(route.request().url());
      // ảnh hỏng cố ý (ca cảnh không tải được hình): ảnh lớn của từ khóa trong station.broken trả 404, ảnh nhỏ vẫn có
      if (!p.includes('/thumb-') && station.broken.some((q) => p.includes(`/${q}/`))) return route.fulfill({ status: 404, headers: cors, body: 'not found' });
      if (p.endsWith('.webm') && CLIP) return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'video/webm' }, body: CLIP });
      if (p.includes('/thumb-')) return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'image/png' }, body: THUMB });
      const k = Number((p.match(/-(\d)\.png$/) || [0, 0])[1]) % BIG.length;
      return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'image/png' }, body: BIG[k] });
    },
  );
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
      const kid = `AINO-XKAI-TEST-${String(fake.users.size).padStart(4, '0')}`; // mỗi khách một key riêng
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
    if (CLIP) await card2.locator('select').selectOption('video');
    await card2.locator('form button[type=submit]').click();
    await P.waitForFunction(() => document.querySelectorAll('.xk-mcard')[1]?.getAttribute('aria-busy') === 'false');
    eq(calls('stock').at(-1).query, 'kitchen sink', 'tìm từ khóa mới');
    await P.locator('.xk-mcard').nth(1).getByRole('button', { name: 'Hình khác' }).click();
    await P.waitForFunction(() => document.querySelectorAll('.xk-mcard')[1]?.getAttribute('aria-busy') === 'false');
    eq(calls('stock').at(-1).page, 2, 'trang 2');
    if (CLIP) {
      eq(calls('stock').at(-1).kind, 'video', 'tìm clip');
      await P.locator('.xk-mcard').nth(1).locator('.xk-thumb').first().click();
      has(await P.locator('.xk-mcard').nth(1).locator('.xk-credit').innerText(), 'Clip: Tác giả 1', 'cảnh 2 dùng clip');
    }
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

  await step('B4: tùy chọn tên kênh + phụ đề; KHÔNG còn dòng "bộ dựng giả"; dựng (thật) có tiến độ, Hủy được', async () => {
    await P.click('#xk-next-3');
    await waitStep(P, 4);
    await P.fill('#xk-brand', 'Bếp Nhà Lan');
    eq(await P.locator('#xk-sub').isChecked(), true, 'phụ đề mặc định bật');
    has(await P.locator('.xk-notes').innerText(), 'Nội dung tạo bằng AI', 'nhãn AI');
    eq(await P.locator('.xk-stub').count(), 0, 'dòng cảnh báo bộ dựng giả');
    assert(!(await P.locator('#xk-stage').innerText()).includes('Bản thử nội bộ'), 'còn chữ bản thử nội bộ');
    await P.click('#xk-render');
    await P.waitForSelector('#xk-progress');
    eq(await P.locator('.xk-step[data-step="3"]').isDisabled(), true, 'đang dựng: khóa thanh bước');
    await P.waitForFunction(() => /%/.test(document.querySelector('#xk-progress-label')?.textContent || ''), null, { timeout: 30000 });
    await P.click('#xk-cancel');
    await P.waitForFunction(() => /Đã hủy dựng video/.test(document.querySelector('#xk-alert')?.textContent || ''), null, { timeout: 30000 });
    eq(await P.locator('video.xk-video').count(), 0, 'hủy thì không có video');
    eq(await P.locator('#xk-progress').count(), 0, 'thanh tiến độ đã tắt');
    eq(calls('tts').length, 2, 'giọng đã có trong bộ nhớ, không gọi tts lại');
  });
  await step('B4: dựng THẬT xong → tệp mp4/webm > 100 KB, phát lại 1080×1920, dài ≈ âm thanh; "Tải video" tải được', async () => {
    const t0 = Date.now();
    await P.click('#xk-render');
    await P.waitForSelector('#xk-progress');
    await P.waitForFunction(() => Number(document.querySelector('#xk-progress')?.value) >= 20, null, { timeout: 60000 }).catch(() => {});
    await P.screenshot({ path: path.join(SHOTS, `${THEME}-1440-b4-dang-dung.png`), fullPage: true });
    await P.waitForSelector('video.xk-video', { timeout: 180000 });
    const took = (Date.now() - t0) / 1000;
    has(await alertText(P), 'Video đã xong', 'báo xong');
    const info = await P.evaluate(async () => {
      const v = document.querySelector('video.xk-video');
      const b = await (await fetch(v.src)).blob();
      const meta = () => new Promise((res, rej) => {
        if (v.readyState >= 1) return res();
        v.addEventListener('loadedmetadata', () => res(), { once: true });
        v.addEventListener('error', () => rej(new Error('video error ' + (v.error && v.error.code))), { once: true });
        setTimeout(() => rej(new Error('hết giờ chờ metadata')), 15000);
      });
      await meta();
      let d = v.duration;
      if (!Number.isFinite(d)) {
        v.currentTime = 1e9;
        await new Promise((r) => v.addEventListener('timeupdate', r, { once: true }));
        d = v.duration;
      }
      // phát thử một đoạn: thời gian phải chạy
      v.muted = true;
      v.currentTime = 0;
      await v.play().catch(() => {});
      await new Promise((r) => setTimeout(r, 700));
      const played = v.currentTime;
      v.pause();
      return { type: b.type, size: b.size, d, w: v.videoWidth, h: v.videoHeight, played };
    });
    console.log(`      video: ${info.type}, ${(info.size / 1024).toFixed(0)} KB, ${info.d.toFixed(2)} s, ${info.w}×${info.h}, phát tới ${info.played.toFixed(2)} s, dựng mất ${took.toFixed(1)} s`);
    assert(info.type === 'video/mp4' || info.type === 'video/webm', 'mime: ' + info.type);
    assert(info.size > 100 * 1024, 'kích thước: ' + info.size);
    eq(`${info.w}x${info.h}`, '1080x1920', 'khung hình');
    assert(Math.abs(info.d - AUDIO_SEC) <= 0.5, `thời lượng ${info.d} ≠ ${AUDIO_SEC} ±0,5`);
    assert(info.played > 0.2, 'phát lại không chạy: ' + info.played);
    const ext = info.type === 'video/mp4' ? 'mp4' : 'webm';
    const [dl] = await Promise.all([P.waitForEvent('download'), P.click('#xk-download')]);
    eq(dl.suggestedFilename(), `xay-kenh-ai-5-meo-giu-rau-tuoi-lau-du-lieu-gia.${ext}`, 'tên tệp');
    const saved = path.join(SHOTS, `${THEME}-video-du-lieu-gia.${ext}`);
    await dl.saveAs(saved);
    assert(fs.statSync(saved).size === info.size, 'tệp tải về khác kích thước');
    const fp = ffprobe(saved);
    if (fp) {
      const vs = fp.streams.find((x) => x.codec_type === 'video');
      const as = fp.streams.find((x) => x.codec_type === 'audio');
      console.log(`      ffprobe: ${vs && vs.codec_name} ${vs && vs.width}×${vs && vs.height} + ${as && as.codec_name}, ${fp.format.duration} s → ${saved}`);
      assert(vs && as, 'ffprobe: thiếu hình hoặc tiếng');
      // Q4: tiếng ra Opus thì phải có ghi chú nên dùng Chrome/Edge trên Windows/macOS; AAC thì không
      const opusNote = await P.locator('#xk-opus').count();
      eq(opusNote, as && as.codec_name === 'opus' ? 1 : 0, `ghi chú Opus (tiếng ${as && as.codec_name})`);
      assert(Math.abs(Number(fp.format.duration) - AUDIO_SEC) <= 0.5, 'ffprobe thời lượng ' + fp.format.duration);
    }
    const warn = logs.filter((l) => /Không tải được hình của cảnh/.test(l));
    eq(warn.length, 0, 'cảnh hỏng hình (kể cả clip): ' + warn.join(' | '));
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

  await step('tải lại trang: bản nháp còn (bước, kịch bản, hình kho đã chọn, ảnh AI không phải tạo lại)', async () => {
    const aiBefore = calls('aiImage').length;
    await P.locator('.xk-step[data-step="3"]').click();
    await waitStep(P, 3);
    await P.reload();
    try {
      await waitStep(P, 3);
    } catch (e) {
      await P.screenshot({ path: path.join(SHOTS, `${THEME}-loi-tai-lai.png`), fullPage: true });
      console.log('      [chẩn đoán] console:', logs.slice(-8).join(' | '), '| hash:', await P.evaluate(() => location.hash + ' ' + (document.querySelector('[data-view="studio"]')?.innerText || '').slice(0, 200)));
      throw e;
    }
    await P.waitForFunction(() => document.querySelectorAll('.xk-mcard .xk-preview img').length >= 3, null, { timeout: 10000 });
    has(await P.locator('.xk-mcard').first().locator('.xk-credit').innerText(), 'Tác giả 3', 'hình đã chọn còn');
    await P.waitForFunction(() => document.querySelectorAll('.xk-mcard')[2]?.querySelector('.xk-preview img')?.getAttribute('src')?.startsWith('blob:'), null, { timeout: 8000 });
    has(await P.locator('.xk-mcard').nth(2).locator('.xk-credit').innerText(), 'Ảnh tạo bằng AI', 'ảnh AI còn sau tải lại');
    eq(calls('aiImage').length, aiBefore, 'không gọi lại aiImage');
    const dims = await P.evaluate(() => { const i = document.querySelectorAll('.xk-mcard')[2].querySelector('.xk-preview img'); return i.complete ? [i.naturalWidth, i.naturalHeight] : null; });
    eq(JSON.stringify(dims), '[540,960]', 'ảnh AI đọc lại từ IndexedDB đúng ảnh');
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

  /* ===== Ca 6: kịch bản 12 cảnh, trạm áp giới hạn 20 yêu cầu/phút ===== */
  const C = await mk('muoi-hai-canh@example.com', 1440, true);
  // máy "yếu" (RAM 2 GB) + ghi lại mỗi lần tạo AudioContext có đang trong cú bấm của người dùng không
  await C.ctx.addInitScript(() => {
    try {
      Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 2, configurable: true });
    } catch {}
    const O = window.AudioContext;
    window.__acLog = [];
    if (O)
      window.AudioContext = class extends O {
        constructor(...a) {
          super(...a);
          window.__acLog.push({ gesture: !!(navigator.userActivation && navigator.userActivation.isActive), at: performance.now() });
        }
      };
  });
  const Q = C.page;
  await attachStation(Q);
  await signIn(Q, C.u.email, 'pass-12345', '/tai-khoan/');
  await Q.waitForSelector('#acc-app:not([hidden])');
  station.script = SCRIPT12;
  station.enforce = true;
  station.times = [];
  station.busyHits = 0;
  const t12 = Date.now();
  const since = () => station.calls.filter((c) => c.at >= t12);
  await Q.evaluate(() => (location.hash = 'xay-kenh-ai'));
  await step('12 cảnh: bước 3 tự tìm đủ 12 cảnh tuần tự, không lần nào bị trạm báo busy, ≤ 20 yêu cầu/phút', async () => {
    await waitStep(Q, 1);
    await Q.fill('#xk-topic', 'Thử 12 cảnh');
    await Q.click('#xk-write');
    await waitStep(Q, 2);
    eq(await Q.locator('.xk-scene').count(), 12, 'số cảnh');
    eq(await Q.locator('#xk-add').isDisabled(), true, 'đủ 12 cảnh: khóa nút thêm');
    await Q.click('#xk-next-2');
    await waitStep(Q, 3);
    await Q.waitForFunction(() => document.querySelectorAll('.xk-mcard .xk-preview img').length === 12, null, { timeout: 60000 });
    const st = since().filter((c) => c.action === 'stock');
    eq(st.length, 12, 'số lời gọi stock');
    // tuần tự: lời gọi sau chỉ bắt đầu khi lời trước đã có kết quả (không chồng nhau) — kiểm qua thứ tự từ khóa
    eq(st.map((c) => c.query).join(','), Array.from({ length: 12 }, (_, i) => `topic${i + 1}`).join(','), 'thứ tự');
    eq(station.busyHits, 0, 'số lần busy');
    const m = maxPerMinute(since().map((c) => c.at));
    assert(m <= 20, 'nhiều nhất trong 60 giây: ' + m);
    console.log(`      lượt 1: ${since().length} lời gọi, nhiều nhất ${m}/60 giây`);
  });
  await shot(Q, '1440-12-canh-b3');
  await step('12 cảnh: đổi từ khóa cả 12 cảnh ngay trong phút đó → tìm hình tự giãn nhịp, vẫn không busy, ≤ 20 yêu cầu/phút', async () => {
    await Q.locator('.xk-step[data-step="2"]').click();
    await waitStep(Q, 2);
    for (let i = 0; i < 12; i++) await Q.fill(`#xk-kw-${i}`, `doi${i + 1}`);
    const t2 = Date.now();
    await Q.click('#xk-next-2');
    await waitStep(Q, 3);
    await Q.waitForFunction(() => {
      const cards = [...document.querySelectorAll('.xk-mcard')];
      return cards.length === 12 && cards.every((c) => c.querySelector('input[type=search]')?.value.startsWith('doi') && c.querySelectorAll('.xk-thumb').length > 0 && c.getAttribute('aria-busy') === 'false');
    }, null, { timeout: 150000, polling: 1000 });
    const took = (Date.now() - t2) / 1000;
    const st = since().filter((c) => c.action === 'stock');
    eq(st.length, 24, 'tổng lời gọi stock');
    eq(station.busyHits, 0, 'số lần busy');
    const m = maxPerMinute(since().map((c) => c.at));
    assert(m <= 20, 'nhiều nhất trong 60 giây: ' + m);
    assert(took > 20, 'tìm hình không giãn nhịp (xong sau ' + took + ' giây)');
    console.log(`      lượt 2: xong sau ${took.toFixed(0)} giây, tổng ${since().length} lời gọi, nhiều nhất ${m}/60 giây`);
  });
  station.enforce = false;
  await step('máy yếu (RAM ≤ 4 GB): bước 4 mặc định 720×1280, có chọn 1080×1920', async () => {
    await Q.locator('.xk-step[data-step="4"]').click();
    await waitStep(Q, 4);
    eq(await Q.locator('input[name="xk-res"][value="720"]').isChecked(), true, '720 được chọn sẵn');
    eq(await Q.locator('input[name="xk-res"][value="1080"]').count(), 1, 'có lựa chọn 1080');
  });
  await step('ảnh cảnh 2 và 5 tải lỗi → video vẫn ra (720×1280) nhưng báo "Cảnh 2, 5 không tải được hình…", không báo "xong" trơn; AudioContext tạo trong cú bấm', async () => {
    station.broken = ['topic2', 'topic5']; // hình đang dùng của cảnh 2 và 5 (chọn từ lượt tìm đầu)
    await Q.evaluate(() => (window.__acLog.length = 0));
    await Q.click('#xk-render');
    await Q.waitForSelector('video.xk-video', { timeout: 240000 });
    const ac = await Q.evaluate(() => window.__acLog);
    assert(ac.length >= 1 && ac[0].gesture === true, 'AudioContext đầu tiên phải tạo trong cú bấm: ' + JSON.stringify(ac));
    const dims = await Q.evaluate(async () => {
      const v = document.querySelector('video.xk-video');
      if (v.readyState < 1) await new Promise((r, j) => { v.addEventListener('loadedmetadata', r, { once: true }); setTimeout(() => j(new Error('metadata')), 15000); });
      return `${v.videoWidth}x${v.videoHeight}`;
    });
    eq(dims, '720x1280', 'khung hình máy yếu');
    const t = await alertText(Q);
    has(t, 'Cảnh 2, 5 không tải được hình', 'cảnh báo');
    assert(!/^Video đã xong \(\d+ giây\)\.$/.test(t.trim()), 'chỉ báo "xong" trơn: ' + t);
    has(await Q.locator('#xk-failed').innerText(), 'Cảnh 2, 5', 'ghi chú cạnh video');
    station.broken = [];
  });
  await shot(Q, '1440-canh-hong-hinh');
  station.script = SCRIPT;

  /* ===== Ca 8: video tiếng Anh (15/12) — bản nháp cũ không có lang, trạm cũ / trạm mới ===== */
  const D = await mk('video-tieng-anh@example.com', 1440, true);
  const R = D.page;
  await attachStation(R);
  await signIn(R, D.u.email, 'pass-12345', '/tai-khoan/');
  await R.waitForSelector('#acc-app:not([hidden])');
  const opts = (sel) => R.$$eval(`${sel} option`, (os) => os.map((o) => o.value));
  // ảnh khung nhìn (không cả trang) đặt phần cần xem gần mép trên — cho báo cáo
  const viewShot = async (name, sel) => {
    await R.evaluate((q) => { const e = document.querySelector(q); if (e) window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 90); }, sel);
    await R.waitForTimeout(250);
    await shot(R, name, false);
  };
  const langOpen = async () => {
    await R.locator('.xk-step[data-step="1"]').click();
    await waitStep(R, 1);
  };
  await step('bản nháp CŨ (không có lang) + trạm cũ (status không có voices): vẫn mở đúng bước 2, ngôn ngữ = Tiếng Việt, giọng cũ giữ nguyên', async () => {
    station.voices = null;
    station.script = SCRIPT;
    // bản nháp kiểu bản đang chạy trên web (50e5aa3): không có trường lang
    await R.evaluate(([uid, sc]) => localStorage.setItem(`adsnl-xkai-draft-v1:${uid}`, JSON.stringify({ v: 1, step: 2, topic: 'Bản nháp cũ', source: '', style: 'tips', lengthSec: 30, voice: 'vi-VN-Wavenet-B', rate: 1, script: sc, brandName: '', res: 0, subtitle: true, postText: '' })), [D.u.uid, SCRIPT]);
    await R.evaluate(() => (location.hash = 'xay-kenh-ai'));
    await waitStep(R, 2);
    eq(await R.locator('#xk-hook').inputValue(), SCRIPT.hook, 'kịch bản của bản nháp cũ');
    await R.waitForFunction(() => /Còn \d+\/30/.test(document.querySelector('#xk-quota')?.textContent || ''), null, { timeout: 8000 });
    await langOpen();
    eq(await R.locator('#xk-lang-vi').isChecked(), true, 'Tiếng Việt được chọn');
    eq(await R.locator('#xk-lang-en').isDisabled(), true, 'trạm cũ chưa có giọng tiếng Anh: khóa English');
    has(await R.locator('#xk-lang-note').innerText(), 'English', 'ghi chú vì sao khóa');
    const v = await opts('#xk-voice');
    assert(v.length === 6 && v.every((x) => x.startsWith('vi-VN-')), 'giọng: ' + v.join(','));
    eq(await R.locator('#xk-voice').inputValue(), 'vi-VN-Wavenet-B', 'giọng cũ giữ nguyên');
    await R.click('#xk-write');
    await R.locator('dialog.confirm-dialog button[type=submit]').click();
    await waitStep(R, 2);
    eq(calls('script').at(-1).lang, 'vi', 'gửi lang vi');
    eq(calls('script').at(-1).topic, 'Bản nháp cũ', 'chủ đề cũ');
  });
  await step('trạm mới (status có voices): chọn English → chỉ thấy giọng tiếng Anh, chọn sẵn giọng mặc định hợp lệ; báo kịch bản hiện có là tiếng Việt', async () => {
    station.voices = VOICES_ALL;
    await R.reload();
    await waitStep(R, 2);
    await langOpen();
    await R.waitForFunction(() => !document.querySelector('#xk-lang-en')?.disabled, null, { timeout: 8000 });
    await R.locator('label[for="xk-lang-en"]').click();
    eq(await R.locator('#xk-lang-en').isChecked(), true, 'English được chọn');
    const v = await opts('#xk-voice');
    assert(v.length === 10 && v.every((x) => /^en-(US|GB)-/.test(x)), 'giọng: ' + v.join(','));
    eq(await R.locator('#xk-voice').inputValue(), 'en-US-Neural2-F', 'giọng mặc định tiếng Anh');
    has(await R.locator('#xk-voice option:checked').innerText(), 'Giọng nữ', 'nhãn giới tính');
    has(await R.locator('#xk-lang-mismatch').innerText(), 'tiếng Việt', 'báo kịch bản hiện có khác ngôn ngữ');
    eq(await R.evaluate(() => document.activeElement?.id), 'xk-lang-en', 'con trỏ ở lựa chọn ngôn ngữ');
    eq(await overflow(R), 0, 'tràn ngang');
  });
  await shot(R, '1440-b1-en');
  await viewShot('1440-b1-en-khung', '.xk-lang');
  await R.setViewportSize({ width: 390, height: 844 });
  await step('390px bước 1 (English): không tràn ngang', async () => {
    await R.waitForTimeout(250);
    eq(await overflow(R), 0, 'tràn ngang (px)');
  });
  await shot(R, '390-b1-en');
  await viewShot('390-b1-en-khung', '.xk-lang');
  await R.setViewportSize({ width: 1440, height: 900 });
  await step('English: viết kịch bản gửi lang "en"; bước 2 ước tính theo nhịp tiếng Anh', async () => {
    station.script = SCRIPT_EN;
    await R.fill('#xk-topic', 'Giữ rau tươi (khách gõ tiếng Việt)');
    await R.click('#xk-write');
    await R.locator('dialog.confirm-dialog button[type=submit]').click();
    await waitStep(R, 2);
    const c = calls('script').at(-1);
    eq(c.lang, 'en', 'lang');
    eq(c.topic, 'Giữ rau tươi (khách gõ tiếng Việt)', 'topic');
    eq(await R.locator('#xk-hook').inputValue(), SCRIPT_EN.hook, 'hook tiếng Anh');
  });
  await step('English: bước giọng đọc chỉ có giọng tiếng Anh; nghe thử gửi giọng EN; đổi sang giọng Anh-Anh', async () => {
    await R.click('#xk-next-2');
    await waitStep(R, 3);
    await R.waitForSelector('#xk-voice3');
    const v = await opts('#xk-voice3');
    assert(v.length === 10 && v.every((x) => /^en-(US|GB)-/.test(x)), 'giọng: ' + v.join(','));
    eq(await R.locator('#xk-voice3').inputValue(), 'en-US-Neural2-F', 'giọng đang chọn');
    has(await R.locator('#xk-voicebox').innerText(), 'tiếng Anh', 'ghi chú ngôn ngữ giọng');
    const n0 = calls('tts').length;
    await R.click('#xk-listen');
    await R.waitForSelector('audio.xk-audio', { timeout: 8000 });
    eq(calls('tts').length, n0 + 1, 'gọi tts');
    eq(calls('tts').at(-1).voice, 'en-US-Neural2-F', 'giọng gửi trạm');
    has(calls('tts').at(-1).text, SCRIPT_EN.hook, 'đọc kịch bản tiếng Anh');
    await R.selectOption('#xk-voice3', 'en-GB-Wavenet-B');
    has(await R.locator('#xk-voice3 option:checked').innerText(), 'Anh', 'nhãn giọng Anh-Anh');
    await R.click('#xk-listen');
    await R.waitForSelector('audio.xk-audio');
    eq(calls('tts').at(-1).voice, 'en-GB-Wavenet-B', 'giọng mới');
    eq(await overflow(R), 0, 'tràn ngang');
  });
  await R.waitForFunction(() => document.querySelectorAll('.xk-mcard .xk-preview img').length === 3, null, { timeout: 15000 }).catch(() => {});
  await shot(R, '1440-b3-en');
  await viewShot('1440-b3-en-khung', '#xk-voicebox');
  await R.setViewportSize({ width: 390, height: 844 });
  await step('390px bước giọng đọc (English): không tràn ngang', async () => {
    await R.waitForTimeout(400);
    eq(await overflow(R), 0, 'tràn ngang (px)');
    const wide = await R.evaluate(() => [...document.querySelectorAll('#xk *')].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).map((e) => e.tagName + '.' + e.className).slice(0, 3));
    eq(wide.length, 0, 'phần tử vượt mép: ' + wide.join(', '));
  });
  await shot(R, '390-b3-en');
  await viewShot('390-b3-en-khung', '#xk-voicebox');
  await R.locator('#xk-voicebox').screenshot({ path: path.join(SHOTS, `${THEME}-390-giong-en.png`) }).catch(() => {});
  await R.setViewportSize({ width: 1440, height: 900 });
  await step('English: bước 4 ghi nhãn "AI-generated content" cho video tiếng Anh', async () => {
    await R.locator('.xk-step[data-step="4"]').click();
    await waitStep(R, 4);
    has(await R.locator('.xk-notes').innerText(), 'AI-generated content', 'nhãn AI tiếng Anh');
  });
  await step('tải lại trang: bản nháp giữ lang "en" và giọng EN đã chọn', async () => {
    await R.reload();
    await waitStep(R, 4);
    await R.locator('.xk-step[data-step="3"]').click();
    await waitStep(R, 3);
    await R.waitForSelector('#xk-voice3');
    eq(await R.locator('#xk-voice3').inputValue(), 'en-GB-Wavenet-B', 'giọng sau tải lại');
    await langOpen();
    eq(await R.locator('#xk-lang-en').isChecked(), true, 'English sau tải lại');
    const saved = await R.evaluate((uid) => JSON.parse(localStorage.getItem(`adsnl-xkai-draft-v1:${uid}`) || '{}'), D.u.uid);
    eq(saved.lang, 'en', 'bản nháp lưu lang');
  });
  await step('đổi lại Tiếng Việt: giọng về mặc định tiếng Việt hợp lệ, chỉ thấy giọng vi-VN; viết kịch bản gửi lang "vi"', async () => {
    await R.locator('label[for="xk-lang-vi"]').click();
    const v = await opts('#xk-voice');
    assert(v.length === 6 && v.every((x) => x.startsWith('vi-VN-')), 'giọng: ' + v.join(','));
    eq(await R.locator('#xk-voice').inputValue(), 'vi-VN-Neural2-A', 'giọng mặc định tiếng Việt');
    has(await R.locator('#xk-lang-mismatch').innerText(), 'tiếng Anh', 'báo kịch bản hiện có là tiếng Anh');
    station.script = SCRIPT;
    await R.click('#xk-write');
    await R.locator('dialog.confirm-dialog button[type=submit]').click();
    await waitStep(R, 2);
    eq(calls('script').at(-1).lang, 'vi', 'lang');
    await R.click('#xk-next-2');
    await waitStep(R, 3);
    await R.waitForSelector('#xk-voice3');
    const v3 = await opts('#xk-voice3');
    assert(v3.every((x) => x.startsWith('vi-VN-')), 'giọng bước 3: ' + v3.join(','));
  });
  await step('trạm cũ + bản nháp đang chọn English: không gửi kịch bản (tránh mất lượt), báo rõ', async () => {
    await langOpen();
    await R.locator('label[for="xk-lang-en"]').click();
    station.voices = null;
    await R.reload();
    await waitStep(R, 1);
    await R.waitForFunction(() => /Còn \d+\/30/.test(document.querySelector('#xk-quota')?.textContent || ''), null, { timeout: 8000 });
    eq(await R.locator('#xk-lang-en').isDisabled(), true, 'English bị khóa');
    const n0 = calls('script').length;
    eq(await R.locator('#xk-write').isDisabled(), true, 'nút viết bị khóa khi English chưa sẵn sàng');
    eq(calls('script').length, n0, 'không gọi script');
    await R.locator('label[for="xk-lang-vi"]').click();
    eq(await R.locator('#xk-write').isDisabled(), false, 'chọn lại Tiếng Việt thì viết được');
    station.voices = VOICES_ALL;
  });
  await step('kho Pexels tắt (ready.stock = false): dòng dẫn bước 3 bảo bấm "Tạo ảnh AI" từng cảnh, không nói Pexels; hộp xác nhận ảnh AI bỏ câu "Pexels miễn phí"', async () => {
    station.ready = { ...station.ready, stock: false };
    await R.reload();
    await R.waitForSelector('#xk-stage');
    await R.waitForFunction(() => /Còn \d+\/30/.test(document.querySelector('#xk-quota')?.textContent || ''), null, { timeout: 8000 });
    await R.locator('.xk-step[data-step="3"]').click();
    await waitStep(R, 3);
    await R.waitForFunction(() => /Tạo ảnh AI/.test(document.querySelector('#xk-stage .panel-lead')?.textContent || ''), null, { timeout: 8000 });
    const lead = await R.locator('#xk-stage .panel-lead').innerText();
    has(lead, 'từng cảnh', 'dòng dẫn');
    has(lead, '1 lượt ảnh', 'dòng dẫn nói tốn lượt');
    assert(!/Pexels/.test(lead), 'dòng dẫn còn nhắc Pexels: ' + lead);
    eq(await R.locator('.xk-pexels').count(), 0, 'dòng nguồn Pexels chung');
    await R.locator('.xk-mcard').first().locator('[data-ai]').click();
    await R.waitForSelector('dialog.confirm-dialog');
    const body = await R.locator('dialog.confirm-dialog').innerText();
    has(body, '1 lượt ảnh', 'hộp xác nhận báo tốn lượt');
    assert(!/Pexels/.test(body), 'hộp xác nhận còn nhắc Pexels: ' + body);
    await R.locator('dialog.confirm-dialog button.btn-ghost').click();
  });
  await shot(R, '1440-b3-kho-tat');
  await step('kho Pexels BẬT lại: dòng dẫn + hộp xác nhận như cũ (có Pexels)', async () => {
    station.ready = { ...station.ready, stock: true };
    await R.reload();
    await waitStep(R, 3);
    await R.waitForFunction(() => /Pexels/.test(document.querySelector('#xk-stage .panel-lead')?.textContent || ''), null, { timeout: 8000 });
    await R.locator('.xk-mcard').first().locator('[data-ai]').click();
    await R.waitForSelector('dialog.confirm-dialog');
    has(await R.locator('dialog.confirm-dialog').innerText(), 'Pexels thì miễn phí', 'hộp xác nhận khi kho bật');
    await R.locator('dialog.confirm-dialog button.btn-ghost').click();
  });
  station.script = SCRIPT;

  /* ===== Ca 5: tiếng Anh ===== */
  await step('tiếng Anh (/en/account/#ai-studio): nhãn menu + chữ bước bằng tiếng Anh', async () => {
    await P.goto(BASE + '/en/account/#ai-studio');
    await P.waitForSelector('#acc-app:not([hidden])');
    try {
      await P.waitForSelector('#xk-stage');
    } catch (e) {
      await P.screenshot({ path: path.join(SHOTS, `${THEME}-loi-en.png`), fullPage: true });
      console.log('      [chẩn đoán] url:', P.url(), '| view:', (await P.locator('[data-view="studio"]').innerText().catch(() => '?')).slice(0, 300), '| console:', logs.slice(-6).join(' | '));
      throw e;
    }
    eq((await P.locator('.side-link[data-route="studio"] .side-link-text').innerText()).trim(), 'AI Channel Studio', 'menu');
    eq(await P.locator('#dash-title').innerText(), 'AI Channel Studio', 'tiêu đề');
    has(await P.locator('.xk-steps').innerText(), 'Images & voice', 'thanh bước');
    eq(await overflow(P), 0, 'tràn ngang');
  });
  await shot(P, '1440-en');

  /* ===== Ca 7: đổi tài khoản trên cùng trình duyệt (N1) ===== */
  const lsKeys = (pg) => pg.evaluate(() => { try { return Object.keys(localStorage).filter((k) => k.startsWith('adsnl-xkai')); } catch { return ['ERR']; } });
  const dbs = (pg) => pg.evaluate(async () => (indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name).filter((n) => n && n.startsWith('adsnl-xkai')) : ['?']));
  await step('đổi tài khoản: trước khi đăng xuất, bản nháp + kho ảnh AI mang uid của khách', async () => {
    await P.goto(BASE + '/tai-khoan/#xay-kenh-ai');
    await P.waitForSelector('#xk-stage', { timeout: 15000 });
    await P.waitForTimeout(800);
    const keys = await lsKeys(P);
    eq(JSON.stringify(keys), JSON.stringify([`adsnl-xkai-draft-v1:${B.u.uid}`]), 'khóa localStorage');
    const names = await dbs(P);
    assert(names.includes(`adsnl-xkai-${B.u.uid}`) && !names.includes('adsnl-xkai'), 'kho IndexedDB: ' + JSON.stringify(names));
  });
  await step('đổi tài khoản: đăng xuất xóa bản nháp + kho ảnh AI; khách mới KHÔNG thấy bản nháp / ảnh AI của khách trước', async () => {
    await P.locator('[data-signout]').first().click();
    await P.waitForURL((u) => !/tai-khoan/.test(u.pathname), { timeout: 15000 });
    eq(JSON.stringify(await lsKeys(P)), '[]', 'localStorage sau đăng xuất');
    await P.waitForFunction(async () => !(await indexedDB.databases()).some((d) => d.name && d.name.startsWith('adsnl-xkai')), null, { timeout: 8000 }).catch(() => {});
    eq(JSON.stringify(await dbs(P)), '[]', 'IndexedDB sau đăng xuất');
    const email = 'khach-moi@example.com';
    const E = fake.addUser({ email, password: 'pass-12345', displayName: 'Khách Mới', emailVerified: true });
    await emu.set(`users/${E.uid}`, { displayName: 'Khách Mới', email, createdAt: now, updatedAt: now });
    await emu.set(`keys/AINO-XKAI-MOI0-0001`, { uid: E.uid, email, key: 'AINO-XKAI-MOI0-0001', product: 'xay-kenh', plan: 'Xây kênh', maxMachines: 1, machines: [], status: 'active', createdAt: now, updatedAt: now, issuedBy: 'owner-test' });
    await signIn(P, email, 'pass-12345', '/tai-khoan/');
    await P.waitForSelector('#acc-app:not([hidden])');
    await P.evaluate(() => (location.hash = 'xay-kenh-ai'));
    await P.waitForSelector('#xk-stage', { timeout: 15000 });
    await P.waitForTimeout(1200);
    const seen = await P.evaluate(() => ({
      step: document.querySelector('#xk-stage')?.dataset.step,
      topic: document.querySelector('#xk-topic')?.value ?? null,
      blobs: [...document.querySelectorAll('img')].filter((i) => i.src.startsWith('blob:')).length,
      text: document.querySelector('#xk-stage')?.innerText || '',
    }));
    eq(seen.step, '1', 'khách mới bắt đầu ở bước 1');
    eq(seen.topic, '', 'ô chủ đề trống');
    eq(seen.blobs, 0, 'ảnh AI của khách trước');
    assert(!seen.text.includes('dữ liệu giả') && !seen.text.includes('5 mẹo'), 'thấy nội dung của khách trước');
    eq(await P.locator('.xk-step[data-step="2"]').isDisabled(), true, 'không có kịch bản của khách trước');
  });
  await shot(P, '1440-doi-tai-khoan');

  await step('không lỗi JS / cảnh báo console', async () => {
    // cho phép: ca mất mạng cố ý, và 404 của ảnh hỏng cố ý (ca cảnh không tải được hình)
    const bad = logs.filter((l) => /pageerror|\[error\]/i.test(l) && !/ERR_INTERNET_DISCONNECTED|status of 404/.test(l));
    eq(bad.length, 0, 'lỗi: ' + bad.join(' | '));
  });
  console.log('Lời gọi trạm:', JSON.stringify(station.calls.reduce((m, c) => ((m[c.action] = (m[c.action] || 0) + 1), m), {})));
  console.log('Console (mọi dòng):', logs.length ? '\n  ' + logs.join('\n  ') : 'không có');
  await browser.close();
  const bad = results.filter((r) => !r.ok);
  console.log(`KET QUA (${THEME}): ${results.length - bad.length}/${results.length} DAT`);
  process.exit(bad.length ? 1 : 0);
})();
