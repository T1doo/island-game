import * as THREE from 'three';
import type { Player } from '../../player/Player';
import { handLamp } from '../../render/lamps';
import type { World } from '../../world/World';
import * as held from '../held';

/** Movements that leave the left hand free to carry something. */
const FREE = new Set(['idle', 'walk', 'run', 'crouch', 'jump', 'fall', 'aim']);
/** Rests during which it stands on the ground beside the player. */
const RESTS = /^(sit|lie|lounge|chair|prone|kneel|e_meditate|e_hug|e_yoga|e_belly|e_pushup|e_warm)/;
/** Rides on which one sits with something across the hip: the lantern is out of the way, its light is not. */
const SEATED = new Set(['boat', 'sail', 'swing', 'slide', 'glide']);
/** Pastimes that stay in one place: it stands beside the player. */
const BESIDE = new Set(['fishing', 'archery', 'chess', 'piano', 'photo']);

const KEY = 'island.lantern.v1';

type Place = 'hand' | 'belt' | 'ground' | 'lap' | 'aboard';

/** On the bottom boards of a rowing boat, ahead of the rower's feet (the boat's own axes). */
const ABOARD = new THREE.Vector3(0.2, 0.1, 0.8);

/** How far it lights the way, and its colour: warm, and strong enough to walk by where no lamp stands. */
const REACH = 20, LIGHT = new THREE.Color(1.0, 0.70, 0.40), POWER = 1.7;
/** From the grip down to where its weight hangs. */
const LONG = 0.22;
/** Third person: the fist from the shoulder (left, up, forward), in metres of a grown body. */
const CARRY = new THREE.Vector3(0.085, -0.36, 0.33);

const V = new THREE.Vector3(), W = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), C = new THREE.Color();
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * The lantern every player owns. Lit, it is carried in the left hand; it hangs from the belt while both hands are busy
 * (climbing, swimming, flying, eating) and stands on the ground beside somebody who sits or lies down. It hangs from its
 * grip as a real one does and swings with every step. Its light is part of the shaders (render/lamps.ts), so lighting it
 * or putting it out costs nothing.
 */
export class Lantern {
  /** Goes into the scene: the lantern is placed in the world, not on a bone, because it hangs straight down whatever the hand does. */
  readonly group = new THREE.Group();
  on = false;
  /** 0 out, 1 burning: comes and goes softly. */
  level = 0;
  /** How much of the left arm it has, 0 to 1. In first person the view raises the hand itself (FirstPerson.lamp). */
  hold = 0;
  /** Where the flame is, in the world. */
  readonly flame = new THREE.Vector3();
  /** The rowing boat the player sits in. */
  boat: () => THREE.Object3D | null = () => null;
  onSwitch: (on: boolean) => void = () => {};
  /** The player has lit it before, now or on an earlier visit. */
  used = false;

  private model = held.make('lantern');
  private glow: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private place: Place = 'belt';
  private anchor = new THREE.Vector3(); private shift = new THREE.Vector3(); private wasAt = new THREE.Vector3();
  private bob = new THREE.Vector3(); private bobWas = new THREE.Vector3();
  private yaw = 0;
  private spot = new THREE.Vector3(); private standing = false;
  private light = new THREE.Vector3(); private lit = false;
  /** Tells the character that the hand is not empty, so that it does not stretch or fold its arms. */
  private token = new THREE.Object3D();

  constructor(private player: Player, private world: World, private persist = true) {
    if (persist) try { this.used = localStorage.getItem(KEY) !== null; } catch { /* storage unavailable: it is mentioned again */ }
    this.group.add(this.model); this.group.visible = false;
    this.group.name = 'lantern';
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { uLevel: { value: 0 }, uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vP; varying float vNear;
        void main() {
          vP = position.xy * 0.62;                                            // metres round the flame
          vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          vNear = smoothstep(0.5, 2.6, -mv.z);
          mv.xy += vP;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uLevel; uniform float uTime; varying vec2 vP; varying float vNear;
        void main() {
          // the flame: a drop with a pale heart, licking a little to the sides
          vec2 q = vP; float up = clamp((q.y + 0.020) / 0.055, 0.0, 1.0);
          q.x += (sin(uTime * 9.0 + q.y * 60.0) * 0.0016 + sin(uTime * 23.0) * 0.0007) * up;
          float wide = 0.0105 * sqrt(up) * (1.0 - up) * 2.3 * (0.94 + 0.06 * sin(uTime * 13.0));
          float body = up > 0.0 && up < 1.0 ? smoothstep(wide, wide * 0.35, abs(q.x)) : 0.0;
          float heart = up > 0.0 && up < 0.62 ? smoothstep(wide * 0.62, 0.0, abs(q.x)) * smoothstep(0.62, 0.3, up) : 0.0;
          vec3 c = vec3(1.0, 0.50, 0.14) * body * 2.2 + vec3(1.0, 0.86, 0.55) * heart * 2.2;
          // the glow in the glass and round it
          float d = length(vP), edge = smoothstep(0.31, 0.16, d);
          c += vec3(1.0, 0.62, 0.26) * edge * (0.42 * exp(-d * d * 900.0) + mix(0.05, 0.20, vNear) * exp(-d * 13.0));
          gl_FragColor = vec4(c * uLevel, 1.0);
        }`,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false,
    }));
    this.glow.renderOrder = 5; this.glow.frustumCulled = false;
    this.model.at('flame').add(this.glow);
    this.token.visible = false;
    player.character.attach(this.token, 'handL');
  }

  toggle(on = !this.on): void {
    if (on === this.on) return;
    this.on = on;
    if (!this.used) { this.used = true; if (this.persist) try { localStorage.setItem(KEY, '1'); } catch { /* as above */ } }
    if (on && this.level < 0.02) this.lit = false;         // it appears where it belongs, not where it was put out
    this.onSwitch(on);
  }

  /**
   * Once a frame when the body is in its pose. `ride` says what the player is riding ('' on foot), `inside` that the picture is
   * seen through the player's own eyes, `busy` that something else has the hands.
   */
  update(dt: number, time: number, ride: string, inside: boolean, busy: boolean): void {
    const p = this.player, c = p.character, driving = ride === 'vehicle';
    const want = this.on && !driving ? 1 : 0;
    this.level += (want - this.level) * (1 - Math.exp(-dt * (want ? 6 : 11)));
    if (!want && this.level < 0.01) this.level = 0;
    const shown = this.level > 0;
    this.group.visible = shown;
    const place = this.where(ride, busy), hand = shown && want && place === 'hand' ? 1 : 0;
    this.hold += (hand - this.hold) * (1 - Math.exp(-dt * 9));
    if (this.hold < 0.004) this.hold = 0;
    this.token.visible = this.hold > 0.2;
    if (!shown) { handLamp(this.flame, 1, C.setRGB(0, 0, 0)); this.lit = false; this.standing = false; return; }

    // ---- the arm
    const s = c.scale, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), k = this.hold * this.hold * (3 - 2 * this.hold);
    if (this.hold > 0) {
      if (!inside) {
        const g = c.gaitPhase, moving = p.state === 'ground' && g === g ? Math.min(1, p.speed / 5) : 0, a = (g === g ? g : 0) * Math.PI * 2;
        c.shoulder('L', V);
        const l = (CARRY.x + 0.012 * Math.sin(a) * moving) * s, u = (CARRY.y + (0.016 * Math.cos(a * 2) + 0.02) * moving) * s, f = (CARRY.z + 0.03 * Math.sin(a) * moving) * s;
        V.x += fz * l + fx * f; V.y += u; V.z += -fx * l + fz * f;
        c.reach('L', V, { stick: X.set(-fz, 0.05, fx), knuckles: Z.set(fx, 0.35, fz).normalize(), weight: k, bend: W.set(fz * 0.7 - fx * 0.4, -1, -fx * 0.7 - fz * 0.4) });
      }
      c.fingers('L', 1, k);
    }

    // ---- where its grip is
    let turn = p.yaw + Math.PI;
    if (place === 'hand') c.hand('L', V);
    else if (place === 'ground') { V.copy(this.spot); V.y += 0.318; turn = p.yaw + 0.5; }
    else if (place === 'aboard') { const b = this.boat()!; b.updateWorldMatrix(true, false); b.localToWorld(V.copy(ABOARD)); V.y += 0.318; turn = p.yaw + 0.4; }
    else {
      // on a hook at the left hip, its side to the leg
      const hips = c.bone('pelvis');
      if (hips) hips.getWorldPosition(V); else V.copy(p.pos).setY(p.pos.y + 0.95 * s);
      const l = 0.245 * s, f = place === 'lap' ? 0.4 : -0.06 * s;
      V.x += fz * l + fx * f; V.y += 0.03 * s; V.z += -fx * l + fz * f; turn = p.yaw + Math.PI / 2;
    }
    if (!this.lit || this.wasAt.distanceToSquared(p.pos) > 9) { this.place = place; this.shift.set(0, 0, 0); this.anchor.copy(V); this.bob.copy(V).setY(V.y - LONG); this.bobWas.copy(this.bob); this.yaw = turn; this.lit = true; }
    else if (place !== this.place) { this.shift.subVectors(this.anchor, V).add(W.subVectors(p.pos, this.wasAt)); this.place = place; }
    this.shift.multiplyScalar(Math.exp(-dt * 9));
    this.wasAt.copy(p.pos);
    this.anchor.copy(V).add(this.shift);
    this.yaw += wrap(turn - this.yaw) * (1 - Math.exp(-dt * 14));

    // ---- it hangs: a weight on a string
    this.swing(dt, (place === 'ground' || place === 'aboard') && this.shift.lengthSq() < 0.01);
    Y.subVectors(this.anchor, this.bob).normalize();
    X.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); X.addScaledVector(Y, -X.dot(Y)).normalize(); Z.crossVectors(X, Y);
    this.group.position.copy(this.anchor);
    this.group.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z));
    this.model.visible = place !== 'lap';

    // ---- its light
    this.group.updateMatrixWorld(true);
    this.model.at('flame').getWorldPosition(this.flame);
    const flicker = 1 + 0.025 * Math.sin(time * 11.3) + 0.02 * Math.sin(time * 17.9 + 1) + 0.015 * Math.sin(time * 4.1);
    // from the ground it would only graze: the light comes from a little above the flame there
    this.light.copy(this.flame); this.light.y += place === 'ground' || place === 'aboard' ? 0.45 : 0.24;
    handLamp(this.light, REACH, C.copy(LIGHT).multiplyScalar(POWER * this.level * flicker));
    const u = this.glow.material.uniforms; u.uLevel.value = this.level * flicker; u.uTime.value = time;
    held.glowLamp(this.level * flicker);
  }

  private where(ride: string, busy: boolean): Place {
    const p = this.player;
    if (ride === 'boat' && this.boat()) return 'aboard';
    if (SEATED.has(ride)) return 'lap';
    const rests = BESIDE.has(ride) || (p.state === 'pose' && !ride && RESTS.test(p.anim));
    if (!rests) this.standing = false;
    else if (this.standing || this.stand()) return 'ground';
    return !busy && !ride && (p.state === 'ground' || p.state === 'air') && !p.gliding && FREE.has(p.anim) ? 'hand' : 'belt';
  }

  /** Look for a free, level place beside the player. */
  private stand(): boolean {
    const p = this.player, w = this.world;
    for (const [side, ahead] of [[0.52, 0.18], [-0.52, 0.18], [0.62, -0.3], [-0.62, -0.3], [0.36, 0.75], [-0.36, 0.75]]) {
      const x = p.pos.x + Math.cos(p.yaw) * side + Math.sin(p.yaw) * ahead, z = p.pos.z - Math.sin(p.yaw) * side + Math.cos(p.yaw) * ahead, y = w.groundAt(x, z, p.pos.y + 0.35);
      if (Math.abs(y - p.pos.y) > 0.45 || w.insideBuilt(x, z, 0.12, y + 0.06, y + 0.34) > 0.005 || w.waterAt(x, z, 0, y) > y + 0.02) continue;
      if (Math.abs(w.groundAt(x + 0.08, z, y + 0.3) - w.groundAt(x - 0.08, z, y + 0.3)) + Math.abs(w.groundAt(x, z + 0.08, y + 0.3) - w.groundAt(x, z - 0.08, y + 0.3)) > 0.1) continue;
      this.spot.set(x, y, z);
      return this.standing = true;
    }
    return false;
  }

  private swing(dt: number, still: boolean): void {
    const a = this.anchor, b = this.bob, steps = Math.max(1, Math.ceil(dt / 0.012)), h = dt / steps;
    if (still) { b.copy(a).setY(a.y - LONG); this.bobWas.copy(b); return; }
    for (let i = 0; i < steps; i++) {
      const keep = Math.exp(-h * 2.6);
      V.subVectors(b, this.bobWas).multiplyScalar(keep);
      this.bobWas.copy(b);
      b.add(V); b.y -= 9.8 * h * h;
      W.subVectors(b, a);
      // never further than a third of the way up, and never slack
      const flat = Math.hypot(W.x, W.z), most = 0.42 * LONG;
      if (flat > most) { W.x *= most / flat; W.z *= most / flat; }
      W.y = -Math.sqrt(LONG * LONG - W.x * W.x - W.z * W.z);
      b.copy(a).add(W);
    }
  }
}
