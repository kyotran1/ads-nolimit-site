/**
 * Quản trị — Key & máy: cấp key cho khách theo email (ô "Sản phẩm": AI Office / Xây kênh), đặt lại máy,
 * thu hồi / mở lại key, xử lý yêu cầu đổi máy của khách. Sản phẩm không đổi được sau khi cấp (luật chặn).
 */
import { collection, doc, getDocs, serverTimestamp, updateDoc } from 'firebase/firestore/lite';
import type { DocumentData } from 'firebase/firestore/lite';
import { confirmDialog, copyButton, h, icon, toast } from '../ui/dom';
import { badge, buildForm, customerByEmail, db, errText, loadCustomers, me, num, ops, str, time, when, who } from './shared';
import { KEY_PRODUCTS, isKeyProduct, keyProduct } from '../ledger/ops';
import { KEY_DEFAULTS, keyProductLabel, switchKeyDefaults } from '../keys/products';

const copyLabels = { copy: 'Chép', copied: 'Đã chép', failed: 'Lỗi' };

export const renderKeys = async (root: HTMLElement) => {
  const f = buildForm(
    [
      { name: 'email', label: 'Email khách', type: 'email', required: true, placeholder: 'khach@example.com', hint: 'Khách cần đăng nhập trang tài khoản ít nhất một lần để có trong danh sách.' },
      {
        name: 'product',
        label: 'Sản phẩm',
        type: 'select',
        required: true,
        value: 'ai-office',
        options: KEY_PRODUCTS.map((p) => ({ value: p, label: keyProductLabel(p, 'vi') })),
        hint: 'Không đổi được sau khi cấp. Key Xây kênh mở mục "Phần mềm xây kênh" trong tài khoản của khách.',
      },
      { name: 'plan', label: 'Gói', required: true, value: KEY_DEFAULTS['ai-office'].plan, maxlength: 60 },
      { name: 'maxMachines', label: 'Số máy tối đa', type: 'number', required: true, value: KEY_DEFAULTS['ai-office'].maxMachines, inputmode: 'numeric' },
      { name: 'note', label: 'Ghi chú nội bộ', maxlength: 300 },
    ],
    'Cấp key',
  );
  const issued = h('div', { class: 'adm-issued', 'aria-live': 'polite' });
  // Nhắc ngay cạnh nút "Cấp key" khi đang chọn Xây kênh (không dùng hộp confirm của trình duyệt)
  const productNote = h('p', { class: 'adm-product-note', role: 'status', hidden: true }, icon('info'), h('span', { text: 'Bạn đang cấp key Xây kênh. Sản phẩm không đổi được sau khi cấp.' }));
  f.submit.parentElement?.prepend(productNote);
  const setProduct = (next: string) => {
    if (!isKeyProduct(next)) return;
    const d = switchKeyDefaults(next, { plan: f.value('plan'), maxMachines: f.value('maxMachines') });
    const plan = f.inputs.get('plan');
    const max = f.inputs.get('maxMachines');
    const sel = f.inputs.get('product');
    if (sel) sel.value = next;
    if (plan) plan.value = d.plan;
    if (max) max.value = d.maxMachines;
    productNote.hidden = next !== 'xay-kenh';
  };
  // Đổi sản phẩm: gói / số máy còn là mặc định thì đổi theo (Xây kênh → gói "Xây kênh", 1 máy)
  f.inputs.get('product')?.addEventListener('change', () => setProduct(f.value('product')));
  f.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    f.clearErrors();
    f.alert.replaceChildren();
    const max = Number(f.value('maxMachines'));
    const product = f.value('product');
    if (!f.value('email')) f.setError('email', 'Nhập email khách.');
    if (!isKeyProduct(product)) f.setError('product', 'Chọn sản phẩm.');
    if (!f.value('plan')) f.setError('plan', 'Nhập tên gói.');
    if (!Number.isInteger(max) || max < 1 || max > 50) f.setError('maxMachines', 'Từ 1 đến 50 máy.');
    if (f.focusFirstError()) return;
    f.submit.disabled = true;
    try {
      const c = await customerByEmail(f.value('email'));
      if (!c) {
        f.setError('email', 'Không tìm thấy khách với email này.');
        f.focusFirstError();
        return;
      }
      if (!isKeyProduct(product)) return;
      // AI Office: không ghi trường product (= 'ai-office' theo hợp đồng) để vẫn cấp được khi luật trên Firebase còn là bản cũ.
      const key = await ops.issueKey(me(), { uid: c.uid, email: c.email, product: product === 'xay-kenh' ? product : undefined, plan: f.value('plan'), maxMachines: max, note: f.value('note') || undefined });
      issued.replaceChildren(
        h(
          'div',
          { class: 'auth-alert', 'data-kind': 'success' },
          h('p', {}, `Đã cấp key ${keyProductLabel(product, 'vi')} cho `, h('strong', { text: c.email || 'Chưa có email' }), ':'),
          h('p', { class: 'adm-code' }, h('strong', { class: 'mono', text: key }), copyButton(() => key, copyLabels, 'key')),
        ),
      );
      toast('Đã cấp key.');
      // Trả ô Sản phẩm về AI Office (mặc định cũ) để lần cấp sau không nhầm sản phẩm
      setProduct('ai-office');
      void drawLists();
    } catch (err) {
      f.alert.replaceChildren(h('p', { text: errText(err) }));
    } finally {
      f.submit.disabled = false;
    }
  });

  const requests = h('div', { class: 'adm-list' });
  const keys = h('div', { class: 'adm-list' });
  root.replaceChildren(
    h('p', { class: 'view-lead', text: 'Key bản quyền dạng AINO-XXXX-XXXX-XXXX cho ADS-NOLIMIT AI Office hoặc phần mềm xây kênh. Khách thấy key, sản phẩm, gói và các máy đã kích hoạt ở mục Key & máy; key Xây kênh còn mở thêm mục Phần mềm xây kênh.' }),
    h('section', { class: 'panel' }, h('h2', { text: 'Cấp key mới' }), f.form, issued),
    h('section', {}, h('h2', { class: 'sub-title', text: 'Yêu cầu đổi máy' }), requests),
    h('section', {}, h('h2', { class: 'sub-title', text: 'Tất cả key' }), keys),
  );

  const drawLists = async () => {
    requests.replaceChildren(h('p', { class: 'row-loading', text: 'Đang tải…' }));
    keys.replaceChildren();
    let keyDocs: (DocumentData & { id: string })[];
    let reqDocs: (DocumentData & { id: string })[];
    try {
      await loadCustomers();
      [keyDocs, reqDocs] = await Promise.all(
        ['keys', 'keyRequests'].map(async (c) => (await getDocs(collection(db, c))).docs.map((d) => ({ id: d.id, ...d.data() }) as DocumentData & { id: string }).sort((a, b) => time(b) - time(a))),
      );
    } catch (err) {
      requests.replaceChildren(h('div', { class: 'auth-alert', role: 'alert', text: errText(err) }));
      return;
    }
    const pending = reqDocs.filter((r) => str(r, 'status') === 'new');
    requests.replaceChildren(
      ...(pending.length
        ? pending.map((r) => {
            const done = h('button', { type: 'button', class: 'btn btn-primary btn-sm' }, icon('refresh'), 'Đặt lại máy & xong');
            done.addEventListener('click', async () => {
              done.disabled = true;
              try {
                await ops.resetMachines(str(r, 'keyId'));
                await updateDoc(doc(db, 'keyRequests', r.id), { status: 'done', decidedAt: serverTimestamp(), adminNote: 'Đã đặt lại danh sách máy.' });
                toast('Đã đặt lại máy.');
                void drawLists();
              } catch (err) {
                toast(errText(err), 'error');
                done.disabled = false;
              }
            });
            const reject = h('button', { type: 'button', class: 'btn btn-sm btn-danger', text: 'Không xử lý' });
            reject.addEventListener('click', async () => {
              const ok = await confirmDialog({ title: 'Không xử lý yêu cầu đổi máy?', confirm: 'Xác nhận', cancel: 'Quay lại', danger: true, input: { label: 'Lý do (khách thấy được)', maxlength: 300 } });
              if (!ok.ok) return;
              try {
                await updateDoc(doc(db, 'keyRequests', r.id), { status: 'rejected', decidedAt: serverTimestamp(), adminNote: ok.value });
                void drawLists();
              } catch (err) {
                toast(errText(err), 'error');
              }
            });
            return h(
              'article',
              { class: 'adm-item' },
              h('div', { class: 'adm-item-head' }, h('strong', { class: 'mono', text: str(r, 'keyId') }), badge('new')),
              h('dl', { class: 'adm-facts' }, h('div', {}, h('dt', { text: 'Khách' }), h('dd', { text: who(str(r, 'uid'), str(r, 'email')) })), h('div', {}, h('dt', { text: 'Gửi lúc' }), h('dd', { text: when(r.createdAt) }))),
              r.note ? h('p', { class: 'adm-note pre', text: str(r, 'note') }) : null,
              h('div', { class: 'adm-actions' }, done, reject),
            );
          })
        : [h('p', { class: 'adm-empty', text: 'Không có yêu cầu đổi máy nào đang chờ.' })]),
    );
    keys.replaceChildren(
      ...(keyDocs.length
        ? keyDocs.map((k) => {
            const machines = Array.isArray(k.machines) ? (k.machines as DocumentData[]) : [];
            const active = str(k, 'status') === 'active';
            const reset = h('button', { type: 'button', class: 'btn btn-sm', disabled: machines.length === 0 }, icon('refresh'), 'Đặt lại máy');
            reset.addEventListener('click', async () => {
              const ok = await confirmDialog({ title: `Gỡ ${machines.length} máy khỏi ${k.id}?`, confirm: 'Đặt lại', cancel: 'Quay lại' });
              if (!ok.ok) return;
              try {
                await ops.resetMachines(k.id);
                toast('Đã đặt lại máy.');
                void drawLists();
              } catch (err) {
                toast(errText(err), 'error');
              }
            });
            const status = h('button', { type: 'button', class: `btn btn-sm${active ? ' btn-danger' : ''}`, text: active ? 'Thu hồi' : 'Mở lại' });
            status.addEventListener('click', async () => {
              const ok = await confirmDialog({ title: active ? `Thu hồi key ${k.id}?` : `Mở lại key ${k.id}?`, confirm: active ? 'Thu hồi' : 'Mở lại', cancel: 'Quay lại', danger: active });
              if (!ok.ok) return;
              try {
                await ops.setKeyStatus(k.id, active ? 'revoked' : 'active');
                void drawLists();
              } catch (err) {
                toast(errText(err), 'error');
              }
            });
            return h(
              'article',
              { class: 'adm-item', 'data-key': k.id, 'data-product': keyProduct(k) },
              h('div', { class: 'adm-item-head' }, h('div', { class: 'adm-code' }, h('strong', { class: 'mono', text: k.id }), copyButton(() => k.id, copyLabels, 'key')), badge(str(k, 'status'))),
              h(
                'dl',
                { class: 'adm-facts' },
                h('div', {}, h('dt', { text: 'Khách' }), h('dd', { text: who(str(k, 'uid'), str(k, 'email')) })),
                h('div', {}, h('dt', { text: 'Sản phẩm' }), h('dd', { text: keyProductLabel(k.product, 'vi') })),
                h('div', {}, h('dt', { text: 'Gói' }), h('dd', { text: str(k, 'plan') })),
                h('div', {}, h('dt', { text: 'Máy' }), h('dd', { text: `${machines.length}/${num(k, 'maxMachines')}` })),
                h('div', {}, h('dt', { text: 'Cấp lúc' }), h('dd', { text: when(k.createdAt) })),
              ),
              machines.length ? h('ul', { class: 'machine-list' }, ...machines.map((m) => h('li', {}, icon('monitor'), h('span', { class: 'machine-name', text: str(m, 'name') || str(m, 'id') }), h('span', { class: 'machine-date', text: when(m.activatedAt) })))) : null,
              h('div', { class: 'adm-actions' }, reset, status),
            );
          })
        : [h('p', { class: 'adm-empty', text: 'Chưa cấp key nào.' })]),
    );
  };
  void drawLists();
};
