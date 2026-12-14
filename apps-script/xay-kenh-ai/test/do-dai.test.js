// Bai thu DO DAI kich ban bam lua chon (bo sung 14/12 13:10: chon 30 giay ma giong doc ra 48,9 giay).
// Loi nhac noi ro so tu TOI DA; tram dem tong so tu doc (hook + cac canh + cta) sau khi model tra ve: vuot > 15 % thi
// goi model rut gon MOT lan (lan goi thu 2 cua LIMITS.scriptAttempts, nam trong tran giu cho san co); van dai thi cat
// bot canh cuoi. Chay: node --test apps-script/xay-kenh-ai/test/
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, jwt, claudeOk } from './harness.js';

const A = jwt({ uid: 'alice' });
const ready = () => {
  const env = makeEnv();
  env.giveKey('AINO-AAAA-AAAA-2222', { uid: 'alice' });
  return env;
};
const G = makeEnv().ctx;
const req = (extra = {}) => ({ action: 'script', idToken: A, topic: 'Mẹo giữ rau tươi', source: '', style: 'tips', lengthSec: 30, ...extra });
const words = (n, w = 'rau') => Array.from({ length: n }, () => w).join(' ') + '.';
/** Kich ban co hook 5 tu, cta 5 tu, `scenes` canh moi canh `per` tu. */
const mk = (scenes, per, w = 'rau') => ({
  title: 'Tiêu đề',
  hook: words(5, w),
  scenes: Array.from({ length: scenes }, (_, i) => ({ text: words(per, w), keywords: ['vegetables'], imagePrompt: 'vegetables ' + i })),
  cta: words(5, w),
  caption: 'Chú thích.',
  hashtags: ['#rau'],
});
const spoken = (s) => [s.hook, ...s.scenes.map((x) => x.text), s.cta].join(' ').split(/\s+/).filter(Boolean).length;
const cost1 = Math.ceil(((1200 * 0.1 + 900 * 0.5) / 1e6) * 26000);
const cost2 = Math.ceil(((2 * 1200 * 0.1 + 2 * 900 * 0.5) / 1e6) * 26000);

describe('so tu toi da theo do dai + ngon ngu', () => {
  test('scriptMaxWords: vi 90/180/270, en 72/144/216', () => {
    assert.deepEqual([30, 60, 90].map((l) => G.scriptMaxWords({ lengthSec: l, lang: 'vi' })), [90, 180, 270]);
    assert.deepEqual([30, 60, 90].map((l) => G.scriptMaxWords({ lengthSec: l })), [90, 180, 270]);
    assert.deepEqual([30, 60, 90].map((l) => G.scriptMaxWords({ lengthSec: l, lang: 'en' })), [72, 144, 216]);
  });
  test('loi nhac noi ro TOI DA bao nhieu tu (ca hai ngon ngu)', () => {
    assert.ok(G.scriptUserPrompt({ topic: 'A', source: '', style: 'tips', lengthSec: 30 }).includes('TỐI ĐA 90 từ'));
    assert.ok(G.scriptUserPrompt({ topic: 'A', source: '', style: 'tips', lengthSec: 90, lang: 'en' }).includes('TỐI ĐA 216 từ'));
  });
  test('spokenWords dem hook + canh + cta', () => {
    assert.equal(G.spokenWords(mk(4, 10)), 50);
  });
  test('trimScript: bo canh cuoi toi khi <= gioi han, toi thieu 3 canh; khong sua ban goc', () => {
    const s = mk(6, 20); // 130 tu
    const t = G.trimScript(s, 103);
    assert.equal(t.scenes.length, 4); // 10 + 80
    assert.ok(G.spokenWords(t) <= 103);
    assert.equal(s.scenes.length, 6);
    assert.equal(G.trimScript(mk(3, 60), 50).scenes.length, 3);
  });
});

describe('script qua doPost: kiem do dai', () => {
  test('trong muc (<= +15 %): 1 lan goi, khong rut gon', () => {
    const env = ready();
    env.claude = () => ({ status: 200, body: claudeOk(mk(4, 23)) }); // 102 tu <= floor(90 * 1,15) = 103
    const r = env.post(req());
    assert.equal(r.ok, true);
    assert.equal(env.callsTo('https://api.anthropic.com').length, 1);
    assert.equal(spoken(r.script), 102);
  });
  test('vuot > 15 %: goi rut gon 1 lan (noi so tu cu + TOI DA), dung ban ngan; tien = 2 lan goi that; +1 video', () => {
    const env = ready();
    const out = [mk(6, 25), mk(4, 18)]; // 160 tu -> 82 tu
    env.claude = () => ({ status: 200, body: claudeOk(out.shift()) });
    const r = env.post(req());
    assert.equal(r.ok, true);
    const cs = env.callsTo('https://api.anthropic.com');
    assert.equal(cs.length, 2);
    const u2 = cs[1].payload.messages[0].content;
    assert.ok(u2.startsWith(cs[0].payload.messages[0].content), 'giu nguyen loi nhac goc');
    assert.ok(u2.includes('160 từ') && u2.includes('TỐI ĐA 90 từ'), u2.slice(-300));
    assert.equal(cs[1].payload.system, cs[0].payload.system);
    assert.equal(spoken(r.script), 82);
    assert.equal(env.spent(), cost2);
    assert.equal(env.fs.int(env.usage(), 'videos'), 1);
    assert.equal(env.fs.int(env.usage(), 'costVnd'), cost2);
    assert.equal(env.paidCallUnderLock, 0, 'goi API trong khi giu khoa');
  });
  test('rut gon van dai: lay ban ngan hon roi cat canh cuoi cho vua', () => {
    const env = ready();
    const out = [mk(8, 25), mk(6, 20)]; // 210 -> 130 tu (van > 103)
    env.claude = () => ({ status: 200, body: claudeOk(out.shift()) });
    const r = env.post(req());
    assert.equal(r.ok, true);
    assert.equal(env.callsTo('https://api.anthropic.com').length, 2);
    assert.ok(spoken(r.script) <= 103, 'so tu ' + spoken(r.script));
    assert.equal(r.script.scenes.length, 4);
    assert.equal(env.spent(), cost2);
  });
  test('lan rut gon loi mang: dung ban dau da cat bot, giu chi phi tran cua lan loi — tong van <= tran giu cho', () => {
    const env = ready();
    let n = 0;
    env.claude = () => (n++ === 0 ? { status: 200, body: claudeOk(mk(6, 25)) } : { throw: 'mat mang' });
    const r = env.post(req());
    assert.equal(r.ok, true);
    assert.ok(spoken(r.script) <= 103);
    const ceil = G.scriptCeilingVnd(G.scriptSystemPrompt(), G.scriptUserPrompt({ topic: 'Mẹo giữ rau tươi', source: '', style: 'tips', lengthSec: 30 }));
    assert.ok(env.spent() <= ceil, `${env.spent()} <= ${ceil}`);
    assert.ok(env.spent() > cost1, 'lan loi mang giu chi phi tran');
  });
  test('sai khuon lan 1 thi lan 2 la thu lai thuong (khong co cau rut gon)', () => {
    const env = ready();
    const out = ['khong phai json', mk(4, 18)];
    env.claude = () => ({ status: 200, body: claudeOk(out.shift()) });
    assert.equal(env.post(req()).ok, true);
    const cs = env.callsTo('https://api.anthropic.com');
    assert.equal(cs.length, 2);
    assert.equal(cs[1].payload.messages[0].content, cs[0].payload.messages[0].content);
  });
  test('tieng Anh: gioi han 72 tu (30 giay), vuot thi rut gon', () => {
    const env = ready();
    const out = [mk(5, 20, 'greens'), mk(4, 15, 'greens')]; // 110 -> 70 tu
    env.claude = () => ({ status: 200, body: claudeOk(out.shift()) });
    const r = env.post(req({ lang: 'en' }));
    assert.equal(r.ok, true);
    const cs = env.callsTo('https://api.anthropic.com');
    assert.equal(cs.length, 2);
    assert.ok(cs[1].payload.messages[0].content.includes('TỐI ĐA 72 từ'));
    assert.equal(spoken(r.script), 70);
  });
  test('tran giu cho du cho lan goi rut gon (loi nhac dai nhat co the)', () => {
    const sys = G.scriptSystemPrompt('vi');
    const user = G.scriptUserPrompt({ topic: 'x'.repeat(300), source: 'ữ'.repeat(6000), style: 'news', lengthSec: 90 });
    const ceil = G.scriptCeilingVnd(sys, user);
    const longest = user + G.shortenNote(99999, 270);
    assert.ok(ceil >= G.usdToVnd(G.scriptAttemptCeilingUsd(sys, user) + G.scriptAttemptCeilingUsd(sys, longest)));
  });
});
