// Trang thử bộ dựng video (nội bộ). Mọi ảnh/clip/âm thanh mẫu đều tự tạo bằng canvas / Web Audio.
// Bài thử Playwright gọi window.studioTest.* (e2e/xay-kenh-ai/render-*.cjs).
import { renderVideo, canRenderMp4, detectRenderPath, fixWebmDuration } from './render.js';

const TEXTS = [
  'Bạn có biết? Chỉ cần ba bước đơn giản là có ngay video ngắn cho kênh của mình.',
  'Bước một: chọn chủ đề và để AI viết kịch bản, mỗi cảnh một câu thật ngắn gọn.',
  'Bước hai: chọn hình ảnh hoặc clip phù hợp, nghe thử giọng đọc tiếng Việt.',
  'Bước ba: bấm dựng video ngay trong trình duyệt, không cần cài phần mềm.',
  'Phụ đề cháy chữ giúp người xem hiểu nội dung kể cả khi tắt tiếng.',
  'Nhãn nội dung tạo bằng AI luôn hiện ở góc trên bên phải.',
  'Đăng lên TikTok, YouTube Shorts, Facebook Reels chỉ trong vài phút.',
  'Theo dõi kênh để xem thêm nhiều mẹo hay mỗi ngày nhé!',
];

const HUES = [265, 230, 175, 150, 45, 320, 200, 10];

/** Ảnh mẫu tự vẽ: nền chuyển màu + lưới + vòng tròn + số cảnh (để nhìn rõ chuyển động Ken Burns). */
export async function makeImage(i, w = 1200, h = 1600, type = 'image/jpeg') {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  const hue = HUES[i % HUES.length];
  const g = x.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, `hsl(${hue} 80% 35%)`);
  g.addColorStop(1, `hsl(${(hue + 60) % 360} 85% 55%)`);
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(255,255,255,0.18)';
  x.lineWidth = 2;
  for (let gx = 0; gx < w; gx += 80) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, h); x.stroke(); }
  for (let gy = 0; gy < h; gy += 80) { x.beginPath(); x.moveTo(0, gy); x.lineTo(w, gy); x.stroke(); }
  for (let k = 0; k < 7; k++) {
    x.beginPath();
    x.fillStyle = `hsla(${(hue + k * 40) % 360} 90% 70% / 0.35)`;
    x.arc(((k * 37 + i * 91) % 100) / 100 * w, ((k * 53 + i * 29) % 100) / 100 * h, Math.min(w, h) * (0.06 + (k % 3) * 0.05), 0, Math.PI * 2);
    x.fill();
  }
  x.fillStyle = 'rgba(255,255,255,0.92)';
  x.font = `800 ${Math.round(Math.min(w, h) * 0.22)}px system-ui, sans-serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(String(i + 1), w / 2, h / 2);
  x.font = `600 ${Math.round(Math.min(w, h) * 0.04)}px system-ui, sans-serif`;
  x.fillText(`${w}×${h}`, w / 2, h / 2 + Math.min(w, h) * 0.16);
  return new Promise((r) => c.toBlob((b) => r(b), type, 0.9));
}

/** Âm thanh mẫu: tiếng bíp đổi cao độ mỗi nửa giây + tiếng ồn nhỏ; mono 44,1 kHz → WAV 16-bit. */
export async function makeAudio(seconds = 6) {
  const rate = 44100;
  const len = Math.round(seconds * rate);
  const off = new OfflineAudioContext(1, len, rate);
  const noise = off.createBuffer(1, len, rate);
  const d = noise.getChannelData(0);
  let seed = 12345;
  for (let k = 0; k < len; k++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    d[k] = ((seed / 0x7fffffff) * 2 - 1) * 0.04;
  }
  const ns = off.createBufferSource();
  ns.buffer = noise;
  ns.connect(off.destination);
  ns.start();
  for (let t = 0; t < seconds; t += 0.5) {
    const o = off.createOscillator();
    const gn = off.createGain();
    o.frequency.value = 330 + ((t * 2) % 8) * 70;
    gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(0.3, t + 0.02);
    gn.gain.linearRampToValueAtTime(0, Math.min(seconds, t + 0.3));
    o.connect(gn).connect(off.destination);
    o.start(t);
    o.stop(Math.min(seconds, t + 0.32));
  }
  const buf = await off.startRendering();
  return encodeWav(buf);
}

function encodeWav(buf) {
  const ch = buf.numberOfChannels;
  const n = buf.length;
  const bytes = 44 + n * ch * 2;
  const v = new DataView(new ArrayBuffer(bytes));
  const str = (o, s) => { for (let k = 0; k < s.length; k++) v.setUint8(o + k, s.charCodeAt(k)); };
  str(0, 'RIFF'); v.setUint32(4, bytes - 8, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * ch * 2, true);
  const data = Array.from({ length: ch }, (_, c) => buf.getChannelData(c));
  let o = 44;
  for (let k = 0; k < n; k++) for (let c = 0; c < ch; c++) {
    const s = Math.max(-1, Math.min(1, data[c][k]));
    v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    o += 2;
  }
  return new Blob([v.buffer], { type: 'audio/wav' });
}

/** Clip mẫu: canvas động ghi bằng MediaRecorder (WebM, thời gian thực ~seconds giây), đã vá thời lượng. */
export async function makeClip(seconds = 2, w = 540, h = 960) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  const stream = c.captureStream(30);
  const type = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 1_500_000 });
  const parts = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const t0 = performance.now();
  const draw = () => {
    const t = (performance.now() - t0) / 1000;
    x.fillStyle = '#0E0F14';
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#00D878';
    const r = Math.min(w, h) * 0.12;
    x.beginPath();
    x.arc(w / 2 + Math.cos(t * 3) * w * 0.3, h / 2 + Math.sin(t * 2) * h * 0.3, r, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#EED65A';
    x.font = `800 ${Math.round(w * 0.12)}px system-ui, sans-serif`;
    x.textAlign = 'center';
    x.fillText(`CLIP ${t.toFixed(1)}s`, w / 2, h * 0.15);
  };
  draw();
  const id = setInterval(draw, 1000 / 30);
  const stopped = new Promise((r) => (rec.onstop = r));
  rec.start(500);
  await new Promise((r) => setTimeout(r, seconds * 1000));
  rec.stop();
  await stopped;
  clearInterval(id);
  stream.getTracks().forEach((t) => t.stop());
  const blob = new Blob(parts, { type: (rec.mimeType || type).split(';')[0] });
  return blob.type === 'video/webm' ? fixWebmDuration(blob, seconds * 1000) : blob;
}

/** Ảnh logo mẫu (vòng tròn màu thương hiệu). */
export async function makeLogo() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 128, 128);
  g.addColorStop(0, '#4800A8'); g.addColorStop(0.5, '#1800F0'); g.addColorStop(1, '#00D878');
  x.fillStyle = g;
  x.beginPath(); x.arc(64, 64, 60, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#fff'; x.font = '800 54px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('A', 64, 68);
  return new Promise((r) => c.toBlob(r, 'image/png'));
}

const FOURCC = ['ftyp', 'moov', 'avc1', 'avcC', 'mp4a', 'esds', 'Opus', 'dOps', 'moof', 'mvex'];
const WEBM_IDS = ['V_VP8', 'V_VP9', 'V_MPEG4/ISO/AVC', 'A_OPUS', 'A_AAC'];

function findAscii(bytes, s) {
  const codes = Array.from(s, (ch) => ch.charCodeAt(0));
  outer: for (let i = 0; i <= bytes.length - codes.length; i++) {
    for (let k = 0; k < codes.length; k++) if (bytes[i + k] !== codes[k]) continue outer;
    return true;
  }
  return false;
}

/** Kiểm tệp ra: đọc lại bằng <video>, tìm hộp/ mã codec trong byte, giải mã lại tiếng để đo độ lớn. */
export async function inspect(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const markers = {};
  for (const s of [...FOURCC, ...WEBM_IDS]) markers[s] = findAscii(bytes, s);
  const url = URL.createObjectURL(blob);
  const v = document.createElement('video');
  v.muted = true;
  v.preload = 'metadata';
  v.src = url;
  const meta = await new Promise((resolve) => {
    v.onloadedmetadata = () => resolve(true);
    v.onerror = () => resolve(false);
    setTimeout(() => resolve(false), 15000);
  });
  let duration = v.duration;
  if (meta && !Number.isFinite(duration)) {
    // Mẹo đọc thời lượng WebM thiếu Duration: tua tới cuối.
    v.currentTime = 1e9;
    await new Promise((r) => { v.ondurationchange = r; setTimeout(r, 5000); });
    duration = v.duration;
  }
  const out = { size: blob.size, type: blob.type, playable: meta, duration, rawDuration: meta ? v.duration : null, width: v.videoWidth, height: v.videoHeight, markers };
  // Kiểm có tiếng thật: giải mã lại phần âm thanh của tệp video và đo RMS.
  try {
    const ac = new OfflineAudioContext(1, 1, 48000);
    const ab = await ac.decodeAudioData(bytes.buffer.slice(0));
    const d = ab.getChannelData(0);
    let sum = 0;
    for (let i = 0; i < d.length; i += 7) sum += d[i] * d[i];
    out.audio = { decoded: true, duration: ab.duration, channels: ab.numberOfChannels, rms: Math.sqrt(sum / Math.ceil(d.length / 7)) };
  } catch (e) {
    out.audio = { decoded: false, error: String(e && e.message || e) };
  }
  // Ảnh chụp một khung giữa video (để nhìn bằng mắt).
  try {
    v.currentTime = Math.min(Number.isFinite(duration) ? duration / 2 : 1, 3);
    await new Promise((r) => { v.onseeked = r; setTimeout(r, 5000); });
    const c = document.createElement('canvas');
    c.width = Math.round(v.videoWidth / 4); c.height = Math.round(v.videoHeight / 4);
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    out.thumb = c.toDataURL('image/jpeg', 0.8);
  } catch { /* bỏ qua */ }
  v.removeAttribute('src'); v.load();
  URL.revokeObjectURL(url);
  return out;
}

/**
 * Chạy một lượt dựng với dữ liệu mẫu.
 * opts: { scenes, seconds, width, height, clip, logo, broken, subtitle, brand, abortAtProgress, abortAfterMs, keep }
 */
export async function run(opts = {}) {
  const n = opts.scenes ?? 3;
  const seconds = opts.seconds ?? 6;
  const audio = opts.audioBlob || await makeAudio(seconds);
  const scenes = [];
  for (let i = 0; i < n; i++) {
    const text = TEXTS[i % TEXTS.length];
    if (opts.clips) scenes.push({ media: { kind: 'video', src: opts.clips[i % opts.clips.length] }, text });
    else if (opts.plainBg) scenes.push({ media: { kind: 'image', src: await makePlain(1080, 1920) }, text });
    else if (opts.clip && i === 1) scenes.push({ media: { kind: 'video', src: await makeClip(opts.clipSeconds ?? 2) }, text });
    else if (opts.badClip && i === 1) scenes.push({ media: { kind: 'video', src: await makeLogo() }, text });
    else if (opts.broken && i === n - 1) scenes.push({ media: { kind: 'image', src: 'https://invalid.example.invalid/khong-co.jpg' }, text });
    else {
      const dims = [[1200, 1600], [1600, 900], [1000, 1000], [900, 1600]][i % 4];
      scenes.push({ media: { kind: 'image', src: await makeImage(i, dims[0], dims[1]) }, text });
    }
  }
  const brand = opts.brand === false ? undefined : { name: opts.brand ?? 'ADS-Nolimit', logo: opts.logo ? await makeLogo() : undefined };
  const ctrl = new AbortController();
  const progress = [];
  let abortTimer;
  if (opts.abortAfterMs) abortTimer = setTimeout(() => ctrl.abort(), opts.abortAfterMs);
  const memBefore = performance.memory ? performance.memory.usedJSHeapSize : null;
  let ac = null;
  if (opts.audioContext) {
    // Như giao diện thật: tạo + resume AudioContext ngay trong cú bấm rồi đưa cho bộ dựng.
    ac = new (window.AudioContext || window.webkitAudioContext)();
    await ac.resume().catch(() => {});
    const orig = ac.createMediaStreamDestination.bind(ac);
    ac.createMediaStreamDestination = () => { ac.__used = true; return orig(); };
  }
  let peakHeap = 0;
  const t0 = performance.now();
  try {
    const res = await renderVideo({
      scenes,
      audio,
      audioContext: ac || undefined,
      width: opts.width,
      height: opts.height,
      fps: opts.fps,
      brand,
      subtitle: opts.subtitle,
      aiLabel: opts.aiLabel,
      signal: ctrl.signal,
      onProgress: (p) => {
        progress.push(p);
        const m = performance.memory ? performance.memory.usedJSHeapSize : 0;
        if (m > peakHeap) peakHeap = m;
        if (opts.onProgress) opts.onProgress(p);
        if (opts.abortAtProgress != null && p >= opts.abortAtProgress) ctrl.abort();
      },
    });
    const ms = performance.now() - t0;
    if (opts.keep !== false) window.__lastResult = res;
    return {
      ok: true,
      ms,
      mime: res.mime,
      durationSec: res.durationSec,
      size: res.blob.size,
      blobType: res.blob.type,
      progressCount: progress.length,
      progressFirst: progress[0],
      progressLast: progress[progress.length - 1],
      progressMonotonic: progress.every((p, i) => i === 0 || p >= progress[i - 1]),
      memBefore,
      memAfter: performance.memory ? performance.memory.usedJSHeapSize : null,
      stats: res.stats || null,
      peakHeap,
      acState: ac ? ac.state : null,
      acUsed: ac ? !!ac.__used : null,
    };
  } catch (e) {
    return { ok: false, ms: performance.now() - t0, name: e && e.name, message: e && e.message, isError: e instanceof Error, progressLast: progress[progress.length - 1] };
  } finally {
    clearTimeout(abortTimer);
    if (ac && ac.state !== 'closed') ac.close().catch(() => {});
  }
}

/** Ảnh nền xám phẳng (để dò vị trí nhãn sáng trên khung). */
async function makePlain(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = '#6b6f7a';
  x.fillRect(0, 0, w, h);
  return new Promise((r) => c.toBlob(r, 'image/png'));
}

/** Clip H.264 1080×1920 tự dựng bằng chính bộ dựng (ảnh mẫu, không chữ) — dùng cho ca đo bộ nhớ nhiều clip. */
export async function makeHdClip(i, seconds = 5) {
  const out = await renderVideo({
    scenes: [{ media: { kind: 'image', src: await makeImage(i, 1200, 1600) }, text: '' }],
    audio: await makeAudio(seconds),
    subtitle: false,
    aiLabel: '',
  });
  return out.blob;
}

/**
 * Dò dải hàng có chữ trắng (nhãn AI bên phải, tên kênh bên trái) ở khung t giây của video ra.
 * Trả { right: [đầu, cuối], left: [đầu, cuối] } theo tỉ lệ chiều cao (0..1), null nếu không thấy.
 */
export async function labelBands(blob, t = 1) {
  const url = URL.createObjectURL(blob);
  const v = document.createElement('video');
  v.muted = true;
  v.src = url;
  await new Promise((r) => { v.onloadeddata = r; v.onerror = r; });
  v.currentTime = t;
  await new Promise((r) => { v.onseeked = r; setTimeout(r, 3000); });
  const c = document.createElement('canvas');
  c.width = Math.round(v.videoWidth / 2);
  c.height = Math.round(v.videoHeight / 2);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(v, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  const band = (x0, x1) => {
    let first = -1, last = -1;
    for (let y = 0; y < c.height * 0.5; y++) {
      let n = 0;
      for (let xx = Math.round(x0 * c.width); xx < Math.round(x1 * c.width); xx++) {
        const i = (y * c.width + xx) * 4;
        if (d[i] > 225 && d[i + 1] > 225 && d[i + 2] > 225) n++;
      }
      if (n >= 3) { if (first < 0) first = y; last = y; }
    }
    return first < 0 ? null : [first / c.height, last / c.height];
  };
  v.removeAttribute('src'); v.load();
  URL.revokeObjectURL(url);
  return { right: band(0.55, 1), left: band(0, 0.45) };
}

/** Tâm quả bóng xanh (#00D878) của clip mẫu trong video ra ở các thời điểm `times` (null nếu không thấy). */
async function ballTrack(blob, times) {
  const url = URL.createObjectURL(blob);
  const v = document.createElement('video');
  v.muted = true;
  v.src = url;
  await new Promise((r) => { v.onloadeddata = r; v.onerror = r; });
  const c = document.createElement('canvas');
  c.width = Math.round(v.videoWidth / 4);
  c.height = Math.round(v.videoHeight / 4);
  const x = c.getContext('2d', { willReadFrequently: true });
  const out = [];
  for (const t of times) {
    v.currentTime = t;
    await new Promise((r) => { v.onseeked = r; setTimeout(r, 3000); });
    x.drawImage(v, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let sx = 0, sy = 0, n = 0;
    const y0 = Math.round(c.height * 0.15); // bỏ dải nhãn/logo phía trên
    for (let y = y0; y < c.height; y++) for (let xx = 0; xx < c.width; xx++) {
      const i = (y * c.width + xx) * 4;
      if (d[i] < 90 && d[i + 1] > 170 && d[i + 2] > 70 && d[i + 2] < 170) { sx += xx; sy += y; n++; }
    }
    out.push(n > 20 ? [(sx / n) * 4, (sy / n) * 4] : null);
  }
  v.removeAttribute('src'); v.load();
  URL.revokeObjectURL(url);
  return out;
}

/**
 * So khung clip giữa chế độ PHÁT + requestVideoFrameCallback và chế độ TUA TỪNG KHUNG (chuẩn), cùng một clip.
 * Video 1 cảnh = clip (lặp), không phụ đề, không nhãn. Trả độ lệch tâm bóng (px trên khung 1080×1920).
 */
export async function compareClipModes(seconds = 4) {
  const clip = await makeClip(2);
  const audio = await makeAudio(seconds);
  const input = () => ({ scenes: [{ media: { kind: 'video', src: clip }, text: '' }], audio, subtitle: false, aiLabel: '' });
  const t0 = performance.now();
  const play = await renderVideo(input());
  const playMs = performance.now() - t0;
  const proto = HTMLVideoElement.prototype;
  const saved = proto.requestVideoFrameCallback;
  delete proto.requestVideoFrameCallback;
  let seek, seekMs;
  try {
    const t1 = performance.now();
    seek = await renderVideo(input());
    seekMs = performance.now() - t1;
  } finally {
    if (saved) proto.requestVideoFrameCallback = saved;
  }
  const times = [];
  for (let t = 0.2; t < seconds - 0.1; t += 0.1) times.push(Math.round(t * 1000) / 1000);
  const a = await ballTrack(play.blob, times);
  const b = await ballTrack(seek.blob, times);
  const diffs = [];
  times.forEach((t, i) => { if (a[i] && b[i]) diffs.push(Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1])); });
  diffs.sort((p, q) => p - q);
  return {
    samples: times.length,
    matched: diffs.length,
    medianPx: diffs[Math.floor(diffs.length / 2)] ?? null,
    p90Px: diffs[Math.floor(diffs.length * 0.9)] ?? null,
    maxPx: diffs[diffs.length - 1] ?? null,
    playMs, seekMs,
    playStats: play.stats, seekStats: seek.stats,
  };
}

/**
 * Clip mẫu (nền #0E0F14) có thật trên khung ở các thời điểm `times`? Trả mảng tỉ lệ điểm ảnh gần màu nền clip
 * ở dải giữa khung (30–60% chiều cao). Nền thay thế (gradient thương hiệu) cho tỉ lệ ~0.
 */
export async function clipPresence(blob, times) {
  const url = URL.createObjectURL(blob);
  const v = document.createElement('video');
  v.muted = true;
  v.src = url;
  await new Promise((r) => { v.onloadeddata = r; v.onerror = r; });
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.round(v.videoWidth / 4));
  c.height = Math.max(2, Math.round(v.videoHeight / 4));
  const x = c.getContext('2d', { willReadFrequently: true });
  const out = [];
  for (const t of times) {
    v.currentTime = t;
    await new Promise((r) => { v.onseeked = r; setTimeout(r, 3000); });
    x.drawImage(v, 0, 0, c.width, c.height);
    const y0 = Math.round(c.height * 0.3), y1 = Math.round(c.height * 0.6);
    const d = x.getImageData(0, y0, c.width, y1 - y0).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 14) < 14 && Math.abs(d[i + 1] - 15) < 14 && Math.abs(d[i + 2] - 20) < 14) n++;
    out.push(n / (d.length / 4));
  }
  v.removeAttribute('src'); v.load();
  URL.revokeObjectURL(url);
  return out;
}

/** Clip mẫu dưới dạng base64 (để bài thử phục vụ qua page.route như clip Pexels). */
export async function clipBase64(seconds = 2) {
  const b = await makeClip(seconds);
  const u = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return { b64: btoa(s), type: b.type };
}

window.studioTest = { run, inspect, compareClipModes, clipPresence, clipBase64, labelBands, makeHdClip, makeAudio, makeImage, makeClip, makeLogo, canRenderMp4, detectRenderPath, renderVideo };

// ───── Giao diện tay ─────
const $ = (id) => document.getElementById(id);
const log = (s) => { $('log').textContent = s; };
let ctrl = null;
let lastUrl = null;

detectRenderPath().then((p) => {
  log(p
    ? `Đường dựng: ${p.engine === 'webcodecs' ? 'WebCodecs (nhanh)' : 'MediaRecorder (thời gian thực)'} · ${p.container.toUpperCase()} · hình ${p.video} · tiếng ${p.audio} · hardwareAcceleration ${p.hardwareAcceleration}\ncanRenderMp4() = ${canRenderMp4()}`
    : 'Trình duyệt này không dựng được video.');
});

$('go').addEventListener('click', async () => {
  const [w, h] = $('size').value.split('x').map(Number);
  $('go').disabled = true;
  $('stop').disabled = false;
  $('bar').value = 0;
  const started = performance.now();
  log('Đang tạo dữ liệu mẫu…');
  const abortCtrl = new AbortController();
  ctrl = abortCtrl;
  try {
    const n = Math.max(1, Math.min(12, Number($('scenes').value) || 4));
    const seconds = Math.max(2, Math.min(120, Number($('secs').value) || 12));
    const audio = await makeAudio(seconds);
    const scenes = [];
    for (let i = 0; i < n; i++) {
      const text = TEXTS[i % TEXTS.length];
      if ($('clip').checked && i === 1) scenes.push({ media: { kind: 'video', src: await makeClip(2) }, text });
      else if ($('broken').checked && i === n - 1) scenes.push({ media: { kind: 'image', src: 'https://invalid.example.invalid/khong-co.jpg' }, text });
      else scenes.push({ media: { kind: 'image', src: await makeImage(i, ...[[1200, 1600], [1600, 900], [1000, 1000]][i % 3]) }, text });
    }
    log('Đang dựng…');
    const t0 = performance.now();
    const res = await renderVideo({
      scenes,
      audio,
      width: w,
      height: h,
      brand: { name: $('brand').value, logo: $('logo').checked ? await makeLogo() : undefined },
      subtitle: $('subs').checked,
      signal: abortCtrl.signal,
      onProgress: (p) => { $('bar').value = p; },
    });
    const ms = performance.now() - t0;
    if (lastUrl) URL.revokeObjectURL(lastUrl);
    lastUrl = URL.createObjectURL(res.blob);
    $('player').src = lastUrl;
    $('dl').href = lastUrl;
    $('dl').download = `video-thu.${res.mime === 'video/mp4' ? 'mp4' : 'webm'}`;
    const path = await detectRenderPath(w, h, 30);
    $('stats').innerHTML = '';
    const rows = [
      ['Thời gian dựng', `${(ms / 1000).toFixed(1)} giây (cả tạo mẫu: ${((performance.now() - started) / 1000).toFixed(1)} giây)`],
      ['Độ dài video', `${res.durationSec.toFixed(2)} giây`],
      ['Tỉ lệ', `${(res.durationSec / (ms / 1000)).toFixed(2)}× thời gian thực`],
      ['Định dạng', res.mime],
      ['Dung lượng', `${(res.blob.size / 1048576).toFixed(2)} MB`],
      ['Đường dựng', path ? `${path.engine} · ${path.video} · ${path.audio} · hw ${path.hardwareAcceleration}` : '?'],
      ...statRows(res.stats),
    ];
    for (const [k, v] of rows) {
      const dt = document.createElement('dt'); dt.textContent = k;
      const dd = document.createElement('dd'); dd.textContent = v;
      $('stats').append(dt, dd);
    }
    $('result').hidden = false;
    log('Xong.');
  } catch (e) {
    log(`${e && e.name === 'AbortError' ? 'Đã hủy' : 'Lỗi'}: ${e && e.message}`);
  } finally {
    $('go').disabled = false;
    $('stop').disabled = true;
    ctrl = null;
  }
});

$('stop').addEventListener('click', () => ctrl && ctrl.abort());

/** Các dòng số đo từng pha (RenderOutput.stats) cho bảng kết quả. */
function statRows(st) {
  if (!st) return [];
  const ms = (v) => `${(v / 1000).toFixed(2)} giây`;
  const pct = (v) => `${((v / Math.max(1, st.totalMs)) * 100).toFixed(0)}%`;
  const row = (k, v) => [k, `${ms(v)} (${pct(v)})`];
  return [
    ['hardwareAcceleration', st.hardwareAcceleration],
    ['Bộ mã hóa', `${st.videoCodec} · ${st.audioCodec} · ${(st.bitrate / 1e6).toFixed(1)} Mbps · ${st.width}×${st.height}@${st.fps}`],
    ['Số khung', String(st.frames)],
    row('Tải (giọng, hình, chữ)', st.loadMs),
    row('Chuẩn bị hình (ảnh, clip)', st.mediaMs),
    row('Vẽ canvas', st.drawMs),
    row('Tạo VideoFrame + encode()', st.frameMs),
    row('Chờ bộ mã hóa video', st.encodeWaitMs),
    row('Mã hóa âm thanh', st.audioMs),
    row('Flush + đóng gói (mux)', st.muxMs),
    row('Nhường giao diện', st.yieldMs),
    ['Tổng', `${ms(st.totalMs)} · ${st.realtimeFactor.toFixed(2)}× thời gian thực`],
    ['Máy chậm (slow)', st.slow ? 'CÓ — nên dùng 720×1280' : 'không'],
    ...(st.fallbackFrom ? [['Đã chuyển đường vì', st.fallbackFrom]] : []),
  ];
}
