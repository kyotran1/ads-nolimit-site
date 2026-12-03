# Lên web bản V4.8 — "dịch vụ AI mở rộng"

Nhánh `v48-dich-vu-ai`, tách từ bản đang chạy `5df627f`. Tài liệu này là danh sách kiểm trước khi đưa lên
www.ads-nolimit.agency. Người đưa lên web: **Tổng giám đốc AI** (nhân viên không tự đưa lên). Bước nào cần Chủ tịch ghi rõ.

## 1. Bản này đổi gì

- Trang mới `/ai-chot-don/` và `/en/ai-sales-assistant/` (3 gói A/B/C, Messenger trước, Zalo OA sau).
- Bảng giá, trang chủ, `/giai-phap-ai-agent/`, `/phan-mem/`, FAQ, kiến thức trợ lý AI (`/tro-ly-ai/kien-thuc.json`) dùng 3 gói mới.
  Gói cũ "AI Agent Khởi đầu" ẩn khỏi trang công khai và khỏi ô đặt dịch vụ ở `/tai-khoan/`; đơn và yêu cầu cũ vẫn hiện đúng tên.
- `/phan-mem/`: 2 thẻ "Sắp ra mắt" cho phần mềm máy tính.
- `/chinh-sach-bao-mat/` (+ EN): mục `#ai-chot-don` — **BẢN NHÁP, CẦN LUẬT SƯ XEM**.
- Ưu đãi thí điểm ghi rõ "áp dụng cho gói AI Agent Bán hàng".
- `/tai-khoan/` mục Bảo mật: id hộp Facebook đổi `fb-box` → `sec-fbl` (danh sách chặn Fanboy Social ẩn id cũ).
- `package-lock.json`: websocket-driver 0.8.3.

**Không đổi**: `firestore.rules`, `src/data/catalog.ts` phần `catalogProducts()` (bảng `products/`), `apps-script/`, `workers/`,
`.github/workflows/`, DNS/CNAME. → **Không** phải xuất bản luật Firestore, **không** phải bấm "Đồng bộ bảng giá", không đụng Apps Script.

## 2. Điều kiện trước khi lên web (chưa đủ thì CHƯA lên)

| # | Điều kiện | Ai |
|---|---|---|
| 1 | Luật sư xem: mục AI Agent theo yêu cầu (câu máy chủ có thể ngoài Việt Nam) và mục `#ai-chot-don` của chính sách bảo mật (VI + EN), gồm câu về **xử lý qua nền tảng nhắn tin và nhà cung cấp mô hình AI, có thể ngoài Việt Nam** (Luật 91/2025 Điều 20) và thời hạn lưu dự kiến (tin nhắn 90 ngày, thông tin khách 12 tháng) | Chủ tịch thuê luật sư (cần chi phí) |
| 2 | Luật sư xem: FAQ số 4 (số điện thoại được xử lý thế nào) và số 9 (dừng dịch vụ) trên trang AI chốt đơn; câu xin đồng ý thật dùng khi triển khai | như trên |
| 3 | Trang dịch vụ và chính sách hiện viết là **cách làm khi triển khai**. Trước khi nhận khách thật phải có phần kỹ thuật: lưu bằng chứng đồng ý, xử lý "XÓA DỮ LIỆU", nút gặp nhân viên (Dự án A, việc 3) | Tổng giám đốc giao nhân viên |
| 4 | Tổng giám đốc đọc lại mã + chạy lại toàn bộ kiểm ở mục 3 trên đúng commit sẽ lên; kiểm tra độc lập vòng mới không còn lỗi quan trọng | Tổng giám đốc |
| 5 | Chủ tịch đồng ý đưa nội dung ra công khai, nhắn đúng từ trả lời **DUYỆT LÊN WEB V4.8** | Chủ tịch |

Trên web **không** ghi VAT / GTGT. Câu "chưa gồm thuế GTGT (nếu xuất hóa đơn)" chỉ dùng trong báo giá và hợp đồng.

## 3. Kiểm trước khi lên (chạy trên commit sẽ lên)

Dựng **giống web thật** (cờ lấy từ `.github/workflows/deploy.yml`), rồi chạy kiểm trên bản dựng đó:

```bash
npm ci
PUBLIC_FB_LOGIN=on PUBLIC_MESSENGER_NOTIFY=on npm run build     # như deploy.yml; bản thường: npm run build
(cd dist && python3 -m http.server 4330 --bind 127.0.0.1) &      # phục vụ bản dựng
```

1. Build sạch, 47 trang Astro (bản 5df627f: 45).
2. `cd firebase && npm ci && npm test` — luật 247/247, unit 264/264 (kể cả `unit-ten-phan-tu`). Luật dùng cổng 8080 (ghi cứng):
   kiểm `pgrep -af cloud-firestore-emulator` trống trước khi chạy; không tắt tiến trình của người khác.
3. Chặn quảng cáo `e2e/chan-quang-cao/` với **4 danh sách** (EasyList general_hide, ABPVN, Fanboy annoyance, Fanboy social) → "ĐẠT — không phần tử nào khớp".
4. Gói cũ / gói chỉ đặt qua tư vấn ở trang tài khoản `e2e/goi-cu/` → 30/30.
5. Đăng nhập Facebook `e2e/dang-nhap-fb/` (3 bản dựng: `PUBLIC_FB_LOGIN=on`, thường, `test`) → 47/0.
   Lưu ý: `e2e/dang-nhap-fb/firebase.8097.json` ghi đường dẫn luật tuyệt đối của một thư mục cũ
   (`/home/claude/wt-dang-nhap-fb/…`); firebase-tools không nhận đường dẫn tương đối ra ngoài thư mục cấu hình. Chạy bằng bản sao tạm:
   `sed "s#/home/claude/wt-dang-nhap-fb/firestore.rules#$PWD/firestore.rules#" e2e/dang-nhap-fb/firebase.8097.json > firebase/.tam-fb-8097.json`
   rồi `cd firebase && npx firebase --config .tam-fb-8097.json emulators:exec …` như đầu tệp kịch bản; xong xóa tệp tạm.
6. Tương phản `e2e/sang-toi/tuong-phan.cjs 4330 dist toi` và `… sang` → 0 chỗ không đạt.
7. Thanh đầu trang `e2e/nut-dang-nhap/` → 905/0. (Kịch bản thỉnh thoảng sập ở bước cuối `/tai-khoan/` vì trang tự chuyển hướng — quy tắc E.6; chạy lại.)
8. So điểm ảnh giao diện tối với 5df627f (`chup-trang-cong-khai.cjs` + `so-anh.cjs`): trang không sửa chỉ được lệch trong vùng chân trang (thêm link "AI chốt đơn Messenger"); `/offline/` 0%.
9. Quét bí mật (kho không có `npm run check`): dò mẫu khóa trên toàn bộ phần thay đổi, phải rỗng:
   `git diff 5df627f..HEAD -- . ':!docs/len-web-v48.md' | grep -nE "AKIA|AIza[0-9A-Za-z_-]{30}|sk-[A-Za-z0-9]{20}|EAA[A-Za-z0-9]{20}|ghp_|-----BEGIN|xox[bp]-"`
   và `git status` sạch, không tệp lạ.

## 4. Kho và thứ tự lên web

**Kho**
- Web thật: remote `origin` = kho công khai `kyotran1/ads-nolimit-site`, nhánh `main` (hiện ở `5df627f`). Đẩy `main` là
  `deploy.yml` tự build và đưa lên GitHub Pages. Trước khi làm: `git remote -v` phải thấy `origin` trỏ đúng kho này.
- Sao lưu riêng tư: kho `kyotran1/ads-nolimit-website`, đẩy qua bản sao `/home/claude/tam/site-day-du.git` (Tổng giám đốc đang dùng):
  ```bash
  cd /home/claude/tam/site-day-du.git
  git fetch /home/claude/kyotran1/ads-nolimit-site +v48-dich-vu-ai:v48-dich-vu-ai
  git -c push.negotiate=true push https://github.com/kyotran1/ads-nolimit-website v48-dich-vu-ai
  ```

**Thứ tự** (chỉ Tổng giám đốc làm, sau khi Chủ tịch nhắn **DUYỆT LÊN WEB V4.8**)
1. Sao lưu: đẩy nhánh `v48-dich-vu-ai` lên kho riêng tư (2 lệnh trên); ghi lại mã commit đang ở `origin/main` (`5df627f`).
2. Gộp vào `main` rồi chạy lại mục 3 bước 1–2 trên `main`:
   ```bash
   cd /home/claude/kyotran1/ads-nolimit-site
   git fetch origin
   git checkout main && git merge --ff-only origin/main    # main = 5df627f
   git merge --ff-only v48-dich-vu-ai
   ```
3. Đẩy lên web: `git push origin main` (không `--force`). GitHub Actions `deploy.yml` build và đưa lên GitHub Pages.
4. Kiểm trên web thật (mở thẻ trình duyệt mới):
   - `/ai-chot-don/`, `/en/ai-sales-assistant/`, `/bang-gia/`, `/en/pricing/`, `/phan-mem/`, `/chinh-sach-bao-mat/#ai-chot-don`, trang chủ: đúng giá, có nhãn "Hội thoại minh họa", không có VAT.
   - `/sitemap.xml` có 2 trang mới kèm hreflang.
   - `/tai-khoan/` (tài khoản của chủ): mục Dịch vụ không còn "AI Agent Khởi đầu"; `?plan=ai-chot-don-b` hiện dòng "đặt qua tư vấn"; mục Bảo mật vẫn có hộp Facebook.
   - Service worker: tải lại 1 lần là thấy bản mới (chiến lược lấy mạng trước, `cache: 'no-cache'`).
5. Trợ lý AI trên web tự lấy `kien-thuc.json` mới sau tối đa 6 giờ (quy tắc G.3); sau đó hỏi thử "AI chốt đơn giá bao nhiêu, có ưu đãi không".
6. Không cần: xuất bản luật Firestore, "Đồng bộ bảng giá", triển khai Apps Script.

## 5. Quay lại bản trước (không đẩy ép)

Tạo commit hoàn tác các commit V4.8 rồi đẩy bình thường (chỉ khi Chủ tịch đồng ý):

```bash
cd /home/claude/kyotran1/ads-nolimit-site
git fetch origin && git checkout main && git merge --ff-only origin/main
git revert --no-edit 5df627f..HEAD      # hoàn tác mọi commit sau 5df627f, mỗi commit một commit hoàn tác
git diff 5df627f --stat                  # phải rỗng: mã giống hệt 5df627f
git push origin main                     # KHÔNG dùng --force
```

- Actions build lại; nội dung trở về như `5df627f`, lịch sử vẫn giữ đủ.
- Dữ liệu Firestore không phải trả lại (bản này không đổi luật, không đổi `products/`).
- Khách đã mở trang sẽ thấy bản cũ sau khi tải lại.

## 6. Chưa kiểm được (phải thử sau khi lên web)

- **Cốc Cốc thật** (danh sách chặn riêng không công khai) — mở các trang mới và `/tai-khoan/` trên Cốc Cốc của Chủ tịch.
- **iPhone (Safari) và Android thật** — đã thử 320/360/375/390 px trên Chromium, chưa thử máy thật.
- Công cụ Rich Results / Search Console của Google cho JSON-LD FAQPage của trang mới.
- Trạm trợ lý AI thật trả lời với kiến thức mới (chưa gọi trạm).
- Nội dung pháp lý: mục 2, điều kiện 1–2 (luật sư).

## 7. Biết trước, chưa sửa trong bản này

- Sản phẩm `ai-starter-setup` / `ai-starter-monthly` vẫn `active` trong Firestore `products/`: trang không còn nút đặt, nhưng một yêu cầu tự soạn vẫn qua được luật. Muốn chặn hẳn: tắt 2 sản phẩm này ở `/quan-tri/` hoặc thêm gói mới vào catalog + luật ở một bản riêng.
- 3 gói AI chốt đơn chưa có trong `planIds()` và catalog → chưa có link "Gửi yêu cầu", chưa bán bằng số dư (cố ý: giai đoạn thử phải tư vấn trước).
- 4 cảnh báo `npm audit` mức cao cùng gốc `@grpc/grpc-js` (đi kèm firebase 13.4.0); cách sửa duy nhất là hạ firebase xuống 9 (phá vỡ).
