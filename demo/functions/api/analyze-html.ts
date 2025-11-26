import OpenAI from 'openai';
import { extractSignalsFromHtml, applyMetadataHead, toAbs, pickBase } from './_shared';

export const onRequestPost: PagesFunction = async (ctx) => {
  const { request, env } = ctx;
  // Local per-IP quota (free daily usage)
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const limit = Number(env.DEMO_DAILY_LIMIT || 20);
  // @ts-ignore
  self.__COUNTERS__ = self.__COUNTERS__ || new Map();
  // @ts-ignore
  self.__DAY__ = self.__DAY__ || new Date().toISOString().slice(0, 10);
  // @ts-ignore
  if (self.__DAY__ !== new Date().toISOString().slice(0, 10)) { self.__COUNTERS__.clear(); self.__DAY__ = new Date().toISOString().slice(0, 10); }
  // @ts-ignore
  const usedIP = self.__COUNTERS__.get(ip) || 0;
  if (usedIP >= limit) return json({ error: '超出今日免费次数' }, 429);
  // Count this call
  // @ts-ignore
  self.__COUNTERS__.set(ip, usedIP + 1);
  let body: any = {};
  try { body = await request.json(); } catch { return json({ error: 'invalid json' }, 400); }
  const rawHtml = String(body.html || '');
  const refUrl = (body.url && String(body.url)) || '';
  if (!rawHtml || rawHtml.length > 2_000_000) return json({ error: 'html too large or empty' }, 400);

  // Global AI quota check (optional)
  let aiQuota: any = null;
  if (env.COUNTER_URL) {
    try {
      const s = await fetch(new URL('/usage/status', env.COUNTER_URL as string).toString());
      aiQuota = await s.json();
      if (!s.ok || (aiQuota.remaining ?? 0) <= 0) return json({ error: '超过每日AI配额', ai: aiQuota }, 429);
    } catch {}
  }

  const parsed = extractSignalsFromHtml(rawHtml);
  const origin = refUrl ? new URL(refUrl).origin : 'https://example.local';
  const base = pickBase(origin, parsed.baseTag);
  const firstImageAbs = toAbs(base, parsed.img);

  let meta: any = null; let aiUsed = false; let usedTokens = 0;
  try {
    const apiKey = env.OPENAI_API_KEY as string | undefined;
    if (!apiKey) throw new Error('no api key');
    const client = new OpenAI({ apiKey, baseURL: (env.OPENAI_BASE_URL as string) || undefined });
    const system = buildSystemPrompt(160);
    const user = buildUserPrompt({ base, url: refUrl || base, lang: 'zh-CN', type: 'Article', defaultImage: firstImageAbs, page: { title: parsed.title, desc: parsed.desc, firstImageAbs, bodySample: parsed.bodyText.slice(0, 1500) } });
    const resp = await client.chat.completions.create({ model: 'gpt-4.1-mini', temperature: 0.2, response_format: { type: 'json_object' }, messages: [ { role: 'system', content: system }, { role: 'user', content: user } ] });
    const text = resp.choices?.[0]?.message?.content || '{}';
    meta = JSON.parse(text);
    usedTokens = (resp as any).usage?.total_tokens || 0;
    aiUsed = true;
  } catch {
    meta = {
      title: parsed.title,
      description: parsed.desc,
      canonical: refUrl || base,
      og: { title: parsed.title, description: parsed.desc, type: 'article', url: refUrl || base, image: firstImageAbs },
      twitter: { card: firstImageAbs ? 'summary_large_image' : 'summary', title: parsed.title, description: parsed.desc, image: firstImageAbs },
      jsonld: { type: 'Article', headline: parsed.title, image: firstImageAbs, inLanguage: 'zh-CN' },
    };
  }

  if (aiUsed && env.COUNTER_URL && usedTokens > 0) {
    try {
      await fetch(new URL('/usage/add', env.COUNTER_URL as string).toString(), { method: 'POST', headers: { 'content-type': 'application/json', ...(env.COUNTER_TOKEN ? { authorization: `Bearer ${env.COUNTER_TOKEN}` } : {}) }, body: JSON.stringify({ tokens: usedTokens }) });
    } catch {}
  }

  const headBefore = rawHtml.match(/<head[^>]*>([\s\S]*?)<\/head>/i)?.[1] || '';
  const headAfter = applyMetadataHead(rawHtml, meta, { base, siteName: undefined, author: undefined, defaultImage: firstImageAbs, lang: 'zh-CN', type: 'Article', maxDesc: 160, force: false }, refUrl || base);
  const inserted = diffHead(headBefore, headAfter);
  return json({ analyzable: true, aiUsed, insertedTags: inserted, headBefore, headAfter, signals: { title: parsed.title, desc: parsed.desc, img: parsed.img }, ai: aiQuota });
};

function json(data: unknown, status = 200) { return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8' } }); }

function buildSystemPrompt(maxDesc: number) {
  return `You are an SEO metadata generator. Given page snippets and site prefs, output ONLY a JSON object respecting the schema.\n\nRules:\n- description must be readable, <= ${maxDesc} chars.\n- keywords only if meaningful (3-12).\n- canonical/og:url must be absolute.\n- If content seems private/draft, set robots to "noindex,nofollow".\n- Use Article or BlogPosting for JSON-LD.\n- Do NOT output null values. If a field is unknown, omit it entirely.\n- Output pure JSON only (no markdown fences, no extra text).\n- Do not include properties outside the schema.`;
}

function buildUserPrompt(payload: { base?: string; url: string; lang?: string; type?: string; defaultImage?: string; page: { title?: string; desc?: string; firstImageAbs?: string; bodySample: string; } }) {
  const { url, lang, type } = payload; const p = payload.page;
  return [
    `Base URL: ${payload.base || ''}`,
    `Page URL: ${url}`,
    `Language: ${lang || ''}`,
    `Preferred JSON-LD type: ${type || 'Article'}`,
    `Default Image: ${payload.defaultImage || ''}`,
    `\n# PAGE TITLE\n${p.title || ''}`,
    `\n# PAGE DESCRIPTION CANDIDATE\n${p.desc || ''}`,
    `\n# FIRST IMAGE (ABS)\n${p.firstImageAbs || ''}`,
    `\n# BODY SAMPLE (first ~1500 chars)\n${p.bodySample}`,
    `\n# JSON SCHEMA (informal)\n{\n  title, description, keywords[], canonical,\n  og:{title,description,type,url,image},\n  twitter:{card,title,description,image},\n  jsonld:{type,headline,image,datePublished,dateModified,inLanguage},\n  robots, lang\n}\n\nConstraints:\n- Do not output null; omit missing fields.\n- Return only a single JSON object.`,
  ].join('\n');
}

function diffHead(before: string, after: string) {
  const b = splitTags(before); const a = splitTags(after);
  const set = new Set(b); const out: string[] = [];
  for (const t of a) if (!set.has(t)) out.push(t);
  return out;
}

function splitTags(s: string) {
  const out: string[] = [];
  const re = /<([a-zA-Z0-9:-]+)([\s\S]*?)>(?:[\s\S]*?<\/\1>)?|<meta[\s\S]*?>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) out.push(m[0].trim());
  return out;
}
