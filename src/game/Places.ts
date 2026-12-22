import * as THREE from 'three';
import type { Player } from '../player/Player';
import type { PropPart } from '../core/Assets';
import type { World } from '../world/World';
import type { Offer } from './Interact';

interface Scope { x: number; y: number; z: number; yaw: number; pitch: number; turn: THREE.Object3D; tube: THREE.Object3D; group: THREE.Group; name: string }

/** Brass, varnished timber, stitched hide and glass in one: the uv of the models say how much of a metal and how rough (tools/blender/scenery_scope.py). */
const STUFF = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1 });
STUFF.name = 'telescope';
STUFF.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vStuff;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvStuff = uv;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vStuff;')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vStuff.y;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vStuff.x;');
};
/** Height of the pivot, and how far out it is still drawn. */
const PIVOT = 1.44, FAR = 160;

/** The telescopes at the lookouts. */
export class Places {
  readonly group = new THREE.Group();
  private scopes: Scope[] = [];
  private using: Scope | null = null;
  private zoom = 0;
  private fresh = false;
  private mask: HTMLDivElement | null = null;

  constructor(private world: World, private props: ReadonlyMap<string, PropPart[]>) {}

  get scoping(): boolean { return !!this.using; }
  /** What the hint line says at a telescope. */
  hint(): string | null { return this.using ? `${this.using.name}的望远镜 · 转动鼠标眺望 · 按移动键离开` : null; }

  offer(player: Player): Offer | null {
    const p = player.pos;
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
    for (const o of this.scopes) o.group.visible = Math.hypot(o.x - camera.position.x, o.z - camera.position.z) < FAR;
    if (t && this.fresh) { this.fresh = false; rig.yaw = t.yaw + Math.PI; rig.pitch = t.pitch; }      // start out looking the way it stands
    else if (t && player.state !== 'pose') { this.using = null; rig.pitch = 0.2; }
    this.zoom += ((this.using ? 1 : 0) - this.zoom) * (1 - Math.exp(-dt * 7));
    if (this.mask) this.mask.style.opacity = String(Math.min(1, this.zoom * 1.4));
    if (!this.using && this.zoom < 0.01) {
      if (this.zoom > 0) { this.zoom = 0; camera.fov = fov; camera.updateProjectionMatrix(); this.mask?.remove(); this.mask = null; }
      return false;
    }
    // somebody over there looks back: the glass is drawn out and finds them
    this.close += ((this.using && this.sharp ? 1 : 0) - this.close) * (1 - Math.exp(-dt * 2.6));
    if (this.close < 0.002) this.close = 0;
    const want = THREE.MathUtils.lerp(fov, THREE.MathUtils.lerp(9, 1.05, this.close), this.zoom);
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
    t.tube.rotation.set(-Math.asin(dy), t.turn.rotation.y = Math.atan2(dx, dz), 0, 'YXZ');
    const ex = t.x + dx * 0.62, ey = t.y + 1.44 + dy * 0.62, ez = t.z + dz * 0.62;       // just in front of the big lens
    camera.position.set(ex, ey, ez);
    camera.lookAt(ex + dx, ey + dy, ez + dz);
    if (this.sharp) this.found.set(this.sharp.x - ex, this.sharp.y + 1.05 - ey, this.sharp.z - ez).normalize().sub(this.aim.set(dx, dy, dz));
    if (this.close > 0) camera.lookAt(ex + dx + this.found.x * this.close, ey + dy + this.found.y * this.close, ez + dz + this.found.z * this.close);
    return true;
  }

  /** How much slower the view should turn (the telescope magnifies the hand as well). */
  get steady(): number { return this.using ? 0.2 - 0.17 * this.close : 1; }
  /** Somebody seen through the glass who looks back (Islanders.sharp). */
  sharp: THREE.Vector3 | null = null;
  private close = 0; private found = new THREE.Vector3(); private aim = new THREE.Vector3();

  // ---------------------------------------------------------------- telescope
  /** `floor`: the height it stands at when that is a deck and not the ground. */
  telescope(x: number, z: number, yaw: number, pitch: number, name: string, floor?: number): void {
    const w = this.world, y = floor ?? w.terrainAt(x, z);
    const g = new THREE.Group(), stand = this.piece('scopeStand'), turn = this.piece('scopeFork'), tube = this.piece('scopeTube');
    stand.rotation.y = yaw;
    tube.position.y = PIVOT;
    turn.rotation.y = yaw; tube.rotation.set(pitch, yaw, 0, 'YXZ');
    g.add(stand, turn, tube);
    g.position.set(x, y, z);
    this.group.add(g);
    if (floor === undefined) w.addCollider(x, z, 0.28);
    else w.addBlock({ minX: x - 0.25, maxX: x + 0.25, minZ: z - 0.25, maxZ: z + 0.25, y0: y, y1: y + 1.4 });
    this.scopes.push({ x, y, z, yaw, pitch, turn, tube, group: g, name });
  }

  private piece(asset: string): THREE.Mesh {
    const m = new THREE.Mesh(this.props.get(asset)![0].lods[0], STUFF);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}
