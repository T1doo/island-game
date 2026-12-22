/**
 * What somebody says once, at the next talk, after something has happened to the player (see Talk.greeting).
 * `after` is a name in the play store that has to be 1 or more. `|` parts pages, one [mark] in front;
 * changing one means recording it again (tools/voices).
 */
export interface News { who: string; after: string; line: string }

export const NEWS: News[] = [
  { who: 'yuer', after: 'hat.walks', line: '[笑]你也看见了对不对？草帽自己会走路！|[摇]大人们还说是风吹的，我就知道不是！' },
  { who: 'daliu', after: 'hat.walks', line: '[想]那天我在塔上，看见你跟着一顶草帽走了老远。|[笑]放心，我谁也没告诉。' },
];
