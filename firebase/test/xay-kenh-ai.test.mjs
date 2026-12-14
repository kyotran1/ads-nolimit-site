// Xây kênh AI (14/12/2026) — bài thử luật cho:
//
//   aiStudioUsage/{uid}_{YYYY-MM}  Lượt dùng tháng. CHỈ trạm Xây kênh AI (Apps Script, vượt luật) ghi; khách đọc của mình
//                                  (resource.data.uid == auth.uid), quản trị viên đọc hết; web (kể cả quản trị) không ghi.
//   aiStudioBudget/{YYYY-MM}       Ngân sách API tháng. Chỉ quản trị viên đọc; không ai ghi từ web.
//   keys/{kid}.aiQuota / aiImageQuota  Hạn mức (số nguyên 0–10000, tùy chọn): chỉ quản trị viên sửa; không mở thêm quyền nào khác.
//   keys/{kid}.aiCostVnd               Trần chi phí đồng/tháng (số nguyên 0–5.000.000, tùy chọn): chỉ quản trị viên sửa.
//
// Hợp đồng: docs/superpowers/plans/2026-12-14-xay-kenh-ai-web.md, mục "Firestore".
// Chạy: cd firebase && npm test (Firebase Emulator, dự án giả "demo-ads-nolimit", không chạm dữ liệu thật).
import { test, before, after, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, deleteField, query, where, serverTimestamp, Timestamp } from 'firebase/firestore';

let env;
const OWNER = { uid: 'owner', email: 'owner@example.com' };
const ALICE = { uid: 'alice', email: 'alice@example.com' };
const BOB = { uid: 'bob', email: 'bob@example.com' };
const as = (u) => env.authenticatedContext(u.uid, { email: u.email, email_verified: true }).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const T0 = Timestamp.fromDate(new Date('2026-12-14T03:00:00Z'));
const M = '2026-12';
const K_ALICE = 'AINO-XKAA-AAAA-2222';
const K_ALICE_Q = 'AINO-XKAA-QQQQ-2222'; // key đã có hạn mức riêng

const seed = (fn) => env.withSecurityRulesDisabled(async (ctx) => fn(ctx.firestore()));
const peek = async (path) => {
  let data = null;
  await seed(async (db) => {
    const snap = await getDoc(doc(db, path));
    data = snap.exists() ? snap.data() : null;
  });
  return data;
};
const usage = (uid, extra = {}) => ({ uid, month: M, videos: 2, images: 1, ttsChars: 500, costVnd: 1200, updatedAt: T0, ...extra });
const keyData = (kid, extra = {}) => ({
  uid: 'alice', email: ALICE.email, key: kid, product: 'xay-kenh', plan: 'Xây kênh', maxMachines: 1, machines: [], status: 'active',
  createdAt: T0, updatedAt: T0, issuedBy: 'owner', ...extra,
});

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-ads-nolimit',
    firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: Number(process.env.EMU_PORT || 8080) },
  });
});
after(async () => env && env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await seed(async (db) => {
    await setDoc(doc(db, 'admins/owner'), { name: 'Chủ' });
    await setDoc(doc(db, `aiStudioUsage/alice_${M}`), usage('alice'));
    await setDoc(doc(db, `aiStudioUsage/bob_${M}`), usage('bob', { videos: 9 }));
    await setDoc(doc(db, `aiStudioBudget/${M}`), { month: M, spentVnd: 12345, capVnd: 500000, updatedAt: T0 });
    await setDoc(doc(db, `keys/${K_ALICE}`), keyData(K_ALICE));
    await setDoc(doc(db, `keys/${K_ALICE_Q}`), keyData(K_ALICE_Q, { aiQuota: 50, aiImageQuota: 100, aiCostVnd: 80000 }));
  });
});

// =====================================================================
describe('aiStudioUsage — lượt dùng tháng', () => {
  test('1. khách đọc lượt của mình (get thẳng)', async () => {
    const snap = await assertSucceeds(getDoc(doc(as(ALICE), `aiStudioUsage/alice_${M}`)));
    assert.equal(snap.data().videos, 2);
  });
  test('2. khách đọc lượt của mình bằng truy vấn where uid == mình', async () => {
    const snap = await assertSucceeds(getDocs(query(collection(as(ALICE), 'aiStudioUsage'), where('uid', '==', 'alice'))));
    assert.equal(snap.size, 1);
  });
  test('3. khách KHÔNG đọc được lượt của người khác (get, truy vấn, liệt kê hết)', async () => {
    await assertFails(getDoc(doc(as(ALICE), `aiStudioUsage/bob_${M}`)));
    await assertFails(getDocs(query(collection(as(ALICE), 'aiStudioUsage'), where('uid', '==', 'bob'))));
    await assertFails(getDocs(collection(as(ALICE), 'aiStudioUsage')));
  });
  test('4. tài liệu đặt tên giả là của Alice nhưng uid = bob: Alice không đọc được', async () => {
    await seed((db) => setDoc(doc(db, 'aiStudioUsage/alice_2026-11'), usage('bob', { month: '2026-11' })));
    await assertFails(getDoc(doc(as(ALICE), 'aiStudioUsage/alice_2026-11')));
  });
  test('5. chưa đăng nhập: không đọc được', async () => {
    await assertFails(getDoc(doc(anon(), `aiStudioUsage/alice_${M}`)));
    await assertFails(getDocs(collection(anon(), 'aiStudioUsage')));
  });
  test('6. quản trị viên đọc hết', async () => {
    const snap = await assertSucceeds(getDocs(collection(as(OWNER), 'aiStudioUsage')));
    assert.equal(snap.size, 2);
  });
  test('7. khách KHÔNG ghi được lượt của mình (tạo, sửa giảm lượt, xóa)', async () => {
    const db = as(ALICE);
    await assertFails(updateDoc(doc(db, `aiStudioUsage/alice_${M}`), { videos: 0 }));
    await assertFails(setDoc(doc(db, `aiStudioUsage/alice_${M}`), usage('alice', { videos: 0, costVnd: 0 })));
    await assertFails(setDoc(doc(db, 'aiStudioUsage/alice_2027-01'), usage('alice', { month: '2027-01', videos: 0 })));
    await assertFails(deleteDoc(doc(db, `aiStudioUsage/alice_${M}`)));
    assert.equal((await peek(`aiStudioUsage/alice_${M}`)).videos, 2);
  });
  test('8. quản trị viên cũng KHÔNG ghi được từ web', async () => {
    const db = as(OWNER);
    await assertFails(updateDoc(doc(db, `aiStudioUsage/alice_${M}`), { videos: 0 }));
    await assertFails(setDoc(doc(db, 'aiStudioUsage/carol_2026-12'), usage('carol')));
    await assertFails(deleteDoc(doc(db, `aiStudioUsage/bob_${M}`)));
  });
});

// =====================================================================
describe('aiStudioBudget — ngân sách API tháng', () => {
  test('9. quản trị viên đọc được', async () => {
    const snap = await assertSucceeds(getDoc(doc(as(OWNER), `aiStudioBudget/${M}`)));
    assert.equal(snap.data().spentVnd, 12345);
    await assertSucceeds(getDocs(collection(as(OWNER), 'aiStudioBudget')));
  });
  test('10. khách và người chưa đăng nhập KHÔNG đọc được', async () => {
    await assertFails(getDoc(doc(as(ALICE), `aiStudioBudget/${M}`)));
    await assertFails(getDocs(collection(as(ALICE), 'aiStudioBudget')));
    await assertFails(getDoc(doc(anon(), `aiStudioBudget/${M}`)));
  });
  test('11. không ai ghi được từ web (khách, quản trị viên)', async () => {
    await assertFails(updateDoc(doc(as(ALICE), `aiStudioBudget/${M}`), { spentVnd: 0 }));
    await assertFails(setDoc(doc(as(ALICE), 'aiStudioBudget/2027-01'), { month: '2027-01', spentVnd: 0, capVnd: 99999999 }));
    await assertFails(updateDoc(doc(as(OWNER), `aiStudioBudget/${M}`), { spentVnd: 0 }));
    await assertFails(updateDoc(doc(as(OWNER), `aiStudioBudget/${M}`), { capVnd: 99999999 }));
    await assertFails(deleteDoc(doc(as(OWNER), `aiStudioBudget/${M}`)));
    assert.equal((await peek(`aiStudioBudget/${M}`)).spentVnd, 12345);
  });
});

// =====================================================================
describe('keys/{kid}.aiQuota / aiImageQuota — hạn mức Xây kênh AI', () => {
  const upd = (u, kid, data) => updateDoc(doc(as(u), `keys/${kid}`), { ...data, updatedAt: serverTimestamp() });
  test('12. quản trị viên đặt / đổi hạn mức (số nguyên 0–10000)', async () => {
    await assertSucceeds(upd(OWNER, K_ALICE, { aiQuota: 100, aiImageQuota: 0 }));
    await assertSucceeds(upd(OWNER, K_ALICE, { aiQuota: 10000 }));
    await assertSucceeds(upd(OWNER, K_ALICE, { aiQuota: 0 }));
    const k = await peek(`keys/${K_ALICE}`);
    assert.equal(k.aiQuota, 0);
    assert.equal(k.aiImageQuota, 0);
  });
  test('13. quản trị viên xóa hạn mức riêng (về mặc định của trạm)', async () => {
    await assertSucceeds(upd(OWNER, K_ALICE_Q, { aiQuota: deleteField(), aiImageQuota: deleteField() }));
    const k = await peek(`keys/${K_ALICE_Q}`);
    assert.equal('aiQuota' in k, false);
  });
  test('14. giá trị sai bị chặn: âm, > 10000, số lẻ, chuỗi, null, map', async () => {
    for (const bad of [-1, 10001, 1.5, '50', null, { n: 1 }]) {
      await assertFails(upd(OWNER, K_ALICE, { aiQuota: bad }));
      await assertFails(upd(OWNER, K_ALICE, { aiImageQuota: bad }));
    }
    await assertFails(upd(OWNER, K_ALICE_Q, { aiQuota: 1e9 }));
    assert.equal('aiQuota' in (await peek(`keys/${K_ALICE}`)), false);
  });
  test('15. khách KHÔNG tự sửa hạn mức của key mình', async () => {
    await assertFails(upd(ALICE, K_ALICE, { aiQuota: 9999 }));
    await assertFails(upd(ALICE, K_ALICE_Q, { aiImageQuota: 9999 }));
    await assertFails(upd(ALICE, K_ALICE_Q, { aiQuota: deleteField() }));
    assert.equal((await peek(`keys/${K_ALICE_Q}`)).aiQuota, 50);
  });
  test('16. không mở rộng quyền khác: vẫn cấm đổi product / uid / trường lạ khi sửa hạn mức', async () => {
    await assertFails(upd(OWNER, K_ALICE, { aiQuota: 10, product: 'ai-office' }));
    await assertFails(upd(OWNER, K_ALICE, { aiQuota: 10, uid: 'bob' }));
    await assertFails(upd(OWNER, K_ALICE, { aiQuota: 10, aiVideoQuota: 10 }));
    await assertFails(upd(OWNER, K_ALICE, { aiQuota: 10, status: 'hacked' }));
    await assertFails(updateDoc(doc(as(OWNER), `keys/${K_ALICE}`), { aiQuota: 10 })); // thiếu updatedAt = giờ máy chủ
  });
  test('17. cấp key mới kèm aiQuota: bị chặn như trước (luật tạo key không đổi)', async () => {
    await assertFails(setDoc(doc(as(OWNER), 'keys/AINO-XKCC-CCCC-4444'), { ...keyData('AINO-XKCC-CCCC-4444'), createdAt: serverTimestamp(), updatedAt: serverTimestamp(), aiQuota: 10 }));
  });
  test('19. quản trị viên đặt / xóa aiCostVnd (số nguyên 0–5.000.000)', async () => {
    await assertSucceeds(upd(OWNER, K_ALICE, { aiCostVnd: 0 }));
    await assertSucceeds(upd(OWNER, K_ALICE, { aiCostVnd: 5000000 }));
    assert.equal((await peek(`keys/${K_ALICE}`)).aiCostVnd, 5000000);
    await assertSucceeds(upd(OWNER, K_ALICE, { aiCostVnd: deleteField() }));
    assert.equal('aiCostVnd' in (await peek(`keys/${K_ALICE}`)), false);
  });
  test('20. aiCostVnd sai bị chặn: âm, > 5.000.000, số lẻ, chuỗi, null', async () => {
    for (const bad of [-1, 5000001, 10.5, '40000', null]) await assertFails(upd(OWNER, K_ALICE, { aiCostVnd: bad }));
  });
  test('21. khách KHÔNG tự sửa aiCostVnd', async () => {
    await assertFails(upd(ALICE, K_ALICE, { aiCostVnd: 5000000 }));
    await assertFails(upd(ALICE, K_ALICE_Q, { aiCostVnd: deleteField() }));
    assert.equal((await peek(`keys/${K_ALICE_Q}`)).aiCostVnd, 80000);
  });
  test('18. sửa trường cũ (gói, trạng thái) trên key đã có hạn mức vẫn được', async () => {
    await assertSucceeds(upd(OWNER, K_ALICE_Q, { plan: 'Xây kênh Pro', status: 'revoked' }));
    assert.equal((await peek(`keys/${K_ALICE_Q}`)).aiQuota, 50);
  });
});
