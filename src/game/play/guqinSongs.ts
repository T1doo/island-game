/** What the guqin in the study knows: a small piece made for this island, and two tunes old enough to belong to everybody. */

/** One touch: when (seconds), which key (MIDI), how hard, `slide`: the left hand pulls it up from this many semitones below, `bell`: a harmonic. */
export interface QinNote { t: number; key: number; v: number; slide: number; bell: boolean }
export interface QinSong { name: string; by: string; notes: QinNote[]; length: number }

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** `A3/1` one beat, `*` before it a harmonic, `~` a slide up into it, `+` together, `r` a rest; a length holds until the next one. */
function song(name: string, by: string, beat: number, tune: string, low: string): QinSong {
  const notes: QinNote[] = [];
  let end = 0;
  for (const [text, v] of [[tune, 0.8], [low, 0.62]] as const) {
    let at = 0, len = 1;
    for (const token of text.split(/\s+/)) {
      if (!token || token === '|') continue;
      const [what, l] = token.split('/');
      if (l) len = Number(l);
      if (what !== 'r') for (const n of what.split('+')) {
        const m = /^([*~]?)([A-G])(b?)(\d)$/.exec(n)!;
        notes.push({ t: at * beat, key: 12 * (+m[4] + 1) + STEPS[m[2]] - (m[3] ? 1 : 0), v: v * (len > 1 ? 1.08 : 0.94), slide: m[1] === '~' ? 2 : 0, bell: m[1] === '*' });
      }
      at += len;
    }
    end = Math.max(end, at * beat);
  }
  return { name, by, notes: notes.sort((a, b) => a.t - b.t), length: end + 2.5 };
}

let all: QinSong[] | null = null;
export function qinSongs(): QinSong[] {
  return (all ??= [
    song('听松', '为这座山写的小曲', 0.86,
      `*C4/1 *D4 *F4/2 | *A4/1 *G4 *F4 *D4 | *C4/4 | r/2 D3/1 F3 | ~G3/3 F3/.5 G3 | ~A3/4 | D4/1 C4/.5 A3 G3/2 | ~F3/4 |
       ~A3/2 C4/1 A3/.5 G3 | F3/1 G3/.5 F3 D3/2 | C3/.5 D3 F3/1 ~G3/2 | ~A3/4 | C4/1.5 D4/.5 F4/2 | D4/.5 C4 A3/1 ~C4/2 | A3/1 G3/.5 F3 D3/1 F3 | F3/4 |
       *F4/1 *G4 *A4 *C5 | *A4/2 *G4/1 *D4 | *F4/4`,
      'r/12 | r/2 D2/2 | G2/4 | D2/4 | G2/2 C2 | F2/4 | F2/4 | D2/4 | C2/4 | F2/2 D2 | F2/4 | G2/2 C2 | D2/2 C2 | F2/4 | r/8 | F2/4'),
    song('茉莉花', '江苏民歌', 0.72,
      `A3/1 A3/.5 C4 D4 F4 F4 D4 | C4/1 C4/.5 D4 ~C4/2 | A3/1 A3/.5 C4 D4 F4 F4 D4 | C4/1 C4/.5 D4 ~C4/2 | C4/1 C4 C4 A3/.5 C4 | D4/1 D4 ~C4/2 | A3/1 G3/.5 A3 C4/1 A3/.5 G3 | F3/1 F3/.5 G3 ~F3/2 |
       A3/.5 G3 F3 A3 ~G3/1.5 A3/.5 | C4/1 D4/.5 F4 ~C4/2 | G3/1 A3/.5 C4 G3 A3 F3 D3 | C3/2 D3/1 F3 | ~G3/1.5 A3/.5 F3 G3 F3 D3 | C3/4 | *F4+*C4/4`,
      'F2/2 D2 | F2/2 C2 | F2/2 D2 | F2/2 C2 | F2/2 A2 | D2/2 F2 | D2/2 C2 | F2/4 | D2/2 G2 | F2/2 C2 | G2/2 D2 | C2/4 | G2/2 C2 | F2/4'),
    song('送别', '奥德威曲，李叔同填词', 0.78,
      `C4/1 A3/.5 C4 F4/2 | D4/1 F4 ~C4/2 | C4/1 F3/.5 G3 A3/1 G3/.5 F3 | ~G3/4 | C4/1 A3/.5 C4 F4/1.5 E4/.5 | D4/1 F4 ~C4/2 | C4/1 G3/.5 A3 Bb3/1.5 E3/.5 | ~F3/4 |
       D4/1 F4 ~F4/2 | E4/1 D4/.5 E4 F4/2 | D4/.5 E4 F4 D4 D4 C4 A3 F3 | ~G3/4 | C4/1 A3/.5 C4 F4/1.5 E4/.5 | D4/1 F4 ~C4/2 | C4/1 G3/.5 A3 Bb3/1.5 E3/.5 | ~F3/4 | *F4+*A4/4`,
      'F2/2 A2 | D2/2 F2 | F2/2 D2 | C2/4 | F2/2 A2 | D2/2 F2 | C2/2 C2 | F2/4 | D2/2 F2 | C2/2 F2 | D2/2 F2 | C2/4 | F2/2 A2 | D2/2 F2 | C2/2 C2 | F2/4'),
  ]);
}
