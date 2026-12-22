import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/** One 16 m block of the rock surface. Positions are whole numbers of `unit` metres from `origin`. */
export interface CaveChunk {
  origin: [number, number, number]; nv: number;
  /** x, y, z, openness (0..32767) */
  pos: Int16Array;
  /** normal (-127..127), daylight (0..127) */
  nrm: Int8Array;
  /** baked light: square root of (light / 8), r g b; spare */
  col: Uint8Array;
  idx: Uint16Array;
}
/** A block of the cave's distance field round a mouth (128 = on the rock, 64 steps to the metre). */
export interface CaveHole { id: string; chunk: [number, number]; origin: [number, number, number]; size: [number, number, number]; n: [number, number, number]; centre: [number, number, number]; area: number; vol: Uint8Array }
export interface CaveLadder { id: string; foot: [number, number, number]; head: [number, number, number]; exit: [number, number, number]; side?: number }

/** public/data/cave.dat, as written by tools/cave/bake.mjs. */
export interface CaveData {
  unit: number;
  chunks: CaveChunk[];
  holes: CaveHole[];
  /** x, y, z of the bracket on the wall, then the direction (x, z) it points into the passage */
  torches: number[];
  /** clusters: x, y, z, size, hue, and the direction they grow in */
  crystals: number[];
  /** giant crystals: x, y, z of the root, direction, length, radius, hue */
  beams: number[];
  /** glowing mushrooms: x, y, z, size, hue */
  fungi: number[];
  /** x, y, z */
  worms: number[];
  /** dripstone, pools, rubble and roots: FORM_STRIDE numbers each, see formtable.ts */
  forms: number[];
  /** how the wall behind each flow of stone runs (millimetres), and the light on it (as in `col`, then daylight): see SKIN in formtable.ts */
  skins: { depth: Int16Array; light: Uint8Array };
  /** how the ground runs under each rock and heap of rubble, in the order of `forms`: its rise per metre along x and along z */
  leans: number[];
  /** old pictures: x, y, z on the wall, direction (x, z) into the passage, width, which */
  murals: number[];
  ladders: CaveLadder[];
  /** x, y, z, r, g, b, reach of full strength, reach */
  lights: number[];
}

interface Slice { 0: number; 1: number }
interface Head {
  version: number; unit: number;
  chunks: { o: [number, number, number]; nv: number; ni: number; p: Slice; n: Slice; c: Slice; i: Slice }[];
  holes: (Omit<CaveHole, 'vol'> & { v: number })[];
  torches: number[]; crystals: number[]; beams: number[]; fungi: number[]; worms: number[]; forms: number[]; leans: number[]; skins: { n: number; d: number; l: number }; murals: number[]; ladders: CaveLadder[]; lights: number[];
}

/** Unpack cave.dat: gzip round a small header, meshopt-coded vertex and index buffers, and the mouth blocks. */
export async function parseCave(file: ArrayBuffer): Promise<CaveData> {
  let buf = file;
  const magic = new Uint8Array(file, 0, 2);
  if (magic[0] === 0x1f && magic[1] === 0x8b) buf = await new Response(new Blob([file]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x45564143) throw new Error('cave.dat: 文件损坏');
  const jsonLen = dv.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, jsonLen))) as Head;
  if (head.version !== 5) throw new Error('cave.dat: 版本不符');
  const base = 8 + jsonLen + ((4 - (jsonLen % 4)) % 4);
  await MeshoptDecoder.ready;
  const chunks: CaveChunk[] = head.chunks.map((c) => {
    const pos = new Int16Array(c.nv * 4), nrm = new Int8Array(c.nv * 4), col = new Uint8Array(c.nv * 4), idx = new Uint16Array(c.ni);
    const src = (s: Slice) => new Uint8Array(buf, base + s[0], s[1]);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(pos.buffer), c.nv, 8, src(c.p));
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(nrm.buffer), c.nv, 4, src(c.n));
    MeshoptDecoder.decodeVertexBuffer(col, c.nv, 4, src(c.c));
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), c.ni, 2, src(c.i));
    return { origin: c.o, nv: c.nv, pos, nrm, col, idx };
  });
  const holes: CaveHole[] = head.holes.map((h) => ({ ...h, vol: new Uint8Array(buf.slice(base + h.v, base + h.v + h.n[0] * h.n[1] * h.n[2])) }));
  const cells = head.skins.n, skins = { depth: new Int16Array(buf.slice(base + head.skins.d, base + head.skins.d + cells * 2)), light: new Uint8Array(buf.slice(base + head.skins.l, base + head.skins.l + cells * 4)) };
  return { unit: head.unit, chunks, holes, torches: head.torches, crystals: head.crystals, beams: head.beams, fungi: head.fungi, worms: head.worms, forms: head.forms, leans: head.leans, skins, murals: head.murals, ladders: head.ladders, lights: head.lights };
}
