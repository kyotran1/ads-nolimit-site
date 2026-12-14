/**
 * Chia thời gian cảnh + phụ đề cho bộ dựng video "Xây kênh AI" (src/lib/studio/render.ts).
 *
 * - Thời lượng mỗi cảnh chia theo độ dài chữ của cảnh, tổng = độ dài âm thanh.
 * - Phụ đề: mỗi cảnh cắt thành các cụm ~7 từ và ≤ 44 ký tự (không nối qua dấu chấm câu cuối câu),
 *   thời gian từng cụm chia theo số ký tự trong cảnh; mỗi cụm vẽ tối đa 2 dòng.
 * - Tiếng Anh (15/12): viết tắt (Mr., Dr., U.S., e.g., a.m.…) không bị coi là hết câu; từ tiếng Anh dài hơn âm tiết
 *   tiếng Việt nên cụm còn bị giới hạn ký tự (MAX_PHRASE_CHARS) để 2 dòng ở cỡ chữ nhỏ nhất luôn đủ chỗ, không phải cắt "…".
 *
 * Tệp này không đụng DOM ngoài phần đo chữ (nhận hàm đo từ ngoài) nên chạy được cả trong Node để thử.
 */

export interface TimeSpan {
  start: number;
  end: number;
}

export interface Cue extends TimeSpan {
  text: string;
}

/** Gộp khoảng trắng, bỏ khoảng trắng đầu/cuối. */
export function normalizeText(text: string): string {
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Trọng số "độ dài đọc" của một đoạn chữ: số ký tự không tính khoảng trắng (ít nhất `min`). */
export function readingWeight(text: string, min = 1): number {
  const n = normalizeText(text).replace(/\s/g, '').length;
  return Math.max(min, n);
}

/**
 * Chia `total` giây cho các cảnh theo độ dài chữ. Cảnh không có chữ vẫn có phần tối thiểu
 * (tương đương 8 ký tự) để không bị 0 giây. Kết quả liền nhau, cảnh cuối kết thúc đúng `total`.
 */
export function sceneTimings(texts: string[], total: number): TimeSpan[] {
  if (!texts.length) return [];
  const weights = texts.map((t) => readingWeight(t, 8));
  const sum = weights.reduce((a, b) => a + b, 0);
  const out: TimeSpan[] = [];
  let acc = 0;
  for (let i = 0; i < weights.length; i++) {
    const start = (acc / sum) * total;
    acc += weights[i];
    const end = i === weights.length - 1 ? total : (acc / sum) * total;
    out.push({ start, end });
  }
  return out;
}

/**
 * Số ký tự tối đa của một cụm (tính cả khoảng trắng). Khung 1080 rộng 86 % ≈ 929 px; chữ 800 ≈ 0,6 cỡ chữ mỗi ký tự
 * → cỡ nhỏ nhất 44 px chứa ~35 ký tự/dòng, 2 dòng ≈ 70; cỡ 64 px chứa ~24/dòng. 44 ký tự: luôn vừa 2 dòng (kể cả khi
 * ngắt cân đối bị lệch), thường giữ được cỡ chữ lớn. Cụm tiếng Việt 7 từ hiếm khi tới 44 ký tự nên gần như không đổi.
 */
export const MAX_PHRASE_CHARS = 44;

/** Từ viết tắt kết thúc bằng dấu chấm nhưng không phải hết câu (so chữ thường, bỏ dấu chấm cuối). */
const ABBREV = new Set(['mr', 'mrs', 'ms', 'dr', 'prof', 'sr', 'jr', 'st', 'mt', 'vs', 'approx', 'dept', 'est', 'fig', 'inc', 'ltd', 'corp', 'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec']);
/** "U.S.", "e.g.", "i.e.", "a.m.", "A.I." — hai chữ cái trở lên, mỗi chữ kèm dấu chấm. */
const INITIALS = /^(?:\p{L}\.){2,}$/u;
// "co." (từ tiếng Việt) và "v.v." (vân vân) thường đứng cuối câu tiếng Việt → không coi là viết tắt (kiểm độc lập 14/12).
const isAbbrev = (tail: string) => (INITIALS.test(tail) && tail.toLowerCase() !== 'v.v.') || ABBREV.has(tail.replace(/^["'“‘(\[«]+/u, '').slice(0, -1).toLowerCase());

/** Tách câu/vế theo dấu câu, giữ dấu câu ở cuối vế. Trả về mảng vế, mỗi vế là mảng từ + cờ "hết câu". */
function clauses(text: string): { words: string[]; sentenceEnd: boolean }[] {
  const words = normalizeText(text).split(' ').filter(Boolean);
  const out: { words: string[]; sentenceEnd: boolean }[] = [];
  let cur: string[] = [];
  for (const w of words) {
    cur.push(w);
    // Dấu kết vế: , ; : – (cuối từ) ; dấu kết câu: . ! ? … (cuối từ, có thể kèm ngoặc/nháy đóng)
    const tail = w.replace(/["'”’)\]»]+$/u, '');
    if (tail === w && tail.endsWith('.') && isAbbrev(tail)) continue; // "Mr." "U.S." giữa câu
    if (/[.!?…]$/u.test(tail)) {
      out.push({ words: cur, sentenceEnd: true });
      cur = [];
    } else if (/[,;:]$/u.test(tail)) {
      out.push({ words: cur, sentenceEnd: false });
      cur = [];
    }
  }
  if (cur.length) out.push({ words: cur, sentenceEnd: true });
  return out;
}

/** Chia một dãy từ dài thành các phần đều nhau, mỗi phần ≤ maxWords. */
function splitEven(words: string[], maxWords: number): string[][] {
  const parts = Math.ceil(words.length / maxWords);
  const out: string[][] = [];
  let idx = 0;
  for (let p = 0; p < parts; p++) {
    const size = Math.ceil((words.length - idx) / (parts - p));
    out.push(words.slice(idx, idx + size));
    idx += size;
  }
  return out;
}

const charsOf = (ws: string[]) => ws.join(' ').length;
/** Phần hợp lệ: ≤ maxWords từ và ≤ maxChars ký tự (một từ đứng riêng luôn hợp lệ — fitLines tự cắt từ quá dài). */
const partOk = (ws: string[], maxWords: number, maxChars: number) => ws.length === 1 || (ws.length <= maxWords && charsOf(ws) <= maxChars);

/** Chia `parts` phần cân theo số ký tự (điểm cắt gần mốc đều nhất); null nếu có phần vượt giới hạn. */
function splitByChars(words: string[], parts: number, maxWords: number, maxChars: number): string[][] | null {
  const ends: number[] = []; // ends[i] = số ký tự tới hết từ i (kể cả khoảng trắng trước nó)
  let acc = -1;
  for (const w of words) ends.push((acc += w.length + 1));
  const total = ends[ends.length - 1];
  const out: string[][] = [];
  let from = 0;
  for (let p = 1; p < parts; p++) {
    const goal = (total * p) / parts;
    let best = from;
    for (let i = from; i <= words.length - 1 - (parts - p); i++) if (Math.abs(ends[i] - goal) < Math.abs(ends[best] - goal)) best = i;
    out.push(words.slice(from, best + 1));
    from = best + 1;
  }
  out.push(words.slice(from));
  return out.every((x) => x.length && partOk(x, maxWords, maxChars)) ? out : null;
}

/** Vế dài: chia đều theo số từ như trước; phần nào quá maxChars thì chia lại cân theo ký tự, ít phần nhất có thể. */
function splitClause(words: string[], maxWords: number, maxChars: number): string[][] {
  const even = splitEven(words, maxWords);
  if (even.every((x) => partOk(x, maxWords, maxChars))) return even;
  for (let parts = even.length + 1; parts < words.length; parts++) {
    const r = splitByChars(words, parts, maxWords, maxChars);
    if (r) return r;
  }
  return words.map((w) => [w]);
}

/**
 * Cắt chữ một cảnh thành các cụm phụ đề ~`maxWords` từ và ≤ `maxChars` ký tự:
 * vế ngắn trong cùng một câu được gộp lại nếu tổng vẫn trong giới hạn; vế dài được chia đều;
 * không gộp qua ranh giới câu.
 */
export function splitPhrases(text: string, maxWords = 7, maxChars = MAX_PHRASE_CHARS): string[] {
  const max = Math.max(1, Math.floor(maxWords));
  const maxC = Math.max(1, Math.floor(maxChars));
  const out: string[] = [];
  let buf: string[] = [];
  const flush = () => {
    if (buf.length) out.push(buf.join(' '));
    buf = [];
  };
  for (const c of clauses(text)) {
    if (!partOk(c.words, max, maxC)) {
      flush();
      for (const part of splitClause(c.words, max, maxC)) out.push(part.join(' '));
    } else {
      if (buf.length + c.words.length > max || (buf.length && charsOf([...buf, ...c.words]) > maxC)) flush();
      buf.push(...c.words);
    }
    if (c.sentenceEnd) flush();
  }
  flush();
  return out;
}

/** Cụm phụ đề của một cảnh, thời gian chia theo số ký tự trong khoảng [start, end). */
export function buildCues(text: string, start: number, end: number, maxWords = 7): Cue[] {
  const phrases = splitPhrases(text, maxWords);
  if (!phrases.length || !(end > start)) return [];
  const weights = phrases.map((p) => readingWeight(p, 2));
  const sum = weights.reduce((a, b) => a + b, 0);
  const span = end - start;
  const cues: Cue[] = [];
  let acc = 0;
  for (let i = 0; i < phrases.length; i++) {
    const s = start + (acc / sum) * span;
    acc += weights[i];
    const e = i === phrases.length - 1 ? end : start + (acc / sum) * span;
    cues.push({ start: s, end: e, text: phrases[i] });
  }
  return cues;
}

/** Tìm cụm đang hiện ở thời điểm t (tìm nhị phân, cues đã sắp theo thời gian). */
export function cueAt(cues: Cue[], t: number): Cue | null {
  let lo = 0;
  let hi = cues.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const c = cues[mid];
    if (t < c.start) hi = mid - 1;
    else if (t >= c.end) lo = mid + 1;
    else return c;
  }
  return null;
}

/** Cắt một từ quá dài (đường dẫn, mã…) thành các mẩu vừa `maxWidth`. */
function breakLongWord(word: string, measure: (s: string) => number, maxWidth: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const ch of Array.from(word)) {
    if (cur && measure(cur + ch) > maxWidth) {
      out.push(cur);
      cur = ch;
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * Xuống dòng cân đối: nếu vừa 1 dòng thì 1 dòng; nếu không, chọn chỗ ngắt 2 dòng có dòng dài nhất ngắn nhất.
 * Trả `null` nếu không vừa `maxLines` (≤ 2) dòng ở độ rộng này. `breakWords = false`: có từ dài hơn một dòng thì
 * trả `null` (để fitLines thử cỡ nhỏ hơn trước khi phải cắt đôi một từ, vd "internationalization-focused").
 */
export function wrapBalanced(
  text: string,
  measure: (s: string) => number,
  maxWidth: number,
  maxLines = 2,
  breakWords = true,
): string[] | null {
  const t = normalizeText(text);
  if (!t) return [];
  if (measure(t) <= maxWidth) return [t];
  if (maxLines < 2) return null;
  let words = t.split(' ');
  if (words.some((w) => measure(w) > maxWidth)) {
    if (!breakWords) return null;
    words = words.flatMap((w) => (measure(w) > maxWidth ? breakLongWord(w, measure, maxWidth) : [w]));
  }
  let best: string[] | null = null;
  let bestW = Infinity;
  for (let k = 1; k < words.length; k++) {
    const a = words.slice(0, k).join(' ');
    const b = words.slice(k).join(' ');
    const wa = measure(a);
    const wb = measure(b);
    if (wa <= maxWidth && wb <= maxWidth) {
      const w = Math.max(wa, wb);
      if (w < bestW) {
        bestW = w;
        best = [a, b];
      }
    }
  }
  return best;
}

/**
 * Chọn cỡ chữ lớn nhất trong [minSize, size] để cụm vừa ≤ 2 dòng mà không phải cắt đôi từ nào; không được thì
 * cho cắt từ quá dài (như trước); nếu nhỏ nhất vẫn không vừa, ngắt tham theo độ rộng ở cỡ nhỏ nhất và giữ 2 dòng đầu
 * (cụm ≤ MAX_PHRASE_CHARS ký tự không bao giờ rơi vào đây). `measureAt(size)` trả hàm đo chữ ở cỡ đó.
 */
export function fitLines(
  text: string,
  measureAt: (size: number) => (s: string) => number,
  maxWidth: number,
  size: number,
  minSize: number,
): { lines: string[]; size: number } {
  for (const breakWords of [false, true]) {
    for (let s = size; s >= minSize; s -= 2) {
      const lines = wrapBalanced(text, measureAt(s), maxWidth, 2, breakWords);
      if (lines) return { lines, size: s };
    }
  }
  const m = measureAt(minSize);
  const words = normalizeText(text).split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words.flatMap((w) => (m(w) > maxWidth ? breakLongWord(w, m, maxWidth) : [w]))) {
    const next = cur ? cur + ' ' + w : w;
    if (cur && m(next) > maxWidth) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  if (lines.length > 2) lines[1] = lines.slice(1).join(' ').slice(0, Math.max(1, lines[1].length - 1)) + '…';
  return { lines: lines.slice(0, 2), size: minSize };
}
