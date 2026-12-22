import type { Note } from '../play/Synth';

/**
 * Three little tunes for the beach radios, written for this game and played by the synthesiser a bar at a time.
 * Melodies are eighth notes, one character each: digits and letters are steps of the scale from the tonic up, `.` rests,
 * `-` holds the note before it.
 */
export interface Tune { name: string; bpm: number; root: number; scale: number[]; chords: number[][]; lead: string[]; style: 'reggae' | 'hula' | 'night' }

const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];
export const TUNES: Tune[] = [
  {
    name: '海风慢拍', bpm: 88, root: 60, scale: MAJOR, style: 'reggae', chords: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]],
    lead: ['4.4-2.0.', '5.5-4.2.', '3.5-7-5.', '4-3-1...', '7.7-5.4.', '5-4-2-0.', '3.3.5.7.', '6-4-7...'],
  },
  {
    name: '草裙小调', bpm: 104, root: 55, scale: MAJOR, style: 'hula', chords: [[0, 4, 7], [0, 4, 7], [7, 11, 14], [0, 4, 7], [5, 9, 12], [0, 4, 7], [7, 11, 14], [0, 4, 7]],
    lead: ['7---9---', '8-7-5-4-', '6---8---', '7-----..', '9---c---', '9-7-4---', '8-6-4-6-', '7-----..'],
  },
  {
    name: '夜潮', bpm: 72, root: 57, scale: MINOR, style: 'night', chords: [[0, 3, 7, 10], [5, 8, 12], [8, 12, 15], [7, 10, 14]],
    lead: ['7...9.8.', '7---5...', '4...5.7.', '6-----..', '9...b.9.', '8---7...', '5.7.9.7.', '7-----..'],
  },
];

const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

/** The notes of one bar, timed from its beginning, and how long the bar lasts. */
export function bar(tune: Tune, n: number): { notes: Note[]; seconds: number } {
  const e = 30 / tune.bpm, notes: Note[] = [], chord = tune.chords[n % tune.chords.length], lead = tune.lead[n % tune.lead.length];
  const step = (c: string) => { const k = parseInt(c, 16); return tune.root + 12 * Math.floor(k / 7) + tune.scale[k % 7]; };
  const strum = (at: number, v: number, d: number) => chord.forEach((c, i) => notes.push({ at: at + i * 0.012, f: hz(tune.root + c), v, d, wave: 'triangle' }));
  for (let i = 0; i < 8; i++) {
    const c = lead[i];
    if (c === '.' || c === '-') continue;
    let long = 1;
    while (lead[i + long] === '-') long++;
    const f = hz(step(c) + (tune.style === 'hula' ? 0 : 12));
    if (tune.style === 'hula') notes.push({ at: i * e, f: f * 0.985, glide: f, v: 0.5, d: e * long * 1.25, wave: 'sine', soft: true }, { at: i * e, f: f * 2, v: 0.09, d: e * long, wave: 'sine', soft: true });
    else notes.push({ at: i * e, f, v: tune.style === 'night' ? 0.32 : 0.36, d: e * long + 0.22, wave: tune.style === 'night' ? 'sine' : 'triangle' }, { at: i * e, f: f * 3, v: 0.05, d: 0.09, wave: 'sine' });
  }
  const low = tune.root - 12 + chord[0] - (chord[0] > 6 ? 12 : 0);
  if (tune.style === 'reggae') {
    for (const i of [1, 3, 5, 7]) strum(i * e, 0.13, 0.13);
    for (const [i, n2] of [[0, 0], [3, 7], [4, 0], [6, 7]]) notes.push({ at: i * e, f: hz(low + n2), v: 0.5, d: e * 1.5, wave: 'sine' });
    for (let i = 0; i < 8; i++) notes.push({ at: i * e, f: 0, v: i % 2 ? 0.1 : 0.05, d: 0.04 });
  } else if (tune.style === 'hula') {
    for (const [i, v] of [[0, 0.12], [2, 0.09], [3, 0.07], [5, 0.09], [6, 0.12], [7, 0.07]]) strum(i * e, v, 0.2);
    for (const [i, n2] of [[0, 0], [4, 7]]) notes.push({ at: i * e, f: hz(low + n2), v: 0.45, d: e * 3, wave: 'sine' });
  } else {
    for (let i = 0; i < 8; i++) notes.push({ at: i * e, f: hz(tune.root + chord[[0, 1, 2, 1][i % 4] % chord.length] + (i > 3 ? 12 : 0)), v: 0.12, d: 0.7, wave: 'triangle' });
    notes.push({ at: 0, f: hz(low), v: 0.42, d: e * 7, wave: 'sine', soft: true });
    for (const i of [2, 6]) notes.push({ at: i * e, f: 0, v: 0.06, d: 0.09 });
  }
  return { notes, seconds: e * 8 };
}
