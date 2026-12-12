#!/bin/bash
# E2E "Phần mềm xây kênh lên web": chạy e2e-xay-kenh.cjs trong emulator Firestore cổng 8111 (riêng, không đụng cổng của kịch bản khác).
# Dùng: bash e2e/xay-kenh/chay.sh <cổng web> <độ rộng> <toi|sang> <thư mục ảnh> [moi|cu] [moi|cu]
#   tham số 5 = LUẬT nạp vào emulator: moi = firestore.rules của kho; cu = firestore.rules ở tag truoc-xay-kenh-web-20261212-2000
#   tham số 6 = WEB đang phục vụ ở <cổng web>: moi = bản build của nhánh này; cu = bản build của tag (chỉ chạy ca tương thích)
# Cần: bản build đã được phục vụ ở <cổng web> (bash e2e/xay-kenh/phuc-vu.sh <cổng web> <thư mục dist>).
# Không gọi mạng thật: đăng nhập giả + Firestore qua emulator (e2e/pwa/harness.cjs).
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
LUAT="${5:-moi}"
WEB="${6:-moi}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
if [ "$LUAT" = "cu" ]; then
  git -C "$REPO" show truoc-xay-kenh-web-20261212-2000:firestore.rules > "$TMP/firestore.rules"
else
  cp "$REPO/firestore.rules" "$TMP/firestore.rules"
fi
cat > "$TMP/firebase.json" <<JSON
{
  "firestore": { "rules": "firestore.rules" },
  "emulators": { "firestore": { "host": "127.0.0.1", "port": 8111 }, "ui": { "enabled": false }, "singleProjectMode": true }
}
JSON
cd "$REPO/firebase"
SHOTS_DIR="$4" WEB_PORT="$1" EMU_PORT=8111 W="$2" THEME="$3" LUAT="$LUAT" WEB="$WEB" CONTRAST="${CONTRAST:-1}" \
  npx firebase --config "$TMP/firebase.json" emulators:exec --only firestore --project demo-ads-nolimit "node $HERE/e2e-xay-kenh.cjs"
