import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Contact } from '../../player/Touch';
import { ALONG, into, OUT, out, ROPE, TOP } from '../../world/seafall/ground';
import type { Offer } from '../Interact';
import { makePiton } from '../items/models';
import { seat, type PlayCtx, type Toy } from '../play/kit';
import { Walkup } from '../play/walkup';

/** on the rope: height of the harness end, metres along the cliff off the rope's own line, how far the rock is turned towards the falls there, how far the feet are off it, and how fast each changes */
interface Hang { y: number; side: number; turn: number; drift: number; off: number; push: number; gone: number; from: 'top' | 'foot' }

const PARTS = 44, STANCE = 0.34, OWN = 0.6, SIDE = 2;
/** the pins in the level rock that hold the rope, and where one clips on and gets off again */
const PINS = { u: ROPE.u, w: ROPE.w }, EDGE = { u: -26.5, w: ROPE.w };
const YAW = Math.atan2(-OUT.x, -OUT.z), BESIDE = 0.5;
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), HAND = new THREE.Vector3(), BELT = new THREE.Vector3(), M = new THREE.Matrix4(), NONE = new THREE.Matrix4().makeScale(0, 0, 0);
const { clamp, lerp } = THREE.MathUtils;
/** the rock as it was felt: heights from LOW up, places along the cliff from -WIDE to WIDE off the rope's line */
const LOW = 3, HIGH = 46, DY = 0.25, WIDE = 3, DW = 0.25, ROWS = Math.round((TOP.y - LOW) / DY) + 1, COLS = Math.round(2 * WIDE / DW) + 1;

/**
 * The fixed rope beside the sea-cliff waterfall: clip on at the top and walk down the rock backwards, step by step, or
 * take it at the foot and walk up. The jump key pushes off from the wall.
 */
export class Descent implements Toy {
  private hang: Hang | null = null;
  /** away from the rock, where one hangs, and the way the camera was last asked to look */
  private n = new THREE.Vector3(OUT.x, 0, OUT.z); private seen = YAW;
  private rope: THREE.InstancedMesh[];
  private walk: Walkup;
  private pins = new THREE.Vector3(); private foot: { x: number; z: number; y: number };
  private feet = { L: new THREE.Vector3(), R: new THREE.Vector3() }; private planted = 0;
  /** the way the rope runs up out of the hands */
  private lead = new THREE.Vector3(0, 1, 0);
  private drawn = ''; private clear = 0; private lip = 0; private iron = new THREE.Group();
  private wall = new Float32Array(ROWS * COLS);

  constructor(private ctx: PlayCtx) {
    this.rope = ctx.models.spawnMany('ropeLine', PARTS, 0xe8792f);
    for (const m of this.rope) { m.castShadow = false; m.frustumCulled = false; m.material = laid(m.material as THREE.Material); ctx.group.add(m); }
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    this.feel();
    this.lip = this.rock(HIGH) + 0.02;
    const [px, pz] = out(PINS.u, PINS.w);
    this.pins.set(px, TOP.y + 0.1, pz);
    // two pins in the level rock, leaning back against the pull
    for (const s of [-0.13, 0.13]) {
      const p = makePiton(), [x, z] = out(PINS.u - 0.05, PINS.w + s);
      p.position.set(x, TOP.y - 0.01, z); p.rotation.set(-1.2, Math.atan2(-OUT.x, -OUT.z), 0, 'YXZ'); this.iron.add(p);
    }
    ctx.group.add(this.iron);
    // the foot of the wall is hollow: one stands clear of what juts out above
    this.clear = Math.max(...[3.5, 4.5, 5.5, 6.5, 7.5, 8.5].map((y) => this.rock(y))) + 0.95;
    const [fx, fz] = out(this.clear, ROPE.w);
    this.foot = { x: fx, z: fz, y: ctx.world.groundAt(fx, fz, LOW) };
  }

  get busy(): boolean { return !!this.hang; }
  /** seen through one's own eyes; from outside the camera stands a little to the side */
  private get own(): boolean { return this.ctx.player.character.headless; }
  private get beside(): number { return this.own ? 0 : BESIDE; }

  offer(player: Player): Offer | null {
    const p = player.pos, [u, w] = into(p.x, p.z);
    if (this.walk.busy || Math.abs(w - ROPE.w) > 2) return null;
    if (Math.abs(p.y - TOP.y) < 1 && Math.hypot(u - PINS.u, w - PINS.w) < 1.5) return { text: '扣上绳子，倒退着走下崖壁', at: { x: this.pins.x, y: this.pins.y + 0.15, z: this.pins.z }, knob: true, act: () => this.start('top') };
    if (Math.hypot(p.x - this.foot.x, p.z - this.foot.z) < 1.5 && Math.abs(p.y - this.foot.y) < 1) return { text: '扣上绳子，蹬着岩壁上崖顶', act: () => this.start('foot') };
    return null;
  }

  private start(from: Hang['from']): void {
    const [x, z] = from === 'top' ? out(EDGE.u, EDGE.w) : [this.foot.x, this.foot.z];
    this.walk.start({ x, z, yaw: YAW, y: from === 'top' ? TOP.y : this.foot.y }, () => {
      this.hang = { y: from === 'top' ? HIGH - 0.9 : this.foot.y + 0.75, side: 0, turn: 0, drift: 0, off: 0.02, push: 0, gone: 0, from };
      this.ctx.player.startPose('hang', { x, y: this.hang.y, z, yaw: YAW, lock: true });
      this.ctx.player.touch.start({ seconds: 1e9, eyes: null, held: () => this.step(), L: this.grip(0), R: this.grip(1) });
      this.ctx.synth.clack(x, this.hang.y + 1, z, 1.7, 0.5);
      this.ctx.face(YAW, this.own ? 0.62 : 0.12, this.beside); this.seen = YAW;
      this.planted = 0;
    });
  }

  /** Seen through one's own eyes both fists are on the rope, one above the other; seen from outside the clip does it. */
  private grip(k: 0 | 1) {
    return (_t: number, c: Contact): boolean => {
      const h = this.hang, own = this.own;
      c.weight = own ? 1 : 0; c.fist = true; c.curl = 1;
      if (h && own) {
        c.into.set(this.lead.x, this.lead.y, this.lead.z); c.fingers.copy(this.n).multiplyScalar(-1).addScaledVector(Y.set(this.n.z, 0, -this.n.x), k ? 0.5 : -0.5).normalize();
        c.at.copy(HAND).addScaledVector(this.lead, k ? -0.17 - 0.05 * Math.sin(h.gone / STRIDE * Math.PI * 2) : 0.03);
      }
      return !!h;
    };
  }

  private letGo(): void { if (this.hang) { this.hang = null; this.ctx.player.touch.stop(); } }

  overlay(_offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const h = this.hang;
    if (h) hint(`绳降中 · 离地 ${Math.max(0, Math.round(h.y - this.foot.y))} 米 · W S 收放绳 · A D 横移 · 空格 蹬壁`);
  }

  /** Goes over the rock and the hillside once, column by column, and notes how far out the wall stands at every height. Whatever juts out counts for all that lies under it. */
  private feel(): void {
    const w = this.ctx.world, STEP = 0.12;
    for (let c = 0; c < COLS; c++) {
      let r = 0, was = -9;
      for (let u = 1.5; r < ROWS && u > -34; u -= STEP) {
        const [x, z] = out(u, ROPE.w - WIDE + c * DW), y = w.groundAt(x, z, 70);
        for (; r < ROWS && LOW + r * DY < y; r++) this.wall[r * COLS + c] = u + STEP * (y - was > 1 ? 0.5 : (y - LOW - r * DY) / Math.max(0.01, y - was));
        was = y;
      }
      for (; r < ROWS; r++) this.wall[r * COLS + c] = -34;
    }
  }

  /** How far out the rock stands at a height, `side` metres along the cliff from the line of the rope. */
  private rock(y: number, side = 0): number {
    const a = clamp((y - LOW) / DY, 0, ROWS - 1.001), b = clamp((side + WIDE) / DW, 0, COLS - 1.001), i = Math.floor(a), k = Math.floor(b), t = this.wall, o = i * COLS + k;
    return lerp(lerp(t[o], t[o + 1], b - k), lerp(t[o + COLS], t[o + COLS + 1], b - k), a - i);
  }

  private surface(y: number, side: number, to: THREE.Vector3): THREE.Vector3 { const [x, z] = out(this.rock(y, side), ROPE.w + side); return to.set(x, y, z); }

  update(dt: number, _time: number, input: Input | null): void {
    const pl = this.ctx.player;
    this.walk.update(dt);
    if (this.hang && (pl.state !== 'pose' || pl.posing !== 'hang')) this.letGo();
    if (this.hang) this.go(this.hang, dt, input);
    this.draw();
  }

  private go(h: Hang, dt: number, input: Input | null): void {
    const w = this.ctx.world, pl = this.ctx.player;
    let ix = 0, iy = 0;
    if (input) {
      ix = clamp(input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, -1, 1);
      iy = clamp(input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY, -1, 1);
      if (input.hit('Space') && h.off < 0.2) { h.push = 4.4; this.clack(h, 0.5, 0.4); }
    }
    h.push -= 7.5 * dt; h.off += h.push * dt;
    if (h.off <= 0) { if (h.push < -1.2) { this.clack(h, 0.65, 0.4); this.planted = 0; } h.off = 0; h.push = 0; }
    const free = h.off > 0.12, was = h.y;
    h.y += (iy > 0 ? iy * (free ? 0.4 : 1.5) : iy * (free ? 6 : 1.9)) * dt - (free && h.push < 3 ? 1.6 * dt : 0);
    // left and right as the picture shows them
    const yaw = YAW + h.turn, across = -ix * Math.cos(this.ctx.camYaw() - yaw);
    h.drift += (across * (free ? 2.6 : 1.1) - h.drift) * (1 - Math.exp(-dt * 5));
    // the higher up, the less rope there is to swing on
    const reach = Math.min(SIDE, (HIGH - h.y) * 0.22);
    h.side = clamp(h.side + h.drift * Math.cos(h.turn) * dt - (free ? h.side * 0.5 * dt : 0), -reach, reach);
    h.gone += Math.abs(h.y - was) + Math.abs(h.drift) * dt * 0.6;
    if (h.y > HIGH - 0.6) { this.off(true); return; }
    // which way the rock faces here: one hangs square to it
    this.surface(h.y + 0.6, h.side - 0.9, A); this.surface(h.y + 0.6, h.side + 0.9, B);
    // (not yet at the top, where the brook runs in its bed close by)
    const slant = THREE.MathUtils.smoothstep(HIGH - h.y, 2, 6) * Math.atan(((B.x - A.x) * OUT.x + (B.z - A.z) * OUT.z) / 1.8);
    h.turn += (clamp(slant, -0.8, 0.8) - h.turn) * (1 - Math.exp(-dt * 2.2));
    const n = this.n.set(OUT.x * Math.cos(h.turn) - ALONG.x * Math.sin(h.turn), 0, OUT.z * Math.cos(h.turn) - ALONG.z * Math.sin(h.turn));
    if (Math.abs(Math.atan2(Math.sin(this.seen - yaw), Math.cos(this.seen - yaw))) > 0.2) {
      // the picture comes round with the climber, unless the player has chosen another one
      const off = this.ctx.camYaw() - Math.PI - this.seen - this.beside / 2;
      if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 0.7) this.ctx.face(yaw, undefined, this.beside);
      this.seen = yaw;
    }
    // the rock under the feet, and how it leans
    this.surface(h.y + 0.25, h.side, A); this.surface(h.y + 1.05, h.side, B); this.surface(h.y - 0.45, h.side, C);
    const lean = clamp(Math.atan2((C.x - B.x) * n.x + (C.z - B.z) * n.z, 1.5), -0.5, 1) * Math.max(0, 1 - h.off * 0.5), away = (this.own ? OWN : STANCE) + h.off, tip = lean * (this.own ? 0.12 : 0.72);
    const x = A.x + n.x * away, z = A.z + n.z * away, ground = w.groundAt(x, z, h.y + 0.6);
    if (h.y <= this.foot.y + 0.75 && h.y < was + 1e-6 && ground > this.foot.y - 0.8 && h.y - ground < 0.3 || h.y < this.foot.y + 0.1) { this.off(false); return; }
    const bob = free ? 0 : Math.abs(Math.sin(h.gone / STRIDE * Math.PI * 2)) * 0.012;
    pl.poseSpeed = 0;
    seat(pl, x, h.y + bob, z, yaw, tip, h.drift * 0.1);
  }

  private clack(h: Hang, pitch: number, volume: number): void { this.surface(h.y, h.side, C); this.ctx.synth.clack(C.x, C.y, C.z, pitch, volume); }

  private off(top: boolean): void {
    const h = this.hang!, pl = this.ctx.player, whole = h.from === (top ? 'foot' : 'top');
    this.letGo();
    if (top) { const [x, z] = out(EDGE.u, EDGE.w); pl.endPose(x, z, this.ctx.world.groundAt(x, z, TOP.y + 0.5)); }
    else {
      const [x0, z0] = out(this.clear, ROPE.w + h.side), y = this.ctx.world.groundAt(x0, z0, this.foot.y + 0.9);
      if (Math.abs(y - this.foot.y) < 0.7) pl.endPose(x0, z0, y); else pl.endPose(this.foot.x, this.foot.z, this.foot.y);
    }
    if (!whole) return;
    const n = this.ctx.store.add(top ? 'seafall.up' : 'seafall.down');
    this.ctx.notify(top ? '回到崖顶了，绳子已解开' : n === 1 ? '稳稳落在石滩上，回头看看走下来的崖壁' : `稳稳落地 · 第 ${n} 次走下海崖`);
  }

  /** The feet on the rock: one stands while the other is lifted over to its next place. Called once the body hangs where it belongs. */
  private step(): void {
    const h = this.hang, ch = this.ctx.player.character, n = this.n;
    if (!h) return;
    const on = 1 - THREE.MathUtils.smoothstep(h.off, 0.02, 0.35);
    if (on <= 0) return;
    const down = this.last > h.y ? -1 : 1, phase = h.gone / STRIDE; this.last = h.y;
    for (const [s, k] of [['L', 0], ['R', 0.5]] as const) {
      const u = (phase + k) % 1, up = u < 0.6 ? 0 : Math.sin((u - 0.6) / 0.4 * Math.PI), along = u < 0.6 ? 0.5 - u / 0.6 : -0.5 + (u - 0.6) / 0.4;
      // stands still on the rock while the body moves on past it
      const y = h.y + 0.30 + along * STRIDE * 0.6 * down, f = this.feet[s];
      this.surface(y, h.side + (s === 'L' ? 0.15 : -0.15) * Math.cos(h.turn), f);
      f.addScaledVector(n, 0.1 + up * 0.13);
      Z.set(-n.x * 0.35, 0.94, -n.z * 0.35); X.set(n.x, 0.35, n.z).normalize();
      ch.reachFoot(s, f, Z, X, on * 0.95);
    }
    const count = Math.floor(phase * 2);
    if (count !== this.planted) { this.planted = count; this.ctx.synth.clack(this.feet.L.x, this.feet.L.y, this.feet.L.z, 0.55 + (count % 2) * 0.08, 0.13); }
  }
  private last = 0;

  /** The rope: from the pins over the edge and down the rock; somebody hanging on it takes it out to their harness. */
  private draw(): void {
    const cam = this.ctx.camera.position, near = Math.hypot(cam.x - this.pins.x, cam.z - this.pins.z) < 190, h = this.hang;
    for (const m of this.rope) m.visible = near;
    this.iron.visible = cam.distanceTo(this.pins) < 45;
    if (!near) return;
    const key = h ? 'on' : 'still';
    if (key === 'still' && this.drawn === key) return;
    this.drawn = key;
    // up to the hand that holds it, down through the harness, and what is left hangs on down the rock
    const pl = this.ctx.player, q = pl.character.root.quaternion, n = PARTS;
    const own = this.own, thick = own ? 0.7 : 1;
    HAND.set(-0.02, own ? 1.4 : 1.41, own ? 0.36 : 0.25).applyQuaternion(q).add(pl.pos); BELT.set(0.02, 1.02, 0.15).applyQuaternion(q).add(pl.pos);
    const hy = h ? HAND.y : LOW, [hu, hw] = into(HAND.x, HAND.z), [pu, pw] = into(BELT.x, BELT.z), edge = TOP.y + 0.05;
    // with somebody on it most of the pieces go where the rope is taut
    const split = h ? clamp(Math.round(n * (HIGH - hy) / (HIGH - LOW)), 4, n - 6) : 0;
    A.copy(this.pins);
    for (let i = 0; i < n; i++) {
      if (i === 0) { const [x, z] = out(this.lip + 0.05, ROPE.w); B.set(x, edge, z); }
      else if (h && i === split - 1) B.copy(BELT);
      else if (h && i < split) {
        const t = i / (split - 2), y = lerp(edge, hy, t), taut = lerp(this.lip + 0.05, hu, t);
        const w = lerp(ROPE.w, hw, t), [x, z] = out(t < 0.94 ? Math.max(this.rock(y, w - ROPE.w) + 0.05, taut) : taut, w); B.set(x, y, z);
      } else {
        const t = h ? (i - split + 1) / (n - split) : i / (n - 1), y0 = h ? BELT.y : HIGH, y = lerp(y0, this.foot.y + 0.15, t), loose = h ? 1 - t : 0;
        const w = h ? lerp(ROPE.w, pw, loose ** 1.6) : ROPE.w, u = this.rock(y, w - ROPE.w) + 0.05, [x, z] = out(h ? lerp(u, Math.max(u, pu), loose ** 3) : u, w); B.set(x, y, z);
      }
      if (h && i === split - 1) this.lead.subVectors(A, B).normalize();
      Z.subVectors(B, A); X.set(0, 1, 0).cross(Z);
      if (X.lengthSq() < 1e-8) X.set(OUT.z, 0, -OUT.x);
      X.normalize(); Y.crossVectors(Z, X).normalize(); X.multiplyScalar(thick); Y.multiplyScalar(thick);
      if (Z.lengthSq() < 1e-6) M.copy(NONE); else M.makeBasis(X, Y, Z).setPosition(A);
      for (const m of this.rope) m.setMatrixAt(i, M);
      A.copy(B);
    }
    for (const m of this.rope) m.instanceMatrix.needsUpdate = true;
  }
}
/** Kernmantle: the sheath's strands wound both ways, with a darker tracer thread, drawn on the plain line. */
function laid(plain: THREE.Material): THREE.Material {
  const m = plain.clone(), key = plain.customProgramCacheKey();
  m.customProgramCacheKey = () => `${key}|laid`;
  m.onBeforeCompile = (s, r) => {
    plain.onBeforeCompile(s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLine;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLine = vec3(position.xy, position.z * length(instanceMatrix[2].xyz));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLine;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float turn = atan(vLine.y, vLine.x), a = turn * 4.0 + vLine.z * 230.0, b = turn * 4.0 - vLine.z * 230.0;
        float seen = 1.0 - smoothstep(0.6, 2.4, fwidth(vLine.z) * 230.0), over = step(0.0, sin(a) * sin(b));
        float strand = mix(abs(sin(a * 2.0)), abs(sin(b * 2.0)), over);
        diffuseColor.rgb *= mix(0.86, 0.62 + 0.42 * strand, seen);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02, 0.03, 0.07), seen * step(0.86, sin(turn + vLine.z * 57.5)));`);
  };
  return m;
}

/** metres climbed for a pair of steps */
const STRIDE = 0.9;
