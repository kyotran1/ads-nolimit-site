// E2E "Xây kênh AI" khi CHƯA cấu hình trạm (build KHÔNG có PUBLIC_XKAI_ENDPOINT): khách có key thấy thẻ "Đang chuẩn bị",
// không có lời gọi nào ra ngoài ngoài đăng nhập giả + emulator. Chạy trong emulators:exec như ui-studio.cjs.
const path = require('path');
const H = path.join(__dirname, '../pwa/');
const { SHOTS, setupContext, chromium, emu, signIn, watchConsole, step, eq, has, assert, results, FakeAuth } = require(H + 'harness.cjs');
const { seedGlobal } = require(H + 'seed.cjs');

(async () => {
  await emu.clear();
  await seedGlobal();
  const logs = [];
  const browser = await chromium.launch();
  const fake = new FakeAuth();
  const now = new Date();
  for (const w of [390, 1440]) {
    const ctx = await setupContext(browser, { fake, viewport: { width: w, height: w < 600 ? 844 : 900 } });
    const email = `chuan-bi-${w}@example.com`;
    const u = fake.addUser({ email, password: 'pass-12345', displayName: 'Khách Thử', emailVerified: true });
    await emu.set(`users/${u.uid}`, { displayName: 'Khách Thử', email, createdAt: now, updatedAt: now });
    await emu.set(`keys/AINO-PREP-${w}-0001`, { uid: u.uid, email, key: `AINO-PREP-${w}-0001`, product: 'xay-kenh', plan: 'Xây kênh', maxMachines: 1, machines: [], status: 'active', createdAt: now, updatedAt: now, issuedBy: 'owner-test' });
    const page = await ctx.newPage();
    watchConsole(page, logs);
    await signIn(page, email, 'pass-12345', '/tai-khoan/');
    await page.waitForSelector('#acc-app:not([hidden])');
    await page.evaluate(() => (location.hash = 'xay-kenh-ai'));
    await step(`${w}px: endpoint rỗng → thẻ "Đang chuẩn bị", không gọi trạm, không tràn ngang`, async () => {
      await page.waitForSelector('.xk-prep[data-state="preparing"]', { timeout: 10000 });
      has(await page.locator('.xk-prep').innerText(), 'Đang chuẩn bị', 'tiêu đề');
      eq(await page.locator('#xk-stage').count(), 0, 'không có 5 bước');
      const outside = ctx.external.filter((x) => !/identitytoolkit|securetoken|firestore/.test(x.url));
      assert(outside.every((x) => x.action !== 'BLOCKED' || !/\.example|script\.google/.test(x.url)), 'gọi ra ngoài: ' + JSON.stringify(outside));
      eq(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'tràn');
    });
    await page.screenshot({ path: path.join(SHOTS, `chuan-bi-${w}.png`), fullPage: w > 600 });
    await ctx.close();
  }
  await step('không lỗi JS', async () => eq(logs.filter((l) => /pageerror|\[error\]/.test(l)).length, 0, logs.join(' | ')));
  await browser.close();
  const bad = results.filter((r) => !r.ok);
  console.log(`KET QUA (chuan bi): ${results.length - bad.length}/${results.length} DAT`);
  process.exit(bad.length ? 1 : 0);
})();
