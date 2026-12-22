import type { Offer as Prompted } from '../Interact';
import * as THREE from 'three';
import type { Input } from '../../core/Input';
import { saveLook } from '../../player/character/looks';
import { CUES } from '../../player/Character';
import { STEEP_ENTER, type Player } from '../../player/Player';
import type { Contact } from '../../player/Touch';
import type { World } from '../../world/World';
import type { Tree, Trees } from '../Trees';
import type { Chest, Chests } from './Chests';
import { ITEMS, type ItemId } from './defs';
import type { Inventory } from './Inventory';
import { makeHammer, makeHook, makePiton, Rope } from './models';
import { GearRig } from './Rig';

const RANGE = 48;            // how far the rope gun reaches, metres from the player
const PITON_RANGE = 95;      // a piton can be hooked from much further away
const HOOK_SPEED = 120;

interface Target { point: THREE.Vector3; feet: THREE.Vector3; dist: number; kind: 'rock' | 'ground' | 'piton' | 'tree'; tree?: Tree; ok: boolean; blocked?: boolean }
interface Piton { pos: THREE.Vector3; normal: THREE.Vector3; mesh: THREE.Group }
/** A piton on its way into the rock. `off` is where the rock really is, against where the clip expects it. */
interface Driving { t: number; pos: THREE.Vector3; normal: THREE.Vector3; off: THREE.Vector3; hits: number }
const smooth = (t: number) => { t = THREE.MathUtils.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const M4 = new THREE.Matrix4();
/** The way up along a rock face with this normal. */
const upAlong = (n: THREE.Vector3, out: THREE.Vector3) => { out.set(0, 1, 0).addScaledVector(n, -n.y); return out.lengthSq() < 1e-4 ? out.set(0, 0, -1).addScaledVector(n, n.z).normalize() : out.normalize(); };
type Offer = (text: string, fn: () => void) => void;

/**
 * What the things from the chests do: the rope gun pulls the player to where it was aimed, pitons give a place
 * to rest on a rock face, the glider and the jetpack carry the player through the air, decorations are worn.
 */
export class Gear {
  /** Ropes, pitons and the flying hook live here, in world space. */
  readonly group = new THREE.Group();
  readonly rig: GearRig;
  /** For the HUD. */
  crosshair = { show: false, ok: false, label: '' };
  onNotice: (text: string) => void = () => {};
  onSound: (name: 'fire' | 'hit' | 'piton' | 'glider' | 'jet' | 'open' | 'loot') => void = () => {};
  onFound: (id: ItemId, n: number) => void = () => {};

  private rope = new Rope();
  private hook = makeHook();
  private phase: 'idle' | 'fly' | 'pull' | 'retract' = 'idle';
  private phaseT = 0;
  private hookPos = new THREE.Vector3();
  private shot: Target | null = null;
  private target: Target | null = null;
  private pitons: Piton[] = [];
  private pitonRope = new Rope(0.011); private pitonRope2 = new Rope(0.011);      // piton to fist, fist to harness
  private spare = new THREE.Group();          // the piton in the left hand, then being hammered in
  private hammer = makeHammer();
  private driving: Driving | null = null;
  private hangT = 0;
  private back = new THREE.Vector3();         // where to stand on the rock again after a rest
  private hanging: Piton | null = null;
  private wasFlying = false;
  private tmp = new THREE.Vector3(); private tmp2 = new THREE.Vector3(); private n = new THREE.Vector3();
  private dir = new THREE.Vector3(); private muzzle = new THREE.Vector3();

  constructor(private player: Player, private world: World, private trees: Trees, private chests: Chests, readonly inventory: Inventory) {
    this.rig = new GearRig(player.character);
    this.hook.visible = false;
    // in the hand the piton points the way the thumb does: its own way into the rock is -Z
    const inHand = makePiton(); inHand.rotation.x = Math.PI / 2;
    this.spare.add(inHand); this.spare.visible = this.hammer.visible = false;
    this.group.add(this.rope.mesh, this.pitonRope.mesh, this.pitonRope2.mesh, this.hook, this.rig.jetLight, this.spare, this.hammer);
    player.onZipEnd = (arrived) => this.zipEnded(arrived);
    chests.onLoot = (c) => this.loot(c);
    this.catchUp();
    inventory.onChange(() => this.sync());
    this.sync();
  }

  /** Bring the world in line with the inventory: worn decorations, gloves, pitons in the rock. */
  private sync(): void {
    const inv = this.inventory, p = this.player;
    this.rig.setWorn(inv.worn);
    this.rig.setHand(inv.hand);
    p.climbBoost = inv.has('gloves') ? 1.5 : 1;
    p.swimBoost = inv.has('fins') ? 1.4 : 1;
    const saved = inv.pitons;
    if (saved.length / 6 !== this.pitons.length) {
      for (const pt of this.pitons) pt.mesh.removeFromParent();
      this.pitons = [];
      for (let i = 0; i < saved.length; i += 6) this.addPitonMesh(new THREE.Vector3(saved[i], saved[i + 1], saved[i + 2]), new THREE.Vector3(saved[i + 3], saved[i + 4], saved[i + 5]));
    }
    // a chest hat and an ordinary hat cannot be worn together: putting one on takes the other off
    const head = inv.wornIn('head');
    if (head && head !== this.lastHead && p.character.look.hat !== 'none') { void p.character.setLook({ hat: 'none' }); saveLook(p.character.look); }
    this.lastHead = head;
    // under a hat with a closed crown the hair lies flat
    const covered = !!head && !!ITEMS[head].closed;
    if (!!p.character.look.covered !== covered || !!p.character.look.pinned !== covered) void p.character.setLook({ covered, pinned: covered });
  }
  private lastHead: ItemId | null = null;

  /** Chests that were opened before a find was put into them hand it out now. */
  private catchUp(): void {
    const inv = this.inventory;
    for (const c of this.chests.list) if (c.opened) for (const [id] of c.def.loot) if (id !== 'coin' && !inv.known(id)) { inv.add(id, 1); this.late.push(id); }
  }
  /** What `catchUp` gave, for a message once the game is running. */
  private late: ItemId[] = [];
  private lateT = 4;

  private addPitonMesh(pos: THREE.Vector3, normal: THREE.Vector3): Piton {
    const mesh = makePiton();
    mesh.position.copy(pos);
    // out of the rock, the carabiner hanging down
    const up = upAlong(normal, new THREE.Vector3());
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, normal), up, normal));
    this.group.add(mesh);
    const piton = { pos, normal, mesh };
    this.pitons.push(piton);
    return piton;
  }

  // ---------------------------------------------------------------- chests

  private loot(chest: Chest): void {
    const inv = this.inventory;
    for (const [id, n] of chest.def.loot) {
      const first = !inv.known(id);
      inv.add(id, n);
      if (ITEMS[id].kind === 'wear') inv.wear(id, true);
      if (id === 'ropegun' && first && !inv.hand) inv.setHand('ropegun');
      this.onFound(id, n);
    }
    this.onSound('loot');
    this.player.gesture('cheer', 1.3);
  }

  /** The E prompt at a closed chest (an `Interact` provider). */
  chestOffer(): Prompted | null {
    const p = this.player, pos = p.pos, chest = this.chests.nearest(pos);
    return chest && {
      text: '打开宝箱', at: (out) => { out.set(0, 0.1, 0.5); chest.lid.localToWorld(out); },
      act: () => {
        p.yaw = Math.atan2(chest.x - pos.x, chest.z - pos.z);
        p.gesture('interact', 0.9);
        this.chests.open(chest);
        this.onSound('open');
        this.liftLid(chest);
      },
    };
  }

  /** Both hands under the edge of the lid: up it goes, the last bit by itself, and the right hand dips in for what is there. */
  private liftLid(chest: Chest): void {
    const p = this.player, { lid, root } = chest;
    // (the chest's front is its +Z; its left is on the right of whoever stands before it)
    const lift = (side: number, until: number) => (c: Contact): boolean => {
      if (chest.open > until) return false;
      lid.updateWorldMatrix(true, false);
      lid.localToWorld(c.at.set(side * 0.2, -0.015, 0.53));
      c.into.set(0, 1, -0.35).transformDirection(lid.matrixWorld); c.fingers.set(-side * 0.25, 0.35, -1).transformDirection(lid.matrixWorld);
      c.curl = 0.42;
      return true;
    };
    p.touch.approach(chest.x, chest.z, 0.92);
    const left = lift(-1, 0.72), right = lift(1, 0.5);
    p.touch.start({
      seconds: 1.15, glance: true, bow: p.character.headless ? 0.4 : 0.8,
      L: (_t, c) => left(c),
      R: (t, c) => {
        if (chest.t >= 0 && right(c)) return true;
        const k = THREE.MathUtils.smoothstep(t, 0.5, 0.78), up = THREE.MathUtils.smoothstep(t, 0.86, 1.1);
        root.updateWorldMatrix(true, false);
        root.localToWorld(c.at.set(0.08, 0.62 - 0.2 * k + 0.25 * up, 0.12 + 0.2 * up));
        c.into.set(0, -1, 0); c.fingers.set(0, -0.25, -1).transformDirection(root.matrixWorld);
        c.curl = 0.2 + 0.5 * THREE.MathUtils.smoothstep(t, 0.76, 0.88);
        return true;
      },
    });
  }

  /** Prompts and hints of the tools themselves (an `Interact` overlay). */
  offers(offer: Offer, hint: (text: string) => void): void {
    const p = this.player;
    if (this.driving) hint('正在钉岩钉…');
    else if (p.state === 'wall') {
      const near = this.nearPiton(1.9);
      if (near) offer('挂在岩钉上休息', () => this.hang(near));
      else if (this.inventory.hand === 'piton' && this.inventory.count('piton') > 0) hint('攀爬中 · 按 F 或鼠标左键钉入岩钉 · 空格 向上蹬 · C 松手');
    }
    if (p.state === 'zip') hint('空格 松开绳子');
    else if (p.state === 'fly') hint('W A S D 飞行 · 空格 上升 · C 下降 · Shift 加速 · J 关闭喷气背包');
    else if (p.gliding) hint('W 俯冲加速 · S 拉起减速 · A D 转向 · G 收伞');
    else if (this.hanging && p.state === 'pose') {
      hint('挂在岩钉上休息 · 按移动键继续攀爬 · R 收回岩钉');
    }
  }

  // ---------------------------------------------------------------- per frame

  update(dt: number, input: Input | null, camera: THREE.Camera): void {
    const p = this.player, inv = this.inventory;
    const free = !!input && !p.frozen;
    if (free && this.late.length && (this.lateT -= dt) < 0) {
      this.onNotice(`以前打开过的宝箱里又多了${this.late.length > 3 ? ` ${this.late.length} 件新东西` : this.late.map((id) => ITEMS[id].name).join('、')}，已经放进背包`);
      this.late.length = 0;
    }
    if (free && input) {
      if (input.hit('Digit3') || input.hit('Numpad3')) this.pick('ropegun');
      if (input.hit('Digit4') || input.hit('Numpad4')) this.pick('piton');
      if (input.hit('KeyG')) this.toggleGlider();
      if (input.hit('KeyJ')) this.toggleJetpack();
      if (input.hit('KeyR') && this.hanging && p.state === 'pose') this.takePiton(this.hanging);
    }

    // ---- rope gun
    const canAim = inv.hand === 'ropegun' && this.phase === 'idle' && !this.world.under?.active && (p.state === 'ground' || p.state === 'air' || p.state === 'wall' || p.state === 'tree' || p.state === 'fly') && !p.busy;
    this.target = canAim ? this.aim(camera) : null;
    if (this.target?.ok && !this.way(this.target.feet)) { this.target.ok = false; this.target.blocked = true; }
    this.crosshair.show = canAim && free;
    this.crosshair.ok = !!this.target?.ok;
    this.crosshair.label = !this.target ? '' : this.target.blocked ? '被挡住了' : !this.target.ok ? '太远了' : `${this.target.kind === 'piton' ? '岩钉 · ' : this.target.kind === 'tree' ? '树干 · ' : ''}${Math.round(this.target.dist)} 米`;
    if (free && input && (input.hit('KeyF') || input.hit('Mouse0'))) this.use();

    this.rig.muzzle(this.muzzle);
    if (this.phase === 'fly' && this.shot) {
      const to = this.shot.point, d = this.hookPos.distanceTo(to), step = HOOK_SPEED * dt;
      if (d <= step) {
        this.hookPos.copy(to);
        this.phase = 'pull'; this.phaseT = 0;
        this.onSound('hit');
        if (p.state === 'fly') p.stopFlying();
        p.startZip(this.shot.feet);
      } else this.hookPos.addScaledVector(this.tmp.subVectors(to, this.hookPos).normalize(), step);
      this.rope.set(this.muzzle, this.hookPos, Math.min(0.5, d * 0.02));
    } else if (this.phase === 'pull') {
      this.rope.set(this.muzzle, this.hookPos, 0);
      if (p.state !== 'zip') this.zipEnded(false);
    } else if (this.phase === 'retract') {
      this.phaseT += dt;
      const k = this.phaseT / 0.16;
      if (k >= 1) { this.phase = 'idle'; this.rope.hide(); this.hook.visible = false; this.rig.setHookLoaded(true); }
      else { this.hookPos.lerp(this.muzzle, k); this.rope.set(this.muzzle, this.hookPos, 0.1); }
    }
    if (this.phase !== 'idle') {
      this.hook.visible = true;
      this.hook.position.copy(this.hookPos);
      this.tmp.subVectors(this.hookPos, this.muzzle);
      if (this.tmp.lengthSq() > 1e-4) this.hook.quaternion.setFromUnitVectors(this.tmp2.set(0, 0, 1), this.tmp.normalize());
    }

    // ---- glider and jetpack
    if (p.gliding && !this.wasGliding) this.onSound('glider');
    this.wasGliding = p.gliding;
    this.rig.setGlider(p.gliding, p.glideTime, p.steer);
    const flying = p.state === 'fly';
    if (flying && input) {
      const up = input.down('Space') ? 1 : 0;
      this.rig.setJetpack(true, THREE.MathUtils.clamp(0.35 + up * 0.5 + p.speed / 40 + Math.max(0, p.vel.y) / 20, 0, 1));
    } else this.rig.setJetpack(flying, 0.4);
    if (flying !== this.wasFlying) { this.wasFlying = flying; if (flying) this.onSound('jet'); }
  }

  /** Once a frame after the player has moved: whatever has to meet the character's hands and feet in this very frame. */
  follow(dt: number, time: number): void {
    if (this.driving) this.drive(dt);
    if (this.hanging) this.rest(dt, time);
    this.rig.update(dt, time);
  }
  private wasGliding = false;

  /** True while the player hangs on a piton. */
  get resting(): boolean { return !!this.hanging && this.player.state === 'pose'; }

  private pick(id: ItemId): void {
    if (!this.inventory.known(id)) { this.onNotice(`还没有找到${ITEMS[id].name}，去岛上的宝箱里找找`); return; }
    this.inventory.setHand(id);
  }

  private use(): void {
    const inv = this.inventory, p = this.player;
    if (inv.hand === 'ropegun') {
      if (this.phase !== 'idle' || !this.crosshair.show) return;
      if (!this.target) { this.onNotice('准星对着岩壁、石头或树干再发射'); return; }
      if (this.target.blocked) { this.onNotice('中间有东西挡着，换个角度再试'); return; }
      if (!this.target.ok) { this.onNotice('太远了，绳子够不着'); return; }
      this.shot = this.target;
      this.phase = 'fly';
      this.hookPos.copy(this.muzzle);
      this.rig.setHookLoaded(false);
      if (p.state === 'ground') { p.yaw = Math.atan2(this.shot.point.x - p.pos.x, this.shot.point.z - p.pos.z); p.gesture('aim', Math.min(0.6, this.shot.dist / HOOK_SPEED + 0.12)); }
      this.onSound('fire');
    } else if (inv.hand === 'piton') {
      if (p.state !== 'wall') { this.onNotice('要先爬到岩壁上，才能钉岩钉'); return; }
      this.placePiton();
    }
  }

  // ---------------------------------------------------------------- rope gun

  /** What the middle of the screen points at: rock, ground, a tree trunk or a piton left in the wall. */
  private aim(camera: THREE.Camera): Target | null {
    const w = this.world, p = this.player, o = camera.position, d = camera.getWorldDirection(this.dir);
    const chest = this.tmp.set(p.pos.x, p.pos.y + 1.2, p.pos.z);
    const t0 = Math.max(0.5, chest.clone().sub(o).dot(d));
    // pitons first: they pull the aim towards themselves from a long way off
    let best: Target | null = null, bestOff = Infinity;
    for (const pt of this.pitons) {
      const rel = this.tmp2.subVectors(pt.pos, o), along = rel.dot(d);
      if (along < t0) continue;
      const off = Math.sqrt(Math.max(0, rel.lengthSq() - along * along)), dist = pt.pos.distanceTo(chest);
      if (off > 0.5 + along * 0.035 || dist > PITON_RANGE || dist < 3) continue;
      if (off < bestOff) {
        bestOff = off;
        const feet = this.below(pt.pos, pt.normal, 1.35);
        best = { point: pt.pos.clone().addScaledVector(pt.normal, 0.06), feet, dist, kind: 'piton', ok: true };
      }
    }
    if (best && this.clear(o, best.point)) return best;

    let prev = t0;
    for (let t = t0 + 0.6, i = 0; t < t0 + RANGE + 14; t += 0.6, i++) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (i % 2 === 0) {
        const tree = this.trees.nearest(x, z, 0.3, (type) => type !== 'banana');
        if (tree && tree.top > 2.5 && y > tree.baseY + 1.2 && y < tree.baseY + tree.top + 1.6) {
          const h = THREE.MathUtils.clamp(y - tree.baseY - 0.6, 0.4, tree.top);
          const r = tree.trunkAt(h + 0.75, this.tmp2), c = this.tmp2.clone();
          const ang = Math.atan2(p.pos.z - c.z, p.pos.x - c.x);
          const feet = new THREE.Vector3(c.x + Math.cos(ang) * (r + 0.2), tree.baseY + h, c.z + Math.sin(ang) * (r + 0.2));
          const point = new THREE.Vector3(c.x + Math.cos(ang) * r, tree.baseY + h + 1.5, c.z + Math.sin(ang) * r);
          const dist = point.distanceTo(chest);
          return { point, feet, dist, kind: 'tree', tree, ok: dist <= RANGE && dist > 3 };
        }
      }
      const surf = Math.max(w.heightAt(x, z), w.solidTopAt(x, z, true));
      if (y < surf) {
        let a = prev, b = t;
        for (let k = 0; k < 7; k++) { const m = (a + b) / 2, mx = o.x + d.x * m, mz = o.z + d.z * m; if (o.y + d.y * m < Math.max(w.heightAt(mx, mz), w.solidTopAt(mx, mz, true))) b = m; else a = m; }
        const hx = o.x + d.x * b, hz = o.z + d.z * b, ground = w.heightAt(hx, hz), top = w.solidTopAt(hx, hz, true);
        const onRock = top > ground + 0.05, hy = Math.max(ground, top);
        const point = new THREE.Vector3(hx, hy, hz), dist = point.distanceTo(chest);
        if (hy < w.waterAt(hx, hz, 0) - 0.3) return null;                   // the sea floor is no place for a hook
        const steep = !onRock && w.steepAt(hx, hz) < STEEP_ENTER;
        w.normalAt(hx, hz, this.n);
        const feet = steep ? this.below(point, this.n, 1.3) : point.clone();
        return { point: point.clone().addScaledVector(steep ? this.n : this.tmp2.set(0, 1, 0), 0.05), feet, dist, kind: steep || onRock ? 'rock' : 'ground', ok: dist <= RANGE && dist > 3 };
      }
      prev = t;
    }
    return null;
  }

  /** The point on the rock face `down` metres below `at`, measured along the face. */
  private below(at: THREE.Vector3, normal: THREE.Vector3, down: number): THREE.Vector3 {
    const nl = Math.hypot(normal.x, normal.z);
    if (nl < 0.05) return at.clone();
    const x = at.x + (normal.x / nl) * normal.y * down, z = at.z + (normal.z / nl) * normal.y * down;
    return new THREE.Vector3(x, this.world.heightAt(x, z), z);
  }

  /** True when nothing stands between the eye and a point. */
  private clear(from: THREE.Vector3, to: THREE.Vector3): boolean {
    const w = this.world, n = Math.ceil(from.distanceTo(to) / 0.8);
    for (let i = 1; i < n - 1; i++) {
      const u = i / n, x = from.x + (to.x - from.x) * u, z = from.z + (to.z - from.z) * u;
      if (from.y + (to.y - from.y) * u < w.heightAt(x, z) - 0.15) return false;
    }
    return true;
  }

  /** True when a body can be reeled in to `feet` without going through a wall, a roof, a post or a floor. */
  private way(feet: THREE.Vector3): boolean {
    const w = this.world, a = this.player.pos, d = a.distanceTo(feet), n = Math.ceil(d / 0.4);
    for (let i = 1; i < n; i++) {
      const u = i / n;
      if (u * d > d - 0.9) break;                                  // the thing the hook holds on to
      const x = a.x + (feet.x - a.x) * u, z = a.z + (feet.z - a.z) * u;
      const y = Math.max(a.y + (feet.y - a.y) * u, w.heightAt(x, z));
      if (w.insideBuilt(x, z, 0.25, y + 0.45, y + 1.6) > 0.05) return false;
    }
    return true;
  }

  private zipEnded(arrived: boolean): void {
    if (this.phase !== 'pull') return;
    const shot = this.shot, p = this.player;
    this.phase = 'retract'; this.phaseT = 0;
    if (arrived && shot?.kind === 'tree' && shot.tree) p.startClimb(shot.tree);
    this.shot = null;
  }

  // ---------------------------------------------------------------- pitons

  private nearPiton(reach: number): Piton | null {
    const p = this.player.pos;
    let best: Piton | null = null, bd = reach;
    for (const pt of this.pitons) {
      const d = Math.hypot(pt.pos.x - p.x, pt.pos.y - (p.y + 1.3), pt.pos.z - p.z);
      if (d < bd) { bd = d; best = pt; }
    }
    return best;
  }

  /** Start hammering a piton in at arm's reach. The clip `pitonDrive` does the work; `drive` moves the piton and the hammer. */
  private placePiton(): void {
    const p = this.player, inv = this.inventory, cue = CUES.pitonDrive.at;
    if (this.driving) return;
    if (inv.count('piton') <= 0) { this.onNotice('岩钉用完了。宝箱里还有，挂在岩钉上按 R 也能收回来'); return; }
    if (this.nearPiton(2.4)) { this.onNotice('这里已经有一枚岩钉了'); return; }
    // where the clip puts it, a little above the head and 0.2 m in front of the feet, and the rock that is really there
    const c = p.character, k = c.scale, root = c.root;
    root.updateWorldMatrix(true, false);
    const want = root.localToWorld(new THREE.Vector3(0, cue.height * k, 0.2 * k)), into = new THREE.Vector3(0, 0, 1).applyQuaternion(root.quaternion);
    const pos = this.rockAlong(want, into, 0.5, 0.6);
    if (!pos) { this.onNotice('这里的岩石钉不进去，换个地方试试'); return; }
    const normal = this.world.climbNormalAt(pos.x, pos.z, new THREE.Vector3());
    this.driving = { t: 0, pos, normal, off: new THREE.Vector3().subVectors(pos, want).clampLength(0, 0.28), hits: 0 };
    p.gesture('pitonDrive', CUES.pitonDrive.length);
  }

  /** The rock's surface on a line through `at` along `dir`, from `before` metres in front of it to `after` behind; null when there is none. */
  private rockAlong(at: THREE.Vector3, dir: THREE.Vector3, before: number, after: number): THREE.Vector3 | null {
    const w = this.world, q = new THREE.Vector3(), inside = (s: number) => { q.copy(at).addScaledVector(dir, s); return w.climbAt(q.x, q.z) > q.y; };
    if (inside(-before)) return null;
    for (let s = -before + 0.05; s <= after; s += 0.05) if (inside(s)) {
      let a = s - 0.05, b = s;
      for (let i = 0; i < 7; i++) { const m = (a + b) / 2; if (inside(m)) b = m; else a = m; }
      return q.copy(at).addScaledVector(dir, b).clone();
    }
    return null;
  }

  private drive(dt: number): void {
    const d = this.driving!, p = this.player, c = p.character, cue = CUES.pitonDrive.at, inv = this.inventory;
    d.t += dt;
    const t = d.t, done = t > CUES.pitonDrive.length;
    if (p.state !== 'wall' || done) {
      this.driving = null; this.spare.visible = this.hammer.visible = false;
      for (const o of [this.spare, this.hammer]) { c.detach(o); this.group.add(o); }
      return;
    }
    // the hands follow the real rock
    const near = (a: number, b: number, e: number, f: number) => smooth((t - a) / (b - a)) * (1 - smooth((t - e) / (f - e)));
    c.reach('L', c.hand('L', this.tmp).addScaledVector(d.off, near(0.3, 0.5, 2.5, 2.7)));
    c.reach('R', c.hand('R', this.tmp).addScaledVector(d.off, near(0.8, 1.1, 2.0, 2.2)));
    // from the belt to the rock in the left hand, then it stays there and goes in blow by blow
    if (t > 0.26 && t < 0.56) { if (!this.spare.visible) { c.grip(this.spare, 'handL', this.tmp.set(0, 0.055, 0)); this.spare.visible = true; } }
    else if (t >= 0.56 && d.hits < 3) {
      if (this.spare.parent !== this.group) { c.detach(this.spare); this.group.add(this.spare); this.spare.scale.setScalar(1); }
      const out = cue.depth * [1, 0.66, 0.33][d.hits];
      this.spare.position.copy(d.pos).addScaledVector(d.normal, out);
      const up = upAlong(d.normal, this.tmp2), into = this.n.copy(d.normal).negate();
      this.spare.quaternion.setFromRotationMatrix(M4.makeBasis(this.dir.crossVectors(into, up), into, up));
    }
    if (t > 0.8 && !this.hammer.visible) { c.grip(this.hammer, 'handR'); this.hammer.visible = true; }
    if (t > cue.hit3 + 0.36 && this.hammer.visible) this.hammer.visible = false;
    const blows = [cue.hit1, cue.hit2, cue.hit3];
    if (d.hits < 3 && t >= blows[d.hits]) {
      d.hits++;
      this.onSound('piton');
      if (d.hits === 3) {
        this.spare.visible = false;
        inv.spend('piton');
        inv.addPiton(d.pos.x, d.pos.y, d.pos.z, d.normal.x, d.normal.y, d.normal.z);       // sync() builds the mesh
        this.onNotice(`钉好了 · 岩钉还剩 ${inv.count('piton')} 枚 · 按 E 可以挂上去休息`);
      }
    }
  }

  /** Sit back in the harness under a piton: the hips hang free of the rock, the feet stand against it. */
  private hang(piton: Piton): void {
    const p = this.player, n = piton.normal, nl = Math.hypot(n.x, n.z) || 1, ox = n.x / nl, oz = n.z / nl;
    const hips = 0.93 * p.character.scale, y = piton.pos.y - 0.95;
    // the rock at the height of the hips, straight out from the piton
    let s = 0;
    while (s < 3 && this.world.climbAt(piton.pos.x + ox * s, piton.pos.z + oz * s) > y) s += 0.04;
    s += 0.56;
    this.back.copy(this.below(piton.pos, n, 1.3));
    this.hanging = piton; this.hangT = 0;
    p.startPose('hang', { x: piton.pos.x + ox * s, z: piton.pos.z + oz * s, y: y - hips, yaw: Math.atan2(-ox, -oz) });
  }

  private rest(dt: number, time: number): void {
    const p = this.player, c = p.character, piton = this.hanging!;
    if (p.state !== 'pose') {
      this.hanging = null; this.pitonRope.hide(); this.pitonRope2.hide();
      if (p.state === 'ground') { p.teleport(this.back.x, this.back.z); p.grab(); }                    // back onto the rock, not sliding off it
      return;
    }
    this.hangT += dt;
    // a slow swing on the rope, and both soles on the rock wherever it is
    const w = smooth((this.hangT - 0.1) / 0.5), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    c.root.rotation.z += 0.035 * Math.sin(time * 1.1) * w;
    c.root.updateWorldMatrix(true, true);
    for (const side of ['L', 'R'] as const) {
      const s = side === 'L' ? 1 : -1, k = c.scale, at = this.tmp.set(p.pos.x + fz * s * 0.15, p.pos.y + (side === 'L' ? 0.72 : 0.56) * k, p.pos.z - fx * s * 0.15);
      const wall = this.rockAlong(at, this.dir.set(fx, 0, fz), 0, 1.0);
      if (!wall) continue;
      const n = this.world.climbNormalAt(wall.x, wall.z, this.n);
      upAlong(n, this.tmp2);
      c.reachFoot(side, wall.addScaledVector(n, 0.09).addScaledVector(this.tmp2, -0.05), this.tmp2.clone().addScaledVector(this.dir.set(fz * s, 0, -fx * s), 0.25).normalize(), n.clone(), w);
    }
    // the rope: from the piton through the right fist to the harness
    const ring = this.tmp2.copy(piton.pos).addScaledVector(piton.normal, 0.09).setY(piton.pos.y - 0.1), fist = c.hand('R', new THREE.Vector3());
    this.pitonRope.set(ring, fist, 0.0);
    this.pitonRope2.set(fist, c.root.localToWorld(this.tmp.set(0, 1.0 * c.scale, 0.12)), 0.01);
  }

  private takePiton(piton: Piton): void {
    const i = this.pitons.indexOf(piton);
    if (i < 0) return;
    piton.mesh.removeFromParent();
    this.pitons.splice(i, 1);
    this.inventory.removePiton(i);
    this.inventory.add('piton', 1);
    this.hanging = null; this.pitonRope.hide(); this.pitonRope2.hide();
    const p = this.player;
    p.teleport(this.back.x, this.back.z);
    p.grab();
    this.onSound('piton');
    this.onNotice(`收回了岩钉 · 现在有 ${this.inventory.count('piton')} 枚`);
  }

  // ---------------------------------------------------------------- glider and jetpack

  private toggleGlider(): void {
    const p = this.player;
    if (!this.inventory.has('glider')) { this.onNotice('还没有找到滑翔伞，听说它在全岛最高的地方'); return; }
    if (p.gliding) { p.setGliding(false); return; }
    if (p.state === 'fly') p.stopFlying();
    if (p.state === 'zip') return;
    if (p.state !== 'air') { this.onNotice('滑翔伞要在空中才能打开：先从高处跳下去'); return; }
    p.setGliding(true);
  }

  private toggleJetpack(): void {
    const p = this.player;
    if (p.state === 'fly') { p.stopFlying(); return; }
    if (p.state === 'zip' || this.phase === 'fly') return;
    if (this.world.under?.active) { this.onNotice('洞里太窄，飞不起来'); return; }
    this.hanging = null; this.pitonRope.hide(); this.pitonRope2.hide();
    p.startFlying();
  }

  /** After the bag was emptied from the menu. */
  reset(): void {
    if (this.player.state === 'fly') this.player.stopFlying();
    this.chests.reset();
    this.sync();
  }
}
