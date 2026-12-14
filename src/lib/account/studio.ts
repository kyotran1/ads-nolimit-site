/**
 * Xây kênh AI (#xay-kenh-ai / #ai-studio, 14/12/2026): 5 bước trong trang Tài khoản —
 *   1 Chủ đề → 2 Kịch bản (AI viết, khách sửa) → 3 Hình & giọng (Pexels / ảnh AI, nghe thử) → 4 Dựng video (trong trình duyệt) → 5 Đăng.
 * Mở cùng điều kiện với "Phần mềm xây kênh" (có key product 'xay-kenh' đang hoạt động — locked.ts).
 *
 * Gọi trạm Apps Script "ADS-Nolimit Tram Xay Kenh AI" theo hợp đồng trong
 * docs/superpowers/plans/2026-12-14-xay-kenh-ai-web.md: POST text/plain {action, idToken, ...} → {ok, ...} | {ok:false, code}.
 * aiStudio.endpoint rỗng → thẻ "Đang chuẩn bị", không gọi gì.
 *
 * Dữ liệu từ trạm KHÔNG tin tuyệt đối: cắt độ dài, bỏ phần tử sai kiểu, đường dẫn chỉ nhận https://, mọi chữ đặt bằng textContent.
 * Bản nháp (chủ đề, kịch bản, hình kho đã chọn, tùy chọn) giữ trong localStorage (try/catch). Ảnh AI (đã tốn lượt) giữ trong IndexedDB
 * theo id cảnh (quá lớn cho localStorage); không mở được IndexedDB thì ảnh AI chỉ sống trong phiên. Video đã dựng chỉ trong bộ nhớ.
 * Tìm hình tự động ở bước 3 tự giãn nhịp để không vượt giới hạn 20 yêu cầu/phút/người của trạm (xem waitSlot).
 * Bộ dựng video: ../studio/render-entry (đang trỏ bản giả render-stub.ts cho tới khi render.ts xong).
 *
 * Video tiếng Anh (15/12/2026): bước 1 chọn "Ngôn ngữ video" (draft.lang 'vi' | 'en'; bản nháp cũ không có = 'vi'), gửi
 * `lang` khi viết kịch bản; kịch bản nhớ ngôn ngữ của nó (draft.scriptLang) — bước giọng đọc chỉ liệt kê giọng của ngôn ngữ
 * kịch bản, nhãn AI trên video theo ngôn ngữ đó. English chỉ mở khi status của trạm liệt kê giọng tiếng Anh (trạm cũ chưa
 * có → khóa, không gửi kịch bản để khách không mất lượt video vì nhận về kịch bản tiếng Việt).
 */
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../auth/client';
import { aiStudio, primaryChannel } from '../../config/site';
import type { IconName } from '../../components/icon-paths';
import { byId, confirmDialog, copyButton, h, icon } from '../ui/dom';
import * as renderer from '../studio/render-entry';
import { safeUrl } from './channel-board';
import { isVisible, lang, me, register } from './ctx';

/* ================= Hằng theo hợp đồng ================= */

const STYLES = ['news', 'review', 'story', 'tips', 'promo'] as const;
type Style = (typeof STYLES)[number];
const LENGTHS = [30, 60, 90] as const;
type LengthSec = (typeof LENGTHS)[number];
/** Ngôn ngữ video (tham số `lang` của action script). */
const VIDEO_LANGS = ['vi', 'en'] as const;
type VideoLang = (typeof VIDEO_LANGS)[number];
/** Giọng vi-VN của Google Cloud TTS (hợp đồng). Trạm trả `voices` trong status thì dùng danh sách của trạm. */
export const VOICES = ['vi-VN-Neural2-A', 'vi-VN-Neural2-D', 'vi-VN-Wavenet-A', 'vi-VN-Wavenet-B', 'vi-VN-Wavenet-C', 'vi-VN-Wavenet-D'] as const;
/** Giọng tiếng Anh của trạm (cùng thứ tự với VOICES trong apps-script/xay-kenh-ai/Code.gs); giọng đầu = mặc định. */
export const VOICES_EN = ['en-US-Neural2-F', 'en-US-Neural2-J', 'en-US-Neural2-C', 'en-US-Neural2-D', 'en-US-Wavenet-F', 'en-US-Wavenet-D', 'en-GB-Neural2-A', 'en-GB-Neural2-B', 'en-GB-Wavenet-A', 'en-GB-Wavenet-B'] as const;
const VOICE_GENDER: Record<string, 'f' | 'm'> = {
  'vi-VN-Neural2-A': 'f',
  'vi-VN-Neural2-D': 'm',
  'vi-VN-Wavenet-A': 'f',
  'vi-VN-Wavenet-B': 'm',
  'vi-VN-Wavenet-C': 'f',
  'vi-VN-Wavenet-D': 'm',
  'en-US-Neural2-F': 'f',
  'en-US-Neural2-J': 'm',
  'en-US-Neural2-C': 'f',
  'en-US-Neural2-D': 'm',
  'en-US-Wavenet-F': 'f',
  'en-US-Wavenet-D': 'm',
  'en-GB-Neural2-A': 'f',
  'en-GB-Neural2-B': 'm',
  'en-GB-Wavenet-A': 'f',
  'en-GB-Wavenet-B': 'm',
};
/** Tên giọng hợp lệ (vi-VN / en-US / en-GB) và ngôn ngữ của nó. */
const VOICE_RE = /^(vi-VN|en-US|en-GB)-[A-Za-z0-9-]{1,30}$/;
const voiceLang = (v: string): VideoLang | null => (/^vi-VN-/.test(v) ? 'vi' : /^en-(US|GB)-/.test(v) ? 'en' : null);
const defaultVoices = (l: VideoLang): readonly string[] => (l === 'en' ? VOICES_EN : VOICES);
/** Nhịp đọc THẬT ước tính (từ/giây ở tốc độ 1×) cho dòng "Khoảng … giây đọc": tiếng Việt đo thật 14/12 (165 từ / 48,9 giây
 * ≈ 3,37); tiếng Anh theo tốc độ giọng Neural2 / WaveNet ~2,5–2,7 (chưa đo thật). */
const WORDS_PER_SEC: Record<VideoLang, number> = { vi: 3.3, en: 2.6 };
/** Nhãn AI cháy trên video (renderVideo.aiLabel) theo ngôn ngữ kịch bản. */
const AI_LABEL: Record<VideoLang, string> = { vi: 'Nội dung tạo bằng AI', en: 'AI-generated content' };
const RATES = [0.9, 1, 1.15] as const;
const MAX = { topic: 300, source: 6000, tts: 5000, query: 100, prompt: 1000, scenes: 12, sceneText: 600, hook: 500, cta: 300, caption: 2200, title: 120, brand: 40 };
const CODES = ['auth', 'nokey', 'quota', 'budget', 'bad', 'upstream', 'off', 'busy'] as const;
type Code = (typeof CODES)[number] | 'net' | 'timeout' | 'unknown';
const DRAFT_KEY = 'adsnl-xkai-draft-v1';

const POST_LINKS: { id: string; label: string; href: string; icon: IconName }[] = [
  { id: 'tiktok', label: 'TikTok', href: 'https://www.tiktok.com/upload', icon: 'play' },
  { id: 'youtube', label: 'YouTube Shorts', href: 'https://studio.youtube.com', icon: 'play' },
  { id: 'facebook', label: 'Facebook Reels', href: 'https://www.facebook.com/reels/create', icon: 'facebook' },
  { id: 'instagram', label: 'Instagram Reels', href: 'https://www.instagram.com', icon: 'external' },
  { id: 'threads', label: 'Threads', href: 'https://www.threads.net', icon: 'external' },
];

/* ================= Chữ ================= */

const TEXT = {
  vi: {
    steps: ['Chủ đề', 'Kịch bản', 'Hình & giọng', 'Dựng video', 'Đăng'],
    stepsNav: 'Các bước làm video',
    stepN: (n: number) => `Bước ${n}`,
    prepTitle: 'Đang chuẩn bị',
    prepText: 'Xây kênh AI đang được ADS-Nolimit cài đặt và sẽ mở trong thời gian tới. Khi sẵn sàng, bạn dùng ngay tại đây bằng key Xây kênh của mình, không cần cài gì thêm.',
    contact: 'Liên hệ ADS-Nolimit',
    quota: (left: number, limit: number) => `Còn ${left}/${limit} lượt video tháng này`,
    quotaLoading: 'Đang kiểm tra lượt…',
    quotaLeft: (left: number) => `Bạn còn ${left} lượt viết kịch bản (lượt video) trong tháng này.`,
    newVideo: 'Làm video mới',
    newVideoAsk: 'Bắt đầu video mới?',
    newVideoBody: 'Kịch bản, hình đã chọn và video vừa dựng của bản nháp hiện tại sẽ bị xóa khỏi máy này.',
    newVideoOk: 'Xóa và làm mới',
    cancel: 'Hủy',
    back: 'Quay lại',
    // B1
    h1: 'Chủ đề video',
    lead1: 'Chọn ngôn ngữ video, gõ chủ đề hoặc dán sẵn nội dung, chọn kiểu video, độ dài và giọng đọc. AI viết kịch bản để bạn sửa ở bước sau.',
    topic: 'Chủ đề',
    topicPh: 'Ví dụ: 5 mẹo giữ rau tươi lâu trong tủ lạnh',
    topicNeed: 'Bạn nhập chủ đề video (một câu ngắn).',
    source: 'Nội dung có sẵn',
    optional: '(không bắt buộc)',
    sourceHint: 'Dán bài viết, ý tưởng hoặc thông tin sản phẩm; AI dựa vào đây để viết.',
    chars: (n: number, max: number) => `${n.toLocaleString('vi-VN')}/${max.toLocaleString('vi-VN')} ký tự`,
    style: 'Kiểu video',
    styles: { news: 'Tin tức', review: 'Review sản phẩm', story: 'Kể chuyện', tips: 'Mẹo hay', promo: 'Quảng cáo' } as Record<Style, string>,
    length: 'Độ dài',
    sec: (n: number) => `${n} giây`,
    voice: 'Giọng đọc',
    voiceName: (id: string, i: number) =>
      `${VOICE_GENDER[id] === 'm' ? 'Giọng nam' : VOICE_GENDER[id] === 'f' ? 'Giọng nữ' : 'Giọng'} ${i}${/^en-US-/.test(id) ? ' · Mỹ' : /^en-GB-/.test(id) ? ' · Anh Quốc' : ''} (${id.replace(/^(vi-VN|en-US|en-GB)-/, '')})`,
    videoLang: 'Ngôn ngữ video',
    langNames: { vi: 'Tiếng Việt', en: 'English' } as Record<VideoLang, string>,
    langHint: 'Kịch bản, phụ đề và giọng đọc theo ngôn ngữ này. Chủ đề và nội dung có sẵn bạn gõ tiếng Việt cũng được.',
    langOff: 'English (giọng đọc tiếng Anh) đang được ADS-Nolimit cài đặt trên máy chủ, tạm chưa chọn được. Bạn làm video tiếng Việt trước.',
    langMismatch: (cur: VideoLang, want: VideoLang) =>
      `Kịch bản hiện có viết bằng ${cur === 'en' ? 'tiếng Anh' : 'tiếng Việt'}. Bấm “Viết kịch bản” để AI viết lại bằng ${want === 'en' ? 'tiếng Anh' : 'tiếng Việt'} (tính 1 lượt video).`,
    voiceLangNote: (l: VideoLang) => `Giọng đọc ${l === 'en' ? 'tiếng Anh' : 'tiếng Việt'}, theo ngôn ngữ của kịch bản.`,
    rate: 'Tốc độ đọc',
    rates: ['Chậm', 'Vừa', 'Nhanh'],
    costScript: 'Mỗi lần viết kịch bản tính 1 lượt video của tháng.',
    write: 'Viết kịch bản',
    writing: 'AI đang viết kịch bản…',
    rewriteAsk: 'Viết kịch bản mới?',
    rewriteBody: 'Kịch bản mới sẽ thay kịch bản bạn đang sửa và tính thêm 1 lượt video.',
    rewriteOk: 'Viết kịch bản mới',
    toScript: 'Sửa kịch bản hiện có',
    // B2
    h2: 'Kịch bản',
    lead2: 'Sửa lời đọc từng cảnh cho đúng ý bạn. Từ khóa (tiếng Anh) dùng để tìm hình ở bước sau.',
    title: 'Tiêu đề',
    hook: 'Câu mở đầu (hook)',
    scene: (n: number) => `Cảnh ${n}`,
    sceneText: 'Lời đọc',
    keywords: 'Từ khóa tìm hình',
    keywordsHint: 'Cách nhau bằng dấu phẩy',
    up: (n: number) => `Đưa cảnh ${n} lên`,
    down: (n: number) => `Đưa cảnh ${n} xuống`,
    del: (n: number) => `Xóa cảnh ${n}`,
    upShort: 'Lên',
    downShort: 'Xuống',
    delShort: 'Xóa',
    addScene: 'Thêm cảnh',
    maxScenes: `Tối đa ${MAX.scenes} cảnh.`,
    cta: 'Câu kêu gọi (CTA)',
    caption: 'Chú thích đăng bài',
    hashtags: 'Hashtag',
    hashtagsHint: 'Cách nhau bằng dấu cách',
    estimate: (s: number) => `Khoảng ${s} giây đọc (ước tính).`,
    needText: 'Có cảnh chưa có lời đọc. Bạn điền lời đọc hoặc xóa cảnh đó.',
    toMedia: 'Tiếp: Hình & giọng',
    // B3
    h3: 'Hình & giọng',
    lead3: 'Mỗi cảnh tự lấy ảnh dọc miễn phí từ Pexels theo từ khóa. Bạn bấm vào hình khác để đổi, hoặc tạo ảnh AI.',
    lead3NoStock: 'Bạn bấm “Tạo ảnh AI” ở từng cảnh để có hình cho cảnh đó (mỗi ảnh tính 1 lượt ảnh của tháng).',
    listen: 'Nghe thử giọng',
    listening: 'Đang tạo giọng đọc…',
    voiceReady: 'Giọng đọc cho cả kịch bản đã sẵn sàng.',
    search: 'Tìm hình',
    searchLabel: (n: number) => `Từ khóa tìm hình cho cảnh ${n}`,
    kind: 'Loại',
    kinds: { photo: 'Ảnh', video: 'Clip' },
    more: 'Hình khác',
    searching: 'Đang tìm hình…',
    noResult: 'Không tìm thấy hình. Bạn thử từ khóa khác (tiếng Anh dễ ra hơn).',
    pick: (i: number, who: string) => `Chọn hình ${i}${who ? ` của ${who}` : ''}`,
    chosen: 'Đang dùng',
    noMedia: 'Chưa chọn hình',
    aiMake: 'Tạo ảnh AI',
    aiMaking: 'Đang tạo ảnh AI…',
    aiAsk: 'Tạo ảnh AI cho cảnh này?',
    aiBody: 'Mỗi ảnh AI tính 1 lượt ảnh của tháng (lượt ảnh riêng, không trừ lượt video). Ảnh kho Pexels thì miễn phí.',
    aiBodyNoStock: 'Mỗi ảnh AI tính 1 lượt ảnh của tháng (lượt ảnh riêng, không trừ lượt video).',
    aiOk: 'Tạo ảnh (tốn 1 lượt ảnh)',
    aiNote: 'Ảnh AI (tốn 1 lượt ảnh)',
    aiImage: 'Ảnh tạo bằng AI',
    credit: (who: string) => `Ảnh: ${who} / Pexels`,
    creditVideo: (who: string) => `Clip: ${who} / Pexels`,
    pexels: 'Ảnh và clip miễn phí từ Pexels; tên tác giả ghi dưới mỗi hình.',
    toRender: 'Tiếp: Dựng video',
    needMedia: (list: string) => `Còn cảnh chưa có hình: ${list}. Bạn chọn hình cho các cảnh này trước khi dựng.`,
    // B4
    h4: 'Dựng video',
    lead4: 'Video dọc 1080×1920 được dựng ngay trong trình duyệt của bạn. Giữ trang này mở tới khi xong.',
    brand: 'Tên kênh hiện trên video',
    brandPh: 'Ví dụ: Bếp Nhà Lan',
    subtitle: 'Hiện phụ đề chạy theo lời đọc',
    aiLabelNote: (label: string) => `Video tự có nhãn “${label}” theo Luật Trí tuệ nhân tạo.`,
    webmNote: 'Trình duyệt này chưa hỗ trợ xuất MP4, video sẽ ra tệp WebM. Dùng Chrome hoặc Edge bản mới để có MP4.',
    stubNote: 'Bản thử nội bộ: bộ dựng video thật chưa được gắn, tệp tải về chưa xem được.',
    opusNote: 'Trình duyệt này ghi tiếng theo chuẩn Opus; vài nền tảng có thể không nhận tiếng của tệp. Nên dùng Chrome hoặc Edge trên Windows/macOS để tệp đăng được mọi nền tảng.',
    res: 'Độ nét video',
    res720: '720×1280 (nhẹ, hợp điện thoại)',
    res1080: '1080×1920 (nét nhất, cần máy khỏe)',
    failedScenes: (list: string) => `Cảnh ${list} không tải được hình, đã dùng nền thay thế — chọn hình khác rồi Dựng lại.`,
    render: 'Dựng video',
    rerender: 'Dựng lại',
    rendering: (p: number) => `Đang dựng video… ${p}%`,
    preparingVoice: 'Đang tạo giọng đọc…',
    cancelRender: 'Hủy dựng',
    canceled: 'Đã hủy dựng video.',
    renderFailed: 'Chưa dựng được video trên trình duyệt này. Bạn thử lại; nếu vẫn lỗi, dùng Chrome hoặc Edge bản mới trên máy tính.',
    rendered: (s: number) => `Video đã xong (${s} giây).`,
    stale: 'Kịch bản, hình hoặc tùy chọn đã đổi sau lần dựng trước. Bấm “Dựng lại” để video khớp nội dung mới.',
    progress: 'Tiến độ dựng video',
    preview: 'Xem trước video',
    download: 'Tải video',
    toPost: 'Tiếp: Đăng',
    // B5
    h5: 'Đăng video',
    lead5: 'Tải video về máy, chép chú thích rồi mở trang đăng của từng nền tảng.',
    captionAll: 'Chú thích + hashtag',
    copy: 'Chép',
    copied: 'Đã chép',
    copyFailed: 'Chưa chép được',
    noVideo: 'Bạn chưa dựng video.',
    goRender: 'Về bước dựng video',
    open: 'Mở trang đăng',
    openOn: (p: string) => `Mở trang đăng ${p} (thẻ mới)`,
    autoPost: 'Đăng tự động thẳng lên 5 nền tảng sẽ có khi các nền tảng duyệt xong ứng dụng của ADS-Nolimit. Hiện tại bạn tải video về rồi đăng bằng các nút trên.',
    // Lỗi
    err: {
      auth: 'Phiên đăng nhập đã hết hạn. Bạn tải lại trang (hoặc đăng nhập lại) rồi thử lại.',
      nokey: 'Tài khoản của bạn chưa có key Xây kênh đang hoạt động. Bạn liên hệ ADS-Nolimit để được cấp hoặc gia hạn key.',
      quota: 'Bạn đã dùng hết lượt video của tháng này. Lượt mới được cộng đầu tháng sau; cần thêm lượt, bạn liên hệ ADS-Nolimit.',
      quotaImage: 'Bạn đã dùng hết lượt ảnh AI của tháng này. Bạn vẫn chọn được ảnh kho Pexels miễn phí.',
      budget: 'Hệ thống tạm hết lượt tháng này, liên hệ ADS-Nolimit.',
      bad: 'Nội dung gửi lên chưa hợp lệ (có thể quá dài hoặc còn trống). Bạn kiểm tra lại rồi thử lại.',
      upstream: 'Dịch vụ AI đang trục trặc tạm thời. Bạn đợi một lát rồi bấm thử lại.',
      off: 'Phần này đang được ADS-Nolimit cài đặt, chưa dùng được. Bạn thử lại sau.',
      busy: 'Bạn gửi yêu cầu hơi nhanh. Đợi khoảng một phút rồi thử lại.',
      net: 'Không kết nối được tới máy chủ. Bạn kiểm tra mạng rồi thử lại.',
      timeout: 'Máy chủ trả lời quá lâu. Bạn thử lại sau ít phút.',
      unknown: 'Có lỗi chưa rõ nguyên nhân. Bạn thử lại; nếu vẫn lỗi, liên hệ ADS-Nolimit.',
      ttsLong: `Kịch bản dài quá ${MAX.tts.toLocaleString('vi-VN')} ký tự để đọc một lần. Bạn rút gọn bớt lời đọc.`,
    },
    retry: 'Thử lại',
    reload: 'Tải lại trang',
    offScript: 'Viết kịch bản đang được ADS-Nolimit cài đặt, tạm chưa dùng được.',
    offTts: 'Giọng đọc đang được cài đặt, tạm chưa nghe thử / dựng được.',
    offStock: 'Kho hình Pexels đang được cài đặt, tạm chưa tìm được hình.',
    offAi: 'Ảnh AI đang được cài đặt, tạm chưa dùng được.',
  },
  en: {
    steps: ['Topic', 'Script', 'Images & voice', 'Build video', 'Post'],
    stepsNav: 'Video steps',
    stepN: (n: number) => `Step ${n}`,
    prepTitle: 'Getting ready',
    prepText: 'ADS-Nolimit is setting up AI Channel Studio and it opens soon. Once ready, you use it right here with your Channel Builder key, nothing to install.',
    contact: 'Contact ADS-Nolimit',
    quota: (left: number, limit: number) => `${left}/${limit} videos left this month`,
    quotaLoading: 'Checking your quota…',
    quotaLeft: (left: number) => `You have ${left} script runs (videos) left this month.`,
    newVideo: 'New video',
    newVideoAsk: 'Start a new video?',
    newVideoBody: 'The current draft’s script, chosen images and built video will be removed from this device.',
    newVideoOk: 'Clear and start over',
    cancel: 'Cancel',
    back: 'Back',
    h1: 'Video topic',
    lead1: 'Pick the video language, type a topic or paste existing content, then pick a style, length and voice. AI writes a script you can edit next.',
    topic: 'Topic',
    topicPh: 'e.g. 5 tips to keep vegetables fresh in the fridge',
    topicNeed: 'Enter a video topic (one short sentence).',
    source: 'Existing content',
    optional: '(optional)',
    sourceHint: 'Paste an article, idea or product details; AI writes from it.',
    chars: (n: number, max: number) => `${n.toLocaleString('en-US')}/${max.toLocaleString('en-US')} characters`,
    style: 'Video style',
    styles: { news: 'News', review: 'Product review', story: 'Storytelling', tips: 'Tips', promo: 'Promotion' } as Record<Style, string>,
    length: 'Length',
    sec: (n: number) => `${n} seconds`,
    voice: 'Voice',
    voiceName: (id: string, i: number) =>
      `${VOICE_GENDER[id] === 'm' ? 'Male voice' : VOICE_GENDER[id] === 'f' ? 'Female voice' : 'Voice'} ${i}${/^en-US-/.test(id) ? ' · US' : /^en-GB-/.test(id) ? ' · UK' : ''} (${id.replace(/^(vi-VN|en-US|en-GB)-/, '')})`,
    videoLang: 'Video language',
    langNames: { vi: 'Tiếng Việt', en: 'English' } as Record<VideoLang, string>,
    langHint: 'The script, subtitles and voice-over follow this language. You can still type the topic and content in Vietnamese.',
    langOff: 'English (English voice-over) is still being set up on the server by ADS-Nolimit and cannot be chosen yet. Make Vietnamese videos for now.',
    langMismatch: (cur: VideoLang, want: VideoLang) =>
      `The current script is in ${cur === 'en' ? 'English' : 'Vietnamese'}. Press “Write script” to have AI rewrite it in ${want === 'en' ? 'English' : 'Vietnamese'} (uses 1 video).`,
    voiceLangNote: (l: VideoLang) => `${l === 'en' ? 'English' : 'Vietnamese'} voices, matching the script language.`,
    rate: 'Reading speed',
    rates: ['Slow', 'Normal', 'Fast'],
    costScript: 'Each script run uses 1 video from your monthly quota.',
    write: 'Write script',
    writing: 'AI is writing the script…',
    rewriteAsk: 'Write a new script?',
    rewriteBody: 'The new script replaces the one you are editing and uses 1 more video.',
    rewriteOk: 'Write new script',
    toScript: 'Edit current script',
    h2: 'Script',
    lead2: 'Edit each scene’s narration as you like. Keywords (in English) are used to find images in the next step.',
    title: 'Title',
    hook: 'Opening line (hook)',
    scene: (n: number) => `Scene ${n}`,
    sceneText: 'Narration',
    keywords: 'Image keywords',
    keywordsHint: 'Separate with commas',
    up: (n: number) => `Move scene ${n} up`,
    down: (n: number) => `Move scene ${n} down`,
    del: (n: number) => `Delete scene ${n}`,
    upShort: 'Up',
    downShort: 'Down',
    delShort: 'Delete',
    addScene: 'Add scene',
    maxScenes: `Up to ${MAX.scenes} scenes.`,
    cta: 'Call to action (CTA)',
    caption: 'Post caption',
    hashtags: 'Hashtags',
    hashtagsHint: 'Separate with spaces',
    estimate: (s: number) => `About ${s} seconds of narration (estimate).`,
    needText: 'A scene has no narration. Fill it in or delete that scene.',
    toMedia: 'Next: Images & voice',
    h3: 'Images & voice',
    lead3: 'Each scene gets a free vertical image from Pexels by keyword. Tap another image to swap, or create an AI image.',
    lead3NoStock: 'Press “Create AI image” on each scene to give it an image (each image uses 1 image from your monthly quota).',
    listen: 'Preview voice',
    listening: 'Creating the voice-over…',
    voiceReady: 'The voice-over for the whole script is ready.',
    search: 'Search',
    searchLabel: (n: number) => `Image keywords for scene ${n}`,
    kind: 'Type',
    kinds: { photo: 'Photo', video: 'Clip' },
    more: 'More images',
    searching: 'Searching images…',
    noResult: 'No images found. Try other keywords (English works best).',
    pick: (i: number, who: string) => `Choose image ${i}${who ? ` by ${who}` : ''}`,
    chosen: 'In use',
    noMedia: 'No image chosen',
    aiMake: 'Create AI image',
    aiMaking: 'Creating AI image…',
    aiAsk: 'Create an AI image for this scene?',
    aiBody: 'Each AI image uses 1 image from your monthly image quota (separate from videos). Pexels stock images are free.',
    aiBodyNoStock: 'Each AI image uses 1 image from your monthly image quota (separate from videos).',
    aiOk: 'Create (uses 1 image)',
    aiNote: 'AI image (uses 1 image)',
    aiImage: 'AI-generated image',
    credit: (who: string) => `Photo: ${who} / Pexels`,
    creditVideo: (who: string) => `Clip: ${who} / Pexels`,
    pexels: 'Free photos and clips from Pexels; the author is credited under each image.',
    toRender: 'Next: Build video',
    needMedia: (list: string) => `Scenes without an image: ${list}. Choose images for them before building.`,
    h4: 'Build video',
    lead4: 'A vertical 1080×1920 video is built right in your browser. Keep this page open until it finishes.',
    brand: 'Channel name shown on the video',
    brandPh: 'e.g. Lan’s Kitchen',
    subtitle: 'Show subtitles that follow the narration',
    aiLabelNote: (label: string) => `The video automatically carries the “${label}” label required by Vietnam’s AI law.`,
    webmNote: 'This browser cannot export MP4 yet, so the video will be a WebM file. Use a recent Chrome or Edge for MP4.',
    stubNote: 'Internal test build: the real video builder is not connected yet, the download is not playable.',
    opusNote: 'This browser records audio as Opus; some platforms may not accept the file’s sound. Use Chrome or Edge on Windows/macOS so the file works on every platform.',
    res: 'Video resolution',
    res720: '720×1280 (light, suits phones)',
    res1080: '1080×1920 (sharpest, needs a strong device)',
    failedScenes: (list: string) => `Scene ${list}: image could not be loaded, a fallback background was used — choose another image and build again.`,
    render: 'Build video',
    rerender: 'Build again',
    rendering: (p: number) => `Building video… ${p}%`,
    preparingVoice: 'Creating the voice-over…',
    cancelRender: 'Cancel build',
    canceled: 'Video build cancelled.',
    renderFailed: 'Could not build the video in this browser. Try again; if it still fails, use a recent Chrome or Edge on a computer.',
    rendered: (s: number) => `Video ready (${s} seconds).`,
    stale: 'The script, images or options changed since the last build. Press “Build again” so the video matches.',
    progress: 'Video build progress',
    preview: 'Video preview',
    download: 'Download video',
    toPost: 'Next: Post',
    h5: 'Post the video',
    lead5: 'Download the video, copy the caption, then open each platform’s upload page.',
    captionAll: 'Caption + hashtags',
    copy: 'Copy',
    copied: 'Copied',
    copyFailed: 'Could not copy',
    noVideo: 'You have not built the video yet.',
    goRender: 'Go to the build step',
    open: 'Open upload page',
    openOn: (p: string) => `Open the ${p} upload page (new tab)`,
    autoPost: 'Direct auto-posting to all 5 platforms arrives once the platforms finish reviewing the ADS-Nolimit app. For now, download the video and post it with the buttons above.',
    err: {
      auth: 'Your sign-in has expired. Reload the page (or sign in again) and try again.',
      nokey: 'Your account has no active Channel Builder key. Contact ADS-Nolimit to get or renew one.',
      quota: 'You have used all your videos for this month. New ones arrive at the start of next month; contact ADS-Nolimit if you need more.',
      quotaImage: 'You have used all your AI images for this month. You can still pick free Pexels images.',
      budget: 'The system has run out of capacity for this month, please contact ADS-Nolimit.',
      bad: 'Some of what you sent is not valid (maybe too long or empty). Check it and try again.',
      upstream: 'The AI service is having a temporary problem. Wait a moment and try again.',
      off: 'ADS-Nolimit is still setting this part up. Please try again later.',
      busy: 'Too many requests in a short time. Wait about a minute and try again.',
      net: 'Could not reach the server. Check your connection and try again.',
      timeout: 'The server took too long to answer. Try again in a few minutes.',
      unknown: 'Something went wrong. Try again; if it keeps failing, contact ADS-Nolimit.',
      ttsLong: `The script is longer than ${MAX.tts.toLocaleString('en-US')} characters to read in one go. Please shorten the narration.`,
    },
    retry: 'Try again',
    reload: 'Reload page',
    offScript: 'Script writing is still being set up by ADS-Nolimit and is not available yet.',
    offTts: 'The voice-over is still being set up; preview and building are not available yet.',
    offStock: 'The Pexels image library is still being set up; image search is not available yet.',
    offAi: 'AI images are still being set up and are not available yet.',
  },
}[lang];

/* ================= Kiểu dữ liệu ================= */

interface Media {
  kind: 'image' | 'video';
  origin: 'stock' | 'ai';
  /** stock: https://…; ai: blob: (chỉ trong bộ nhớ) */
  src: string;
  thumb: string;
  id: string;
  author: string;
  authorUrl: string;
  pageUrl: string;
}
interface Scene {
  id: string;
  text: string;
  keywords: string[];
  imagePrompt: string;
  media: Media | null;
}
interface Script {
  title: string;
  hook: string;
  scenes: Scene[];
  cta: string;
  caption: string;
  hashtags: string[];
}
interface Draft {
  v: 1;
  step: number;
  /** Ngôn ngữ video chọn ở bước 1 (cho lần viết kịch bản tới). Bản nháp cũ không có = 'vi'. */
  lang: VideoLang;
  /** Ngôn ngữ của kịch bản đang có (đặt khi viết xong). Bản nháp cũ = 'vi'. */
  scriptLang: VideoLang;
  topic: string;
  source: string;
  style: Style;
  lengthSec: LengthSec;
  voice: string;
  rate: number;
  script: Script | null;
  brandName: string;
  /** Độ nét đã chọn: 0 = theo máy (điện thoại 720, máy tính 1080). */
  res: 0 | 720 | 1080;
  subtitle: boolean;
  postText: string;
}
interface StockItem {
  id: string;
  kind: 'image' | 'video';
  src: string;
  thumb: string;
  author: string;
  authorUrl: string;
  pageUrl: string;
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
const str = (x: unknown, max: number) => (typeof x === 'string' ? x.replace(/\u0000/g, '').slice(0, max) : '');
const strList = (x: unknown, maxItems: number, maxLen: number) =>
  (Array.isArray(x) ? x : [])
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
let seq = 0;
const newId = () => `s${Date.now().toString(36)}${(++seq).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Ảnh/clip kho chỉ nhận từ máy chủ của Pexels (https); trang tác giả/ảnh chỉ nhận www.pexels.com. Khác → ''. */
const MEDIA_HOSTS = ['images.pexels.com', 'videos.pexels.com', 'www.pexels.com'];
const hostIn = (x: unknown, hosts: string[]) => {
  const u = safeUrl(x);
  if (!u) return '';
  try {
    return hosts.includes(new URL(u).hostname) ? u : '';
  } catch {
    return '';
  }
};
const pexelsUrl = (x: unknown) => hostIn(x, MEDIA_HOSTS);
const pexelsPage = (x: unknown) => hostIn(x, ['www.pexels.com']);

const cleanTag = (t: string) => t.replace(/^#+/, '').replace(/[\s#]+/g, '').slice(0, 60);

const parseMedia = (x: unknown): Media | null => {
  if (!isObj(x)) return null;
  // ảnh AI: bản nháp chỉ ghi dấu; tệp ảnh nằm trong IndexedDB, nạp lại bằng restoreAi() (src rỗng = đang nạp)
  if (x.origin === 'ai') return { kind: 'image', origin: 'ai', src: '', thumb: '', id: '', author: '', authorUrl: '', pageUrl: '' };
  if (x.origin !== 'stock') return null;
  const src = pexelsUrl(x.src);
  const thumb = pexelsUrl(x.thumb) || src;
  if (!src) return null;
  return {
    kind: x.kind === 'video' ? 'video' : 'image',
    origin: 'stock',
    src,
    thumb,
    id: str(x.id, 60),
    author: str(x.author, 80),
    authorUrl: pexelsPage(x.authorUrl),
    pageUrl: pexelsPage(x.pageUrl),
  };
};

const parseScene = (x: unknown): Scene | null => {
  if (!isObj(x)) return null;
  return {
    id: typeof x.id === 'string' && /^[a-z0-9]{1,40}$/i.test(x.id) ? x.id : newId(),
    text: str(x.text, MAX.sceneText),
    keywords: strList(x.keywords, 6, 40),
    imagePrompt: str(x.imagePrompt, MAX.prompt),
    media: parseMedia(x.media),
  };
};

/** Kịch bản từ trạm hoặc từ bản nháp → dạng sạch; sai hẳn → null. */
export const parseScript = (x: unknown): Script | null => {
  if (!isObj(x)) return null;
  const scenes = (Array.isArray(x.scenes) ? x.scenes : [])
    .map(parseScene)
    .filter((s): s is Scene => s !== null)
    .slice(0, MAX.scenes);
  if (!scenes.length) return null;
  return {
    title: str(x.title, MAX.title),
    hook: str(x.hook, MAX.hook),
    scenes,
    cta: str(x.cta, MAX.cta),
    caption: str(x.caption, MAX.caption),
    hashtags: strList(x.hashtags, 30, 60).map(cleanTag).filter(Boolean),
  };
};

const fresh = (): Draft => ({
  v: 1,
  step: 1,
  lang: 'vi',
  scriptLang: 'vi',
  topic: '',
  source: '',
  style: 'tips',
  lengthSec: 60,
  voice: VOICES[0],
  rate: 1,
  script: null,
  brandName: '',
  res: 0,
  subtitle: true,
  postText: '',
});

const parseDraft = (x: unknown): Draft => {
  const d = fresh();
  if (!isObj(x) || x.v !== 1) return d;
  d.topic = str(x.topic, MAX.topic);
  d.source = str(x.source, MAX.source);
  if ((STYLES as readonly unknown[]).includes(x.style)) d.style = x.style as Style;
  if ((LENGTHS as readonly unknown[]).includes(x.lengthSec)) d.lengthSec = x.lengthSec as LengthSec;
  d.lang = x.lang === 'en' ? 'en' : 'vi';
  d.scriptLang = x.scriptLang === 'en' ? 'en' : 'vi';
  if (typeof x.voice === 'string' && VOICE_RE.test(x.voice)) d.voice = x.voice;
  if (typeof x.rate === 'number' && x.rate >= 0.8 && x.rate <= 1.25) d.rate = x.rate;
  d.script = parseScript(x.script);
  d.brandName = str(x.brandName, MAX.brand);
  d.res = x.res === 720 || x.res === 1080 ? x.res : 0;
  d.subtitle = x.subtitle !== false;
  d.postText = str(x.postText, MAX.caption + 2000);
  const step = typeof x.step === 'number' ? Math.trunc(x.step) : 1;
  d.step = d.script ? Math.min(Math.max(step, 1), 5) : 1;
  return d;
};

/* ================= Bản nháp (localStorage, có thể không dùng được) — TÁCH THEO UID ================= */
// Máy dùng chung nhiều tài khoản: bản nháp nằm ở khóa `adsnl-xkai-draft-v1:<uid>`, ảnh AI ở kho IndexedDB `adsnl-xkai-<uid>`.
// Đăng xuất → xóa cả hai (wipeUser). Bản nháp kiểu cũ không có uid (`adsnl-xkai-draft-v1`, kho `adsnl-xkai`) bị bỏ ngay.

let draft: Draft = fresh();
let loaded = false;
/** uid sở hữu bản nháp / trạng thái đang nằm trong bộ nhớ ('' = chưa nạp). Chỉ ghi bản nháp khi trùng người đang đăng nhập. */
let ownerUid = '';
/** Tăng mỗi lần đặt lại (đổi tài khoản, Làm video mới, kịch bản mới): kết quả async về muộn của lượt cũ bị bỏ qua. */
let epoch = 0;
/** Chỉ tăng khi đổi tài khoản / đăng xuất (resetMemory). Trạng thái dịch vụ là của tài khoản, không bị bỏ khi làm kịch bản / video mới. */
let acct = 0;
const uidNow = () => me()?.uid ?? '';
const draftKey = (uid: string) => `${DRAFT_KEY}:${uid}`;
const LEGACY_DB = 'adsnl-xkai';
const dbName = (uid: string) => `${LEGACY_DB}-${uid}`;

const dropLegacy = () => {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* bỏ qua */
  }
  try {
    indexedDB.deleteDatabase(LEGACY_DB);
  } catch {
    /* bỏ qua */
  }
};

const loadDraft = (uid: string) => {
  dropLegacy();
  try {
    const raw = localStorage.getItem(draftKey(uid));
    draft = raw ? parseDraft(JSON.parse(raw)) : fresh();
  } catch {
    draft = fresh();
  }
};
let saveTimer = 0;
const saveNow = () => {
  window.clearTimeout(saveTimer);
  if (!loaded || !ownerUid || ownerUid !== uidNow()) return; // không bao giờ ghi bản nháp của A dưới tên B
  try {
    const copy = {
      ...draft,
      script: draft.script
        ? {
            ...draft.script,
            scenes: draft.script.scenes.map((s) => ({
              ...s,
              media: s.media?.origin === 'stock' ? s.media : s.media?.origin === 'ai' ? { origin: 'ai', kind: 'image' } : null,
            })),
          }
        : null,
    };
    localStorage.setItem(draftKey(ownerUid), JSON.stringify(copy));
  } catch {
    /* hết chỗ / chặn lưu: vẫn làm tiếp trong phiên này */
  }
};
const save = () => {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(saveNow, 400);
};
const clearDraft = () => {
  try {
    if (ownerUid) localStorage.removeItem(draftKey(ownerUid));
  } catch {
    /* bỏ qua */
  }
};

/* ---- Ảnh AI trong IndexedDB (kho riêng mỗi uid, khóa = id cảnh). Mọi lỗi đều bỏ qua: chỉ mất khả năng giữ ảnh qua lần tải trang. ---- */

const IDB_STORE = 'ai';
let dbP: Promise<IDBDatabase | null> | null = null;
let dbUid = '';
const closeDb = () => {
  const p = dbP;
  dbP = null;
  dbUid = '';
  void p?.then((db) => db?.close());
};
const openDb = (): Promise<IDBDatabase | null> => {
  const uid = ownerUid;
  if (!uid) return Promise.resolve(null);
  if (dbP && dbUid !== uid) closeDb();
  dbUid = uid;
  return (dbP ??= new Promise((resolve) => {
    try {
      const r = indexedDB.open(dbName(uid), 1);
      r.onupgradeneeded = () => r.result.createObjectStore(IDB_STORE);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => resolve(null);
      r.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  }));
};
const idbDo = async <T,>(mode: IDBTransactionMode, fn: (st: IDBObjectStore) => IDBRequest<T>): Promise<T | null> => {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const req = fn(db.transaction(IDB_STORE, mode).objectStore(IDB_STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
};
const aiPut = (id: string, blob: Blob) => void idbDo('readwrite', (st) => st.put(blob, id));
const aiDel = (id: string) => void idbDo('readwrite', (st) => st.delete(id));
const aiClear = () => void idbDo('readwrite', (st) => st.clear());
const aiGet = async (id: string): Promise<Blob | null> => {
  const v = await idbDo<unknown>('readonly', (st) => st.get(id));
  return v instanceof Blob && v.size > 0 ? v : null;
};

/** Xóa sạch dữ liệu Xây kênh AI của một tài khoản trên máy này (đăng xuất). */
const wipeUser = (uid: string) => {
  if (!uid) return;
  try {
    localStorage.removeItem(draftKey(uid));
  } catch {
    /* bỏ qua */
  }
  if (dbUid === uid) closeDb(); // kết nối còn mở sẽ chặn deleteDatabase
  try {
    indexedDB.deleteDatabase(dbName(uid));
  } catch {
    /* bỏ qua */
  }
  dropLegacy();
};

/** Sau khi đọc bản nháp: nạp lại ảnh AI từ IndexedDB; không còn ảnh thì bỏ chọn để cảnh tự tìm hình kho. */
const restoreAi = async () => {
  const ep = epoch;
  const scenes = draft.script?.scenes ?? [];
  const pending = scenes.filter((s) => s.media?.origin === 'ai' && !s.media.src);
  if (!pending.length) return;
  for (const sc of pending) {
    const blob = await aiGet(sc.id);
    if (ep !== epoch) return; // đã đổi tài khoản / làm video mới trong lúc chờ
    if (sc.media?.origin !== 'ai' || sc.media.src) continue; // khách đã đổi hình trong lúc chờ
    if (blob) {
      const url = URL.createObjectURL(blob);
      aiBlobs.set(sc.id, blob);
      sc.media = { kind: 'image', origin: 'ai', src: url, thumb: url, id: '', author: '', authorUrl: '', pageUrl: '' };
    } else {
      sc.media = null;
      searches.delete(sc.id);
    }
  }
  saveNow();
  if (isVisible('studio') && stage) {
    if (draft.step === 3) pending.forEach((sc) => redrawScene(sc.id));
    else rerenderKeepFocus();
    if (draft.step === 3) void autoSearch();
  }
};

/* ================= Gọi trạm ================= */

class StudioError extends Error {
  constructor(
    public code: Code,
    public serverMessage = '',
    /** Câu riêng do web tự đặt (vd kịch bản quá dài để đọc) — hiện thay câu chung của mã. */
    public local = '',
  ) {
    super(code);
  }
}

const TIMEOUT: Record<string, number> = { status: 20000, script: 90000, tts: 60000, stock: 30000, aiImage: 90000 };

/** Thời điểm các lời gọi trạm trong 60 giây gần nhất (để tìm hình tự động không vượt 20 yêu cầu/phút/người). */
const RATE_WINDOW_MS = 60000;
/** Tìm hình TỰ ĐỘNG chỉ gửi khi trong 60 giây gần nhất có < 16 lời gọi: chừa 4 chỗ cho thao tác của khách (nghe thử, ảnh AI…). */
const AUTO_MAX_PER_WINDOW = 16;
const callTimes: number[] = [];
const recentCalls = () => {
  const cut = Date.now() - RATE_WINDOW_MS;
  while (callTimes.length && callTimes[0] <= cut) callTimes.shift();
  return callTimes.length;
};
const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
/** Chờ tới khi còn chỗ trong cửa sổ 60 giây; false = khách đã rời bước 3 / rời mục (thôi tìm). */
const waitSlot = async (): Promise<boolean> => {
  for (;;) {
    if (draft.step !== 3 || !isVisible('studio')) return false;
    if (recentCalls() < AUTO_MAX_PER_WINDOW) return true;
    await sleep(Math.min(5000, Math.max(200, callTimes[0] + RATE_WINDOW_MS - Date.now() + 50)));
  }
};

const call = async (action: string, params: Obj = {}, signal?: AbortSignal): Promise<Obj> => {
  const user = me();
  if (!user) throw new StudioError('auth');
  const attempt = async (force: boolean): Promise<Obj> => {
    let idToken: string;
    try {
      idToken = await user.getIdToken(force);
    } catch {
      throw new StudioError(navigator.onLine === false ? 'net' : 'auth');
    }
    const ctl = new AbortController();
    const timer = window.setTimeout(() => ctl.abort(), TIMEOUT[action] ?? 45000);
    recentCalls();
    callTimes.push(Date.now());
    const onAbort = () => ctl.abort();
    signal?.addEventListener('abort', onAbort);
    try {
      const res = await fetch(aiStudio.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, idToken, ...params }),
        signal: ctl.signal,
      });
      let data: unknown;
      try {
        data = await res.json();
      } catch {
        throw new StudioError('upstream');
      }
      if (!isObj(data)) throw new StudioError('upstream');
      if (data.ok === true) return data;
      const code = typeof data.code === 'string' && (CODES as readonly string[]).includes(data.code) ? (data.code as Code) : 'unknown';
      throw new StudioError(code, str(data.message, 300));
    } catch (e) {
      if (e instanceof StudioError) throw e;
      if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
      throw new StudioError(ctl.signal.aborted ? 'timeout' : 'net');
    } finally {
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  };
  try {
    return await attempt(false);
  } catch (e) {
    // Token có thể vừa hết hạn: xin token mới một lần rồi thử lại
    if (e instanceof StudioError && e.code === 'auth') return attempt(true);
    throw e;
  }
};

const b64ToBlob = (b64: unknown, mime: string): Blob | null => {
  if (typeof b64 !== 'string' || !b64 || b64.length > 30_000_000) return null;
  try {
    const bin = atob(b64.replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
};

/* ================= Trạng thái phiên (bộ nhớ) ================= */

interface Status {
  month: string;
  used: number;
  limit: number;
  ready: { script: boolean; tts: boolean; stock: boolean; aiImage: boolean };
  voices: string[] | null;
}
let status: Status | null = null;
let statusAt = 0;
let statusErr: StudioError | null = null;
let statusLoading = false;

/** Kết quả tìm hình theo cảnh (chỉ trong bộ nhớ). */
interface Search {
  query: string;
  kind: 'photo' | 'video';
  page: number;
  items: StockItem[];
  loading: boolean;
  error: StudioError | null;
}
const searches = new Map<string, Search>();
const stockCache = new Map<string, StockItem[]>();
/** Ảnh AI theo cảnh: URL blob: đang dùng (giải phóng khi đổi). */
const aiBlobs = new Map<string, Blob>();
const aiBusy = new Set<string>();

/** Giọng đọc đã tạo: theo (giọng, tốc độ, chữ) — không gọi lại khi không đổi. */
const ttsCache = new Map<string, Blob>();
let ttsAudioUrl = '';
let ttsBusy = false;

interface Output {
  /** Số cảnh (1-based) bộ dựng báo không tải được hình. */
  failed: number[];
  url: string;
  blob: Blob;
  mime: string;
  durationSec: number;
  key: string;
}
let output: Output | null = null;
let renderCtl: AbortController | null = null;
let renderProgress = -1; // -1 = không dựng; 0..1 đang dựng
let renderPhase: 'voice' | 'video' = 'video';
let scriptBusy = false;

/* ================= Tiện ích giao diện ================= */

let root: HTMLElement | null = null;
let alertBox: HTMLElement | null = null;
let quotaEl: HTMLElement | null = null;
let stepBar: HTMLElement | null = null;
let stage: HTMLElement | null = null;

const spinner = () => h('span', { class: 'spinner', 'aria-hidden': 'true' });

const field = (id: string, label: string, control: HTMLElement, extra: (Node | null)[] = [], hint?: string) => {
  const labelEl = h('label', { for: id }, label);
  return h('div', { class: 'field xk-field' }, labelEl, hint ? h('p', { class: 'xk-hint', id: `${id}-hint`, text: hint }) : null, control, ...extra);
};

const errText = (e: StudioError, ctx: 'script' | 'tts' | 'stock' | 'aiImage' | 'status' = 'script') => {
  if (e.local) return e.local;
  if (e.code === 'quota' && ctx === 'aiImage') return TEXT.err.quotaImage;
  if (e.code === 'unknown' && e.serverMessage) return e.serverMessage;
  return TEXT.err[e.code];
};

/** Báo lỗi trong ô thông báo chung (role=alert) kèm hướng làm tiếp. */
const showError = (e: unknown, ctx: 'script' | 'tts' | 'stock' | 'aiImage' | 'status', retry?: () => void) => {
  if (!alertBox) return;
  if (e instanceof DOMException && e.name === 'AbortError') return;
  const err = e instanceof StudioError ? e : new StudioError('unknown');
  alertBox.replaceChildren();
  alertBox.dataset.kind = 'error';
  alertBox.dataset.code = err.code;
  alertBox.append(h('p', { text: errText(err, ctx) }));
  const actions = h('div', { class: 'xk-alert-actions' });
  if (err.code === 'auth') actions.append(h('button', { type: 'button', class: 'btn btn-sm', onclick: () => location.reload() }, TEXT.reload));
  if (err.code === 'nokey' || err.code === 'budget' || (err.code === 'quota' && ctx !== 'aiImage')) {
    const ch = primaryChannel[lang];
    actions.append(h('a', { class: 'btn btn-sm', href: ch.href, target: '_blank', rel: 'noopener' }, icon(ch.icon as IconName), TEXT.contact));
  }
  if (retry && (err.code === 'upstream' || err.code === 'busy' || err.code === 'net' || err.code === 'timeout' || err.code === 'unknown')) {
    actions.append(
      h('button', {
        type: 'button',
        class: 'btn btn-sm',
        onclick: () => {
          clearAlert();
          retry();
        },
        text: TEXT.retry,
      }),
    );
  }
  if (actions.childElementCount) alertBox.append(actions);
  alertBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
};
const clearAlert = () => {
  if (!alertBox) return;
  alertBox.replaceChildren();
  delete alertBox.dataset.code;
};
const info = (text: string, kind: 'info' | 'success' = 'info') => {
  if (!alertBox) return;
  alertBox.replaceChildren(h('p', { text }));
  alertBox.dataset.kind = kind;
  delete alertBox.dataset.code;
};

const busyButton = (btn: HTMLButtonElement, on: boolean, label: string) => {
  btn.disabled = on;
  if (on) {
    btn.setAttribute('aria-busy', 'true');
    btn.replaceChildren(spinner(), h('span', { text: label }));
  } else {
    btn.removeAttribute('aria-busy');
  }
};

/* ================= Lượt & trạng thái trạm ================= */

const quotaLeft = () => (status ? Math.max(0, status.limit - status.used) : null);

const renderQuota = () => {
  if (!quotaEl) return;
  if (statusLoading && !status) {
    quotaEl.replaceChildren(spinner(), h('span', { text: TEXT.quotaLoading }));
    return;
  }
  if (!status) {
    quotaEl.replaceChildren();
    return;
  }
  const left = quotaLeft() ?? 0;
  quotaEl.dataset.low = left === 0 ? 'zero' : left <= 3 ? 'low' : 'ok';
  quotaEl.replaceChildren(icon('spark'), h('span', { text: TEXT.quota(left, status.limit) }));
};

const parseStatus = (d: Obj): Status => {
  const q = isObj(d.quota) ? d.quota : {};
  const r = isObj(d.ready) ? d.ready : {};
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
  const voices = strList(d.voices, 40, 40).filter((v) => VOICE_RE.test(v));
  return {
    month: str(q.month, 7),
    used: num(q.used),
    limit: num(q.limit),
    ready: { script: r.script !== false, tts: r.tts !== false, stock: r.stock !== false, aiImage: r.aiImage !== false },
    voices: voices.length ? voices : null,
  };
};

const statusSig = () => (status ? JSON.stringify([status.ready, status.voices]) : '');
let shownSig = '';

const loadStatus = async (force = false) => {
  if (statusLoading || (!force && status && Date.now() - statusAt < 60000)) return;
  statusLoading = true;
  renderQuota();
  const a = acct;
  try {
    const st = parseStatus(await call('status'));
    if (a !== acct) return; // lượt cũ của tài khoản khác
    status = st;
    statusAt = Date.now();
    statusErr = null;
  } catch (e) {
    if (a !== acct) return;
    statusErr = e instanceof StudioError ? e : new StudioError('unknown');
    if (isVisible('studio')) showError(statusErr, 'status', () => void loadStatus(true));
  } finally {
    if (a === acct) statusLoading = false; // đổi tài khoản giữa chừng: resetMemory đã đặt false
  }
  if (isVisible('studio')) {
    renderQuota();
    // chỉ vẽ lại bước khi điều bước đó phụ thuộc (dịch vụ sẵn sàng, danh sách giọng) đổi — không làm mất chữ khách đang gõ
    const sig = statusSig();
    if (sig !== shownSig) rerenderKeepFocus();
  }
};

/** Trạm đã có giọng tiếng Anh (status liệt kê) — điều kiện mở lựa chọn English. Trạm cũ không trả voices → chưa. */
const enReady = () => Boolean(status?.voices?.some((v) => voiceLang(v) === 'en'));

/** Giọng của một ngôn ngữ (danh sách của trạm nếu có, không thì danh sách mặc định); giọng đang chọn sai ngôn ngữ → giọng đầu. */
const voiceList = (l: VideoLang): string[] => {
  const fromStation = (status?.voices ?? []).filter((v) => voiceLang(v) === l);
  const list = fromStation.length ? fromStation : [...defaultVoices(l)];
  if (!list.includes(draft.voice)) draft.voice = list[0];
  return list;
};

/* ================= Khung chung: thanh bước + nội dung bước ================= */

const canGo = (step: number) => step === 1 || Boolean(draft.script);
const locked = () => scriptBusy || renderProgress >= 0;

const renderStepBar = () => {
  if (!stepBar) return;
  stepBar.replaceChildren(
    ...TEXT.steps.map((label, i) => {
      const n = i + 1;
      const current = draft.step === n;
      const done = n < draft.step && canGo(n);
      const btn = h(
        'button',
        {
          type: 'button',
          class: `xk-step${current ? ' is-current' : ''}${done ? ' is-done' : ''}`,
          'aria-current': current ? 'step' : null,
          disabled: !canGo(n) || (locked() && !current),
          'data-step': n,
          onclick: () => goStep(n),
        },
        h('span', { class: 'xk-step-num', 'aria-hidden': 'true' }, done ? icon('check') : String(n)),
        h('span', { class: 'xk-step-label' }, h('span', { class: 'visually-hidden', text: `${TEXT.stepN(n)}: ` }), label),
      );
      return h('li', {}, btn);
    }),
  );
};

const goStep = (n: number) => {
  if (!canGo(n) || locked()) return;
  if (draft.step === 2 && n > 2 && !checkScenes()) return;
  draft.step = n;
  saveNow();
  clearAlert();
  renderStepBar();
  renderStage(true);
};

/** Dừng và nhả âm thanh / video sắp bị gỡ khỏi trang (tránh phần tử đã gỡ vẫn tải URL blob: đã giải phóng). */
const stopMedia = (el: Element) =>
  el.querySelectorAll('audio, video').forEach((m) => {
    const media = m as HTMLMediaElement;
    media.pause();
    media.removeAttribute('src');
    media.load();
  });

/** Vẽ lại bước hiện tại nhưng giữ con trỏ (và vị trí con trỏ chữ) ở ô đang gõ. */
const rerenderKeepFocus = () => {
  const a = document.activeElement as HTMLInputElement | null;
  const id = a && stage?.contains(a) ? a.id : '';
  let sel: [number | null, number | null] | null = null;
  try {
    sel = id && a ? [a.selectionStart, a.selectionEnd] : null;
  } catch {
    sel = null;
  }
  renderStage(false);
  if (!id) return;
  const el = document.getElementById(id) as HTMLInputElement | null;
  el?.focus({ preventScroll: true });
  try {
    if (el && sel && sel[0] !== null) el.setSelectionRange(sel[0], sel[1]);
  } catch {
    /* ô không có con trỏ chữ */
  }
};

/** Vẽ lại bước hiện tại. focus = đưa tiêu đề bước vào tầm nhìn + con trỏ bàn phím (khi đổi bước). */
const renderStage = (focus: boolean) => {
  if (!stage) return;
  const step = canGo(draft.step) ? draft.step : 1;
  draft.step = step;
  shownSig = statusSig();
  // từ bước 2: giọng phải cùng ngôn ngữ với kịch bản (khách có thể vừa đổi ngôn ngữ ở bước 1 mà chưa viết lại)
  if (step >= 2 && draft.script) voiceList(draft.scriptLang);
  const body = [stepTopic, stepScript, stepMedia, stepRender, stepPost][step - 1]();
  stopMedia(stage);
  stage.replaceChildren(body);
  stage.dataset.step = String(step);
  renderStepBar();
  if (focus) {
    const title = stage.querySelector<HTMLElement>('.xk-title');
    title?.focus({ preventScroll: true });
    root?.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior });
  }
  if (step === 3) autoSearch();
};

const head = (n: number, title: string, lead: string) =>
  h('div', { class: 'xk-head' }, h('p', { class: 'xk-kicker', text: TEXT.stepN(n) }), h('h2', { class: 'xk-title', tabindex: '-1', text: title }), h('p', { class: 'panel-lead', text: lead }));

const navRow = (...items: (Node | null)[]) => h('div', { class: 'xk-nav' }, ...items);
const backBtn = (to: number) => h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => goStep(to) }, icon('arrow-left'), TEXT.back);

/* ================= Bước 1: Chủ đề ================= */

const radios = <T extends string | number>(name: string, legend: string, values: readonly T[], label: (v: T) => string, current: T, onPick: (v: T) => void) =>
  h(
    'fieldset',
    { class: 'xk-choices' },
    h('legend', { text: legend }),
    h(
      'div',
      { class: 'xk-opts' },
      ...values.map((v) => {
        const input = h('input', { type: 'radio', name, value: String(v), checked: v === current, onchange: () => onPick(v) });
        return h('label', { class: 'xk-opt' }, input, h('span', { text: label(v) }));
      }),
    ),
  );

/** Đổi giọng / tốc độ ở bước 3: chỉ vẽ lại ô giọng đọc, giữ con trỏ ở ô vừa chọn. */
const afterVoiceChange = (id: string) => {
  markStale();
  if (draft.step !== 3) return;
  renderVoiceBox();
  stage?.querySelector<HTMLElement>(`#${id}`)?.focus();
};
const voiceSelect = (id: string, l: VideoLang) => {
  const sel = h('select', { id, onchange: () => {
    draft.voice = sel.value;
    save();
    afterVoiceChange(id);
  } });
  voiceList(l).forEach((v, i) => sel.append(h('option', { value: v, selected: v === draft.voice, text: TEXT.voiceName(v, i + 1) })));
  return sel;
};

/** Ô chọn ngôn ngữ video (bước 1). Đổi ngôn ngữ → chọn lại giọng mặc định của ngôn ngữ đó. */
const langPicker = () => {
  const enOk = enReady();
  const offNote = status && !enOk;
  return h(
    'fieldset',
    { class: 'xk-choices xk-lang', 'aria-describedby': offNote ? 'xk-lang-hint xk-lang-note' : 'xk-lang-hint' },
    h('legend', { text: TEXT.videoLang }),
    h('p', { class: 'xk-hint', id: 'xk-lang-hint', text: TEXT.langHint }),
    h(
      'div',
      { class: 'xk-opts' },
      ...VIDEO_LANGS.map((l) => {
        const input = h('input', {
          type: 'radio',
          name: 'xk-lang',
          id: `xk-lang-${l}`,
          value: l,
          lang: l,
          checked: draft.lang === l,
          disabled: l === 'en' && !enOk,
          onchange: () => {
            if (draft.lang === l) return;
            draft.lang = l;
            draft.voice = defaultVoices(l)[0];
            voiceList(l); // trạm có danh sách riêng: lấy giọng đầu của trạm
            save();
            markStale();
            rerenderKeepFocus();
          },
        });
        return h('label', { class: 'xk-opt', for: `xk-lang-${l}` }, input, h('span', { lang: l, text: TEXT.langNames[l] }));
      }),
    ),
    offNote ? h('p', { class: 'xk-note xk-note--warn', id: 'xk-lang-note', text: TEXT.langOff }) : null,
  );
};
const rateSelect = (id: string) => {
  const sel = h('select', { id, onchange: () => {
    draft.rate = Number(sel.value);
    save();
    afterVoiceChange(id);
  } });
  RATES.forEach((r, i) => sel.append(h('option', { value: String(r), selected: r === draft.rate, text: `${TEXT.rates[i]} (${r}×)` })));
  return sel;
};

const counter = (el: HTMLInputElement | HTMLTextAreaElement, max: number) => {
  const out = h('p', { class: 'xk-count', 'aria-live': 'off' });
  const upd = () => {
    out.textContent = TEXT.chars(el.value.length, max);
    out.classList.toggle('is-full', el.value.length >= max);
    // trình đọc màn hình chỉ đọc bộ đếm khi gần chạm giới hạn (≥ 90%), không đọc mỗi phím gõ
    out.setAttribute('aria-live', el.value.length >= max * 0.9 ? 'polite' : 'off');
  };
  el.addEventListener('input', upd);
  upd();
  return out;
};

const stepTopic = () => {
  const topic = h('input', { id: 'xk-topic', type: 'text', maxlength: MAX.topic, placeholder: TEXT.topicPh, autocomplete: 'off', 'aria-describedby': 'xk-topic-err' });
  topic.value = draft.topic;
  const topicErr = h('p', { class: 'field-error', id: 'xk-topic-err' });
  topic.addEventListener('input', () => {
    draft.topic = topic.value;
    topic.removeAttribute('aria-invalid');
    topicErr.textContent = '';
    save();
  });
  const source = h('textarea', { id: 'xk-source', rows: 6, maxlength: MAX.source, 'aria-describedby': 'xk-source-hint xk-source-count' });
  source.value = draft.source;
  source.addEventListener('input', () => {
    draft.source = source.value;
    save();
  });
  const count = counter(source, MAX.source);
  count.id = 'xk-source-count';

  const offScript = status && !status.ready.script;
  // English mà trạm chưa có giọng tiếng Anh (trạm cũ / đang tải status): không cho viết — trạm cũ sẽ trả kịch bản tiếng Việt
  const langBlocked = draft.lang === 'en' && !enReady();
  const writeBtn = h('button', { type: 'button', class: 'btn btn-primary', id: 'xk-write', disabled: Boolean(offScript) || scriptBusy || langBlocked }, icon('spark'), TEXT.write);
  if (scriptBusy) busyButton(writeBtn, true, TEXT.writing);
  writeBtn.addEventListener('click', async () => {
    const t = topic.value.trim();
    if (!t) {
      topic.setAttribute('aria-invalid', 'true');
      topicErr.textContent = TEXT.topicNeed;
      topic.focus();
      return;
    }
    if (draft.lang === 'en' && !enReady()) return;
    if (draft.script) {
      const ok = await confirmDialog({ title: TEXT.rewriteAsk, body: [TEXT.rewriteBody], confirm: TEXT.rewriteOk, cancel: TEXT.cancel });
      if (!ok.ok) return;
    }
    void writeScript();
  });

  return h(
    'section',
    { class: 'panel xk-panel' },
    head(1, TEXT.h1, TEXT.lead1),
    h('div', { class: 'xk-form' },
      langPicker(),
      draft.script && draft.scriptLang !== draft.lang ? h('p', { class: 'xk-note xk-note--warn', id: 'xk-lang-mismatch', text: TEXT.langMismatch(draft.scriptLang, draft.lang) }) : null,
      field('xk-topic', TEXT.topic, topic, [topicErr]),
      h('div', { class: 'field xk-field' },
        h('label', { for: 'xk-source' }, TEXT.source, ' ', h('span', { class: 'optional', text: TEXT.optional })),
        h('p', { class: 'xk-hint', id: 'xk-source-hint', text: TEXT.sourceHint }),
        source,
        count,
      ),
      radios('xk-style', TEXT.style, STYLES, (s) => TEXT.styles[s], draft.style, (v) => {
        draft.style = v;
        save();
      }),
      radios('xk-len', TEXT.length, LENGTHS, (n) => TEXT.sec(n), draft.lengthSec, (v) => {
        draft.lengthSec = v;
        save();
      }),
      h('div', { class: 'xk-row2' }, field('xk-voice', TEXT.voice, voiceSelect('xk-voice', draft.lang)), field('xk-rate', TEXT.rate, rateSelect('xk-rate'))),
    ),
    offScript ? h('p', { class: 'xk-note xk-note--warn', text: TEXT.offScript }) : null,
    h('p', { class: 'xk-note', text: TEXT.costScript }),
    navRow(
      writeBtn,
      draft.script ? h('button', { type: 'button', class: 'btn', onclick: () => goStep(2) }, TEXT.toScript, icon('arrow')) : null,
    ),
  );
};

const writeScript = async () => {
  if (scriptBusy) return;
  scriptBusy = true;
  clearAlert();
  renderStage(false);
  const ep = epoch;
  const lang = draft.lang;
  try {
    const d = await call('script', { topic: draft.topic.trim().slice(0, MAX.topic), source: draft.source.trim().slice(0, MAX.source), style: draft.style, lengthSec: draft.lengthSec, lang });
    if (ep !== epoch) return; // đã đổi tài khoản trong lúc chờ
    const script = parseScript(d.script);
    if (!script) throw new StudioError('upstream');
    // kịch bản mới: bỏ kết quả tìm hình / ảnh AI / video của kịch bản cũ
    epoch += 1;
    searches.clear();
    releaseAi();
    dropOutput();
    draft.script = script;
    draft.scriptLang = lang;
    voiceList(lang); // giọng đang chọn phải cùng ngôn ngữ với kịch bản
    draft.postText = composePost(script);
    draft.step = 2;
    if (status) status.used += 1;
    scriptBusy = false;
    saveNow();
    renderQuota();
    renderStage(true);
    void loadStatus(true);
  } catch (e) {
    if (ep !== epoch) return;
    scriptBusy = false;
    renderStage(false);
    showError(e, 'script', () => void writeScript());
  }
};

/* ================= Bước 2: Kịch bản ================= */

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const narration = (s: Script) => [s.hook, ...s.scenes.map((x) => x.text), s.cta].map((x) => x.trim()).filter(Boolean).join(' ');
const estimateSec = (s: Script) => Math.max(1, Math.round(words(narration(s)) / (WORDS_PER_SEC[draft.scriptLang] * draft.rate)));

const composePost = (s: Script) => [s.caption.trim(), s.hashtags.map((t) => `#${t}`).join(' ')].filter(Boolean).join('\n\n');

const checkScenes = () => {
  const s = draft.script;
  if (!s) return false;
  const empty = s.scenes.findIndex((x) => !x.text.trim());
  if (empty >= 0) {
    info(TEXT.needText);
    if (alertBox) alertBox.dataset.kind = 'error';
    stage?.querySelector<HTMLTextAreaElement>(`#xk-sc-${empty}`)?.focus();
    return false;
  }
  return true;
};

const textArea = (id: string, value: string, max: number, rows: number, onInput: (v: string) => void, describedBy?: string) => {
  const ta = h('textarea', { id, rows, maxlength: max, 'aria-describedby': describedBy ?? null });
  ta.value = value;
  ta.addEventListener('input', () => {
    onInput(ta.value);
    save();
  });
  return ta;
};
const textInput = (id: string, value: string, max: number, onInput: (v: string) => void, attrs: Record<string, string> = {}) => {
  const el = h('input', { id, type: 'text', maxlength: max, autocomplete: 'off', ...attrs });
  el.value = value;
  el.addEventListener('input', () => {
    onInput(el.value);
    save();
  });
  return el;
};

const moveScene = (i: number, d: -1 | 1) => {
  const s = draft.script;
  if (!s) return;
  const j = i + d;
  if (j < 0 || j >= s.scenes.length) return;
  [s.scenes[i], s.scenes[j]] = [s.scenes[j], s.scenes[i]];
  saveNow();
  renderStage(false);
  // giữ con trỏ bàn phím ở nút vừa bấm của cảnh vừa chuyển (nếu nút đó còn bấm được)
  const target = stage?.querySelector<HTMLButtonElement>(`[data-move="${d}"][data-i="${j}"]`);
  (target && !target.disabled ? target : stage?.querySelector<HTMLElement>(`#xk-sc-${j}`))?.focus();
};

const stepScript = () => {
  const s = draft.script!;
  const est = h('p', { class: 'xk-note', id: 'xk-est', 'aria-live': 'polite', text: TEXT.estimate(estimateSec(s)) });
  const updEst = () => (est.textContent = TEXT.estimate(estimateSec(s)));
  const left = quotaLeft();

  const sceneItems = s.scenes.map((sc, i) => {
    const n = i + 1;
    const ta = textArea(`xk-sc-${i}`, sc.text, MAX.sceneText, 3, (v) => {
      sc.text = v;
      updEst();
    });
    const kw = textInput(`xk-kw-${i}`, sc.keywords.join(', '), 200, (v) => {
      sc.keywords = v.split(',').map((x) => x.trim().slice(0, 40)).filter(Boolean).slice(0, 6);
      searches.delete(sc.id);
    }, { 'aria-describedby': 'xk-kw-hint' });
    return h(
      'li',
      { class: 'xk-scene', 'data-scene': sc.id },
      h('div', { class: 'xk-scene-head' },
        h('h3', { class: 'xk-scene-title', text: TEXT.scene(n) }),
        h('div', { class: 'xk-scene-tools' },
          h('button', { type: 'button', class: 'btn btn-sm xk-icon-btn', 'aria-label': TEXT.up(n), title: TEXT.up(n), disabled: i === 0, 'data-move': '-1', 'data-i': i, onclick: () => moveScene(i, -1) }, icon('chevron', 'xk-up'), h('span', { class: 'xk-tool-text', text: TEXT.upShort })),
          h('button', { type: 'button', class: 'btn btn-sm xk-icon-btn', 'aria-label': TEXT.down(n), title: TEXT.down(n), disabled: i === s.scenes.length - 1, 'data-move': '1', 'data-i': i, onclick: () => moveScene(i, 1) }, icon('chevron'), h('span', { class: 'xk-tool-text', text: TEXT.downShort })),
          h('button', { type: 'button', class: 'btn btn-sm xk-icon-btn xk-del', 'aria-label': TEXT.del(n), title: TEXT.del(n), disabled: s.scenes.length <= 1, onclick: () => {
            s.scenes.splice(i, 1);
            searches.delete(sc.id);
            if (sc.media?.origin === 'ai' && sc.media.src) URL.revokeObjectURL(sc.media.src);
            aiBlobs.delete(sc.id);
            aiDel(sc.id);
            saveNow();
            renderStage(false);
            stage?.querySelector<HTMLElement>(`#xk-sc-${Math.min(i, s.scenes.length - 1)}`)?.focus();
          } }, icon('x'), h('span', { class: 'xk-tool-text', text: TEXT.delShort })),
        ),
      ),
      field(`xk-sc-${i}`, TEXT.sceneText, ta),
      field(`xk-kw-${i}`, TEXT.keywords, kw),
    );
  });

  const addBtn = h('button', { type: 'button', class: 'btn btn-sm', id: 'xk-add', disabled: s.scenes.length >= MAX.scenes, onclick: () => {
    if (s.scenes.length >= MAX.scenes) return;
    s.scenes.push({ id: newId(), text: '', keywords: [], imagePrompt: '', media: null });
    saveNow();
    renderStage(false);
    stage?.querySelector<HTMLElement>(`#xk-sc-${s.scenes.length - 1}`)?.focus();
  } }, icon('plus'), TEXT.addScene);

  const hashtags = textInput('xk-tags', s.hashtags.map((t) => `#${t}`).join(' '), 1200, (v) => {
    s.hashtags = v.split(/\s+/).map(cleanTag).filter(Boolean).slice(0, 30);
    draft.postText = composePost(s);
  }, { 'aria-describedby': 'xk-tags-hint' });

  return h(
    'section',
    { class: 'panel xk-panel' },
    head(2, TEXT.h2, TEXT.lead2),
    left !== null ? h('p', { class: 'xk-note xk-quota-line', text: TEXT.quotaLeft(left) }) : null,
    h('div', { class: 'xk-form' },
      field('xk-title-in', TEXT.title, textInput('xk-title-in', s.title, MAX.title, (v) => (s.title = v))),
      field('xk-hook', TEXT.hook, textArea('xk-hook', s.hook, MAX.hook, 2, (v) => {
        s.hook = v;
        updEst();
      })),
      h('p', { class: 'visually-hidden', id: 'xk-kw-hint', text: TEXT.keywordsHint }),
      h('ol', { class: 'xk-scenes' }, ...sceneItems),
      h('div', { class: 'xk-add-row' }, addBtn, s.scenes.length >= MAX.scenes ? h('span', { class: 'xk-hint', text: TEXT.maxScenes }) : null),
      field('xk-cta', TEXT.cta, textArea('xk-cta', s.cta, MAX.cta, 2, (v) => {
        s.cta = v;
        updEst();
      })),
      field('xk-caption', TEXT.caption, textArea('xk-caption', s.caption, MAX.caption, 4, (v) => {
        s.caption = v;
        draft.postText = composePost(s);
      })),
      field('xk-tags', TEXT.hashtags, hashtags, [], TEXT.hashtagsHint),
    ),
    est,
    navRow(backBtn(1), h('button', { type: 'button', class: 'btn btn-primary', id: 'xk-next-2', onclick: () => goStep(3) }, TEXT.toMedia, icon('arrow'))),
  );
};

/* ================= Bước 3: Hình & giọng ================= */

const parseStock = (d: Obj): StockItem[] =>
  (Array.isArray(d.items) ? d.items : [])
    .filter(isObj)
    .slice(0, 30)
    .map((x) => ({
      id: typeof x.id === 'number' || typeof x.id === 'string' ? String(x.id).slice(0, 60) : '',
      kind: (x.kind === 'video' ? 'video' : 'image') as StockItem['kind'],
      src: pexelsUrl(x.src),
      thumb: pexelsUrl(x.thumb) || pexelsUrl(x.src),
      author: str(x.author, 80),
      authorUrl: pexelsPage(x.authorUrl),
      pageUrl: pexelsPage(x.pageUrl),
    }))
    .filter((x) => x.src && x.thumb);

const toMedia = (it: StockItem): Media => ({ ...it, origin: 'stock' });

const sceneQuery = (sc: Scene) => (sc.keywords.join(' ') || sc.text).trim().slice(0, MAX.query);

const runSearch = async (sc: Scene, query: string, kind: 'photo' | 'video', page: number) => {
  const q = query.trim().slice(0, MAX.query);
  if (!q) return;
  const cur: Search = { query: q, kind, page, items: searches.get(sc.id)?.items ?? [], loading: true, error: null };
  searches.set(sc.id, cur);
  redrawScene(sc.id);
  const cacheKey = `${kind}|${page}|${q.toLowerCase()}`;
  const ep = epoch;
  try {
    let items = stockCache.get(cacheKey);
    if (!items) {
      items = parseStock(await call('stock', { query: q, kind, page }));
      if (ep !== epoch) return;
      stockCache.set(cacheKey, items);
    }
    cur.items = items;
    if (!sc.media && items[0] && !aiBlobs.has(sc.id)) {
      sc.media = toMedia(items[0]);
      saveNow();
    }
  } catch (e) {
    if (ep !== epoch) return;
    cur.error = e instanceof StudioError ? e : new StudioError('unknown');
    if (cur.error.code !== 'busy' && cur.error.code !== 'upstream' && cur.error.code !== 'net' && cur.error.code !== 'timeout') showError(cur.error, 'stock');
  } finally {
    cur.loading = false;
  }
  redrawScene(sc.id);
};

let autoRunning = false;
const autoSearch = async () => {
  if (autoRunning || (status && !status.ready.stock)) return;
  autoRunning = true;
  const ep = epoch;
  try {
    // tuần tự, để không vượt giới hạn 20 yêu cầu/phút của trạm
    for (const sc of draft.script?.scenes ?? []) {
      if (ep !== epoch) break;
      if (searches.has(sc.id)) continue;
      const q = sceneQuery(sc);
      if (!q) continue;
      if (!(await waitSlot())) break;
      if (searches.has(sc.id)) continue; // khách tự tìm trong lúc chờ
      await runSearch(sc, q, sc.media?.kind === 'video' ? 'video' : 'photo', 1);
      const err = searches.get(sc.id)?.error;
      if (err?.code === 'busy') {
        // trạm báo quá nhanh (vd khách vừa thao tác nhiều): chờ 20 giây rồi tìm tiếp từ cảnh này
        searches.delete(sc.id);
        window.setTimeout(() => void autoSearch(), 20000);
        break;
      }
      if (err && (err.code === 'off' || err.code === 'nokey' || err.code === 'auth' || err.code === 'budget')) break;
    }
  } finally {
    autoRunning = false;
  }
};

const mediaUrl = (sc: Scene): string => sc.media?.thumb ?? '';

const credit = (m: Media) => {
  if (m.origin === 'ai') return h('p', { class: 'xk-credit', text: TEXT.aiImage });
  const who = m.author || 'Pexels';
  const label = m.kind === 'video' ? TEXT.creditVideo(who) : TEXT.credit(who);
  const link = m.authorUrl || m.pageUrl;
  return h('p', { class: 'xk-credit' }, link ? h('a', { href: link, target: '_blank', rel: 'noopener noreferrer', class: 'text-link', text: label }) : label);
};

const sceneMediaCard = (sc: Scene, i: number) => {
  const n = i + 1;
  const se = searches.get(sc.id);
  const preview: HTMLElement = sc.media && !sc.media.thumb
    ? h('div', { class: 'xk-preview xk-preview--empty', 'aria-busy': 'true' }, spinner())
    : sc.media
    ? h('div', { class: 'xk-preview' },
        h('img', { src: mediaUrl(sc), alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' }),
        sc.media.kind === 'video' ? h('span', { class: 'xk-badge' }, icon('play'), TEXT.kinds.video) : null,
      )
    : h('div', { class: 'xk-preview xk-preview--empty' }, icon('search'), h('span', { text: TEXT.noMedia }));

  const q = h('input', { id: `xk-q-${i}`, type: 'search', maxlength: MAX.query, autocomplete: 'off', 'aria-label': TEXT.searchLabel(n) });
  q.value = se?.query ?? sceneQuery(sc);
  const kind = h('select', { id: `xk-k-${i}`, 'aria-label': `${TEXT.kind} – ${TEXT.scene(n)}` },
    h('option', { value: 'photo', text: TEXT.kinds.photo, selected: (se?.kind ?? 'photo') === 'photo' }),
    h('option', { value: 'video', text: TEXT.kinds.video, selected: se?.kind === 'video' }),
  );
  const offStock = Boolean(status && !status.ready.stock);
  const form = h('form', { class: 'xk-search', role: 'search' },
    q,
    kind,
    h('button', { type: 'submit', class: 'btn btn-sm', disabled: offStock || se?.loading }, icon('search'), h('span', { text: TEXT.search })),
  );
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    void runSearch(sc, q.value, kind.value === 'video' ? 'video' : 'photo', 1);
  });

  const grid = se?.items.length
    ? h('ul', { class: 'xk-grid' },
        ...se.items.map((it, k) => {
          const on = sc.media?.origin === 'stock' && sc.media.src === it.src;
          return h('li', {},
            h('button', { type: 'button', class: 'xk-thumb', 'aria-pressed': on ? 'true' : 'false', 'aria-label': TEXT.pick(k + 1, it.author), onclick: () => {
              if (sc.media?.origin === 'ai' && sc.media.src) URL.revokeObjectURL(sc.media.src);
              sc.media = toMedia(it);
              aiBlobs.delete(sc.id);
              aiDel(sc.id);
              saveNow();
              redrawScene(sc.id);
              stage?.querySelector<HTMLElement>(`[data-scene="${sc.id}"] .xk-thumb[aria-pressed="true"]`)?.focus();
            } },
              h('img', { src: it.thumb, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' }),
              it.kind === 'video' ? h('span', { class: 'xk-thumb-kind' }, icon('play')) : null,
              on ? h('span', { class: 'xk-thumb-on' }, icon('check')) : null,
            ),
          );
        }),
      )
    : null;

  const status3 = se?.loading
    ? h('p', { class: 'xk-hint', role: 'status' }, spinner(), ' ', TEXT.searching)
    : se && !se.error && !se.items.length
      ? h('p', { class: 'xk-hint', text: TEXT.noResult })
      : se?.error
        ? h('p', { class: 'xk-hint xk-hint--err', 'data-code': se.error.code, text: errText(se.error, 'stock') })
        : null;

  const aiOff = Boolean(status && !status.ready.aiImage);
  const aiBtn = h('button', { type: 'button', class: 'btn btn-sm', 'data-ai': sc.id, disabled: aiOff || aiBusy.has(sc.id), title: TEXT.aiNote }, icon('spark'), h('span', { text: TEXT.aiMake }));
  if (aiBusy.has(sc.id)) busyButton(aiBtn, true, TEXT.aiMaking);
  aiBtn.addEventListener('click', async () => {
    // kho Pexels tắt (status.ready.stock = false): không nhắc "ảnh kho miễn phí" vì khách không dùng được
    const ok = await confirmDialog({ title: TEXT.aiAsk, body: [status && !status.ready.stock ? TEXT.aiBodyNoStock : TEXT.aiBody], confirm: TEXT.aiOk, cancel: TEXT.cancel });
    if (ok.ok) void makeAiImage(sc);
  });

  const moreBtn = se && se.items.length && !se.loading
    ? h('button', { type: 'button', class: 'btn btn-sm btn-ghost', onclick: () => void runSearch(sc, se.query, se.kind, (se.page % 5) + 1) }, icon('refresh'), TEXT.more)
    : null;

  return h(
    'li',
    { class: 'xk-mcard', 'data-scene': sc.id, 'aria-busy': se?.loading ? 'true' : 'false' },
    h('div', { class: 'xk-mcard-side' }, preview, sc.media ? credit(sc.media) : null),
    h('div', { class: 'xk-mcard-main' },
      h('h3', { class: 'xk-scene-title', text: TEXT.scene(n) }),
      h('p', { class: 'xk-scene-text', text: sc.text || '—' }),
      form,
      status3,
      grid,
      h('div', { class: 'xk-mcard-actions' }, moreBtn, aiBtn),
    ),
  );
};

const redrawScene = (id: string) => {
  if (draft.step !== 3 || !stage || !draft.script) return;
  const i = draft.script.scenes.findIndex((s) => s.id === id);
  const old = stage.querySelector(`.xk-mcard[data-scene="${id}"]`);
  if (i < 0 || !old) return;
  const hadFocus = old.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
  const focusSel = hadFocus?.id ? `#${hadFocus.id}` : null;
  const next = sceneMediaCard(draft.script.scenes[i], i);
  old.replaceWith(next);
  if (focusSel) next.querySelector<HTMLElement>(focusSel)?.focus();
};

const makeAiImage = async (sc: Scene) => {
  if (aiBusy.has(sc.id)) return;
  aiBusy.add(sc.id);
  redrawScene(sc.id);
  const ep = epoch;
  try {
    const prompt = (sc.imagePrompt || `${sc.keywords.join(', ')} ${sc.text}`).trim().slice(0, MAX.prompt);
    const d = await call('aiImage', { prompt });
    // khách đã "Làm video mới" / viết kịch bản mới / đổi tài khoản, hoặc đã xóa cảnh này: bỏ ảnh về muộn
    if (ep !== epoch || !draft.script?.scenes.includes(sc)) return;
    const mime = typeof d.mime === 'string' && /^image\/(png|jpeg|webp)$/.test(d.mime) ? d.mime : 'image/png';
    const blob = b64ToBlob(d.image, mime);
    if (!blob) throw new StudioError('upstream');
    const old = sc.media?.origin === 'ai' ? sc.media.src : '';
    if (old) URL.revokeObjectURL(old);
    const url = URL.createObjectURL(blob);
    aiBlobs.set(sc.id, blob);
    aiPut(sc.id, blob);
    sc.media = { kind: 'image', origin: 'ai', src: url, thumb: url, id: '', author: '', authorUrl: '', pageUrl: '' };
    saveNow();
  } catch (e) {
    if (ep === epoch) showError(e, 'aiImage', () => void makeAiImage(sc));
  } finally {
    aiBusy.delete(sc.id);
  }
  if (ep === epoch) redrawScene(sc.id);
};

/* ---- Giọng đọc ---- */

const ttsKey = () => (draft.script ? `${draft.voice}|${draft.rate}|${narration(draft.script)}` : '');

const getVoice = async (signal?: AbortSignal): Promise<Blob> => {
  voiceList(draft.scriptLang); // không bao giờ đọc kịch bản bằng giọng khác ngôn ngữ
  const key = ttsKey();
  const hit = ttsCache.get(key);
  if (hit) return hit;
  const text = narration(draft.script!);
  if (text.length > MAX.tts) throw new StudioError('bad', '', TEXT.err.ttsLong);
  const d = await call('tts', { text, voice: draft.voice, rate: draft.rate }, signal);
  const blob = b64ToBlob(d.audio, 'audio/mpeg');
  if (!blob) throw new StudioError('upstream');
  ttsCache.clear(); // chỉ giữ bản mới nhất (tiết kiệm bộ nhớ)
  ttsCache.set(key, blob);
  return blob;
};

const listen = async () => {
  if (ttsBusy || !draft.script) return;
  if (narration(draft.script).length > MAX.tts) {
    info(TEXT.err.ttsLong);
    if (alertBox) alertBox.dataset.kind = 'error';
    return;
  }
  ttsBusy = true;
  renderVoiceBox();
  const ep = epoch;
  try {
    const blob = await getVoice();
    if (ep !== epoch) return;
    const old = ttsAudioUrl;
    ttsAudioUrl = URL.createObjectURL(blob);
    ttsBusy = false;
    renderVoiceBox(true);
    if (old) URL.revokeObjectURL(old);
  } catch (e) {
    if (ep !== epoch) return;
    ttsBusy = false;
    renderVoiceBox();
    showError(e, 'tts', () => void listen());
  }
};

const renderVoiceBox = (play = false) => {
  const box = stage?.querySelector<HTMLElement>('#xk-voicebox');
  if (!box) return;
  const offTts = Boolean(status && !status.ready.tts);
  const cached = ttsCache.has(ttsKey());
  const btn = h('button', { type: 'button', class: 'btn', id: 'xk-listen', disabled: offTts || ttsBusy, onclick: () => void listen() }, icon('volume'), TEXT.listen);
  if (ttsBusy) busyButton(btn, true, TEXT.listening);
  stopMedia(box);
  const audio = cached && ttsAudioUrl ? h('audio', { controls: true, preload: 'auto', src: ttsAudioUrl, class: 'xk-audio' }) : null;
  box.replaceChildren(
    ...([
      h('div', { class: 'xk-row2' }, field('xk-voice3', TEXT.voice, voiceSelect('xk-voice3', draft.scriptLang)), field('xk-rate3', TEXT.rate, rateSelect('xk-rate3'))),
      h('p', { class: 'xk-hint', id: 'xk-voice-lang', text: TEXT.voiceLangNote(draft.scriptLang) }),
      h('div', { class: 'xk-voice-actions' }, btn, cached ? h('span', { class: 'xk-hint', role: 'status' }, icon('check'), TEXT.voiceReady) : null),
      offTts ? h('p', { class: 'xk-note xk-note--warn', text: TEXT.offTts }) : null,
      audio,
    ].filter(Boolean) as Node[]),
  );
  if (play && audio) void (audio as HTMLAudioElement).play().catch(() => undefined);
};

const missingMedia = () => (draft.script?.scenes ?? []).map((s, i) => (s.media?.src ? 0 : i + 1)).filter(Boolean);

const stepMedia = () => {
  const s = draft.script!;
  const offStock = Boolean(status && !status.ready.stock);
  const offAi = Boolean(status && !status.ready.aiImage);
  const box = h('div', { class: 'xk-voicebox', id: 'xk-voicebox' });
  const section = h(
    'section',
    { class: 'panel xk-panel' },
    head(3, TEXT.h3, offStock ? TEXT.lead3NoStock : TEXT.lead3),
    box,
    offStock ? h('p', { class: 'xk-note xk-note--warn', text: TEXT.offStock }) : null,
    offAi ? h('p', { class: 'xk-note xk-note--warn', text: TEXT.offAi }) : null,
    h('ol', { class: 'xk-mcards' }, ...s.scenes.map(sceneMediaCard)),
    offStock ? null : h('p', { class: 'xk-note xk-pexels', text: TEXT.pexels }),
    navRow(backBtn(2), h('button', { type: 'button', class: 'btn btn-primary', id: 'xk-next-3', onclick: () => goStep(4) }, TEXT.toRender, icon('arrow'))),
  );
  queueMicrotask(() => renderVoiceBox());
  return section;
};

/* ================= Bước 4: Dựng video ================= */

/** Máy yếu / điện thoại (RAM ≤ 4 GB hoặc màn cảm ứng là chính): mặc định dựng 720×1280 để không treo tab. */
const weakDevice = () => {
  const mem = (navigator as { deviceMemory?: number }).deviceMemory;
  let coarse = false;
  try {
    coarse = window.matchMedia('(pointer: coarse)').matches;
  } catch {
    /* bỏ qua */
  }
  return (typeof mem === 'number' && mem <= 4) || coarse;
};
const resNow = (): 720 | 1080 => draft.res || (weakDevice() ? 720 : 1080);
const sizeOf = (r: 720 | 1080) => (r === 720 ? { width: 720, height: 1280 } : { width: 1080, height: 1920 });

/** Đường dựng của trình duyệt (để báo khi tiếng ra Opus). Hàm có ở bộ dựng thật; bản giả không có → bỏ qua. */
type PathInfo = { audio?: string; audioCodec?: string } | null;
const pathInfo = new Map<number, Promise<PathInfo>>();
const detectPath = (r: 720 | 1080): Promise<PathInfo> => {
  const fn = (renderer as unknown as { detectRenderPath?: (w: number, h: number) => Promise<PathInfo> }).detectRenderPath;
  if (!fn) return Promise.resolve(null);
  let p = pathInfo.get(r);
  if (!p) {
    const { width, height } = sizeOf(r);
    p = fn(width, height).catch(() => null);
    pathInfo.set(r, p);
  }
  return p;
};
const isOpus = (i: PathInfo) => Boolean(i && (i.audioCodec === 'opus' || /opus/i.test(i.audio ?? '')));

/** Danh sách cảnh hỏng hình từ stats.failedScenes của bộ dựng (chỉ số 0-based) → số cảnh 1-based, đã lọc. */
const failedFrom = (out: unknown, n: number): number[] => {
  const f = (out as { stats?: { failedScenes?: unknown } })?.stats?.failedScenes;
  if (!Array.isArray(f)) return [];
  return [...new Set(f.filter((i): i is number => Number.isInteger(i) && i >= 0 && i < n))].sort((a, b) => a - b).map((i) => i + 1);
};

const renderKey = () =>
  draft.script
    ? JSON.stringify([ttsKey(), draft.script.scenes.map((s) => [s.text, s.media?.src ?? '']), draft.script.hook, draft.script.cta, draft.brandName.trim(), draft.subtitle, resNow(), AI_LABEL[draft.scriptLang]])
    : '';

const dropOutput = () => {
  if (output) URL.revokeObjectURL(output.url);
  output = null;
};

const fileName = () => {
  const base = (draft.script?.title || draft.topic || 'video')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
  return `xay-kenh-ai-${base || 'video'}.${output?.mime === 'video/webm' ? 'webm' : 'mp4'}`;
};

const downloadLink = (id: string) =>
  output ? h('a', { class: 'btn btn-primary', id, href: output.url, download: fileName() }, icon('download'), TEXT.download) : null;

const doRender = async () => {
  if (renderProgress >= 0 || !draft.script) return;
  const miss = missingMedia();
  if (miss.length) {
    info(TEXT.needMedia(miss.join(', ')));
    if (alertBox) alertBox.dataset.kind = 'error';
    return;
  }
  clearAlert();
  // Tạo + resume() AudioContext NGAY trong cú bấm (trước mọi await): Safari/iOS chỉ cho phát/giải mã tiếng khi gắn với thao tác người dùng.
  let audioContext: AudioContext | undefined;
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) {
      audioContext = new AC();
      void audioContext.resume().catch(() => undefined);
    }
  } catch {
    audioContext = undefined;
  }
  const ctl = new AbortController();
  renderCtl = ctl;
  renderProgress = 0;
  renderPhase = 'voice';
  renderStage(false);
  const ep = epoch;
  try {
    const audio = await getVoice(ctl.signal);
    if (ctl.signal.aborted) throw new DOMException('aborted', 'AbortError');
    renderPhase = 'video';
    updateProgress(0);
    const s = draft.script;
    const last = s.scenes.length - 1;
    const scenes = s.scenes.map((sc, i) => ({
      media: { kind: sc.media!.kind, src: sc.media!.origin === 'ai' ? (aiBlobs.get(sc.id) ?? sc.media!.src) : sc.media!.src },
      text: [i === 0 ? s.hook : '', sc.text, i === last ? s.cta : ''].map((x) => x.trim()).filter(Boolean).join(' '),
    }));
    const brandName = draft.brandName.trim();
    // audioContext: trường mới của hợp đồng bộ dựng (B); bản cũ bỏ qua trường lạ
    const input: renderer.RenderInput & { audioContext?: AudioContext } = {
      scenes,
      audio,
      ...sizeOf(resNow()),
      brand: brandName ? { name: brandName } : undefined,
      aiLabel: AI_LABEL[draft.scriptLang],
      subtitle: draft.subtitle,
      onProgress: (p) => updateProgress(p),
      signal: ctl.signal,
      audioContext,
    };
    const out = await renderer.renderVideo(input);
    if (ep !== epoch) return; // đã đổi tài khoản
    dropOutput();
    const failed = failedFrom(out, scenes.length);
    output = { url: URL.createObjectURL(out.blob), blob: out.blob, mime: out.mime, durationSec: Math.round(out.durationSec), key: renderKey(), failed };
    renderProgress = -1;
    renderCtl = null;
    renderStage(false);
    if (failed.length) {
      info(`${TEXT.rendered(output.durationSec)} ${TEXT.failedScenes(failed.join(', '))}`);
      if (alertBox) alertBox.dataset.code = 'failed-scenes';
    } else info(TEXT.rendered(output.durationSec), 'success');
    stage?.querySelector<HTMLElement>('#xk-download')?.focus();
  } catch (e) {
    if (ep !== epoch) return;
    const aborted = ctl.signal.aborted || (e instanceof DOMException && e.name === 'AbortError');
    renderProgress = -1;
    renderCtl = null;
    renderStage(false);
    if (aborted) info(TEXT.canceled);
    else if (e instanceof StudioError) showError(e, 'tts', () => void doRender());
    else {
      info(TEXT.renderFailed);
      if (alertBox) alertBox.dataset.kind = 'error';
    }
  } finally {
    // bộ dựng có thể đã tự đóng; đóng lại lần nữa thì lỗi → bỏ qua
    if (audioContext && audioContext.state !== 'closed') void audioContext.close().catch(() => undefined);
  }
};

const updateProgress = (p: number) => {
  renderProgress = Math.min(1, Math.max(0, Number.isFinite(p) ? p : 0));
  const bar = stage?.querySelector<HTMLProgressElement>('#xk-progress');
  const label = stage?.querySelector<HTMLElement>('#xk-progress-label');
  const pct = Math.round(renderProgress * 100);
  if (bar) bar.value = pct;
  if (label) label.textContent = renderPhase === 'voice' ? TEXT.preparingVoice : TEXT.rendering(pct);
};

const stepRender = () => {
  const brand = textInput('xk-brand', draft.brandName, MAX.brand, (v) => {
    draft.brandName = v;
    markStale();
  }, { placeholder: TEXT.brandPh });
  const sub = h('input', { type: 'checkbox', id: 'xk-sub', checked: draft.subtitle, onchange: () => {
    draft.subtitle = sub.checked;
    saveNow();
    markStale();
  } });
  const running = renderProgress >= 0;
  const miss = missingMedia();
  const offTts = Boolean(status && !status.ready.tts);
  const resPick = radios('xk-res', TEXT.res, [720, 1080] as const, (r) => (r === 720 ? TEXT.res720 : TEXT.res1080), resNow(), (v) => {
    draft.res = v;
    saveNow();
    markStale();
    void showOpus();
  });
  const notes = h('ul', { class: 'xk-notes' },
    h('li', { text: TEXT.aiLabelNote(AI_LABEL[draft.scriptLang]) }),
    !renderer.canRenderMp4() ? h('li', { text: TEXT.webmNote }) : null,
    (renderer as unknown as { isStub?: boolean }).isStub === true ? h('li', { class: 'xk-stub', text: TEXT.stubNote }) : null,
  );
  const showOpus = async () => {
    const opus = isOpus(await detectPath(resNow()));
    const li = notes.querySelector('#xk-opus');
    if (opus && !li) notes.append(h('li', { id: 'xk-opus', text: TEXT.opusNote }));
    else if (!opus && li) li.remove();
  };
  void showOpus();
  const renderBtn = h('button', { type: 'button', class: output ? 'btn' : 'btn btn-primary', id: 'xk-render', disabled: running || offTts, onclick: () => void doRender() }, icon(output ? 'replay' : 'play'), output ? TEXT.rerender : TEXT.render);
  const pct = Math.round(Math.max(0, renderProgress) * 100);
  const progress = running
    ? h('div', { class: 'xk-progress', role: 'group', 'aria-label': TEXT.progress },
        h('p', { id: 'xk-progress-label', role: 'status', 'aria-live': 'polite' }, renderPhase === 'voice' ? TEXT.preparingVoice : TEXT.rendering(pct)),
        h('progress', { id: 'xk-progress', max: 100, value: pct, 'aria-labelledby': 'xk-progress-label' }),
        h('button', { type: 'button', class: 'btn btn-sm', id: 'xk-cancel', onclick: () => renderCtl?.abort() }, icon('x'), TEXT.cancelRender),
      )
    : null;
  const stale = output && output.key !== renderKey();
  const result = output && !running
    ? h('div', { class: 'xk-result' },
        h('video', { class: 'xk-video', src: output.url, controls: true, playsinline: true, preload: 'metadata', 'aria-label': TEXT.preview }),
        h('div', { class: 'xk-result-side' },
          output.failed.length ? h('p', { class: 'xk-note xk-note--warn', id: 'xk-failed', text: TEXT.failedScenes(output.failed.join(', ')) }) : null,
          stale ? h('p', { class: 'xk-note xk-note--warn', id: 'xk-stale', text: TEXT.stale }) : null,
          downloadLink('xk-download'),
        ),
      )
    : null;
  return h(
    'section',
    { class: 'panel xk-panel' },
    head(4, TEXT.h4, TEXT.lead4),
    h('div', { class: 'xk-form' },
      field('xk-brand', TEXT.brand, brand),
      h('label', { class: 'xk-check', for: 'xk-sub' }, sub, h('span', { text: TEXT.subtitle })),
      resPick,
    ),
    notes,
    miss.length ? h('p', { class: 'xk-note xk-note--warn', id: 'xk-missing', text: TEXT.needMedia(miss.join(', ')) }) : null,
    offTts ? h('p', { class: 'xk-note xk-note--warn', text: TEXT.offTts }) : null,
    progress,
    result,
    navRow(
      running ? null : backBtn(3),
      renderBtn,
      output && !running ? h('button', { type: 'button', class: 'btn', id: 'xk-next-4', onclick: () => goStep(5) }, TEXT.toPost, icon('arrow')) : null,
    ),
  );
};

const markStale = () => {
  save();
  if (draft.step !== 4) return;
  const has = stage?.querySelector('#xk-stale');
  if (output && output.key !== renderKey() && !has) rerenderKeepFocus();
};

/* ================= Bước 5: Đăng ================= */

const stepPost = () => {
  const s = draft.script!;
  if (!draft.postText) draft.postText = composePost(s);
  const ta = textArea('xk-post', draft.postText, MAX.caption + 2000, 6, (v) => (draft.postText = v));
  return h(
    'section',
    { class: 'panel xk-panel' },
    head(5, TEXT.h5, TEXT.lead5),
    output
      ? h('div', { class: 'xk-post-dl' }, downloadLink('xk-download5'))
      : h('div', { class: 'xk-post-dl' }, h('p', { class: 'xk-note', text: TEXT.noVideo }), h('button', { type: 'button', class: 'btn', onclick: () => goStep(4) }, TEXT.goRender, icon('arrow'))),
    h('div', { class: 'xk-form' },
      field('xk-post', TEXT.captionAll, ta, [h('div', { class: 'xk-copy' }, copyButton(() => ta.value, { copy: TEXT.copy, copied: TEXT.copied, failed: TEXT.copyFailed }, TEXT.captionAll))]),
    ),
    h('ul', { class: 'xk-platforms' },
      ...POST_LINKS.map((p) =>
        h('li', {}, h('a', { class: 'btn xk-platform', href: p.href, target: '_blank', rel: 'noopener noreferrer', 'data-platform': p.id, 'aria-label': TEXT.openOn(p.label) }, icon(p.icon), h('span', { text: p.label }), icon('external', 'xk-ext'))),
      ),
    ),
    h('p', { class: 'xk-note', id: 'xk-autopost', text: TEXT.autoPost }),
    navRow(backBtn(4)),
  );
};

/* ================= Khởi tạo mục ================= */

const preparing = () => {
  const ch = primaryChannel[lang];
  return h(
    'div',
    { class: 'locked-view xk-prep', 'data-state': 'preparing' },
    h('span', { class: 'icon-tile icon-tile--lg tone-teal', 'aria-hidden': 'true' }, icon('play')),
    h('p', { class: 'locked-tag' }, icon('clock'), TEXT.prepTitle),
    h('h2', { text: TEXT.prepTitle }),
    h('p', { class: 'locked-text', text: TEXT.prepText }),
    h('div', { class: 'btn-row' }, h('a', { class: 'btn btn-primary', href: ch.href, target: '_blank', rel: 'noopener' }, icon(ch.icon as IconName), TEXT.contact)),
  );
};

/** Thu hồi URL blob của ảnh AI đang dùng + xóa ảnh AI khỏi bộ nhớ và IndexedDB. */
const releaseAi = () => {
  for (const sc of draft.script?.scenes ?? []) if (sc.media?.origin === 'ai' && sc.media.src.startsWith('blob:')) URL.revokeObjectURL(sc.media.src);
  aiBlobs.clear();
  aiBusy.clear();
  aiClear();
};
const releaseTts = () => {
  ttsCache.clear();
  if (ttsAudioUrl) URL.revokeObjectURL(ttsAudioUrl);
  ttsAudioUrl = '';
  ttsBusy = false;
};

/**
 * Đặt lại TOÀN BỘ trạng thái trong bộ nhớ (đổi tài khoản / đăng xuất): bản nháp, lượt, tìm hình, giọng, video, ảnh AI,
 * thu hồi mọi URL blob, hủy dựng đang chạy, gỡ giao diện. Không đụng dữ liệu lưu của tài khoản kia (đã tách theo uid).
 */
const resetMemory = () => {
  epoch += 1;
  acct += 1;
  window.clearTimeout(saveTimer);
  renderCtl?.abort();
  renderCtl = null;
  renderProgress = -1;
  scriptBusy = false;
  for (const sc of draft.script?.scenes ?? []) if (sc.media?.origin === 'ai' && sc.media.src.startsWith('blob:')) URL.revokeObjectURL(sc.media.src);
  aiBlobs.clear();
  aiBusy.clear();
  releaseTts();
  dropOutput();
  searches.clear();
  stockCache.clear();
  status = null;
  statusAt = 0;
  statusErr = null;
  statusLoading = false;
  shownSig = '';
  callTimes.length = 0;
  draft = fresh();
  loaded = false;
  ownerUid = '';
  closeDb();
  if (stage) stopMedia(stage);
  root?.remove();
  root = alertBox = quotaEl = stepBar = stage = null;
};

const build = (host: HTMLElement) => {
  alertBox = h('div', { class: 'auth-alert xk-alert', role: 'alert', id: 'xk-alert' });
  quotaEl = h('p', { class: 'xk-quota', id: 'xk-quota', role: 'status' });
  stepBar = h('ol', { class: 'xk-steps' });
  stage = h('div', { class: 'xk-stage', id: 'xk-stage' });
  const reset = h('button', { type: 'button', class: 'btn btn-sm btn-ghost', id: 'xk-reset', onclick: async () => {
    if (locked()) return;
    const ok = await confirmDialog({ title: TEXT.newVideoAsk, body: [TEXT.newVideoBody], confirm: TEXT.newVideoOk, cancel: TEXT.cancel, danger: true });
    if (!ok.ok) return;
    clearDraft();
    epoch += 1; // ảnh AI / kịch bản / tìm hình đang chờ của bản nháp cũ sẽ bị bỏ khi về
    releaseAi();
    releaseTts();
    draft = fresh();
    searches.clear();
    dropOutput();
    clearAlert();
    renderStage(true);
  } }, icon('plus'), TEXT.newVideo);
  root = h(
    'div',
    { class: 'xk', id: 'xk' },
    h('div', { class: 'xk-top' }, quotaEl, reset),
    h('nav', { class: 'xk-stepnav', 'aria-label': TEXT.stepsNav }, stepBar),
    alertBox,
    stage,
  );
  host.replaceChildren(root);
};

const modulesEnter = () => studioModule.enter({ section: 'studio', sub: '' });
const studioModule = {
  enter(_r?: unknown) {
    const host = byId('xk-root');
    if (!host) return;
    if (!aiStudio.endpoint) {
      if (!host.querySelector('.xk-prep')) host.replaceChildren(preparing());
      return;
    }
    const uid = uidNow();
    if (!uid) return;
    if (loaded && ownerUid !== uid) resetMemory(); // đổi tài khoản không tải lại trang
    let fresh0 = false;
    if (!loaded) {
      ownerUid = uid;
      loadDraft(uid);
      loaded = true;
      fresh0 = true;
    }
    if (!root || !host.contains(root)) build(host);
    renderQuota();
    renderStage(false);
    if (fresh0) void restoreAi();
    void loadStatus();
  },
};
register('studio', studioModule);

// Đăng xuất: xóa bản nháp + kho ảnh AI của tài khoản trên máy này (máy dùng chung). Bắt ở pha capture để chạy
// TRƯỚC khi security.ts gọi signOut() và chuyển trang.
document.addEventListener(
  'click',
  (e) => {
    if (!(e.target as Element | null)?.closest?.('[data-signout]')) return;
    const uid = ownerUid || uidNow();
    resetMemory();
    wipeUser(uid);
  },
  true,
);
let authUid = '';
onAuthStateChanged(auth, (user) => {
  const uid = user?.uid ?? '';
  if (uid === authUid) return;
  const prev = authUid;
  authUid = uid;
  if (!uid && prev) {
    // đăng xuất (kể cả từ thẻ khác / hết phiên)
    resetMemory();
    wipeUser(prev);
    return;
  }
  if (loaded && ownerUid && ownerUid !== uid) {
    // đổi sang tài khoản khác mà không tải lại trang: dựng lại mục từ đầu cho người mới
    resetMemory();
    if (isVisible('studio')) {
      byId('xk-root')?.replaceChildren();
      queueMicrotask(() => document.querySelector('[data-view="studio"]') && modulesEnter());
    }
  }
});

// Rời trang khi đang dựng: báo trình duyệt hỏi lại (video sẽ mất)
window.addEventListener('beforeunload', (e) => {
  if (renderProgress >= 0) {
    e.preventDefault();
    e.returnValue = '';
  }
  saveNow();
});
