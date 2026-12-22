/**
 * What the pianos of the island know by heart. All of it is old enough to belong to everybody: folk tunes, and pieces
 * by Beethoven, Pachelbel, Bach, Mozart's variations' theme and Satie, in short arrangements of our own.
 */

/** One key going down: start and length in seconds, the key (MIDI number), how hard (0..1) and which hand. */
export interface PianoNote { t: number; d: number; key: number; v: number; hand: 'L' | 'R' }
export interface PianoSong { name: string; by: string; notes: PianoNote[]; length: number }

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'F#4' → 66 */
function keyOf(name: string): number {
  const m = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!m) throw new Error(`no such key: ${name}`);
  return 12 * (Number(m[3]) + 1) + STEPS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

interface Beat { at: number; len: number; key: number; v: number; hand: 'L' | 'R' }

/** Notes written out: `C4/1` is middle C for one beat, `C4+E4/2` a chord, `r/1` a rest; a length holds until the next one; bars are for the reader. */
export function write(text: string, hand: 'L' | 'R', v: number, from = 0): Beat[] {
  const out: Beat[] = [];
  let at = from, len = 1;
  for (const token of text.split(/\s+/)) {
    if (!token || token === '|') continue;
    const [what, l] = token.split('/');
    if (l) len = Number(l);
    if (what !== 'r') for (const n of what.split('+')) out.push({ at, len, key: keyOf(n), v, hand });
    at += len;
  }
  return out;
}

/** The left hand's broken chords: each entry is a root key and a colour, spread over `shape` (steps above the root, in chord tones). */
function broken(chords: string, each: number, steps: number[], v: number, from = 0): Beat[] {
  const out: Beat[] = [];
  chords.split(/\s+/).filter((c) => c && c !== '|').forEach((c, i) => {
    const [root, colour = ''] = c.split(':'), third = colour === 'm' ? 3 : 4, tones = [0, third, 7, 12, 12 + third, 19], len = each / steps.length;
    steps.forEach((s, k) => out.push({ at: from + i * each + k * len, len: s === 0 ? each - k * len : len * 1.6, key: keyOf(root) + tones[s], v: k === 0 ? v * 1.15 : v * 0.85, hand: 'L' }));
  });
  return out;
}

/** Puts the hands together at a tempo (seconds to the beat); the last notes ring on. */
function song(name: string, by: string, beat: number, ...parts: Beat[][]): PianoSong {
  const notes = parts.flat().map((b) => ({ t: b.at * beat, d: b.len * beat, key: b.key, v: b.v, hand: b.hand })).sort((a, b) => a.t - b.t || a.key - b.key);
  // a tune breathes: a little louder where it climbs
  for (const n of notes) if (n.hand === 'R') n.v = Math.min(1, n.v * (0.86 + Math.min(1, Math.max(0, (n.key - 60) / 26)) * 0.24));
  return { name, by, notes, length: Math.max(...notes.map((n) => n.t + n.d)) + 1.2 };
}

function jasmine(): PianoSong {
  const tune = `A4/1 A4/.5 C5 D5 F5 F5 D5 | C5/1 C5/.5 D5 C5/2 | A4/1 A4/.5 C5 D5 F5 F5 D5 | C5/1 C5/.5 D5 C5/2 |
    C5/1 C5 C5 A4/.5 C5 | D5/1 D5 C5/2 | A4/1 G4/.5 A4 C5/1 A4/.5 G4 | F4/1 F4/.5 G4 F4/2 |
    A4/.5 G4 F4 A4 G4/1.5 A4/.5 | C5/1 D5/.5 F5 C5/2 | G4/1 A4/.5 C5 G4 A4 F4 D4 | C4/2 D4/1 F4 | G4/1.5 A4/.5 F4 G4 F4 D4 | C4/4`;
  const chords = `F2 D3:m | F2 C3 | F2 D3:m | F2 C3 | F2 A2:m | A#2 F2 | D3:m C3 | F2 F2 | D3:m G2:m | F2 C3 | G2:m D3:m | C3 A#2 | G2:m C3 | F2 F2`;
  return song('茉莉花', '江苏民歌', 0.72, write(tune, 'R', 0.74), broken(chords, 2, [0, 2, 3, 2], 0.42), write('F4+A4+C5/4', 'R', 0.4, 56), write('F2+C3/4', 'L', 0.4, 56));
}

function elise(): PianoSong {          // counted in sixteenths
  const pick = 'E5/1 D#5', a = 'E5 D#5 E5 B4 D5 C5 | A4/2 r/1 C4 E4 A4 | B4/2 r/1 E4 G#4 B4 | C5/2 r/1 E4 E5 D#5 |', a2 = 'E5 D#5 E5 B4 D5 C5 | A4/2 r/1 C4 E4 A4 | B4/2 r/1 E4 C5 B4 |';
  const b = 'A4/2 r/1 B4 C5 D5 | E5/3 G4/1 F5 E5 | D5/3 F4/1 E5 D5 | C5/3 E4/1 D5 C5 | B4/2 r/1 E4 E5 r | r E5 E6 r r D#5 | E5 r r D#5 E5 D#5 |';
  const am = 'A2/1 E3 A3 r/3', e = 'E2/1 E3 G#3 r/3', la = `r/6 | ${am} | ${e} | ${am} |`, la2 = `r/6 | ${am} | ${e} |`;
  const lb = `${am} | C3/1 G3 C4 r/3 | G2/1 G3 B3 r/3 | A2/1 E3 A3 r/3 | E2/1 E3 r/4 | r/6 | r/6 |`;
  return song('致爱丽丝', '贝多芬', 0.2,
    write(`${pick} | ${a} ${a2} A4/4 ${pick} | ${a} ${a2} ${b} ${a} ${a2} A4/6`, 'R', 0.7),
    write(`r/2 | ${la} ${la2} A2/1 E3 A3 r/3 | ${la} ${la2} ${lb} ${la} ${la2} A2/6`, 'L', 0.46));
}

function canon(): PianoSong {
  const ground = 'D2 A2 B2:m F#2:m | G2 D2 G2 A2 |';
  const first = 'F#5/2 E5 D5 C#5 | B4 A4 B4 C#5 |', second = 'D5+F#5/2 C#5+E5 B4+D5 A4+C#5 | G4+B4 F#4+A4 G4+B4 A4+C#5 |';
  const third = 'D5/.5 F#5 A5 G5 F#5 D5 F#5 E5 | D5 B4 D5 A5 G5 B5 A5 G5 | F#5 D5 E5 C#5 D5 F#5 A5 A4 | B4 G4 A4 F#4 D4 D5 C#5/1 |';
  const fourth = `A5/.5 F#5/.25 G5 A5/.5 F#5/.25 G5 A5 A4 B4 C#5 D5 E5 F#5 G5 | F#5/.5 D5/.25 E5 F#5/.5 F#4/.25 G4 A4 B4 A4 G4 A4 F#4 G4 A4 |
    G4/.5 B4/.25 A4 G4/.5 F#4/.25 E4 F#4 E4 D4 E4 F#4 G4 A4 B4 | G4/.5 B4/.25 A4 B4/.5 C#5/.25 D5 A4 B4 C#5 D5 E5 F#5 G5 A5 |`;
  return song('卡农', '帕赫贝尔', 0.62, write(`r/16 ${first} ${second} ${third} ${fourth} ${second} D5+F#5+A5/4`, 'R', 0.68), broken(`${ground} ${ground} ${ground} ${ground} ${ground} ${ground}`, 2, [0, 2, 3, 4], 0.45), write('D2+A2+D3/4', 'L', 0.45, 96));
}

function prelude(): PianoSong {          // five notes to the half bar: two in the left hand, three in the right
  const bars = `C4 E4 G4 C5 E5 | C4 D4 A4 D5 F5 | B3 D4 G4 D5 F5 | C4 E4 G4 C5 E5 | C4 E4 A4 E5 A5 | C4 D4 F#4 A4 D5 | B3 D4 G4 D5 G5 | B3 C4 E4 G4 C5 | A3 C4 E4 G4 C5 |
    D3 A3 D4 F#4 C5 | G3 B3 D4 G4 B4 | G3 Bb3 E4 G4 C#5 | F3 A3 D4 A4 D5 | F3 Ab3 D4 F4 B4 | E3 G3 C4 G4 C5 | E3 F3 A3 C4 F4 | D3 F3 A3 C4 F4 | G2 D3 G3 B3 F4 | C3 E3 G3 C4 E4`;
  const out: Beat[] = [];
  bars.split('|').forEach((bar, i) => {
    const n = bar.trim().split(/\s+/).map(keyOf);
    for (let half = 0; half < 2; half++) {
      const at = i * 16 + half * 8;
      out.push({ at, len: 8, key: n[0], v: 0.55, hand: 'L' }, { at: at + 1, len: 7, key: n[1], v: 0.45, hand: 'L' });
      for (let k = 0; k < 6; k++) out.push({ at: at + 2 + k, len: 2.5, key: n[2 + (k % 3)], v: k % 3 === 2 ? 0.62 : 0.5, hand: 'R' });
    }
  });
  return song('C 大调前奏曲', '巴赫', 0.21, out, write('C4+E4+G4+C5/16', 'R', 0.5, 19 * 16), write('C2+C3/16', 'L', 0.5, 19 * 16));
}

function gymnopedie(): PianoSong {          // three beats to the bar: a low note, then a chord that hangs in the air
  const tune = 'r/1 F#5 A5 | G5 F#5 C#5 | B4 C#5 D5 | A4/3 | F#4/9 | r/3 |';
  const sway = (from: number, bars: number) => Array.from({ length: bars }, (_, i) => write(i % 2 ? 'D2/1 A3+C#4+F#4/2' : 'G2/1 B3+D4+F#4/2', 'L', 0.36, from + i * 3)).flat();
  return song('裸体歌舞 第一号', '萨蒂', 0.78, sway(0, 20), write(`r/12 | ${tune} ${tune}`, 'R', 0.62), write('D2+A2/1 A3+D4+F#4/5', 'L', 0.36, 60));
}

function star(): PianoSong {
  const a = 'C5/1 C5 G5 G5 | A5 A5 G5/2 | F5/1 F5 E5 E5 | D5 D5 C5/2 |', b = 'G5/1 G5 F5 F5 | E5 E5 D5/2 |';
  const quick = 'C5/.5 E5 C5 E5 G5 E5 G5 E5 | A5 F5 A5 F5 G5/2 | F5/.5 D5 F5 D5 E5 C5 E5 C5 | D5 B4 D5 F5 C5/2 |';
  const la = 'C3 C3 | F2 C3 | F2 C3 | G2 C3 |', lb = 'C3 G2 | C3 G2 |';
  return song('小星星', '法国民歌', 0.5, write(`${a} ${b} ${b} ${a} ${quick} C5+E5+G5+C6/4`, 'R', 0.68), broken(`${la} ${lb} ${lb} ${la} ${la}`, 2, [0, 2, 1, 2], 0.42), write('C2+C3+G3/4', 'L', 0.42, 64));
}

let all: PianoSong[] | null = null;
/** The repertoire, written out the first time somebody sits down to play. */
export function pianoSongs(): PianoSong[] { return (all ??= [jasmine(), elise(), canon(), star(), prelude(), gymnopedie()]); }
