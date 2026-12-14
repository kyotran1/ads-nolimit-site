/**
 * Bộ dựng video GIẢ (tạm thời) — đúng chữ ký hợp đồng của src/lib/studio/render.ts (kế hoạch 2026-12-14-xay-kenh-ai-web.md,
 * mục "Bộ dựng video"). Chỉ dùng trong lúc nhân viên B chưa xong bộ dựng thật: chạy vài giây, báo tiến độ, hủy được,
 * trả một Blob giả (KHÔNG phải video xem được). Giao diện dùng qua render-entry.ts; đổi sang bản thật = sửa 1 dòng ở đó.
 */
export interface RenderScene {
  media: { kind: 'image' | 'video'; src: Blob | string };
  text: string;
}
export interface RenderInput {
  scenes: RenderScene[];
  audio: Blob; // MP3 từ trạm
  width?: number;
  height?: number;
  fps?: number; // mặc định 1080, 1920, 30
  brand?: { name?: string; logo?: Blob | string };
  aiLabel?: string; // mặc định 'Nội dung tạo bằng AI'
  subtitle?: boolean; // mặc định true
  onProgress?: (p: number) => void; // 0..1
  signal?: AbortSignal;
}
export interface RenderOutput {
  blob: Blob;
  mime: 'video/mp4' | 'video/webm';
  durationSec: number;
}

/** Đánh dấu cho giao diện biết đang dùng bộ dựng giả (bản thật không có hằng này). */
export const isStub = true;

export function canRenderMp4(): boolean {
  return typeof window !== 'undefined' && 'VideoEncoder' in window && 'AudioEncoder' in window;
}

const abortError = () => new DOMException('Đã hủy dựng video', 'AbortError');

/** Thời gian chạy giả (ms); bài thử có thể đặt window.__xkaiStubMs để chạy nhanh/chậm hơn. */
const stubMs = (): number => {
  const v = typeof window !== 'undefined' ? (window as unknown as { __xkaiStubMs?: unknown }).__xkaiStubMs : undefined;
  return typeof v === 'number' && v >= 0 ? v : 3000;
};

export async function renderVideo(input: RenderInput): Promise<RenderOutput> {
  const { signal, onProgress } = input;
  if (signal?.aborted) throw abortError();
  if (!input.scenes.length) throw new Error('Không có cảnh nào để dựng');
  const total = stubMs();
  const steps = 20;
  for (let i = 1; i <= steps; i++) {
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(resolve, total / steps);
      signal?.addEventListener(
        'abort',
        () => {
          clearTimeout(t);
          reject(abortError());
        },
        { once: true },
      );
    });
    onProgress?.(i / steps);
  }
  const mime: RenderOutput['mime'] = canRenderMp4() ? 'video/mp4' : 'video/webm';
  const words = input.scenes.reduce((n, s) => n + s.text.split(/\s+/).filter(Boolean).length, 0);
  return { blob: new Blob([`video gia ${input.scenes.length} canh`], { type: mime }), mime, durationSec: Math.max(1, Math.round(words / 2.5)) };
}
