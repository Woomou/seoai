import fs from 'node:fs';
import { load } from 'cheerio';
import { clamp } from './util.js';
export function readHtml(full) {
    const html = fs.readFileSync(full, 'utf8');
    const $ = load(html);
    if (!$('head').length)
        $('html').prepend('<head></head>');
    return { $, html };
}
export function extractSignals($) {
    const getTitle = () => $('head>title').first().text().trim() ||
        $('h1').first().text().trim() ||
        $('h2').first().text().trim();
    const pickFirstImg = () => $('article img, main img, img')
        .filter((_, el) => !!$(el).attr('src'))
        .first()
        .attr('src') || '';
    const bodyText = $('main, article, body').text().replace(/\s+/g, ' ').trim();
    const para = $('main p, article p, p')
        .filter((_, el) => $(el).text().trim().length > 40)
        .first()
        .text()
        .trim();
    const metaDesc = $('meta[name="description"]').attr('content')?.trim();
    const desc = clamp(metaDesc || para || bodyText.slice(0, 240), 160);
    return { title: getTitle(), bodyText, desc, img: pickFirstImg() };
}
export function upsert($, sel, tag, force) {
    const el = $(sel).first();
    if (el.length) {
        if (force)
            el.replaceWith(tag());
        return;
    }
    $('head').append(tag());
}
export function applyMetadata($, meta, opt, urlAbs) {
    if (!$('html').attr('lang') && opt.lang)
        $('html').attr('lang', opt.lang);
    if (meta.title) {
        if ($('head>title').length) {
            if (opt.force)
                $('head>title').first().text(meta.title);
        }
        else {
            $('head').prepend(`<title>${escapeHtml(meta.title)}</title>`);
        }
    }
    if (urlAbs)
        upsert($, 'link[rel="canonical"]', () => `<link rel="canonical" href="${escapeHtml(urlAbs)}">`, opt.force);
    if (meta.description)
        upsert($, 'meta[name="description"]', () => `<meta name="description" content="${escapeHtml(meta.description)}">`, opt.force);
    if (Array.isArray(meta.keywords) && meta.keywords.length) {
        const kw = meta.keywords.join(', ');
        upsert($, 'meta[name="keywords"]', () => `<meta name="keywords" content="${escapeHtml(kw)}">`, opt.force);
    }
    const og = meta.og || {};
    const tw = meta.twitter || {};
    const setProp = (p, v) => v &&
        upsert($, `meta[property="${p}"]`, () => `<meta property="${p}" content="${escapeHtml(v)}">`, opt.force);
    const setName = (n, v) => v &&
        upsert($, `meta[name="${n}"]`, () => `<meta name="${n}" content="${escapeHtml(v)}">`, opt.force);
    setProp('og:title', og.title || meta.title);
    setProp('og:description', og.description || meta.description);
    setProp('og:type', og.type || 'article');
    setProp('og:url', og.url || urlAbs);
    setProp('og:site_name', opt.siteName);
    setProp('og:image', og.image || meta.og?.image);
    setName('twitter:card', tw.card || (og.image ? 'summary_large_image' : 'summary'));
    setName('twitter:title', tw.title || meta.title);
    setName('twitter:description', tw.description || meta.description);
    setName('twitter:image', tw.image || meta.og?.image);
    if (meta.robots)
        setName('robots', meta.robots);
    // JSON-LD
    const jd = meta.jsonld || {};
    if (jd) {
        if (opt.force)
            $('script[type="application/ld+json"]').remove();
        const payload = JSON.stringify({
            '@context': 'https://schema.org',
            '@type': jd.type || opt.type || 'Article',
            headline: jd.headline || meta.title,
            description: meta.description,
            mainEntityOfPage: urlAbs,
            inLanguage: jd.inLanguage || opt.lang,
            author: opt.author
                ? { '@type': 'Person', name: opt.author }
                : undefined,
            publisher: opt.siteName
                ? { '@type': 'Organization', name: opt.siteName }
                : undefined,
            image: jd.image ? [jd.image] : undefined,
            datePublished: jd.datePublished,
            dateModified: jd.dateModified || jd.datePublished,
        }, (key, value) => (value === undefined ? undefined : value));
        $('head').append(`\n<script type="application/ld+json">${payload}</script>\n`);
    }
}
function escapeHtml(s) {
    return (s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
