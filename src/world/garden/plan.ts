/**
 * 半亩园, the kitchen garden and orchard below the road to 长浪滩, as numbers. Laid out along the island's own axes: `X` to the
 * east, `Z` to the south, metres from MID. Two level terraces with a dry-stone wall and steps between them: vegetables above,
 * fruit trees below. The models of tools/blender/wood_garden.py and garden_plants.py repeat BED, SPOTS and PICKS: change both.
 */
export const MID = { x: 256, z: 37 } as const;
export const at = (X: number, Z: number): [number, number] => [MID.x + X, MID.z + Z];

/** Heights of the two terraces, and how far they reach. */
export const TOP = 19.4, LOW = 17.5;
export const UPPER = { x: 15.4, z0: -18.2, z1: 0.6 } as const;
export const LOWER = { x: 18.4, z0: 0.6, z1: 20.6 } as const;
/** The wall: its face, half its length, how far the walk along it goes back, and the breast wall on its edge. */
export const WALL = { z: 0.6, x: 16.6, walk: -1.45, thick: 0.44, rail: 0.44 } as const;
/** The steps down through it: half their width, how many, how deep. */
export const STEPS = { half: 1.05, n: 10, going: 0.31 } as const;
/** The gate in the north fence; the way in from the road ends here. */
export const GATE = { z: -18.2, half: 1.0 } as const;

/** The beds: half their length (along X), half their width, height of the soil, and their middles. */
export const BED = { lx: 2.1, lz: 0.66, soil: 0.26 } as const;
export const BEDS: readonly (readonly [number, number])[] = [-15.3, -12.5, -9.7, -6.9].flatMap((Z) => [[-3.75, Z], [3.75, Z]] as const);

export const SHED = { x: -11.9, z: -13.6, yaw: Math.PI / 2 } as const;
export const TROUGH = { x: -11.4, z: -6.6, yaw: Math.PI / 2 } as const;
export const STOVE = { x: 11.9, z: -13.4, yaw: -Math.PI / 2 } as const;
export const ARBOUR = { x: 11, z: -5.6, yaw: 0 } as const;
export const SCARE = { x: 7.35, z: -10.9 } as const;
export const HIVES = { x: -16.2, z: 18.4, yaw: 2.4 } as const;

export type FruitTree = 'orange' | 'mango' | 'lychee';
export const TREES: readonly { kind: FruitTree; x: number; z: number; yaw: number; size: number }[] = [
  { kind: 'mango', x: -14.6, z: 7.6, yaw: 0.4, size: 1.04 }, { kind: 'mango', x: -9, z: 8.2, yaw: 2.3, size: 0.95 }, { kind: 'mango', x: -14.2, z: 13.9, yaw: 4.1, size: 0.93 }, { kind: 'mango', x: -8.8, z: 14.4, yaw: 5.6, size: 1.05 },
  { kind: 'orange', x: -3.9, z: 8, yaw: 1.2, size: 1 }, { kind: 'orange', x: 3.9, z: 7.8, yaw: 3.5, size: 1.06 }, { kind: 'orange', x: -4, z: 14.2, yaw: 5, size: 1.03 }, { kind: 'orange', x: 4, z: 14, yaw: 0.2, size: 0.95 },
  { kind: 'lychee', x: 9, z: 8.2, yaw: 2.8, size: 1.04 }, { kind: 'lychee', x: 14.7, z: 7.6, yaw: 0.9, size: 0.96 }, { kind: 'lychee', x: 8.9, z: 14.3, yaw: 4.4, size: 0.95 }, { kind: 'lychee', x: 14.3, z: 13.8, yaw: 1.7, size: 1.04 },
];
/** Fruit that hangs low enough to be picked, in the tree's own axes: angle, distance from the trunk, height of the stalk. */
export const PICKS: Record<FruitTree, readonly (readonly [number, number, number])[]> = {
  orange: [[0.2, 1.42, 1.78], [1.3, 1.5, 1.66], [2.35, 1.38, 1.84], [3.5, 1.48, 1.72], [4.5, 1.4, 1.8], [5.45, 1.5, 1.68]],
  mango: [[0.5, 1.75, 1.92], [1.75, 1.65, 1.8], [2.9, 1.8, 1.9], [4.15, 1.7, 1.84], [5.4, 1.78, 1.94]],
  lychee: [[0.1, 1.62, 1.86], [1.2, 1.7, 1.76], [2.4, 1.58, 1.9], [3.5, 1.7, 1.78], [4.6, 1.6, 1.88], [5.6, 1.68, 1.8]],
};

/** The round place with the stone table at the end of the orchard. */
export const REST = { x: 0, z: 18.1, r: 2 } as const;
