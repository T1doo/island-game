import { moved, tones, type Tune } from './tunes';

/**
 * Where the fingers go on the guitar and the ukulele. A score is a row of moments; each says what the left hand holds down and what
 * the right hand plucks or strums, so that what is heard is always what the two hands are seen doing.
 */
export interface Press { finger: 1 | 2 | 3 | 4; string: number; fret: number; /** a finger laid flat reaches from `string` to this one */ to?: number }
export interface Pluck { string: number; key: number; v: number; /** the finger that does it, where that is not the string's own */ finger?: string }
export interface Moment { t: number; hold: Press[]; plucks: Pluck[]; /** all of `plucks` in one stroke, down (from the lowest string) or up */ strum?: 'down' | 'up' }
export interface Score { name: string; by: string; moments: Moment[]; length: number }

export interface Neck { open: number[]; frets: number; shapes: Record<string, Shape>; /** strings the thumb looks after */ thumb: number; /** how far up its neck single notes are looked for (left out: 12) */ high?: number }
type Shape = { frets: number[]; fingers: number[] };

/** 'x32010 032010': the fret of each string from the lowest (x: not played), and the finger on it. */
const shapes = (text: string): Record<string, Shape> => Object.fromEntries(text.trim().split('\n').map((l) => {
  const [name, frets, fingers] = l.trim().split(/\s+/);
  return [name, { frets: [...frets].map((c) => (c === 'x' ? -1 : Number(c))), fingers: [...fingers].map(Number) }];
}));

export const GUITAR: Neck = {
  open: [40, 45, 50, 55, 59, 64], frets: 18, thumb: 3,
  shapes: shapes(`
    C x32010 032010
    C7 x32310 032410
    D xx0232 000132
    D7 xx0212 000213
    Dm xx0231 000231
    E 022100 023100
    E7 020100 020100
    Em 022000 023000
    F xx3211 003211
    G 320003 210003
    G7 320001 320001
    A x02220 001230
    A7 x02020 002030
    Am x02210 002310
    B7 x21202 021304
    Bm x24432 013421
    Bb x13331 012341
    Gm 355333 134111`),
};
export const UKULELE: Neck = {
  open: [67, 60, 64, 69], frets: 15, thumb: 2,
  shapes: shapes(`
    C 0003 0003
    C7 0001 0001
    F 2010 2010
    G 0232 0132
    G7 0212 0213
    Am 2000 2000
    D 2220 1230
    D7 2223 1112
    Dm 2210 2310
    E 1402 1402
    E7 1202 1203
    Em 0432 0321
    A 2100 2100
    A7 0100 0100
    B7 2322 1211
    Bm 4222 3111
    Bb 3211 3211
    Gm 0231 0231`),
};

/** Pipa: A D E A, as it is tuned most often. */
export const PIPA: Neck = { open: [45, 50, 52, 57], frets: 24, thumb: 2, high: 24, shapes: {} };

/** A chord as the left hand holds it. */
export function hold(neck: Neck, chord: string): Press[] {
  const s = neck.shapes[chord];
  if (!s) throw new Error(`no shape for ${chord}`);
  const out: Press[] = [];
  s.frets.forEach((fret, string) => {
    if (fret <= 0) return;
    const finger = s.fingers[string] as Press['finger'], same = out.find((p) => p.finger === finger && p.fret === fret);
    if (same) same.to = string; else out.push({ finger, string, fret });
  });
  return out;
}
/** Which fret of a string sounds while these are held down. */
export function fretOf(held: Press[], string: number): number {
  let f = 0;
  for (const p of held) if (string >= p.string && string <= (p.to ?? p.string)) f = Math.max(f, p.fret);
  return f;
}
export const muted = (neck: Neck, chord: string, string: number): boolean => neck.shapes[chord].frets[string] < 0;

/** One more note on top of what is held: the string and the finger that get it with the least trouble, and what has to let go for it. */
export function add(neck: Neck, held: Press[], key: number, low = 0): { string: number; hold: Press[] } | null {
  let best: { cost: number; string: number; hold: Press[] } | null = null;
  for (let string = low; string < neck.open.length; string++) {
    const fret = key - neck.open[string];
    if (fret < 0 || fret > Math.min(neck.high ?? 12, neck.frets)) continue;
    let cost = (neck.open.length - 1 - string) * 0.5 + fret * 0.12, next: Press[];
    if (fretOf(held, string) === fret) next = held;
    else if (fret === 0) { next = held.filter((p) => !(string >= p.string && string <= (p.to ?? p.string))); cost += (held.length - next.length) * 0.8; }
    else {
      const chord = held.filter((p) => p.string !== string || p.to !== undefined), base = chord.length ? Math.min(...chord.map((p) => p.fret)) : Math.max(1, fret - 1), reach = Math.min(base, fret);
      // first with the chord left standing: a finger that is free and lies in the right order
      const free = ([1, 2, 3, 4] as const).filter((f) => !chord.some((p) => p.finger === f) && chord.every((p) => (p.finger < f ? p.fret <= fret : p.fret >= fret)));
      if (free.length && fret - reach <= 3 && Math.max(fret, ...chord.map((p) => p.fret)) - reach <= 3) { const want = fret - reach + 1; const finger = free.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a)); next = [...chord, { finger, string, fret }]; cost += 0.6; }
      else {          // then with the finger whose fret it is, or with the hand moved up
        const finger = (fret - reach <= 3 ? fret - reach + 1 : 3) as Press['finger'], from = fret - finger + 1;
        next = [...chord.filter((p) => p.finger !== finger && p.fret >= from && p.fret <= from + 3 && (p.finger < finger ? p.fret <= fret : p.fret >= fret)), { finger, string, fret }];
        cost += 1 + (chord.length - next.length + 1) * 0.7 + Math.max(0, from - 1) * 0.3;
      }
    }
    if (!best || cost < best.cost) best = { cost, string, hold: next };
  }
  return best;
}

/** The melody on the upper strings over the chord, its bass and its inner strings: how one guitar plays a song alone. */
export function arrange(neck: Neck, tune: Tune, by: number): Score {
  const moments = new Map<number, Moment>(), at = (b: number) => { const k = Math.round(b * 1000); let m = moments.get(k); if (!m) moments.set(k, (m = { t: b * tune.beat, hold: [], plucks: [] })); return m; };
  const chordAt = (b: number) => tune.chords.find((c) => b >= c.at - 1e-6 && b < c.at + c.len - 1e-6) ?? (b < tune.chords[0].at ? null : tune.chords[tune.chords.length - 1]);
  const sung = new Map(tune.melody.map((n) => [Math.round(n.at * 1000), n]));
  let turn = 0, held: Press[] = [], top = neck.open.length - 1, name = '';
  const grid = tune.way === 'strum' ? 0.5 : 0.5;
  const beats = new Set<number>([...sung.keys(), ...tune.chords.map((c) => Math.round(c.at * 1000))]);
  for (let b = tune.upbeat; b < tune.length - 0.4; b += grid) beats.add(Math.round(b * 1000));
  for (const k of [...beats].sort((a, b) => a - b)) {
    const b = k / 1000, c = chordAt(b), chord = c ? moved(c.name, by) : '', m = at(b), note = sung.get(k), start = !!c && Math.abs(b - c.at) < 1e-6;
    const change = chord !== name;
    if (change) { name = chord; }
    const full = chord ? hold(neck, chord) : [];
    if (note) { const got = add(neck, full, note.key + by); if (!got) throw new Error(`${tune.name}: no place for ${note.key + by}`); held = got.hold; top = got.string; }
    else if (change) { const keep = fretOf(held, top); held = full; if (fretOf(held, top) !== keep && !start) top = neck.open.length; }
    m.hold = held;
    const bar = (b - tune.upbeat + 1e-6) % tune.bar, on = Math.abs(b - Math.round(b)) < 1e-6 && b >= tune.upbeat - 1e-6;
    // what can sound of the chord just now, below the melody
    const can: number[] = [];
    if (chord) for (let s = 0; s < neck.open.length; s++) if ((s !== top || !note) && !muted(neck, chord, s) && fretOf(held, s) === Math.max(0, neck.shapes[chord].frets[s])) can.push(s);
    const key = (s: number) => neck.open[s] + fretOf(held, s);
    if (tune.way === 'strum') {
      const under = can.filter((s) => s < top || neck.open.length === 4 && s < top);
      if (note) {
        const beatOne = on && (bar < 0.5 || Math.abs(bar - 2) < 0.1) && under.length > 1;
        if (beatOne) { m.strum = 'down'; for (const s of under) m.plucks.push({ string: s, key: key(s), v: 0.42 }); }
        m.plucks.push({ string: top, key: key(top), v: 0.86 });
      } else if (chord && (on || turn % 2) && can.length > 1) { m.strum = on ? 'down' : 'up'; const all = can.filter((s) => s >= neck.thumb - 1); for (const s of on ? all : [...all].reverse()) m.plucks.push({ string: s, key: key(s), v: on ? 0.34 : 0.24 }); }
      turn++;
    } else {
      if (note) m.plucks.push({ string: top, key: key(top), v: 0.84 });
      if (chord) {
        const root = tones(chord).root, low = can.filter((s) => s < Math.min(neck.thumb, top)), bass = low.sort((x, y) => (key(x) % 12 === root ? 0 : 1) - (key(y) % 12 === root ? 0 : 1) || key(x) - key(y));
        const strong = start || bar < 0.1, half = tune.bar === 4 && Math.abs(bar - 2) < 0.1;
        if ((strong || half) && bass.length) { const s = strong ? bass[0] : bass[1] ?? bass[0]; m.plucks.push({ string: s, key: key(s), v: strong ? 0.58 : 0.48 }); }
        else if (!note || on) {
          const inner = can.filter((s) => s !== top && s >= neck.thumb - 1 && (note ? s < top : true));
          if (inner.length && (!note || turn % 2)) { const s = inner[turn % inner.length]; m.plucks.push({ string: s, key: key(s), v: 0.32 }); }
          turn++;
        }
      }
    }
    if (!m.plucks.length && !change) moments.delete(k);
  }
  const list = [...moments.values()].sort((a, b) => a.t - b.t);
  // the last chord, spread slowly
  const end = tune.chords[tune.chords.length - 1], name2 = moved(end.name, by), hands = hold(neck, name2), t = tune.length * tune.beat;
  list.push({ t, hold: hands, strum: 'down', plucks: neck.open.map((k, s) => ({ string: s, key: k + fretOf(hands, s), v: 0.5 })).filter((p) => !muted(neck, name2, p.string)) });
  return { name: tune.name, by: tune.by, moments: list, length: t + 2.6 };
}

/** 爱的罗曼史, as every guitar player learns it: melody on the first string, broken chords under it. Bars of three beats, three notes to each. */
export function romance(): Score {
  // bass string:fret, second string, third string, the melody's frets; what the first finger bars (fret); fingers for the rest
  const bars: [string, number, number, number[], number?][] = [
    ['0:0', 0, 0, [7, 7, 7]], ['0:0', 0, 0, [7, 5, 3]], ['0:0', 0, 0, [3, 2, 0]], ['0:0', 0, 0, [0, 3, 7]], ['0:0', 0, 0, [12, 12, 12]], ['0:0', 0, 0, [12, 10, 8]],
    ['1:0', 5, 5, [8, 7, 5], 5], ['1:0', 5, 5, [5, 7, 8], 5], ['0:7', 7, 8, [7, 8, 7], 7], ['0:7', 7, 8, [11, 8, 7], 7], ['0:0', 0, 0, [7, 5, 3]], ['0:0', 0, 0, [3, 2, 0]],
    ['1:2', 0, 2, [2, 2, 2]], ['1:2', 0, 2, [2, 3, 2]], ['0:0', 0, 0, [0, 0, 0]], ['0:0', 0, 0, [0]],
  ];
  const beat = 0.62, out: Moment[] = [];
  bars.forEach(([low, second, third, tune, bar], i) => tune.forEach((fret, b) => {
    const [bs, bf] = low.split(':').map(Number), held: Press[] = [];
    if (bar) held.push({ finger: 1, string: bs === 0 ? 0 : 3, to: 5, fret: bar });
    if (third > (bar ?? 0)) held.push({ finger: bar ? 2 : 3, string: 3, fret: third });
    if (bf > (bar ?? 0)) held.push({ finger: 2, string: bs, fret: bf });
    if (fret > (bar ?? 0)) held.push({ finger: bar ? (fret - bar >= 3 ? 4 : 3) : bf ? (fret > 2 ? 4 : 4) : (([1, 1, 2, 3, 3, 1, 1, 3, 3, 3, 3, 3, 4] as const)[fret] as Press['finger']), string: 5, fret });
    const t = (i * 3 + b) * beat, k = (s: number) => GUITAR.open[s] + fretOf(held, s), third_ = beat / 3, first: Pluck[] = [{ string: 5, key: k(5), v: 0.86 }];
    if (b === 0) first.push({ string: bs, key: k(bs), v: 0.62 });
    out.push({ t, hold: held, plucks: first }, { t: t + third_, hold: held, plucks: [{ string: 4, key: GUITAR.open[4] + second, v: 0.4 }] }, { t: t + third_ * 2, hold: held, plucks: [{ string: 3, key: GUITAR.open[3] + third, v: 0.36 }] });
  }));
  const end = out[out.length - 1].t + beat, em = hold(GUITAR, 'Em');
  out.push({ t: end, hold: em, strum: 'down', plucks: GUITAR.open.map((k, s) => ({ string: s, key: k + fretOf(em, s), v: 0.5 })) });
  return { name: '爱的罗曼史', by: '西班牙民谣', moments: out, length: end + 3 };
}

/** One way to make a note: the string, the finger (1 to 4, 0: open), its distance above the open string and where the hand has to be for it. */
export interface Stop { string: number; finger: number; step: number; at: number; cost: number }
/** The easiest way through a melody: little moving of the hand, and none in a hurry. `ways` gives the places for a note; `gap`: seconds since the note before. */
export function path(keys: { key: number; gap: number }[], ways: (key: number) => Stop[]): Stop[] {
  const rows: { s: Stop; sum: number; from: number }[][] = [];
  keys.forEach(({ key, gap }, i) => {
    const all = ways(key);
    if (!all.length) throw new Error(`no place for ${key}`);
    rows.push(all.map((s) => {
      if (!i) return { s, sum: s.cost, from: -1 };
      let best = Infinity, from = 0;
      rows[i - 1].forEach((p, k) => {
        // (an open string leaves the hand where it is)
        const move = s.finger && p.s.finger ? Math.abs(s.at - p.s.at) : 0, same = s.finger && s.finger === p.s.finger && s.string === p.s.string && s.step !== p.s.step ? 0.5 : 0;
        const c = p.sum + move * (0.5 + 0.12 / Math.max(0.1, gap)) + (move ? 0.6 : 0) + same + (s.string !== p.s.string ? 0.25 : 0);
        if (c < best) { best = c; from = k; }
      });
      return { s, sum: best + s.cost, from };
    }));
  });
  const out: Stop[] = [];
  let k = 0;
  rows[rows.length - 1]?.forEach((r, i, a) => { if (r.sum < a[k].sum) k = i; });
  for (let i = rows.length - 1; i >= 0; i--) { out.unshift(rows[i][k].s); k = rows[i][k].from; }
  return out;
}

/** A melody on the pipa: its low strings ring open under the first beat of the bar, and what is long is rolled, five fingers one after the other. */
export function rolled(neck: Neck, tune: Tune, by: number): Score {
  const top = neck.open.length - 1, moments: Moment[] = [], ways = (key: number): Stop[] => {
    const out: Stop[] = [];
    for (let string = top; string >= top - 1; string--) {
      const step = key - neck.open[string];
      if (step === 0) out.push({ string, finger: 0, step, at: 1, cost: 0.1 });
      if (step > 0 && step <= neck.frets) for (let finger = 1; finger <= 4; finger++) { const at = step - finger + 1; if (at >= 1) out.push({ string, finger, step, at, cost: (top - string) * 0.7 + at * 0.04 + (finger === 4 ? 0.3 : 0) }); }
    }
    return out;
  };
  const m = tune.melody, hands = path(m.map((n, i) => ({ key: n.key + by, gap: i ? (n.at - m[i - 1].at) * tune.beat : 1 })), ways);
  let held: Press[] = [];
  m.forEach((n, i) => {
    const s = hands[i], t = n.at * tune.beat, long = n.len * tune.beat, key = n.key + by, bar = (n.at - tune.upbeat + 1e-6) % tune.bar, plucks: Pluck[] = [];
    held = s.finger ? [{ finger: s.finger as Press['finger'], string: s.string, fret: s.step }] : held.filter((p) => p.string !== s.string);
    const chord = tune.chords.find((c) => n.at >= c.at - 1e-6 && n.at < c.at + c.len - 1e-6);
    if (chord && (bar < 0.1 || (tune.bar === 4 && Math.abs(bar - 2) < 0.1))) {
      const { root, steps } = tones(moved(chord.name, by)), fits = [0, 1, 2].filter((q) => q < s.string && steps.some((x) => (root + x) % 12 === neck.open[q] % 12)).sort((a, b) => Number(neck.open[b] % 12 === root) - Number(neck.open[a] % 12 === root) || a - b);
      if (fits.length) plucks.push({ string: fits[0], key: neck.open[fits[0]], v: bar < 0.1 ? 0.56 : 0.42, finger: 'p' });
    }
    const each = 0.088, times = long > 0.62 ? Math.floor((long - 0.06) / each) : 1, turn = ['i', 'm', 'a', 'c', 'p'];
    // the first finger strikes the note, and also begins every roll
    moments.push({ t, hold: held, plucks: [...plucks, { string: s.string, key, v: times > 1 ? 0.72 : 0.84, finger: 'i' }] });
    for (let k = 1; k < times; k++) if (k !== 4 || !plucks.length) moments.push({ t: t + k * each, hold: held, plucks: [{ string: s.string, key, v: 0.46 + 0.14 * Math.sin((k / times) * Math.PI), finger: turn[k % 5] }] });
  });
  const end = tune.length * tune.beat + 0.1;
  moments.push({ t: end, hold: held, strum: 'down', plucks: neck.open.map((k, q) => ({ string: q, key: k + fretOf(held, q), v: 0.44 })) });
  return { name: tune.name, by: tune.by, moments, length: end + 2.4 };
}
