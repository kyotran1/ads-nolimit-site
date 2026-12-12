// Phần mềm xây kênh lên web — bài thử đơn vị cho phần thuần TypeScript (không cần emulator):
//   src/lib/keys/products.ts  tên sản phẩm của key, giá trị mặc định khi quản trị đổi ô "Sản phẩm".
// Chạy: cd firebase && npm run test:unit
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { keyProductLabel, KEY_DEFAULTS, switchKeyDefaults } from '../../src/lib/keys/products.ts';

describe('products.ts — tên sản phẩm & mặc định khi cấp key', () => {
  test('tên sản phẩm hai ngôn ngữ; giá trị lạ / thiếu = AI Office (key cũ)', () => {
    assert.equal(keyProductLabel('xay-kenh', 'vi'), 'Xây kênh');
    assert.equal(keyProductLabel('xay-kenh', 'en'), 'Channel Builder');
    assert.equal(keyProductLabel('ai-office', 'vi'), 'AI Office');
    assert.equal(keyProductLabel(undefined, 'vi'), 'AI Office');
    assert.equal(keyProductLabel('la', 'en'), 'AI Office');
  });
  test('mặc định: Xây kênh → gói "Xây kênh", 1 máy; AI Office → gói "AI Office", 1 máy', () => {
    assert.deepEqual(KEY_DEFAULTS['xay-kenh'], { plan: 'Xây kênh', maxMachines: 1 });
    assert.deepEqual(KEY_DEFAULTS['ai-office'], { plan: 'AI Office', maxMachines: 1 });
  });
  test('đổi ô Sản phẩm: gói / số máy còn là mặc định (hoặc trống) thì đổi theo; quản trị đã tự gõ thì giữ', () => {
    assert.deepEqual(switchKeyDefaults('xay-kenh', { plan: 'AI Office', maxMachines: '1' }), { plan: 'Xây kênh', maxMachines: '1' });
    assert.deepEqual(switchKeyDefaults('xay-kenh', { plan: '', maxMachines: '' }), { plan: 'Xây kênh', maxMachines: '1' });
    assert.deepEqual(switchKeyDefaults('ai-office', { plan: 'Xây kênh', maxMachines: '1' }), { plan: 'AI Office', maxMachines: '1' });
    assert.deepEqual(switchKeyDefaults('xay-kenh', { plan: 'Gói Pro riêng', maxMachines: '5' }), { plan: 'Gói Pro riêng', maxMachines: '5' });
  });
});

// ---------------------------------------------------------------------------
// src/lib/account/channel-board.ts — đọc bảng channelBoards/{kid} (dữ liệu trạm ghi) và hiển thị.
import {
  CHANNEL_STATUSES,
  statusLabel,
  statusTone,
  modeLabel,
  parseBoard,
  lastSeen,
  isStale,
  fmtVn,
  channelKeys,
  pairBoards,
  isDenied,
  safeUrl,
} from '../../src/lib/account/channel-board.ts';

const rawBoard = (extra = {}) => ({
  uid: 'alice',
  key: 'AINO-XKAA-AAAA-2222',
  product: 'xay-kenh',
  version: '0.6.0',
  mode: 'duyet',
  live: true,
  machineName: 'PC văn phòng',
  channels: [{ id: 'adsnolimit', name: 'ADS-Nolimit', platform: 'facebook' }],
  posts: [
    { id: 'p2', channel: 'adsnolimit', title: 'Bài sau', kind: 'anh', images: 2, scheduledAt: '2026-12-13T10:00:00+07:00', status: 'da-duyet', postedAt: '', url: '', note: '' },
    { id: 'p1', channel: 'adsnolimit', title: 'Bài trước', kind: 'chu', images: 0, scheduledAt: '2026-12-13T02:00:00Z', status: 'da-dang', postedAt: '2026-12-13T09:00:05+07:00', url: 'https://www.facebook.com/123_456', note: '' },
  ],
  lastBeat: '2026-12-12T15:00:00+07:00',
  updatedAt: new Date('2026-12-12T08:00:30Z'),
  ...extra,
});

describe('channel-board.ts — nhãn trạng thái', () => {
  test('đủ 8 trạng thái của phần mềm, nhãn VI / EN đúng hợp đồng', () => {
    assert.deepEqual([...CHANNEL_STATUSES], ['nhap', 'cho-duyet', 'da-gui-duyet', 'da-duyet', 'dang-dang', 'da-dang', 'tu-choi', 'loi']);
    const vi = CHANNEL_STATUSES.map((s) => statusLabel(s, 'vi'));
    assert.deepEqual(vi, ['Nháp', 'Chờ gửi duyệt', 'Đang chờ bạn duyệt', 'Đã duyệt, chờ giờ đăng', 'Đang đăng', 'Đã đăng', 'Đã bỏ', 'Lỗi']);
    const en = CHANNEL_STATUSES.map((s) => statusLabel(s, 'en'));
    assert.deepEqual(en, ['Draft', 'Waiting to be sent for approval', 'Waiting for your approval', 'Approved, waiting for post time', 'Posting', 'Posted', 'Dropped', 'Error']);
  });
  test('giá trị lạ → hiện nguyên văn; tông màu: đã đăng xanh, lỗi đỏ, lạ trung tính', () => {
    assert.equal(statusLabel('trang-thai-moi', 'vi'), 'trang-thai-moi');
    assert.equal(statusLabel('trang-thai-moi', 'en'), 'trang-thai-moi');
    assert.equal(statusTone('da-dang'), 'active');
    assert.equal(statusTone('loi'), 'rejected');
    assert.equal(statusTone('da-gui-duyet'), 'pending');
    assert.equal(statusTone('xyz'), 'revoked');
    assert.equal(statusTone('__proto__'), 'revoked');
    assert.equal(statusLabel('__proto__', 'vi'), '__proto__');
  });
  test('chế độ: duyet / tu-dong có nhãn; lạ → nguyên văn', () => {
    assert.equal(modeLabel('duyet', 'vi'), 'Duyệt từng bài');
    assert.equal(modeLabel('tu-dong', 'en'), 'Automatic');
    assert.equal(modeLabel('khac', 'vi'), 'khac');
  });
});

describe('channel-board.ts — đọc bảng (dữ liệu từ trạm, không tin tuyệt đối)', () => {
  test('đọc đủ trường; bài xếp theo giờ đăng tăng dần', () => {
    const b = parseBoard('AINO-XKAA-AAAA-2222', rawBoard());
    assert.equal(b.id, 'AINO-XKAA-AAAA-2222');
    assert.equal(b.uid, 'alice');
    assert.equal(b.version, '0.6.0');
    assert.equal(b.live, true);
    assert.equal(b.channels.length, 1);
    assert.deepEqual(b.posts.map((p) => p.id), ['p1', 'p2']);
    assert.equal(b.posts[0].url, 'https://www.facebook.com/123_456');
    assert.equal(b.posts[1].images, 2);
  });
  test('đường dẫn bài chỉ nhận https:// (chặn javascript:, data:, http:, chuỗi rác)', () => {
    for (const bad of ['javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,<b>x</b>', 'http://facebook.com/1', ' https://x', 'facebook.com/1', '', 42, null])
      assert.equal(safeUrl(bad), '', String(bad));
    assert.equal(safeUrl('https://www.facebook.com/1_2'), 'https://www.facebook.com/1_2');
    const b = parseBoard('k', rawBoard({ posts: [{ id: 'x', title: 't', status: 'da-dang', scheduledAt: '2026-12-13T02:00:00Z', url: 'javascript:alert(document.cookie)' }] }));
    assert.equal(b.posts[0].url, '');
  });
  test('cắt theo giới hạn: ≤ 10 kênh, ≤ 100 bài, tiêu đề ≤ 120, ghi chú ≤ 200, tên máy ≤ 60; bỏ phần tử rác; kiểu sai → mặc định', () => {
    const posts = Array.from({ length: 150 }, (_, i) => ({ id: `p${i}`, title: 'T'.repeat(500), note: 'N'.repeat(900), scheduledAt: new Date(Date.UTC(2026, 11, 13, 0, i)).toISOString(), status: 'nhap', images: '3' }));
    const channels = Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, name: `Kênh ${i}`, platform: 'facebook' }));
    const b = parseBoard('k', rawBoard({ posts: [null, 'rac', 7, ...posts], channels: [null, ...channels], machineName: 'M'.repeat(300), live: 'true', version: 5 }));
    assert.equal(b.posts.length, 100);
    assert.equal(b.channels.length, 10);
    assert.equal(b.posts[0].title.length, 120);
    assert.equal(b.posts[0].note.length, 200);
    assert.equal(b.posts[0].images, 0);
    assert.equal(b.machineName.length, 60);
    assert.equal(b.live, null);
    assert.equal(b.version, '');
  });
  test('tài liệu rỗng / thiếu → bảng rỗng an toàn', () => {
    const b = parseBoard('k', undefined);
    assert.deepEqual(b.posts, []);
    assert.deepEqual(b.channels, []);
    assert.equal(lastSeen(b), null);
  });
});

describe('channel-board.ts — giờ báo về, giờ Việt Nam', () => {
  test('báo về lần cuối = updatedAt (giờ máy chủ), thiếu thì lastBeat; quá 30 phút → cảnh báo', () => {
    const b = parseBoard('k', rawBoard());
    assert.equal(lastSeen(b).toISOString(), '2026-12-12T08:00:30.000Z');
    const now = Date.parse('2026-12-12T08:00:30Z');
    assert.equal(isStale(b, now + 29 * 60e3), false);
    assert.equal(isStale(b, now + 31 * 60e3), true);
    const noServer = parseBoard('k', rawBoard({ updatedAt: null }));
    assert.equal(lastSeen(noServer, now).toISOString(), '2026-12-12T08:00:00.000Z');
    assert.equal(isStale(parseBoard('k', rawBoard({ updatedAt: null, lastBeat: 'rac' })), now), true);
    // updatedAt dạng Timestamp của Firestore (có toDate)
    class FakeTs {
      constructor(sec) { this.seconds = sec; }
      toDate() { return new Date(this.seconds * 1000); } // như Timestamp thật: cần this
    }
    const ts = parseBoard('k', rawBoard({ updatedAt: new FakeTs(Date.parse('2026-12-12T09:00:00Z') / 1000) }));
    assert.equal(lastSeen(ts).toISOString(), '2026-12-12T09:00:00.000Z');
  });
  test('giờ hiện theo giờ Việt Nam (UTC+7) dù máy người xem ở múi giờ khác', () => {
    assert.equal(fmtVn(new Date('2026-12-13T02:00:00Z'), 'vi'), '09:00 13/12/2026');
    assert.equal(fmtVn(new Date('2026-12-12T17:30:00Z'), 'en'), '00:30 13/12/2026');
    assert.equal(fmtVn(null, 'vi'), '—');
  });
});

describe('channel-board.ts — key nào mở bảng', () => {
  const keys = [
    { id: 'K1', status: 'active', product: 'xay-kenh' },
    { id: 'K2', status: 'revoked', product: 'xay-kenh' },
    { id: 'K3', status: 'active', product: 'ai-office' },
    { id: 'K4', status: 'active' },
    { id: 'K5', status: 'active', product: 'xay-kenh' },
  ];
  test('chỉ key Xây kênh đang hoạt động (bỏ key thu hồi, key AI Office, key cũ không có product)', () => {
    assert.deepEqual(channelKeys(keys).map((k) => k.id), ['K1', 'K5']);
    assert.deepEqual(channelKeys([]), []);
  });
  test('ghép bảng theo đúng id key; bảng của key thu hồi / key khác không hiện', () => {
    const boards = [parseBoard('K2', rawBoard()), parseBoard('K5', rawBoard()), parseBoard('K9', rawBoard())];
    const pairs = pairBoards(channelKeys(keys), boards);
    assert.deepEqual(pairs.map((p) => [p.key.id, p.board ? p.board.id : null]), [['K1', null], ['K5', 'K5']]);
  });
  test('lỗi "không có quyền" (luật cũ chưa có channelBoards) được nhận ra', () => {
    assert.equal(isDenied({ code: 'permission-denied' }), true);
    assert.equal(isDenied({ code: 'firestore/permission-denied' }), true);
    assert.equal(isDenied({ code: 'unavailable' }), false);
    assert.equal(isDenied(new Error('x')), false);
    assert.equal(isDenied(undefined), false);
  });
});

// ---------------------------------------------------------------------------
// Sửa theo kiểm tra độc lập (N2, N3, N11) + tài liệu tối thiểu từ trạm bản mới.
describe('channel-board.ts — sửa theo kiểm tra độc lập', () => {
  test('N2. giờ thiếu múi giờ được hiểu là giờ Việt Nam (+07:00), ở mọi múi giờ trình duyệt', () => {
    const at = (s) => fmtVn(parseBoard('k', rawBoard({ posts: [{ id: 'x', title: 't', status: 'nhap', scheduledAt: s }] })).posts[0].scheduledAt, 'vi');
    assert.equal(at('2026-12-14T09:00:00'), '09:00 14/12/2026');
    assert.equal(at('2026-12-14T09:00'), '09:00 14/12/2026');
    assert.equal(at('2026-12-14T09:00:00.250'), '09:00 14/12/2026');
    assert.equal(at('2026-12-14 09:00:00'), '09:00 14/12/2026');
    assert.equal(at('2026-12-14'), '00:00 14/12/2026');
    // có múi giờ thì giữ nguyên
    assert.equal(at('2026-12-14T02:00:00Z'), '09:00 14/12/2026');
    assert.equal(at('2026-12-14T09:00:00+07:00'), '09:00 14/12/2026');
    assert.equal(at('2026-12-14T03:30:00+01:00'), '09:30 14/12/2026');
    assert.equal(at('rac'), '—');
    // lastBeat và postedAt thiếu múi giờ cũng vậy
    const b = parseBoard('k', rawBoard({ updatedAt: null, lastBeat: '2026-12-12T15:00:00' }));
    assert.equal(b.lastBeat.toISOString(), '2026-12-12T08:00:00.000Z');
  });
  test('N3. thiếu updatedAt mà lastBeat ở tương lai (> 5 phút so với giờ máy người xem) → không tin: không có giờ, có cảnh báo', () => {
    const now = Date.parse('2026-12-12T08:00:00Z');
    const fut = parseBoard('k', rawBoard({ updatedAt: null, lastBeat: '2026-12-12T08:10:00Z' }));
    assert.equal(lastSeen(fut, now), null);
    assert.equal(isStale(fut, now), true);
    const far = parseBoard('k', rawBoard({ updatedAt: null, lastBeat: '2099-01-01T00:00:00Z' }));
    assert.equal(isStale(far, now), true);
    // lệch đồng hồ nhỏ (≤ 5 phút) vẫn tin
    const near = parseBoard('k', rawBoard({ updatedAt: null, lastBeat: '2026-12-12T08:04:00Z' }));
    assert.equal(lastSeen(near, now).toISOString(), '2026-12-12T08:04:00.000Z');
    assert.equal(isStale(near, now), false);
    // có updatedAt (giờ máy chủ) thì dùng updatedAt như cũ
    const srv = parseBoard('k', rawBoard({ updatedAt: new Date('2026-12-12T07:50:00Z'), lastBeat: '2099-01-01T00:00:00Z' }));
    assert.equal(lastSeen(srv, now).toISOString(), '2026-12-12T07:50:00.000Z');
    assert.equal(isStale(srv, now), false);
  });
  test('N11. trạng thái rỗng / sai kiểu → nhãn "Không rõ" / "Unknown", không bao giờ huy hiệu rỗng', () => {
    assert.equal(statusLabel('', 'vi'), 'Không rõ');
    assert.equal(statusLabel('', 'en'), 'Unknown');
    for (const st of [5, null, true, {}, [], '']) {
      const p = parseBoard('k', rawBoard({ posts: [{ id: 'x', title: 't', scheduledAt: '2026-12-14T09:00:00+07:00', status: st }] })).posts[0];
      assert.equal(statusLabel(p.status, 'vi'), 'Không rõ', String(st));
      assert.equal(statusTone(p.status), 'revoked');
    }
  });
  test('tài liệu tối thiểu từ trạm {uid, key, product, lastBeat, updatedAt}: không vỡ, biết là CHƯA GỬI lịch bài / kênh', () => {
    const b = parseBoard('k', { uid: 'alice', key: 'k', product: 'xay-kenh', lastBeat: '2026-12-12T15:00:00+07:00', updatedAt: new Date('2026-12-12T08:00:30Z') });
    assert.equal(b.hasPosts, false);
    assert.equal(b.hasChannels, false);
    assert.deepEqual(b.posts, []);
    assert.deepEqual(b.channels, []);
    assert.equal(b.version, '');
    assert.equal(b.mode, '');
    assert.equal(b.machineName, '');
    assert.equal(b.live, null); // thiếu "live" → không rõ (không được hiện là "Tắt")
    assert.equal(parseBoard('k', rawBoard({ live: 'true' })).live, null);
    assert.equal(parseBoard('k', rawBoard({ live: false })).live, false);
    assert.equal(lastSeen(b, Date.parse('2026-12-12T08:01:00Z')).toISOString(), '2026-12-12T08:00:30.000Z');
    // posts / channels là mảng rỗng: đã gửi nhưng chưa có bài / kênh (khác với chưa gửi)
    const e = parseBoard('k', rawBoard({ posts: [], channels: [] }));
    assert.equal(e.hasPosts, true);
    assert.equal(e.hasChannels, true);
    // sai kiểu (chuỗi, map) = coi như chưa gửi
    const w = parseBoard('k', rawBoard({ posts: 'rac', channels: { a: 1 } }));
    assert.equal(w.hasPosts, false);
    assert.equal(w.hasChannels, false);
  });
});
