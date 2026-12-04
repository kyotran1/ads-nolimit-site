// V4.9: kiểm NỘI DUNG 2 khóa học trên bản build (dist/), không cần trình duyệt hay emulator.
// Giá GHIM CỨNG đúng lời Chủ tịch (04/12/2026) — đổi giá trong pricing.ts mà không sửa tệp này thì bài thử báo KHÔNG.
// Chạy: node e2e/noi-dung-khoa-hoc/kiem-noi-dung.cjs [thư mục dist=dist]
const fs = require('fs');
const path = require('path');
const DIST = process.argv[2] || path.join(__dirname, '../../dist');

const GIA = {
  'khoa-ai-agent': { hocPhi: '899.000đ', thang: '350.000đ', hocPhiEn: '899,000 VND', thangEn: '350,000 VND' },
  'khoa-me-bim-tiktok': { hocPhi: '2.999.999đ', thang: '699.999đ', hocPhiEn: '2,999,999 VND', thangEn: '699,999 VND' },
};
const WORKSHOP = '990.000đ';
const NHAN = 'Đang mở đăng ký trước — chưa thu tiền';
const KHONG_TRU = 'Không tự trừ tiền';
const TRANG = { 'khoa-ai-agent': 'khoa-hoc/lam-chu-ai-agent/index.html', 'khoa-me-bim-tiktok': 'khoa-hoc/me-bim-xay-kenh-tiktok/index.html' };

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('ĐẠT  ', m); } else { fail++; console.log('KHÔNG', m); } };

const read = (rel) => fs.readFileSync(path.join(DIST, rel), 'utf8');
const decode = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
/** Chữ nhìn thấy: bỏ script/style, thẻ → khoảng trắng */
const text = (html) => decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
/** Mọi số tiền VNĐ dạng 1.234.567đ */
const amounts = (t) => [...new Set(t.replace(/\s+(?=đ)/g, '').match(/\d{1,3}(?:\.\d{3})+đ/g) || [])].sort();
const main = (html) => html.slice(html.indexOf('<main'), html.indexOf('</main>'));
/** Khối <article> của thẻ giá có id */
const article = (html, id) => {
  const i = html.indexOf(`id="${id}"`);
  if (i < 0) return '';
  const start = html.lastIndexOf('<article', i);
  return html.slice(start, html.indexOf('</article>', i));
};
const cấm = (t) => ['USD', '$', 'VAT', 'GTGT', 'Thanh toán', 'Mua ngay', 'Chuyển khoản', 'chuyển khoản', 'số tài khoản'].filter((w) => t.includes(w));
const linkThanhToan = (html) => /href="[^"]*(#nap-tien|#top-up|thanh-toan|checkout|pay)[^"]*"/.test(html);

// ---------- 1) 2 trang khóa học ----------
for (const [id, g] of Object.entries(GIA)) {
  const html = read(TRANG[id]);
  const m = main(html);
  const t = text(m);
  ok(JSON.stringify(amounts(t)) === JSON.stringify([g.hocPhi, g.thang].sort()), `${TRANG[id]}: chỉ có giá ${g.hocPhi} và ${g.thang} (thấy: ${amounts(t).join(', ')})`);
  ok(t.includes(`${g.thang} /tháng`) || t.includes(`${g.thang}/tháng`), `${TRANG[id]}: phí tháng ghi "${g.thang}/tháng"`);
  const kicker = /<p class="kicker"[^>]*>\s*([^<]*)</.exec(html);
  ok(kicker && kicker[1].trim() === NHAN, `${TRANG[id]}: nhãn ở đầu trang (trên tiêu đề)`);
  ok(/class="crs-status"[\s\S]{0,300}Đang mở đăng ký trước — chưa thu tiền/.test(m), `${TRANG[id]}: nhãn ở dòng trạng thái dưới đầu trang`);
  ok(text(article(html, id)).includes(NHAN), `${TRANG[id]}: nhãn trong thẻ học phí`);
  ok(t.split(KHONG_TRU).length - 1 >= 2, `${TRANG[id]}: câu "${KHONG_TRU}" (≥ 2 lần: thẻ học phí + ghi chú/FAQ)`);
  ok(t.includes('Dự kiến mở học: đầu năm 2027'), `${TRANG[id]}: "Dự kiến mở học: đầu năm 2027"`);
  const hrefs = [...m.matchAll(/<a[^>]*href="([^"]*)"[^>]*>(?:\s|<[^>]+>)*Đăng ký trước/g)].map((x) => x[1]);
  ok(hrefs.length >= 2 && hrefs.every((h) => h === `/tai-khoan/?plan=${id}#dich-vu`), `${TRANG[id]}: mọi nút "Đăng ký trước" → /tai-khoan/?plan=${id}#dich-vu (${hrefs.length} nút)`);
  ok(!cấm(t).length && !linkThanhToan(m), `${TRANG[id]}: không USD/$/VAT, không nút hay link thanh toán (${cấm(t).join(', ')})`);
  ok(!/cả hai khóa|Mua cả hai/.test(t), `${TRANG[id]}: không có câu "mua cả hai khóa"`);
}
// "triệu view" chỉ ở khóa 2, và ngay sau là câu không cam kết
{
  const html = read(TRANG['khoa-me-bim-tiktok']);
  const m = main(html);
  const t = text(m);
  const i = t.indexOf('triệu view');
  ok(t.split('triệu view').length === 2, 'khóa 2: "triệu view" xuất hiện đúng 1 lần');
  ok(i > 0 && t.slice(i, i + 160).includes('Lượt xem phụ thuộc nhiều yếu tố. Khóa học không cam kết số lượt xem, người theo dõi hay thu nhập.'),
    'khóa 2: câu "Lượt xem phụ thuộc… không cam kết…" đứng ngay sau "triệu view"');
  ok(/Học cách làm video theo công thức của các video triệu view/.test(t), 'khóa 2: "triệu view" chỉ trong câu "Học cách làm video theo công thức…"');
  const art = text(article(html, 'khoa-me-bim-tiktok'));
  ok(art.includes('Không cam kết lượt xem, người theo dõi hay thu nhập'), 'khóa 2: dòng không cam kết nằm trong thẻ học phí (cạnh giá)');
  ok(!text(main(read(TRANG['khoa-ai-agent']))).includes('triệu view'), 'khóa 1: không có "triệu view"');
}

// ---------- 2) Mục lục /khoa-hoc/ ----------
{
  const html = read('khoa-hoc/index.html');
  const m = main(html);
  const t = text(m);
  const want = [GIA['khoa-ai-agent'].hocPhi, GIA['khoa-ai-agent'].thang, GIA['khoa-me-bim-tiktok'].hocPhi, GIA['khoa-me-bim-tiktok'].thang, WORKSHOP].sort();
  ok(JSON.stringify(amounts(t)) === JSON.stringify(want), `/khoa-hoc/: đúng 5 giá ${want.join(', ')} (thấy: ${amounts(t).join(', ')})`);
  ok(t.split(NHAN).length - 1 >= 2, '/khoa-hoc/: nhãn đăng ký trước (đầu trang + danh sách)');
  ok(t.includes(KHONG_TRU), `/khoa-hoc/: câu "${KHONG_TRU}"`);
  ok(!cấm(t).length && !linkThanhToan(m), `/khoa-hoc/: không USD/$/VAT, không thanh toán (${cấm(t).join(', ')})`);
  ok(!/cả hai khóa|Mua cả hai/.test(t), '/khoa-hoc/: không có câu "mua cả hai khóa"');
}

// ---------- 3) /bang-gia/ ----------
{
  const html = read('bang-gia/index.html');
  for (const [id, g] of Object.entries(GIA)) {
    const a = article(html, id);
    const t = text(a);
    ok(JSON.stringify(amounts(t)) === JSON.stringify([g.hocPhi, g.thang].sort()), `/bang-gia/ thẻ ${id}: giá ${g.hocPhi} + ${g.thang} (thấy: ${amounts(t).join(', ')})`);
    ok(t.includes(NHAN), `/bang-gia/ thẻ ${id}: nhãn đăng ký trước`);
    ok(t.includes(KHONG_TRU), `/bang-gia/ thẻ ${id}: câu "${KHONG_TRU}"`);
    ok(new RegExp(`href="/tai-khoan/\\?plan=${id}#dich-vu"[^>]*>\\s*Đăng ký trước`).test(a), `/bang-gia/ thẻ ${id}: link "Đăng ký trước" đúng gói`);
    ok(!cấm(t).length, `/bang-gia/ thẻ ${id}: không USD/$/VAT/thanh toán`);
    ok(!/cả hai khóa/.test(t), `/bang-gia/ thẻ ${id}: không có câu "mua cả hai khóa"`);
  }
  ok(text(article(html, 'training')).includes(WORKSHOP), `/bang-gia/ workshop vẫn ${WORKSHOP}`);
  ok(!read('en/pricing/index.html').includes('khoa-'), '/en/pricing/: không có 2 khóa học (không giá USD)');
}

// ---------- 4) Thẻ ở trang tài khoản (dữ liệu ô chọn) ----------
for (const [rel, lang] of [['tai-khoan/index.html', 'vi'], ['en/account/index.html', 'en']]) {
  const cfg = JSON.parse(decode(/<script[^>]*id="dash-config"[^>]*>([\s\S]*?)<\/script>/.exec(read(rel))[1]));
  const cards = cfg.picker.flatMap((g) => g.cards);
  for (const [id, g] of Object.entries(GIA)) {
    const c = cards.find((x) => x.id === id);
    ok(Boolean(c), `${rel}: có thẻ ${id}`);
    if (!c) continue;
    const s = JSON.stringify(c);
    ok(c.preorder === true && c.mode === 'quote' && c.products.length === 0, `${rel} ${id}: preorder, chỉ gửi yêu cầu, 0 sản phẩm bán bằng số dư`);
    ok(lang === 'vi' ? c.summary.startsWith(NHAN) : c.summary.startsWith('Pre-registration open — no payment taken yet'), `${rel} ${id}: tóm tắt mở đầu bằng nhãn đăng ký trước`);
    ok(lang === 'vi' ? c.priceLine.includes(g.hocPhi) && c.priceLine.includes(`${g.thang}/tháng`) : c.priceLine.includes(g.hocPhiEn) && c.priceLine.includes(g.thangEn),
      `${rel} ${id}: giá "${c.priceLine}"`);
    ok(c.features.some((f) => f.startsWith(lang === 'vi' ? KHONG_TRU : 'No automatic charges')), `${rel} ${id}: câu không tự trừ tiền`);
    ok(!/\$|USD|VAT|cả hai khóa|both courses/.test(s), `${rel} ${id}: không USD/$/VAT, không câu mua cả hai khóa`);
  }
}

// ---------- 5) Kiến thức trợ lý AI ----------
{
  const k = JSON.parse(read('tro-ly-ai/kien-thuc.json'));
  for (const [id, g] of Object.entries(GIA)) {
    const name = id === 'khoa-ai-agent' ? 'Làm chủ AI Agent trong 14 ngày' : 'Mẹ bỉm xây kênh TikTok cùng AI';
    const i = k.vi.indexOf(`### ${name}`);
    const sec = i < 0 ? '' : k.vi.slice(i, k.vi.indexOf('\n###', i + 4) > 0 ? k.vi.indexOf('\n###', i + 4) : undefined);
    ok(sec.includes(`Học phí: ${g.hocPhi}`) && sec.includes(`${g.thang} /tháng`), `kien-thuc.json (vi) ${id}: học phí ${g.hocPhi}, phí tháng ${g.thang}`);
    ok(sec.includes(NHAN), `kien-thuc.json (vi) ${id}: nhãn đăng ký trước`);
    ok(sec.includes(KHONG_TRU), `kien-thuc.json (vi) ${id}: câu "${KHONG_TRU}"`);
    ok(!/cả hai khóa/.test(sec), `kien-thuc.json (vi) ${id}: không câu "mua cả hai khóa"`);
  }
  ok(k.vi.includes('ĐANG MỞ ĐĂNG KÝ TRƯỚC, CHƯA THU TIỀN'), 'kien-thuc.json (vi): dòng chung "ĐANG MỞ ĐĂNG KÝ TRƯỚC, CHƯA THU TIỀN"');
  const en = k.en.slice(k.en.indexOf('Two self-paced'), k.en.indexOf('Two self-paced') + 400);
  ok(en.includes('NO payment is taken') && !/\$|USD \d/.test(en), 'kien-thuc.json (en): "no payment", không giá USD cho khóa học');
  ok(!/both courses|cả hai khóa/.test(k.vi + k.en), 'kien-thuc.json: không câu mua cả hai khóa');
}

// Chữ hứa kết quả (kiểm lại độc lập 04/12, đột biến M15 "cam kết 10.000 người theo dõi" từng sống):
// trên 3 trang khóa học tiếng Việt và trang tiếng Anh, mọi chữ "cam kết / đảm bảo / bảo đảm / guarantee" phải đi sau chữ phủ định;
// không có câu hứa thu nhập / doanh thu / lượt xem / người theo dõi kèm con số.
{
  const viPages = ['khoa-hoc/index.html', TRANG['khoa-ai-agent'], TRANG['khoa-me-bim-tiktok']];
  for (const rel of viPages) {
    const t = text(main(read(rel)));
    const hua = [...t.matchAll(/cam kết|đảm bảo|bảo đảm|chắc chắn (?:có|đạt|lên|ra)/gi)]
      .filter((m) => !/(không|chưa|chẳng)\s*$/i.test(t.slice(Math.max(0, m.index - 8), m.index)));
    ok(hua.length === 0, `${rel}: không có chữ hứa kết quả không kèm phủ định (thấy ${hua.length}${hua[0] ? ': "' + t.slice(Math.max(0, hua[0].index - 20), hua[0].index + 40) + '"' : ''})`);
    const so = t.match(/(thu nhập|doanh thu|kiếm(?: được| thêm)?|lợi nhuận)\s+(?:lên |tới |đến |từ |hơn |khoảng )?\d[\d.,]*\s*(?:k\b|nghìn|ngàn|triệu|tr\b|đ\b|%)/i)
      || t.match(/(?:đạt|lên|có|tăng|thêm)\s+\d[\d.,]*\s*(?:k\b|nghìn|ngàn|triệu)?\s*(?:người theo dõi|follower|lượt xem|view)/i);
    ok(!so, `${rel}: không có câu hứa thu nhập / lượt xem / người theo dõi kèm con số${so ? ' (thấy: "' + so[0] + '")' : ''}`);
  }
  const en = text(main(read('en/courses/index.html')));
  const g = [...en.matchAll(/guarantee[sd]?|promise[sd]?/gi)].filter((m) => !/(no|not|n't|never|without|cannot|can't)\s+(?:\w+\s+){0,2}$/i.test(en.slice(Math.max(0, m.index - 30), m.index)));
  ok(g.length === 0, `en/courses: không có "guarantee / promise" không kèm phủ định (thấy ${g.length})`);
  ok(!/(earn|income of|make)\s+(?:up to\s+)?(?:\$|VND\s*)?\d/i.test(en), 'en/courses: không có câu hứa thu nhập kèm con số');
}

console.log(`\nKết quả: ${pass} đạt, ${fail} không đạt`);
process.exitCode = fail ? 1 : 0;
