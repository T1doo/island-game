import { write } from '../play/pianoSongs';

/**
 * The tunes of the instruments one can pick up and play: folk songs and old pieces that belong to everybody. A tune is its melody and
 * its chords; each instrument makes its own arrangement of them (fretted.ts, mallets.ts), so every tune can be had on every one.
 */
export interface Tune {
  id: string; name: string; by: string;
  /** seconds to the beat, beats to the bar, and beats before the first full bar */
  beat: number; bar: number; upbeat: number;
  /** how it is accompanied: broken chords under the melody, or struck ones */
  way: 'pick' | 'strum';
  melody: { at: number; len: number; key: number }[];
  chords: { at: number; len: number; name: string }[];
  length: number;
}

function chordsOf(text: string, each: number, from: number): Tune['chords'] {
  const out: Tune['chords'] = [];
  let at = from;
  for (const token of text.split(/\s+/)) {
    if (!token || token === '|') continue;
    const [name, l] = token.split('/'), len = l ? Number(l) : each;
    out.push({ at, len, name }); at += len;
  }
  return out;
}

function tune(id: string, name: string, by: string, o: { beat: number; bar: number; upbeat?: number; way?: 'pick' | 'strum' }, melody: string, chords: string): Tune {
  const m = write(melody, 'R', 1).map(({ at, len, key }) => ({ at, len, key })), last = m[m.length - 1];
  return { id, name, by, beat: o.beat, bar: o.bar, upbeat: o.upbeat ?? 0, way: o.way ?? 'pick', melody: m, chords: chordsOf(chords, o.bar, o.upbeat ?? 0), length: last.at + last.len };
}

const TWINKLE = 'C4/1 C4 G4 G4 | A4 A4 G4/2 | F4/1 F4 E4 E4 | D4 D4 C4/2 |', SUSANNA = 'E4/1 G4 G4/1.5 A4/.5 | G4/1 E4 C4/1.5 D4/.5 |', JINGLE = 'E4/1 E4 E4/2 | E4/1 E4 E4/2 | E4/1 G4 C4/1.5 D4/.5 | E4/4 | F4/1 F4 F4/1.5 F4/.5 | F4/1 E4 E4 E4/.5 E4 |';
const JOY = 'E4/1 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 |', JOY2 = `${JOY} D4/1.5 C4/.5 C4/2 |`, SLEEVES = 'E5/1.5 F5/.5 E5/1 | D5/2 B4/1 | G4/1.5 A4/.5 B4/1 |', SLEEVES2 = 'G5/3 | G5/1.5 F#5/.5 E5/1 | D5/2 B4/1 | G4/1.5 A4/.5 B4/1 |';

let all: Record<string, Tune> | null = null;
export function tunes(): Record<string, Tune> {
  if (all) return all;
  const list = [
    tune('twinkle', '小星星', '法国民歌', { beat: 0.56, bar: 4 }, `${TWINKLE} G4/1 G4 F4 F4 | E4 E4 D4/2 | G4/1 G4 F4 F4 | E4 E4 D4/2 | ${TWINKLE}`,
      'C | F/2 C/2 | F/2 C/2 | G7/2 C/2 | C/2 F/2 | C/2 G7/2 | C/2 F/2 | C/2 G7/2 | C | F/2 C/2 | F/2 C/2 | G7/2 C/2'),
    tune('susanna', '哦，苏珊娜', '福斯特', { beat: 0.36, bar: 4, upbeat: 1, way: 'strum' },
      `C4/.5 D4 | ${SUSANNA} E4/1 E4 D4 C4 | D4/3 C4/.5 D4 | ${SUSANNA} E4/1 E4 D4 D4 | C4/4 | F4/2 F4 | A4/1 A4/2 A4/1 | G4 G4 E4 C4 | D4/3 C4/.5 D4 | ${SUSANNA} E4/1 E4 D4 D4 | C4/4`,
      'C | C | C | G7 | C | C | C/2 G7/2 | C | F | F | C | G7 | C | C | C/2 G7/2 | C'),
    tune('jingle', '铃儿响叮当', '皮尔庞特', { beat: 0.34, bar: 4, way: 'strum' }, `${JINGLE} E4/1 D4 D4 E4 | D4/2 G4/2 | ${JINGLE} G4/1 G4 F4 D4 | C4/4`,
      'C | C | C | C | F | C | D7 | G7 | C | C | C | C | F | C | G7 | C'),
    tune('saints', '圣者的行进', '美国民歌', { beat: 0.38, bar: 4, upbeat: 3, way: 'strum' },
      'C4/1 E4 F4 | G4/4 | r/1 C4 E4 F4 | G4/4 | r/1 C4 E4 F4 | G4/2 E4 | C4 E4 | D4/4 | r/1 E4 E4 D4 | C4/3 C4/1 | E4/2 G4/1 G4 | F4/4 | r/2 E4/1 F4 | G4/2 E4 | C4 D4 | C4/4',
      'C | C | C | C | C | C | G7 | G7 | C | C7 | F | F | C | C/2 G7/2 | C'),
    tune('joy', '欢乐颂', '贝多芬', { beat: 0.46, bar: 4 }, `${JOY} E4/1.5 D4/.5 D4/2 | ${JOY2} D4/1 D4 E4 C4 | D4 E4/.5 F4 E4/1 C4 | D4 E4/.5 F4 E4/1 D4 | C4 D4 G4/2 | ${JOY2}`,
      'C | G7 | C | G7 | C | G7 | C | G7/2 C/2 | G7 | G7/2 C/2 | G7/2 E7/2 | Am/1 D7/1 G7/2 | C | G7 | C | G7/2 C/2'),
    tune('river', '红河谷', '北美民歌', { beat: 0.6, bar: 4, upbeat: 1, way: 'pick' },
      `D4/.5 G4 | B4/1 B4/.5 B4 B4/1 A4/.5 B4 | A4/1 G4/3 | B4/.5 B4 B4/1 G4/.5 B4 D5/1 | C5/.5 B4 A4/3 | D5/.5 C5 B4/1 B4/.5 A4 G4/1 | A4/.5 B4 D5/1 C5/2 | E4/.5 E4 D4/1 F#4/.5 G4 A4/1 | B4/.5 A4 G4/3`,
      'G | D7/1 G/3 | G | D7 | G/3 G7/1 | G7/2 C/2 | C/1 D7/3 | D7/1 G/3'),
    tune('auld', '友谊地久天长', '苏格兰民歌', { beat: 0.62, bar: 4, upbeat: 1, way: 'pick' },
      `C4/1 | F4/1.5 F4/.5 F4/1 A4 | G4/1.5 F4/.5 G4/1 A4 | F4/1.5 F4/.5 A4/1 C5 | D5/3 D5/1 | C5/1.5 A4/.5 A4/1 F4 | G4/1.5 F4/.5 G4/1 A4 | F4/1.5 D4/.5 D4/1 C4 | F4/3 D5/1 |
       C5/1.5 A4/.5 A4/1 F4 | G4/1.5 F4/.5 G4/1 D5 | C5/1.5 A4/.5 A4/1 C5 | D5/3 D5/1 | C5/1.5 A4/.5 A4/1 F4 | G4/1.5 F4/.5 G4/1 A4 | F4/1.5 D4/.5 D4/1 C4 | F4/3`,
      'F | C7 | F | Bb | F | C7 | Dm/2 C7/2 | F | F | C7 | F | Bb | F | C7 | Dm/2 C7/2 | F'),
    tune('farewell', '送别', '奥德威曲', { beat: 0.68, bar: 4, way: 'pick' },
      `G4/1 E4/.5 G4 C5/2 | A4/1 C5 G4/2 | G4/1 C4/.5 D4 E4/1 D4/.5 C4 | D4/4 | G4/1 E4/.5 G4 C5/1.5 B4/.5 | A4/1 C5 G4/2 | G4/1 D4/.5 E4 F4/1.5 B3/.5 | C4/4 |
       A4/1 C5 C5/2 | B4/1 A4/.5 B4 C5/2 | A4/.5 B4 C5 A4 A4 G4 E4 C4 | D4/4 | G4/1 E4/.5 G4 C5/1.5 B4/.5 | A4/1 C5 G4/2 | G4/1 D4/.5 E4 F4/1.5 B3/.5 | C4/4`,
      'C | F/2 C/2 | C | G7 | C | F/2 C/2 | G7 | C | F | G7/2 C/2 | F/2 C/2 | G7 | C | F/2 C/2 | G7 | C'),
    tune('sleeves', '绿袖子', '英国民歌', { beat: 0.44, bar: 3, upbeat: 1, way: 'pick' },
      `A4/1 | C5/2 D5/1 | ${SLEEVES} C5/2 A4/1 | A4/1.5 G#4/.5 A4/1 | B4/2 G#4/1 | E4/2 A4/1 | C5/2 D5/1 | ${SLEEVES} C5/1.5 B4/.5 A4/1 | G#4/1.5 F#4/.5 G#4/1 | A4/3 | A4/3 |
       ${SLEEVES2} C5/2 A4/1 | A4/1.5 G#4/.5 A4/1 | B4/2 G#4/1 | E4/3 | ${SLEEVES2} C5/1.5 B4/.5 A4/1 | G#4/1.5 F#4/.5 G#4/1 | A4/3 | A4/3`,
      'Am | Am | G | G | Am | Am | E | E | Am | Am | G | G | Am | E | Am | Am | C | C | G | G | Am | Am | E | E | C | C | G | G | Am | E | Am | Am'),
    tune('fair', '斯卡布罗集市', '英国民歌', { beat: 0.5, bar: 3, way: 'pick' },
      'D4/2 D4/1 | A4/.5 A4/1.5 A4/1 | E4/1.5 F4/.5 E4/1 | D4/3 | r/1 A4 C5 | D5/2 C5/1 | A4 B4 G4 | A4/2 D5/1 | D5/2 D5/1 | C5/2 A4/1 | A4 G4 F4 | E4/3 | D4/2 A4/1 | G4/2 F4/1 | E4 D4 C4 | D4/3',
      'Dm | Dm | Am | Dm | Am | Dm | Dm/1 G/2 | Dm | Dm | Am | Dm | Am | Dm | Am | Am | Dm'),
    tune('jasmine', '茉莉花', '江苏民歌', { beat: 0.62, bar: 4, way: 'pick' },
      `E4/1 E4/.5 G4 A4 C5 C5 A4 | G4/1 G4/.5 A4 G4/2 | E4/1 E4/.5 G4 A4 C5 C5 A4 | G4/1 G4/.5 A4 G4/2 | G4/1 G4 G4 E4/.5 G4 | A4/1 A4 G4/2 | E4/1 D4/.5 E4 G4/1 E4/.5 D4 | C4/1 C4/.5 D4 C4/2 |
       E4/.5 D4 C4 E4 D4/1.5 E4/.5 | G4/1 A4/.5 C5 G4/2 | D4/1 E4/.5 G4 D4 E4 C4 A3 | G3/2 A3/1 C4 | D4/1.5 E4/.5 C4 D4 C4 A3 | G3/4`,
      'C | C | C | C | C | F/2 C/2 | C/2 G7/2 | C | C/2 G7/2 | C | G7/2 Am/2 | C | G7/2 Am/2 | C'),
    // the next four after the collection of Chinese folk songs in the Essen archive (HAN1 513, 501, 509, 515)
    tune('bamboo', '紫竹调', '江苏民歌', { beat: 0.84, bar: 2 },
      `G4/.75 A4/.25 C5/.5 D5 | A4/.5 G4 E4/1 | G4/.5 D4 E4 G4 | G4/.5 C4/1.5 | E4/.5 G4 E4 G4 | D4/.25 E4 D4 C4 C4/1 | C4/.5 G3/1.5 | D5/.5 D5/.25 C5 A4 G4 E4/.5 | G4/2 | E4/.375 G4/.125 E4/.25 G4 A4 G4 A4 C5 | G4/2 |
       G4/.75 A4/.25 C5/.5 D5 | A4/.5 G4 G4/.25 E4 D4/.5 | G4/.5 D4 E4 G4 | G4/.5 C4/1.5 | C4/.75 A3/.25 G4/.5 G4/.25 E4 | D4/.25 E4 D4 C4 D4/1 | E4/.5 E4/.25 G4 G4/.5 A3 | C4/.75 D4/.25 B3 A3 G3/.5 | A3/2 |
       C4/.75 A3/.25 G4/.5 G4/.25 E4 | D4/.25 E4 D4 C4 D4/1 | A4/.5 C5 A4/.25 C5/.75 | D5/1 C5/.5 C5/.25 G4 | A4/.5 D5 D5/.25 C5 A4/.5 | G4/2`,
      'C | C | C | C | C | C | C | G | C | C | C | C | Dm | C | C | C | G | C | C | Am | C | G | F | G | Dm | C'),
    tune('cowherd', '小放牛', '河北民歌', { beat: 0.72, bar: 2 },
      `G4/.5 E4 G4/1 | r/.5 A4/1 G4/.5 | E4/.75 G4/.25 A4/.5 C5 | G4/.5 E4 D4/1 | G4/.5 E4 G4/.75 E4/.25 | D4/.5 G4 E4 D4 | C4/.5 D4 C4 A3 | G3/1.5 A3/.5 | C4/.5 A3 C4/1 | r/.5 A4/1 G4/.5 | E4/.75 G4/.25 A4/.5 C5 | G4/.5 E4 D4/1 |
       G4/.5 E4 G4/.75 E4/.25 | D4/.5 G4 E4 D4 | C4/.75 D4/.25 E4/.5 G4 | D4/.5 C4 A3 C4 | G3/2 | G4/.5 E4 G4/.75 E4/.25 | D4/.5 G4 E4 D4 | C4/.75 D4/.25 E4/.5 G4 | D4/.5 C4 A3 C4 | G3/2`,
      'C | Am | C | G | C | G | Am | C | Am | Am | C | G | C | G | C | Am | C | C | G | C | Am | C'),
    tune('drum', '凤阳花鼓', '安徽民歌', { beat: 0.56, bar: 4 },
      `G4/.5 E4 D4 E4 G4/2 | E4/.5 G4 A4 C5 G4/2 | G4/.5 G4/1 C5/.5 A4/1 G4/.5 E4 | D4/.5 G4 E4 D4 C4/2 | C4/.5 C4/1 A3/.5 G4/1 G4/.5 E4 | D4/.5 D4 D4 E4 G4/2 | G4/.5 G4/1 C5/.5 A4/1 G4/.5 E4 | D4/.5 G4 E4 D4 C4/2 |
       G4/1 G4/.25 E4 D4/.5 C4 D4 E4 G4 | D4/.5 C4 A3 D4 C4/2 | G4/1 E4/.5 D4 C4 A3 C4/1 | G4/1 E4/.5 D4 C4 A3 C4/1 | G4/1 E4/.5 r G4/1 E4/.5 r | G4/.5 C4 G4 C4 C4 A3 C4/1 | C4/.5 C4 C4 A3 C4/2`,
      'C | C | C | C | C | G | C | C | C | Am/2 C/2 | C | C | C | C | Am/2 C/2'),
    tune('seasons', '孟姜女', '江苏民歌', { beat: 1.0, bar: 2 },
      `C4/.25 A3 C4/1 D4/.5 | E4/.25 G4 E4 D4 E4/1 | G4/.5 A4/.25 G4 E4 D4 E4 C4 | D4/2 | G4/.5 G4 E4/.375 G4/.125 E4/.25 D4 | C4/.25 A3 C4 D4 E4/.75 G4/.25 | D4/.25 E4 D4 C4 A3 G3 A3 C4 | G3/2 |
       A3/.25 C4 G3 A3 C4/1 | D4/.25 E4 C4 D4 E4/1 | G4/.5 E4/.25 D4 C4/.375 D4/.125 E4/.25 G4 | D4/.25 C4 A3/1.5 | A3/.25 C4 D4 E4 C4 D4 B3 A3 | G3/.25 E3 G3 A3 C4/.75 E4/.25 | D4/.25 E4 D4 C4 A3 G3 C4 A3 | G3/2`,
      'C | C | C | G | C | C | C | C | Am | C | C | Am | Am | C | C | C'),
  ];
  return (all = Object.fromEntries(list.map((t) => [t.id, t])));
}

/** 'Am' moved by so many half steps. */
export function moved(chord: string, by: number): string {
  const m = /^([A-G][#b]?)(.*)$/.exec(chord)!, names = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'], flat: Record<string, string> = { Db: 'C#', 'D#': 'Eb', Gb: 'F#', 'G#': 'Ab', 'A#': 'Bb' };
  return names[(((names.indexOf(flat[m[1]] ?? m[1]) + by) % 12) + 12) % 12] + m[2];
}
const TONES: Record<string, number[]> = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10] };
/** The root (0 to 11) and the notes of a chord above it. */
export function tones(chord: string): { root: number; steps: number[] } {
  const m = /^([A-G][#b]?)(.*)$/.exec(moved(chord, 0))!;
  return { root: ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'].indexOf(m[1]), steps: TONES[m[2]] ?? TONES[''] };
}
