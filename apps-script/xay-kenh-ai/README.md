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
4. **PEXELS_API_KEY** — ảnh / clip kho miễn phí: đăng ký tài khoản Pexels của ADS-Nolimit → https://www.pexels.com/api/ → **Your API Key** → điền mô tả ngắn ("Tạo video ngắn cho khách trên ads-nolimit.agency") → chép khóa. Pexels giới hạn mặc định 200 lần gọi/giờ, 20.000/tháng (trạm tự giữ dưới 180/giờ toàn trạm, 40/giờ mỗi người, và nhớ kết quả 6 giờ). Web phải ghi nguồn tác giả (trạm trả `author`, `authorUrl`, `pageUrl`).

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
   | `BUDGET_VND` | `500000` (trần ngân sách chung / tháng, đồng; viết `500.000` cũng được; bỏ trống = 500000; `0` = tạm khóa mọi việc tốn tiền; **sai định dạng (vd `500k`, có phần thập phân `500.000,00`, trộn dấu) = 0** và nhật ký ghi `BUDGET_VND sai dinh dang`) |
   | `KEY_COST_VND` | (tùy chọn) trần chi phí mỗi key / tháng khi key không có `aiCostVnd`; bỏ trống = `60000` (đủ 30 video giọng Neural2 + 20 ảnh AI); viết `60.000` cũng được; sai định dạng (vd `60k`, `60.000,00`) = 0 (khóa việc tốn tiền của mọi key không có `aiCostVnd`) |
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

1. Mở URL `/exec` trên trình duyệt → `{"ok":true}` (trang công khai không liệt kê dịch vụ; muốn xem khóa nào đã dán thì chạy `kiemTraCaiDat`).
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
- **Đổi hạn mức một khách**: trên Firebase Console sửa (luật đã cho quản trị viên sửa các trường này; trang `/quan-tri/` hiện chưa có ô nhập) `keys/{kid}.aiQuota` (video/tháng, mặc định 30) / `aiImageQuota` (ảnh AI/tháng, mặc định 20), số nguyên 0–10000; `aiCostVnd` (trần chi phí đồng/tháng của key, 0–5.000.000; không có = `KEY_COST_VND` hoặc 60.000đ). Trạm nhớ hạn mức tối đa 60 giây.
- **Các chốt chi tiêu mỗi key / tháng**: số video, số ảnh AI, ký tự giọng đọc (aiQuota × 6.000), **chi phí** (`aiCostVnd`), và **số lần thất bại có tốn tiền** (aiQuota × 3 — kịch bản sai khuôn, bị cắt, ảnh bị lọc, lỗi mạng sau khi đã gửi). Chạm chốt nào → `quota`.
- **Theo dõi vượt trần**: `aiStudioBudget/{tháng}.spentVnd` không bao giờ vượt `capVnd`; `overTotalVnd` là tổng mọi phần vượt trong tháng (chỉ tăng, không bị lần ghi sau xóa); nếu chi phí thật của một yêu cầu lớn hơn phần còn lại (hiếm), phần vượt ghi vào `overVnd` và trạm chặn mọi việc tốn tiền tới khi nâng `BUDGET_VND` lớn hơn `spentVnd + overVnd`.
- **Thu hồi key**: `status = revoked` → tối đa 60 giây sau trạm từ chối (`nokey`). **Cấp key mới**: trạm nhớ danh sách uid có key 5 phút, nên khách mới nhận key có thể phải đợi tới 5 phút (trước đó nhận `nokey`).
- **Tắt hẳn một dịch vụ**: xóa khóa tương ứng trong Thuộc tính tập lệnh → dịch vụ đó trả `off`.
- **Tắt trạm**: Quản lý các bản triển khai → Lưu trữ.
- Kiểm chi phí thật hằng tháng: Anthropic Console (Usage), Google Cloud → Thanh toán (TTS + Gemini). Số `spentVnd` của trạm là ước tính làm tròn lên, thường cao hơn hóa đơn thật một chút (bỏ qua phần miễn phí của Google).

## Giới hạn đã biết

- **Q3 — cần MỘT lần gọi thật sau khi có khóa (Tổng giám đốc AI làm, trước khi mở cho khách):** bài thử Node dùng dịch vụ giả. Sau khi dán khóa: tạo 1 kịch bản 30 giây, 1 đoạn giọng ngắn, 1 tìm kiếm Pexels, 1 ảnh AI bằng tài khoản thử có key Xây kênh; đối chiếu (a) mô hình ảnh trả ảnh với `responseModalities: ['IMAGE']`, khung 9:16, và `usageMetadata` có `candidatesTokensDetails`; (b) Claude nhận `thinking: {type: 'disabled'}` (không lỗi 400) và `stop_reason` là `end_turn`; (c) `spentVnd` trong `aiStudioBudget` khớp gần đúng với bảng chi phí trên Anthropic Console / Google Cloud Billing ngày hôm đó.
- **Q6 — Apps Script giới hạn 30 lần chạy đồng thời chung cho cả tài khoản Google** (mọi web app / trigger của cùng tài khoản, gồm trạm Trợ lý AI, trạm Xây kênh, bot 3). Lúc đông (kịch bản / ảnh AI mất 5–30 giây mỗi lần) yêu cầu thứ 31 trở đi bị Google từ chối trước khi vào mã trạm — web nhận lỗi mạng, không phải `busy`. Muốn nhiều hơn: tách trạm sang tài khoản Google khác hoặc chuyển lên Cloud Run.
- Token chưa có trong bộ nhớ xác minh: trạm đọc `sub` trong token, chỉ gọi Google khi `sub` nằm trong danh sách uid có key Xây kênh đang hoạt động (1 truy vấn Firestore, nhớ 5 phút; mỗi lần đọc tính theo số key — 100 key ≈ 28.800 lần đọc/ngày). Token mang `sub` lạ → `nokey` ngay, không đếm, không gọi mạng. Giới hạn chỉ áp cho lần Google TỪ CHỐI: 5 lần/phút cho một uid, 60 lần/phút toàn trạm (kẻ biết uid của một khách có thể làm khách đó nhận `busy` khi vừa làm mới token trong phút bị ngập; token đã xác minh trong 5 phút trước vẫn dùng được). Không còn đếm gì trong Thuộc tính tập lệnh; mỗi yêu cầu hợp lệ đọc Thuộc tính đúng một lần (`getProperties()`), yêu cầu sai dạng không đọc.
- Giữ chỗ ảnh AI = token vào (theo byte lời nhắc) + **4.000 token ra** (≈ 3.100đ với Nano Banana 2.1; ảnh thật ≈ 900đ). Nếu Google vẫn trả quá 4.000 token ra (mô hình cho tới 32.768): khách vẫn nhận ảnh, phần vượt chỗ đã giữ ghi vào `aiStudioBudget.overVnd` (không vào `spentVnd`), tính vào `usage.costVnd`, +1 `fails`, +1 `imageOvers`; key vượt **2 lần** trong tháng thì ảnh AI của key đó trả `quota` tới hết tháng (các việc khác vẫn chạy). Một lần vượt tệ nhất ≈ 25.600đ; vì key đã vượt 1 lần thì lần sau giữ chỗ theo 32.768 token, tổng chi thật của một key chỉ có thể vượt `aiCostVnd` tối đa khoảng 22.500đ (một lần).
- Ảnh AI: mỗi người chỉ 1 yêu cầu đang chạy (dấu `imageBusyUntil` trong `aiStudioUsage`, ghi trong cùng khóa giữ chỗ, tự hết hạn sau 2 phút nếu lỗi / treo) — yêu cầu thứ hai cùng lúc nhận `busy`. Key đã vượt 4.000 token ra ≥ 1 lần trong tháng thì các lần sau giữ chỗ theo trần mô hình 32.768 token (≈ 25.600đ).

- Chưa chạy trên Apps Script thật: quyền `datastore`, chuyển hướng 302 của web app, tên mô hình ảnh `gemini-nano-banana-2.1` và địa chỉ `v1/models/...:generateContent` (lấy theo tài liệu Google tra ngày 14/12/2026 — Imagen 4 trên Gemini API đã ngừng 17/8/2026), cách Google tính token ảnh 9:16 cỡ 1K. Bài thử Node dùng dịch vụ giả đúng dạng tài liệu.
- Nếu web API key Firebase bị giới hạn theo trang web (HTTP referrer), trạm gửi kèm `Referer: https://www.ads-nolimit.agency/`; nếu vẫn bị từ chối, mọi yêu cầu trả `upstream` — khi đó thêm giới hạn "Không" cho identitytoolkit hoặc tạo khóa riêng.
- Bộ đếm tốc độ dùng CacheService, không khóa (Google có thể xóa sớm; hai yêu cầu trùng thời điểm có thể cùng lọt) → giới hạn tốc độ gần đúng; **ngân sách và hạn mức thì chính xác** (nằm trong Firestore, ghi có điều kiện trong khóa). Trần gọi identitytoolkit theo ngày nằm trong Thuộc tính tập lệnh.
- Mỗi lần giữ / điều chỉnh ngân sách giữ `LockService` (đọc + ghi Firestore, không gọi API ngoài trong khóa). Rất đông người cùng lúc có thể nhận `busy`.
- Điều chỉnh sau khi gọi API mà lỗi (Firestore tạm hỏng) → phần trần đã trừ được giữ nguyên (tính dư, an toàn cho ngân sách).
- Nối MP3 bằng cách nối byte (văn bản > 4.500 byte được chia theo câu); trình duyệt phát / giải mã được, nhưng tệp nối không có thời lượng chuẩn trong đầu tệp.
