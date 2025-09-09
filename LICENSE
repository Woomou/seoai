import path from 'node:path';

export function clamp(s: string, n: number) {
  if (!s) return '';
  return s.length <= n ? s : s.slice(0, n - 1).trimEnd() + '…';
}

export function toAbs(base: string | undefined, maybe: string | undefined) {
  if (!maybe) return '';
  if (/^https?:\/\//i.test(maybe)) return maybe;
  if (!base) return maybe;
  return base.replace(/\/$/, '') + (maybe.startsWith('/') ? '' : '/') + maybe;
}

export function fileUrl(base: string | undefined, relPath: string) {
  if (!base) return '';
  let url = base.replace(/\/$/, '');
  url += '/' + relPath.replace(/\\/g, '/');
  url = url.replace(/index\.html$/i, '');
  return url.replace(/(?<!:)\/+/g, '/');
}

export function isProbablyDraft(text: string) {
  const k = ['draft', 'wip', '私人', '私密', '内测', '草稿'];
  return k.some(x => text.toLowerCase().includes(x));
}