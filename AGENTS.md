# Repository Guidelines

## Project Structure & Module Organization
- `src/` TypeScript sources: `cli.ts` (CLI), `index.ts` (runner), `html.ts` (DOM read/inject), `openai.ts` (API), `prompt.ts`, `schema.ts` (zod), `util.ts`.
- `dist/` compiled ESM output used by the published CLI (`seoai`).
- `playground/site/` sample HTML for local runs.
- Root: `package.json`, `tsconfig.json`, `README.md`, `INSTRUCT.md`.

## Build, Test, and Development Commands
- `npm run build` — compile TypeScript to `dist/` (also runs on `prepare`).
- `npm run dev -- --in playground/site --base https://example.com --backup --dryRun` — run CLI from TS via `tsx`.
- After build: `node dist/cli.js --in ./dist --base https://example.com` or installed `seoai`/`seo-ai` bins.
- Linting is not configured; use the TypeScript compiler for type checks.

## Coding Style & Naming Conventions
- Language: TypeScript (ESM, `strict` on). Indent 2 spaces.
- Files: lowercase, short, descriptive (e.g., `html.ts`, `openai.ts`).
- Exports: prefer named exports; default only for CLI.
- Names: `camelCase` for functions/vars, `PascalCase` for types.
- Follow existing patterns: pure helpers in `util.ts`, schema via `zod`, minimal side effects.

## Testing Guidelines
- No test runner is configured yet. For contributions, add unit tests where practical (e.g., `clamp`, `fileUrl`, HTML injection).
- Place tests under `tests/` with `*.test.ts` and document how to run them in your PR (e.g., via `vitest` or `jest`). Keep fixtures minimal; reuse `playground/site` when possible.

## Commit & Pull Request Guidelines
- Commits: imperative, concise; Conventional Commit prefixes encouraged: `feat:`, `fix:`, `chore:`, `docs:`, `refactor:`. Example: `feat(cli): add --dryRun`.
- PRs: include a clear description, usage examples/commands, and before/after snippets for HTML changes. Link related issues. Note any config/env requirements.

## Security & Configuration Tips
- Required env: `OPENAI_API_KEY`; optional: `OPENAI_BASE_URL`.
- Do not commit secrets. `.env` files are not ignored by default—use local env management.
- Use `--dryRun` to preview and `--backup` to write `*.bak` before modifying files.
