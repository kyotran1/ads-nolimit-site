# Lên web bản V4.9 — "2 khóa học: đăng ký trước, chưa thu tiền"

Dựa trên bản nháp của người kiểm tra độc lập NV-Q3 (04/12/2026). Người đưa lên web: **Tổng giám đốc AI** (nhân viên không tự
đưa lên). Bước nào cần Chủ tịch ghi rõ.

> **V4.9 XÂY TRÊN V4.8.** Nhánh `v49-khoa-hoc` tách từ `v48-dich-vu-ai` (`681e67e`); web thật (`origin/main`) vẫn đang ở `5df627f`.
> Đưa V4.9 lên là đưa **cả V4.8** lên (trang AI chốt đơn, bảng giá 3 gói A/B/C, chính sách `#ai-chot-don`, đổi id `sec-fbl`…).
> Mọi điều kiện và bước kiểm trong `docs/len-web-v48.md` cũng phải đủ.

## 1. Bản này đổi gì (so với V4.8 `681e67e`)

- Trang mới: `/khoa-hoc/`, `/khoa-hoc/lam-chu-ai-agent/`, `/khoa-hoc/me-bim-xay-kenh-tiktok/`, `/en/courses/` (51 trang; V4.8: 47).
- `src/data/pricing.ts`: 2 gói `khoa-ai-agent` (899.000đ; công cụ miễn phí tháng đầu, tiếp 350.000đ/tháng) và `khoa-me-bim-tiktok`
  (2.999.999đ; tiếp 699.999đ/tháng), cờ `viOnly` (không giá USD, không hiện ở `/en/pricing/`) + `preorder`. Workshop giữ 990.000đ/người.
- `src/data/catalog.ts`: 2 thẻ ô chọn ở `/tai-khoan/#dich-vu` **không có `sellable`** → `catalogProducts()` không đổi →
  **không** bấm "Đồng bộ bảng giá". Gói `preorder` mà khai báo `sellable` thì build báo lỗi.
- Trang tài khoản: thẻ khóa học ghi "Đăng ký trước", gửi xong "Đã ghi nhận đăng ký trước…", đã đăng ký thì nút "Đã đăng ký trước" (khóa).
- **`firestore.rules`: chỉ thêm `'khoa-ai-agent', 'khoa-me-bim-tiktok'` vào `planIds()`.**
  SHA-256 tệp mới: `17d59fa54cbc2864177eb8ce257ddc6d1addd83cb12934617c4012ce1a1df042`.
  Bản V4.8 và bản đang chạy `5df627f` (giống nhau): `a7e8e66cb89f8fe8710cb0bd5184c114b594ef6a37fcfd8406f58062dc9c24a4`.
- Menu Giải pháp + chân trang: "Khóa học AI qua video". Trang chủ VI: thẻ đào tạo → `/khoa-hoc/`. `/bang-gia/`: nhóm "Đào tạo".
- Chính sách bảo mật: dòng `#khoa-hoc` (VI + EN) — **CHƯA qua luật sư**. Kiến thức trợ lý AI: "đang mở đăng ký trước, chưa thu tiền".

**Không đổi**: `apps-script/`, `workers/`, `.github/workflows/`, CNAME, `package*.json`, `firebase.json`, `firestore.indexes.json`.

## 2. CẢNH BÁO vận hành

- **KHÔNG tạo tài liệu `courses/khoa-ai-agent`, `courses/khoa-me-bim-tiktok` (hay bất kỳ `courses/khoa-*`) trong trang quản trị
  trước ngày mở bán.** Khóa học đã "Đăng" trong `courses/` là **khách mua được ngay bằng số dư**; nếu giá đặt 0 thì khách tự mở quyền học.
  (Kiểm tra độc lập N6 đã chạy thử: cả hai trường hợp đều qua luật.)
- Không thêm `sellable` cho 2 gói khóa học, không bấm "Đồng bộ bảng giá" vì bản này.
- Đối soát đơn theo `productId`, không theo tên đơn (`orders.name` là chữ tự do — có từ trước). **Phải sửa trước giai đoạn MỞ BÁN** (kiểm lại độc lập N10): nếu người duyệt nhìn tên đơn, khách có thể trả đơn workshop 990.000đ nhưng ghi tên khóa 2 rồi xin mở khóa.

## 3. Điều kiện trước khi lên (chưa đủ thì CHƯA lên)

| # | Điều kiện | Ai |
|---|---|---|
| 1 | Đủ điều kiện của `docs/len-web-v48.md` mục 2 (V4.8 lên cùng) | Tổng giám đốc / Chủ tịch |
| 2 | Kiểm tra độc lập vòng mới của V4.9 không còn lỗi QUAN TRỌNG | Tổng giám đốc |
| 3 | Luật sư xem (hoặc Chủ tịch chấp nhận rủi ro bằng lời): câu điều kiện TikTok Shop, nhãn AI, hàng cấm quảng cáo; dòng chính sách `#khoa-hoc`; câu "Không tự trừ tiền…" | Chủ tịch |
| 4 | Mở lại trang chính thức TikTok Shop VN (nguồn N1) **trong ngày lên web**: vẫn "đủ 18 tuổi" và "ít nhất 1000 người theo dõi"; sửa ngày "(xem ngày 04/12/2026)" trên trang khóa 2 nếu cần | Tổng giám đốc |
| 5 | Chủ tịch nhắn đúng **DUYỆT LÊN WEB V4.9** | Chủ tịch |

## 4. Kiểm trước khi lên (chạy trên đúng commit sẽ lên)

```bash
cd /home/claude/kyotran1/ads-nolimit-site && git checkout v49-khoa-hoc && git status       # phải sạch
git log -1 --format=%H                                                                      # ghi lại mã commit
PUBLIC_FB_LOGIN=on PUBLIC_MESSENGER_NOTIFY=on npm run build                                 # như deploy.yml → "51 page(s) built"
node e2e/noi-dung-khoa-hoc/kiem-noi-dung.cjs dist                                           # nội dung khóa học → 87/0 (gồm 8 phép kiểm chữ hứa kết quả)
(cd dist && python3 -m http.server 4330 --bind 127.0.0.1) &
pgrep -af cloud-firestore-emulator                                                          # phải trống (luật test ghi cứng cổng 8080)
(cd firebase && npm test)                                                                   # luật 250/250, đơn vị 264/264
cd firebase && npx firebase --config ../firebase.json emulators:exec --only firestore --project demo-ads-nolimit \
  "WEB_PORT=4330 EMU_PORT=8080 node ../e2e/dang-ky-truoc/e2e-dang-ky-truoc.cjs && WEB_PORT=4330 EMU_PORT=8080 node ../e2e/goi-cu/e2e-goi-cu.cjs"
#   → 42/0 và 30/0
```
Thêm: chặn quảng cáo `e2e/chan-quang-cao/` (4 danh sách), tương phản `e2e/sang-toi/tuong-phan.cjs 4330 dist toi|sang` → 0,
thanh đầu trang `e2e/nut-dang-nhap/` → 905/0, so điểm ảnh với `5df627f` (trang không liên quan chỉ lệch ở chân trang / menu).

**Quét bí mật** (bắt buộc, quy tắc H.12) — các lệnh dưới phải ra rỗng:
```bash
git diff 5df627f..HEAD -- . ':!docs/len-web-v48.md' ':!docs/len-web-v49.md' | grep -nE "AKIA|AIza[0-9A-Za-z_-]{30}|sk-[A-Za-z0-9]{20}|EAA[A-Za-z0-9]{20}|ghp_|-----BEGIN|xox[bp]-"
git diff --stat 681e67e..HEAD -- apps-script workers .github public/CNAME package.json package-lock.json firebase.json
git status --porcelain                                                                      # không tệp lạ (.env, ảnh, log)
```

## 5. Sao lưu (trước mọi thay đổi — quy tắc A.1)

1. Ghi mã `origin/main` (kỳ vọng `5df627f`): `git fetch origin && git rev-parse origin/main`.
2. Gói git: `git bundle create /home/claude/bao-cao/v49/sao-luu-truoc-v49-$(git rev-parse --short origin/main).bundle origin/main v49-khoa-hoc`.
3. Đẩy nhánh lên kho riêng tư (như V4.8):
   ```bash
   cd /home/claude/tam/site-day-du.git
   git fetch /home/claude/kyotran1/ads-nolimit-site +v49-khoa-hoc:v49-khoa-hoc
   git -c push.negotiate=true push https://github.com/kyotran1/ads-nolimit-website v49-khoa-hoc
   ```
4. **Luật Firestore đang chạy**: Firebase Console → `ads-nolimit-web` → Firestore → Rules → sao chép toàn bộ nội dung đang xuất bản
   vào `/home/claude/bao-cao/v49/luat-dang-chay-truoc-v49.rules`; so SHA-256 với `a7e8e66c…c24a4`. **Khác** → DỪNG (luật trên web đã lệch kho).

## 6. Thứ tự BẮT BUỘC: LUẬT TRƯỚC, WEB SAU

Web V4.9 gửi `requests/` với `planId` mới; luật cũ từ chối → khách bấm "Đăng ký trước" sẽ thấy lỗi quyền.
Luật mới chạy đúng với web đang chạy (chỉ thêm 2 id được phép), nên xuất bản luật trước không ảnh hưởng gì.

**6.1 — Xuất bản luật** (Tổng giám đốc; không cần mật khẩu nếu Console đã đăng nhập)
1. Firebase Console → `ads-nolimit-web` → Firestore Database → Rules.
2. Dán nội dung `firestore.rules` của commit sẽ lên (qua tệp tạm dưới `/home/claude/…`, quy tắc F.10).
3. So SHA-256 nội dung trong trình soạn với `17d59fa5…1df042` (hoặc mã băm của commit sẽ lên). Khác → không xuất bản.
4. (Nếu có) Rules Playground: `create` `requests/test`, `auth.uid = X`, dữ liệu `{uid: X, planId: 'khoa-ai-agent', note: '', lang: 'vi',
   status: 'new', createdAt: request.time}` → Allow; `planId: 'khoa-ai-agen'` → Deny.
5. Publish. Ghi giờ xuất bản vào nhật ký điều hành.

**6.2 — Đưa web lên**
```bash
cd /home/claude/kyotran1/ads-nolimit-site
git fetch origin
git checkout main && git merge --ff-only origin/main      # main = 5df627f
git merge --ff-only v49-khoa-hoc                           # gồm cả V4.8
# chạy lại mục 4 (build + kiem-noi-dung + npm test + 2 e2e) trên main
git push origin main                                       # KHÔNG --force; deploy.yml tự build và đưa lên GitHub Pages
```
Theo dõi GitHub Actions `deploy.yml` tới khi xanh.

## 7. Kiểm sau khi lên (thẻ trình duyệt mới; KHÔNG tạo tài khoản khách thật — quy tắc A.5)

1. `/khoa-hoc/`, 2 trang khóa, `/bang-gia/` (nhóm Đào tạo), trang chủ: giá đúng từng số 899.000đ · 350.000đ/tháng · 2.999.999đ ·
   699.999đ/tháng · workshop 990.000đ; nhãn "Đang mở đăng ký trước — chưa thu tiền" cạnh mọi giá khóa học; không có nút thanh toán;
   không có câu "mua cả hai khóa".
2. `/en/courses/`, `/en/pricing/` (không có 2 khóa, không USD cho khóa học).
3. `/sitemap.xml` có 4 địa chỉ mới; `/khoa-hoc/` ↔ `/en/courses/` có hreflang.
4. `/chinh-sach-bao-mat/#khoa-hoc` và `/en/privacy/#khoa-hoc`.
5. Luồng thật bằng **tài khoản của chủ**: bấm "Đăng ký trước" ở trang khóa → đăng nhập → thẻ khóa học được chọn sẵn, nút "Đăng ký trước"
   → gửi → thấy "Đã ghi nhận đăng ký trước. ADS-Nolimit sẽ báo ngày mở học cho bạn.", nút thành "Đã đăng ký trước";
   `/quan-tri/` thấy yêu cầu mới đúng tên khóa → đổi trạng thái "Đã hủy" để dọn.
   Lỗi "không có quyền" ở bước gửi = luật chưa xuất bản đúng → xem lại 6.1 (không lùi web vội).
6. Kiểm toàn bộ mục "Kiểm trên web thật" của `docs/len-web-v48.md` (V4.8 lên cùng).
7. Service worker: tải lại 1 lần là thấy bản mới. Trợ lý AI lấy `kien-thuc.json` mới sau tối đa 6 giờ (quy tắc G.3); sau đó hỏi
   thử "khóa học mẹ bỉm giá bao nhiêu, đã thu tiền chưa".

## 8. Lùi lại (chỉ khi Chủ tịch đồng ý; không đẩy ép)

**Thứ tự lùi: WEB TRƯỚC, LUẬT SAU (hoặc giữ luật).** Lùi luật trước khi lùi web → nút "Đăng ký trước" trên web V4.9 bị từ chối.

**8.1 Lùi web**
```bash
cd /home/claude/kyotran1/ads-nolimit-site
git fetch origin && git checkout main && git merge --ff-only origin/main
git revert --no-edit 681e67e..HEAD       # chỉ bỏ V4.9, giữ V4.8   → kiểm: git diff 681e67e --stat phải rỗng
# hoặc: git revert --no-edit 5df627f..HEAD   # bỏ cả V4.8 + V4.9 → kiểm: git diff 5df627f --stat phải rỗng
git push origin main                     # KHÔNG --force
```
**8.2 Lùi luật (không bắt buộc)**: luật V4.9 chỉ rộng hơn ở 2 id `planIds()`, chạy đúng với web cũ → có thể giữ.
Nếu vẫn lùi: Firebase Console → Rules → dán `/home/claude/bao-cao/v49/luat-dang-chay-truoc-v49.rules` (mục 5.4), so SHA-256
`a7e8e66c…c24a4`, Publish (Console cũng có lịch sử các bản đã xuất bản).
**Dữ liệu**: `requests/` khách đã gửi với 2 id mới vẫn nằm trong Firestore; quản trị vẫn đọc và đổi trạng thái được. Không xóa dữ liệu khách khi lùi.
Sau khi lùi web, các yêu cầu có `planId` `khoa-ai-agent` / `khoa-me-bim-tiktok` sẽ hiện **mã thô** thay cho tên khóa ở trang tài khoản và trang quản trị (bản web cũ không có tên 2 gói này) — đọc theo mã, không sửa dữ liệu.

## 9. Chưa kiểm được / phải thử sau khi lên

- Cốc Cốc thật, iPhone Safari / Android thật (mới thử Chromium 1440 / 390 / 320).
- Rich Results / Search Console cho FAQPage của 2 trang khóa học.
- Trạm trợ lý AI thật trả lời với kiến thức mới.
- Văn bản Luật Quảng cáo 75/2025 trên trang chính thức (vbpl.vn trả 403 khi kiểm).
- Luồng đăng ký trước với tài khoản MỚI trên web thật (chỉ thử bằng tài khoản giả trên emulator).
