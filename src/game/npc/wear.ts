import * as THREE from 'three';
import type { Character } from '../../player/Character';
import { loadBody, type BodyMeta } from '../../player/character/assets';
import type { BodyKind } from '../../player/character/looks';
import { UKE } from '../../player/character/npcPoses';
import type { Models } from '../play/kit';
import { ACTS, type Act, type ActId } from './people';

/**
 * Puts things on people: hats and scarves, a ukulele on the chest, tools in the fist, a broom held in both hands.
 * Models come from npc.glb (tools/blender/scenery_npc.py, which also says where each one has its origin).
 */

/** Where a thing goes. `head`, `neck` and `chest` are places on a body standing in its rest pose. */
type Place =
  | { on: 'head' | 'neck' | 'chest'; at?: [number, number, number]; /** leaned back, radians */ tilt?: number }
  /** in a closed fist: the model's +Y comes out on the thumb's side, its +Z points the way the knuckles do */
  | { on: 'fistR' | 'fistL'; at?: [number, number, number]; turn?: [number, number, number]; level?: boolean }
  /** lying on the open left palm */
  | { on: 'palmL'; /** kept upright whatever the hand does */ level?: boolean }
  /** through both fists: `low` is the hand at the model's origin, +Y runs towards the other one */
  | { on: 'both'; low: 'l' | 'r'; roll?: number }
  /** on both open hands, like a book */
  | { on: 'open' }
  /** on the lap of someone sitting down */
  | { on: 'lap' };

interface Thing { model: string; place: Place; /** too small to see from a distance */ small?: boolean }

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
  staff: { model: 'staff', place: { on: 'fistR' } },
  wateringCan: { model: 'wateringCan', place: { on: 'fistR', level: true } },
  netNeedle: { model: 'netNeedle', place: { on: 'fistR', turn: [Math.PI / 2, 0, 0] }, small: true },
  netLap: { model: 'netLap', place: { on: 'lap' } },
  toque: { model: 'toque', place: { on: 'head', at: [0, 0.02, -0.012], tilt: 0.1 } },
  bowTie: { model: 'bowTie', place: { on: 'neck', at: [0, 0.022, 0.012] }, small: true },
  tray: { model: 'tray', place: { on: 'palmL', level: true } },
  trayFull: { model: 'trayFull', place: { on: 'palmL', level: true } },
  stemGlass: { model: 'stemGlass', place: { on: 'fistL' }, small: true },
  glassCloth: { model: 'glassCloth', place: { on: 'fistR' }, small: true },
  shaker: { model: 'shaker', place: { on: 'both', low: 'r' }, small: true },
  turner: { model: 'turner', place: { on: 'fistR', turn: [Math.PI / 2 + 0.35, 0, 0] }, small: true },
  book: { model: 'book', place: { on: 'open' }, small: true },
  binoculars: { model: 'binoculars', place: { on: 'head', at: [0, -0.03, 0.118] }, small: true },
  camera: { model: 'camera', place: { on: 'head', at: [0, -0.03, 0.15] }, small: true },
  /** the camera when nobody looks through it: on its strap, on the chest */
  cameraHung: { model: 'camera', place: { on: 'neck', at: [0, -0.255, 0.165] }, small: true },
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
      const t: Thing = THINGS[id], obj = models.spawn(t.model, tint ?? 0xffffff);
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
        M.makeTranslation(fit.neck.x + at[0], fit.neck.y + at[1], fit.neck.z + at[2]);
        put(w, 'spine_03', M.premultiply(fit.toBone.get('spine_03')!));
      } else if (p.on === 'chest') {
        Y.fromArray(UKE.neck).normalize(); Z.set(-0.12, 0.05, 1).addScaledVector(Y, -Y.dot(Z.set(-0.12, 0.05, 1))).normalize(); X.crossVectors(Y, Z);
        M.makeBasis(X, Y, Z).setPosition(...UKE.at);
        put(w, 'spine_03', M.premultiply(fit.toBone.get('spine_03')!));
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

  /** Lay the things held in two hands where the hands are now. Call after the character has been posed. */
  update(seatTop: number): void {
    const fit = this.fit, model = this.who.model;
    if (!fit || !model) return;
    let fresh = false;
    for (const w of this.things.values()) {
      const p = w.place;
      if (!w.obj.visible || (p.on !== 'both' && p.on !== 'open' && p.on !== 'lap' && !((p.on === 'fistR' || p.on === 'palmL') && p.level))) continue;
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

/** Everything a person will need in the course of their day: what they always wear and what they work with. */
export function thingsOf(p: { wear?: { id: ThingId; tint?: number }[]; day: { do: ActId }[] }): { id: ThingId; tint?: number }[] {
  const out = [...(p.wear ?? [])];
  for (const s of p.day) {
    const act: Act = ACTS[s.do];
    for (const id of [...(act.keep ?? []), ...act.steps.flatMap((x) => x.hold ?? [])]) if (!out.some((o) => o.id === id)) out.push({ id, tint: id === 'staff' ? 0xe8503a : undefined });
  }
  if (p.day.some((s) => s.do === 'serve')) out.push({ id: 'trayFull' });
  return out;
}
