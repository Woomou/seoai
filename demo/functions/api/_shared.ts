import { load } from 'cheerio';

export function extractSignalsFromHtml(html: string) {
  const $ = load(html);
  const og = (p: string) => $(`meta[property="og:${p}"]`).attr('content')?.trim();
  const tw = (p: string) => $(`meta[name="twitter:${p}"]`).attr('content')?.trim();

  const getTitle = () =>
    og('title') ||
    $('head>title').first().text().trim() ||
    $('h1').first().text().trim() ||
    $('h2').first().text().trim();

  const pickFirstImg = () =>
    og('image') ||
    tw('image') ||
    $('article img, main img, figure img, .content img, img')
      .filter((_: number, el: any) => !!$(el).attr('src'))
      .first()
      .attr('src') || '';

  const canonical = $('link[rel="canonical"]').attr('href')?.trim() || og('url') || '';

  // Prefer meaningful content containers
  const containers = ['main', 'article', '[role=main]', '.post', '.entry-content', '.content', '.markdown-body', 'body'];
  const bodyText = $(containers.join(', ')).text().replace(/\s+/g, ' ').trim();
  const para = $(containers.map(c => `${c} p`).join(', '))
    .filter((_: number, el: any) => $(el).text().trim().length > 40)
    .first()
    .text()
    .trim();

  const metaDesc = $('meta[name="description"]').attr('content')?.trim() || og('description') || tw('description');
  const desc = clamp(metaDesc || para || bodyText.slice(0, 240), 160);

  const baseTag = $('head base[href]').attr('href')?.trim();
  return { $, title: getTitle(), bodyText, desc, img: pickFirstImg(), canonical, baseTag };
}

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

export function pickBase(origin: string, baseTag?: string) {
  try {
    if (baseTag) {
      const u = new URL(baseTag, origin);
      return u.origin;
    }
  } catch {}
  return origin;
}

export function applyMetadataHead(html: string, meta: any, opt: { base?: string; siteName?: string; author?: string; defaultImage?: string; lang?: string; type?: 'Article' | 'BlogPosting'; maxDesc: number; force: boolean }, urlAbs: string) {
  const $ = load(html);
  if (!$('head').length) $('html').prepend('<head></head>');
  const upsert = (sel: string, tag: () => string) => {
    const el = $(sel).first();
    if (el.length) return; // no force replace for demo diff
    $('head').append(tag());
  };
  if (!$('html').attr('lang') && opt.lang) $('html').attr('lang', opt.lang);
  if (meta.title) {
    if ($('head>title').length === 0) $('head').prepend(`<title>${escapeHtml(meta.title)}</title>`);
  }
  if (urlAbs) upsert('link[rel="canonical"]', () => `<link rel="canonical" href="${escapeHtml(urlAbs)}">`);
  if (meta.description) upsert('meta[name="description"]', () => `<meta name="description" content="${escapeHtml(meta.description)}">`);
  const og = meta.og || {}; const tw = meta.twitter || {};
  const setProp = (p: string, v?: string) => v && upsert(`meta[property="${p}"]`, () => `<meta property="${p}" content="${escapeHtml(v)}">`);
  const setName = (n: string, v?: string) => v && upsert(`meta[name="${n}"]`, () => `<meta name="${n}" content="${escapeHtml(v)}">`);
  setProp('og:title', og.title || meta.title);
  setProp('og:description', og.description || meta.description);
  setProp('og:type', og.type || 'article');
  setProp('og:url', og.url || urlAbs);
  setProp('og:site_name', opt.siteName);
  setProp('og:image', og.image || meta.og?.image);
  setName('twitter:card', tw.card || (og.image ? 'summary_large_image' : 'summary'));
  setName('twitter:title', tw.title || meta.title);
  setName('twitter:description', tw.description || meta.description);
  setName('twitter:image', tw.image || meta.twitter?.image);
  // JSON-LD
  if (meta.jsonld) {
    const ld = { '@context': 'https://schema.org', '@type': meta.jsonld.type || 'Article', headline: meta.jsonld.headline || meta.title, image: meta.jsonld.image, datePublished: meta.jsonld.datePublished, dateModified: meta.jsonld.dateModified, inLanguage: meta.jsonld.inLanguage || opt.lang };
    setName('robots', meta.robots);
    upsert('script[type="application/ld+json"]', () => `<script type="application/ld+json">${escapeHtml(JSON.stringify(ld))}</script>`);
  }
  return $('head').html() || '';
}

function escapeHtml(s: string) {
  return String(s).replace(/[&<>\"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c]);
}
