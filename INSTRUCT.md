seo-ai — AI 驱动的静态站点 Metadata 注入器（Node/npm 包）

TL;DR：给出 一套可发布到 npm 的包（含 CLI + 程序化 API + TS 源码 + Prompt 设计 + JSON Schema 校验 + 降级 heuristics）。配置 OPENAI_API_KEY（可选 OPENAI_BASE_URL）后，针对指定目录下的所有 HTML 页面，智能抽取上下文 → 让模型生成结构化元数据 → 校验 → 注入 <head>，并提供 --dryRun / --backup / --force 等安全开关。

⸻

0. Features（核心能力）
	•	🔍 AI 级理解：从正文结构（<article>/<main>、首段、标题、图片等）抽取上下文，调用大模型产出 JSON 结构化元数据。
	•	🧱 结构化输出 & 校验：Zod 校验 + JSON mode，减少“幻觉”与不合规字段。
	•	🧩 可定制 Prompt：内置系统提示词 & JSON Schema，可按需覆盖。
	•	🏷️ 注入内容：<title>、meta description、Open Graph、Twitter Card、canonical、JSON-LD (Article/BlogPosting)、<html lang>。
	•	🛡️ 稳态策略：--skipIfCanonical、--force、--backup、--dryRun、--maxDesc、--lang、--siteName、--author、--defaultImage。
	•	🚀 CI/CD 友好：一行命令即可在构建后的静态产物上执行（Cloudflare Pages / Vercel / K3s 镜像化）。
	•	🧯 降级 Heuristics：API 失败或余额不足时，回落到本地提取（与此前“非 AI”脚本的逻辑一致）。

⸻

1. 目录结构（可直接初始化仓库并 npm publish）

seo-ai/
├─ package.json
├─ tsconfig.json
├─ README.md
├─ src/
│  ├─ cli.ts
│  ├─ index.ts
│  ├─ openai.ts
│  ├─ prompt.ts
│  ├─ schema.ts
│  ├─ html.ts
│  └─ util.ts
└─ LICENSE


⸻

2. 安装与使用

2.1 安装

npm i -g seo-ai  # 若你先本地开发，完成后可 `npm publish`
# 或作为项目依赖：
npm i seo-ai --save-dev

2.2 环境变量
	•	OPENAI_API_KEY（必填）：你的 OpenAI API Key。
	•	OPENAI_BASE_URL（可选）：自定义 API 网关/代理（兼容 OpenAI 接口）。

2.3 CLI 用法

seo-ai \
  --in ./dist \
  --base https://2wood.cn \
  --siteName "Wood’s Space" \
  --author "Harry Neo" \
  --defaultImage /og-default.jpg \
  --lang zh-CN \
  --type Article \
  --maxDesc 160 \
  --force --backup --verbose

常用开关：
	•	--in <dir>：扫描目录（必填）。
	•	--base <url>：站点基地址，用于 canonical/og:url 绝对化。
	•	--siteName / --author / --defaultImage / --lang / --type：见名知意。
	•	--maxDesc：meta description 最大长度，默认 160。
	•	--skipIfCanonical：若页面已有 canonical，即跳过。
	•	--force：覆盖已有冲突标签。
	•	--backup：改写前写 .bak 备份。
	•	--dryRun：仅分析输出计划，不写盘。
	•	--verbose：打印详情。

2.4 Programmatic API

import { processDirectory } from 'seo-ai';

await processDirectory({
  inDir: './dist',
  base: 'https://2wood.cn',
  siteName: 'Wood’s Space',
  author: 'Harry Neo',
  defaultImage: '/og-default.jpg',
  lang: 'zh-CN',
  type: 'Article',
  maxDesc: 160,
  skipIfCanonical: false,
  force: true,
  backup: true,
  dryRun: false,
  verbose: true,
  concurrency: 4,
});


⸻

3. 工作流（Pipeline）
	1.	遍历 HTML：仅处理 *.html。
	2.	提取上下文：
	•	标题：<title> → <h1> → <h2>。
	•	摘要候选：<article>/<main> 首个≥40字段落 → 标题后的邻接文本 → 全文前 240 字。
	•	图片：<article/main/img> 首张 → --defaultImage。
	•	统计词频：英文分词 stopwords 过滤 + 中文双字词频。
	3.	构造 Prompt：把“页面摘要/关键词/路径/站点偏好”打包成 模型上下文 + JSON Schema。
	4.	调用模型：Chat Completions（JSON mode），temperature≈0.2。
	5.	Zod 校验：强制字段类型/长度/URL 规范；失败则回退 heuristics。
	6.	注入 <head>：title/description/og/twitter/canonical/json-ld/lang，遵循覆盖策略。
	7.	安全写入：--backup/--dryRun。

⸻

4. Prompt 设计（可覆盖）

System Prompt（摘要）：

你是 SEO 元数据生成器。根据给定页面内容片段与站点偏好，产出严格符合 JSON Schema 的对象；不要输出除 JSON 外的任何字符。遵循：
	•	description ≤ maxDesc 字符，全句可读；
	•	只在有充分语义时给出 keywords（3–12 个）；
	•	og:url/canonical 必须为绝对 URL；
	•	如检测到隐私/草稿页面，给出 robots: "noindex,nofollow"；
	•	JSON-LD 使用 Article 或 BlogPosting，字段尽量完备。

JSON Schema（摘要）：

{
  "type": "object",
  "properties": {
    "title": {"type":"string","minLength": 5,"maxLength": 120},
    "description": {"type":"string","minLength": 40,"maxLength": 200},
    "keywords": {"type":"array","items":{"type":"string"},"minItems":3,"maxItems":12},
    "canonical": {"type":"string","format":"uri"},
    "og": {"type":"object","properties":{
      "title":{"type":"string"},
      "description":{"type":"string"},
      "type":{"type":"string","enum":["article","website"]},
      "url":{"type":"string","format":"uri"},
      "image":{"type":"string","format":"uri"}
    },"additionalProperties":false},
    "twitter": {"type":"object","properties":{
      "card":{"type":"string","enum":["summary","summary_large_image"]},
      "title":{"type":"string"},
      "description":{"type":"string"},
      "image":{"type":"string","format":"uri"}
    },"additionalProperties":false},
    "jsonld": {"type":"object","properties":{
      "type":{"type":"string","enum":["Article","BlogPosting"]},
      "headline":{"type":"string"},
      "image":{"type":"string","format":"uri"},
      "datePublished":{"type":"string"},
      "dateModified":{"type":"string"},
      "inLanguage":{"type":"string"}
    },"required":["type","headline"],"additionalProperties":true},
    "robots": {"type":"string"},
    "lang": {"type":"string"}
  },
  "required": ["title","description","canonical","og","twitter","jsonld"],
  "additionalProperties": false
}

说明：实际代码里通过 Zod 表达，且对 required 做“条件必填”以避免过度失败。

⸻

5. 代码（全量，可复制即用）

5.1 package.json

{
  "name": "seo-ai",
  "version": "0.1.0",
  "description": "AI-driven metadata injector for static sites (HTML)",
  "type": "module",
  "bin": { "seo-ai": "./dist/cli.js" },
  "exports": "./dist/index.js",
  "files": ["dist"],
  "scripts": {
    "build": "tsc -p .",
    "dev": "tsx src/cli.ts",
    "lint": "echo 'lint placeholder'",
    "prepare": "npm run build"
  },
  "dependencies": {
    "cheerio": "^1.0.0",
    "fast-glob": "^3.3.2",
    "openai": "^4.0.0",
    "p-limit": "^5.0.0",
    "picocolors": "^1.0.0",
    "yargs": "^17.7.2",
    "zod": "^3.23.0"
  },
  "devDependencies": {
    "@types/cheerio": "^0.22.35",
    "@types/node": "^22.0.0",
    "@types/yargs": "^17.0.32",
    "ts-node": "^10.9.2",
    "tslib": "^2.6.2",
    "tsx": "^4.16.0",
    "typescript": "^5.4.0"
  },
  "license": "MIT"
}

5.2 tsconfig.json

{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "outDir": "dist",
    "resolveJsonModule": true,
    "types": ["node"]
  },
  "include": ["src"]
}

5.3 src/util.ts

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

5.4 src/html.ts

import fs from 'node:fs';
import path from 'node:path';
import cheerio from 'cheerio';
import { clamp } from './util.js';

export type InjectOptions = {
  base?: string; siteName?: string; author?: string; defaultImage?: string; lang?: string; type?: 'Article'|'BlogPosting'; maxDesc: number; force: boolean;
};

export function readHtml(full: string) {
  const html = fs.readFileSync(full, 'utf8');
  const $ = cheerio.load(html, { decodeEntities: false });
  if (!$('head').length) $('html').prepend('<head></head>');
  return { $, html };
}

export function extractSignals($: cheerio.CheerioAPI) {
  const getTitle = () => $('head>title').first().text().trim() || $('h1').first().text().trim() || $('h2').first().text().trim();
  const pickFirstImg = () => $('article img, main img, img').filter((_, el) => !!$(el).attr('src')).first().attr('src') || '';
  const bodyText = $('main, article, body').text().replace(/\s+/g, ' ').trim();
  const para = $('main p, article p, p').filter((_, el) => $(el).text().trim().length > 40).first().text().trim();
  const metaDesc = $('meta[name="description"]').attr('content')?.trim();
  const desc = clamp(metaDesc || para || bodyText.slice(0, 240), 160);
  return { title: getTitle(), bodyText, desc, img: pickFirstImg() };
}

export function upsert($: cheerio.CheerioAPI, sel: string, tag: () => string, force: boolean) {
  const el = $(sel).first();
  if (el.length) { if (force) el.replaceWith(tag()); return; }
  $('head').append(tag());
}

export function applyMetadata($: cheerio.CheerioAPI, meta: any, opt: InjectOptions, urlAbs: string) {
  if (!$('html').attr('lang') && opt.lang) $('html').attr('lang', opt.lang);

  if (meta.title) {
    if ($('head>title').length) {
      if (opt.force) $('head>title').first().text(meta.title);
    } else {
      $('head').prepend(`<title>${escapeHtml(meta.title)}</title>`);
    }
  }

  if (urlAbs) upsert($, 'link[rel="canonical"]', () => `<link rel="canonical" href="${escapeHtml(urlAbs)}">`, opt.force);

  if (meta.description) upsert($, 'meta[name="description"]', () => `<meta name="description" content="${escapeHtml(meta.description)}">`, opt.force);

  if (Array.isArray(meta.keywords) && meta.keywords.length) {
    const kw = meta.keywords.join(', ');
    upsert($, 'meta[name="keywords"]', () => `<meta name="keywords" content="${escapeHtml(kw)}">`, opt.force);
  }

  const og = meta.og || {}; const tw = meta.twitter || {};
  const setProp = (p: string, v?: string) => v && upsert($, `meta[property="${p}"]`, () => `<meta property="${p}" content="${escapeHtml(v)}">`, opt.force);
  const setName = (n: string, v?: string) => v && upsert($, `meta[name="${n}"]`, () => `<meta name="${n}" content="${escapeHtml(v)}">`, opt.force);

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
    const payload = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': jd.type || opt.type || 'Article',
      headline: jd.headline || meta.title,
      description: meta.description,
      mainEntityOfPage: urlAbs,
      inLanguage: jd.inLanguage || opt.lang,
      author: opt.author ? { '@type': 'Person', name: opt.author } : undefined,
      publisher: opt.siteName ? { '@type': 'Organization', name: opt.siteName } : undefined,
      image: jd.image ? [jd.image] : undefined,
      datePublished: jd.datePublished,
      dateModified: jd.dateModified || jd.datePublished
    }, (key, value) => value === undefined ? undefined : value);
    $('head').append(`\n<script type="application/ld+json">${payload}</script>\n`);
  }
}

function escapeHtml(s: string) {
  return (s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

5.5 src/schema.ts

import { z } from 'zod';

export const MetaSchema = z.object({
  title: z.string().min(5).max(160),
  description: z.string().min(40).max(220),
  keywords: z.array(z.string()).min(0).max(20).optional(),
  canonical: z.string().url(),
  og: z.object({
    title: z.string().optional(),
    description: z.string().optional(),
    type: z.enum(['article','website']).optional(),
    url: z.string().url().optional(),
    image: z.string().url().optional(),
  }).partial().optional(),
  twitter: z.object({
    card: z.enum(['summary','summary_large_image']).optional(),
    title: z.string().optional(),
    description: z.string().optional(),
    image: z.string().url().optional(),
  }).partial().optional(),
  jsonld: z.object({
    type: z.enum(['Article','BlogPosting']).optional(),
    headline: z.string().optional(),
    image: z.string().url().optional(),
    datePublished: z.string().optional(),
    dateModified: z.string().optional(),
    inLanguage: z.string().optional(),
  }).partial().optional(),
  robots: z.string().optional(),
  lang: z.string().optional(),
}).strict();

export type MetaOut = z.infer<typeof MetaSchema>;

5.6 src/prompt.ts

export function buildSystemPrompt(maxDesc: number) {
  return `You are an SEO metadata generator. Given page snippets and site prefs, output ONLY a JSON object respecting the schema. \n\nRules:\n- description must be readable, <= ${maxDesc} chars.\n- keywords only if meaningful (3-12).\n- canonical/og:url must be absolute.\n- If content seems private/draft, set robots to "noindex,nofollow".\n- Use Article or BlogPosting for JSON-LD.`;
}

export function buildUserPrompt(payload: {
  base?: string; url: string; siteName?: string; author?: string; lang?: string; type?: string; defaultImage?: string;
  page: { title?: string; desc?: string; firstImageAbs?: string; bodySample: string; }
}) {
  const { url, siteName, author, lang, type, defaultImage } = payload;
  const p = payload.page;
  return [
    `Base URL: ${payload.base || ''}`,
    `Page URL: ${url}`,
    `Site Name: ${siteName || ''}`,
    `Author: ${author || ''}`,
    `Language: ${lang || ''}`,
    `Preferred JSON-LD type: ${type || 'Article'}`,
    `Default Image: ${defaultImage || ''}`,
    `\n# PAGE TITLE\n${p.title || ''}`,
    `\n# PAGE DESCRIPTION CANDIDATE\n${p.desc || ''}`,
    `\n# FIRST IMAGE (ABS)\n${p.firstImageAbs || ''}`,
    `\n# BODY SAMPLE (first ~1500 chars)\n${p.bodySample}`,
    `\n# JSON SCHEMA (informal)\n{
  title, description, keywords[], canonical,
  og:{title,description,type,url,image},
  twitter:{card,title,description,image},
  jsonld:{type,headline,image,datePublished,dateModified,inLanguage},
  robots, lang
}`
  ].join('\n');
}

5.7 src/openai.ts

import OpenAI from 'openai';
import { MetaSchema } from './schema.js';

export type AiOptions = { apiKey?: string; baseURL?: string; model?: string; temperature?: number; };

export async function aiGenerate(metaInput: { system: string; user: string; }, opt: AiOptions) {
  const client = new OpenAI({ apiKey: opt.apiKey || process.env.OPENAI_API_KEY, baseURL: opt.baseURL || process.env.OPENAI_BASE_URL });
  const model = opt.model || 'gpt-4.1-mini';

  const resp = await client.chat.completions.create({
    model,
    temperature: opt.temperature ?? 0.2,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: metaInput.system },
      { role: 'user', content: metaInput.user }
    ]
  });

  const text = resp.choices?.[0]?.message?.content || '{}';
  let data: any;
  try { data = JSON.parse(text); } catch { data = {}; }
  const parsed = MetaSchema.safeParse(data);
  if (!parsed.success) throw new Error('AI output schema invalid: ' + parsed.error.message);
  return parsed.data;
}

5.8 src/index.ts

import fs from 'node:fs';
import path from 'node:path';
import fg from 'fast-glob';
import pLimit from 'p-limit';
import pc from 'picocolors';
import { readHtml, extractSignals, applyMetadata } from './html.js';
import { buildSystemPrompt, buildUserPrompt } from './prompt.js';
import { aiGenerate } from './openai.js';
import { MetaSchema } from './schema.js';
import { clamp, fileUrl, toAbs } from './util.js';

export type RunOptions = {
  inDir: string; base?: string; siteName?: string; author?: string; defaultImage?: string; lang?: string; type?: 'Article'|'BlogPosting';
  maxDesc?: number; skipIfCanonical?: boolean; force?: boolean; backup?: boolean; dryRun?: boolean; verbose?: boolean; concurrency?: number;
  model?: string; temperature?: number; // AI
};

export async function processDirectory(opts: RunOptions) {
  const cfg = { maxDesc: 160, force: false, backup: false, dryRun: false, verbose: false, concurrency: 4, ...opts };
  const root = path.resolve(process.cwd(), cfg.inDir);
  const files = await fg('**/*.html', { cwd: root, dot: false, onlyFiles: true });
  if (!files.length) { console.warn(pc.yellow('No HTML files found.')); return; }
  const limit = pLimit(cfg.concurrency);

  const tasks = files.map(rel => limit(async () => {
    const full = path.join(root, rel);
    const { $, html } = readHtml(full);
    if (cfg.skipIfCanonical && $('link[rel="canonical"]').length) {
      if (cfg.verbose) console.log(pc.dim(`skip (canonical): ${rel}`));
      return;
    }

    const signals = extractSignals($);
    const urlAbs = fileUrl(cfg.base, rel);
    const firstImageAbs = toAbs(cfg.base, signals.img || cfg.defaultImage);
    const bodySample = clamp(signals.bodyText, 1500);

    let aiOk = false; let out: any = {};
    try {
      const system = buildSystemPrompt(cfg.maxDesc!);
      const user = buildUserPrompt({ base: cfg.base, url: urlAbs, siteName: cfg.siteName, author: cfg.author, lang: cfg.lang, type: cfg.type, defaultImage: firstImageAbs, page: { title: signals.title, desc: signals.desc, firstImageAbs, bodySample } });
      out = await aiGenerate({ system, user }, { model: cfg.model, temperature: cfg.temperature });
      aiOk = true;
    } catch (e: any) {
      if (cfg.verbose) console.warn(pc.yellow(`AI fail, fallback: ${rel} => ${e.message}`));
      // fallback heuristics
      out = {
        title: signals.title,
        description: signals.desc,
        canonical: urlAbs,
        og: { title: signals.title, description: signals.desc, type: 'article', url: urlAbs, image: firstImageAbs },
        twitter: { card: firstImageAbs ? 'summary_large_image' : 'summary', title: signals.title, description: signals.desc, image: firstImageAbs },
        jsonld: { type: cfg.type || 'Article', headline: signals.title, image: firstImageAbs, inLanguage: cfg.lang },
      };
      const check = MetaSchema.safeParse(out); if (!check.success) throw new Error('fallback schema invalid');
    }

    if (cfg.dryRun) {
      if (cfg.verbose) console.log(pc.cyan(`[dry] ${rel}`), JSON.stringify(out));
      return;
    }

    if (cfg.backup) fs.writeFileSync(full + '.bak', html, 'utf8');
    applyMetadata($, out, { base: cfg.base, siteName: cfg.siteName, author: cfg.author, defaultImage: cfg.defaultImage, lang: cfg.lang, type: cfg.type, maxDesc: cfg.maxDesc!, force: !!cfg.force }, urlAbs);
    fs.writeFileSync(full, $.html(), 'utf8');

    if (cfg.verbose) console.log(pc.green(`${aiOk ? 'ok' : 'heuristics'}: ${rel}`));
  }));

  await Promise.all(tasks);
}

5.9 src/cli.ts

#!/usr/bin/env node
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { processDirectory } from './index.js';

const argv = await yargs(hideBin(process.argv))
  .option('in', { type: 'string', demandOption: true, describe: 'Input dir with HTML files' })
  .option('base', { type: 'string' })
  .option('siteName', { type: 'string' })
  .option('author', { type: 'string' })
  .option('defaultImage', { type: 'string' })
  .option('lang', { type: 'string', default: 'zh-CN' })
  .option('type', { type: 'string', default: 'Article' })
  .option('maxDesc', { type: 'number', default: 160 })
  .option('skipIfCanonical', { type: 'boolean', default: false })
  .option('force', { type: 'boolean', default: false })
  .option('backup', { type: 'boolean', default: false })
  .option('dryRun', { type: 'boolean', default: false })
  .option('verbose', { type: 'boolean', default: false })
  .option('concurrency', { type: 'number', default: 4 })
  .option('model', { type: 'string', default: 'gpt-4.1-mini' })
  .option('temperature', { type: 'number', default: 0.2 })
  .strict()
  .help()
  .parse();

await processDirectory({
  inDir: argv.in!, base: argv.base, siteName: argv.siteName, author: argv.author, defaultImage: argv.defaultImage,
  lang: argv.lang as any, type: argv.type as any, maxDesc: argv.maxDesc!, skipIfCanonical: argv.skipIfCanonical!, force: argv.force!, backup: argv.backup!, dryRun: argv.dryRun!, verbose: argv.verbose!, concurrency: argv.concurrency!, model: argv.model as string, temperature: argv.temperature!
});

5.10 LICENSE

MIT License


⸻

6. CI/CD 集成示例
	•	Cloudflare Pages/Vercel：构建完成后追加一步：

npm i -D seo-ai
OPENAI_API_KEY=sk-*** npx seo-ai --in ./.output/public --base https://example.com --siteName "Example" --author "Ops" --defaultImage /og.jpg --lang zh-CN --force --backup

	•	K3s 镜像内：将本包作为 devDep，Dockerfile 内在 RUN 时执行改写，再 COPY 到最终镜像。

⸻

7. 限制 & 风险（sober talk）
	•	模型成本/速率：建议 concurrency=4 起步，遇限流自动按队列推进（本包未内置重试退避，可按需加）。
	•	动态站点：CSR 页面对“正文抽取”不友好；建议 SSR/SSG 或构建时产出可解析 HTML。
	•	多语言/hreflang：需你提供 URL 映射，未来可加 --hreflangMap 支持。
	•	严格 Schema：真实网页多样性大，难免偶有校验失败 → 已接入 heuristics 兜底。

⸻

8. FAQ

Q：能否改用 Responses API + Structured Outputs？

可以，切换到 Responses API 时只需在 openai.ts 更换调用方式与 schema 传参；当前实现采用 Chat Completions + JSON mode，通用性更好。

Q：如何自定义 Prompt？

暴露 buildSystemPrompt/buildUserPrompt，你可在 fork 后按站点风格改写。

Q：如何仅生成不写盘？

用 --dryRun --verbose，会打印每个文件的 JSON 结果。

⸻

9. 参考实现要点（对标）
	•	OpenAI 官方 Node SDK（import OpenAI from ‘openai’，chat.completions.create + response_format: json_object）。
	•	JSON-LD 采用 Schema.org Article/BlogPosting 子集，兼容主流 SERP。

⸻

10. Changelog（v0.1.0）
	•	🎉 初始发布：CLI + API、Zod 校验、降级 heuristics、并发、备份 & 干跑。

⸻

11. 致谢
	•	灵感来自你之前的非 AI 注入脚本与实际生产痛点。