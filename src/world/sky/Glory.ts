import * as THREE from 'three';
import { GLSL_COMMON, allUniforms } from '../../render/globals';
import { MIST } from '../../render/mist';
import { pass } from '../../render/passes';
import { heightMaterial } from '../../render/roofs';
import type { World } from '../World';

/** What throws the shadow: the things to draw, how far they reach around the eyes in metres, and how large all that is shown at least (tangent of the angle). */
export interface Caster { things: THREE.Object3D[]; reach: number; show: number }

const PIXELS = 256;
/** The rings reach this far from the middle (tangent of the angle), and a shadow no further than this. */
const WIDE = 0.52, MOST = 0.7;
/** The light has to go through this much mist before it shows a picture, and no further than this. */
const DEEP = 0.75, FAR = 1100;
/** Seconds of looking at it until it counts as seen. */
const LOOKED = 3;

/**
 * A glory: with the low sun behind and mist below, one's own shadow lies on the cloud with rings of colour around the
 * head. It is where it is in nature, straight away from the sun as seen from the player, so it goes along with them, and
 * whatever they do the shadow does too: it is their real outline, drawn from where the sun stands.
 */
export class Glory {
  readonly mesh: THREE.Mesh;
  /** 0..1 */
  power = 0;
  private readonly target = new THREE.WebGLRenderTarget(PIXELS, PIXELS, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  private readonly sun = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200);
  private readonly stage = new THREE.Scene();
  private readonly on = { value: 0 };
  private readonly fit = { value: 1 };
  private far = 100; private aim = 100; private lies = false;
  private wait = 0; private looked = 0;

  constructor(private world: World) {
    this.stage.overrideMaterial = heightMaterial({ value: -1e4 });      // (far above everything's floor: all of it comes out as 1)
    this.stage.matrixWorldAutoUpdate = false;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      name: 'glory', transparent: true, premultipliedAlpha: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      uniforms: { ...allUniforms(), tShape: { value: this.target.texture }, uGlory: this.on, uFit: this.fit },
      vertexShader: /* glsl */ `varying vec2 vP; varying vec3 vAt; void main() { vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
        // it lies in the mist, not on a pane: tree tops only stand in front of it where they are a good deal nearer
        vec4 near = projectionMatrix * viewMatrix * vec4(mix(cameraPosition, w.xyz, 0.45), 1.0); gl_Position.z = near.z / near.w * gl_Position.w; }`,
      fragmentShader: /* glsl */ `
        ${GLSL_COMMON}
        uniform sampler2D tShape; uniform float uGlory; uniform float uFit; varying vec2 vP; varying vec3 vAt;
        float shape(vec2 p, float soft) {
          vec2 a = abs(p); float inside = step(max(a.x, a.y), 0.98);
          return textureLod(tShape, p * 0.5 + 0.5, soft).r * inside;
        }
        // each colour has rings of its own width, red the widest: together they make the rainbow
        vec3 rings(float r) {
          vec3 x = r / vec3(1.1, 0.95, 0.82);
          vec3 c = 0.5 + 0.5 * cos((x - 0.5) * 6.28318 / 0.245);
          return c * c * exp(-2.6 * max(x - 0.42, vec3(0.0))) * smoothstep(0.24, 0.42, r);
        }
        void main() {
          float r = length(vP), edge = smoothstep(1.0, 0.72, r);
          if (edge <= 0.0) discard;
          // only on the mist: it thins out where a hill comes up through it
          vec3 v = vAt - uCamPos;
          vec3 at = uCamPos + v * clamp((uCamPos.y - 18.0) / max(uCamPos.y - vAt.y, 1.0), 0.0, 1.0);
          float on = uGlory * smoothstep(0.22, 0.62, mistOver(uCamPos, v * 5.0)) * smoothstep(0.0, 18.0, at.y - max(terrainHeight(at.xz), 0.0));
          // the shadow falls through many layers of cloud, each a little further off: it frays outwards from the head
          float s = 0.0, w = 0.0;
          for (int i = 0; i < 7; i++) { float k = float(i) / 6.0, g = 1.0 - 0.6 * k; s += shape(vP * uFit / (1.0 + 0.55 * k * k), 0.8 + 2.6 * k) * g; w += g; }
          s = smoothstep(0.02, 0.85, s / w);
          vec3 light = uSunColor * 0.16 + 0.24;
          // the cloud itself is thicker here than the mist around it, and never quite even
          float puff = texture2D(uNoiseTex, vAt.xz * 0.0045 + uTime * 0.003).r * 0.6 + texture2D(uNoiseTex, vAt.xz * 0.013 + vAt.y * 0.01 - uTime * 0.004).g * 0.4;
          float veil = smoothstep(1.0, 0.35, r + (puff - 0.5) * 0.5) * 0.62;
          vec3 c = rings(r) * edge * 0.95 + vec3(1.0, 0.97, 0.88) * exp(-r * r * 11.0) * 0.4;
          float dark = 0.6 * s;
          gl_FragColor = vec4((c * light + uMistColor.rgb * veil * (1.0 - 0.5 * dark)) * (1.0 - dark) * on, on * clamp(veil + 0.12 * edge + dark * (1.0 - veil), 0.0, 1.0));
        }`,
    }));
    this.mesh.name = 'glory'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 11; this.mesh.visible = false;
  }

  /**
   * `eye`: where the player's eyes are; `chance` 0..1: is this a morning for it; `shut`: how far inside the mountain.
   * Returns true in the moment it has been looked at for a while.
   */
  update(dt: number, eye: THREE.Vector3, sun: THREE.Vector3, camera: THREE.Camera, mist: number, chance: number, shut: number): boolean {
    const low = THREE.MathUtils.smoothstep(sun.y, 0.05, 0.14) * (1 - THREE.MathUtils.smoothstep(sun.y, 0.62, 0.8));
    const may = low * THREE.MathUtils.smoothstep(mist, 0.35, 0.8) * chance * (1 - shut);
    if (may <= 0 && this.power < 0.004) { this.power = 0; this.mesh.visible = false; this.looked = 0; return false; }
    if ((this.wait -= dt) <= 0) { this.wait = 0.12; this.find(eye, sun); }
    this.far += (this.aim - this.far) * (1 - Math.exp(-dt * 2.5));
    // it comes slowly out of the white, and goes a little faster
    const to = this.lies ? may : 0;
    this.power += (to - this.power) * (1 - Math.exp(-dt / (to > this.power ? 1.8 : 0.7)));
    if (this.power < 0.004 && to === 0) this.power = 0;
    this.on.value = this.power;
    this.mesh.visible = this.power > 0.004;
    if (!this.mesh.visible) return false;
    this.sun.position.copy(eye).addScaledVector(sun, 100);
    this.sun.lookAt(eye);
    this.sun.updateMatrixWorld();
    const m = this.mesh;
    m.position.copy(eye).addScaledVector(sun, -this.far);
    m.quaternion.copy(this.sun.quaternion);
    m.scale.setScalar(this.far * WIDE);
    m.updateMatrixWorld();
    const seen = this.power > 0.55 && A.copy(m.position).sub(camera.position).normalize().dot(camera.getWorldDirection(B)) > 0.86;
    const was = this.looked;
    if (seen) this.looked += dt;
    return was < LOOKED && this.looked >= LOOKED;
  }

  /** Where the light, going on past the player, has met enough mist; not if it meets the ground first. */
  private find(eye: THREE.Vector3, sun: THREE.Vector3): void {
    this.lies = false;
    // in the sun at all?
    if (this.world.ceilingAt(eye.x, eye.z, 0.3, eye.y) < eye.y + 9) return;
    for (let d = 12; d < 500; d *= 1.35) if (this.world.terrainAt(eye.x + sun.x * d, eye.z + sun.z * d) > eye.y + sun.y * d) return;
    let deep = 0;
    for (let d = 0, step = 4; d < FAR; d += step, step *= 1.09) {
      const y = eye.y - sun.y * (d + step / 2);
      if (y < Math.max(0, this.world.terrainAt(eye.x - sun.x * d, eye.z - sun.z * d))) return;
      const thick = MIST[0] * Math.exp(-Math.max(-1, MIST[2] * (y - MIST[1])));
      // from inside the mist there is nothing to see: it has to lie clearly below
      if (d === 0 && thick * 60 > DEEP) return;
      deep += thick * step;
      if (deep > DEEP) { if (d > 14) { this.aim = Math.min(d, 420); this.lies = true; } return; }
    }
  }

  /** The outline of the player and of what carries them, as the sun sees it. Before the frame is drawn, while it shows. */
  draw(r: THREE.WebGLRenderer, by: Caster): void {
    const { sun, stage } = this;
    sun.left = sun.bottom = -by.reach; sun.right = sun.top = by.reach;
    sun.updateProjectionMatrix();
    this.fit.value = WIDE / Math.min(MOST, Math.max(by.show, by.reach / this.far));
    const was = { target: r.getRenderTarget(), auto: r.shadowMap.autoUpdate, dirty: r.shadowMap.needsUpdate, colour: r.getClearColor(C), alpha: r.getClearAlpha(), clear: r.autoClear, speck: pass.speck, drawing: pass.drawing };
    const lit: THREE.Object3D[] = [];
    // (lights, flames, glass and the blur of a rotor throw no shadow, and some would only make another shader)
    for (const t of by.things) t.traverse((o) => { const m = o as THREE.Mesh & THREE.Light; if (o.visible && (m.isLight || (m.geometry && (!m.geometry.attributes.normal || (m.material as THREE.Material).transparent)))) { o.visible = false; lit.push(o); } });
    stage.children = by.things;
    r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false;
    pass.speck = 0; pass.drawing = true;
    r.setRenderTarget(this.target); r.setClearColor(0x000000, 0); r.autoClear = true;
    try { r.render(stage, sun); } finally {
      r.setRenderTarget(was.target); r.setClearColor(was.colour, was.alpha); r.autoClear = was.clear;
      r.shadowMap.autoUpdate = was.auto; r.shadowMap.needsUpdate = was.dirty;
      pass.speck = was.speck; pass.drawing = was.drawing;
      for (const o of lit) o.visible = true;
      stage.children = [];
    }
  }
}
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Color();
