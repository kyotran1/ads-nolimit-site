/**
 * Quản trị — Tài khoản quảng cáo: gắn TKQC ↔ khách (email đã đăng ký web), ngưỡng báo số dư thấp,
 * xem số dư mọi TKQC, nút "Đồng bộ ngay" (gọi Apps Script trong trang tính bot 3).
 * Số liệu (latest, adReports) do Apps Script ghi; ở đây chỉ sửa phần cấu hình.
 */
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore/lite';
import { confirmDialog, h, icon, toast } from '../ui/dom';
import { AD_TOPUP_DEFAULTS, dmy, parseAdAccount, parseAdBudgetTopup, parseAdTopupSettings, todayVn } from '../ads/report';
import type { AdAccount, AdBudgetTopup } from '../ads/report';
import { buildForm, config, customerByEmail, db, errText, loadCustomers, me, money, parseVnd, when, who } from './shared';
import { MAX_VIEWERS, buildMembers, parseViewerEmails, readStrings } from './viewers';
import { bulkDeletable, canDeleteAdTopup } from './topup-delete';
import { loiChuTab } from './tab-pattern';

const vn = (n: number) => new Intl.NumberFormat('vi-VN').format(n);

const services = [
  { value: 'ads', label: 'Quảng cáo hiệu suất' },
  { value: 'agency-account', label: 'Tài khoản Agency BM2500' },
  { value: 'ad-budget', label: 'Nạp ngân sách quảng cáo' },
];
const serviceName = (v: string) => services.find((s) => s.value === v)?.label ?? v;

export const renderAdAccounts = async (root: HTMLElement) => {
  let editing: AdAccount | null = null;
  /** Email người xem thêm đã lưu của từng TKQC (đọc thẳng từ Firestore; tài liệu cũ không có → rỗng). */
  const viewerEmailsOf = new Map<string, string[]>();
  const viewerUidsOf = new Map<string, string[]>();
  const f = buildForm(
    [
      { name: 'actId', label: 'ID tài khoản quảng cáo', required: true, placeholder: '626818827055263', inputmode: 'numeric', hint: 'Số ID trong Trình quản lý quảng cáo (có hoặc không có "act_").' },
      { name: 'accountName', label: 'Tên TKQC', required: true, maxlength: 120, placeholder: '5263 - (TK1) Philippine' },
      { name: 'label', label: 'Tên page / tên hiển thị cho khách', maxlength: 120, placeholder: 'K-Aura' },
      { name: 'service', label: 'Dịch vụ', type: 'select', value: 'ads', options: services, required: true },
      { name: 'email', label: 'Email khách', type: 'email', required: true, placeholder: 'khach@example.com', hint: 'Khách phải đã tạo tài khoản trên web.' },
      {
        name: 'viewers',
        label: `Email người xem thêm (mỗi dòng một email, tối đa ${MAX_VIEWERS})`,
        type: 'textarea',
        rows: 4,
        maxlength: 1500,
        placeholder: 'codong1@example.com\ncodong2@example.com',
        hint: 'Cổ đông/nhân sự của khách. Mỗi người phải đã tạo tài khoản trên web và đã xác minh email (bấm link trong thư xác minh, hoặc đăng nhập bằng Google) thì mới xem được.',
      },
      {
        name: 'tabPattern',
        label: 'Chữ chung trong tên các tab tháng (không ghi "BC ADS T<tháng>")',
        required: true,
        maxlength: 120,
        placeholder: '( Master Eva Truong - K-Aura )',
        hint: 'Ví dụ tab "BC ADS T12 ( Master Eva Truong - K-Aura )" thì nhập "( Master Eva Truong - K-Aura )". Sang tháng mới, tạo tab T<tháng> cùng chữ này là web tự nhận.',
        wide: true,
      },
      {
        name: 'reportKind',
        label: 'Kiểu báo cáo cho khách',
        type: 'select',
        value: 'full',
        options: [
          { value: 'full', label: 'Đầy đủ (chi tiêu + comment, inbox, data)' },
          { value: 'rent', label: 'Khách thuê TKQC (chỉ nạp, chi tiêu, số dư)' },
        ],
        required: true,
      },
      {
        name: 'sheetId',
        label: 'Trang tính riêng của khách (để trống = trang tính bot 3)',
        maxlength: 200,
        placeholder: 'https://docs.google.com/spreadsheets/d/…',
        hint: 'Ghi chú để quản lý: link trang tính báo cáo riêng của khách. Số trên web vẫn lấy từ tab trong trang tính bot 3 (mẫu tên tab ở trên); chương trình đồng bộ riêng chép số sang trang này.',
        wide: true,
      },
      { name: 'topupFee', label: 'Phí nạp riêng (%) — để trống = cài đặt chung', type: 'number', maxlength: 2, placeholder: '5' },
      { name: 'topupMin', label: 'Nạp tối thiểu riêng (đ, gồm phí) — để trống = cài đặt chung', type: 'number', placeholder: '1.050.000' },
      {
        name: 'topupPresets',
        label: 'Mức gợi ý riêng (đ, gồm phí, cách nhau bằng dấu phẩy)',
        maxlength: 200,
        placeholder: '2.625.000, 5.250.000, 10.500.000',
        wide: true,
      },
      { name: 'lowVnd', label: 'Báo thấp khi số dư dưới (đ)', type: 'number', value: '3.000.000', required: true },
      { name: 'lowDays', label: 'Hoặc khi chỉ đủ chạy dưới (ngày)', type: 'number', value: 3, required: true },
      { name: 'emailAlerts', label: 'Gửi email cho khách khi số dư thấp (tối đa 1 lần/ngày)', type: 'checkbox', value: true, wide: true },
      { name: 'active', label: 'Hiện cho khách', type: 'checkbox', value: true, wide: true },
    ],
    'Lưu tài khoản quảng cáo',
  );

  const fill = (a: AdAccount | null) => {
    editing = a;
    const set = (n: string, v: string) => {
      const el = f.inputs.get(n);
      if (el) el.value = v;
    };
    const check = (n: string, v: boolean) => {
      const el = f.inputs.get(n) as HTMLInputElement | undefined;
      if (el) el.checked = v;
    };
    set('actId', a ? a.id.replace(/^act_/, '') : '');
    set('accountName', a?.accountName ?? '');
    set('label', a?.label ?? '');
    set('service', a?.service ?? 'ads');
    set('email', a?.customerEmail ?? '');
    set('viewers', a ? (viewerEmailsOf.get(a.id) ?? []).join('\n') : '');
    set('tabPattern', a?.tabPattern ?? '');
    set('lowVnd', a ? new Intl.NumberFormat('vi-VN').format(a.lowVnd) : '3.000.000');
    set('lowDays', String(a?.lowDays ?? 3));
    set('reportKind', a?.reportKind ?? 'full');
    set('sheetId', a?.sheetId ?? '');
    set('topupFee', a?.topupFee == null ? '' : String(a.topupFee));
    set('topupMin', a?.topupMin == null ? '' : new Intl.NumberFormat('vi-VN').format(a.topupMin));
    set('topupPresets', a ? a.topupPresets.map((v) => new Intl.NumberFormat('vi-VN').format(v)).join(', ') : '');
    check('emailAlerts', a?.emailAlerts ?? true);
    check('active', a?.active ?? true);
    (f.inputs.get('actId') as HTMLInputElement).readOnly = Boolean(a);
    f.submit.textContent = a ? 'Lưu thay đổi' : 'Lưu tài khoản quảng cáo';
    formTitle.textContent = a ? `Sửa: ${a.label || a.accountName}` : 'Thêm tài khoản quảng cáo';
  };

  f.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    f.clearErrors();
    f.alert.replaceChildren();
    const raw = f.value('actId').replace(/^act_/i, '');
    const lowVnd = parseVnd(f.value('lowVnd'));
    const lowDays = Number(f.value('lowDays'));
    if (!/^\d{5,20}$/.test(raw)) f.setError('actId', 'ID gồm 5–20 chữ số.');
    if (!f.value('accountName')) f.setError('accountName', 'Nhập tên TKQC.');
    if (!f.value('email')) f.setError('email', 'Nhập email khách.');
    if (f.value('tabPattern').length < 2) f.setError('tabPattern', 'Nhập chữ chung của tên tab.');
    else {
      const loiTab = loiChuTab(f.value('tabPattern'));
      if (loiTab) f.setError('tabPattern', loiTab);
    }
    if (!Number.isInteger(lowVnd) || lowVnd < 0 || lowVnd > 1e9) f.setError('lowVnd', 'Số tiền không hợp lệ.');
    if (!Number.isInteger(lowDays) || lowDays < 0 || lowDays > 60) f.setError('lowDays', 'Từ 0 đến 60 ngày.');
    const sheetRaw = f.value('sheetId');
    const sheetId = /\/d\/([A-Za-z0-9_-]{20,100})/.exec(sheetRaw)?.[1] ?? (/^[A-Za-z0-9_-]{20,100}$/.test(sheetRaw) ? sheetRaw : '');
    if (sheetRaw && !sheetId) f.setError('sheetId', 'Dán link trang tính Google (docs.google.com/spreadsheets/d/…) hoặc mã trang tính.');
    const feeRaw = f.value('topupFee').replace(/[\s%]/g, ''); // gõ "5%" cũng được
    const topupFee = feeRaw === '' ? null : Number(feeRaw);
    if (topupFee !== null && (!Number.isInteger(topupFee) || topupFee < 0 || topupFee > 50)) f.setError('topupFee', 'Phí là số nguyên từ 0 đến 50.');
    const minRaw = f.value('topupMin');
    const topupMin = minRaw === '' ? null : parseVnd(minRaw);
    if (topupMin !== null && (!Number.isInteger(topupMin) || topupMin < 100_000 || topupMin % 1000 !== 0 || topupMin > 1e9))
      f.setError('topupMin', 'Từ 100.000đ, chẵn nghìn.');
    const presetParts = f.value('topupPresets').split(',').map((x) => x.trim()).filter(Boolean);
    const topupPresets = presetParts.map(parseVnd);
    if (presetParts.length > 8 || topupPresets.some((v) => !Number.isInteger(v) || v < 100_000 || v % 1000 !== 0 || v > 1e9))
      f.setError('topupPresets', 'Tối đa 8 mức, mỗi mức từ 100.000đ, chẵn nghìn.');
    if (f.focusFirstError()) return;
    f.submit.disabled = true;
    try {
      const c = await customerByEmail(f.value('email'));
      if (!c) {
        f.setError('email', 'Không tìm thấy khách với email này. Khách cần tạo tài khoản trên web trước.');
        f.focusFirstError();
        return;
      }
      // Người xem thêm: mỗi email phải là khách đã đăng ký. Đổi khách chính sang người từng là người xem thì
      // dòng cũ của người đó tự bỏ (người đó chỉ còn là khách chính).
      const oldViewers = (editing ? (viewerEmailsOf.get(editing.id) ?? []) : []).map((e) => e.toLowerCase());
      const viewerText = f
        .value('viewers')
        .split(/[\s,;]+/)
        .filter((t) => !(oldViewers.includes(t.toLowerCase()) && t.toLowerCase() === c.email.toLowerCase()))
        .join('\n');
      const parsed = parseViewerEmails(viewerText, c.email);
      if (parsed.errors.length) {
        f.setError('viewers', parsed.errors.join(' '));
        f.focusFirstError();
        return;
      }
      let found = await Promise.all(parsed.emails.map((e) => customerByEmail(e)));
      if (found.some((x) => !x)) {
        await loadCustomers(true); // người mới đăng ký sau khi mở trang
        found = await Promise.all(parsed.emails.map((e) => customerByEmail(e)));
      }
      const missing = parsed.emails.filter((_, i) => !found[i]);
      if (missing.length) {
        f.setError('viewers', missing.map((e) => `Chưa có tài khoản với email: ${e}. Người này cần tạo tài khoản trên web trước.`).join(' '));
        f.focusFirstError();
        return;
      }
      const members = buildMembers(
        c.uid,
        parsed.emails.map((e, i) => ({ uid: found[i]!.uid, email: found[i]!.email })),
      );
      const id = `act_${raw}`;
      await setDoc(
        doc(db, 'adAccounts', id),
        {
          uid: c.uid,
          customerEmail: c.email,
          viewerUids: members.viewerUids,
          viewerEmails: members.viewerEmails,
          memberUids: members.memberUids,
          accountName: f.value('accountName'),
          label: f.value('label'),
          service: f.value('service'),
          tabPattern: f.value('tabPattern'),
          reportKind: f.value('reportKind') === 'rent' ? 'rent' : 'full',
          sheetId,
          topupFee,
          topupMin,
          topupPresets,
          lowVnd,
          lowDays,
          emailAlerts: f.checked('emailAlerts'),
          active: f.checked('active'),
          updatedAt: serverTimestamp(),
          updatedBy: me(),
        },
        { merge: true },
      );
      toast(editing ? 'Đã lưu thay đổi. Đang đồng bộ báo cáo cho khách…' : 'Đã thêm tài khoản quảng cáo. Đang đồng bộ số liệu…');
      fill(null);
      // Đã lưu xong: nạp lại danh sách khách (số TKQC theo người chính / người xem thêm) và vẽ lại thẻ NGAY, không chờ đồng bộ —
      // nếu không, bấm "Sửa" lúc này sẽ điền lại danh sách người xem cũ và lưu đè (thêm lại người vừa gỡ). Nạp lỗi cũng không chặn đồng bộ.
      await loadCustomers(true).catch(() => {});
      void drawList();
      // Báo cáo (adReports) mang uid của khách do Apps Script ghi lúc đồng bộ. Đổi khách mà không đồng bộ ngay thì
      // khách mới thấy "Chưa có báo cáo" và khách cũ vẫn đọc được báo cáo cho tới lần đồng bộ mỗi giờ → đồng bộ luôn.
      syncBtn.click();
    } catch (err) {
      f.alert.replaceChildren(h('p', { text: errText(err) }));
    } finally {
      f.submit.disabled = false;
    }
  });

  const formTitle = h('h2', { text: 'Thêm tài khoản quảng cáo' });
  const cancel = h('button', { type: 'button', class: 'btn btn-ghost', text: 'Hủy sửa', onclick: () => fill(null) });
  f.form.querySelector('.acc-actions')?.append(cancel);

  const list = h('div', { class: 'adm-list' });
  const syncStatus = h('p', { class: 'muted small', role: 'status' });
  const syncBtn = h('button', { type: 'button', class: 'btn btn-sm' }, icon('refresh'), 'Đồng bộ ngay');
  syncBtn.addEventListener('click', async () => {
    if (!config.adsSyncUrl) {
      syncStatus.textContent = 'Chưa cấu hình địa chỉ đồng bộ.';
      return;
    }
    syncBtn.disabled = true;
    syncStatus.textContent = 'Đang đồng bộ từ trang tính…';
    try {
      const res = await fetch(`${config.adsSyncUrl}?dongbo=1`);
      const data = (await res.json()) as { ok?: boolean; loi?: string; soTk?: number };
      syncStatus.textContent = data.ok ? `Đã đồng bộ ${data.soTk ?? 0} tài khoản.` : `Chưa đồng bộ được: ${data.loi ?? 'lỗi không rõ'}`;
      await drawList();
    } catch (err) {
      syncStatus.textContent = `Chưa đồng bộ được: ${String(err)}`;
    } finally {
      syncBtn.disabled = false;
    }
  });

  const drawList = async () => {
    list.replaceChildren(h('p', { class: 'muted', text: 'Đang tải…' }));
    try {
      await loadCustomers();
      const snap = await getDocs(collection(db, 'adAccounts'));
      viewerEmailsOf.clear();
      viewerUidsOf.clear();
      snap.docs.forEach((x) => {
        viewerEmailsOf.set(x.id, readStrings(x.data().viewerEmails));
        viewerUidsOf.set(x.id, readStrings(x.data().viewerUids));
      });
      const accounts = snap.docs.map((x) => parseAdAccount(x.id, x.data())).sort((a, b) => a.accountName.localeCompare(b.accountName));
      if (!accounts.length) {
        list.replaceChildren(h('p', { class: 'muted', text: 'Chưa có tài khoản quảng cáo nào.' }));
        return;
      }
      list.replaceChildren(
        ...accounts.map((a) => {
          const l = a.latest;
          const edit = h('button', { type: 'button', class: 'btn btn-sm', text: 'Sửa', onclick: () => { fill(a); f.form.scrollIntoView({ behavior: 'smooth' }); } });
          const del = h('button', { type: 'button', class: 'btn btn-sm btn-ghost', text: 'Xóa' });
          del.addEventListener('click', async () => {
            const ok = await confirmDialog({
              title: `Xóa ${a.label || a.accountName}?`,
              body: ['Khách sẽ không thấy tài khoản này nữa. Báo cáo cũ vẫn giữ trong Firestore. Trang tính không bị ảnh hưởng.'],
              confirm: 'Xóa',
              cancel: 'Giữ lại',
            });
            if (!ok.ok) return;
            try {
              await deleteDoc(doc(db, 'adAccounts', a.id));
              toast('Đã xóa.');
              void drawList();
            } catch (err) {
              toast(errText(err), 'error');
            }
          });
          return h(
            'article',
            { class: `adm-item${l?.low ? ' is-low' : ''}` },
            h(
              'div',
              { class: 'adm-acc-main' },
              h('h3', { text: `${a.label || a.accountName}${a.active ? '' : ' (đang ẩn)'}` }),
              h('p', { class: 'muted small', text: `${a.id} · ${a.accountName} · ${serviceName(a.service)}` }),
              h('p', { class: 'small', text: `Khách: ${who(a.uid, a.customerEmail)}` }),
              viewerEmailsOf.get(a.id)?.length ? h('p', { class: 'small', text: `Người xem thêm: ${viewerEmailsOf.get(a.id)!.map((e, i) => who(viewerUidsOf.get(a.id)?.[i] ?? '', e)).join(', ')}` }) : null,
              h('p', { class: 'small', text: `Tab: "${a.tabPattern}" · Báo thấp: dưới ${money(a.lowVnd)} hoặc dưới ${a.lowDays} ngày · Email: ${a.emailAlerts ? 'bật' : 'tắt'}` }),
              a.reportKind === 'rent' || a.sheetId || a.topupFee !== null || a.topupMin !== null
                ? h('p', {
                    class: 'small',
                    text: [
                      a.reportKind === 'rent' ? 'Khách thuê TKQC' : '',
                      a.sheetId ? 'Trang tính riêng của khách' : '',
                      a.topupFee !== null ? `Phí nạp ${a.topupFee}%` : '',
                      a.topupMin !== null ? `nạp từ ${money(a.topupMin)}` : '',
                    ].filter(Boolean).join(' · '),
                  })
                : null,
              l
                ? h('p', { class: 'small' }, h('strong', { text: `Số dư ${money(l.balance)}` }), ` · tháng ${money(l.totalSpend)} · hôm nay ${money(l.spendToday)} · hôm qua ${money(l.spendYesterday)} · cập nhật ${when(l.updatedAt)}`, l.low ? h('span', { class: 'badge badge--rejected', text: ' Số dư thấp' }) : null)
                : h('p', { class: 'small muted', text: 'Chưa có số liệu — bấm "Đồng bộ ngay".' }),
            ),
            h('div', { class: 'adm-actions' }, edit, h('a', { class: 'btn btn-sm btn-ghost', href: `#khach-hang/${a.uid}`, text: 'Xem khách' }), del),
          );
        }),
      );
    } catch (err) {
      list.replaceChildren(h('p', { class: 'auth-alert', text: errText(err) }));
    }
  };

  /* ---------- Cài đặt nạp ngân sách (settings/adTopup) ---------- */
  const sf = buildForm(
    [
      {
        name: 'presets',
        label: 'Các mức nạp gợi ý (số tiền khách chuyển, đã gồm phí)',
        required: true,
        wide: true,
        placeholder: '11.000.000, 22.000.000',
        hint: 'Cách nhau bằng dấu phẩy, tối đa 8 mức. Ví dụ: 11.000.000, 22.000.000, 55.000.000',
      },
      { name: 'min', label: 'Tối thiểu (đ)', type: 'number', required: true },
      { name: 'max', label: 'Tối đa (đ)', type: 'number', required: true },
      { name: 'feePercent', label: 'Phí (%)', type: 'number', required: true, hint: 'Ngân sách vào TKQC = số tiền chuyển × 100 / (100 + phí).' },
    ],
    'Lưu cài đặt nạp',
  );
  const fillSettings = async () => {
    try {
      const snap = await getDoc(doc(db, 'settings', 'adTopup'));
      const c = snap.exists() ? parseAdTopupSettings(snap.data()) : AD_TOPUP_DEFAULTS;
      (sf.inputs.get('presets') as HTMLInputElement).value = c.presets.map(vn).join(', ');
      (sf.inputs.get('min') as HTMLInputElement).value = vn(c.min);
      (sf.inputs.get('max') as HTMLInputElement).value = vn(c.max);
      (sf.inputs.get('feePercent') as HTMLInputElement).value = String(c.feePercent);
      if (!snap.exists()) sf.alert.replaceChildren(h('p', { text: 'Chưa lưu cài đặt — khách đang thấy mức mặc định ở trên. Bấm "Lưu cài đặt nạp" để dùng mức của anh.' }));
    } catch (err) {
      sf.alert.replaceChildren(h('p', { text: errText(err) }));
    }
  };
  sf.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    sf.clearErrors();
    sf.alert.replaceChildren();
    const parts = sf.value('presets').split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean);
    const presets = parts.map(parseVnd);
    const min = parseVnd(sf.value('min'));
    const max = parseVnd(sf.value('max'));
    const fee = Number(sf.value('feePercent'));
    const okMoney = (v: number) => Number.isInteger(v) && v >= 100000 && v <= 1e9 && v % 1000 === 0;
    if (!okMoney(min)) sf.setError('min', 'Từ 100.000đ, chẵn nghìn.');
    if (!okMoney(max) || max < min) sf.setError('max', 'Chẵn nghìn, không nhỏ hơn mức tối thiểu, tối đa 1 tỷ.');
    if (!Number.isInteger(fee) || fee < 0 || fee > 50) sf.setError('feePercent', 'Từ 0 đến 50.');
    if (!presets.length || presets.length > 8 || presets.some((v) => !okMoney(v) || v < min || v > max))
      sf.setError('presets', 'Từ 1 đến 8 mức, mỗi mức chẵn nghìn và nằm trong khoảng tối thiểu – tối đa.');
    if (sf.focusFirstError()) return;
    sf.submit.disabled = true;
    try {
      await setDoc(doc(db, 'settings', 'adTopup'), {
        presets: [...new Set(presets)].sort((a, b) => a - b),
        min,
        max,
        feePercent: fee,
        updatedAt: serverTimestamp(),
        updatedBy: me(),
      });
      toast('Đã lưu cài đặt nạp ngân sách. Khách thấy mức mới ngay lần mở khung nạp tiếp theo.');
      await fillSettings();
    } catch (err) {
      sf.alert.replaceChildren(h('p', { text: errText(err) }));
    } finally {
      sf.submit.disabled = false;
    }
  });

  /* ---------- Lệnh nạp ngân sách (adTopups) ---------- */
  const orders = h('div', { class: 'adm-list' });
  const orderStatus = h('p', { class: 'muted small', role: 'status' });
  const syncNow = async (): Promise<string> => {
    if (!config.adsSyncUrl) return 'Chưa cấu hình địa chỉ đồng bộ — trang tính sẽ ghi ở lần đồng bộ mỗi giờ.';
    try {
      const res = await fetch(`${config.adsSyncUrl}?dongbo=1`);
      const data = (await res.json()) as { ok?: boolean; loi?: string; ghiNap?: number };
      return data.ok
        ? `Đã ghi ${data.ghiNap ?? 0} lệnh vào trang tính và cập nhật số dư trên web.`
        : `Chưa đồng bộ ngay được (${data.loi ?? 'lỗi không rõ'}) — trang tính sẽ tự ghi ở lần đồng bộ mỗi giờ, hoặc bấm "Đồng bộ ngay" sau 30 giây.`;
    } catch (err) {
      return `Chưa đồng bộ ngay được (${String(err)}) — trang tính sẽ tự ghi ở lần đồng bộ mỗi giờ.`;
    }
  };
  const tState = (t: AdBudgetTopup) =>
    t.status === 'approved'
      ? t.written
        ? `Đã ghi vào trang tính${t.sheetTab ? ` (${t.sheetTab})` : ''} ${when(t.writtenAt)}`
        : 'Đã nhận tiền — chờ ghi vào trang tính'
      : t.sepayNote
        ? t.sepayNote
        : t.status === 'pending'
        ? 'Chờ chuyển khoản'
        : t.status === 'cancelled'
          ? 'Khách đã hủy'
          : `Từ chối${t.reason ? `: ${t.reason}` : ''}`;
  /* Dọn lệnh thử: xóa hẳn mọi lệnh đã từ chối / khách đã hủy (không gồm lệnh đang chờ, không gồm lệnh đã có tiền). */
  let junk: AdBudgetTopup[] = [];
  const clearBtn = h('button', { type: 'button', class: 'btn btn-sm btn-ghost', hidden: true, 'data-clear-topups': 'ad' }, icon('x'), 'Xóa hết lệnh đã từ chối và đã hủy') as HTMLButtonElement;
  clearBtn.addEventListener('click', async () => {
    const todo = junk.slice();
    if (!todo.length) return;
    const c = await confirmDialog({
      title: `Xóa hẳn ${todo.length} lệnh đã từ chối và đã hủy?`,
      body: ['Các lệnh này biến mất khỏi danh sách của anh và khỏi lịch sử của khách. Không khôi phục được.', 'Lệnh đang chờ chuyển khoản và lệnh đã nhận tiền được giữ nguyên.'],
      confirm: `Xóa ${todo.length} lệnh`,
      cancel: 'Giữ lại',
      danger: true,
    });
    if (!c.ok) return;
    clearBtn.disabled = true;
    let done = 0;
    let lastErr: unknown = null;
    for (const t of todo) {
      try {
        await deleteDoc(doc(db, 'adTopups', t.code));
        done += 1;
      } catch (err) {
        lastErr = err;
      }
    }
    clearBtn.disabled = false;
    if (lastErr) toast(`Đã xóa ${done}/${todo.length} lệnh. Lệnh còn lại chưa xóa được: ${errText(lastErr)}`, 'error');
    else toast(`Đã xóa ${done} lệnh.`);
    void drawOrders();
  });
  const drawOrders = async () => {
    orders.replaceChildren(h('p', { class: 'muted', text: 'Đang tải…' }));
    try {
      await loadCustomers();
      const snap = await getDocs(collection(db, 'adTopups'));
      const all = snap.docs.map((x) => parseAdBudgetTopup(x.id, x.data()));
      junk = all.filter((t) => bulkDeletable(t.status) && canDeleteAdTopup(t));
      clearBtn.hidden = junk.length === 0;
      clearBtn.lastChild!.textContent = `Xóa hết lệnh đã từ chối và đã hủy (${junk.length})`;
      const rank = (t: AdBudgetTopup) => (t.sepayNote && t.status !== 'approved' && t.status !== 'rejected' ? 0 : t.status === 'pending' ? 0 : t.status === 'approved' && !t.written ? 1 : 2);
      all.sort((a, b) => rank(a) - rank(b) || (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
      const list = all.filter((t, i) => rank(t) < 2 || i < 30);
      if (!list.length) {
        orders.replaceChildren(h('p', { class: 'muted', text: 'Chưa có lệnh nạp ngân sách nào.' }));
        return;
      }
      orders.replaceChildren(
        ...list.map((t) => {
          const canDecide = (t.status === 'pending' || t.status === 'cancelled') && !t.written;
          const day = h('input', { type: 'date', value: t.day || todayVn(), 'aria-label': `Ngày ghi vào trang tính cho ${t.code}` }) as HTMLInputElement;
          const ok = h('button', { type: 'button', class: 'btn btn-sm btn-primary', text: 'Đã nhận tiền' });
          const no = h('button', { type: 'button', class: 'btn btn-sm btn-ghost', text: 'Từ chối' });
          ok.addEventListener('click', async () => {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(day.value)) {
              toast('Chọn ngày ghi vào trang tính.', 'error');
              return;
            }
            const c = await confirmDialog({
              title: `Xác nhận đã nhận ${money(t.amount)}?`,
              body: [
                h('p', { text: `Nội dung chuyển khoản: ${t.code}. Khách: ${who(t.uid, t.email)}.` }),
                h('p', { text: `Trang tính bot 3 sẽ cộng ${money(t.budget)} (đã trừ phí ${t.feePercent}%) vào cột nạp của ${t.accountLabel}, ngày ${dmy(day.value)}.` }),
                h('p', { text: 'Anh kiểm tra app ngân hàng đã có tiền với đúng nội dung này rồi mới bấm.' }),
              ],
              confirm: 'Đã nhận tiền',
              cancel: 'Chưa',
            });
            if (!c.ok) return;
            ok.disabled = true;
            no.disabled = true;
            try {
              await updateDoc(doc(db, 'adTopups', t.code), { status: 'approved', day: day.value, decidedAt: serverTimestamp(), decidedBy: me() });
              orderStatus.textContent = 'Đã duyệt. Đang ghi vào trang tính…';
              orderStatus.textContent = await syncNow();
              void drawOrders();
              void drawList();
            } catch (err) {
              toast(errText(err), 'error');
              ok.disabled = false;
              no.disabled = false;
            }
          });
          const canDelete = canDeleteAdTopup(t);
          const del = h('button', { type: 'button', class: 'btn btn-sm btn-ghost', text: 'Xóa', 'data-del-topup': t.code });
          del.addEventListener('click', async () => {
            const c = await confirmDialog({
              title: `Xóa hẳn lệnh ${t.code}?`,
              body: [
                h('p', { text: `${money(t.amount)} · ${t.accountLabel} · khách ${who(t.uid, t.email)}.` }),
                h('p', { text: 'Lệnh biến mất khỏi danh sách của anh và khỏi lịch sử của khách. Không khôi phục được.' }),
                t.status === 'pending'
                  ? h('p', {}, h('strong', { text: 'Lệnh này đang chờ chuyển khoản: ' }), 'nếu khách vẫn chuyển tiền theo mã này, hệ thống sẽ không tự nhận ra. Lệnh của khách thật thì nên bấm Từ chối.')
                  : null,
              ].filter((x): x is HTMLElement => x !== null),
              confirm: 'Xóa lệnh',
              cancel: 'Giữ lại',
              danger: true,
            });
            if (!c.ok) return;
            del.disabled = true;
            try {
              await deleteDoc(doc(db, 'adTopups', t.code));
              toast(`Đã xóa lệnh ${t.code}.`);
              void drawOrders();
            } catch (err) {
              toast(errText(err), 'error');
              del.disabled = false;
            }
          });
          no.addEventListener('click', async () => {
            const c = await confirmDialog({
              title: `Từ chối lệnh ${t.code}?`,
              body: ['Khách sẽ thấy lệnh bị từ chối kèm lý do. Trang tính không thay đổi.'],
              confirm: 'Từ chối',
              cancel: 'Giữ lại',
              danger: true,
              input: { label: 'Lý do (khách thấy)', required: true, maxlength: 300 },
            });
            if (!c.ok) return;
            try {
              await updateDoc(doc(db, 'adTopups', t.code), { status: 'rejected', reason: c.value, decidedAt: serverTimestamp(), decidedBy: me() });
              toast('Đã từ chối.');
              void drawOrders();
            } catch (err) {
              toast(errText(err), 'error');
            }
          });
          return h(
            'article',
            { class: `adm-item${canDecide ? ' is-low' : ''}` },
            h(
              'div',
              { class: 'adm-acc-main' },
              h('h3', { text: `${money(t.amount)} · ${t.code}` }),
              h('p', { class: 'small', text: `${t.accountLabel} (${t.actId}) · Ngân sách ${money(t.budget)} · phí ${t.feePercent}%` }),
              h('p', { class: 'small muted', text: `Khách: ${who(t.uid, t.email)} · tạo ${when(t.createdAt)} · ngày ghi ${dmy(t.day)}` }),
              h('p', { class: 'small', text: `${tState(t)}${t.status === 'approved' && t.decidedBy === 'sepay' ? ' · tự xác nhận qua SePay' : ''}` }),
            ),
            canDecide || canDelete ? h('div', { class: 'adm-actions' }, ...(canDecide ? [h('label', { class: 'small' }, 'Ngày ghi ', day), ok, no] : []), canDelete ? del : null) : null,
          );
        }),
      );
    } catch (err) {
      orders.replaceChildren(h('p', { class: 'auth-alert', text: errText(err) }));
    }
  };
  const refreshOrders = h('button', { type: 'button', class: 'btn btn-sm', onclick: () => void drawOrders() }, icon('refresh'), 'Tải lại');

  root.replaceChildren(
    h('p', { class: 'view-lead', text: 'Gắn tài khoản quảng cáo với khách để khách xem báo cáo chi tiêu, số dư và nhận cảnh báo số dư thấp. Số liệu lấy từ trang tính "BC ADS - META API (BOT 3)": chi tiêu do bot 3 nhập từ Meta, tiền nạp anh nhập ở cột B/C.' }),
    h('section', {}, h('div', { class: 'panel-head' }, h('h2', { class: 'sub-title', text: 'Lệnh nạp ngân sách' }), h('div', { class: 'adm-actions' }, clearBtn, refreshOrders)), h('p', { class: 'muted small', text: 'Khách tạo lệnh trong Báo cáo quảng cáo. Tiền về MB Bank đúng số tiền và nội dung → SePay báo, hệ thống tự xác nhận và cộng ngân sách (đã trừ phí) vào cột nạp đúng ngày. Lệnh chuyển sai số tiền hiện ghi chú "SePay: …" để anh tự bấm "Đã nhận tiền" hoặc "Từ chối".' }), orderStatus, orders),
    h('section', {}, h('div', { class: 'panel-head' }, h('h2', { class: 'sub-title', text: 'Tất cả tài khoản quảng cáo' }), syncBtn), syncStatus, list),
    h('section', { class: 'panel' }, formTitle, f.form),
    h('section', { class: 'panel' }, h('h2', { text: 'Cài đặt nạp ngân sách' }), sf.form),
  );
  fill(null);
  await Promise.all([drawList(), drawOrders(), fillSettings()]);
};
