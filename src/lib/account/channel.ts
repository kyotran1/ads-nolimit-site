/**
 * Phần mềm xây kênh (#xay-kenh / #channel-builder): mỗi key Xây kênh đang hoạt động một bảng —
 * thẻ trạng thái (bản phần mềm, chế độ, đăng thật, tên máy, báo về lần cuối + cảnh báo quá 30 phút),
 * danh sách kênh, lịch bài (giờ Việt Nam, tiêu đề, loại, số hình, trạng thái, đường dẫn bài đã đăng).
 *
 * Dữ liệu: channelBoards where uid == mình (store.ts). Chưa có bảng cho key → hướng dẫn kích hoạt 3 bước.
 * Luật cũ (chưa có channelBoards) từ chối đọc → cũng hướng dẫn kích hoạt, KHÔNG báo lỗi đỏ, trang không vỡ.
 * Mọi chữ từ bảng (do trạm ghi) đặt bằng textContent; đường dẫn chỉ nhận https:// (channel-board.ts).
 */
import { say } from '../auth/client';
import { byId, copyButton, h, icon } from '../ui/dom';
import type { IconName } from '../../components/icon-paths';
import { badge, isVisible, lang, loadError, register } from './ctx';
import { channelKeys, fmtVn, isDenied, isStale, lastSeen, modeLabel, pairBoards, statusLabel, statusTone } from './channel-board';
import type { ChannelBoard, ChannelPost } from './channel-board';
import { ensure, errors, isLoaded, on, reload, state } from './store';
import type { LicenseKey } from './store';
import { tx, txMaybe } from './text';

const list = byId('ch-boards');
const note = byId('ch-note');
const guideTpl = byId('ch-guide-tpl') as HTMLTemplateElement;

const mask = (key: string) => key.replace(/^(AINO)-(\w{4})-(\w{4})-(\w{4})$/, '$1-••••-••••-$4');
const copyLabels = () => ({ copy: tx('copy'), copied: tx('copied'), failed: tx('copyFailed') });

const fact = (label: string, value: Node | string, attrs: Record<string, string> = {}) =>
  h('div', attrs, h('dt', { text: label }), h('dd', {}, value));

/** Hướng dẫn kích hoạt (chữ cố định nằm trong Channel.astro), gắn nút chép đúng key. */
const guide = (k: LicenseKey): Node => {
  const frag = guideTpl.content.cloneNode(true) as DocumentFragment;
  frag.querySelector('[data-slot="copy"]')?.append(h('code', { class: 'key-value ch-key-copy', text: mask(k.key) }), copyButton(() => k.key, copyLabels(), 'key'));
  return frag;
};

const postRow = (p: ChannelPost, names: Map<string, string>) => {
  const meta = [txMaybe(`chKind.${p.kind}`, p.kind), p.images > 0 ? tx('chImages', { n: p.images }) : '', names.get(p.channel) ?? p.channel].filter(Boolean).join(' · ');
  return h(
    'li',
    { class: 'ch-post', 'data-status': p.status },
    h('time', { class: 'ch-post-time', datetime: p.scheduledAt ? p.scheduledAt.toISOString() : undefined, text: fmtVn(p.scheduledAt, lang) }),
    h(
      'div',
      { class: 'ch-post-main' },
      h('p', { class: 'ch-post-title', text: p.title || tx('chUntitled') }),
      meta ? h('p', { class: 'ch-post-meta', text: meta }) : null,
      p.note ? h('p', { class: 'ch-post-note', text: p.note }) : null,
      p.postedAt ? h('p', { class: 'ch-post-meta', text: tx('chPostedAt', { date: fmtVn(p.postedAt, lang) }) }) : null,
    ),
    h(
      'div',
      { class: 'ch-post-side' },
      h('span', { class: `badge badge--${statusTone(p.status)}`, text: statusLabel(p.status, lang) }),
      p.url ? h('a', { class: 'text-link ch-post-link', href: p.url, target: '_blank', rel: 'noopener noreferrer' }, tx('chOpenPost'), icon('external')) : null,
    ),
  );
};

const boardBody = (b: ChannelBoard): Node[] => {
  const now = Date.now();
  const seen = lastSeen(b, now);
  const stale = isStale(b, now);
  const names = new Map(b.channels.map((c) => [c.id, c.name || c.id]));
  return [
    stale ? h('p', { class: 'ch-warn', role: 'status' }, icon('clock'), h('span', { text: tx('chStale') })) : null,
    h(
      'dl',
      { class: 'key-facts ch-facts' },
      fact(tx('chVersion'), b.version || '—'),
      fact(tx('chMode'), b.mode ? modeLabel(b.mode, lang) : '—'),
      fact(tx('chLive'), b.live === null ? '—' : h('span', { class: b.live ? 'ch-live is-on' : 'ch-live', text: b.live ? tx('chLiveOn') : tx('chLiveOff') })),
      fact(tx('chMachine'), b.machineName || '—'),
      fact(tx('chLastSeen'), h('time', { datetime: seen ? seen.toISOString() : undefined, text: fmtVn(seen, lang) }), { class: stale ? 'is-stale' : '' }),
    ),
    h('h4', { class: 'ch-sub', text: tx('chChannels', { n: b.channels.length }) }),
    b.channels.length
      ? h(
          'ul',
          { class: 'ch-channels' },
          ...b.channels.map((c) =>
            h('li', {}, icon((c.platform === 'facebook' ? 'facebook' : 'grid') as IconName), h('span', { class: 'ch-channel-name', text: c.name || c.id }), c.platform ? h('span', { class: 'muted small', text: txMaybe(`chPlatform.${c.platform}`, c.platform) }) : null),
          ),
        )
      : h('p', { class: 'muted small', text: tx('chNoChannels') }),
    h('div', { class: 'ch-sub-row' }, h('h4', { class: 'ch-sub', text: b.hasPosts ? tx('chPosts', { n: b.posts.length }) : tx('chPostsTitle') }), h('p', { class: 'muted small', text: tx('chPostsHint') })),
    // Trạm bản mới: lần báo về đầu tiên có thể chưa có posts (phần mềm chỉ báo "còn chạy") — khác với hàng bài rỗng
    !b.hasPosts
      ? h('p', { class: 'muted small ch-no-schedule', text: tx('chNoSchedule') })
      : b.posts.length
        ? h('ul', { class: 'ch-posts' }, ...b.posts.map((p) => postRow(p, names)))
        : h('p', { class: 'muted small', text: tx('chNoPosts') }),
  ].filter(Boolean) as Node[];
};

const boardCard = (k: LicenseKey, b: ChannelBoard | null) =>
  h(
    'article',
    { class: 'ch-board key-card', 'data-key': k.id, 'data-board': b ? 'yes' : 'no' },
    h(
      'div',
      { class: 'key-top' },
      h('span', { class: 'icon-tile tone-violet', 'aria-hidden': 'true' }, icon('ads')),
      h('div', { class: 'key-id' }, h('h3', { class: 'ch-title', text: tx('chKeyLabel', { key: mask(k.key) }) }), k.plan ? h('p', { class: 'muted small', text: k.plan }) : null),
      badge('key', k.status),
    ),
    ...(b ? boardBody(b) : [guide(k)]),
  );

const render = () => {
  const keyErr = errors.get('keys');
  if (keyErr) {
    loadError(note, keyErr, () => void reload('keys', 'channelBoards'));
    list.replaceChildren();
    return;
  }
  if (!isLoaded('keys')) return;
  const boardErr = errors.get('channelBoards');
  if (!isLoaded('channelBoards') && !boardErr) {
    list.setAttribute('aria-busy', 'true');
    return;
  }
  list.setAttribute('aria-busy', 'false');
  // Bị từ chối (luật cũ) = chưa có dữ liệu: im lặng, hiện hướng dẫn. Lỗi khác (mạng…): một dòng nhắc nhẹ + Thử lại, vẫn không vỡ trang.
  if (boardErr && !isDenied(boardErr)) say(note, tx('chLoadFailed'), { kind: 'info', action: { label: tx('retry'), run: () => void reload('channelBoards') } });
  else note.replaceChildren();
  const boards = boardErr ? [] : state.channelBoards;
  list.replaceChildren(...pairBoards(channelKeys(state.keys), boards).map(({ key, board }) => boardCard(key, board)));
};

on(['keys', 'channelBoards'], () => {
  if (isVisible('channel')) render();
});

register('channel', {
  enter() {
    render();
    void ensure('keys', 'channelBoards');
  },
});
