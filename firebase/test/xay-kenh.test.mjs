// Phần mềm xây kênh lên web (12/12/2026) — bài thử luật cho:
//
//   keys/{kid}.product         Trường tùy chọn 'ai-office' | 'xay-kenh' (không có = 'ai-office', key cũ).
//                              Chỉ quản trị viên tạo; KHÔNG ai đổi được product sau khi tạo.
//   channelBoards/{kid}        Bảng điều khiển phần mềm xây kênh. CHỈ trạm (Apps Script, vượt luật) ghi;
//                              chủ bảng (uid) và quản trị viên đọc; mọi lần ghi từ web (kể cả quản trị) bị chặn.
//
// Thao tác hợp lệ dùng ĐÚNG code của website (src/lib/ledger/ops.ts); các phép tấn công ghi tay.
// Tài liệu hợp đồng: tài liệu thiết kế nội bộ "Phần mềm xây kênh lên web" (12/12/2026), mục 3 và mục 6 (phần web + luật).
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
  deleteField,
  query,
  where,
  runTransaction,
  writeBatch,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { makeOps, LedgerError, KEY_PRODUCTS, keyProduct } from '../../src/lib/ledger/ops.ts';

let env;
const OWNER = { uid: 'owner', email: 'owner@example.com' };
const ALICE = { uid: 'alice', email: 'alice@example.com' };
const BOB = { uid: 'bob', email: 'bob@example.com' };

const sdk = { doc, collection, getDoc, getDocs, setDoc, updateDoc, addDoc, runTransaction, writeBatch, serverTimestamp };
const as = (u) => env.authenticatedContext(u.uid, { email: u.email, email_verified: true }).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const opsFor = (u) => makeOps(sdk, as(u));
const T0 = Timestamp.fromDate(new Date('2026-12-12T08:00:00Z'));

const seed = (fn) => env.withSecurityRulesDisabled(async (ctx) => fn(ctx.firestore()));
const peek = async (path) => {
  let data = null;
  await seed(async (db) => {
    const snap = await getDoc(doc(db, path));
    data = snap.exists() ? snap.data() : null;
  });
  return data;
};

const K_ALICE_XK = 'AINO-XKAA-AAAA-2222'; // key Xây kênh của Alice
const K_ALICE_AIO = 'AINO-AAAA-BBBB-CCCC'; // key AI Office cũ (không có product) của Alice
const K_BOB_XK = 'AINO-XKBB-BBBB-3333'; // key Xây kênh của Bob

/** Dữ liệu key hợp lệ (như ops.issueKey ghi), dùng cho các phép ghi tay. */
const newKeyDoc = (kid, extra = {}) => ({
  uid: 'alice',
  email: ALICE.email,
  key: kid,
  plan: 'Xây kênh',
  maxMachines: 1,
  machines: [],
  status: 'active',
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  issuedBy: 'owner',
  ...extra,
});

const board = (kid, uid, extra = {}) => ({
  uid,
  key: kid,
  product: 'xay-kenh',
  version: '0.6.0',
  mode: 'duyet',
  live: false,
  machineName: 'PC văn phòng',
  channels: [{ id: 'adsnolimit', name: 'ADS-Nolimit', platform: 'facebook' }],
  posts: [
    {
      id: 'p1', channel: 'adsnolimit', title: 'Bài 1', kind: 'anh', images: 1, scheduledAt: '2026-12-13T09:00:00+07:00',
      status: 'cho-duyet', postedAt: '', url: '', note: '',
    },
  ],
  lastBeat: '2026-12-12T15:00:00+07:00',
  updatedAt: T0,
  ...extra,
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
    await setDoc(doc(db, `keys/${K_ALICE_XK}`), {
      uid: 'alice', email: ALICE.email, key: K_ALICE_XK, product: 'xay-kenh', plan: 'Xây kênh', maxMachines: 1,
      machines: [{ id: 'a'.repeat(32), name: 'PC văn phòng', activatedAt: T0 }], status: 'active', createdAt: T0, updatedAt: T0, issuedBy: 'owner',
    });
    await setDoc(doc(db, `keys/${K_ALICE_AIO}`), {
      uid: 'alice', email: ALICE.email, key: K_ALICE_AIO, plan: 'AI Office', maxMachines: 2, machines: [], status: 'active',
      createdAt: T0, updatedAt: T0, issuedBy: 'owner',
    });
    await setDoc(doc(db, `keys/${K_BOB_XK}`), {
      uid: 'bob', email: BOB.email, key: K_BOB_XK, product: 'xay-kenh', plan: 'Xây kênh', maxMachines: 1, machines: [], status: 'active',
      createdAt: T0, updatedAt: T0, issuedBy: 'owner',
    });
    await setDoc(doc(db, `channelBoards/${K_ALICE_XK}`), board(K_ALICE_XK, 'alice'));
    await setDoc(doc(db, `channelBoards/${K_BOB_XK}`), board(K_BOB_XK, 'bob'));
  });
});

// =====================================================================
describe('keys.product — quản trị viên cấp key', () => {
  test('1. ops.issueKey với product "xay-kenh": được, lưu product', async () => {
    const key = await assertSucceeds(opsFor(OWNER).issueKey('owner', { uid: 'bob', email: BOB.email, plan: 'Xây kênh', maxMachines: 1, product: 'xay-kenh' }));
    const k = await peek(`keys/${key}`);
    assert.equal(k.product, 'xay-kenh');
    assert.equal(k.uid, 'bob');
    assert.equal(k.plan, 'Xây kênh');
  });
  test('2. ops.issueKey với product "ai-office": được, lưu product', async () => {
    const key = await assertSucceeds(opsFor(OWNER).issueKey('owner', { uid: 'bob', email: BOB.email, plan: 'AI Office', maxMachines: 3, product: 'ai-office' }));
    assert.equal((await peek(`keys/${key}`)).product, 'ai-office');
  });
  test('3. ops.issueKey KHÔNG truyền product (như web cũ): được, không có trường product (= AI Office)', async () => {
    const key = await assertSucceeds(opsFor(OWNER).issueKey('owner', { uid: 'bob', email: BOB.email, plan: 'AI Office', maxMachines: 1 }));
    const k = await peek(`keys/${key}`);
    assert.equal('product' in k, false);
    assert.equal(keyProduct(k), 'ai-office');
  });
  test('4. ops.issueKey với product lạ: báo lỗi invalid-product, không ghi gì', async () => {
    for (const p of ['xaykenh', 'XAY-KENH', '', 'ai office', 'admin']) {
      await assert.rejects(
        opsFor(OWNER).issueKey('owner', { uid: 'bob', email: BOB.email, plan: 'X', maxMachines: 1, product: p }),
        (e) => e instanceof LedgerError && e.code === 'invalid-product',
      );
    }
    let n = 0;
    await seed(async (db) => (n = (await getDocs(collection(db, 'keys'))).size));
    assert.equal(n, 3);
  });
  test('5. TẤN CÔNG: quản trị ghi tay key với product giá trị lạ / sai kiểu: bị chặn', async () => {
    const bad = ['xaykenh', 'XAY-KENH', '', 'ai office', 'tiktok', 'xay-kenh ', 1, 0, true, null, ['xay-kenh'], { v: 'xay-kenh' }, 'x'.repeat(500)];
    let i = 0;
    for (const product of bad) {
      const kid = `AINO-BADP-RDCT-${'ABCDEFGHJKLMN'[i++]}222`;
      await assertFails(setDoc(doc(as(OWNER), `keys/${kid}`), newKeyDoc(kid, { product })));
    }
    // đối chứng: cùng dạng id, cùng dữ liệu, product hợp lệ → được (bị chặn ở trên là do product, không phải do id)
    await assertSucceeds(setDoc(doc(as(OWNER), 'keys/AINO-BADP-RDCT-Z222'), newKeyDoc('AINO-BADP-RDCT-Z222', { product: 'xay-kenh' })));
  });
  test('6. quản trị ghi tay key với product hợp lệ (cả hai giá trị) hoặc không có product: được', async () => {
    await assertSucceeds(setDoc(doc(as(OWNER), 'keys/AINO-GQQD-PRDT-2222'), newKeyDoc('AINO-GQQD-PRDT-2222', { product: 'xay-kenh' })));
    await assertSucceeds(setDoc(doc(as(OWNER), 'keys/AINO-GQQD-PRDT-3333'), newKeyDoc('AINO-GQQD-PRDT-3333', { product: 'ai-office' })));
    await assertSucceeds(setDoc(doc(as(OWNER), 'keys/AINO-GQQD-PRDT-4444'), newKeyDoc('AINO-GQQD-PRDT-4444')));
  });
  test('7. TẤN CÔNG: quản trị đổi / thêm / xóa product của key đã cấp: bị chặn', async () => {
    const ref = doc(as(OWNER), `keys/${K_ALICE_XK}`);
    await assertFails(updateDoc(ref, { product: 'ai-office', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref, { product: deleteField(), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref, { product: 'hack', updatedAt: serverTimestamp() }));
    // key cũ (không có product) → thêm product cũng là đổi sản phẩm: bị chặn
    await assertFails(updateDoc(doc(as(OWNER), `keys/${K_ALICE_AIO}`), { product: 'xay-kenh', updatedAt: serverTimestamp() }));
    // ghi đè cả tài liệu với product khác
    const cur = await peek(`keys/${K_ALICE_XK}`);
    await assertFails(setDoc(ref, { ...cur, product: 'ai-office', updatedAt: serverTimestamp() }));
    assert.equal((await peek(`keys/${K_ALICE_XK}`)).product, 'xay-kenh');
    assert.equal('product' in (await peek(`keys/${K_ALICE_AIO}`)), false);
  });
  test('8. quản trị đặt lại máy / thu hồi / mở lại key Xây kênh bằng code web (không đụng product): được', async () => {
    const ops = opsFor(OWNER);
    await assertSucceeds(ops.resetMachines(K_ALICE_XK));
    await assertSucceeds(ops.setKeyStatus(K_ALICE_XK, 'revoked'));
    await assertSucceeds(ops.setKeyStatus(K_ALICE_XK, 'active'));
    const k = await peek(`keys/${K_ALICE_XK}`);
    assert.equal(k.product, 'xay-kenh');
    assert.deepEqual(k.machines, []);
  });
});

// =====================================================================
describe('keys — TẤN CÔNG của khách và người chưa đăng nhập', () => {
  test('9. khách tự tạo key Xây kênh cho mình (cả qua ops.issueKey): bị chặn', async () => {
    await assertFails(setDoc(doc(as(ALICE), 'keys/AINO-SELF-MADE-2222'), newKeyDoc('AINO-SELF-MADE-2222', { product: 'xay-kenh', issuedBy: 'alice' })));
    await assertFails(setDoc(doc(as(ALICE), 'keys/AINO-SELF-MADE-3333'), newKeyDoc('AINO-SELF-MADE-3333', { product: 'xay-kenh' })));
    await assertFails(opsFor(ALICE).issueKey('alice', { uid: 'alice', email: ALICE.email, plan: 'Xây kênh', maxMachines: 50, product: 'xay-kenh' }));
  });
  test('10. khách sửa key của mình (đổi product, status, machines, maxMachines, uid): bị chặn', async () => {
    const ref = doc(as(ALICE), `keys/${K_ALICE_AIO}`);
    await assertFails(updateDoc(ref, { product: 'xay-kenh', updatedAt: serverTimestamp() }));
    const ref2 = doc(as(ALICE), `keys/${K_ALICE_XK}`);
    await assertFails(updateDoc(ref2, { product: 'ai-office', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref2, { status: 'active', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref2, { machines: [], updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref2, { machines: [{ id: 'b'.repeat(32), name: 'Máy lạ', activatedAt: T0 }, { id: 'c'.repeat(32), name: 'Máy lạ 2', activatedAt: T0 }], updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref2, { maxMachines: 50, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref2, { uid: 'bob', updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(ref2));
  });
  test('11. khách sửa / thu hồi / đổi sản phẩm key của người khác: bị chặn', async () => {
    await assertFails(updateDoc(doc(as(ALICE), `keys/${K_BOB_XK}`), { status: 'revoked', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(ALICE), `keys/${K_BOB_XK}`), { product: 'ai-office', updatedAt: serverTimestamp() }));
  });
  test('12. khách đọc key của mình (cả key Xây kênh): được; của người khác / toàn bộ: bị chặn', async () => {
    const snap = await assertSucceeds(getDocs(query(collection(as(ALICE), 'keys'), where('uid', '==', 'alice'))));
    assert.equal(snap.size, 2);
    assert.deepEqual(snap.docs.map((d) => d.data().product ?? '').sort(), ['', 'xay-kenh']);
    await assertSucceeds(getDoc(doc(as(ALICE), `keys/${K_ALICE_XK}`)));
    await assertFails(getDoc(doc(as(ALICE), `keys/${K_BOB_XK}`)));
    await assertFails(getDocs(query(collection(as(ALICE), 'keys'), where('uid', '==', 'bob'))));
    await assertFails(getDocs(query(collection(as(ALICE), 'keys'), where('product', '==', 'xay-kenh'))));
    await assertFails(getDocs(collection(as(ALICE), 'keys')));
  });
  test('13. chưa đăng nhập: không đọc, không tạo, không sửa key', async () => {
    await assertFails(getDoc(doc(anon(), `keys/${K_ALICE_XK}`)));
    await assertFails(getDocs(collection(anon(), 'keys')));
    await assertFails(setDoc(doc(anon(), 'keys/AINO-ANQN-MADE-2222'), { ...newKeyDoc('AINO-ANQN-MADE-2222', { product: 'xay-kenh' }), issuedBy: 'anon' }));
    await assertFails(updateDoc(doc(anon(), `keys/${K_ALICE_XK}`), { status: 'revoked', updatedAt: serverTimestamp() }));
  });
});

// =====================================================================
describe('channelBoards/{kid} — chỉ đọc từ web', () => {
  test('14. chủ bảng đọc bảng của mình (get + truy vấn where uid == mình): được', async () => {
    const one = await assertSucceeds(getDoc(doc(as(ALICE), `channelBoards/${K_ALICE_XK}`)));
    assert.equal(one.data().posts.length, 1);
    const snap = await assertSucceeds(getDocs(query(collection(as(ALICE), 'channelBoards'), where('uid', '==', 'alice'))));
    assert.deepEqual(snap.docs.map((d) => d.id), [K_ALICE_XK]);
  });
  test('15. quản trị viên đọc mọi bảng: được', async () => {
    await assertSucceeds(getDoc(doc(as(OWNER), `channelBoards/${K_BOB_XK}`)));
    const snap = await assertSucceeds(getDocs(collection(as(OWNER), 'channelBoards')));
    assert.equal(snap.size, 2);
  });
  test('16. TẤN CÔNG: khách đọc bảng của người khác (get, truy vấn uid người khác, truy vấn toàn bộ, theo key): bị chặn', async () => {
    await assertFails(getDoc(doc(as(ALICE), `channelBoards/${K_BOB_XK}`)));
    await assertFails(getDocs(query(collection(as(ALICE), 'channelBoards'), where('uid', '==', 'bob'))));
    await assertFails(getDocs(query(collection(as(ALICE), 'channelBoards'), where('key', '==', K_BOB_XK))));
    await assertFails(getDocs(collection(as(ALICE), 'channelBoards')));
  });
  test('17. TẤN CÔNG: chưa đăng nhập đọc / ghi bảng: bị chặn', async () => {
    await assertFails(getDoc(doc(anon(), `channelBoards/${K_ALICE_XK}`)));
    await assertFails(getDocs(collection(anon(), 'channelBoards')));
    await assertFails(setDoc(doc(anon(), 'channelBoards/AINO-ANQN-MADE-2222'), board('AINO-ANQN-MADE-2222', 'anon')));
  });
  test('18. TẤN CÔNG: khách ghi bảng từ web (tạo bảng cho key của mình, sửa, ghi đè, xóa): bị chặn', async () => {
    await assertFails(setDoc(doc(as(ALICE), `channelBoards/${K_ALICE_AIO}`), board(K_ALICE_AIO, 'alice')));
    await assertFails(updateDoc(doc(as(ALICE), `channelBoards/${K_ALICE_XK}`), { live: true }));
    await assertFails(updateDoc(doc(as(ALICE), `channelBoards/${K_ALICE_XK}`), { uid: 'bob' }));
    await assertFails(setDoc(doc(as(ALICE), `channelBoards/${K_ALICE_XK}`), board(K_ALICE_XK, 'alice', { posts: [] })));
    await assertFails(deleteDoc(doc(as(ALICE), `channelBoards/${K_ALICE_XK}`)));
    // tạo bảng gắn uid của mình lên key của người khác (để "mượn" key)
    await assertFails(setDoc(doc(as(ALICE), `channelBoards/${K_BOB_XK}`), board(K_BOB_XK, 'alice')));
    await assertFails(addDoc(collection(as(ALICE), 'channelBoards'), board(K_ALICE_XK, 'alice')));
  });
  test('19. TẤN CÔNG: quản trị viên ghi bảng từ web (tạo, sửa, xóa): bị chặn — chỉ trạm ghi', async () => {
    await assertFails(setDoc(doc(as(OWNER), 'channelBoards/AINO-GQQD-PRDT-2222'), board('AINO-GQQD-PRDT-2222', 'alice')));
    await assertFails(updateDoc(doc(as(OWNER), `channelBoards/${K_ALICE_XK}`), { live: true }));
    await assertFails(deleteDoc(doc(as(OWNER), `channelBoards/${K_ALICE_XK}`)));
    const odb = as(OWNER);
    const b = writeBatch(odb);
    b.set(doc(odb, `channelBoards/${K_BOB_XK}`), board(K_BOB_XK, 'alice'));
    await assertFails(b.commit());
    assert.equal((await peek(`channelBoards/${K_BOB_XK}`)).uid, 'bob');
  });
  test('20. khách đọc bảng chưa có (key chưa báo về): bị chặn như "không có quyền" — web coi là "chưa có dữ liệu"', async () => {
    await assertFails(getDoc(doc(as(ALICE), `channelBoards/${K_ALICE_AIO}`)));
    // truy vấn where uid == mình khi chưa có bảng nào: rỗng, không lỗi
    const snap = await assertSucceeds(getDocs(query(collection(as(BOB), 'channelBoards'), where('uid', '==', 'bob'))));
    assert.equal(snap.size, 1);
    await seed(async (db) => deleteDoc(doc(db, `channelBoards/${K_BOB_XK}`)));
    const empty = await assertSucceeds(getDocs(query(collection(as(BOB), 'channelBoards'), where('uid', '==', 'bob'))));
    assert.equal(empty.size, 0);
  });
});

// =====================================================================
describe('KEY_PRODUCTS / keyProduct (code web)', () => {
  test('21. danh sách sản phẩm đúng hợp đồng; key không có product = ai-office; giá trị lạ không bị coi là xay-kenh', () => {
    assert.deepEqual([...KEY_PRODUCTS], ['ai-office', 'xay-kenh']);
    assert.equal(keyProduct({}), 'ai-office');
    assert.equal(keyProduct({ product: 'xay-kenh' }), 'xay-kenh');
    assert.equal(keyProduct({ product: 'ai-office' }), 'ai-office');
    assert.equal(keyProduct({ product: 'XAY-KENH' }), 'ai-office');
    assert.equal(keyProduct({ product: 1 }), 'ai-office');
    assert.equal(keyProduct(null), 'ai-office');
  });
});
