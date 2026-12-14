# Nghiên cứu: đăng video ngắn TỰ ĐỘNG lên tài khoản KHÁCH HÀNG trên 5 nền tảng

Ngày: 2026-12-14. Người lập: nhân viên D (nghiên cứu, không viết mã).
Phạm vi: web app SaaS ads-nolimit.agency (Google Apps Script + Firebase) đăng hộ video của khách lên TikTok, YouTube Shorts, Facebook Reels (Trang), Instagram Reels, Threads.

Quy ước: mỗi khẳng định có nguồn. Nguồn là trang chính thức của nền tảng đã đọc ngày 2026-12-14, trừ khi ghi "nguồn thứ ba". Mục nào tài liệu không nêu hoặc các nguồn mâu thuẫn thì ghi "CHƯA XÁC MINH". Công cụ đọc trang trả về bản tóm tắt, một số trang là bản lưu (stored copy), nên các con số quan trọng phải đối chiếu lại trực tiếp trên trang gốc trước khi cam kết với khách.

---

## 0. Bảng so sánh nhanh

| | TikTok | YouTube Shorts | Facebook Reels (Trang) | Instagram Reels | Threads |
|---|---|---|---|---|---|
| API đăng | Content Posting API (Direct Post) | YouTube Data API v3 `videos.insert` | Graph API `/{page_id}/video_reels` | Instagram Platform `/{ig_id}/media` + `media_publish` | Threads API `/{id}/threads` + `threads_publish` |
| Cách đưa video | Tải trực tiếp (FILE_UPLOAD) hoặc kéo từ URL trên tên miền đã xác minh | Tải lên trực tiếp, resumable | Tải lên rupload hoặc `file_url` | `video_url` công khai, hoặc resumable upload (điều kiện riêng) | Cần URL công khai (CHƯA XÁC MINH chi tiết) |
| Chưa duyệt thì bị gì | Chỉ đăng riêng tư (SELF_ONLY), tối đa 5 người dùng/24h | Tài liệu hiện hành nói không khóa riêng tư, nhưng có nguồn khác nói ngược: CHƯA XÁC MINH | Chỉ dùng được cho người có vai trò trên ứng dụng | Chỉ dùng được cho người có vai trò trên ứng dụng | Chỉ người có vai trò (tester) cấp quyền được |
| Cần duyệt gì | Thêm sản phẩm + audit nội dung | Không bắt buộc audit nếu trong hạn mức mặc định | App Review + xác minh doanh nghiệp (Advanced Access) | App Review + xác minh doanh nghiệp | App Review cho `threads_content_publish` |
| Hạn mức đăng | khoảng 15 bài/ngày/tài khoản khách | 100 video/ngày/dự án (mặc định) | 30 bài đăng qua API/24h/Trang | 100 bài/24h (trang khác ghi 50, mâu thuẫn) | 250 bài/24h |
| Thời lượng tối đa | theo `max_video_post_duration_sec` của từng tài khoản (mẫu: 300 giây) | Shorts: CHƯA XÁC MINH trong nguồn đã đọc | 3 đến 90 giây | CHƯA XÁC MINH trong nguồn đã đọc | 300 giây, 1 GB |

---

## 1. TikTok

### 1.1 API
- Content Posting API, miền `open.tiktokapis.com/v2`.
  - `POST /post/publish/creator_info/query/` bắt buộc gọi trước mỗi lần đăng.
  - `POST /post/publish/video/init/` với `source` là `FILE_UPLOAD` hoặc `PULL_FROM_URL`.
  - Với FILE_UPLOAD: PUT từng đoạn (chunk) vào `upload_url` trả về.
  - `POST /post/publish/status/fetch/` với `publish_id` để theo dõi, hoặc dùng webhook.
  - Ảnh: `POST /post/publish/content/init/`.
  - Nguồn: https://developers.tiktok.com/doc/content-posting-api-get-started
- `PULL_FROM_URL` đòi hỏi URL nằm trên tên miền hoặc tiền tố URL đã xác minh (kể cả subdomain CDN). Nguồn: trang trên; nguồn thứ ba nhắc thêm: https://bundle.social/blog/tiktok-api-approval
- Giới hạn dung lượng, tỉ lệ khung: CHƯA XÁC MINH (trang bắt đầu không nêu). Thời lượng tối đa lấy theo trường `max_video_post_duration_sec` của creator_info (ví dụ mẫu 300 giây, là giá trị theo từng tài khoản). Nguồn: https://developers.tiktok.com/doc/content-sharing-guidelines

### 1.2 Quyền và loại tài khoản
- Scope `video.publish`; khách phải cấp quyền bằng OAuth, cần access token và open_id. Nguồn: trang get-started ở trên.
- Loại tài khoản khách: tài liệu không đòi tài khoản Business. CHƯA XÁC MINH có yêu cầu thêm (ví dụ tuổi, vùng).

### 1.3 Trước khi duyệt và hồ sơ xét duyệt
- Ứng dụng chưa audit: bài đăng bị giới hạn chế độ riêng tư (`SELF_ONLY`); tối đa 5 người dùng đăng trong cửa sổ 24 giờ; tài khoản đăng phải ở chế độ riêng tư tại lúc đăng. Nguồn: https://developers.tiktok.com/doc/content-sharing-guidelines
- Audit nhằm kiểm tra tuân thủ Điều khoản; mục đích dùng phải là người sáng tạo đăng nội dung gốc; ứng dụng không được giới hạn cho mục đích thử nghiệm hoặc nội bộ. Cùng nguồn. Hệ quả cho dự án: mô hình "agency đăng hộ nhiều khách" cần mô tả trung thực trong hồ sơ; rủi ro bị từ chối là có (đánh giá của nhân viên D, chưa có nguồn chính thức).
- Yêu cầu giao diện bắt buộc của Direct Post (nếu thiếu thì bị từ chối): hiển thị nickname người sáng tạo; gọi creator_info trước khi hiện trang đăng; kiểm tra thời lượng; ô chọn quyền riêng tư KHÔNG có mặc định; Comment/Duet/Stitch mặc định tắt; câu đồng ý Music Usage Confirmation trước nút đăng; có xem trước; không gắn watermark quảng cáo; chỉ gửi media sau khi người dùng đồng ý. Nguồn: https://developers.tiktok.com/doc/content-sharing-guidelines
  - Hệ quả lớn: TikTok đòi người dùng tự xem lại và bấm đồng ý cho từng bài. Đăng hoàn toàn tự động không có bước xác nhận của khách có nguy cơ không qua audit. Nên thiết kế "khách duyệt trước một lần cho từng lịch đăng" thay vì "đăng ngầm". (Đánh giá của nhân viên D.)
  - Nội dung thương mại: công tắc mặc định tắt; chọn "Your brand" thì nhãn "Promotional content", chọn "Branded content" thì nhãn "Paid partnership" và không được để riêng tư. Cùng nguồn.
- Hồ sơ nộp xét duyệt ứng dụng: 1 đến 5 video demo, mỗi video tối đa 50 MB, thể hiện toàn bộ luồng đầu cuối (tên miền trong video phải khớp website khai báo); website chính thức hoàn chỉnh, không phải trang đích hay trang đăng nhập; liên kết Chính sách riêng tư và Điều khoản hiển thị ngay, không nằm trong menu; redirect URI hợp lệ; chỉ xin scope thực sự dùng và giải thích từng scope. Nguồn: https://developers.tiktok.com/docs/en/app-review-guidelines
- Lý do bị từ chối hay gặp (nguồn thứ ba, bán dịch vụ cạnh tranh nên phải đọc thận trọng): demo thiếu đăng nhập, đồng ý, màn soạn bài, bài hiện lên; bỏ qua cài đặt của creator; không có màn hình duyệt lại; trang chính sách không tải được; xin scope không dùng. Nguồn: https://bundle.social/blog/tiktok-api-approval
- Thời gian: thêm sản phẩm khoảng vài ngày, audit nội dung "vài tuần, thay đổi" (nguồn thứ ba, cùng liên kết). Tài liệu chính thức không nêu thời gian: CHƯA XÁC MINH. Cũng theo nguồn thứ ba, bài đã đăng lúc chưa audit vẫn ở riêng tư và không chuyển công khai hàng loạt được.

### 1.4 Hạn mức
- Khoảng 15 bài/ngày/tài khoản creator, dùng chung cho mọi ứng dụng Direct Post; có giới hạn 24 giờ theo ước tính audit. Nguồn: https://developers.tiktok.com/doc/content-sharing-guidelines
- Hạn mức gọi API (rate limit theo phút): CHƯA XÁC MINH.

### 1.5 Nhãn nội dung AI
- Người đăng bật cài đặt "AI-generated content"; TikTok có thể tự gắn nhãn khi dùng hiệu ứng AI của TikTok hoặc có C2PA Content Credentials, và người đăng không gỡ được nhãn tự động. Gắn nhãn AI cho nội dung không phải AI là vi phạm Điều khoản. Nguồn: https://support.tiktok.com/en/using-tiktok/creating-videos/ai-generated-content
- Trường API tương ứng (đề nghị tên `is_aigc` trong Direct Post): CHƯA XÁC MINH, trang get-started không nêu; cần đọc https://developers.tiktok.com/doc/content-posting-api-reference-direct-post trực tiếp.

---

## 2. YouTube Shorts

### 2.1 API
- `videos.insert` (YouTube Data API v3), tải lên resumable. Shorts không có API riêng: video dọc, thời lượng ngắn thì YouTube tự nhận là Short (tiêu chí thời lượng/tỉ lệ cụ thể: CHƯA XÁC MINH trong nguồn đã đọc). Nguồn: https://developers.google.com/youtube/v3/guides/uploading_a_video
- Dung lượng tối đa 256 GiB; MIME `video/*` hoặc `application/octet-stream`. Nguồn: https://developers.google.com/youtube/v3/docs/videos/insert
- Tải trực tiếp từ máy chủ lên YouTube; không cần URL công khai.
- Nếu bỏ trống `status.privacyStatus` thì mặc định là `public` (cần luôn đặt tường minh). Cùng nguồn.

### 2.2 Quyền
- Scope `https://www.googleapis.com/auth/youtube.upload` (hoặc `youtube`, `youtube.force-ssl`). Nguồn: trang insert ở trên. Là scope nhạy cảm nên màn hình đồng ý OAuth cần Google xác minh ứng dụng (thời gian: CHƯA XÁC MINH trong nguồn đã đọc).
- Khách cần có kênh YouTube.

### 2.3 Trước khi duyệt
- Mâu thuẫn nguồn, ghi rõ: theo trang hướng dẫn hiện hành, video tải từ dự án chưa xác minh KHÔNG bị khóa riêng tư và không cần audit để đăng `public` hoặc `unlisted` trong hạn mức mặc định (nguồn: https://developers.google.com/youtube/v3/guides/uploading_a_video và https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits). Nhưng một bài viết thứ ba về "audit khóa video ở chế độ riêng tư" tồn tại (https://www.codewords.ai/blog/automatic-youtube-uploader.md) và kiến thức của nhân viên D về quy định từ 2020 là dự án tạo sau 28/07/2020 chưa qua kiểm định bị khóa riêng tư. KẾT LUẬN: CHƯA XÁC MINH. Cách xác minh rẻ nhất: tạo dự án thử, đăng một video `public` bằng tài khoản kênh thử, xem kết quả.
- Màn hình OAuth: nếu để ở trạng thái "Testing" thì giới hạn người dùng thử và token hết hạn nhanh (CHƯA XÁC MINH trong nguồn đã đọc); cần chuyển sang "In production" và qua xác minh nếu dùng scope nhạy cảm.
- Nếu cần hạn mức lớn hơn: nộp "YouTube API Services - Audit and Quota Extension Form"; đội YouTube sẽ liên hệ, không có thời hạn cam kết. Nguồn: https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits

### 2.4 Hạn mức
- Mặc định 10.000 đơn vị/ngày; `videos.insert` có xô riêng 100 lượt/ngày/dự án và 100/phút/dự án, 1 đơn vị mỗi lượt; đặt lại lúc nửa đêm giờ Thái Bình Dương. Nguồn: https://developers.google.com/youtube/v3/determine_quota_cost và https://developers.google.com/youtube/v3/docs/videos/insert
- Chú ý: 100 lượt/ngày là chung cho TOÀN dự án (mọi khách cộng lại), không phải theo khách. Khi nhiều khách thì phải xin tăng hạn mức bằng form audit.

### 2.5 Nhãn AI
- Người sáng tạo phải khai báo nội dung chân thực được tạo hoặc chỉnh sửa đáng kể bằng AI ("AI use" trong YouTube Studio). Chỉnh sửa nhỏ và nội dung phi thực tế không cần. Nguồn: https://support.google.com/youtube/answer/14328491
- Trường tương ứng trong API (đề nghị `status.containsSyntheticMedia`): CHƯA XÁC MINH, trang không nêu.

---

## 3. Facebook Reels (Trang)

### 3.1 API
- Graph API, 3 bước: `POST /{page_id}/video_reels` với `upload_phase=start` (nhận `video_id` và `upload_url`); tải file lên `rupload.facebook.com/video-upload/{video_id}` (header `offset`, `file_size`) hoặc dùng `file_url`; `POST /{page_id}/video_reels` với `upload_phase=finish`, `video_state=PUBLISHED`, có thể kèm `description`, `title`. Kiểm tra trạng thái: `GET /{video_id}?fields=status`. Nguồn: https://developers.facebook.com/docs/video-api/guides/reels-publishing
- Thông số: MP4; 9:16; khuyến nghị 1080x1920, tối thiểu 540x960; 24 đến 60 khung hình/giây; 3 đến 90 giây; H.264/H.265, âm thanh AAC stereo 48kHz từ 128kbps. Không nêu giới hạn dung lượng: CHƯA XÁC MINH. Cùng nguồn.

### 3.2 Quyền và tài khoản
- Page access token của người dùng có quyền CREATE_CONTENT trên Trang, cùng `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`. Cùng nguồn.
- Khách phải là quản trị Trang (không đăng được lên trang cá nhân bằng API này).

### 3.3 Trước khi duyệt
- Ở mức Standard Access, quyền chỉ hoạt động với người có vai trò trên ứng dụng; muốn phục vụ khách bất kỳ cần Advanced Access, đòi Xác minh doanh nghiệp (Business Verification) và có thể cả App Review. Nguồn: https://developers.facebook.com/docs/graph-api/overview/access-levels. Ứng dụng loại Consumer phải ở chế độ Live; có Data Use Checkup hằng năm.
- Hồ sơ App Review (lấy từ trang Instagram, cùng nền tảng Meta): video quay màn hình từng quyền, từ đăng nhập đến lúc dùng quyền; nút đăng nhập hiển thị rõ theo hướng dẫn thương hiệu Meta; ít nhất một lần gọi API thành công trước khi xin Advanced Access; hướng dẫn thử từng bước cho người duyệt kèm tài khoản thử; biểu tượng 1024x1024, URL chính sách riêng tư, danh mục ứng dụng, email doanh nghiệp. Nguồn: https://developers.facebook.com/docs/instagram-platform/app-review
- Thời gian: tài liệu không nêu. Báo cáo của cộng đồng (nguồn thứ ba, rải rác): xác minh doanh nghiệp treo 10 đến 22 ngày làm việc, App Review treo 13 ngày: https://communityforums.atmeta.com/questions-and-discussions-26/business-verification-in-review-since-oct-1-2026-22-business-days-blocking-advanced-access-for-an-instagram-publishing-app-181550 , https://developers.facebook.com/community/threads/3459359287566790/ . Ước lượng chung: vài tuần, có thể hơn, CHƯA XÁC MINH chính thức.

### 3.4 Hạn mức
- 30 bài Reel đăng qua API/24 giờ (cửa sổ trượt)/Trang. Nguồn: trang reels-publishing ở trên.

### 3.5 Nhãn AI
- Trang Reels không nêu cơ chế khai báo AI trong API: CHƯA XÁC MINH. Meta có nhãn "AI info" nhưng chưa đọc được nguồn chính thức cho phiên bản hiện hành. Đề xuất: ghi dòng khai báo AI vào chú thích (description) và gắn metadata C2PA/IPTC vào tệp video.

---

## 4. Instagram Reels

### 4.1 API
- Hai cấu hình: (a) Instagram API with Business Login for Instagram, miền `graph.instagram.com`, token Instagram; (b) Instagram API with Facebook Login for Business, miền `graph.facebook.com`, cần tài khoản gắn với Trang Facebook. Nguồn: https://developers.facebook.com/docs/instagram-platform/overview
- Đăng Reel: `POST /<IG_ID>/media` với `media_type=REELS` và `video_url`; sau đó `POST /<IG_ID>/media_publish` với `creation_id`; kiểm tra `GET /<IG_CONTAINER_ID>?fields=status_code`. Nguồn: https://developers.facebook.com/docs/instagram-platform/content-publishing
- Video phải nằm ở máy chủ truy cập công khai khi dùng `video_url`. Có đường tải resumable lên `rupload.facebook.com/ig-api-upload/<CONTAINER_ID>`, nhưng tài liệu ghi chỉ cho ứng dụng dùng Facebook Login for Business. Cùng nguồn.
- Thông số video (độ phân giải, thời lượng, dung lượng, codec): CHƯA XÁC MINH, trang không nêu.
- Hệ quả kiến trúc: cần một URL công khai tạm cho từng video (ví dụ Firebase Storage URL ký có thời hạn hoặc Cloud Storage), xóa sau khi đăng xong.

### 4.2 Quyền và tài khoản
- Instagram Login: `instagram_business_basic`, `instagram_business_content_publish`. Facebook Login: `instagram_basic`, `instagram_content_publish`, `pages_read_engagement` (thêm `ads_management`/`ads_read` nếu vai trò Trang cấp qua Business Manager). Nguồn: trang content-publishing.
- Khách phải có tài khoản Instagram chuyên nghiệp (Business hoặc Creator); nếu Trang kèm theo yêu cầu Page Publishing Authorization thì phải hoàn tất trước. Cùng nguồn. Cấu hình Business Login không bắt buộc Trang Facebook; cấu hình Facebook Login thì bắt buộc.

### 4.3 Trước khi duyệt
- Giống mục 3.3: Standard Access chỉ cho người có vai trò; phục vụ khách cần Advanced Access = App Review + Business Verification. Nguồn: https://developers.facebook.com/docs/instagram-platform/overview và https://developers.facebook.com/docs/instagram-platform/app-review
- Ghi chú: trang app-review nói review bắt buộc nếu bạn là Tech Provider phục vụ nhiều doanh nghiệp xin Advanced Access; app chỉ phục vụ doanh nghiệp của chính mình thì không cần. Mô hình SaaS của ADS-Nolimit là Tech Provider.
- Thời gian và hồ sơ: như mục 3.3.

### 4.4 Hạn mức
- 100 bài đăng qua API/24 giờ trượt (mục Rate Limit); phần hạn chế carousel của cùng trang ghi 50: mâu thuẫn trong chính tài liệu, CHƯA XÁC MINH. Kiểm tra mức dùng bằng `GET /<IG_ID>/content_publishing_limit`. Nguồn: trang content-publishing.

### 4.5 Nhãn AI
- Tài liệu API đã đọc không nêu trường khai báo AI: CHƯA XÁC MINH. Đề xuất như mục 3.5.

---

## 5. Threads

### 5.1 API
- Miền `graph.threads.net/v1.0`. `POST /{threads-user-id}/threads` tạo container (văn bản, ảnh, video, carousel), rồi `POST /{threads-user-id}/threads_publish` với `creation_id`; nên chờ khoảng 30 giây giữa hai bước. Nguồn: https://developers.facebook.com/docs/threads/posts
- Video: MOV hoặc MP4, không có edit list, moov atom ở đầu; HEVC hoặc H.264, progressive, closed GOP, 4:2:0; 23 đến 60 fps; rộng tối đa 1920 px; tỉ lệ từ 0,01:1 đến 10:1 (khuyến nghị 9:16); AAC 48 kHz, 128 kbps; tối đa 300 giây và 1 GB. Cùng nguồn.
- Có cần URL công khai hay không: trang tóm tắt không nêu rõ, CHƯA XÁC MINH (thực tế container video của Threads dùng tham số `video_url`; cần đọc trang gốc để chắc). Giả định an toàn: dùng URL công khai tạm như Instagram.

### 5.2 Quyền
- `threads_basic` (bắt buộc cho mọi endpoint) và `threads_content_publish` (cho endpoint đăng). Nguồn: https://developers.facebook.com/docs/threads/get-started
- Khách cần tài khoản Threads (gắn với Instagram).

### 5.3 Trước khi duyệt
- Người không có vai trò trên ứng dụng chỉ cấp được quyền sau khi từng quyền được duyệt qua App Review và ứng dụng đã công bố (published); Threads tester cấp được bất cứ lúc nào. Nguồn: https://developers.facebook.com/docs/threads/get-started
- Có cần Xác minh doanh nghiệp cho Threads: CHƯA XÁC MINH trong nguồn đã đọc; nhiều khả năng giống Meta chung (mục 3.3).

### 5.4 Hạn mức
- 250 bài đăng/24 giờ/hồ sơ; carousel tính một bài. Nguồn: https://developers.facebook.com/docs/threads/posts

### 5.5 Token
- Token ngắn hạn 1 giờ; token dài hạn 60 ngày, làm mới bằng `GET /refresh_access_token` trước khi hết hạn; quyền của hồ sơ công khai có hiệu lực 90 ngày, làm mới token gia hạn thêm 90 ngày; hồ sơ riêng tư thì khách phải cấp quyền lại. Nguồn: https://developers.facebook.com/docs/threads/get-started

### 5.6 Nhãn AI
- Không có trường khai báo AI trong tài liệu đã đọc: CHƯA XÁC MINH. Đề xuất ghi chú trong nội dung bài.

---

## 6. Quy định Việt Nam về nhãn nội dung AI

- Luật Trí tuệ nhân tạo số 134/2025/QH15 (thông qua 10/12/2025) có hiệu lực từ 01/03/2026. Nguồn: https://luatvietnam.vn/legal-updates/ai-generated-images-and-videos-must-be-labelled-starting-march-1-2026-892-107386-article.html ; văn bản: https://thuvienphapluat.vn/van-ban/Cong-nghe-thong-tin/Luat-Tri-tue-nhan-tao-2025-so-134-2025-QH15-679013.aspx
- Khoản 4 Điều 11 (theo bài tóm tắt, chưa đối chiếu văn bản gốc): âm thanh, hình ảnh, video do AI tạo hoặc chỉnh sửa mà mô phỏng hoặc mạo danh ngoại hình, giọng nói người thật hoặc tái hiện sự kiện thật thì phải gắn nhãn để phân biệt với nội dung thật; tác phẩm điện ảnh, nghệ thuật, sáng tạo có thể gắn nhãn theo cách phù hợp không cản trở việc thưởng thức; bên triển khai phải bảo đảm nội dung AI có dấu hiệu máy đọc được theo hình thức Chính phủ quy định; nếu nội dung AI cung cấp cho công chúng gây nhầm lẫn về tính xác thực của sự kiện hoặc con người thì phải thông báo rõ khi cung cấp.
- Chưa tìm được: thời gian chuyển tiếp, mức phạt, và nghị định hướng dẫn về hình thức nhãn: CHƯA XÁC MINH. Các nguồn khác cần đọc thêm: https://luatminhkhue.vn/yeu-cau-bat-buoc-doi-voi-noi-dung-tao-boi-ai-tu-1-3-2026.aspx
- Hệ quả thiết kế: web app có ô bắt buộc "video có dùng AI tạo hình/giọng không" và "có mô phỏng người thật không"; nếu có thì tự thêm nhãn trong chú thích, bật cờ AI của nền tảng (khi API có), và lưu bằng chứng (ai khai báo, lúc nào) trong Firebase. Nên nhờ luật sư xác nhận vai trò của ADS-Nolimit (bên triển khai hay bên cung cấp công cụ) trước khi bán công khai.

---

## 7. Kết luận

### 7.1 Thứ tự nên làm (dễ và nhanh trước)
1. YouTube Shorts: tài liệu hiện hành không cần audit để đăng công khai trong hạn mức mặc định (cần kiểm chứng bằng thử nghiệm, xem 2.3); chỉ cần xác minh màn hình OAuth cho scope nhạy cảm. Có thể chạy thật sớm nhất.
2. Threads: API đơn giản, giới hạn 250 bài/ngày rộng nhất, chỉ cần App Review cho một quyền đăng. Xin chung hồ sơ Meta với Instagram.
3. Facebook Reels + Instagram Reels (làm cùng một đợt): chung một ứng dụng Meta, chung Business Verification và App Review; đây là nút thắt về thời gian (vài tuần). Nộp sớm, vì chạy song song.
4. TikTok: làm cuối vì audit khó nhất (yêu cầu giao diện bắt buộc, khách phải duyệt từng bài, "vài tuần" theo nguồn thứ ba, rủi ro bị từ chối với mô hình agency). Trong lúc chờ, chỉ chạy được chế độ riêng tư với tối đa 5 người dùng.
Lưu ý: nộp hồ sơ Meta và TikTok NGAY từ đầu vì thời gian chờ không phụ thuộc mã; phát triển mã chạy song song trên chế độ thử.

### 7.2 Việc Chủ tịch phải tự làm (không giao cho AI được)
1. Meta: tạo tài khoản nhà phát triển, tạo ứng dụng (loại Business), tạo/đăng ký Meta Business Portfolio; nộp Xác minh doanh nghiệp (giấy phép kinh doanh, địa chỉ, điện thoại, tên miền ads-nolimit.agency xác minh được); nộp App Review cho các quyền ở mục 3.2, 4.2, 5.2 kèm video quay màn hình và tài khoản thử; công bố ứng dụng (Live).
2. TikTok: đăng ký tài khoản TikTok for Developers, tạo ứng dụng, thêm sản phẩm Content Posting API và scope `video.publish`, xác minh tên miền cho `PULL_FROM_URL` (nếu dùng), nộp hồ sơ xét duyệt (video demo, website, chính sách, điều khoản), sau đó nộp đơn audit Direct Post.
3. Google: tạo dự án Google Cloud, bật YouTube Data API v3, cấu hình màn hình đồng ý OAuth (tên, logo, miền, chính sách riêng tư), gửi xác minh; nếu cần hạn mức lớn hơn 100 video/ngày thì nộp form Audit and Quota Extension.
4. Pháp lý: viết/duyệt Chính sách riêng tư và Điều khoản dịch vụ trên ads-nolimit.agency (3 nền tảng đều đòi, hiển thị không qua menu); đồng ý tuân thủ nhãn AI; cân nhắc tư vấn luật sư về Luật 134/2025/QH15 và về dữ liệu cá nhân.
5. Cấp tài khoản thử (kênh YouTube, Trang Facebook, Instagram chuyên nghiệp, tài khoản Threads, TikTok) để người duyệt và nhân viên AI kiểm tra.
6. Quyết định chính sách: khách có phải duyệt từng bài (bắt buộc với TikTok) hay chỉ duyệt lịch.

### 7.3 Kiến trúc gợi ý
Phát hiện quan trọng: Google Apps Script KHÔNG nên là nơi giữ token khách hay tải video. Lý do (đánh giá của nhân viên D, chưa đối chiếu tài liệu Google): giới hạn thời gian chạy và dung lượng gọi UrlFetch của Apps Script, khó tải video lớn dạng chunk, và kho PropertiesService không phải kho bí mật chuẩn. Đề xuất:

1. Bộ lưu token: Firebase (Firestore) ở collection chỉ truy cập từ máy chủ (quy tắc bảo mật chặn hoàn toàn máy khách), hoặc tốt hơn Google Secret Manager cho khóa mã hóa. Mỗi bản ghi: khách, nền tảng, refresh/access token (đã mã hóa), hạn dùng, phạm vi, trạng thái.
2. Mã hóa: mã hóa phong bì (envelope encryption) bằng AES-256-GCM; khóa dữ liệu bọc bằng khóa nằm trong Cloud KMS hoặc Secret Manager; không bao giờ ghi token vào nhật ký (log) hay gửi xuống trình duyệt.
3. Máy chủ đăng: một dịch vụ nhỏ có hàng đợi (Cloud Functions 2nd gen hoặc Cloud Run, Cloud Tasks) làm việc nặng: tải video từ Firebase Storage, gọi API từng nền tảng, thử lại với backoff, xử lý bất đồng bộ (TikTok và Meta trả kết quả sau khi xử lý). Apps Script chỉ đóng vai giao diện/điều phối mỏng (tạo lệnh, đọc trạng thái).
4. Làm mới token: bộ lập lịch (Cloud Scheduler) chạy mỗi ngày: Meta/Threads token dài hạn 60 ngày, làm mới khi còn dưới khoảng 15 ngày (Threads có `refresh_access_token`; Instagram Login tương tự theo https://developers.facebook.com/docs/instagram-platform/overview); Google dùng refresh token, làm mới khi gọi; TikTok làm mới theo refresh token (thời hạn: CHƯA XÁC MINH). Khi làm mới thất bại hoặc khách đổi mật khẩu/thu hồi quyền: đánh dấu "cần kết nối lại", báo khách qua kênh thông báo sẵn có (Zalo/Facebook).
5. Lịch đăng: Firestore lưu lệnh {khách, nền tảng, thời điểm, trạng thái, nhãn AI, người duyệt}. Cloud Scheduler chạy mỗi phút lấy lệnh đến hạn, đưa vào Cloud Tasks; mỗi lệnh có khóa chống đăng trùng (idempotency key) và kiểm tra hạn mức còn lại (YouTube 100/ngày toàn dự án; TikTok 15/ngày/khách; Reels 30/24h/Trang; Instagram `content_publishing_limit`). Với TikTok bắt buộc có bước duyệt của khách trước giờ đăng.
6. URL công khai tạm cho Instagram/Threads (và TikTok PULL_FROM_URL nếu chọn): đặt tên miền tải riêng đã xác minh, URL ký có hạn, tự xóa sau khi hoàn tất.
7. Nhật ký kiểm toán: mỗi lần đăng ghi ai duyệt, nhãn AI khai báo, id bài trên nền tảng, kết quả, để chứng minh tuân thủ và xử lý khiếu nại.
8. Quyền riêng tư: người dùng có thể thu hồi và xóa token bất cứ lúc nào; quy trình xóa dữ liệu theo yêu cầu (Meta bắt buộc có URL xóa dữ liệu và callback hủy cấp quyền: CHƯA XÁC MINH chi tiết trong nguồn đã đọc, nhưng là điều kiện quen thuộc của App Review).

---

## 8. Danh sách mục CHƯA XÁC MINH cần kiểm tra trên trang gốc
1. YouTube: dự án chưa xác minh có bị khóa video ở chế độ riêng tư hay không (tài liệu hiện hành và nguồn khác mâu thuẫn); điều kiện Shorts; trường khai báo AI.
2. TikTok: dung lượng/tỉ lệ khung, rate limit gọi API, trường `is_aigc`, thời gian xét duyệt chính thức, hạn token.
3. Meta: thời gian App Review và Business Verification theo tài liệu; thông số video Reels Instagram; 100 hay 50 bài/24h; nhãn AI qua API; Threads cần `video_url` hay không và có cần Business Verification không.
4. Luật 134/2025/QH15: nội dung điều khoản gốc, nghị định hướng dẫn, mức phạt, thời gian chuyển tiếp.
5. Toàn bộ số liệu lấy từ bản tóm tắt tự động của công cụ đọc trang, một số trang là bản lưu; đối chiếu lại trên trang gốc trước khi dùng cho hợp đồng hay hồ sơ nộp duyệt.
