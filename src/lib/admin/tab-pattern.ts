// Kiểm chữ chung của tên tab tháng: không được kèm "T<tháng>" (vd "BC ADS T11 …").
export const LOI_CHU_TAB =
  'Bỏ phần "BC ADS T<tháng>" — chỉ nhập chữ chung của các tab tháng, nếu không web chỉ đọc được đúng một tháng.';

export function loiChuTab(s: string): string | null {
  return /\bT\d{1,2}\b/.test(s) ? LOI_CHU_TAB : null;
}
