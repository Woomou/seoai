export const onRequestGet: PagesFunction = async (ctx) => {
  const { request } = ctx;
  const u = new URL(request.url);
  const target = (u.searchParams.get('url') || '').trim();
  if (!/^https?:\/\//i.test(target)) return json({ error: '请输入有效的 URL (http/https)' }, 400);

  // Fetch with browser-like headers and 20s timeout
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  let res: Response;
  try {
    res = await fetch(target, {
      redirect: 'follow',
      signal: ctrl.signal,
      headers: {
        'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
        'cache-control': 'no-cache',
      },
    });
  } catch (e: any) {
    clearTimeout(t);
    return json({ error: `抓取失败：${e?.message || e}` }, 502);
  }
  clearTimeout(t);

  const ct = (res.headers.get('content-type') || '').toLowerCase();
  const origin = new URL(target).origin;
  const baseTag = `<base href="${escapeHtml(origin)}">`;
  const text = await res.text();
  const looksHtml = /<html[\s>]/i.test(text) || /text\/html|application\/xhtml\+xml/.test(ct);
  if (looksHtml) {
    const raw = text;
    const hasHead = /<head[\s>]/i.test(raw);
    const hasDoctype = /<!doctype/i.test(raw);
    let html = raw;
    if (!hasHead) html = raw.replace(/<html[^>]*>/i, (m) => `${m}<head>${baseTag}<meta charset="utf-8"></head>`);
    else if (!/<base\b/i.test(raw)) html = raw.replace(/<head[^>]*>/i, (m) => `${m}${baseTag}`);
    if (!hasDoctype) html = `<!doctype html>\n${html}`;
    return json({ url: target, contentType: ct, html });
  }

  // Non-HTML: wrap with simple HTML that references the original resource
  let body = '';
  if (/application\/pdf/.test(ct)) {
    body = `<embed src="${escapeHtml(target)}" type="application/pdf" style="width:100%;height:80vh"/>`;
  } else if (/image\//.test(ct)) {
    body = `<img src="${escapeHtml(target)}" alt="image" style="max-width:100%"/>`;
  } else if (/text\//.test(ct) || /json/.test(ct)) {
    body = `<pre>${escapeHtml(text)}</pre>`;
  } else {
    body = `<p>非 HTML 资源，原始链接：<a href="${escapeHtml(target)}">${escapeHtml(target)}</a></p>`;
  }
  const html = `<!doctype html><html lang="zh-CN"><head>${baseTag}<meta charset="utf-8"><title>Wrapped Resource</title></head><body>${body}</body></html>`;
  return json({ url: target, contentType: ct, html });
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
}

function escapeHtml(s: string) {
  return String(s).replace(/[&<>\"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c]);
}

