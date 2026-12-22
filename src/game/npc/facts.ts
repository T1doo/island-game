/**
 * What the player has lived through that people on the island know or talk about. A line, a topic or a note with `when`
 * is only there once that is known; `!name` is there until then. Learned for good (saved in the browser).
 */
const KEY = 'island.facts.v1';
let keep = false;
export const facts = new Set<string>();

/** Take up what is saved. Without `persist` (tests, ?fresh) nothing is read or written. */
export function openFacts(persist: boolean): void {
  keep = persist;
  if (persist) try { const s = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown; if (Array.isArray(s)) for (const f of s) facts.add(String(f)); } catch { /* starts afresh */ }
}

export function learn(fact: string): void {
  if (facts.has(fact)) return;
  facts.add(fact);
  if (keep) try { localStorage.setItem(KEY, JSON.stringify([...facts])); } catch { /* private window */ }
}

/** `when`: one or more facts with spaces between them; all must hold. */
export const holds = (when?: string): boolean => !when || when.split(' ').every((f) => (f[0] === '!' ? !facts.has(f.slice(1)) : facts.has(f)));
