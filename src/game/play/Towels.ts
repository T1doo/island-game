import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Player } from '../../player/Player';
import { loadKit, type Villa } from '../../villa/Villa';
import type { Villas } from '../../villa/Villas';
import { tinted } from '../parlour/common';
import type { Store } from './kit';

const KINDS = ['swan', 'elephant', 'crab', 'monkey'] as const;
type Kind = typeof KINDS[number];
/** Where a pair of sunglasses sits on each: height, distance ahead, tilt, size (tools/villa/towel_items.py). */
const SHADES: Record<Kind, [y: number, z: number, tilt: number, size: number]> = {
  swan: [0.329, 0.147, 0.28, 0.5], elephant: [0.245, 0.127, 0.12, 0.98], crab: [0.127, 0.077, 0, 1], monkey: [0.258, 0.066, 0, 0.95],
};
/** The soft shadow under each: half its width and length, and how far forward its middle lies. */
const SHADE: Record<Kind, [w: number, l: number, z: number]> = { swan: [0.20, 0.27, 0], elephant: [0.19, 0.20, -0.01], crab: [0.27, 0.23, 0.02], monkey: [0.20, 0.21, 0.02] };
/** Top of the folded blanket at the foot of the beds, and how far down the bed the animal stands. */
const TOP = 0.615, DOWN = 0.76;
/** Drawn within this many metres, on the same floor. */
const SEEN = 22, STOREY = 2.8;
/** The bed is only made anew while the player is at least this far away. */
const AWAY = 10;

interface Bed {
  group: THREE.Group; shadow: THREE.Mesh; inv: THREE.Matrix4; at: THREE.Vector3; wide: boolean; no: number;
  kind: Kind | null; shades: boolean;
  /** a new day has begun and the bed has not been made yet */
  due: boolean;
  /** the mattress gives: height of the swing and its speed */
  nod: number; v: number;
  models: Map<Kind | 'shades', THREE.Mesh[]>;
}

/** Darkest under the middle, gone at the rim. */
function shadowMaterial(): THREE.Material {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, a] of [[0, 0.62], [0.45, 0.5], [0.7, 0.2], [0.88, 0.045], [1, 0]]) r.addColorStop(at, `rgba(0,0,0,${a})`);
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
}

const hash = (a: number, b: number) => { let h = Math.imul(a + 11, 374761393) ^ Math.imul(b + 7, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/**
 * The animals folded out of towels on the beds of the hotel. Until the player has met one there is one on every bed; from then on
 * a bed has one about every other day, a different one each time, and now and then it wears sunglasses. Beds are made while nobody
 * is near, or in the dark while the player sleeps till dawn: then somebody new is watching from the foot of the bed.
 */
export class Towels {
  readonly beds: Bed[] = [];
  private hour = -1;
  private look = 0;
  private met = false;
  private lying: Bed | null = null;
  private readonly p = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();

  constructor(private host: { player: Player; camera: THREE.PerspectiveCamera; store: Store; villas: Villas }) {
    host.villas.dressers.push(async (v) => { if (v.site.id === 'hotel') await this.furnish(v); });
  }

  private async furnish(v: Villa): Promise<void> {
    const kit = await loadKit('towel_kit'), gloss = v.spec('ceramic')!, parts = new Map<Kind | 'shades', [THREE.BufferGeometry, THREE.Material][]>();
    for (const kind of [...KINDS, 'shades'] as const) {
      const eyes: THREE.BufferGeometry[] = [], list: [THREE.BufferGeometry, THREE.Material][] = [];
      // the eyes, white and black, are one mesh with their colours in the corners
      for (const part of kit.get(`towel_${kind}`) ?? []) {
        const s = v.spec(part.material);
        if (s && !s.tex) eyes.push(tinted(part.geometry, s.color, gloss.color)); else list.push([part.geometry, v.material(part.material, 'kit')]);
      }
      if (eyes.length) list.push([mergeGeometries(eyes, false), v.material('ceramic', 'kit')]);
      parts.set(kind, list);
    }
    const dark = shadowMaterial(), flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    for (const item of v.data?.items ?? []) {
      const wide = item.n === 'canopy_bed';
      if (!wide && item.n !== 'bed_queen' && item.n !== 'bed_queen_coral') continue;
      const frame = new THREE.Group(), group = new THREE.Group(), models: Bed['models'] = new Map();
      frame.position.fromArray(item.p); frame.rotation.y = item.r;
      for (const [kind, list] of parts) models.set(kind, list.map(([g, m]) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; group.add(o); return o; }));
      const shadow = new THREE.Mesh(flat, dark); group.add(shadow);
      frame.add(group); v.add(frame); frame.updateWorldMatrix(true, false);
      const bed: Bed = { group, shadow, inv: frame.matrixWorld.clone().invert(), at: new THREE.Vector3(0, TOP, DOWN).applyMatrix4(frame.matrixWorld), wide, no: this.beds.length, kind: null, shades: false, due: false, nod: 0, v: 0, models };
      this.beds.push(bed);
      this.make(bed);
    }
  }

  private get day(): number { return this.host.store.get('towels.day'); }

  /** Makes the bed for today. `beside`: the player lies in it, at this place across the bed, and wakes up to a new one. */
  private make(bed: Bed, beside: number | null = null): void {
    const { store } = this.host, met = store.get('towels.met'), day = this.day, was = bed.kind, luck = hash(bed.no, day);
    const some = met < 1 || (beside === null ? luck < 0.45 : store.get('towels.woke') < 2 || luck < 0.6);
    let n = met < 1 ? (bed.no + day) % 4 : Math.floor(hash(bed.no + 40, day) * 4);
    if (KINDS[n] === was) n = (n + 1) % 4;
    bed.kind = some ? KINDS[n] : null;
    bed.shades = some && met > 1 && hash(bed.no + 80, day) < 0.13;
    bed.due = false; bed.nod = bed.v = 0;
    const g = bed.group, across = beside === null ? (bed.wide ? 0 : 0.5) : bed.wide ? (beside > 0 ? -0.5 : 0.5) : 0.5;
    g.position.set(across, TOP, DOWN);
    // it greets whoever comes in at the door, or watches the sleeper
    g.rotation.set(0, beside === null ? (hash(bed.no + 20, day) - 0.5) * 0.5 - across * 0.5 : Math.atan2(beside - across, -0.6 - DOWN), 0);
    for (const [kind, list] of bed.models) for (const m of list) m.visible = kind === bed.kind || (kind === 'shades' && bed.shades);
    if (!bed.kind) return;
    const [w, l, z0] = SHADE[bed.kind];
    bed.shadow.scale.set(w, 1, l); bed.shadow.position.set(0, 0.0025, z0);
    for (const m of bed.models.get('shades')!) { const [y, z, tilt, size] = SHADES[bed.kind]; m.position.set(0, y, z); m.rotation.x = tilt; m.scale.setScalar(size); }
  }

  /** The player has slept till dawn and still lies there; the picture is dark. */
  dawn(): void {
    const bed = this.under();
    if (!bed) return;
    this.next();
    this.make(bed, this.p.copy(this.host.player.pos).applyMatrix4(bed.inv).x);
    if (bed.kind) this.host.store.add('towels.woke');
    this.look = 0; this.met = false;
  }

  private next(): void {
    this.host.store.add('towels.day');
    for (const b of this.beds) b.due = true;
  }

  /** The bed the player lies in. */
  private under(): Bed | null {
    const { player } = this.host;
    if (player.posing !== 'lie') return null;
    return this.beds.find((b) => Math.abs(b.at.y - player.pos.y) < 0.6 && b.at.distanceToSquared(player.pos) < 2.2) ?? null;
  }

  update(dt: number, hour: number): void {
    if (!this.beds.length) return;
    const dawn = this.hour >= 0 && ((this.hour < 5 && hour >= 5) || (this.hour > hour + 1 && hour >= 5));
    this.hour = hour;
    // (slept till dawn in one of these beds: that day has been counted already)
    if (dawn && !this.beds.some((b) => b.due)) this.next();
    const { player, camera, store } = this.host, cam = camera.position, at = player.pos, bed = this.under();
    if (bed !== this.lying) { const b = bed ?? this.lying!; b.v += bed ? 1.1 : -0.7; this.lying = bed; }
    let facing = false;
    for (const b of this.beds) {
      const d = b.at.distanceTo(cam), near = d < SEEN && Math.abs(b.at.y - cam.y) < STOREY;
      if (b.due && d > AWAY && b.at.distanceTo(at) > AWAY) this.make(b);
      b.group.visible = near && !!b.kind;
      if (!b.group.visible) continue;
      if (d < 3.4 && this.dir.subVectors(b.at, cam).normalize().dot(camera.getWorldDirection(this.p)) > 0.85) facing = true;
      this.give(b, dt, d);
    }
    // met: looked at from near by for a moment
    if (!this.met && (this.look = facing ? this.look + dt : 0) > 0.8) { this.met = true; store.add('towels.met'); }
  }

  /** The mattress dips when somebody lies down on it, and whoever climbs about on the bed pushes the animal aside. */
  private give(b: Bed, dt: number, far: number): void {
    const g = b.group;
    if (b.nod || b.v) {
      b.v += (-90 * b.nod - 5 * b.v) * dt; b.nod += b.v * dt;
      if (Math.abs(b.nod) < 1e-4 && Math.abs(b.v) < 1e-3) b.nod = b.v = 0;
      g.rotation.z = b.nod * 1.1 * Math.sign(g.position.x || 1); g.position.y = TOP - Math.abs(b.nod) * 0.05; g.scale.set(1 + b.nod * 0.3, 1 - b.nod * 0.5, 1 + b.nod * 0.3);
    }
    const { player } = this.host;
    if (far > 6 || player.state === 'pose' || Math.abs(player.pos.y - b.at.y) > 0.35) return;
    const p = this.p.copy(player.pos).applyMatrix4(b.inv), dx = g.position.x - p.x, dz = g.position.z - p.z, d = Math.hypot(dx, dz), room = 0.38;
    if (d >= room) return;
    const k = d > 0.02 ? (room - d) / d : 0, half = b.wide ? 0.82 : 0.7;
    g.position.x = THREE.MathUtils.clamp(g.position.x + (k ? dx * k : 0.05), -half, half); g.position.z = THREE.MathUtils.clamp(g.position.z + dz * k, 0.6, 0.92);
  }
}
