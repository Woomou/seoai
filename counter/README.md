# SEOAI Counter (Cloudflare Worker)

This Worker tracks daily OpenAI token usage and enforces a 1,000,000 tokens/day quota. It exposes:

- `GET /usage/status` → `{ limit, used, remaining, day }`
- `POST /usage/add` body `{ tokens: number }` → increments usage or returns 429 if exceeding limit.

Security
- Optional bearer token via `AUTH_TOKEN` (set in Wrangler). When set, `POST /usage/add` requires `Authorization: Bearer <token>`.

Storage
- Uses KV (`TOKENS`) with a single per-day key `usage:YYYY-MM-DD` and TTL (~36h) to auto-expire.

Setup
- Create KV and bind:
  - `npx wrangler kv namespace create seoai_tokens`
  - Put IDs into `counter/wrangler.toml` under `kv_namespaces`.
- Configure vars (optional): `AUTH_TOKEN`.
- Run locally: `cd counter && npx wrangler dev`
- Deploy: `npx wrangler deploy`

Integrations
- The Cloudflare Pages Functions demo will:
  - Check `/usage/status` to verify quota before AI calls (if `COUNTER_URL` set).
  - After AI calls, POST `/usage/add` with actual `total_tokens`.
