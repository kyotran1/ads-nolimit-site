# Trạm "Xây kênh AI" (Apps Script web app)

Trạm trung gian giữa mục **Xây kênh AI** trên web (Tài khoản) và các dịch vụ AI: viết kịch bản (Claude Haiku 5.5), giọng đọc (Google Cloud Text-to-Speech), ảnh / clip kho (Pexels), ảnh AI (Gemini API). Trạm giữ khóa API, xác minh người dùng, kiểm key Xây kênh, đếm lượt và giữ **ngân sách chung tối đa 500.000đ/tháng**. Hợp đồng với web: `docs/superpowers/plans/2026-12-14-xay-kenh-ai-web.md`, mục "Hợp đồng dùng chung". Thiết kế: `docs/superpowers/specs/2026-12-14-tram-xay-kenh-ai.md`.

| Tệp | Nội dung |
|---|---|
| `Code.gs` | Toàn bộ mã trạm. Phần xử lý là hàm thuần `handle(body, deps)`; `doPost` / `doGet` chỉ nối nó với dịch vụ của Google |
| `appsscript.json` | Tệp kê khai: múi giờ, V8, web app, **2 quyền OAuth** |
| `test/` | Bài thử bằng Node (dịch vụ Google giả, Firestore giả dạng REST): `node --test apps-script/xay-kenh-ai/test/` |

**Chưa triển khai thật.** Mọi bước dưới đây do Chủ tịch làm bằng tay, sau khi đã duyệt. Thứ tự lên thật: **luật Firestore** (`firestore.rules`, có `aiStudioUsage` / `aiStudioBudget`) → **trạm** → web.

## Quyền OAuth (tối thiểu, ghi cố định trong `appsscript.json`)

| Quyền | Để làm gì |
|---|---|
| `https://www.googleapis.com/auth/datastore` | Đọc `keys`, đọc / ghi `aiStudioUsage/{uid}_{YYYY-MM}` và `aiStudioBudget/{YYYY-MM}` trong Firestore bằng quyền chủ dự án (vượt luật — mọi kiểm tra nằm trong `Code.gs`) |
| `https://www.googleapis.com/auth/script.external_request` | Gọi Firestore REST, Google identitytoolkit, Claude API, Google TTS, Pexels, Gemini API bằng `UrlFetchApp` |

Không có quyền Gmail, Drive, Trang tính, Lịch.

## Bước 1 — Lấy 4 khóa API

Sao lưu trước khi sửa bất cứ thứ gì đang chạy. Không gửi khóa qua chat, không dán khóa vào mã hay vào web — chỉ dán vào **Thuộc tính tập lệnh** (bước 2).

1. **ANTHROPIC_API_KEY** — dùng lại khóa của trạm Trợ lý AI, hoặc tạo khóa mới ở https://platform.claude.com → API keys (nên tạo khóa riêng tên `xay-kenh-ai` để theo dõi chi phí riêng).
2. **GOOGLE_TTS_API_KEY** — giọng đọc:
   - Mở https://console.cloud.google.com → chọn dự án `ads-nolimit-web` (hoặc dự án Google Cloud có bật thanh toán).
   - **API và dịch vụ → Thư viện** → tìm **Cloud Text-to-Speech API** → **Bật**. (Cần tài khoản thanh toán gắn với dự án; Google có phần miễn phí hằng tháng.)
   - **API và dịch vụ → Thông tin xác thực → Tạo thông tin xác thực → Khóa API**. Đặt tên `xay-kenh-ai-tts`.
   - Bấm vào khóa vừa tạo → **Hạn chế API** → chỉ chọn **Cloud Text-to-Speech API** → **Lưu**. (Không chọn hạn chế ứng dụng theo trang web — trạm gọi từ máy chủ Google, không có trang giới thiệu.)
3. **GEMINI_API_KEY** — ảnh AI:
   - Mở https://aistudio.google.com → **Get API key** → tạo khóa trong dự án có bật thanh toán (mô hình ảnh **không có** gói miễn phí).
   - Trên Google Cloud Console, bấm vào khóa đó → **Hạn chế API** → chỉ chọn **Generative Language API** → **Lưu**.
4. **PEXELS_API_KEY** — ảnh / clip kho miễn phí: đăng ký tài khoản Pexels của ADS-Nolimit → https://www.pexels.com/api/ → **Your API Key** → điền mô tả ngắn ("Tạo video ngắn cho khách trên ads-nolimit.agency") → chép khóa. Pexels giới hạn mặc định 200 lần gọi/giờ, 20.000/tháng (trạm tự giữ dưới 180/giờ và nhớ kết quả 6 giờ). Web phải ghi nguồn tác giả (trạm trả `author`, `authorUrl`, `pageUrl`).

## Bước 2 — Tạo dự án Apps Script

Đăng nhập trình duyệt bằng **tài khoản Google là chủ dự án Firebase `ads-nolimit-web`** (cùng tài khoản đang chạy trạm Xây kênh / bot 3).

1. Mở https://script.google.com → **Dự án mới**. Đặt tên: `ADS-Nolimit Tram Xay Kenh AI`.
2. Bánh răng **Cài đặt dự án** → tích **Hiển thị tệp kê khai "appsscript.json" trong trình chỉnh sửa**.
3. Cùng trang **Cài đặt dự án** → **Thuộc tính tập lệnh** → **Thêm thuộc tính tập lệnh**, thêm lần lượt:

   | Thuộc tính | Giá trị |
   |---|---|
   | `ANTHROPIC_API_KEY` | khóa Claude |
   | `GOOGLE_TTS_API_KEY` | khóa Google TTS |
   | `PEXELS_API_KEY` | khóa Pexels |
   | `GEMINI_API_KEY` | khóa Gemini |
   | `BUDGET_VND` | `500000` (trần ngân sách chung / tháng, đồng; bỏ trống = 500000; `0` = tạm khóa mọi việc tốn tiền) |
   | `IMAGE_MODEL` | (tùy chọn) tên mô hình ảnh; bỏ trống = `gemini-nano-banana-2.1` |

   Thiếu khóa nào thì chỉ dịch vụ đó báo "đang chuẩn bị" (`off`); các dịch vụ khác vẫn chạy.
4. Quay lại **Trình chỉnh sửa** (`< >`):
   - Bấm `appsscript.json` → xóa hết → dán toàn bộ `appsscript.json` của thư mục này → **Lưu**.
   - Bấm `Mã.gs` (hoặc `Code.gs`) → xóa hết → dán toàn bộ `Code.gs` → **Lưu**.
5. Cấp quyền và thử: ở thanh trên chọn hàm **`kiemTraCaiDat`** → **Chạy** → **Xem xét quyền** → chọn tài khoản chủ → nếu Google báo "chưa xác minh" thì **Nâng cao** → **Đi tới ADS-Nolimit Tram Xay Kenh AI (không an toàn)** (mã của chính mình) → **Cho phép**. Đúng thì **Nhật ký thực thi** hiện:
   - `xkai: doc Firestore duoc (chua co ngan sach thang nay, dung nhu mong doi)`
   - `xkai: khoa da dan {"script":true,"tts":true,"stock":true,"aiImage":true}, tran ngan sach 500000d`
   - Lỗi `firestore batchGet HTTP 403`: tài khoản không phải chủ dự án Firebase hoặc dự án Cloud của tập lệnh chưa bật Firestore API — làm như README của trạm Xây kênh (**Cài đặt dự án → Dự án Google Cloud → Thay đổi dự án** → số dự án của `ads-nolimit-web`).
6. **Triển khai → Tùy chọn triển khai mới** → **Ứng dụng web**:
   - Mô tả: `tram xay kenh ai 1`
   - **Thực thi với tư cách: Tôi** (bắt buộc — trạm đọc / ghi Firestore bằng quyền chủ).
   - **Ai có quyền truy cập: Bất kỳ ai** (bắt buộc — trình duyệt khách gọi trạm không qua đăng nhập Google; trạm tự xác minh đăng nhập Firebase của khách).
   - **Triển khai** → chép **URL ứng dụng web** (`https://script.google.com/macros/s/<mã>/exec`).
7. Gửi URL cho Tổng giám đốc AI để đặt biến `PUBLIC_XKAI_ENDPOINT` khi build web. URL không phải bí mật.

## Thử sau khi triển khai

1. Mở URL `/exec` trên trình duyệt → `{"ok":true,"tram":"xay-kenh-ai","v":1,"ready":{...}}` (chỉ có đúng / sai, không có khóa).
2. Yêu cầu sai dạng (không tốn tiền) — PowerShell:
   ```powershell
   Invoke-RestMethod -Method Post -ContentType 'text/plain;charset=utf-8' -Body '{"action":"status"}' -Uri '<URL>'
   ```
   Phải thấy `ok : False`, `code : bad`.
3. Thử thật trên web (sau khi web có mục Xây kênh AI): đăng nhập tài khoản có key Xây kênh → mục Xây kênh AI hiện số lượt `0/30`. Tạo 1 kịch bản 30 giây → trên Firebase Console thấy `aiStudioUsage/<uid>_<tháng>` có `videos: 1`, `aiStudioBudget/<tháng>` có `spentVnd` vài trăm đồng.
4. Xem nhật ký: Apps Script → **Lần thực thi**. Chỉ thấy dòng dạng `xkai: script -> quota`, `xkai: claude HTTP 529 overloaded_error`; không bao giờ thấy khóa, token, nội dung khách gõ.

## Sửa trạm về sau (giữ nguyên URL)

Sao lưu bản đang chạy. Dán mã mới → **Lưu** → **Triển khai → Quản lý các bản triển khai** → bút chì → **Phiên bản: Phiên bản mới** → **Triển khai**. URL không đổi.

## Vận hành

- **Đổi trần ngân sách**: sửa thuộc tính `BUDGET_VND` (có hiệu lực ngay ở yêu cầu kế tiếp). Hết ngân sách → web báo "Hệ thống tạm hết lượt tháng này, liên hệ ADS-Nolimit". Sang tháng mới (giờ Việt Nam) tự đếm lại từ 0.
- **Đổi hạn mức một khách**: trên Firebase Console sửa (luật đã cho quản trị viên sửa 2 trường này; trang `/quan-tri/` hiện chưa có ô nhập) `keys/{kid}.aiQuota` (video/tháng) / `aiImageQuota` (ảnh/tháng), số nguyên 0–10000. Trạm nhớ hạn mức tối đa 60 giây.
- **Thu hồi key**: `status = revoked` → tối đa 60 giây sau trạm từ chối (`nokey`).
- **Tắt hẳn một dịch vụ**: xóa khóa tương ứng trong Thuộc tính tập lệnh → dịch vụ đó trả `off`.
- **Tắt trạm**: Quản lý các bản triển khai → Lưu trữ.
- Kiểm chi phí thật hằng tháng: Anthropic Console (Usage), Google Cloud → Thanh toán (TTS + Gemini). Số `spentVnd` của trạm là ước tính làm tròn lên, thường cao hơn hóa đơn thật một chút (bỏ qua phần miễn phí của Google).

## Giới hạn đã biết

- Chưa chạy trên Apps Script thật: quyền `datastore`, chuyển hướng 302 của web app, tên mô hình ảnh `gemini-nano-banana-2.1` và địa chỉ `v1/models/...:generateContent` (lấy theo tài liệu Google tra ngày 14/12/2026 — Imagen 4 trên Gemini API đã ngừng 17/8/2026), cách Google tính token ảnh 9:16 cỡ 1K. Bài thử Node dùng dịch vụ giả đúng dạng tài liệu.
- Nếu web API key Firebase bị giới hạn theo trang web (HTTP referrer), trạm gửi kèm `Referer: https://www.ads-nolimit.agency/`; nếu vẫn bị từ chối, mọi yêu cầu trả `upstream` — khi đó thêm giới hạn "Không" cho identitytoolkit hoặc tạo khóa riêng.
- Bộ đếm tốc độ dùng CacheService (Google có thể xóa sớm) → giới hạn tốc độ lỏng hơn trong cửa sổ đó; **ngân sách và hạn mức thì không** (nằm trong Firestore, ghi có điều kiện trong khóa).
- Mỗi lần giữ / điều chỉnh ngân sách giữ `LockService` (đọc + ghi Firestore, không gọi API ngoài trong khóa). Rất đông người cùng lúc có thể nhận `busy`.
- Điều chỉnh sau khi gọi API mà lỗi (Firestore tạm hỏng) → phần trần đã trừ được giữ nguyên (tính dư, an toàn cho ngân sách).
- Nối MP3 bằng cách nối byte (văn bản > 4.500 byte được chia theo câu); trình duyệt phát / giải mã được, nhưng tệp nối không có thời lượng chuẩn trong đầu tệp.
