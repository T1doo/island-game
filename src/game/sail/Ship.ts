import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Climbable, Player } from '../../player/Player';
import type { Block, Deck, Mover } from '../../world/World';
import type { Offer } from '../Interact';
import { mulberry, seat } from '../play/kit';
import { Wake } from '../vehicles/fx';
import { clamp, ease, wrap, type SailCtx } from './ctx';
import { Dice } from './Dice';
import { Guns } from './Guns';
import { buildModel, joinModels, lampLight, Many } from './materials';
import { Sails, windDir, type SailSpec } from './Sails';
import { SHIP_BLOCKS, SHIP_HALF, SHIP_LAMPS, SHIP_SHROUDS, SHIP_YARDS } from './ship.gen';

/** Where she lies: across the end of her jetty in Crescent Bay, bow to the east, port side to the shore. */
export const BERTH = { x: 39.95, z: 319.1, yaw: Math.PI / 2 };
/** The gangway: its foot on the jetty, its length and the height it climbs. */
const GANG = { x: 37.5, y: 1.5, z: 309.4, len: 5.2 };
/** Top speed in metres per second with the wind where she likes it, and how fast she answers the wheel. */
const TOP = 11, TURN = 0.115;
/** Deck heights in ship space. */
const MAIN = 3.3, QUARTER = 5.9, LOWER = 0.9, NEST = 16, CABIN_WALL = -7.6;
const WHEEL_Z = -12.6;

/** Radius of the cruise round the island by compass angle (every 5 degrees from +Z towards +X): deep water all the way. */
const RING = [338, 343, 343, 343, 463, 413, 463, 488, 568, 578, 568, 593, 618, 618, 638, 643, 673, 623, 618, 633, 618, 578, 588, 533, 523, 533, 518, 483, 498, 473, 503, 493, 448, 453, 443, 453,
  448, 448, 443, 448, 463, 523, 498, 538, 588, 608, 633, 688, 710, 688, 698, 698, 628, 603, 543, 568, 583, 658, 658, 683, 703, 703, 710, 643, 648, 508, 448, 418, 398, 373, 343, 338];

type Mode = 'moored' | 'leaving' | 'manual' | 'cruise' | 'docking' | 'adrift';

interface Spot { x: number; y: number; z: number; r: number; text: string; act: (p: Player) => void }

const DEG = Math.PI / 180;
const E = new THREE.Euler(), V = new THREE.Vector3(), W = { x: 1, z: 0 };

/** The three-master 远航号: a ship to walk about on, below deck too, that sails with everyone aboard. */
export class Ship implements Mover {
  readonly root = new THREE.Group();
  readonly matrix = new THREE.Matrix4();
  readonly inverse = new THREE.Matrix4();
  readonly radius = 21;
  readonly pos = new THREE.Vector3(BERTH.x, 0, BERTH.z);
  yaw = BERTH.yaw;
  private pitch = 0; private roll = 0;
  speed = 0;
  private turn = 0;
  /** how much sail is set and how much was asked for (0..1) */
  sail = 0; want = 0;
  private wheel = 0;
  mode: Mode = 'moored';
  /** the player has the wheel */
  helming = false;
  readonly sails: Sails;
  readonly guns: Guns;
  readonly dice: Dice;
  private wheelMesh: THREE.Group; private bell: THREE.Group; private rudder: THREE.Group; private boom: THREE.Group;
  private yards: Many; private yardAt: [z: number, y: number, long: number, thick: number][] = [];
  private inside: THREE.Group;
  /** what the crew lives with on the gun deck: seen only from close by */
  private mess: THREE.Group;
  private gangway: THREE.Group; private gangDeck: Deck; private gangUp = 0;
  private wake = new Wake();
  private bins: Block[][] = [];
  private spots: Spot[] = [];
  private lap = 0;
  private lastAngle = 0;
  private path: { a: THREE.Vector3; b: THREE.Vector3; ta: THREE.Vector3; tb: THREE.Vector3; len: number; t: number; yaw0: number } | null = null;
  private bellSwing = 0; private bellVel = 0;
  private idle = 0; private groundSaid = 0; private creakIn = 3; private sprayIn = 0;
  private old = new THREE.Matrix4(); private delta = new THREE.Matrix4();
  private carried = false;
  private braced = NaN;
  private climbs: { port: Climbable; star: Climbable };
  private rnd = mulberry(77);
  private flag: THREE.Mesh;

  constructor(private ctx: SailCtx) {
    const { props, mats } = ctx, put = (name: string, x = 0, y = 0, z = 0, cast = true) => { const g = buildModel(props, mats, name, cast); g.position.set(x, y, z); this.root.add(g); return g; };
    this.root.add(joinModels(props, mats, ['ship_hull', 'ship_rig']), this.inside = joinModels(props, mats, ['ship_in', 'ship_fine'], false), this.mess = joinModels(props, mats, ['ship_mess'], false));
    this.rudder = put('ship_rudder');
    this.wheelMesh = put('ship_wheel', 0, QUARTER + 1.1, WHEEL_Z);
    this.bell = put('ship_bell', 0, QUARTER + 1.56, -7.58);
    this.boom = put('ship_boom', 0, 0, -10.2);
    const specs: SailSpec[] = [];
    const at = SHIP_YARDS;
    const square = (yard: string, foot: number, footHalf: number, depth: number, delay: number, emblem = false): void => {
      const [z, y, hl] = at[yard], h = hl * 0.93;
      specs.push({ kind: 'square', corners: [[h, y - 0.12, z], [-h, y - 0.12, z], [-footHalf, foot, z + 0.05], [footHalf, foot, z + 0.05]], pivot: z - 0.55, depth, delay, emblem, cloths: Math.round(h * 2.2) });
    };
    square('main1', 6.3, 6.9, 1.7, 0.42); square('main2', 13.6, 6.7, 1.6, 0.12, true); square('main3', 20.0, 5.0, 1.05, 0.28);
    square('fore1', 7.0, 6.2, 1.5, 0.36); square('fore2', 12.8, 6.0, 1.4, 0.06); square('fore3', 17.9, 4.5, 0.95, 0.22);
    square('mizzen2', 11.4, 4.6, 1.1, 0.3);
    const stay = (head: number[], tack: number[], clew: number[], depth: number, delay: number) => specs.push({ kind: 'stay', corners: [head, head, clew, tack], pivot: 0, depth, delay, cloths: 7 });
    stay([0, 17.6, 12.9], [0, 9.0, 24.6], [0, 7.9, 15.6], 1.1, 0.2);
    stay([0, 21.6, 13.0], [0, 10.0, 27.4], [0, 9.4, 18.2], 1.0, 0.32);
    stay([0, 11.9, 12.3], [0, 7.7, 21.0], [0, 6.7, 14.0], 0.8, 0.44);
    stay([0, 20.3, 2.6], [0, 13.6, 10.6], [0, 11.9, 3.6], 0.8, 0.4);
    specs.push({ kind: 'boom', corners: [[0, 12.5, -10.75], [0, 15.4, -16.6], [0, 9.35, -20.3], [0, 8.75, -10.8]], pivot: -10.2, depth: 0.9, delay: 0.16, cloths: 9 });
    this.sails = new Sails(specs, { cloth: 0xefe4cb, accent: 0xb98a3c }, new THREE.Sphere(new THREE.Vector3(0, 13, 2), 30));
    this.root.add(this.sails.mesh);
    // one yard drawn seven times: longer and thicker low on the masts
    for (const [name, [z, y, half]] of Object.entries(at)) this.yardAt.push([z - 0.55, y, half / at.main1[2], name.endsWith('1') ? 1 : name.endsWith('2') ? 0.78 : 0.6]);
    this.yards = new Many(props, mats, 'ship_yard_main1', this.yardAt.length);
    this.root.add(...this.yards.meshes);
    this.flag = this.makeFlag(); this.root.add(this.flag);
    this.root.add(this.makeName());
    ctx.group.add(this.root, this.wake.mesh);

    for (const [x0, x1, y0, y1, z0, z1, cam] of SHIP_BLOCKS) {
      const b: Block = { minX: x0, maxX: x1, y0, y1, minZ: z0, maxZ: z1, cam: cam === 1 };
      for (let k = Math.floor(z0) + 22; k <= Math.floor(z1) + 22; k++) (this.bins[k] ??= []).push(b);
    }
    ctx.world.movers.push(this);
    this.guns = new Guns(ctx, this, SHIP_HALF);
    this.dice = new Dice(ctx, this);

    // the gangway lies on the jetty and swings aside when she sails
    this.gangway = buildModel(props, mats, 'gangway');
    this.gangway.rotation.order = 'YXZ';
    ctx.group.add(this.gangway);
    this.gangDeck = ctx.world.addDeck(GANG.x, GANG.z, GANG.y, GANG.x, GANG.z + GANG.len, GANG.y + 1.95, 0.55, (t) => t * (this.pos.y * 0.9), undefined, 0.35, 0.75);

    this.climbs = { port: this.shroud(1), star: this.shroud(-1) };
    this.makeSpots();
    this.place(0, 0, true);
    this.lastAngle = Math.atan2(this.pos.x, this.pos.z);
  }

  // ------------------------------------------------------------------ Mover
  near(_x: number, z: number): readonly Block[] { return this.bins[Math.floor(z) + 22] ?? NONE; }

  covers(p: THREE.Vector3): boolean {
    if (p.y < -3 || p.y > 26 || p.z < -19.4 || p.z > 17.6) return false;
    const f = p.z + 19, i = Math.floor(f);
    const h = (SHIP_HALF[i] ?? 0) + ((SHIP_HALF[i + 1] ?? 0) - (SHIP_HALF[i] ?? 0)) * (f - i);
    return Math.abs(p.x) < Math.max(h, p.z < -18 ? 3.3 : 0) + 0.1;
  }

  dry(p: THREE.Vector3): boolean { return p.y > -0.3; }

  /** Ship space to world. */
  toWorld(x: number, y: number, z: number, out = new THREE.Vector3()): THREE.Vector3 { return out.set(x, y, z).applyMatrix4(this.matrix); }
  toLocal(p: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 { return out.copy(p).applyMatrix4(this.inverse); }

  /** Is the player on board (on a deck, below, in the rigging or at the wheel)? */
  get playerAboard(): boolean {
    const p = this.ctx.player;
    return p.state !== 'swim' && this.covers(this.toLocal(p.pos, V)) && V.y > 0.3;
  }

  // ------------------------------------------------------------------ fittings
  private makeFlag(): THREE.Mesh {
    const c = document.createElement('canvas'); c.width = 256; c.height = 160;
    const g = c.getContext('2d')!;
    g.fillStyle = '#17375a'; g.fillRect(0, 0, 256, 160);
    g.fillStyle = '#f3ecda'; g.fillRect(0, 62, 256, 36);
    g.fillStyle = '#c98f35'; g.fillRect(0, 58, 256, 4); g.fillRect(0, 98, 256, 4);
    g.save(); g.translate(92, 80); g.fillStyle = '#c98f35';
    for (let i = 0; i < 16; i++) { g.rotate(Math.PI / 8); g.beginPath(); g.moveTo(-7, 26); g.lineTo(0, i % 2 ? 44 : 54); g.lineTo(7, 26); g.fill(); }
    g.beginPath(); g.arc(0, 0, 25, 0, 7); g.fill(); g.strokeStyle = '#17375a'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 19, 0, 7); g.stroke(); g.restore();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const geo = new THREE.PlaneGeometry(2.6, 1.6, 16, 4); geo.translate(1.3, 0, 0);
    const mat = new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.9 });
    const time = this.ctx.mats.time;
    mat.onBeforeCompile = (s) => {
      s.uniforms.uTime = time;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', 'vec3 transformed = position; { float f = position.x / 2.6; transformed.z += sin(position.x * 3.2 - uTime * 6.5) * 0.2 * f + sin(position.x * 1.5 - uTime * 3.1 + position.y) * 0.16 * f; transformed.y -= f * f * 0.22; }');
    };
    mat.customProgramCacheKey = () => 'sail-flag';
    const m = new THREE.Mesh(geo, mat);
    m.position.set(0, 10.1, -20.62);
    return m;
  }

  private makeName(): THREE.Mesh {
    const c = document.createElement('canvas'); c.width = 512; c.height = 96;
    const g = c.getContext('2d')!;
    g.fillStyle = '#17375a'; g.fillRect(0, 0, 512, 96);
    g.strokeStyle = '#c98f35'; g.lineWidth = 4; g.strokeRect(8, 8, 496, 80);
    g.fillStyle = '#e8b45a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '600 62px "STKaiti","KaiTi","Kaiti SC","Noto Serif CJK SC","Songti SC",serif';
    g.fillText('远  航  号', 256, 51);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.42, 0.62), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }));
    m.position.set(0, 2.42, -18.47); m.rotation.order = 'YXZ'; m.rotation.set(-0.28, Math.PI, 0);
    return m;
  }

  /** The ratlines of the main mast on one side, as something to climb. */
  private shroud(side: 1 | -1): Climbable {
    const [foot, head] = SHIP_SHROUDS[String(side)], self = this;
    const top = 12.15, exit = new THREE.Vector3(), q = new THREE.Vector3();
    const point = (h: number, out: THREE.Vector3) => {
      const y = MAIN + h, t = (y - foot[1]) / (head[1] - foot[1]);
      const inboard = 0.95 * Math.max(0, 1 - h / 1.8);      // from the deck over the rail onto the ratlines
      return self.toWorld(foot[0] + (head[0] - foot[0]) * t - side * inboard, y, foot[2] + (head[2] - foot[2]) * t, out);
    };
    return {
      type: 'ladder', gone: 0, fruit: 0,
      get baseY() { return self.toWorld(foot[0], MAIN, foot[2], q).y; },
      top,
      trunkAt: (h, out) => { point(h, out); return 0.06; },
      // the climber hangs on the inboard face: angle in the XZ plane of the direction from the ropes to the ship's middle
      get fixed() { const a = point(3, q), x = a.x, z = a.z, b = self.toWorld(0, MAIN + 3, foot[2], q); return Math.atan2(b.z - z, b.x - x); },
      get exit() { return self.toWorld(side * 0.92, NEST + 0.02, 0.62, exit); },
      speed: 2.3,
      rungs: { first: 1.155, step: 0.4146, last: 1.155 + 0.4146 * 26, wide: 0.22 },      // the ratlines (`shrouds` in tools/boats/ship.py)
    } as Climbable;
  }

  private makeSpots(): void {
    const p = (x: number, y: number, z: number, r: number, text: string, act: (p: Player) => void) => this.spots.push({ x, y, z, r, text, act });
    p(0, QUARTER, -13.45, 1.15, '掌舵 · 驾驶远航号', () => this.takeWheel());
    for (const side of [1, -1] as const) {
      p(side * 3.35, MAIN, 0.0, 1.0, '爬桅索 · 上瞭望台', (pl) => { this.ctx.audio.play('rustle', { volume: 0.4 }); pl.startClimb(side > 0 ? this.climbs.port : this.climbs.star); });
      p(side * 0.95, NEST, 0.55, 0.7, '爬下桅索', (pl) => pl.startClimb(side > 0 ? this.climbs.port : this.climbs.star));
    }
    const chair = (x: number, y: number, z: number, yaw: number, text: string, r = 0.75) => p(x, y, z, r, text, (pl) => { this.toWorld(x, y, z, V); pl.sitOn(V.x, V.z, V.y, this.yaw + yaw); });
    const lie = (x: number, y: number, z: number, yaw: number, text: string, r = 1.1) => p(x, y, z, r, text, (pl) => { this.toWorld(x, y, z, V); pl.startPose('lie', { x: V.x, z: V.z, y: V.y, yaw: this.yaw + yaw }); });
    p(0, MAIN, -14.0, 0.95, '看桌上的航海图', () => this.ctx.openMap());
    chair(0, MAIN + 0.5, -15.85, 0, '坐船长的椅子', 0.7);
    chair(-0.75, MAIN + 0.5, -13.85, Math.PI - 0.25, '坐下', 0.45); chair(0.75, MAIN + 0.5, -13.85, Math.PI + 0.25, '坐下', 0.45);
    for (const x of [-1.9, 0, 1.9]) chair(x, MAIN + 0.52, -17.9, 0, '坐在船尾窗边');
    lie(2.45, MAIN + 0.6, -11.3, 0, '躺到船长床上');
    for (const x of [-1.62, 0, 1.62]) chair(x, QUARTER + 0.5, -18.0, 0, '坐在船尾长椅上');
    for (const x of [-0.82, 0.82]) for (const z of [3.4, 4.8]) chair(x, LOWER + 0.455, z, x > 0 ? -Math.PI / 2 : Math.PI / 2, '坐到水手桌边', 0.7);
    for (const x of [-2.75, -1.1, 1.1, 2.75]) lie(x, LOWER + 0.8, 8.0, 0, '躺进吊床', 1.6);
  }

  // ------------------------------------------------------------------ what can be done here
  offer(player: Player): Offer | null {
    const l = this.toLocal(player.pos, V);
    if (!this.covers(l) || l.y < 0.3) return this.offerAshore(player);
    if (l.z > -9.4 && l.z < -7.4 && Math.abs(l.x) < 1.2 && Math.abs(l.y - QUARTER) < 0.8) return { text: this.bellText, at: (out) => { this.toWorld(0, QUARTER + 1.25, -7.6, out); }, knob: true, act: () => this.ringBell(), hint: this.mode === 'moored' ? '敲钟启航：船会自己绕岛一圈再回到码头，路上可以随便逛' : undefined };
    let best: Spot | null = null, d = 1e9;
    for (const s of this.spots) {
      if (Math.abs(l.y - s.y) > 1.0) continue;
      const q = Math.hypot(l.x - s.x, l.z - s.z) / s.r;
      if (q < 1 && q < d) { d = q; best = s; }
    }
    const gun = this.guns.offer(l);
    if (gun && !best) return gun.offer;
    if (gun && gun.d + 0.3 < d) return gun.offer;      // (guns stand close to the hammocks and the mess table)
    return best && { text: best.text, act: () => best.act(player) };
  }

  private get bellText(): string { return this.mode === 'moored' ? '敲船钟 · 启航环岛' : this.mode === 'adrift' ? '敲船钟 · 继续环岛' : '敲船钟'; }

  /** The board on the jetty: call her back when she is away. */
  private offerAshore(player: Player): Offer | null {
    const p = player.pos;
    if (this.mode === 'moored' || this.mode === 'docking' || Math.hypot(p.x - 40.2, p.z - 309.2) > 2.2) return null;
    return { text: '叫远航号回港', act: () => { this.ctx.synth.bell(p.x, p.y + 1.5, p.z, 0.8, 1); this.recall(); this.ctx.notify('远航号正在回港'); } };
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.helming) {
      if (this.mode === 'docking') hint('正在自动靠岸，坐稳了 · 按 E 放开船舵');
      else if (this.mode === 'leaving') hint('正在离开码头 · W 升帆 · 按 E 放开船舵');
      else if (this.mode === 'moored') hint('W 升帆离港 · 按 E 放开船舵');
      else hint(this.canDock ? 'W 升帆 · S 收帆 · A D 转舵 · 空格 自动靠岸 · 按 E 放开船舵' : 'W 升帆 · S 收帆 · A D 转舵 · 按 E 放开船舵');
      offer('放开船舵', () => this.leaveWheel());
      return;
    }
    this.guns.overlay(offer, hint);
    this.dice.overlay(offer, hint);
  }

  get canDock(): boolean { return (this.mode === 'manual' || this.mode === 'adrift') && Math.hypot(this.pos.x - BERTH.x, this.pos.z - BERTH.z) < 190; }

  private takeWheel(): void {
    const pl = this.ctx.player;
    pl.startPose('steer', { lock: true, yaw: this.yaw });
    if (pl.state !== 'pose') return;
    this.helming = true;
    if (this.mode === 'cruise' || this.mode === 'adrift') this.mode = 'manual';
    this.ctx.rig.yaw = this.yaw + Math.PI;
    this.ctx.rig.pitch = 0.3;
  }

  leaveWheel(): void {
    if (!this.helming) return;
    this.helming = false;
    const p = this.toWorld(0.75, QUARTER, -13.7);
    this.ctx.player.endPose(p.x, p.z, p.y);
    if (this.mode === 'manual') this.release();
  }

  /** Nobody at the wheel: with sail set she finds her own way round the island, without she lies where she is. */
  private release(): void {
    if (this.want > 0.05) { this.startCruise(); this.ctx.notify('大副接过了船舵：继续环岛，最后回码头'); }
    else { this.mode = 'adrift'; this.idle = 0; }
  }

  private startCruise(): void {
    this.mode = 'cruise'; this.want = Math.max(this.want, 0.85); this.lap = 0;
    this.lastAngle = Math.atan2(this.pos.x, this.pos.z);
  }

  ringBell(): void {
    const p = this.toWorld(0, QUARTER + 1.3, -7.6);
    this.bellVel += 5;
    this.ctx.synth.bell(p.x, p.y, p.z, 1.15, 1);
    this.ctx.synth.bell(p.x, p.y, p.z, 1.15, 0.7);
    if (this.mode === 'moored') { this.cast(true); this.ctx.notify('远航号启航！绕岛一圈后回到码头'); }
    else if (this.mode === 'adrift') { this.startCruise(); this.ctx.notify('升帆，继续环岛'); }
  }

  private cruiseAfter = false;
  /** Let go the lines: she is warped sideways off the jetty and gathers way. */
  private cast(cruise: boolean): void {
    if (this.mode !== 'moored') return;
    this.cruiseAfter = cruise;
    this.want = Math.max(this.want, 0.55);
    this.mode = 'leaving';
    this.path = this.curve(new THREE.Vector3(BERTH.x + 62, 0, BERTH.z + 58), 62 * DEG, 0.35, 0.9);
    this.ctx.audio.play('canvas', { volume: 0.7, rate: 0.75 });
  }

  /** Bring her home: from far away she is first put on the approach. */
  recall(): void {
    if (this.playerAboard || this.mode === 'moored' || this.mode === 'docking') return;
    const a = -19 * DEG, r = 432;
    this.pos.set(Math.sin(a) * r, 0, Math.cos(a) * r); this.yaw = 100 * DEG; this.speed = 7; this.want = this.sail = 0.8;
    this.place(0, 0, true);
    this.dock();
  }

  private dock(): void {
    this.mode = 'docking';
    this.path = this.curve(new THREE.Vector3(BERTH.x, 0, BERTH.z), BERTH.yaw, 0.9, 0.75);
    if (this.playerAboard) this.ctx.notify('准备靠岸');
  }

  /** A smooth track from where she is and heads to a place and heading there. */
  private curve(to: THREE.Vector3, yaw: number, pullA: number, pullB: number): NonNullable<Ship['path']> {
    const a = this.pos.clone().setY(0), d = a.distanceTo(to);
    const ta = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(d * pullA), tb = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(d * pullB);
    const path = { a, b: to.clone(), ta, tb, len: 0, t: 0, yaw0: this.yaw };
    const p = new THREE.Vector3(), q = a.clone();
    for (let i = 1; i <= 40; i++) { hermite(path, i / 40, p); path.len += p.distanceTo(q); q.copy(p); }
    return path;
  }

  // ------------------------------------------------------------------ every frame
  /** Before the player moves: she moves first, and takes everyone aboard along. */
  before(dt: number, time: number, input: Input | null): void {
    const pl = this.ctx.player;
    if (this.helming && (pl.state !== 'pose' || !pl.poseLock)) this.helming = false;
    this.carried = pl.state !== 'swim' && pl.state !== 'fly' && this.playerAboard;
    this.old.copy(this.matrix);
    const oldYaw = this.yaw;
    this.drive(dt, time, this.helming ? input : null);
    this.place(dt, time);
    if (this.carried && pl.state !== 'tree') {
      // where that bit of deck has gone
      this.delta.copy(this.old).invert().premultiply(this.matrix);
      V.copy(pl.pos).applyMatrix4(this.delta).sub(pl.pos);
      pl.pos.add(V); pl.yaw += wrap(this.yaw - oldYaw);
      this.ctx.rig.carry(V.x, V.y, V.z, wrap(this.yaw - oldYaw));
    } else if (pl.state === 'tree' && (pl.tree === this.climbs.port || pl.tree === this.climbs.star)) {
      V.copy(pl.pos).applyMatrix4(this.inverseOld()).applyMatrix4(this.matrix).sub(pl.pos);
      this.ctx.rig.carry(V.x, V.y, V.z, wrap(this.yaw - oldYaw));
    }
  }
  private inverseOld(): THREE.Matrix4 { return this.delta.copy(this.old).invert(); }

  private drive(dt: number, time: number, input: Input | null): void {
    windDir(W);
    const rel = wrap(Math.atan2(W.x, W.z) - this.yaw), draw = 0.62 + 0.38 * Math.cos(Math.max(0, Math.abs(rel) - 0.6) * 0.8);
    let steer = 0;
    if (input) {
      const up = input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY;
      steer = -clamp(input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, -1, 1);
      if (Math.abs(up) > 0.25) this.want = clamp(this.want + up * dt * 0.45, 0, 1);
      if (this.mode === 'moored' && this.want > 0.12) this.cast(false);
      if (input.hit('Space') && this.canDock) this.dock();
    }
    this.sail += clamp(this.want - this.sail, -dt * 0.16, dt * 0.14);

    if (this.mode === 'leaving' && this.path && this.path.t > 0.42 && Math.abs(steer) > 0.3) { this.path = null; this.mode = 'manual'; this.want = Math.max(this.want, 0.8); }      // clear of the jetty: she is yours
    if (this.path) { this.follow(dt); steer = clamp(this.turn * 6, -1, 1); }
    else if (this.mode === 'cruise') steer = this.pilot();
    if (this.mode === 'moored') { this.want = this.helming ? this.want : 0; this.speed = ease(this.speed, 0, 1, dt); }
    else if (!this.path) {
      const top = this.sail * TOP * draw;
      this.speed = ease(this.speed, top, top > this.speed ? 0.16 : 0.1, dt);
      const bite = Math.min(1, this.speed / 3.5 + (input ? 0.18 : 0));
      this.turn = ease(this.turn, steer * TURN * (this.mode === 'cruise' ? 1.15 : 1.5) * bite, 0.8, dt);
      this.yaw += this.turn * dt;
      this.go(dt);
    }
    this.wheel = ease(this.wheel, steer * 2.6, 2.4, dt);
    // left alone without sail and out of sight, she comes home by herself
    if (this.mode === 'adrift' && !this.playerAboard && Math.hypot(this.ctx.player.pos.x - this.pos.x, this.ctx.player.pos.z - this.pos.z) > 160) { if ((this.idle += dt) > 40) { this.idle = 0; this.moor(); } }
    else this.idle = 0;

    // yards, boom and cloth answer the wind
    this.sails.set.value = this.sail;
    const brace = clamp(rel * 0.42, -0.62, 0.62);
    this.sails.brace.value = ease(this.sails.brace.value, this.sail > 0.03 || this.mode !== 'moored' ? brace : 0, 0.7, dt);
    this.sails.fill.value = ease(this.sails.fill.value, clamp(0.55 + 0.55 * Math.cos(rel - brace), 0.4, 1.05), 1.2, dt);
    this.sails.side.value = ease(this.sails.side.value, clamp(Math.sin(rel) * 1.6, -1, 1), 0.9, dt);
    this.sails.boom.value = ease(this.sails.boom.value, this.mode === 'moored' ? 0 : -clamp(Math.sin(rel) * 0.75, -0.75, 0.75), 0.8, dt);
    this.sails.luff.value = ease(this.sails.luff.value, Math.max(0, -Math.cos(rel) - 0.5) * 0.5, 1, dt);
  }

  /** Along the prepared track: off the jetty, or alongside it. */
  private follow(dt: number): void {
    const p = this.path!, out = this.mode === 'leaving';
    const left = (1 - p.t) * p.len, top = out ? 1.2 + p.t * 7 : clamp(0.7 + left * 0.1, 0.7, 8.5);
    this.speed = ease(this.speed, top, out ? 0.5 : 1.1, dt);
    p.t = Math.min(1, p.t + (this.speed * dt) / p.len);
    const at = hermite(p, p.t, new THREE.Vector3());
    this.pos.x = at.x; this.pos.z = at.z;
    const ahead = hermite(p, Math.min(1, p.t + 0.02), new THREE.Vector3()).sub(hermite(p, Math.max(0, p.t - 0.02), new THREE.Vector3()));
    // leaving, she is first pushed off sideways by her crew: the bow follows the track only once she is clear
    let want = Math.atan2(ahead.x, ahead.z);
    if (out) want = this.yaw + wrap(want - this.yaw) * clamp((p.t - 0.12) * 2.2, 0, 1);
    if (!out && p.t > 0.86) want = BERTH.yaw;
    const before = this.yaw;
    this.yaw += clamp(wrap(want - this.yaw) * 1.2, -0.16, 0.16) * dt;
    this.turn = wrap(this.yaw - before) / Math.max(dt, 1e-4);
    if (!out) this.want = Math.min(this.want, clamp((left - 30) / 120, 0, 1));
    if (p.t < 1) return;
    this.path = null;
    if (out) {
      if (this.cruiseAfter || !this.helming) this.startCruise(); else this.mode = 'manual';
      this.want = Math.max(this.want, 0.8);
    } else {
      this.moor();
      if (this.playerAboard) this.ctx.notify('远航号靠岸了，舷梯已经放好');
      this.ctx.synth.bell(this.pos.x, 7, this.pos.z, 1.15, 0.6);
    }
  }

  private moor(): void {
    this.mode = 'moored'; this.path = null; this.want = 0; this.speed = 0; this.turn = 0;
    this.pos.set(BERTH.x, this.pos.y, BERTH.z); this.yaw = BERTH.yaw;
  }

  /** The mate at the wheel: keeps to deep water round the island, clockwise on the map's back, and home after a lap. */
  private pilot(): number {
    const a = Math.atan2(this.pos.x, this.pos.z), r = Math.hypot(this.pos.x, this.pos.z);
    this.lap += wrap(a - this.lastAngle); this.lastAngle = a;
    const deg = ((a / DEG) + 360) % 360;
    if (deg > 337 && deg < 349 && Math.abs(r - ring(a)) < 60) { this.dock(); return 0; }
    const ahead = a + 62 / Math.max(300, r), R = ring(ahead);
    const tx = Math.sin(ahead) * R, tz = Math.cos(ahead) * R;
    return clamp(wrap(Math.atan2(tx - this.pos.x, tz - this.pos.z) - this.yaw) * 2.2, -1, 1);
  }

  private go(dt: number): void {
    const nx = this.pos.x + Math.sin(this.yaw) * this.speed * dt, nz = this.pos.z + Math.cos(this.yaw) * this.speed * dt;
    if (this.mode !== 'cruise') {
      const now = this.touching(this.pos.x, this.pos.z), then = this.touching(nx, nz);
      if (then > 0 && then >= now) {
        // she takes the ground: stops, and is eased back to where it is deeper
        this.speed = ease(this.speed, 0, 3, dt);
        const g = 6, d = (x: number, z: number) => this.ctx.world.terrainAt(x, z);
        let gx = d(nx - g, nz) - d(nx + g, nz), gz = d(nx, nz - g) - d(nx, nz + g);
        const l = Math.hypot(gx, gz) || 1; gx /= l; gz /= l;
        this.pos.x += gx * dt * 0.9; this.pos.z += gz * dt * 0.9;
        if (this.playerAboard && performance.now() - this.groundSaid > 9000) { this.groundSaid = performance.now(); this.ctx.notify('水太浅，船底擦到了！往深水里转'); this.ctx.synth.creak(nx, 2, nz, 0.4, 2.5); }
        return;
      }
    }
    this.pos.x = nx; this.pos.z = nz;
    const r = Math.hypot(nx, nz);
    if (r > 748) { this.pos.x *= 748 / r; this.pos.z *= 748 / r; }
  }

  /** How far the hull at a place would be in the ground or on the jetty (metres; 0 = afloat). */
  private touching(x: number, z: number): number {
    const w = this.ctx.world, s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    let worst = 0;
    for (const [lx, lz] of KEEL) {
      const px = x + lx * c + lz * s, pz = z - lx * s + lz * c;
      worst = Math.max(worst, w.surfaceAt(px, pz) + 3.0);
      if (px > 29 && px < 46 && pz < 314.2 && pz > 225) worst = Math.max(worst, 314.2 - pz);
    }
    return worst;
  }

  /** Settle her on the swell and move everything that hangs on her. */
  private place(dt: number, time: number, now = false): void {
    const w = this.ctx.world, s = Math.sin(this.yaw), c = Math.cos(this.yaw), calm = this.mode === 'moored' ? 0.4 : 0.72;
    const at = (lx: number, lz: number) => { const h = w.waterAt(this.pos.x + lx * c + lz * s, this.pos.z - lx * s + lz * c, time); return h < -1e8 ? 0 : h; };
    const mid = at(0, 0), bow = at(0, 13), stern = at(0, -13), port = at(3.6, 0), star = at(-3.6, 0), k = now ? 1 : 1 - Math.exp(-dt * 1.6);
    this.pos.y += ((mid + bow + stern) / 3 * calm - this.pos.y) * k;
    this.pitch += (clamp((stern - bow) / 26, -0.08, 0.08) * calm - this.speed * 0.0008 - this.pitch) * k;
    const lean = this.sail * Math.sin(this.sails.side.value) * 0.05 * Math.min(1, this.speed / 5) - this.turn * 0.35;
    this.roll += (clamp((port - star) / 7.2, -0.12, 0.12) * calm * 0.5 - lean - this.roll) * k;
    this.root.position.copy(this.pos);
    this.root.quaternion.setFromEuler(E.set(this.pitch, this.yaw, this.roll, 'YXZ'));
    this.root.updateMatrix();
    this.matrix.copy(this.root.matrix); this.inverse.copy(this.matrix).invert();
  }

  /** After the player has moved: hold the helmsman at the wheel, swing the bell, foam at the bow. */
  after(dt: number, time: number, input: Input | null, cam: THREE.Vector3): void {
    const { player: pl, synth, puffs, world } = this.ctx;
    if (this.helming) {
      this.toWorld(0, QUARTER + 0.05, WHEEL_Z - 0.42 - 0.42, V);
      pl.poseSwap(this.wheel > 0.9 ? 'steerL' : this.wheel < -0.9 ? 'steerR' : 'steer');
      seat(pl, V.x, V.y, V.z, this.yaw, this.pitch, this.roll);
      this.ctx.rig.boom = 4.2;         // the whole ship in the picture
    }
    // the sea has no way in: a diver who comes up under her is moved clear of the hull, a swimmer is pushed off her side
    if (pl.state === 'swim') {
      const l = this.toLocal(pl.pos, V);
      if (l.y > -5.2 && this.covers(V.setY(Math.max(-2.9, l.y))) && l.y < 1.5) {
        const side = l.x >= 0 ? 1 : -1;
        if (l.y < -3.4) { pl.pos.y -= dt * 3.5; pl.dive += dt * 3.5; }
        const e = this.matrix.elements;
        pl.pos.x += e[0] * side * dt * 5; pl.pos.z += e[2] * side * dt * 5;
      }
    }
    // stepping off into the air she leaves behind the way she had on
    if (this.carried && pl.state === 'air' && !this.playerAboard) { pl.vel.x += Math.sin(this.yaw) * this.speed * 0.8; pl.vel.z += Math.cos(this.yaw) * this.speed * 0.8; }
    this.guns.update(dt, time, input);

    const moored = this.mode === 'moored';
    this.gangUp = clamp(this.gangUp + (moored ? -dt : dt) * 0.7, 0, 1);
    { const g = this.gangUp * this.gangUp * (3 - 2 * this.gangUp), rise = Math.atan2(1.95 + this.pos.y * 0.9, GANG.len);
      this.gangway.position.set(GANG.x, GANG.y + 0.02 + g * 0.05, GANG.z + g * 2.4);      // (laid down clear of the barrels)
      this.gangway.rotation.set(Math.atan2(1.95, GANG.len) - rise * (1 - g) - Math.sin(g * Math.PI) * 0.35, -g * Math.PI / 2, 0); }
    this.gangDeck.half = this.gangUp < 0.05 ? 0.55 : -1;

    this.wheelMesh.rotation.z = -this.wheel;
    this.rudder.rotation.y = clamp(this.wheel * 0.18, -0.5, 0.5);
    const brace = this.sails.brace.value;
    if (brace !== this.braced) {
      this.braced = brace;
      const turn = Q.setFromEuler(E.set(0, brace, 0));
      this.yardAt.forEach(([z, y, long, thick], i) => this.yards.set(i, YM.compose(V.set(Math.sin(brace) * 0.55, y, z + Math.cos(brace) * 0.55), turn, S.set(long, thick, thick))));
    }
    this.boom.rotation.y = this.sails.boom.value;
    this.bellVel += (-this.bellSwing * 60 - this.bellVel * 1.6) * dt + this.roll * dt * 4; this.bellSwing = clamp(this.bellSwing + this.bellVel * dt, -0.9, 0.9);
    this.bell.rotation.x = this.bellSwing;
    windDir(W);
    this.flag.rotation.y = Math.atan2(W.x, W.z) - this.yaw - Math.PI / 2;

    // lanterns: a low warm light by day, full at night
    const hour = this.ctx.hour(), night = 1 - THREE.MathUtils.smoothstep(hour, 5.6, 7.2) * (1 - THREE.MathUtils.smoothstep(hour, 17.3, 19));
    lampLight.value = 0.5 + 0.55 * night;

    const d = Math.hypot(cam.x - this.pos.x, cam.z - this.pos.z), aboard = this.playerAboard;
    this.inside.visible = d < 150;
    this.mess.visible = d < 45;
    this.dice.update(dt, cam);
    this.root.visible = d < 1700;
    // bow wave, wake, the noises of a wooden ship under way
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), power = clamp((this.speed - 0.8) / 7, 0, 1);
    this.wake.update(time, this.pos.x - fx * 17, this.pos.z - fz * 17, fz * 1.7, -fx * 1.7, power * 0.85, (x, z) => { const h = world.waterAt(x, z, time); return h < -1e8 ? 0 : h; });
    this.sprayIn -= dt * (0.4 + this.speed);
    if (this.sprayIn < 0 && power > 0.1 && d < 320) {
      this.sprayIn = 0.2;
      for (const side of [1, -1]) {
        const z = 12.5 + this.rnd() * 3.4, h = 1.0 + (16.6 - z) * 0.42;
        this.toWorld(side * h, 0, z, V); const y = world.waterAt(V.x, V.z, time);
        const out = 1.4 + this.rnd() * 1.6 + power * 1.4;
        puffs.emit(V.x, (y < -1e8 ? 0 : y) + 0.1, V.z, fz * side * out + fx * this.speed * 0.5, 0.9 + power * 2.4 * this.rnd(), -fx * side * out + fz * this.speed * 0.5, 0.18 + this.rnd() * 0.3, 0.7 + this.rnd() * 0.6, 0.6 + this.rnd() * 0.6, 0.93, 0.97, 1, 0.5 * power, 1.3, 4.4);
      }
    }
    if (d < 60 && (this.creakIn -= dt * (0.4 + power)) < 0) {
      this.creakIn = 2.5 + this.rnd() * 4;
      const z = -14 + this.rnd() * 24; this.toWorld(this.rnd() * 4 - 2, 3 + this.rnd() * 4, z, V);
      synth.creak(V.x, V.y, V.z, 0.35 + this.rnd() * 0.35, aboard ? 0.7 : 0.4);
      if (power > 0.15) { this.toWorld((this.rnd() < 0.5 ? 1 : -1) * 4, 0, 10, V); synth.swash(V.x, V.y, V.z, 1.2 + power); }
    }
  }

  /** Lantern light on someone standing at `at`: only what hangs in the same room counts. */
  lampAt(at: THREE.Vector3, out: THREE.Color): number {
    if (Math.abs(at.x - this.pos.x) > 25 || Math.abs(at.z - this.pos.z) > 25) return 0;
    const l = this.toLocal(at, this.co);
    if (!this.covers(l)) return 0;
    let sum = 0;
    for (const [x, y, z, power] of SHIP_LAMPS) {
      if (y < l.y || y > l.y + 2.6 || (z < CABIN_WALL) !== (l.z < CABIN_WALL)) continue;
      sum += power / (0.55 + 0.42 * ((x - l.x) ** 2 + (y - l.y - 1.1) ** 2 + (z - l.z) ** 2));
    }
    out.setRGB(1, 0.72, 0.42);
    return sum * lampLight.value * 0.4;
  }

  /** Free length of the camera boom inside her walls and decks. */
  clip(origin: THREE.Vector3, dir: THREE.Vector3, max: number): number {
    const o = this.toLocal(origin, this.co);
    if (o.z < -19 || o.z > 12 || !this.covers(o)) return max;
    const d = this.cd.copy(dir).transformDirection(this.inverse);
    let best = max;
    const z0 = Math.min(o.z, o.z + d.z * max), z1 = Math.max(o.z, o.z + d.z * max);
    for (let k = Math.max(0, Math.floor(z0) + 21); k <= Math.floor(z1) + 23 && k < this.bins.length; k++) for (const b of this.bins[k] ?? NONE) {
      if (!b.cam) continue;
      let t0 = 0, t1 = best;
      const s = (p: number, q: number, lo: number, hi: number) => {
        if (Math.abs(q) < 1e-6) { if (p < lo || p > hi) t1 = -1; return; }
        const a = (lo - p) / q, c = (hi - p) / q;
        t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c));
      };
      s(o.x, d.x, b.minX, b.maxX); if (t1 < t0) continue;
      s(o.y, d.y, b.y0, b.y1); if (t1 < t0) continue;
      s(o.z, d.z, b.minZ, b.maxZ); if (t1 < t0) continue;
      if (t0 > 0.02) best = Math.min(best, t0);
    }
    return best;
  }
  private co = new THREE.Vector3(); private cd = new THREE.Vector3();

  /** Which way the wind blows as seen from the wheel (0 = from astern, + = towards port), for the dial. */
  get windRel(): number { windDir(W); return wrap(Math.atan2(W.x, W.z) - this.yaw); }
  get status(): string {
    return this.mode === 'moored' ? '停泊中' : this.mode === 'docking' ? '靠岸中' : this.mode === 'leaving' ? '离港中' : this.sail < 0.06 ? '已收帆' : this.sail < 0.4 ? '小帆' : this.sail < 0.8 ? '半帆' : '满帆';
  }
}

const Q = new THREE.Quaternion(), S = new THREE.Vector3(), YM = new THREE.Matrix4();
const NONE: Block[] = [];
/** points of the keel that feel for the ground */
const KEEL: [number, number][] = [[0, 15.5], [2.6, 9], [-2.6, 9], [0, 0], [3.4, 0], [-3.4, 0], [2.6, -9], [-2.6, -9], [0, -15]];

function ring(a: number): number {
  const f = ((((a / DEG) % 360) + 360) % 360) / 5, i = Math.floor(f), n = RING.length;
  // the widest of the neighbours, so she stands off every headland early
  const at = (k: number) => { let m = 0; for (let q = -2; q <= 2; q++) m = Math.max(m, RING[(k + q + n * 2) % n] - Math.abs(q) * 8); return Math.min(744, m + 45); };
  return at(i) + (at((i + 1) % n) - at(i)) * (f - i);
}

function hermite(p: { a: THREE.Vector3; b: THREE.Vector3; ta: THREE.Vector3; tb: THREE.Vector3 }, t: number, out: THREE.Vector3): THREE.Vector3 {
  const t2 = t * t, t3 = t2 * t;
  return out.set(0, 0, 0).addScaledVector(p.a, 2 * t3 - 3 * t2 + 1).addScaledVector(p.ta, t3 - 2 * t2 + t).addScaledVector(p.b, 3 * t2 - 2 * t3).addScaledVector(p.tb, t3 - t2);
}
