@harryneo/seoai — AI-driven metadata injector for static sites

Usage
- Install: `npm i -D @harryneo/seoai` or `npm i -g @harryneo/seoai`
- Env: set `OPENAI_API_KEY` (and optional `OPENAI_BASE_URL`)

CLI
`seoai --in ./dist --base https://example.com --siteName "Example" --author "Ops" --defaultImage /og.jpg --lang zh-CN --force --backup --verbose`

API
`import { processDirectory } from '@harryneo/seoai';
await processDirectory({ inDir: './dist', base: 'https://example.com', siteName: 'Example', author: 'Ops', defaultImage: '/og.jpg', lang: 'zh-CN', type: 'Article', maxDesc: 160, force: true, backup: true, dryRun: false, verbose: true, concurrency: 4 });`

Notes
- Adds title/description/OG/Twitter/canonical/JSON-LD and html lang.
- Falls back to heuristics if AI fails. Use `--dryRun` to preview.
