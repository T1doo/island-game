import * as THREE from 'three';
import type { AttachPoint, Character } from '../../player/Character';
import { ITEMS, type ItemId } from './defs';
import * as held from '../held';
import { makeGlider, makeJetpack, makeRopeGun, makeWearable, type Jetpack } from './models';

type Rest = (bone: string) => THREE.Vector3 | null;

/**
 * A place on the character's body where things are worn. Children of `slot` are laid out in the character's
 * own axes (+X left, +Y up, +Z forward, metres) around the bone's position in the rest pose, whatever way the
 * bone itself happens to point, and follow the bone from then on. Survives body and outfit changes.
 */
export class Mount {
  readonly slot = new THREE.Group();
  private bone: THREE.Object3D | null = null;

  constructor(private character: Character, where: AttachPoint, private arrange?: (rest: Rest, slot: THREE.Group) => void) {
    this.slot.matrixAutoUpdate = false;
    character.attach(this.slot, where);
  }

  /** Re-fit after the character model was (re)built. Cheap when nothing changed. */
  update(): void {
    if (this.slot.parent === this.bone) return;
    this.bone = this.slot.parent;
    if (!this.bone) return;
    let skeleton: THREE.Skeleton | null = null;
    this.character.root.traverse((o) => { const m = o as THREE.SkinnedMesh; if (!skeleton && m.isSkinnedMesh) skeleton = m.skeleton; });
    const sk = skeleton as THREE.Skeleton | null;
    const index = sk ? sk.bones.indexOf(this.bone as THREE.Bone) : -1;
    if (!sk || index < 0) return;
    const rest: Rest = (name) => {
      const i = sk.bones.findIndex((b) => b.name === name);
      return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[i]).invert());
    };
    const origin = rest(this.bone.name)!;
    this.slot.matrix.copy(sk.boneInverses[index]).multiply(new THREE.Matrix4().makeTranslation(origin.x, origin.y, origin.z));
    this.slot.matrixWorldNeedsUpdate = true;
    this.arrange?.(rest, this.slot);
  }
}

/** Offsets of each decoration from its bone, in the character's axes. */
const WEAR_AT: Record<string, { where: AttachPoint; pos: [number, number, number]; rot?: [number, number, number]; scale?: number }> = {
  hatPirate: { where: 'head', pos: [0, 0.134, 0.006], rot: [-0.12, 0, 0], scale: 1.07 },
  hatExplorer: { where: 'head', pos: [0, 0.140, -0.002], rot: [-0.20, 0, 0], scale: 1.06 },
  featherBand: { where: 'head', pos: [0, 0.132, 0.004], rot: [-0.12, 0, 0], scale: 1.0 },
  goggles: { where: 'head', pos: [0, 0.092, 0] },
  toothNecklace: { where: 'back', pos: [0, 0.15, 0.0] },
  crown: { where: 'head', pos: [0, 0.146, 0.004], rot: [-0.12, 0, 0], scale: 1.22 },
  lei: { where: 'back', pos: [0, 0.165, 0.0] },
  necklace: { where: 'back', pos: [0, 0.15, 0.0] },
  parrot: { where: 'back', pos: [-0.185, 0.197, -0.012] },
  shades: { where: 'head', pos: [0, 0.092, 0.094] },
  eyepatch: { where: 'head', pos: [0, 0.092, 0] },
  flower: { where: 'head', pos: [0.084, 0.095, 0.012] },
  hatDouli: { where: 'head', pos: [0, 0.165, 0.004], rot: [-0.12, 0, 0], scale: 1.09 },
  scarfIndigo: { where: 'back', pos: [0, 0.165, 0.0] },
  glassesRound: { where: 'head', pos: [0, 0.092, 0.107] },
  pinCamellia: { where: 'head', pos: [0.084, 0.095, 0.012] },
};

const HAND = new THREE.Vector3(), THUMB = new THREE.Vector3(), FINGERS = new THREE.Vector3(), UP = new THREE.Vector3(), Q = new THREE.Quaternion(), M4 = new THREE.Matrix4();

/** Everything from the chests that shows on the character: tool in hand, jetpack, glider, decorations. */
export class GearRig {
  private mounts = new Map<AttachPoint, Mount>();
  private hand: Mount;
  private gun = makeRopeGun();
  private jet: Jetpack = makeJetpack();
  readonly glider = makeGlider();
  /** What the pilot sits in: the seat goes with the hips, the straps with the chest. */
  private harness = [held.make('harnessSeat'), held.make('harnessBack')];
  private worn = new Map<ItemId, THREE.Group>();
  private gliderWant = false;
  private wing = { up: 0, open: 0, roll: 0, pitch: 0, pullL: 0, pullR: 0, t: 0, steer: new THREE.Vector2() };
  private pulleys = { L: this.glider.at('pulleyL').position, R: this.glider.at('pulleyR').position };
  private jetOn = false; private jetPower = 0;

  constructor(private character: Character) {
    // the gun lies along the forearm, thumb side up, grip in the palm
    this.hand = new Mount(character, 'handR', (rest) => {
      const wrist = rest('hand_r'), elbow = rest('lowerarm_r');
      const d = wrist && elbow ? wrist.clone().sub(elbow).normalize() : new THREE.Vector3(-1, 0, 0);
      const thumb = new THREE.Vector3(0, 0, 1).addScaledVector(d, -d.z).normalize();
      const side = new THREE.Vector3().crossVectors(thumb, d);                 // out of the palm
      const g = this.gun.group;
      g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, thumb, d));
      g.position.copy(d).multiplyScalar(0.085).addScaledVector(side, 0.03);
    });
    this.gun.group.visible = false;
    this.hand.slot.add(this.gun.group);
    this.jet.group.visible = false;
    this.mount('back').slot.add(this.jet.group);
    // The glow of the flames is not part of the pack: `jetLight` goes straight into the scene and stays there, dark,
    // when the pack is off or the character is hidden. A light that appears or disappears makes three.js rebuild
    // every lit shader in the game, which froze the first take-off for a moment.
    this.jet.light.removeFromParent();
    this.glider.visible = false;
    this.mount('hips').slot.add(this.harness[0]); this.mount('back').slot.add(this.harness[1]);
    for (const h of this.harness) h.visible = false;
    character.root.add(this.glider);
    this.buildWearables();
  }

  /** The glow under the jetpack. Add it to the scene once; it is never hidden. */
  get jetLight(): THREE.PointLight { return this.jet.light; }

  private mount(where: AttachPoint): Mount {
    let m = this.mounts.get(where);
    if (!m) { m = new Mount(this.character, where); this.mounts.set(where, m); }
    return m;
  }

  /** Show the tool that is held (only the rope gun has a model). */
  setHand(id: ItemId | null): void { this.gun.group.visible = id === 'ropegun'; }
  /** Hide the loaded hook while it is flying on the rope. */
  setHookLoaded(on: boolean): void { this.gun.hook.visible = on; }
  /** Where the rope leaves the gun, in world space. */
  muzzle(out: THREE.Vector3): THREE.Vector3 {
    if (!this.gun.group.visible || !this.gun.group.parent?.parent) { this.character.root.getWorldPosition(out); out.y += 1.25; return out; }
    return this.gun.muzzle.getWorldPosition(out);
  }

  setJetpack(on: boolean, power = 0): void { this.jetOn = on; this.jetPower = power; }
  /** `time` is how long it has been open, `steer` what the pilot does with the toggles (see `Player.steer`). */
  setGlider(open: boolean, time: number, steer: THREE.Vector2): void { this.gliderWant = open; this.wing.t = time; this.wing.steer.copy(steer); }

  /**
   * The paraglider: it comes up from behind the pilot, fills from the middle outwards, swings a little past the top and
   * settles; in a turn it banks ahead of the body, it dives forward for speed and hangs back on the brakes, and when it is
   * let go it falls back and folds. The pilot's hands stay on the toggles.
   */
  private fly(dt: number, time: number): void {
    const w = this.wing, g = this.glider, c = this.character, on = this.gliderWant;
    const to = (v: number, want: number, rate: number) => v + (want - v) * (1 - Math.exp(-dt * rate));
    if (on) {
      const t = w.t / 0.85, u = THREE.MathUtils.clamp(t, 0, 1);
      w.up = u < 1 ? 1.06 * Math.sin(u * Math.PI / 2) ** 1.4 : 1 + 0.06 * Math.exp(-(t - 1) * 2.4) * Math.cos((t - 1) * 5);
      w.open = THREE.MathUtils.smoothstep(w.t, 0.18, 0.95);
    } else { w.up = to(w.up, 0, 4.5); w.open = to(w.open, 0, 6); }
    g.visible = on || w.open > 0.03;
    for (const h of this.harness) h.visible = g.visible;
    const x = on ? w.steer.x : 0, y = on ? w.steer.y : 0;
    w.roll = to(w.roll, -0.16 * x, 2.2); w.pitch = to(w.pitch, y > 0.3 ? 0.16 : y < -0.3 ? -0.12 : 0, 2);
    w.pullR = to(w.pullR, 0.3 * Math.max(0, x), 5); w.pullL = to(w.pullL, 0.3 * Math.max(0, -x), 5);
    if (!g.visible) return;
    // the wing hangs on the two carabiners of the harness, wherever the hips carry them
    c.root.updateWorldMatrix(true, true);
    c.root.worldToLocal(this.harness[0].localToWorld(g.position.set(0, 0.215, 0.01)));
    g.scale.set(0.12 + 0.88 * w.open, 0.55 + 0.45 * w.open, 0.45 + 0.55 * w.open);
    g.rotation.set(-1.5 * (1 - w.up) + w.pitch + Math.sin(time * 1.3) * 0.02 - 0.05, 0, w.roll + Math.sin(time * 0.9) * 0.025);
    if (!on) return;
    c.root.updateWorldMatrix(true, true);
    for (const hand of ['L', 'R'] as const) {
      const pull = hand === 'L' ? w.pullL : w.pullR, at = c.hand(hand, HAND), toggle = hand === 'L' ? g.brakeL : g.brakeR;
      if (pull > 0.005) { at.y -= pull; c.reach(hand, at); c.hand(hand, at); }
      c.handAxes(hand, THUMB, FINGERS);
      g.worldToLocal(at);
      toggle.position.copy(at);
      // the bar lies in the fist, the loop above it runs up to the pulley
      const bar = THUMB.applyQuaternion(g.getWorldQuaternion(Q).invert()).normalize(), up = UP.copy(this.pulleys[hand]).sub(at);
      up.addScaledVector(bar, -up.dot(bar)).normalize();
      toggle.quaternion.setFromRotationMatrix(M4.makeBasis(bar, up, FINGERS.crossVectors(bar, up)));
    }
    g.setBrakes();
  }

  /** Where a parrot sits: shown while the player's own is with them. The bird itself lives in src/fauna. */
  get shoulder(): THREE.Object3D { return this.worn.get('parrot')!; }

  /** Put on exactly these decorations. */
  setWorn(ids: readonly ItemId[]): void {
    for (const [id, obj] of this.worn) obj.visible = ids.includes(id);
  }

  /** Every decoration is built and attached up front (hidden), so putting one on never has to build or compile anything. */
  private buildWearables(): void {
    for (const id of Object.keys(WEAR_AT) as ItemId[]) {
      const at = WEAR_AT[id], obj = ITEMS[id]?.kind === 'wear' ? makeWearable(id) : null;
      if (!at || !obj) continue;
      obj.position.set(...at.pos);
      if (at.rot) obj.rotation.set(...at.rot);
      if (at.scale) obj.scale.setScalar(at.scale);
      obj.visible = false;
      if (ITEMS[id].wear === 'head') obj.userData.hat = true;
      this.mount(at.where).slot.add(obj);
      this.worn.set(id, obj);
    }
  }

  update(dt: number, time: number): void {
    this.hand.update();
    for (const m of this.mounts.values()) m.update();
    this.fly(dt, time);
    const jet = this.jet;
    jet.group.visible = this.jetOn;
    if (this.jetOn) {
      const mat = jet.flames[0].material as THREE.ShaderMaterial;
      mat.uniforms.uPower.value += (this.jetPower - mat.uniforms.uPower.value) * (1 - Math.exp(-dt * 8));
      mat.uniforms.uTime.value = time;
      for (const f of jet.flames) f.visible = true;
      // below the flame tips, well clear of the legs: a light a few centimetres from a surface gives glints too bright for the frame buffer
      jet.group.getWorldPosition(jet.light.position).y -= 0.85;
      jet.light.intensity = (0.5 + 1.5 * mat.uniforms.uPower.value) * (0.85 + 0.15 * Math.sin(time * 37));
    } else jet.light.intensity = 0;
  }
}
