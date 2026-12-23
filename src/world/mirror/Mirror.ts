import * as THREE from 'three';
import type { GameAssets } from '../../core/Assets';
import { G, GLSL_COMMON, allUniforms } from '../../render/globals';
import { WET_GLSL } from '../../render/wet';
import { pass } from '../../render/passes';
import { FLAT, LEVEL, RIM_GLSL, rim, TIDE, tideAt } from './plan';

/** The layer of what the film of water mirrors. What is on this layer alone is seen only in the water. */
export const MIRRORED = 28;
const RINGS = 18;
/** How far from the flat the mirror picture is still drawn; beyond, the water shows the plain colours of the sky. */
const NEAR = 95;

export interface MirrorHost {
  scene: THREE.Scene; renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera;
  /** what can be seen in the water, asked for now and then */
  things: () => THREE.Object3D[];
  /** the player as others see them, while the picture is drawn; hands back the way to undo it */
  whole: () => () => void;
  mobile: boolean;
}

/**
 * The film of still water that the falling tide leaves on 镜海滩. The scene is drawn a second time from under the water,
 * without shadows of its own and only with what matters (sky, land, trees, whoever stands there), and laid on the sand
 * bent by the rings of every step. The sea itself is Ocean.ts, untouched; it only stands higher here at high tide.
 */
export class Mirror {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly target: THREE.WebGLRenderTarget;
  private readonly eye = new THREE.PerspectiveCamera();
  private readonly u: Record<string, THREE.IUniform>;
  private readonly rings = new Float32Array(RINGS * 4);
  private next = 0;
  private count = 0;
  private readonly box = new THREE.Box3(new THREE.Vector3(FLAT.x - FLAT.rx - 6, 0.2, FLAT.z - FLAT.rz - 6), new THREE.Vector3(FLAT.x + FLAT.rx + 14, 0.35, FLAT.z + FLAT.rz + 6));
  private readonly frustum = new THREE.Frustum();

  constructor(private host: MirrorHost, assets: GameAssets) {
    this.target = new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType, samples: host.mobile ? 0 : 2 });
    this.target.texture.name = 'mirror';
    this.eye.layers.set(MIRRORED);
    const { min, max } = this.box, geo = new THREE.PlaneGeometry(max.x - min.x, max.z - min.z, 8, 12).rotateX(-Math.PI / 2).translate((min.x + max.x) / 2, LEVEL.film, (min.z + max.z) / 2);
    this.u = { ...allUniforms(), tNormal: { value: assets.tex.water_n }, tMirror: { value: this.target.texture }, uMirror: { value: new THREE.Matrix4() }, uShown: { value: 0 }, uTide: TIDE, uRings: { value: this.rings }, uSize: { value: new THREE.Vector2(64, 64) } };
    const mat = new THREE.ShaderMaterial({
      name: 'mirror-beach', uniforms: this.u, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
      vertexShader: /* glsl */ `
        varying vec3 vP; varying vec4 vM; uniform mat4 uMirror;
        void main() { vP = position; vM = uMirror * vec4(position, 1.0); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        ${GLSL_COMMON}
        ${WET_GLSL}
        ${RIM_GLSL}
        uniform sampler2D tNormal; uniform sampler2D tMirror;
        uniform float uShown; uniform float uTide; uniform vec4 uRings[${RINGS}]; uniform vec2 uSize;
        varying vec3 vP; varying vec4 vM;
        void main() {
          vec3 toCam = uCamPos - vP; float dist = length(toCam); vec3 V = toCam / dist;
          float ground = terrainHeight(vP.xz), out_ = mirrorRim(vP.xz);
          // the sand under the film: low swells of it, and close by the ribs the last wave has drawn
          vec3 big = texture2D(uNoiseTex, vP.xz * 0.021).rgb, mid = texture2D(uNoiseTex, vP.xz * 0.11 + 0.3).rgb;
          float ribs = sin(vP.x * 11.0 + 5.0 * big.g * 6.28 + 3.0 * sin(vP.z * 0.9 + big.r * 9.0)) * 0.0045 * smoothstep(40.0, 12.0, dist);
          float deep = ${LEVEL.film.toFixed(3)} - ground + (mid.g - 0.5) * 0.022 + ribs * smoothstep(0.35, 0.7, big.b + 0.12);
          float film = smoothstep(0.0, 0.016, deep), damp = smoothstep(-0.09, 0.0, deep);
          float here = (1.0 - smoothstep(0.98, 1.1, out_)) * smoothstep(0.04, 0.13, ground) * (1.0 - smoothstep(0.35, 0.68, uTide));
          if (here * damp < 0.004) discard;

          // hardly a breath on it; rings run out from every step
          float far = 1.0 / (1.0 + dist * 0.05);
          vec3 a = texture2D(tNormal, vP.xz * 0.21 + uTime * vec2(0.011, 0.006)).xyz * 2.0 - 1.0, b = texture2D(tNormal, vP.xz * 0.063 - uTime * vec2(0.007, 0.01)).xyz * 2.0 - 1.0;
          float breath = smoothstep(0.42, 0.75, texture2D(uNoiseTex, vP.xz * 0.009 + uTime * 0.004).g);
          vec2 tilt = (a.xy * 0.006 * far + b.xy * 0.006) * (0.25 + breath * 1.5 + uWind.y);
          float glow = 0.0;
          for (int i = 0; i < ${RINGS}; i++) {
            vec4 q = uRings[i];
            if (q.w <= 0.0) continue;
            vec2 d = vP.xz - q.xy; float r = length(d), front = r - q.z * 0.62;
            if (abs(front) > 0.5) continue;
            float k = q.w * exp(-q.z * 1.25) / (0.7 + r * 1.3) * exp(-front * front * 34.0) * smoothstep(0.0, 0.12, r);
            tilt += d / max(r, 0.02) * sin(front * 34.0) * k * 0.2; glow += k;
          }
          if (uRain.x > 0.02 && dist < 40.0) tilt += rainRings(vP.xz, uTime) * 0.05 * min(uRain.x * 1.6, 1.0) * smoothstep(40.0, 14.0, dist);
          tilt *= film;

          vec3 N = normalize(vec3(tilt.x, 1.0, tilt.y)), R = reflect(-V, N); R.y = abs(R.y);
          vec3 sky = skyGradient(R);
          if (uShown > 0.0) {
            vec2 fwd = normalize(-V.xz + 1e-5), side = vec2(-fwd.y, fwd.x);
            vec2 uv = vM.xy / vM.w * 0.5 + 0.5;
            uv += vec2(dot(tilt, side) * uSize.y / uSize.x, -dot(tilt, fwd)) * 1.6;
            vec3 seen = texture2D(tMirror, clamp(uv, 0.002, 0.998)).rgb;
            // a pixel that is no number, or a glint without end, would spread over the whole picture
            seen = vec3(seen.r > 0.0 ? min(seen.r, 24.0) : 0.0, seen.g > 0.0 ? min(seen.g, 24.0) : 0.0, seen.b > 0.0 ? min(seen.b, 24.0) : 0.0);
            sky = mix(sky, seen, uShown);
          }
          float graze = 1.0 - clamp(dot(N, V), 0.0, 1.0);
          float f = 0.1 + 0.88 * pow(graze, 1.7);
          float alpha = here * mix(damp * 0.42 * f, f, film);
          vec3 col = sky * mix(0.8, 0.95, film);
          if (uRain.w > 0.0) { col += vec3(0.03, 0.4, 1.1) * glow * uRain.w * 1.4 / max(alpha, 0.3); alpha = max(alpha, min(1.0, glow) * uRain.w * 0.6 * here); }
          gl_FragColor = vec4(applyMist(col, vP), alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.renderOrder = 9;             // under the sea, which comes in over it
    this.mesh.matrixAutoUpdate = false;
  }

  /** Something touches the film at (x, z): a ring runs out from there. */
  touch(x: number, z: number, strength = 1): void {
    if (TIDE.value > 0.6 || rim(x, z) > 1.1) return;
    this.rings.set([x, z, 0, strength], this.next * 4);
    this.next = (this.next + 1) % RINGS;
  }

  update(dt: number, hour: number): void {
    TIDE.value = tideAt(hour);
    const q = this.rings;
    for (let i = 0; i < RINGS; i++) if (q[i * 4 + 3] > 0 && (q[i * 4 + 2] += dt) > 4) q[i * 4 + 3] = 0;
    this.mesh.visible = TIDE.value < 0.68;
  }

  private spots: THREE.Vector3[] = [];
  /** Is any of the flat itself in the picture? The box round it reaches over the beach too. */
  private inView(): boolean {
    const { min, max } = this.box;
    if (!this.spots.length) for (let x = min.x; x <= max.x; x += 5) for (let z = min.z; z <= max.z; z += 5) if (rim(x, z) < 1.12) this.spots.push(new THREE.Vector3(x, LEVEL.film, z));
    return this.spots.some((p) => this.frustum.planes.every((q) => q.distanceToPoint(p) > -4));
  }

  /** Draws what the water mirrors, right before the picture itself. `hidden`: nothing of the flat can be seen from here (the cave, a map over it). */
  draw(hidden: boolean): void {
    const { camera, renderer, scene } = this.host, at = V.setFromMatrixPosition(camera.matrixWorld), off = this.box.distanceToPoint(at);
    const shown = hidden || !this.mesh.visible || at.y < LEVEL.film + 0.02 || G.uUnderwater.value > 0.5 ? 0 : 1 - THREE.MathUtils.smoothstep(off, NEAR * 0.6, NEAR);
    this.u.uShown.value = shown;
    if (shown <= 0 || !this.frustum.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsBox(this.box) || !this.inView()) return;
    if (!this.count) scene.traverse((o) => { if ((o as THREE.Light).isLight) o.layers.enable(MIRRORED); });        // as many lights as in the picture itself, or every shader would be built again
    if (this.count++ % 30 === 0) for (const o of this.host.things()) o.traverse(mirrored);

    const size = renderer.getDrawingBufferSize(S), k = this.host.mobile ? 0.5 : 0.62, w = Math.max(64, Math.round(size.x * k)), h = Math.max(64, Math.round(size.y * k));
    if (this.target.width !== w || this.target.height !== h) { this.target.setSize(w, h); this.u.uSize.value.set(w, h); }

    // the camera turned over at the water's surface
    const e = this.eye;
    F.set(0, 0, -1).transformDirection(camera.matrixWorld); U.set(0, 1, 0).transformDirection(camera.matrixWorld);
    F.y = -F.y; U.y = -U.y;
    e.position.set(at.x, 2 * LEVEL.film - at.y, at.z); e.up.copy(U);
    e.lookAt(T.copy(e.position).add(F));
    e.near = camera.near; e.far = camera.far; e.updateMatrixWorld();
    e.projectionMatrix.copy(camera.projectionMatrix);
    (this.u.uMirror.value as THREE.Matrix4).multiplyMatrices(e.projectionMatrix, e.matrixWorldInverse);
    // nothing under the water is in it: the near plane of the picture lies on the surface (Lengyel)
    P.setFromNormalAndCoplanarPoint(T.set(0, 1, 0), F.set(at.x, LEVEL.film - 0.015, at.z)).applyMatrix4(e.matrixWorldInverse);
    const c = Q.set(P.normal.x, P.normal.y, P.normal.z, P.constant), m = e.projectionMatrix.elements;
    const qx = (Math.sign(c.x) + m[8]) / m[0], qy = (Math.sign(c.y) + m[9]) / m[5], qw = (1 + m[10]) / m[14];
    c.multiplyScalar(2 / (c.x * qx + c.y * qy - c.z + c.w * qw));
    m[2] = c.x; m[6] = c.y; m[10] = c.z + 1; m[14] = c.w;
    e.projectionMatrixInverse.copy(e.projectionMatrix).invert();

    const cam = C.copy(G.uCamPos.value), focus = O.copy(G.uFocus.value), close = G.uClose.value, back = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, due = renderer.shadowMap.needsUpdate, { speck, zoom } = pass, undo = this.host.whole();
    pass.speck = speck * 3.5; pass.zoom = zoom * 0.35;        // no dots, and built things in their plainer models much sooner
    G.uCamPos.value.copy(e.position); G.uFocus.value.copy(e.position); G.uClose.value = 30;
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false;
    try { renderer.setRenderTarget(this.target); renderer.clear(); renderer.render(scene, e); } finally {
      renderer.setRenderTarget(back); undo(); pass.speck = speck; pass.zoom = zoom;
      G.uCamPos.value.copy(cam); G.uFocus.value.copy(focus); G.uClose.value = close;
      renderer.shadowMap.autoUpdate = auto; renderer.shadowMap.needsUpdate = due;
    }
  }
}

/** Everything but the grass, low plants and what hides itself from the camera is seen in the water as it is in the air. */
const mirrored = (o: THREE.Object3D): void => { if (o.layers.isEnabled(0) && !o.userData.unmirrored) o.layers.enable(MIRRORED); };
const V = new THREE.Vector3(), F = new THREE.Vector3(), U = new THREE.Vector3(), T = new THREE.Vector3(), C = new THREE.Vector3(), O = new THREE.Vector3(), S = new THREE.Vector2(), M = new THREE.Matrix4(), P = new THREE.Plane(), Q = new THREE.Vector4();
