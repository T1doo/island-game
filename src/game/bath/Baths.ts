import * as THREE from 'three';
import type { AudioSystem } from '../../audio';
import type { Input } from '../../core/Input';
import type { Contact } from '../../player/Touch';
import type { Player } from '../../player/Player';
import { G } from '../../render/globals';
import type { Villas } from '../../villa/Villas';
import type { World } from '../../world/World';
import type { Offer, OfferNow } from '../Interact';
import { Walkup, type Stand } from '../play/walkup';
import { BathSound } from './BathSound';
import { fittingsOf, FORM, tubAt, type Fitting } from './fittings';
import { bubbles, duck, LIT, mist, pool, rain, rings, steam, stream } from './water';

export interface BathHost {
  player: Player; villas: Villas; world: World; audio: AudioSystem; camera: THREE.PerspectiveCamera;
  first: () => boolean; camYaw: () => number; notify: (text: string) => void;
  /** brings the camera round to this side of the player (seen from above, like `camYaw`) */
  view: (yaw: number, pitch: number) => void;
}

const { clamp, smoothstep } = THREE.MathUtils;
const V = new THREE.Vector3(), W = new THREE.Vector3(), TINT = new THREE.Color();
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const toward = (from: number, to: number, step: number) => (from < to ? Math.min(to, from + step) : Math.max(to, from - step));
/** seconds: to fill the tub, to empty it, how long it waits for somebody to come back, one flush, one washing of hands */
const FILL = 11, DRAIN = 10, WAIT = 25, FLUSH = 5.4, HANDS = 4.7;
/** In the bath the hips are 0.42 m above the origin of the pose, their underside about 0.13 below them (see Villas). */
const DROP = 0.29;

type Step = 'go' | 'on' | 'wash' | 'off' | 'soak' | 'hands' | 'sit';

/**
 * Showers, bathtubs, washbasins and toilets that work, in every building: they are found by the furniture of each house as it
 * loads (see fittings.ts), so a new bathroom needs nothing but the items. The player uses one thing at a time; a tub stays full for a
 * while after they got out, and the glass of a shower clears slowly. Clothes stay on.
 */
export class Baths {
  readonly group = new THREE.Group();
  readonly sound: BathSound;
  private fittings: Fitting[] = [];
  private walk: Walkup;
  private on: Fitting | null = null;
  private step: Step = 'go';
  private t = 0;
  private route: Stand[] = [];
  private then: () => void = () => {};
  /** on the way out of the shower: the keys that ended it do not stop the steps out */
  private leaving = false;
  /** where the player stood before getting in */
  private from = new THREE.Vector3();

  // ---- the shower
  private shower: Fitting | null = null;
  private showerAt = new THREE.Group();
  private rain = rain(); private splash = rings(46); private fog = steam(22); private haze = { value: 0 };
  private pane = mist(this.haze);
  private flow = 0; private flowTo = 0; private warm = 0; private under = 0; private drips = 0;

  // ---- the tub
  private tub: Fitting | null = null;
  private tubAt = new THREE.Group();
  private water = pool(); private spout = stream(); private vapour = steam(16); private soap = bubbles(16); private duck = duck();
  private level = 0; private filling = false; private draining = false; private run = 0; private foam = 0; private empty = 0; private gurgle = 0; private squeeze = -1; private play = 0;

  // ---- the basin
  private basinAt = new THREE.Group();
  private tap = stream(); private drops = rings(12); private tapOn = 0;

  // ---- the toilet
  private wc: Fitting | null = null;
  private wcAt = new THREE.Group();
  private bowl = pool(); private flushing = -1; private used: Fitting | null = null;

  constructor(private host: BathHost) {
    this.sound = new BathSound(host.audio);
    this.walk = new Walkup(host.player, (x, z, y) => host.world.groundAt(x, z, y));
    host.villas.dressers.push(async (v) => { this.fittings.push(...fittingsOf(v)); });
    host.villas.elsewhere.add('泡个澡');
    for (const g of [this.showerAt, this.tubAt, this.basinAt, this.wcAt]) { g.matrixAutoUpdate = false; this.group.add(g); }
    this.showerAt.add(this.rain.mesh, this.splash.mesh, this.fog.mesh, this.pane);
    this.tubAt.add(this.water.mesh, this.spout.mesh, this.vapour.mesh, this.soap.mesh, this.duck);
    this.basinAt.add(this.tap.mesh, this.drops.mesh);
    this.wcAt.add(this.bowl.mesh);
    this.group.name = 'baths';
  }

  /** Somebody is using something here. */
  get busy(): boolean { return !!this.on; }

  // ------------------------------------------------------------------ what is offered

  offer(p: Player): Offer | null {
    if (this.on || p.state !== 'ground') return null;
    let best: Offer | null = null, bestD = 1e9;
    for (const f of this.fittings) {
      if (f.at.distanceToSquared(p.pos) > 9) continue;
      const l = f.own(p.pos, V);
      if (Math.abs(l.y) > 0.7) continue;
      const o = this.offerAt(f, l.x, l.z, p);
      if (o && o[0] < bestD) { bestD = o[0]; best = { text: o[1], at: null, act: o[2] }; }
    }
    return best;
  }

  /** How near it is, what it says, what it does. */
  private offerAt(f: Fitting, x: number, z: number, p: Player): [number, string, () => void] | null {
    // whoever turns their back on it wants something else (the door, the switch)
    const faces = (tx: number, tz: number, least = 0.3) => { const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz), a = p.yaw - f.yaw; return d < 0.05 || (dx * Math.sin(a) + dz * Math.cos(a)) / d > least; };
    const sees = (h: number) => f.villa.sees(f.villa.local(W.set(p.pos.x, p.pos.y + 1.4, p.pos.z), new THREE.Vector3()), f.villa.local(f.out(0, h, 0, W), new THREE.Vector3()));
    if (f.kind === 'shower') {
      const inside = Math.abs(x) < f.w / 2 && Math.abs(z) < f.d / 2, door = Math.hypot(x - f.side * (f.w / 2 + 0.2), z - f.d / 2 + 0.05);
      if (!inside && (door > 0.95 || !faces(0, 0) || !sees(1.2))) return null;
      return [inside ? 0 : door, '冲个澡', () => this.enterShower(f, x, z)];
    }
    if (f.kind === 'tub') {
      const d = Math.hypot(x / 1.12, z / 1.6), nz = clamp(z, -0.6, 0.6);
      if (d > 1 || !faces(0, nz) || !sees(0.75)) return null;
      const mine = this.tub === f, ready = mine && this.level > FORM.tub.bottom + 0.05;
      return [d * 0.8, ready ? '泡个澡' : '放热水', () => (ready ? this.enterTub(f) : this.fill(f))];
    }
    if (f.kind === 'basin') {
      if (Math.abs(x) > 0.48 || z < 0.2 || z > 1.15 || !faces(0, 0, 0.45)) return null;
      return [Math.hypot(x, z - 0.4), '洗洗手', () => this.washHands(f)];
    }
    if (Math.abs(x) > 0.55 || z < 0.1 || z > 1.2 || !faces(0, 0, 0.35)) return null;
    if (this.wc === f && this.flushing >= 0) return null;
    return [Math.hypot(x, z - 0.4), this.used === f ? '冲水' : '坐一下', () => (this.used === f ? this.flush(f, true) : this.sit(f))];
  }

  /** While something is being used. */
  overlay(offer: OfferNow, hint: (text: string) => void): void {
    if (!this.on || this.host.player.state !== 'pose') return;
    if (this.step === 'wash') { offer('关水', () => this.shut()); hint('热水冲下来，真舒服 · 按移动键出来'); }
    else if (this.step === 'soak') { if (this.squeeze < 0) offer('捏捏小鸭子', () => this.pinch()); hint('泡着热水澡 · 按移动键起身'); }
    else if (this.step === 'sit') { if (this.flushing < 0) offer('冲水', () => this.flush(this.on!, false)); hint('按移动键起身'); }
  }

  // ------------------------------------------------------------------ beginnings and ends

  private begin(f: Fitting, step: Step): void { this.on = f; this.step = step; this.t = 0; this.leaving = false; }

  /** Walks the player through these places (in the item's frame), then goes on. */
  private go(f: Fitting, way: [number, number, number][], face: number, then: () => void): void {
    this.begin(f, 'go');
    this.from.copy(this.host.player.pos);
    const at = way.map(([x, y, z]) => f.out(x, y, z));
    this.route = at.map((q, i) => ({ x: q.x, y: q.y, z: q.z, yaw: i < at.length - 1 ? Math.atan2(at[i + 1].x - q.x, at[i + 1].z - q.z) : face }));
    this.then = then;
    this.next();
  }
  private next(): void {
    const s = this.route.shift();
    if (s) this.walk.start(s, () => this.next()); else this.then();
  }

  /** The player lets go of it, standing where they are or at `to`. */
  private leave(to?: THREE.Vector3): void {
    const p = this.host.player;
    p.touch.stop();
    if (p.state === 'pose') { if (to) p.endPose(to.x, to.z, to.y); else p.endPose(); }
    this.on = null;
  }

  /** The camera comes round to where one sees best from: the first of these angles off the front of `f` with nothing in the way, or the freest. */
  private view(f: Fitting, height: number, pitch: number, angles: number[]): void {
    if (this.host.first()) return;
    const v = f.villa, a = v.local(f.out(0, height, f.kind === 'shower' ? FORM.shower.out - f.d / 2 : -0.4, V), new THREE.Vector3());
    let best = f.yaw + angles[0], room = 0;
    for (const off of angles) {
      const yaw = f.yaw + off;
      let d = 0;
      for (const far of [1.2, 1.8, 2.4, 3]) { V.set(f.at.x + Math.sin(yaw) * far, f.at.y + height + 0.3, f.at.z + Math.cos(yaw) * far); if (!v.sees(a, v.local(V, W))) break; d = far; }
      if (d > room + 0.1) { room = d; best = yaw; }
    }
    this.host.view(best, pitch);
  }

  private enterShower(f: Fitting, x: number, z: number): void {
    const s = f.side, w = f.w / 2, d = f.d / 2, y = FORM.shower.tray, way: [number, number, number][] = [];
    if (Math.abs(x) > w || Math.abs(z) > d) {
      if (z > d - 0.05 && x * s < w + 0.25) way.push([s * (w + 0.36), 0, d + 0.24]);        // round the end of the glass, not through it
      way.push([s * (w + 0.3), 0, d - 0.45], [s * (w - 0.3), y, d - 0.45]);
    }
    way.push([0, y, -d + FORM.shower.out]);
    if (this.shower !== f) { this.shower = f; this.haze.value = this.warm = 0; this.flow = this.flowTo = 0; this.placeShower(f); }
    this.go(f, way, f.yaw + Math.PI, () => {
      this.begin(f, 'on');
      const p = this.host.player;
      p.startPose('idle', { y: p.pos.y, yaw: p.yaw, lock: true });
      this.knob(f, 1);
      this.view(f, 1.3, 0.16, [1.05, 0.85, 1.25, 1.5, 0.5].map((a) => a * f.side));
    });
  }

  /** The right hand turns the thermostat, `way` 1 on, -1 off. */
  private knob(f: Fitting, way: 1 | -1): void {
    const x = FORM.shower.knob, z = -f.d / 2 + 0.05;
    this.host.player.touch.start({ seconds: 0.95, bow: 0.4, eyes: f.out(x, FORM.shower.bar, z), R: (t, c) => this.grip(f, c, x, FORM.shower.bar, z, [1, 0, 0], way * smoothstep(t, 0.32, 0.7)) });
  }
  /** A fist round a handle that lies along `axis`, turned by `k`. */
  private grip(f: Fitting, c: Contact, x: number, y: number, z: number, axis: [number, number, number], k: number): void {
    f.out(x, y, z, c.at); c.fist = true; c.curl = 0.78;
    c.into.set(...axis).transformDirection(f.world);
    c.fingers.set(0, 0.25 - 0.75 * k, -1).transformDirection(f.world);
  }

  /** Fingers round a small knob on the wall in front, turned by `k`. */
  private twist(f: Fitting, c: Contact, x: number, y: number, z: number, k: number): void {
    f.out(x + 0.012, y - 0.012, z + 0.062, c.at); c.fist = false; c.curl = 0.42;
    c.into.set(-0.15, 0.1, -1).transformDirection(f.world); c.fingers.set(0.1 - 0.75 * k, 1, 0.05).transformDirection(f.world);
  }

  private shut(): void {
    this.begin(this.on!, 'off');
    this.host.player.poseSwap('idle');
  }

  private fill(f: Fitting): void {
    const p = this.host.player, [x, y, z] = FORM.tub.tap, at = f.out(x, y, z);
    if (this.tub !== f) { this.tub = f; this.level = FORM.tub.bottom; this.foam = 0; this.placeTub(f); }
    this.filling = true; this.draining = false; this.empty = 0;
    if (Math.hypot(at.x - p.pos.x, at.z - p.pos.z) < 1.2) p.touch.press(at, { seconds: 0.8, knob: true }); else p.gesture('interact', 0.8);
    this.sound.tap(at.x, at.y, at.z);
  }

  private enterTub(f: Fitting): void {
    const p = this.host.player, k = p.character.height / 1.7, [x, y, z] = FORM.tub.seat, at = f.out(x, y, z);
    this.from.copy(p.pos);
    this.begin(f, 'soak');
    if (this.draining) { this.draining = false; this.filling = true; }
    p.startPose('e_soak', { x: at.x, y: at.y - DROP * k, z: at.z, yaw: f.yaw, lock: true });
    this.sound.slosh(at.x, at.y + 0.4, at.z);
    this.view(f, 0.8, 0.34, [-0.7, 0.7, -1.2, 1.2, 0, -1.8, 1.8]);
  }

  /** The hand nearest to the duck takes it and squeezes it twice. */
  private pinch(): void {
    this.squeeze = 0;
    this.host.player.touch.start({ seconds: 1.25, bow: 0.5, L: (_t, c) => {
      this.duck.getWorldPosition(c.at); c.at.y += 0.055; c.fist = false;
      c.into.set(-0.15, -1, 0).transformDirection(this.on?.world ?? this.duck.matrixWorld); c.fingers.set(-0.75, -0.1, 0.7).transformDirection(this.on?.world ?? this.duck.matrixWorld);
      c.curl = 0.3 + 0.3 * this.pinched();
    } });
  }
  private pinched(): number { const t = this.squeeze; return t < 0 ? 0 : Math.max(0, Math.sin(clamp((t - 0.36) / 0.24, 0, 1) * Math.PI), Math.sin(clamp((t - 0.64) / 0.28, 0, 1) * Math.PI)); }

  private washHands(f: Fitting): void {
    this.go(f, [[0, 0, FORM.basin.front + 0.25]], f.yaw + Math.PI, () => {
      this.begin(f, 'hands');
      const p = this.host.player, b = FORM.basin, [kx, ky, kz] = b.tap;
      p.startPose('idle', { y: p.pos.y, yaw: p.yaw, lock: true });
      this.basinAt.matrix.copy(f.world); this.basinAt.matrixWorldNeedsUpdate = true;
      // under the tap: palm on palm, one sliding over the other, turning about each other
      const rub = (s: 1 | -1) => (t: number, c: Contact) => {
        const u = t * 8.5, slide = Math.sin(u) * 0.028 * s, roll = Math.sin(t * 2.1) * 0.55;
        f.out(s * 0.019 * Math.cos(roll) + slide * 0.25, 0.975 + s * 0.02 * Math.sin(roll), b.out + 0.035 + slide, c.at);
        c.fist = false; c.curl = 0.24 + 0.08 * Math.sin(u + s);
        c.into.set(-s * Math.cos(roll), -s * Math.sin(roll), 0).transformDirection(f.world); c.fingers.set(-s * 0.35, -0.22, -1).transformDirection(f.world);
      };
      p.touch.start({
        seconds: HANDS, bow: p.character.headless ? 0.45 : 0.75, eyes: f.out(0, 0.95, -0.04),
        R: (t, c) => { if (t < 0.72 || (t > 3.75 && t < 4.45)) this.twist(f, c, kx, ky, kz, t < 1 ? smoothstep(t, 0.3, 0.62) : 1 - smoothstep(t, 4.0, 4.35)); else if (t < 3.75) rub(1)(t, c); else return false; return true; },
        L: (t, c) => { if (t < 0.55 || t > 3.8) return false; rub(-1)(t, c); return true; },
      });
    });
  }

  private sit(f: Fitting): void {
    const p = this.host.player, at = f.out(0, FORM.wc.seat, FORM.wc.middle);
    this.begin(f, 'sit');
    p.sitOn(at.x, at.z, at.y, f.yaw);
    p.poseLock = true;
  }

  private flush(f: Fitting, standing: boolean): void {
    this.wc = f; this.flushing = 0; this.used = null;
    this.wcAt.matrix.copy(f.world); this.wcAt.matrixWorldNeedsUpdate = true;
    const [x, y, z] = FORM.wc.plate, at = f.out(x, y, z);
    if (standing) this.host.player.touch.press(at, { seconds: 0.75 });
    this.sound.flush(at.x, at.y - 0.6, at.z);
  }

  // ------------------------------------------------------------------ every frame

  /** `input`: null while a menu has the keys. After the player's own update. */
  update(dt: number, input: Input | null): void {
    const { player: p, camera } = this.host, cam = camera.position;
    this.sound.listen(cam.x, cam.y, cam.z, this.host.camYaw());
    if (this.on) {
      this.t += dt;
      if (p.state !== 'pose') { this.flowTo = 0; p.touch.stop(); this.on = null; }          // carried off by something else
      else if (this.t > 0.35 && !this.leaving && input && (input.stickX || input.stickY || input.hit('Space') || ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].some((k) => input.down(k)))) this.up();
    }
    this.walk.update(dt);
    if (this.on) this.act(dt, p);
    this.updateShower(dt, p);
    this.updateTub(dt, p);
    this.updateBasin(dt);
    this.updateBowl(dt);
    const lit = this.on ?? (this.flow > 0.01 || this.haze.value > 0.01 ? this.shower : this.tub ?? this.wc);
    if (lit) this.light(lit);
  }

  /** A movement key: out of whatever it is. */
  private up(): void {
    const f = this.on!, p = this.host.player;
    if (this.step === 'soak') { this.leave(this.from); this.sound.slosh(p.pos.x, p.pos.y + 0.4, p.pos.z, true); this.dry(); }
    else if (this.step === 'sit') { this.used = this.flushing < 0 ? f : null; this.leave(f.out(0, 0, FORM.wc.front + 0.3)); }
    else {
      if (this.flowTo > 0) { this.flowTo = 0; f.out(FORM.shower.knob, FORM.shower.bar, -f.d / 2 + 0.05, V); this.sound.tap(V.x, V.y, V.z, true); }
      if (this.step === 'wash' || this.step === 'off') this.stepOut(f); else this.leave();
    }
  }

  /** Out of the shower by the open side, into the room: nobody is left behind the glass. */
  private stepOut(f: Fitting): void {
    const s = f.side, w = f.w / 2, z = f.d / 2 - 0.45;
    this.go(f, [[s * (w - 0.3), FORM.shower.tray, z], [s * (w + 0.35), 0, z]], f.yaw + s * Math.PI / 2, () => { this.leave(); this.dry(); });
    this.leaving = true;
  }

  /** Shaking off the water, as after a swim; it ends as soon as the player goes on. */
  private dry(): void { if (!this.host.first()) this.host.player.character.urge('e_dry'); }

  private act(dt: number, p: Player): void {
    const f = this.on!, face = (yaw: number, rate: number) => { p.yaw += turn(yaw - p.yaw) * (1 - Math.exp(-dt * rate)); };
    if (this.step === 'on') {
      if (this.t > 0.5 && !this.flowTo) { this.flowTo = 1; f.out(FORM.shower.knob, FORM.shower.bar, -f.d / 2, V); this.sound.tap(V.x, V.y, V.z); }
      if (this.t > 1.05) { this.begin(f, 'wash'); this.under = 0; p.poseSwap('e_shower'); }
    } else if (this.step === 'wash') {
      face(f.yaw - f.side * 0.25, 3.2);          // round to face the room
      this.under += dt;
      if (this.under > 7 && this.under - dt <= 7) this.host.notify('洗得清清爽爽');
    } else if (this.step === 'off') {
      const back = f.yaw + Math.PI;
      if (this.t < 5) {
        face(back, 7);
        if (Math.abs(turn(back - p.yaw)) < 0.2) { p.yaw = back; this.t = 5; this.knob(f, -1); }
      } else {
        if (this.t > 5.5 && this.flowTo) { this.flowTo = 0; f.out(FORM.shower.knob, FORM.shower.bar, -f.d / 2, V); this.sound.tap(V.x, V.y, V.z, true); }
        if (this.t > 6) this.stepOut(f);
      }
    } else if (this.step === 'hands' && this.t > HANDS) this.leave();
  }

  private light(f: Fitting): void {
    const v = f.villa, l = v.local(V.copy(f.at), W);
    l.y += 1.2;
    const lamp = v.lampAt(l, TINT) * v.light.uniforms.uLampOn.value * (v.site.fill ?? 1), a = G.uAmbient.value as THREE.Color, sun = G.uSunColor.value as THREE.Color;
    // the walls take most of the blue out of the light of the sky
    const k = Math.min(0.85, lamp * 0.42), day = 0.02 + 0.36 * (a.r * 0.3 + a.g * 0.59 + a.b * 0.11) + sun.g * 0.07;
    LIT.value.setRGB(day * 1.01 + TINT.r * k, day + TINT.g * k, day * 0.98 + TINT.b * k);
  }

  private placeShower(f: Fitting): void {
    const s = FORM.shower, z = -f.d / 2 + s.out, w = f.w, d = f.d;
    this.showerAt.matrix.copy(f.world); this.showerAt.matrixWorldNeedsUpdate = true;
    this.rain.head.value.set(0, s.head, z, s.spread); this.rain.box.value.set(w / 2 - 0.025, d / 2 - 0.025);
    this.splash.place.value.set(0, s.tray + 0.002, z, 0.36);
    this.fog.mesh.position.set(0, 0.15, z + 0.05); this.fog.span.value.set(w * 0.34, d * 0.3, 2.0, 0.44);
    this.pane.position.set(0, (s.tray + s.glass) / 2, d / 2 - 0.0165); this.pane.scale.set(w - 0.03, s.glass - s.tray - 0.02, 1);
  }

  private updateShower(dt: number, p: Player): void {
    const f = this.shower;
    if (!f) return;
    this.flow = toward(this.flow, this.flowTo, dt * (this.flowTo ? 2.6 : 1.7));
    this.warm = toward(this.warm, this.flowTo, dt * (this.flowTo ? 0.22 : 0.09));
    this.haze.value = toward(this.haze.value, this.flow > 0.5 ? 1 : 0, dt * (this.flow > 0.5 ? 1 / 11 : 1 / 50));
    if (this.flow > 0.6) this.drips = 5;
    else if (this.drips > 0) { const was = this.drips; this.drips -= dt; if (Math.floor(was * 1.9) !== Math.floor(this.drips * 1.9)) { f.out(0, 0.05, 0, V); this.sound.drip(V.x, V.y, V.z); } }
    this.rain.amount.value = Math.max(this.flow, this.drips > 0 && this.flow < 0.02 ? 0.008 : 0); this.splash.amount.value = Math.max(this.flow, this.drips > 0 ? 0.05 : 0); this.fog.amount.value = this.warm;
    this.rain.mesh.visible = this.splash.mesh.visible = this.flow > 0.01 || this.drips > 0;
    this.fog.mesh.visible = this.warm > 0.01; this.pane.visible = this.haze.value > 0.01;
    const l = f.own(p.pos, V);
    this.rain.body.value.set(l.x, l.z, l.y + p.character.height * 1.01, Math.hypot(l.x, l.z + f.d / 2 - FORM.shower.out) < 0.4 && Math.abs(l.y) < 0.6 ? 0.2 : 0);
    f.out(0, 0.9, 0, V); this.sound.run('shower', this.flow, V.x, V.y, V.z);
    if (!this.on && !this.flow && this.haze.value <= 0 && this.warm <= 0 && this.drips <= 0) this.shower = null;
  }

  private placeTub(f: Fitting): void {
    const [x, y, z] = FORM.tub.spout;
    this.tubAt.matrix.copy(f.world); this.tubAt.matrixWorldNeedsUpdate = true;
    this.spout.mesh.position.set(x, y, z);
    this.water.churn.value.set(x - 0.0, z, 0); this.water.heap.value = 0.06;
    this.vapour.span.value.set(0.26, 0.6, 1.15, 0.36); this.soap.span.value.set(0.3, 0.65);
  }

  private updateTub(dt: number, p: Player): void {
    const f = this.tub, b = FORM.tub;
    if (!f) return;
    const inIt = this.on === f && this.step === 'soak', depth = b.full - b.bottom, part = (this.level - b.bottom) / depth;
    this.run = toward(this.run, this.filling ? 1 : 0, dt * 2.5);
    if (this.filling) {
      this.level += depth / FILL * dt * this.run * (1.35 - 0.7 * part);
      this.foam = Math.min(0.74, this.foam + dt * 0.08);
      if (this.level >= b.full) { this.filling = false; f.out(...b.tap, V); this.sound.tap(V.x, V.y, V.z, true); }
    }
    if (inIt) this.empty = 0;
    else if (!this.filling && !this.draining && ((this.empty += dt) > WAIT || f.at.distanceTo(p.pos) > 8)) { this.draining = true; this.gurgle = 0; }
    if (this.draining) {
      this.level -= depth / DRAIN * dt;
      if ((this.gurgle -= dt) < 0) { this.gurgle = 0.42; f.out(0, 0.1, 0.42, V); this.sound.gurgle(V.x, V.y, V.z, part); }
      if (this.level < b.bottom + 0.01) this.foam -= dt * 0.8;
      if (this.foam <= 0) { this.tub = null; this.draining = false; }
      this.level = Math.max(this.level, b.bottom + 0.004);
    }
    const show = !!this.tub && this.level > b.bottom + 0.003, body = inIt ? 0.028 * Math.min(1, this.t * 2) : 0, y = this.level + body, [w, l] = tubAt(y), time = G.uTime.value;
    this.water.mesh.visible = show; this.water.mesh.position.y = y; this.water.size.value.set(w - 0.002, l - 0.002); this.water.foam.value = Math.max(0, this.foam);
    this.water.churn.value.z = this.run; this.water.heap.value = 0.06 * clamp(part * 3, 0.2, 1);
    this.spout.mesh.visible = this.run > 0.02; this.spout.amount.value = this.run; this.spout.size.value.set(0.0125, b.spout[1] - y);
    this.vapour.mesh.visible = show; this.vapour.mesh.position.y = y; this.vapour.amount.value = 0.75 * clamp(part * 2, 0, 1) * (this.draining ? clamp(part, 0, 1) : 1);
    // bubbles: a few while it fills and while somebody splashes about, a flock when the duck is squeezed
    this.play = Math.max(0, this.play - dt * 0.25);
    this.soap.amount.value = this.draining ? 0 : Math.max(this.filling ? 0.3 : inIt ? 0.14 : 0, this.play); this.soap.mesh.visible = show && this.soap.amount.value > 0; this.soap.mesh.position.y = y;
    // the duck swims in from the far end when the water is deep enough, and drifts about beside the bather's left hand
    if (this.squeeze >= 0) {
      const was = this.squeeze; this.squeeze += dt;
      for (const at of [0.38, 0.66]) if (was < at && this.squeeze >= at) { this.duck.getWorldPosition(V); this.play = 1; if (at < 0.5) this.sound.squeak(V.x, V.y, V.z); }
      if (this.squeeze > 1.3 || !inIt) this.squeeze = -1;
    }
    const pinched = this.pinched(), d = this.duck;
    d.visible = show && part > 0.16;
    if (d.visible) {
      d.position.set(0.272 + 0.012 * Math.sin(time * 0.31), y + 0.034 + 0.004 * Math.sin(time * 1.9) - 0.012 * pinched, 0.02 + 0.035 * Math.sin(time * 0.23 + 1));
      d.rotation.set(0.05 * Math.sin(time * 1.6), 2.6 + 0.5 * Math.sin(time * 0.21), 0.06 * Math.sin(time * 1.9 + 0.6));
      d.scale.set(1 - 0.26 * pinched, 1 + 0.1 * pinched, 1 + 0.08 * pinched);
    }
    f.out(...b.spout, V); this.sound.run('tub', this.run, V.x, V.y - 0.3, V.z, part);
  }

  private updateBasin(dt: number): void {
    const f = this.on, want = f && this.step === 'hands' && this.t > 0.5 && this.t < 4.15 ? 1 : 0, b = FORM.basin;
    if (want !== (this.tapOn > 0 ? 1 : 0) && f && (want ? this.tapOn === 0 : this.tapOn === 1)) { f.out(...b.tap, V); this.sound.tap(V.x, V.y, V.z, !want); }
    this.tapOn = toward(this.tapOn, want, dt * 5);
    const show = this.tapOn > 0.01;
    this.tap.mesh.visible = this.drops.mesh.visible = show;
    if (!show) { this.sound.run('tap', 0, 0, 0, 0); return; }
    this.tap.mesh.position.set(0, b.spout, b.out); this.tap.amount.value = this.tapOn; this.tap.size.value.set(0.0082, b.spout - b.bottom);
    this.drops.place.value.set(0, b.bottom + 0.004, 0.0, 0.085); this.drops.amount.value = this.tapOn;
    V.setFromMatrixPosition(this.basinAt.matrix); this.sound.run('tap', this.tapOn, V.x, V.y + 0.95, V.z);
  }

  /** The water in the bowl whirls round, sinks away and comes back. */
  private updateBowl(dt: number): void {
    const m = this.bowl.mesh;
    m.visible = this.flushing >= 0;
    if (this.flushing < 0) return;
    this.flushing += dt;
    const t = this.flushing, churn = smoothstep(t, 0.1, 0.4) * (1 - smoothstep(t, 2.4, 3.6)), sunk = smoothstep(t, 1.3, 2.3) * (1 - smoothstep(t, 3.0, FLUSH - 0.4));
    m.position.set(0, FORM.wc.water + 0.004 + 0.022 * churn * (1 - sunk) - 0.055 * sunk, 0.03); m.rotation.y = -7.5 * Math.min(t, 2.6) - 1.4 * t;
    const k = 1 - 0.38 * sunk + 0.1 * churn * (1 - sunk);
    this.bowl.size.value.set(0.084 * k, 0.092 * k); this.bowl.foam.value = 0.2 + 0.72 * churn; this.bowl.heap.value = 0.012; this.bowl.churn.value.set(0, 0, churn * 0.6);
    if (t > FLUSH) { this.flushing = -1; m.visible = false; }
  }
}
