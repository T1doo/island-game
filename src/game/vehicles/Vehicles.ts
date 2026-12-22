import * as THREE from 'three';
import './vehicles.css';
import type { AudioEngine } from '../../audio/AudioEngine';
import type { Input } from '../../core/Input';
import type { CameraRig } from '../../player/CameraRig';
import type { Anim } from '../../player/Character';
import type { Player } from '../../player/Player';
import { G } from '../../render/globals';
import type { TouchControls } from '../../ui/Touch';
import type { World } from '../../world/World';
import type { Interact } from '../Interact';
import type { Canopy } from './canopy';
import { Puffs, rotorDisc, Wake } from './fx';
import { buildVehicle, loadVehiclePack, setFar, turnSteering, type VehicleKind, type VehicleModel } from './models';
import { BoatSim, CarSim, HeliSim, type Controls, type Sim } from './sim';
import { EngineVoice, VehicleSounds } from './sound';
import { SPECS } from './specs.gen';

/** Where a vehicle is kept. Vehicle heading 0 looks along +Z (south); +X is its left. */
export interface Spot {
  id: string; kind: VehicleKind; name: string; place: string;
  x: number; z: number; yaw: number;
  paint?: string; paint2?: string;
}

export const SPOTS: Spot[] = [
  { id: 'car1', kind: 'car', name: '越野车', place: '月牙湾沙滩', x: 2, z: 209.5, yaw: -Math.PI / 2 },
  { id: 'car2', kind: 'car', name: '越野车', place: '长浪滩', x: 532, z: 84, yaw: 0.5, paint: '#1f86e0' },
  { id: 'heli1', kind: 'heli', name: '直升机', place: '月牙湾停机坪', x: 36, z: 214, yaw: Math.PI * 0.75 },
  { id: 'heli2', kind: 'heli', name: '直升机', place: '崖顶别墅旁的停机坪', x: -398, z: -140, yaw: -Math.PI * 0.6, paint: '#f4b400', paint2: '#1d2126' },
  { id: 'boat1', kind: 'boat', name: '快艇', place: '老栈桥', x: 247.1, z: 329, yaw: -0.14 },
  { id: 'boat2', kind: 'boat', name: '快艇', place: '月牙湾', x: 14, z: 252, yaw: Math.PI / 2, paint: '#c8372d' },
];

const PAD_R = 5.6;
/** from here on the light meshes are shown (metres, at the ordinary field of view) */
const FAR = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 26 : 45;
const WORD: Record<VehicleKind, { drive: string; leave: string }> = {
  car: { drive: '开越野车', leave: '下车' }, heli: { drive: '开直升机', leave: '下飞机' }, boat: { drive: '开快艇', leave: '下船' },
};
const HINT: Record<VehicleKind, string> = {
  car: 'W S 油门 · A D 转向 · 空格 手刹 · Shift 加速 · Q 喇叭 · L 车灯',
  heli: '空格 上升 · C 下降 · W S 前后 · A D 转向 · Shift 加速 · L 灯',
  boat: 'W S 油门 · A D 转向 · Shift 加速 · Q 汽笛 · L 灯',
};
/** camera: height looked at above the vehicle's origin, how much longer the boom is than on foot */
const VIEW: Record<VehicleKind, { eye: number; boom: number }> = { car: { eye: 1.55, boom: 1.25 }, heli: { eye: 2.0, boom: 2.3 }, boat: { eye: 1.7, boom: 1.8 } };
const REACH: Record<VehicleKind, number> = { car: 1.5, heli: 1.7, boat: 2.6 };
const NAME_KIND = { car: 'car', heli: 'heli', boat: 'speedboat' } as const;

interface Vehicle {
  spot: Spot;
  kind: VehicleKind;
  sim: CarSim | BoatSim | HeliSim;
  model: VehicleModel | null;
  /** engine running, 0..1 (follows whether someone sits in it) */
  engine: number;
  lights: boolean;
  /** the driver switched the lamps by hand: do not follow the time of day any more */
  lightsSet: boolean;
  beams: THREE.Mesh[];
  voice: EngineVoice | null;
  wake: Wake | null;
  /** fractions of puffs still owed (emission is in puffs per second) */
  owed: number;
  asleep: boolean;
}

const V = new THREE.Vector3(), V2 = new THREE.Vector3();
const NO_INPUT: Controls = { throttle: 0, steer: 0, up: 0, boost: false, brake: false };

/**
 * The off-road cars, helicopters and speedboats: where they are kept, getting in and out, driving them, and
 * everything that goes with it (camera, sound, dust and spray, the speed read-out, lamps).
 *
 * A driven vehicle owns the player: the player is in the `ride` state and this class writes the player's position and
 * the character's transform every frame, after `player.update`.
 */
export class Vehicles {
  readonly group = new THREE.Group();
  readonly list: Vehicle[] = [];
  /** The vehicle the player sits in. */
  riding: Vehicle | null = null;
  /** Resolves when the models are in the scene (the game waits for it behind the loading screen). */
  readonly ready: Promise<void>;
  onNotice: (text: string) => void = () => {};
  private puffs = new Puffs();
  private sounds: VehicleSounds;
  private pads: { x: number; z: number; y: number; sock: THREE.Object3D; lamps: THREE.MeshStandardMaterial }[] = [];
  private lookIdle = 0;
  /** just got in: bring the camera round behind once */
  private swing = false;
  private boom = 1;
  private kick = 0;
  private gauge: HTMLElement; private gaugeNum: HTMLElement; private gaugeUnit: HTMLElement; private gaugeAlt: HTMLElement;
  private shown = { speed: -1, alt: -1e9, on: false, kind: '' };
  private said = 0;
  private c: Controls = { throttle: 0, steer: 0, up: 0, boost: false, brake: false };
  private hornWait = 0;

  /** Keep plants and rocks off the parking places and the landing pads. Call before the vegetation is placed. */
  static reserve(world: World): void {
    for (const s of SPOTS) if (s.kind !== 'boat') world.keepClear(s.x, s.z, s.kind === 'heli' ? PAD_R + 5 : 4.2);
  }

  constructor(private world: World, private player: Player, audio: AudioEngine) {
    this.group.name = 'vehicles';
    this.sounds = new VehicleSounds(audio);
    this.group.add(this.puffs.points);
    for (const spot of SPOTS) {
      if (spot.kind === 'heli') this.buildPad(spot);
      const sim = spot.kind === 'car' ? new CarSim(world) : spot.kind === 'boat' ? new BoatSim(world) : new HeliSim(world);
      sim.place(spot.x, spot.z, spot.yaw);
      this.list.push({ spot, kind: spot.kind, sim, model: null, engine: 0, lights: false, lightsSet: false, beams: [], voice: null, wake: null, owed: 0, asleep: false });
    }
    this.ready = loadVehiclePack().then((pack) => {
      for (const v of this.list) {
        const m = v.model = buildVehicle(v.kind, pack, v.spot.paint, v.spot.paint2, /2$/.test(v.spot.id) ? 1 : 0);
        m.root.rotation.order = 'YXZ';
        if (v.kind === 'heli') {
          m.disc = rotorDisc(SPECS.heli.rotorRadius, 0.35);
          m.disc.position.set(SPECS.heli.rotor[0], SPECS.heli.rotor[1] + 0.13, SPECS.heli.rotor[2]);
          m.root.add(m.disc);
        }
        if (v.kind === 'boat') { v.wake = new Wake(); this.group.add(v.wake.mesh); }
        for (const l of SPECS[v.kind].lamps) {
          const beam = lampBeam(v.kind === 'heli' ? 14 : 11, v.kind === 'heli' ? 2.6 : 1.9);
          beam.position.set(l[0], l[1], l[2]);
          beam.rotation.x = v.kind === 'heli' ? 0.62 : v.kind === 'car' ? 0.07 : 0.16;
          beam.visible = false;
          m.root.add(beam); v.beams.push(beam);
        }
        this.group.add(m.root);
        this.pose(v, 0);
      }
    }).catch((err) => { console.error('[vehicles] could not load the models', err); });

    const hud = document.getElementById('hud') ?? document.body;
    const g = this.gauge = document.createElement('div');
    g.className = 'veh-gauge';
    g.innerHTML = '<span class="veh-speed"><b>0</b><i>km/h</i></span><span class="veh-alt"></span>';
    this.gaugeNum = g.querySelector('b')!; this.gaugeUnit = g.querySelector('i')!; this.gaugeAlt = g.querySelector('.veh-alt')!;
    hud.append(g);
  }

  /** Tell the helicopters where the tree tops are. */
  /** Ships the speedboats must not go through. */
  setShips(offShip: (p: THREE.Vector3, r: number) => boolean): void { for (const v of this.list) if (v.kind === 'boat') (v.sim as BoatSim).offShip = offShip; }

  setCanopy(canopy: Canopy): void { for (const v of this.list) if (v.sim instanceof HeliSim) v.sim.canopy = canopy; }

  // ------------------------------------------------------------------------------------------ landing pads
  private buildPad(spot: Spot): void {
    const w = this.world;
    let top = -Infinity, low = Infinity, lowA = 0;
    for (let a = 0; a < 24; a++) for (const r of [0, 2, 4, PAD_R]) {
      const h = w.terrainAt(spot.x + Math.cos(a / 24 * 6.2832) * r, spot.z + Math.sin(a / 24 * 6.2832) * r);
      top = Math.max(top, h);
      if (r === PAD_R && h < low) { low = h; lowA = a / 24 * 6.2832; }
    }
    top += 0.14;
    const pad = new THREE.Group();
    pad.position.set(spot.x, top, spot.z);
    const depth = top - low + 1.2;
    const concrete = new THREE.MeshStandardMaterial({ color: 0x9c9a94, roughness: 0.95 });
    const side = new THREE.Mesh(new THREE.CylinderGeometry(PAD_R, PAD_R + 0.25, depth, 40, 1, true), concrete);
    side.position.y = -depth / 2;
    const deck = new THREE.Mesh(new THREE.CircleGeometry(PAD_R, 48), new THREE.MeshStandardMaterial({ map: padTexture(), roughness: 0.9 }));
    deck.rotation.x = -Math.PI / 2; deck.rotation.z = spot.yaw;
    side.receiveShadow = deck.receiveShadow = true; side.castShadow = true;
    pad.add(side, deck);
    // lamps round the rim: dim by day, green at night
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x1c3a2a, emissive: 0x39ff9a, emissiveIntensity: 0, roughness: 0.4 });
    const lampGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.1, 10);
    for (let k = 0; k < 10; k++) {
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(Math.cos(k / 10 * 6.2832) * (PAD_R - 0.28), 0.05, Math.sin(k / 10 * 6.2832) * (PAD_R - 0.28));
      pad.add(lamp);
    }
    // a wind sock on a pole at the edge, away from the ramp
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 4.2, 8), new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.5, metalness: 0.4 }));
    const pa = lowA + Math.PI * 0.72;
    pole.position.set(Math.cos(pa) * (PAD_R - 0.5), 2.1, Math.sin(pa) * (PAD_R - 0.5));
    pole.castShadow = true;
    const sock = new THREE.Group();
    const sockGeo = new THREE.CylinderGeometry(0.11, 0.3, 1.7, 14, 5, true);
    sockGeo.rotateX(Math.PI / 2); sockGeo.translate(0, 0, 0.85);       // the wide mouth at the pole, the tail downwind
    const col = new Float32Array(sockGeo.attributes.position.count * 3), sp = sockGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) { const band = Math.floor(sp.getZ(i) / 0.3401) % 2 === 0; col.set(band ? [0.95, 0.32, 0.08] : [0.96, 0.96, 0.94], i * 3); }
    sockGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const sockMesh = new THREE.Mesh(sockGeo, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 }));
    sockMesh.castShadow = true;
    sock.add(sockMesh);
    sock.rotation.order = 'YXZ';
    sock.position.set(pole.position.x, 4.1, pole.position.z);
    pad.add(pole, sock);
    // a ramp down the low side, so the pad can be walked onto from the beach
    const rise = top - low, len = Math.max(1.6, rise * 2.6), half = 1.25;
    const dx = Math.cos(lowA), dz = Math.sin(lowA);
    const ax = spot.x + dx * (PAD_R - 0.4), az = spot.z + dz * (PAD_R - 0.4), bx = spot.x + dx * (PAD_R + len), bz = spot.z + dz * (PAD_R + len);
    const by = w.terrainAt(bx, bz) - 0.05;
    w.addDeck(ax, az, top, bx, bz, by, half);
    const L = Math.hypot(len + 0.4, top - by), ramp = new THREE.Mesh(new THREE.BoxGeometry(L, 0.5, half * 2), concrete);
    ramp.position.set((ax + bx) / 2 - spot.x, (top + by) / 2 - top - 0.25, (az + bz) / 2 - spot.z);
    ramp.rotation.order = 'YZX'; ramp.rotation.y = -lowA; ramp.rotation.z = -Math.atan2(top - by, len + 0.4);
    ramp.receiveShadow = true;
    pad.add(ramp);
    this.group.add(pad);
    // walkable top: a few rectangles that fill the circle
    for (const [hx, hz] of [[PAD_R * 0.98, PAD_R * 0.2], [PAD_R * 0.83, PAD_R * 0.55], [PAD_R * 0.55, PAD_R * 0.83], [PAD_R * 0.2, PAD_R * 0.98]]) {
      w.platforms.push({ minX: spot.x - hx, maxX: spot.x + hx, minZ: spot.z - hz, maxZ: spot.z + hz, y: top });
    }
    this.pads.push({ x: spot.x, z: spot.z, y: top, sock, lamps: lampMat });
  }

  // ------------------------------------------------------------------------------------------ getting in and out
  /** Hook the E prompts into the game. */
  attach(interact: Interact): void {
    interact.overlays.push((offer, hint) => {
      const r = this.riding, p = this.player;
      if (r) {
        const s = r.sim;
        let text = HINT[r.kind];
        if (r.kind === 'heli') {
          const h = s as HeliSim;
          if (h.landed && h.rotor < 0.72) text = '旋翼正在加速，转起来以后按住空格起飞';
          else if (h.landed) text = '按住空格起飞 · E 下飞机';
          if (h.landed) offer(WORD.heli.leave, () => this.leave());
        } else if (s.speed < 3) offer(WORD[r.kind].leave, () => this.leave());
        hint(text);
        return;
      }
      if (p.frozen || p.busy || (p.state !== 'ground' && p.state !== 'swim')) return;
      const v = this.near();
      if (v) offer(WORD[v.kind].drive, () => this.enter(v));
    });
    // a vehicle left somewhere else can be called back from where it is kept
    interact.providers.push((p) => {
      for (const v of this.list) {
        if (!v.model || v === this.riding) continue;
        const s = v.spot;
        if (Math.hypot(p.pos.x - s.x, p.pos.z - s.z) > (v.kind === 'boat' ? 9 : 6) || Math.hypot(v.sim.x - s.x, v.sim.z - s.z) < 25) continue;
        return { text: `把${s.name}叫回这里`, act: () => { this.home(v); this.onNotice(`${s.name}回到${s.place}了`); } };
      }
      return null;
    });
  }

  /** Phone buttons for what the keyboard does while driving (the big button is set in Touch.ts: handbrake, climb, boat horn). */
  addTouch(touch: TouchControls): void {
    const kind = () => this.riding?.kind;
    touch.addButton({ id: 'veh-down', label: '下降', code: 'KeyC', mode: 'hold', show: () => kind() === 'heli' });
    touch.addButton({ id: 'veh-horn', label: '喇叭', code: 'KeyQ', show: () => kind() === 'car' });
    touch.addButton({ id: 'veh-lamp', label: () => (this.riding?.lights ? '关灯' : '开灯'), code: 'KeyL', show: () => !!this.riding });
  }

  /** What the phone's main buttons should be: 'car', 'heli', 'speedboat', or null on foot. */
  get touchState(): string | null { return this.riding ? NAME_KIND[this.riding.kind] : null; }

  /** Vehicles for the map: live positions. */
  sites(): { id: string; name: string; kind: 'car' | 'heli' | 'speedboat'; x: number; z: number; blurb: string }[] {
    return this.list.filter((v) => v.model).map((v) => ({
      id: `veh-${v.spot.id}`, name: v.spot.name, kind: NAME_KIND[v.kind], x: v.sim.x, z: v.sim.z,
      blurb: v === this.riding ? '你正开着它' : `走到旁边按 E 就能开。平时停在${v.spot.place}`,
    }));
  }

  /** How far a point is from a vehicle's body, seen from above (0 = inside its outline). */
  private gap(v: Vehicle, x: number, z: number, out?: THREE.Vector2): number {
    const s = v.sim, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), dx = x - s.x, dz = z - s.z;
    const lz = dx * fx + dz * fz, lx = dx * fz - dz * fx, half = SPECS[v.kind].half;
    out?.set(lx, lz);
    return Math.hypot(Math.max(0, Math.abs(lx) - half[0]), Math.max(0, Math.abs(lz) - half[1]));
  }

  private near(): Vehicle | null {
    const p = this.player.pos;
    let best: Vehicle | null = null, bestD = 1e9;
    for (const v of this.list) {
      if (!v.model || Math.abs(v.sim.x - p.x) + Math.abs(v.sim.z - p.z) > 12) continue;
      if (p.y > v.sim.y + SPECS[v.kind].height + 0.6 || p.y < v.sim.y - 2.6) continue;
      const d = this.gap(v, p.x, p.z);
      if (d < REACH[v.kind] && d < bestD) { best = v; bestD = d; }
    }
    return best;
  }

  enter(v: Vehicle): void {
    if (this.riding || !v.model) return;
    this.riding = v; v.asleep = false;
    this.player.startRide(v.kind === 'car' ? 'drive' : v.kind === 'boat' ? 'helm' : 'pilot');
    this.lookIdle = 0; this.swing = true;
    this.sounds.thud(0.25);
  }

  /** Get out beside the vehicle. */
  leave(): void {
    const v = this.riding;
    if (!v) return;
    const s = v.sim, w = this.world, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), lx = fz, lz = -fx;
    const half = SPECS[v.kind].half, seat = SPECS[v.kind].seat, side = Math.sign(seat[0]) || 1;
    const at = (a: number, b: number) => V.set(s.x + lx * a + fx * b, 0, s.z + lz * a + fz * b);
    const water = w.waterAt(s.x, s.z, 0);
    let found: THREE.Vector3 | null = null;
    const tries: [number, number][] = [];
    if (v.kind === 'boat') {
      // somewhere dry within a stride of the gunwale: a pier, the beach
      for (const a of [2.0, 2.6, 3.2, 3.9]) for (const b of [0, 1.5, -1.5, 3, -3]) tries.push([side * a, b], [-side * a, b]);
      for (const b of [half[1] + 0.8, half[1] + 1.6, half[1] + 2.6]) for (const a of [0, 1.2, -1.2]) tries.push([a, b], [a, -b]);
    } else {
      const out = half[0] + 0.75;
      for (const sd of [side, -side]) for (const b of [seat[2], seat[2] - 1.1, seat[2] + 1.1, seat[2] - 2.2]) tries.push([sd * out, b]);
      tries.push([0, -half[1] - 0.9], [0, half[1] + 0.9]);
    }
    for (const [a, b] of tries) {
      const q = at(a, b), ground = w.groundAt(q.x, q.z, s.y + (v.kind === 'boat' ? 2.2 : 1.0));
      if (v.kind === 'boat' ? ground < water + 0.2 || ground > s.y + 2.4 : Math.abs(ground - s.y) > 1.8 || ground < w.waterAt(q.x, q.z, 0) - 1.1) continue;
      if (w.blocked(q.x, q.z, 0.32, ground)) continue;
      V2.copy(q); w.resolveColliders(V2, 0.32);
      if (Math.hypot(V2.x - q.x, V2.z - q.z) > 0.05) continue;
      found = q; found.y = ground;
      break;
    }
    if (!found) {
      if (v.kind === 'boat') { found = at(side * (half[0] + 0.8), 0); found.y = water - 0.9; }     // over the side, into the water
      else { found = at(0, 0); found.y = s.y + SPECS[v.kind].height; }                              // boxed in: out through the roof
    }
    this.player.stopRide(found.x, found.y, found.z, s.yaw);
    this.riding = null;
    this.sounds.thud(0.2);
  }

  /** Put a vehicle back where it is kept. */
  home(v: Vehicle): void {
    if (v === this.riding) return;
    v.sim.place(v.spot.x, v.spot.z, v.spot.yaw);
    v.asleep = false; v.engine = 0;
    if (v.kind === 'heli') (v.sim as HeliSim).rotor = 0;
    this.pose(v, 0);
  }

  // ------------------------------------------------------------------------------------------ every frame
  /**
   * Run after `player.update`. Returns how the camera should look at the driven vehicle, or null on foot.
   * @param input null while a menu or the map is open
   * @param fov the field of view from the settings (speed widens it a little)
   */
  update(dt: number, input: Input | null, time: number, rig: CameraRig, camera: THREE.PerspectiveCamera, hour: number, fov: number, viewHeight: number): { eye: number } | null {
    const p = this.player, r = this.riding, cam = camera.position;
    const night = hour < 5.9 || hour > 18.4;
    this.hornWait = Math.max(0, this.hornWait - dt);
    let c: Controls | null = null;
    if (r) {
      c = this.c;
      if (input && !p.frozen) {
        c.throttle = THREE.MathUtils.clamp(input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY, -1, 1);
        c.steer = THREE.MathUtils.clamp(input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, -1, 1);
        if (Math.abs(c.throttle) < 0.12) c.throttle = 0;
        c.up = (input.down('Space') ? 1 : 0) - (input.down('KeyC') ? 1 : 0);
        c.boost = input.down('ShiftLeft') || input.down('ShiftRight');
        c.brake = r.kind === 'car' && input.down('Space');
        if (input.hit('KeyL')) { r.lights = !r.lights; r.lightsSet = true; }
        if (input.hit('KeyQ') && r.kind !== 'heli' && this.hornWait <= 0) { this.sounds.horn(r.kind); this.hornWait = r.kind === 'boat' ? 1.1 : 0.3; }
        if (input.lookX || input.lookY) { this.lookIdle = 0; this.swing = false; } else this.lookIdle = Math.min(5, this.lookIdle + dt);
      } else { Object.assign(c, NO_INPUT); }
      if (!r.lightsSet) r.lights = night;
    }

    for (const v of this.list) {
      const m = v.model, s = v.sim;
      if (!m) continue;
      const mine = v === r, dist = Math.hypot(s.x - cam.x, s.y - cam.y, s.z - cam.z);
      v.engine += ((mine ? 1 : 0) - v.engine) * (1 - Math.exp(-dt * (mine ? 5 : 2.2)));
      // a parked vehicle sleeps; boats in sight keep riding the waves
      const awake = mine || !v.asleep || (v.kind === 'boat' && dist < 170);
      if (awake) {
        const n = dt > 0.034 ? 2 : 1;
        for (let k = 0; k < n; k++) s.step(dt / n, mine ? c : null, time);
        if (!mine) {
          if (v.kind === 'car') v.asleep = s.speed < 0.02 && (s as CarSim).grounded && Math.abs(s.vy) < 0.05;
          else if (v.kind === 'heli') v.asleep = (s as HeliSim).landed && (s as HeliSim).rotor <= 0;
          else v.asleep = false;
        }
        this.pose(v, dt);
        if (s.bump > 2.2) this.sounds.thud(Math.min(1, s.bump / 12) * 9 / (9 + dist));
        if (mine && s.stuck && time - this.said > 4) { this.said = time; this.onNotice(s.stuck); }
      }
      m.root.visible = dist < (v.kind === 'heli' ? 900 : 520);
      const seen = dist * Math.tan(camera.fov * 0.00873) / 0.466;           // a telescope brings it nearer
      setFar(m, !mine && seen > (m.far.visible ? FAR - 4 : FAR));      // a little slack, so it does not flicker at the border
      if (v.lights && !mine && !v.lightsSet && !night) v.lights = false;
      this.lamps(v, mine);
      this.effects(v, dt, time, dist);
      this.sound(v, dt, dist);
    }
    this.puffs.setScale(viewHeight, camera.fov);
    this.puffs.update(dt);
    for (const pad of this.pads) {
      pad.lamps.emissiveIntensity = night ? 2.2 : 0;
      const wind = G.uWind.value;
      pad.sock.rotation.y = Math.atan2(wind.x, wind.z) + Math.sin(time * 0.7 + pad.x) * 0.18;
      pad.sock.rotation.x = 0.5 - Math.min(0.42, wind.y) + Math.sin(time * 2.3 + pad.z) * 0.05;
    }
    if (!r) this.shove();

    // the camera: a longer boom, swinging round behind once the mouse has been left alone for a moment
    const view = r ? VIEW[r.kind] : null;
    this.boom += ((view ? view.boom : 1) - this.boom) * (1 - Math.exp(-dt * 3));
    rig.boom = Math.abs(this.boom - 1) < 0.004 ? 1 : this.boom;
    let kick = 0;
    if (r) {
      const s = r.sim;
      p.pos.set(s.x, s.y, s.z); p.yaw = s.yaw; p.vel.set(s.vx, s.vy, s.vz); p.speed = s.speed;
      this.seat(r);
      const turning = r.kind !== 'heli' ? (r.kind === 'car' ? (s as CarSim).steer / 0.6 * (1 + Math.abs(s.forward) * 0.1) : (s as BoatSim).helm / 0.5) : 0;
      if (r.kind !== 'heli') p.setRideAnim(((r.kind === 'car' ? 'drive' : 'helm') + (turning > 0.35 ? 'R' : turning < -0.35 ? 'L' : '')) as Anim);
      const moving = s.forward > 2.5 || (r.kind === 'heli' && !(s as HeliSim).landed && Math.abs((s as HeliSim).yawRate) > 0.25);
      if (this.swing || (this.lookIdle > 1.3 && moving)) {
        const want = s.yaw + Math.PI, d = Math.atan2(Math.sin(want - rig.yaw), Math.cos(want - rig.yaw));
        rig.yaw += d * (1 - Math.exp(-dt * (this.swing ? 5 : 2.4)));
        if (this.swing && Math.abs(d) < 0.05) this.swing = false;
        const pitch = rig.inside ? 0.06 : r.kind === 'heli' ? 0.3 : 0.2;
        if (moving) rig.pitch += (pitch - rig.pitch) * (1 - Math.exp(-dt * 0.5));
      }
      kick = THREE.MathUtils.smoothstep(s.speed, 14, 38) * 9;
      this.readout(r);
    } else if (this.shown.on) { this.shown.on = false; this.gauge.classList.remove('show'); }
    // speed opens the view up a little
    this.kick += (kick - this.kick) * (1 - Math.exp(-dt * 2.5));
    if (this.kick > 0.03) { camera.fov = fov + this.kick; camera.updateProjectionMatrix(); }
    else if (this.kick > 0) { this.kick = 0; camera.fov = fov; camera.updateProjectionMatrix(); }
    return view;
  }

  /** Put the model where the simulation says, and turn everything that turns. */
  private pose(v: Vehicle, dt: number): void {
    const m = v.model, s = v.sim;
    if (!m) return;
    m.root.position.set(s.x, s.y, s.z);
    m.root.rotation.set(-s.pitch, s.yaw, s.roll);
    if (v.kind === 'car') {
      const car = s as CarSim;
      m.wheels.forEach((wh, i) => {
        wh.mount.position.y = wh.rest.y + car.travel[i];
        if (i < 2) wh.mount.rotation.y = -car.steer;
        wh.spin.rotation.x = wh.rest.x < 0 ? -car.spin : car.spin;
      });
      turnSteering(m, -car.steer / 0.6 * (1 + Math.abs(car.forward) * 0.1) * 1.1);
    } else if (v.kind === 'boat') {
      const boat = s as BoatSim;
      for (const motor of m.motors) motor.rotation.y = boat.helm * 0.7;
      for (const prop of m.props) prop.rotation.z += boat.power * 60 * dt;
      turnSteering(m, -boat.helm / 0.5 * 1.1);
    } else {
      const h = s as HeliSim;
      if (m.rotor) m.rotor.rotation.y = h.spin;
      if (m.tailRotor) m.tailRotor.rotation.x = h.spin * 4.3;
      if (m.disc) {
        const u = (m.disc.material as THREE.ShaderMaterial).uniforms;
        u.uAmount.value = THREE.MathUtils.smoothstep(h.rotor, 0.25, 0.9);
        u.uSpin.value = -h.spin * 0.23;
        m.disc.visible = h.rotor > 0.2;
      }
    }
    m.root.updateMatrixWorld(true);
  }

  /** The driver sits on the seat, turned and tilted with the vehicle. */
  private seat(v: Vehicle): void {
    const m = v.model!, seat = SPECS[v.kind].seat, c = this.player.character.root;
    c.position.set(seat[0], seat[1] + (v.kind === 'boat' ? 0.06 : 0), seat[2]).applyMatrix4(m.root.matrixWorld);
    c.quaternion.copy(m.root.quaternion);
  }

  private lamps(v: Vehicle, mine: boolean): void {
    const on = v.lights && (mine || v.engine > 0.05);
    for (const l of v.model!.mats.lamps) {
      const want = on ? (l.userData.glow as number) : 0.25;
      if (l.emissiveIntensity !== want) l.emissiveIntensity = want;
    }
    for (const b of v.beams) b.visible = on;
  }

  private readout(v: Vehicle): void {
    const s = v.sim, kmh = Math.round(Math.abs(v.kind === 'heli' ? s.speed : s.forward) * 3.6);
    const alt = v.kind === 'heli' ? Math.round((s as HeliSim).clearance) : -1;
    const sh = this.shown;
    if (!sh.on) { sh.on = true; this.gauge.classList.add('show'); }
    if (sh.kind !== v.kind) {
      sh.kind = v.kind; this.gauge.dataset.kind = v.kind;
      this.gaugeUnit.textContent = v.kind === 'boat' ? '节' : 'km/h';
      sh.speed = -1; sh.alt = -1e9;
    }
    const shown = v.kind === 'boat' ? Math.round(Math.abs(s.forward) * 1.944) : kmh;
    if (shown !== sh.speed) { sh.speed = shown; this.gaugeNum.textContent = String(shown); }
    if (alt !== sh.alt) { sh.alt = alt; this.gaugeAlt.textContent = alt < 0 ? '' : `离地 ${alt} 米`; }
  }

  // ------------------------------------------------------------------------------------------ dust, spray, wash
  private effects(v: Vehicle, dt: number, time: number, dist: number): void {
    const s = v.sim, w = this.world, puffs = this.puffs;
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), lx = fz, lz = -fx;
    if (v.wake) {
      const boat = s as BoatSim, sp = Math.abs(boat.forward);
      const power = dist < 400 ? THREE.MathUtils.smoothstep(sp, 1.5, 9) : 0;
      v.wake.update(time, s.x - fx * 3.3, s.z - fz * 3.3, lx, lz, power, (x, z) => { const h = w.waterAt(x, z, time); return h === -Infinity ? s.y : h; });
    }
    if (dist > 160) return;
    const rnd = Math.random;
    if (v.kind === 'car') {
      const car = s as CarSim, sp = car.speed;
      if (!car.grounded || sp < 1.5) return;
      const wet = car.wade > 0.04;
      const rate = wet ? Math.min(46, sp * 3.2) : Math.min(30, Math.max(0, sp - 4) * 1.6 + car.slip * 3.5);
      v.owed += rate * dt;
      while (v.owed >= 1) {
        v.owed--;
        const k = 2 + Math.floor(rnd() * 2), wx = SPECS.car.wheels[k][0], wz = SPECS.car.wheels[k][2] - 0.3;
        const x = s.x + lx * wx + fx * wz, z = s.z + lz * wx + fz * wz;
        if (wet) puffs.emit(x, s.y + car.wade * 1.1 + 0.1, z, s.vx * 0.25 + (rnd() - 0.5) * 3, 2.2 + rnd() * 2.6, s.vz * 0.25 + (rnd() - 0.5) * 3, 0.35, 1.5, 0.7, 0.9, 0.96, 1, 0.5, 1.4, 9);
        else puffs.emit(x, s.y + 0.2, z, s.vx * 0.18 + (rnd() - 0.5) * 1.4, 0.5 + rnd() * 0.9, s.vz * 0.18 + (rnd() - 0.5) * 1.4, 0.55, 1.9, 1.3 + rnd() * 0.5, 0.74, 0.65, 0.5, 0.2, 1.6);
      }
    } else if (v.kind === 'boat') {
      const boat = s as BoatSim, sp = Math.abs(boat.forward);
      if (sp < 3.5) return;
      v.owed += Math.min(150, sp * 7) * dt;
      while (v.owed >= 1) {
        v.owed--;
        if (rnd() < 0.6) {      // thrown out from under the bow on both sides
          const side = rnd() < 0.5 ? 1 : -1, along = 0.6 + rnd() * 1.6;
          puffs.emit(s.x + fx * along + lx * side * 0.95, s.y + 0.15, s.z + fz * along + lz * side * 0.95,
            s.vx * 0.55 + lx * side * (2.5 + rnd() * 3), 1.6 + rnd() * 2.4, s.vz * 0.55 + lz * side * (2.5 + rnd() * 3), 0.3 + rnd() * 0.25, 1.5, 0.65 + rnd() * 0.25, 0.92, 0.97, 1, 0.6, 1.0, 8);
        } else {                // the propellers' plume
          puffs.emit(s.x - fx * 3.7 + lx * (rnd() - 0.5), s.y + 0.1, s.z - fz * 3.7 + lz * (rnd() - 0.5),
            s.vx * 0.2, 1.5 + rnd() * 2.2 * boat.power, s.vz * 0.2, 0.45 + rnd() * 0.3, 1.9, 0.75 + rnd() * 0.3, 0.95, 0.98, 1, 0.5, 1.2, 6);
        }
      }
    } else {
      const h = s as HeliSim;
      if (h.rotor < 0.55 || h.clearance > 11) return;
      const near = 1 - h.clearance / 11;
      v.owed += 55 * near * h.rotor * dt;
      const under = s.y - h.clearance;
      while (v.owed >= 1) {
        v.owed--;
        const a = rnd() * 6.2832, r = 2.2 + rnd() * 2.6, cx = Math.cos(a), cz = Math.sin(a), out = 5 + rnd() * 4;
        if (h.overWater) puffs.emit(s.x + cx * r, under + 0.15, s.z + cz * r, cx * out, 0.6 + rnd(), cz * out, 0.5, 2.4, 0.9, 0.93, 0.97, 1, 0.3 * near, 1.5, 2);
        else puffs.emit(s.x + cx * r, under + 0.2, s.z + cz * r, cx * out, 0.4 + rnd() * 0.8, cz * out, 0.6, 2.6, 1.2, 0.76, 0.68, 0.54, 0.16 * near, 1.4);
      }
    }
  }

  private sound(v: Vehicle, dt: number, dist: number): void {
    const s = v.sim;
    const running = v.kind === 'heli' ? (s as HeliSim).rotor > 0.01 : v.engine > 0.02 || (v.kind === 'boat' && s.speed > 2);
    if (!v.voice) {
      if (!running || dist > 260) return;
      v.voice = this.sounds.voice(v.kind);
      if (!v.voice) return;
    }
    if (v.kind === 'car') v.voice.set({ on: v.engine, revs: (s as CarSim).revs, rush: Math.min(1, (s as CarSim).slip / 7 + s.speed / 60), distance: dist }, dt);
    else if (v.kind === 'boat') v.voice.set({ on: v.engine, revs: (s as BoatSim).revs, rush: Math.min(1, s.speed / 24), distance: dist }, dt);
    else v.voice.set({ on: v.engine, revs: (s as HeliSim).rotor, rush: Math.min(1, s.speed / 40), distance: dist }, dt);
    if (v.voice.silent > 2.5) { v.voice.stop(); v.voice = null; }
  }

  /** On foot: parked vehicles are solid. */
  private shove(): void {
    const p = this.player;
    if (p.state !== 'ground' && p.state !== 'air' && p.state !== 'swim') return;
    const q = new THREE.Vector2();
    for (const v of this.list) {
      const s = v.sim as Sim;
      if (!v.model || Math.abs(s.x - p.pos.x) + Math.abs(s.z - p.pos.z) > 9) continue;
      const height = v.kind === 'boat' ? 1.0 : v.kind === 'car' ? 1.5 : 1.9;
      if (p.pos.y > s.y + height || p.pos.y + 1.6 < s.y - 0.4) continue;
      const half = SPECS[v.kind].half, pad = 0.3;
      this.gap(v, p.pos.x, p.pos.z, q);
      const ox = half[0] * (v.kind === 'heli' ? 0.8 : 0.92) + pad - Math.abs(q.x), oz = half[1] * (v.kind === 'heli' ? 0.75 : 0.95) + pad - Math.abs(q.y);
      if (ox <= 0 || oz <= 0) continue;
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
      if (ox < oz) { const d = ox * (Math.sign(q.x) || 1); p.pos.x += fz * d; p.pos.z -= fx * d; }
      else { const d = oz * (Math.sign(q.y) || 1); p.pos.x += fx * d; p.pos.z += fz * d; }
    }
  }
}

// ------------------------------------------------------------------------------------------------ helpers
let padTex: THREE.CanvasTexture | null = null;
/** The landing pad's paint: dark surface, white ring, a big H. Shared by all pads. */
function padTexture(): THREE.CanvasTexture {
  if (padTex) return padTex;
  const c = document.createElement('canvas'), n = c.width = c.height = 512, g = c.getContext('2d')!;
  g.fillStyle = '#5b5f62'; g.fillRect(0, 0, n, n);
  // worn concrete: speckles and a few darker patches
  for (let i = 0; i < 5200; i++) {
    const v = 70 + Math.random() * 60;
    g.fillStyle = `rgba(${v},${v + 3},${v + 5},${0.1 + Math.random() * 0.14})`;
    g.fillRect(Math.random() * n, Math.random() * n, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
  g.strokeStyle = '#f3c614'; g.lineWidth = 12;
  g.beginPath(); g.arc(n / 2, n / 2, n * 0.468, 0, 6.2832); g.stroke();
  g.strokeStyle = '#f4f4ef'; g.lineWidth = 15;
  g.beginPath(); g.arc(n / 2, n / 2, n * 0.33, 0, 6.2832); g.stroke();
  g.fillStyle = '#f4f4ef';
  const hw = n * 0.035, hh = n * 0.2, gap = n * 0.115;
  g.fillRect(n / 2 - gap - hw, n / 2 - hh, hw * 2, hh * 2);
  g.fillRect(n / 2 + gap - hw, n / 2 - hh, hw * 2, hh * 2);
  g.fillRect(n / 2 - gap, n / 2 - hw, gap * 2, hw * 2);
  padTex = new THREE.CanvasTexture(c);
  padTex.colorSpace = THREE.SRGBColorSpace;
  padTex.anisotropy = 4;
  return padTex;
}

let beamMat: THREE.ShaderMaterial | null = null;
/** The glow in the air in front of a lamp (a soft cone; it lights nothing, it only shows where the lamp points). */
function lampBeam(length: number, radius: number): THREE.Mesh {
  beamMat ??= new THREE.ShaderMaterial({
    uniforms: { uDay: G.uDay },
    vertexShader: /* glsl */ `
      varying float vAlong; varying vec3 vN; varying vec3 vV;
      void main() {
        vAlong = uv.y;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uDay;
      varying float vAlong; varying vec3 vN; varying vec3 vV;
      void main() {
        float rim = abs(dot(normalize(vN), normalize(vV)));
        float a = pow(clamp(vAlong, 0.0, 1.0), 1.6) * rim * rim * mix(0.34, 0.05, clamp(uDay, 0.0, 1.0));
        gl_FragColor = vec4(vec3(1.0, 0.93, 0.74) * a, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const geo = new THREE.ConeGeometry(radius, length, 20, 1, true);
  geo.translate(0, -length / 2, 0);        // the tip at the lamp
  geo.rotateX(-Math.PI / 2);               // pointing forwards
  const mesh = new THREE.Mesh(geo, beamMat);
  mesh.renderOrder = 13;
  return mesh;
}
