import * as THREE from 'three';
import { coarser } from '../../render/melt';
import { packed } from '../../render/StaticBatch';
import { at, BED, BEDS, TOP } from '../../world/garden/plan';
import { smooth, type PlayCtx } from '../play/kit';
import { AGAIN, CROPS, HALF, RIPE, type Crop, type Produce } from './crops';

/** How a bed is: hard and weedy, loosened, or with something in it. */
export interface Bed {
  i: number; x: number; z: number;
  dug: boolean;
  crop: Crop | null;
  /** hours: watered for the first time after sowing (0: still dry), and for the last time */
  since: number; wet: number;
  /** one bit for each plant that has been picked, and when the last one was */
  picked: number; last: number;
  yaw: number[]; size: number[];
}
interface Shape { id: number; plainer: [number, number][] }
type Look = 'sprout' | 'young' | 'whole' | 'ripe';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
export const SOIL = TOP + BED.soil + 0.03;
const PLANTS = 10, FAR = 95;

/** The eight beds of 半亩园 with their soil, all plants and what is picked from them, drawn with one call. What is in them is kept in the store and follows from the hours that have passed. */
export class Beds {
  readonly list: Bed[] = [];
  readonly mesh: THREE.BatchedMesh;
  private shapes = new Map<string, Shape>();
  private soil: number[] = []; private slots: number[][] = []; private loose: number[] = [];
  private drawn: string[] = []; private tick = 0;
  /** sprouts that have just come up, and seedlings growing before one's eyes: how far, 0..1 */
  private up = BEDS.map(() => 1);

  constructor(private ctx: PlayCtx, private now: () => number) {
    const m = ctx.models, names = ['cropSprout', 'farmSoil', 'farmSoilRough', ...CROPS.flatMap((c) => [`crop${c.id}Young`, `crop${c.id}`, ...(c.whole ? [] : [`crop${c.id}Ripe`])]), ...[...CROPS.map((c) => c.id), 'Orange', 'Mango', 'Lychee'].map((n) => `item${n}`)];
    const keep = ['position', 'normal', 'color'], geos = names.map((n) => { const g = m.parts(n)[0].lods[0]; return [g, ...coarser(g).map((l) => l.geometry)]; }), all = geos.flat();
    const look = m.look(m.parts('farmSoil')[0]), n = BEDS.length * (1 + PLANTS * 2) + 48;
    this.mesh = new THREE.BatchedMesh(n, all.reduce((s, g) => s + g.getAttribute('position').count, 0), all.reduce((s, g) => s + g.index!.count, 0), look.mat);
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.sortObjects = false; this.mesh.frustumCulled = false;
    if (look.depth) this.mesh.customDepthMaterial = look.depth;
    names.forEach((name, k) => { const [first, ...rest] = geos[k].map((g) => this.mesh.addGeometry(packed(g, keep))); this.shapes.set(name, { id: first, plainer: rest.map((id, j) => [[22, 60][j], id]) }); });
    const slot = () => { const i = this.mesh.addInstance(0); this.mesh.setVisibleAt(i, false); this.mesh.setColorAt(i, C.setScalar(1)); return i; };
    BEDS.forEach(([X, Z], i) => {
      const [x, z] = at(X, Z);
      this.soil.push(slot()); this.slots.push(Array.from({ length: PLANTS * 2 }, slot)); this.drawn.push('');
      this.list.push(this.read({ i, x, z, dug: false, crop: null, since: 0, wet: 0, picked: 0, last: 0, yaw: Array.from({ length: PLANTS }, (_, k) => (i * 3.1 + k * 2.4) % 6.283), size: Array.from({ length: PLANTS }, (_, k) => 0.92 + 0.16 * ((i * 0.37 + k * 0.618) % 1)) }));
    });
    for (let k = 0; k < 48; k++) this.loose.push(slot());
    this.show();
  }

  // ---------------------------------------------------------------- what is kept
  /** At the first visit neighbours have been at work: five beds are ripe, one is half grown, two wait for the player. */
  private read(b: Bed): Bed {
    const s = this.ctx.store, at0 = s.get(`garden.${b.i}.state`), now = this.now();
    if (!at0) {
      const first = ([['Tomato', 30], ['Pumpkin', 30], ['Carrot', 30], ['Corn', 30], null, ['Strawberry', 30], ['Cabbage', 9], ['Eggplant', 30]] as const)[b.i];
      if (first) { b.crop = CROPS.find((c) => c.id === first[0])!; b.dug = true; b.since = now - first[1]; b.wet = now - 7; }
      return b;
    }
    b.dug = at0 > 1; b.crop = at0 > 2 ? CROPS[at0 - 3] ?? null : null;
    const t = (name: string) => Math.min(now, s.get(`garden.${b.i}.${name}`));             // (a day that is counted anew must not leave them waiting for ever)
    b.since = t('since'); b.wet = t('wet'); b.picked = s.get(`garden.${b.i}.picked`); b.last = t('last');
    return b;
  }
  save(b: Bed): void {
    const s = this.ctx.store;
    s.set(`garden.${b.i}.state`, b.crop ? 3 + CROPS.indexOf(b.crop) : b.dug ? 2 : 1);
    s.set(`garden.${b.i}.since`, b.since); s.set(`garden.${b.i}.wet`, b.wet); s.set(`garden.${b.i}.picked`, b.picked); s.set(`garden.${b.i}.last`, b.last);
    this.drawn[b.i] = '';
  }

  // ---------------------------------------------------------------- how things stand
  age(b: Bed): number { return b.since ? Math.max(0, this.now() - b.since) : 0; }
  /** the soil is still dark from the last watering */
  damp(b: Bed): boolean { return b.wet > 0 && this.now() - b.wet < 9; }
  ready(b: Bed, k: number): boolean { return !!b.crop && this.age(b) >= RIPE && !(b.picked >> k & 1); }
  anyReady(b: Bed): boolean { return !!b.crop && b.crop.plants.some((_, k) => this.ready(b, k)); }
  /** Where plant k of a bed stands. */
  spot(b: Bed, k: number, out: THREE.Vector3): THREE.Vector3 { const [x, z] = b.crop!.plants[k]; return out.set(b.x + x, SOIL, b.z + z); }
  sprouted(b: Bed): void { this.up[b.i] = 0; }

  private put(slot: number, name: string, d: number): void {
    const s = this.shapes.get(name)!;
    let id = s.id;
    for (const [from, g] of s.plainer) if (d > from) id = g;
    if (this.mesh.getGeometryIdAt(slot) !== id) this.mesh.setGeometryIdAt(slot, id);
    this.mesh.setVisibleAt(slot, true);
  }

  /** Every bed as the hours have made it. */
  private show(): void {
    const cam = this.ctx.camera.position;
    for (const b of this.list) {
      if (b.crop && !b.crop.whole && b.picked && this.now() - b.last > AGAIN) { b.picked = 0; this.save(b); }
      const age = this.age(b), c = b.crop, look: Look = !c || !b.since ? 'sprout' : age >= RIPE ? 'ripe' : age >= HALF ? 'young' : 'sprout', d = Math.hypot(cam.x - b.x, cam.y - TOP, cam.z - b.z), near = d < 22 ? 0 : d < 60 ? 1 : 2, up = this.up[b.i], grown = look === 'sprout' ? 0.8 + 0.9 * age / HALF : look === 'young' ? 0.72 + 0.34 * (age - HALF) / (RIPE - HALF) : 1;
      const sign = `${b.dug}${c?.id}${look}${b.picked}${this.damp(b)}${near}${up.toFixed(2)}${grown.toFixed(2)}${!!b.since}`;
      if (sign === this.drawn[b.i]) continue;
      this.drawn[b.i] = sign;
      this.put(this.soil[b.i], b.dug ? 'farmSoil' : 'farmSoilRough', 0);
      this.mesh.setMatrixAt(this.soil[b.i], M.makeRotationY(b.i % 2 ? Math.PI : 0).setPosition(b.x, TOP + BED.soil, b.z)); this.mesh.setColorAt(this.soil[b.i], C.setScalar(this.damp(b) ? 0.55 : 1));
      this.slots[b.i].forEach((slot, q) => {
        const k = q >> 1, fruit = q % 2 > 0, gone = !!c && !!(b.picked >> k & 1);
        if (!c || !b.since || k >= c.plants.length || (gone && (fruit || c.whole)) || (fruit && (look !== 'ripe' || c.whole))) { this.mesh.setVisibleAt(slot, false); return; }
        this.put(slot, look === 'sprout' ? 'cropSprout' : look === 'young' ? `crop${c.id}Young` : fruit ? `crop${c.id}Ripe` : `crop${c.id}`, d);
        // (each comes up a little after the one beside it)
        const rise = look === 'sprout' ? smooth(0, 1, up * 2.2 - k * 1.2 / c.plants.length) : 1;
        this.mesh.setMatrixAt(slot, M.compose(this.spot(b, k, P), Q.setFromAxisAngle(UP, b.yaw[k]), S.setScalar(b.size[k] * grown * Math.max(0.001, rise))));
      });
    }
  }

  // ---------------------------------------------------------------- single fruits: in the hand, in the basket
  item(n: number, what: Produce | null, at?: THREE.Vector3, turn?: THREE.Quaternion, size = 1): void {
    const slot = this.loose[n];
    if (!what) { this.mesh.setVisibleAt(slot, false); return; }
    this.put(slot, `item${what}`, 0);
    this.mesh.setMatrixAt(slot, M.compose(at!, turn ?? Q.identity(), S.setScalar(size)));
  }

  update(dt: number): boolean {
    const cam = this.ctx.camera.position, [x, z] = at(0, 0), d = Math.hypot(cam.x - x, cam.z - z);
    this.mesh.visible = d < FAR;
    if (!this.mesh.visible) return false;
    this.mesh.castShadow = d < 45;
    let grows = false;
    this.up.forEach((u, i) => { if (u < 1) { this.up[i] = Math.min(1, u + dt / 2.6); grows = true; } });
    if (grows || (this.tick -= dt) <= 0) { this.tick = 0.4; this.show(); }
    return true;
  }
  /** Draw a change now. */
  refresh(): void { this.tick = 0; }
}
