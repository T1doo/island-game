import * as THREE from 'three';
import { G } from './globals';
import { pass } from './passes';
import { whenRestored } from './lost';

/** Edge of the square around the player that is looked at from above, in metres and in pixels. */
const SPAN = 76, PIXELS = 256;
/** Heights are kept relative to the player, from `BASE` below them. */
const BASE = 40, TOP = 90;
/** Where `cover` looks, around somebody. */
const AROUND = [[0, 0], [0.7, 0.2], [-0.7, -0.2], [0.2, -0.7], [-0.2, 0.7], [1.6, 1.1], [-1.6, -1.1], [1.1, -1.6], [-1.1, 1.6]];
/** Drawn again when the player has gone this far from its middle, and now and then for things that move. */
const STRAY = 9, EVERY = 4;

/**
 * What the rain falls on: the highest built thing over every spot around the player, drawn from straight above into a small
 * picture of heights. Drops end there, things under it stay dry, and it needs no list of roofs: whatever is drawn keeps the
 * rain out, a parasol as well as the hall of a villa. Plants and the ground are left out: the canopy only thins the rain, and
 * the ground is known anyway.
 */
export class Roofs {
  private readonly target: THREE.WebGLRenderTarget;
  /** (top and bottom are swapped, so that the picture's rows run the same way as z) */
  private readonly eye = new THREE.OrthographicCamera(-SPAN / 2, SPAN / 2, -SPAN / 2, SPAN / 2, 0.5, BASE + TOP);
  private readonly material: THREE.ShaderMaterial;
  private readonly floor = { value: 0 };
  private at = new THREE.Vector3(1e9, 0, 0);
  private age = 0;
  private stale = true;
  /** the same picture for the game's own use, a moment later: half floats, one row after the other */
  private readonly pixels = new Uint16Array(PIXELS * PIXELS * 4);
  private box = { x: 0, z: 0, floor: 0 };
  private known = false; private reading = false;

  /** `built`: the groups of the scene that hold buildings, furniture and vehicles. Everything else is not looked at. */
  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private built: () => (THREE.Object3D | undefined)[]) {
    this.target = new THREE.WebGLRenderTarget(PIXELS, PIXELS, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
    this.target.texture.name = 'roofs';
    this.eye.up.set(0, 0, -1);
    this.material = new THREE.ShaderMaterial({
      name: 'roofs', side: THREE.DoubleSide, uniforms: { uFloor: this.floor },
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
    G.uRoof.value = this.target.texture;
    whenRestored(() => { this.stale = true; });
  }

  /** `needed`: is anything wet or falling? Call right before the frame is drawn. */
  update(dt: number, p: THREE.Vector3, needed: boolean): void {
    if (!needed) { this.stale = true; this.known = false; return; }
    this.age += dt;
    if (!this.stale && this.age < EVERY && Math.hypot(p.x - this.at.x, p.z - this.at.z) < STRAY && Math.abs(p.y - this.at.y) < 14) return;
    this.draw(p);
  }

  /** `all`: with everything in view, for the warm-up. */
  draw(p: THREE.Vector3): void {
    this.stale = false; this.age = 0;
    const m = SPAN / PIXELS, x = Math.round(p.x / m) * m, z = Math.round(p.z / m) * m;
    this.at.set(x, p.y, z);
    this.floor.value = p.y - BASE;
    this.eye.position.set(x, p.y + TOP, z);
    this.eye.lookAt(x, p.y, z);
    this.eye.updateMatrixWorld();
    const { renderer: r, scene } = this, keep = new Set(this.built()), hidden: THREE.Object3D[] = [];
    // (lights stay as they are: their number is part of every lit shader)
    for (const o of scene.children) if (o.visible && !keep.has(o) && !(o as THREE.Light).isLight) { o.visible = false; hidden.push(o); }
    const was = { target: r.getRenderTarget(), auto: r.shadowMap.autoUpdate, dirty: r.shadowMap.needsUpdate, over: scene.overrideMaterial, speck: pass.speck, drawing: pass.drawing, colour: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha(), clear: r.autoClear };
    r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false;
    pass.speck = 0; pass.drawing = true;
    scene.overrideMaterial = this.material;
    r.setRenderTarget(this.target);
    r.setClearColor(0x000000, 0); r.autoClear = true;
    try { r.render(scene, this.eye); } finally {
      scene.overrideMaterial = was.over;
      r.setRenderTarget(was.target); r.setClearColor(was.colour, was.alpha); r.autoClear = was.clear;
      r.shadowMap.autoUpdate = was.auto; r.shadowMap.needsUpdate = was.dirty;
      pass.speck = was.speck; pass.drawing = was.drawing;
      for (const o of hidden) o.visible = true;
    }
    G.uRoofBox.value.set(x - SPAN / 2, z - SPAN / 2, SPAN, p.y - BASE);
    if (!this.reading) {
      this.reading = true;
      const box = { x: x - SPAN / 2, z: z - SPAN / 2, floor: p.y - BASE };
      r.readRenderTargetPixelsAsync(this.target, 0, 0, PIXELS, PIXELS, this.pixels).then(() => { this.box = box; this.known = true; }, () => { /* this device cannot: nobody is under a roof then */ }).finally(() => { this.reading = false; });
    }
  }

  /** Height of the highest built thing over a spot near the player, or null where there is none (or while nothing is wet). */
  over(x: number, z: number): number | null {
    const i = Math.floor((x - this.box.x) / SPAN * PIXELS), j = Math.floor((z - this.box.z) / SPAN * PIXELS);
    if (!this.known || i < 0 || j < 0 || i >= PIXELS || j >= PIXELS) return null;
    const v = THREE.DataUtils.fromHalfFloat(this.pixels[(j * PIXELS + i) * 4]);
    return v > 0 ? v + this.box.floor : null;
  }

  /** 0..1: how much of the sky over somebody at (x, y, z) is kept out by a roof. */
  cover(x: number, y: number, z: number): number {
    let n = 0;
    for (const [a, b] of AROUND) { const h = this.over(x + a, z + b); if (h !== null && h > y + 1.5) n++; }
    return n / AROUND.length;
  }
}
