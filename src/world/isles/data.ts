import type { IsleWay } from './ways';

/** The islands off Crescent Bay as tools/terrain/isles.mjs wrote them. Heights are metres above the sea. */
/** `x`: middle of the opening, `half`: half its width at the water */
export interface IsleArch { x: number; half: number; origin: number[]; pos: Float32Array; index: Uint32Array }
export interface IsleSquare { x: number; z: number; h: Float32Array }
export interface IsleData {
  id: string;
  /** [x0, z0, x1, z1] of the ground it brings along */
  box: number[];
  paths: { id: string; pts: number[][] }[];
  /** places on it by name, as [x, y, z] */
  spots: Record<string, number[]>;
  /** heights on the big island's grid, row by row from the north-west corner of the box */
  coarse: Float32Array; w: number; h: number;
  /** the dry parts again, on a grid `sub` times finer: squares of `tile` metres with `n` points a side */
  squares: IsleSquare[];
  /** what the ground is made of, one byte for each pixel of the splat map: sand, path, rock, distance to the shore, shade */
  map: { w: number; h: number; layers: Uint8Array[] };
  arch: IsleArch | null;
}
export interface Isles { isles: IsleData[]; /** the footpaths in stone, once applyIsles has planned them */ ways: IsleWay[]; veg: Record<string, number[]>; cell: number; tile: number; n: number }

interface Head {
  isles: {
    id: string; box: number[]; paths: IsleData['paths']; spots: IsleData['spots'];
    coarse: { at: number; w: number; h: number }; tiles: { x: number; z: number; at: number }[];
    map: { w: number; h: number; at: number[] };
    arch?: { x: number; half: number; origin: number[]; verts: number; tris: number; pos: number; idx: number };
  }[];
  veg: Record<string, number[]>; base: number; sub: number; tile: number;
}

/** Undo pack16 of the baker: differences from a guess, low bytes first, then the high ones. */
function unpack16(b: Uint8Array, at: number, count: number, w: number): Uint16Array {
  const v = new Uint16Array(count);
  for (let k = 0; k < count; k++) {
    const i = k % w, l = i ? v[k - 1] : 0, u = k >= w ? v[k - w] : 0, c = i && k >= w ? v[k - w - 1] : 0;
    const z = b[at + k] | (b[at + count + k] << 8), d = z & 1 ? 65535 - (z >> 1) : z >> 1;
    v[k] = (k < w ? l : i ? l + u - c : u) + d;
  }
  return v;
}

function unpack8(b: Uint8Array, at: number, count: number, w: number): Uint8Array {
  const v = new Uint8Array(count);
  for (let k = 0; k < count; k++) v[k] = b[at + k] + (k % w ? v[k - 1] : k >= w ? v[k - w] : 0);
  return v;
}

/** `rgba`: the pixels of isles.png, which is a parcel of numbers and no picture. */
export function parseIsles(rgba: Uint8ClampedArray): Isles {
  const b = new Uint8Array(rgba.length / 4 * 3);
  for (let i = 0, o = 0; i < rgba.length; i += 4) { b[o++] = rgba[i]; b[o++] = rgba[i + 1]; b[o++] = rgba[i + 2]; }
  const size = b[0] | (b[1] << 8) | (b[2] << 16) | (b[3] << 24), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + size))) as Head, from = 4 + size;
  const metres = (v: Uint16Array) => { const f = new Float32Array(v.length); for (let k = 0; k < f.length; k++) f[k] = v[k] / 400 - 60; return f; };
  const n = Math.round(head.tile / head.base * head.sub) + 1;
  return {
    veg: head.veg, ways: [], cell: head.base / head.sub, tile: head.tile, n,
    isles: head.isles.map((i) => {
      const { w, h, at } = i.coarse, a = i.arch;
      let arch: IsleArch | null = null;
      if (a) {
        const p = unpack16(b, from + a.pos, a.verts * 3, a.verts * 3), pos = new Float32Array(p.length);
        for (let v = 0; v < a.verts; v++) for (let q = 0; q < 3; q++) pos[v * 3 + q] = p[q * a.verts + v] / 256 + a.origin[q];
        arch = { x: a.x, half: a.half, origin: a.origin, pos, index: Uint32Array.from(unpack16(b, from + a.idx, a.tris * 3, a.tris * 3)) };
      }
      return {
        id: i.id, box: i.box, paths: i.paths, spots: i.spots, w, h, arch,
        coarse: metres(unpack16(b, from + at, w * h, w)),
        squares: i.tiles.map((t) => ({ x: t.x, z: t.z, h: metres(unpack16(b, from + t.at, n * n, n)) })),
        map: { w: i.map.w, h: i.map.h, layers: i.map.at.map((o) => unpack8(b, from + o, i.map.w * i.map.h, i.map.w)) },
      };
    }),
  };
}
