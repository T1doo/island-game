import { personaOf, type Persona, type Topic } from '../cast';
import { COMMON, intro } from '../common';
import { holds } from '../facts';
import { events } from './wire';
import type { Brain, ChatRequest } from './types';

/** Remembers what was used last, so that lines take turns. */
const used = new Map<string, number>();
export function nextLine(key: string, lines: readonly string[]): string {
  const i = used.get(key) ?? Math.floor(Math.random() * lines.length);
  used.set(key, i + 1);
  return lines[i % lines.length];
}

const HELLO = /^(你|您)?好|哈喽|嗨|hello|^hi\b|早上好|早安|晚上好|晚安|在吗/i, BYE = /再见|拜拜|回头见|先走|告辞|bye/i, THANKS = /谢|多谢|感谢|thank/i, NAME = /叫什么|你是谁|您是谁|名字|怎么称呼|自我介绍|做什么的|干什么的/, TIME = /几点|时间|什么时候了/, PRAISE = /好厉害|真棒|好看|漂亮|帅|可爱|厉害|好听|喜欢你/, WEATHER = /天气|下雨|刮风|太阳|晴/, REAL = /机器人|真人|\bai\b|人工智能|npc/i;

/** The topic whose words fit best what was typed. `news`: only one that something becomes known by. */
export function topicFor(p: Persona, text: string, news = false): Topic | null {
  let best: Topic | null = null, top = 0;
  for (const t of p.topics) {
    if (!holds(t.when)) continue;
    let score = text === t.q ? 100 : 0;
    for (const w of t.k) if (text.toLowerCase().includes(w.toLowerCase())) score += w.length;
    if (score > top) { top = score; best = t; }
  }
  return news && !best?.tells ? null : best;
}

/** An answer from the written lines, for anything that may be typed. Needs no network. */
export function writtenAnswer(req: ChatRequest): string {
  const p = personaOf(req.npc)!, text = req.turns[req.turns.length - 1]?.text.trim() ?? '', key = p.id;
  const topic = topicFor(p, text);
  if (topic && (text === topic.q || !HELLO.test(text) || text.length > 6)) return nextLine(`${key}.${topic.id}`, topic.a);
  if (NAME.test(text)) return intro(p);
  if (REAL.test(text)) return COMMON.real[0];
  if (BYE.test(text)) return nextLine(`${key}.bye`, p.bye);
  if (THANKS.test(text)) return nextLine('thanks', COMMON.thanks);
  if (TIME.test(text)) { const h = Math.floor(req.hour) % 24; return `${COMMON.hours[h < 5 ? 0 : h < 11 ? 1 : h < 13 ? 2 : h < 18 ? 3 : 4]}（${h % 12 || 12}点左右）`; }
  if (HELLO.test(text)) return nextLine(`${key}.greet`, p.greet.any);
  if (WEATHER.test(text)) return nextLine('weather', COMMON.weather);
  if (PRAISE.test(text)) return nextLine('praise', COMMON.praise);
  return nextLine(`${key}.small`, p.small);
}

export const written: Brain = { async reply(req, onText) { onText(writtenAnswer(req)); } };

/** Asks the chat server (server/npc-chat). It holds the key; the game only knows its address. */
export class RemoteBrain implements Brain {
  constructor(private url: string) {}

  async reply(req: ChatRequest, onText: (bit: string) => void, signal: AbortSignal): Promise<void> {
    const r = await fetch(this.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(req), signal });
    if (!r.ok || !r.body) throw new Error(`chat server: ${r.status}`);
    let said = false;
    for await (const data of events(r.body)) {
      const e = JSON.parse(data) as { t?: string; error?: string; end?: boolean };
      if (e.error) throw new Error(`chat server: ${e.error}`);
      if (e.t) { said = true; onText(e.t); }
      if (e.end) break;
    }
    if (!said) throw new Error('chat server: empty answer');
  }
}

/**
 * The model when there is one and it answers, the written lines otherwise: without a server, without a connection,
 * past the daily limit or when it takes too long to begin. The player never sees an error.
 */
export class Mind {
  private away = 0;
  constructor(private remote: Brain | null, private patience = 9000) {}

  /** Is a model answering at the moment? */
  get live(): boolean { return !!this.remote && Date.now() > this.away && navigator.onLine !== false; }

  async reply(req: ChatRequest, onText: (bit: string) => void, signal: AbortSignal): Promise<void> {
    if (this.live) {
      let began = false;
      const own = new AbortController(), stop = () => own.abort();
      signal.addEventListener('abort', stop);
      // to begin with, and then between two bits
      let timer = setTimeout(stop, this.patience);
      try {
        await this.remote!.reply(req, (bit) => { began = true; clearTimeout(timer); timer = setTimeout(stop, this.patience); onText(bit); }, own.signal);
        return;
      } catch (e) {
        if (signal.aborted) return;
        console.info('[npc] written lines instead:', (e as Error).message);
        this.away = Date.now() + (/ 429$/.test((e as Error).message) ? 600000 : 45000);
        if (began) return;            // half an answer is still an answer
      } finally { clearTimeout(timer); signal.removeEventListener('abort', stop); }
    }
    await written.reply(req, onText, signal);
  }
}

/** Address of the chat server, set when the game is built (VITE_NPC_CHAT_URL). Not set: written lines only. */
export function makeMind(): Mind {
  const url = (import.meta.env.VITE_NPC_CHAT_URL as string | undefined)?.trim();
  return new Mind(url ? new RemoteBrain(url) : null);
}
