import * as THREE from 'three';
import type { Input } from '../../core/Input';
import { saveLook } from '../../player/character/looks';
import { STEEP_ENTER, type Player } from '../../player/Player';
import type { World } from '../../world/World';
import type { Tree, Trees } from '../Trees';
import type { Chest, Chests } from './Chests';
import { ITEMS, type ItemId } from './defs';
import type { Inventory } from './Inventory';
import { makeHook, makePiton, Rope } from './models';
import { GearRig } from './Rig';

const RANGE = 48;            // how far the rope gun reaches, metres from the player
const PITON_RANGE = 95;      // a piton can be hooked from much further away
const HOOK_SPEED = 120;

interface Target { point: THREE.Vector3; feet: THREE.Vector3; dist: number; kind: 'rock' | 'ground' | 'piton' | 'tree'; tree?: Tree; ok: boolean }
interface Piton { pos: THREE.Vector3; normal: THREE.Vector3; mesh: THREE.Group }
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
  private pitonRope = new Rope(0.011);
  private hanging: Piton | null = null;
  private wasFlying = false;
  private tmp = new THREE.Vector3(); private tmp2 = new THREE.Vector3(); private n = new THREE.Vector3();
  private dir = new THREE.Vector3(); private muzzle = new THREE.Vector3();

  constructor(private player: Player, private world: World, private trees: Trees, private chests: Chests, readonly inventory: Inventory) {
    this.rig = new GearRig(player.character);
    this.hook.visible = false;
    this.group.add(this.rope.mesh, this.pitonRope.mesh, this.hook, this.rig.jetLight);
    player.onZipEnd = (arrived) => this.zipEnded(arrived);
    chests.onLoot = (c) => this.loot(c);
    inventory.onChange(() => this.sync());
    this.sync();
  }

  /** Bring the world in line with the inventory: worn decorations, gloves, pitons in the rock. */
  private sync(): void {
    const inv = this.inventory, p = this.player;
    this.rig.setWorn(inv.worn);
    this.rig.setHand(inv.hand);
    p.climbBoost = inv.has('gloves') ? 1.5 : 1;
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
  }
  private lastHead: ItemId | null = null;

  private addPitonMesh(pos: THREE.Vector3, normal: THREE.Vector3): Piton {
    const mesh = makePiton();
    mesh.scale.setScalar(1.5);
    mesh.position.copy(pos);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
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
  chestOffer(): { text: string; act: () => void } | null {
    const p = this.player, pos = p.pos, chest = this.chests.nearest(pos);
    return chest && {
      text: '打开宝箱',
      act: () => {
        p.yaw = Math.atan2(chest.x - pos.x, chest.z - pos.z);
        p.gesture('interact', 0.9);
        this.chests.open(chest);
        this.onSound('open');
      },
    };
  }

  /** Prompts and hints of the tools themselves (an `Interact` overlay). */
  offers(offer: Offer, hint: (text: string) => void): void {
    const p = this.player;
    if (p.state === 'wall') {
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

  update(dt: number, input: Input | null, time: number, camera: THREE.Camera): void {
    const p = this.player, inv = this.inventory;
    const free = !!input && !p.frozen;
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
    this.crosshair.show = canAim && free;
    this.crosshair.ok = !!this.target?.ok;
    this.crosshair.label = !this.target ? '' : !this.target.ok ? '太远了' : `${this.target.kind === 'piton' ? '岩钉 · ' : this.target.kind === 'tree' ? '树干 · ' : ''}${Math.round(this.target.dist)} 米`;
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

    // ---- resting on a piton
    if (this.hanging) {
      if (p.state !== 'pose') {
        this.hanging = null; this.pitonRope.hide();
        if (p.state === 'ground') p.grab();                    // back onto the rock, not sliding off it
      } else {
        this.tmp.set(p.pos.x - Math.sin(p.yaw) * 0.02, p.pos.y + 0.78, p.pos.z - Math.cos(p.yaw) * 0.02);
        this.pitonRope.set(this.tmp2.copy(this.hanging.pos).addScaledVector(this.hanging.normal, 0.09).setY(this.hanging.pos.y - 0.1), this.tmp, 0);
      }
    }

    // ---- glider and jetpack
    if (p.gliding && !this.wasGliding) this.onSound('glider');
    this.wasGliding = p.gliding;
    this.rig.setGlider(p.gliding);
    const flying = p.state === 'fly';
    if (flying && input) {
      const up = input.down('Space') ? 1 : 0;
      this.rig.setJetpack(true, THREE.MathUtils.clamp(0.35 + up * 0.5 + p.speed / 40 + Math.max(0, p.vel.y) / 20, 0, 1));
    } else this.rig.setJetpack(flying, 0.4);
    if (flying !== this.wasFlying) { this.wasFlying = flying; if (flying) this.onSound('jet'); }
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

  private placePiton(): void {
    const p = this.player, w = this.world, inv = this.inventory;
    if (inv.count('piton') <= 0) { this.onNotice('岩钉用完了。宝箱里还有，挂在岩钉上按 R 也能收回来'); return; }
    if (this.nearPiton(2.4)) { this.onNotice('这里已经有一枚岩钉了'); return; }
    w.normalAt(p.pos.x, p.pos.z, this.n);
    // at arm's reach above the feet, measured along the face
    const nl = Math.hypot(this.n.x, this.n.z) || 1, up = 1.5 * this.n.y;
    const x = p.pos.x - (this.n.x / nl) * up, z = p.pos.z - (this.n.z / nl) * up;
    const pos = new THREE.Vector3(x, w.heightAt(x, z), z), normal = w.normalAt(x, z, new THREE.Vector3());
    inv.spend('piton');
    inv.addPiton(pos.x, pos.y, pos.z, normal.x, normal.y, normal.z);       // sync() builds the mesh
    this.onSound('piton');
    this.onNotice(`钉好了 · 岩钉还剩 ${inv.count('piton')} 枚 · 按 E 可以挂上去休息`);
  }

  private hang(piton: Piton): void {
    const p = this.player, n = piton.normal, nl = Math.hypot(n.x, n.z) || 1;
    const feet = this.below(piton.pos, n, 1.3);
    // sit back off the rock, feet against it
    const x = feet.x + (n.x / nl) * 0.42, z = feet.z + (n.z / nl) * 0.42;
    this.hanging = piton;
    p.startPose('hang', { x, z, y: feet.y + 0.12, yaw: Math.atan2(-n.x, -n.z) });
  }

  private takePiton(piton: Piton): void {
    const i = this.pitons.indexOf(piton);
    if (i < 0) return;
    piton.mesh.removeFromParent();
    this.pitons.splice(i, 1);
    this.inventory.removePiton(i);
    this.inventory.add('piton', 1);
    this.hanging = null; this.pitonRope.hide();
    const p = this.player;
    // back on the rock where the feet were
    p.teleport(p.pos.x - (piton.normal.x) * 0.42, p.pos.z - (piton.normal.z) * 0.42);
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
    if (!this.inventory.has('jetpack')) { this.onNotice('还没有找到喷气背包。也可以按 Tab，在“背包”里打开飞行模式'); return; }
    if (p.state === 'fly') { p.stopFlying(); return; }
    if (p.state === 'zip' || this.phase === 'fly') return;
    if (this.world.under?.active) { this.onNotice('洞里太窄，飞不起来'); return; }
    this.hanging = null; this.pitonRope.hide();
    p.startFlying();
  }

  /** After the bag was emptied from the menu. */
  reset(): void {
    if (this.player.state === 'fly') this.player.stopFlying();
    this.chests.reset();
    this.sync();
  }
}
