import * as THREE from 'three';
import { G } from './globals';
import { pass } from './passes';
import { settled } from './prewarm';
import { whenRestored } from './lost';

/** Edge of the square around the player that is looked at from above, in metres and in pixels. */
const SPAN = 76, PIXELS = 256;
/** Heights are kept relative to the player; the eye hangs `TOP` above them and always sees down to `DEEP` under the sea, however high they fly. */
const TOP = 90, DEEP = 6;
/** Where `cover` looks, around somebody. */
const AROUND = [[0, 0], [0.7, 0.2], [-0.7, -0.2], [0.2, -0.7], [-0.2, 0.7], [1.6, 1.1], [-1.6, -1.1], [1.1, -1.6], [-1.1, 1.6]];
/** Drawn again when the player has gone this far from its middle, and now and then for things that move. */
const STRAY = 9, EVERY = 4;
/** So many members of a group are drawn in one frame. */
const AT_ONCE = 4;

/** Draws anything (skinned, instanced, batched) as nothing but its height above `floor`. */
export function heightMaterial(floor: THREE.IUniform<number>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'roofs', side: THREE.DoubleSide, uniforms: { uFloor: floor },
    vertexShader: /* glsl */ `
      #include <common>
      #include <batching_pars_vertex>
      #include <morphtarget_pars_vertex>
      #include <skinning_pars_vertex>
      varying float vY;
      void main() {
        #include <batching_vertex>
        #include <morphinstance_vertex>
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <morphtarget_vertex>
        #include <skinning_vertex>
        #include <project_vertex>
        vec4 w = vec4(transformed, 1.0);
        #ifdef USE_BATCHING
          w = batchingMatrix * w;
        #endif
        #ifdef USE_INSTANCING
          w = instanceMatrix * w;
        #endif
        vY = (modelMatrix * w).y;
      }`,
    fragmentShader: 'uniform float uFloor; varying float vY; void main() { gl_FragColor = vec4(vY - uFloor, 0.0, 0.0, 1.0); }',
  });
}

/**
 * What the rain falls on: the highest built thing over every spot around the player, drawn from straight above into a small
 * picture of heights. Drops end there, things under it stay dry, and it needs no list of roofs: whatever is drawn keeps the
 * rain out, a parasol as well as the hall of a villa. Plants and the ground are left out: the canopy only thins the rain, and
 * the ground is known anyway. Red is the height, alpha says whether anything is there at all: where nothing is built the
 * height means nothing.
 */
export class Roofs {
  /** the picture in use, and the next one while it is being drawn: a few things per frame, so that no frame carries it all */
  private readonly targets: THREE.WebGLRenderTarget[];
  private next: { parts: { of: THREE.Object3D; things: THREE.Object3D[] }[]; done: number; x: number; y: number; z: number } | null = null;
  /** (top and bottom are swapped, so that the picture's rows run the same way as z) */
  private readonly eye = new THREE.OrthographicCamera(-SPAN / 2, SPAN / 2, -SPAN / 2, SPAN / 2, 0.5, TOP + DEEP);
  private readonly material: THREE.ShaderMaterial;
  private readonly stage = new THREE.Scene();
  private readonly lights = new Map<THREE.Object3D, THREE.Object3D[]>();
  private readonly floor = { value: 0 };
  private at = new THREE.Vector3(1e9, 0, 0);
  private age = 0;
  private stale = true;
  /** the same picture for the game's own use, a moment later: half floats, one row after the other */
  private readonly pixels = new Uint16Array(PIXELS * PIXELS * 4);
  private box = { x: 0, z: 0, floor: 0 };
  private known = false; private reading = false;

  /** `built`: the groups of the scene that hold buildings, furniture and vehicles. Everything else is not looked at. */
  constructor(private renderer: THREE.WebGLRenderer, private built: () => (THREE.Object3D | undefined)[]) {
    this.targets = [0, 1].map(() => new THREE.WebGLRenderTarget(PIXELS, PIXELS, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true }));
    for (const t of this.targets) t.texture.name = 'roofs';
    this.eye.up.set(0, 0, -1);
    this.material = heightMaterial(this.floor);
    this.stage.overrideMaterial = this.material;
    this.stage.matrixWorldAutoUpdate = false;
    G.uRoof.value = this.targets[0].texture;
    whenRestored(() => { this.stale = true; this.next = null; });
  }

  /** `needed`: is anything wet or falling? Call right before the frame is drawn. */
  update(dt: number, p: THREE.Vector3, needed: boolean): void {
    if (!needed) { this.stale = true; this.known = false; this.next = null; return; }
    this.age += dt;
    if (!this.next) {
      if (!this.stale && this.age < EVERY && Math.hypot(p.x - this.at.x, p.z - this.at.z) < STRAY && Math.abs(p.y - this.at.y) < TOP / 2) return;
      this.begin(p);
    }
    this.go();
  }

  /** The whole picture, for the warm-up. */
  async draw(p: THREE.Vector3): Promise<void> {
    this.begin(p);
    for (let i = 1; this.next; i++) { this.go(); if (i % 10 === 0) await settled(this.renderer); }
  }

  private begin(p: THREE.Vector3): void {
    const m = SPAN / PIXELS, x = Math.round(p.x / m) * m, z = Math.round(p.z / m) * m;
    this.stale = false; this.age = 0;
    this.at.set(x, p.y, z);
    const parts: { of: THREE.Object3D; things: THREE.Object3D[] }[] = [];
    for (const of of this.built()) if (of?.visible) for (let i = 0; i < of.children.length; i += AT_ONCE) parts.push({ of, things: of.children.slice(i, i + AT_ONCE) });
    this.next = { parts, done: 0, x, y: p.y, z };
  }

  /** Draws the next few things, and puts the picture to use when it is complete. */
  private go(): void {
    const n = this.next;
    if (!n) return;
    const { renderer: r, stage } = this, part = n.parts[n.done];
    // the things are only borrowed for the picture: they stay where they are in the game's scene. Lights are left out, because
    // their number would make another shader, and so are wakes, spray and dust, which have no normals and are no roof
    stage.children = part?.things ?? [];
    let dark = part ? this.lights.get(part.of) : [];
    if (!dark) { dark = []; part.of.traverse((o) => { const m = o as THREE.Mesh & THREE.Light; if (m.isLight || (m.geometry && !m.geometry.attributes.normal)) dark!.push(o); }); this.lights.set(part.of, dark); }
    const lit = dark.filter((o) => o.visible);
    for (const o of lit) o.visible = false;
    this.floor.value = n.y;
    const far = TOP + DEEP + Math.max(0, n.y);
    if (this.eye.far !== far) { this.eye.far = far; this.eye.updateProjectionMatrix(); }
    this.eye.position.set(n.x, n.y + TOP, n.z);
    this.eye.lookAt(n.x, n.y, n.z);
    this.eye.updateMatrixWorld();
    const was = { target: r.getRenderTarget(), auto: r.shadowMap.autoUpdate, dirty: r.shadowMap.needsUpdate, speck: pass.speck, drawing: pass.drawing, colour: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha(), clear: r.autoClear };
    r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false;
    pass.speck = 0; pass.drawing = true;
    r.setRenderTarget(this.targets[1]);
    r.setClearColor(0x000000, 0); r.autoClear = n.done === 0;
    try { r.render(stage, this.eye); } finally {
      r.setRenderTarget(was.target); r.setClearColor(was.colour, was.alpha); r.autoClear = was.clear;
      r.shadowMap.autoUpdate = was.auto; r.shadowMap.needsUpdate = was.dirty;
      pass.speck = was.speck; pass.drawing = was.drawing;
      for (const o of lit) o.visible = true;
      stage.children = [];
    }
    n.done++;
    if (n.done < n.parts.length) return;
    this.next = null;
    const t = this.targets.reverse()[0];
    G.uRoof.value = t.texture;
    G.uRoofBox.value.set(n.x - SPAN / 2, n.z - SPAN / 2, SPAN, n.y);
    if (!this.reading) {
      this.reading = true;
      const box = { x: n.x - SPAN / 2, z: n.z - SPAN / 2, floor: n.y };
      r.readRenderTargetPixelsAsync(t, 0, 0, PIXELS, PIXELS, this.pixels).then(() => { this.box = box; this.known = true; }, () => { /* this device cannot: nobody is under a roof then */ }).finally(() => { this.reading = false; });
    }
  }

  /** Height of the highest built thing over a spot near the player, or null where there is none (or while nothing is wet). */
  over(x: number, z: number): number | null {
    const i = Math.floor((x - this.box.x) / SPAN * PIXELS), j = Math.floor((z - this.box.z) / SPAN * PIXELS);
    if (!this.known || i < 0 || j < 0 || i >= PIXELS || j >= PIXELS) return null;
    const k = (j * PIXELS + i) * 4;
    return this.pixels[k + 3] ? THREE.DataUtils.fromHalfFloat(this.pixels[k]) + this.box.floor : null;
  }

  /** 0..1: how much of the sky over somebody at (x, y, z) is kept out by a roof. */
  cover(x: number, y: number, z: number): number {
    let n = 0;
    for (const [a, b] of AROUND) { const h = this.over(x + a, z + b); if (h !== null && h > y + 1.5) n++; }
    return n / AROUND.length;
  }
}
