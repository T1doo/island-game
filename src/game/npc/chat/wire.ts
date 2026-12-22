import type { ChatTurn } from './types';

/**
 * The two ways most model providers can be spoken to: Anthropic's Messages API and OpenAI's chat completions. Both are
 * plain HTTP on purpose, so that any service or gateway that is compatible with one of them works by changing settings.
 */
export type WireFormat = 'anthropic' | 'openai';

export interface WireConfig {
  format: WireFormat;
  key: string;
  model: string;
  /** address of the service, with or without /v1; empty: the provider's own */
  baseUrl?: string;
  maxTokens?: number;
  /** `anthropic-version` header */
  version?: string;
  /** further fields for the request body, e.g. {"temperature":0.8} or {"output_config":{"effort":"low"}} */
  extra?: Record<string, unknown>;
}

export interface WireRequest { url: string; headers: Record<string, string>; body: Record<string, unknown> }

const HOME: Record<WireFormat, string> = { anthropic: 'https://api.anthropic.com', openai: 'https://api.openai.com' };

/** …/v1/messages from whatever form of the address was given. */
function endpoint(base: string, path: string): string {
  const b = base.trim().replace(/\/+$/, '');
  if (b.endsWith(path)) return b;
  return /\/v\d+[a-z]*$/.test(b) ? b + path : `${b}/v1${path}`;
}

/** Turns as both services want them: starting with the user, and never the same side twice in a row. */
function messages(turns: ChatTurn[]): { role: 'user' | 'assistant'; content: string }[] {
  const out: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const t of turns) {
    const role = t.from === 'player' ? 'user' as const : 'assistant' as const, last = out[out.length - 1];
    if (last?.role === role) last.content += `\n${t.text}`;
    else if (out.length || role === 'user') out.push({ role, content: t.text });
    else out.push({ role: 'user', content: '（走过来打招呼）' }, { role, content: t.text });
  }
  return out;
}

export function buildRequest(c: WireConfig, system: string, turns: ChatTurn[]): WireRequest {
  const base = c.baseUrl?.trim() || HOME[c.format], max = c.maxTokens ?? 2048;
  if (c.format === 'anthropic') {
    return {
      url: endpoint(base, '/messages'),
      headers: { 'content-type': 'application/json', 'x-api-key': c.key, 'anthropic-version': c.version || (base.includes('api.anthropic.com') ? '2026-10-21' : '2023-06-01') },
      body: { model: c.model, max_tokens: max, system, messages: messages(turns), stream: true, ...c.extra },
    };
  }
  return {
    url: endpoint(base, '/chat/completions'),
    headers: { 'content-type': 'application/json', authorization: `Bearer ${c.key}` },
    body: { model: c.model, [base.includes('api.openai.com') ? 'max_completion_tokens' : 'max_tokens']: max, messages: [{ role: 'system', content: system }, ...messages(turns)], stream: true, ...c.extra },
  };
}

/** The `data:` lines of a stream of server-sent events. */
export async function* events(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader(), decode = new TextDecoder();
  let rest = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      rest += done ? decode.decode() : decode.decode(value, { stream: true });
      const lines = rest.split(/\r\n|\n|\r/);
      rest = done ? '' : lines.pop()!;
      for (const l of lines) if (l.startsWith('data:')) yield l.slice(5).trimStart();
      if (done) return;
    }
  } finally { reader.cancel().catch(() => {}); }
}

/** The visible text of an answer as it comes in, from either format. Thinking and everything else is left out. */
export async function* readAnswer(format: WireFormat, body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  for await (const data of events(body)) {
    if (data === '[DONE]') return;
    let e: any;
    try { e = JSON.parse(data); } catch { continue; }
    if (e?.error) throw new Error(`provider: ${e.error.type ?? e.error.code ?? 'error'}`);
    if (format === 'anthropic') {
      if (e.type === 'content_block_delta' && e.delta?.type === 'text_delta' && e.delta.text) yield e.delta.text;
      else if (e.type === 'message_delta' && e.delta?.stop_reason === 'refusal') throw new Error('provider: refusal');
      else if (e.type === 'message_stop') return;
    } else {
      const c = e.choices?.[0];
      if (typeof c?.delta?.content === 'string' && c.delta.content) yield c.delta.content;
      if (c?.finish_reason === 'content_filter') throw new Error('provider: refusal');
    }
  }
}
