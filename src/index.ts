import fs from 'node:fs';
import path from 'node:path';
import fg from 'fast-glob';
import pLimit from 'p-limit';
import pc from 'picocolors';
import { readHtml, extractSignals, applyMetadata } from './html.js';
import { buildSystemPrompt, buildUserPrompt } from './prompt.js';
import { aiGenerate } from './openai.js';
import { MetaSchema } from './schema.js';
import { clamp, fileUrl, toAbs, detectLanguage } from './util.js';

export type RunOptions = {
  inDir: string;
  base?: string;
  siteName?: string;
  author?: string;
  defaultImage?: string;
  lang?: string;
  type?: 'Article' | 'BlogPosting';
  maxDesc?: number;
  skipIfCanonical?: boolean;
  force?: boolean;
  backup?: boolean;
  dryRun?: boolean;
  verbose?: boolean;
  concurrency?: number;
  model?: string;
  temperature?: number;
};

export async function processDirectory(opts: RunOptions) {
  const cfg = {
    maxDesc: 160,
    force: false,
    backup: false,
    dryRun: false,
    verbose: false,
    concurrency: 4,
    ...opts,
  } as Required<Pick<RunOptions, 'maxDesc' | 'force' | 'backup' | 'dryRun' | 'verbose' | 'concurrency'>> &
    RunOptions;

  const root = path.resolve(process.cwd(), cfg.inDir);
  const files = await fg('**/*.html', { cwd: root, dot: false, onlyFiles: true });
  if (!files.length) {
    console.warn(pc.yellow('No HTML files found.'));
    return;
  }
  const limit = pLimit(cfg.concurrency!);

  const tasks = files.map((rel) =>
    limit(async () => {
      const full = path.join(root, rel);
      const { $, html } = readHtml(full);
      if (cfg.skipIfCanonical && $('link[rel="canonical"]').length) {
        if (cfg.verbose) console.log(pc.dim(`skip (canonical): ${rel}`));
        return;
      }

      const signals = extractSignals($, cfg.verbose);
      
      // 如果没有指定语言，自动检测
      let lang = cfg.lang;
      if (!lang || lang === 'en') {
        lang = detectLanguage(signals.bodyText || signals.desc || '');
        if (cfg.verbose && lang !== 'en') {
          console.log(pc.dim(`🌐 Auto-detected language: ${lang} for ${rel}`));
        }
      }
      const urlAbs = fileUrl(cfg.base, rel);
      const firstImageAbs = toAbs(cfg.base, signals.img || cfg.defaultImage);
      const bodySample = clamp(signals.bodyText, 1500);

      let aiOk = false;
      let out: any = {};
      try {
        const system = buildSystemPrompt(cfg.maxDesc!, cfg.lang);
        const user = buildUserPrompt({
          base: cfg.base,
          url: urlAbs,
          siteName: cfg.siteName,
          author: cfg.author,
          lang: lang,
          type: cfg.type,
          defaultImage: firstImageAbs,
          page: {
            title: signals.title,
            desc: signals.desc,
            firstImageAbs,
            bodySample,
          },
        });
        out = await aiGenerate({ system, user }, {
          model: cfg.model,
          temperature: cfg.temperature,
        });
        aiOk = true;
      } catch (e: any) {
        if (cfg.verbose)
          console.warn(pc.yellow(`AI fail, fallback: ${rel} => ${e.message}`));
        // fallback heuristics
        out = {
          title: signals.title,
          description: signals.desc,
          canonical: urlAbs,
          og: {
            title: signals.title,
            description: signals.desc,
            type: 'article',
            url: urlAbs,
            image: firstImageAbs,
          },
          twitter: {
            card: firstImageAbs ? 'summary_large_image' : 'summary',
            title: signals.title,
            description: signals.desc,
            image: firstImageAbs,
          },
          jsonld: {
            type: cfg.type || 'Article',
            headline: signals.title,
            image: firstImageAbs,
            inLanguage: cfg.lang,
          },
        };
        const check = MetaSchema.safeParse(out);
        if (!check.success) throw new Error('fallback schema invalid');
      }

      if (cfg.dryRun) {
        if (cfg.verbose) console.log(pc.cyan(`[dry] ${rel}`), JSON.stringify(out));
        return;
      }

      if (cfg.backup) fs.writeFileSync(full + '.bak', html, 'utf8');
      applyMetadata(
        $,
        out,
        {
          base: cfg.base,
          siteName: cfg.siteName,
          author: cfg.author,
          defaultImage: cfg.defaultImage,
          lang: lang,
          type: cfg.type,
          maxDesc: cfg.maxDesc!,
          force: !!cfg.force,
        },
        urlAbs
      );
      fs.writeFileSync(full, $.html(), 'utf8');

      if (cfg.verbose)
        console.log(pc.green(`${aiOk ? 'ok' : 'heuristics'}: ${rel}`));
    })
  );

  await Promise.all(tasks);
}
