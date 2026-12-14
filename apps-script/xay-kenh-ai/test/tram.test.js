// Bai thu luong day du cua tram Xay kenh AI qua doPost (dich vu Google gia, Firestore gia dang REST).
// Chay: node --test apps-script/xay-kenh-ai/test/
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, jwt, goodScript, claudeOk, geminiOk, leaked, SECRETS, T0 } from './harness.js';

const A = jwt({ uid: 'alice' });
const B = jwt({ uid: 'bob' });
const scriptReq = (tok = A, extra = {}) => ({ action: 'script', idToken: tok, topic: 'Mẹo pha cà phê', source: '', style: 'tips', lengthSec: 60, ...extra });
const ready = () => {
  const env = makeEnv();
  env.giveKey('AINO-AAAA-AAAA-2222', { uid: 'alice' });
  env.giveKey('AINO-BBBB-BBBB-3333', { uid: 'bob' });
  return env;
};

describe('xac minh nguoi dung', () => {
  test('token gia (chu ky / khong co trong Google) bi tu choi: auth, khong doc key cua khach', () => {
    const env = ready();
    const fake = jwt({ uid: 'alice', exp: Math.floor(T0 / 1000) + 999 }); // dung dang nhung Google khong nhan
    const r = env.post({ action: 'status', idToken: fake });
    assert.equal(r.ok, false);
    assert.equal(r.code, 'auth');
    assert.equal(typeof r.message, 'string');
    assert.equal(env.callsTo('https://identitytoolkit').length, 1);
    const keyQueries = env.callsTo('https://firestore.googleapis.com').filter((c) => c.url.endsWith(':runQuery') && c.payload.structuredQuery.where.fieldFilter);
    assert.equal(keyQueries.length, 0, 'chi doc danh sach uid (1 lan), khong doc key theo uid');
  });
  test('token het han hoac sai du an: auth ngay, khong goi Google', () => {
    const env = ready();
    assert.equal(env.post({ action: 'status', idToken: jwt({ exp: Math.floor(T0 / 1000) - 1 }) }).code, 'auth');
    assert.equal(env.post({ action: 'status', idToken: jwt({ aud: 'du-an-khac' }) }).code, 'auth');
    assert.equal(env.callsTo('https://identitytoolkit').length, 0);
  });
  test('tai khoan bi khoa: auth', () => {
    const env = ready();
    env.users.set(A, { localId: 'alice', disabled: true });
    assert.equal(env.post({ action: 'status', idToken: A }).code, 'auth');
  });
  test('uid lay tu Google, KHONG tin uid gui len', () => {
    const env = ready();
    env.setUsage('alice', { videos: 3 });
    env.setUsage('bob', { videos: 7 });
    const r = env.post({ action: 'status', idToken: B, uid: 'alice' });
    assert.equal(r.ok, true);
    assert.equal(r.quota.used, 7);
  });
  test('ket qua xac minh nho theo bam token (khong luu token tho), toi da 5 phut', () => {
    const env = ready();
    env.post({ action: 'status', idToken: A });
    env.post({ action: 'status', idToken: A });
    assert.equal(env.callsTo('https://identitytoolkit').length, 1);
    for (const [k, v] of env.cache) assert.ok(!k.includes(A) && !v.includes(A), 'token tho nam trong cache');
    env.cache.clear();
    env.post({ action: 'status', idToken: A });
    assert.equal(env.callsTo('https://identitytoolkit').length, 2);
    const lookup = env.callsTo('https://identitytoolkit')[0];
    assert.equal(lookup.payload.idToken, A);
    assert.equal(lookup.opts.method, 'post');
  });
  test('identitytoolkit loi 5xx: upstream (khong phai auth)', () => {
    const env = ready();
    env.users = new Map();
    env.ctx.UrlFetchApp.fetch = ((orig) => (url, o) => (url.includes('identitytoolkit') ? { getResponseCode: () => 503, getContentText: () => '{}' } : orig(url, o)))(env.ctx.UrlFetchApp.fetch);
    assert.equal(env.post({ action: 'status', idToken: A }).code, 'upstream');
  });
});

describe('kiem key', () => {
  test('khong co key: nokey', () => {
    const env = makeEnv();
    assert.equal(env.post({ action: 'status', idToken: A }).code, 'nokey');
  });
  test('key sai san pham (AI Office, key cu khong product): nokey', () => {
    const env = makeEnv();
    env.giveKey('AINO-AAAA-AAAA-2222', { uid: 'alice', product: 'ai-office' });
    env.giveKey('AINO-AAAA-AAAA-3333', { uid: 'alice', product: null });
    assert.equal(env.post({ action: 'status', idToken: A }).code, 'nokey');
  });
  test('key thu hoi / het han: nokey; key cua nguoi khac khong tinh', () => {
    const env = makeEnv();
    env.giveKey('AINO-AAAA-AAAA-2222', { uid: 'alice', status: 'revoked' });
    env.giveKey('AINO-AAAA-AAAA-3333', { uid: 'alice', expiresAt: T0 - 60000 });
    env.giveKey('AINO-BBBB-BBBB-3333', { uid: 'bob' });
    assert.equal(env.post({ action: 'status', idToken: A }).code, 'nokey');
    assert.equal(env.post({ action: 'script', idToken: A, topic: 'x', style: 'news', lengthSec: 30 }).code, 'nokey');
    assert.equal(env.callsTo('https://api.anthropic.com').length, 0);
  });
  test('status: han muc lay tu key (lon nhat), ready tung dich vu, khong lo khoa', () => {
    const env = makeEnv({ props: { ANTHROPIC_API_KEY: SECRETS.ANTHROPIC_API_KEY, PEXELS_API_KEY: SECRETS.PEXELS_API_KEY } });
    env.giveKey('AINO-AAAA-AAAA-2222', { uid: 'alice', aiQuota: 5 });
    env.giveKey('AINO-AAAA-AAAA-3333', { uid: 'alice', aiQuota: 50, aiImageQuota: 10 });
    env.setUsage('alice', { videos: 2, images: 1, ttsChars: 300 });
    const raw = env.postRaw({ action: 'status', idToken: A });
    const r = JSON.parse(raw);
    assert.deepEqual(r, {
      ok: true,
      quota: { month: '2026-12', used: 2, limit: 50 },
      images: { used: 1, limit: 20 }, // key 1 khong ghi aiImageQuota = mac dinh 20 > 10
      ttsChars: { used: 300, limit: 300000 },
      cost: { used: 0, limit: 60000 },
      ready: { script: true, tts: false, stock: true, aiImage: false },
      voices: Object.keys(env.ctx.VOICES), // them 15/12 (video tieng Anh): danh sach giong, vi-VN truoc
    });
    assert.deepEqual(leaked(env, [raw]), []);
  });
  test('key vua thu hoi: toi da 60 giay sau thi bi chan (nho tam)', () => {
    const env = ready();
    assert.equal(env.post({ action: 'status', idToken: A }).ok, true);
    env.giveKey('AINO-AAAA-AAAA-2222', { uid: 'alice', status: 'revoked' });
    env.cache.forEach((v, k) => k.includes(':key:') && env.cache.delete(k)); // het 60 giay
    assert.equal(env.post({ action: 'status', idToken: A }).code, 'nokey');
  });
});

describe('kich ban (Claude)', () => {
  test('dung: goi claude-haiku-5-5, khoa o header, tra khuon script, +1 video, ngan sach = chi phi that', () => {
    const env = ready();
    const raw = env.postRaw(scriptReq());
    const r = JSON.parse(raw);
    assert.equal(r.ok, true, raw);
    assert.equal(r.script.scenes.length, 7);
    assert.deepEqual(Object.keys(r.script).sort(), ['caption', 'cta', 'hashtags', 'hook', 'scenes', 'title']);
    const [c] = env.callsTo('https://api.anthropic.com');
    assert.equal(c.payload.model, 'claude-haiku-5-5');
    assert.equal(c.payload.max_tokens, 8000);
    assert.equal(c.opts.headers['x-api-key'], SECRETS.ANTHROPIC_API_KEY);
    assert.ok(c.payload.messages[0].content.includes('7–9 cảnh'));
    assert.ok(!c.url.includes(SECRETS.ANTHROPIC_API_KEY));
    const actual = Math.ceil(((1200 * 0.1 + 900 * 0.5) / 1e6) * 26000);
    assert.equal(env.spent(), actual);
    assert.equal(env.fs.int(env.usage(), 'videos'), 1);
    assert.equal(env.fs.int(env.usage(), 'costVnd'), actual);
    assert.equal(env.fs.get(env.usage()).fields.uid.stringValue, 'alice');
    assert.equal(env.fs.int(env.budget(), 'capVnd'), 500000);
    assert.ok(env.fs.get(env.budget()).fields.updatedAt.timestampValue);
    assert.equal(env.paidCallUnderLock, 0, 'goi API ngoai trong khi giu khoa');
    assert.deepEqual(leaked(env, [raw]), []);
  });
  test('sai khuon lan 1 -> thu lai 1 lan -> dung', () => {
    const env = ready();
    let n = 0;
    env.claude = () => ({ status: 200, body: n++ === 0 ? claudeOk('Xin lỗi, tôi không viết được.') : claudeOk(goodScript(8), { wrap: false }) });
    const r = env.post(scriptReq());
    assert.equal(r.ok, true);
    assert.equal(env.callsTo('https://api.anthropic.com').length, 2);
    assert.equal(env.spent(), Math.ceil((2 * (1200 * 0.1 + 900 * 0.5) / 1e6) * 26000));
  });
  test('sai khuon 2 lan -> upstream, hoan luot video, chi giu chi phi that', () => {
    const env = ready();
    env.claude = () => ({ status: 200, body: claudeOk({ title: 'x' }) });
    const r = env.post(scriptReq());
    assert.equal(r.code, 'upstream');
    assert.equal(env.callsTo('https://api.anthropic.com').length, 2);
    assert.equal(env.fs.int(env.usage(), 'videos'), 0);
    assert.equal(env.spent(), Math.ceil((2 * (1200 * 0.1 + 900 * 0.5) / 1e6) * 26000));
  });
  test('API 400 (khong thu lai, hoan het) / 529 (thu lai 1 lan, giu tran - Q4): upstream, hoan luot', () => {
    const env = ready();
    env.claude = () => ({ status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: 'x' } } });
    assert.equal(env.post(scriptReq()).code, 'upstream');
    assert.equal(env.callsTo('https://api.anthropic.com').length, 1);
    env.claude = () => ({ status: 529, body: { type: 'error', error: { type: 'overloaded_error', message: 'x' } } });
    assert.equal(env.post(scriptReq()).code, 'upstream');
    assert.equal(env.callsTo('https://api.anthropic.com').length, 3);
    const G = env.ctx;
    // 14/12: tran giu cho tinh them cho cau "rut gon" -> lan loi giu tran MOT lan goi (loi nhac goc) x 2, van <= tran giu cho
    const sys = G.scriptSystemPrompt(), usr = G.scriptUserPrompt({ topic: 'Mẹo pha cà phê', source: '', style: 'tips', lengthSec: 60 });
    assert.equal(env.spent(), G.usdToVnd(2 * G.scriptAttemptCeilingUsd(sys, usr)));
    assert.ok(env.spent() <= G.scriptCeilingVnd(sys, usr));
    assert.equal(env.fs.int(env.usage(), 'videos'), 0);
  });
  test('het han muc thang: quota, khong goi Claude', () => {
    const env = ready();
    env.setUsage('alice', { videos: 30 });
    assert.equal(env.post(scriptReq()).code, 'quota');
    assert.equal(env.callsTo('https://api.anthropic.com').length, 0);
    env.giveKey('AINO-AAAA-AAAA-2222', { uid: 'alice', aiQuota: 31 });
    env.cache.clear();
    assert.equal(env.post(scriptReq()).ok, true);
  });
  test('het ngan sach chung: budget, khong goi Claude; BUDGET_VND doi tran', () => {
    const env = ready();
    env.setSpent(500000);
    const r = env.post(scriptReq());
    assert.equal(r.code, 'budget');
    assert.equal(r.message, 'Hệ thống tạm hết lượt tháng này, liên hệ ADS-Nolimit.');
    assert.equal(env.callsTo('https://api.anthropic.com').length, 0);
    env.props.set('BUDGET_VND', '600000');
    assert.equal(env.post(scriptReq()).ok, true);
    assert.equal(env.fs.int(env.budget(), 'capVnd'), 600000);
  });
  test('hai yeu cau cung luc sat tran: chi mot yeu cau duoc, khong vuot tran', () => {
    const env = ready();
    const G = env.ctx;
    const ceil = G.scriptCeilingVnd(G.scriptSystemPrompt(), G.scriptUserPrompt({ topic: 'Mẹo pha cà phê', source: '', style: 'tips', lengthSec: 60 }));
    env.setSpent(500000 - ceil - 5); // du cho DUNG MOT tran
    let second = null;
    env.claude = () => {
      // yeu cau thu 2 (Bob) toi dung luc yeu cau 1 dang cho Claude
      if (!second) second = env.post(scriptReq(B));
      return { status: 200, body: claudeOk(goodScript()) };
    };
    const first = env.post(scriptReq(A));
    assert.equal(first.ok, true);
    assert.equal(second.code, 'budget', 'yeu cau 2 phai thay phan da giu cua yeu cau 1');
    assert.equal(env.callsTo('https://api.anthropic.com').length, 1);
    assert.ok(env.spent() <= 500000);
    assert.equal(env.paidCallUnderLock, 0);
  });
  test('khoa dang bi giu qua lau: busy, khong tru gi, khong goi Claude', () => {
    const env = ready();
    env.post({ action: 'status', idToken: A }); // nho xac minh + key
    env.lockBlocked = true;
    assert.equal(env.post(scriptReq()).code, 'busy');
    env.lockBlocked = false;
    assert.equal(env.callsTo('https://api.anthropic.com').length, 0);
    assert.equal(env.spent(), 0);
  });
  test('Firestore ghi loi khi giu cho: upstream, khong goi Claude', () => {
    const env = ready();
    env.fs.fail = ':commit';
    assert.equal(env.post(scriptReq()).code, 'upstream');
    assert.equal(env.callsTo('https://api.anthropic.com').length, 0);
  });
  test('thieu khoa Claude: off', () => {
    const env = makeEnv({ props: {} });
    env.giveKey('AINO-AAAA-AAAA-2222', { uid: 'alice' });
    assert.equal(env.post(scriptReq()).code, 'off');
    assert.equal(env.post({ action: 'tts', idToken: A, text: 'chào', voice: 'vi-VN-Wavenet-A' }).code, 'off');
    assert.equal(env.post({ action: 'stock', idToken: A, query: 'cafe', kind: 'photo' }).code, 'off');
    assert.equal(env.post({ action: 'aiImage', idToken: A, prompt: 'cafe' }).code, 'off');
    assert.equal(env.spent(), 0);
  });
});

describe('khoa API khong lot ra ngoai', () => {
  test('loi API ngoai co chua khoa (than loi, loi mang, URL) -> khong lot vao phan hoi va nhat ky', () => {
    const env = ready();
    const raws = [];
    env.claude = () => ({ status: 401, body: { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key ' + SECRETS.ANTHROPIC_API_KEY } } });
    raws.push(env.postRaw(scriptReq()));
    env.claude = () => ({ throw: 'Request failed for https://api.anthropic.com key=' + SECRETS.ANTHROPIC_API_KEY + ' ' + SECRETS.GEMINI_API_KEY });
    raws.push(env.postRaw(scriptReq()));
    env.tts = () => ({ status: 403, body: { error: { code: 403, status: 'PERMISSION_DENIED', message: 'API key ' + SECRETS.GOOGLE_TTS_API_KEY + ' not valid' } } });
    raws.push(env.postRaw({ action: 'tts', idToken: A, text: 'Xin chào', voice: 'vi-VN-Neural2-A' }));
    env.tts = () => ({ throw: 'DNS ' + SECRETS.GOOGLE_TTS_API_KEY });
    raws.push(env.postRaw({ action: 'tts', idToken: A, text: 'Xin chào', voice: 'vi-VN-Neural2-A' }));
    env.pexels = () => ({ status: 401, body: 'Unauthorized ' + SECRETS.PEXELS_API_KEY });
    raws.push(env.postRaw({ action: 'stock', idToken: A, query: 'cafe', kind: 'photo' }));
    env.pexels = () => ({ throw: 'timeout Authorization: ' + SECRETS.PEXELS_API_KEY });
    raws.push(env.postRaw({ action: 'stock', idToken: A, query: 'tea', kind: 'photo' }));
    env.gemini = () => ({ status: 400, body: { error: { code: 400, status: 'INVALID_ARGUMENT', message: 'key ' + SECRETS.GEMINI_API_KEY } } });
    raws.push(env.postRaw({ action: 'aiImage', idToken: A, prompt: 'cafe' }));
    env.gemini = () => ({ throw: 'Request failed ' + SECRETS.GEMINI_API_KEY });
    raws.push(env.postRaw({ action: 'aiImage', idToken: A, prompt: 'cafe' }));
    for (const raw of raws) {
      const r = JSON.parse(raw);
      assert.equal(r.ok, false);
      assert.ok(['upstream', 'busy'].includes(r.code), raw);
    }
    assert.deepEqual(leaked(env, raws), []);
    assert.ok(env.logs.length > 0);
    assert.equal(env.fs.int(env.usage(), 'videos'), 0, 'loi thi hoan luot');
    assert.equal(env.fs.int(env.usage(), 'images'), 0);
  });
  test('loi ngoai y muon trong lop mong (doPost) cung khong lo khoa', () => {
    const env = ready();
    env.ctx.ScriptApp.getOAuthToken = () => {
      throw new Error('het quyen ' + SECRETS.ANTHROPIC_API_KEY);
    };
    const raw = env.postRaw(scriptReq());
    assert.equal(JSON.parse(raw).code, 'upstream');
    assert.deepEqual(leaked(env, [raw]), []);
  });
  test('doGet cong khai chi tra ok (khong liet ke dich vu)', () => {
    const env = makeEnv();
    const raw = env.ctx.doGet().s;
    assert.deepEqual(JSON.parse(raw), { ok: true });
    assert.deepEqual(leaked(env, [raw]), []);
  });
});

describe('giong doc (Google TTS)', () => {
  test('dung: khoa o header, MP3, toc do, tinh tien theo ky tu Neural2', () => {
    const env = ready();
    const text = 'Xin chào các bạn. Hôm nay mình chia sẻ mẹo pha cà phê.';
    const r = env.post({ action: 'tts', idToken: A, text, voice: 'vi-VN-Neural2-D', rate: 1.1 });
    assert.equal(r.ok, true);
    assert.equal(r.mime, 'audio/mpeg');
    assert.equal(Buffer.from(r.audio, 'base64').toString(), 'MP3:' + text.length + ';');
    const [c] = env.callsTo('https://texttospeech');
    assert.equal(c.opts.headers['X-Goog-Api-Key'], SECRETS.GOOGLE_TTS_API_KEY);
    assert.ok(!c.url.includes('key='));
    assert.deepEqual(c.payload, { input: { text }, voice: { languageCode: 'vi-VN', name: 'vi-VN-Neural2-D' }, audioConfig: { audioEncoding: 'MP3', speakingRate: 1.1 } });
    assert.equal(env.spent(), Math.ceil(((text.length * 16) / 1e6) * 26000));
    assert.equal(env.fs.int(env.usage(), 'ttsChars'), text.length);
    assert.equal(env.fs.int(env.usage(), 'videos'), 0, 'tts khong tinh luot video');
  });
  test('van ban dai qua 5.000 byte: chia cau, noi MP3 theo thu tu', () => {
    const env = ready();
    const text = 'Những điều bạn cần biết về việc pha cà phê ngon mỗi sáng thứ Hai. '.repeat(70).trim(); // ~4.700 ky tu, > 6.000 byte
    assert.ok(Buffer.byteLength(text) > 5000 && text.length <= 5000);
    const r = env.post({ action: 'tts', idToken: A, text, voice: 'vi-VN-Wavenet-A' });
    assert.equal(r.ok, true);
    const calls = env.callsTo('https://texttospeech');
    assert.ok(calls.length >= 2);
    for (const c of calls) assert.ok(Buffer.byteLength(c.payload.input.text) <= 4500);
    const expected = calls.map((c) => 'MP3:' + c.payload.input.text.length + ';').join('');
    assert.equal(Buffer.from(r.audio, 'base64').toString(), expected);
  });
  test('doan giua loi 500: upstream, tinh ky tu da doc + doan loi (da gui, Q4)', () => {
    const env = ready();
    const text = 'Những điều bạn cần biết về việc pha cà phê ngon mỗi sáng thứ Hai. '.repeat(70).trim();
    let n = 0;
    env.tts = (p) => (n++ === 0 ? { status: 200, body: { audioContent: Buffer.from('a').toString('base64') } } : { status: 500, body: { error: { status: 'INTERNAL' } } });
    assert.equal(env.post({ action: 'tts', idToken: A, text, voice: 'vi-VN-Wavenet-A' }).code, 'upstream');
    const sent = env.callsTo('https://texttospeech').reduce((n, c) => n + c.payload.input.text.length, 0);
    assert.equal(env.callsTo('https://texttospeech').length, 2);
    assert.equal(env.fs.int(env.usage(), 'ttsChars'), sent);
    assert.equal(env.spent(), Math.ceil(((sent * 4) / 1e6) * 26000));
  });
  test('tran ky tu TTS moi thang (aiQuota x 6.000): quota', () => {
    const env = ready();
    env.giveKey('AINO-AAAA-AAAA-2222', { uid: 'alice', aiQuota: 1 });
    env.setUsage('alice', { ttsChars: 5990 });
    assert.equal(env.post({ action: 'tts', idToken: A, text: 'Mười một ký', voice: 'vi-VN-Wavenet-A' }).code, 'quota');
    assert.equal(env.callsTo('https://texttospeech').length, 0);
  });
});

describe('kho Pexels', () => {
  const photos = { photos: [{ id: 5, width: 3000, height: 4500, url: 'https://www.pexels.com/photo/5/', photographer: 'An', photographer_url: 'https://www.pexels.com/@an', src: { original: 'https://images.pexels.com/photos/5/a.jpeg', medium: 'https://images.pexels.com/photos/5/a.jpeg?h=350' } }] };
  test('anh: goi /v1/search doc, khoa o Authorization, nho 6 gio, khong tru ngan sach', () => {
    const env = ready();
    env.pexels = () => ({ status: 200, body: photos });
    const r = env.post({ action: 'stock', idToken: A, query: 'Cà phê sáng', kind: 'photo', page: 2 });
    assert.equal(r.ok, true);
    assert.equal(r.items[0].id, '5');
    const [c] = env.callsTo('https://api.pexels.com');
    assert.equal(c.url, 'https://api.pexels.com/v1/search?query=C%C3%A0%20ph%C3%AA%20s%C3%A1ng&orientation=portrait&per_page=15&page=2');
    assert.equal(c.opts.headers.Authorization, SECRETS.PEXELS_API_KEY);
    env.post({ action: 'stock', idToken: A, query: 'cà phê sáng', kind: 'photo', page: 2 });
    assert.equal(env.callsTo('https://api.pexels.com').length, 1, 'lan 2 lay tu bo nho');
    assert.equal(env.fs.get(env.budget()), undefined);
  });
  test('video: goi /videos/search', () => {
    const env = ready();
    env.pexels = () => ({ status: 200, body: { videos: [] } });
    assert.deepEqual(env.post({ action: 'stock', idToken: A, query: 'coffee', kind: 'video' }), { ok: true, items: [] });
    assert.ok(env.callsTo('https://api.pexels.com')[0].url.startsWith('https://api.pexels.com/videos/search?query=coffee&orientation=portrait&per_page=15&page=1'));
  });
  test('Pexels 429: busy', () => {
    const env = ready();
    env.pexels = () => ({ status: 429, body: {} });
    assert.equal(env.post({ action: 'stock', idToken: A, query: 'coffee', kind: 'video' }).code, 'busy');
  });
});

describe('anh AI (Gemini API)', () => {
  test('dung: mo hinh mac dinh, 9:16, khoa o header, lay anh cuoi khong phai anh suy nghi, +1 anh', () => {
    const env = ready();
    const raw = env.postRaw({ action: 'aiImage', idToken: A, prompt: 'Pour-over coffee, warm light' });
    const r = JSON.parse(raw);
    assert.deepEqual(r, { ok: true, image: 'RklOQUxJTUFHRQ==', mime: 'image/png' });
    const [c] = env.callsTo('https://generativelanguage');
    assert.equal(c.url, 'https://generativelanguage.googleapis.com/v1/models/gemini-nano-banana-2.1:generateContent');
    assert.equal(c.opts.headers['x-goog-api-key'], SECRETS.GEMINI_API_KEY);
    assert.deepEqual(c.payload.generationConfig.imageConfig, { aspectRatio: '9:16', imageSize: '1K' });
    assert.equal(env.fs.int(env.usage(), 'images'), 1);
    assert.equal(env.spent(), Math.ceil(((40 * 1.5 + 1120 * 30) / 1e6) * 26000));
    assert.deepEqual(leaked(env, [raw]), []);
  });
  test('IMAGE_MODEL tu thuoc tinh; ten la (chen duong dan) bi bo qua', () => {
    const env = ready();
    env.giveKey('AINO-AAAA-AAAA-2222', { uid: 'alice', aiCostVnd: 300000 }); // tran giu cho cua pro ~102.000d > 40.000d mac dinh
    env.props.set('IMAGE_MODEL', 'gemini-3-pro-image');
    env.post({ action: 'aiImage', idToken: A, prompt: 'x' });
    env.props.set('IMAGE_MODEL', '../../v1/evil?x=');
    env.post({ action: 'aiImage', idToken: A, prompt: 'x' });
    const urls = env.callsTo('https://generativelanguage').map((c) => c.url);
    assert.ok(urls[0].includes('/gemini-3-pro-image:generateContent'));
    assert.ok(urls[1].includes('/gemini-nano-banana-2.1:generateContent'));
  });
  test('het han muc anh: quota', () => {
    const env = ready();
    env.setUsage('alice', { images: 60 });
    assert.equal(env.post({ action: 'aiImage', idToken: A, prompt: 'x' }).code, 'quota');
    assert.equal(env.callsTo('https://generativelanguage').length, 0);
  });
  test('bi bo loc an toan chan: bad (bao doi mo ta), hoan luot anh', () => {
    const env = ready();
    env.gemini = () => ({ status: 200, body: { promptFeedback: { blockReason: 'SAFETY' }, usageMetadata: { promptTokenCount: 10 } } });
    const r = env.post({ action: 'aiImage', idToken: A, prompt: 'x' });
    assert.equal(r.code, 'bad');
    assert.equal(env.fs.int(env.usage(), 'images'), 0);
  });
  test('het ngan sach: budget', () => {
    const env = ready();
    env.setSpent(499999);
    assert.equal(env.post({ action: 'aiImage', idToken: A, prompt: 'x' }).code, 'budget');
    assert.equal(env.callsTo('https://generativelanguage').length, 0);
  });
});

describe('gioi han toc do', () => {
  test('moi nguoi 20 yeu cau / phut; phut sau duoc lai', () => {
    const env = ready();
    for (let i = 0; i < 20; i++) assert.equal(env.post({ action: 'status', idToken: A }).ok, true);
    assert.equal(env.post({ action: 'status', idToken: A }).code, 'busy');
    assert.equal(env.post({ action: 'status', idToken: B }).ok, true, 'nguoi khac khong bi anh huong');
    env.now += 60000;
    assert.equal(env.post({ action: 'status', idToken: A }).ok, true);
  });
  test('token mang sub khong co key: khong goi Google (loc bang danh sach uid, R1)', () => {
    const env = ready();
    for (let i = 0; i < 120; i++) assert.equal(env.post({ action: 'status', idToken: jwt({ uid: 'u' + i }) }).code, 'nokey');
    assert.equal(env.callsTo('https://identitytoolkit').length, 0);
  });
  test('yeu cau sai dang bi tu choi truoc khi dem / goi mang', () => {
    const env = ready();
    for (let i = 0; i < 200; i++) assert.equal(env.post('{"action":"status"}').code, 'bad');
    assert.equal(env.calls.length, 0);
    assert.equal(env.post({ action: 'status', idToken: A }).ok, true);
  });
});
