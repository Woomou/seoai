#!/usr/bin/env node
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from 'cheerio';
import pc from 'picocolors';
import fetch from 'node-fetch';

// Reuse library internals directly from src for live dev
import { extractSignals, applyMetadata } from '../src/html.js';
import { buildSystemPrompt, buildUserPrompt } from '../src/prompt.js';
import { aiGenerateWithUsage } from '../src/openai.js';
import { MetaSchema } from '../src/schema.js';
import { toAbs } from '../src/util.js';

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Simple in-memory IP quota (resets daily UTC)
const LIMIT = Number(process.env.DEMO_DAILY_LIMIT || 20);
const counters = new Map();
let currentDay = new Date().toISOString().slice(0, 10); // YYYY-MM-DD UTC

function rateLimit(ip: string) {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== currentDay) {
    counters.clear();
    currentDay = today;
  }
  const used = counters.get(ip) || 0;
  if (used >= LIMIT) return { allowed: false, remaining: 0 };
  counters.set(ip, used + 1);
  return { allowed: true, remaining: LIMIT - (used + 1) };
}

app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/status', (req, res) => {
  const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || 'unknown';
  const used = counters.get(ip) || 0;
  res.json({ limit: LIMIT, used, remaining: Math.max(0, LIMIT - used), day: currentDay });
});

app.get('/api/analyze', async (req, res) => {
  try {
    const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || 'unknown';
    const url = String(req.query.url || '').trim();
    if (!/^https?:\/\//i.test(url)) return res.status(400).json({ error: '请输入有效的 URL (http/https)' });

    const rl = rateLimit(ip);
    if (!rl.allowed) return res.status(429).json({ error: '超出今日免费次数', rate: { limit: LIMIT, remaining: 0, day: currentDay } });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    const resp = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
        'cache-control': 'no-cache',
      },
    });
    clearTimeout(timer);
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    if (!/html/.test(ct)) {
      // Try anyway
    }
    const html = await resp.text();

    // Load and compute signals
    const $ = load(html);
    const signals = extractSignals($);
    const baseTag = $('head base[href]').attr('href')?.trim();
    const base = baseTag ? new URL(baseTag, new URL(url).origin).origin : new URL(url).origin;
    const firstImageAbs = toAbs(base, signals.img);

    // Check AI global quota (optional)
    let aiQuota: any = null;
    if (COUNTER_URL) {
      try {
        const s = await fetch(new URL('/usage/status', COUNTER_URL).toString(), {
          headers: COUNTER_TOKEN ? { Authorization: `Bearer ${COUNTER_TOKEN}` } : undefined,
        });
        aiQuota = await s.json();
        if (!s.ok) throw new Error('quota fetch error');
        if ((aiQuota.remaining ?? 0) <= 0) {
          return res.status(429).json({ error: '超过每日AI配额', rate: { limit: LIMIT, remaining: rl.remaining, day: currentDay }, ai: aiQuota });
        }
      } catch (e) {
        // soft-fail if counter unavailable
      }
    }

    let meta: any;
    let aiUsed = false;
    let usedTokens = 0;
    try {
      const system = buildSystemPrompt(160);
      const user = buildUserPrompt({
        base,
        url,
        siteName: undefined,
        author: undefined,
        lang: 'zh-CN',
        type: 'Article',
        defaultImage: firstImageAbs,
        page: {
          title: signals.title,
          desc: signals.desc,
          firstImageAbs,
          bodySample: signals.bodyText.slice(0, 1500),
        },
      });
      const out = await aiGenerateWithUsage({ system, user }, { model: 'gpt-4.1-mini', temperature: 0.2 });
      meta = out.meta;
      usedTokens = out.usage?.total_tokens || 0;
      aiUsed = true;
    } catch (e: any) {
      // Fallback to heuristics using the same approach as library
      meta = {
        title: signals.title,
        description: signals.desc,
        canonical: url,
        og: {
          title: signals.title,
          description: signals.desc,
          type: 'article',
          url,
          image: firstImageAbs,
        },
        twitter: {
          card: firstImageAbs ? 'summary_large_image' : 'summary',
          title: signals.title,
          description: signals.desc,
          image: firstImageAbs,
        },
        jsonld: {
          type: 'Article',
          headline: signals.title,
          image: firstImageAbs,
          inLanguage: 'zh-CN',
        },
      };
      const check = MetaSchema.safeParse(meta);
      if (!check.success) throw new Error('fallback schema invalid');
    }

    // If AI quota is enabled, record actual usage tokens
    if (aiUsed && COUNTER_URL && usedTokens > 0) {
      try {
        const r = await fetch(new URL('/usage/add', COUNTER_URL).toString(), {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...(COUNTER_TOKEN ? { Authorization: `Bearer ${COUNTER_TOKEN}` } : {}),
          },
          body: JSON.stringify({ tokens: usedTokens }),
        });
        // If limit exceeded on commit, surface error but continue to show analysis
        if (!r.ok && r.status === 429) {
          aiQuota = await r.json().catch(() => null);
const COUNTER_URL = process.env.COUNTER_URL || '';
const COUNTER_TOKEN = process.env.COUNTER_TOKEN || '';

        }
      } catch {}
    }

    // Compute injected tags diff (head before/after)
    const headBefore = $('head').html() || '';
    applyMetadata($, meta, { base, siteName: undefined, author: undefined, defaultImage: firstImageAbs, lang: 'zh-CN', type: 'Article', maxDesc: 160, force: false }, url);
    const headAfter = $('head').html() || '';

    const $b = load(`<head>${headBefore}</head>`);
    const $a = load(`<head>${headAfter}</head>`);
    const beforeSet = new Set<string>();
    $b('head > *').each((_, el) => beforeSet.add($b(el).toString().trim()));
    const inserted: string[] = [];
    $a('head > *').each((_, el) => {
      const out = $a(el).toString().trim();
      if (!beforeSet.has(out)) inserted.push(out);
    });

    res.json({
      analyzable: true,
      aiUsed,
      signals: { title: signals.title, desc: signals.desc, img: signals.img },
      insertedTags: inserted,
      headBefore,
      headAfter,
      rate: { limit: LIMIT, remaining: rl.remaining, day: currentDay },
      ai: aiQuota,
    });
  } catch (e: any) {
    console.warn(pc.yellow('analyze error:'), e?.message || e);
    res.status(500).json({ error: '分析失败，请稍后重试' });
  }
});

const PORT = Number(process.env.PORT || 8787);
app.listen(PORT, () => {
  console.log(pc.green(`SEOAI demo running on http://localhost:${PORT}`));
});
