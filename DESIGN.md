---
version: alpha
name: ADS-Nolimit
description: Hệ giao diện của ADS-Nolimit (web ads-nolimit.agency, trang Tài khoản, phần mềm và hình bài đăng). Nền tối màu đen, màu lấy từ gradient logo vô cực tím → xanh dương → xanh ngọc → xanh lá, nhấn vàng.
colors:
  brand-violet: "#4800A8"
  brand-blue: "#1800F0"
  brand-teal: "#189090"
  brand-green: "#00D878"
  brand-sun: "#EED65A"
  primary: "#00D878"
  primary-hover: "#34F0A2"
  on-primary: "#03140B"
  secondary: "#EED65A"
  secondary-hover: "#F5E283"
  on-secondary: "#15130A"
  dark:
    background: "#050507"
    background-deep: "#000000"
    surface: "#0E0F14"
    surface-raised: "#16181F"
    outline: "#24262F"
    outline-strong: "#3C3F4D"
    on-surface: "#F3F4F8"
    on-surface-muted: "#B4B7C6"
    on-surface-subtle: "#9094A6"
    link: "#2EE89A"
    ink-violet: "#A58CFF"
    ink-blue: "#8592FF"
    ink-teal: "#3FD0C2"
    ink-green: "#2EE89A"
    ink-sun: "#EED65A"
    focus: "#EED65A"
  light:
    background: "#F6F7FB"
    background-deep: "#EEF0F7"
    surface: "#FFFFFF"
    surface-raised: "#F1F3FA"
    outline: "#DFE3F0"
    outline-strong: "#C7CDE3"
    on-surface: "#0D1230"
    on-surface-muted: "#3F466B"
    on-surface-subtle: "#50577C"
    link: "#08703F"
    ink-violet: "#5A2FD0"
    ink-blue: "#2F3BD6"
    ink-teal: "#08665E"
    ink-green: "#08703F"
    ink-sun: "#6F5200"
    focus: "#5A2FD0"
typography:
  headline-xl:
    fontFamily: Be Vietnam Pro
    fontSize: 58px
    fontWeight: 800
    lineHeight: 1.12
    letterSpacing: -0.032em
  headline-lg:
    fontFamily: Be Vietnam Pro
    fontSize: 42px
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: -0.026em
  headline-md:
    fontFamily: Be Vietnam Pro
    fontSize: 24px
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: -0.014em
  headline-sm:
    fontFamily: Be Vietnam Pro
    fontSize: 19px
    fontWeight: 700
    lineHeight: 1.35
  body-lg:
    fontFamily: Be Vietnam Pro
    fontSize: 19px
    fontWeight: 400
    lineHeight: 1.6
  body-md:
    fontFamily: Be Vietnam Pro
    fontSize: 17px
    fontWeight: 400
    lineHeight: 1.65
  body-sm:
    fontFamily: Be Vietnam Pro
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.6
  label-md:
    fontFamily: Be Vietnam Pro
    fontSize: 16px
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: -0.005em
  label-sm:
    fontFamily: Be Vietnam Pro
    fontSize: 13px
    fontWeight: 600
    lineHeight: 1.6
rounded:
  xs: 4px
  sm: 10px
  md: 14px
  lg: 20px
  xl: 28px
  control: 12px
  full: 999px
spacing:
  gutter-mobile: 16px
  gutter-tablet: 24px
  gutter-desktop: 40px
  container: 1152px
  measure: 640px
  section-min: 64px
  section-max: 112px
  section-tight-min: 44px
  section-tight-max: 72px
  head-gap-min: 32px
  head-gap-max: 52px
  card-padding-min: 20px
  card-padding-max: 28px
  control-gap: 12px
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease
  card-hover:
    duration: 200ms
    delay: 0ms
    timingFunction: ease
  reveal:
    duration: 700ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0.7, 0.2, 1)
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.control}"
    padding: 11px 21px
    height: 48px
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-secondary:
    backgroundColor: "{colors.dark.surface}"
    textColor: "{colors.dark.on-surface}"
    typography: "{typography.label-md}"
    rounded: "{rounded.control}"
    padding: 11px 21px
    height: 48px
  button-sun:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.on-secondary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.control}"
    padding: 11px 21px
    height: 48px
  button-sun-hover:
    backgroundColor: "{colors.secondary-hover}"
  button-small:
    typography: "{typography.label-md}"
    rounded: "{rounded.sm}"
    padding: 7px 15px
    height: 40px
  card:
    backgroundColor: "{colors.dark.surface}"
    textColor: "{colors.dark.on-surface}"
    rounded: "{rounded.lg}"
    padding: 28px
  tag:
    textColor: "{colors.dark.on-surface-muted}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
    padding: 2px 10px
  icon-tile:
    textColor: "{colors.dark.ink-teal}"
    rounded: "{rounded.control}"
    size: 44px
  icon-tile-large:
    rounded: "{rounded.md}"
    size: 52px
---

# DESIGN.md — ADS-Nolimit

Tệp này là chuẩn giao diện của ADS-Nolimit, dùng làm tài liệu tham chiếu khi làm bất kỳ thứ gì có giao diện: trang web, trang Tài khoản, phần mềm, hình bài đăng. Số trong khối đầu tệp là số chuẩn; phần chữ bên dưới giải thích cách dùng.

Nguồn: lấy từ giao diện đang chạy của web `ads-nolimit.agency` (tệp `src/styles/global.css`, bản ngày 13/12/2026). Khi `global.css` đổi thì sửa tệp này theo; khi làm giao diện mới thì dùng biến CSS có sẵn (cột "Biến CSS" bên dưới), không gõ lại mã màu.

## Overview

**Cá tính:** công nghệ, gọn, đáng tin. ADS-Nolimit bán dịch vụ quảng cáo và công cụ AI cho cá nhân, doanh nghiệp Việt Nam, nên giao diện phải cho cảm giác "làm được việc": số liệu rõ, nút rõ, ít trang trí.

**Nhận diện:**

- Nền **tối màu đen** (đen trung tính, không ám xanh) là mặc định từ 13/12/2026. Có giao diện sáng (người dùng tự bật); trang Quản trị và trang ngoại tuyến luôn tối.
- Màu lấy từ **gradient logo vô cực**: tím → xanh dương → xanh ngọc → xanh lá. Gradient chỉ dùng cho điểm nhấn (chữ tiêu đề nổi bật, viền, mảng nền mờ), không tô cả khối lớn.
- **Xanh lá** là màu hành động chính (nút chính, đường dẫn). **Vàng** là điểm nhấn thứ hai, dùng tiết kiệm.
- Một họ chữ duy nhất: **Be Vietnam Pro** (hiển thị đúng dấu tiếng Việt).
- Thiết kế cho **điện thoại trước** (màn 390px), rồi mới tới máy tính 1440px.

## Colors

Mỗi màu có hai bản: `dark` (mặc định) và `light`. Dùng đúng vai trò, không chọn màu theo cảm tính.

| Vai trò | Token | Tối | Sáng | Biến CSS |
|---|---|---|---|---|
| Nền trang | `background` | `#050507` | `#F6F7FB` | `--bg` |
| Nền dải nổi, chân trang | `background-deep` | `#000000` | `#EEF0F7` | `--bg-deep` |
| Nền thẻ | `surface` | `#0E0F14` | `#FFFFFF` | `--surface` |
| Nền thẻ lồng trong thẻ | `surface-raised` | `#16181F` | `#F1F3FA` | `--surface-2` |
| Viền mảnh | `outline` | `#24262F` | `#DFE3F0` | `--line` |
| Viền nút, viền khi rê chuột | `outline-strong` | `#3C3F4D` | `#C7CDE3` | `--line-strong` |
| Chữ chính | `on-surface` | `#F3F4F8` | `#0D1230` | `--text` |
| Chữ phụ (mô tả) | `on-surface-muted` | `#B4B7C6` | `#3F466B` | `--text-2` |
| Chữ ghi chú | `on-surface-subtle` | `#9094A6` | `#50577C` | `--text-3` |
| Đường dẫn | `link` | `#2EE89A` | `#08703F` | `--green-ink` |
| Viền khi chọn bằng bàn phím | `focus` | `#EED65A` | `#5A2FD0` | `--focus` |

**Màu thương hiệu** (giống nhau ở cả hai giao diện, dùng làm mảng màu, viền, gradient — không dùng làm màu chữ):

| Tên | Mã | Biến CSS |
|---|---|---|
| Tím | `#4800A8` | `--violet` |
| Xanh dương | `#1800F0` | `--blue` |
| Xanh ngọc | `#189090` | `--teal` |
| Xanh lá (màu hành động chính) | `#00D878` | `--green` |
| Vàng | `#EED65A` | `--sun` |

**Chữ có màu** phải dùng bản "ink" (`ink-violet`, `ink-blue`, `ink-teal`, `ink-green`, `ink-sun`; biến CSS `--violet-ink`, `--blue-ink`, `--teal-ink`, `--green-ink`, `--sun-ink`), vì màu thương hiệu gốc quá tối trên nền tối và quá chói trên nền sáng.

**Gradient:**

- Gradient thương hiệu: `linear-gradient(100deg, #4800A8 0%, #1800F0 34%, #189090 68%, #00D878 100%)` (`--grad`).
- Gradient cho chữ trên nền tối: `linear-gradient(100deg, #B49DFF 0%, #8F9BFF 38%, #3FD0C2 70%, #2EE89A 100%)` (`--grad-ink`); nền sáng dùng bản đậm trong `global.css`.

**Tương phản** (đo lại ngày 13/12/2026 sau khi đổi nền đen; chuẩn WCAG AA cần 4,5:1 cho chữ thường), giao diện tối: chữ chính 16,1–18,5:1; chữ phụ 8,9–10,2:1; chữ ghi chú 5,9–6,8:1; mọi màu chữ "ink" từ 6,4:1 trở lên; nút chính 10,0:1. Giao diện sáng không đổi.

## Typography

Một họ chữ: **Be Vietnam Pro**, bốn độ đậm 400 / 600 / 700 / 800. Chữ dự phòng: `system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif`.

| Token | Dùng cho | Máy tính | Điện thoại | Đậm | Biến CSS |
|---|---|---|---|---|---|
| `headline-xl` | Tiêu đề trang (h1) | 58px | 36px | 800 | `--step-4` |
| `headline-lg` | Tiêu đề mục (h2) | 42px | 28px | 700 | `--step-3` |
| `headline-md` | Tiêu đề thẻ (h3) | 24px | 20px | 700 | `--step-2` |
| `headline-sm` | Tiêu đề nhỏ (h4) | 19px | 17px | 700 | `--step-1` |
| `body-lg` | Đoạn mở đầu mục | 19px | 17px | 400 | `--step-1` |
| `body-md` | Chữ thường | 17px | 16px | 400 | `--step-0` |
| `body-sm` | Ghi chú | 14px | 14px | 400 | `--step--1` |
| `label-md` | Chữ trên nút | 16px | 16px | 700 | — |
| `label-sm` | Chữ trên nhãn | 13px | 13px | 600 | — |

Quy tắc:

- Cỡ chữ co giãn theo bề rộng màn hình bằng `clamp()`; số trong khối đầu tệp là cỡ trên máy tính.
- Tiêu đề: khoảng cách chữ âm nhẹ, xuống dòng cân (`text-wrap: balance`). Đoạn văn: dòng không dài quá 640px.
- Chữ thường không nhỏ hơn 16px trên điện thoại. Không viết cả câu bằng chữ in hoa.
- Số tiền viết kiểu Việt Nam: `11.809.558đ`.

## Layout

- **Khung trang:** rộng tối đa 1152px, căn giữa. Lề hai bên: 16px (điện thoại), 24px (từ 640px), 40px (từ 1024px).
- **Mốc bề rộng:** 480 / 640 / 768 / 960 / 1024px. Kiểm giao diện ở 390px và 1440px trước khi báo xong; không được cuộn ngang.
- **Nhịp dọc:** mỗi mục cách nhau 64–112px (`--section-y`), mục gọn 44–72px (`--section-y-tight`). Đầu mục (tiêu đề + mô tả) rộng tối đa 736px, cách nội dung 32–52px.
- **Thanh đầu trang** cao 64px (điện thoại), 72px (máy tính). Trên điện thoại có **thanh liên hệ nổi** cao 64px ở đáy màn hình: nội dung và nút không được nằm dưới thanh này.
- **Vùng bấm** trên điện thoại cao ít nhất 48px (nút nhỏ 40px).

## Elevation & Depth

Chiều sâu tạo bằng **nền và viền**, bóng đổ dùng rất ít:

- Thẻ thường: nền `surface` + viền `outline` 1px, **không bóng**.
- Thẻ là đường dẫn, khi rê chuột: viền `outline-strong`, nhấc lên 2px, bóng `0 24px 48px -18px rgb(0 0 0 / 0.6)` (`--shadow-lg`).
- Khối nổi bật (ảnh đầu trang, sân khấu 3D): quầng sáng xanh `0 30px 70px -35px rgb(24 0 240 / 0.55)` (`--shadow-glow`).
- Dải nền nổi (`.section--raise`): nền `background-deep`, viền mảnh trên dưới, một quầng tím rất nhạt ở góc.
- Nút chính có bóng xanh lá nhẹ bên dưới và một vệt sáng mảnh ở mép trên.

## Shapes

| Dùng cho | Bo góc | Biến CSS |
|---|---|---|
| Khối lớn (ảnh đầu trang, khung thiết bị) | 28px | `--r-xl` |
| Thẻ | 20px | `--r-lg` |
| Khối vừa, ô icon lớn | 14px | `--r-md` |
| Nút, ô icon | 12px | — |
| Nút nhỏ, mục nhỏ | 10px | `--r-sm` |
| Nhãn | 999px (viên thuốc) | — |
| Viền khi chọn bằng bàn phím | 4px | — |

Icon là nét vẽ (SVG), nằm trong **ô icon** vuông 44px (lớn 52px) có nền và viền cùng tông màu với icon.

## Motion & Micro-interaction

- **Đổi trạng thái** (rê chuột, bấm): 150ms, `ease`. Nút khi bấm lún xuống 1px.
- **Thẻ đường dẫn** khi rê chuột: 200ms, nhấc lên 2px.
- **Hiện dần khi cuộn:** 700ms, trượt lên 18px, `cubic-bezier(0.2, 0.7, 0.2, 1)`; không có JavaScript thì nội dung hiện ngay.
- **Tôn trọng `prefers-reduced-motion`:** người dùng tắt chuyển động thì mọi hiệu ứng dừng.
- Chuyển động chỉ để báo "bấm được" và "vừa đổi gì". Không chạy lặp vô hạn ở vùng đọc chữ, không tự phát video có tiếng, không làm chậm trang trên điện thoại.

## Voice & Content Strategy

- Gọi khách là **"bạn"**. Câu ngắn, nói thẳng việc khách nhận được.
- Tiếng Việt là chính; trang tiếng Anh (`/en/`) cùng nội dung. Thuật ngữ tiếng Anh lần đầu xuất hiện kèm giải thích tiếng Việt.
- **Không cam kết** doanh thu, số đơn, kết quả quảng cáo. Không ghi giá khi giá đó chưa công khai trên web.
- Tính năng chưa có ghi rõ "Sắp có"; không viết như đã có.
- Số điện thoại, Zalo, email, fanpage **chỉ lấy từ** `src/config/site.ts`; không gõ tay vào trang.
- Chữ trên nút là động từ chỉ việc sẽ xảy ra: "Tư vấn miễn phí qua Zalo", "Cấp key", "Làm mới".

## Components

Lớp CSS có sẵn trong `src/styles/global.css` — dùng lại, không viết kiểu mới cho cùng một việc.

- **Nút chính** (`.btn.btn-primary`, token `button-primary`): nền xanh lá `#00D878`, chữ `#03140B`, cao 48px, bo 12px. **Mỗi màn hình chỉ một nút chính.**
- **Nút phụ** (`.btn`, token `button-secondary`): nền gần trong suốt, viền `outline-strong`, chữ màu chữ chính.
- **Nút chữ** (`.btn.btn-ghost`): không nền, không viền; cho việc ít quan trọng.
- **Nút vàng** (`.btn.btn-sun`, token `button-sun`): nền `#EED65A`, chữ `#15130A`; chỉ dùng cho lời mời đặc biệt, không đặt cạnh nút chính.
- **Nút nhỏ** (`.btn-sm`, token `button-small`): cao 40px, bo 10px; dùng trong bảng và thanh công cụ.
- **Thẻ** (`.card`, token `card`): nền `surface`, viền 1px, bo 20px, đệm 20–28px. Thẻ chỉ có hiệu ứng rê chuột khi cả thẻ là đường dẫn (`a.card`, `.card--link`).
- **Ô icon** (`.icon-tile`, `.icon-tile--lg`, token `icon-tile`): tông màu đặt bằng lớp `.tone-*`.
- **Nhãn** (`.tag`, `.tag--green`, `.tag--sun`, token `tag`): viên thuốc, chữ 13px; dùng cho trạng thái và phân loại.
- **Đầu mục** (`.section-head`): tiêu đề h2 + một đoạn mô tả ngắn.
- **Danh sách có dấu tích** (`.checklist`), **đường dẫn chữ có mũi tên** (`.text-link`), **ghi chú** (`.note`).
- Mọi phần tử bấm được có **viền chọn bằng bàn phím** 3px màu `focus`, cách 3px.

### Hình đầu trang chủ: hố đen 3D

- Phần đầu trang chủ dùng thành phần `HeroBlackHole` (`tone="orange"`): hố đen dựng bằng WebGL, không ảnh, không video, không thư viện. Đĩa quay nhanh, nhìn là thấy ngay đang chuyển động (tốc độ Chủ tịch chọn ngày 13/12); sao nền ba lớp trôi chậm và nhấp nháy.
- Đây là điểm nhấn chính của phần đầu trang chủ (trang chủ còn mô hình 3D "Hệ thống làm việc thế nào" ở giữa trang, có vài hoạt ảnh nhỏ lặp lại và xoay theo thao tác của người dùng). Không thêm hình động lớn nào khác, không đặt hố đen ở trang khác khi chưa có lời Chủ tịch.
- Hố đen là NGOẠI LỆ duy nhất của quy tắc "không chạy lặp vô hạn ở vùng đọc chữ": nó nằm phía trên chữ, quay chậm, và tự đứng yên khi lâu không có tương tác (điện thoại 90 giây, máy tính 5 phút).
- Tông cam của hố đen chỉ dùng trong hình này; nút, liên kết và điểm nhấn giao diện vẫn theo màu logo.
- Bắt buộc giữ: tối đa khoảng 30 khung hình/giây và trần số điểm ảnh; tự hạ độ nét khi máy chậm (vẫn chậm thì vẽ thưa dần tới khoảng 8 khung hình/giây, không dừng hẳn khi người dùng đang xem); dừng vẽ khi khuất màn hình, chuyển thẻ, hoặc khi lâu không tương tác (điện thoại 90 giây, máy tính 5 phút); một khung đứng yên khi người dùng bật giảm chuyển động; quầng sáng CSS khi không có WebGL, máy không tăng tốc đồ họa, shader lỗi hoặc mất ngữ cảnh WebGL.
- Chiều cao hố đen không quá 33% chiều cao màn hình, để nút chính nằm trong màn hình đầu trên máy tính xách tay.
- Giao diện sáng: phần đầu trang là dải đen tan dần vào nền sáng.

## Do's and Don'ts

- Do: dùng biến CSS và lớp có sẵn; cần màu hay cỡ mới thì thêm vào `global.css` và tệp này trước, rồi mới dùng.
- Do: kiểm ở 390px và 1440px, ở cả giao diện tối và sáng, trước khi báo xong.
- Do: giữ tương phản chữ từ 4,5:1; vùng bấm từ 48px trên điện thoại.
- Do: dùng một nút chính cho mỗi màn hình; việc phụ dùng nút phụ hoặc nút chữ.
- Do: dùng chữ có màu bằng bản "ink".
- Don't: thêm họ chữ thứ hai, hoặc độ đậm ngoài 400 / 600 / 700 / 800.
- Don't: tô gradient thương hiệu lên cả khối lớn, cả nút, hay cả đoạn văn.
- Don't: dùng màu thương hiệu gốc (tím `#4800A8`, xanh dương `#1800F0`) làm màu chữ trên nền tối.
- Don't: thêm bóng đổ cho thẻ thường.
- Don't: cài nguyên bộ thư viện giao diện viết cho React vào web (web chạy nền Astro); lấy ý tưởng rồi viết lại bằng lớp có sẵn.
- Don't: thêm chuyển động làm trang chậm trên điện thoại, hoặc bỏ qua `prefers-reduced-motion`.
- Don't: cam kết doanh thu, ghi giá chưa công khai, hay gõ tay số liên hệ.
