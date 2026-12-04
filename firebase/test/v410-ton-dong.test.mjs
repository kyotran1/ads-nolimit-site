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
