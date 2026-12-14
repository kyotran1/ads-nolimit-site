// Moi truong Apps Script gia cho tram Xay kenh AI: nap Code.gs bang vm voi UrlFetchApp / CacheService / LockService /
// PropertiesService / Utilities / ScriptApp / ContentService gia, cung cac dich vu ngoai gia (identitytoolkit,
// Firestore REST, Claude, Google TTS, Pexels, Gemini). Khong goi mang that.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';

export const SRC = readFileSync(new URL('../Code.gs', import.meta.url), 'utf8');
export const DB = 'projects/ads-nolimit-web/databases/(default)/documents';
export const T0 = Date.parse('2026-12-14T03:00:00Z'); // 10:00 gio Viet Nam
export const MONTH = '2026-12';
export const SECRETS = {
  ANTHROPIC_API_KEY: 'sk-ant-api03-BIMATCLAUDE0123456789abcdef',
  GOOGLE_TTS_API_KEY: 'AIzaSyTTS_BIMAT_0123456789abcdefghijk',
  PEXELS_API_KEY: 'PEXELS-BIMAT-0123456789abcdefghijklmnop',
  GEMINI_API_KEY: 'AIzaSyGEMINI_BIMAT_0123456789abcdefgh',
};

const signed = (buf) => Array.from(buf).map((b) => (b > 127 ? b - 256 : b));
const unsigned = (arr) => Buffer.from(arr.map((b) => b & 255));
const b64url = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

/** JWT gia (chu ky khong kiem — tram giao viec kiem chu ky cho accounts:lookup). */
export function jwt({ uid = 'alice', aud = 'ads-nolimit-web', exp = Math.floor(T0 / 1000) + 3600 } = {}) {
  return `${b64url({ alg: 'RS256', kid: 'x' })}.${b64url({ aud, exp, sub: uid, user_id: uid })}.${'s'.repeat(40)}`;
}

/* ---------------- Firestore gia (dang REST) ---------------- */
export class FsFake {
  constructor() {
    this.docs = new Map(); // duong dan tuong doi -> { fields, updateTime }
    this.ver = 1;
    this.calls = { batchGet: 0, runQuery: 0, commit: 0 };
    this.fail = null; // 'batchGet' | 'runQuery' | 'commit'
  }
  set(path, fields) {
    this.docs.set(path, { fields: structuredClone(fields), updateTime: this.stamp() });
  }
  stamp() {
    return `2026-12-14T00:00:00.${String(this.ver++).padStart(6, '0')}Z`;
  }
  get(path) {
    return this.docs.get(path);
  }
  /** Gia tri so nguyen cua mot truong (hoac undefined). */
  int(path, field) {
    const d = this.docs.get(path);
    const v = d && d.fields[field];
    return v ? Number(v.integerValue) : undefined;
  }
  handle(suffix, payload) {
    if (this.fail === suffix) return { status: 503, body: { error: { code: 503, status: 'UNAVAILABLE' } } };
    if (suffix === ':batchGet') {
      this.calls.batchGet++;
      return {
        status: 200,
        body: payload.documents.map((name) => {
          const p = name.slice(DB.length + 1);
          const d = this.docs.get(p);
          return d ? { found: { name, fields: structuredClone(d.fields), updateTime: d.updateTime } } : { missing: name };
        }),
      };
    }
    if (suffix === ':runQuery') {
      this.calls.runQuery++;
      const q = payload.structuredQuery;
      const coll = q.from[0].collectionId;
      const filters = q.where.compositeFilter ? q.where.compositeFilter.filters.map((f) => f.fieldFilter) : [q.where.fieldFilter];
      if (q.where.compositeFilter && q.where.compositeFilter.op !== 'AND') throw new Error('chi ho tro AND');
      const out = [];
      for (const [p, d] of this.docs) {
        if (!p.startsWith(coll + '/') || p.split('/').length !== 2) continue;
        const okAll = filters.every((ff) => {
          const v = d.fields[ff.field.fieldPath];
          return ff.op === 'EQUAL' && v && v.stringValue === ff.value.stringValue;
        });
        if (!okAll) continue;
        let fields = structuredClone(d.fields);
        if (q.select) fields = Object.fromEntries(q.select.fields.map((f) => [f.fieldPath, fields[f.fieldPath]]).filter(([, v]) => v));
        out.push({ document: { name: `${DB}/${p}`, fields, updateTime: d.updateTime }, readTime: 'x' });
        if (q.limit && out.length >= q.limit) break;
      }
      return { status: 200, body: out.length ? out : [{ readTime: 'x' }] };
    }
    if (suffix === ':commit') {
      this.calls.commit++;
      for (const w of payload.writes) {
        const p = w.update.name.slice(DB.length + 1);
        const cur = this.docs.get(p);
        const c = w.currentDocument;
        if (c && c.exists === false && cur) return { status: 400, body: { error: { status: 'FAILED_PRECONDITION' } } };
        if (c && c.updateTime && (!cur || cur.updateTime !== c.updateTime)) {
          return { status: 400, body: { error: { status: 'FAILED_PRECONDITION' } } };
        }
      }
      for (const w of payload.writes) {
        const p = w.update.name.slice(DB.length + 1);
        const fields = structuredClone(w.update.fields);
        for (const t of w.updateTransforms || []) {
          if (t.setToServerValue === 'REQUEST_TIME') fields[t.fieldPath] = { timestampValue: new Date(T0).toISOString() };
        }
        this.docs.set(p, { fields, updateTime: this.stamp() });
      }
      return { status: 200, body: { writeResults: [] } };
    }
    return { status: 404, body: {} };
  }
}

const S = (v) => ({ stringValue: v });
const I = (v) => ({ integerValue: String(v) });

/** Du lieu key nhu ops.issueKey ghi (dang REST). */
export function keyFields({ uid = 'alice', product = 'xay-kenh', status = 'active', aiQuota, aiImageQuota, aiCostVnd, expiresAt } = {}) {
  const f = {
    uid: S(uid),
    email: S(uid + '@example.com'),
    key: S('AINO-AAAA-BBBB-CCCC'),
    plan: S('Xây kênh'),
    maxMachines: I(1),
    machines: { arrayValue: {} },
    status: S(status),
    createdAt: { timestampValue: '2026-12-01T00:00:00Z' },
    updatedAt: { timestampValue: '2026-12-01T00:00:00Z' },
    issuedBy: S('owner'),
  };
  if (product !== null) f.product = S(product);
  if (aiQuota !== undefined) f.aiQuota = I(aiQuota);
  if (aiImageQuota !== undefined) f.aiImageQuota = I(aiImageQuota);
  if (aiCostVnd !== undefined) f.aiCostVnd = I(aiCostVnd);
  if (expiresAt !== undefined) f.expiresAt = { timestampValue: new Date(expiresAt).toISOString() };
  return f;
}

/* ---------------- Moi truong ---------------- */
/**
 * opts.props: thuoc tinh tap lenh (mac dinh: du 4 khoa). opts.users: { token -> {localId, disabled?} } (mac dinh
 * jwt('alice') -> alice, jwt('bob') -> bob). Dich vu ngoai: env.claude / env.tts / env.pexels / env.gemini =
 * (payload, opts, url) => { status, body } | { throw: 'loi' }.
 */
export function makeEnv(opts = {}) {
  const env = {
    now: T0,
    logs: [],
    calls: [],
    cache: new Map(),
    props: new Map(Object.entries(opts.props ?? SECRETS)),
    fs: new FsFake(),
    users: new Map(opts.users ?? [
      [jwt({ uid: 'alice' }), { localId: 'alice' }],
      [jwt({ uid: 'bob' }), { localId: 'bob' }],
    ]),
    lockHeld: false,
    lockBlocked: false, // gia lap ben ngoai dang giu khoa qua lau
    paidCallUnderLock: 0,
    claude: () => ({ status: 200, body: claudeOk(goodScript()) }),
    tts: (p) => ({ status: 200, body: { audioContent: Buffer.from('MP3:' + p.input.text.length + ';').toString('base64') } }),
    pexels: () => ({ status: 200, body: { photos: [], videos: [] } }),
    gemini: () => ({ status: 200, body: geminiOk() }),
  };
  const res = (r) => ({ getResponseCode: () => r.status, getContentText: () => (typeof r.body === 'string' ? r.body : JSON.stringify(r.body)) });
  const ctx = {
    console: { log: (s) => env.logs.push(String(s)) },
    Date: class extends Date {
      constructor(...a) {
        super(...(a.length ? a : [env.now]));
      }
      static now() {
        return env.now;
      }
    },
    UrlFetchApp: {
      fetch: (url, o = {}) => {
        const payload = o.payload ? JSON.parse(o.payload) : null;
        env.calls.push({ url, opts: o, payload });
        if (url.startsWith('https://firestore.googleapis.com/v1/' + DB)) {
          if (o.headers?.Authorization !== 'Bearer OAUTH-CHU') throw new Error('thieu OAuth');
          return res(env.fs.handle(url.slice(('https://firestore.googleapis.com/v1/' + DB).length), payload));
        }
        if (env.lockHeld) env.paidCallUnderLock++;
        let r;
        if (url.startsWith('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=')) {
          const u = env.users.get(payload.idToken);
          r = u ? { status: 200, body: { kind: 'x', users: [{ localId: u.localId, email: 'x@y.z', disabled: !!u.disabled }] } } : { status: 400, body: { error: { code: 400, message: 'INVALID_ID_TOKEN' } } };
        } else if (url === 'https://api.anthropic.com/v1/messages') r = env.claude(payload, o, url);
        else if (url === 'https://texttospeech.googleapis.com/v1/text:synthesize') r = env.tts(payload, o, url);
        else if (url.startsWith('https://api.pexels.com/')) r = env.pexels(payload, o, url);
        else if (url.startsWith('https://generativelanguage.googleapis.com/')) r = env.gemini(payload, o, url);
        else throw new Error('dia chi la ' + url);
        if (r.throw) throw new Error(r.throw);
        return res(r);
      },
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (env.cache.has(k) ? env.cache.get(k) : null),
        put: (k, v, sec) => {
          if (typeof sec !== 'number' || sec < 1 || sec > 21600) throw new Error('ttl sai ' + sec);
          if (k.length > 250) throw new Error('khoa cache qua dai');
          env.cache.set(k, String(v));
        },
      }),
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => {
          if (env.lockHeld || env.lockBlocked) return false;
          env.lockHeld = true;
          return true;
        },
        releaseLock: () => {
          env.lockHeld = false;
        },
      }),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (env.props.has(k) ? env.props.get(k) : null),
        setProperty: (k, v) => env.props.set(k, String(v)),
        deleteProperty: (k) => env.props.delete(k),
        getProperties: () => Object.fromEntries(env.props),
      }),
    },
    ScriptApp: { getOAuthToken: () => 'OAUTH-CHU' },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      computeDigest: (_a, s) => signed(createHash('sha256').update(s, 'utf8').digest()),
      base64Encode: (bytes) => unsigned(bytes).toString('base64'),
      base64Decode: (s) => signed(Buffer.from(s, 'base64')),
      base64DecodeWebSafe: (s) => signed(Buffer.from(s, 'base64url')),
      newBlob: (bytes) => ({ getDataAsString: () => unsigned(bytes).toString('utf8') }),
    },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ s, setMimeType() { return this; } }) },
  };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx, { filename: 'Code.gs' });
  env.ctx = ctx;
  /** Goi doPost, tra { out (doi tuong), raw (chuoi) }. */
  env.postRaw = (body) => ctx.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).s;
  env.post = (body) => JSON.parse(env.postRaw(body));
  env.callsTo = (prefix) => env.calls.filter((c) => c.url.startsWith(prefix));
  env.usage = (uid = 'alice') => `aiStudioUsage/${uid}_${MONTH}`;
  env.budget = () => `aiStudioBudget/${MONTH}`;
  env.giveKey = (kid, f) => env.fs.set('keys/' + kid, keyFields(f));
  env.setUsage = (uid, { videos = 0, images = 0, ttsChars = 0, costVnd = 0 } = {}) =>
    env.fs.set(env.usage(uid), { uid: S(uid), month: S(MONTH), videos: I(videos), images: I(images), ttsChars: I(ttsChars), costVnd: I(costVnd) });
  env.setSpent = (spentVnd, capVnd = 500000) => env.fs.set(env.budget(), { month: S(MONTH), spentVnd: I(spentVnd), capVnd: I(capVnd) });
  env.spent = () => env.fs.int(env.budget(), 'spentVnd') ?? 0;
  return env;
}

/* ---------------- Mau tra loi cua dich vu ngoai ---------------- */
export function goodScript(n = 7) {
  return {
    title: 'Ba mẹo pha cà phê ngon tại nhà',
    hook: 'Bạn pha cà phê mãi mà vẫn đắng?',
    scenes: Array.from({ length: n }, (_, i) => ({
      text: `Cảnh ${i + 1}: dùng nước khoảng chín mươi độ để cà phê dậy mùi.`,
      keywords: ['coffee brewing', 'kettle'],
      imagePrompt: 'Close-up of pour-over coffee in a cozy kitchen, warm morning light, vertical 9:16, no text',
    })),
    cta: 'Theo dõi kênh để xem thêm mẹo hay nhé!',
    caption: 'Mẹo pha cà phê ngon tại nhà, bạn thử chưa?',
    hashtags: ['#caphe', 'meohay', '#pha cafe'],
  };
}

export function claudeOk(obj, { input = 1200, output = 900, wrap = true } = {}) {
  const text = typeof obj === 'string' ? obj : (wrap ? '```json\n' : '') + JSON.stringify(obj) + (wrap ? '\n```' : '');
  return { id: 'msg', type: 'message', role: 'assistant', content: [{ type: 'text', text }], stop_reason: 'end_turn', usage: { input_tokens: input, output_tokens: output } };
}

export function geminiOk({ thought = true, prompt = 40, out = 1120 } = {}) {
  const parts = [];
  if (thought) parts.push({ thought: true, inlineData: { mimeType: 'image/png', data: 'VEhPVUdIVA==' } });
  parts.push({ text: 'Đây là ảnh.' });
  parts.push({ inlineData: { mimeType: 'image/png', data: 'RklOQUxJTUFHRQ==' } });
  return { candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: prompt, candidatesTokenCount: out } };
}

/** Moi thu da lo ra ngoai: phan hoi + nhat ky. */
export function leaked(env, raws) {
  const all = raws.join('\n') + '\n' + env.logs.join('\n');
  return Object.values(SECRETS).filter((k) => all.includes(k));
}
