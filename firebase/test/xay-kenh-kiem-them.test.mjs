// Phần mềm xây kênh lên web — ca tấn công thêm của người kiểm tra độc lập (chép vào bộ thử của kho, 12/12/2026).
// Bổ sung cho xay-kenh.test.mjs: truy vấn lách vào channelBoards, collectionGroup, ghi bằng transaction, key Xây kênh kèm trường lạ…
// Chạy: cd firebase && npm test (luật ../firestore.rules của kho; cổng emulator lấy từ EMU_PORT, mặc định 8080).
import { test, before, after, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  doc, collection, collectionGroup, getDoc, getDocs, setDoc, updateDoc, addDoc, deleteDoc, query, where, orderBy, limit,
  runTransaction, writeBatch, serverTimestamp, Timestamp,
} from 'firebase/firestore';

const RULES = 'firestore.rules';
const OLD = false; // bản của người kiểm chạy được cả luật cũ; trong kho chỉ chạy luật hiện hành
let env;
const as = (uid, email = `${uid}@example.com`) => env.authenticatedContext(uid, { email, email_verified: true }).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const seed = (fn) => env.withSecurityRulesDisabled(async (ctx) => fn(ctx.firestore()));
const T0 = Timestamp.fromDate(new Date('2026-12-12T08:00:00Z'));
const KA = 'AINO-XKAA-AAAA-2222';
const KB = 'AINO-XKBB-BBBB-3333';
const KOLD = 'AINO-AAAA-BBBB-CCCC';
const keyDoc = (kid, uid, extra = {}) => ({
  uid, email: `${uid}@example.com`, key: kid, plan: 'Xây kênh', maxMachines: 1, machines: [], status: 'active',
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(), issuedBy: 'owner', ...extra,
});
const board = (kid, uid, extra = {}) => ({ uid, key: kid, product: 'xay-kenh', version: '0.6.0', posts: [], channels: [], updatedAt: T0, ...extra });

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
    await setDoc(doc(db, `keys/${KA}`), { ...keyDoc(KA, 'alice', { product: 'xay-kenh' }), createdAt: T0, updatedAt: T0 });
    await setDoc(doc(db, `keys/${KB}`), { ...keyDoc(KB, 'bob', { product: 'xay-kenh' }), createdAt: T0, updatedAt: T0 });
    await setDoc(doc(db, `keys/${KOLD}`), { ...keyDoc(KOLD, 'alice', { plan: 'AI Office' }), createdAt: T0, updatedAt: T0 });
    await setDoc(doc(db, `channelBoards/${KA}`), board(KA, 'alice'));
    await setDoc(doc(db, `channelBoards/${KB}`), board(KB, 'bob'));
    // bảng "mồ côi" thiếu uid, bảng uid rỗng
    await setDoc(doc(db, 'channelBoards/AINO-NOUI-DDDD-2222'), { key: 'x', posts: [] });
    await setDoc(doc(db, 'channelBoards/AINO-EMPT-DDDD-2222'), board('AINO-EMPT-DDDD-2222', ''));
  });
});

describe(`channelBoards — truy vấn lách (${RULES})`, () => {
  test('K1. in [mình, người khác] / != / không điều kiện / orderBy không where: bị chặn', async () => {
    const c = collection(as('alice'), 'channelBoards');
    await assertFails(getDocs(query(c, where('uid', 'in', ['alice', 'bob']))));
    await assertFails(getDocs(query(c, where('uid', '!=', 'zzz'))));
    await assertFails(getDocs(query(c, where('uid', '>=', ''))));
    await assertFails(getDocs(query(c, orderBy('updatedAt'), limit(1))));
    await assertFails(getDocs(query(c, where('product', '==', 'xay-kenh'))));
    await assertFails(getDocs(query(c, where('uid', '==', ''))));
  });
  test('K2. collectionGroup channelBoards (kể cả where uid == mình): bị chặn', async () => {
    await assertFails(getDocs(query(collectionGroup(as('alice'), 'channelBoards'), where('uid', '==', 'alice'))));
    await assertFails(getDocs(query(collectionGroup(as('bob'), 'channelBoards'), where('uid', '==', 'alice'))));
  });
  test('K3. get bảng không tồn tại / bảng thiếu uid / bảng uid rỗng: bị chặn (không phân biệt được có hay không)', async () => {
    await assertFails(getDoc(doc(as('alice'), 'channelBoards/AINO-ZZZZ-ZZZZ-2222')));
    await assertFails(getDoc(doc(as('alice'), 'channelBoards/AINO-NOUI-DDDD-2222')));
    await assertFails(getDoc(doc(as('alice'), 'channelBoards/AINO-EMPT-DDDD-2222')));
    await assertFails(getDoc(doc(as('bob'), `channelBoards/${KA}`)));
  });
  test('K4. truy vấn hợp lệ của web: where uid == mình (+ orderBy / limit) → chỉ bảng của mình', async (t) => {
    if (OLD) {
      await assertFails(getDocs(query(collection(as('alice'), 'channelBoards'), where('uid', '==', 'alice'))));
      return;
    }
    const s = await assertSucceeds(getDocs(query(collection(as('alice'), 'channelBoards'), where('uid', '==', 'alice'))));
    assert.deepEqual(s.docs.map((d) => d.id), [KA]);
    await assertSucceeds(getDocs(query(collection(as('alice'), 'channelBoards'), where('uid', '==', 'alice'), orderBy('updatedAt'), limit(5))));
    await assertSucceeds(getDocs(query(collection(as('alice'), 'channelBoards'), where('uid', 'in', ['alice']))));
  });
  test('K5. ghi từ web bằng transaction (khách và quản trị): bị chặn', async () => {
    for (const u of ['alice', 'owner']) {
      const db = as(u);
      await assertFails(runTransaction(db, async (t) => { t.set(doc(db, `channelBoards/${KA}`), board(KA, 'alice', { live: true })); }));
      await assertFails(runTransaction(db, async (t) => { t.set(doc(db, 'channelBoards/AINO-NEWW-AAAA-2222'), board('AINO-NEWW-AAAA-2222', u)); }));
    }
  });
  test('K6. chưa đăng nhập: truy vấn where uid == "" / null: bị chặn', async () => {
    await assertFails(getDocs(query(collection(anon(), 'channelBoards'), where('uid', '==', ''))));
    await assertFails(getDocs(query(collection(anon(), 'channelBoards'), where('uid', '==', null))));
  });
});

describe(`keys.product — ca thêm (${RULES})`, () => {
  test('P1. quản trị tạo key Xây kênh kèm trường lạ / machines sẵn / status revoked: bị chặn', async () => {
    const db = as('owner');
    await assertFails(setDoc(doc(db, 'keys/AINO-PPPP-AAAA-2222'), keyDoc('AINO-PPPP-AAAA-2222', 'bob', { product: 'xay-kenh', board: true })));
    await assertFails(setDoc(doc(db, 'keys/AINO-PPPP-AAAA-3333'), keyDoc('AINO-PPPP-AAAA-3333', 'bob', { product: 'xay-kenh', machines: [{ id: 'a', name: 'x' }] })));
    await assertFails(setDoc(doc(db, 'keys/AINO-PPPP-AAAA-4444'), keyDoc('AINO-PPPP-AAAA-4444', 'bob', { product: 'xay-kenh', status: 'revoked' })));
    await assertFails(setDoc(doc(db, 'keys/AINO-PPPP-AAAA-5555'), keyDoc('AINO-PPPP-AAAA-5555', 'b/ob', { product: 'xay-kenh' })));
  });
  test('P2. quản trị tạo key product hợp lệ (luật mới được; luật cũ chỉ được khi KHÔNG có product)', async () => {
    const db = as('owner');
    const withP = setDoc(doc(db, 'keys/AINO-QQQQ-AAAA-2222'), keyDoc('AINO-QQQQ-AAAA-2222', 'bob', { product: 'xay-kenh' }));
    if (OLD) await assertFails(withP); else await assertSucceeds(withP);
    await assertSucceeds(setDoc(doc(db, 'keys/AINO-QQQQ-AAAA-3333'), keyDoc('AINO-QQQQ-AAAA-3333', 'bob')));
  });
  test('P3. quản trị cập nhật có gửi kèm product CÙNG giá trị (không đổi): được (diff không tính) — product không đổi', async () => {
    await assertSucceeds(updateDoc(doc(as('owner'), `keys/${KA}`), { product: 'xay-kenh', status: 'revoked', updatedAt: serverTimestamp() }));
    let p;
    await seed(async (db) => (p = (await getDoc(doc(db, `keys/${KA}`))).data().product));
    assert.equal(p, 'xay-kenh');
  });
  test('P4. quản trị chuyển key sang uid khác (gán key Xây kênh của Alice cho Bob): bị chặn', async () => {
    await assertFails(updateDoc(doc(as('owner'), `keys/${KA}`), { uid: 'bob', updatedAt: serverTimestamp() }));
  });
  test('P5. khách: tạo key qua transaction / batch, gán product cho key cũ qua batch: bị chặn', async () => {
    const db = as('alice');
    const b = writeBatch(db);
    b.update(doc(db, `keys/${KOLD}`), { product: 'xay-kenh', updatedAt: serverTimestamp() });
    await assertFails(b.commit());
    await assertFails(runTransaction(db, async (t) => { t.set(doc(db, 'keys/AINO-SELF-TTTT-2222'), keyDoc('AINO-SELF-TTTT-2222', 'alice', { product: 'xay-kenh', issuedBy: 'alice' })); }));
  });
  test('P6. khách đọc key: where uid==mình && product==xay-kenh được; get key Bob / where product không kèm uid: bị chặn', async () => {
    const c = collection(as('alice'), 'keys');
    const s = await assertSucceeds(getDocs(query(c, where('uid', '==', 'alice'), where('product', '==', 'xay-kenh'))));
    assert.equal(s.size, 1);
    await assertFails(getDoc(doc(as('alice'), `keys/${KB}`)));
    await assertFails(getDocs(query(c, where('product', '==', 'xay-kenh'))));
    await assertFails(getDocs(query(c, where('uid', 'in', ['alice', 'bob']))));
  });
  test('P7. keyRequests cho key Xây kênh: chủ key gửi được; gửi cho key của người khác: bị chặn', async () => {
    const req = (uid, kid) => ({ uid, email: `${uid}@example.com`, keyId: kid, type: 'reset_machines', status: 'new', lang: 'vi', createdAt: serverTimestamp() });
    await assertSucceeds(addDoc(collection(as('alice'), 'keyRequests'), req('alice', KA)));
    await assertFails(addDoc(collection(as('alice'), 'keyRequests'), req('alice', KB)));
  });
});
