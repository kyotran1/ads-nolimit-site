/**
 * Bộ dựng video "Xây kênh AI" chạy NGAY TRONG TRÌNH DUYỆT (không tốn máy chủ).
 *
 * Hợp đồng (docs/superpowers/plans/2026-12-14-xay-kenh-ai-web.md, mục "Bộ dựng video"):
 *   renderVideo(input) → { blob, mime, durationSec };  canRenderMp4() → boolean.
 *
 * Khung mặc định 1080×1920, 30 hình/giây. Ảnh phủ kín khung + Ken Burns nhẹ (phóng 1.00→1.08, trôi nhẹ,
 * hướng đổi theo cảnh); clip phát tắt tiếng, lặp nếu ngắn hơn cảnh. Chuyển cảnh mờ chéo 0,3 giây.
 * Phụ đề chữ trắng viền đen + bóng, Be Vietnam Pro đậm ~64px, ≤ 2 dòng, ~7 từ/cụm, ở ~70% chiều cao.
 * Nhãn AI góc trên phải, tên/logo thương hiệu góc trên trái. Thời lượng = độ dài âm thanh.
 *
 * Đường dựng (chọn tự động, theo thứ tự):
 *   1. WebCodecs H.264 + AAC → mp4-muxer  (nhanh hơn thời gian thực, MP4 chuẩn — Chrome/Edge Windows, macOS)
 *   2. MediaRecorder MP4 có AAC            (thời gian thực — Safari)
 *   3. WebCodecs H.264 + Opus → mp4-muxer (nhanh; máy không có bộ mã hóa AAC như Chrome Linux, Firefox)
 *   4. MediaRecorder MP4 bất kỳ / WebM      (thời gian thực — dự phòng cuối)
 * Đường WebCodecs dựng theo THỜI GIAN LOGIC (khung thứ f ở thời điểm f/fps) nên tab bị ẩn không lệch hình.
 * Đường MediaRecorder bám theo đồng hồ âm thanh nên hình luôn khớp tiếng (tab ẩn có thể giảm số khung).
 */
import { Muxer, StreamTarget } from 'mp4-muxer';
import { buildCues, cueAt, fitLines, sceneTimings, type Cue, type TimeSpan } from './subtitles';
import fontLatin800 from '@fontsource/be-vietnam-pro/files/be-vietnam-pro-latin-800-normal.woff2?url';
import fontLatinExt800 from '@fontsource/be-vietnam-pro/files/be-vietnam-pro-latin-ext-800-normal.woff2?url';
import fontVi800 from '@fontsource/be-vietnam-pro/files/be-vietnam-pro-vietnamese-800-normal.woff2?url';
import fontLatin600 from '@fontsource/be-vietnam-pro/files/be-vietnam-pro-latin-600-normal.woff2?url';
import fontLatinExt600 from '@fontsource/be-vietnam-pro/files/be-vietnam-pro-latin-ext-600-normal.woff2?url';
import fontVi600 from '@fontsource/be-vietnam-pro/files/be-vietnam-pro-vietnamese-600-normal.woff2?url';

// ───────────────────────────── Hợp đồng ─────────────────────────────

export interface RenderScene { media: { kind: 'image' | 'video'; src: Blob | string }; text: string; }
export interface RenderInput {
  scenes: RenderScene[];
  audio: Blob;                 // MP3 từ trạm
  width?: number; height?: number; fps?: number;   // mặc định 1080, 1920, 30
  brand?: { name?: string; logo?: Blob | string };
  aiLabel?: string;            // mặc định 'Nội dung tạo bằng AI'
  subtitle?: boolean;          // mặc định true
  onProgress?: (p: number) => void;               // 0..1
  signal?: AbortSignal;
  /**
   * AudioContext do giao diện tạo + resume() NGAY TRONG CÚ BẤM (để trình duyệt không chặn âm thanh).
   * Bộ dựng dùng nó ở đường MediaRecorder nếu có và KHÔNG đóng nó (giao diện tự quản lý).
   */
  audioContext?: AudioContext;
}
export interface RenderOutput { blob: Blob; mime: 'video/mp4' | 'video/webm'; durationSec: number; stats?: RenderStats; }

/**
 * Số đo từng pha của một lượt dựng (trường tùy chọn, ngoài hợp đồng gốc; giao diện có thể bỏ qua).
 * Thời gian tính bằng mili giây trên luồng chính; mã hóa video chạy song song nên `encodeWaitMs` là lúc
 * luồng chính phải ĐỨNG CHỜ bộ mã hóa (backpressure) — lớn nghĩa là bộ mã hóa là nút thắt.
 */
export interface RenderStats {
  engine: 'webcodecs' | 'mediarecorder';
  videoCodec: string;
  audioCodec: string;
  /** Giá trị hardwareAcceleration đã cấu hình cho VideoEncoder ('n/a' với MediaRecorder). */
  hardwareAcceleration: string;
  width: number;
  height: number;
  fps: number;
  bitrate: number;
  frames: number;
  durationSec: number;
  totalMs: number;
  /** Giải mã giọng đọc, tải ảnh/clip, nạp chữ. */
  loadMs: number;
  /** Chuẩn bị hình mỗi khung: giải mã ảnh, tua/chờ khung clip. */
  mediaMs: number;
  /** Ra lệnh vẽ canvas (nền + chuyển cảnh + phụ đề + nhãn). Trình duyệt HOÃN việc tô điểm ảnh thật… */
  drawMs: number;
  /** …tới lúc chụp khung: tạo VideoFrame từ canvas (gồm tô điểm ảnh + đọc khung) + gọi encode(). */
  frameMs: number;
  /** Đứng chờ hàng đợi bộ mã hóa video vơi bớt (encodeQueueSize). */
  encodeWaitMs: number;
  /** Mã hóa âm thanh (tạo AudioData + encode + chờ hàng đợi). */
  audioMs: number;
  /** flush bộ mã hóa + đóng gói MP4 (mux) / dừng MediaRecorder. */
  muxMs: number;
  /** Nhường luồng chính cho giao diện. */
  yieldMs: number;
  /** Giây video dựng được trên mỗi giây chờ (>1 = nhanh hơn thời gian thực). */
  realtimeFactor: number;
  /** true nếu sau ~3 giây đầu đo được chậm hơn thời gian thực → nên đề xuất khung 720×1280. */
  slow: boolean;
  /** Đường WebCodecs hỏng và đã chuyển sang đường khác (lý do). */
  fallbackFrom?: string;
  /** Chỉ số cảnh (0-based) có hình/clip nhưng bị thay bằng nền thay thế: tải hỏng, ảnh hỏng, clip hỏng giữa chừng. */
  failedScenes: number[];
}

/** Thông tin đường dựng sẽ chạy (cho trang thử / chẩn đoán; không thuộc hợp đồng bắt buộc). */
export interface RenderPathInfo {
  engine: 'webcodecs' | 'mediarecorder';
  container: 'mp4' | 'webm';
  video: string;
  audio: string;
  /** true = dựng theo thời gian thực (MediaRecorder): 60 giây video mất ~60 giây. */
  realtime: boolean;
  /** hardwareAcceleration sẽ cấu hình cho VideoEncoder ('n/a' với MediaRecorder). */
  hardwareAcceleration: string;
  /** Mã tiếng trong tệp ra: 'aac' (mp4a) hoặc 'opus'. */
  audioCodec: 'aac' | 'opus';
}

// ───────────────────────────── Hằng số ─────────────────────────────

const DEFAULT_LABEL = 'Nội dung tạo bằng AI';
const FAMILY = 'XKAI Be Vietnam Pro';
const FONT_STACK = `"${FAMILY}", "Be Vietnam Pro", "Segoe UI", Arial, sans-serif`;
const XFADE = 0.3; // giây, chuyển cảnh mờ chéo
const CLIP_RATE = 2; // tốc độ phát clip khi "bước bằng cách phát"
const KB_ZOOM = 0.08; // Ken Burns: phóng 1.00 → 1.08
const SAMPLE_RATE = 48000;
const AUDIO_BITRATE = 128_000;
const MAX_AUDIO_SEC = 600;
const MAX_SCENES = 60;
const MEDIA_TIMEOUT_MS = 60_000;
const MAX_MEDIA_BYTES = 200 * 1024 * 1024;
const BRAND = {
  bg: '#050507',
  violet: '#4800A8',
  blue: '#1800F0',
  teal: '#189090',
  green: '#00D878',
  sun: '#EED65A',
};
const RANGE_LATIN =
  'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const RANGE_LATIN_EXT =
  'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
const RANGE_VI =
  'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB';

// ───────────────────────────── Tiện ích chung ─────────────────────────────

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;

function abortError(): Error {
  try {
    return new DOMException('Đã hủy dựng video.', 'AbortError');
  } catch {
    const e = new Error('Đã hủy dựng video.');
    e.name = 'AbortError';
    return e;
  }
}

function isAbort(e: unknown): boolean {
  return !!e && typeof e === 'object' && (e as { name?: string }).name === 'AbortError';
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw abortError();
}

/** Lỗi bộ mã hóa WebCodecs: được phép thử lại bằng đường MediaRecorder. */
class EncoderFailure extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EncoderFailure';
  }
}

/** AbortController bị hủy theo `parent` (nếu có); `dispose()` gỡ trình nghe khỏi `parent`. */
function linkedController(parent?: AbortSignal): { ctrl: AbortController; dispose: () => void } {
  const ctrl = new AbortController();
  if (!parent) return { ctrl, dispose: () => {} };
  const onAbort = () => ctrl.abort();
  if (parent.aborted) ctrl.abort();
  else parent.addEventListener('abort', onAbort, { once: true });
  return { ctrl, dispose: () => parent.removeEventListener('abort', onAbort) };
}

/** Chờ promise nhưng bỏ ngay khi bị hủy. */
function abortable<T>(p: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return p;
  if (signal.aborted) return Promise.reject(abortError());
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    p.then(
      (v) => {
        signal.removeEventListener('abort', onAbort);
        resolve(v);
      },
      (e) => {
        signal.removeEventListener('abort', onAbort);
        reject(e);
      },
    );
  });
}

/** Nhường luồng chính một nhịp (MessageChannel không bị bóp nhịp khi tab ẩn như setTimeout). */
function yieldTask(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof MessageChannel === 'undefined') {
      setTimeout(resolve, 0);
      return;
    }
    const ch = new MessageChannel();
    ch.port1.onmessage = () => {
      ch.port1.close();
      resolve();
    };
    ch.port2.postMessage(0);
  });
}

/** Chờ một trong các sự kiện `ok` (resolve) hoặc `bad` (reject), có hạn giờ. */
function waitEvent(
  target: EventTarget,
  ok: string[],
  bad: string[],
  timeoutMs: number,
  signal?: AbortSignal,
  timeoutMessage = 'Hết thời gian chờ.',
): Promise<Event> {
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cleanup = () => {
      if (timer) clearTimeout(timer);
      for (const n of ok) target.removeEventListener(n, onOk);
      for (const n of bad) target.removeEventListener(n, onBad);
      signal?.removeEventListener('abort', onAbort);
    };
    const onOk = (e: Event) => {
      cleanup();
      resolve(e);
    };
    const onBad = (e: Event) => {
      cleanup();
      reject(Object.assign(new Error(timeoutMessage), { event: e }));
    };
    const onAbort = () => {
      cleanup();
      reject(abortError());
    };
    for (const n of ok) target.addEventListener(n, onOk);
    for (const n of bad) target.addEventListener(n, onBad);
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) return onAbort();
    if (timeoutMs > 0) timer = setTimeout(() => {
      cleanup();
      reject(new Error(timeoutMessage));
    }, timeoutMs);
  });
}

function createCanvas(w: number, h: number, needElement = false): AnyCanvas {
  if (!needElement && typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function ctx2d(c: AnyCanvas, alpha = true): Ctx2D {
  // Canvas vẽ bằng CPU (willReadFrequently) mặc định: đo trên PC Windows GTX 1050 (14/12), canvas GPU bắt Chrome đọc ngược
  // từng khung → 0,62× thời gian thực; canvas CPU → 0,99×. Đặt localStorage 'xkai-gpu-canvas' = '1' để thử lại đường GPU.
  let cpu = true;
  try {
    cpu = !(typeof localStorage !== 'undefined' && localStorage.getItem('xkai-gpu-canvas') === '1');
  } catch {
    cpu = true;
  }
  const ctx = c.getContext('2d', { alpha, ...(cpu ? { willReadFrequently: true } : {}) }) as Ctx2D | null;
  if (!ctx) throw new Error('Trình duyệt không cấp được vùng vẽ (canvas). Hãy đóng bớt tab rồi thử lại.');
  return ctx;
}

function roundRect(ctx: Ctx2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// ───────────────────────────── Chữ ─────────────────────────────

let fontsReady: Promise<void> | null = null;

/** Nạp Be Vietnam Pro (600, 800; đủ bộ Latin + Tiếng Việt) rồi chờ document.fonts.load. Lỗi mạng → vẽ bằng chữ dự phòng. */
function loadFonts(sample: string): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
  if (!fontsReady) {
    fontsReady = (async () => {
      if (typeof FontFace !== 'undefined') {
        const specs: [string, string, string][] = [
          [fontLatin800, RANGE_LATIN, '800'],
          [fontLatinExt800, RANGE_LATIN_EXT, '800'],
          [fontVi800, RANGE_VI, '800'],
          [fontLatin600, RANGE_LATIN, '600'],
          [fontLatinExt600, RANGE_LATIN_EXT, '600'],
          [fontVi600, RANGE_VI, '600'],
        ];
        const faces = specs.map(
          ([url, unicodeRange, weight]) =>
            new FontFace(FAMILY, `url(${JSON.stringify(url)}) format("woff2")`, { weight, unicodeRange, style: 'normal' }),
        );
        for (const f of faces) document.fonts.add(f);
        await Promise.all(faces.map((f) => f.load()));
      }
    })().catch((e) => {
      fontsReady = null;
      console.warn('[studio] Không nạp được chữ Be Vietnam Pro, dùng chữ dự phòng.', e);
    });
  }
  return fontsReady.then(async () => {
    try {
      await Promise.all([
        document.fonts.load(`800 64px ${FONT_STACK}`, sample || 'Ấ'),
        document.fonts.load(`600 28px ${FONT_STACK}`, sample || 'Ấ'),
      ]);
    } catch {
      /* vẽ bằng chữ dự phòng */
    }
  });
}

// ───────────────────────────── Chọn đường dựng ─────────────────────────────

type Plan =
  | { kind: 'webcodecs'; videoCodec: string; hw: HwPref; audioCodec: 'aac' | 'opus'; audioCodecString: string }
  | { kind: 'recorder'; mimeType: string; container: 'mp4' | 'webm' };

const planCache = new Map<string, Promise<Plan | null>>();
let lastPlanMp4: boolean | null = null;

function hasWebCodecs(): boolean {
  return (
    typeof window !== 'undefined' &&
    (window.isSecureContext ?? true) &&
    typeof VideoEncoder === 'function' &&
    typeof VideoFrame === 'function' &&
    typeof AudioEncoder === 'function' &&
    typeof AudioData === 'function'
  );
}

function hasRecorder(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof MediaRecorder === 'function' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function' &&
    typeof (window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext) === 'function'
  );
}

function recorderSupports(t: string): boolean {
  try {
    return MediaRecorder.isTypeSupported(t);
  } catch {
    return false;
  }
}

/** Mức H.264 đủ cho khung + nhịp hình (macroblock/khung và macroblock/giây). */
function avcLevelHex(w: number, h: number, fps: number): string {
  const mbs = Math.ceil(w / 16) * Math.ceil(h / 16);
  const rate = mbs * fps;
  const levels: [number, number, string][] = [
    [8192, 245760, '28'], // 4.0
    [8704, 522240, '2a'], // 4.2
    [22080, 589824, '32'], // 5.0
    [36864, 983040, '33'], // 5.1
    [36864, 2073600, '34'], // 5.2
  ];
  for (const [maxFs, maxRate, hex] of levels) if (mbs <= maxFs && rate <= maxRate) return hex;
  return '34';
}

/** ~6,8 Mbps cho 1080×1920@30 (khoảng 6–8 Mbps hợp với video dọc mạng xã hội), ~3 Mbps cho 720×1280. */
function videoBitrate(w: number, h: number, fps: number): number {
  return Math.round(Math.min(12_000_000, Math.max(1_500_000, w * h * fps * 0.11)));
}

type HwPref = 'prefer-hardware' | 'no-preference';

function videoConfig(codec: string, w: number, h: number, fps: number, hw: HwPref = 'no-preference'): VideoEncoderConfig {
  return {
    codec,
    width: w,
    height: h,
    bitrate: videoBitrate(w, h, fps),
    framerate: fps,
    avc: { format: 'avc' },
    hardwareAcceleration: hw,
  };
}

function audioConfig(codec: string): AudioEncoderConfig {
  return { codec, sampleRate: SAMPLE_RATE, numberOfChannels: 2, bitrate: AUDIO_BITRATE };
}

/** Thử bộ mã hóa PHẦN CỨNG trước (nhanh hơn nhiều trên máy có card đồ họa), rồi mới để trình duyệt tự chọn. */
async function supportedVideoCodec(w: number, h: number, fps: number): Promise<{ codec: string; hw: HwPref } | null> {
  const lv = avcLevelHex(w, h, fps);
  for (const hw of ['prefer-hardware', 'no-preference'] as const) {
    for (const prefix of ['avc1.6400', 'avc1.4d00', 'avc1.42e0']) {
      const codec = prefix + lv;
      try {
        const r = await VideoEncoder.isConfigSupported(videoConfig(codec, w, h, fps, hw));
        if (r.supported) return { codec, hw };
      } catch {
        /* thử cấu hình kế */
      }
    }
  }
  return null;
}

async function audioSupported(codec: string): Promise<boolean> {
  try {
    return !!(await AudioEncoder.isConfigSupported(audioConfig(codec))).supported;
  } catch {
    return false;
  }
}

const MR_MP4_AAC = [
  'video/mp4;codecs="avc1.640028,mp4a.40.2"',
  'video/mp4;codecs="avc1.42E01E,mp4a.40.2"',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a',
];
const MR_OTHER = [
  'video/mp4;codecs=avc1,opus',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

async function choosePlan(w: number, h: number, fps: number): Promise<Plan | null> {
  const wc = hasWebCodecs();
  const mr = hasRecorder();
  const vc = wc ? await supportedVideoCodec(w, h, fps) : null;
  if (vc && (await audioSupported('mp4a.40.2')))
    return { kind: 'webcodecs', videoCodec: vc.codec, hw: vc.hw, audioCodec: 'aac', audioCodecString: 'mp4a.40.2' };
  if (mr) for (const t of MR_MP4_AAC) if (recorderSupports(t)) return { kind: 'recorder', mimeType: t, container: 'mp4' };
  if (vc && (await audioSupported('opus')))
    return { kind: 'webcodecs', videoCodec: vc.codec, hw: vc.hw, audioCodec: 'opus', audioCodecString: 'opus' };
  if (mr)
    for (const t of MR_OTHER)
      if (recorderSupports(t)) return { kind: 'recorder', mimeType: t, container: t.startsWith('video/mp4') ? 'mp4' : 'webm' };
  return null;
}

function getPlan(w: number, h: number, fps: number): Promise<Plan | null> {
  const key = `${w}x${h}@${fps}`;
  let p = planCache.get(key);
  if (!p) {
    p = choosePlan(w, h, fps).then((plan) => {
      lastPlanMp4 = !!plan && (plan.kind === 'webcodecs' || plan.container === 'mp4');
      return plan;
    });
    planCache.set(key, p);
  }
  return p;
}

/**
 * Tiếng trong tệp MediaRecorder: mp4a → AAC; WebM hoặc ghi rõ opus → Opus. "video/mp4" trơn chỉ được chọn khi trình duyệt
 * KHÔNG nhận "video/mp4;codecs=avc1,opus" (thứ tự trong MR_OTHER) → thực tế là Safari, ghi AAC.
 */
function recorderAudioCodec(plan: Extract<Plan, { kind: 'recorder' }>): 'aac' | 'opus' {
  if (/mp4a/i.test(plan.mimeType)) return 'aac';
  if (plan.container === 'webm' || /opus/i.test(plan.mimeType)) return 'opus';
  return 'aac';
}

function planInfo(plan: Plan): RenderPathInfo {
  if (plan.kind === 'webcodecs')
    return {
      engine: 'webcodecs',
      container: 'mp4',
      video: plan.videoCodec,
      audio: plan.audioCodec === 'aac' ? 'AAC (mp4a.40.2)' : 'Opus',
      realtime: false,
      hardwareAcceleration: plan.hw,
      audioCodec: plan.audioCodec,
    };
  return {
    engine: 'mediarecorder',
    container: plan.container,
    video: plan.mimeType,
    audio: /mp4a/.test(plan.mimeType) ? 'AAC' : plan.container === 'webm' ? 'Opus' : 'theo trình duyệt',
    realtime: true,
    hardwareAcceleration: 'n/a',
    audioCodec: recorderAudioCodec(plan),
  };
}

/** Đường dựng trình duyệt này sẽ dùng (null = không dựng được). */
export async function detectRenderPath(width = 1080, height = 1920, fps = 30): Promise<RenderPathInfo | null> {
  const plan = await getPlan(even(width), even(height), fps);
  return plan ? planInfo(plan) : null;
}

/**
 * true nếu trình duyệt ra được tệp MP4. Trả kết quả dò chính xác (isConfigSupported) khi đã dò xong
 * (bắt đầu dò ngay khi nạp mô-đun); trước đó trả ước lượng theo tính năng có sẵn.
 */
export function canRenderMp4(): boolean {
  if (lastPlanMp4 !== null) return lastPlanMp4;
  if (typeof window === 'undefined') return false;
  if (hasWebCodecs()) return true;
  return hasRecorder() && recorderSupports('video/mp4');
}

if (typeof window !== 'undefined') {
  // Dò sẵn để canRenderMp4() trả đúng ngay khi người dùng tới bước dựng.
  getPlan(1080, 1920, 30).catch(() => {});
}

function even(n: number): number {
  return Math.max(2, Math.round(n / 2) * 2);
}

// ───────────────────────────── Âm thanh ─────────────────────────────

type OfflineCtor = typeof OfflineAudioContext;

function offlineCtor(): OfflineCtor {
  const C =
    (typeof OfflineAudioContext !== 'undefined' && OfflineAudioContext) ||
    (window as unknown as { webkitOfflineAudioContext?: OfflineCtor }).webkitOfflineAudioContext;
  if (!C) throw new Error('Trình duyệt không hỗ trợ xử lý âm thanh (Web Audio). Hãy dùng Chrome, Edge hoặc Safari bản mới.');
  return C;
}

/** Giải mã MP3 (hoặc bất kỳ định dạng trình duyệt đọc được) → AudioBuffer 48 kHz, 2 kênh. */
async function decodeAudio(blob: Blob, signal?: AbortSignal): Promise<AudioBuffer> {
  if (!(blob instanceof Blob) || blob.size === 0) throw new Error('Chưa có giọng đọc (tệp âm thanh trống).');
  const data = await abortable(blob.arrayBuffer(), signal);
  const OAC = offlineCtor();
  const tmp = new OAC(2, 1, SAMPLE_RATE);
  let decoded: AudioBuffer;
  try {
    decoded = await abortable(
      new Promise<AudioBuffer>((resolve, reject) => {
        const r = tmp.decodeAudioData(data, resolve, reject) as Promise<AudioBuffer> | undefined;
        if (r && typeof r.then === 'function') r.then(resolve, reject);
      }),
      signal,
    );
  } catch (e) {
    if (isAbort(e)) throw e;
    throw new Error('Không đọc được tệp giọng đọc. Hãy tạo lại giọng đọc rồi dựng lại.');
  }
  if (!(decoded.duration > 0.2)) throw new Error('Giọng đọc quá ngắn hoặc trống, không dựng được video.');
  if (decoded.duration > MAX_AUDIO_SEC) throw new Error('Giọng đọc dài quá 10 phút, bộ dựng trong trình duyệt không xử lý được.');
  if (decoded.numberOfChannels === 2 && decoded.sampleRate === SAMPLE_RATE) return decoded;
  // Trộn về 2 kênh (mono → nhân đôi; nhiều kênh → gộp) bằng một lượt dựng âm ngoại tuyến.
  const off = new OAC(2, Math.ceil(decoded.duration * SAMPLE_RATE), SAMPLE_RATE);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  return abortable(off.startRendering(), signal);
}

// ───────────────────────────── Hình / clip ─────────────────────────────

interface ImageMedia {
  kind: 'image';
  blob: Blob;
  bitmap: ImageBitmap | null;
  pending: Promise<void> | null;
  failed: boolean;
}
interface VideoMedia {
  kind: 'video';
  /** Nguồn gốc (Blob của giao diện hoặc URL Pexels). Clip chỉ được TẢI khi cảnh sắp tới (≤ 2 cảnh kế tiếp). */
  src: Blob | string;
  /** Phần tử <video> (tạo sẵn, chưa có src cho tới lúc nạp; thả src khi cảnh đã qua). */
  el: HTMLVideoElement;
  url: string;
  /** true khi đã nạp xong, vẽ được. */
  ready: boolean;
  loading: Promise<void> | null;
  duration: number;
  failed: boolean;
  /** mediaTime của khung clip vừa hiện (requestVideoFrameCallback); -1 = chưa biết. */
  presented: number;
  rvfc: boolean;
  waiters: (() => void)[];
  /** Số lần chế độ phát không ra khung kịp; ≥ 2 → chỉ tua từng khung. */
  playFails: number;
  /** Đang phát tới khung này (mediaTime) thì dừng; null = không. */
  stopAt: number | null;
  /** Byte clip đã tải sẵn (đường MediaRecorder tải trước toàn bộ trước khi ghi; xem prefetchClipBytes). */
  blob: Blob | null;
  /** Đếm lượt nạp/thả: lượt nạp cũ thấy số này đổi thì bỏ, không tạo URL / không gán src. */
  gen: number;
  /** Hủy lượt nạp đang chạy (gộp với tín hiệu của lượt dựng). */
  ctrl: AbortController | null;
  /** Đường thời gian thực: tới lượt cảnh mà clip chưa sẵn sàng → cảnh đó (ít nhất một phần) vẽ nền thay thế. */
  missed: boolean;
}
interface NoMedia {
  kind: 'none';
}
type Media = ImageMedia | VideoMedia | NoMedia;

/** Tải nguồn ngoài (Pexels…) chế độ CORS ẩn danh: có byte trong tay nên canvas không bao giờ bị "tainted". */
/** Tệp lớn hơn giới hạn người gọi đưa vào (không phải lỗi nguồn: tải sẵn bỏ qua, lúc chạy tải lại). */
class TooBigError extends Error {
  constructor() {
    super('Tệp quá lớn');
    this.name = 'TooBigError';
  }
}

async function fetchBlob(src: Blob | string, signal?: AbortSignal, maxBytes = MAX_MEDIA_BYTES): Promise<Blob> {
  if (src instanceof Blob) return src;
  if (typeof src !== 'string' || !src) throw new Error('Thiếu nguồn hình.');
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, MEDIA_TIMEOUT_MS);
  try {
    const res = await fetch(src, { mode: 'cors', credentials: 'omit', signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const len = Number(res.headers.get('content-length') || 0);
    if (len > maxBytes) {
      ctrl.abort(); // bỏ phần thân chưa tải
      throw new TooBigError();
    }
    const b = await res.blob();
    if (b.size > maxBytes) throw new TooBigError();
    return b;
  } catch (e) {
    // Hết giờ tải KHÔNG phải khách hủy: ném lỗi thường để cảnh được đánh dấu hỏng (failedScenes), không thành "Đã hủy".
    if (timedOut && !signal?.aborted && isAbort(e)) throw new Error('Hết thời gian tải hình/clip.');
    throw e;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/** Giải mã ảnh, thu nhỏ về đúng cỡ phủ khung (đỡ tốn bộ nhớ). */
async function decodeBitmap(blob: Blob, w: number, h: number): Promise<ImageBitmap> {
  const bmp = await createImageBitmap(blob);
  const k = Math.max(w / bmp.width, h / bmp.height) * (1 + KB_ZOOM / 2);
  if (k >= 0.95) return bmp;
  try {
    const small = await createImageBitmap(bmp, {
      resizeWidth: Math.max(1, Math.round(bmp.width * k)),
      resizeHeight: Math.max(1, Math.round(bmp.height * k)),
      resizeQuality: 'high',
    });
    bmp.close();
    return small;
  } catch {
    return bmp;
  }
}

async function loadMedia(
  scene: RenderScene,
  w: number,
  h: number,
  signal: AbortSignal | undefined,
  objectUrls: string[],
): Promise<Media> {
  const m = scene?.media;
  if (!m || !m.src) return { kind: 'none' };
  try {
    if (m.kind === 'video') {
      // KHÔNG tải ở đây: clip lớn (10–20 MB/clip 1080p) chỉ được tải khi cảnh sắp tới (manageClips).
      const el = document.createElement('video');
      el.crossOrigin = 'anonymous';
      el.muted = true;
      el.defaultMuted = true;
      el.playsInline = true;
      el.setAttribute('playsinline', '');
      el.setAttribute('muted', '');
      el.preload = 'auto';
      el.loop = true;
      return {
        kind: 'video',
        src: m.src,
        el,
        url: '',
        ready: false,
        loading: null,
        duration: 0,
        failed: false,
        presented: -1,
        rvfc: false,
        waiters: [],
        playFails: 0,
        stopAt: null,
        blob: null,
        gen: 0,
        ctrl: null,
        missed: false,
      };
    }
    const blob = await fetchBlob(m.src, signal);
    // Giải mã thử ngay để phát hiện ảnh hỏng sớm; ảnh được giải mã lại lúc cần (tiết kiệm bộ nhớ).
    const probe = await decodeBitmap(blob, Math.min(w, 64), Math.min(h, 64));
    probe.close();
    return { kind: 'image', blob, bitmap: null, pending: null, failed: false };
  } catch (e) {
    if (isAbort(e)) throw e;
    console.warn('[studio] Không tải được hình của cảnh, dùng nền thương hiệu + chữ.', e);
    return { kind: 'none' };
  }
}

function assertNotTainted(src: CanvasImageSource) {
  const c = createCanvas(2, 2);
  const x = ctx2d(c);
  x.drawImage(src, 0, 0, 2, 2);
  x.getImageData(0, 0, 1, 1); // ném SecurityError nếu nguồn khác gốc không có CORS
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}

// ───────────────────────────── Bộ vẽ khung ─────────────────────────────

interface Stage {
  w: number;
  h: number;
  s: number; // hệ số cỡ so với 1080 rộng
  spans: TimeSpan[];
  texts: string[];
  media: Media[];
  cues: Cue[];
  overlay: AnyCanvas | null; // nhãn AI + thương hiệu (vẽ sẵn)
  subCache: { cue: Cue | null; canvas: AnyCanvas | null; y: number };
  fallbackCache: Map<number, AnyCanvas>;
}

function sceneAt(spans: TimeSpan[], t: number): number {
  let lo = 0;
  let hi = spans.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (spans[mid].start <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Nửa thời gian chuyển cảnh ở ranh giới giữa cảnh i và i+1 (co lại nếu cảnh quá ngắn). */
function halfFade(spans: TimeSpan[], i: number): number {
  const a = spans[i].end - spans[i].start;
  const b = spans[i + 1].end - spans[i + 1].start;
  return Math.max(0, Math.min(XFADE / 2, a / 2, b / 2));
}

/** Các cảnh cần vẽ ở thời điểm t: [cảnh dưới, độ mờ 1] (+ [cảnh trên, độ mờ a] khi đang chuyển cảnh). */
function layersAt(spans: TimeSpan[], t: number): [number, number][] {
  const i = sceneAt(spans, t);
  if (i > 0) {
    const hf = halfFade(spans, i - 1);
    if (hf > 0 && t < spans[i].start + hf) {
      const a = (t - (spans[i].start - hf)) / (2 * hf);
      return [
        [i - 1, 1],
        [i, Math.min(1, Math.max(0, a))],
      ];
    }
  }
  if (i < spans.length - 1) {
    const hf = halfFade(spans, i);
    if (hf > 0 && t >= spans[i].end - hf) {
      const a = (t - (spans[i].end - hf)) / (2 * hf);
      return [
        [i, 1],
        [i + 1, Math.min(1, Math.max(0, a))],
      ];
    }
  }
  return [[i, 1]];
}

function videoLocalTime(st: Stage, i: number, t: number, m: VideoMedia): number {
  let lt = Math.max(0, t - st.spans[i].start);
  if (m.duration > 0.05) {
    lt = lt % m.duration;
    lt = Math.min(lt, Math.max(0, m.duration - 0.04));
  }
  return lt;
}

/** Vẽ nguồn phủ kín khung (cover) với phóng z và dịch (dx, dy) tính theo phần dư. */
function drawCover(ctx: Ctx2D, src: CanvasImageSource, sw: number, sh: number, w: number, h: number, z: number, dx: number, dy: number) {
  const k = Math.max(w / sw, h / sh) * z;
  const dw = sw * k;
  const dh = sh * k;
  const roomX = (dw - w) / 2;
  const roomY = (dh - h) / 2;
  const x = (w - dw) / 2 + Math.max(-roomX, Math.min(roomX, dx));
  const y = (h - dh) / 2 + Math.max(-roomY, Math.min(roomY, dy));
  ctx.drawImage(src, x, y, dw, dh);
}

/** Ken Burns: luôn phóng 1.00 → 1.08; hướng trôi đổi theo cảnh (phải, trái, xuống, lên). */
function kenBurns(st: Stage, i: number, t: number): { z: number; dx: number; dy: number } {
  const sp = st.spans[i];
  const from = sp.start - XFADE / 2;
  const to = sp.end + XFADE / 2;
  const p = Math.min(1, Math.max(0, (t - from) / Math.max(0.001, to - from)));
  const z = 1 + KB_ZOOM * p;
  const drift = ((z - 1) / 2) * 0.9; // tỉ lệ khung, luôn nằm trong phần dư nên không lộ mép
  const dir = i % 4;
  const dx = dir === 0 ? -drift * st.w * (p * 2 - 1) : dir === 1 ? drift * st.w * (p * 2 - 1) : 0;
  const dy = dir === 2 ? -drift * st.h * (p * 2 - 1) : dir === 3 ? drift * st.h * (p * 2 - 1) : 0;
  return { z, dx, dy };
}

function fallbackCanvas(st: Stage, i: number): AnyCanvas {
  const hit = st.fallbackCache.get(i);
  if (hit) return hit;
  const c = createCanvas(st.w, st.h);
  const x = ctx2d(c, false);
  const g = x.createLinearGradient(0, 0, st.w, st.h);
  const pal = [BRAND.violet, BRAND.blue, BRAND.teal, BRAND.green];
  const off = i % 4;
  g.addColorStop(0, pal[off]);
  g.addColorStop(0.55, pal[(off + 1) % 4]);
  g.addColorStop(1, pal[(off + 2) % 4]);
  x.fillStyle = g;
  x.fillRect(0, 0, st.w, st.h);
  x.fillStyle = 'rgba(5,5,7,0.45)';
  x.fillRect(0, 0, st.w, st.h);
  const text = st.texts[i] || '';
  if (text) {
    const maxW = st.w * 0.8;
    const size = Math.round(72 * st.s);
    const measureAt = (sz: number) => {
      x.font = `800 ${sz}px ${FONT_STACK}`;
      return (s: string) => x.measureText(s).width;
    };
    // Nhiều dòng (tối đa 6) ở giữa phía trên, để phụ đề phía dưới không đè lên.
    const words = text.replace(/\s+/g, ' ').trim().split(' ');
    let sz = size;
    let lines: string[] = [];
    for (; sz >= 40 * st.s; sz -= 4) {
      const m = measureAt(sz);
      lines = [];
      let cur = '';
      for (const wd of words) {
        const nx = cur ? cur + ' ' + wd : wd;
        if (cur && m(nx) > maxW) {
          lines.push(cur);
          cur = wd;
        } else cur = nx;
      }
      if (cur) lines.push(cur);
      if (lines.length <= 6) break;
    }
    lines = lines.slice(0, 6);
    x.font = `800 ${sz}px ${FONT_STACK}`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#F3F4F8';
    const lh = sz * 1.25;
    const top = st.h * 0.36 - ((lines.length - 1) * lh) / 2;
    lines.forEach((ln, k) => x.fillText(ln, st.w / 2, top + k * lh));
  }
  st.fallbackCache.set(i, c);
  return c;
}

function drawScene(ctx: Ctx2D, st: Stage, i: number, t: number, alpha: number) {
  if (alpha <= 0) return;
  ctx.globalAlpha = alpha;
  const m = st.media[i];
  if (m.kind === 'image' && m.bitmap) {
    const { z, dx, dy } = kenBurns(st, i, t);
    drawCover(ctx, m.bitmap, m.bitmap.width, m.bitmap.height, st.w, st.h, z, dx, dy);
  } else if (m.kind === 'video' && m.ready && !m.failed && m.el.readyState >= 2) {
    drawCover(ctx, m.el, m.el.videoWidth, m.el.videoHeight, st.w, st.h, 1, 0, 0);
  } else {
    ctx.drawImage(fallbackCanvas(st, i), 0, 0);
  }
  ctx.globalAlpha = 1;
}

function buildOverlay(st: Stage, aiLabel: string, brandName: string, logo: ImageBitmap | null): AnyCanvas | null {
  if (!aiLabel && !brandName && !logo) return null;
  const s = st.s;
  // Vùng an toàn: thanh trên của TikTok / Reels / Shorts che ~10% chiều cao đầu khung → nhãn đặt ở ~13%.
  const cy = Math.round(st.h * 0.13);
  const c = createCanvas(st.w, Math.round(cy + 140 * s));
  const x = ctx2d(c);
  // Dải tối mờ phía trên giúp nhãn dễ đọc trên ảnh sáng.
  const g = x.createLinearGradient(0, 0, 0, c.height);
  g.addColorStop(0, 'rgba(0,0,0,0.30)');
  g.addColorStop(cy / c.height, 'rgba(0,0,0,0.26)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, c.width, c.height);
  const margin = 36 * s;
  const top = cy - (26 * s * 1.75) / 2;
  x.textBaseline = 'middle';
  if (aiLabel) {
    const fs = Math.round(26 * s);
    x.font = `600 ${fs}px ${FONT_STACK}`;
    const tw = Math.min(x.measureText(aiLabel).width, st.w * 0.5);
    const padX = 18 * s;
    const ph = fs * 1.75;
    const pw = tw + padX * 2;
    const px = st.w - margin - pw;
    x.fillStyle = 'rgba(5,5,7,0.55)';
    roundRect(x, px, top, pw, ph, ph / 2);
    x.fill();
    x.strokeStyle = 'rgba(255,255,255,0.28)';
    x.lineWidth = Math.max(1, 1.5 * s);
    x.stroke();
    x.fillStyle = '#FFFFFF';
    x.textAlign = 'left';
    x.fillText(aiLabel, px + padX, top + ph / 2, tw);
  }
  if (brandName || logo) {
    const lh = 64 * s;
    let bx = margin;
    if (logo) {
      const lw = (logo.width / logo.height) * lh;
      x.drawImage(logo, bx, cy - lh / 2, lw, lh);
      bx += lw + 14 * s;
    }
    if (brandName) {
      const fs = Math.round(32 * s);
      x.font = `800 ${fs}px ${FONT_STACK}`;
      x.textAlign = 'left';
      x.lineJoin = 'round';
      x.lineWidth = fs * 0.16;
      x.strokeStyle = 'rgba(0,0,0,0.85)';
      const maxW = st.w * 0.45 - (bx - margin);
      x.strokeText(brandName, bx, cy, maxW);
      x.fillStyle = '#FFFFFF';
      x.fillText(brandName, bx, cy, maxW);
    }
  }
  return c;
}

/** Vẽ sẵn một cụm phụ đề thành ảnh (vẽ lại mỗi khung chỉ là 1 lệnh drawImage). */
function subtitleCanvas(st: Stage, cue: Cue): { canvas: AnyCanvas; y: number } {
  const s = st.s;
  const maxW = st.w * 0.86;
  const probe = ctx2d(createCanvas(4, 4));
  const measureAt = (sz: number) => {
    probe.font = `800 ${sz}px ${FONT_STACK}`;
    return (txt: string) => probe.measureText(txt).width;
  };
  const { lines, size } = fitLines(cue.text, measureAt, maxW, Math.round(64 * s), Math.round(44 * s));
  const lh = size * 1.22;
  const pad = size * 0.6;
  const ch = Math.ceil(lines.length * lh + pad * 2);
  const c = createCanvas(st.w, ch);
  const x = ctx2d(c);
  x.font = `800 ${size}px ${FONT_STACK}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineJoin = 'round';
  x.miterLimit = 2;
  const cx = st.w / 2;
  const y0 = pad + lh / 2;
  // Lớp 1: viền đen dày + bóng; lớp 2: chữ trắng.
  x.shadowColor = 'rgba(0,0,0,0.6)';
  x.shadowBlur = size * 0.28;
  x.shadowOffsetY = size * 0.07;
  x.lineWidth = size * 0.2;
  x.strokeStyle = '#000000';
  lines.forEach((ln, k) => x.strokeText(ln, cx, y0 + k * lh));
  x.shadowColor = 'transparent';
  x.shadowBlur = 0;
  x.shadowOffsetY = 0;
  x.fillStyle = '#FFFFFF';
  lines.forEach((ln, k) => x.fillText(ln, cx, y0 + k * lh));
  return { canvas: c, y: Math.round(st.h * 0.7 - ch / 2) };
}

function drawFrame(ctx: Ctx2D, st: Stage, t: number) {
  ctx.globalAlpha = 1;
  // Không tô nền: lớp dưới cùng (ảnh/clip phủ kín hoặc nền thương hiệu) luôn che kín khung ở độ mờ 1.
  for (const [i, a] of layersAt(st.spans, t)) drawScene(ctx, st, i, t, a);
  if (st.cues.length) {
    const cue = cueAt(st.cues, t);
    if (cue !== st.subCache.cue) {
      st.subCache.cue = cue;
      if (st.subCache.canvas) {
        st.subCache.canvas.width = 0; // trả bộ nhớ ngay
        st.subCache.canvas = null;
      }
      if (cue) {
        const r = subtitleCanvas(st, cue);
        st.subCache.canvas = r.canvas;
        st.subCache.y = r.y;
      }
    }
    if (st.subCache.canvas) ctx.drawImage(st.subCache.canvas, 0, st.subCache.y);
  }
  if (st.overlay) ctx.drawImage(st.overlay, 0, 0);
}

/** Giải mã ảnh của cảnh i nếu chưa có (lười, để chỉ giữ ~2 ảnh trong bộ nhớ). */
function ensureBitmap(st: Stage, i: number): Promise<void> {
  const m = st.media[i];
  if (!m || m.kind !== 'image' || m.bitmap || m.failed) return Promise.resolve();
  if (!m.pending) {
    m.pending = decodeBitmap(m.blob, st.w, st.h)
      .then((b) => {
        m.bitmap = b;
      })
      .catch(() => {
        m.failed = true;
      })
      .finally(() => {
        m.pending = null;
      });
  }
  return m.pending;
}

/**
 * Tải + mở clip của một cảnh (nếu chưa). `signal` = tín hiệu của LƯỢT DỰNG (bị hủy khi khách hủy hoặc khi lượt dựng kết
 * thúc), nên lượt tải nền không bao giờ sống quá lượt dựng. Lỗi thật → cảnh đó dùng nền thay thế (failed).
 * Clip bị thả (releaseClip) giữa chừng → lượt nạp đó tự bỏ: không tạo URL blob, không gán src, không treo.
 */
function ensureClip(m: VideoMedia, signal?: AbortSignal): Promise<void> {
  if (m.ready || m.failed) return Promise.resolve();
  if (m.loading) return m.loading;
  const gen = ++m.gen;
  const link = linkedController(signal);
  m.ctrl = link.ctrl;
  const s = link.ctrl.signal;
  const stale = () => s.aborted || m.gen !== gen;
  const p: Promise<void> = (async () => {
    const blob = m.blob ?? (await fetchBlob(m.src, s));
    if (stale()) throw abortError();
    const url = URL.createObjectURL(blob);
    if (stale()) {
      URL.revokeObjectURL(url);
      throw abortError();
    }
    m.url = url;
    const el = m.el;
    el.src = url;
    if (el.readyState < 2)
      await waitEvent(el, ['loadeddata'], ['error'], MEDIA_TIMEOUT_MS, s, 'Không mở được clip.');
    if (stale()) throw abortError();
    if (!el.videoWidth || !el.videoHeight) throw new Error('Clip không có hình.');
    assertNotTainted(el);
    m.duration = Number.isFinite(el.duration) ? el.duration : 0;
    m.ready = true;
  })()
    .catch((e) => {
      // Xét "bị hủy" TRƯỚC khi thả (releaseClip hủy chính bộ điều khiển của lượt nạp này).
      const aborted = isAbort(e) || s.aborted;
      if (m.gen === gen) releaseClip(m, false);
      if (aborted) {
        // Lượt dựng bị hủy → báo tiếp; clip bị thả (cảnh đã qua) → im lặng.
        if (signal?.aborted) throw abortError();
        return;
      }
      console.warn('[studio] Không tải được clip của cảnh, dùng nền thương hiệu + chữ.', e);
      m.failed = true;
    })
    .finally(() => {
      link.dispose();
      if (m.loading === p) m.loading = null;
    });
  m.loading = p;
  return p;
}

/**
 * Thả clip: hủy lượt nạp đang chạy, dừng, bỏ src (trình duyệt giải phóng bộ giải mã + đệm), thu hồi URL blob.
 * `dropBytes` = bỏ cả byte đã tải sẵn (cảnh đã qua hẳn). Nạp lại được nếu cần.
 */
function releaseClip(m: VideoMedia, dropBytes = true) {
  m.gen++;
  m.ctrl?.abort();
  m.ctrl = null;
  m.loading = null;
  m.rvfc = false;
  m.waiters = [];
  m.stopAt = null;
  m.presented = -1;
  m.ready = false;
  if (dropBytes) m.blob = null;
  try {
    m.el.pause();
    if (m.el.getAttribute('src')) {
      m.el.removeAttribute('src');
      m.el.load();
    }
  } catch {
    /* bỏ qua */
  }
  if (m.url) URL.revokeObjectURL(m.url);
  m.url = '';
}

/** Tải trước clip của cảnh hiện tại + tối đa 2 cảnh kế tiếp; thả clip của cảnh đã qua. */
function manageClips(st: Stage, t: number, signal?: AbortSignal) {
  const cur = sceneAt(st.spans, t);
  st.media.forEach((m, i) => {
    if (m.kind !== 'video') return;
    if (t > st.spans[i].end + XFADE) {
      if (m.ready || m.url || m.loading || m.blob) releaseClip(m);
    } else if (i >= cur && i <= cur + 2 && !m.ready && !m.failed && !m.loading) {
      ensureClip(m, signal).catch(() => {});
    }
  });
}

/** Giới hạn tổng byte clip tải sẵn ở đường MediaRecorder (Blob nằm ngoài heap JS; clip Pexels ~720p vài MB/clip). 200 MB: iPhone giữ Blob trong RAM, 400 MB dễ bị Safari đóng thẻ. */
const PREFETCH_CLIP_BYTES = 200 * 1024 * 1024;

/**
 * Đường MediaRecorder ghi theo THỜI GIAN THỰC, không chờ được mạng: tải sẵn byte của MỌI clip trước khi bắt đầu ghi
 * (như bản đầu), nhưng chỉ mở <video> cho cảnh hiện tại + 2 cảnh kế (manageClips) và bỏ byte khi cảnh đã qua.
 * Vượt PREFETCH_CLIP_BYTES thì các clip còn lại tải lúc chạy; cảnh nào tới lượt mà chưa có clip → ghi vào failedScenes.
 */
async function prefetchClipBytes(st: Stage, signal: AbortSignal, onEach?: () => void) {
  let total = 0;
  const vids = st.media.filter((m): m is VideoMedia => m.kind === 'video' && !m.failed && !m.blob);
  await mapLimit(vids, 3, async (m) => {
    if (total >= PREFETCH_CLIP_BYTES) return;
    try {
      // Báo trước dung lượng (content-length) vượt phần còn lại → bỏ ngay, không tải trọn rồi vứt.
      const b = await fetchBlob(m.src, signal, PREFETCH_CLIP_BYTES - total);
      if (total + b.size > PREFETCH_CLIP_BYTES) return;
      total += b.size;
      m.blob = b;
    } catch (e) {
      if (e instanceof TooBigError) return; // để dành tải lúc chạy (lưới an toàn missed → failedScenes)
      if (signal.aborted) throw abortError();
      console.warn('[studio] Không tải được clip của cảnh, dùng nền thương hiệu + chữ.', e);
      m.failed = true;
    } finally {
      onEach?.();
    }
  });
}

/** Thả ảnh/dừng clip của các cảnh đã qua hẳn hoặc còn xa. */
function releaseFar(st: Stage, t: number) {
  st.media.forEach((m, i) => {
    const sp = st.spans[i];
    const far = t > sp.end + XFADE || t < sp.start - 4;
    if (!far) return;
    if (m.kind === 'image' && m.bitmap) {
      m.bitmap.close();
      m.bitmap = null;
    } else if (m.kind === 'video') {
      if (t > sp.end + XFADE) releaseClip(m);
      else if (!m.el.paused) m.el.pause();
    }
  });
}

// ───────────────────────────── Đường 1/3: WebCodecs + mp4-muxer ─────────────────────────────

async function seekVideo(m: VideoMedia, time: number, signal?: AbortSignal) {
  if (m.failed || !m.ready) return;
  if (Math.abs(m.el.currentTime - time) < 1e-3 && !m.el.seeking) return;
  if (!m.el.paused) m.el.pause();
  const wait = waitEvent(m.el, ['seeked'], ['error'], 8000, signal, 'Clip không tua được.');
  m.el.currentTime = time;
  try {
    await wait;
  } catch (e) {
    if (isAbort(e)) throw e;
    // Clip hỏng giữa chừng: từ đây cảnh dùng nền thương hiệu, không làm hỏng cả video.
    m.failed = true;
  }
}

type RvfcVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: (now: number, meta: { mediaTime: number }) => void) => number;
};

/** Theo dõi khung clip vừa hiện (mediaTime) bằng requestVideoFrameCallback, đăng ký lại mỗi khung. */
function watchFrames(m: VideoMedia) {
  if (m.rvfc) return;
  const el = m.el as RvfcVideo;
  m.rvfc = true;
  const cb = (_now: number, meta: { mediaTime: number }) => {
    m.presented = meta.mediaTime;
    // Tới khung cần thì dừng NGAY trong lúc khung đó đang hiện: khung vẽ ra đúng khung vừa báo.
    if (m.stopAt !== null && meta.mediaTime >= m.stopAt) {
      el.pause();
      m.stopAt = null;
    }
    const ws = m.waiters;
    m.waiters = [];
    for (const w of ws) w();
    if (m.rvfc) el.requestVideoFrameCallback!(cb);
  };
  el.requestVideoFrameCallback!(cb);
}

function nextPresented(m: VideoMedia, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      resolve(true);
    };
    const timer = setTimeout(() => {
      m.waiters = m.waiters.filter((x) => x !== done);
      resolve(false);
    }, timeoutMs);
    m.waiters.push(done);
  });
}

function pauseClip(m: VideoMedia) {
  m.stopAt = null;
  if (!m.el.paused) m.el.pause();
}

/** Trả clip về trạng thái đầu (khi phải dựng lại từ đầu bằng bộ mã hóa khác). */
function resetClips(st: Stage) {
  for (const m of st.media)
    if (m.kind === 'video') {
      pauseClip(m);
      m.presented = -1;
    }
}

/**
 * Đưa clip tới khung ở thời điểm cục bộ `lt` cho đường WebCodecs.
 * - Tab đang hiện + có requestVideoFrameCallback: "bước bằng cách phát" — phát clip (giải mã nối tiếp, rẻ hơn tua
 *   rất nhiều), tới khung cần thì dừng ngay trong callback, vẽ khung đó; clip luôn đứng yên lúc vẽ nên không lệch.
 * - Tab ẩn / không có rVFC / phát không ra khung: tua từng khung (seek) — chậm hơn nhưng không phụ thuộc tab.
 * Khung luôn chọn theo THỜI GIAN LOGIC `lt`.
 */
async function clipFrame(m: VideoMedia, lt: number, fps: number, signal?: AbortSignal) {
  if (m.failed || !m.ready) return;
  const el = m.el as RvfcVideo;
  const canPlay =
    m.playFails < 2 &&
    typeof el.requestVideoFrameCallback === 'function' &&
    typeof document !== 'undefined' &&
    document.visibilityState === 'visible';
  if (!canPlay) {
    pauseClip(m);
    await seekVideo(m, lt, signal);
    m.presented = -1;
    return;
  }
  watchFrames(m);
  const half = 0.5 / fps;
  const resync = async () => {
    pauseClip(m);
    await seekVideo(m, lt, signal);
    m.presented = m.el.currentTime;
  };
  // Chưa biết khung, tua lùi / vòng lặp, hoặc cách quá xa → tua thẳng tới nơi.
  if (m.presented < 0 || lt < m.presented - 0.25 || lt - m.presented > 0.6) {
    await resync();
    return;
  }
  if (m.presented >= lt - half) {
    pauseClip(m); // khung đang hiện (đứng yên) đủ gần
    return;
  }
  m.stopAt = lt - half;
  if (el.playbackRate !== CLIP_RATE) el.playbackRate = CLIP_RATE;
  if (el.paused) el.play().catch(() => {});
  const t0 = performance.now();
  while (m.presented < lt - half) {
    throwIfAborted(signal);
    const ok = await nextPresented(m, 1500);
    if (!ok || performance.now() - t0 > 3000) {
      // Trình duyệt không chạy clip (tab bị ẩn giữa chừng, chính sách tự phát…) → tua từng khung.
      m.playFails++;
      await resync();
      return;
    }
    if (lt < m.presented - 0.25) {
      // clip tự lặp lại từ đầu trước khi tới khung cần
      await resync();
      return;
    }
  }
  pauseClip(m);
}

async function prepareOffline(st: Stage, t: number, fps: number, signal?: AbortSignal) {
  const layers = layersAt(st.spans, t);
  for (const [i] of layers) {
    const m = st.media[i];
    if (m.kind === 'image') await ensureBitmap(st, i);
    else if (m.kind === 'video') {
      await ensureClip(m, signal);
      await clipFrame(m, videoLocalTime(st, i, t, m), fps, signal);
    }
  }
  manageClips(st, t, signal);
  // Clip không còn trên khung thì dừng phát.
  st.media.forEach((m, i) => {
    if (m.kind === 'video' && !m.el.paused && !layers.some(([k]) => k === i)) pauseClip(m);
  });
  prefetchNext(st, layers[layers.length - 1][0], t);
}

/** Giải mã trước ảnh cảnh kế khi còn ≤ 3 giây (khớp với releaseFar để không giải mã rồi thả liên tục). */
function prefetchNext(st: Stage, cur: number, t: number) {
  const next = cur + 1;
  if (next < st.media.length && st.spans[next].start - t <= 3) void ensureBitmap(st, next);
}

function pushAudio(
  enc: AudioEncoder,
  buf: AudioBuffer,
  fromFrame: number,
  toFrame: number,
): number {
  const CH = 2;
  const STEP = 4800; // 0,1 giây / gói
  const ch0 = buf.getChannelData(0);
  const ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch0;
  let f = fromFrame;
  const end = Math.min(toFrame, buf.length);
  while (f < end) {
    const n = Math.min(STEP, end - f);
    const data = new Float32Array(n * CH);
    data.set(ch0.subarray(f, f + n), 0);
    data.set(ch1.subarray(f, f + n), n);
    const ad = new AudioData({
      format: 'f32-planar',
      sampleRate: buf.sampleRate,
      numberOfFrames: n,
      numberOfChannels: CH,
      timestamp: Math.round((f * 1e6) / buf.sampleRate),
      data,
    });
    try {
      enc.encode(ad);
    } finally {
      ad.close();
    }
    f += n;
  }
  return f;
}

/** Số khung tối đa nằm chờ trong bộ mã hóa video (đo trên PC GTX 1050: 4 → 52 ms/khung vì chờ hết hạn 40 ms). */
const VIDEO_QUEUE_MAX = 24;

async function drain(enc: VideoEncoder | AudioEncoder, max: number, signal?: AbortSignal, failed?: () => Error | null) {
  while (enc.encodeQueueSize > max) {
    throwIfAborted(signal);
    const err = failed?.();
    if (err) throw err;
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        enc.removeEventListener?.('dequeue', done);
        resolve();
      };
      const timer = setTimeout(done, 40);
      enc.addEventListener?.('dequeue', done);
    });
  }
}

/**
 * Nhận dữ liệu mp4-muxer ghi theo vị trí (có ghi đè phần đầu lúc finalize) và giữ dưới dạng các mảnh Blob.
 * Ghi đè được xử lý bằng cắt Blob (không sao chép dữ liệu cũ).
 */
class BlobSink {
  private parts: { pos: number; blob: Blob }[] = [];
  private end = 0;

  write(data: Uint8Array, pos: number) {
    const len = data.byteLength;
    const blob = new Blob([data.slice()]);
    if (pos === this.end) {
      this.parts.push({ pos, blob });
      this.end += len;
      return;
    }
    if (pos > this.end) {
      this.parts.push({ pos: this.end, blob: new Blob([new Uint8Array(pos - this.end)]) });
      this.parts.push({ pos, blob });
      this.end = pos + len;
      return;
    }
    // Ghi đè [pos, pos+len): giữ phần ngoài khoảng của các mảnh cũ.
    const a = pos;
    const b = pos + len;
    const next: { pos: number; blob: Blob }[] = [];
    for (const p of this.parts) {
      const pe = p.pos + p.blob.size;
      if (pe <= a || p.pos >= b) {
        next.push(p);
        continue;
      }
      if (p.pos < a) next.push({ pos: p.pos, blob: p.blob.slice(0, a - p.pos) });
      if (pe > b) next.push({ pos: b, blob: p.blob.slice(b - p.pos) });
    }
    next.push({ pos: a, blob });
    next.sort((x, y) => x.pos - y.pos);
    this.parts = next;
    this.end = Math.max(this.end, b);
  }

  toBlob(type: string): Blob {
    return new Blob(
      this.parts.map((p) => p.blob),
      { type },
    );
  }
}

async function renderWebCodecs(
  st: Stage,
  audio: AudioBuffer,
  plan: Extract<Plan, { kind: 'webcodecs' }>,
  fps: number,
  progress: (p: number) => void,
  stats: RenderStats,
  signal?: AbortSignal,
): Promise<Blob> {
  // Ghi thẳng ra các mảnh Blob (bộ nhớ của trình duyệt, ngoài heap JS) thay vì giữ cả tệp trong ArrayBuffer rồi
  // sao chép lúc đóng gói ('in-memory' cũ: đỉnh ~4–5× cỡ tệp lúc finalize, người kiểm đo 458 MB).
  // moov vẫn nằm ĐẦU tệp (fast start) nhờ chừa sẵn chỗ theo số gói dự kiến.
  const sink = new BlobSink();
  const target = new StreamTarget({ onData: (data, pos) => sink.write(data, pos), chunked: true, chunkSize: 1 << 22 });
  const totalFrames = Math.max(1, Math.round(audio.duration * fps));
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width: st.w, height: st.h, frameRate: fps },
    audio: { codec: plan.audioCodec, numberOfChannels: 2, sampleRate: SAMPLE_RATE },
    fastStart: {
      expectedVideoChunks: totalFrames + 4,
      // AAC 1024 mẫu/gói, Opus 20 ms = 960 mẫu/gói → lấy 960 cho chắc + dư 10%.
      expectedAudioChunks: Math.ceil((audio.length / 960) * 1.1) + 64,
    },
    firstTimestampBehavior: 'offset',
  });
  let encError: Error | null = null;
  const fail = (what: string) => (e: unknown) => {
    if (!encError) encError = new EncoderFailure(`Bộ mã hóa ${what} của trình duyệt báo lỗi: ${(e as Error)?.message || e}`);
  };
  const venc = new VideoEncoder({
    output: (chunk, meta) => {
      try {
        muxer.addVideoChunk(chunk, meta);
      } catch (e) {
        fail('video')(e);
      }
    },
    error: fail('video'),
  });
  const aenc = new AudioEncoder({
    output: (chunk, meta) => {
      try {
        muxer.addAudioChunk(chunk, meta);
      } catch (e) {
        fail('âm thanh')(e);
      }
    },
    error: fail('âm thanh'),
  });
  const failed = () => encError;
  try {
    try {
      venc.configure(videoConfig(plan.videoCodec, st.w, st.h, fps, plan.hw));
      aenc.configure(audioConfig(plan.audioCodecString));
    } catch (e) {
      throw new EncoderFailure(`Không khởi động được bộ mã hóa: ${(e as Error)?.message || e}`);
    }
    const canvas = createCanvas(st.w, st.h);
    const ctx = ctx2d(canvas, false);
    const duration = audio.duration;
    const total = Math.max(1, Math.round(duration * fps));
    const keyEvery = Math.max(1, Math.round(fps * 2));
    const frameDur = Math.round(1e6 / fps);
    const watch = slowWatch(stats);
    const now = () => performance.now();
    let audioPos = 0;
    for (let f = 0; f < total; f++) {
      throwIfAborted(signal);
      if (encError) throw encError;
      const t = f / fps;
      let a = now();
      // Âm thanh đi trước hình ~1 giây để tệp xen kẽ đều.
      const wantAudio = Math.min(audio.length, Math.ceil((t + 1) * SAMPLE_RATE));
      if (wantAudio > audioPos) {
        audioPos = pushAudio(aenc, audio, audioPos, wantAudio);
        await drain(aenc, 20, signal, failed);
        const b = now();
        stats.audioMs += b - a;
        a = b;
      }
      await prepareOffline(st, t, fps, signal);
      let b = now();
      stats.mediaMs += b - a;
      drawFrame(ctx, st, t);
      a = now();
      stats.drawMs += a - b;
      const frame = new VideoFrame(canvas, { timestamp: Math.round((f * 1e6) / fps), duration: frameDur });
      try {
        venc.encode(frame, { keyFrame: f % keyEvery === 0 });
      } finally {
        frame.close();
      }
      b = now();
      stats.frameMs += b - a;
      // Bộ mã hóa phần cứng (NVENC…) giữ vài khung trong ống trước khi trả: hàng đợi quá ngắn làm mỗi khung phải chờ hết 40 ms.
      await drain(venc, VIDEO_QUEUE_MAX, signal, failed);
      a = now();
      stats.encodeWaitMs += a - b;
      stats.frames = f + 1;
      if (f % 15 === 0) releaseFar(st, t);
      progress(0.08 + 0.9 * ((f + 1) / total));
      watch((f + 1) / fps);
      if (f % 3 === 0) {
        await yieldTask();
        stats.yieldMs += now() - a;
      }
    }
    watch(total / fps, true);
    let a = now();
    if (audioPos < audio.length) pushAudio(aenc, audio, audioPos, audio.length);
    stats.audioMs += now() - a;
    a = now();
    await abortable(Promise.all([venc.flush(), aenc.flush()]), signal);
    if (encError) throw encError;
    muxer.finalize();
    const out = sink.toBlob('video/mp4');
    stats.muxMs += now() - a;
    return out;
  } finally {
    for (const e of [venc, aenc]) {
      try {
        if (e.state !== 'closed') e.close();
      } catch {
        /* đã đóng */
      }
    }
  }
}

// ───────────────────────────── Đường 2/4: MediaRecorder (thời gian thực) ─────────────────────────────

/** Nhịp vẽ đều bằng Worker (hẹn giờ trong Worker không bị bóp còn 1 lần/giây khi tab ẩn). */
function startTicker(ms: number, onTick: () => void): () => void {
  try {
    const code = `let id=0;onmessage=e=>{clearInterval(id);if(e.data>0){id=setInterval(()=>postMessage(0),e.data)}else{close()}}`;
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    const wk = new Worker(url);
    URL.revokeObjectURL(url);
    wk.onmessage = onTick;
    wk.postMessage(ms);
    return () => {
      wk.postMessage(0);
      wk.terminate();
    };
  } catch {
    const id = setInterval(onTick, ms);
    return () => clearInterval(id);
  }
}

function syncRealtimeVideos(st: Stage, t: number) {
  const active = new Set(layersAt(st.spans, t).map(([i]) => i));
  st.media.forEach((m, i) => {
    if (m.kind !== 'video' || m.failed || !m.ready) return;
    if (!active.has(i)) {
      if (!m.el.paused) m.el.pause();
      return;
    }
    const lt = videoLocalTime(st, i, t, m);
    let drift = Math.abs(m.el.currentTime - lt);
    if (m.duration > 0) drift = Math.min(drift, m.duration - drift);
    if (m.el.paused) {
      m.el.currentTime = lt;
      m.el.play().catch(() => {});
    } else if (drift > 0.3) {
      m.el.currentTime = lt;
    }
  });
}

async function renderRecorder(
  st: Stage,
  audio: AudioBuffer,
  plan: Extract<Plan, { kind: 'recorder' }>,
  fps: number,
  progress: (p: number) => void,
  stats: RenderStats,
  signal?: AbortSignal,
  givenAc?: AudioContext,
): Promise<Blob> {
  const canvas = createCanvas(st.w, st.h, true) as HTMLCanvasElement;
  // Gắn vào trang (ẩn) cho chắc ăn: vài trình duyệt không ghi hình canvas tách rời.
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;left:-10000px;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
  document.body.appendChild(canvas);
  const ctx = ctx2d(canvas, false) as CanvasRenderingContext2D;
  const AC: typeof AudioContext =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  // Ưu tiên AudioContext giao diện đã mở trong cú bấm (không bị chặn tự phát); không có thì tự tạo.
  const ownAc = !givenAc || givenAc.state === 'closed';
  const ac = ownAc ? new AC() : givenAc!;
  let dest: MediaStreamAudioDestinationNode | null = null;
  let base = 0.08; // đầu đoạn ghi trên thanh tiến độ (0.2 nếu có bước tải sẵn clip)
  let stopTicker: (() => void) | null = null;
  let rec: MediaRecorder | null = null;
  let src: AudioBufferSourceNode | null = null;
  let stream: MediaStream | null = null;
  try {
    if (ac.state !== 'running') {
      await Promise.race([ac.resume(), new Promise((r) => setTimeout(r, 3000))]);
      if ((ac.state as AudioContextState) !== 'running')
        throw new Error('Trình duyệt đang chặn âm thanh nên chưa dựng được. Hãy bấm nút dựng video một lần nữa.');
    }
    // Tải sẵn byte mọi clip (ghi thời gian thực không chờ mạng được), rồi mở ảnh 2 cảnh đầu + clip 3 cảnh đầu.
    // Thanh tiến độ chạy 8% → 20% trong lúc tải sẵn (mạng chậm có thể vài phút; không để khách tưởng treo).
    const nClips = st.media.filter((m) => m.kind === 'video' && !m.failed && !m.blob).length;
    if (signal && nClips) {
      let done = 0;
      await prefetchClipBytes(st, signal, () => progress(0.08 + 0.12 * (++done / nClips)));
      base = 0.2;
    }
    await Promise.all([
      ensureBitmap(st, 0),
      ensureBitmap(st, 1),
      ...st.media.slice(0, 3).map((m) => (m.kind === 'video' ? ensureClip(m, signal) : Promise.resolve())),
    ]);
    throwIfAborted(signal);

    let vstream = canvas.captureStream(0);
    let track = vstream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame?: () => void };
    if (!track || typeof track.requestFrame !== 'function') {
      vstream.getTracks().forEach((tr) => tr.stop());
      vstream = canvas.captureStream(fps);
      track = vstream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame?: () => void };
    }
    dest = ac.createMediaStreamDestination();
    src = ac.createBufferSource();
    src.buffer = audio;
    src.connect(dest);
    stream = new MediaStream([track, ...dest.stream.getAudioTracks()]);
    const bitrate = videoBitrate(st.w, st.h, fps);
    rec = new MediaRecorder(stream, { mimeType: plan.mimeType, videoBitsPerSecond: bitrate, audioBitsPerSecond: AUDIO_BITRATE });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size) chunks.push(e.data);
    };
    const stopped = waitEvent(rec, ['stop'], ['error'], 0, undefined, 'Bộ ghi video của trình duyệt báo lỗi.');
    stopped.catch(() => {});

    const duration = audio.duration;
    syncRealtimeVideos(st, 0);
    drawFrame(ctx, st, 0);
    track.requestFrame?.();
    rec.start(1000);
    const t0 = ac.currentTime + 0.05;
    src.start(t0);

    await new Promise<void>((resolve, reject) => {
      let busy = false;
      let finished = false;
      const finish = (err?: unknown) => {
        if (finished) return;
        finished = true;
        stopTicker?.();
        stopTicker = null;
        signal?.removeEventListener('abort', onAbort);
        if (err) reject(err);
        else resolve();
      };
      const onAbort = () => finish(abortError());
      signal?.addEventListener('abort', onAbort, { once: true });
      if (signal?.aborted) return onAbort();
      stopTicker = startTicker(1000 / fps, () => {
        if (busy || finished) return;
        busy = true;
        try {
          const t = Math.min(duration, Math.max(0, ac.currentTime - t0));
          const [cur] = layersAt(st.spans, t)[0];
          void ensureBitmap(st, cur);
          prefetchNext(st, cur, t);
          const a = performance.now();
          manageClips(st, t, signal);
          // Cảnh đang lên khung mà clip chưa mở xong → cảnh đó vẽ nền thay thế: KHÔNG được im lặng.
          for (const [i] of layersAt(st.spans, t)) {
            const mv = st.media[i];
            if (mv.kind === 'video' && !mv.ready && !mv.failed) mv.missed = true;
          }
          syncRealtimeVideos(st, t);
          const b = performance.now();
          stats.mediaMs += b - a;
          drawFrame(ctx, st, t);
          const c = performance.now();
          stats.drawMs += c - b;
          track.requestFrame?.();
          stats.frameMs += performance.now() - c;
          stats.frames++;
          releaseFar(st, t);
          progress(base + (0.98 - base) * (t / duration));
          if (t >= duration) finish();
        } catch (e) {
          finish(e);
        } finally {
          busy = false;
        }
      });
    });
    // Thêm vài khung cuối + chờ đuôi âm thanh ra hết bộ ghi rồi mới dừng.
    const muxStart = performance.now();
    // Đường thời gian thực: "chậm" = không vẽ kịp ≥ 80% số khung cần.
    stats.slow = stats.frames < 0.8 * audio.duration * fps;
    track.requestFrame?.();
    await new Promise((r) => setTimeout(r, 250));
    track.requestFrame?.();
    if (rec.state !== 'inactive') rec.stop();
    await stopped;
    const type = (rec.mimeType || plan.mimeType).split(';')[0] || (plan.container === 'mp4' ? 'video/mp4' : 'video/webm');
    let blob = new Blob(chunks, { type });
    if (plan.container === 'webm') blob = await fixWebmDuration(blob, duration * 1000);
    stats.muxMs += performance.now() - muxStart;
    if (!blob.size) throw new Error('Bộ ghi video của trình duyệt không trả về dữ liệu.');
    return blob;
  } finally {
    (stopTicker as (() => void) | null | undefined)?.();
    try {
      src?.stop();
    } catch {
      /* chưa phát */
    }
    try {
      if (rec && rec.state !== 'inactive') rec.stop();
    } catch {
      /* đã dừng */
    }
    stream?.getTracks().forEach((tr) => tr.stop());
    if (ownAc) ac.close().catch(() => {});
    else {
      // AudioContext của giao diện: chỉ gỡ nút đã nối, không đóng.
      try {
        src?.disconnect();
        dest?.disconnect();
      } catch {
        /* bỏ qua */
      }
    }
    canvas.remove();
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * MediaRecorder (Chrome) ghi WebM không có thời lượng → trình phát báo ∞ và không tua được.
 * Chèn phần tử Duration vào Segment/Info (cách làm của "fix-webm-duration"). Bỏ qua nếu tệp có SeekHead
 * (chèn byte sẽ làm lệch vị trí) hoặc đã có Duration.
 */
export async function fixWebmDuration(blob: Blob, durationMs: number): Promise<Blob> {
  try {
    const head = new Uint8Array(await blob.slice(0, Math.min(blob.size, 1 << 16)).arrayBuffer());
    let p = 0;
    const readId = (): number => {
      const b = head[p];
      const len = b & 0x80 ? 1 : b & 0x40 ? 2 : b & 0x20 ? 3 : b & 0x10 ? 4 : 0;
      if (!len) throw new Error('id');
      let v = 0;
      for (let k = 0; k < len; k++) v = v * 256 + head[p + k];
      p += len;
      return v;
    };
    const readSize = (): { value: number; len: number; unknown: boolean } => {
      const b = head[p];
      let len = 1;
      let mask = 0x80;
      while (len <= 8 && !(b & mask)) {
        len++;
        mask >>= 1;
      }
      if (len > 8) throw new Error('size');
      let v = b & (mask - 1);
      let allOnes = v === mask - 1;
      for (let k = 1; k < len; k++) {
        v = v * 256 + head[p + k];
        if (head[p + k] !== 0xff) allOnes = false;
      }
      p += len;
      return { value: v, len, unknown: allOnes };
    };
    if (readId() !== 0x1a45dfa3) return blob;
    const ebml = readSize();
    p += ebml.value;
    if (readId() !== 0x18538067) return blob;
    readSize(); // Segment (thường "không rõ cỡ")
    while (p < head.length - 12) {
      const id = readId();
      const sizeStart = p;
      const sz = readSize();
      const dataStart = p;
      if (id === 0x114d9b74 || id === 0x1f43b675) return blob; // SeekHead / Cluster trước Info
      if (id === 0x1549a966) {
        if (sz.unknown || dataStart + sz.value > head.length) return blob;
        let scale = 1_000_000;
        let q = dataStart;
        p = dataStart;
        while (p < dataStart + sz.value) {
          const cid = readId();
          const cs = readSize();
          if (cid === 0x4489) return blob; // đã có Duration
          if (cid === 0x2ad7b1) {
            let v = 0;
            for (let k = 0; k < cs.value; k++) v = v * 256 + head[p + k];
            if (v > 0) scale = v;
          }
          p += cs.value;
          q = p;
        }
        void q;
        const dur = new Uint8Array(11);
        dur[0] = 0x44;
        dur[1] = 0x89;
        dur[2] = 0x88;
        new DataView(dur.buffer).setFloat64(3, (durationMs * 1e6) / scale);
        const newSize = sz.value + dur.length;
        const vint = new Uint8Array(8);
        vint[0] = 0x01;
        let rest = newSize;
        for (let k = 7; k >= 1; k--) {
          vint[k] = rest & 0xff;
          rest = Math.floor(rest / 256);
        }
        const endInfo = dataStart + sz.value;
        return new Blob(
          [head.slice(0, sizeStart), vint, head.slice(dataStart, endInfo), dur, blob.slice(endInfo)],
          { type: blob.type },
        );
      }
      p = dataStart + sz.value;
    }
    return blob;
  } catch {
    return blob;
  }
}

// ───────────────────────────── Số đo ─────────────────────────────

function newStats(w: number, h: number, fps: number): RenderStats {
  return {
    engine: 'webcodecs',
    videoCodec: '',
    audioCodec: '',
    hardwareAcceleration: 'n/a',
    width: w,
    height: h,
    fps,
    bitrate: videoBitrate(w, h, fps),
    frames: 0,
    durationSec: 0,
    totalMs: 0,
    loadMs: 0,
    mediaMs: 0,
    drawMs: 0,
    frameMs: 0,
    encodeWaitMs: 0,
    audioMs: 0,
    muxMs: 0,
    yieldMs: 0,
    realtimeFactor: 0,
    slow: false,
    failedScenes: [],
  };
}

/**
 * Theo dõi tốc độ: sau ~3 giây chờ đầu tiên, nếu số giây video dựng được < số giây đã chờ → chậm.
 * Lúc xong cũng xét cả lượt (cảnh clip ở giữa video có thể làm chậm về sau).
 */
function slowWatch(stats: RenderStats) {
  const t0 = performance.now();
  let early = false;
  return (videoSec: number, done = false) => {
    const el = (performance.now() - t0) / 1000;
    if (!early && el >= 3) {
      early = true;
      if (videoSec / el < 1) stats.slow = true;
    }
    if (done && el > 0.05 && videoSec / el < 1) stats.slow = true;
  };
}

// ───────────────────────────── Hàm chính ─────────────────────────────

/** Dựng video từ cảnh + giọng đọc. Lỗi: Error có thông điệp tiếng Việt; hủy: AbortError. */
export async function renderVideo(input: RenderInput): Promise<RenderOutput> {
  if (typeof window === 'undefined' || typeof document === 'undefined')
    throw new Error('Bộ dựng video chỉ chạy trong trình duyệt.');
  throwIfAborted(input.signal);
  const scenes = Array.isArray(input?.scenes) ? input.scenes : [];
  if (!scenes.length) throw new Error('Chưa có cảnh nào để dựng video.');
  if (scenes.length > MAX_SCENES) throw new Error(`Video có quá nhiều cảnh (tối đa ${MAX_SCENES}).`);
  if (!(input.audio instanceof Blob)) throw new Error('Chưa có giọng đọc (tệp âm thanh).');
  const w = even(clampNum(input.width, 1080, 160, 3840));
  const h = even(clampNum(input.height, 1920, 160, 3840));
  const fps = Math.round(clampNum(input.fps, 30, 10, 60));
  const subtitle = input.subtitle !== false;
  const aiLabel = (input.aiLabel ?? DEFAULT_LABEL).toString().trim();
  const brandName = (input.brand?.name ?? '').toString().trim().slice(0, 60);

  let last = -1;
  const progress = (p: number) => {
    const v = Math.max(0, Math.min(1, p));
    if (v < last + 0.004 && v < 1) return;
    if (v <= last) return;
    last = v;
    try {
      input.onProgress?.(v);
    } catch {
      /* lỗi ở hàm báo tiến độ không làm hỏng việc dựng */
    }
  };
  progress(0);

  const plan = await abortable(getPlan(w, h, fps), input.signal);
  if (!plan)
    throw new Error('Trình duyệt này không dựng được video. Hãy dùng Chrome hoặc Edge bản mới trên máy tính, hoặc Safari bản mới.');

  const texts = scenes.map((sc) => String(sc?.text ?? '').replace(/\s+/g, ' ').trim());
  const startedAt = performance.now();
  const stats = newStats(w, h, fps);
  const objectUrls: string[] = [];
  const media: Media[] = [];
  let logo: ImageBitmap | null = null;
  // Mỗi lượt dựng một AbortController riêng (gộp với signal của khách), hủy trong finally: mọi lượt tải/mở clip
  // chạy nền đều dừng khi lượt dựng kết thúc (xong, lỗi hay hủy) → không rò URL blob / thẻ video.
  const run = linkedController(input.signal);
  const signal = run.ctrl.signal;
  try {
    const sample = Array.from(new Set((texts.join(' ') + aiLabel + brandName).split(''))).join('');
    const [audio, loaded, logoBmp] = await Promise.all([
      decodeAudio(input.audio, signal),
      mapLimit(scenes, 3, (sc) => loadMedia(sc, w, h, signal, objectUrls)),
      input.brand?.logo
        ? fetchBlob(input.brand.logo, signal)
            .then((b) => createImageBitmap(b))
            .catch((e) => {
              if (isAbort(e)) throw e;
              console.warn('[studio] Không tải được logo, bỏ qua logo.', e);
              return null;
            })
        : Promise.resolve(null),
      abortable(loadFonts(sample), signal),
    ]);
    media.push(...loaded);
    logo = logoBmp;
    throwIfAborted(signal);
    progress(0.06);
    stats.loadMs = performance.now() - startedAt;

    const duration = audio.duration;
    const spans = sceneTimings(texts, duration);
    const cues = subtitle ? spans.flatMap((sp, i) => buildCues(texts[i], sp.start, sp.end, 7)) : [];
    const st: Stage = {
      w,
      h,
      s: Math.min(w / 1080, h / 1920),
      spans,
      texts,
      media,
      cues,
      overlay: null,
      subCache: { cue: null, canvas: null, y: 0 },
      fallbackCache: new Map(),
    };
    st.overlay = buildOverlay(st, aiLabel, brandName, logo);
    progress(0.08);

    let blob: Blob;
    let mime: RenderOutput['mime'];
    const usePlan = (p: Plan) => {
      if (p.kind === 'webcodecs') {
        stats.engine = 'webcodecs';
        stats.videoCodec = p.videoCodec;
        stats.audioCodec = p.audioCodec === 'aac' ? 'mp4a.40.2' : 'opus';
        stats.hardwareAcceleration = p.hw;
      } else {
        stats.engine = 'mediarecorder';
        stats.videoCodec = p.mimeType;
        stats.audioCodec = /mp4a/.test(p.mimeType) ? 'mp4a' : p.container === 'webm' ? 'opus' : 'theo trình duyệt';
        stats.hardwareAcceleration = 'n/a';
      }
    };
    const resetTimes = () => {
      for (const k of ['mediaMs', 'drawMs', 'frameMs', 'encodeWaitMs', 'audioMs', 'muxMs', 'yieldMs', 'frames'] as const) stats[k] = 0;
    };
    usePlan(plan);
    if (plan.kind === 'webcodecs') {
      try {
        try {
          blob = await renderWebCodecs(st, audio, plan, fps, progress, stats, signal);
        } catch (e) {
          if (!(e instanceof EncoderFailure) || plan.hw !== 'prefer-hardware') throw e;
          // Bộ mã hóa phần cứng hỏng (driver cũ…) → nhớ lại cho các lượt sau và dựng lại bằng lựa chọn mặc định.
          console.warn('[studio] Bộ mã hóa phần cứng lỗi, dựng lại với hardwareAcceleration mặc định.', e);
          plan.hw = 'no-preference';
          usePlan(plan);
          resetTimes();
          stats.fallbackFrom = e.message;
          last = -1;
          progress(0.08);
          resetClips(st);
          blob = await renderWebCodecs(st, audio, plan, fps, progress, stats, signal);
        }
        mime = 'video/mp4';
      } catch (e) {
        if (!(e instanceof EncoderFailure)) throw e;
        // Bộ mã hóa phần cứng/phần mềm hỏng giữa chừng → thử lại bằng MediaRecorder nếu có.
        const alt = hasRecorder()
          ? [...MR_MP4_AAC, ...MR_OTHER].find((t) => recorderSupports(t))
          : undefined;
        if (!alt) throw new Error(`${e.message}. Hãy thử lại hoặc dùng trình duyệt khác.`);
        console.warn('[studio] WebCodecs lỗi, chuyển sang MediaRecorder.', e);
        last = -1;
        progress(0.08);
        resetClips(st);
        const container = alt.startsWith('video/mp4') ? 'mp4' : 'webm';
        const altPlan: Plan = { kind: 'recorder', mimeType: alt, container };
        usePlan(altPlan);
        resetTimes();
        stats.fallbackFrom = e.message;
        blob = await renderRecorder(st, audio, altPlan, fps, progress, stats, signal, input.audioContext);
        mime = container === 'mp4' ? 'video/mp4' : 'video/webm';
      }
    } else {
      blob = await renderRecorder(st, audio, plan, fps, progress, stats, signal, input.audioContext);
      mime = plan.container === 'mp4' ? 'video/mp4' : 'video/webm';
    }
    progress(1);
    stats.failedScenes = scenes
      .map((sc, i) => {
        const m = media[i];
        const hadSrc = !!sc?.media?.src;
        const bad =
          m.kind === 'none' ||
          (m.kind === 'image' && m.failed) ||
          (m.kind === 'video' && (m.failed || m.missed));
        return hadSrc && bad ? i : -1;
      })
      .filter((i) => i >= 0);
    stats.durationSec = duration;
    stats.totalMs = performance.now() - startedAt;
    stats.realtimeFactor = duration / Math.max(0.001, stats.totalMs / 1000);
    return { blob, mime, durationSec: duration, stats };
  } catch (e) {
    if (isAbort(e) || signal?.aborted) throw abortError();
    if (e instanceof Error) throw e;
    throw new Error('Dựng video không thành công: ' + String(e));
  } finally {
    run.ctrl.abort();
    run.dispose();
    for (const m of media) {
      if (m.kind === 'image') {
        m.bitmap?.close();
        m.bitmap = null;
      } else if (m.kind === 'video') {
        releaseClip(m);
      }
    }
    logo?.close();
    for (const u of objectUrls) URL.revokeObjectURL(u);
  }
}

function clampNum(v: unknown, def: number, min: number, max: number): number {
  const n = Number(v);
  if (v === undefined || v === null || !Number.isFinite(n)) return def;
  return Math.max(min, Math.min(max, n));
}
