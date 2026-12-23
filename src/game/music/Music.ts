import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Anim } from '../../player/character/Animator';
import { addHeld, Held } from '../held';
import type { Offer } from '../Interact';
import { smooth, type PlayCtx, type Toy } from '../play/kit';
import { Walkup } from '../play/walkup';
import { Bowed, bowing, places, type BowPlan, type Line } from './bowed';
import { arrange, GUITAR, hold, muted, PIPA, rolled, romance, UKULELE, type Neck, type Score } from './frets';
import { Fretted, type Touch } from './fretted';
import { way } from './grip';
import { Mallets, twoHanded, type Bar, type Part, type Stick } from './mallets';
import { Board } from './panel';
import { Sampler, type Temper } from './sampler';
import { Strings, type NeckPlan } from './strings';
import { tunes } from './tunes';
import { blown, Wind, type Air, type PipePlan } from './wind';

export type Kind = 'guitar' | 'ukulele' | 'marimba' | 'pan' | 'dizi' | 'harmonica' | 'erhu' | 'pipa' | 'bells';
/** An instrument that stands somewhere: `yaw` is the way its player looks; `front` the way a rack shows what it holds (left out: the same). With `seat` one sits down there to play. */
export interface MusicSpot { kind: Kind; x: number; z: number; /** height of the floor, where that is not the ground */ y?: number; yaw: number; front?: number; seat?: { x: number; y: number; z: number; yaw: number; /** Set: a drum stool stands there for it. */ stool?: boolean } }

/** Where an instrument is held, from the middle of the hips: to the left, up, forward; the way its neck points, and its front. */
interface Hold { at: [number, number, number]; neck: [number, number, number]; face: [number, number, number]; bow: number }
type Stance = 'chair' | 'floor' | 'stand';
interface Def {
  name: string; verb: string; sound: Temper; tunes: [string, number][]; rows: number[];
  /** what one takes into the arms: its stand, how it is held in each stance, whether one stays standing with it, how far up it one's own eyes rest (null: they are free), and how it is moved for them: left, up, forward, turned up to them, neck leant away (and down to the left) */
  held?: { stand: string; hold: Record<Stance, Hold>; upright: boolean; eyes: number | null; own: number[] };
  neck?: Touch & { strings: Neck; wound: number[]; chords: string[] };
  bow?: { wound: number[] };
  pipe?: boolean;
  bars?: Stick & { mallet: string; roll: number; /** where its mallets wait: place, and turns about x, y, z */ lie: number[][] };
}
const FLAT = Math.PI / 2;
const all = (at: Hold['at'], neck: Hold['neck'], face: Hold['face'], bow: number): Record<Stance, Hold> => ({ chair: { at, neck, face, bow }, floor: { at, neck, face, bow }, stand: { at, neck, face, bow } });

const DEFS: Record<Kind, Def> = {
  guitar: {
    name: '吉他', verb: '弹', sound: { gain: 0.95, dull: 700, damp: 0.09, room: 0.13 }, rows: [72, 60, 48],
    tunes: [['romance', 0], ['sleeves', -12], ['farewell', -5], ['fair', -5], ['river', -7], ['jasmine', -5], ['auld', -5]],
    neck: { strings: GUITAR, swing: [0.0024, 0.0013], pluckY: -0.052, strumY: -0.02, by: 'pppima', wound: [0, 1, 2], chords: ['C', 'G', 'Am', 'F', 'Dm', 'Em', 'G7', 'D'] },
    held: {
      stand: 'guitar_stand', upright: false, eyes: 0.24, own: [0.02, 0.025, 0.075, 1, 0],
      hold: {
        chair: { at: [-0.10, 0.225, 0.262], neck: [0.90, 0.40, 0.16], face: [-0.10, 0.10, 1], bow: 0.10 },
        floor: { at: [-0.10, 0.215, 0.262], neck: [0.90, 0.40, 0.16], face: [-0.10, 0.10, 1], bow: 0.10 },
        stand: { at: [-0.08, 0.20, 0.262], neck: [0.88, 0.44, 0.16], face: [-0.10, 0.06, 1], bow: 0.03 },
      },
    },
  },
  ukulele: {
    name: '尤克里里', verb: '弹', sound: { gain: 0.85, dull: 1100, damp: 0.08, room: 0.1 }, rows: [72, 60],
    tunes: [['susanna', 0], ['river', 0], ['saints', 0], ['twinkle', 0], ['jingle', 0], ['auld', 0], ['joy', 0]],
    neck: { strings: UKULELE, swing: [0.0013, 0.0011], pluckY: -0.012, strumY: 0.018, by: 'ppim', wound: [], chords: ['C', 'G', 'Am', 'F', 'Dm', 'Em', 'G7', 'D7'] },
    held: {
      stand: 'uke_stand', upright: true, eyes: 0.12, own: [0.02, 0.025, 0.075, 1, 0],
      hold: {
        chair: { at: [-0.04, 0.27, 0.225], neck: [0.90, 0.38, 0.20], face: [-0.16, 0.10, 1], bow: 0.05 },
        floor: { at: [-0.04, 0.27, 0.225], neck: [0.90, 0.38, 0.20], face: [-0.16, 0.10, 1], bow: 0.05 },
        stand: { at: [-0.05, 0.25, 0.225], neck: [0.90, 0.38, 0.20], face: [-0.16, 0.08, 1], bow: 0.0 },
      },
    },
  },
  marimba: {
    name: '木琴', verb: '敲', sound: { gain: 1.0, dull: 1200, damp: 0.12, room: 0.14 }, rows: [72, 60, 48],
    tunes: [['susanna', 0], ['jasmine', 5], ['joy', 0], ['jingle', 0], ['sleeves', 0], ['saints', 5], ['twinkle', 0]],
    bars: { mallet: 'mallet_yarn', long: 0.300, round: 0.017, steep: 0.42, roll: 0.95, back: 0.76, lie: [[-0.05, 0.900, 0.16, FLAT, 1.35, 0], [0.09, 0.900, 0.17, FLAT, 1.50, 0]] },
  },
  pan: {
    name: '钢鼓', verb: '敲', sound: { gain: 0.72, dull: 2400, damp: 0.16, room: 0.16 }, rows: [84, 72, 60],
    tunes: [['saints', 0], ['susanna', 5], ['river', 5], ['joy', 5], ['farewell', 2], ['jingle', 5], ['twinkle', 0]],
    bars: { mallet: 'mallet_pan', long: 0.116, round: 0.0095, steep: 0.62, roll: 0.8, back: 0.61, lie: [[-0.03, 0.780, 0.05, FLAT, 1.2, 0], [0.04, 0.780, 0.07, FLAT, 1.9, 0]] },
  },
  dizi: {
    name: '竹笛', verb: '吹', sound: { gain: 0.62, dull: 5200, damp: 0.05, room: 0.24 }, rows: [86, 74, 62],
    tunes: [['cowherd', 14], ['bamboo', 14], ['jasmine', 14], ['drum', 14], ['sleeves', 5], ['farewell', 14]],
    held: { stand: 'flute_stand', upright: true, eyes: 0.12, own: [0.03, -0.075, 0.17, 0, 0], hold: all([0, 0, 0], [-0.965, -0.14, 0.22], [0, 0.88, 0.48], 0.02) }, pipe: true,
  },
  harmonica: {
    name: '口琴', verb: '吹', sound: { gain: 0.6, dull: 3800, damp: 0.05, room: 0.14 }, rows: [84, 72, 60],
    tunes: [['river', 5], ['farewell', 12], ['susanna', 12], ['auld', 7], ['saints', 12], ['twinkle', 12]],
    held: { stand: 'harp_case', upright: true, eyes: null, own: [0, -0.11, 0.17, 0, 0], hold: all([0, 0, 0], [0, 1, 0.12], [0, 0, -1], 0.03) }, pipe: true,
  },
  erhu: {
    name: '二胡', verb: '拉', sound: { gain: 0.72, dull: 2600, damp: 0.05, room: 0.24 }, rows: [79, 67, 55],
    tunes: [['bamboo', 7], ['jasmine', 7], ['seasons', 14], ['farewell', 7], ['auld', 2], ['sleeves', 0]],
    held: { stand: 'erhu_stand', upright: false, eyes: 0.17, own: [0.02, 0, 0.13, 0, 0.12], hold: { chair: { at: [0.035, 0.170, 0.245], neck: [0.15, 1, 0.09], face: [-1, 0.06, 0.10], bow: 0.0 }, floor: { at: [0.035, 0.125, 0.225], neck: [0.15, 1, 0.09], face: [-1, 0.06, 0.10], bow: 0.0 }, stand: { at: [0.035, 0.170, 0.245], neck: [0.15, 1, 0.09], face: [-1, 0.06, 0.10], bow: 0.0 } } },
    bow: { wound: [] },
  },
  pipa: {
    name: '琵琶', verb: '弹', sound: { gain: 0.95, dull: 1500, damp: 0.07, room: 0.18 }, rows: [74, 62, 50],
    tunes: [['jasmine', 2], ['bamboo', 2], ['drum', 2], ['cowherd', 2], ['seasons', 5], ['sleeves', -2]],
    neck: {
      strings: PIPA, swing: [0.0020, 0.0012], pluckY: 0.030, strumY: 0.045, by: 'ppii', wound: [0, 1, 2], chords: [], outward: true,
      ways: { left: way(-0.72, 0.42, 0.52, 0.42, 0.86, 0, 1), barre: way(-0.72, 0.42, 0.52, 0.42, 0.86, 0, 1), right: way(0.86, -0.30, -0.36, 0.34, 0.9, 0.1, -1), bend: { L: [0.9, -0.75, -0.05], R: [-1, -0.25, -0.1] } },
    },
    held: { stand: 'pipa_stand', upright: false, eyes: 0.13, own: [-0.04, 0.0, 0.12, 1.5, 0.1, 0.45], hold: { chair: { at: [0.02, 0.265, 0.205], neck: [0.46, 0.88, 0.16], face: [-0.16, 0.0, 1], bow: 0.04 }, floor: { at: [0.02, 0.255, 0.215], neck: [0.46, 0.88, 0.16], face: [-0.16, 0.0, 1], bow: 0.04 }, stand: { at: [0.02, 0.265, 0.205], neck: [0.46, 0.88, 0.16], face: [-0.16, 0.0, 1], bow: 0.04 } } },
  },
  bells: {
    name: '编钟', verb: '敲', sound: { gain: 0.9, dull: 3000, damp: 0.5, room: 0.5 }, rows: [72, 60, 48],
    tunes: [['jasmine', 5], ['joy', 0], ['farewell', 5], ['cowherd', 5], ['auld', 3], ['seasons', 12]],
    bars: { mallet: 'mallet_bell', long: 0.330, round: 0.046, steep: 0, roll: 0, back: 0.70, hammer: true, lie: [[-0.30, 1.045, 0.004, 0, 0, -FLAT], [0.12, 1.045, -0.004, 0, 0, -FLAT]] },
  },
};
/** Half the width, half the depth and the height of what stands there. */
const SOLID: Record<Kind, [number, number, number]> = { guitar: [0.17, 0.17, 0.9], ukulele: [0.13, 0.13, 0.7], marimba: [0.98, 0.36, 0.9], pan: [0.3, 0.3, 0.9], dizi: [0.13, 0.13, 0.95], harmonica: [0.15, 0.14, 0.45], erhu: [0.14, 0.14, 0.7], pipa: [0.18, 0.2, 0.9], bells: [1.2, 0.2, 1.7] };
const PORTABLE: Kind[] = ['guitar', 'ukulele', 'harmonica', 'dizi', 'erhu', 'pipa'];
/** Their models come in two packs: those of the beach, one of which stands beside the starting point, and those further inland. */
const PACK: Record<Kind, 'music' | 'court'> = { guitar: 'music', ukulele: 'music', marimba: 'music', pan: 'music', dizi: 'court', harmonica: 'court', erhu: 'court', pipa: 'court', bells: 'court' };
type Pack = 'music' | 'court';
type Hands = Fretted | Mallets | Bowed | Wind;
type Piece = Score | Part | Line | Air;
/** Poses one can go on holding with an instrument in the arms, and what becomes of them. */
const SEATED: Record<string, { stance: 'chair' | 'floor'; as: Anim }> = {
  chair: { stance: 'chair', as: 'chair' }, chairTable: { stance: 'chair', as: 'chair' }, sit: { stance: 'floor', as: 'e_meditate' }, e_hug: { stance: 'floor', as: 'e_meditate' }, e_meditate: { stance: 'floor', as: 'e_meditate' },
};

interface Stand { spot: MusicSpot; y: number; group: THREE.Group; /** what is taken away from it */ thing: THREE.Object3D[]; mallets: THREE.Object3D[]; mat: THREE.Matrix4 }
interface InHand { kind: Kind; def: Def; stand: Stand | null; stance: Stance; pose: Anim; hands: Hands; obj: THREE.Group; props: Record<'L' | 'R', Held> | null; w: number }
/** How something rests on its stand, out of the models. */
interface Seat { at: number[]; rot: number[] }
const seatOf = (rack: Held, name: string): Seat => { const s = JSON.parse(rack.children[0].userData[name] as string) as Seat & { y: number; z: number; lean: number }; return s.at ? s : { at: [0, s.y, s.z], rot: [-s.lean, 0, 0] }; };
const lay = (o: THREE.Object3D, s: Seat) => { o.position.fromArray(s.at); o.rotation.set(s.rot[0], s.rot[1], s.rot[2]); };

const V = new THREE.Vector3(), HEAD = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);

/**
 * Instruments to pick up and play: on their stands E takes them, E again plays a piece (and the next one), R plays by oneself. Guitar and
 * ukulele come along afterwards: I brings them out anywhere, sitting or standing. What is heard is what the hands are seen to do.
 */
export class Music implements Toy {
  private stands: Stand[] = [];
  private samplers = new Map<Kind, Sampler>();
  private players = new Map<Kind, Hands>();
  private things = new Map<Kind, THREE.Group>();
  private hand: InHand | null = null;
  private walk: Walkup;
  private board = new Board();
  private loading: Partial<Record<Pack, Promise<void> | null>> = {};
  private ready = new Set<Pack>();
  private songNo: Partial<Record<Kind, number>> = {};
  private own = false;
  private clock = 0;
  private looked = false;
  /** what one's own eyes rest on while playing */
  private stare = new THREE.Vector3();
  /** how far the camera has come in, as at the piano */
  close = 0;
  /** Whether somebody else sits there; set by the game. */
  taken: (x: number, z: number) => boolean = () => false;
  /** Compiles what was loaded before it is seen; set by the game. */
  warmer: (o: THREE.Object3D) => Promise<void> = () => Promise.resolve();

  constructor(private ctx: PlayCtx, private spots: MusicSpot[]) {
    for (const s of spots) {          // nobody walks through them
      const y = s.y ?? ctx.world.terrainAt(s.x, s.z), [w, d, h] = SOLID[s.kind], turned = Math.abs(Math.sin(s.yaw)) > 0.7, a = turned ? d : w, b = turned ? w : d;
      ctx.world.addBlock({ minX: s.x - a, maxX: s.x + a, minZ: s.z - b, maxZ: s.z + b, y0: y - 0.1, y1: y + h });
      if (s.seat?.stool) ctx.world.addBlock({ minX: s.seat.x - 0.15, maxX: s.seat.x + 0.15, minZ: s.seat.z - 0.15, maxZ: s.seat.z + 0.15, y0: y - 0.1, y1: y + 0.42 });
    }
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
  }

  // ---------------------------------------------------------------- what stands about
  /** The models come once somebody is near an instrument, or brings one out. */
  load(pack: Pack = 'music'): Promise<void> {
    return (this.loading[pack] ??= (async () => {
      await addHeld(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), `${import.meta.env.BASE_URL}models/${pack}.glb`);
      const all = new THREE.Group(), mine = PORTABLE.filter((k) => PACK[k] === pack), stands = this.spots.filter((s) => PACK[s.kind] === pack).map((s) => this.stand(s));
      for (const s of stands) all.add(s.group, ...s.mallets);
      for (const kind of mine) { const t = this.thing(kind); t.visible = true; all.add(t); }
      await this.warmer(all);
      for (const s of stands) this.ctx.group.add(s.group, ...s.mallets);
      for (const kind of mine) this.thing(kind).removeFromParent();
      this.stands.push(...stands); this.ready.add(pack);
    })().catch((e) => { console.warn('instruments', e); this.loading[pack] = null; }));
  }

  private stand(spot: MusicSpot): Stand {
    const def = DEFS[spot.kind], y = spot.y ?? this.ctx.world.terrainAt(spot.x, spot.z), group = new THREE.Group(), thing: THREE.Object3D[] = [], mallets: THREE.Object3D[] = [];
    group.position.set(spot.x, y, spot.z); group.rotation.y = def.held ? spot.front ?? spot.yaw : spot.yaw + Math.PI;
    if (def.held) {
      const rack = new Held(def.held.stand), it = this.build(spot.kind, false);
      lay(it, seatOf(rack, 'seat')); thing.push(it);
      if (def.bow) { const bow = new Held('erhu_bow'); lay(bow, seatOf(rack, 'bow')); thing.push(bow); }
      group.add(rack, ...thing);
      if (spot.seat?.stool) {
        const stool = new Held('drum_stool'), a = group.rotation.y, dx = spot.seat.x - spot.x, dz = spot.seat.z - spot.z;
        stool.position.set(dx * Math.cos(a) - dz * Math.sin(a), 0, dx * Math.sin(a) + dz * Math.cos(a)); group.add(stool);
      }
    } else {
      group.add(new Held(spot.kind));
      group.updateMatrixWorld(true);
      for (const [x, h, z, a, b, c] of def.bars!.lie) {
        const m = new Held(def.bars!.mallet);
        m.matrixAutoUpdate = false; m.userData.lie = new THREE.Matrix4().multiplyMatrices(group.matrixWorld, M.compose(V.set(x, h, z), Q.setFromEuler(new THREE.Euler(a, b, c, 'YXZ')), ONE).clone());
        m.matrix.copy(m.userData.lie as THREE.Matrix4); mallets.push(m);
      }
    }
    group.updateMatrixWorld(true);
    return { spot, y, group, thing, mallets, mat: group.matrixWorld.clone() };
  }
  /** An instrument one takes into the arms, with its strings; `whole`: and its bow. */
  private build(kind: Kind, whole = true): THREE.Group {
    const h = new Held(kind), { neck, bow } = DEFS[kind];
    if (neck || bow) h.add(new Strings(JSON.parse(h.children[0].userData.neck as string) as NeckPlan, (neck ?? bow)!.wound));
    if (bow && whole) h.add(new Held('erhu_bow'));
    return h;
  }
  /** The one the player carries. */
  private thing(kind: Kind): THREE.Group { let t = this.things.get(kind); if (!t) { t = this.build(kind); t.matrixAutoUpdate = false; this.things.set(kind, t); } return t; }
  private sampler(kind: Kind): Sampler { let s = this.samplers.get(kind); if (!s) this.samplers.set(kind, (s = new Sampler(this.ctx.audio.engine, kind, DEFS[kind].sound))); return s; }
  private player(kind: Kind): Hands {
    let p = this.players.get(kind);
    if (!p) {
      const def = DEFS[kind], sound = this.sampler(kind), t = def.held ? this.thing(kind) : new Held(kind), says = <T>(name: string) => JSON.parse(t.children[0].userData[name] as string) as T, strings = t.children.find((c) => c instanceof Strings) as Strings;
      if (def.neck) p = new Fretted(def.neck.strings, strings, sound, def.neck);
      else if (def.bow) p = new Bowed(strings, t.children.find((c) => c instanceof Held) as Held, says<BowPlan>('bow'), sound);
      else if (def.pipe) p = new Wind(says<PipePlan>(kind === 'dizi' ? 'pipe' : 'harp'), sound);
      else {
        const bars = new Map<number, Bar>();
        for (const [k, [x, y, z, nx, ny, nz]] of Object.entries(says<Record<string, number[]>>('notes'))) bars.set(Number(k), { at: new THREE.Vector3(x, y, z), up: new THREE.Vector3(nx, ny, nz) });
        p = new Mallets(bars, sound, def.bars!);
      }
      this.players.set(kind, p);
    }
    return p;
  }

  // ---------------------------------------------------------------- taking up and putting down
  offer(player: Pick<Player, 'pos'>): Offer | null { return this.near(player)?.offer ?? null; }

  /** The nearest instrument within reach, and how far away it stands. */
  near(player: Pick<Player, 'pos'>): { d: number; offer: Offer } | null {
    if (this.hand || this.walk.busy) return null;
    const p = player.pos;
    let best: Stand | null = null, d = 1e9;
    for (const s of this.stands) {
      const { kind, x, z } = s.spot, far = Math.hypot(x - p.x, z - p.z);
      if (Math.abs(s.y - p.y) < 1.2 && far < d && far < (kind === 'bells' ? 1.7 : DEFS[kind].bars ? 1.45 : 1.3)) { best = s; d = far; }
    }
    if (!best) return null;
    const s = best, def = DEFS[s.spot.kind];
    return { d, offer: { text: `${def.verb}${def.name}`, at: null, act: () => this.go(s) } };
  }

  private go(s: Stand): void {
    const { x, z, yaw, kind, seat } = s.spot, front = s.spot.front ?? yaw, def = DEFS[kind], p = this.ctx.player;
    this.sampler(kind).prepare();
    if (def.bars) { const b = def.bars.back; this.walk.start({ x: x - Math.sin(yaw) * b, z: z - Math.cos(yaw) * b, yaw, y: s.y }, () => { p.startPose('idle', { y: p.pos.y, yaw }); this.take(kind, s, 'stand', 'idle'); }); return; }
    // reach for it, then settle down with it
    this.walk.start({ x: x + Math.sin(front) * 0.55, z: z + Math.cos(front) * 0.55, yaw: front + Math.PI, y: s.y }, () => {
      if (seat && !this.taken(seat.x, seat.z)) { p.sitOn(seat.x, seat.z, seat.y, seat.yaw); this.take(kind, s, 'chair', 'chair'); }
      else if (def.held!.upright) { p.startPose('idle', { y: p.pos.y, yaw }); this.take(kind, s, 'stand', 'idle'); }
      else { p.startPose('e_meditate', { yaw, align: 0.6 }); this.take(kind, s, 'floor', 'e_meditate'); }
    });
  }

  private take(kind: Kind, stand: Stand | null, stance: Stance, pose: Anim): void {
    const def = DEFS[kind], who = this.player(kind), store = this.ctx.store;
    who.rest();
    this.sampler(kind).prepare();
    this.hand = { kind, def, stand, stance, pose, hands: who, obj: def.held ? this.thing(kind) : (stand!.group), props: stand?.mallets.length ? { L: stand.mallets[0] as Held, R: stand.mallets[1] as Held } : null, w: 0 };
    if (def.held) { this.hand.obj.visible = false; this.ctx.group.add(this.hand.obj); for (const t of stand?.thing ?? []) t.visible = false; }
    this.looked = false; this.clock = 0;
    this.ctx.player.character.calm = true;
    if (PORTABLE.includes(kind) && !store.get(`music.${kind}`)) { store.set(`music.${kind}`, 1); this.ctx.notify(`${def.name}归你了：以后随时按 I 拿出来${def.verb}`); }
  }

  /** Everything back where it was. */
  private put(): void {
    const h = this.hand;
    if (!h) return;
    this.stopOwn();
    this.sampler(h.kind).hush(0.25); h.hands.rest();
    if (h.def.held) { h.obj.removeFromParent(); for (const t of h.stand?.thing ?? []) t.visible = true; }
    if (h.props) for (const m of [h.props.L, h.props.R]) { m.matrix.copy(m.userData.lie as THREE.Matrix4); m.matrixWorldNeedsUpdate = true; }
    const p = this.ctx.player, c = p.character; c.calm = false; c.face({});
    if (p.gaze === this.stare) p.gaze = null;
    this.hand = null;
  }

  /** The key I: the instrument one carries, then the next one, then none. */
  private bring(): void {
    const p = this.ctx.player, mine = PORTABLE.filter((k) => this.ctx.store.get(`music.${k}`));
    if (!mine.length) { this.ctx.notify('还没有乐器：沙滩上有一把尤克里里，篝火旁有一把吉他，山上、茶舍和老栈桥也有'); return; }
    if (this.hand && !this.hand.def.held) return;
    const was = this.hand, next = was ? mine[(mine.indexOf(was.kind) + 1) % mine.length] : mine[Math.max(0, mine.indexOf(this.last))];
    if (!this.ready.has(PACK[next])) { void this.load(PACK[next]); this.ctx.notify('正在取乐器…'); return; }
    const seat = p.posing ? SEATED[p.posing] : undefined;
    if (was) { this.put(); if (next === this.first) { if (p.posing === 'idle' && !p.poseLock) p.endPose(); return; } }
    else this.first = next;
    this.last = next;
    const def = DEFS[next];
    if (seat) { p.poseSwap(seat.as); this.take(next, null, seat.stance, seat.as); }
    else if (p.state === 'ground' || (p.posing === 'idle' && !p.poseLock)) {
      if (p.sliding || p.busy) return;
      if (def.held!.upright) { p.startPose('idle', { y: p.pos.y }); this.take(next, null, 'stand', 'idle'); } else { p.startPose('e_meditate', { align: 0.6 }); this.take(next, null, 'floor', 'e_meditate'); }
    } else this.ctx.notify('先站稳或者坐下来，再拿乐器');
  }
  private last: Kind = 'guitar';
  private first: Kind = 'guitar';

  // ---------------------------------------------------------------- playing
  /** An instrument is in hand, and nobody plays it on the board: R is free to begin. */
  get idle(): boolean { return !!this.hand && !this.own; }
  /** What the button for it says. */
  get alone(): string { return `自己${this.hand?.def.verb ?? '弹'}`; }
  /** For the button on the phone: sitting with nothing in hand, or with one of two in hand. */
  get swap(): string {
    const mine = PORTABLE.filter((k) => this.ctx.store.get(`music.${k}`)).length, p = this.ctx.player;
    if (this.own || this.walk.busy) return '';
    return this.hand ? (mine > 1 && this.hand.def.held ? '换乐器' : '') : mine && p.posing && SEATED[p.posing] && !p.poseLock ? '拿乐器' : '';
  }
  /** The board has the keyboard. */
  get busy(): boolean { return this.own; }
  get kind(): Kind | null { return this.hand?.kind ?? null; }
  private get playing(): Piece | null { return this.hand ? this.hand.hands.playing : null; }
  private piece(kind: Kind): { id: string; by: number; name: string } { const all = DEFS[kind].tunes, [id, by] = all[(this.songNo[kind] ?? 0) % all.length]; return { id, by, name: id === 'romance' ? '爱的罗曼史' : tunes()[id].name }; }

  begin(): void {
    const h = this.hand!, { id, by } = this.piece(h.kind);
    this.songNo[h.kind] = (this.songNo[h.kind] ?? 0) + 1; this.sway = 3.5;
    const f = h.hands, tune = tunes()[id];
    if (f instanceof Fretted) f.begin(id === 'romance' ? romance() : h.def.neck!.outward ? rolled(f.neck, tune, by) : arrange(f.neck, tune, by));
    else if (f instanceof Bowed) f.begin(bowing(tune, by));
    else if (f instanceof Wind) f.begin(blown(tune, by));
    else f.begin(twoHanded(tune, by, f.bars, h.def.bars!.roll));
    this.look();
  }
  /** For those who stand round about (npc/react.ts). */
  private shown(name: string): void { this.ctx.player.emote = { name, at: performance.now() / 1000 }; }
  private look(): void {
    if (this.looked) return;
    this.looked = true;
    const h = this.hand!, p = this.ctx.player;
    if (h.def.held?.eyes != null) p.gaze ??= this.stare.set(0, h.def.held.eyes, 0).applyMatrix4(h.obj.matrix);
    this.ctx.face(p.yaw, h.def.bars ? 0.5 : 0.2, h.def.bars ? 2.2 : 2.65);
  }

  startOwn(): void {
    const h = this.hand!, who = h.hands, f = who instanceof Fretted ? who : null, n = h.def.neck, held = who instanceof Bowed || who instanceof Wind ? who : null;
    who.free(); this.sampler(h.kind).hush(0.1);
    this.own = true; this.look();
    let chord = n?.chords[0] ?? '';
    this.board.show({
      title: `自己${h.def.verb}${h.def.name}`, verb: h.def.verb, rows: h.def.rows, can: (key) => (who instanceof Mallets ? who.bars.has(key) : who instanceof Wind ? who.can(key) : who instanceof Bowed ? places(key).length > 0 : n!.strings.open.some((o) => key >= o && key - o <= (n!.strings.high ?? 12))),
      note: (key) => { this.ctx.audio.duck(0.04, 1.5); who.note(key); },
      ...(held ? { lift: (key: number) => held.lift(key) } : {}),
      ...(f && n && n.chords.length ? {
        chords: n.chords, strings: n.strings.open.length,
        chord: (name: string) => { chord = name; f.hold(hold(n.strings, name)); },
        strum: (dir: 'down' | 'up') => { this.ctx.audio.duck(0.04, 1.5); f.strum(dir, (s) => muted(n.strings, chord, s)); },
        string: (s: number) => { this.ctx.audio.duck(0.04, 1.5); f.string(s); },
      } : {}),
      done: () => this.stopOwn(),
    });
  }
  private stopOwn(): void {
    if (!this.own) return;
    this.own = false; this.board.close();
    const f = this.hand?.hands;
    if (f instanceof Fretted) f.held = []; else if (f instanceof Bowed || f instanceof Wind) f.free();
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const h = this.hand;
    if (!h || this.walk.busy) return;
    if (this.own) { hint(''); return; }
    const s = this.playing, up = this.piece(h.kind), v = h.def.verb;
    offer(s ? `换一首《${up.name}》` : `${v}《${up.name}》`, () => this.begin());
    hint(s ? `正在${v}《${s.name}》· ${s.by} · 按 R 自己${v} · 按移动键收起来` : `按 E ${v}一首曲子 · 按 R 自己${v} · 按移动键收起来`);
  }

  // ---------------------------------------------------------------- every frame
  private wait = 0;
  private sway = 0;
  update(dt: number, _time: number, input: Input | null): void {
    this.board.asleep = !input;
    const p = this.ctx.player, cam = this.ctx.camera.position;
    this.walk.update(dt);
    if ((this.wait -= dt) <= 0) {
      this.wait = 0.4;
      for (const s of this.spots) if (!this.loading[PACK[s.kind]] && Math.hypot(s.x - p.pos.x, s.z - p.pos.z) < 85) void this.load(PACK[s.kind]);
      for (const s of this.stands) { const d = Math.hypot(s.spot.x - cam.x, s.spot.z - cam.z), on = d < 90 && Math.abs(s.y - cam.y) < 60; s.group.visible = on; for (const m of s.mallets) m.visible = d < 25; if (d < 12) this.sampler(s.spot.kind).prepare(); }
    }
    if (input?.hit('KeyI') && !this.own && !this.walk.busy) this.bring();
    const h = this.hand, near = !h ? 0 : this.own ? 1 : h.def.bars ? 0.6 : 0.8;
    this.close = Math.abs(near - this.close) < 0.004 ? near : this.close + (near - this.close) * (1 - Math.exp(-dt * 3));
    if (!h) return;
    if (p.posing !== h.pose) { this.put(); return; }
    if (this.own === false && input?.hit('KeyR')) this.startOwn();
    const was = this.playing, on = h.hands.run(dt);
    if (on) this.ctx.audio.duck(0.04, 1.5);
    if (was && !on) { this.ctx.notify(`《${was.name}》${h.def.verb}完了`); this.shown('played'); }
    else if (on && (this.sway -= dt) <= 0) { this.sway = 8; this.shown('playing'); }
    this.clock += dt;
    // sitting down comes first, then the arms go round it
    const settle = h.stance === 'floor' ? 0.75 : 0.35;
    h.w = smooth(settle, settle + 0.5, this.clock);
    this.body(h, dt);
  }

  private body(h: InHand, dt: number): void {
    const p = this.ctx.player, c = p.character, size = c.scale / 0.94, beat = this.playing ? Math.sin(this.clock * 2.6) : 0, who = h.hands, blink = this.clock % 3.7 < 0.13 ? 1 : 0;
    if (who instanceof Wind) { const m = who.mood(); c.face({ pucker: m.pucker * h.w, jaw: m.jaw * h.w, smile: 0.15, blink: blink || (who.breath > 0.5 && this.clock % 23 > 19 ? 0.85 : 0) }); }
    else c.face({ smile: 0.35 + 0.1 * beat, blink });
    if (who instanceof Mallets) {
      c.bow(((h.def.bars!.hammer ? 0.04 : 0.10) + 0.012 * beat) * h.w);
      if (h.w > 0.02 && h.props) who.hands(dt, c, h.stand!.mat, h.props, h.w, size);
      return;
    }
    const held = h.def.held!, where = held.hold[h.stance], mine = c.headless ? held.own : [0, 0, 0, 0, 0], own = mine[3];
    if (this.clock > 0.3) h.obj.visible = true;
    if (who instanceof Wind) {
      who.seek(dt);
      c.bow((where.bow + 0.025 * beat) * h.w);
      if (!c.headless) c.turnHead((h.kind === 'dizi' ? 0.16 : 0.03 * beat) * h.w, (h.kind === 'dizi' ? -0.06 : -0.02) * h.w + 0.02 * beat);
    } else {
      c.bow(((c.headless ? where.bow - 0.26 * (h.stance === 'chair' ? 1 : 0.4) * own : where.bow) + 0.018 * beat) * h.w);
      if (!c.headless) c.turnHead((h.def.bow ? 0.16 : 0.30) * h.w, -0.10 * h.w + 0.025 * beat);
    }
    c.root.updateWorldMatrix(true, false); c.root.getWorldQuaternion(Q);
    Y.fromArray(where.neck); Y.z += mine[4]; Y.x += mine[5] ?? 0; Y.normalize(); Z.fromArray(where.face).add(X.set(0, own * (h.stance === 'floor' ? 0.72 : 0.55), 0)).addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z);
    M.makeBasis(X.applyQuaternion(Q), Y.applyQuaternion(Q), Z.applyQuaternion(Q));
    if (who instanceof Wind) {          // at the lips, and up to them from below
      c.mouth(V);
      if (h.kind === 'dizi') V.add(Z.set(0, -0.009, 0.010).multiplyScalar(size).applyQuaternion(Q)); else V.add(Z.set(0, -0.001, 0.004).multiplyScalar(size).applyQuaternion(Q)).addScaledVector(X, -who.slide);
      V.add(Z.set(0, -0.34, 0.10).multiplyScalar(1 - h.w).add(HEAD.fromArray(mine)).applyQuaternion(Q));
    } else {
      const hip = c.bone('pelvis');
      if (!hip) return;
      hip.updateWorldMatrix(true, false); V.setFromMatrixPosition(hip.matrixWorld);
      // through one's own eyes: a little further off and with the strings turned up, or one would see nothing but its edge
      V.add(Z.fromArray(where.at).add(HEAD.fromArray(mine)).multiplyScalar(size).applyQuaternion(Q));
    }
    h.obj.matrix.copy(M).setPosition(V); h.obj.matrixWorldNeedsUpdate = true;
    if (p.gaze === this.stare) this.stare.set(0, held.eyes ?? 0, 0).applyMatrix4(h.obj.matrix);
    if (!(who instanceof Wind)) who.strings.update(dt);
    who.hands(dt, c, h.obj.matrix, h.w, size);
  }
}
