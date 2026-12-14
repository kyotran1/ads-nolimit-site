// Bai thu cho lan kiem lai thu 2 (R1-R7 cua nguoi kiem, /home/claude/kiem-xkai-tram/kiem2.test.mjs) va cac yeu cau kem.
// Chay: node --test apps-script/xay-kenh-ai/test/
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, jwt, geminiOk, T0, MONTH } from './harness.js';

const A = jwt({ uid: 'alice' });
const B = jwt({ uid: 'bob' });
const ready = () => {
  const env = makeEnv();
  env.giveKey('AINO-AAAA-AAAA-2222', { uid: 'alice' });
  env.giveKey('AINO-BBBB-BBBB-3333', { uid: 'bob' });
  return env;
};
const big = (out) => ({ status: 200, body: geminiOk({ thought: false, out }) });
const fresh = (env, uid, extra = 0) => {
  const t = jwt({ uid, exp: Math.floor(env.now / 1000) + 3500 + extra });
  env.users.set(t, { localId: uid });
  return t;
};

describe('R1+R2 — loc truoc bang claims.sub (danh sach uid co key), khong dem / khong goi mang cho nguoi la', () => {
  test('R1 30 (va 300) token gia sub la: nokey ngay, 0 lan goi Google; khach vua lam moi token van duoc', () => {
    const env = ready();
    env.post({ action: 'status', idToken: fresh(env, 'bob') }); // nap danh sach uid
    const before = env.calls.length;
    for (let i = 0; i < 300; i++) assert.equal(env.post({ action: 'status', idToken: jwt({ uid: 'x' + i }) }).code, 'nokey');
    assert.equal(env.callsTo('https://identitytoolkit').length, 1);
    assert.equal(env.calls.length, before, 'khong goi mang nao (ca Firestore) cho 300 token la');
    assert.equal(env.post({ action: 'status', idToken: fresh(env, 'alice') }).ok, true);
  });
  test('R2 khong con tran ngay trong Thuoc tinh: 3.000+ token gia khong lam khach moi bi busy', () => {
    const env = ready();
    for (let m = 0; m < 101; m++) {
      env.now = T0 + m * 60000;
      for (let i = 0; i < 30; i++) env.post({ action: 'status', idToken: jwt({ uid: `x${m}_${i}`, exp: Math.floor(T0 / 1000) + 7200 + m * 60 }) });
    }
    env.now = T0 + 6 * 3600000;
    env.cache.clear();
    assert.equal(env.post({ action: 'status', idToken: fresh(env, 'alice') }).ok, true);
    assert.equal(env.callsTo('https://identitytoolkit').length, 1);
    assert.ok(![...env.props.keys()].some((k) => k.startsWith('xkai:')), 'khong ghi bo dem vao Thuoc tinh');
  });
  test('R1.3 danh sach uid: mot runQuery (product + status), nho ~5 phut; key cap moi dung duoc sau toi da 5 phut', () => {
    const env = ready();
    env.post({ action: 'status', idToken: A });
    env.post({ action: 'status', idToken: B });
    const q = env.callsTo('https://firestore.googleapis.com').filter((c) => c.url.endsWith(':runQuery') && c.payload.structuredQuery.where.compositeFilter);
    assert.equal(q.length, 1);
    const f = q[0].payload.structuredQuery.where.compositeFilter.filters.map((x) => [x.fieldFilter.field.fieldPath, x.fieldFilter.value.stringValue]);
    assert.deepEqual(f.sort(), [['product', 'xay-kenh'], ['status', 'active']]);
    env.giveKey('AINO-CCCC-CCCC-4444', { uid: 'carol' });
    const C = fresh(env, 'carol');
    assert.equal(env.post({ action: 'status', idToken: C }).code, 'nokey');
    env.now += 5 * 60000 + 1000;
    env.cache.forEach((v, k) => k.includes(':al') && env.cache.delete(k)); // het 5 phut
    assert.equal(env.post({ action: 'status', idToken: fresh(env, 'carol') }).ok, true);
  });
  test('R1.4 danh sach > 100KB: chia nhieu khoa cache, van dung', () => {
    const env = ready();
    for (let i = 0; i < 4000; i++) env.fs.set('keys/K' + i, { uid: { stringValue: 'u' + String(i).padStart(27, '0') }, product: { stringValue: 'xay-kenh' }, status: { stringValue: 'active' } });
    assert.equal(env.post({ action: 'status', idToken: A }).ok, true);
    const parts = [...env.cache.keys()].filter((k) => /:al:\d+$/.test(k));
    assert.ok(parts.length >= 2, 'so phan ' + parts.length);
    for (const k of parts) assert.ok(env.cache.get(k).length < 100000);
    assert.equal(env.post({ action: 'status', idToken: fresh(env, 'bob') }).ok, true);
  });
  test('R1.5 token gia mao sub cua khach co key: Google tu choi; tran that bai theo uid 5/phut va toan tram 60/phut; khach khac khong anh huong', () => {
    const env = ready();
    for (let i = 0; i < 20; i++) {
      const forged = jwt({ uid: 'alice', exp: Math.floor(T0 / 1000) + 1000 + i });
      const r = env.post({ action: 'status', idToken: forged });
      assert.ok(['auth', 'busy'].includes(r.code));
    }
    assert.equal(env.callsTo('https://identitytoolkit').length, 5);
    assert.equal(env.post({ action: 'status', idToken: fresh(env, 'bob') }).ok, true);
  });
  test('R1.6 Google tra localId khac sub: auth', () => {
    const env = ready();
    const t = jwt({ uid: 'alice', exp: Math.floor(T0 / 1000) + 999 });
    env.users.set(t, { localId: 'bob' });
    assert.equal(env.post({ action: 'status', idToken: t }).code, 'auth');
  });
});

describe('R6 — Thuoc tinh chi doc sau khi yeu cau hop le, mot lan getProperties()', () => {
  test('R6 yeu cau rac: 0 lan; mot lan script: dung 1 lan getProperties, 0 lan ghi', () => {
    const env = ready();
    const calls = [];
    const orig = env.ctx.PropertiesService.getScriptProperties;
    env.ctx.PropertiesService.getScriptProperties = () => {
      const p = orig();
      return new Proxy(p, { get: (t, k) => (typeof t[k] === 'function' ? (...a) => (calls.push(k), t[k](...a)) : t[k]) });
    };
    env.postRaw('rac');
    env.postRaw('{"action":"status"}');
    assert.deepEqual(calls, []);
    env.post({ action: 'script', idToken: A, topic: 'x', source: '', style: 'tips', lengthSec: 30 });
    assert.deepEqual(calls, ['getProperties']);
  });
});

describe('R4 — moi nguoi 1 yeu cau anh dang chay; key da vuot thi giu cho 32.768 token', () => {
  test('R4.1 anh song song cua cung nguoi: busy; nguoi khac van duoc', () => {
    const env = ready();
    const inner = {};
    let first = true;
    env.gemini = () => {
      if (first) {
        first = false; // chi lan goi Gemini dau (cua Alice) moi long them
        inner.alice = env.post({ action: 'aiImage', idToken: A, prompt: 'song song' });
        inner.bob = env.post({ action: 'aiImage', idToken: B, prompt: 'bob' });
      }
      return big(1120);
    };
    assert.equal(env.post({ action: 'aiImage', idToken: A, prompt: 'dau' }).ok, true);
    assert.equal(inner.alice.code, 'busy');
    assert.equal(inner.bob.ok, true, 'bob khong bi chan');
    assert.equal(env.fs.int(env.usage(), 'images'), 1);
    assert.equal(env.post({ action: 'aiImage', idToken: A, prompt: 'sau' }).ok, true, 'xong roi thi nha');
  });
  test('R4.2 (kich ban R4) 8 yeu cau long nhau deu tra 32.000 token: chi 1 chay, imageOvers = 1', () => {
    const env = ready();
    let depth = 0;
    env.gemini = () => {
      if (depth < 8) {
        depth++;
        env.post({ action: 'aiImage', idToken: A, prompt: 'song song ' + depth });
      }
      return big(32000);
    };
    env.post({ action: 'aiImage', idToken: A, prompt: 'dau tien' });
    assert.equal(env.callsTo('https://generativelanguage').length, 1);
    assert.equal(env.fs.int(env.usage(), 'imageOvers'), 1);
  });
  test('R4.3 dau giu cho tu nha sau ~2 phut neu bi treo / loi dieu chinh', () => {
    const env = ready();
    env.fs.set(env.usage(), { uid: { stringValue: 'alice' }, month: { stringValue: MONTH }, imageBusyUntil: { integerValue: String(T0 + 120000) } });
    assert.equal(env.post({ action: 'aiImage', idToken: A, prompt: 'x' }).code, 'busy');
    env.now = T0 + 121000;
    assert.equal(env.post({ action: 'aiImage', idToken: A, prompt: 'x' }).ok, true);
  });
  test('R4.4 key da co imageOvers >= 1: giu cho theo 32.768 token ra', () => {
    const env = ready();
    const G = env.ctx;
    env.fs.set(env.usage(), { uid: { stringValue: 'alice' }, month: { stringValue: MONTH }, imageOvers: { integerValue: '1' } });
    const smallCeil = G.imageCeilingVnd('gemini-nano-banana-2.1', 'x');
    env.setSpent(500000 - smallCeil - 10); // du cho tran nho, khong du tran 32.768
    assert.equal(env.post({ action: 'aiImage', idToken: A, prompt: 'x' }).code, 'budget');
    assert.equal(env.post({ action: 'aiImage', idToken: B, prompt: 'x' }).ok, true, 'bob (chua vuot) van giu cho tran nho');
  });
});

describe('R3 — overTotalVnd cong don; lan ghi sau khong nuot overVnd', () => {
  test('R3 sau lan vuot, lan binh thuong khong xoa overVnd; overTotalVnd giu tong', () => {
    const env = ready();
    env.setSpent(100000);
    env.gemini = () => big(20000);
    env.post({ action: 'aiImage', idToken: A, prompt: 'a cat' });
    const over1 = env.fs.int(env.budget(), 'overVnd');
    assert.ok(over1 > 0);
    env.gemini = () => big(1120);
    env.post({ action: 'aiImage', idToken: B, prompt: 'a dog' });
    assert.equal(env.fs.int(env.budget(), 'overVnd'), over1);
    assert.equal(env.fs.int(env.budget(), 'overTotalVnd'), over1);
  });
  test('R3.2 hoan tien tru vao spentVnd (cho da giu), khong xoa dau vet vuot', () => {
    const G = ready().ctx;
    const U = { videos: 0, images: 0, ttsChars: 0, costVnd: 0, fails: 0, imageOvers: 0 };
    const n = JSON.parse(JSON.stringify(G.applyCounters(U, { spentVnd: 500000, overVnd: 2000, overTotalVnd: 2000 }, { costVnd: -2500 }, 500000)));
    assert.deepEqual(n.budget, { spentVnd: 497500, overVnd: 2000, overTotalVnd: 2000 });
    const m = JSON.parse(JSON.stringify(G.applyCounters(U, { spentVnd: 499000, overVnd: 0, overTotalVnd: 5 }, { costVnd: 3000 }, 500000)));
    assert.deepEqual(m.budget, { spentVnd: 500000, overVnd: 2000, overTotalVnd: 2005 });
  });
});

describe('R7 + cost + KEY_COST_VND 60.000', () => {
  test('R7 parseVnd tu choi phan thap phan / dau tron lan', () => {
    const G = ready().ctx;
    for (const bad of ['500.000,00', '1.5', '1,5', '500,000.50', '12.34.567', '1.000,000']) assert.deepEqual(JSON.parse(JSON.stringify(G.parseVnd(bad, 1))), { value: 0, bad: true }, bad);
    for (const [ok, v] of [['500.000', 500000], ['1,000,000', 1000000], ['300 000', 300000], ['60000', 60000]]) assert.equal(G.parseVnd(ok, 1).value, v, ok);
  });
  test('status tra them cost { used, limit } (VND); mac dinh 60.000', () => {
    const env = ready();
    env.setUsage('alice', { costVnd: 1234 });
    const r = env.post({ action: 'status', idToken: A });
    assert.deepEqual(r.cost, { used: 1234, limit: 60000 });
    assert.ok(r.quota && r.images && r.ttsChars && r.ready, 'giu truong cu');
  });
});
