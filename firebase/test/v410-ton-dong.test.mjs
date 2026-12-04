// V4.10 — bài thử luật cho 2 điểm tồn đọng của kiểm tra độc lập V4.9 (bao-cao/v49/kiem-tra-doc-lap.md, kiem-lai-sau-sua.md):
//
//   N10  orders.name từng là chữ tự do: khách trả đơn workshop 990.000đ (hoặc nạp ngân sách quảng cáo) nhưng ghi tên
//        "Mẹ bỉm… — Học phí" rồi nhắn xin mở khóa 2.999.999đ. Luật mới: tên đơn PHẢI đúng tên sản phẩm trong products/
//        (vi hoặc en) hoặc tên khóa trong courses/; mã web lấy tên từ Firestore ngay trong transaction.
//   N5   Gửi trùng yêu cầu / đăng ký trước không giới hạn (20/20 lần đều qua). Luật mới: id tài liệu = "<uid>_<planId>",
//        nên mỗi khách chỉ có MỘT yêu cầu cho mỗi gói; gửi lại chỉ được khi yêu cầu cũ đã hủy hoặc đã hoàn thành.
//
// Chạy: cd firebase && npm test (Firebase Emulator, dự án giả "demo-ads-nolimit", không chạm dữ liệu thật).
import { test, before, after, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  doc,
  collection,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  addDoc,
  deleteDoc,
  query,
  where,
  runTransaction,
  writeBatch,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { makeOps } from '../../src/lib/ledger/ops.ts';

let env;
const OWNER = { uid: 'owner', email: 'owner@example.com' };
const ALICE = { uid: 'alice', email: 'alice@example.com' };
const BOB = { uid: 'bob', email: 'bob@example.com' };

const sdk = { doc, collection, getDoc, getDocs, setDoc, updateDoc, addDoc, runTransaction, writeBatch, serverTimestamp };
const as = (u) => env.authenticatedContext(u.uid, { email: u.email, email_verified: true }).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const opsFor = (u) => makeOps(sdk, as(u));
const T0 = Timestamp.fromDate(new Date('2026-12-01T08:00:00Z'));

const seed = (fn) => env.withSecurityRulesDisabled(async (ctx) => fn(ctx.firestore()));
const peek = async (path) => {
  let data = null;
  await seed(async (db) => {
    const snap = await getDoc(doc(db, path));
    data = snap.exists() ? snap.data() : null;
  });
  return data;
};
const countWhere = async (coll, field, value) => {
  let n = 0;
  await seed(async (db) => {
    n = (await getDocs(query(collection(db, coll), where(field, '==', value)))).size;
  });
  return n;
};
const balanceOf = async (uid) => (await peek(`wallets/${uid}`))?.balance ?? 0;

// Tên đúng như bảng giá thật (src/data/catalog.ts → productName) và 2 khóa học của V4.9
const WORKSHOP = { vi: 'Đào tạo AI cho chủ shop — Học phí', en: 'AI training for shop owners — Fee' };
const AD_BUDGET = { vi: 'Nạp ngân sách quảng cáo', en: 'Ad budget top-up' };
const KHOA_1 = 'Làm chủ AI Agent trong 14 ngày';
const KHOA_2 = 'Mẹ bỉm xây kênh TikTok cùng AI';
const KHOA_2_EN = 'Moms Building a TikTok Channel with AI';

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-ads-nolimit',
    firestore: {
      rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
});
after(async () => env && env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await seed(async (db) => {
    await setDoc(doc(db, 'admins/owner'), { name: 'Chủ' });
    await setDoc(doc(db, 'wallets/alice'), { uid: 'alice', balance: 6_000_000, updatedAt: T0, lastTx: 'seed_alice' });
    await setDoc(doc(db, 'transactions/seed_alice'), {
      uid: 'alice', type: 'adjust', amount: 6_000_000, balanceAfter: 6_000_000, note: 'seed', createdAt: T0, by: 'owner',
    });
    await setDoc(doc(db, 'products/training-workshop'), {
      id: 'training-workshop', planId: 'training', type: 'service', pricing: 'fixed', price: 990_000, priceUsd: 39, maxQty: 20,
      name: WORKSHOP, unit: { vi: 'người', en: 'people' }, active: true, sort: 5, updatedAt: T0,
    });
    await setDoc(doc(db, 'products/ad-budget'), {
      id: 'ad-budget', planId: 'ad-budget', type: 'ad_budget', pricing: 'variable', minAmount: 500_000, maxAmount: 500_000_000,
      name: AD_BUDGET, active: true, sort: 6, updatedAt: T0,
    });
    // Giai đoạn MỞ BÁN (chưa làm ở V4.9/V4.10): 2 khóa học đã "Đăng" trong courses/ đúng giá Chủ tịch
    await setDoc(doc(db, 'courses/khoa-ai-agent'), { title: KHOA_1, price: 899_000, published: true, sort: 1, updatedAt: T0 });
    await setDoc(doc(db, 'courses/khoa-me-bim-tiktok'), { title: KHOA_2, titleEn: KHOA_2_EN, price: 2_999_999, published: true, sort: 2, updatedAt: T0 });
    await setDoc(doc(db, 'courses/khoa-me-bim-tiktok/lessons/l1'), { title: 'Bài 1', videoUrl: 'https://youtu.be/abc', sort: 1, updatedAt: T0 });
    // Yêu cầu có từ trước V4.10 (id ngẫu nhiên do addDoc sinh)
    await setDoc(doc(db, 'requests/cuXyz123'), { uid: 'bob', planId: 'ads', note: 'cũ', lang: 'vi', status: 'new', createdAt: T0 });
    await setDoc(doc(db, 'requests/cuDone456'), { uid: 'bob', planId: 'web', note: 'cũ', lang: 'vi', status: 'done', createdAt: T0 });
  });
});

/* ---------- Ghi tay một lần mua (thử giả mạo, gọi thẳng API) ---------- */
const forgeBuy = (u, { oid = `f${Math.random().toString(36).slice(2, 10)}`, before, total, order = {}, access } = {}) => {
  const db = as(u);
  const b = writeBatch(db);
  const balanceAfter = before - total;
  b.set(doc(db, 'orders', oid), {
    uid: u.uid, email: u.email, type: 'service', productId: 'training-workshop', name: WORKSHOP.vi, qty: 1, unitPrice: total, total,
    status: 'paid', lang: 'vi', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...order,
  });
  b.set(doc(db, 'transactions', oid), { uid: u.uid, type: 'purchase', amount: -total, balanceAfter, refType: 'order', refId: oid, createdAt: serverTimestamp() });
  b.update(doc(db, 'wallets', u.uid), { balance: balanceAfter, updatedAt: serverTimestamp(), lastTx: oid });
  if (access) b.set(doc(db, 'courseAccess', `${u.uid}_${access.courseId}`), { uid: u.uid, source: 'purchase', orderId: oid, createdAt: serverTimestamp(), ...access });
  return b.commit();
};

// =====================================================================
describe('N10 — tên đơn phải đúng sản phẩm theo productId (không còn là chữ tự do)', () => {
  test('đối chứng: đơn workshop ghi đúng tên bảng giá (vi hoặc en): được', async () => {
    await assertSucceeds(forgeBuy(ALICE, { before: 6_000_000, total: 990_000 }));
    await assertSucceeds(forgeBuy(ALICE, { before: 5_010_000, total: 990_000, order: { name: WORKSHOP.en, lang: 'en' } }));
    assert.equal(await balanceOf('alice'), 4_020_000);
  });

  test('ĐÚNG TÌNH HUỐNG NGƯỜI KIỂM: trả đơn workshop 990.000đ nhưng ghi tên khóa 2 "Mẹ bỉm… — Học phí": bị chặn, ví không đổi', async () => {
    await assertFails(forgeBuy(ALICE, { before: 6_000_000, total: 990_000, order: { name: `${KHOA_2} — Học phí` } }));
    await assertFails(forgeBuy(ALICE, { before: 6_000_000, total: 990_000, order: { name: KHOA_2 } }));
    assert.equal(await balanceOf('alice'), 6_000_000);
    assert.equal(await countWhere('orders', 'uid', 'alice'), 0);
  });

  test('đơn workshop ghi tên khóa 1 "Làm chủ AI Agent…" (ca N10 vòng 1): bị chặn', async () => {
    await assertFails(forgeBuy(ALICE, { before: 6_000_000, total: 990_000, order: { name: KHOA_1 } }));
    await assertFails(forgeBuy(ALICE, { before: 6_000_000, total: 990_000, order: { name: 'Làm chủ AI Agent…' } }));
    assert.equal(await balanceOf('alice'), 6_000_000);
  });

  test('khớp theo SỐ TIỀN cũng không lừa được: nạp ngân sách quảng cáo 3.000.000đ ghi tên khóa 2: bị chặn; ghi đúng tên: được', async () => {
    const ad = { type: 'ad_budget', productId: 'ad-budget', adAccountId: 'act_123456789' };
    await assertFails(forgeBuy(ALICE, { before: 6_000_000, total: 3_000_000, order: { ...ad, name: `${KHOA_2} — Học phí` } }));
    assert.equal(await balanceOf('alice'), 6_000_000);
    await assertSucceeds(forgeBuy(ALICE, { before: 6_000_000, total: 3_000_000, order: { ...ad, name: AD_BUDGET.vi } }));
  });

  test('tên gần đúng (thừa khoảng trắng, khác hoa thường, thêm chữ, tên sản phẩm khác): bị chặn', async () => {
    for (const name of [`${WORKSHOP.vi} `, ` ${WORKSHOP.vi}`, WORKSHOP.vi.toUpperCase(), `${WORKSHOP.vi} + ${KHOA_2}`, AD_BUDGET.vi, 'x'])
      await assertFails(forgeBuy(ALICE, { before: 6_000_000, total: 990_000, order: { name } }));
    assert.equal(await balanceOf('alice'), 6_000_000);
  });

  test('đơn khóa học: tên phải là title (hoặc titleEn) của ĐÚNG khóa đó', async () => {
    const k1 = { type: 'course', productId: 'khoa-ai-agent' };
    // mua khóa 1 (899.000đ) nhưng ghi tên khóa 2 (2.999.999đ): bị chặn
    await assertFails(forgeBuy(ALICE, { before: 6_000_000, total: 899_000, order: { ...k1, name: KHOA_2 }, access: { courseId: 'khoa-ai-agent' } }));
    await assertFails(forgeBuy(ALICE, { before: 6_000_000, total: 899_000, order: { ...k1, name: KHOA_2_EN }, access: { courseId: 'khoa-ai-agent' } }));
    assert.equal(await balanceOf('alice'), 6_000_000);
    // đúng tên: được
    await assertSucceeds(forgeBuy(ALICE, { before: 6_000_000, total: 899_000, order: { ...k1, name: KHOA_1 }, access: { courseId: 'khoa-ai-agent' } }));
    // khóa 2 nhận cả title và titleEn
    await assertSucceeds(
      forgeBuy(ALICE, { before: 5_101_000, total: 2_999_999, order: { type: 'course', productId: 'khoa-me-bim-tiktok', name: KHOA_2_EN, lang: 'en' }, access: { courseId: 'khoa-me-bim-tiktok' } }),
    );
  });

  test('trả đơn rẻ rồi tự ghi quyền học khóa đắt (trỏ vào đơn đó): bị chặn — quyền học chỉ theo productId của đơn loại course', async () => {
    // cùng lần ghi: đơn workshop + quyền học khóa 2
    await assertFails(forgeBuy(ALICE, { before: 6_000_000, total: 990_000, access: { courseId: 'khoa-me-bim-tiktok' } }));
    // cùng lần ghi: đơn khóa 1 (899.000đ) + quyền học khóa 2
    await assertFails(
      forgeBuy(ALICE, { before: 6_000_000, total: 899_000, order: { type: 'course', productId: 'khoa-ai-agent', name: KHOA_1 }, access: { courseId: 'khoa-me-bim-tiktok' } }),
    );
    // mua workshop thật xong, sau đó tự tạo quyền học khóa 2 trỏ vào mã đơn workshop
    const r = await opsFor(ALICE).purchase({ uid: 'alice', email: ALICE.email, lang: 'vi', kind: 'product', productId: 'training-workshop', name: WORKSHOP.vi });
    await assertFails(
      setDoc(doc(as(ALICE), 'courseAccess/alice_khoa-me-bim-tiktok'), { uid: 'alice', courseId: 'khoa-me-bim-tiktok', source: 'purchase', orderId: r.orderId, createdAt: serverTimestamp() }),
    );
    assert.equal(await peek('courseAccess/alice_khoa-me-bim-tiktok'), null);
    await assertFails(getDocs(collection(as(ALICE), 'courses/khoa-me-bim-tiktok/lessons')));
  });

  test('mã web purchase(): tên lưu vào đơn lấy từ products/ theo productId, KHÔNG lấy chữ trang gửi lên', async () => {
    const r = await assertSucceeds(
      opsFor(ALICE).purchase({ uid: 'alice', email: ALICE.email, lang: 'vi', kind: 'product', productId: 'training-workshop', name: `${KHOA_2} — Học phí` }),
    );
    const order = await peek(`orders/${r.orderId}`);
    assert.equal(order.name, WORKSHOP.vi);
    assert.equal(order.productId, 'training-workshop');
    assert.equal(order.total, 990_000);
    const en = await assertSucceeds(
      opsFor(ALICE).purchase({ uid: 'alice', email: ALICE.email, lang: 'en', kind: 'product', productId: 'training-workshop', name: 'anything' }),
    );
    assert.equal((await peek(`orders/${en.orderId}`)).name, WORKSHOP.en);
    const ad = await assertSucceeds(
      opsFor(ALICE).purchase({ uid: 'alice', email: ALICE.email, lang: 'vi', kind: 'product', productId: 'ad-budget', amount: 1_000_000, name: KHOA_2, adAccountId: 'act_123456789' }),
    );
    assert.equal((await peek(`orders/${ad.orderId}`)).name, AD_BUDGET.vi);
  });

  test('mã web purchase() khóa học: tên lưu = title (vi) / titleEn (en) của courses/{id}', async () => {
    const r = await assertSucceeds(
      opsFor(ALICE).purchase({ uid: 'alice', email: ALICE.email, lang: 'vi', kind: 'course', productId: 'khoa-ai-agent', name: KHOA_2 }),
    );
    assert.equal((await peek(`orders/${r.orderId}`)).name, KHOA_1);
    const r2 = await assertSucceeds(
      opsFor(ALICE).purchase({ uid: 'alice', email: ALICE.email, lang: 'en', kind: 'course', productId: 'khoa-me-bim-tiktok', name: 'x' }),
    );
    assert.equal((await peek(`orders/${r2.orderId}`)).name, KHOA_2_EN);
    assert.ok(await peek('courseAccess/alice_khoa-me-bim-tiktok'));
  });

  test('sau khi tạo, không ai đổi được tên / mã sản phẩm của đơn (kể cả quản trị viên)', async () => {
    const r = await opsFor(ALICE).purchase({ uid: 'alice', email: ALICE.email, lang: 'vi', kind: 'product', productId: 'training-workshop', name: WORKSHOP.vi });
    await assertFails(updateDoc(doc(as(ALICE), `orders/${r.orderId}`), { name: KHOA_2, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(OWNER), `orders/${r.orderId}`), { name: KHOA_2, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(OWNER), `orders/${r.orderId}`), { productId: 'khoa-me-bim-tiktok', updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(as(OWNER), `orders/${r.orderId}`), { status: 'processing', updatedAt: serverTimestamp() }));
  });
});

// =====================================================================
const newRequest = (u, extra = {}) => ({
  uid: u.uid,
  planId: 'khoa-ai-agent',
  note: 'Đăng ký trước',
  contact: '0900 000 000',
  lang: 'vi',
  status: 'new',
  createdAt: serverTimestamp(),
  ...extra,
});
/** Gửi như web V4.10: setDoc vào requests/<uid>_<planId>. */
const send = (u, extra = {}, db = as(u)) => {
  const data = newRequest(u, extra);
  return setDoc(doc(db, 'requests', `${data.uid}_${data.planId}`), data);
};

describe('N5 — mỗi khách một yêu cầu cho mỗi gói (id tài liệu = <uid>_<planId>)', () => {
  test('gửi lần đầu với id đúng: được; mỗi gói một tài liệu riêng', async () => {
    await assertSucceeds(send(ALICE));
    await assertSucceeds(send(ALICE, { planId: 'khoa-me-bim-tiktok' }));
    await assertSucceeds(send(ALICE, { planId: 'other', lang: 'en' }));
    assert.equal(await countWhere('requests', 'uid', 'alice'), 3);
    assert.equal((await peek('requests/alice_khoa-ai-agent')).status, 'new');
  });

  test('ĐÚNG TÌNH HUỐNG NGƯỜI KIỂM: gửi trùng 20 lần cùng gói → không còn 20/20 lần qua; cả khách chỉ có đúng 1 tài liệu', async () => {
    // Cách người kiểm đã thử ở V4.9: addDoc 20 lần (mỗi lần một id ngẫu nhiên) — khi đó cả 20 lần đều qua
    let random = 0;
    for (let i = 0; i < 20; i++) {
      await addDoc(collection(as(ALICE), 'requests'), newRequest(ALICE, { note: `ngẫu nhiên ${i + 1}` })).then(
        () => random++,
        () => {},
      );
    }
    assert.equal(random, 0, 'addDoc id ngẫu nhiên: không lần nào được qua');
    // Cách web V4.10 gửi (id cố định): 20 lần thì chỉ lần đầu qua
    let fixed = 0;
    for (let i = 0; i < 20; i++) {
      await send(ALICE, { note: `lần ${i + 1}` }).then(
        () => fixed++,
        () => {},
      );
    }
    assert.equal(fixed, 1);
    assert.equal(await countWhere('requests', 'uid', 'alice'), 1);
    assert.equal((await peek('requests/alice_khoa-ai-agent')).note, 'lần 1');
  });

  test('gọi thẳng API với id khác (addDoc ngẫu nhiên, id tự đặt, thêm hậu tố, id của gói khác): bị chặn', async () => {
    await assertFails(addDoc(collection(as(ALICE), 'requests'), newRequest(ALICE)));
    for (const id of ['x1', 'alice', 'alice_', 'alice_khoa-ai-agent_2', 'alice_khoa-ai-agent ', 'ALICE_khoa-ai-agent', 'alice_khoa-me-bim-tiktok', 'bob_khoa-ai-agent', 'alice-khoa-ai-agent'])
      await assertFails(setDoc(doc(as(ALICE), 'requests', id), newRequest(ALICE)));
    assert.equal(await countWhere('requests', 'uid', 'alice'), 0);
  });

  test('gửi 20 yêu cầu trong MỘT lần ghi (writeBatch, id khác nhau, cùng gói): bị chặn cả lô', async () => {
    const db = as(ALICE);
    const b = writeBatch(db);
    for (let i = 0; i < 20; i++) b.set(doc(collection(db, 'requests')), newRequest(ALICE));
    await assertFails(b.commit());
    const b2 = writeBatch(db);
    b2.set(doc(db, 'requests/alice_khoa-ai-agent'), newRequest(ALICE));
    b2.set(doc(db, 'requests/alice_khoa-ai-agent_b'), newRequest(ALICE));
    await assertFails(b2.commit());
    assert.equal(await countWhere('requests', 'uid', 'alice'), 0);
  });

  test('yêu cầu đang mở (new / contacted / in_progress): gửi lại bị chặn, kể cả đổi ghi chú', async () => {
    await assertSucceeds(send(ALICE));
    await assertFails(send(ALICE));
    await assertFails(send(ALICE, { note: 'khác' }));
    for (const status of ['contacted', 'in_progress']) {
      await assertSucceeds(updateDoc(doc(as(OWNER), 'requests/alice_khoa-ai-agent'), { status, updatedAt: serverTimestamp() }));
      await assertFails(send(ALICE, { note: 'gửi lại' }));
    }
    assert.equal((await peek('requests/alice_khoa-ai-agent')).note, 'Đăng ký trước');
  });

  test('khách hủy rồi gửi lại: được (cùng tài liệu, trạng thái new, giờ mới); gửi thêm lần nữa: bị chặn', async () => {
    await assertSucceeds(send(ALICE));
    await assertSucceeds(updateDoc(doc(as(ALICE), 'requests/alice_khoa-ai-agent'), { status: 'cancelled' }));
    await assertSucceeds(send(ALICE, { note: 'đăng ký lại' }));
    const d = await peek('requests/alice_khoa-ai-agent');
    assert.equal(d.status, 'new');
    assert.equal(d.note, 'đăng ký lại');
    assert.equal(await countWhere('requests', 'uid', 'alice'), 1);
    await assertFails(send(ALICE, { note: 'lần ba' }));
  });

  test('quản trị đánh dấu hoàn thành / đã hủy: khách gửi lại được, trường của quản trị (adminNote, updatedAt) không được mang theo', async () => {
    await assertSucceeds(send(ALICE, { planId: 'web' }));
    await assertSucceeds(updateDoc(doc(as(OWNER), 'requests/alice_web'), { status: 'done', updatedAt: serverTimestamp(), adminNote: 'xong đợt 1' }));
    // mang theo trường quản trị (merge) → bị chặn
    await assertFails(setDoc(doc(as(ALICE), 'requests/alice_web'), newRequest(ALICE, { planId: 'web' }), { merge: true }));
    await assertFails(updateDoc(doc(as(ALICE), 'requests/alice_web'), { status: 'new', createdAt: serverTimestamp() }));
    // ghi đè trọn tài liệu như một yêu cầu mới → được
    await assertSucceeds(send(ALICE, { planId: 'web', note: 'đợt 2' }));
    const d = await peek('requests/alice_web');
    assert.deepEqual(Object.keys(d).sort(), ['contact', 'createdAt', 'lang', 'note', 'planId', 'status', 'uid']);
    assert.equal(d.status, 'new');
  });

  test('gửi lại phải hợp lệ như yêu cầu mới: sai trạng thái / giờ tự đặt / đổi gói / đổi uid / trường lạ: bị chặn', async () => {
    await assertSucceeds(send(ALICE));
    await assertSucceeds(updateDoc(doc(as(ALICE), 'requests/alice_khoa-ai-agent'), { status: 'cancelled' }));
    const ref = doc(as(ALICE), 'requests/alice_khoa-ai-agent');
    await assertFails(setDoc(ref, newRequest(ALICE, { status: 'contacted' })));
    await assertFails(setDoc(ref, newRequest(ALICE, { status: 'done' })));
    await assertFails(setDoc(ref, newRequest(ALICE, { createdAt: T0 })));
    await assertFails(setDoc(ref, newRequest(ALICE, { planId: 'khoa-me-bim-tiktok' })));
    await assertFails(setDoc(ref, newRequest(BOB)));
    await assertFails(setDoc(ref, newRequest(ALICE, { price: 0 })));
    await assertFails(setDoc(ref, newRequest(ALICE, { note: 'x'.repeat(1001) })));
    assert.equal((await peek('requests/alice_khoa-ai-agent')).status, 'cancelled');
  });

  test('người khác / chưa đăng nhập: không gửi, không gửi lại, không ghi đè yêu cầu của mình lên id của người khác', async () => {
    await assertSucceeds(send(ALICE));
    await assertSucceeds(updateDoc(doc(as(ALICE), 'requests/alice_khoa-ai-agent'), { status: 'cancelled' }));
    await assertFails(setDoc(doc(as(BOB), 'requests/alice_khoa-ai-agent'), newRequest(BOB)));
    await assertFails(setDoc(doc(as(BOB), 'requests/alice_khoa-ai-agent'), newRequest(ALICE)));
    await assertFails(setDoc(doc(anon(), 'requests/alice_khoa-ai-agent'), newRequest(ALICE)));
    await assertFails(setDoc(doc(anon(), 'requests/x_khoa-ai-agent'), newRequest({ uid: 'x' })));
    assert.equal((await peek('requests/alice_khoa-ai-agent')).uid, 'alice');
  });

  test('yêu cầu cũ có id ngẫu nhiên (trước V4.10): vẫn đọc, hủy được và quản trị xử lý được; không "gửi lại" được trên id cũ', async () => {
    const snap = await assertSucceeds(getDocs(query(collection(as(BOB), 'requests'), where('uid', '==', 'bob'))));
    assert.equal(snap.size, 2);
    await assertSucceeds(updateDoc(doc(as(OWNER), 'requests/cuXyz123'), { status: 'contacted', updatedAt: serverTimestamp() }));
    // tài liệu cũ đã hoàn thành: ghi đè thành yêu cầu mới trên id cũ → bị chặn (id không đúng dạng)
    await assertFails(setDoc(doc(as(BOB), 'requests/cuDone456'), newRequest(BOB, { planId: 'web' })));
    // nhưng tạo yêu cầu mới đúng id thì được
    await assertSucceeds(send(BOB, { planId: 'web' }));
    await assertSucceeds(updateDoc(doc(as(BOB), 'requests/bob_web'), { status: 'cancelled' }));
  });

  // NV-G3 (kiểm thứ tự lên web): luật V4.9 (và V4.8) KHÔNG kiểm id tài liệu, nên trước khi luật V4.10 chạy một khách biết uid
  // của khách khác (vd cùng xem một TKQC: adAccounts.memberUids / viewerUids) tạo được requests/<uid người kia>_<gói> mang uid
  // của mình. Không ai xóa được requests/ (allow delete: if false) và quản trị không đổi được uid → nếu luật không cho chủ id
  // ghi đè thì người kia KHÔNG BAO GIỜ gửi được yêu cầu cho gói đó (web V4.10 chỉ gửi vào id cố định).
  test('id bị người khác chiếm trước khi luật V4.10 chạy: chủ id vẫn gửi được (ghi đè), người chiếm không làm lại được', async () => {
    // tài liệu "chiếm chỗ" có từ trước (gieo bỏ qua luật — tạo được thật bằng luật V4.9, xem báo cáo NV-G3)
    await seed(async (db) => {
      await setDoc(doc(db, 'requests/alice_khoa-ai-agent'), { uid: 'bob', planId: 'khoa-ai-agent', note: 'chiếm', lang: 'vi', status: 'new', createdAt: T0 });
      await setDoc(doc(db, 'requests/alice_web'), { uid: 'bob', planId: 'ads', note: 'chiếm, gói khác', lang: 'vi', status: 'contacted', createdAt: T0 });
    });
    // người chiếm không làm mới được nữa (id không phải của mình)
    await assertFails(setDoc(doc(as(BOB), 'requests/alice_khoa-ai-agent'), newRequest(BOB, { note: 'làm mới' })));
    // chủ id ghi đè phải là yêu cầu mới hợp lệ (không tự đặt trạng thái, giờ, trường lạ)
    await assertFails(setDoc(doc(as(ALICE), 'requests/alice_khoa-ai-agent'), newRequest(ALICE, { status: 'done' })));
    await assertFails(setDoc(doc(as(ALICE), 'requests/alice_khoa-ai-agent'), newRequest(ALICE, { createdAt: T0 })));
    await assertFails(setDoc(doc(as(ALICE), 'requests/alice_khoa-ai-agent'), newRequest(ALICE, { adminNote: 'x' })));
    // chủ id gửi như web V4.10: được, kể cả khi tài liệu chiếm đang "mở" hoặc mang gói khác
    await assertSucceeds(send(ALICE));
    await assertSucceeds(send(ALICE, { planId: 'web' }));
    const d = await peek('requests/alice_khoa-ai-agent');
    assert.equal(d.uid, 'alice');
    assert.equal(d.status, 'new');
    assert.equal((await peek('requests/alice_web')).planId, 'web');
    await assertFails(getDoc(doc(as(BOB), 'requests/alice_khoa-ai-agent')));
    // sau khi đã là của mình: lại theo luật thường (đang mở → không gửi trùng)
    await assertFails(send(ALICE, { note: 'trùng' }));
  });

  test('khách vẫn KHÔNG tự đổi trạng thái khác (done / contacted), không sửa ghi chú khi đang mở, không xóa', async () => {
    await assertSucceeds(send(ALICE));
    const ref = doc(as(ALICE), 'requests/alice_khoa-ai-agent');
    await assertFails(updateDoc(ref, { status: 'done' }));
    await assertFails(updateDoc(ref, { status: 'contacted' }));
    await assertFails(updateDoc(ref, { note: 'sửa' }));
    await assertFails(deleteDoc(ref));
    await assertSucceeds(updateDoc(ref, { status: 'cancelled' }));
    await assertFails(deleteDoc(ref));
  });
});
