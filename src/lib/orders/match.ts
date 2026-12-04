/**
 * ĐỐI SOÁT ĐƠN HÀNG THEO MÃ SẢN PHẨM (V4.10, N10 của kiểm tra độc lập V4.9).
 *
 * Trước V4.10 `orders.name` là chữ khách tự gửi lên và trang quản trị lấy đúng chữ đó làm tiêu đề đơn: khách trả đơn
 * workshop 990.000đ (hoặc nạp ngân sách quảng cáo) nhưng ghi tên "Mẹ bỉm… — Học phí" rồi nhắn xin mở khóa 2.999.999đ.
 *
 * Quy tắc ở đây:
 *  - Đơn mua CÁI GÌ chỉ được xác định bằng `type` + `productId` (luật Firestore đã kiểm giá theo đúng tài liệu đó).
 *    KHÔNG suy ra từ tên đơn, KHÔNG suy ra từ số tiền.
 *  - Tên hiện cho người duyệt = tên chính thức tra theo mã (bảng giá products/ hoặc khóa học courses/).
 *  - Tên khách ghi trên đơn mà khác tên chính thức → cảnh báo (đơn có từ trước khi luật V4.10 chặn, hoặc tên sản phẩm đã đổi).
 *
 * Hàm thuần, không nạp gì lúc chạy (không trình duyệt, không Firebase) → test bằng Node:
 * firebase/test/unit-v410-doi-soat.test.mjs.
 */

/** Trạng thái đơn còn giữ tiền của khách (chưa hoàn, chưa hủy). */
export const PAID_STATUSES: readonly string[] = ['paid', 'processing', 'done'];

/** Nhãn loại đơn cho trang quản trị (tiếng Việt). */
export const TYPE_LABEL: Record<string, string> = {
  service: 'Dịch vụ',
  ad_budget: 'Nạp ngân sách quảng cáo',
  key: 'Key phần mềm',
  course: 'Khóa học',
};

export interface OrderLike {
  type?: unknown;
  productId?: unknown;
  name?: unknown;
  status?: unknown;
}

interface Names {
  /** Tên hiện cho người duyệt (tiếng Việt) */
  vi: string;
  /** Mọi tên hợp lệ của mã này (vi, en) — đúng các bản mà luật Firestore chấp nhận */
  all: string[];
}

export interface NameSource {
  /** products/{id} — đơn loại service / ad_budget / key */
  products: Map<string, Names>;
  /** courses/{id} — đơn loại course */
  courses: Map<string, Names>;
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const uniq = (list: string[]) => Array.from(new Set(list.filter(Boolean)));

/**
 * Gom nguồn tên: bảng giá (catalogProducts() trong mã và/hoặc tài liệu products/ trong Firestore) + khóa học (courses/).
 * Mục đứng TRƯỚC trong danh sách được dùng làm tên hiển thị; mục sau chỉ thêm tên hợp lệ (vd tên cũ còn trong Firestore).
 */
export const nameSource = (
  products: { id: string; name?: { vi?: unknown; en?: unknown } | null }[],
  courses: { id: string; title?: unknown; titleEn?: unknown }[],
): NameSource => {
  const add = (map: Map<string, Names>, id: string, vi: string, others: string[]) => {
    if (!id) return;
    const cur = map.get(id);
    const all = uniq([...(cur?.all ?? []), vi, ...others]);
    if (!all.length) return;
    map.set(id, { vi: cur?.vi || vi || all[0], all });
  };
  const out: NameSource = { products: new Map(), courses: new Map() };
  for (const p of products) add(out.products, text(p.id), text(p.name?.vi), [text(p.name?.en)]);
  for (const c of courses) add(out.courses, text(c.id), text(c.title), [text(c.titleEn)]);
  return out;
};

export interface OrderMatch {
  /** Mã sản phẩm của đơn ('' nếu thiếu) */
  productId: string;
  /** Nhãn loại đơn; loại lạ → chính chuỗi `type` */
  typeLabel: string;
  /** Mã có trong bảng giá / khóa học ĐÚNG với loại đơn */
  known: boolean;
  /** Tên chính thức theo mã (tiếng Việt); '' khi mã lạ */
  official: string;
  /** Tên khách ghi trên đơn */
  customerName: string;
  /** Tên trên đơn KHÔNG phải tên chính thức của mã này (hoặc mã lạ) → người duyệt chỉ tin mã sản phẩm */
  nameMismatch: boolean;
}

/** Đơn này mua gì — tra theo loại + mã sản phẩm. */
export const matchOrder = (o: OrderLike, src: NameSource): OrderMatch => {
  const type = text(o.type);
  const productId = text(o.productId);
  const customerName = text(o.name);
  const names = (type === 'course' ? src.courses : src.products).get(productId);
  // Đơn khóa học chỉ tra trong courses/, đơn khác chỉ tra trong products/: mã khóa học gắn vào đơn loại "service" không được nhận
  const knownType = Object.hasOwn(TYPE_LABEL, type);
  const known = Boolean(names) && knownType;
  return {
    productId,
    typeLabel: knownType ? TYPE_LABEL[type] : type,
    known,
    official: known ? names!.vi : '',
    customerName,
    nameMismatch: !known || !names!.all.includes(customerName),
  };
};

/** Đơn còn giữ tiền của khách (đã trả, đang xử lý, hoàn thành). */
export const isPaidOrder = (o: OrderLike): boolean => PAID_STATUSES.includes(text(o.status));

/**
 * Đơn này có phải đơn ĐÃ TRẢ của đúng khóa học `courseId` không.
 * Chỉ xét: loại `course` + `productId === courseId` + còn giữ tiền. Tên đơn và số tiền KHÔNG được dùng để khớp.
 */
export const paysForCourse = (o: OrderLike, courseId: string): boolean =>
  courseId !== '' && text(o.type) === 'course' && text(o.productId) === courseId && isPaidOrder(o);

/** Chia đơn của MỘT khách: đơn đã trả của khóa này / các đơn đã trả khác (để người duyệt thấy khi cấp quyền học tay). */
export const ordersForCourse = <T extends OrderLike>(orders: T[], courseId: string): { paid: T[]; others: T[] } => ({
  paid: orders.filter((o) => paysForCourse(o, courseId)),
  others: orders.filter((o) => isPaidOrder(o) && !paysForCourse(o, courseId)),
});
