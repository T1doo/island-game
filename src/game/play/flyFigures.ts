import * as THREE from 'three';

/** A drawing made of points: where each stands (x to the right, y up, about one high), and how it moves while it is there. */
export interface Figure { at: [number, number][]; live: (x: number, y: number, t: number, out: { x: number; y: number }) => void }

/** `n` points evenly along some lines; a line that ends where it began is closed. */
function dots(n: number, lines: THREE.Vector2[][], extra: [number, number][] = []): [number, number][] {
  const curves = lines.map((l) => new THREE.SplineCurve(l)), all = curves.reduce((s, c) => s + c.getLength(), 0), out: [number, number][] = [...extra];
  const left = n - extra.length;
  let used = 0;
  curves.forEach((c, i) => {
    const m = i === curves.length - 1 ? left - used : Math.round(left * c.getLength() / all), shut = lines[i][0].distanceTo(lines[i][lines[i].length - 1]) < 1e-6;
    for (let k = 0; k < m; k++) { const p = c.getPointAt(Math.min(1, k / (shut ? m : m - 1))); out.push([p.x, p.y]); }
    used += m;
  });
  return out;
}
const line = (...xy: number[]) => { const l: THREE.Vector2[] = []; for (let i = 0; i < xy.length; i += 2) l.push(new THREE.Vector2(xy[i], xy[i + 1])); return l; };

const heart = (() => {
  const l: THREE.Vector2[] = [];
  for (let i = 0; i <= 48; i++) { const a = (i / 48) * Math.PI * 2; l.push(new THREE.Vector2(Math.sin(a) ** 3 * 0.52, 0.55 + (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 31)); }
  return dots(64, [l]);
})();
const fish = dots(84, [
  line(0.62, 0.5, 0.44, 0.68, 0.16, 0.79, -0.12, 0.72, -0.34, 0.56, -0.44, 0.52, -0.56, 0.64, -0.72, 0.76, -0.66, 0.5, -0.72, 0.24, -0.56, 0.36, -0.44, 0.48, -0.34, 0.44, -0.12, 0.29, 0.16, 0.23, 0.44, 0.33, 0.62, 0.5),
  line(0.26, 0.66, 0.2, 0.5, 0.26, 0.35), line(0.16, 0.8, 0.02, 0.93, -0.14, 0.88, -0.12, 0.73),
], [[0.42, 0.56]]);
const dog = dots(112, [
  line(0.47, 0.8, 0.4, 0.86, 0.31, 0.89, 0.26, 0.97, 0.17, 1.0, 0.07, 0.94, 0.0, 0.76, -0.12, 0.56, -0.25, 0.36, -0.33, 0.18, -0.31, 0.04, -0.2, 0, -0.05, 0, 0.05, 0.02, 0.08, 0.14, 0.12, 0.26, 0.15, 0.14, 0.16, 0.02, 0.24, 0, 0.32, 0.01,
    0.27, 0.08, 0.26, 0.26, 0.3, 0.46, 0.27, 0.62, 0.33, 0.69, 0.44, 0.71, 0.47, 0.8),
  line(0.13, 0.95, 0.03, 0.88, -0.01, 0.74, 0.05, 0.68, 0.12, 0.76, 0.14, 0.88), line(-0.34, 0.06, -0.48, 0.08, -0.59, 0.2, -0.6, 0.36),
], [[0.27, 0.86], [0.46, 0.79]]);

/** What the fireflies can draw, in the order in which one sees it: a heart that beats, a fish that swims on the spot, a dog that wags its tail. */
export const FIGURES: Figure[] = [
  { at: heart, live: (x, y, t, o) => { const b = 1 + 0.07 * (Math.max(0, Math.sin(t * 4.2)) ** 6 + 0.6 * Math.max(0, Math.sin(t * 4.2 - 0.9)) ** 6); o.x = x * b; o.y = 0.55 + (y - 0.55) * b; } },
  { at: fish, live: (x, y, t, o) => { const k = THREE.MathUtils.clamp((-0.2 - x) / 0.5, 0, 1); o.x = x + k * 0.14 * (1 - Math.cos(t * 4)) * 0.5; o.y = y + 0.025 * Math.sin(t * 2); } },
  { at: dog, live: (x, y, t, o) => { const k = x < -0.335 ? 0.3 * Math.sin(t * 8.5) : 0, c = Math.cos(k), s = Math.sin(k), u = x + 0.33, v = y - 0.05; o.x = k ? u * c - v * s - 0.33 : x; o.y = k ? u * s + v * c + 0.05 : y; } },
];
