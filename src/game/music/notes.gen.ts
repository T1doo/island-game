/** Written by tools/audio/build_music.py: the recorded notes of each instrument (MIDI keys), one to a slot of `slot` seconds; `loops`: seconds after the attack between which a note can go round. */
export interface Notes { slot: number; keys: number[]; loops?: [number, number][] }
export const NOTES: Record<string, Notes> = {
  "guitar": {"slot": 3.6, "keys": [40, 43, 46, 52, 55, 58, 61, 64, 67, 70, 73, 76, 79]},
  "harmonica": {"slot": 3.0, "keys": [60, 64, 68, 72, 76, 80, 84, 88], "loops": [[1.6323, 2.5646], [1.6102, 2.5204], [1.6224, 2.5449], [1.6226, 2.5451], [1.6301, 2.5603], [1.6318, 2.5637], [1.633, 2.5661], [1.6339, 2.5677]]},
  "marimba": {"slot": 2.0, "keys": [48, 52, 56, 60, 64, 68, 72, 76, 80, 84, 88]},
  "pan": {"slot": 2.2, "keys": [60, 63, 66, 69, 72, 75, 78, 81, 84, 87]},
  "ukulele": {"slot": 2.6, "keys": [60, 64, 67, 68, 69, 70, 71, 74, 77, 80]}
};
