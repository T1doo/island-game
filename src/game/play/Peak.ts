import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import { Keepsake } from '../npc/keepsake';
import { smooth, type PlayCtx, type Toy } from './kit';

interface Place { x: number; y: number; z: number }
/** On the summit: the chain of locks (its middle; one stands on its +Z side before `yaw`), the benches for sunrise and sunset. */
export interface PeakSpot { locks: Place & { yaw: number }; dawn: Place; /** and other seats along the coast from which one sees the sun go down */ dusk: Place[] }

/** The chains as modelled (lock_rail in tools/blender/scenery_summit.py): length of a span, height and sag of each chain, places on it. */
const SPAN = 1.95, CHAINS: [number, number][] = [[1.0, 0.12], [0.72, 0.12], [0.44, 0.1]], PLACES = 22, EVERY = 4;
const COLOURS = [0xd8232a, 0xe9b63c, 0x2f7fc4, 0xf07fa8, 0x3aa66a, 0xf4f1e8, 0xe8743b, 0x8a5cc0];
const WORDS = [
  '咔嗒一声锁好了，钥匙抛进了大海', '又一把锁挂在了望海峰上，风一吹轻轻响', '锁住今天的好天气，下次再来看它',
  '愿望锁好了，大海替你保管钥匙', '这一把锁给想念的人', '锁上的那一刻，海风停了一下',
];
/** Waiting for the sun: from when the time slows down again, and when it is done (hours of the day). */
const DAWN: [number, number] = [5.35, 6.5], DUSK: [number, number] = [17.3, 18.75];

/**
 * What there is to do on top of the island: hang a lock on the chain and throw the key into the sea (the locks are still
 * there on the next visit), and sit on the bench while the hours run on to the sunrise or the sunset.
 */
export class Peak implements Toy {
  private locks: THREE.InstancedMesh[];
  private slots: { p: THREE.Vector3; turn: number }[] = [];
  private hung = 0;
  /** seconds since the last one was hung: it still swings */
  private swing = 99;
  private friend: THREE.Group; private since = new Keepsake<number>('', false);
  private key: THREE.Group;
  private fly = -1;
  private from = new THREE.Vector3(); private go = new THREE.Vector3();
  private wait: { to: number; slow: number; say: string } | null = null;
  private begun = 0;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private one = new THREE.Vector3(1, 1, 1);

  constructor(private ctx: PlayCtx, private at: PeakSpot) {
    const a = at.locks, c = Math.cos(a.yaw), s = Math.sin(a.yaw);
    // from the middle of the rail outwards and from chest height down, the way people fill it
    const all: { p: THREE.Vector3; turn: number; order: number }[] = [];
    for (const i of [-1, 0]) CHAINS.forEach(([y0, sag], row) => {
      for (let k = 0; k < PLACES; k += EVERY) {
        const t = (k + 0.5) / PLACES, x = i * SPAN + 0.04 + (SPAN - 0.08) * t, z = 0.014;
        all.push({ p: new THREE.Vector3(a.x + c * x + s * z, a.y + y0 - sag * 4 * t * (1 - t) - 0.004, a.z - s * x + c * z), turn: a.yaw + Math.sin(k * 7.1 + row) * 0.22, order: Math.abs(x) + row * 0.7 });
      }
    });
    this.slots = all.sort((p, q) => p.order - q.order);
    this.locks = ctx.models.spawnMany('loveLock', this.slots.length, (i) => COLOURS[(i * 5) % COLOURS.length]);
    for (const im of this.locks) { im.count = 0; ctx.group.add(im); im.frustumCulled = true; im.boundingSphere = new THREE.Sphere(new THREE.Vector3(a.x, a.y + 0.7, a.z), 2.4); }
    this.hung = ctx.store.get('peakLocks');
    this.lay();
    // the day after the first lock somebody has hung a small one beside it, with a paw for a name
    this.friend = this.pawLock();
    ctx.group.add(this.friend);
    this.friend.visible = this.hung > 0;                   // hung on an earlier visit: that was yesterday
    this.key = ctx.models.spawn('loveLock', 0xe9b63c);
    this.key.visible = false; this.key.scale.setScalar(0.6);
    ctx.group.add(this.key);
  }

  private get full(): number { return Math.min(this.hung, this.slots.length); }

  private pawLock(): THREE.Group {
    const g = this.ctx.models.spawn('loveLock', 0xf4f1e8), { p, turn } = this.slots[0], a = this.at.locks, side = 0.052;
    g.position.set(p.x + Math.cos(a.yaw) * side + Math.sin(a.yaw) * 0.012, p.y + 0.003, p.z - Math.sin(a.yaw) * side + Math.cos(a.yaw) * 0.012);
    g.rotation.set(0, turn * 0.5, -0.12); g.scale.setScalar(0.62);
    const box = new THREE.Box3();
    for (const o of g.children) { const q = (o as THREE.Mesh).geometry; q.computeBoundingBox(); box.union(q.boundingBox!); }
    const w = box.max.x - box.min.x, pads: [number, number, number, number][] = [[0, -0.1, 0.17, 0.14], [-0.23, 0.07, 0.07, 0.09], [-0.085, 0.19, 0.075, 0.1], [0.085, 0.19, 0.075, 0.1], [0.23, 0.07, 0.07, 0.09]];
    const paw = mergeGeometries(pads.map(([x, y, rx, ry]) => new THREE.CircleGeometry(1, 14).scale(rx * w, ry * w, 1).translate(x * w, y * w, 0)));
    const m = new THREE.Mesh(paw, new THREE.MeshStandardMaterial({ color: 0x5a3a2c, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.position.set((box.min.x + box.max.x) / 2, box.min.y + (box.max.y - box.min.y) * 0.36, box.max.z + 0.0006);
    m.receiveShadow = true;
    g.add(m);
    return g;
  }

  private lay(): void {
    const n = this.full, last = (this.hung - 1) % this.slots.length;
    for (let i = 0; i < n; i++) {
      const { p, turn } = this.slots[i], w = i === last && this.swing < 4 ? Math.sin(this.swing * 9) * 0.5 * Math.exp(-this.swing * 1.3) : 0;
      this.m.compose(p, this.q.setFromEuler(this.e.set(w * 0.5, turn, w)), this.one);
      for (const im of this.locks) im.setMatrixAt(i, this.m);
    }
    for (const im of this.locks) { im.count = n; im.instanceMatrix.needsUpdate = true; }
  }

  private seated(p: Place, r = 0.95): boolean {
    const pl = this.ctx.player;
    return pl.posing === 'chair' && Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z) < r && Math.abs(pl.pos.y - p.y) < 1;
  }

  offer(player: Player): Offer | null {
    const a = this.at.locks, dx = player.pos.x - a.x, dz = player.pos.z - a.z, c = Math.cos(a.yaw), s = Math.sin(a.yaw);
    const x = dx * c - dz * s, z = dx * s + dz * c;
    if (Math.abs(x) > 1.8 || z < 0 || z > 1.15 || Math.abs(player.pos.y - a.y) > 0.8 || this.fly >= 0) return null;
    return { text: '挂一把同心锁', act: () => this.hang(player) };
  }

  private hang(player: Player): void {
    const n = this.hung % this.slots.length, slot = this.slots[n].p, a = this.at.locks, yaw = a.yaw + Math.PI;
    player.startPose('idle', { x: slot.x + Math.sin(a.yaw) * 0.5, z: slot.z + Math.cos(a.yaw) * 0.5, y: a.y, yaw, duration: 2.6 });
    if (player.state !== 'pose') return;
    this.ctx.face(yaw, 0.12, 0.3);
    this.hung = this.ctx.store.add('peakLocks');
    if (this.hung === 1) this.since.keep(1);
    this.swing = 0; this.lay();
    this.ctx.synth.clack(slot.x, slot.y, slot.z, 1.8, 0.9);
    this.ctx.notify(this.hung === 1 ? WORDS[0] : `${WORDS[(this.hung - 1) % WORDS.length]}（第 ${this.hung} 把）`);
    // the key goes over the rail in a high arc
    this.from.set(slot.x, a.y + 1.45, slot.z + Math.cos(a.yaw) * 0.25); this.go.set(-Math.sin(a.yaw) * 7 + (n % 3 - 1), 5.2, -Math.cos(a.yaw) * 7);
    this.fly = 0;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.wait) { hint('时间随着海风飞快流过 · 按移动键起身'); offer('就停在这一刻', () => { this.wait = null; }); return; }
    const h = this.ctx.hour(), dawn = this.seated(this.at.dawn);
    if (!dawn && !this.at.dusk.some((p) => this.seated(p))) return;
    const [slow, to] = dawn ? DAWN : DUSK;
    if (h > slow && h < to) return;                       // it is happening already
    offer(dawn ? '等日出' : '等日落', () => {
      this.begun = 0;
      this.wait = { to, slow, say: dawn ? '太阳从海平线上升起来了' : '太阳沉进了海里，灯一盏盏亮起来' };
    });
    hint('坐一会儿 · 按移动键起身');
  }

  update(dt: number, _time: number, _input: Input | null): void {
    this.since.update(this.ctx.hour());
    // never while anybody is there to see it
    if (!this.friend.visible && this.since.ripe && this.hung > 0 && this.ctx.player.pos.distanceToSquared(this.friend.position) > 900) this.friend.visible = true;
    if (this.swing < 4) { this.swing += dt; this.lay(); }
    if (this.fly >= 0) {
      this.fly += dt;
      const t = this.fly;
      this.key.visible = t < 3.2;
      this.key.position.set(this.from.x + this.go.x * t, this.from.y + this.go.y * t - 4.9 * t * t, this.from.z + this.go.z * t);
      this.key.rotation.set(t * 11, t * 7, 0);
      if (t > 3.2) this.fly = -1;
    }
    const w = this.wait;
    if (!w) return;
    if (!this.seated(this.at.dawn) && !this.at.dusk.some((p) => this.seated(p))) { this.wait = null; return; }
    this.begun += dt;
    const h = this.ctx.hour(), left = (w.to - h + 24) % 24, fast = left - (w.to - w.slow);
    if (left > 23.5 || left < 0.01) { this.wait = null; this.ctx.notify(w.say); return; }
    // hours fly by, then the sun itself takes its time
    const pace = fast > 0 ? Math.min(3.2, 0.16 + fast * 1.1) : 0.075;
    this.ctx.hurry(Math.min(left, dt * pace * smooth(0, 1.2, this.begun)));
  }
}
