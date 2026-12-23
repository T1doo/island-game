import * as THREE from 'three';
import type { Character } from '../../player/Character';
import { loadBody, type BodyMeta } from '../../player/character/assets';
import type { BodyKind } from '../../player/character/looks';
import { UKE } from '../../player/character/npcPoses';
import type { Models } from '../play/kit';
import { WORN, filledBasket } from '../tea/shapes';
import { holds } from './facts';
import { ACTS, type Act, type ActId } from './people';

/**
 * Puts things on people: hats and scarves, a ukulele on the chest, tools in the fist, a broom held in both hands.
 * Models come from npc.glb (tools/blender/scenery_npc.py, which also says where each one has its origin).
 */

/** Where a thing goes. `head`, `neck` and `chest` are places on a body standing in its rest pose. */
type Place =
  | { on: 'head' | 'neck' | 'chest'; at?: [number, number, number]; /** leaned back, radians */ tilt?: number; /** both hands hold it there: where the right palm lies on the model (the left one mirrored), the way its fingers run and its thumb points */ hands?: { at: V3; fingers: V3; thumb: V3 } }
  /** hung at the left hip, from the waist */
  | { on: 'hip' }
  /** in a closed fist: the model's +Y comes out on the thumb's side, its +Z points the way the knuckles do */
  | { on: 'fistR' | 'fistL'; at?: [number, number, number]; turn?: [number, number, number]; level?: boolean }
  /** lying on the open left palm */
  | { on: 'palmL'; /** kept upright whatever the hand does */ level?: boolean }
  /** on the ring finger of the left hand */
  | { on: 'finger' }
  /** through both fists: `low` is the hand at the model's origin, +Y runs towards the other one */
  | { on: 'both'; low: 'l' | 'r'; roll?: number }
  /** on both open hands, like a book */
  | { on: 'open' }
  /** on the lap of someone sitting down */
  | { on: 'lap' }
  /** lies on a table in front of them, this far above the floor (metres in the world) and ahead */
  | { on: 'table'; up: number; ahead: number }
  /** from the lip of the jug into the cup, while the jug is tipped over it */
  | { on: 'pour' };

type V3 = [number, number, number];
interface Thing { model: string; /** made here instead of taken from npc.glb */ make?: () => THREE.Object3D; place: Place; /** too small to see from a distance */ small?: boolean; /** only worn once this is known (facts.ts) */ when?: string }

export const THINGS = {
  hatBamboo: { model: 'hatBamboo', place: { on: 'head', at: [0, 0.004, -0.012], tilt: 0.2 } },
  headscarf: { model: 'headscarf', place: { on: 'head', at: [0, -0.006, 0.0] } },
  visor: { model: 'visor', place: { on: 'head', at: [0, -0.012, 0.0] } },
  glassesRound: { model: 'glassesRound', place: { on: 'head', at: [0, -0.024, 0.0] }, small: true },
  beardLong: { model: 'beardLong', place: { on: 'head', at: [0, -0.004, 0.004] } },
  neckTowel: { model: 'neckTowel', place: { on: 'neck' } },
  whistle: { model: 'whistle', place: { on: 'neck' }, small: true },
  cameraStrap: { model: 'cameraStrap', place: { on: 'neck' }, small: true },
  rucksack: { model: 'rucksack', place: { on: 'neck' } },
  ukulele: { model: 'ukulele', place: { on: 'chest' } },
  broom: { model: 'broom', place: { on: 'both', low: 'r' } },
  /** the same broom and rod stood up beside them while they talk */
  broomUp: { model: 'broom', place: { on: 'fistR', at: [0, 0.03, 0] } },
  rodUp: { model: 'fishingRod', place: { on: 'fistR', at: [0, -0.5, 0] } },
  rod: { model: 'fishingRod', place: { on: 'both', low: 'r' } },
  tongs: { model: 'tongs', place: { on: 'fistR', turn: [Math.PI / 2, 0, 0] }, small: true },
  palmFanL: { model: 'palmFan', place: { on: 'fistL' }, small: true },
  palmFan: { model: 'palmFan', place: { on: 'fistR' }, small: true },
  brush: { model: 'brush', place: { on: 'fistR', turn: [Math.PI / 2 - 0.35, 0, 0] }, small: true },
  palette: { model: 'palette', place: { on: 'palmL' }, small: true },
  /** marks for whoever jumps into the plunge pool */
  score2: { model: 'score2', place: { on: 'fistR' }, small: true },
  score8: { model: 'score8', place: { on: 'fistR' }, small: true },
  score9: { model: 'score9', place: { on: 'fistR' }, small: true },
  score10: { model: 'score10', place: { on: 'fistR' }, small: true },
  staff: { model: 'staff', place: { on: 'fistR' } },
  wateringCan: { model: 'wateringCan', place: { on: 'fistR', level: true } },
  netNeedle: { model: 'netNeedle', place: { on: 'fistR', turn: [Math.PI / 2, 0, 0] }, small: true },
  netLap: { model: 'netLap', place: { on: 'lap' } },
  toque: { model: 'toque', place: { on: 'head', at: [0, 0.02, -0.012], tilt: 0.1 } },
  bowTie: { model: 'bowTie', place: { on: 'neck', at: [0, 0.022, 0.012] }, small: true },
  tray: { model: 'tray', place: { on: 'palmL', level: true } },
  trayFull: { model: 'trayFull', place: { on: 'palmL', level: true } },
  stemGlass: { model: 'stemGlass', place: { on: 'fistL' }, small: true },
  /** at the long table of 七日滩 (days.glb) */
  feastCup: { model: 'feastCup', place: { on: 'fistR', at: [0, -0.04, 0] }, small: true },
  chopsticks: { model: 'dayChopsticks', place: { on: 'fistR' }, small: true },
  glassCloth: { model: 'glassCloth', place: { on: 'fistR' }, small: true },
  shaker: { model: 'shaker', place: { on: 'both', low: 'r' }, small: true },
  turner: { model: 'turner', place: { on: 'fistR', turn: [Math.PI / 2 + 0.35, 0, 0] }, small: true },
  cup: { model: 'cup', place: { on: 'fistL', at: [0.004, 0.041, 0.006] }, small: true },
  milkJug: { model: 'milkJug', place: { on: 'fistR' }, small: true },
  milkStream: { model: 'milkStream', place: { on: 'pour' }, small: true },
  dough: { model: 'dough', place: { on: 'table', up: 0.905, ahead: 0.49 } },
  fruitBasket: { model: 'fruitBasket', place: { on: 'fistR', level: true } },
  ringBox: { model: 'ringBox', place: { on: 'palmL', level: true }, small: true },
  hammer: { model: 'hammer', place: { on: 'fistR' }, small: true },
  book: { model: 'book', place: { on: 'open' }, small: true },
  binoculars: { model: 'binoculars', place: { on: 'head', at: [0, -0.031, 0.104], hands: { at: [-0.06, -0.006, 0.055], fingers: [0.3, 0.75, 0.6], thumb: [0.1, 0.6, -0.8] } }, small: true },
  camera: { model: 'camera', place: { on: 'head', at: [-0.018, -0.026, 0.133], hands: { at: [-0.074, -0.046, -0.022], fingers: [-0.12, 0.5, 0.86], thumb: [0.12, 0.86, -0.5] } }, small: true },
  /** its strap while it is up there: from the neck in two loose loops to the ends of the camera */
  cameraStrapUp: { model: 'cameraStrap', place: { on: 'neck' }, small: true },
  /** the camera when nobody looks through it: on its strap, on the chest */
  cameraHung: { model: 'camera', place: { on: 'neck', at: [0, -0.255, 0.165] }, small: true },
  /** the picker's basket, the same as the player's (tea/Picking.ts) */
  teaBasket: { model: 'teaBasket', make: filledBasket, place: { on: 'hip' } },
  /** the stories of the residents (tools/blender/scenery_tales.py) */
  mastLamp: { model: 'taleLamp', place: { on: 'fistR', level: true }, when: '!tale.glow' },
  sheet: { model: 'taleSheet', place: { on: 'fistL' }, small: true },
  /** 小林 and 小雅, once he has asked */
  ringPlain: { model: 'ringPlain', make: () => band(false), place: { on: 'finger' }, small: true, when: 'tale.ring' },
  ringStone: { model: 'ringStone', make: () => band(true), place: { on: 'finger' }, small: true, when: 'tale.ring' },
} satisfies Record<string, Thing>;
export type ThingId = keyof typeof THINGS;

const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3();
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3();

/** What fitting things to a body needs to know about it, worked out once per body from its rest pose. */
interface Fit {
  meta: BodyMeta;
  /** rest pose (model space) to bone space */
  toBone: Map<string, THREE.Matrix4>;
  /** in each hand bone's space: out of the thumb's side of the fist, along the fingers, out of the palm; and the middle of the grip */
  hands: Record<'l' | 'r', { thumb: THREE.Vector3; fingers: THREE.Vector3; palm: THREE.Vector3; grip: THREE.Vector3 }>;
  neck: THREE.Vector3;
}
const FITS = new Map<BodyKind, Promise<Fit>>();

function fitOf(kind: BodyKind): Promise<Fit> {
  let p = FITS.get(kind);
  if (!p) {
    p = loadBody(kind).then(({ scene, meta }) => {
      scene.updateMatrixWorld(true);
      const root = scene.matrixWorld.clone().invert(), toBone = new Map<string, THREE.Matrix4>(), rest = new Map<string, THREE.Matrix4>();
      scene.traverse((o) => { if ((o as THREE.Bone).isBone) { const m = root.clone().multiply(o.matrixWorld); rest.set(o.name, m); toBone.set(o.name, m.clone().invert()); } });
      const hand = (s: 'l' | 'r') => {
        const inv = new THREE.Quaternion().setFromRotationMatrix(rest.get('hand_' + s)!).invert(), k = s === 'l' ? 1 : -1;
        // the rest pose is a T: arms out, palms down, thumbs forward
        const thumb = new THREE.Vector3(0, 0, 1).applyQuaternion(inv), fingers = new THREE.Vector3(k, 0, 0).applyQuaternion(inv), palm = new THREE.Vector3(0, -1, 0).applyQuaternion(inv);
        return { thumb, fingers, palm, grip: new THREE.Vector3().addScaledVector(fingers, 0.088).addScaledVector(palm, 0.034).addScaledVector(thumb, 0.004) };
      };
      const n = new THREE.Vector3().setFromMatrixPosition(rest.get('neck_01')!);
      return { meta, toBone, hands: { l: hand('l'), r: hand('r') }, neck: n.add(new THREE.Vector3(0, -0.022, 0.05)) };
    });
    FITS.set(kind, p);
  }
  return p;
}

/** A gold band, with a small stone between four claws or without; the finger goes through it along +Z, the stone is on the back of the hand (+Y). */
function band(stone: boolean): THREE.Object3D {
  const g = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ name: 'ring-gold', color: 0xf0c060, roughness: 0.22, metalness: 0.9 });
  const profile = [[-0.0014, 0], [-0.0011, 0.0009], [0, 0.0012], [0.0011, 0.0009], [0.0014, 0]].map(([z, r]) => new THREE.Vector2(0.0098 + r, z));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(profile, 32).rotateX(Math.PI / 2), gold));
  if (stone) {
    const y = 0.0128, claw = new THREE.CylinderGeometry(0.0003, 0.0004, 0.0034, 6).translate(0, y - 0.0003, 0);
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2, c = new THREE.Mesh(claw, gold); c.position.set(Math.cos(a) * 0.0017, 0, Math.sin(a) * 0.0017); g.add(c); }
    // the cut of a brilliant: a flat table, a crown and a point below
    const cut = [[0, -0.0022], [0.0021, 0], [0.0021, 0.0002], [0.0012, 0.001], [0, 0.001]].map(([r, h]) => new THREE.Vector2(r, h));
    g.add(new THREE.Mesh(new THREE.LatheGeometry(cut, 8).translate(0, y, 0), new THREE.MeshStandardMaterial({ name: 'ring-stone', color: 0xe8f6ff, roughness: 0.04, metalness: 0.25, flatShading: true })));
  }
  return g;
}

interface Worn { id: ThingId; obj: THREE.Group; place: Place; shown: boolean }

/** The things one person owns. Everything is made at the start and shown or hidden later, so nothing has to be compiled in play. */
export class Wardrobe {
  readonly things = new Map<ThingId, Worn>();
  private fit: Fit | null = null;
  readonly ready: Promise<void>;
  private far = false;

  /** `scale`: size of the person (children are small); what they hold keeps to their size. */
  constructor(private who: Character, models: Models, items: { id: ThingId; tint?: number }[]) {
    for (const { id, tint } of items) {
      if (this.things.has(id)) continue;
      const t: Thing = THINGS[id], obj = t.make ? new THREE.Group().add(t.make()) : models.spawn(t.model, tint ?? 0xffffff);
      if (t.make) obj.traverse((o) => { o.castShadow = o.receiveShadow = true; });
      if (id === 'cameraStrapUp') raise(obj);
      obj.matrixAutoUpdate = false;
      this.things.set(id, { id, obj, place: t.place, shown: true });
    }
    this.ready = this.mount();
  }

  private async mount(): Promise<void> {
    await this.who.ready;
    const fit = this.fit = await fitOf(this.who.look.body), model = this.who.model!;
    const put = (w: Worn, bone: string, m: THREE.Matrix4) => { w.obj.matrix.copy(m); this.who.bone(bone)!.add(w.obj); };
    for (const w of this.things.values()) {
      const p = w.place, at = 'at' in p && p.at ? p.at : [0, 0, 0];
      if (p.on === 'head') {
        const h = fit.meta.head;
        M.compose(A.set(at[0], h.eye_z + 0.032 + at[1], -h.cy + at[2]), Q.setFromAxisAngle(X.set(1, 0, 0), -(p.tilt ?? 0)), S.setScalar(1));
        put(w, 'Head', M.premultiply(fit.toBone.get('Head')!));
      } else if (p.on === 'neck') {
        // (a towel lies over the bib of an apron)
        M.makeTranslation(fit.neck.x + at[0], fit.neck.y + at[1], fit.neck.z + at[2]);
        if (w.id === 'neckTowel' && this.who.look.over === 'Over_Apron') M.multiply(M2.makeRotationX(-0.13));
        put(w, 'spine_03', M.premultiply(fit.toBone.get('spine_03')!));
      } else if (p.on === 'chest') {
        Y.fromArray(UKE.neck).normalize(); Z.set(-0.12, 0.05, 1).addScaledVector(Y, -Y.dot(Z.set(-0.12, 0.05, 1))).normalize(); X.crossVectors(Y, Z);
        M.makeBasis(X, Y, Z).setPosition(...UKE.at);
        put(w, 'spine_03', M.premultiply(fit.toBone.get('spine_03')!));
      } else if (p.on === 'hip') {
        A.setFromMatrixPosition(M2.copy(fit.toBone.get('pelvis')!).invert());
        M.makeTranslation(A.x - WORN.x, A.y - 0.12, A.z - WORN.z);
        put(w, 'pelvis', M.premultiply(fit.toBone.get('pelvis')!));
      } else if (p.on === 'fistR' || p.on === 'fistL') {
        const h = fit.hands[p.on === 'fistR' ? 'r' : 'l'];
        X.crossVectors(h.thumb, h.fingers);
        M.makeBasis(X, h.thumb, h.fingers).setPosition(h.grip);
        M.multiply(M2.makeTranslation(...(at as [number, number, number])));
        if (p.turn) M.multiply(M2.makeRotationFromEuler(new THREE.Euler(...p.turn)));
        put(w, p.on === 'fistR' ? 'hand_r' : 'hand_l', M);
      } else if (p.on === 'palmL') {
        const h = fit.hands.l;
        X.crossVectors(h.palm, h.fingers);
        A.copy(h.fingers).multiplyScalar(0.095).addScaledVector(h.palm, 0.03);
        M.makeBasis(X, h.palm, h.fingers).setPosition(A);
        put(w, 'hand_l', M);
      } else if (p.on === 'finger') {
        // half-way along the first joint of the ring finger, the back of the hand up
        const joint = this.who.bone('ring_01_l')!, tip = this.who.bone('ring_02_l')!.position;
        Z.copy(tip).normalize(); Y.copy(fit.hands.l.palm).negate().applyQuaternion(Q.copy(joint.quaternion).invert());
        Y.addScaledVector(Z, -Y.dot(Z)).normalize(); X.crossVectors(Y, Z);
        put(w, 'ring_01_l', M.makeBasis(X, Y, Z).setPosition(A.copy(tip).multiplyScalar(0.56)));
      } else model.add(w.obj);                 // placed every frame, in the model's own space
    }
    for (const w of this.things.values()) this.apply(w);
  }

  private apply(w: Worn): void { w.obj.visible = w.shown && !(this.far && (THINGS[w.id] as Thing).small); }

  show(id: ThingId, on: boolean): void {
    const w = this.things.get(id);
    if (w && w.shown !== on) { w.shown = on; this.apply(w); }
  }

  /** Leave out what cannot be seen from afar. */
  setFar(far: boolean): void { if (far !== this.far) { this.far = far; for (const w of this.things.values()) this.apply(w); } }

  /** Both hands go to something that is held up to the eyes, wherever the head has turned it. */
  private handsTo(obj: THREE.Object3D, h: { at: V3; fingers: V3; thumb: V3 }): void {
    obj.updateWorldMatrix(true, false);
    const yaw = this.who.root.rotation.y;
    for (const side of ['R', 'L'] as const) {
      const s = side === 'R' ? 1 : -1, dir = (v: V3, out: THREE.Vector3) => out.set(v[0] * s, v[1], v[2]).transformDirection(obj.matrixWorld);
      this.who.reach(side, A.set(h.at[0] * s, h.at[1], h.at[2]).applyMatrix4(obj.matrixWorld), { knuckles: dir(h.fingers, B), stick: dir(h.thumb, X), palm: true, bend: Y.set(-0.75 * s * Math.cos(yaw), -1, 0.75 * s * Math.sin(yaw)) });
    }
  }

  /** Lay the things held in two hands where the hands are now. Call after the character has been posed. */
  update(seatTop: number): void {
    const fit = this.fit, model = this.who.model;
    if (!fit || !model) return;
    let fresh = false;
    for (const w of this.things.values()) {
      const p = w.place;
      if (w.obj.visible && p.on === 'head' && p.hands) this.handsTo(w.obj, p.hands);
      if (!w.obj.visible || (p.on !== 'both' && p.on !== 'open' && p.on !== 'lap' && p.on !== 'table' && p.on !== 'pour' && !((p.on === 'fistR' || p.on === 'palmL') && p.level))) continue;
      if (!fresh) { model.updateWorldMatrix(true, true); fresh = true; }
      const inv = M2.copy(model.matrixWorld).invert();
      const grip = (s: 'l' | 'r', out: THREE.Vector3) => out.copy(fit.hands[s].grip).applyMatrix4(this.who.bone('hand_' + s)!.matrixWorld).applyMatrix4(inv);
      if (p.on === 'both') {
        const other = p.low === 'l' ? 'r' : 'l';
        grip(p.low, A); grip(other, B);
        Y.subVectors(B, A).normalize();
        Z.set(0, 1, 0).addScaledVector(Y, -Y.y);
        if (Z.lengthSq() < 1e-4) Z.set(0, 0, 1); else Z.normalize();
        X.crossVectors(Y, Z);
        w.obj.matrix.makeBasis(X, Y, Z).setPosition(A);
      } else if (p.on === 'open') {
        grip('l', A); grip('r', B);
        X.subVectors(A, B).setY(0).normalize();
        Z.set(0, 0.42, 1).normalize(); Z.addScaledVector(X, -X.dot(Z)).normalize();
        Y.crossVectors(Z, X);
        A.add(B).multiplyScalar(0.5);
        w.obj.matrix.makeBasis(X, Y, Z).setPosition(A.addScaledVector(Y, 0.02).addScaledVector(Z, 0.05));
      } else if (p.on === 'lap') {
        w.obj.matrix.makeTranslation(0, seatTop, -0.33 + 0.02);
      } else if (p.on === 'pour') {
        const jug = this.things.get('milkJug')!.obj, cup = this.things.get('cup')!.obj;
        A.set(0, 0.058, 0.118).applyMatrix4(jug.matrixWorld); B.set(0, 0.024, 0).applyMatrix4(cup.matrixWorld);
        const tipped = -X.set(0, 0, 1).transformDirection(jug.matrixWorld).y, k = model.getWorldScale(S).y;
        const runs = tipped > 0.3 && Math.hypot(A.x - B.x, A.z - B.z) < 0.036 * k && A.y > B.y;
        w.obj.matrix.makeScale(runs ? 1 : 0, runs ? (A.y - B.y) / k : 0, runs ? 1 : 0).setPosition(A.applyMatrix4(inv));
      } else if (p.on === 'table') {
        const k = 1 / (model.scale.y * this.who.root.scale.y);
        w.obj.matrix.makeScale(k, k, k).setPosition(0, p.up * k, p.ahead * k);
      } else if (p.on === 'palmL') {            // stands on the hand
        const h = fit.hands.l, hand = this.who.bone('hand_l')!;
        A.copy(h.fingers).multiplyScalar(0.085).addScaledVector(h.palm, 0.022).applyMatrix4(hand.matrixWorld);
        A.y += 0.024;
        Q.setFromEuler(new THREE.Euler(0, this.who.root.rotation.y, 0));
        w.obj.matrix.compose(A, Q, S.setScalar(1)).premultiply(M.copy(hand.matrixWorld).invert());
      } else if (p.on === 'fistR') {            // hangs from the fist, always upright
        const hand = this.who.bone('hand_r')!;
        A.copy(fit.hands.r.grip).applyMatrix4(hand.matrixWorld);
        Q.setFromEuler(new THREE.Euler(0, this.who.root.rotation.y, 0));
        w.obj.matrix.compose(A, Q, S.setScalar(1)).premultiply(M.copy(hand.matrixWorld).invert());
      }
      w.obj.matrixWorldNeedsUpdate = true;
    }
  }
}

/** The strap of the camera with its ends at the eye instead of on the chest: the same ribbon along another way. */
let raised: THREE.BufferGeometry | null = null;
function raise(strap: THREE.Object3D): void {
  strap.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if (!raised) {
      const ways = [1, -1].map((s) => new THREE.CatmullRomCurve3([[s * 0.064 - 0.018, 0.208, 0.112], [s * 0.1 - 0.012, 0.12, 0.15], [s * 0.104, 0.0, 0.158], [s * 0.094, -0.03, 0.124], [s * 0.082, 0.01, 0.075], [s * 0.085, 0.055, 0.0], [s * 0.05, 0.062, -0.075], [0, 0.055, -0.098]].map((p) => new THREE.Vector3(...p))));
      const parts = ways.map((w) => new THREE.TubeGeometry(w, 36, 0.0052, 6)), n = parts.reduce((k, g) => k + g.getAttribute('position').count, 0), src = m.geometry;
      raised = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(src.attributes)) {
        const out = new Float32Array(n * a.itemSize); let at = 0;
        for (const g of parts) { const from = name === 'position' || name === 'normal' ? g.getAttribute(name) : null, c = g.getAttribute('position').count; for (let i = 0; i < c; i++, at++) for (let k = 0; k < a.itemSize; k++) out[at * a.itemSize + k] = from ? from.getComponent(i, k) : a.getComponent(0, k); }
        raised.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
      }
      const c0 = parts[0].getAttribute('position').count;
      raised.setIndex([...parts[0].index!.array, ...Array.from(parts[1].index!.array, (i) => i + c0)]);
    }
    m.geometry = raised;
  });
}

/** What is to be seen of all that while these things are in their hands: a camera at the eye does not hang on the chest as well. */
export function shownOf(p: { wear?: { id: ThingId }[] }, held: readonly ThingId[]): ThingId[] {
  const up = held.includes('camera');
  return [...held, ...(p.wear ?? []).map((w) => w.id).filter((id) => !(up && (id === 'cameraHung' || id === 'cameraStrap')) && holds((THINGS[id] as Thing).when))];
}

/** Everything a person will need in the course of their day: what they always wear and what they work with. */
export function thingsOf(p: { wear?: { id: ThingId; tint?: number }[]; has?: ThingId[]; day: { do: ActId }[] }): { id: ThingId; tint?: number }[] {
  const out = [...(p.wear ?? []), ...(p.has ?? []).map((id): { id: ThingId; tint?: number } => ({ id }))];
  for (const s of p.day) {
    const act: Act = ACTS[s.do];
    for (const id of [...(act.keep ?? []), ...(act.carry ?? []), ...act.steps.flatMap((x) => x.hold ?? [])]) if (!out.some((o) => o.id === id)) out.push({ id, tint: id === 'staff' ? 0xe8503a : undefined });
  }
  if (p.day.some((s) => s.do === 'watchPool')) for (const id of ['score2', 'score8', 'score9', 'score10'] as const) out.push({ id });
  if (p.day.some((s) => s.do === 'serve')) out.push({ id: 'trayFull' });
  return out;
}
