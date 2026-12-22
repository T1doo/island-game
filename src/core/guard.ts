/**
 * One feature's error must not stop the game. The per-frame methods of every system are wrapped here: an error is reported
 * once, the rest of the frame goes on without that system, and a system that keeps failing is left alone for a while
 * before it is tried again.
 */

/** What a system calls the things that are done for it every frame. */
const EVERY_FRAME = ['update', 'before', 'after', 'follow', 'steer', 'hold', 'track', 'control', 'view', 'body', 'arms', 'begin', 'settle', 'bow', 'overlay', 'place', 'keepDry'];
/** So many errors in a row, and the system rests for so many milliseconds. */
const PATIENCE = 20, REST = 5000;

type Method = (...a: unknown[]) => unknown;
const told = new Set<string>(), done = new WeakSet<object>();

/** Reports an error as an uncaught one would be, the first time it happens in this place. */
export function trouble(where: string, e: unknown): void {
  const key = `${where}: ${e instanceof Error ? e.message : String(e)}`;
  if (told.has(key)) return;
  told.add(key);
  console.error(`[${where}] failed, the game goes on without it`, e);
  if (typeof reportError === 'function') reportError(e);       // the test scripts listen for uncaught errors
}

/** Wraps the per-frame methods of one system. While it fails they return undefined. */
export function guard(name: string, system: object): void {
  if (done.has(system)) return;
  done.add(system);
  const s = system as Record<string, unknown>;
  for (const m of EVERY_FRAME) {
    const run = s[m];
    if (typeof run !== 'function') continue;
    let failed = 0, until = 0;
    const safe: Method = (...a) => {
      if (until && performance.now() < until) return undefined;
      try {
        const r = (run as Method).apply(system, a);
        failed = until = 0;
        return r;
      } catch (e) {
        trouble(`${name}.${m}`, e);
        if (++failed >= PATIENCE) until = performance.now() + REST;
        return undefined;
      }
    };
    Object.defineProperty(system, m, { value: safe, writable: true, configurable: true });      // (not enumerable, like the method itself)
  }
}

/** Wraps every system that `owner` holds, except the ones named in `not`. */
export function guardAll(owner: object, prefix = '', not: string[] = []): void {
  for (const [k, v] of Object.entries(owner)) {
    if (!v || typeof v !== 'object' || not.includes(k) || Array.isArray(v) || v instanceof Node) continue;
    if ((v as { isObject3D?: boolean }).isObject3D || Object.getPrototypeOf(v) === Object.prototype) continue;
    guard(prefix + k, v);
  }
}
