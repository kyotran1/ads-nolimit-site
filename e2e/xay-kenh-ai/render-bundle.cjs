// Đóng gói src/lib/studio/render.ts (+ mp4-muxer + chữ Be Vietnam Pro nhúng base64) thành
// e2e/xay-kenh-ai/studio-test/render.js cho trang thử /studio-test/. Trang thử chỉ nằm trong thư mục bài thử,
// KHÔNG nằm trong public/ nên không lên web thật; render-harness.cjs tự phục vụ thư mục này.
// Chạy: node e2e/xay-kenh-ai/render-bundle.cjs   (bài thử render-*.cjs tự chạy trước khi build)
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '../..');
const OUT_DIR = path.join(__dirname, 'studio-test');

async function bundle() {
  const { build } = await import(path.join(ROOT, 'node_modules/vite/dist/node/index.js'));
  await build({
    configFile: false,
    root: ROOT,
    publicDir: false,
    logLevel: 'warn',
    build: {
      outDir: OUT_DIR,
      emptyOutDir: false,
      copyPublicDir: false,
      minify: true,
      sourcemap: false,
      lib: {
        entry: path.join(ROOT, 'src/lib/studio/render.ts'),
        formats: ['es'],
        fileName: () => 'render.js',
      },
      rollupOptions: {
        output: {
          banner:
            '/* TỆP SINH TỰ ĐỘNG từ src/lib/studio/render.ts bằng e2e/xay-kenh-ai/render-bundle.cjs — KHÔNG sửa tay. Chỉ dùng cho trang thử e2e/xay-kenh-ai/studio-test/ (không lên web thật). */',
        },
      },
    },
  });
  const out = path.join(OUT_DIR, 'render.js');
  const size = fs.statSync(out).size;
  console.log(`render.js: ${(size / 1024).toFixed(1)} KB`);
  return out;
}

module.exports = { bundle };
if (require.main === module) bundle().catch((e) => {
  console.error(e);
  process.exit(1);
});
