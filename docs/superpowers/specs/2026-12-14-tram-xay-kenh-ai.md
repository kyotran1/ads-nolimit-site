# Trạm "Xây kênh AI" — thiết kế ngắn (14/12/2026)

Mã: `apps-script/xay-kenh-ai/` (Code.gs, appsscript.json, README.md, test/). Hợp đồng với web: `docs/superpowers/plans/2026-12-14-xay-kenh-ai-web.md`. Luật: `firestore.rules` (`aiStudioUsage`, `aiStudioBudget`, `keys.aiQuota/aiImageQuota`).

## Luồng một yêu cầu

```
web (POST text/plain, {action, idToken, ...})
 → kiểm dạng (sai → bad; chưa đếm, chưa gọi mạng)
 → đếm toàn trạm 120/phút (CacheService, trong khóa ngắn) → busy
 → xác minh idToken: đọc aud/exp trong JWT (sai dự án / hết hạn → auth ngay),
   rồi identitytoolkit accounts:lookup (web API key công khai) → localId = uid; nhớ 5 phút theo SHA-256 của token
 → đếm mỗi người 20/phút → busy
 → key: Firestore runQuery keys where uid == uid → lọc product == 'xay-kenh', status == 'active', expiresAt (nếu có) còn hạn;
   hạn mức = max aiQuota (mặc định 30), max aiImageQuota (mặc định 60); nhớ 60 giây (không có key: 30 giây) → nokey
 → action:
   status : đọc aiStudioUsage/{uid}_{tháng} → quota + ready (từng dịch vụ có khóa chưa)
   stock  : Pexels (không tốn ngân sách), nhớ kết quả 6 giờ, ≤ 180 lần gọi Pexels/giờ toàn trạm
   script / tts / aiImage (tốn tiền):
     1. thiếu khóa → off
     2. KHÓA (LockService) → đọc usage + budget → kiểm hạn mức (quota) và spent + TRẦN ≤ cap (budget)
        → ghi usage (+1 video / +1 ảnh / +ký tự) và budget (+TRẦN), ghi có điều kiện updateTime → NHẢ KHÓA
     3. gọi API ngoài (KHÔNG giữ khóa)
     4. KHÓA → ghi điều chỉnh: budget += (thật − trần), usage hoàn lượt nếu lỗi → NHẢ KHÓA
```

Vì bước 2 cộng TRẦN vào `spentVnd` trước khi nhả khóa, yêu cầu thứ hai chạy song song luôn thấy phần đã giữ của yêu cầu thứ nhất → tổng không vượt `capVnd` (bài thử "hai yêu cầu cùng lúc sát trần"). Điều chỉnh lỗi → giữ nguyên phần trần (tính dư, an toàn).

Trần từng loại (VND, làm tròn lên):
- `script`: 2 lần gọi × (số byte UTF-8 của lời nhắc + 300 token × $0.10/MTok + 4.000 token ra × $0.50/MTok). Số token luôn ≤ số byte nên trần không thể thấp hơn thật. Thực tế ≈ 120–170đ / lần.
- `tts`: số ký tự gửi × giá loại giọng (biết trước chính xác).
- `aiImage`: (byte lời nhắc + 300) × giá vào + 4.000 token ra × giá ra của mô hình (≈ 3.100đ với Nano Banana 2.1); thật = theo `usageMetadata`, không dưới giá một ảnh.

## Giá dùng (USD, tra 14/12/2026; tỉ giá hằng `VND_PER_USD` = 26.000)

| Dịch vụ | Giá | Nguồn |
|---|---|---|
| Claude Haiku 5.5 (`claude-haiku-5-5`) | vào $0.10/MTok, ra $0.50/MTok (prompt ≤ 100K token; trên 100K: $0.50 / $2.50) | platform.claude.com/docs/en/about-claude/pricing |
| Google Cloud TTS | Neural2 $16 / 1 triệu ký tự, WaveNet $4 / 1 triệu ký tự (bỏ qua phần miễn phí) | cloud.google.com/text-to-speech/pricing |
| Ảnh AI `gemini-nano-banana-2.1` (mặc định) | vào $1.50/MTok, ra ảnh $30/MTok = $0.0336/ảnh 1K; không có gói miễn phí | ai.google.dev/gemini-api/docs/pricing |
| Pexels | miễn phí (200 lần/giờ, 20.000/tháng; phải ghi nguồn) | pexels.com/api |

Imagen 4 trên Gemini API đã **ngừng 17/8/2026** (trang mô hình Imagen của Google) → dùng mô hình ảnh Gemini "Nano Banana 2.1" qua `generateContent`, tỉ lệ `9:16`, cỡ `1K`. Đổi mô hình bằng thuộc tính `IMAGE_MODEL`; mô hình ngoài bảng giá được tính theo giá đắt nhất (`gemini-3-pro-image`, $120/MTok ra).

## Chi phí ước tính một video 60 giây

| Phần | Giả định | Chi phí |
|---|---|---|
| Kịch bản | ~1.500 token vào, ~1.200 token ra (có tư liệu dài: ~4.000 / 1.500) | ~20–30đ |
| Giọng đọc | ~165 từ ≈ 750 ký tự, đọc 1 lần | Neural2 ~312đ; WaveNet ~78đ |
| Hình kho Pexels | 8 cảnh | 0đ |
| **Tổng (hình kho, giọng Neural2)** | | **~350đ** (đọc lại 2 lần: ~670đ) |
| Thêm ảnh AI | mỗi ảnh 1K | ~876đ / ảnh; 8 cảnh đều ảnh AI: ~7.000đ |

Ngân sách 500.000đ/tháng ≈ 1.400 video dùng hình kho, hoặc ≈ 68 video toàn ảnh AI (8 ảnh).

## Giới hạn

- Mỗi người 20 yêu cầu/phút, toàn trạm 120/phút; Pexels ≤ 180 lần gọi/giờ (kết quả nhớ 6 giờ).
- Mỗi key / tháng (giờ Việt Nam): `aiQuota` video (mặc định 30), `aiImageQuota` ảnh AI (mặc định 60), và **trần ký tự giọng đọc = aiQuota × 6.000** (thêm so với kế hoạch — xem dưới). Chi phí tối đa một key mặc định/tháng: kịch bản < 5.000đ + giọng ≤ 74.880đ (Neural2) + ảnh ≤ ~52.600đ ≈ **132.000đ** → 4 khách dùng hết mức có thể làm cạn 500.000đ; khi đó trạm trả `budget` cho mọi người tới hết tháng. Muốn chặt hơn: giảm `aiQuota` / `aiImageQuota` từng key hoặc tăng `BUDGET_VND`.
- Đầu vào: chủ đề ≤ 300, tư liệu ≤ 6.000, văn bản đọc ≤ 5.000, từ khóa kho ≤ 100, mô tả ảnh ≤ 1.000 ký tự; thân yêu cầu ≤ 64 KB.
- Văn bản đọc > 4.500 byte UTF-8 (giới hạn Google 5.000 byte/lần) được chia theo câu (rồi dấu phẩy / khoảng trắng / ký tự) và nối byte MP3.
- Kịch bản kiểm khuôn: 3–12 cảnh; mỗi cảnh có `text`, 1–5 `keywords` ASCII (tiếng Anh), `imagePrompt`; `title`, `hook`, `cta`, `caption`, `hashtags` (thêm `#`, bỏ dấu cách). Sai khuôn → gọi lại 1 lần → vẫn sai thì `upstream` và hoàn lượt (chi phí token thật vẫn tính).
- Lời nhắc: tiếng Việt tự nhiên, không bịa số liệu, không cam kết kết quả, không nội dung vi phạm chính sách 5 nền tảng; tư liệu của khách bọc trong `<tu_lieu>` và được dặn là dữ liệu, không phải lệnh.
- Khóa API chỉ trong Thuộc tính tập lệnh; gửi bằng header (`x-api-key`, `X-Goog-Api-Key`, `x-goog-api-key`, `Authorization`), không nằm trong URL. Phản hồi không bao giờ chép lời báo lỗi của API ngoài; nhật ký chỉ ghi mã HTTP + mã trạng thái dạng HẰNG_SỐ, qua bộ lọc che khóa.

## Khác kế hoạch

1. **Ảnh AI không dùng Imagen** (đã ngừng trên Gemini API) → `gemini-nano-banana-2.1` qua `generateContent`. Hợp đồng web không đổi (`image`, `mime`).
2. **Trần ký tự giọng đọc mỗi key** (`aiQuota × 6.000`/tháng, trả `quota`): kế hoạch để `tts` không tính lượt, nhưng không có trần thì một tài khoản gọi 20 lần/phút × 5.000 ký tự Neural2 làm cạn 500.000đ trong ~12 phút.
3. `status` trả thêm `images {used, limit}` và `ttsChars {used, limit}` (trường thêm, không đổi trường cũ).
4. Ảnh bị bộ lọc an toàn của Google chặn → `bad` kèm lời nhắn đổi mô tả (không phải `upstream`), hoàn lượt ảnh.
5. Key có trường `expiresAt` (hiện chưa có trên web) mà đã qua → coi như không có key (chuẩn bị sẵn cho key có hạn).
