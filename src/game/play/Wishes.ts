import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { Contact } from '../../player/Touch';
import { GIANT } from '../../world/West';
import type { Offer } from '../Interact';
import { mulberry, type PlayCtx, type Toy } from './kit';
import { Walkup } from './walkup';

/** Height of the cord at the pillars and how far it hangs through between them, as in tools/blender/forest_banyan.py. */
const CORD = 1.86, SAG = 0.09;
const PER_SPAN = 11, FAR = 130, NEAR = 35;
const REDS = [0xd7263d, 0xc4161c, 0xe2433b, 0xb3122a, 0xe8574a];
const WORDS = [
  '红丝带系好了，愿你天天开心', '红丝带系好了，愿海风把好消息带给你', '红丝带系好了，愿你想见的人都能见到',
  '红丝带系好了，愿你睡得香，醒来有太阳', '红丝带系好了，大榕树会替你记着这个愿望',
];

interface Slot { x: number; y: number; z: number; nx: number; nz: number; turn: number; long: number; tint: THREE.Color; on: number }

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();

/** The cord between the banyan's pillars where people tie red ribbons and leave a wish. Ribbons tied by the player stay. */
export class Wishes implements Toy {
  private slots: Slot[] = [];
  private mesh: THREE.InstancedMesh[];
  private walk: Walkup;
  /** seconds into tying, or -1; and where */
  private tying = -1; private at: Slot | null = null;

  constructor(private ctx: PlayCtx) {
    const rnd = mulberry(77), y = ctx.world.terrainAt(GIANT.x, GIANT.z);
    for (let k = 1; k < GIANT.line.length; k++) {
      const [ax, az] = GIANT.line[k - 1], [bx, bz] = GIANT.line[k], l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l;
      // the side the path is on: away from the trunk
      const out = Math.sign(dz * (ax + bx) - dx * (az + bz)) || 1;
      for (let i = 0; i < PER_SPAN; i++) {
        let t = (i + 0.8) / (PER_SPAN + 0.6);
        for (const tablet of [0.12, 0.37, 0.63, 0.88]) if (Math.abs(t - tablet) < 0.032) t += t < tablet ? -0.028 : 0.028;       // clear of the wooden tablets
        this.slots.push({ x: GIANT.x + ax + (bx - ax) * t, y: y + CORD - SAG * 4 * t * (1 - t), z: GIANT.z + az + (bz - az) * t, nx: dz * out, nz: -dx * out, turn: (rnd() - 0.5) * 0.5, long: 0.85 + rnd() * 0.35, tint: new THREE.Color(REDS[Math.floor(rnd() * REDS.length)]), on: 0 });
      }
    }
    // some hang there already; the player's own are kept
    const order = this.order();
    for (let i = 0; i < Math.min(order.length, 8 + ctx.store.get('wishes')); i++) order[i].on = 1;
    this.mesh = ctx.models.spawnMany('wishRibbon', this.slots.length, (i) => this.slots[i].tint);
    for (const m of this.mesh) ctx.group.add(m);
    this.walk = new Walkup(ctx.player, (x, z, h) => ctx.world.groundAt(x, z, h));
    this.draw();
    for (const m of this.mesh) { m.computeBoundingSphere(); m.frustumCulled = true; }
  }

  get busy(): boolean { return this.tying >= 0; }

  /** The order the places fill up in: every third first, so that the cord never looks half empty. */
  private order(): Slot[] { return [0, 1, 2].flatMap((r) => this.slots.filter((_, i) => i % 3 === r)); }

  offer(player: Player): Offer | null {
    const p = player.pos;
    if (this.tying >= 0 || this.walk.busy || Math.hypot(p.x - GIANT.x - 3.5, p.z - GIANT.z + 5) > 6) return null;
    let best: Slot | null = null, near = 1.25;
    for (const s of this.slots) { const d = Math.hypot(s.x + s.nx * 0.35 - p.x, s.z + s.nz * 0.35 - p.z); if (d < near && Math.abs(p.y + CORD - s.y) < 0.8) { near = d; best = s; } }
    return best ? { text: '系一条红丝带许愿', act: () => this.start(p) } : null;
  }

  private start(p: THREE.Vector3): void {
    const pl = this.ctx.player;
    if (pl.state !== 'ground') return;
    // the nearest free place; with none left, the nearest of all gets a fresh one
    const by = (s: Slot) => Math.hypot(s.x - p.x, s.z - p.z) + (s.on ? 50 : 0);
    const s = this.slots.reduce((a, b) => (by(b) < by(a) ? b : a)), yaw = Math.atan2(-s.nx, -s.nz);
    const off = 0.3 * pl.character.height / 1.7;
    this.walk.start({ x: s.x + s.nx * off, z: s.z + s.nz * off, yaw }, () => { pl.startPose('idle', { yaw, lock: true }); this.tying = 0; this.at = s; s.on = 0; this.tie(s); });
    this.ctx.face(yaw);
  }

  /** Both hands go to the cord, pass round each other over the knot, and draw it tight. */
  private tie(s: Slot): void {
    const hand = (side: number) => (t: number, c: Contact) => {
      const turn = Math.sin(Math.min(1, Math.max(0, (t - 0.7) / 1.1)) * Math.PI * 2) * 0.03, pull = 0.045 + 0.09 * THREE.MathUtils.smoothstep(t, 1.8, 2.1);
      c.at.set(s.x + s.nz * side * pull + s.nx * 0.03, s.y - 0.03 + turn * side, s.z - s.nx * side * pull + s.nz * 0.03);
      c.into.set(-s.nx - s.nz * side * 0.8, 0.1, -s.nz + s.nx * side * 0.8).normalize(); c.fingers.set(-s.nx * 0.4, 1, -s.nz * 0.4); c.curl = 0.62;
    };
    this.ctx.player.touch.start({ seconds: 2.5, L: hand(1), R: hand(-1), eyes: new THREE.Vector3(s.x, s.y - 0.06, s.z) });
  }

  update(dt: number, time: number): void {
    const cam = this.ctx.camera.position, d = Math.hypot(cam.x - GIANT.x, cam.z - GIANT.z);
    for (const m of this.mesh) m.visible = d < FAR;
    if (d < NEAR) this.draw(time);
    this.walk.update(dt);
    const s = this.at, pl = this.ctx.player;
    if (this.tying < 0 || !s) return;
    if (pl.state !== 'pose') { s.on = 1; this.done(); return; }
    const was = this.tying, t = this.tying += dt;
    const on = THREE.MathUtils.smoothstep(t, 0.45, 0.8);
    s.on = on;
    if (was < 0.7 && t >= 0.7) this.ctx.audio.playAt('rustle', s.x, s.y, s.z, 0.35, 2, 14);
    if (was < 2.2 && t >= 2.2) {
      const n = this.ctx.store.add('wishes');
      this.ctx.synth.ding(s.x, s.y, s.z, 1.5, 0.5);
      this.ctx.notify(n === 1 ? '红丝带系好了，愿你的愿望成真' : `${WORDS[n % WORDS.length]}（第 ${n} 个愿望）`);
    }
    if (t > 2.9) { s.on = 1; pl.endPose(pl.pos.x, pl.pos.z); this.done(); }
  }

  private done(): void { this.tying = -1; this.at = null; }

  /** Ribbons stir in the breeze. */
  private draw(time = 0): void {
    const wind = 0.6 + 0.4 * Math.sin(time * 0.37);
    this.slots.forEach((s, i) => {
      M.compose(P.set(s.x, s.y - 0.012, s.z), Q.setFromEuler(E.set((0.1 * Math.sin(time * 1.7 + i * 0.9) + 0.05 * Math.sin(time * 3.9 + i * 2.3)) * wind, Math.atan2(s.nx, s.nz) + s.turn + 0.12 * Math.sin(time * 1.1 + i * 1.7) * wind, 0, 'YXZ')), S.set(Math.sqrt(s.on), s.on * s.long, Math.sqrt(s.on)));
      for (const m of this.mesh) m.setMatrixAt(i, M);
    });
    for (const m of this.mesh) m.instanceMatrix.needsUpdate = true;
  }
}
