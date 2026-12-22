import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { handle, type Env } from './worker';

/** The chat server on a machine of one's own: `node dist/node.js`, settings from the environment. */
const env = process.env as Env, port = Number(process.env.PORT) || 8787;
createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > 40000) { res.writeHead(413).end(); return; } chunks.push(c as Buffer); }
  const gone = new AbortController();
  res.on('close', () => gone.abort());
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  // one visitor per address; behind a proxy of one's own, set TRUST_PROXY=1 to use the address it passes on
  headers.set('cf-connecting-ip', (process.env.TRUST_PROXY === '1' && String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim()) || req.socket.remoteAddress || 'all');
  const r = await handle(new Request(`http://localhost${req.url ?? '/'}`, { method: req.method, headers, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined, signal: gone.signal }), env).catch((e) => { console.error(e); return new Response(null, { status: 500 }); });
  res.writeHead(r.status, Object.fromEntries(r.headers));
  if (r.body) Readable.fromWeb(r.body as import('node:stream/web').ReadableStream).on('error', () => res.end()).pipe(res); else res.end();
}).listen(port, () => console.log(`npc-chat on http://localhost:${port}`));
