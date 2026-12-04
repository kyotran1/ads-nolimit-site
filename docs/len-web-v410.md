# Lên web bản V4.10 — "3 điểm tồn đọng của kiểm tra độc lập V4.9: N10, N5, R1"

Chép từ `docs/len-web-v49.md` rồi sửa phần khác (04/12/2026, NV-G2). Người đưa lên web: **Tổng giám đốc AI** (nhân viên không tự
đưa lên). Bước nào cần Chủ tịch ghi rõ.

> **V4.10 XÂY TRÊN V4.9.** Nhánh `v410-ton-dong` tách từ `v49-khoa-hoc` (`cab4947`). Đưa V4.10 lên là đưa **cả V4.9** (và V4.8 nếu
> web thật vẫn ở `5df627f`). Mọi điều kiện và bước kiểm trong `docs/len-web-v49.md` và `docs/len-web-v48.md` cũng phải đủ.

> **THỨ TỰ CỦA BẢN NÀY NGƯỢC VỚI V4.9: WEB TRƯỚC, LUẬT V4.10 SAU.** Lý do và bằng chứng ở mục 6. Làm "luật trước, web sau" như V4.9
> thì nút "Đăng ký trước" / "Gửi yêu cầu" của web đang chạy bị luật mới từ chối cho tới khi web mới lên.

## 1. Bản này đổi gì (so với V4.9 `cab4947`)

**N10 — đối soát đơn theo mã sản phẩm** (bắt buộc xong trước giai đoạn MỞ BÁN khóa học)
- `firestore.rules`: tên đơn (`orders.name`) không còn là chữ tự do — phải đúng tên vi hoặc en của `products/{productId}`, đơn khóa học
  phải đúng `title` / `titleEn` của `courses/{productId}` (`productNameOk`, `courseNameOk`).
- `src/lib/ledger/ops.ts`: khi mua, tên đơn lấy từ Firestore ngay trong transaction (không dùng chữ trang gửi lên).
- `src/lib/orders/match.ts` (mới): `matchOrder`, `paysForCourse`, `ordersForCourse` — chỉ khớp theo loại đơn + `productId`.
- `/quan-tri/`: thẻ đơn hiện tên chính thức tra theo mã, thêm dòng "Mã sản phẩm" và "Loại"; tên khách ghi lệch thì có khung cảnh báo.
  Cấp quyền học tay cho khách không có đơn khóa học đúng mã → hộp hỏi lại, liệt kê đơn đã trả khác. Cài đặt → bảng giá: nhãn
  "Đã đồng bộ" xét cả TÊN (lệch tên → "Khác Firestore").

**N5 — không gửi trùng yêu cầu / đăng ký trước**
- `firestore.rules`: id tài liệu `requests/` bắt buộc là `<uid>_<planId>` (`requestIdOk`) → mỗi khách một yêu cầu cho mỗi gói, gọi thẳng
  API cũng không ghi trùng được. Gửi lại chỉ được khi yêu cầu cũ đã hủy / hoàn thành (`customerResendsRequest`, ghi đè trọn tài liệu).
- Trang tài khoản: gửi bằng `setDoc` vào id cố định; danh sách yêu cầu chưa tải xong thì nút khóa và lần gửi chờ danh sách; gói thường
  đang có yêu cầu mở thì nút ghi "Đã gửi yêu cầu" + một dòng báo (vi + en).
- (NV-G3, 05/12/2026) `firestore.rules`: `ownerReclaimsRequestId` — luật V4.9 / V4.8 không kiểm id, nên trước khi luật V4.10 chạy, một
  khách biết uid của khách khác (cùng xem một TKQC: `adAccounts.memberUids`) tạo được `requests/<uid người kia>_<gói>` mang uid của
  mình; `requests/` không ai xóa được và quản trị không đổi được uid → người kia sẽ không bao giờ gửi được gói đó. Nay đúng chủ id
  ghi đè được tài liệu mang uid khác thành yêu cầu mới hợp lệ (tài liệu đúng của khách luôn có uid = phần đầu id, không mở đường gửi trùng).

**R1 — nút "Đăng ký trước" đầu trang khóa học trên điện thoại hẹp**
- `PageHero.astro` thêm tùy chọn `ctaFirst`, 2 trang khóa học bật: dưới 480 px nút chính đứng ngay dưới tiêu đề, trước đoạn mở đầu;
  màn hình vừa hẹp vừa thấp (cao ≤ 540 px) nút thu lại bên phải để nằm cạnh bong bóng trợ lý AI. Từ 480 px trở lên không đổi.
  So điểm ảnh với V4.9 (50 trang × 1440 / 390 × tối / sáng): chỉ 2 trang khóa học ở 390 px khác (cao thêm 4 px), còn lại 0%.

**`firestore.rules` CÓ ĐỔI.** SHA-256 tệp mới (sau sửa của NV-G3, commit `88bbe99`):
`02ee06159c5181561d2ce116aff8aadc74b0a0d002b8e3972de771d4ba527099`. (Bản NV-G2 `5d78073` là `2b5e6225…6ab7de` — KHÔNG dùng bản đó.)
Bản V4.9 (`cab4947`): `17d59fa54cbc2864177eb8ce257ddc6d1addd83cb12934617c4012ce1a1df042`.
Bản đang chạy trên web thật nếu V4.9 chưa lên (`5df627f` = V4.8): `a7e8e66cb89f8fe8710cb0bd5184c114b594ef6a37fcfd8406f58062dc9c24a4`.

**Không đổi**: `apps-script/`, `workers/`, `.github/workflows/`, CNAME, `package.json`, `package-lock.json`, `firebase.json`,
`firestore.indexes.json`, `src/data/pricing.ts`, `src/data/catalog.ts` (không phải bấm "Đồng bộ bảng giá" vì bản này — trừ khi bước 6.2 báo lệch tên).
`firebase/package.json` chỉ thêm tệp `test/v410-ton-dong.test.mjs` vào lệnh `npm test` (không thêm thư viện).

## 2. CẢNH BÁO vận hành

- Giữ nguyên mọi cảnh báo của `docs/len-web-v49.md` mục 2: **không tạo `courses/khoa-*` trước ngày mở bán**, không thêm `sellable`
  cho 2 gói khóa học. (Dòng "đối soát theo `productId` — phải sửa trước giai đoạn mở bán" của V4.9 đã được sửa ở bản này.)
  Trước khi MỞ BÁN khóa học: làm đủ **mục 10** (bán bằng đơn loại `course`, không qua `products/`).
- **Đối soát đơn chỉ theo dòng "Mã sản phẩm"** trên thẻ đơn. Đơn có khung đỏ "Tên khách ghi trên đơn KHÔNG khớp sản phẩm" là đơn tạo
  trước khi luật V4.10 chạy (hoặc tên gói đã đổi) — không cấp gì theo chữ khách ghi.
- **Yêu cầu cũ có id ngẫu nhiên** (gửi trước V4.10) vẫn hiện, hủy và xử lý được như cũ. Khách đang có một yêu cầu cũ còn mở vẫn có thể
  (chỉ bằng cách gọi thẳng API) tạo thêm đúng **một** yêu cầu id mới cho cùng gói. Giao diện chặn cả lúc danh sách yêu cầu đang tải
  (nút khóa, lần gửi chờ danh sách) lẫn lúc danh sách **tải lỗi** (nút khóa, hiện "Chưa tải được danh sách yêu cầu…" kèm nút "Thử lại",
  không ghi gì — commit `14fce93`, `e2e/dang-ky-truoc/e2e-danh-sach-loi.cjs`). Không cần dọn dữ liệu.
- **MẤT GHI CHÚ QUẢN TRỊ (`adminNote`) — Tổng giám đốc đã CHẤP NHẬN (NHỎ-1, NHỎ-3 của kiểm tra độc lập NV-Q4), luật không sửa:**
  - Khách gửi lại sau khi yêu cầu đã "Hoàn thành" / "Đã hủy": tài liệu bị ghi đè thành yêu cầu mới — mất `adminNote`, `updatedAt` và
    trạng thái cũ. Giao diện chỉ cho gửi lại gói thường (khóa học đăng ký trước đã "Hoàn thành" thì nút khóa), nhưng gọi thẳng API thì
    được với mọi gói. Vòng hủy → gửi lại không giới hạn số lần (không tạo trùng, chỉ tốn lượt ghi).
  - Chủ id lấy lại id bị người khác chiếm (`ownerReclaimsRequestId`): ghi đè ngay, KHÔNG xét trạng thái — kể cả khi tài liệu chiếm
    đang "Đang xử lý" và có ghi chú. Tài liệu bị đè ở đây chỉ có thể là dữ liệu kẻ chiếm tạo dưới luật V4.9.
  - **Quản trị muốn giữ ghi chú thì chép sang nơi khác (sổ / bảng tính của chủ) TRƯỚC khi đóng yêu cầu** (đánh dấu Hoàn thành / Đã hủy).
    Đừng ghi thông tin tiền nong (vd "đã nhận cọc ngoài hệ thống") chỉ ở `adminNote`.
- **Đổi TÊN một gói đang bán bằng số dư** (`pricing.ts`) → sau khi web lên phải bấm "Đồng bộ bảng giá". Web V4.10 vẫn mua được khi tên
  lệch (lấy tên từ Firestore), nhưng tên trên đơn sẽ là tên cũ cho tới khi đồng bộ.

## 3. Điều kiện trước khi lên (chưa đủ thì CHƯA lên)

| # | Điều kiện | Ai |
|---|---|---|
| 1 | Đủ điều kiện của `docs/len-web-v49.md` mục 3 và `docs/len-web-v48.md` mục 2 (nếu các bản đó chưa lên thì lên cùng) | Tổng giám đốc / Chủ tịch |
| 2 | Kiểm tra độc lập vòng mới của V4.10 không còn lỗi QUAN TRỌNG (người kiểm chưa thấy quá trình làm; bộ ca tấn công cũ của NV-Q3 phải đổi sang id `<uid>_<planId>` cho các ca "gửi hợp lệ") | Tổng giám đốc |
| 3 | Luật đang chạy trên web thật **đã là bản V4.9** (`17d59fa5…f042`). Nếu còn là bản V4.8 (`a7e8e66c…24a4`) thì xuất bản luật V4.9 trước theo `docs/len-web-v49.md` mục 6.1 — web V4.10 gửi `requests/` với 2 id khóa học | Tổng giám đốc |
| 4 | Chủ tịch nhắn đúng **DUYỆT LÊN WEB V4.10** | Chủ tịch |

## 4. Kiểm trước khi lên (chạy trên đúng commit sẽ lên)

```bash
cd /home/claude/kyotran1/ads-nolimit-site && git checkout v410-ton-dong && git status       # phải sạch
git log -1 --format=%H                                                                      # ghi lại mã commit
PUBLIC_FB_LOGIN=on PUBLIC_MESSENGER_NOTIFY=on npm run build                                 # như deploy.yml → "51 page(s) built"
node e2e/noi-dung-khoa-hoc/kiem-noi-dung.cjs dist                                           # nội dung khóa học → 87/0
(cd dist && python3 -m http.server 4330 --bind 127.0.0.1) &
WEB_PORT=4330 node e2e/khoa-hoc-nut-dau-trang/kiem-nut-dau-trang.cjs                        # R1 → 360/0 (không cần emulator)
pgrep -af cloud-firestore-emulator                                                          # phải trống (luật test ghi cứng cổng 8080)
(cd firebase && npm test)                                                                   # luật 272/272, đơn vị 282/282
cd firebase && npx firebase --config ../firebase.json emulators:exec --only firestore --project demo-ads-nolimit \
  "WEB_PORT=4330 EMU_PORT=8080 node ../e2e/dang-ky-truoc/e2e-dang-ky-truoc.cjs && WEB_PORT=4330 EMU_PORT=8080 node ../e2e/goi-cu/e2e-goi-cu.cjs \
   && WEB_PORT=4330 EMU_PORT=8080 node ../e2e/dang-ky-truoc/e2e-gui-trung.cjs && WEB_PORT=4330 EMU_PORT=8080 node ../e2e/doi-soat-don/e2e-doi-soat-don.cjs \
   && WEB_PORT=4330 EMU_PORT=8080 node ../e2e/dang-ky-truoc/e2e-danh-sach-loi.cjs"
#   → 42/0, 30/0, 40/0 (N5), 29/0 (N10) và 22/0 (N5 khi danh sách tải lỗi)
```
Thêm như V4.9: chặn quảng cáo `e2e/chan-quang-cao/` (4 danh sách), tương phản `e2e/sang-toi/tuong-phan.cjs 4330 dist toi|sang` → 0,
thanh đầu trang `e2e/nut-dang-nhap/` → 905/0, so điểm ảnh với bản đang chạy (chỗ lệch chỉ được nằm ở đầu 2 trang khóa học dưới 480 px,
trang tài khoản mục Dịch vụ và `/quan-tri/`).

**Quét bí mật** (bắt buộc, quy tắc H.12) — các lệnh dưới phải ra rỗng:
```bash
git diff cab4947..HEAD -- . ':!docs/len-web-v48.md' ':!docs/len-web-v49.md' ':!docs/len-web-v410.md' | grep -nE "AKIA|AIza[0-9A-Za-z_-]{30}|sk-[A-Za-z0-9]{20}|EAA[A-Za-z0-9]{20}|ghp_|-----BEGIN|xox[bp]-"
git diff --stat cab4947..HEAD -- apps-script workers .github public/CNAME package.json package-lock.json firebase.json
git status --porcelain                                                                      # không tệp lạ (.env, ảnh, log)
```

## 5. Sao lưu (trước mọi thay đổi — quy tắc A.1)

1. Ghi mã `origin/main`: `git fetch origin && git rev-parse origin/main`.
2. Gói git: `git bundle create /home/claude/bao-cao/v410/sao-luu-truoc-v410-$(git rev-parse --short origin/main).bundle origin/main v410-ton-dong`.
3. Đẩy nhánh lên kho riêng tư (như V4.8, V4.9):
   ```bash
   cd /home/claude/tam/site-day-du.git
   git fetch /home/claude/kyotran1/ads-nolimit-site +v410-ton-dong:v410-ton-dong
   git -c push.negotiate=true push https://github.com/kyotran1/ads-nolimit-website v410-ton-dong
   ```
4. **Luật Firestore đang chạy**: Firebase Console → `ads-nolimit-web` → Firestore → Rules → sao chép toàn bộ nội dung đang xuất bản
   vào `/home/claude/bao-cao/v410/luat-dang-chay-truoc-v410.rules`; so SHA-256 với `17d59fa5…f042` (bản V4.9).
   **Khác** → DỪNG: hoặc V4.9 chưa lên (xem điều kiện 3), hoặc luật trên web đã lệch kho.

## 6. Thứ tự BẮT BUỘC: WEB TRƯỚC, LUẬT V4.10 SAU

Vì sao ngược với V4.9:

| Ghép | Kết quả (emulator; NV-G2 04/12/2026; NV-G3 chạy lại 05/12/2026 trên bộ bài thử hiện tại; NV-Q4 kiểm độc lập ra cùng số) |
|---|---|
| Web V4.10 + luật V4.9 (web lên trước) | `e2e-dang-ky-truoc` 42/0, `e2e-goi-cu` 30/0, `e2e-doi-soat-don` 29/0 (mua bằng số dư, quản trị đối soát, cấp quyền học đều chạy), `e2e-danh-sach-loi` 22/0, `e2e-gui-trung` **33/7**: 4 phép trượt là **gửi lại / đăng ký lại một yêu cầu đã hủy hoặc đã hoàn thành** (luật cũ chỉ cho khách đổi sang "Đã hủy"), 3 phép là ca 6 **"chiếm id"** — khách thấy câu "Chưa có quyền lưu…". V4.9 làm được việc này (tạo tài liệu mới) nên đây là chỗ **kém hơn V4.9 trong khoảng giữa**, hết khi luật V4.10 chạy |
| Web V4.9 + luật V4.10 (luật lên trước) | `e2e-dang-ky-truoc` **24/18**: web cũ gửi `requests/` bằng id ngẫu nhiên, luật mới từ chối → **nút "Đăng ký trước" và "Gửi yêu cầu" hỏng với mọi khách** cho tới khi web mới lên. Thêm: web cũ gửi tên đơn theo bảng giá trong mã → nếu tên trong `products/` lệch thì **mua bằng số dư cũng bị từ chối** (`e2e-doi-soat-don` phần D: đơn thứ hai trượt) |
| Web V4.10 + luật V4.10 | mọi kịch bản đạt |

Web V4.10 chạy với cả hai bản luật (trừ "gửi lại yêu cầu đã đóng" và khách bị "chiếm id" khi luật còn V4.9); luật V4.10 chỉ chạy
đúng với web V4.10.
Về an toàn, khoảng giữa không mở lỗ mới so với V4.9: gọi thẳng API vẫn gửi trùng / ghi tên đơn tự do được như V4.9, nhưng trang quản trị
V4.10 đã đối soát theo mã sản phẩm. Riêng **"chiếm id"** (mục 1, `ownerReclaimsRequestId`): tạo được dưới luật V4.9 cả trước lẫn trong
khoảng giữa; khách bị chiếm thấy "Chưa có quyền lưu…" tới khi luật V4.10 chạy, sau đó tự gửi lại được (đã thử: `e2e-gui-trung` ca 6).
Vì vậy rút ngắn khoảng giữa hợp lý (30 phút như dưới), đừng để luật V4.10 chờ nhiều ngày.

**6.1 — Đưa web lên**
```bash
cd /home/claude/kyotran1/ads-nolimit-site
git fetch origin
git checkout main && git merge --ff-only origin/main
git merge --ff-only v410-ton-dong                          # gồm cả V4.9 (và V4.8 nếu chưa lên)
# chạy lại mục 4 trên main
git push origin main                                       # KHÔNG --force; deploy.yml tự build và đưa lên GitHub Pages
```
Theo dõi GitHub Actions `deploy.yml` tới khi xanh. Kiểm mục 7.1–7.3.

**6.2 — Kiểm bảng giá trước khi đăng luật** (web V4.10 đã lên)
`/quan-tri/` → Cài đặt thanh toán → "Bảng giá bán bằng số dư": mọi dòng phải ghi **"Đã đồng bộ"** (bản V4.10 xét cả tên).
Dòng nào "Khác Firestore" → bấm "Đồng bộ bảng giá" rồi xem lại. Lý do: sau khi luật mới chạy, trình duyệt còn giữ bản web CŨ
(chưa tải lại) gửi tên đơn theo bảng giá trong mã; tên trong Firestore lệch thì các đơn đó bị từ chối.

**6.3 — Chờ rồi xuất bản luật V4.10** (Tổng giám đốc; không cần mật khẩu nếu Console đã đăng nhập)
Chờ ít nhất 30 phút sau khi web xanh (GitHub Pages giữ bản cũ tới 10 phút; khách đang mở trang cần một lần tải lại) — tốt nhất làm
vào lúc vắng khách. Khách còn mở bản web cũ khi luật mới chạy sẽ thấy "Chưa có quyền lưu… tải lại trang" lúc gửi yêu cầu; tải lại là hết.
1. Firebase Console → `ads-nolimit-web` → Firestore Database → Rules.
2. Dán nội dung `firestore.rules` của commit đã lên (qua tệp tạm dưới `/home/claude/…`, quy tắc F.10).
3. So SHA-256 nội dung trong trình soạn với `02ee0615…ba527099` (hoặc mã băm `firestore.rules` của commit đã lên). Khác → không xuất bản.
4. (Nếu có) Rules Playground, `auth.uid = X`, dữ liệu `{uid: X, planId: 'khoa-ai-agent', note: '', lang: 'vi', status: 'new', createdAt: request.time}`:
   - `create` `requests/X_khoa-ai-agent` → **Allow**;
   - `create` `requests/test` (id khác) → **Deny**;
   - `create` `requests/X_khoa-ai-agen` với `planId: 'khoa-ai-agen'` → **Deny**.
5. Publish. Ghi giờ xuất bản vào nhật ký điều hành. Làm tiếp mục 7.4–7.6.

## 7. Kiểm sau khi lên (thẻ trình duyệt mới; KHÔNG tạo tài khoản khách thật — quy tắc A.5)

1. Toàn bộ mục 7 của `docs/len-web-v49.md` (giá, nhãn, sitemap, chính sách) nếu V4.9 lên cùng.
2. Điện thoại (hoặc khung 320 px của trình duyệt): `/khoa-hoc/lam-chu-ai-agent/` và `/khoa-hoc/me-bim-xay-kenh-tiktok/` — nút xanh
   "Đăng ký trước" nằm ngay dưới tiêu đề, trên thanh Zalo · Gọi · Messenger, không bị che. Máy bàn: đầu trang như cũ.
3. `/quan-tri/` → Đơn hàng: mỗi thẻ có dòng "Mã sản phẩm" và "Loại"; tiêu đề là tên gói theo bảng giá.
4. (Sau khi luật V4.10 chạy) Luồng thật bằng **tài khoản của chủ**: trang khóa → "Đăng ký trước" → gửi → "Đã ghi nhận đăng ký trước…",
   nút thành "Đã đăng ký trước"; tải lại trang vẫn khóa; `/quan-tri/` → Yêu cầu chỉ có **một** dòng cho khóa đó.
   Hủy yêu cầu ở trang tài khoản → nút mở lại → đăng ký lại được → vẫn một dòng. Xong thì đổi trạng thái "Đã hủy" để dọn.
   Lỗi "không có quyền" ở bước gửi lần đầu = luật xuất bản sai → xem lại 6.3 (đừng lùi web vội).
5. (Sau khi luật V4.10 chạy) Nếu ví của chủ có số dư: mua thử 1 workshop bằng số dư → đơn có tên đúng bảng giá, rồi "Hoàn tiền".
   Không có số dư thì bỏ qua, ghi "chưa thử mua trên web thật".
6. Service worker: tải lại 1 lần là thấy bản mới.

## 8. Lùi lại (chỉ khi Chủ tịch đồng ý; không đẩy ép)

**Thứ tự lùi: LUẬT TRƯỚC, WEB SAU** (ngược với lúc lên). Lùi web trước trong khi luật V4.10 còn chạy → web cũ không gửi được yêu cầu.

**8.1 Lùi luật** về bản V4.9: Firebase Console → Rules → dán `/home/claude/bao-cao/v410/luat-dang-chay-truoc-v410.rules` (mục 5.4),
so SHA-256 `17d59fa5…f042`, Publish. Web V4.10 chạy đúng với luật V4.9 (chỉ mất khả năng gửi lại yêu cầu đã hủy / hoàn thành).

**8.2 Lùi web** (nếu cần)
```bash
cd /home/claude/kyotran1/ads-nolimit-site
git fetch origin && git checkout main && git merge --ff-only origin/main
git revert --no-edit cab4947..HEAD       # chỉ bỏ V4.10, giữ V4.9   → kiểm: git diff cab4947 --stat phải rỗng
git push origin main                     # KHÔNG --force
```
(Lùi tiếp V4.9 / V4.8: theo mục 8 của `docs/len-web-v49.md`.)

**Dữ liệu**: `requests/` có id `<uid>_<planId>` vẫn đọc và xử lý được với web và luật cũ. Đơn hàng không đổi dạng. Không xóa dữ liệu khách khi lùi.

## 9. Chưa kiểm được / phải thử sau khi lên

- Điện thoại thật 320 px (iPhone SE đời đầu), Cốc Cốc, Safari iPhone, Android thật — mới đo Chromium ở 320×460, 320×504, 320×568,
  320×700, 360×640, 375×667, 390×844, 412×915, 768×1024, 1440×900 (tối + sáng). Điện thoại xoay ngang (đã đo 568×320,
  667×375, 844×390): nút đầu trang nằm dưới màn hình đầu, cuộn mới thấy — giống V4.9, không thuộc phạm vi R1.
- Bảng giá `products/` trên Firestore thật có khớp TÊN với mã hay không (chỉ xem được ở bước 6.2, sau khi web lên).
- Luồng mua bằng số dư và gửi lại yêu cầu trên web thật (chỉ thử trên emulator với tài khoản giả).
- Rules Playground của Console (chỉ thử luật trên emulator).
- Trên Firestore thật đã có tài liệu "chiếm id" nào chưa (id dạng `<uid>_<gói>` mà `uid` bên trong khác phần đầu id): chưa xem được.
  Trước V4.10 chưa ai biết dạng id này nên khả năng rất thấp; nếu có, chủ id tự gửi lại được sau khi luật V4.10 chạy.
- Giai đoạn MỞ BÁN khóa học (đơn loại `course` cho 2 khóa, `toolAccess`, gia hạn) chưa làm ở bản này; khi làm phải thêm ca luật cho
  các loại đơn mới và dùng lại `src/lib/orders/match.ts` cho mọi chỗ "khách đã mua gì".

## 10. Trước khi mở bán khóa học (bắt buộc — NHỎ-5 của kiểm tra độc lập NV-Q4)

Đối soát theo `productId` của V4.10 (`src/lib/orders/match.ts` → `paysForCourse`) **chỉ nhận đơn loại `course`** có `productId` đúng mã
khóa trong `courses/`. Vì vậy khi mở bán:

1. **Khóa học phải bán bằng đơn loại `course`** (luồng mua làm ở giai đoạn mở bán phải gọi `purchase({ kind: 'course', productId: <mã khóa> })`
   của `src/lib/ledger/ops.ts`; luật
   `coursePriceOk` kiểm giá + tên theo `courses/{id}`, quyền học tạo cùng lúc). Chỉ như thế đối soát theo `productId` mới chạy.
2. **KHÔNG bán khóa học qua `products/`** (không thêm `sellable` / dòng giá cho 2 thẻ khóa học trong `src/data/catalog.ts`, không
   "Đồng bộ bảng giá" ra sản phẩm khóa học). Bán qua `products/` thì đơn có loại `service`, mọi khách mua thật đều bật hộp "Khách CHƯA có đơn nào của khóa học này"
   khi cấp quyền học, người duyệt quen tay bấm qua và hộp cảnh báo mất tác dụng. Muốn bán theo cách khác thì phải sửa `paysForCourse`
   và thêm ca luật / e2e trong cùng bản.
3. **Người duyệt KHÔNG bấm "Vẫn cấp quyền học"** khi hộp đối soát báo khách chưa có đơn khóa học đúng mã hoặc báo đơn lệch tên ("KHÔNG
   khớp"). Chỉ cấp tay khi chủ chủ động tặng, hoặc đã nhận tiền ngoài hệ thống và có chứng từ — khi đó ghi lại ở sổ của chủ trước khi cấp.
4. Thêm ca luật cho các loại đơn mới của giai đoạn mở bán (gia hạn, `toolAccess`…) và dùng lại `match.ts` cho mọi chỗ "khách đã mua gì".
