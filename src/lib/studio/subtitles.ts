/**
 * Chia thời gian cảnh + phụ đề cho bộ dựng video "Xây kênh AI" (src/lib/studio/render.ts).
 *
 * - Thời lượng mỗi cảnh chia theo độ dài chữ của cảnh, tổng = độ dài âm thanh.
 * - Phụ đề: mỗi cảnh cắt thành các cụm ~7 từ (không nối qua dấu chấm câu cuối câu),
 *   thời gian từng cụm chia theo số ký tự trong cảnh; mỗi cụm vẽ tối đa 2 dòng.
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

/** Tách câu/vế theo dấu câu, giữ dấu câu ở cuối vế. Trả về mảng vế, mỗi vế là mảng từ + cờ "hết câu". */
function clauses(text: string): { words: string[]; sentenceEnd: boolean }[] {
  const words = normalizeText(text).split(' ').filter(Boolean);
  const out: { words: string[]; sentenceEnd: boolean }[] = [];
  let cur: string[] = [];
  for (const w of words) {
    cur.push(w);
    // Dấu kết vế: , ; : – (cuối từ) ; dấu kết câu: . ! ? … (cuối từ, có thể kèm ngoặc/nháy đóng)
    const tail = w.replace(/["'”’)\]»]+$/u, '');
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

/**
 * Cắt chữ một cảnh thành các cụm phụ đề ~`maxWords` từ:
 * vế ngắn trong cùng một câu được gộp lại nếu tổng ≤ maxWords; vế dài được chia đều;
 * không gộp qua ranh giới câu.
 */
export function splitPhrases(text: string, maxWords = 7): string[] {
  const max = Math.max(1, Math.floor(maxWords));
  const out: string[] = [];
  let buf: string[] = [];
  const flush = () => {
    if (buf.length) out.push(buf.join(' '));
    buf = [];
  };
  for (const c of clauses(text)) {
    if (c.words.length > max) {
      flush();
      for (const part of splitEven(c.words, max)) out.push(part.join(' '));
    } else {
      if (buf.length + c.words.length > max) flush();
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
 * Trả `null` nếu không vừa `maxLines` (≤ 2) dòng ở độ rộng này.
 */
export function wrapBalanced(
  text: string,
  measure: (s: string) => number,
  maxWidth: number,
  maxLines = 2,
): string[] | null {
  const t = normalizeText(text);
  if (!t) return [];
  if (measure(t) <= maxWidth) return [t];
  if (maxLines < 2) return null;
  let words = t.split(' ');
  if (words.some((w) => measure(w) > maxWidth)) {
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
 * Chọn cỡ chữ lớn nhất trong [minSize, size] để cụm vừa ≤ 2 dòng; nếu nhỏ nhất vẫn không vừa,
 * ngắt tham theo độ rộng ở cỡ nhỏ nhất và giữ 2 dòng đầu (cụm ~7 từ gần như không bao giờ rơi vào đây).
 * `measureAt(size)` trả hàm đo chữ ở cỡ đó.
 */
export function fitLines(
  text: string,
  measureAt: (size: number) => (s: string) => number,
  maxWidth: number,
  size: number,
  minSize: number,
): { lines: string[]; size: number } {
  for (let s = size; s >= minSize; s -= 2) {
    const lines = wrapBalanced(text, measureAt(s), maxWidth, 2);
    if (lines) return { lines, size: s };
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
