/**
 * What somebody says once, at the next talk, after something has happened to the player (see Talk.greeting).
 * `after` is a name in the play store that has to be 1 or more. `|` parts pages, one [mark] in front;
 * changing one means recording it again (tools/voices).
 */
export interface News { who: string; after: string; line: string }

export const NEWS: News[] = [
  { who: 'agui', after: 'roast.perfect', line: '[笑]听说你自己烤出了一条两面金黄的？|[点]行啊，往后咱们算半个同行。' },
  { who: 'dapeng', after: 'fish.freed', line: '[点]我看见你把鱼放回去了。|小的放，大的留，海就不会空。你懂行。' },
  { who: 'chenbo', after: 'trade.visits', line: '[想]滩头那条红帆船，你去瞧过了？|[笑]那个老罗，我年轻时在南边的港口就见过他。胡子比现在黑。' },
];
