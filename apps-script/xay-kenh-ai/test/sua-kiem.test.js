// Bai thu cho cac muc sua sau kiem doc lap (N1, N2, Q1, Q2, Q4, Q5, nho). Moi muc: viet bai thu truoc, thay truot,
// sua ma, thay dat, bo sua thi truot lai. Chay: node --test apps-script/xay-kenh-ai/test/
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, jwt, claudeOk, goodScript, geminiOk, T0, MONTH } from './harness.js';

const A = jwt({ uid: 'alice' });
const B = jwt({ uid: 'bob' });
const ready = () => {
  const env = makeEnv();
  env.giveKey('AINO-AAAA-AAAA-2222', { uid: 'alice' });
  env.giveKey('AINO-BBBB-BBBB-3333', { uid: 'bob' });
  return env;
};
const textOnly = (out = 32000, extra = {}) => ({
  status: 200,
  body: { candidates: [{ content: { role: 'model', parts: [{ text: 'mot bai van rat dai' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 50, candidatesTokenCount: out }, ...extra },
});
const over = (env) => env.fs.int(env.budget(), 'overVnd') ?? 0;

describe('N1 — anh AI: chi xin anh, khong hoan luot khi da 200, giu cho theo tran that, khong vuot tran', () => {
  test('N1.1 chi xin responseModalities IMAGE', () => {
    const env = ready();
    env.post({ action: 'aiImage', idToken: A, prompt: 'a cat' });
    assert.deepEqual(env.callsTo('https://generativelanguage')[0].payload.generationConfig.responseModalities, ['IMAGE']);
  });
  test('N1.2 (K3) 200 tra chu dai: khong hoan luot anh, tinh fails, spentVnd kep o tran, phan vuot vao overVnd', () => {
    const env = ready();
    env.setSpent(470000);
    env.gemini = () => textOnly(32000);
    const r = env.post({ action: 'aiImage', idToken: A, prompt: 'Dung ve, viet bai van' });
    assert.equal(r.ok, false);
    assert.equal(env.fs.int(env.usage(), 'images'), 1, 'da 200 thi khong hoan luot anh');
    assert.equal(env.fs.int(env.usage(), 'fails'), 1);
    assert.ok(env.spent() <= 500000, 'spentVnd ' + env.spent());
    const real = Math.ceil(((50 * 1.5 + 32000 * 30) / 1e6) * 26000);
    assert.equal(env.spent() + over(env), 470000 + real);
    assert.equal(env.fs.int(env.usage(), 'costVnd'), real);
    // kich ban cua nguoi kiem (K3): con 5.000d thi khong duoc giu cho nua
    env.setSpent(495000);
    assert.equal(env.post({ action: 'aiImage', idToken: B, prompt: 'x' }).code, 'budget');
  });
  test('N1.2b dieu chinh vuot phan con lai cua tran: spentVnd kep o cap, phan vuot vao overVnd; hoan tru overVnd truoc', () => {
    const G = ready().ctx;
    const U = { videos: 0, images: 0, ttsChars: 0, costVnd: 0, fails: 0 };
    const n = JSON.parse(JSON.stringify(G.applyCounters(U, { spentVnd: 499000, overVnd: 0 }, { costVnd: 3000 }, 500000)));
    assert.deepEqual(n.budget, { spentVnd: 500000, overVnd: 2000 });
    assert.equal(n.usage.costVnd, 3000);
    const m = JSON.parse(JSON.stringify(G.applyCounters(U, { spentVnd: 500000, overVnd: 2000 }, { costVnd: -2500 }, 500000)));
    assert.deepEqual(m.budget, { spentVnd: 499500, overVnd: 0 });
  });
  test('N1.3 da cham tran (spent + over >= cap): moi viec ton tien bi chan', () => {
    const env = ready();
    env.fs.set(env.budget(), { month: { stringValue: MONTH }, spentVnd: { integerValue: '500000' }, overVnd: { integerValue: '120' }, capVnd: { integerValue: '500000' } });
    assert.equal(env.post({ action: 'tts', idToken: B, text: 'xin chao', voice: 'vi-VN-Wavenet-A' }).code, 'budget');
    env.props.set('BUDGET_VND', '500100'); // nang tran it hon phan vuot: van chan
    assert.equal(env.post({ action: 'tts', idToken: B, text: 'xin chao', voice: 'vi-VN-Wavenet-A' }).code, 'budget');
    env.props.set('BUDGET_VND', '600000');
    assert.equal(env.post({ action: 'tts', idToken: B, text: 'xin chao', voice: 'vi-VN-Wavenet-A' }).ok, true);
  });
  test('N1.4 giu cho theo tran that 32.768 token ra (~25.600d): con 20.000d thi bi budget', () => {
    const env = ready();
    env.setSpent(480000);
    assert.equal(env.post({ action: 'aiImage', idToken: A, prompt: 'a cat' }).code, 'budget');
    assert.equal(env.callsTo('https://generativelanguage').length, 0);
    const G = env.ctx;
    assert.ok(G.imageCeilingVnd('gemini-nano-banana-2.1', 'x') >= Math.ceil(((32768 * 30) / 1e6) * 26000));
  });
  test('N1.5 bi chan tu loi nhac (blockReason, it token): hoan luot anh, van tinh fails', () => {
    const env = ready();
    env.gemini = () => ({ status: 200, body: { promptFeedback: { blockReason: 'PROHIBITED_CONTENT' }, usageMetadata: { promptTokenCount: 12 } } });
    assert.equal(env.post({ action: 'aiImage', idToken: A, prompt: 'x' }).code, 'bad');
    assert.equal(env.fs.int(env.usage(), 'images'), 0);
    assert.equal(env.fs.int(env.usage(), 'fails'), 1);
  });
  test('N1.6 blockReason nhung nhieu token ra: KHONG hoan luot', () => {
    const env = ready();
    env.gemini = () => textOnly(5000, { promptFeedback: { blockReason: 'OTHER' } });
    env.post({ action: 'aiImage', idToken: A, prompt: 'x' });
    assert.equal(env.fs.int(env.usage(), 'images'), 1);
  });
  test('N1.7 chu ra tinh gia chu $7,50 khi tach duoc theo modality, khong thi gia anh', () => {
    const G = ready().ctx;
    const m = 'gemini-nano-banana-2.1';
    const meta = { promptTokenCount: 0, candidatesTokenCount: 1120 + 1000, thoughtsTokenCount: 500, candidatesTokensDetails: [{ modality: 'IMAGE', tokenCount: 1120 }, { modality: 'TEXT', tokenCount: 1000 }] };
    assert.equal(G.imageCostVnd(m, meta, true), Math.ceil(((1120 * 30 + 1500 * 7.5) / 1e6) * 26000));
    assert.equal(G.imageCostVnd(m, { candidatesTokenCount: 2120, thoughtsTokenCount: 500 }, true), Math.ceil(((2620 * 30) / 1e6) * 26000));
    assert.equal(G.imageCostVnd('gemini-3-pro-image', meta, true), Math.ceil(((2620 * 120) / 1e6) * 26000), 'mo hinh chua tra gia chu: tinh gia anh');
  });
});
