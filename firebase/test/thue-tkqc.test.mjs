// Test luật cho khách thuê TKQC (28/12/2026): adAccounts có reportKind / sheetId / topupFee / topupMin / topupPresets;
// lệnh nạp (adTopups) dùng phí + tối thiểu riêng của TKQC nếu có, tối đa vẫn theo Cài đặt nạp chung. Chạy cùng npm test.
import { test, before, after, beforeEach, describe } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, serverTimestamp, Timestamp } from 'firebase/firestore';

let env;
const OWNER = { uid: 'owner', email: 'owner@example.com' };
const KHACH = { uid: 'khach1', email: 'khachthue@example.com' };
const ALICE = { uid: 'alice', email: 'alice@example.com' };
const as = (u) => env.authenticatedContext(u.uid, { email: u.email, email_verified: true }).firestore();

const SHEET = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdE';
const config = (extra = {}) => ({
  uid: 'khach1',
  customerEmail: 'khachthue@example.com',
  accountName: '1111 TK1 ( ADS_0000 ) 01-12-2026 - Khách Thuê',
  label: 'Khách Thuê · TK1 (1111)',
  service: 'agency-account',
  tabPattern: '1111 (TK1)',
  lowVnd: 500000,
  lowDays: 2,
  emailAlerts: true,
  active: true,
  updatedAt: serverTimestamp(),
  updatedBy: 'owner',
  ...extra,
});
const rent = { reportKind: 'rent', sheetId: SHEET, topupFee: 5, topupMin: 1050000, topupPresets: [2625000, 5250000, 10500000] };

const top = (extra = {}) => ({
  uid: 'khach1',
  email: 'khachthue@example.com',
  name: 'Khách Thuê',
  actId: 'act_100000000001111',
  accountLabel: 'Khách Thuê · TK1 (1111)',
  amount: 2625000,
  budget: 2500000,
  feePercent: 5,
  day: '2026-12-28',
  code: 'ADSBAAAAA2',
  status: 'pending',
  lang: 'vi',
  createdAt: serverTimestamp(),
  ...extra,
});
let seq = 0;
const code = () => `ADSB${'ABCDEFGH'[Math.floor(seq / 64) % 8]}${'ABCDEFGH'[Math.floor(seq / 8) % 8]}${'ABCDEFGH'[seq++ % 8]}ZZZ`;
const put = (u, extra) => {
  const c = code();
  return setDoc(doc(as(u), `adTopups/${c}`), top({ code: c, ...extra }));
};

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-ads-nolimit',
    firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
after(async () => env && env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const t = Timestamp.fromDate(new Date('2026-12-28T10:00:00Z'));
    await setDoc(doc(db, 'admins/owner'), { createdAt: t });
    // TK1 khách thuê: phí 5%, tối thiểu 1.050.000đ.
    await setDoc(doc(db, 'adAccounts/act_100000000001111'), { ...config(rent), updatedAt: t });
    // TKQC cũ, không có khóa riêng.
    await setDoc(doc(db, 'adAccounts/act_11111'), { ...config({ uid: 'alice', customerEmail: 'alice@example.com', service: 'ads' }), updatedAt: t });
    // TKQC có khóa nhưng để trống (null) = dùng cài đặt chung.
    await setDoc(doc(db, 'adAccounts/act_33333'), {
      ...config({ uid: 'alice', customerEmail: 'alice@example.com', reportKind: 'full', sheetId: '', topupFee: null, topupMin: null, topupPresets: [] }),
      updatedAt: t,
    });
  });
});

describe('adTopups — phí / tối thiểu riêng của TKQC khách thuê', () => {
  test('2.625.000đ, phí 5%, budget 2.500.000đ → được', async () => {
    await assertSucceeds(put(KHACH, {}));
  });
  test('đúng tối thiểu riêng 1.050.000đ (budget 1.000.000đ) → được; budget làm tròn ±1 → được', async () => {
    await assertSucceeds(put(KHACH, { amount: 1050000, budget: 1000000 }));
    await assertSucceeds(put(KHACH, { amount: 3000000, budget: 2857143 })); // 3.000.000 × 100 / 105 = 2.857.142,86
  });
  test('phí 10% (theo cài đặt chung) trên TKQC phí 5% → bị từ chối', async () => {
    await assertFails(put(KHACH, { feePercent: 10, budget: 2386364 }));
    await assertFails(put(KHACH, { feePercent: 10 })); // budget 5% nhưng ghi phí 10
    await assertFails(put(KHACH, { budget: 2386364 })); // phí 5 nhưng budget tính theo 10%
    await assertFails(put(KHACH, { budget: 2625000 })); // không trừ phí
  });
  test('dưới tối thiểu riêng 1.050.000đ → bị từ chối', async () => {
    await assertFails(put(KHACH, { amount: 1049000, budget: 999048 }));
    await assertFails(put(KHACH, { amount: 1000000, budget: 952381 }));
  });
  test('trên tối đa của cài đặt chung (mặc định 110.000.000đ) → bị từ chối', async () => {
    await assertSucceeds(put(KHACH, { amount: 110000000, budget: 104761905 }));
    await assertFails(put(KHACH, { amount: 110001000, budget: 104762857 }));
  });
  test('có settings/adTopup (phí 8%, tối thiểu 5.000.000đ, tối đa 50.000.000đ): TKQC thuê vẫn phí 5% / tối thiểu riêng, tối đa theo settings', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'settings/adTopup'), { presets: [5400000], min: 5000000, max: 50000000, feePercent: 8, updatedAt: Timestamp.now(), updatedBy: 'owner' }),
    );
    await assertSucceeds(put(KHACH, {}));
    await assertFails(put(KHACH, { feePercent: 8, budget: 2430556 }));
    await assertSucceeds(put(KHACH, { amount: 50000000, budget: 47619048 })); // đúng tối đa (tiền chuyển gồm phí)
    await assertFails(put(KHACH, { amount: 50001000, budget: 47620000 }));
    await assertFails(put(KHACH, { amount: 52500000, budget: 50000000 }));
  });
  test('khách khác không tạo lệnh cho TKQC thuê', async () => {
    await assertFails(put(ALICE, { uid: 'alice', email: 'alice@example.com' }));
  });
});

describe('adTopups — TKQC không có khóa riêng / khóa để trống', () => {
  const a = { uid: 'alice', email: 'alice@example.com', name: 'Alice', accountLabel: 'K-Aura', actId: 'act_11111' };
  test('TKQC cũ: hành vi y như trước (phí 10%, tối thiểu 11.000.000đ)', async () => {
    await assertSucceeds(put(ALICE, { ...a, amount: 11000000, budget: 10000000, feePercent: 10 }));
    await assertFails(put(ALICE, { ...a })); // 2.625.000đ, 5%
    await assertFails(put(ALICE, { ...a, amount: 10450000, budget: 9500000, feePercent: 10 })); // dưới 11.000.000đ
    await assertFails(put(ALICE, { ...a, amount: 11000000, budget: 10476190, feePercent: 5 }));
  });
  test('topupFee / topupMin = null: dùng cài đặt chung', async () => {
    const b = { ...a, actId: 'act_33333' };
    await assertSucceeds(put(ALICE, { ...b, amount: 11000000, budget: 10000000, feePercent: 10 }));
    await assertFails(put(ALICE, { ...b, amount: 11000000, budget: 10476190, feePercent: 5 }));
    await assertFails(put(ALICE, { ...b, amount: 2625000, budget: 2386364, feePercent: 10 }));
  });
  test('topupFee = 0 (không thu phí): budget = tiền chuyển', async () => {
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'adAccounts/act_100000000001111'), { topupFee: 0 }));
    await assertSucceeds(put(KHACH, { amount: 2500000, budget: 2500000, feePercent: 0 }));
    await assertFails(put(KHACH, {}));
  });
  test('topupFee / topupMin ngoài khoảng (ghi lén bằng quyền chủ, vd -50 / 51 / 99.000): luật bỏ qua, theo cài đặt chung', async () => {
    const tk = 'adAccounts/act_100000000001111';
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), tk), { topupFee: -50 }));
    await assertFails(put(KHACH, { amount: 2625000, budget: 5250000, feePercent: -50 }));
    await assertFails(put(KHACH, {}));
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), tk), { topupFee: 51 }));
    await assertFails(put(KHACH, { amount: 2625000, budget: 1738411, feePercent: 51 }));
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), tk), { topupFee: 5, topupMin: 99000 }));
    await assertFails(put(KHACH, { amount: 1000000, budget: 952381 })); // tối thiểu sai kiểu → theo tối thiểu chung 11.000.000
  });
});

describe('adAccounts — quản trị ghi các khóa mới', () => {
  const id = 'act_100000000002222';
  test('tạo TKQC khách thuê với đủ khóa mới hợp lệ', async () => {
    await assertSucceeds(setDoc(doc(as(OWNER), `adAccounts/${id}`), config(rent)));
  });
  test('khóa để trống (null / "" / []) hợp lệ — đúng như form quản trị lưu', async () => {
    await assertSucceeds(setDoc(doc(as(OWNER), `adAccounts/${id}`), config({ reportKind: 'full', sheetId: '', topupFee: null, topupMin: null, topupPresets: [] })));
  });
  test('sửa TKQC cũ (merge) thêm khóa mới được; tài liệu không có khóa mới vẫn hợp lệ', async () => {
    await assertSucceeds(setDoc(doc(as(OWNER), 'adAccounts/act_11111'), config({ uid: 'alice', customerEmail: 'alice@example.com', ...rent }), { merge: true }));
    await assertSucceeds(updateDoc(doc(as(OWNER), 'adAccounts/act_33333'), { lowVnd: 1000000, updatedAt: serverTimestamp(), updatedBy: 'owner' }));
    await assertSucceeds(setDoc(doc(as(OWNER), 'adAccounts/act_55555'), config()));
  });
  test('sai kiểu / ngoài khoảng → bị từ chối', async () => {
    const bad = [
      { reportKind: 'thue' },
      { reportKind: null },
      { sheetId: 'ngan' },
      { sheetId: 'https://docs.google.com/spreadsheets/d/' + SHEET },
      { sheetId: 12345678901234567890 },
      { sheetId: null },
      { topupFee: 51 },
      { topupFee: -1 },
      { topupFee: 5.5 },
      { topupFee: '5' },
      { topupMin: 99000 },
      { topupMin: 1050500 },
      { topupMin: 1000001000 },
      { topupMin: '1050000' },
      { topupPresets: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
      { topupPresets: '2625000' },
      { topupPresets: null },
      { topupKhac: 1 },
    ];
    for (const b of bad) await assertFails(setDoc(doc(as(OWNER), `adAccounts/${id}`), config({ ...rent, ...b })), JSON.stringify(b));
    for (const b of bad.slice(0, 3)) await assertFails(updateDoc(doc(as(OWNER), 'adAccounts/act_100000000001111'), { ...b, updatedAt: serverTimestamp(), updatedBy: 'owner' }));
  });
  test('giới hạn biên hợp lệ: phí 0 và 50, tối thiểu 100.000đ và 1.000.000.000đ, 8 mức gợi ý', async () => {
    await assertSucceeds(setDoc(doc(as(OWNER), `adAccounts/${id}`), config({ ...rent, topupFee: 0, topupMin: 100000 })));
    await assertSucceeds(setDoc(doc(as(OWNER), `adAccounts/${id}`), config({ ...rent, topupFee: 50, topupMin: 1000000000, topupPresets: [1, 2, 3, 4, 5, 6, 7, 8] })));
  });
  test('khách không ghi được các khóa mới (kể cả TKQC của mình)', async () => {
    await assertFails(updateDoc(doc(as(KHACH), 'adAccounts/act_100000000001111'), { topupFee: 0, updatedAt: serverTimestamp(), updatedBy: 'khach1' }));
    await assertFails(updateDoc(doc(as(KHACH), 'adAccounts/act_100000000001111'), { topupMin: 100000, updatedAt: serverTimestamp(), updatedBy: 'khach1' }));
    await assertFails(setDoc(doc(as(KHACH), `adAccounts/${id}`), config({ ...rent, updatedBy: 'khach1' })));
  });
});
