// Bài thử phụ đề tiếng Anh của bộ dựng (src/lib/studio/subtitles.ts) — chạy thẳng tệp .ts bằng Node 22 (tự bỏ kiểu):
//   node --test e2e/xay-kenh-ai/phu-de-en.test.mjs
// Đo chữ giả: mỗi ký tự rộng 0,62 cỡ chữ (gần Be Vietnam Pro 800 với chữ Latin) — như subtitleCanvas: khung 1080,
// rộng tối đa 86 %, cỡ 64 → 44.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { splitPhrases, fitLines, buildCues, normalizeText } from '../../src/lib/studio/subtitles.ts';

const measureAt = (sz) => (s) => Array.from(s).length * sz * 0.62;
const MAXW = 1080 * 0.86;
const fit = (p) => fitLines(p, measureAt, MAXW, 64, 44);
const join = (parts) => normalizeText(parts.join(' '));

describe('phụ đề tiếng Anh', () => {
  test('viết tắt (Mr., Dr., U.S., e.g., a.m.) không bị coi là hết câu', () => {
    const p = splitPhrases('Mr. Smith met Dr. Lee in the U.S. at 9 a.m. today. It went well.', 7);
    assert.ok(!p.includes('Mr.') && !p.some((x) => /^(Mr|Dr)\.$/.test(x)), JSON.stringify(p));
    assert.ok(p.every((x) => !/(^| )(Mr|Dr)\.$/.test(x)), 'cụm kết thúc bằng Mr./Dr.: ' + JSON.stringify(p));
    assert.equal(join(p), 'Mr. Smith met Dr. Lee in the U.S. at 9 a.m. today. It went well.');
    assert.ok(p.at(-1) === 'It went well.', 'câu sau vẫn tách riêng: ' + JSON.stringify(p));
    const q = splitPhrases('Use about 3.5 cups, e.g. for a family of four.', 7);
    assert.ok(!q.some((x) => x.endsWith('e.g.')), JSON.stringify(q));
  });
  test('từ dài: cụm không quá 2 dòng ở cỡ nhỏ nhất, KHÔNG bị cắt mất chữ (…)', () => {
    const t = 'Unbelievably straightforward recommendations for internationalization-focused entrepreneurs everywhere! Professional photographers recommend extraordinarily comfortable, lightweight equipment.';
    const p = splitPhrases(t, 7);
    assert.equal(join(p), normalizeText(t), 'giữ đủ chữ');
    for (const x of p) {
      const r = fit(x);
      assert.ok(r.lines.length <= 2, x);
      assert.ok(!r.lines.join(' ').endsWith('…'), 'bị cắt: ' + x + ' → ' + JSON.stringify(r));
      assert.equal(r.lines.join(' '), x, 'mất chữ khi xuống dòng: ' + x);
    }
  });
  test('câu thường: cụm ≤ 7 từ, xuống dòng cân đối, mọi dòng vừa khung', () => {
    const t = "Is your coffee always bitter? Here's a simple trick: use water at about ninety degrees, then stir gently for thirty seconds. Follow for more tips!";
    const p = splitPhrases(t, 7);
    assert.equal(join(p), normalizeText(t));
    for (const x of p) {
      assert.ok(x.split(' ').length <= 7, x);
      const r = fit(x);
      assert.ok(r.lines.length >= 1 && r.lines.length <= 2, x);
      for (const ln of r.lines) assert.ok(measureAt(r.size)(ln) <= MAXW, ln);
      assert.equal(r.lines.join(' '), x);
    }
    assert.ok(p.includes('Follow for more tips!'), JSON.stringify(p));
  });
  test('dấu nháy cong / gạch nối / số thập phân giữ nguyên trong cụm', () => {
    const p = splitPhrases('It’s a well-known fact: 2.5 liters isn’t enough.', 7);
    assert.equal(join(p), 'It’s a well-known fact: 2.5 liters isn’t enough.');
    assert.ok(!p.includes('2.'), JSON.stringify(p));
  });
  test('thời gian cụm liền nhau, phủ kín cảnh', () => {
    const cues = buildCues('Mr. Smith said the U.S. market grew fast. Prices rose.', 2, 8, 7);
    assert.equal(cues[0].start, 2);
    assert.equal(cues.at(-1).end, 8);
    for (let i = 1; i < cues.length; i++) assert.equal(cues[i].start, cues[i - 1].end);
  });
});

describe('phụ đề tiếng Việt không đổi', () => {
  // kết quả của bản đang chạy trên web (50e5aa3) — ghi lại trước khi sửa
  const CASES = [
    ['Bạn pha cà phê mãi mà vẫn đắng? Mẹo một: dùng nước khoảng chín mươi độ để cà phê dậy mùi, rồi khuấy nhẹ trong ba mươi giây cho đều.',
      ['Bạn pha cà phê', 'mãi mà vẫn đắng?', 'Mẹo một:', 'dùng nước khoảng chín mươi độ', 'để cà phê dậy mùi,', 'rồi khuấy nhẹ trong ba', 'mươi giây cho đều.']],
    ['Rau mua về hai ngày đã héo? Mẹo một: bọc rau bằng khăn giấy khô trước khi cất tủ lạnh.',
      ['Rau mua về hai ngày đã héo?', 'Mẹo một:', 'bọc rau bằng khăn giấy khô', 'trước khi cất tủ lạnh.']],
    ['Theo dõi kênh để xem thêm mẹo bếp mỗi ngày nhé các bạn ơi, chúc cả nhà một ngày thật vui vẻ và nhiều năng lượng!',
      ['Theo dõi kênh để xem thêm mẹo', 'bếp mỗi ngày nhé các bạn ơi,', 'chúc cả nhà một ngày thật', 'vui vẻ và nhiều năng lượng!']],
  ];
  for (const [t, want] of CASES) test(t.slice(0, 40), () => assert.deepEqual(splitPhrases(t, 7), want));
});

describe('tiếng Việt: "co." và "v.v." cuối câu vẫn là hết câu (kiểm độc lập 14/12)', () => {
  test('"co." kết thúc câu', () => {
    const p = splitPhrases('Khi trời lạnh, cơ bắp sẽ co. Hãy khởi động kỹ trước khi tập.', 7);
    assert.ok(p.some((x) => x.endsWith('sẽ co.')), JSON.stringify(p));
    assert.ok(p.some((x) => x.startsWith('Hãy')), JSON.stringify(p));
  });
  test('"v.v." kết thúc câu', () => {
    const p = splitPhrases('Rau, thịt, cá v.v. Tất cả đều cần bảo quản lạnh.', 7);
    assert.ok(p.some((x) => x.endsWith('v.v.')), JSON.stringify(p));
    assert.ok(!p.some((x) => /v\.v\. Tất/.test(x)), JSON.stringify(p));
  });
});
