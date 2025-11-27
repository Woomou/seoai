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

export function detectLanguage(text: string): string {
  if (!text || text.length < 50) return 'en';
  
  // 简单的中文字符检测 - 检测常见中文字符
  const chineseRegex = /[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g;
  const chineseChars = text.match(chineseRegex);
  const chineseRatio = chineseChars ? chineseChars.length / text.length : 0;
  
  // 如果中文字符占比超过15%，认为是中文内容
  if (chineseRatio > 0.15) {
    return 'zh-CN';
  }
  
  return 'en';
}