/**
 * New Year's nights: 31 December to 3 January by the clock of the player's own device. Settled once when the game starts,
 * because the raft, the lanterns and the residents' evening are laid out then. `?newyear` in the address has them on any day.
 */
export interface NewYearNights { on: boolean; /** the year that is greeted */ year: number }

export function newYearNights(now = new Date(), asked = false): NewYearNights {
  const month = now.getMonth(), day = now.getDate(), eve = month === 11 && day === 31;
  return { on: asked || eve || (month === 0 && day <= 3), year: now.getFullYear() + (month === 11 ? 1 : 0) };
}

const params = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
export const NEW_YEAR: NewYearNights = newYearNights(new Date(), !!params?.has('newyear'));
