/**
 * Sản phẩm của key bản quyền (12/12/2026): tên hiển thị hai ngôn ngữ và giá trị mặc định khi quản trị cấp key.
 * Thuần TypeScript, không import gì lúc chạy (bài thử: firebase/test/unit-xay-kenh.test.mjs).
 * Danh sách giá trị hợp lệ: KEY_PRODUCTS trong src/lib/ledger/ops.ts (khớp keyProductOk trong firestore.rules).
 */
import type { KeyProduct } from '../ledger/ops';

type Lang = 'vi' | 'en';

const LABELS: Record<KeyProduct, Record<Lang, string>> = {
  'ai-office': { vi: 'AI Office', en: 'AI Office' },
  'xay-kenh': { vi: 'Xây kênh', en: 'Channel Builder' },
};

/** Tên sản phẩm; thiếu / giá trị lạ = AI Office (key cũ). */
export const keyProductLabel = (product: unknown, lang: Lang): string => LABELS[product === 'xay-kenh' ? 'xay-kenh' : 'ai-office'][lang];

/** Gói và số máy mặc định của từng sản phẩm (ô "Gói", "Số máy tối đa" ở /quan-tri/ mục Key). */
export const KEY_DEFAULTS: Record<KeyProduct, { plan: string; maxMachines: number }> = {
  'ai-office': { plan: 'AI Office', maxMachines: 1 },
  'xay-kenh': { plan: 'Xây kênh', maxMachines: 1 },
};

const defaultPlans = Object.values(KEY_DEFAULTS).map((d) => d.plan);
const defaultMachines = Object.values(KEY_DEFAULTS).map((d) => String(d.maxMachines));

/**
 * Quản trị đổi ô "Sản phẩm": ô gói / số máy còn trống hoặc còn là giá trị mặc định của một sản phẩm → đổi sang mặc định
 * của sản phẩm mới; quản trị đã tự gõ giá trị khác → giữ nguyên.
 */
export const switchKeyDefaults = (next: KeyProduct, cur: { plan: string; maxMachines: string }) => {
  const d = KEY_DEFAULTS[next];
  return {
    plan: !cur.plan.trim() || defaultPlans.includes(cur.plan.trim()) ? d.plan : cur.plan,
    maxMachines: !cur.maxMachines.trim() || defaultMachines.includes(cur.maxMachines.trim()) ? String(d.maxMachines) : cur.maxMachines,
  };
};
