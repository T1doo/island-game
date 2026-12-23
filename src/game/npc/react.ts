/**
 * How residents answer what the player does for others to see (Player.emote, from the action wheel): a wave for a wave,
 * applause for a somersault, company for a dance. Names are clip names.
 */
export interface Reaction {
  /** one of these; those who stand in a row do not all do the same */
  clips: readonly string[];
  /** how long the clip goes on, seconds; left out: once through */
  hold?: number;
  /** how many join in at the most, the nearest first */
  many: number;
  /** how far it is noticed */
  near: number;
  /** one of them says one of these (COMMON) */
  says?: 'bravo' | 'worry' | 'thanks';
  /** goes on for as long as the player is at it */
  along?: boolean;
}

const HELLO = { many: 3, near: 8 }, WATCH = { many: 5, near: 11 };
export const REACTIONS: Record<string, Reaction> = {
  wave: { clips: ['wave'], ...HELLO }, e_beckon: { clips: ['yes', 'wave'], ...HELLO, many: 1 }, e_salute: { clips: ['e_salute'], ...HELLO, many: 2 }, n_bow: { clips: ['n_bow'], ...HELLO, many: 2, says: 'thanks' },
  e_thumbs: { clips: ['e_thumbs', 'n_bow'], ...HELLO, many: 2 }, e_kiss: { clips: ['n_heart', 'n_laugh'], ...HELLO, many: 2 }, n_heart: { clips: ['n_heart'], ...HELLO, many: 2 }, n_vee: { clips: ['n_vee', 'e_thumbs'], ...HELLO },
  n_laugh: { clips: ['n_laugh'], ...HELLO }, e_clap: { clips: ['e_clap'], hold: 2.6, ...WATCH }, cheer: { clips: ['cheer', 'e_clap'], hold: 2.4, ...WATCH }, e_surprise: { clips: ['e_surprise', 'n_think'], ...HELLO },
  e_shrug: { clips: ['e_shrug'], ...HELLO, many: 1 }, e_facepalm: { clips: ['n_laugh'], ...HELLO, many: 2 }, e_stomp: { clips: ['n_think', 'e_shrug'], ...HELLO, many: 2 }, e_cry: { clips: ['n_think', 'n_heart'], ...HELLO, many: 2, says: 'worry' },
  e_cartwheel: { clips: ['e_clap', 'e_thumbs'], hold: 2.6, ...WATCH, says: 'bravo' }, e_backflip: { clips: ['e_clap', 'cheer'], hold: 2.8, ...WATCH, says: 'bravo' }, e_handstand: { clips: ['e_clap', 'e_thumbs'], hold: 2.6, ...WATCH, says: 'bravo' },
  e_pushup: { clips: ['e_thumbs'], ...HELLO, many: 2 }, e_jacks: { clips: ['e_jacks'], ...WATCH, many: 2, along: true }, n_taichi: { clips: ['n_taichi'], ...WATCH, many: 2, along: true },
  // music on an instrument: they sway to it, and clap when the piece is over (src/game/music/Music.ts)
  playing: { clips: ['n_groove'], hold: 7.6, ...WATCH, many: 4 }, played: { clips: ['e_clap', 'cheer', 'e_clap', 'n_heart'], hold: 3, ...WATCH, says: 'bravo' },
  dance: { clips: ['dance', 'e_clap', 'dance', 'n_groove'], ...WATCH, along: true },
};
