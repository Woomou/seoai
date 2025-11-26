export const onRequestGet: PagesFunction = async (ctx) => {
  const { request, env } = ctx;
  const ip = (request.headers.get('cf-connecting-ip') || '') || 'unknown';
  // Local per-IP daily quota (ephemeral per isolate)
  const limit = Number(env.DEMO_DAILY_LIMIT || 20);
  // Keep in global map (ephemeral). Types: any to avoid TS friction.
  // @ts-ignore
  self.__COUNTERS__ = self.__COUNTERS__ || new Map();
  // @ts-ignore
  self.__DAY__ = self.__DAY__ || new Date().toISOString().slice(0, 10);
  // @ts-ignore
  if (self.__DAY__ !== new Date().toISOString().slice(0, 10)) { self.__COUNTERS__.clear(); self.__DAY__ = new Date().toISOString().slice(0, 10); }
  // @ts-ignore
  const used = self.__COUNTERS__.get(ip) || 0;

  // Global AI quota from counter worker
  let ai: any = null;
  if (env.COUNTER_URL) {
    try {
      const r = await fetch(new URL('/usage/status', env.COUNTER_URL as string).toString());
      ai = await r.json();
    } catch {}
  }

  return new Response(JSON.stringify({ limit, used, remaining: Math.max(0, limit - used), day: (self as any).__DAY__, ai }), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
};

