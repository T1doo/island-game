import type { ItemKind } from '../build/catalog';

/** Where a picture sits in what holds it: its middle and size in metres, in the space of the model; turned by `turn`; `card`: a
 * loose sheet that bends like the cards on the string. `cells`: how much of the picture sheet it gets (see Pictures). */
export interface Slot { x: number; y: number; z: number; w: number; h: number; turn: number; card: boolean; cells: [number, number] }

/** The numbers of tools/blender/home_items.py: PICTURES, LINE, LINE_W, SAG and the card of photo_line(). */
const LINE: [number, number][] = [[-0.56, 0.05], [-0.28, -0.035], [0, 0.02], [0.28, 0.045], [0.56, -0.04]];
const LINE_W = 0.76, SAG = 0.1;
/** the card on the string: width, height, how far its upper edge is over the cord; the photo on it: size, and its middle below the cord */
export const CARD = { w: 0.152, h: 0.186, top: 0.012, side: 0.132, mid: -0.0645 };

const flat = (w: number, h: number, cells: [number, number]): Slot[] => [{ x: 0, y: 0, z: 0.0072, w: w + 0.006, h: h + 0.006, turn: 0, card: false, cells }];
export const SLOTS: Partial<Record<ItemKind, Slot[]>> = {
  frame: flat(0.48, 0.36, [4, 3]),
  frameTall: flat(0.36, 0.48, [3, 4]),
  frameBig: flat(1.12, 0.70, [8, 5]),
  photoLine: LINE.map(([x, turn]) => {
    const t = (x / LINE_W + 1) / 2, y = 0.16 - SAG * 4 * t * (1 - t);
    return { x: x - Math.sin(turn) * CARD.mid, y: y + Math.cos(turn) * CARD.mid, z: 0.0134, w: CARD.side, h: CARD.side, turn, card: true, cells: [2, 2] };
  }),
};
/** The name board of the letter box. */
export const PLATE: Slot = { x: 0, y: 0.805, z: 0.2192, w: 0.3, h: 0.1, turn: 0, card: false, cells: [6, 2] };
