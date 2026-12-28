/**
 * ADS-Nolimit — ĐỒNG BỘ TRANG TÍNH KHÁCH THUÊ TKQC (dự án Apps Script riêng, 28/12/2026; sửa theo kiểm tra độc lập).
 *
 * Nguồn (DUY NHẤT): tab của TKQC khách thuê trong trang tính bot 3 (bot 3 ghi chi tiêu từ Meta mỗi giờ; tiền nạp
 * Chủ tịch ghi tay ở cột C hoặc lệnh nạp web đã duyệt tự cộng vào cột C; web lấy số từ đây).
 * Đích: trang tính riêng của khách, tab "BÁO CÁO T<tháng>-<năm> <4 số TKQC> (TKx)".
 *
 * Mỗi 15 phút (lịch cài bằng caiLich), CHỈ MỘT CHIỀU bot 3 → khách:
 *  - CHI TIÊU: cột J (bot 3) → cột F (khách); TIỀN NẠP: cột C (bot 3) → cột C (khách), theo đúng ngày.
 *    Trang của khách chỉ để xem: số gõ tay ở cột C / F bên khách sẽ bị đổi lại theo bot 3 (có ghi nhật ký).
 *    Hai cột này được đặt "bảo vệ có cảnh báo" để ai sửa cũng thấy nhắc.
 *  - Sang tháng mới: tự tạo tab tháng mới cho khách (nhân bản tab tháng trước dưới tên tạm, xong hết mới đổi tên;
 *    lỗi giữa chừng thì xóa tab tạm). Ô SỐ DƯ đầu tháng = công thức trỏ ô số dư (I5) tab tháng trước.
 * Cấu hình trong Script Properties (KHÔNG để trong kho công khai):
 *   NGUON = mã trang tính bot 3; KHACH = JSON [{ "mau": chữ chung trong tên tab bot 3, "ss": mã trang tính của khách, "so": 4 số cuối TKQC }]
 * kiemThu() chỉ đọc và in những ô sẽ đổi, không ghi gì.
 */
const DAU = 6, CUOI = 36;

function cauHinh_() {
  const p = PropertiesService.getScriptProperties();
  const nguon = p.getProperty('NGUON') || '';
  let khach = [];
  try { khach = JSON.parse(p.getProperty('KHACH') || '[]'); } catch (e) { throw new Error('KHACH trong Script Properties khong phai JSON'); }
  if (!nguon || !khach.length) throw new Error('Chua dat NGUON / KHACH trong Script Properties');
  return { nguon: nguon, khach: khach };
}

/** Số trong ô: null = ô trống; NaN = ô có chữ không đọc được (không chép, ghi nhật ký). */
function so_(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return isFinite(n) ? Math.round(n) : NaN;
}

/** Tab tháng ym của khách: "BÁO CÁO T12-2026 1234 (TK1)" (4 số TKQC đứng riêng sau phần tháng-năm). */
function tabKhach_(ss, so, ym) {
  const re = new RegExp('^\\s*BÁO CÁO T0?' + Number(ym.slice(5, 7)) + '-' + ym.slice(0, 4) + '\\s+(.*\\s)?' + so + '(\\s|$)');
  return ss.getSheets().filter(function (sh) { return re.test(sh.getName().normalize('NFC')); })[0] || null;
}

/** Tạo tab tháng ym cho khách từ tab tháng trước gần nhất (giữ màu, công thức tổng, QR). */
function taoThangKhach_(ss, so, ym) {
  let truoc = null, ymT = ym;
  for (let k = 0; k < 12 && !truoc; k++) {
    let y = Number(ymT.slice(0, 4)), m = Number(ymT.slice(5, 7)) - 1;
    if (m === 0) { m = 12; y--; }
    ymT = y + '-' + (m < 10 ? '0' : '') + m;
    truoc = tabKhach_(ss, so, ymT);
  }
  if (!truoc) return null;
  const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7));
  const ten = truoc.getName().normalize('NFC').replace(/BÁO CÁO T0?\d{1,2}-\d{4}/, 'BÁO CÁO T' + m + '-' + y);
  if (ten === truoc.getName().normalize('NFC')) throw new Error('khong doi duoc ten tab thang: ' + truoc.getName());
  if (ss.getSheetByName(ten)) return ss.getSheetByName(ten);
  const tz = ss.getSpreadsheetTimeZone();
  const tenTam = '~dang tao ' + ten;
  const cu = ss.getSheetByName(tenTam);
  if (cu) ss.deleteSheet(cu); // tab tạm sót lại từ lượt trước bị ngắt
  let sh = null;
  try {
    sh = truoc.copyTo(ss).setName(tenTam);
    const soNgay = new Date(y, m, 0).getDate(), n = CUOI - DAU + 1;
    // định dạng dòng ngày: chép riêng khối B:C và E:F (không đi qua cột D / G đang gộp)
    sh.getRange(DAU, 2, 1, 2).copyFormatToRange(sh, 2, 3, DAU, DAU + soNgay - 1);
    sh.getRange(DAU, 5, 1, 2).copyFormatToRange(sh, 5, 6, DAU, DAU + soNgay - 1);
    const ds = [];
    for (let d = 1; d <= n; d++) {
      ds.push([d <= soNgay ? Utilities.parseDate(ym + '-' + (d < 10 ? '0' : '') + d, tz, 'yyyy-MM-dd') : '']);
    }
    sh.getRange(DAU, 3, n, 1).clearContent();
    sh.getRange(DAU, 6, n, 1).clearContent();
    sh.getRange(DAU, 2, n, 1).setValues(ds).setNumberFormat('dd/MM/yyyy');
    sh.getRange(DAU, 5, n, 1).setValues(ds).setNumberFormat('dd/MM/yyyy');
    sh.getRange('B5').setValue('SỐ DƯ T' + Number(ymT.slice(5, 7)));
    sh.getRange('C5').setFormula("='" + truoc.getName().replace(/'/g, "''") + "'!I5");
    SpreadsheetApp.flush();
    sh.setName(ten);
  } catch (err) {
    if (sh) { try { ss.deleteSheet(sh); } catch (e2) { /* lượt sau xóa tab tạm "~dang tao…" */ } }
    throw err;
  }
  try { ss.setActiveSheet(sh); ss.moveActiveSheet(1); } catch (e3) { /* chỉ là vị trí tab, bỏ qua */ }
  return sh;
}

/** Đọc một tab: map ngày → { dong, gt } cho cột ngày nạp (B) / nạp, cột ngày chi (E) / chi. */
function docBang_(sh, cNap, cChi) {
  const tz = sh.getParent().getSpreadsheetTimeZone();
  const v = sh.getRange(DAU, 1, CUOI - DAU + 1, Math.max(cNap, cChi)).getValues();
  const nap = {}, chi = {};
  v.forEach(function (r, i) {
    if (r[1] instanceof Date) nap[Utilities.formatDate(r[1], tz, 'yyyy-MM-dd')] = { dong: DAU + i, gt: so_(r[cNap - 1]) };
    if (r[4] instanceof Date) chi[Utilities.formatDate(r[4], tz, 'yyyy-MM-dd')] = { dong: DAU + i, gt: so_(r[cChi - 1]) };
  });
  return { nap: nap, chi: chi };
}

/** Bảo vệ có cảnh báo cột C và F của tab khách (một lần mỗi tab). */
function baoVe_(sh) {
  const mo = 'ADS-Nolimit: tu dong bo tu trang tinh bot 3';
  if (sh.getProtections(SpreadsheetApp.ProtectionType.RANGE).some(function (p) { return p.getDescription() === mo; })) return;
  [sh.getRange('C5:C' + CUOI), sh.getRange('F' + DAU + ':F' + CUOI)].forEach(function (r) {
    r.protect().setDescription(mo).setWarningOnly(true);
  });
}

/** Chép một cột theo ngày từ bot 3 sang khách; trả về số ô đổi. */
function chepCot_(nhan, a, b, dst, cot, thu, log) {
  let doi = 0;
  // ngày chỉ có bên khách: bot 3 coi như trống
  Object.keys(b).forEach(function (d) { if (!a[d]) a[d] = { dong: 0, gt: null, chiKhach: true }; });
  Object.keys(a).forEach(function (d) {
    if (!b[d]) { if (a[d].gt !== null) log.push('BO QUA ' + dst.getName() + ' ' + nhan + ' ' + d + ': trang khach khong co dong ngay nay (bot 3 = ' + a[d].gt + ')'); return; }
    if (Number.isNaN(a[d].gt)) { log.push('BO QUA ' + dst.getName() + ' ' + nhan + ' ' + d + ': o ben bot 3 khong phai so'); return; }
    const s = a[d].gt, o = b[d];
    if (s === o.gt) return;
    if (o.gt !== null && s !== null) log.push('DOI ' + dst.getName() + ' ' + nhan + o.dong + ' ' + d + ': ' + o.gt + ' -> ' + s + ' (theo bot 3)');
    else log.push(dst.getName() + ' ' + nhan + o.dong + ' ' + d + ': ' + (o.gt === null ? 'trong' : o.gt) + ' -> ' + (s === null ? 'trong' : s));
    if (!thu) { const r = dst.getRange(o.dong, cot); if (s === null) r.clearContent(); else r.setValue(s); }
    doi++;
  });
  return doi;
}

function dongBo(thu) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return ['dang chay'];
  const log = [];
  try {
    const cfg = cauHinh_();
    const nguon = SpreadsheetApp.openById(cfg.nguon);
    const tabs = nguon.getSheets();
    cfg.khach.forEach(function (k) {
      try {
        const ss = SpreadsheetApp.openById(k.ss);
        const cua = tabs.filter(function (sh) { return sh.getName().normalize('NFC').indexOf(String(k.mau).normalize('NFC')) >= 0; });
        if (!cua.length) log.push(k.mau + ': khong thay tab nao trong trang tinh bot 3');
        cua.forEach(function (src) {
          const a = docBang_(src, 3, 10); // bot 3: C nạp, J chi tiêu
          const ngays = Object.keys(a.chi).sort();
          if (!ngays.length) { log.push(src.getName() + ': khong co dong ngay'); return; }
          const ym = ngays[0].slice(0, 7);
          let dst = tabKhach_(ss, k.so, ym);
          if (!dst) {
            if (thu) { log.push('[se tao] tab thang ' + ym + ' cho ' + k.so); return; }
            dst = taoThangKhach_(ss, k.so, ym);
            if (!dst) { log.push(k.mau + ' ' + ym + ': khong co tab thang truoc de nhan ban'); return; }
            log.push('TAO TAB ' + dst.getName());
          }
          if (!thu) baoVe_(dst);
          const b = docBang_(dst, 3, 6); // khách: C nạp, F chi tiêu
          if (!Object.keys(b.chi).length) log.push(dst.getName() + ': khong co dong ngay nao');
          chepCot_('C', a.nap, b.nap, dst, 3, thu, log);
          chepCot_('F', a.chi, b.chi, dst, 6, thu, log);
        });
      } catch (err) {
        log.push('LOI ' + k.mau + ': ' + String(err).slice(0, 200));
      }
    });
    if (!thu) SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  console.log((thu ? '[THU] ' : '') + (log.length ? log.join('\n') : 'khong co gi doi'));
  // Có lỗi thì ném ra SAU KHI đã chạy hết các khách: lượt chạy theo lịch hiện "Không thành công" và Google gửi email báo lỗi.
  const loi = log.filter(function (x) { return /^LOI /.test(x); });
  if (loi.length && !thu) throw new Error(loi.join(' | ').slice(0, 900));
  return log;
}

function chayTheoLich() { dongBo(false); }
/** Chỉ đọc: in những ô sẽ đổi, không ghi. */
function kiemThu() { return dongBo(true); }
/** Cài lịch 15 phút (chạy tay một lần). Không tạo trùng. */
function caiLich() {
  const co = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'chayTheoLich'; });
  if (!co) ScriptApp.newTrigger('chayTheoLich').timeBased().everyMinutes(15).create();
  console.log(co ? 'da co lich' : 'da cai lich 15 phut');
}
