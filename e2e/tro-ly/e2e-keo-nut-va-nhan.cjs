// Kiểm nhãn "Mới" 1 dòng (320–1440px, sáng/tối, VI/EN) + kéo nút trợ lý AI (chuột và chạm). Chạy: build, phục vụ dist ở cổng 4495, rồi node e2e/tro-ly/e2e-keo-nut-va-nhan.cjs (OUT trong tệp: thư mục ảnh).
const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/s/738051649424/scratchpad/ui-keo';
(async () => {
  const b = await chromium.launch();
  let ok = 0, fail = 0;
  const chk = (c, m) => { if (c) { ok++; console.log('DAT', m); } else { fail++; console.log('KHONG', m); } };
  for (const [w, h, path] of [[320, 640, '/'], [375, 760, '/'], [390, 844, '/'], [430, 900, '/'], [1440, 900, '/'], [390, 844, '/en/']]) {
    for (const theme of ['light', 'dark']) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme, hasTouch: w < 600, isMobile: w < 600 });
      const p = await ctx.newPage();
      const errs = [];
      p.on('pageerror', (e) => errs.push(String(e)));
      await p.goto('http://127.0.0.1:4495' + path, { waitUntil: 'networkidle' });
      const r = await p.evaluate(() => {
        const t = document.querySelector('.news-text');
        const vis = [...t.querySelectorAll('span')].find((s) => getComputedStyle(s).display !== 'none');
        const lh = parseFloat(getComputedStyle(t).lineHeight) || 19;
        return { h: t.getBoundingClientRect().height, lh, txt: vis && vis.textContent, cut: t.scrollWidth > t.clientWidth + 1, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth };
      });
      chk(r.h <= r.lh * 1.4, `${path} ${w} ${theme}: nhan 1 dong (cao ${r.h.toFixed(1)}, "${r.txt}")`);
      chk(!r.cut, `${path} ${w} ${theme}: khong bi cat "…"`);
      chk(r.sw <= r.cw, `${path} ${w} ${theme}: khong tran ngang`);
      if (theme === 'light' && (w === 390 || w === 1440) && path === '/') await p.screenshot({ path: `${OUT}/nhan-${w}.png`, clip: { x: 0, y: 0, width: w, height: Math.min(h, 700) } });
      chk(errs.length === 0, `${path} ${w} ${theme}: khong loi JS ${errs.join('|')}`);
      await ctx.close();
    }
  }
  // Kéo nút trợ lý
  for (const [w, h, touch] of [[1440, 900, false], [390, 844, true]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
    const p = await ctx.newPage();
    await p.goto('http://127.0.0.1:4495/', { waitUntil: 'networkidle' });
    const fab = p.locator('.trl-fab');
    const b0 = await fab.boundingBox();
    const drag = async (x0, y0, pts) => {
      if (!touch) { await p.mouse.move(x0, y0); await p.mouse.down(); for (const [x, y] of pts) await p.mouse.move(x, y); await p.mouse.up(); return; }
      const cdp = await ctx.newCDPSession(p);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
      for (const [x, y] of pts) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }); await p.waitForTimeout(16); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await p.waitForTimeout(100);
    };
    const pts = []; for (let i = 1; i <= 10; i++) pts.push([b0.x + 28 - i * (w * 0.06), b0.y + 28 - i * (h * 0.05)]);
    const sy0 = await p.evaluate(() => scrollY);
    await drag(b0.x + 28, b0.y + 28, pts);
    chk((await p.evaluate(() => scrollY)) === sy0, `${w}: keo nut khong lam trang cuon`);
    const b1 = await fab.boundingBox();
    chk(b1.x < b0.x - w * 0.4 && b1.y < b0.y - h * 0.3, `${w}: keo duoc nut (tu ${b0.x | 0},${b0.y | 0} toi ${b1.x | 0},${b1.y | 0})`);
    const open1 = await p.evaluate(() => !!document.querySelector('.trl.is-open'));
    chk(!open1, `${w}: tha ra sau khi keo KHONG mo chat`);
    const saved = await p.evaluate(() => localStorage.getItem('trl-pos-v1'));
    chk(!!saved, `${w}: nho vi tri ${saved}`);
    await p.screenshot({ path: `${OUT}/keo-${w}.png` });
    // bấm thường: mở chat
    if (touch) await fab.tap(); else await fab.click();
    await p.waitForTimeout(800);
    const st = await p.evaluate(() => { const pn = document.querySelector('.trl-panel'); const r = pn && pn.getBoundingClientRect(); return { open: !!document.querySelector('.trl.is-open'), r: r && { l: r.left, t: r.top, rt: r.right, b: r.bottom }, vw: innerWidth, vh: innerHeight }; });
    chk(st.open, `${w}: bam (khong keo) mo chat`);
    chk(st.r && st.r.l >= 0 && st.r.t >= 0 && st.r.rt <= st.vw + 0.5 && st.r.b <= st.vh + 0.5, `${w}: khung chat nam trong man hinh ${JSON.stringify(st.r)}`);
    await p.screenshot({ path: `${OUT}/mo-${w}.png` });
    // Mobile: lúc mở, nút về góc dưới phải; đóng thì về chỗ cũ
    const fb = await fab.boundingBox();
    if (touch) chk(fb.x > w - 90 && fb.y > h - 220, `${w}: luc mo, nut ve goc duoi phai (${fb.x | 0},${fb.y | 0})`);
    if (touch) await fab.tap(); else await fab.click();
    await p.waitForTimeout(400);
    const fb2 = await fab.boundingBox();
    chk(Math.abs(fb2.x - b1.x) < 2 && Math.abs(fb2.y - b1.y) < 2, `${w}: dong chat, nut ve cho da keo`);
    // tải lại: giữ vị trí
    await p.reload({ waitUntil: 'networkidle' });
    const b2 = await fab.boundingBox();
    chk(Math.abs(b2.x - b1.x) < 3 && Math.abs(b2.y - b1.y) < 3, `${w}: tai lai trang van giu vi tri`);
    // kéo ra ngoài mép: bị giữ trong màn hình
    const pts2 = []; for (let i = 1; i <= 8; i++) pts2.push([Math.max(1, b2.x + 28 - i * 200), Math.max(1, b2.y + 28 - i * 200)]);
    await drag(b2.x + 28, b2.y + 28, pts2);
    const b3 = await fab.boundingBox();
    chk(b3.x >= 0 && b3.y >= 0, `${w}: keo qua mep van nam trong man hinh (${b3.x | 0},${b3.y | 0})`);
    await ctx.close();
  }
  await b.close();
  console.log(`KET QUA ${ok}/${ok + fail}`);
})();
