import fs from 'node:fs';
import { load, type CheerioAPI } from 'cheerio';
import { clamp } from './util.js';

export type InjectOptions = {
  base?: string;
  siteName?: string;
  author?: string;
  defaultImage?: string;
  lang?: string;
  type?: 'Article' | 'BlogPosting';
  maxDesc: number;
  force: boolean;
};

export function readHtml(full: string) {
  const html = fs.readFileSync(full, 'utf8');
  const $ = load(html);
  if (!$('head').length) $('html').prepend('<head></head>');
  return { $, html };
}

export function extractSignals($: CheerioAPI, verbose = false) {
  const getTitle = () =>
    $('head>title').first().text().trim() ||
    $('h1').first().text().trim() ||
    $('h2').first().text().trim();
  
  const pickFirstImg = () =>
    $('article img, main img, img')
      .filter((_: number, el: any) => !!$(el).attr('src'))
      .first()
      .attr('src') || '';
  
  // 改进的内容提取 - 排除导航、侧边栏、footer等
  const cleanSelectors = [
    'main', 
    'article', 
    '[role="main"]',
    '.content',
    '.main-content',
    '#content',
    '#main'
  ];
  
  const excludeSelectors = [
    'nav', 
    'header nav', 
    'footer', 
    'aside', 
    '.sidebar', 
    '.navigation',
    '.menu',
    '.ads',
    '.advertisement',
    'script',
    'style',
    'noscript'
  ];
  
  let cleanContent = '';
  for (const selector of cleanSelectors) {
    const $content = $(selector).first();
    if ($content.length) {
      // 克隆并移除排除的元素
      const $clone = $content.clone();
      $clone.find(excludeSelectors.join(',')).remove();
      cleanContent = $clone.text().replace(/\s+/g, ' ').trim();
      if (cleanContent.length > 100) break;
    }
  }
  
  // 如果没有找到主要内容区域，使用body但排除元素
  if (!cleanContent || cleanContent.length < 100) {
    const $body = $('body').clone();
    $body.find(excludeSelectors.join(',')).remove();
    cleanContent = $body.text().replace(/\s+/g, ' ').trim();
  }
  
  // 寻找有意义的段落 - 排除短段落和可能的导航文本
  const findMeaningfulParagraph = () => {
    const paragraphs = [
      ...$('main p, article p, [role="main"] p, .content p, #content p').toArray(),
      ...$('p').toArray()
    ];
    
    for (const el of paragraphs) {
      const text = $(el).text().trim();
      // 排除可能的导航或无用文本
      if (text.length > 50 && 
          !text.match(/^(菜单|导航|登录|注册|搜索|首页|联系我们|关于我们|skip to|cookie|privacy)/i) &&
          !text.includes('>>>') &&
          text.split(' ').length > 8) {
        return text;
      }
    }
    return '';
  };
  
  const para = findMeaningfulParagraph();
  const metaDesc = $('meta[name="description"]').attr('content')?.trim();
  
  // 优先使用meta description，其次是有意义段落，最后是内容摘要
  const desc = clamp(
    metaDesc || 
    para || 
    cleanContent.slice(0, 240), 
    160
  );
  
  const title = getTitle();
  const img = pickFirstImg();
  
  if (verbose) {
    console.log('📋 Extracted signals:', {
      title: title ? `"${title.substring(0, 50)}..."` : 'null',
      desc: desc ? `"${desc.substring(0, 50)}..."` : 'null', 
      img: img || 'null',
      contentLength: cleanContent.length,
      paraLength: para.length
    });
  }
  
  return { 
    title, 
    bodyText: cleanContent, 
    desc, 
    img,
    para // 保留原始段落用于调试
  };
}

export function upsert(
  $: CheerioAPI,
  sel: string,
  tag: () => string,
  force: boolean
) {
  const el = $(sel).first();
  if (el.length) {
    if (force) el.replaceWith(tag());
    return;
  }
  $('head').append(tag());
}

export function applyMetadata(
  $: CheerioAPI,
  meta: any,
  opt: InjectOptions,
  urlAbs: string
) {
  if (!$('html').attr('lang') && opt.lang) $('html').attr('lang', opt.lang);

  if (meta.title) {
    if ($('head>title').length) {
      if (opt.force) $('head>title').first().text(meta.title);
    } else {
      $('head').prepend(`<title>${escapeHtml(meta.title)}</title>`);
    }
  }

  if (urlAbs)
    upsert(
      $,
      'link[rel="canonical"]',
      () => `<link rel="canonical" href="${escapeHtml(urlAbs)}">`,
      opt.force
    );

  if (meta.description)
    upsert(
      $,
      'meta[name="description"]',
      () =>
        `<meta name="description" content="${escapeHtml(meta.description)}">`,
      opt.force
    );

  if (Array.isArray(meta.keywords) && meta.keywords.length) {
    const kw = meta.keywords.join(', ');
    upsert(
      $,
      'meta[name="keywords"]',
      () => `<meta name="keywords" content="${escapeHtml(kw)}">`,
      opt.force
    );
  }

  const og = meta.og || {};
  const tw = meta.twitter || {};
  const setProp = (p: string, v?: string) =>
    v &&
    upsert(
      $,
      `meta[property="${p}"]`,
      () => `<meta property="${p}" content="${escapeHtml(v)}">`,
      opt.force
    );
  const setName = (n: string, v?: string) =>
    v &&
    upsert(
      $,
      `meta[name="${n}"]`,
      () => `<meta name="${n}" content="${escapeHtml(v)}">`,
      opt.force
    );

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

  if (meta.robots) setName('robots', meta.robots);

  // JSON-LD
  const jd = meta.jsonld || {};
  if (jd) {
    if (opt.force) $('script[type="application/ld+json"]').remove();
    const payload = JSON.stringify(
      {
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
      },
      (key, value) => (value === undefined ? undefined : value)
    );
    $('head').append(`\n<script type="application/ld+json">${payload}</script>\n`);
  }
}

function escapeHtml(s: string) {
  return (s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
