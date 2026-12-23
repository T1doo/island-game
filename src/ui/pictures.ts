/**
 * A small picture that did not arrive (one dropped request is enough) would stay a torn page for as long as the game runs:
 * the tool bar is built once and never asks again. So a failed picture is hidden and asked for again, a few times, further
 * and further apart, and once more when the network comes back.
 */
const WAIT = [0.6, 2, 5, 12, 30, 60, 120];
const tries = new WeakMap<HTMLImageElement, number>(), torn = new Set<HTMLImageElement>();

function again(img: HTMLImageElement): void {
  if (!torn.delete(img) || !img.isConnected) return;
  const url = new URL(img.src);
  url.searchParams.set('again', String(tries.get(img)));       // (a new address, or the browser may hand back the failure it remembers)
  img.src = url.href;
}

function failed(img: HTMLImageElement): void {
  if (!/\/icons\//.test(img.src) || torn.has(img)) return;
  const n = tries.get(img) ?? 0;
  tries.set(img, n + 1); torn.add(img);
  img.style.visibility = 'hidden';
  if (n < WAIT.length) setTimeout(() => again(img), WAIT[n] * 1000);
}

/** Watches every picture under /icons/ in the page, those built later as well. */
export function mendPictures(): void {
  // (error and load do not bubble, but they can be caught on their way down)
  document.addEventListener('error', (e) => { if (e.target instanceof HTMLImageElement) failed(e.target); }, true);
  document.addEventListener('load', (e) => { if (e.target instanceof HTMLImageElement && tries.delete(e.target)) e.target.style.visibility = ''; }, true);
  window.addEventListener('online', () => { for (const img of [...torn]) again(img); });
}
