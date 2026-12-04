// V4.10 (N10) — bài đơn vị thuần (không cần emulator): đối soát đơn hàng theo MÃ SẢN PHẨM (productId),
// không theo tên đơn hay số tiền. Mô-đun: src/lib/orders/match.ts (trang quản trị dùng để hiện đơn và khi cấp quyền học tay);
// tên lưu vào đơn: productOrderName / courseOrderName trong src/lib/ledger/ops.ts.
// Tình huống gốc (bao-cao/v49/kiem-lai-sau-sua.md, N10): khách trả đơn workshop 990.000đ nhưng ghi tên đơn
// "Mẹ bỉm… — Học phí" rồi nhắn xin mở khóa 2.999.999đ; người duyệt nhìn TÊN đơn thì mất ~2.009.999đ mỗi lần.
// Chạy: cd firebase && npm run test:unit
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { matchOrder, paysForCourse, ordersForCourse, nameSource, isPaidOrder, TYPE_LABEL } from '../../src/lib/orders/match.ts';
import { productOrderName, courseOrderName } from '../../src/lib/ledger/ops.ts';

const KHOA_1 = 'Làm chủ AI Agent trong 14 ngày';
const KHOA_2 = 'Mẹ bỉm xây kênh TikTok cùng AI';
const WORKSHOP = 'Đào tạo AI cho chủ shop — Học phí';

// Bảng giá bán bằng số dư: đúng id / loại / tên mà catalogProducts() (src/data/catalog.ts) sinh ra ở bản V4.9–V4.10.
// (Không nạp thẳng catalog.ts ở đây: tệp đó nạp './pricing' không đuôi .ts nên Node không chạy được nếu thiếu bộ nạp riêng.)
const CATALOG = [
  { id: 'ai-starter-setup', type: 'service', name: { vi: 'AI Agent Khởi đầu — Cài đặt', en: 'AI Agent Starter — Setup' } },
  { id: 'ai-starter-monthly', type: 'service', name: { vi: 'AI Agent Khởi đầu — Duy trì', en: 'AI Agent Starter — Monthly' } },
  { id: 'ai-sales-setup', type: 'service', name: { vi: 'AI Agent Bán hàng — Cài đặt', en: 'AI Agent Sales — Setup' } },
  { id: 'ai-sales-monthly', type: 'service', name: { vi: 'AI Agent Bán hàng — Duy trì', en: 'AI Agent Sales — Monthly' } },
  { id: 'training-workshop', type: 'service', name: { vi: 'Đào tạo AI cho chủ shop — Học phí', en: 'AI training for shop owners — Fee' } },
  { id: 'ad-budget', type: 'ad_budget', name: { vi: 'Nạp ngân sách quảng cáo', en: 'Ad budget top-up' } },
];
const catalogProducts = () => CATALOG;

// Nguồn tên: bảng giá + 2 khóa học như sẽ có trong courses/ lúc mở bán
const src = nameSource(
  catalogProducts(),
  [
    { id: 'khoa-ai-agent', title: KHOA_1, titleEn: '' },
    { id: 'khoa-me-bim-tiktok', title: KHOA_2, titleEn: 'Moms Building a TikTok Channel with AI' },
  ],
);
const order = (extra = {}) => ({ type: 'service', productId: 'training-workshop', name: WORKSHOP, status: 'paid', total: 990_000, ...extra });

describe('N10 — matchOrder: tên hiện ở trang quản trị tra theo productId', () => {
  test('ĐÚNG TÌNH HUỐNG NGƯỜI KIỂM: đơn workshop 990.000đ mà khách ghi tên khóa 2 → vẫn hiện là workshop, có cảnh báo lệch tên', () => {
    const m = matchOrder(order({ name: `${KHOA_2} — Học phí` }), src);
    assert.equal(m.known, true);
    assert.equal(m.official, WORKSHOP);
    assert.equal(m.nameMismatch, true);
    assert.equal(m.typeLabel, 'Dịch vụ');
    assert.ok(!m.official.includes('Mẹ bỉm'));
  });
  test('ca vòng 1: đơn workshop ghi tên "Làm chủ AI Agent…" → hiện workshop, lệch tên', () => {
    const m = matchOrder(order({ name: 'Làm chủ AI Agent…' }), src);
    assert.equal(m.official, WORKSHOP);
    assert.equal(m.nameMismatch, true);
  });
  test('đơn đúng tên (bản vi hoặc bản en của bảng giá) → không cảnh báo', () => {
    assert.equal(matchOrder(order(), src).nameMismatch, false);
    const en = matchOrder(order({ name: 'AI training for shop owners — Fee' }), src);
    assert.equal(en.nameMismatch, false);
    assert.equal(en.official, WORKSHOP); // quản trị luôn đọc bản tiếng Việt
  });
  test('nạp ngân sách quảng cáo 3.000.000đ ghi tên khóa 2 (gần bằng học phí 2.999.999đ) → hiện đúng là nạp ngân sách', () => {
    const m = matchOrder({ type: 'ad_budget', productId: 'ad-budget', name: `${KHOA_2} — Học phí`, status: 'paid', total: 3_000_000 }, src);
    assert.equal(m.official, 'Nạp ngân sách quảng cáo');
    assert.equal(m.typeLabel, TYPE_LABEL.ad_budget);
    assert.equal(m.nameMismatch, true);
  });
  test('đơn khóa học thật: tên tra trong courses/ theo productId; ghi tên khóa khác → lệch', () => {
    const ok = matchOrder({ type: 'course', productId: 'khoa-me-bim-tiktok', name: 'Moms Building a TikTok Channel with AI', status: 'paid' }, src);
    assert.deepEqual([ok.known, ok.official, ok.nameMismatch, ok.typeLabel], [true, KHOA_2, false, 'Khóa học']);
    const bad = matchOrder({ type: 'course', productId: 'khoa-ai-agent', name: KHOA_2, status: 'paid' }, src);
    assert.deepEqual([bad.official, bad.nameMismatch], [KHOA_1, true]);
  });
  test('mã sản phẩm lạ, hoặc loại đơn không khớp nơi có mã đó → không nhận là sản phẩm nào, luôn cảnh báo', () => {
    const a = matchOrder(order({ productId: 'khong-co', name: KHOA_2 }), src);
    assert.deepEqual([a.known, a.official, a.nameMismatch], [false, '', true]);
    // mã khóa học nhưng loại "service" (không có trong products/) → không được coi là đơn khóa học
    const b = matchOrder(order({ productId: 'khoa-me-bim-tiktok', name: KHOA_2 }), src);
    assert.deepEqual([b.known, b.nameMismatch], [false, true]);
    // loại "course" nhưng mã là sản phẩm dịch vụ
    const c = matchOrder({ type: 'course', productId: 'training-workshop', name: WORKSHOP, status: 'paid' }, src);
    assert.deepEqual([c.known, c.nameMismatch], [false, true]);
  });
  test('dữ liệu hỏng (thiếu trường, sai kiểu) không làm vỡ trang', () => {
    const m = matchOrder({}, src);
    assert.deepEqual([m.known, m.official, m.nameMismatch, m.productId], [false, '', true, '']);
    assert.equal(matchOrder({ type: 5, productId: null, name: undefined }, src).known, false);
  });
});

describe('N10 — paysForCourse: "đã mua khóa này" chỉ theo loại course + productId + còn hiệu lực', () => {
  test('ĐÚNG TÌNH HUỐNG NGƯỜI KIỂM: đơn workshop ghi tên khóa 2 KHÔNG được tính là đã mua khóa 2', () => {
    assert.equal(paysForCourse(order({ name: `${KHOA_2} — Học phí` }), 'khoa-me-bim-tiktok'), false);
    assert.equal(paysForCourse(order({ name: KHOA_2 }), 'khoa-me-bim-tiktok'), false);
  });
  test('đúng số tiền học phí nhưng khác mã → không tính', () => {
    assert.equal(paysForCourse({ type: 'ad_budget', productId: 'ad-budget', name: KHOA_2, status: 'paid', total: 2_999_999 }, 'khoa-me-bim-tiktok'), false);
    assert.equal(paysForCourse({ type: 'course', productId: 'khoa-ai-agent', name: KHOA_2, status: 'paid', total: 2_999_999 }, 'khoa-me-bim-tiktok'), false);
  });
  test('đúng mã nhưng sai loại đơn (service mang mã khóa học) → không tính', () => {
    assert.equal(paysForCourse({ type: 'service', productId: 'khoa-me-bim-tiktok', name: KHOA_2, status: 'paid' }, 'khoa-me-bim-tiktok'), false);
  });
  test('đơn loại course đúng mã, đã trả / đang xử lý / hoàn thành → tính; tên ghi gì cũng vậy', () => {
    for (const status of ['paid', 'processing', 'done'])
      assert.equal(paysForCourse({ type: 'course', productId: 'khoa-me-bim-tiktok', name: 'tên bất kỳ', status }, 'khoa-me-bim-tiktok'), true);
  });
  test('đơn đúng mã nhưng đã hoàn tiền / đã hủy → không tính', () => {
    for (const status of ['refunded', 'cancelled', '', 'pending'])
      assert.equal(paysForCourse({ type: 'course', productId: 'khoa-me-bim-tiktok', name: KHOA_2, status }, 'khoa-me-bim-tiktok'), false);
    assert.equal(isPaidOrder({ status: 'refunded' }), false);
    assert.equal(isPaidOrder({ status: 'paid' }), true);
  });
  test('mã khóa rỗng không khớp gì', () => {
    assert.equal(paysForCourse({ type: 'course', productId: '', name: '', status: 'paid' }, ''), false);
  });
});

describe('N10 — ordersForCourse: chia đơn của một khách khi quản trị cấp quyền học tay', () => {
  const orders = [
    { id: 'o1', ...order({ name: `${KHOA_2} — Học phí` }) }, // workshop mạo tên khóa 2
    { id: 'o2', type: 'ad_budget', productId: 'ad-budget', name: KHOA_2, status: 'paid', total: 3_000_000 },
    { id: 'o3', type: 'course', productId: 'khoa-ai-agent', name: KHOA_1, status: 'done', total: 899_000 },
    { id: 'o4', type: 'course', productId: 'khoa-me-bim-tiktok', name: KHOA_2, status: 'refunded', total: 2_999_999 },
  ];
  test('khách chỉ có đơn mạo tên → không có đơn nào của khóa 2; các đơn đã trả khác được liệt kê để người duyệt thấy', () => {
    const r = ordersForCourse(orders, 'khoa-me-bim-tiktok');
    assert.deepEqual(r.paid.map((o) => o.id), []);
    assert.deepEqual(r.others.map((o) => o.id), ['o1', 'o2', 'o3']); // đơn đã hoàn tiền (o4) không tính là đang giữ tiền
  });
  test('khóa 1: đúng một đơn theo mã', () => {
    const r = ordersForCourse(orders, 'khoa-ai-agent');
    assert.deepEqual(r.paid.map((o) => o.id), ['o3']);
    assert.deepEqual(r.others.map((o) => o.id), ['o1', 'o2']);
  });
});

describe('N10 — tên lưu vào đơn lấy từ tài liệu sản phẩm / khóa học', () => {
  test('productOrderName: theo ngôn ngữ khách, thiếu bản đó thì lấy bản còn lại, hỏng thì null', () => {
    const name = { vi: WORKSHOP, en: 'AI training for shop owners — Fee' };
    assert.equal(productOrderName(name, 'vi'), WORKSHOP);
    assert.equal(productOrderName(name, 'en'), 'AI training for shop owners — Fee');
    assert.equal(productOrderName({ vi: WORKSHOP }, 'en'), WORKSHOP);
    assert.equal(productOrderName({ vi: '', en: 'E' }, 'vi'), 'E');
    for (const bad of [undefined, null, 'chuỗi', 5, {}, { vi: 1, en: null }]) assert.equal(productOrderName(bad, 'vi'), null);
  });
  test('courseOrderName: titleEn cho trang tiếng Anh nếu có, còn lại title', () => {
    assert.equal(courseOrderName({ title: KHOA_2, titleEn: 'Moms…' }, 'en'), 'Moms…');
    assert.equal(courseOrderName({ title: KHOA_2, titleEn: 'Moms…' }, 'vi'), KHOA_2);
    assert.equal(courseOrderName({ title: KHOA_1, titleEn: '' }, 'en'), KHOA_1);
    assert.equal(courseOrderName({ title: KHOA_1 }, 'en'), KHOA_1);
    assert.equal(courseOrderName({}, 'vi'), null);
  });
  test('mọi sản phẩm bán bằng số dư: đơn ghi đúng bản vi hoặc en của bảng giá thì không bị cảnh báo lệch tên', () => {
    for (const p of catalogProducts()) {
      assert.ok(p.name.vi.length >= 1 && p.name.vi.length <= 200, p.id);
      assert.ok(p.name.en.length >= 1 && p.name.en.length <= 200, p.id);
      assert.equal(matchOrder({ type: p.type, productId: p.id, name: p.name.vi, status: 'paid' }, src).nameMismatch, false, p.id);
      assert.equal(matchOrder({ type: p.type, productId: p.id, name: p.name.en, status: 'paid' }, src).nameMismatch, false, p.id);
    }
  });
});
