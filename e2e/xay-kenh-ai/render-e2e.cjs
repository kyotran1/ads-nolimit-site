// Bài thử bộ dựng video "Xây kênh AI" (src/lib/studio/render.ts) trên Chromium của Playwright, qua trang thử /studio-test/.
// Chạy: node e2e/xay-kenh-ai/render-e2e.cjs        (tự đóng gói + npm run build + phục vụ dist)
//       SKIP_BUILD=1 node e2e/xay-kenh-ai/render-e2e.cjs   (dùng dist có sẵn)
//       REQUIRE_AAC=1 …  → bắt buộc tiếng AAC (hộp 'mp4a') — bật khi chạy trên Chrome Windows/macOS thật.
// Không giả lập để "đạt": đường dựng mặc định là đường trình duyệt thật chọn; hai ca "giả lập trình duyệt thiếu
// tính năng" chỉ XÓA bớt API (VideoEncoder/AudioEncoder, MP4 của MediaRecorder) để đi thật đường dự phòng.
const path = require('path');
const { prepare, launch, openPage, saveBlob, ffprobe, makeChecker } = require('./render-harness.cjs');

const OUT = path.join(process.env.TMPDIR || '/tmp', 'xkai-render-e2e');
const AUDIO_SEC = 6;
const TOL = 0.3;

(async () => {
  const { check, summary } = makeChecker();
  const srv = await prepare();
  const browser = await launch();
  const report = {};
  try {
    // ───── Ca 1: đường mặc định của trình duyệt, 3 cảnh ~6 giây (ảnh, clip, ảnh) + logo ─────
    {
      const { page, errors, ctx } = await openPage(browser, 'none');
      const pathInfo = await page.evaluate(() => window.studioTest.detectRenderPath());
      const mp4 = await page.evaluate(() => window.studioTest.canRenderMp4());
      console.log('\n[1] Đường dựng trình duyệt chọn:', JSON.stringify(pathInfo), 'canRenderMp4 =', mp4);
      report.defaultPath = pathInfo;
      check('[1] dò được đường dựng', !!pathInfo, JSON.stringify(pathInfo));
      const r = await page.evaluate((o) => window.studioTest.run(o), { scenes: 3, seconds: AUDIO_SEC, clip: true, logo: true });
      report.case1 = r;
      check('[1] dựng xong', r.ok, r.ok ? `${(r.ms / 1000).toFixed(2)} giây cho video ${AUDIO_SEC} giây` : `${r.name}: ${r.message}`);
      if (r.ok) {
        const ins = await page.evaluate(async () => {
          const x = await window.studioTest.inspect(window.__lastResult.blob);
          delete x.thumb;
          return x;
        });
        report.case1Inspect = ins;
        const isMp4 = r.mime === 'video/mp4';
        check('[1] blob > 0', r.size > 0, `${(r.size / 1048576).toFixed(2)} MB`);
        check('[1] mime khớp đường dựng + canRenderMp4', r.mime === (pathInfo.container === 'mp4' ? 'video/mp4' : 'video/webm') && mp4 === isMp4, `${r.mime}, blob.type=${r.blobType}`);
        check('[1] blob.type = mime', r.blobType === r.mime);
        check('[1] đầu tệp đúng định dạng', isMp4 ? ins.markers.ftyp && ins.markers.moov : ins.markers.V_VP9 || ins.markers.V_VP8);
        check('[1] <video> đọc lại được', ins.playable);
        check(`[1] duration ≈ ${AUDIO_SEC}s (±${TOL})`, Math.abs(ins.duration - AUDIO_SEC) <= TOL, `duration=${ins.duration}`);
        check('[1] durationSec trả về = độ dài âm thanh', Math.abs(r.durationSec - AUDIO_SEC) < 0.05, `${r.durationSec}`);
        check('[1] videoWidth×videoHeight = 1080×1920', ins.width === 1080 && ins.height === 1920, `${ins.width}×${ins.height}`);
        const aac = !!ins.markers.mp4a;
        const opus = !!(ins.markers.Opus || ins.markers.A_OPUS);
        check('[1] có track âm thanh trong tệp (hộp mp4a hoặc Opus)', aac || opus, `mp4a=${aac}, Opus=${opus}`);
        console.log(`      → tiếng trong tệp: ${aac ? 'AAC (mp4a)' : opus ? 'Opus (máy này không có bộ mã hóa AAC)' : 'KHÔNG CÓ'}`);
        if (process.env.REQUIRE_AAC === '1') check('[1] tiếng AAC (hộp mp4a) — REQUIRE_AAC', aac);
        check('[1] tiếng giải mã lại được, có âm lượng', ins.audio.decoded && ins.audio.rms > 0.01, JSON.stringify(ins.audio));
        const st = r.stats;
        check('[1] có số đo từng pha (stats)', st && st.engine === pathInfo.engine && st.frames === AUDIO_SEC * 30 && st.totalMs > 0 && typeof st.slow === 'boolean' && !!st.hardwareAcceleration,
          st ? `hw=${st.hardwareAcceleration}, ${st.frames} khung, vẽ ${(st.drawMs / 1000).toFixed(2)}s, VideoFrame ${(st.frameMs / 1000).toFixed(2)}s, chờ mã hóa ${(st.encodeWaitMs / 1000).toFixed(2)}s, hình ${(st.mediaMs / 1000).toFixed(2)}s, ${st.realtimeFactor.toFixed(2)}×, slow=${st.slow}` : 'không có');
        check('[1] detectRenderPath().audioCodec khớp tiếng trong tệp', pathInfo.audioCodec === (aac ? 'aac' : 'opus'), `audioCodec=${pathInfo.audioCodec}`);
        check('[1] stats.failedScenes = [] (không cảnh nào hỏng)', st && Array.isArray(st.failedScenes) && st.failedScenes.length === 0, JSON.stringify(st && st.failedScenes));
        check('[1] tiến độ 0 → 1, không lùi', r.progressFirst === 0 && r.progressLast === 1 && r.progressMonotonic, `${r.progressCount} lần báo`);
        const file = await saveBlob(page, path.join(OUT, `ca1.${isMp4 ? 'mp4' : 'webm'}`));
        if (isMp4) {
          const bytes = require('fs').readFileSync(file);
          const iMoov = bytes.indexOf('moov');
          const iMdat = bytes.indexOf('mdat');
          check('[1] MP4 fast start: hộp moov nằm trước mdat', iMoov > 0 && iMdat > 0 && iMoov < iMdat, `moov@${iMoov}, mdat@${iMdat}`);
        }
        const fp = ffprobe(file);
        if (fp) {
          const v = fp.streams.find((s) => s.codec_type === 'video');
          const a = fp.streams.find((s) => s.codec_type === 'audio');
          console.log(`      ffprobe: hình ${v && v.codec_name} ${v && v.width}×${v && v.height}, tiếng ${a && a.codec_name}, dài ${fp.format.duration}s → ${file}`);
          check('[1] ffprobe: có hình + tiếng', !!v && !!a, `${v && v.codec_name} + ${a && a.codec_name}`);
          report.case1Ffprobe = { video: v && v.codec_name, audio: a && a.codec_name, duration: fp.format.duration };
        }
      }
      check('[1] không lỗi JS trên trang', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // ───── Ca 2: hủy giữa chừng → promise bị từ chối (AbortError), không treo; dựng lại được ngay ─────
    {
      const { page, ctx } = await openPage(browser, 'none');
      const t0 = Date.now();
      const r = await Promise.race([
        page.evaluate((o) => window.studioTest.run(o), { scenes: 3, seconds: AUDIO_SEC, abortAtProgress: 0.35 }),
        new Promise((res) => setTimeout(() => res({ timeout: true }), 60000)),
      ]);
      report.case2 = r;
      check('[2] hủy: không treo (< 60 giây)', !r.timeout, `${((Date.now() - t0) / 1000).toFixed(1)} giây`);
      check('[2] hủy: promise bị từ chối với AbortError', r.ok === false && r.name === 'AbortError', `${r.name}: ${r.message}`);
      check('[2] hủy: là Error, thông điệp tiếng Việt', r.isError && /hủy/i.test(r.message || ''), r.message);
      check('[2] hủy: dừng gần chỗ hủy (tiến độ < 0.5)', r.progressLast < 0.5, `tiến độ cuối ${r.progressLast}`);
      const r0 = await page.evaluate((o) => window.studioTest.run(o), { scenes: 2, seconds: 3, abortAfterMs: 1 });
      check('[2] hủy ngay lúc đầu (trước khi tải xong) → AbortError', r0.ok === false && r0.name === 'AbortError', `${r0.name}: ${r0.message}`);
      const r2 = await page.evaluate((o) => window.studioTest.run(o), { scenes: 2, seconds: 3 });
      check('[2] sau khi hủy vẫn dựng lại bình thường', r2.ok, r2.ok ? `${(r2.ms / 1000).toFixed(2)} giây` : r2.message);
      await ctx.close();
    }

    // ───── Ca 3: một cảnh hỏng hình (URL không tải được) → vẫn ra video, cảnh đó dùng nền thương hiệu + chữ ─────
    {
      const { page, ctx } = await openPage(browser, 'none');
      const r = await page.evaluate((o) => window.studioTest.run(o), { scenes: 3, seconds: 4, broken: true });
      check('[3] cảnh hỏng hình không làm hỏng video', r.ok && r.size > 0, r.ok ? `${(r.size / 1048576).toFixed(2)} MB` : r.message);
      check('[3] stats.failedScenes = [2] (cảnh cuối tải hỏng)', r.ok && r.stats && JSON.stringify(r.stats.failedScenes) === '[2]', JSON.stringify(r.stats && r.stats.failedScenes));
      const rb = await page.evaluate((o) => window.studioTest.run(o), { scenes: 3, seconds: 4, badClip: true });
      check('[3] clip hỏng (tệp không phải video) → video vẫn ra, failedScenes = [1]', rb.ok && rb.stats && JSON.stringify(rb.stats.failedScenes) === '[1]', rb.ok ? JSON.stringify(rb.stats.failedScenes) : rb.message);
      const bad = await page.evaluate(async () => {
        const out = [];
        try { await window.studioTest.renderVideo({ scenes: [], audio: new Blob([1]) }); } catch (e) { out.push(e.message); }
        try { await window.studioTest.renderVideo({ scenes: [{ media: { kind: 'image', src: '' }, text: 'a' }], audio: new Blob(['khong phai am thanh']) }); } catch (e) { out.push(e.message); }
        return out;
      });
      check('[3] đầu vào sai → lỗi tiếng Việt rõ ràng', bad.length === 2 && /cảnh/.test(bad[0]) && /giọng đọc/.test(bad[1]), bad.join(' | '));
      await ctx.close();
    }

    // ───── Ca 4: dựng theo THỜI GIAN LOGIC — máy chậm 4 lần (CDP bóp CPU) vẫn đủ đúng 180 khung, đúng thời lượng ─────
    // (Chromium headless không cho ẩn tab thật: bringToFront / thu nhỏ cửa sổ / mở tab cạnh bên đều giữ "visible";
    //  vì vậy tab ẩn thật phải kiểm trên Chrome thật. Ca này chứng minh số khung không phụ thuộc đồng hồ thật.)
    {
      const { page, ctx } = await openPage(browser, 'none');
      const info = await page.evaluate(() => window.studioTest.detectRenderPath());
      if (info && info.engine === 'webcodecs') {
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        const r = await page.evaluate((o) => window.studioTest.run(o), { scenes: 3, seconds: AUDIO_SEC, clip: true });
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        const ins = r.ok ? await page.evaluate(async () => { const x = await window.studioTest.inspect(window.__lastResult.blob); delete x.thumb; return x; }) : null;
        const file = r.ok ? await saveBlob(page, path.join(OUT, 'ca4-may-cham.mp4')) : null;
        let frames = null;
        try { frames = Number(require('child_process').execSync(`ffprobe -v error -count_frames -select_streams v -show_entries stream=nb_read_frames -of csv=p=0 "${file}"`, { encoding: 'utf8' }).trim()); } catch { /* không có ffprobe */ }
        check('[4] máy chậm ×4: dựng xong, đủ thời lượng', r.ok && ins && Math.abs(ins.duration - AUDIO_SEC) <= TOL, ins ? `duration=${ins.duration}, mất ${(r.ms / 1000).toFixed(2)} giây` : r.message);
        if (frames !== null) check('[4] máy chậm ×4: đúng 180 khung (6 giây × 30)', frames === AUDIO_SEC * 30, `${frames} khung`);
        report.case4 = { cpuThrottle: 4, ms: r.ms, frames };
      } else {
        console.log('[4] bỏ qua: trình duyệt không đi đường WebCodecs');
      }
      await ctx.close();
    }

    // ───── Ca 7: cảnh clip — chế độ PHÁT + requestVideoFrameCallback cho khung khớp chế độ TUA TỪNG KHUNG ─────
    // Cùng một clip mẫu (bóng xanh chạy), dựng 2 lần, so tâm bóng ở 37 thời điểm. Bóng chạy tối đa ~32 px/khung.
    {
      const { page, ctx } = await openPage(browser, 'none');
      const info = await page.evaluate(() => window.studioTest.detectRenderPath());
      if (info && info.engine === 'webcodecs') {
        const c = await page.evaluate(async () => {
          const r = await window.studioTest.compareClipModes(4);
          delete r.playStats;
          delete r.seekStats;
          return r;
        });
        report.case7 = c;
        const px = (v) => (v == null ? '?' : v.toFixed(0));
        check('[7] clip: nhận ra bóng ở mọi mẫu', c.matched === c.samples, `${c.matched}/${c.samples}`);
        check('[7] clip: chế độ phát khớp chế độ tua (trung vị ≤ 33 px ≈ 1 khung, lớn nhất ≤ 130 px ≈ 4 khung)', c.medianPx <= 33 && c.maxPx <= 130,
          `trung vị ${px(c.medianPx)} px, p90 ${px(c.p90Px)} px, lớn nhất ${px(c.maxPx)} px`);
        console.log(`      → video 4 giây toàn clip: chế độ phát ${(c.playMs / 1000).toFixed(2)} giây, chế độ tua ${(c.seekMs / 1000).toFixed(2)} giây`);
      } else {
        console.log('[7] bỏ qua: trình duyệt không đi đường WebCodecs');
      }
      await ctx.close();
    }

    // ───── Ca 8: nhãn AI + tên kênh nằm trong vùng an toàn (~12–14% chiều cao), không bị thanh trên TikTok/Reels che ─────
    {
      const { page, ctx } = await openPage(browser, 'none');
      const r = await page.evaluate((o) => window.studioTest.run(o), { scenes: 1, seconds: 2, plainBg: true, subtitle: false, brand: 'ADS-Nolimit' });
      const b = r.ok ? await page.evaluate(() => window.studioTest.labelBands(window.__lastResult.blob, 1)) : null;
      const mid = (x) => (x ? (x[0] + x[1]) / 2 : null);
      const f = (x) => (x ? `${(x[0] * 100).toFixed(1)}–${(x[1] * 100).toFixed(1)}%` : 'không thấy');
      report.case8 = b;
      check('[8] nhãn AI (bên phải) ở vùng an toàn: giữa nhãn trong 11–15% chiều cao, mép trên ≥ 10%', b && b.right && mid(b.right) >= 0.11 && mid(b.right) <= 0.15 && b.right[0] >= 0.1, b ? f(b.right) : r.message);
      check('[8] tên kênh (bên trái) ở vùng an toàn: giữa trong 11–15% chiều cao, mép trên ≥ 10%', b && b.left && mid(b.left) >= 0.11 && mid(b.left) <= 0.15 && b.left[0] >= 0.1, b ? f(b.left) : '');
      await ctx.close();
    }

    // ───── Ca 9 + 10: clip Pexels tải CHẬM (page.route trễ) — không được mất clip âm thầm, không rò URL blob ─────
    // 9 (slowrec): đường MediaRecorder (thời gian thực, như Safari/iPhone), 8 cảnh × 1 giây, mỗi clip tải mất 4 giây.
    // 10 (slowwc): đường WebCodecs, 8 cảnh × 0,5 giây, mỗi clip tải mất 1,5 giây.
    // Mỗi cảnh: hoặc clip CÓ trên khung, hoặc chỉ số cảnh nằm trong stats.failedScenes. Sau khi dựng xong + 7 giây:
    // không còn URL blob nào do lượt dựng tạo ra.
    for (const [tag, sim, delayMs, sec, wantInfo] of [['9 slowrec', 'no-webcodecs', 4000, 1, 'mediarecorder'], ['10 slowwc', 'none', 1500, 0.5, 'webcodecs']]) {
      const { page, ctx, errors } = await openPage(browser, sim);
      const clip = await page.evaluate(() => window.studioTest.clipBase64(2));
      const body = Buffer.from(clip.b64, 'base64');
      let hits = 0;
      await page.route('https://videos.pexels.com/**', async (route) => {
        hits++;
        await new Promise((r) => setTimeout(r, delayMs));
        await route.fulfill({ status: 200, body, headers: { 'content-type': clip.type, 'access-control-allow-origin': '*', 'content-length': String(body.length) } }).catch(() => {});
      });
      const r = await page.evaluate(async ({ n, sec }) => {
        const T = window.studioTest;
        const audio = await T.makeAudio(n * sec);
        const scenes = [];
        for (let i = 0; i < n; i++) scenes.push({ media: { kind: 'video', src: `https://videos.pexels.com/video-files/${i}/clip-${i}.webm` }, text: 'Cảnh ' + (i + 1) });
        const ac = new AudioContext();
        await ac.resume().catch(() => {});
        window.__before = new Set(window.__liveBlobs.keys());
        const t0 = performance.now();
        try {
          const res = await T.renderVideo({ scenes, audio, width: 540, height: 960, fps: 30, audioContext: ac, aiLabel: '', subtitle: false });
          window.__lastResult = res;
          const presence = await T.clipPresence(res.blob, scenes.map((_, i) => (i + 0.5) * sec));
          return { ok: true, ms: performance.now() - t0, failed: res.stats.failedScenes, engine: res.stats.engine, presence };
        } catch (e) {
          return { ok: false, message: e.message };
        }
      }, { n: 8, sec });
      const T = `[${tag}]`;
      check(`${T} dựng xong, đúng đường ${wantInfo}`, r.ok && r.engine === wantInfo, r.ok ? `${r.engine}, ${(r.ms / 1000).toFixed(1)} giây, ${hits} lượt tải clip` : r.message);
      if (r.ok) {
        const has = r.presence.map((f) => f > 0.5);
        const silent = has.map((h, i) => (!h && !r.failed.includes(i) ? i : -1)).filter((i) => i >= 0);
        console.log(`      ${T} clip có trên khung theo cảnh: ${has.map((h) => (h ? 'C' : '-')).join('')} | failedScenes=${JSON.stringify(r.failed)}`);
        check(`${T} không cảnh nào mất clip âm thầm (mỗi cảnh: có clip hoặc nằm trong failedScenes)`, silent.length === 0, silent.length ? `mất âm thầm: ${JSON.stringify(silent)}` : `có clip ${has.filter(Boolean).length}/8`);
        check(`${T} failedScenes chỉ gồm cảnh thật sự thiếu clip`, r.failed.every((i) => !has[i]), JSON.stringify(r.failed));
      }
      await page.waitForTimeout(7000);
      const leaked = await page.evaluate(() => [...window.__liveBlobs.entries()].filter(([u]) => !window.__before.has(u)).map(([, v]) => `${v.type}/${v.size}B`));
      check(`${T} không rò URL blob (dựng xong + 7 giây)`, leaked.length === 0, leaked.length ? leaked.join(', ') : '0');
      check(`${T} không lỗi JS`, errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // ───── Ca 11: hủy giữa chừng khi clip đang tải nền → AbortError, không còn URL blob nào (sau 3 giây) ─────
    {
      const { page, ctx } = await openPage(browser, 'none');
      const clip = await page.evaluate(() => window.studioTest.clipBase64(2));
      const body = Buffer.from(clip.b64, 'base64');
      await page.route('https://videos.pexels.com/**', async (route) => {
        await new Promise((r) => setTimeout(r, 300));
        await route.fulfill({ status: 200, body, headers: { 'content-type': clip.type, 'access-control-allow-origin': '*' } }).catch(() => {});
      });
      const r = await page.evaluate(async () => {
        const T = window.studioTest;
        const audio = await T.makeAudio(10);
        const scenes = [];
        for (let i = 0; i < 10; i++) scenes.push({ media: { kind: 'video', src: `https://videos.pexels.com/v/${i}.webm` }, text: 'Cảnh ' + i });
        window.__before = new Set(window.__liveBlobs.keys());
        const ctrl = new AbortController();
        try {
          await T.renderVideo({ scenes, audio, width: 540, height: 960, signal: ctrl.signal, onProgress: (x) => { if (x > 0.4) ctrl.abort(); } });
          return { ok: true };
        } catch (e) {
          return { ok: false, name: e.name };
        }
      });
      await page.waitForTimeout(3000);
      const leaked = await page.evaluate(() => [...window.__liveBlobs.keys()].filter((u) => !window.__before.has(u)).length);
      check('[11] hủy khi clip đang tải nền → AbortError', !r.ok && r.name === 'AbortError', JSON.stringify(r));
      check('[11] hủy: không còn URL blob nào của lượt dựng (sau 3 giây)', leaked === 0, String(leaked));
      await ctx.close();
    }

    // ───── Ca 5 + 6: đường dự phòng MediaRecorder (trình duyệt thiếu WebCodecs) — MP4 rồi WebM ─────
    for (const [tag, sim, want] of [['5', 'no-webcodecs', 'video/mp4'], ['6', 'webm-only', 'video/webm']]) {
      const { page, errors, ctx } = await openPage(browser, sim);
      const info = await page.evaluate(() => window.studioTest.detectRenderPath());
      const mp4 = await page.evaluate(() => window.studioTest.canRenderMp4());
      console.log(`\n[${tag}] (${sim}) đường dựng:`, JSON.stringify(info), 'canRenderMp4 =', mp4);
      check(`[${tag}] đi đường MediaRecorder`, info && info.engine === 'mediarecorder', info && info.video);
      check(`[${tag}] canRenderMp4() báo đúng`, mp4 === (want === 'video/mp4'), String(mp4));
      // Như giao diện thật: AudioContext tạo + resume trong cú bấm, đưa vào RenderInput.audioContext.
      const r = await page.evaluate((o) => window.studioTest.run(o), { scenes: 3, seconds: AUDIO_SEC, clip: true, logo: true, audioContext: true });
      report['case' + tag] = { path: info, run: r };
      check(`[${tag}] audioContext của giao diện được dùng (đường MediaRecorder trộn tiếng qua nó)`, r.acUsed === true, `acUsed=${r.acUsed}`);
      check(`[${tag}] audioContext của giao diện KHÔNG bị bộ dựng đóng`, r.acState === 'running', `state sau khi dựng: ${r.acState}`);
      check(`[${tag}] detectRenderPath().audioCodec = ${want === 'video/webm' ? 'opus' : 'aac|opus'}`, info && (want === 'video/webm' ? info.audioCodec === 'opus' : ['aac', 'opus'].includes(info.audioCodec)), info && info.audioCodec);
      check(`[${tag}] dựng xong`, r.ok, r.ok ? `${(r.ms / 1000).toFixed(2)} giây (thời gian thực)` : `${r.name}: ${r.message}`);
      if (r.ok) {
        const ins = await page.evaluate(async () => { const x = await window.studioTest.inspect(window.__lastResult.blob); delete x.thumb; return x; });
        report['case' + tag].inspect = ins;
        check(`[${tag}] mime = ${want}`, r.mime === want && r.blobType === want, r.mime);
        check(`[${tag}] duration hữu hạn ≈ ${AUDIO_SEC}s (±${TOL})`, Number.isFinite(ins.rawDuration) && Math.abs(ins.duration - AUDIO_SEC) <= TOL, `duration=${ins.rawDuration}`);
        check(`[${tag}] 1080×1920`, ins.width === 1080 && ins.height === 1920, `${ins.width}×${ins.height}`);
        check(`[${tag}] có tiếng (giải mã lại được, có âm lượng)`, ins.audio.decoded && ins.audio.rms > 0.01, JSON.stringify(ins.audio));
        await saveBlob(page, path.join(OUT, `ca${tag}.${want === 'video/mp4' ? 'mp4' : 'webm'}`));
      }
      const t0 = Date.now();
      const ra = await page.evaluate((o) => window.studioTest.run(o), { scenes: 3, seconds: AUDIO_SEC, abortAtProgress: 0.4 });
      check(`[${tag}] hủy giữa chừng → AbortError, không treo`, ra.ok === false && ra.name === 'AbortError', `${ra.name} sau ${((Date.now() - t0) / 1000).toFixed(1)} giây`);
      check(`[${tag}] không lỗi JS trên trang`, errors.length === 0, errors.join(' | '));
      await ctx.close();
    }
  } finally {
    await browser.close();
    srv.stop();
  }
  require('fs').mkdirSync(OUT, { recursive: true });
  require('fs').writeFileSync(path.join(OUT, 'bao-cao.json'), JSON.stringify(report, null, 2));
  console.log(`Báo cáo + tệp video: ${OUT}`);
  process.exit(summary() ? 0 : 1);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
