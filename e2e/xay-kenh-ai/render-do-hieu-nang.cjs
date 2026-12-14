// Đo hiệu năng bộ dựng video: video 60 giây, 8 cảnh ảnh (1080×1920, 30 hình/giây), dựng LIÊN TIẾP 3 lượt trong
// cùng một trang để xem bộ nhớ có tăng mãi không (gc() giữa các lượt; đo performance.memory + RSS tiến trình Chromium).
// Chạy: node e2e/xay-kenh-ai/render-do-hieu-nang.cjs     (SKIP_BUILD=1 để dùng dist có sẵn; RUNS=3; SECONDS=60; SCENES=8)
const { execSync } = require('child_process');
const { prepare, launch, openPage, makeChecker } = require('./render-harness.cjs');

const RUNS = Number(process.env.RUNS || 3);
const SECONDS = Number(process.env.SECONDS || 60);
const SCENES = Number(process.env.SCENES || 8);
const MB = (b) => (b / 1048576).toFixed(1);
const SEC = (ms) => (ms / 1000).toFixed(2);

/** Một dòng tóm tắt số đo từng pha (RenderOutput.stats). */
function phases(st) {
  if (!st) return '(không có stats)';
  return (
    `hw=${st.hardwareAcceleration} ${st.videoCodec}/${st.audioCodec} ${(st.bitrate / 1e6).toFixed(1)}Mbps ${st.frames} khung | ` +
    `tải ${SEC(st.loadMs)} · hình ${SEC(st.mediaMs)} · vẽ ${SEC(st.drawMs)} · VideoFrame ${SEC(st.frameMs)} · chờ mã hóa ${SEC(st.encodeWaitMs)} · ` +
    `âm ${SEC(st.audioMs)} · mux ${SEC(st.muxMs)} · nhường ${SEC(st.yieldMs)} | tổng ${SEC(st.totalMs)} giây, ${st.realtimeFactor.toFixed(2)}×, slow=${st.slow}`
  );
}

/** Tổng RSS (MB) các tiến trình Chromium do Playwright mở. */
function chromeRss() {
  try {
    const out = execSync("ps -eo rss,args | grep -E 'pw-browsers|ms-playwright' | grep -v grep", { encoding: 'utf8' });
    return out.split('\n').filter(Boolean).reduce((s, l) => s + Number(l.trim().split(/\s+/)[0] || 0), 0) / 1024;
  } catch {
    return null;
  }
}

(async () => {
  const { check, summary } = makeChecker();
  const srv = await prepare();
  const browser = await launch();
  try {
    const { page } = await openPage(browser, 'none');
    const info = await page.evaluate(() => window.studioTest.detectRenderPath());
    console.log('Đường dựng:', JSON.stringify(info));
    console.log(`CPU máy đo: ${require('os').cpus().length} nhân ${require('os').cpus()[0].model}, RAM ${MB(require('os').totalmem())} MB`);
    // Tạo dữ liệu mẫu MỘT lần (ảnh + âm thanh) để mọi lượt dựng giống hệt nhau.
    await page.evaluate(async ({ SECONDS, SCENES }) => {
      window.__audio = await window.studioTest.makeAudio(SECONDS);
    }, { SECONDS, SCENES });
    const rows = [];
    for (let k = 0; k < RUNS; k++) {
      const r = await page.evaluate(async ({ SCENES }) => {
        const samples = [];
        const id = setInterval(() => performance.memory && samples.push(performance.memory.usedJSHeapSize), 500);
        const res = await window.studioTest.run({ scenes: SCENES, audioBlob: window.__audio, keep: false });
        clearInterval(id);
        if (window.gc) { window.gc(); await new Promise((r) => setTimeout(r, 300)); window.gc(); }
        return { ...res, peakHeap: Math.max(0, ...samples), heapAfterGc: performance.memory ? performance.memory.usedJSHeapSize : null };
      }, { SCENES });
      await new Promise((res) => setTimeout(res, 500));
      const rss = chromeRss();
      rows.push({ ...r, rss });
      console.log(
        `Lượt ${k + 1}: ${r.ok ? `${(r.ms / 1000).toFixed(1)} giây cho ${r.durationSec.toFixed(1)} giây video (${(r.durationSec / (r.ms / 1000)).toFixed(2)}× thời gian thực), ${MB(r.size)} MB` : r.message}` +
          ` | heap đỉnh ${MB(r.peakHeap)} MB, sau gc ${MB(r.heapAfterGc)} MB | RSS Chromium ${rss ? rss.toFixed(0) : '?'} MB`,
      );
      console.log('   ' + phases(r.stats));
    }
    check(`dựng ${RUNS} lượt video ${SECONDS} giây × ${SCENES} cảnh`, rows.every((r) => r.ok));
    check('có số đo từng pha (stats)', rows.every((r) => r.stats && r.stats.frames > 0 && r.stats.totalMs > 0));
    // Ca giống Tổng giám đốc đo trên PC: 12 giây, 4 cảnh, cảnh 2 là clip (clip mẫu 3 giây, lặp).
    const rc = await page.evaluate(() => window.studioTest.run({ scenes: 4, seconds: 12, clip: true, clipSeconds: 3, keep: false }));
    console.log(`Video 12 giây có 1 clip: ${rc.ok ? `${SEC(rc.ms)} giây (${(rc.durationSec / (rc.ms / 1000)).toFixed(2)}×)` : rc.message}`);
    console.log('   ' + phases(rc.stats));
    check('video 12 giây có clip dựng xong', rc.ok);
    // Khung nhẹ 720×1280 (phương án cho máy yếu khi stats.slow = true).
    const r7 = await page.evaluate(({ SCENES }) => window.studioTest.run({ scenes: SCENES, audioBlob: window.__audio, width: 720, height: 1280, keep: false }), { SCENES });
    console.log(`Video ${SECONDS} giây khung 720×1280: ${r7.ok ? `${SEC(r7.ms)} giây (${(r7.durationSec / (r7.ms / 1000)).toFixed(2)}×), ${MB(r7.size)} MB` : r7.message}`);
    console.log('   ' + phases(r7.stats));
    check('khung 720×1280 dựng xong', r7.ok && r7.stats && r7.stats.width === 720 && r7.stats.height === 1280);
    // Bộ nhớ khi TOÀN clip: 12 cảnh clip H.264 1080×1920 (tự dựng sẵn 4 clip 5 giây), giọng 90 giây.
    // Người kiểm đo bản cũ (tải hết clip trước): heap đỉnh 458 MB.
    const rm = await page.evaluate(async () => {
      if (window.gc) window.gc();
      const clips = [];
      for (let i = 0; i < 4; i++) clips.push(await window.studioTest.makeHdClip(i, 5));
      const audio = await window.studioTest.makeAudio(90);
      if (window.gc) window.gc();
      const base = performance.memory ? performance.memory.usedJSHeapSize : 0;
      const r = await window.studioTest.run({ scenes: 12, audioBlob: audio, clips, keep: false });
      return { ...r, base, clipMB: clips.reduce((s, c) => s + c.size, 0) / 1048576 };
    });
    console.log(`12 cảnh TOÀN clip, 90 giây: ${rm.ok ? `${SEC(rm.ms)} giây, tệp ${MB(rm.size)} MB` : rm.message} | 4 clip nguồn ${rm.clipMB.toFixed(1)} MB | heap trước ${MB(rm.base)} MB, đỉnh khi dựng ${MB(rm.peakHeap)} MB`);
    if (rm.ok) console.log('   ' + phases(rm.stats));
    check('12 cảnh toàn clip: dựng xong, không cảnh nào hỏng', rm.ok && rm.stats.failedScenes.length === 0, rm.ok ? JSON.stringify(rm.stats.failedScenes) : rm.message);
    check('12 cảnh toàn clip: heap đỉnh khi dựng < 200 MB', rm.ok && rm.peakHeap < 200 * 1048576, `${MB(rm.peakHeap)} MB`);
    if (rows.length >= 2 && rows.every((r) => r.heapAfterGc)) {
      const growth = rows[rows.length - 1].heapAfterGc - rows[0].heapAfterGc;
      check('bộ nhớ JS không tăng mãi (lượt cuối − lượt đầu sau gc < 10 MB)', growth < 10 * 1048576, `${MB(growth)} MB`);
    }
    if (rows.length >= 2 && rows.every((r) => r.rss)) {
      const growth = rows[rows.length - 1].rss - rows[1].rss;
      check('RSS Chromium không tăng mãi (lượt cuối − lượt 2 < 150 MB)', growth < 150, `${growth.toFixed(0)} MB`);
    }
  } finally {
    await browser.close();
    srv.stop();
  }
  process.exit(summary() ? 0 : 1);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
