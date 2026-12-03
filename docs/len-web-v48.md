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
| 1 | Luật sư xem: mục `#ai-chot-don` của chính sách bảo mật (VI + EN), gồm câu về **xử lý qua nền tảng nhắn tin và nhà cung cấp mô hình AI, có thể ngoài Việt Nam** (Luật 91/2025 Điều 20) và thời hạn lưu dự kiến (tin nhắn 90 ngày, thông tin khách 12 tháng) | Chủ tịch thuê luật sư (cần chi phí) |
| 2 | Luật sư xem: FAQ số 4 (số điện thoại được xử lý thế nào) và số 9 (dừng dịch vụ) trên trang AI chốt đơn; câu xin đồng ý thật dùng khi triển khai | như trên |
| 3 | Trang dịch vụ và chính sách hiện viết là **cách làm khi triển khai**. Trước khi nhận khách thật phải có phần kỹ thuật: lưu bằng chứng đồng ý, xử lý "XÓA DỮ LIỆU", nút gặp nhân viên (Dự án A, việc 3) | Tổng giám đốc giao nhân viên |
| 4 | Tổng giám đốc đọc lại mã + chạy lại toàn bộ kiểm ở mục 3 trên đúng commit sẽ lên; kiểm tra độc lập vòng mới không còn lỗi quan trọng | Tổng giám đốc |
| 5 | Chủ tịch đồng ý đưa nội dung ra công khai (một từ trả lời, vd **DUYỆT WEB V48**) | Chủ tịch |

Trên web **không** ghi VAT / GTGT. Câu "chưa gồm thuế GTGT (nếu xuất hóa đơn)" chỉ dùng trong báo giá và hợp đồng.

## 3. Kiểm trước khi lên (chạy trên commit sẽ lên)

1. `npm ci && npm run build` — sạch, 47 trang Astro (bản 5df627f: 45).
2. `cd firebase && npm ci && npm test` — luật 247/247, unit 264/264 (kể cả `unit-ten-phan-tu`). Trước khi chạy: không còn tiến trình `cloud-firestore-emulator` của người khác (cổng 8080).
3. Chặn quảng cáo `e2e/chan-quang-cao/` với **4 danh sách** (EasyList general_hide, ABPVN, Fanboy annoyance, Fanboy social) → "ĐẠT — không phần tử nào khớp".
4. Gói cũ ở trang tài khoản `e2e/goi-cu/` → 16/16.
5. Đăng nhập Facebook `e2e/dang-nhap-fb/` (3 bản build: `PUBLIC_FB_LOGIN=on`, thường, `test`) → 47/0.
6. Tương phản `e2e/sang-toi/tuong-phan.cjs` cả `toi` và `sang` → 0 chỗ không đạt.
7. Thanh đầu trang `e2e/nut-dang-nhap/` → 905/0. (Kịch bản thỉnh thoảng sập ở bước cuối `/tai-khoan/` vì trang tự chuyển hướng — quy tắc E.6; chạy lại.)
8. So điểm ảnh giao diện tối với 5df627f (`chup-trang-cong-khai.cjs` + `so-anh.cjs`): trang không sửa chỉ được lệch trong vùng chân trang (thêm link "AI chốt đơn Messenger"); `/offline/` 0%.
9. Quét bí mật trên phần thay đổi; `git status` sạch, không tệp lạ.

## 4. Thứ tự lên web

1. **Sao lưu**: tạo nhánh `live-v47-backup` trỏ `5df627f` trên repo web và repo sao lưu (riêng tư), kèm gói git.
2. Gộp `v48-dich-vu-ai` vào `main` (fast-forward), chạy lại mục 3 bước 1–2 trên `main`.
3. Đẩy `main` lên repo web — **cần lời Chủ tịch** (mục 2 điều kiện 5). GitHub Actions `deploy.yml` tự build và đưa lên GitHub Pages.
4. Kiểm trên web thật (mở thẻ trình duyệt mới):
   - `/ai-chot-don/`, `/en/ai-sales-assistant/`, `/bang-gia/`, `/en/pricing/`, `/phan-mem/`, `/chinh-sach-bao-mat/#ai-chot-don`, trang chủ: đúng giá, có nhãn "Hội thoại minh họa", không có VAT.
   - `/sitemap.xml` có 2 trang mới kèm hreflang.
   - `/tai-khoan/` (tài khoản của chủ): mục Dịch vụ không còn "AI Agent Khởi đầu"; mục Bảo mật vẫn có hộp Facebook.
   - Service worker: tải lại 1 lần là thấy bản mới (chiến lược lấy mạng trước, `cache: 'no-cache'`).
5. Trợ lý AI trên web tự lấy `kien-thuc.json` mới sau tối đa 6 giờ (quy tắc G.3); sau đó hỏi thử "AI chốt đơn giá bao nhiêu, có ưu đãi không".
6. Không cần: xuất bản luật Firestore, "Đồng bộ bảng giá", triển khai Apps Script.

## 5. Quay lại bản 5df627f

- Lệnh (chỉ khi Chủ tịch đồng ý): `git push site live-v47-backup:main --force-with-lease`. Actions build lại bản cũ.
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
- Nhãn tin mới ở đầu trang (`NewsBadge`, chỉ hiện khi tắt trợ lý AI) vẫn ghi "báo cáo quảng cáo cập nhật mỗi giờ".
- 4 cảnh báo `npm audit` mức cao cùng gốc `@grpc/grpc-js` (đi kèm firebase 13.4.0); cách sửa duy nhất là hạ firebase xuống 9 (phá vỡ).
