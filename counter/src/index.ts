export interface Env {
  TOKENS: KVNamespace;
  AUTH_TOKEN?: string;
}

const LIMIT = 1_000_000; // 1M tokens per day

function dayKey(d = new Date()): string {
  const day = new Date(d.toISOString().slice(0, 10)); // UTC date
  return 'usage:' + day.toISOString().slice(0, 10); // YYYY-MM-DD
}

async function getUsed(env: Env): Promise<number> {
  const v = await env.TOKENS.get(dayKey());
  return v ? Number(v) || 0 : 0;
}

function okJSON(data: unknown, init?: ResponseInit) {
  return new Response(JSON.stringify(data), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
    ...init,
  });
}

function unauthorized() {
  return okJSON({ error: 'unauthorized' }, { status: 401 });
}

function requireAuth(req: Request, env: Env): boolean {
  if (!env.AUTH_TOKEN) return true; // open if not set
  const auth = req.headers.get('authorization') || '';
  const token = auth.replace(/^Bearer\s+/i, '').trim();
  return !!token && token === env.AUTH_TOKEN;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);

    if (url.pathname === '/usage/status' && req.method === 'GET') {
      const used = await getUsed(env);
      return okJSON({ limit: LIMIT, used, remaining: Math.max(0, LIMIT - used), day: dayKey().slice(6) });
    }

    if (url.pathname === '/usage/add' && req.method === 'POST') {
      if (!requireAuth(req, env)) return unauthorized();
      let body: any = {};
      try { body = await req.json(); } catch {}
      const add = Number(body?.tokens || 0);
      if (!Number.isFinite(add) || add <= 0) return okJSON({ error: 'invalid tokens' }, { status: 400 });

      const key = dayKey();
      const used = await getUsed(env);
      if (used + add > LIMIT) {
        return okJSON({ error: 'quota exceeded', limit: LIMIT, used, remaining: Math.max(0, LIMIT - used), day: key.slice(6) }, { status: 429 });
      }
      const next = used + add;
      // Set with TTL to reset next day boundary (expires in ~36h to be safe)
      await env.TOKENS.put(key, String(next), { expirationTtl: 36 * 3600 });
      return okJSON({ ok: true, limit: LIMIT, used: next, remaining: Math.max(0, LIMIT - next), day: key.slice(6) });
    }

    return okJSON({ ok: true, paths: ['/usage/status (GET)', '/usage/add (POST)'] });
  },
};

