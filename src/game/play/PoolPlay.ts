import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { POOL, POOL_LEVEL, ROCK, ROPE } from '../../world/Pool';
import type { Offer } from '../Interact';
import { G as SHARED, GLSL_COMMON, allUniforms, throughEyes } from '../../render/globals';
import { seat, smooth, type PlayCtx, type Toy } from './kit';
import { Walkup } from './walkup';

const G = 9.8, FAR = 130, DROPS = 150;
/** The rope waits and starts at this angle, back from hanging straight. */
const BACK = -0.734;
/** Height of the fists above the feet in the hanging pose, in body heights. */
const REACH = 1.1;

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), AHEAD = new THREE.Vector3(), SIDE = new THREE.Vector3();
const DOWN = new THREE.Vector3(0, -1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), WAY = new THREE.Vector3();

/**
 * The plunge pool under the waterfall: a rope on the leaning tree to swing out on and let go, and a rock to dive from
 * (with the knees pulled up on the way down it is a bomb, and the splash is bigger).
 */
export class PoolPlay implements Toy {
  private group = new THREE.Group();
  private rope: THREE.Group;
  private walk: Walkup;
  private mode: '' | 'rope' | 'dive' = '';
  // ---- the rope: which way it hangs from the knot, its swing, seconds since it was let go
  private hang = new THREE.Vector3(); private rest = new THREE.Vector3(); private angle = 0; private speed = 0; private grip = 0; private free = 99; private creaked = false;
  // ---- the dive: seconds, where the body's middle is, its speed, how far it has turned, whether it is curled up
  private t = 0; private mid = new THREE.Vector3(); private vel = new THREE.Vector3(); private turn = 0; private tuck = 0; private curled = false; private under = 0;
  // ---- splashes
  private drops: THREE.InstancedMesh; private ring: THREE.Mesh; private readonly age = { value: 9 };
  private fly: { p: THREE.Vector3; v: THREE.Vector3; r: number }[] = []; private burst = 99; private wide = 1; private falling = 0;

  /** Somebody went into the pool from a height, and how: curled up, head first, off the rope, or flat. */
  onEntry: ((how: 'tuck' | 'dive' | 'swing' | 'flop') => void) | null = null;
  private high = 0; private swung = 0;

  constructor(private ctx: PlayCtx) {
    const w = ctx.world, c = Math.cos(ROPE.yaw), s = Math.sin(ROPE.yaw);
    this.rope = ctx.models.spawn('poolRope');
    this.rope.position.set(ROPE.x + s * ROPE.knot.z, ROPE.y + ROPE.knot.y, ROPE.z + c * ROPE.knot.z);
    this.rest.set(ROPE.x + ROPE.peg.x * c + ROPE.peg.z * s, ROPE.y + ROPE.peg.y, ROPE.z - ROPE.peg.x * s + ROPE.peg.z * c).sub(this.rope.position).normalize();
    this.hang.copy(this.rest);
    this.drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshLambertMaterial({ color: 0xeefaff, transparent: true, opacity: 0.62 }), DROPS);
    this.drops.frustumCulled = false; this.drops.count = 0;
    // rings of foam running outwards, broken up like all foam here
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { ...allUniforms(), uAge: this.age }, transparent: true, depthWrite: false, fog: false,
      vertexShader: 'varying vec2 vP; varying vec3 vW; void main() { vP = uv * 2.0 - 1.0; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        ${GLSL_COMMON}
        uniform float uAge; varying vec2 vP; varying vec3 vW;
        void main() {
          float r = length(vP), n = texture2D(uNoiseTex, vW.xz * 0.31).r * 0.6 + texture2D(uNoiseTex, vW.xz * 0.93 + 0.3).g * 0.4;
          float a = smoothstep(0.16, 0.0, abs(r - 0.82 + (n - 0.5) * 0.16)) + 0.6 * smoothstep(0.11, 0.0, abs(r - 0.52 + (n - 0.5) * 0.14));
          a += smoothstep(0.7, 0.0, r) * exp(-uAge * 1.6) * 0.9;                 // the white patch where one went in
          a *= smoothstep(0.3, 0.62, n + 0.3 * exp(-uAge * 2.0)) * exp(-uAge * 1.5) * smoothstep(2.4, 1.6, uAge) * smoothstep(1.0, 0.9, r);
          gl_FragColor = vec4(uSunColor * 0.15 + uAmbient * 0.28, clamp(a, 0.0, 0.9));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.ring.renderOrder = 10;
    for (let i = 0; i < DROPS; i++) this.fly.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: 0 });
    this.group.add(this.rope, this.drops, this.ring);
    ctx.group.add(this.group);
    this.walk = new Walkup(ctx.player, (x, z, y) => w.groundAt(x, z, y));
    this.aim();
  }

  get ride(): string { return this.mode === 'rope' ? 'rope' : this.mode === 'dive' ? 'dive' : ''; }
  get busy(): boolean { return this.mode !== ''; }

  offer(player: Player): Offer | null {
    const p = player.pos;
    if (this.busy || this.walk.busy || player.state !== 'ground' || Math.hypot(p.x - POOL.x, p.z - POOL.z) > 30) return null;
    const dx = p.x - ROPE.x, dz = p.z - ROPE.z, s = Math.sin(ROPE.yaw), c = Math.cos(ROPE.yaw), f = dx * s + dz * c, a = dx * c - dz * s;
    if (Math.abs(a) < 1.1 && f > 0.6 && f < 4.3 && Math.abs(p.y - ROPE.y - ROPE.deck) < 0.4) return { text: '抓住绳子荡出去', act: () => this.grab() };
    if (Math.hypot(p.x - ROCK.x, p.z - ROCK.z) < 1.7 && Math.abs(p.y - ROCK.y) < 0.55) return { text: '跳水', act: () => this.leap() };
    return null;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.mode === 'dive') { if (!this.curled && this.under === 0) hint('空格 抱膝跳，水花更大'); return; }
    if (this.mode !== 'rope') return;
    hint('抓紧绳子 · 空格 松手跳进水里');
    if (this.angle < -0.5 && this.t > 1.2) offer('回到木台上', () => this.back());
  }

  // ---------------------------------------------------------------- the rope
  private grab(): void {
    const s = Math.sin(ROPE.yaw), c = Math.cos(ROPE.yaw), x = ROPE.x + s * ROPE.stand, z = ROPE.z + c * ROPE.stand, y = ROPE.y + ROPE.deck;
    this.ctx.face(ROPE.yaw, 0.12);
    this.walk.start({ x, z, yaw: ROPE.yaw, y }, () => {
      this.ctx.player.startPose('idle', { x, z, y, yaw: ROPE.yaw, lock: true });
      if (this.ctx.player.state !== 'pose') return;
      this.mode = 'rope'; this.t = 0; this.grip = 0; this.angle = BACK; this.speed = 0; this.creaked = false;
    });
  }

  private back(): void {
    const s = Math.sin(ROPE.yaw), c = Math.cos(ROPE.yaw);
    this.mode = ''; this.free = 0; this.speed = 0;
    this.ctx.player.endPose(ROPE.x + s * (ROPE.stand - 0.5), ROPE.z + c * (ROPE.stand - 0.5), ROPE.y + ROPE.deck);
  }

  private swing(dt: number, input: Input | null): void {
    const pl = this.ctx.player, h = pl.character.height, s = Math.sin(ROPE.yaw), c = Math.cos(ROPE.yaw), K = this.rope.position;
    this.t += dt;
    this.grip = Math.min(1, this.grip + dt / 0.45);
    if (this.grip >= 1) {
      if (this.speed === 0 && this.angle === BACK) { this.speed = 0.85; pl.poseSwap('bar'); this.ctx.audio.playAt('rustle', K.x, K.y, K.z, 0.4, 4, 30); }
      this.speed += (-(G / ROPE.hold) * Math.sin(this.angle) - 0.05 * this.speed) * dt; this.angle += this.speed * dt;
      // back over the deck the feet stop the swing, and push off again
      if (this.angle < BACK) { this.angle = BACK; this.speed = 0.55; }
      const mid = Math.abs(this.angle) < 0.12;
      if (mid && !this.creaked) this.ctx.synth.creak(K.x, K.y, K.z, 0.7 + Math.random() * 0.2, 0.9);
      this.creaked = mid;
    }
    const sn = Math.sin(this.angle), cs = Math.cos(this.angle);
    A.set(s * sn, -cs, c * sn);
    this.hang.copy(this.rest).lerp(A, smooth(0, 1, this.grip)).normalize();
    this.aim();
    // the hands stay at their place on the rope, the body follows a little late
    A.copy(this.hang).multiplyScalar(ROPE.hold).add(K);
    const lean = this.angle * smooth(BACK, -0.25, this.angle) * 0.75, up = (throughEyes ? 0.97 : REACH) * h, back = throughEyes ? 0.38 : 0.16, by = throughEyes ? 0.13 : 0;      // seen through the eyes the rope stays an arm's length off, a little to one side
    AHEAD.set(s, 0, c);
    if (this.grip >= 1) {
      seat(pl, A.x - AHEAD.x * (up * Math.sin(-lean) + back) + AHEAD.z * by, A.y - up * Math.cos(lean), A.z - AHEAD.z * (up * Math.sin(-lean) + back) - AHEAD.x * by, ROPE.yaw, -lean);
    }
    const w = smooth(0.2, 0.9, this.grip), ch = pl.character;
    for (const [side, d] of [['L', -0.055], ['R', 0.055]] as const) {
      B.copy(A).addScaledVector(this.hang, d);
      ch.reach(side, B, { stick: C.copy(this.hang).negate(), knuckles: D.set(side === 'L' ? -0.5 : 0.5, 0, 1).applyAxisAngle(S.set(0, 1, 0), ROPE.yaw), weight: w, bend: SIDE.set(side === 'L' ? 1 : -1, -0.4, 0).applyAxisAngle(S, ROPE.yaw) });
      ch.fingers(side, 0.95, w);
    }
    if (this.grip >= 1 && input?.hit('Space')) {
      const v = this.speed * ROPE.hold;
      this.mode = ''; this.free = 0; this.falling = 3; this.swung = v;
      pl.launch(s * v * cs * 1.05, v * sn + 2.2, c * v * cs * 1.05);
      this.ctx.store.add('pool.swings');
    }
  }

  /** Turns the rope to the way it hangs. */
  private aim(): void { this.rope.quaternion.setFromUnitVectors(DOWN, this.hang); }

  // ---------------------------------------------------------------- the dive
  private leap(): void {
    const s = Math.sin(ROCK.yaw), c = Math.cos(ROCK.yaw), x = ROCK.x + s * ROCK.edge, z = ROCK.z + c * ROCK.edge;
    this.ctx.face(ROCK.yaw, 0.3);
    this.walk.start({ x, z, yaw: ROCK.yaw, y: ROCK.y }, () => {
      const pl = this.ctx.player;
      pl.startPose('idle', { x, z, yaw: ROCK.yaw, lock: true });
      if (pl.state !== 'pose') return;
      this.mode = 'dive'; this.t = 0; this.turn = 0; this.tuck = 0; this.curled = false; this.under = 0;
      this.mid.set(x, pl.pos.y + 0.55 * pl.character.height, z);
      this.vel.set(s * 3.9, 3.1, c * 3.9);
    });
  }

  private dive(dt: number, input: Input | null): void {
    const pl = this.ctx.player, ch = pl.character, h = ch.height, s = Math.sin(ROCK.yaw), c = Math.cos(ROCK.yaw), READY = 0.6;
    this.t += dt;
    const air = this.t - READY;
    if (air > 0) {
      if (air - dt <= 0) this.ctx.audio.playAt('whoosh', this.mid.x, this.mid.y, this.mid.z, 0.35, 4, 30);
      if (!this.curled && this.under === 0 && input?.hit('Space')) { this.curled = true; pl.poseSwap('e_hug'); }
      this.vel.y -= (this.under > 0 ? -7 : G) * dt;
      if (this.under > 0) { const k = Math.exp(-dt * 3.2); this.vel.x *= k; this.vel.z *= k; this.vel.y *= k; }
      this.mid.addScaledVector(this.vel, dt);
    }
    this.tuck += ((this.curled ? 1 : 0) - this.tuck) * (1 - Math.exp(-dt * 10));
    // head first along the way one falls; curled up, once round
    if (air > 0) {
      const along = Math.atan2(-this.vel.y, Math.hypot(this.vel.x, this.vel.z)) + Math.PI / 2, want = this.curled ? 0.25 : Math.max(0.25, along * smooth(0.0, 0.75, air));
      this.turn += (want - this.turn) * (1 - Math.exp(-dt * (this.curled ? 5 : 9)));
    }
    const half = (0.55 - 0.3 * this.tuck) * h;
    seat(pl, this.mid.x - s * Math.sin(this.turn) * half, this.mid.y - Math.cos(this.turn) * half, this.mid.z - c * Math.sin(this.turn) * half, ROCK.yaw, this.turn);
    // arms: swing back, then up over the head and together
    if (this.tuck < 0.95) {
      const wind = smooth(0, 0.35, this.t) * (1 - smooth(0.38, 0.62, this.t)), over = smooth(0.42, 0.8, this.t), w = Math.max(wind, over) * (1 - this.tuck);
      if (w > 0.02) for (const e of [1, -1] as const) {
        A.set(e * (0.16 - 0.13 * over), 0.62 + 0.62 * over, -0.2 * wind * (1 - over) + 0.24 * over * (1 - over) + 0.03).multiplyScalar(h);
        if (over < 1 && over > 0) A.z += Math.sin(over * Math.PI) * 0.3 * h;
        ch.reach(e > 0 ? 'L' : 'R', ch.root.localToWorld(A), { weight: w, bend: B.set(e, 0, 0.2).applyQuaternion(ch.root.quaternion) });
        ch.fingers(e > 0 ? 'L' : 'R', 0.05, w);
      }
    }
    const lead = this.mid.y - Math.max(half, Math.cos(this.turn) < 0 ? -Math.cos(this.turn) * 0.75 * h : 0);
    if (this.under === 0 && lead < POOL_LEVEL) {
      this.under = 1e-3;
      this.splash(this.mid.x + this.vel.x * 0.05, this.mid.z + this.vel.z * 0.05, this.curled ? 1.5 : 0.75);
      this.ctx.store.add('pool.dives');
      this.onEntry?.(this.curled ? 'tuck' : 'dive'); this.high = 0;
    } else if (this.under > 0) this.under += dt;
    const bed = this.ctx.world.terrainAt(this.mid.x, this.mid.z);
    if ((this.under > 0 && (this.under > 0.55 || this.mid.y < bed + 0.75)) || air > 4) {
      this.mode = '';
      const deep = Math.max(bed + 0.1, Math.min(this.mid.y - 0.5 * h, POOL_LEVEL - 1.3));
      pl.pos.set(this.mid.x, deep, this.mid.z); pl.yaw = ROCK.yaw;
      pl.launch(this.vel.x * 0.5, -0.5, this.vel.z * 0.5);
    }
  }

  // ---------------------------------------------------------------- water thrown up
  private splash(x: number, z: number, size: number): void {
    this.burst = 0; this.wide = size;
    this.ring.position.set(x, POOL_LEVEL + 0.03, z);
    for (const d of this.fly) {
      const a = Math.random() * Math.PI * 2, out = (0.5 + Math.random() * 1.7) * size;
      d.p.set(x + Math.cos(a) * 0.3 * size, POOL_LEVEL, z + Math.sin(a) * 0.3 * size);
      d.v.set(Math.cos(a) * out, (2.2 + Math.random() * 3.4) * Math.sqrt(size), Math.sin(a) * out);
      d.r = (0.011 + Math.random() ** 2 * 0.034) * Math.sqrt(size);
    }
    this.ctx.audio.playAt(size > 1 ? 'splash_big' : 'splash_mid', x, POOL_LEVEL, z, 0.55 + 0.3 * size, 6, 70);
  }

  private spray(dt: number): void {
    if (this.burst > 2.4) { this.drops.count = 0; this.age.value = 9; return; }
    this.burst += dt;
    let n = 0;
    for (const d of this.fly) {
      d.v.y -= G * dt; d.p.addScaledVector(d.v, dt);
      if (d.p.y < POOL_LEVEL - 0.05) continue;
      // drawn out along their way; right before the lens they would be as big as eggs
      const v = d.v.length(), q = d.r * Math.min(1, 0.08 + d.p.distanceTo(SHARED.uCamPos.value) * 0.18);
      S.set(q, q * (1.2 + 0.35 * v), q); this.drops.setMatrixAt(n++, M.compose(d.p, Q.setFromUnitVectors(UP, WAY.copy(d.v).multiplyScalar(1 / (v || 1))), S));
    }
    this.drops.count = n; this.drops.instanceMatrix.needsUpdate = true;
    this.ring.scale.setScalar(this.wide * (0.7 + 2.9 * (1 - Math.exp(-this.burst * 1.5))));
    this.age.value = this.burst;
  }

  update(dt: number, time: number, input: Input | null): void {
    const cam = this.ctx.camera.position, near = Math.hypot(cam.x - POOL.x, cam.z - POOL.z) < FAR, pl = this.ctx.player;
    this.group.visible = near;
    this.walk.update(dt);
    if (this.busy && (pl.state !== 'pose' || !pl.poseLock)) { this.mode = ''; this.free = 0; }      // taken away by something else
    if (this.mode === 'rope') this.swing(dt, input);
    else if (this.mode === 'dive') this.dive(dt, input);
    if (!near) return;
    if (this.mode !== 'rope') {
      // let go it swings on by itself, and in the end somebody's cord has it back at its peg
      this.free += dt;
      if (this.free < 9) { this.speed += (-(G / ROPE.hold) * Math.sin(this.angle) - 0.35 * this.speed) * dt; this.angle += this.speed * dt; }
      A.set(Math.sin(ROPE.yaw) * Math.sin(this.angle), -Math.cos(this.angle), Math.cos(ROPE.yaw) * Math.sin(this.angle));
      B.copy(this.rest); B.x += 0.004 * Math.sin(time * 1.1); B.normalize();
      this.hang.copy(A).lerp(B, smooth(4, 8.5, this.free)).normalize();
      this.aim();
    }
    // what the others on the deck see of a fall that nothing here has steered
    if (pl.state === 'air') this.high = Math.max(this.high, pl.pos.y);
    else {
      if (pl.state === 'swim' && this.high > POOL_LEVEL + 1.9 && this.mode === '') this.onEntry?.(this.falling > 0 && this.swung > 3.6 ? 'swing' : 'flop');
      this.high = 0;
    }
    if (this.falling > 0) { this.falling -= dt; if (pl.state === 'swim') { this.falling = 0; this.splash(pl.pos.x, pl.pos.z, 1.1); } else if (pl.state === 'ground') this.falling = 0; }
    this.spray(dt);
  }
}
