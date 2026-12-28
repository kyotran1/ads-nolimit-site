/**
 * BẢNG GIÁ — sửa giá DUY NHẤT ở file này (dùng cho cả tiếng Việt và tiếng Anh).
 *
 * Trang chủ (bảng giá rút gọn), /bang-gia/, /en/pricing/ và các trang dịch vụ đều đọc từ đây.
 * Số tiền viết dạng số nguyên (dùng dấu _ cho dễ đọc, ví dụ 4_900_000).
 * - `amount`: giá VNĐ, tiếng Việt hiển thị "4.900.000đ".
 * - `usd`:    giá USD cho trang tiếng Anh, hiển thị "$189" (chủ doanh nghiệp yêu cầu 19/11/2026).
 *   Quy đổi theo 26.000đ = 1 USD (tỷ giá bán Vietcombank đầu 11/2026 khoảng 25.890đ),
 *   làm tròn LÊN số có đuôi 9. Khi đổi giá VNĐ, nhớ sửa luôn số `usd` bên cạnh.
 *
 * Mỗi chữ có hai bản: { vi: '…', en: '…' }.
 *
 * Lưu ý: đây là giá ĐỀ XUẤT theo brief ngày 19/11/2026 — chủ doanh nghiệp duyệt trước khi công bố.
 *
 * V4.8 (04/12/2026, quyết định của Tổng giám đốc AI): 3 gói A/B/C "AI chốt đơn" (Messenger trước, Zalo OA sau)
 * thay gói "AI Agent Khởi đầu" trên mọi trang công khai. "AI Agent Bán hàng" (nhiều kênh) và "Tự động hóa theo
 * yêu cầu" giữ nguyên giá, là dịch vụ làm theo yêu cầu.
 * Gói cũ `ai-starter` vẫn nằm ở đây với `retired: true`: KHÔNG hiện trên trang công khai, nhưng còn được
 * src/data/catalog.ts (bán bằng số dư) và firestore.rules (planIds) dùng — đổi gói đó phải đổi cả luật,
 * catalog rồi bấm "Đồng bộ bảng giá" ở /quan-tri/ (việc của Tổng giám đốc, không làm trong bản này).
 */
import type { Lang } from '../config/i18n';
import { localize } from '../config/i18n';

type Text = Record<Lang, string>;

/** Định dạng số tiền VNĐ: 4900000 -> "4.900.000đ" */
export const vnd = (amount: number) => `${new Intl.NumberFormat('vi-VN').format(amount)}đ`;

/** Định dạng số tiền USD: 189 -> "$189", 1290 -> "$1,290" */
export const usd = (amount: number) => `$${new Intl.NumberFormat('en-US').format(amount)}`;

/** Giá theo ngôn ngữ: tiếng Việt dùng VNĐ, tiếng Anh dùng USD. */
const money = (p: { amount: number; usd: number }, lang: Lang) => (lang === 'en' ? usd(p.usd) : vnd(p.amount));

interface PriceSpec {
  /** Nhãn ngắn, ví dụ "Cài đặt", "Duy trì" */
  label: Text;
  /** Số tiền VNĐ (bỏ trống khi giá là chữ, ví dụ "Liên hệ báo giá") */
  amount?: number;
  /** Số tiền USD cho trang tiếng Anh (bắt buộc khi có `amount`) */
  usd?: number;
  /** Hiện chữ "từ"/"from" trước số tiền */
  from?: boolean;
  /** Giá dạng chữ khi không có `amount` */
  text?: Text;
  /** Đơn vị/ghi chú ngay sau giá, ví dụ "/tháng" */
  unit?: Text;
  /** Giá chỉ là một chữ ("Liên hệ báo giá"): khi viết gọn trên một dòng thì bỏ nhãn */
  bare?: boolean;
}

interface PlanSpec {
  id: string;
  name: Text;
  /** Nhóm dịch vụ (để gom trên trang bảng giá) */
  group: Text;
  summary: Text;
  prices: PriceSpec[];
  /** Giới hạn/điều kiện ngắn */
  limit?: Text;
  features: Text[];
  /** Trang chi tiết dịch vụ (đường dẫn tiếng Việt, bản tiếng Anh tự đổi) */
  href: string;
  /** Hiện trong bảng giá rút gọn ở trang chủ */
  showOnHome: boolean;
  /** Gói được ưu đãi thí điểm (khi `pilotOffer.active`) */
  pilot?: boolean;
  /**
   * Gói cũ đã thay: không hiện trên trang công khai (getListedPlans), chỉ còn cho catalog / tài khoản khách
   * (dữ liệu Firestore đã đồng bộ và luật planIds() vẫn dùng id này).
   */
  retired?: boolean;
  /**
   * Có link "Gửi yêu cầu" (/tai-khoan/?plan=<id>) không. Mặc định có. Gói chưa có trong planIds() của
   * firestore.rules và catalog.ts (3 gói AI chốt đơn) đặt `false`: chỉ còn nút tư vấn Zalo/Telegram và "Xem chi tiết".
   */
  requestable?: boolean;
  /** Gói khuyên dùng (nhãn "Khuyên dùng" trên trang AI chốt đơn) */
  recommended?: boolean;
  /**
   * Chỉ bán bằng tiếng Việt (V4.9, 2 khóa học): KHÔNG có giá USD, không hiện trên trang tiếng Anh
   * (getListedPlans('en') bỏ qua); ở trang tài khoản tiếng Anh hiện giá VNĐ, link về /en/courses/.
   */
  viOnly?: boolean;
  /** Đang mở đăng ký trước, chưa thu tiền: link gửi yêu cầu ghi "Đăng ký trước" */
  preorder?: boolean;
}

/** Thuê bao tháng của 3 gói AI chốt đơn: nhãn dùng chung. */
const chotMonthly = { label: { vi: 'Thuê bao', en: 'Monthly' }, unit: { vi: '/tháng', en: '/month' } };
const chotGroup: Text = { vi: 'AI chốt đơn (Messenger)', en: 'AI Sales Assistant (Messenger)' };
/** AI Agent nhiều kênh + tự động hóa: dịch vụ làm theo yêu cầu, gom chung một nhóm trên trang Bảng giá. */
const customGroup: Text = { vi: 'AI Agent & tự động hóa theo yêu cầu', en: 'Custom AI agents & automation' };

/* ---------- V4.9: chữ dùng chung của 2 khóa học ---------- */
const trainingGroup: Text = { vi: 'Đào tạo', en: 'Training' };
const preorderLabel: Text = { vi: 'Đang mở đăng ký trước — chưa thu tiền', en: 'Pre-registration open — no payment taken yet' };
const toolsFree: PriceSpec = {
  label: { vi: 'Bộ công cụ AI', en: 'AI tools' },
  text: { vi: 'Miễn phí 1 tháng đầu', en: 'Free for the first month' },
};
const toolsMonthly = {
  label: { vi: 'Từ tháng 2, nếu dùng tiếp', en: 'From month 2, if you continue' },
  unit: { vi: '/tháng', en: '/month' },
};
const noAutoCharge: Text = {
  vi: 'Không tự trừ tiền. Hết tháng miễn phí, công cụ tạm khóa; muốn dùng tiếp thì bạn tự nạp và bấm gia hạn. Video và tài liệu giữ mãi.',
  en: 'No automatic charges. When the free month ends the tools pause; to keep using them you top up and renew yourself. Videos and materials stay yours.',
};
const startDate: Text = {
  vi: 'Dự kiến mở học: đầu năm 2027. Người đăng ký trước được báo ngày cụ thể.',
  en: 'Expected start: early 2027. Pre-registered learners will be told the exact date.',
};

const specs: PlanSpec[] = [
  {
    id: 'ai-chot-don-a',
    name: { vi: 'AI chốt đơn – Khởi động', en: 'AI Sales Assistant – Starter' },
    group: chotGroup,
    summary: {
      vi: 'Trợ lý AI trả lời tin nhắn Messenger theo dữ liệu shop, chuyển nhân viên khi cần.',
      en: 'An AI assistant that answers Messenger chats from your shop’s own data and hands off to staff when needed.',
    },
    prices: [
      { label: { vi: 'Cài đặt', en: 'Setup' }, amount: 1_500_000, usd: 59 },
      { ...chotMonthly, amount: 490_000, usd: 19 },
    ],
    limit: { vi: 'Khoảng 500 hội thoại/tháng, 1 trang Messenger', en: 'About 500 conversations a month, 1 Messenger page' },
    features: [
      { vi: 'Kịch bản theo dữ liệu shop cung cấp', en: 'Reply scripts built from the data your shop provides' },
      { vi: 'Chuyển người thật khi cần', en: 'Hands off to a real person when needed' },
      { vi: 'Báo cáo cuối tuần', en: 'Weekly report' },
    ],
    href: '/ai-chot-don/',
    showOnHome: true,
    requestable: false,
  },
  {
    id: 'ai-chot-don-b',
    name: { vi: 'AI chốt đơn – Chuẩn', en: 'AI Sales Assistant – Standard' },
    group: chotGroup,
    summary: {
      vi: 'Gói khuyên dùng: thêm lấy số điện thoại có xin đồng ý, báo cáo cuối ngày.',
      en: 'Recommended: adds consent-based phone number collection and a daily report.',
    },
    prices: [
      { label: { vi: 'Cài đặt', en: 'Setup' }, amount: 3_000_000, usd: 119 },
      { ...chotMonthly, amount: 990_000, usd: 39 },
    ],
    limit: { vi: 'Đến 1.500 hội thoại/tháng, 1 trang Messenger', en: 'Up to 1,500 conversations a month, 1 Messenger page' },
    features: [
      { vi: 'Mọi thứ trong gói Khởi động', en: 'Everything in Starter' },
      { vi: 'Lấy số điện thoại có xin đồng ý của khách', en: 'Collects phone numbers with the customer’s consent' },
      { vi: 'Báo cáo cuối ngày', en: 'Daily report' },
      { vi: 'Chỉnh kịch bản hằng tháng', en: 'Monthly script updates' },
    ],
    href: '/ai-chot-don/',
    showOnHome: true,
    requestable: false,
    recommended: true,
  },
  {
    id: 'ai-chot-don-c',
    name: { vi: 'AI chốt đơn – Trọn gói kèm quảng cáo', en: 'AI Sales Assistant – Full package with ads' },
    group: chotGroup,
    summary: {
      vi: 'Gói Chuẩn, thêm báo cáo quảng cáo ra bao nhiêu tin nhắn và AI ghi nhận bao nhiêu lịch/đơn.',
      en: 'Standard, plus a report on how many chats your ads bring in and how many bookings or orders the AI logs.',
    },
    prices: [
      { label: { vi: 'Cài đặt', en: 'Setup' }, amount: 4_000_000, usd: 159 },
      { ...chotMonthly, amount: 1_490_000, usd: 59 },
      {
        label: { vi: 'Khách đang chạy quảng cáo với ADS-Nolimit', en: 'Current ADS-Nolimit ad clients' },
        amount: 1_190_000,
        usd: 49,
        unit: { vi: '/tháng', en: '/month' },
      },
    ],
    limit: { vi: 'Đến 1.500 hội thoại/tháng, 1 trang Messenger', en: 'Up to 1,500 conversations a month, 1 Messenger page' },
    features: [
      { vi: 'Mọi thứ trong gói Chuẩn', en: 'Everything in Standard' },
      {
        vi: 'Báo cáo cuối ngày kèm số tin nhắn từ quảng cáo và số lịch/đơn AI ghi nhận',
        en: 'Daily report with chats from your ads and bookings or orders the AI logged',
      },
      {
        vi: 'Zalo OA ở giai đoạn 2 (bạn tự mua gói Zalo OA)',
        en: 'Zalo OA in phase 2 (you buy the Zalo OA plan yourself)',
      },
    ],
    href: '/ai-chot-don/',
    showOnHome: true,
    requestable: false,
  },
  {
    id: 'ai-starter',
    name: { vi: 'AI Agent Khởi đầu', en: 'AI Agent Starter' },
    group: { vi: 'AI Agent bán hàng & chăm sóc khách', en: 'AI agents for sales & customer care' },
    summary: {
      vi: 'Một kênh chat, trả lời câu hỏi thường gặp và giữ lại thông tin khách.',
      en: 'One chat channel. Answers common questions and keeps every lead.',
    },
    prices: [
      { label: { vi: 'Cài đặt', en: 'Setup' }, amount: 4_900_000, usd: 189 },
      { label: { vi: 'Duy trì', en: 'Monthly' }, amount: 990_000, usd: 39, unit: { vi: '/tháng', en: '/month' } },
    ],
    limit: { vi: 'Tới 1.000 hội thoại/tháng', en: 'Up to 1,000 conversations a month' },
    features: [
      {
        vi: '1 kênh: Messenger hoặc Zalo OA hoặc chat trên website',
        en: '1 channel: Messenger, Zalo OA or your website chat',
      },
      {
        vi: 'Trả lời câu hỏi thường gặp dựa trên tài liệu của doanh nghiệp',
        en: 'Answers common questions from your own business documents',
      },
      { vi: 'Xin số điện thoại, lưu khách vào Google Sheet', en: 'Asks for phone numbers and saves leads to Google Sheets' },
      { vi: 'Báo khách mới qua Telegram hoặc Zalo', en: 'Alerts you to new leads via Telegram or Zalo' },
    ],
    href: '/giai-phap-ai-agent/',
    showOnHome: false,
    // Thay bằng 3 gói AI chốt đơn (V4.8). Giữ cho catalog / tài khoản khách, xem ghi chú đầu file.
    retired: true,
  },
  {
    id: 'ai-sales',
    name: { vi: 'AI Agent Bán hàng', en: 'AI Agent Sales' },
    group: customGroup,
    summary: {
      vi: 'Nhiều kênh, tra giá và tồn kho, lên đơn nháp, biết lúc nào cần người thật.',
      en: 'Several channels. Checks prices and stock, drafts orders, and knows when to hand over to a person.',
    },
    prices: [
      { label: { vi: 'Cài đặt', en: 'Setup' }, amount: 12_900_000, usd: 499 },
      { label: { vi: 'Duy trì', en: 'Monthly' }, amount: 2_490_000, usd: 99, unit: { vi: '/tháng', en: '/month' } },
    ],
    limit: { vi: 'Tới 5.000 hội thoại/tháng', en: 'Up to 5,000 conversations a month' },
    features: [
      { vi: 'Tới 3 kênh chat', en: 'Up to 3 chat channels' },
      { vi: 'Tra bảng giá, tồn kho', en: 'Looks up your price list and stock' },
      { vi: 'Tạo đơn nháp để nhân viên xác nhận', en: 'Creates draft orders for your staff to confirm' },
      { vi: 'Chuyển cuộc trò chuyện cho nhân viên khi cần', en: 'Hands the conversation to a staff member when needed' },
      { vi: 'Báo cáo hằng tuần', en: 'Weekly report' },
    ],
    href: '/giai-phap-ai-agent/',
    showOnHome: true,
    pilot: true,
  },
  {
    id: 'ads',
    name: { vi: 'Quảng cáo hiệu suất', en: 'Performance advertising' },
    group: { vi: 'Quảng cáo', en: 'Advertising' },
    summary: {
      vi: 'Quản lý và tối ưu quảng cáo Facebook, Google, TikTok mỗi ngày.',
      en: 'Facebook, Google and TikTok ads, managed and optimised every day.',
    },
    prices: [
      {
        label: { vi: 'Phí quản lý', en: 'Management fee' },
        text: { vi: '10–15%', en: '10–15%' },
        unit: { vi: ' ngân sách quảng cáo', en: ' of ad spend' },
      },
      { label: { vi: 'Dùng thử', en: 'Trial' }, text: { vi: '7 ngày', en: '7 days' } },
    ],
    features: [
      {
        vi: 'Lên kế hoạch, dựng chiến dịch, theo dõi và tối ưu hằng ngày',
        en: 'Planning, campaign setup, daily monitoring and optimisation',
      },
      { vi: 'Báo cáo định kỳ, giải thích rõ tiền đã chi vào đâu', en: 'Regular reports that show exactly where the money went' },
      { vi: 'Facebook Ads, Google Ads, TikTok Ads', en: 'Facebook Ads, Google Ads, TikTok Ads' },
    ],
    href: '/quang-cao/',
    showOnHome: true,
  },
  {
    id: 'agency-account',
    name: {
      vi: 'Tài khoản quảng cáo Agency doanh nghiệp (BM2500)',
      en: 'Agency business ad account (BM2500)',
    },
    group: { vi: 'Quảng cáo', en: 'Advertising' },
    summary: {
      vi: 'Tài khoản doanh nghiệp, chạy đúng chính sách quảng cáo của nền tảng.',
      en: 'A business account that runs in line with each platform’s advertising policies.',
    },
    prices: [{ label: { vi: 'Giá', en: 'Price' }, text: { vi: 'Liên hệ báo giá', en: 'Quote on request' }, bare: true }],
    features: [
      {
        vi: 'Dành cho doanh nghiệp có nhu cầu chạy quảng cáo ổn định',
        en: 'For businesses that advertise steadily',
      },
      {
        vi: 'Sản phẩm, nội dung và trang đích tuân thủ chính sách của nền tảng',
        en: 'Products, ad content and landing pages must follow platform policies',
      },
    ],
    href: '/quang-cao/#tai-khoan-agency',
    showOnHome: false,
  },
  {
    // 28/12/2026: Chủ tịch giao thêm dịch vụ thuê TKQC Agency FB hạn mức BM10.000 (chưa có giá → chỉ gửi yêu cầu).
    id: 'agency-bm10000',
    name: {
      vi: 'Thuê Tài Khoản Quảng Cáo AGENCY FB ADS (BM10.000)',
      en: 'Rent an AGENCY FB Ads account (BM10,000)',
    },
    group: { vi: 'Quảng cáo', en: 'Advertising' },
    summary: {
      vi: 'Thuê tài khoản quảng cáo Facebook Agency BM10.000, phù hợp chạy ngân sách lớn và ổn định.',
      en: 'Rent a Facebook Agency ad account (BM10,000), suited to large, steady ad budgets.',
    },
    prices: [{ label: { vi: 'Giá', en: 'Price' }, text: { vi: 'Liên hệ báo giá', en: 'Quote on request' }, bare: true }],
    features: [
      {
        vi: 'Tài khoản Agency Facebook Ads hạn mức BM10.000',
        en: 'Facebook Ads Agency account, BM10,000 tier',
      },
      {
        vi: 'Sản phẩm, nội dung và trang đích tuân thủ chính sách của nền tảng',
        en: 'Products, ad content and landing pages must follow platform policies',
      },
    ],
    href: '/quang-cao/#tai-khoan-agency',
    showOnHome: false,
  },
  {
    id: 'automation',
    name: { vi: 'Tự động hóa quy trình theo yêu cầu', en: 'Custom workflow automation' },
    group: customGroup,
    summary: {
      vi: 'Biến một việc lặp lại hằng ngày thành quy trình tự chạy.',
      en: 'Turn one repetitive daily task into a workflow that runs on its own.',
    },
    prices: [
      { label: { vi: 'Khảo sát', en: 'Assessment' }, text: { vi: 'Miễn phí', en: 'Free' } },
      {
        label: { vi: 'Triển khai', en: 'Build' },
        amount: 15_000_000,
        usd: 579,
        from: true,
        unit: { vi: '/quy trình', en: '/workflow' },
      },
      { label: { vi: 'Bảo trì', en: 'Maintenance' }, amount: 1_500_000, usd: 59, from: true, unit: { vi: '/tháng', en: '/month' } },
    ],
    features: [
      { vi: 'Báo cáo quảng cáo tự động mỗi sáng', en: 'Automatic ad report every morning' },
      { vi: 'Đồng bộ đơn hàng giữa các kênh', en: 'Order syncing across channels' },
      { vi: 'Soạn nội dung hàng loạt', en: 'Bulk content drafting' },
      { vi: 'Nhắc lịch khách', en: 'Appointment reminders' },
    ],
    href: '/tu-dong-hoa/',
    showOnHome: true,
  },
  {
    id: 'web',
    name: { vi: 'Thiết kế website & phần mềm bán hàng online', en: 'Websites & online sales software' },
    group: { vi: 'Website & phần mềm', en: 'Websites & software' },
    summary: {
      vi: 'Website, landing page và phần mềm hỗ trợ bán hàng trên mạng xã hội.',
      en: 'Websites, landing pages and software that helps you sell on social media.',
    },
    prices: [{ label: { vi: 'Giá', en: 'Price' }, text: { vi: 'Liên hệ báo giá', en: 'Quote on request' }, bare: true }],
    features: [
      {
        vi: 'Website giới thiệu, landing page cho chiến dịch quảng cáo',
        en: 'Company websites and landing pages for ad campaigns',
      },
      {
        vi: 'Phần mềm hỗ trợ bán hàng online trên mạng xã hội',
        en: 'Software that supports selling online on social media',
      },
    ],
    href: '/thiet-ke-website/',
    showOnHome: true,
  },
  {
    id: 'training',
    name: { vi: 'Đào tạo AI cho chủ shop', en: 'AI training for shop owners' },
    group: trainingGroup,
    summary: {
      vi: 'Workshop 1 buổi, mang về bộ mẫu câu lệnh dùng được ngay.',
      en: 'A one-session workshop. You leave with prompt templates you can use right away.',
    },
    prices: [{ label: { vi: 'Học phí', en: 'Fee' }, amount: 990_000, usd: 39, unit: { vi: '/người', en: '/person' } }],
    features: [
      { vi: 'Workshop 1 buổi', en: 'One-session workshop' },
      { vi: 'Kèm bộ mẫu câu lệnh', en: 'Set of prompt templates included' },
      {
        vi: 'Học trực tiếp có người hướng dẫn (khác với khóa tự học qua video)',
        en: 'Taught live by an instructor (unlike the self-paced video courses)',
      },
    ],
    href: '/bang-gia/#training',
    showOnHome: true,
  },
  // ---------- V4.9: 2 khóa tự học qua video (Dự án D) — giai đoạn 1: đăng ký trước, CHƯA thu tiền ----------
  // Giá đúng lời Chủ tịch 04/12/2026. Không có giá USD (viOnly). Không có trong catalog.ts (không bán bằng số dư).
  {
    id: 'khoa-ai-agent',
    name: { vi: 'Làm chủ AI Agent trong 14 ngày', en: 'Master AI Agents in 14 Days' },
    group: trainingGroup,
    summary: {
      vi: 'Khóa tự học qua video: 15 video + tài liệu, kèm bộ công cụ AI của ADS-Nolimit.',
      en: 'Self-paced video course in Vietnamese: 15 videos and materials, with ADS-Nolimit’s AI tools.',
    },
    prices: [
      { label: { vi: 'Học phí', en: 'Course fee' }, amount: 899_000 },
      { ...toolsFree },
      { ...toolsMonthly, amount: 350_000 },
    ],
    limit: preorderLabel,
    features: [
      {
        vi: '15 video bài giảng và tài liệu (thẻ công thức, mẫu câu lệnh, bảng tính): giữ mãi',
        en: '15 video lessons and materials (prompt cards, templates, spreadsheets): yours to keep',
      },
      {
        vi: 'Bộ công cụ AI miễn phí 1 tháng đầu, tính từ ngày kích hoạt; phí tháng là cho phần mềm và công cụ, không phải cho video',
        en: 'AI tools free for the first month from activation; the monthly fee covers software and tools, not the videos',
      },
      noAutoCharge,
      startDate,
    ],
    href: '/khoa-hoc/lam-chu-ai-agent/',
    showOnHome: false,
    viOnly: true,
    preorder: true,
  },
  {
    id: 'khoa-me-bim-tiktok',
    name: { vi: 'Mẹ bỉm xây kênh TikTok cùng AI', en: 'Moms Building a TikTok Channel with AI' },
    group: trainingGroup,
    summary: {
      vi: 'Khóa tự học qua video: 20 video + tài liệu + 5 công cụ AI. Không cam kết lượt xem, người theo dõi hay thu nhập.',
      en: 'Self-paced video course in Vietnamese: 20 videos, materials and 5 AI tools. No promise of views, followers or income.',
    },
    prices: [
      { label: { vi: 'Học phí', en: 'Course fee' }, amount: 2_999_999 },
      { ...toolsFree },
      { ...toolsMonthly, amount: 699_999 },
    ],
    limit: preorderLabel,
    features: [
      {
        vi: '20 video bài giảng và tài liệu (thẻ công thức, mẫu câu lệnh, bảng tính): giữ mãi',
        en: '20 video lessons and materials (prompt cards, templates, spreadsheets): yours to keep',
      },
      {
        vi: '5 công cụ AI; công cụ tạo video từ 1 ảnh có hạn mức (dự kiến 10 lượt trong tháng miễn phí, 20 lượt mỗi tháng trả phí, tối đa 3 lượt/ngày; con số chốt khi mở bán)',
        en: '5 AI tools; the one-photo product video tool has a limit (planned: 10 runs in the free month, 20 per paid month, up to 3 a day; final numbers set at launch)',
      },
      {
        vi: 'Bộ công cụ AI miễn phí 1 tháng đầu, tính từ ngày kích hoạt; phí tháng là cho phần mềm và công cụ tạo video, không phải cho video bài giảng',
        en: 'AI tools free for the first month from activation; the monthly fee covers software and the video tool, not the video lessons',
      },
      noAutoCharge,
      startDate,
    ],
    href: '/khoa-hoc/me-bim-xay-kenh-tiktok/',
    showOnHome: false,
    viOnly: true,
    preorder: true,
  },
];

/* ---------- Dữ liệu đã chuyển ngữ (các component dùng phần này) ---------- */

export interface PriceLine {
  label: string;
  /** Giá đã định dạng, ví dụ "4.900.000đ", "từ 15.000.000đ" hoặc "Liên hệ báo giá" */
  value: string;
  unit?: string;
  bare?: boolean;
}

export interface Plan {
  id: string;
  name: string;
  group: string;
  summary: string;
  prices: PriceLine[];
  limit?: string;
  features: string[];
  /** Link trang dịch vụ, đã đổi sang đúng ngôn ngữ */
  href: string;
  showOnHome: boolean;
  pilot: boolean;
  /** Gói cũ, không hiện trên trang công khai */
  retired: boolean;
  /** Có link "Gửi yêu cầu" ở trang tài khoản */
  requestable: boolean;
  recommended: boolean;
  viOnly: boolean;
  preorder: boolean;
  /** Dòng giá thuê bao/duy trì hằng tháng đầu tiên (đơn vị /tháng, /month), nếu có */
  monthly?: PriceLine;
}

const fromWord: Text = { vi: 'từ', en: 'from' };

/** Báo lỗi ngay khi build nếu có giá VNĐ mà quên điền giá USD. */
const requireUsd = (planId: string, p: PriceSpec) => {
  if (p.usd === undefined) throw new Error(`Gói "${planId}" có giá VNĐ nhưng thiếu giá USD (usd) trong src/data/pricing.ts`);
  return p.usd;
};

const toPlan = (spec: PlanSpec, lang: Lang): Plan => ({
  id: spec.id,
  name: spec.name[lang],
  group: spec.group[lang],
  summary: spec.summary[lang],
  prices: spec.prices.map((p) => ({
    label: p.label[lang],
    value:
      p.amount !== undefined
        ? `${p.from ? `${fromWord[lang]} ` : ''}${
            spec.viOnly
              ? lang === 'en'
                ? `${new Intl.NumberFormat('en-US').format(p.amount)} VND` // khóa học: không công bố giá USD
                : vnd(p.amount)
              : money({ amount: p.amount, usd: requireUsd(spec.id, p) }, lang)
          }`
        : (p.text?.[lang] ?? ''),
    unit: p.unit?.[lang],
    bare: p.bare,
  })),
  limit: spec.limit?.[lang],
  features: spec.features.map((f) => f[lang]),
  href: spec.viOnly && lang === 'en' ? localize('/khoa-hoc/', lang) : localize(spec.href, lang),
  showOnHome: spec.showOnHome,
  pilot: Boolean(spec.pilot),
  retired: Boolean(spec.retired),
  requestable: spec.requestable !== false,
  recommended: Boolean(spec.recommended),
  viOnly: Boolean(spec.viOnly),
  preorder: Boolean(spec.preorder),
});

/** Thêm dòng giá hằng tháng (tìm theo đơn vị, không theo vị trí trong `prices`). */
const withMonthly = (plan: Plan, spec: PlanSpec, lang: Lang): Plan => {
  const i = spec.prices.findIndex((p) => p.amount !== undefined && p.unit?.vi === '/tháng');
  return i < 0 ? plan : { ...plan, monthly: plan.prices[i] };
};

/** MỌI gói, kể cả gói cũ đã thay (catalog bán bằng số dư cần). Trang công khai dùng getListedPlans(). */
export const getPlans = (lang: Lang = 'vi'): Plan[] => specs.map((s) => withMonthly(toPlan(s, lang), s, lang));

/** Gói hiện trên trang công khai (bảng giá, trang chủ, trợ lý AI): bỏ gói cũ `retired`. */
export const getListedPlans = (lang: Lang = 'vi'): Plan[] =>
  getPlans(lang).filter((p) => !p.retired && !(lang === 'en' && p.viOnly));

export const getPlan = (id: string, lang: Lang = 'vi'): Plan => {
  const spec = specs.find((p) => p.id === id);
  if (!spec) throw new Error(`Không tìm thấy gói giá "${id}" trong src/data/pricing.ts`);
  return withMonthly(toPlan(spec, lang), spec, lang);
};

/**
 * Một dòng giá ở dạng số (VNĐ + USD) và chữ hai ngôn ngữ — cho danh mục bán bằng số dư
 * (src/data/catalog.ts). Báo lỗi khi build nếu dòng giá không tồn tại.
 */
export const getRawPrice = (planId: string, index: number) => {
  const spec = specs.find((p) => p.id === planId);
  const price = spec?.prices[index];
  if (!spec || !price) throw new Error(`Không có dòng giá ${index} của gói "${planId}" trong src/data/pricing.ts`);
  return {
    planName: spec.name,
    label: price.label,
    unit: price.unit,
    amount: price.amount,
    usd: price.usd,
    from: Boolean(price.from),
  };
};

/** Ưu đãi thí điểm. Đặt `active: false` khi đã đủ 3 khách (ẩn ở mọi nơi, cả tiếng Anh). */
const pilot = {
  active: true,
  title: { vi: 'Ưu đãi thí điểm', en: 'Pilot offer' },
  short: { vi: 'giảm 50% phí cài đặt', en: '50% off setup' },
  text: {
    vi: '3 khách AI Agent đầu tiên được giảm 50% phí cài đặt, đổi lại cho phép ADS-Nolimit làm case study. Áp dụng cho gói AI Agent Bán hàng.',
    en: 'The first 3 AI agent clients get 50% off the setup fee, in exchange for letting ADS-Nolimit publish a case study. Applies to the AI Agent Sales plan.',
  },
};

export const getPilotOffer = (lang: Lang = 'vi') => ({
  active: pilot.active,
  title: pilot.title[lang],
  short: pilot.short[lang],
  text: pilot.text[lang],
});

/** Ghi chú bắt buộc dưới mọi bảng giá. */
const priceNoteText: Text = {
  vi: 'Chi phí quảng cáo trả cho nền tảng tính riêng.',
  en: 'Ad spend paid to the platforms is billed separately.',
};
export const getPriceNote = (lang: Lang = 'vi') => priceNoteText[lang];

/** Ghi chú đơn vị tiền cho trang tiếng Anh. */
export const currencyNote = 'All prices are in US dollars (USD).';

/** Thời gian triển khai gói AI chốt đơn (trước V4.8: AI Agent Khởi đầu) — dùng trong FAQ, các bước triển khai. */
const leadTime: Text = { vi: '7–14 ngày', en: '7–14 days' };
export const getLeadTime = (lang: Lang = 'vi') => leadTime[lang];

/** "490.000đ/tháng" / "$19/month": giá hằng tháng của một gói, báo lỗi khi build nếu gói không có. */
export const monthlyText = (plan: Plan) => {
  if (!plan.monthly) throw new Error(`Gói "${plan.id}" không có giá hằng tháng trong src/data/pricing.ts`);
  return `${plan.monthly.value}${plan.monthly.unit ?? ''}`;
};

// Không hạ chữ đầu của từ viết tắt ("AI tools" giữ nguyên, không thành "aI tools")
const lowerFirst = (s: string) => (/^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

/**
 * Chuỗi giá gọn trên một dòng.
 * vi: "Cài đặt 4.900.000đ, duy trì 990.000đ/tháng"
 * en: "Setup $189, $39/month"
 */
export const priceInline = (plan: Plan, lang: Lang = 'vi') =>
  plan.prices
    .map((p, i) => {
      const startsWithNumber = /^[0-9$]/.test(p.value) || p.value.startsWith(fromWord[lang]);
      const value = startsWithNumber ? p.value : lowerFirst(p.value);
      let text = p.bare ? p.value : `${p.label} ${value}${p.unit ?? ''}`;
      // Tiếng Anh tự nhiên hơn: "Free assessment", "7-day trial"
      if (lang === 'en' && p.value === 'Free') text = `Free ${p.label.toLowerCase()}`;
      // "Setup $189, $39/month" thay vì "monthly $39/month"
      if (lang === 'en' && p.label === 'Monthly' && p.unit === '/month') text = `${p.value}${p.unit}`;
      if (lang === 'en' && /^\d+ days$/.test(p.value)) text = `${p.value.replace(' days', '-day')} ${p.label.toLowerCase()}`;
      return i === 0 ? text : lowerFirst(text);
    })
    .join(', ');
