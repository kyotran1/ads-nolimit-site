// Khung chung cho bài thử bộ dựng video (render-*.cjs):
//   1) đóng gói src/lib/studio/render.ts → e2e/xay-kenh-ai/studio-test/render.js (render-bundle.cjs)
//   2) npm run build (bỏ qua nếu SKIP_BUILD=1) — chỉ để chắc web vẫn build được và trang thử KHÔNG lọt vào dist/
//   3) phục vụ thư mục e2e/xay-kenh-ai/ (trang thử ở /studio-test/) bằng python3 -m http.server <cổng> --bind 127.0.0.1
//   4) mở Chromium của Playwright (bản có sẵn, KHÔNG thêm cờ giả lập codec)
// Biến môi trường: WEB_PORT (mặc định 8790), SKIP_BUILD=1, HEADED=1.
const path = require('path');
const fs = require('fs');
const http = require('http');
const { spawn, execSync } = require('child_process');
const { chromium } = require('playwright');
const { bundle } = require('./render-bundle.cjs');

const ROOT = path.resolve(__dirname, '../..');
const PORT = Number(process.env.WEB_PORT || 8790);
const BASE = `http://127.0.0.1:${PORT}`;

function get(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on('error', () => resolve(0));
    req.setTimeout(2000, () => {
      req.destroy();
      resolve(0);
    });
  });
}

async function prepare() {
  await bundle();
  if (process.env.SKIP_BUILD !== '1') {
    console.log('npm run build …');
    const t0 = Date.now();
    execSync('npm run build', { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
    console.log(`build xong (${((Date.now() - t0) / 1000).toFixed(0)} giây)`);
    if (fs.existsSync(path.join(ROOT, 'dist/studio-test')))
      throw new Error('dist/studio-test/ còn trong bản build — trang thử không được lên web thật.');
    console.log('dist/studio-test/ không có trong bản build (đúng: trang thử không lên web thật)');
  }
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], {
    cwd: __dirname,
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) {
    if ((await get(`${BASE}/studio-test/`)) === 200) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  if ((await get(`${BASE}/studio-test/`)) !== 200) {
    server.kill();
    throw new Error(`Không phục vụ được ${BASE}/studio-test/`);
  }
  return { server, stop: () => server.kill() };
}

async function launch() {
  return chromium.launch({
    headless: process.env.HEADED !== '1',
    // Chỉ thêm cờ đo bộ nhớ chính xác + cho phép gọi gc() để đo rò rỉ. Không cờ nào đụng tới codec.
    args: ['--enable-precise-memory-info', '--js-flags=--expose-gc'],
  });
}

/**
 * Mở trang thử. `simulate`:
 *   'none'   — trình duyệt nguyên trạng
 *   'no-webcodecs' — xóa VideoEncoder/AudioEncoder (như Safari cũ) → buộc đường MediaRecorder
 *   'webm-only'    — như trên + MediaRecorder không nhận MP4 (như Firefox) → đường WebM
 */
async function openPage(browser, simulate = 'none') {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 1000 } });
  // Đếm URL blob còn sống (tạo mà chưa thu hồi) để bắt rò rỉ: window.__liveBlobs (Map url → {type,size}).
  await ctx.addInitScript(() => {
    const live = new Map();
    const c = URL.createObjectURL.bind(URL);
    const r = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (o) => {
      const u = c(o);
      live.set(u, { type: o && o.type, size: o && o.size });
      return u;
    };
    URL.revokeObjectURL = (u) => {
      live.delete(u);
      return r(u);
    };
    window.__liveBlobs = live;
  });
  if (simulate !== 'none') {
    await ctx.addInitScript((mode) => {
      delete window.VideoEncoder;
      delete window.AudioEncoder;
      if (mode === 'webm-only') {
        const orig = MediaRecorder.isTypeSupported.bind(MediaRecorder);
        MediaRecorder.isTypeSupported = (t) => !/mp4/i.test(t) && orig(t);
      }
    }, simulate);
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto(`${BASE}/studio-test/`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.studioTest);
  // Một cú bấm thật để trang có "kích hoạt của người dùng" (AudioContext được phép chạy ở đường MediaRecorder).
  await page.click('#secs');
  return { ctx, page, errors };
}

async function saveBlob(page, file) {
  const b64 = await page.evaluate(async () => {
    const buf = new Uint8Array(await window.__lastResult.blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return btoa(s);
  });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(b64, 'base64'));
  return file;
}

/** Đọc lại tệp bằng ffprobe nếu máy có (bằng chứng độc lập ngoài trình duyệt). */
function ffprobe(file) {
  try {
    const out = execSync(
      `ffprobe -v error -show_entries stream=codec_type,codec_name,width,height,duration -show_entries format=duration,format_name -of json "${file}"`,
      { encoding: 'utf8' },
    );
    return JSON.parse(out);
  } catch {
    return null;
  }
}

function makeChecker() {
  const results = [];
  const check = (name, ok, detail = '') => {
    results.push({ name, ok: !!ok, detail });
    console.log(`${ok ? 'ĐẠT ' : 'KHÔNG'} ${name}${detail ? ' — ' + detail : ''}`);
  };
  const summary = () => {
    const bad = results.filter((r) => !r.ok);
    console.log(`\n${results.length - bad.length}/${results.length} ĐẠT`);
    return bad.length === 0;
  };
  return { check, summary, results };
}

module.exports = { ROOT, BASE, prepare, launch, openPage, saveBlob, ffprobe, makeChecker };
