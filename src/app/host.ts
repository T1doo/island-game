/**
 * The page the browser really shows. An island runs in a frame inside index.html, so that another island can take its
 * place and all of the first one's memory is given back. Full screen, the Android bridge, the space the on-screen
 * keyboard takes and the phone's cut-outs belong to the outer page: ask `host` for them, never `window`.
 *
 * Opened by itself (island.html, or `?auto` and `?noshell`), the island is the outer page and `host` is `window`.
 */
type Outer = Window & typeof globalThis;
interface Shell { hello(): void; ready(): void; failed(why: string): void }

const outer = ((): Outer & { __shell?: Shell } => {
  try { if (window.parent !== window && '__shell' in window.parent) return window.parent as unknown as Outer; } catch { /* embedded by a stranger */ }
  return window;
})();
export const host: Outer = outer;
export const framed = host !== window;

/**
 * For listeners on anything of `host`: `{ signal: whileHere }`. One that stayed behind would keep the whole island
 * in memory after it has gone.
 */
const stay = new AbortController();
export const whileHere = stay.signal;
if (framed) window.addEventListener('island-leave', () => stay.abort(), { once: true });

// The cut-outs of a phone's screen are only told to the outer page; style sheets read them as var(--inset-*, env(…)).
if (framed) {
  const ruler = host.document.createElement('div');
  ruler.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  host.document.body.append(ruler);
  const measure = (): void => {
    const c = host.getComputedStyle(ruler);
    for (const [side, v] of [['top', c.paddingTop], ['right', c.paddingRight], ['bottom', c.paddingBottom], ['left', c.paddingLeft]]) document.documentElement.style.setProperty(`--inset-${side}`, v);
  };
  measure();
  window.addEventListener('resize', measure);
  whileHere.addEventListener('abort', () => ruler.remove());
}

/** What the island tells the outer page about how its start goes; see index.html for what that does with it. */
export const shell: Shell = {
  hello: () => outer.__shell?.hello(),
  ready: () => outer.__shell?.ready(),
  failed: (why) => outer.__shell?.failed(why),
};
