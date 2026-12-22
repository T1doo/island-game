import * as THREE from 'three';
import type { Player } from '../player/Player';
import type { Contact } from '../player/Touch';
import type { World } from '../world/World';
import type { Offer } from './Interact';

const N = new THREE.Vector3(), T = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** Small deterministic random numbers, so the stones look the same every visit. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * The beach ball by the volleyball net: it rolls and bounces, floats on the sea, and goes where it is kicked.
 * Walking or running into it kicks it, jumping into it heads it, and E throws it up; E again as it comes down passes it
 * straight up once more, and the game counts how long it stays off the sand.
 */
export class BeachBall {
  static readonly R = 0.28;
  readonly mesh: THREE.Mesh;
  readonly vel = new THREE.Vector3();
  onSound: (name: string, x: number, y: number, z: number, volume: number, rate: number) => void = () => {};
  private readonly home = new THREE.Vector3();
  private afloat = 0;
  private quiet = 0;
  /** passes since it last touched the ground */
  private rally = 0;
  onSay: (text: string) => void = () => {};
  /** where the longest rally is kept */
  store: { get(k: string): number; set(k: string, v: number): void } | null = null;

  constructor(private world: World, x: number, z: number) {
    const R = BeachBall.R, geo = new THREE.SphereGeometry(R, 28, 18), pos = geo.getAttribute('position');
    const cols = new Float32Array(pos.count * 3), c = new THREE.Color();
    const PANELS = [0xf4f1e8, 0xe2574c, 0xf4f1e8, 0xf2c744, 0xf4f1e8, 0x3d8fd1];
    for (let i = 0; i < pos.count; i++) {
      const x1 = pos.getX(i), y1 = pos.getY(i), z1 = pos.getZ(i);
      // six gores round the ball, a white button on each pole
      const a = (Math.atan2(z1, x1) + Math.PI) / (Math.PI * 2);
      c.setHex(Math.abs(y1) > R * 0.94 ? 0xf4f1e8 : PANELS[Math.min(5, Math.floor(a * 6))]);
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }));
    this.mesh.castShadow = true;
    this.home.set(x, world.terrainAt(x, z) + R, z);
    this.mesh.position.copy(this.home);
    this.mesh.rotation.set(0.5, 0.3, 0.9);
  }

  offer(player: Player): Offer | null {
    const p = player.pos, b = this.mesh.position, up = b.y - p.y;
    if (this.vel.y < 1.2 && up > 0.75 && up < 2.7 && Math.hypot(b.x - p.x, b.z - p.z) < 1.7 && this.afloat === 0) {
      return { text: this.rally ? `垫球！已经 ${this.rally} 下` : '垫球！', at: null, act: () => this.pass(player) };
    }
    if (Math.hypot(b.x - p.x, b.z - p.z) > 1.5 || Math.abs(b.y - p.y - 0.4) > 1.2 || this.vel.length() > 2.5) return null;
    return {
      text: '把沙滩球抛起来', at: null, act: () => {
        const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
        b.set(p.x + fx * 0.55, p.y + 1.25, p.z + fz * 0.55);
        this.vel.set(fx * 0.5, 6.8, fz * 0.5);
        this.rally = 0;
        this.under(player, 0.5);
        this.onSound('pop', b.x, b.y, b.z, 0.35, 0.8);
      },
    };
  }

  /** Both arms under it: up again, a little in front of whoever plays it, and less exactly the longer it lasts. */
  private pass(player: Player): void {
    const p = player.pos, b = this.mesh.position, a = Math.random() * Math.PI * 2, wild = Math.min(1.5, 0.25 + this.rally * 0.07);
    const up = 7 + Math.random() * 0.8, t = up / 6;          // seconds until it is back at this height
    this.vel.set((p.x + Math.sin(player.yaw) * 0.35 + Math.cos(a) * wild - b.x) / t, up, (p.z + Math.cos(player.yaw) * 0.35 + Math.sin(a) * wild - b.z) / t);
    this.rally++; this.quiet = 0.25;
    this.under(player, 0.38);
    this.onSound('pop', b.x, b.y, b.z, 0.55, 0.95);
  }

  /** Both hands under it for as long as they can keep up with it. */
  private under(player: Player, seconds: number): void {
    const b = this.mesh.position, p = player.pos, c = Math.cos(player.yaw), s = Math.sin(player.yaw), x = b.x, y = b.y, z = b.z;
    player.gesture('harvest', seconds);
    const hand = (side: number) => (t: number, on: Contact): boolean => {
      on.at.set(x + c * side * 0.13, Math.min(y - 0.16 + t * 3.2, p.y + 1.75), z - s * side * 0.13);
      on.into.set(-c * side * 0.35, 1, s * side * 0.35); on.fingers.set(s, 0.3, c); on.curl = 0.25;
      return t < seconds * 0.8;
    };
    player.touch.start({ seconds, bow: 0, glance: true, eyes: b, L: hand(1), R: hand(-1) });
  }

  /** It came down: say how long it was up. */
  private drop(): void {
    const n = this.rally;
    this.rally = 0;
    if (n < 2) return;
    const best = this.store?.get('beach.rally') ?? 0;
    if (n > best) this.store?.set('beach.rally', n);
    this.onSay(n > best && best ? `连续垫球 ${n} 下，新纪录！` : `连续垫球 ${n} 下${best > n ? ` · 最多 ${best} 下` : ''}`);
  }

  update(dt: number, time: number, player: Player): void {
    const w = this.world, R = BeachBall.R, b = this.mesh.position, v = this.vel;
    // nobody near and nothing moving: nothing to do
    if (v.lengthSq() < 1e-4 && this.afloat === 0 && Math.hypot(b.x - player.pos.x, b.z - player.pos.z) > 3) return;
    dt = Math.min(dt, 0.05);
    this.quiet = Math.max(0, this.quiet - dt);
    // ---- the player's body: a post from the shins to the head
    const p = player.pos, cy = THREE.MathUtils.clamp(b.y, p.y + 0.25, p.y + 1.55);
    N.set(b.x - p.x, b.y - cy, b.z - p.z);
    const d = N.length(), reach = R + 0.3;
    if (d < reach && d > 1e-4 && player.state !== 'pose' && !(this.rally && this.vel.y > 0)) {
      N.multiplyScalar(1 / d);
      b.addScaledVector(N, reach - d);
      const pv = player.vel, vn = (v.x - pv.x) * N.x + (v.y - pv.y) * N.y + (v.z - pv.z) * N.z;
      if (vn < 0) {
        const run = Math.hypot(pv.x, pv.z);
        v.addScaledVector(N, -1.7 * vn);
        // a foot or a forehead gets under it
        if (run > 0.8 || pv.y > 1) { v.y += 1.8 + 0.3 * run + Math.max(0, pv.y) * 0.5; v.x += pv.x * 0.25; v.z += pv.z * 0.25; }
        if (this.quiet === 0 && vn < -1.2) { this.onSound('pop', b.x, b.y, b.z, Math.min(0.6, 0.15 - vn * 0.06), 0.75 + Math.random() * 0.15); this.quiet = 0.18; }
      }
    }
    // ---- flight
    v.y -= 12 * dt;
    v.multiplyScalar(Math.exp(-0.32 * dt));
    b.addScaledVector(v, dt);
    // trunks, posts and the net's poles
    if (b.y - R < w.terrainAt(b.x, b.z) + 2) {
      T.copy(b);
      w.resolveColliders(T, R);
      const ox = T.x - b.x, oz = T.z - b.z, ol = Math.hypot(ox, oz);
      if (ol > 1e-4) { b.x = T.x; b.z = T.z; const vn = (v.x * ox + v.z * oz) / ol; if (vn < 0) { v.x -= 1.6 * vn * ox / ol; v.z -= 1.6 * vn * oz / ol; } }
    }
    const ground = w.groundAt(b.x, b.z, b.y - R), water = w.waterAt(b.x, b.z, time);
    if (ground < water - 0.12) {
      // on the sea: it bobs, slows down, and the waves bring it back in
      if (b.y - R * 0.4 < water) {
        if (this.afloat === 0 && v.y < -2.5) this.onSound('splash_small', b.x, b.y, b.z, 0.5, 1.1);
        this.afloat += dt;
        if (this.rally) this.drop();
        v.y += ((water + R * 0.45 - b.y) * 30 - v.y * 4) * dt + 12 * dt;
        const k = Math.exp(-1.5 * dt); v.x *= k; v.z *= k;
        T.set(this.home.x - b.x, 0, this.home.z - b.z).normalize();
        v.addScaledVector(T, 1.1 * dt);
      }
    } else {
      this.afloat = 0;
      if (b.y - R < ground) {
        b.y = ground + R;
        if (this.rally) this.drop();
        if (ground - w.terrainAt(b.x, b.z) < 0.05) w.terrainNormalAt(b.x, b.z, N); else N.copy(UP);
        const vn = v.dot(N);
        if (vn < 0) {
          const bounce = vn < -1.3 ? 0.58 : 0;
          v.addScaledVector(N, -(1 + bounce) * vn);
          if (bounce && this.quiet === 0 && vn < -3) { this.onSound('step_sand', b.x, b.y, b.z, Math.min(0.7, -vn * 0.08), 0.8); this.quiet = 0.15; }
        }
        const k = Math.exp(-1.15 * dt); v.x *= k; v.z *= k;       // sand is slow
        if (v.lengthSq() < 0.012) v.set(0, 0, 0);
      }
    }
    // ---- it turns as it travels
    const sp = Math.hypot(v.x, v.z);
    if (sp > 0.02) this.mesh.rotateOnWorldAxis(T.set(v.z / sp, 0, -v.x / sp), sp / R * dt);
    // lost: far out to sea, stuck in the water, or fallen somewhere it should not be
    if (this.afloat > 40 || b.y < -3 || Math.hypot(b.x - this.home.x, b.z - this.home.z) > 140) { b.copy(this.home); b.y += 1.5; v.set(0, 0, 0); this.afloat = 0; }
  }
}

interface Stack { x: number; y: number; z: number; group: THREE.Group; stones: THREE.Mesh[]; top: number; seed: number }

/**
 * Little towers of beach stones the player can add to, one stone at a time. A full tower can be knocked over to
 * start again.
 */
export class StoneStacks {
  static readonly FULL = 8;
  readonly group = new THREE.Group();
  onSound: (name: string, volume: number, rate: number) => void = () => {};
  onSay: (text: string) => void = () => {};
  private stacks: Stack[] = [];
  private pending: { at: number; stack: Stack } | null = null;
  private fallen: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number; floor: number }[] = [];
  private clock = 0;
  private readonly mats = [0x8d8a82, 0x9a968c, 0x7c7a75, 0xa39c8e, 0x86827a].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.92, flatShading: true }));

  constructor(private world: World, near: [number, number][]) {
    near.forEach(([cx, cz], i) => {
      // the flattest open spot a few steps from the given point
      let best: [number, number] | null = null, flat = 0.9;
      for (let a = 0; a < 12; a++) for (const d of [0, 2, 3.5]) {
        const x = cx + Math.sin(a * Math.PI / 6) * d, z = cz + Math.cos(a * Math.PI / 6) * d, s = world.terrainSteepAt(x, z), y = world.terrainAt(x, z);
        if (s > flat && y > 0.7 && world.climbAt(x, z) - y < 0.05 && world.groundAt(x, z, y) - y < 0.05) { flat = s; best = [x, z]; }
      }
      if (!best) return;
      const st: Stack = { x: best[0], y: world.terrainAt(best[0], best[1]) - 0.03, z: best[1], group: new THREE.Group(), stones: [], top: 0, seed: 77 + i * 131 };
      st.group.position.set(st.x, st.y, st.z);
      this.group.add(st.group);
      this.stacks.push(st);
      for (let k = 0; k < 3; k++) this.add(st);
      world.addCollider(st.x, st.z, 0.32);
    });
  }

  get spots(): { x: number; z: number }[] { return this.stacks; }

  offer(player: Player): Offer | null {
    if (this.pending) return null;
    const p = player.pos;
    for (const st of this.stacks) {
      if (Math.hypot(st.x - p.x, st.z - p.z) > 1.35 || Math.abs(st.y - p.y) > 1.2) continue;
      const face = () => { player.yaw = Math.atan2(st.x - p.x, st.z - p.z); };
      if (st.stones.length >= StoneStacks.FULL) return { text: '把石堆推倒重来', at: { x: st.x, y: st.y + 0.5, z: st.z }, act: () => { face(); player.gesture('push', 0.9); this.topple(st); } };
      return {
        text: `往石堆上叠一块石头 · 已有 ${st.stones.length} 块`, at: { x: st.x, y: st.y + 0.12 + st.stones.length * 0.09, z: st.z }, act: () => {
          face();
          player.gesture('take', 0.95);
          this.pending = { at: this.clock + 0.5, stack: st };
        },
      };
    }
    return null;
  }

  update(dt: number): void {
    this.clock += dt;
    if (this.pending && this.clock >= this.pending.at) {
      const st = this.pending.stack;
      this.pending = null;
      this.add(st);
      this.onSound('knock', 0.5, 1.15 + st.stones.length * 0.05);
      const n = st.stones.length;
      this.onSay(n >= StoneStacks.FULL ? `叠到第 ${n} 块，稳稳当当，到顶了` : n >= 6 ? `第 ${n} 块，开始有点晃了` : `叠上了第 ${n} 块石头`);
    }
    if (!this.fallen.length) return;
    for (const f of this.fallen) {
      f.life -= dt;
      const m = f.mesh;
      if (m.position.y > f.floor || f.vel.y > 0) {
        f.vel.y -= 14 * dt;
        m.position.addScaledVector(f.vel, dt);
        m.rotation.x += f.vel.z * 2 * dt; m.rotation.z -= f.vel.x * 2 * dt;
        if (m.position.y <= f.floor) { m.position.y = f.floor; f.vel.set(0, 0, 0); }
      }
      if (f.life < 0.4) m.scale.multiplyScalar(Math.max(0.01, f.life / 0.4) ** 0.2);
      if (f.life <= 0) m.removeFromParent();
    }
    this.fallen = this.fallen.filter((f) => f.life > 0);
  }

  /** One more stone on top: each a little smaller than the one under it, never quite centred. */
  private add(st: Stack): void {
    const k = st.stones.length, rnd = seeded(st.seed + k * 17);
    const w = 0.3 * 0.84 ** k * (0.9 + rnd() * 0.2), h = (0.085 + rnd() * 0.035) * 0.93 ** k, d = w * (0.72 + rnd() * 0.22);
    const geo = new THREE.IcosahedronGeometry(1, 1), pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      // the same corner gets the same push wherever it is repeated, so the stone stays closed
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), j = 1 + 0.16 * Math.sin(x * 12.9 + y * 78.2 + z * 37.7 + st.seed + k);
      pos.setXYZ(i, x * w * j, y * h * (y < 0 ? 0.8 : 1) * j, z * d * j);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, this.mats[Math.floor(rnd() * this.mats.length)]);
    m.position.set((rnd() - 0.5) * w * 0.3, st.top + h * 0.8, (rnd() - 0.5) * w * 0.3);
    m.rotation.set((rnd() - 0.5) * 0.12, rnd() * 6.28, (rnd() - 0.5) * 0.12);
    m.castShadow = true; m.receiveShadow = true;
    m.userData.h = h;
    st.top += h * 1.62;
    st.group.add(m);
    st.stones.push(m);
  }

  private topple(st: Stack): void {
    this.onSound('pebbles', 0.8, 0.9);
    const a = Math.random() * 6.28;
    while (st.stones.length > 2) {
      const m = st.stones.pop()!, i = st.stones.length;
      st.top -= (m.userData.h as number) * 1.62;
      this.fallen.push({ mesh: m, vel: new THREE.Vector3(Math.sin(a + i * 0.5) * (0.8 + i * 0.22), 0.6 + i * 0.12, Math.cos(a + i * 0.5) * (0.8 + i * 0.22)), life: 3.5, floor: 0.06 });
    }
    this.onSay('哗啦一声，石堆倒了');
  }
}
