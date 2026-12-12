// Phần mềm xây kênh — Chính sách bảo mật (Q1 kiểm tra độc lập): VI + EN nói đủ dữ liệu phần mềm gửi về, điều KHÔNG gửi,
// ai xem được, lưu bao lâu, cách yêu cầu xóa. Đọc thẳng src/views/PrivacyPage.astro (không cần build).
// Chạy: cd firebase && npm run test:unit
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../../src/views/PrivacyPage.astro', import.meta.url), 'utf8');
const section = (id) => {
  const i = src.indexOf(`<h3 id="${id}">`);
  assert.ok(i >= 0, `thiếu mục #${id}`);
  return src.slice(i, src.indexOf('</ul>', i)).replace(/\s+/g, ' ');
};

describe('Chính sách bảo mật — Phần mềm xây kênh', () => {
  test('VI (#xay-kenh): đủ dữ liệu gửi về, điều không gửi, ai xem, lưu bao lâu, cách xóa', () => {
    const s = section('xay-kenh');
    for (const w of ['tên kênh và nền tảng', 'tiêu đề hoặc dòng đầu của từng bài', 'loại bài', 'số hình', 'giờ đăng', 'trạng thái', 'đường dẫn bài đã đăng', 'ghi chú lỗi', 'tên máy tính', 'phiên bản phần mềm', 'giờ báo về'])
      assert.ok(s.includes(w), w);
    assert.match(s, /không gửi<\/strong> hình ảnh, không gửi toàn văn bài và không gửi khóa đăng bài/);
    assert.match(s, /chỉ bạn và quản trị viên ADS-Nolimit xem được/);
    assert.match(s, /lưu tới khi bạn yêu cầu xóa, kể cả sau khi key bị thu hồi/);
    assert.match(s, /deletionPage/);
    assert.match(s, /contact\.email/);
  });
  test('EN (#channel-builder): cùng nội dung', () => {
    const s = section('channel-builder');
    for (const w of ['channel names and platforms', 'title or first line of each post', 'post type', 'number of images', 'scheduled time', 'status', 'links to published posts', 'error notes', 'computer name', 'software version', 'last reported'])
      assert.ok(s.includes(w), w);
    assert.match(s, /does not send<\/strong> images, the full text of posts or the Page’s posting key/);
    assert.match(s, /only you and ADS-Nolimit administrators can see it/);
    assert.match(s, /kept until you ask us to delete it, including after the key is revoked/);
    assert.match(s, /deletionPage/);
  });
  test('ngày cập nhật đã đổi khỏi 04/12/2026 (chính sách tự hứa ghi ngày cập nhật khi thay đổi)', () => {
    assert.doesNotMatch(src, /const updated = \{ vi: '04\/12\/2026'/);
  });
});
