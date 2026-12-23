/** Written by tools/audio/build_music.py: the recorded notes of each instrument (MIDI keys), one to a slot of `slot` seconds; `loops`: seconds after the attack between which a note can go round. */
export interface Notes { slot: number; keys: number[]; loops?: [number, number][] }
export const NOTES: Record<string, Notes> = {
  "bells": {"slot": 4.0, "keys": [43, 49, 55, 61, 67, 73, 79, 85, 91]},
  "dizi": {"slot": 3.4, "keys": [76, 84, 88], "loops": [[1.3314, 2.2128], [1.3005, 2.1511], [1.2666, 2.0832]]},
  "erhu": {"slot": 3.4, "keys": [62, 72, 77], "loops": [[1.5808, 2.5616], [0.8646, 1.3292], [1.5262, 2.4524]]},
  "guitar": {"slot": 3.6, "keys": [40, 43, 46, 52, 55, 58, 61, 64, 67, 70, 73, 76, 79]},
  "harmonica": {"slot": 3.0, "keys": [60, 64, 68, 72, 76, 80, 84, 88], "loops": [[1.6323, 2.5646], [1.6102, 2.5204], [1.6224, 2.5449], [1.6226, 2.5451], [1.6301, 2.5603], [1.6318, 2.5637], [1.633, 2.5661], [1.6339, 2.5677]]},
  "marimba": {"slot": 2.0, "keys": [48, 52, 56, 60, 64, 68, 72, 76, 80, 84, 88]},
  "pan": {"slot": 2.2, "keys": [60, 63, 66, 69, 72, 75, 78, 81, 84, 87]},
  "pipa": {"slot": 1.9, "keys": [48, 57, 62, 66, 69]},
  "ukulele": {"slot": 2.6, "keys": [60, 64, 67, 68, 69, 70, 71, 74, 77, 80]}
};
