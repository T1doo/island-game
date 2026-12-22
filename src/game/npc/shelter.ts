/**
 * Where the islanders go when it rains. Plain data: roofs that stand on the island anyway, with room for one person at
 * every place listed. Found by looking straight down on the built things (render/roofs.ts) and at where people can stand.
 */
export interface Haven {
  /** the middle of what is under the roof; people stand with their back to it and watch the rain */
  mid: [number, number];
  places: [number, number][];
}

export const HAVENS: Haven[] = [
  // under the lifeguards' tower
  { mid: [-60, 208.8], places: [[-60.8, 207.8], [-59.2, 207.7], [-59.1, 209.4], [-60.7, 209.6], [-60, 210.3]] },
  // the thatched tables by the market
  { mid: [31.5, 200.6], places: [[30.4, 200.2], [31.2, 202.2], [32.6, 200.4], [31.5, 199.2]] },
  { mid: [32, 194], places: [[31, 193.5], [32.6, 193.1], [31.2, 195.1]] },
  { mid: [38.5, 197.6], places: [[38.2, 198.9], [39.6, 197.2], [37.4, 197.6]] },
  // the cookhouse of the lodge at the camp
  { mid: [-55, 162], places: [[-56.6, 159.4], [-53.1, 164], [-56.7, 164.6], [-54.2, 159.4], [-56.8, 162]] },
  // the fishermen's shed
  { mid: [245.5, 291], places: [[244.8, 291.9], [246.2, 291.9]] },
  // the clearing: 林风阁, and the well
  { mid: [-95, 106], places: [[-91, 103], [-91, 109], [-98, 108], [-96.5, 102.3]] },
  { mid: [-65.5, 90.4], places: [[-65.9, 91.1], [-65, 91.1]] },
  // 长浪滩
  { mid: [527, 60], places: [[526.4, 61], [527.8, 61]] },
  { mid: [-98.8, -119.8], places: [[-98.3, -119]] },
];

/** Those who have a door or a counter of their own nearby go there instead: a named place (Spots.ts), and what they do at it. */
export const OWN: Record<string, { at: string; do: 'inside' | 'shop' | 'mix' | 'grill' | 'teaShop'; within: number }> = {
  haishen: { at: 'stall:fruit', do: 'shop', within: 60 }, agui: { at: 'stall:grill', do: 'grill', within: 40 }, tang: { at: 'stall:drinks', do: 'mix', within: 40 },
  dapeng: { at: 'stall:fish', do: 'shop', within: 60 }, qiuyi: { at: 'pier:stall', do: 'shop', within: 40 },
  yunpopo: { at: 'teahill:master', do: 'teaShop', within: 75 },
  shitou: { at: 'home:trailTent', do: 'inside', within: 60 }, miduo: { at: 'home:lagoonTent', do: 'inside', within: 60 },
};

/** Places that have a roof already (beginnings of their names). */
export const DRY = ['stall:', 'pavilion:', 'home:', 'pier:stall', 'pier:end', 'bell:rope', 'grove:', 'teahill:master', 'teahill:rack'];
/** Farther than this nobody runs for a roof: they are wet by then anyway. */
export const REACH = 75;
