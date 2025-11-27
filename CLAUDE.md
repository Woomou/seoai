# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Common Development Commands

### Build and Development
- `npm run build` - Compile TypeScript to JavaScript in `dist/` directory
- `npm run dev` - Run CLI in development mode using tsx
- `npm run prepare` - Build the package (runs automatically before publish)

### Testing and Linting
- No test framework is currently configured
- `npm run lint` is currently a placeholder command

## Project Architecture

This is `@harryneo/seoai` - an AI-driven metadata injector for static sites. The project processes HTML files and injects SEO metadata using AI generation with fallback to heuristics.

### Core Components

**Main Entry Points:**
- `src/index.ts` - Main `processDirectory()` function and public API
- `src/cli.ts` - CLI interface using yargs for command-line arguments

**Processing Pipeline:**
1. `src/html.ts` - HTML parsing with Cheerio, signal extraction, and metadata injection
2. `src/prompt.ts` - AI prompt engineering for OpenAI API calls
3. `src/openai.ts` - OpenAI API integration with JSON mode and schema validation
4. `src/schema.ts` - Zod schema definition for metadata validation

**Utilities:**
- `src/util.ts` - Helper functions for URL handling, text clamping, and draft detection

### Key Features

**AI-Powered Metadata Generation:**
- Extracts page signals (title, description, images, body text)
- Calls OpenAI API with structured prompts
- Validates output against Zod schema
- Falls back to heuristic extraction if AI fails

**Metadata Injection:**
- Title and meta description
- Open Graph tags (og:title, og:description, og:image, etc.)
- Twitter Card metadata
- Canonical URLs
- JSON-LD structured data (Article/BlogPosting)
- HTML lang attribute

**Safety Features:**
- `--dryRun` - Preview changes without writing files
- `--backup` - Create .bak backups before modification
- `--force` - Override existing metadata
- `--skipIfCanonical` - Skip files that already have canonical URLs

### Environment Setup

Required environment variables:
- `OPENAI_API_KEY` - OpenAI API key (required)
- `OPENAI_BASE_URL` - Custom OpenAI-compatible endpoint (optional)

### Usage Patterns

**CLI Usage:**
```bash
seoai --in ./dist --base https://example.com --siteName "Example" --author "Ops" --defaultImage /og.jpg --lang zh-CN --force --backup --verbose
```

**Programmatic API:**
```typescript
import { processDirectory } from '@harryneo/seoai';
await processDirectory({
  inDir: './dist',
  base: 'https://example.com',
  siteName: 'Example',
  author: 'Ops',
  defaultImage: '/og.jpg',
  lang: 'zh-CN',
  type: 'Article',
  maxDesc: 160,
  force: true,
  backup: true,
  dryRun: false,
  verbose: true,
  concurrency: 4
});
```

### File Structure

The project follows a standard TypeScript npm package structure:
- `src/` - TypeScript source code
- `dist/` - Compiled JavaScript output
- `package.json` - Package configuration with CLI binaries and exports
- `tsconfig.json` - TypeScript configuration targeting ES2022 with NodeNext modules

### Dependencies

**Runtime Dependencies:**
- `cheerio` - HTML parsing and manipulation
- `fast-glob` - File system globbing
- `openai` - OpenAI API client
- `p-limit` - Concurrency control
- `picocolors` - Terminal colors
- `yargs` - CLI argument parsing
- `zod` - Schema validation

**Development Dependencies:**
- `tsx` - TypeScript execution
- `typescript` - TypeScript compiler