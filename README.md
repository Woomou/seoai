@harryneo/seoai — AI-driven metadata injector for static sites (supports English & Chinese)

Usage
- Install: `npm i -D @harryneo/seoai` or `npm i -g @harryneo/seoai`
- Env: set `OPENAI_API_KEY` (and optional `OPENAI_BASE_URL`)

CLI
```bash
# English content (default)
seoai --in ./dist --base https://example.com --siteName "Example" --author "Ops" --defaultImage /og.jpg --lang en --force --backup --verbose

# Chinese content  
seoai --in ./dist --base https://example.com --siteName "示例网站" --author "作者" --defaultImage /og.jpg --lang zh-CN --force --backup --verbose

# Auto-detect language (default behavior)
seoai --in ./dist --base https://example.com --siteName "Example" --force --backup --verbose
```

API
```javascript
import { processDirectory } from '@harryneo/seoai';

// English content
await processDirectory({ 
  inDir: './dist', 
  base: 'https://example.com', 
  siteName: 'Example', 
  author: 'Ops', 
  defaultImage: '/og.jpg', 
  lang: 'en',  // English (default)
  type: 'Article', 
  maxDesc: 160, 
  force: true, 
  backup: true, 
  dryRun: false, 
  verbose: true, 
  concurrency: 4 
});

// Chinese content
await processDirectory({ 
  inDir: './dist', 
  base: 'https://example.com', 
  siteName: '示例网站', 
  author: '作者', 
  defaultImage: '/og.jpg', 
  lang: 'zh-CN',  // Chinese
  type: 'Article', 
  maxDesc: 160, 
  force: true, 
  backup: true, 
  dryRun: false, 
  verbose: true, 
  concurrency: 4 
});
```

Features
- 🌍 **Multi-language Support**: English (en) and Chinese (zh-CN) with auto-detection
- 🤖 **AI-Powered**: Uses OpenAI to generate optimized SEO metadata
- 🛡️ **Safety Features**: `--dryRun`, `--backup`, `--force` options
- 📊 **Rich Metadata**: Title, description, Open Graph, Twitter Cards, JSON-LD structured data
- 🔄 **Fallback**: Gracefully degrades to heuristics if AI fails
- 🚀 **Fast**: Concurrent processing with configurable limits

Language Support
- `en` - English (default)
- `zh-CN` - Simplified Chinese  
- Auto-detection - Automatically detects content language when not specified

Notes
- Adds title/description/OG/Twitter/canonical/JSON-LD and html lang.
- Falls back to heuristics if AI fails. Use `--dryRun` to preview.
- Use `--verbose` to see extracted content and auto-detected language.
