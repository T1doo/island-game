/**
 * What somebody says once, at the next talk, after something has happened to the player (see Talk.greeting).
 * `after` is a name in the play store that has to be 1 or more. `|` parts pages, one [mark] in front;
 * changing one means recording it again (tools/voices).
 */
export interface News { who: string; after: string; line: string }

export const NEWS: News[] = [
];
