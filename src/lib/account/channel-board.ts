/**
 * Phần mềm xây kênh (12/12/2026) — đọc bảng channelBoards/{kid} và chuẩn bị để hiển thị ở mục "Phần mềm xây kênh".
 * Thuần TypeScript, không import gì lúc chạy (bài thử: firebase/test/unit-xay-kenh.test.mjs).
 *
 * Bảng do trạm (Apps Script) ghi từ dữ liệu phần mềm trên PC gửi lên: web KHÔNG tin tuyệt đối — cắt độ dài,
 * bỏ phần tử sai kiểu, chỉ nhận đường dẫn https://, trạng thái lạ hiện nguyên văn (không bao giờ dùng làm HTML).
 * Hợp đồng dữ liệu: /home/claude/xay-kenh/docs/2026-12-12-xay-kenh-len-web.md mục 3.2.
 */

type Lang = 'vi' | 'en';

/* ---------- Trạng thái bài, chế độ ---------- */

export const CHANNEL_STATUSES = ['nhap', 'cho-duyet', 'da-gui-duyet', 'da-duyet', 'dang-dang', 'da-dang', 'tu-choi', 'loi'] as const;
export type ChannelStatus = (typeof CHANNEL_STATUSES)[number];

const STATUS_LABEL: Record<ChannelStatus, Record<Lang, string>> = {
  nhap: { vi: 'Nháp', en: 'Draft' },
  'cho-duyet': { vi: 'Chờ gửi duyệt', en: 'Waiting to be sent for approval' },
  'da-gui-duyet': { vi: 'Đang chờ bạn duyệt', en: 'Waiting for your approval' },
  'da-duyet': { vi: 'Đã duyệt, chờ giờ đăng', en: 'Approved, waiting for post time' },
  'dang-dang': { vi: 'Đang đăng', en: 'Posting' },
  'da-dang': { vi: 'Đã đăng', en: 'Posted' },
  'tu-choi': { vi: 'Đã bỏ', en: 'Dropped' },
  loi: { vi: 'Lỗi', en: 'Error' },
};

/** Tông màu theo lớp .badge--* sẵn có của trang tài khoản. */
const STATUS_TONE: Record<ChannelStatus, string> = {
  nhap: 'revoked',
  'cho-duyet': 'pending',
  'da-gui-duyet': 'pending',
  'da-duyet': 'paid',
  'dang-dang': 'processing',
  'da-dang': 'active',
  'tu-choi': 'revoked',
  loi: 'rejected',
};

const isStatus = (s: string): s is ChannelStatus => (CHANNEL_STATUSES as readonly string[]).includes(s);

/** Nhãn trạng thái; giá trị lạ → hiện nguyên văn. */
export const statusLabel = (status: string, lang: Lang): string => (isStatus(status) ? STATUS_LABEL[status][lang] : status);
export const statusTone = (status: string): string => (isStatus(status) ? STATUS_TONE[status] : 'revoked');

const MODE_LABEL: Record<string, Record<Lang, string>> = {
  duyet: { vi: 'Duyệt từng bài', en: 'Approve each post' },
  'tu-dong': { vi: 'Tự động', en: 'Automatic' },
};
export const modeLabel = (mode: string, lang: Lang): string => (Object.hasOwn(MODE_LABEL, mode) ? MODE_LABEL[mode][lang] : mode);

/* ---------- Đọc bảng ---------- */

export interface ChannelInfo {
  id: string;
  name: string;
  platform: string;
}
export interface ChannelPost {
  id: string;
  channel: string;
  title: string;
  kind: string;
  images: number;
  scheduledAt: Date | null;
  status: string;
  postedAt: Date | null;
  url: string;
  note: string;
}
export interface ChannelBoard {
  id: string;
  uid: string;
  version: string;
  mode: string;
  live: boolean;
  machineName: string;
  channels: ChannelInfo[];
  posts: ChannelPost[];
  lastBeat: Date | null;
  updatedAt: Date | null;
}

export const MAX_CHANNELS = 10;
export const MAX_POSTS = 100;

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
const str = (d: Obj, k: string, max: number) => (typeof d[k] === 'string' ? (d[k] as string).slice(0, max) : '');

/** Chuỗi ISO (có múi giờ) → Date; sai → null. */
const isoDate = (x: unknown): Date | null => {
  if (typeof x !== 'string' || !x) return null;
  const t = Date.parse(x);
  return Number.isFinite(t) ? new Date(t) : null;
};
/** Timestamp của Firestore (có toDate) hoặc Date → Date; khác → null. */
const tsDate = (x: unknown): Date | null => {
  if (x instanceof Date) return Number.isFinite(x.getTime()) ? x : null;
  if (isObj(x) && typeof x.toDate === 'function') {
    const d = (x as { toDate: () => unknown }).toDate(); // gọi như phương thức: Timestamp.toDate dùng this
    return d instanceof Date && Number.isFinite(d.getTime()) ? d : null;
  }
  return null;
};

/** Chỉ nhận đường dẫn https:// hợp lệ (chặn javascript:, data:, http:, chuỗi rác). */
export const safeUrl = (x: unknown): string => {
  if (typeof x !== 'string' || !x.startsWith('https://') || x.length > 500) return '';
  try {
    return new URL(x).protocol === 'https:' ? x : '';
  } catch {
    return '';
  }
};

const parsePost = (p: Obj): ChannelPost => ({
  id: str(p, 'id', 80),
  channel: str(p, 'channel', 80),
  title: str(p, 'title', 120),
  kind: str(p, 'kind', 30),
  images: typeof p.images === 'number' && Number.isInteger(p.images) && p.images >= 0 ? Math.min(p.images, 99) : 0,
  scheduledAt: isoDate(p.scheduledAt),
  status: str(p, 'status', 30),
  postedAt: isoDate(p.postedAt),
  url: safeUrl(p.url),
  note: str(p, 'note', 200),
});

/** Đọc một tài liệu channelBoards/{id}. Bài xếp theo giờ đăng tăng dần (bài không có giờ xuống cuối). */
export const parseBoard = (id: string, d: Obj | undefined | null): ChannelBoard => {
  const o: Obj = isObj(d) ? d : {};
  const channels = (Array.isArray(o.channels) ? o.channels : [])
    .filter(isObj)
    .slice(0, MAX_CHANNELS)
    .map((c) => ({ id: str(c, 'id', 80), name: str(c, 'name', 80), platform: str(c, 'platform', 30) }));
  const posts = (Array.isArray(o.posts) ? o.posts : [])
    .filter(isObj)
    .slice(0, MAX_POSTS)
    .map(parsePost)
    .sort((a, b) => (a.scheduledAt?.getTime() ?? Infinity) - (b.scheduledAt?.getTime() ?? Infinity));
  return {
    id,
    uid: str(o, 'uid', 128),
    version: str(o, 'version', 20),
    mode: str(o, 'mode', 20),
    live: o.live === true,
    machineName: str(o, 'machineName', 60),
    channels,
    posts,
    lastBeat: isoDate(o.lastBeat),
    updatedAt: tsDate(o.updatedAt),
  };
};

/* ---------- Giờ ---------- */

/** "Báo về lần cuối": giờ máy chủ (updatedAt) — đồng hồ máy khách có thể sai; thiếu thì giờ phần mềm gửi (lastBeat). */
export const lastSeen = (b: ChannelBoard): Date | null => b.updatedAt ?? b.lastBeat;

export const STALE_MS = 30 * 60 * 1000;
/** Quá 30 phút chưa báo về (hoặc không có giờ nào) → cảnh báo. */
export const isStale = (b: ChannelBoard, now: number): boolean => {
  const t = lastSeen(b);
  return !t || now - t.getTime() > STALE_MS;
};

const VN = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
/** "09:00 13/12/2026" theo giờ Việt Nam (UTC+7), như nhau ở mọi máy người xem. */
export const fmtVn = (d: Date | null, _lang: Lang): string => {
  if (!d) return '—';
  const p = Object.fromEntries(VN.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.hour}:${p.minute} ${p.day}/${p.month}/${p.year}`;
};

/* ---------- Key nào mở bảng ---------- */

/** Key Xây kênh đang hoạt động (key thu hồi, key AI Office, key cũ không có product: không mở). */
export const channelKeys = <K extends { status: string; product?: string }>(keys: readonly K[]): K[] =>
  keys.filter((k) => k.status === 'active' && k.product === 'xay-kenh');

/** Mỗi key Xây kênh đang hoạt động một bảng (chưa báo về → null). */
export const pairBoards = <K extends { id: string }>(keys: readonly K[], boards: readonly ChannelBoard[]) =>
  keys.map((key) => ({ key, board: boards.find((b) => b.id === key.id) ?? null }));

/** Firestore từ chối đọc (luật cũ chưa có channelBoards) → coi như "chưa có dữ liệu". */
export const isDenied = (err: unknown): boolean => {
  const code = isObj(err) || err instanceof Error ? String((err as { code?: unknown }).code ?? '') : '';
  return code.replace(/^firestore\//, '') === 'permission-denied';
};
