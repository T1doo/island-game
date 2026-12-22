/**
 * New Year's nights: 31 December to 3 January by the clock of the player's own device. Whether it is one of them is
 * settled once when the game starts, because the raft, the lanterns and the residents' evening are laid out then.
 * `?newyear` in the address has them on any day.
 */
const now = new Date(), asked = typeof location !== 'undefined' && new URLSearchParams(location.search).has('newyear');
const eve = (d: Date): boolean => d.getMonth() === 11 && d.getDate() === 31;

export const NEW_YEAR = {
  on: asked || eve(now) || (now.getMonth() === 0 && now.getDate() <= 3),
  /** the year that is greeted */
  year: now.getFullYear() + (now.getMonth() === 11 ? 1 : 0),
  /** is it still the old year? (it may end while the game is running) */
  get eve(): boolean { return new Date().getMonth() === 11; },
  /** the last evening itself, when midnight on the island is to be the real one */
  get real(): boolean { return eve(new Date()); },
};
