// V4.10 (R1 của kiểm tra độc lập V4.9): nút chính "Đăng ký trước" ở ĐẦU 2 trang khóa học phải thấy trọn ngay ở
// màn hình đầu (chưa cuộn) và không bị phần tử cố định nào che: thanh liên hệ ở đáy (.contact-bar), bong bóng trợ lý AI
// (.trl), thanh đầu trang. Lỗi cũ: ở 320×568 nút nằm hẳn dưới thanh liên hệ; ở 320×700 bong bóng trợ lý đè góc phải nút.
//
// Chỉ cần bản build đang được phục vụ (không cần emulator, không đăng nhập):
//   (cd dist && python3 -m http.server 4330 --bind 127.0.0.1) &
//   WEB_PORT=4330 node e2e/khoa-hoc-nut-dau-trang/kiem-nut-dau-trang.cjs
// Tùy chọn: SHOTS_DIR=<thư mục ảnh> SHOT_TAG=truoc|sau → chụp đúng khung màn hình ở 320 / 390 / 1440, tối + sáng.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = 'http://127.0.0.1:' + (process.env.WEB_PORT || '4330');
const SHOTS = process.env.SHOTS_DIR || '';
const TAG = process.env.SHOT_TAG || 'sau';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const PAGES = [
  { path: '/khoa-hoc/lam-chu-ai-agent/', slug: 'khoa-ai-agent', plan: 'khoa-ai-agent' },
  { path: '/khoa-hoc/me-bim-xay-kenh-tiktok/', slug: 'khoa-me-bim', plan: 'khoa-me-bim-tiktok' },
];
// Điện thoại nhỏ nhất còn dùng (320×568) tới máy bàn. 3 cỡ có chụp ảnh: 320, 390, 1440 (đề bài R1).
// 320×460 và 320×504: phần nhìn thấy THẬT của máy 320×568 khi Safari còn hiện thanh địa chỉ + thanh công cụ / chỉ thanh địa chỉ.
const VIEWPORTS = [
  [320, 460, false],
  [320, 504, false],
  [320, 568, true],
  [320, 700, false],
  [360, 640, false],
  [375, 667, false],
  [390, 844, true],
  [412, 915, false],
  [768, 1024, false],
  [1440, 900, true],
];
const THEMES = ['toi', 'sang'];

let pass = 0;
let fail = 0;
const ok = (c, m) => {
  if (c) pass++;
  else fail++;
  console.log(c ? 'ĐẠT  ' : 'KHÔNG', m);
};

/** Đo nút chính ở đầu trang và mọi phần tử cố định / dính đang đè lên nó. */
const measure = () => {
  const r = (b) => ({ l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) });
  const btn = [...document.querySelectorAll('main .page-hero a.btn-primary')].find((a) => a.textContent.trim().startsWith('Đăng ký trước'));
  if (!btn) return { found: false };
  const bb = btn.getBoundingClientRect();
  const cover = [];
  for (const e of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(e);
    if ((cs.position !== 'fixed' && cs.position !== 'sticky') || cs.display === 'none' || cs.visibility === 'hidden' || e.contains(btn)) continue;
    const f = e.getBoundingClientRect();
    if (!f.width || !f.height) continue;
    if (f.left < bb.right && f.right > bb.left && f.top < bb.bottom && f.bottom > bb.top) cover.push(`${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} ${JSON.stringify(r(f))}`);
  }
  // Phần tử trên cùng tại 9 điểm của nút phải là chính nút (hoặc con của nó). Nút bo góc → lùi vào bằng bán kính bo
  // để điểm đo luôn nằm TRONG hình nút (điểm sát góc vuông của khung nằm ngoài phần bo, bấm vào đó không trúng nút).
  const rad = Math.min(parseFloat(getComputedStyle(btn).borderTopLeftRadius) || 0, bb.height / 2, bb.width / 2);
  const xs = [bb.left + rad + 1, (bb.left + bb.right) / 2, bb.right - rad - 1];
  const ys = [bb.top + 3, (bb.top + bb.bottom) / 2, bb.bottom - 3];
  const pts = ys.flatMap((y) => xs.map((x) => [x, y]));
  const hit = pts.map(([x, y]) => {
    const el = document.elementFromPoint(x, y);
    return Boolean(el && (el === btn || btn.contains(el)));
  });
  const bar = document.querySelector('.contact-bar');
  const barShown = bar && getComputedStyle(bar).display !== 'none';
  return {
    found: true,
    href: btn.getAttribute('href'),
    rect: r(bb),
    height: Math.round(bb.height),
    inView: bb.top >= 0 && bb.left >= 0 && bb.right <= innerWidth && bb.bottom <= innerHeight,
    cover,
    hit,
    barTop: barShown ? Math.round(bar.getBoundingClientRect().top) : null,
    scrollY: Math.round(scrollY),
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    theme: document.documentElement.getAttribute('data-theme') || 'dark',
  };
};

(async () => {
  const browser = await chromium.launch();
  for (const theme of THEMES) {
    for (const [w, h, shot] of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block' });
      if (theme === 'sang')
        await ctx.addInitScript(() => {
          try {
            localStorage.setItem('adsnl-theme', 'light');
          } catch (e) {}
        });
      // Không cho yêu cầu nào ra ngoài máy
      await ctx.route('**/*', (route) => (route.request().url().startsWith(BASE) ? route.continue() : route.abort()));
      for (const p of PAGES) {
        const page = await ctx.newPage();
        const errs = [];
        page.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
        await page.goto(BASE + p.path, { waitUntil: 'load' });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(700); // bong bóng trợ lý AI gắn vào trang sau khi tải
        const m = await page.evaluate(measure);
        const tag = `${p.slug} ${w}×${h} ${theme}`;
        if (!m.found) {
          ok(false, `${tag}: không tìm thấy nút "Đăng ký trước" ở đầu trang`);
          await page.close();
          continue;
        }
        ok(m.theme === (theme === 'sang' ? 'light' : 'dark'), `${tag}: đúng giao diện ${theme}`);
        ok(m.scrollY === 0 && m.inView, `${tag}: nút chính nằm trọn trong màn hình đầu, chưa cuộn (nút ${JSON.stringify(m.rect)}, màn hình cao ${h})`);
        ok(m.cover.length === 0, `${tag}: không phần tử cố định nào đè lên nút${m.cover.length ? ' — bị đè bởi ' + m.cover.join(' ; ') : ''}${m.barTop === null ? '' : ` (thanh liên hệ bắt đầu ở y=${m.barTop})`}`);
        ok(m.hit.every(Boolean), `${tag}: bấm vào 9 điểm trên nút (3 hàng × trái, giữa, phải) đều trúng nút (${m.hit.map((x) => (x ? 1 : 0)).join('')})`);
        ok(m.height >= 44, `${tag}: nút cao ${m.height}px (≥ 44)`);
        ok(m.href === `/tai-khoan/?plan=${p.plan}#dich-vu`, `${tag}: nút trỏ ${m.href}`);
        ok(m.overflowX <= 0, `${tag}: không cuộn ngang`);
        // Tới nút bằng bàn phím (focus): nút vẫn không bị thanh liên hệ che (scroll-padding-bottom)
        await page.evaluate(() => {
          window.scrollTo(0, document.body.scrollHeight);
          [...document.querySelectorAll('main .page-hero a.btn-primary')].find((a) => a.textContent.trim().startsWith('Đăng ký trước')).focus();
        });
        await page.waitForTimeout(150);
        const f = await page.evaluate(measure);
        ok(f.inView && f.cover.length === 0, `${tag}: focus bằng bàn phím → nút hiện trọn, không bị đè${f.cover.length ? ' — ' + f.cover.join(' ; ') : ''}`);
        ok(!errs.length, `${tag}: không lỗi JS ${errs.join(' | ')}`);
        if (SHOTS && shot) {
          await page.evaluate(() => {
            document.activeElement && document.activeElement.blur();
            window.scrollTo(0, 0);
          });
          await page.waitForTimeout(150);
          await page.screenshot({ path: path.join(SHOTS, `r1-${TAG}-${p.slug}-${w}x${h}-${theme}.png`) });
        }
        await page.close();
      }
      await ctx.close();
    }
  }
  await browser.close();
  console.log(`\nKết quả: ${pass} đạt, ${fail} không đạt`);
  process.exitCode = fail ? 1 : 0;
})();
