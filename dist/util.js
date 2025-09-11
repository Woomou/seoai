export function clamp(s, n) {
    if (!s)
        return '';
    return s.length <= n ? s : s.slice(0, n - 1).trimEnd() + '…';
}
export function toAbs(base, maybe) {
    if (!maybe)
        return '';
    if (/^https?:\/\//i.test(maybe))
        return maybe;
    if (!base)
        return maybe;
    return base.replace(/\/$/, '') + (maybe.startsWith('/') ? '' : '/') + maybe;
}
export function fileUrl(base, relPath) {
    if (!base)
        return '';
    let url = base.replace(/\/$/, '');
    url += '/' + relPath.replace(/\\/g, '/');
    url = url.replace(/index\.html$/i, '');
    return url.replace(/(?<!:)\/+/g, '/');
}
export function isProbablyDraft(text) {
    const k = ['draft', 'wip', '私人', '私密', '内测', '草稿'];
    return k.some(x => text.toLowerCase().includes(x));
}
