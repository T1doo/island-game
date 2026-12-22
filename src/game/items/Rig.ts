import * as THREE from 'three';
import type { AttachPoint, Character } from '../../player/Character';
import { ITEMS, type ItemId } from './defs';
import { makeGlider, makeJetpack, makeRopeGun, makeWearable, type Jetpack } from './models';

type Rest = (bone: string) => THREE.Vector3 | null;

/**
 * A place on the character's body where things are worn. Children of `slot` are laid out in the character's
 * own axes (+X left, +Y up, +Z forward, metres) around the bone's position in the rest pose, whatever way the
 * bone itself happens to point, and follow the bone from then on. Survives body and outfit changes.
 */
class Mount {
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
  hatPirate: { where: 'head', pos: [0, 0.112, 0.012], rot: [-0.1, 0, 0], scale: 0.96 },
  crown: { where: 'head', pos: [0, 0.135, 0.008], rot: [-0.12, 0, 0] },
  lei: { where: 'back', pos: [0, 0.165, 0.0] },
  necklace: { where: 'back', pos: [0, 0.15, 0.0] },
  parrot: { where: 'back', pos: [-0.165, 0.2, -0.005], rot: [0, 0.35, 0] },
  shades: { where: 'head', pos: [0, 0.092, 0.094] },
  flower: { where: 'head', pos: [0.084, 0.095, 0.012] },
};

const HAND = new THREE.Vector3(), THUMB = new THREE.Vector3(), FINGERS = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion();

/** Everything from the chests that shows on the character: tool in hand, jetpack, glider, decorations. */
export class GearRig {
  private mounts = new Map<AttachPoint, Mount>();
  private hand: Mount;
  private gun = makeRopeGun();
  private jet: Jetpack = makeJetpack();
  readonly glider = makeGlider();
  private worn = new Map<ItemId, THREE.Group>();
  private gliderWant = false;
  private wing = { up: 0, open: 0, roll: 0, pitch: 0, pullL: 0, pullR: 0, t: 0, steer: new THREE.Vector2() };
  private brakes: { hand: 'L' | 'R'; toggle: THREE.Object3D; pulley: THREE.Vector3; line: THREE.Line | null }[] = [];
  private jetOn = false; private jetPower = 0;
  private parrotHead: THREE.Object3D | null = null;

  constructor(private character: Character) {
    // the gun lies along the forearm, thumb side up, grip in the palm
    this.hand = new Mount(character, 'handR', (rest) => {
      const wrist = rest('hand_r'), elbow = rest('lowerarm_r');
      const d = wrist && elbow ? wrist.clone().sub(elbow).normalize() : new THREE.Vector3(-1, 0, 0);
      const thumb = new THREE.Vector3(0, 0, 1).addScaledVector(d, -d.z).normalize();
      const side = new THREE.Vector3().crossVectors(thumb, d);                 // out of the palm
      const g = this.gun.group;
      g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, thumb, d));
      g.position.copy(d).multiplyScalar(0.09).addScaledVector(side, 0.012).addScaledVector(thumb, 0.045);
    });
    this.gun.group.visible = false;
    this.hand.slot.add(this.gun.group);
    this.jet.group.position.set(0, -0.03, -0.185);
    this.jet.group.visible = false;
    this.mount('back').slot.add(this.jet.group);
    // The glow of the flames is not part of the pack: `jetLight` goes straight into the scene and stays there, dark,
    // when the pack is off or the character is hidden. A light that appears or disappears makes three.js rebuild
    // every lit shader in the game, which froze the first take-off for a moment.
    this.jet.light.removeFromParent();
    this.glider.visible = false;
    this.glider.position.y = 1.22;
    character.root.add(this.glider);
    this.buildBrakes();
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

  /** The two toggles the pilot steers with, and the lines they pull on. A wing that brings its own (`brakeL`, `brakeR`) keeps them. */
  private buildBrakes(): void {
    for (const hand of ['L', 'R'] as const) {
      const s = hand === 'L' ? 1 : -1, own = this.glider.getObjectByName('brake' + hand), at = this.glider.getObjectByName('pulley' + hand);
      const pulley = at ? at.position.clone() : new THREE.Vector3(s * 0.37, 0.86, 0.04);
      if (own) { this.brakes.push({ hand, toggle: own, pulley, line: null }); continue; }
      const toggle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.11, 8), new THREE.MeshStandardMaterial({ color: 0xe8553a, roughness: 0.7 }));
      toggle.castShadow = true;
      const line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)), new THREE.LineBasicMaterial({ color: 0x3a4650, transparent: true, opacity: 0.75 }));
      line.frustumCulled = false;
      this.glider.add(toggle, line);
      this.brakes.push({ hand, toggle, pulley, line });
    }
  }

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
    const x = on ? w.steer.x : 0, y = on ? w.steer.y : 0;
    w.roll = to(w.roll, -0.16 * x, 2.2); w.pitch = to(w.pitch, y > 0.3 ? 0.16 : y < -0.3 ? -0.12 : 0, 2);
    w.pullR = to(w.pullR, 0.3 * Math.max(0, x), 5); w.pullL = to(w.pullL, 0.3 * Math.max(0, -x), 5);
    if (!g.visible) return;
    g.scale.set(0.12 + 0.88 * w.open, 0.55 + 0.45 * w.open, 0.45 + 0.55 * w.open);
    g.rotation.set(-1.5 * (1 - w.up) + w.pitch + Math.sin(time * 1.3) * 0.02 - 0.05, 0, w.roll + Math.sin(time * 0.9) * 0.025);
    if (!on) return;
    c.root.updateWorldMatrix(true, true);
    for (const b of this.brakes) {
      const pull = b.hand === 'L' ? w.pullL : w.pullR, at = c.hand(b.hand, HAND);
      if (pull > 0.005) { at.y -= pull; c.reach(b.hand, at); c.hand(b.hand, at); }
      c.handAxes(b.hand, THUMB, FINGERS);
      g.worldToLocal(at);
      g.getWorldQuaternion(Q).invert();
      b.toggle.position.copy(at);
      b.toggle.quaternion.setFromUnitVectors(UP, THUMB.applyQuaternion(Q).normalize());
      if (b.line) {
        const p = b.line.geometry.getAttribute('position') as THREE.BufferAttribute;
        p.setXYZ(0, b.pulley.x, b.pulley.y, b.pulley.z); p.setXYZ(1, at.x, at.y, at.z); p.needsUpdate = true;
      }
    }
    (g.userData.setBrakes as (() => void) | undefined)?.();
  }

  /** Put on exactly these decorations. */
  setWorn(ids: readonly ItemId[]): void {
    for (const [id, obj] of this.worn) obj.visible = ids.includes(id);
    this.parrotHead = ids.includes('parrot') ? this.worn.get('parrot')?.getObjectByName('head') ?? null : null;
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
    if (this.parrotHead) {      // the parrot looks about and bobs now and then
      const t = time * 0.7;
      this.parrotHead.rotation.set(Math.max(0, Math.sin(t * 2.3) - 0.8) * 1.2, Math.sin(t) * 0.5 + Math.sin(t * 2.7) * 0.2, 0);
    }
  }
}
