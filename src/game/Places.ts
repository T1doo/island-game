import * as THREE from 'three';
import type { Anim } from '../player/character/Animator';
import type { Player } from '../player/Player';
import type { World } from '../world/World';
import type { Offer } from './Interact';

/** Somewhere to sit or lie: where the body goes, which way it faces, and the prompt. */
interface Spot { x: number; y: number; z: number; yaw: number; pose: Anim; text: string; r: number }
interface Scope { x: number; y: number; z: number; yaw: number; pitch: number; tube: THREE.Object3D; name: string }

/**
 * Furniture of tools/blender/buildings.py, in each building's own space (origin on its ground line, never turned):
 * [x, z, height of the seat's top, the way the sitter faces (0 = +Z), pose, prompt]: the middle of the seat, not
 * where the feet go (see Player.sitOn). Beds: yaw is where the head points.
 */
const FURNITURE: Record<string, [number, number, number, number, Anim, string][]> = {
  hut: [
    [1.6, -1.83, 1.05, -Math.PI / 2, 'lie', '躺到床上'],
    [-1.85, -1.25, 1.04, Math.PI, 'chair', '坐到桌边'],
    [-0.95, -1.95, 1.04, -Math.PI / 2, 'chair', '坐到桌边'],
    [2.05, 1.45, 1.04, -Math.PI / 2, 'chair', '坐在门廊的长凳上'],
  ],
  pavilion: [
    [-0.95, -2.03, 0.74, 0, 'chair', '坐在长凳上'], [0.95, -2.03, 0.74, 0, 'chair', '坐在长凳上'],
    [-2.03, 0.2, 0.74, Math.PI / 2, 'chair', '坐在长凳上'], [2.03, 0.2, 0.74, -Math.PI / 2, 'chair', '坐在长凳上'],
  ],
  beachBar: [-1.5, -0.5, 0.5, 1.5].map((x) => [x, 1.5, 0.72, Math.PI, 'chair', '坐上吧台凳'] as [number, number, number, number, Anim, string]),
};

const BRASS = new THREE.MeshStandardMaterial({ color: 0xc09a45, metalness: 0.85, roughness: 0.32 });
const WOOD = new THREE.MeshStandardMaterial({ color: 0x5b4230, roughness: 0.85 });
const DARK = new THREE.MeshStandardMaterial({ color: 0x1c2330, metalness: 0.4, roughness: 0.25 });

/**
 * Things to do at places: sit on the stools, benches and beds inside the buildings, have a drink at the beach bar,
 * look through the telescopes at the lookouts.
 */
export class Places {
  readonly group = new THREE.Group();
  /** A drink was asked for at the bar. */
  onDrink: () => boolean = () => false;
  private spots: Spot[] = [];
  private bars: { x: number; y: number; z: number }[] = [];
  private scopes: Scope[] = [];
  private using: Scope | null = null;
  private zoom = 0;
  private fresh = false;
  private resting: Spot | null = null;
  private mask: HTMLDivElement | null = null;

  constructor(private world: World, buildings: { name: string; x: number; y: number; z: number }[]) {
    for (const b of buildings) {
      for (const [x, z, h, yaw, pose, text] of FURNITURE[b.name] ?? []) this.spots.push({ x: b.x + x, y: b.y + h, z: b.z + z, yaw, pose, text, r: pose === 'lie' ? 1.25 : b.name === 'beachBar' ? 0.6 : 0.8 });
      if (b.name === 'beachBar') this.bars.push(b);
      if (b.name === 'pavilion') {         // beside the deck, on the side with the widest view
        const [yaw, sky] = this.openView(b.x, b.z, b.y + 1.8);
        this.telescope(b.x + Math.sin(yaw) * 4.3, b.z + Math.cos(yaw) * 4.3, yaw, -0.03 - Math.atan(sky), '望海亭');      // trained just over the nearest skyline
      }
    }
    const top = world.meta.landmarks.summit;
    if (top) {
      // the flattest spot near the summit marker
      let best: [number, number] | null = null, flat = 0.8;
      for (let a = 0; a < 16; a++) for (const d of [2.5, 4, 5.5]) {
        const x = top.x + Math.sin(a * Math.PI / 8) * d, z = top.z + Math.cos(a * Math.PI / 8) * d, s = world.terrainSteepAt(x, z);
        if (s > flat && world.climbAt(x, z) - world.terrainAt(x, z) < 0.05) { flat = s; best = [x, z]; }
      }
      // it starts out trained on the bay where the journey began
      const bay = world.meta.landmarks.spawn;
      if (best) this.telescope(best[0], best[1], Math.atan2(bay.x - best[0], bay.z - best[1]), Math.atan2(world.terrainAt(best[0], best[1]) + 1.44 - 2, Math.hypot(bay.x - best[0], bay.z - best[1])), '望海峰');
    }
  }

  get scoping(): boolean { return !!this.using; }
  /** What the hint line says while resting on something here, or at a telescope. */
  hint(player: Player): string | null {
    if (this.using) return `${this.using.name}的望远镜 · 转动鼠标眺望 · 按移动键离开`;
    const s = this.resting;
    if (!s || player.state !== 'pose' || Math.hypot(player.pos.x - s.x, player.pos.z - s.z) > 0.6) { this.resting = null; return null; }
    return s.pose === 'lie' ? '躺在床上歇一会儿 · 按移动键起身' : '坐一会儿 · 按移动键起身';
  }

  offer(player: Player): Offer | null {
    const p = player.pos;
    let seat: Spot | null = null, near = 1e9;
    for (const s of this.spots) {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d < s.r && d < near && Math.abs(s.y - p.y) < 1.3) { seat = s; near = d; }
    }
    if (seat) { const s = seat; return { text: s.text, act: () => { if (s.pose === 'chair') player.sitOn(s.x, s.z, s.y, s.yaw); else player.startPose(s.pose, { x: s.x, z: s.z, y: s.y, yaw: s.yaw }); this.resting = s; } }; }
    for (const b of this.bars) {
      // standing at the counter, between or behind the stools
      if (Math.abs(p.x - b.x) < 2.3 && p.z - b.z > 1.0 && p.z - b.z < 3.0 && Math.abs(p.y - b.y) < 1.2)
        return { text: '来一杯椰子汁', act: () => { player.yaw = Math.PI; this.onDrink(); } };
    }
    for (const t of this.scopes) {
      if (Math.hypot(t.x - p.x, t.z - p.z) > 1.5 || Math.abs(t.y - p.y) > 1.5) continue;
      return {
        text: '用望远镜眺望', act: () => {
          player.startPose('idle', { x: t.x - Math.sin(t.yaw) * 0.55, z: t.z - Math.cos(t.yaw) * 0.55, yaw: t.yaw });
          this.using = t; this.fresh = true;
        },
      };
    }
    return null;
  }

  /**
   * Once a frame after the camera rig: while at a telescope the view is taken from its eyepiece, magnified, along the
   * direction the rig looks in. Returns true while it has the camera.
   */
  view(dt: number, player: Player, camera: THREE.PerspectiveCamera, rig: { yaw: number; pitch: number }, fov: number): boolean {
    const t = this.using;
    if (t && this.fresh) { this.fresh = false; rig.yaw = t.yaw + Math.PI; rig.pitch = t.pitch; }      // start out looking the way it stands
    else if (t && player.state !== 'pose') { this.using = null; rig.pitch = 0.2; }
    this.zoom += ((this.using ? 1 : 0) - this.zoom) * (1 - Math.exp(-dt * 7));
    if (this.mask) this.mask.style.opacity = String(Math.min(1, this.zoom * 1.4));
    if (!this.using && this.zoom < 0.01) {
      if (this.zoom > 0) { this.zoom = 0; camera.fov = fov; camera.updateProjectionMatrix(); this.mask?.remove(); this.mask = null; }
      return false;
    }
    const want = THREE.MathUtils.lerp(fov, 9, this.zoom);
    if (Math.abs(camera.fov - want) > 0.01) { camera.fov = want; camera.updateProjectionMatrix(); }
    if (!this.using || !t) return false;
    if (!this.mask) {
      this.mask = document.createElement('div');
      this.mask.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:0;background:radial-gradient(circle at 50% 50%,transparent 0,transparent 40vmin,rgba(4,8,12,.55) 41vmin,rgba(4,8,12,.97) 43.5vmin)';
      const canvas = document.querySelector('canvas');           // over the picture, under the HUD
      if (canvas) canvas.after(this.mask); else document.body.append(this.mask);
    }
    // the rig looks from behind the player towards it: that direction is where the telescope points
    const pitch = THREE.MathUtils.clamp(rig.pitch, -0.7, 0.75), cp = Math.cos(pitch);
    const dx = -Math.sin(rig.yaw) * cp, dy = -Math.sin(pitch), dz = -Math.cos(rig.yaw) * cp;
    t.tube.rotation.set(-Math.asin(dy), Math.atan2(dx, dz), 0, 'YXZ');
    const ex = t.x + dx * 0.62, ey = t.y + 1.44 + dy * 0.62, ez = t.z + dz * 0.62;       // just in front of the big lens
    camera.position.set(ex, ey, ez);
    camera.lookAt(ex + dx, ey + dy, ez + dz);
    return true;
  }

  /** How much slower the view should turn (the telescope magnifies the hand as well). */
  get steady(): number { return this.using ? 0.2 : 1; }

  // ---------------------------------------------------------------- telescope
  /** The compass direction with the lowest skyline, seen from a point (where a lookout's view is widest), and that skyline's slope. */
  private openView(x: number, z: number, eye: number): [number, number] {
    let best = 0, low = 1e9;
    for (let a = 0; a < 24; a++) {
      const yaw = a * Math.PI / 12, sx = Math.sin(yaw), sz = Math.cos(yaw);
      let sky = -1e9;
      for (let d = 6; d < 900; d *= 1.2) sky = Math.max(sky, (Math.max(0, this.world.terrainAt(x + sx * d, z + sz * d)) - eye) / d);
      if (sky < low) { low = sky; best = yaw; }
    }
    return [best, low];
  }

  /** `floor`: the height it stands at when that is a deck and not the ground. */
  telescope(x: number, z: number, yaw: number, pitch: number, name: string, floor?: number): void {
    const w = this.world, y = floor ?? w.terrainAt(x, z);
    const g = new THREE.Group();
    const leg = new THREE.CylinderGeometry(0.018, 0.026, 1.36, 7);
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3 + 0.5, m = new THREE.Mesh(leg, WOOD);
      // from the head at 1.3 m down to a foot 0.42 m out
      m.position.set(Math.sin(a) * 0.21, 0.65, Math.cos(a) * 0.21);
      m.rotation.set(-Math.atan2(0.42, 1.3), a, 0, 'YXZ');
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), BRASS);
      foot.position.set(Math.sin(a) * 0.42, 0.02, Math.cos(a) * 0.42);
      g.add(m, foot);
    }
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.1, 10), BRASS);
    head.position.y = 1.31;
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.05), BRASS);
    yoke.position.y = 1.38;
    // the tube: along its own +Z, pivoting at the yoke
    const tube = new THREE.Group();
    tube.position.y = 1.44;
    const piece = (r0: number, r1: number, z0: number, z1: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, z1 - z0, 14), mat);
      m.rotation.x = Math.PI / 2; m.position.z = (z0 + z1) / 2;
      tube.add(m);
    };
    piece(0.045, 0.05, -0.2, 0.3, BRASS); piece(0.055, 0.06, 0.3, 0.52, BRASS); piece(0.062, 0.062, 0.5, 0.56, WOOD);
    piece(0.034, 0.04, -0.42, -0.2, BRASS); piece(0.042, 0.042, -0.46, -0.42, DARK); piece(0.052, 0.052, 0.555, 0.565, DARK);
    for (const zz of [-0.2, 0.3]) piece(0.054 + (zz > 0 ? 0.01 : 0), 0.054 + (zz > 0 ? 0.01 : 0), zz - 0.012, zz + 0.012, WOOD);
    tube.rotation.set(pitch, yaw, 0, 'YXZ');
    g.add(head, yoke, tube);
    g.position.set(x, y, z);
    g.traverse((o) => { o.castShadow = true; });
    this.group.add(g);
    if (floor === undefined) w.addCollider(x, z, 0.28);
    else w.addBlock({ minX: x - 0.25, maxX: x + 0.25, minZ: z - 0.25, maxZ: z + 0.25, y0: y, y1: y + 1.4 });
    this.scopes.push({ x, y, z, yaw, pitch, tube, name });
  }
}
