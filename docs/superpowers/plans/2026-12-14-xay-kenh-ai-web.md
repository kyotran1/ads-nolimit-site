# Xây kênh AI trên web — bản 1 (kịch bản AI → video → đăng)

Chủ tịch giao 14/12/2026 09:45, tham khảo video.viai.vn và mktsoftware.vn/xay-kenh-ai.
Quyết định của Chủ tịch (14/12): **bán cho khách ngay**; giọng đọc **Google Cloud TTS**; hình ảnh **cả hai** (kho miễn phí Pexels mặc định + ảnh AI khi bấm); **ngân sách API tối đa 500.000đ/tháng** (chốt chặn cứng).

## Khách thấy gì

Mục mới trong Tài khoản: **"Xây kênh AI"** (`#xay-kenh-ai` / EN `#ai-studio`), mở khi khách có **key Xây kênh (`product: 'xay-kenh'`) đang hoạt động** — cùng điều kiện với mục "Phần mềm xây kênh" (src/lib/account/locked.ts). 5 bước:

1. **Chủ đề**: gõ chủ đề hoặc dán sẵn nội dung (bài viết, ý tưởng). Chọn kiểu video (Tin tức / Review sản phẩm / Kể chuyện / Mẹo hay / Quảng cáo), độ dài (30 / 60 / 90 giây), giọng (Bắc / Nam, nam / nữ).
2. **Kịch bản**: AI viết câu mở đầu (hook), các cảnh (mỗi cảnh 1 câu đọc + từ khóa tìm hình), câu kêu gọi (CTA), chú thích đăng bài + hashtag. Khách sửa được từng cảnh.
3. **Hình & giọng**: mỗi cảnh tự lấy ảnh/clip dọc từ Pexels theo từ khóa, khách đổi hình khác hoặc bấm "Tạo ảnh AI" (tốn lượt). Nghe thử giọng đọc.
4. **Dựng video**: dựng NGAY TRONG TRÌNH DUYỆT của khách (không tốn máy chủ): khung 1080×1920, 30 hình/giây, ảnh chuyển động nhẹ (Ken Burns) hoặc clip, phụ đề cháy chữ Be Vietnam Pro, logo/tên kênh của khách (tùy chọn), nhãn "Nội dung tạo bằng AI" (Luật Trí tuệ nhân tạo 134/2025/QH15). Ra tệp MP4 (H.264 + AAC); trình duyệt không hỗ trợ thì ra WebM.
5. **Đăng**: tải video, chép chú thích + hashtag, nút mở trang đăng của TikTok, YouTube Shorts, Facebook Reels, Instagram Reels, Threads. **Đăng tự động thẳng lên 5 nền tảng** cần từng nền tảng xét duyệt ứng dụng (vài tuần) → làm ở bản 2 song song (nhân viên C nghiên cứu, Chủ tịch nộp hồ sơ).

Mỗi key có hạn mức video/tháng (mặc định 30, quản trị sửa được ở `keys/{kid}.aiQuota`). Hết ngân sách chung 500.000đ/tháng → trạm từ chối, web báo "Hệ thống tạm hết lượt tháng này, liên hệ ADS-Nolimit".

## Kiến trúc

- **Web (Astro, GitHub Pages)**: giao diện + bộ dựng video trình duyệt (WebCodecs + `mp4-muxer@5.2.2`, đã cài ở nhánh gốc).
- **Trạm "ADS-Nolimit Tram Xay Kenh AI"** (Apps Script, tài khoản Google của Chủ tịch, như trạm Trợ lý AI): giữ khóa API trong Thuộc tính tập lệnh (Chủ tịch tự dán), xác minh người dùng, kiểm key + hạn mức + ngân sách, gọi API ngoài:
  - Kịch bản: Claude Haiku (`claude-haiku-5-5`, khóa `ANTHROPIC_API_KEY`, như trạm Trợ lý AI).
  - Giọng: Google Cloud Text-to-Speech (`GOOGLE_TTS_API_KEY`), giọng vi-VN.
  - Ảnh/clip kho: Pexels API (`PEXELS_API_KEY`, miễn phí, phải ghi nguồn).
  - Ảnh AI: Google Imagen qua Gemini API (`GEMINI_API_KEY`; tên mô hình trong `IMAGE_MODEL`, kiểm tên mô hình hiện hành trên tài liệu Google trước khi viết).
- **Firestore**: trạm ghi bằng quyền chủ dự án (OAuth của tập lệnh, như trạm xây kênh), web chỉ đọc.

## Hợp đồng dùng chung (ghi nguyên văn, mọi nhân viên theo đúng)

### Cấu hình web
`src/config/site.ts` có sẵn (nhánh gốc):
```ts
export const aiStudio = { endpoint: (env PUBLIC_XKAI_ENDPOINT ?? '') as string } as const;
```
`endpoint` rỗng → mục Xây kênh AI hiện thông báo "Đang chuẩn bị" (không gọi gì).

### Gọi trạm
`POST endpoint`, header `Content-Type: text/plain;charset=utf-8` (tránh preflight CORS, như Trợ lý AI), thân JSON:
```json
{ "action": "<tên>", "idToken": "<Firebase ID token>", ...tham số }
```
Trả `{ "ok": true, ... }` hoặc `{ "ok": false, "code": "<mã>" , "message"?: "<tiếng Việt cho người dùng>" }`.
Mã lỗi: `auth` (token sai/hết hạn), `nokey` (không có key xay-kenh đang hoạt động), `quota` (hết lượt tháng của key), `budget` (hết ngân sách chung tháng), `bad` (tham số sai), `upstream` (API ngoài lỗi), `off` (thiếu khóa API trong thuộc tính), `busy` (quá nhiều yêu cầu/phút).

| action | tham số | trả về (khi ok) | tính lượt? |
|---|---|---|---|
| `status` | — | `quota: { month: "YYYY-MM", used, limit }`, `ready: { script, tts, stock, aiImage }` (bool từng dịch vụ có khóa chưa), `voices: string[]` (thêm 15/12: mọi giọng trong `VOICES`, vi-VN đứng trước) | không |
| `script` | `topic` (≤ 300 ký tự), `source` (≤ 6000 ký tự, có thể rỗng), `style` ∈ `news, review, story, tips, promo`, `lengthSec` ∈ `30, 60, 90`, `lang` ∈ `vi, en` (thêm 15/12; không gửi = `vi`; giá trị khác → `bad`) | `script: { title, hook, scenes: [{ text, keywords: string[], imagePrompt }], cta, caption, hashtags: string[] }` (3–12 cảnh; `keywords` tiếng Anh để tìm Pexels; `imagePrompt` tiếng Anh cho ảnh AI; title / hook / text / cta / caption / hashtags theo `lang`) | **+1 video** |
| `tts` | `text` (≤ 5000 ký tự), `voice` ∈ `vi-VN-Neural2-A, vi-VN-Neural2-D, vi-VN-Wavenet-A, vi-VN-Wavenet-B, vi-VN-Wavenet-C, vi-VN-Wavenet-D` (danh sách thật kiểm trên tài liệu Google; giữ danh sách trong một hằng `VOICES`); thêm 15/12 giọng tiếng Anh `en-US-Neural2-F/J/C/D, en-US-Wavenet-F/D, en-GB-Neural2-A/B, en-GB-Wavenet-A/B` — `languageCode` gửi Google suy từ tên giọng, `rate` 0.8–1.25 | `audio: "<base64 MP3>"`, `mime: "audio/mpeg"` | không (chỉ tính tiền vào ngân sách) |
| `stock` | `query` (≤ 100), `kind` ∈ `photo, video`, `page` 1–5 | `items: [{ id, kind, src, thumb, width, height, duration?, author, authorUrl, pageUrl }]` dọc ưu tiên (`orientation=portrait`) | không |
| `aiImage` | `prompt` (≤ 1000) | `image: "<base64>"`, `mime` | **+1 lượt ảnh** (hạn mức ảnh riêng, mặc định 60/tháng/key) |

Giới hạn tốc độ: mỗi người 20 yêu cầu/phút, toàn trạm 120/phút.

### Firestore (trạm ghi, khách đọc của mình)
- `aiStudioUsage/{uid}_{YYYY-MM}`: `{ uid, month, videos, images, ttsChars, costVnd, updatedAt }`. Luật: khách đọc được khi `resource.data.uid == request.auth.uid`; admin đọc tất cả; **không ai ghi từ web**.
- `aiStudioBudget/{YYYY-MM}`: `{ month, spentVnd, capVnd, updatedAt }`. Luật: chỉ admin đọc; không ai ghi từ web.
- `keys/{kid}.aiQuota` (số, tùy chọn) và `keys/{kid}.aiImageQuota` (số, tùy chọn): admin sửa được (thêm vào luật ghi key của admin nếu luật hiện chặn trường lạ).

### Bộ dựng video (`src/lib/studio/render.ts`)
```ts
export interface RenderScene { media: { kind: 'image' | 'video'; src: Blob | string }; text: string; }
export interface RenderInput {
  scenes: RenderScene[];
  audio: Blob;                 // MP3 từ trạm
  width?: number; height?: number; fps?: number;   // mặc định 1080, 1920, 30
  brand?: { name?: string; logo?: Blob | string };
  aiLabel?: string;            // mặc định 'Nội dung tạo bằng AI'
  subtitle?: boolean;          // mặc định true
  onProgress?: (p: number) => void;               // 0..1
  signal?: AbortSignal;
}
export interface RenderOutput { blob: Blob; mime: 'video/mp4' | 'video/webm'; durationSec: number; }
export function canRenderMp4(): boolean;
export async function renderVideo(input: RenderInput): Promise<RenderOutput>;
```
Thời lượng mỗi cảnh chia theo độ dài chữ của cảnh, tổng = độ dài âm thanh. Phụ đề: tối đa 2 dòng, ~7 từ/cụm, thời gian chia theo số ký tự trong cảnh.

## Chia việc

| Nhân viên | Việc | Mô hình / nỗ lực | Tệp được sửa | Cấm đụng |
|---|---|---|---|---|
| A | Trạm Apps Script + luật Firestore + bài thử luật | Opus, high (tiền + bảo mật) | `apps-script/xay-kenh-ai/**`, `firestore.rules`, `firebase/test/**` (thêm tệp mới), `docs/superpowers/specs/2026-12-14-tram-xay-kenh-ai.md` | `src/**` |
| B | Bộ dựng video trình duyệt | Opus, high | `src/lib/studio/render.ts`, `src/lib/studio/subtitles.ts`, `e2e/xay-kenh-ai/render-*.cjs`, `public/studio-test/**` (trang thử riêng, không liên kết) | mọi tệp khác |
| C | Giao diện mục "Xây kênh AI" | Opus, medium | `src/lib/account/studio.ts`, `src/components/account/AiStudio.astro`, `src/styles/studio.css`, `src/lib/account/routes.ts` (thêm 1 mục), trang tài khoản (gắn component), `locked.ts` (thêm 'studio' vào điều kiện key xay-kenh), `e2e/xay-kenh-ai/ui-*.cjs` | `src/lib/studio/render.ts` (chỉ import theo hợp đồng; khi chưa có thì tạm dùng hàm giả trong tệp riêng `src/lib/studio/render-stub.ts`), `firestore.rules`, `apps-script/**` |
| D | Nghiên cứu đăng tự động 5 nền tảng | Sonnet, medium | chỉ ghi báo cáo `docs/superpowers/specs/2026-12-14-dang-tu-dong-5-nen-tang.md` | mã |

Người kiểm độc lập: trạm + luật → **Fable high** (tiền, bảo mật); giao diện + bộ dựng → **Opus high** (không Fable, theo quy tắc 13/12).

## Ràng buộc chung
- Không đẩy web thật, không tạo tài khoản thật, không đọc `.env`, không nhập khóa/mật khẩu, không cài thêm thư viện (đã có `mp4-muxer`), không xin duyệt thay Tổng giám đốc.
- Chữ trên web: tiếng Việt có dấu, gọi khách là "bạn", không cam kết doanh thu/lượt xem, không ghi giá.
- Theo `DESIGN.md` (màu, chữ Be Vietnam Pro, nút, thẻ). Giao diện tối và sáng, điện thoại 390 và máy tính 1440, không tràn ngang.
- Commit sau mỗi mục, thông điệp tiếng Việt không dấu, kết bằng dòng `Co-Authored-By`.
- Báo cáo: commit, từng bài thử ĐẠT/KHÔNG kèm bằng chứng, điều chưa kiểm được, chỗ làm khác kế hoạch.

## Điểm người kiểm phải soi
1. Trạm: xác minh ID token thật (Google identitytoolkit `accounts:lookup`), không tin `uid` gửi lên; key phải đúng `uid` + `product == 'xay-kenh'` + `status == 'active'`.
2. Chốt ngân sách: trừ TRƯỚC khi gọi API tốn tiền (ước tính trần), hoàn lại phần thừa sau; hai yêu cầu cùng lúc không vượt trần (LockService).
3. Không lộ khóa API trong phản hồi, nhật ký, thông báo lỗi.
4. Luật: khách không đọc được usage của người khác, không ghi được usage/budget/aiQuota.
5. Bộ dựng: không treo tab khi video dài, hủy được giữa chừng, giải phóng bộ nhớ (close VideoFrame/AudioData), Safari không hỗ trợ AudioEncoder → đường dự phòng.
