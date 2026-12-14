# Trạm "Xây kênh AI" — thiết kế ngắn (14/12/2026)

Mã: `apps-script/xay-kenh-ai/` (Code.gs, appsscript.json, README.md, test/). Hợp đồng với web: `docs/superpowers/plans/2026-12-14-xay-kenh-ai-web.md`. Luật: `firestore.rules` (`aiStudioUsage`, `aiStudioBudget`, `keys.aiQuota/aiImageQuota`).

## Luồng một yêu cầu

```
web (POST text/plain, {action, idToken, ...})
 → kiểm dạng (sai → bad; chưa đếm, chưa gọi mạng)
 → xác minh idToken: đọc aud/exp trong JWT (sai dự án / hết hạn → auth ngay); token đã nhớ (SHA-256, ≤ 5 phút) → uid;
   token Google đã từ chối → auth (nhớ, không gọi lại); token mới: claims.sub phải nằm trong danh sách uid có key
   xay-kenh đang hoạt động (1 runQuery, nhớ 5 phút, chia khóa cache) — không có → nokey ngay, không đếm, không gọi mạng;
   lần Google từ chối ≤ 5/phút/uid, ≤ 60/phút toàn trạm → busy;
   rồi identitytoolkit accounts:lookup (web API key công khai) → localId phải = sub
 → đếm mỗi người 20/phút → busy, RỒI toàn trạm 120/phút → busy (CacheService, không khóa)
 → key: Firestore runQuery keys where uid == uid → lọc product == 'xay-kenh', status == 'active', expiresAt (nếu có) còn hạn;
   hạn mức = max aiQuota (mặc định 30), max aiImageQuota (mặc định 20), max aiCostVnd (không có → KEY_COST_VND → 60.000đ);
   nhớ 60 giây (không có key: 30 giây) → nokey
 → action:
   status : đọc aiStudioUsage/{uid}_{tháng} → quota + ready (từng dịch vụ có khóa chưa)
   stock  : Pexels (không tốn ngân sách), nhớ kết quả 6 giờ, ≤ 40 lần gọi Pexels/giờ mỗi người, ≤ 180/giờ toàn trạm
   script / tts / aiImage (tốn tiền):
     1. thiếu khóa → off
     2. KHÓA (LockService) → đọc usage + budget → kiểm hạn mức (quota: lượt, ký tự, fails < aiQuota×3,
        costVnd + TRẦN ≤ trần key) và spent + over + TRẦN ≤ cap (budget)
        → ghi usage (+1 video / +1 ảnh / +ký tự) và budget (+TRẦN), ghi có điều kiện updateTime → NHẢ KHÓA
     3. gọi API ngoài (KHÔNG giữ khóa)
     4. KHÓA → ghi điều chỉnh: hoàn phần thừa trừ vào spentVnd; phần vượt (cap hoặc chỗ đã giữ) → overVnd (không bị
        lần ghi sau xóa) và overTotalVnd (cộng dồn),
        usage hoàn lượt nếu lỗi, fails +1 nếu thất bại có tốn tiền → NHẢ KHÓA
   "thật" khi lỗi: 4xx rõ ràng → 0; lỗi mạng / hết giờ / 5xx → giữ trần (Claude: trần một lần gọi; TTS: đoạn đã gửi)
```

Vì bước 2 cộng TRẦN vào `spentVnd` trước khi nhả khóa, yêu cầu thứ hai chạy song song luôn thấy phần đã giữ của yêu cầu thứ nhất → tổng không vượt `capVnd` (bài thử "hai yêu cầu cùng lúc sát trần"). Điều chỉnh lỗi → giữ nguyên phần trần (tính dư, an toàn).

Trần từng loại (VND, làm tròn lên):
- `script`: 2 lần gọi × (số byte UTF-8 của lời nhắc + 300 token × $0.10/MTok + 8.000 token ra × $0.50/MTok). Số token luôn ≤ số byte nên trần không thể thấp hơn thật. Trần ≈ 225–275đ / lần (thật ~20–30đ). Claude gửi `thinking: {type: 'disabled'}` (Haiku 5.5 mặc định bật suy nghĩ); `stop_reason: 'max_tokens'` → không gọi lại, `upstream`.
- `tts`: số ký tự gửi × giá loại giọng (biết trước chính xác).
- `aiImage`: (byte lời nhắc + 300) × giá vào + **4.000 token ra** × giá ra (≈ 3.100đ với Nano Banana 2.1; quyết định của Tổng giám đốc 14/12). Google trả quá 4.000 token ra (mô hình cho tới 32.768) → vẫn giao ảnh, phần vượt chỗ đã giữ ghi `overVnd`, tính vào `usage.costVnd`, +1 `fails`, +1 `imageOvers`; key vượt 2 lần/tháng → ảnh AI `quota` tới hết tháng; thật = theo `usageMetadata` (token ảnh $30/MTok, chữ + suy nghĩ $7,50/MTok khi tách được theo modality, không thì giá ảnh), không dưới giá một ảnh. Chỉ xin `responseModalities: ['IMAGE']`. Đã nhận HTTP 200 thì không hoàn lượt ảnh (trừ bị chặn từ lời nhắc với ≤ 50 token ra).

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

- Mỗi người 20 yêu cầu/phút (đếm trước), toàn trạm 120/phút (đếm sau); token chưa xác minh chỉ được gọi Google khi sub có key, lần bị từ chối ≤ 5/phút/uid và ≤ 60/phút toàn trạm; không đếm trong Thuộc tính tập lệnh; ảnh AI ≤ 1 yêu cầu đang chạy / người (tự nhả sau 2 phút); Pexels ≤ 40 lần gọi/giờ mỗi người, ≤ 180/giờ toàn trạm (kết quả nhớ 6 giờ). Apps Script: ≤ 30 lần chạy đồng thời chung cả tài khoản Google.
- Mỗi key / tháng (giờ Việt Nam): `aiQuota` video (mặc định 30), `aiImageQuota` ảnh AI (mặc định 20), trần ký tự giọng đọc = aiQuota × 6.000, **trần chi phí** `aiCostVnd` (mặc định 60.000đ, đổi bằng `KEY_COST_VND`), **trần lần thất bại có tốn tiền** = aiQuota × 3. Chi phí một key mặc định/tháng: **60.000đ** đã giữ chỗ, cộng tối đa 1 lần ảnh vượt 4.000 token (tệ nhất ≈ 22.500đ, ghi `overVnd`; sau lần vượt đầu, giữ chỗ theo 32.768 token) → ngân sách 500.000đ chịu được khoảng 6–8 khách dùng hết mức; `spentVnd` không bao giờ vượt `capVnd`.
- `BUDGET_VND` / `KEY_COST_VND`: bỏ `.`, `,`, khoảng trắng; sai định dạng → 0 (đóng việc tốn tiền) + nhật ký.
- Clip Pexels: chọn mp4 dọc gần 720p nhất (cạnh ngắn 540–1080), ưu tiên ≤ 30 hình/giây; không có thì tệp nhỏ nhất có cạnh ngắn ≥ 540 (nhẹ bộ nhớ khi dựng trên điện thoại).
- Đầu vào: chủ đề ≤ 300, tư liệu ≤ 6.000, văn bản đọc ≤ 5.000, từ khóa kho ≤ 100, mô tả ảnh ≤ 1.000 ký tự; thân yêu cầu ≤ 64 KB.
- Văn bản đọc > 4.500 byte UTF-8 (giới hạn Google 5.000 byte/lần) được chia theo câu (rồi dấu phẩy / khoảng trắng / ký tự) và nối byte MP3.
- Kịch bản kiểm khuôn: 3–12 cảnh; mỗi cảnh có `text`, 1–5 `keywords` ASCII (tiếng Anh), `imagePrompt`; `title`, `hook`, `cta`, `caption`, `hashtags` (thêm `#`, bỏ dấu cách). Sai khuôn → gọi lại 1 lần → vẫn sai thì `upstream` và hoàn lượt (chi phí token thật vẫn tính).
- Lời nhắc: tiếng Việt tự nhiên, không bịa số liệu, không cam kết kết quả, không nội dung vi phạm chính sách 5 nền tảng; chủ đề bọc trong `<chu_de>`, tư liệu trong `<tu_lieu>` (thẻ trong nội dung khách bị gỡ) và được dặn là dữ liệu, không phải lệnh.
- Khóa API chỉ trong Thuộc tính tập lệnh; gửi bằng header (`x-api-key`, `X-Goog-Api-Key`, `x-goog-api-key`, `Authorization`), không nằm trong URL. Phản hồi không bao giờ chép lời báo lỗi của API ngoài; nhật ký chỉ ghi mã HTTP + mã trạng thái dạng HẰNG_SỐ, qua bộ lọc che khóa và bỏ phần truy vấn của URL (từ khóa khách). `doGet` công khai chỉ trả `{"ok":true}`.

## Khác kế hoạch

1. **Ảnh AI không dùng Imagen** (đã ngừng trên Gemini API) → `gemini-nano-banana-2.1` qua `generateContent`. Hợp đồng web không đổi (`image`, `mime`).
2. **Trần ký tự giọng đọc mỗi key** (`aiQuota × 6.000`/tháng, trả `quota`): kế hoạch để `tts` không tính lượt, nhưng không có trần thì một tài khoản gọi 20 lần/phút × 5.000 ký tự Neural2 làm cạn 500.000đ trong ~12 phút.
3. `status` trả thêm `images {used, limit}` và `ttsChars {used, limit}` (trường thêm, không đổi trường cũ).
4. Ảnh bị bộ lọc an toàn của Google chặn → `bad` kèm lời nhắn đổi mô tả (không phải `upstream`); chỉ hoàn lượt ảnh khi bị chặn từ lời nhắc với rất ít token, vẫn tính tiền thật và tính `fails`.
5. Key có trường `expiresAt` (hiện chưa có trên web) mà đã qua → coi như không có key (chuẩn bị sẵn cho key có hạn).
7. **Sau kiểm lại lần 2 (14/12):** lọc token bằng danh sách uid có key trước khi gọi Google (bỏ trần ngày trong Thuộc tính); một lần `getProperties()` sau khi yêu cầu hợp lệ; ảnh AI 1 yêu cầu/người cùng lúc (`aiStudioUsage.imageBusyUntil`); `aiStudioBudget.overTotalVnd`; `parseVnd` từ chối phần thập phân; `status.cost {used, limit}`; mặc định `KEY_COST_VND` 60.000đ.
6. **Sau kiểm độc lập (14/12):** trường mới `aiStudioUsage.fails`, `aiStudioBudget.overVnd`, `keys.aiCostVnd`; mặc định `aiImageQuota` 20; thuộc tính mới `KEY_COST_VND`. Trường thêm, hợp đồng web cũ không đổi.
