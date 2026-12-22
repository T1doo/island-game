import { personaOf } from '../../src/game/npc/cast';
import { systemPrompt } from '../../src/game/npc/chat/prompt';
import { LIMITS, type ChatRequest, type ChatTurn } from '../../src/game/npc/chat/types';
import { buildRequest, readAnswer, type WireConfig, type WireFormat } from '../../src/game/npc/chat/wire';

/**
 * The only place that knows the model provider's key. The game posts who is being talked to and what was said; this
 * writes the instructions itself, asks the model, and passes the words on. A plain `fetch` handler: runs on Cloudflare
 * Workers as it is, and on Node or a server of one's own through node.ts. Settings are described in README.md.
 */
export interface Env {
  NPC_FORMAT?: string; NPC_API_KEY?: string; NPC_MODEL?: string; NPC_BASE_URL?: string;
  NPC_API_VERSION?: string; NPC_MAX_TOKENS?: string; NPC_EXTRA?: string;
  NPC_ORIGINS?: string; NPC_DAILY_LIMIT?: string; NPC_VISITOR_LIMIT?: string;
  /** optional Cloudflare KV namespace: keeps the daily count when the worker is restarted */
  NPC_COUNTS?: { get(key: string): Promise<string | null>; put(key: string, value: string, o?: { expirationTtl?: number }): Promise<void> };
}

const day = () => new Date().toISOString().slice(0, 10);
const counts = new Map<string, number>();

/** Counts one more answer today; false when that would be more than allowed. */
async function allow(env: Env, visitor: string): Promise<boolean> {
  const today = day(), total = `${today}`, own = `${today}|${visitor}`;
  for (const k of counts.keys()) if (!k.startsWith(today)) counts.delete(k);
  const number = (v: string | undefined, or: number) => { const n = Number(v); return v !== undefined && v.trim() !== '' && Number.isFinite(n) ? n : or; };
  const max = number(env.NPC_DAILY_LIMIT, 300), each = number(env.NPC_VISITOR_LIMIT, 60);
  let n = counts.get(total) ?? 0;
  if (env.NPC_COUNTS) n = Math.max(n, Number(await env.NPC_COUNTS.get(total)) || 0);
  const mine = counts.get(own) ?? 0;
  if (n >= max || mine >= each) return false;
  counts.set(total, n + 1); counts.set(own, mine + 1);
  if (env.NPC_COUNTS) await env.NPC_COUNTS.put(total, String(n + 1), { expirationTtl: 172800 });
  return true;
}

/** Only what the game itself would send. */
function check(raw: unknown): ChatRequest | null {
  const r = raw as Partial<ChatRequest> | null;
  if (!r || typeof r !== 'object' || typeof r.npc !== 'string' || !personaOf(r.npc) || !Array.isArray(r.turns) || !r.turns.length) return null;
  const turns: ChatTurn[] = [];
  for (const t of r.turns.slice(-LIMITS.turns) as Partial<ChatTurn>[]) {
    if (!t || (t.from !== 'player' && t.from !== 'npc') || typeof t.text !== 'string' || !t.text.trim()) return null;
    turns.push({ from: t.from, text: t.text.trim().slice(0, t.from === 'player' ? LIMITS.playerChars : LIMITS.npcChars) });
  }
  if (turns[turns.length - 1].from !== 'player') return null;
  const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
  return { npc: r.npc, turns, hour: num(r.hour, 0, 24), x: num(r.x, -2000, 2000), z: num(r.z, -2000, 2000), met: num(r.met, 0, 1e6) };
}

export function config(env: Env): WireConfig | null {
  const format = (env.NPC_FORMAT?.trim().toLowerCase() || 'anthropic') as WireFormat;
  if ((format !== 'anthropic' && format !== 'openai') || !env.NPC_API_KEY?.trim() || !env.NPC_MODEL?.trim()) return null;
  let extra: Record<string, unknown> | undefined;
  if (env.NPC_EXTRA?.trim()) { try { extra = JSON.parse(env.NPC_EXTRA); } catch { console.error('NPC_EXTRA is not valid JSON; ignored'); } }
  return { format, key: env.NPC_API_KEY.trim(), model: env.NPC_MODEL.trim(), baseUrl: env.NPC_BASE_URL, version: env.NPC_API_VERSION?.trim(), maxTokens: Number(env.NPC_MAX_TOKENS) || undefined, extra };
}

export async function handle(req: Request, env: Env): Promise<Response> {
  const origins = (env.NPC_ORIGINS ?? 'https://t1doo.github.io,https://localhost').split(',').map((s) => s.trim()).filter(Boolean), origin = req.headers.get('origin') ?? '';
  const known = origins.includes('*') || origins.includes(origin);
  const cors: Record<string, string> = known ? { 'access-control-allow-origin': origins.includes('*') ? '*' : origin, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', vary: 'origin' } : { vary: 'origin' };
  const no = (status: number, error: string) => new Response(JSON.stringify({ error }), { status, headers: { ...cors, 'content-type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response(null, { status: known ? 204 : 403, headers: cors });
  const c = config(env);
  if (req.method === 'GET') return new Response(JSON.stringify({ ok: !!c, format: c?.format ?? null }), { headers: { ...cors, 'content-type': 'application/json' } });
  if (req.method !== 'POST') return no(405, 'method');
  if (!known) return no(403, 'origin');
  if (!c) return no(503, 'not configured');
  const text = await req.text();
  if (text.length > 20000) return no(413, 'too long');
  let ask: ChatRequest | null = null;
  try { ask = check(JSON.parse(text)); } catch { /* not JSON */ }
  if (!ask) return no(400, 'bad request');
  if (!await allow(env, req.headers.get('cf-connecting-ip') ?? 'all')) return no(429, 'limit');

  const w = buildRequest(c, systemPrompt(ask), ask.turns), stop = new AbortController();
  req.signal?.addEventListener('abort', () => stop.abort());
  let answer: Response;
  try { answer = await fetch(w.url, { method: 'POST', headers: w.headers, body: JSON.stringify(w.body), signal: stop.signal }); } catch { return no(502, 'provider unreachable'); }
  if (!answer.ok || !answer.body) {
    // the reason goes to the log of whoever runs this, not to visitors
    console.error('provider answered', answer.status, (await answer.text().catch(() => '')).slice(0, 500));
    return no(502, 'provider');
  }
  const encode = new TextEncoder(), body = answer.body;
  const out = new ReadableStream<Uint8Array>({
    async start(to) {
      const send = (o: object) => to.enqueue(encode.encode(`data: ${JSON.stringify(o)}\n\n`));
      let left = LIMITS.npcChars;
      try {
        for await (const bit of readAnswer(c.format, body)) { send({ t: bit.slice(0, left) }); left -= bit.length; if (left <= 0) { stop.abort(); break; } }
        send({ end: true });
      } catch (e) { console.error((e as Error).message); try { send({ error: 'provider' }); } catch { /* visitor has gone */ } }
      try { to.close(); } catch { /* visitor has gone */ }
    },
    cancel() { stop.abort(); },
  });
  return new Response(out, { headers: { ...cors, 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store' } });
}

export default { fetch: handle };
