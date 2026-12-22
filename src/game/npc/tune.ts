/**
 * What the player made up at a piano, kept as a small tune: its last phrase, set to a beat, brought into the reach of a
 * ukulele and given chords. No game code, so it can be tried on its own.
 */
export interface Struck { t: number; key: number }
/** `at` and `long` count eighths; keys are MIDI numbers */
export interface Tune { eighth: number; notes: { at: number; key: number; long: number }[]; chords: { at: number; strings: number[] }[]; length: number }

const OPEN = [67, 60, 64, 69], LOW = 60, HIGH = 81, MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];
const mod = (n: number) => ((n % 12) + 12) % 12;
const middle = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

/** The last thing that was played in one breath; null if there is nothing to remember. */
function phrase(all: readonly Struck[]): Struck[] | null {
  const notes: Struck[] = [];
  // of keys struck together the highest is the tune
  for (const n of all) { const last = notes[notes.length - 1]; if (last && n.t - last.t < 0.06) last.key = Math.max(last.key, n.key); else notes.push({ ...n }); }
  if (notes.length < 5) return null;
  const gaps = notes.slice(1).map((n, i) => n.t - notes[i].t), pause = Math.max(1.2, middle(gaps) * 3.2);
  let from = notes.length - 1;
  while (from > 0 && (notes.length - from < 5 || gaps[from - 1] < pause) && notes.length - from < 24) from--;
  const p = notes.slice(from);
  // one key over and over, or a hand drawn along the keys, is no tune
  return new Set(p.map((n) => n.key)).size < 3 || middle(gaps.slice(from)) < 0.11 ? null : p;
}

/** The length of an eighth that the gaps between the notes fit best. */
function pulse(gaps: number[]): number {
  let best = 0.28, least = 1e9;
  for (let u = 0.13; u < 0.56; u += 0.005) {
    let miss = 0;
    for (const g of gaps) { const r = Math.min(g, 2.4) / u, k = Math.max(1, Math.round(r)); miss += Math.abs(r - k) / Math.sqrt(k) + 0.045 * k; }
    if (miss < least) { least = miss; best = u; }
  }
  return best;
}

/** Four frets for a triad, low on the neck, with all three of its notes. */
function voicing(root: number, minor: boolean): number[] {
  const want = [mod(root), mod(root + (minor ? 3 : 4)), mod(root + 7)], frets = OPEN.map((o) => [0, 1, 2, 3, 4].filter((f) => want.includes(mod(o + f))));
  let best = OPEN, least = 1e9;
  for (const a of frets[0]) for (const b of frets[1]) for (const c of frets[2]) for (const d of frets[3]) {
    const keys = [a, b, c, d].map((f, i) => OPEN[i] + f), sum = a + b + c + d;
    if (sum < least && want.every((w) => keys.some((k) => mod(k) === w))) { least = sum; best = keys; }
  }
  return best;
}

export function tidy(all: readonly Struck[]): Tune | null {
  const p = phrase(all);
  if (!p) return null;
  const gaps = p.slice(1).map((n, i) => n.t - p[i].t);
  let u = pulse(gaps);
  while (u > 0.4) u /= 2;
  // on the beat; a long wait becomes a bar at most
  let at = 0;
  const notes = p.map((n, i) => { const long = i < gaps.length ? Math.min(8, Math.max(1, Math.round(gaps[i] / u))) : 4, o = { at, key: n.key, long }; at += long; return o; });
  const eighth = Math.max(0.17, u);         // very fast playing comes back a little calmer
  // up or down by whole octaves to where a ukulele plays, single notes folded in after it
  const lift = 12 * Math.round((69 - notes.reduce((s, n) => s + n.key, 0) / notes.length) / 12);
  for (const n of notes) { n.key += lift; while (n.key < LOW) n.key += 12; while (n.key > HIGH) n.key -= 12; }

  // the key it is in: the one whose scale holds most of it and whose first note it ends on
  const weight = new Array<number>(12).fill(0);
  for (const n of notes) weight[mod(n.key)] += Math.min(4, n.long);
  const end = mod(notes[notes.length - 1].key), sum = notes.reduce((s, n) => s + Math.min(4, n.long), 0);
  let tonic = 0, minor = false, most = -1e9;
  for (let k = 0; k < 12; k++) for (const m of [false, true]) {
    const scale = (m ? MINOR : MAJOR).map((d) => mod(k + d));
    const fit = scale.reduce((s, d) => s + weight[d], 0) / sum + 0.25 * weight[k] / sum + 0.12 * weight[mod(k + 7)] / sum + (end === k ? 0.18 : 0) - (m ? 0.03 : 0);
    if (fit > most) { most = fit; tonic = k; minor = m; }
  }
  // a chord to every half bar: one of the key's own that has the notes above it
  const own: [root: number, minor: boolean, liking: number][] = (minor
    ? [[0, true, 0.35], [5, true, 0.2], [7, true, 0.12], [8, false, 0.2], [3, false, 0.18], [10, false, 0.15]]
    : [[0, false, 0.35], [5, false, 0.25], [7, false, 0.22], [9, true, 0.15], [2, true, 0.08], [4, true, 0.02]]) as [number, boolean, number][];
  const length = Math.ceil(at / 4) * 4, chords: Tune['chords'] = [];
  let before = -1;
  for (let s = 0; s < length; s += 4) {
    const under = notes.filter((n) => n.at < s + 4 && n.at + n.long > s), last = s + 4 >= length;
    let best = own[0], top = -1e9;
    for (const c of own) {
      const pcs = [0, c[1] ? 3 : 4, 7].map((d) => mod(tonic + c[0] + d));
      const score = c[2] + under.reduce((v, n) => v + (pcs.includes(mod(n.key)) ? 1 : -0.5) * (Math.min(n.at + n.long, s + 4) - Math.max(n.at, s)) / 4, 0) + (c[0] === before ? 0.12 : 0) + (last && c[0] === 0 ? 0.5 : 0);
      if (score > top) { top = score; best = c; }
    }
    if (best[0] !== before || s % 8 === 0) chords.push({ at: s, strings: voicing(tonic + best[0], best[1]) });
    before = best[0];
  }
  return { eighth, notes, chords, length };
}

export const hertz = (key: number): number => 440 * 2 ** ((key - 69) / 12);
