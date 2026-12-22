import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GameAssets } from '../core/Assets';
import { G, GLSL_COMMON, allUniforms } from '../render/globals';
import type { Dressing } from '../world/Dressing';
import type { Route } from '../world/Route';
import type { Terrain } from '../world/Terrain';
import type { World } from '../world/World';
import type { CaveData } from './data';
import { CaveField } from './field';
import { buildCavePlan, type CavePlan } from './plan';
import { Underground } from './Underground';

const DRAW = 118;               // metres: rock further than this from the camera is lost in the dark and not drawn
const LAMP = new THREE.Color(1.0, 0.8, 0.46);

/** Declarations shared by everything that is lit by the cave's own light. */
const LIT = /* glsl */ `
uniform vec3 uLampPos;
uniform vec3 uLampColor;
uniform vec3 uDayLight;
uniform vec3 uTune;      // strength of the baked light; how much colour it keeps; albedo
/** The light the player carries: falls off with distance, gone by 15 m. */
vec3 lampLight(vec3 p, vec3 n, float open) {
  vec3 L = uLampPos - p;
  float d2 = dot(L, L), w = clamp(1.0 - d2 / 225.0, 0.0, 1.0);
  float ndl = max(dot(n, L * inversesqrt(d2 + 1e-4)), 0.0) * 0.8 + 0.2;
  return uLampColor * (w * w / (1.0 + d2 / 5.3)) * ndl * open;
}
vec3 caveFog(vec3 col, vec3 p, float day) {
  float d = distance(p, uCamPos) * 0.0135;
  return mix(col, vec3(0.003, 0.004, 0.007), (1.0 - exp(-d * d)) * (1.0 - 0.85 * day));
}`;

const ROCK_VERT = /* glsl */ `
#ifdef SPIKE
attribute vec4 aSpike;
#else
attribute vec4 aN;
attribute vec4 aLight;
attribute float aAo;
#endif
varying vec3 vW;
varying vec3 vN;
varying vec3 vLight;
varying float vSky;
varying float vAo;
void main() {
  #ifdef SPIKE
    mat3 m = mat3(instanceMatrix);
    vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vN = normalize(m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]))));
    vLight = aSpike.rgb; vSky = aSpike.a; vAo = 0.85;
  #else
    vec4 w = modelMatrix * vec4(position, 1.0);
    vN = aN.xyz; vLight = aLight.rgb * aLight.rgb * 8.0; vSky = max(aN.w, 0.0); vAo = aAo;
  #endif
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const ROCK_FRAG = /* glsl */ `
precision highp sampler2DArray;
${GLSL_COMMON}
${LIT}
uniform sampler2DArray tLayC;
uniform sampler2DArray tLayN;
varying vec3 vW;
varying vec3 vN;
varying vec3 vLight;
varying float vSky;
varying float vAo;
const float L_CLIFF = 5.0, L_SUMMIT = 6.0, L_PEBBLE = 8.0;
void main() {
  #ifdef MOUTH
    // the passage runs on a little way past the mountainside: only what is under the ground is drawn
    if (vW.y > terrainHeight(vW.xz) + 0.14) discard;
  #endif
  vec3 n = normalize(vN);
  vec3 bw = pow(abs(n), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
  vec3 macro = texture2D(uNoiseTex, vW.xz * 0.013 + vW.y * 0.021).rgb;
  // pale limestone high in the mountain, warm brown rock lower down
  float high = smoothstep(96.0, 128.0, vW.y + (macro.g - 0.5) * 24.0);
  float layer = mix(L_CLIFF, L_SUMMIT, step(0.5, high));
  vec3 q = vW / 3.7;
  vec3 alb = vec3(0.0), wn = vec3(0.0); float h = 0.0;
  if (bw.x > 0.02) { vec3 t = texture(tLayN, vec3(q.zy, layer)).rgb; alb += texture(tLayC, vec3(q.zy, layer)).rgb * bw.x; vec2 tn = t.xy * 2.0 - 1.0; wn += vec3(0.0, tn.y, tn.x) * bw.x; h += t.z * bw.x; }
  if (bw.z > 0.02) { vec3 t = texture(tLayN, vec3(q.xy, layer)).rgb; alb += texture(tLayC, vec3(q.xy, layer)).rgb * bw.z; vec2 tn = t.xy * 2.0 - 1.0; wn += vec3(tn.x, tn.y, 0.0) * bw.z; h += t.z * bw.z; }
  if (bw.y > 0.02) {
    // what is walked on is gravel and grit, the roof is rock
    float gravel = smoothstep(0.72, 0.9, n.y);
    vec3 t = texture(tLayN, vec3(q.xz, layer)).rgb; vec3 c = texture(tLayC, vec3(q.xz, layer)).rgb;
    if (gravel > 0.01) { vec2 uv = vW.xz / 2.6; t = mix(t, texture(tLayN, vec3(uv, L_PEBBLE)).rgb, gravel); c = mix(c, texture(tLayC, vec3(uv, L_PEBBLE)).rgb * vec3(0.8, 0.74, 0.68), gravel); }
    alb += c * bw.y; vec2 tn = t.xy * 2.0 - 1.0; wn += vec3(tn.x, 0.0, tn.y) * bw.y; h += t.z * bw.y;
  }
  // beds of different stone, a hand's width to a metre thick, and rusty seeps down the walls
  float bed = texture2D(uNoiseTex, vec2(vW.y * 0.057 + macro.r * 0.12, 0.31 + macro.b * 0.02)).r;
  alb *= mix(vec3(0.95, 0.88, 0.8), vec3(1.02, 1.02, 1.06), high) * (0.74 + 0.5 * bed) * (0.74 + 0.5 * h);
  float seep = smoothstep(0.6, 0.85, texture2D(uNoiseTex, vec2((vW.x + vW.z) * 0.09, vW.y * 0.012)).g) * (1.0 - abs(n.y));
  alb = mix(alb, alb * vec3(1.25, 0.82, 0.5), seep * 0.55);
  // green where daylight reaches
  float moss = smoothstep(0.1, 0.55, vSky) * smoothstep(0.46, 0.7, macro.b * 0.75 + texture2D(uNoiseTex, vW.xz * 0.11 + vW.y * 0.07).r * 0.4 + h * 0.2) * smoothstep(-0.3, 0.5, n.y);
  alb = mix(alb, vec3(0.1, 0.15, 0.05) * (0.6 + 0.8 * h), moss * 0.62);
  vec3 N = normalize(n + wn * 1.25);

  // torches gutter: the baked light breathes a little, differently from place to place
  float fl = 0.93 + 0.07 * sin(uTime * 9.0 + vW.x * 0.37 + 1.7 * sin(uTime * 5.3 + vW.z * 0.41 + vW.y * 0.3));
  vec3 baked = mix(vec3(dot(vLight, vec3(0.3, 0.5, 0.2))), vLight, uTune.y) * uTune.x;
  alb *= uTune.z;
  vec3 light = baked * fl * (0.82 + 0.3 * h);
  light += uDayLight * vSky * (0.75 + 0.25 * N.y);
  light += lampLight(vW, N, 0.35 + 0.65 * vAo);
  vec3 col = alb * light;
  // damp rock glints in the lamp
  vec3 V = normalize(uCamPos - vW), Ld = normalize(uLampPos - vW);
  float spec = pow(max(dot(N, normalize(V + Ld)), 0.0), 34.0);
  col += uLampColor * spec * 0.05 * clamp(1.0 - distance(uLampPos, vW) / 9.0, 0.0, 1.0) * (0.3 + bed);
  col = caveFog(col, vW, vSky);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function hsl(h: number, s: number, l: number): THREE.Color { return new THREE.Color().setHSL(h, s, l); }

/**
 * 回声洞: the cave inside the mountain. Draws the rock (meshed and lit by tools/cave/bake.mjs), the torches, crystals,
 * glow-worms, stalactites, water and ladders, opens the ground at the mouths, and while the player is inside
 * takes over the ground (see Underground) and the light.
 */
export class Cave {
  readonly group = new THREE.Group();
  readonly plan: CavePlan;
  readonly field: CaveField;
  readonly under: Underground;
  /** 0 out in the open, 1 well inside. */
  depth = 0;
  /** True when the player has just come in (for a message), cleared by whoever reads it. */
  entered = false;
  private readonly data: CaveData;
  private readonly chunks: { mesh: THREE.Mesh; centre: THREE.Vector3; radius: number }[] = [];
  private readonly lampUniforms = { uLampPos: { value: new THREE.Vector3(0, -1e4, 0) }, uLampColor: { value: new THREE.Color(0, 0, 0) }, uDayLight: { value: new THREE.Color(1, 1, 1) }, uTune: { value: new THREE.Vector3(0.34, 0.8, 0.85) } };
  /** Balance of the lighting: baked light, saturation and albedo are in `uTune`; these are daylight (sun, sky), the lamp, and the light on the character. */
  readonly tune = { sun: 0.16, sky: 0.24, lamp: 2.4, body: 0.34, key: 0.6 };
  private readonly firefly: THREE.Sprite;
  private readonly lamp = new THREE.Vector3();
  private readonly lightGrid = new Map<number, number[]>();
  private readonly mouths: THREE.Vector3[] = [];
  private hiddenOutdoors: THREE.Object3D[] | null = null;
  private wasActive = false;
  private lampOn = 0;
  private beam: THREE.Mesh | null = null;
  private readonly amb = new THREE.Color();
  private readonly key = new THREE.Color();
  private readonly keyDir = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly tmpC = new THREE.Color();

  constructor(private world: World, assets: GameAssets, terrain: Terrain) {
    const data = this.data = assets.cave;
    this.plan = buildCavePlan();
    this.field = new CaveField(this.plan.tubes, this.plan.rooms, this.plan.solids);
    this.under = new Underground(this.field, (x, z) => world.surfaceTerrainAt(x, z), this.plan.waters);
    world.under = this.under;

    // ---- the ground opens at the mouths, and nothing grows in them
    terrain.cutHoles(data.holes.map((h) => {
      const volume = new THREE.Data3DTexture(h.vol, h.n[0], h.n[1], h.n[2]);
      volume.format = THREE.RedFormat; volume.type = THREE.UnsignedByteType;
      volume.minFilter = volume.magFilter = THREE.LinearFilter; volume.unpackAlignment = 1;
      volume.wrapS = volume.wrapT = volume.wrapR = THREE.ClampToEdgeWrapping;
      volume.needsUpdate = true;
      return { cx: h.chunk[0], cz: h.chunk[1], volume, origin: new THREE.Vector3(...h.origin), size: new THREE.Vector3(...h.size) };
    }));
    for (const h of data.holes) {
      this.mouths.push(new THREE.Vector3(...h.centre));
      world.keepClear(h.centre[0], h.centre[2], Math.sqrt(h.area) * 0.8 + 3);
    }
    this.planDressing();

    // ---- rock
    const uniforms = () => ({ ...allUniforms(), ...this.lampUniforms, tLayC: { value: assets.terrain.color }, tLayN: { value: assets.terrain.normal } });
    const rock = new THREE.ShaderMaterial({ uniforms: uniforms(), vertexShader: ROCK_VERT, fragmentShader: ROCK_FRAG });
    const rockMouth = new THREE.ShaderMaterial({ uniforms: uniforms(), vertexShader: ROCK_VERT, fragmentShader: ROCK_FRAG, defines: { MOUTH: '' } });
    const half = 8;
    for (const c of data.chunks) {
      const g = new THREE.BufferGeometry();
      const ib = new THREE.InterleavedBuffer(c.pos, 4);
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
      g.setAttribute('aAo', new THREE.InterleavedBufferAttribute(ib, 1, 3, true));
      g.setAttribute('aN', new THREE.BufferAttribute(c.nrm, 4, true));
      g.setAttribute('aLight', new THREE.BufferAttribute(c.col, 4, true));
      g.setIndex(new THREE.BufferAttribute(c.idx, 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const centre = new THREE.Vector3(c.origin[0] + half, c.origin[1] + half, c.origin[2] + half);
      const mouth = this.mouths.some((m) => Math.abs(m.x - centre.x) < half + 16 && Math.abs(m.z - centre.z) < half + 16 && Math.abs(m.y - centre.y) < half + 30);
      const mesh = new THREE.Mesh(g, mouth ? rockMouth : rock);
      mesh.position.set(c.origin[0], c.origin[1], c.origin[2]);
      mesh.scale.setScalar(data.unit);
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      mesh.visible = false;
      this.group.add(mesh);
      this.chunks.push({ mesh, centre, radius: 14 });
    }

    this.buildSpikes(uniforms);
    this.buildTorches();
    this.buildCrystals();
    this.buildWorms();
    this.buildWater(assets);
    this.buildBeam();

    // the light the player is given inside: a firefly that keeps them company
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g2 = c.getContext('2d')!, gr = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,236,170,0.85)'); gr.addColorStop(0.5, 'rgba(255,190,90,0.22)'); gr.addColorStop(1, 'rgba(255,170,60,0)');
    g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    this.firefly = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(2.6, 2.2, 1.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.firefly.scale.setScalar(0.001);
    this.group.add(this.firefly);

    // the cave's own lights, by 16 m cell, for lighting the player
    const L = data.lights;
    for (let i = 0; i < L.length; i += 8) {
      const R = L[i + 7];
      for (let a = Math.floor((L[i] - R) / 16); a <= Math.floor((L[i] + R) / 16); a++) for (let b = Math.floor((L[i + 2] - R) / 16); b <= Math.floor((L[i + 2] + R) / 16); b++) {
        const k = a * 4096 + b; let list = this.lightGrid.get(k);
        if (!list) { list = []; this.lightGrid.set(k, list); }
        list.push(i);
      }
    }
  }

  // ---------------------------------------------------------------- pieces
  private buildSpikes(uniforms: () => Record<string, THREE.IUniform>): void {
    const S = this.data.spikes, n = S.length / 9;
    if (!n) return;
    const geo = new THREE.ConeGeometry(1, 1, 7, 3, true);
    geo.translate(0, 0.5, 0);
    // a little crooked, so they do not read as cones
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)); const k = 1 + 0.16 * Math.sin(a * 3 + y * 5) * (1 - y); p.setX(i, p.getX(i) * k + 0.1 * Math.sin(y * 4.2) * y); p.setZ(i, p.getZ(i) * k); }
    geo.computeVertexNormals();
    const mat = new THREE.ShaderMaterial({ uniforms: uniforms(), vertexShader: ROCK_VERT, fragmentShader: ROCK_FRAG, defines: { SPIKE: '', MOUTH: '' } });
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    const light = new Float32Array(n * 4), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const o = i * 9, len = S[o + 3], r = S[o + 4];
      e.set(len < 0 ? Math.PI : 0, i * 2.4, (Math.sin(i * 12.9898) * 0.5) * 0.12);
      q.setFromEuler(e);
      m.compose(v.set(S[o], S[o + 1], S[o + 2]), q, sc.set(r, Math.abs(len), r));
      mesh.setMatrixAt(i, m);
      light.set([S[o + 5], S[o + 6], S[o + 7], S[o + 8]], i * 4);
    }
    geo.setAttribute('aSpike', new THREE.InstancedBufferAttribute(light, 4));
    mesh.frustumCulled = false;
    this.group.add(mesh);
  }

  private buildTorches(): void {
    const T = this.data.torches, n = T.length / 5;
    if (!n) return;
    // bracket: a stick leaning out from the wall with a cup of pitch on its end
    const stick = new THREE.CylinderGeometry(0.028, 0.036, 0.62, 6); stick.translate(0, 0.31, 0);
    const cup = new THREE.CylinderGeometry(0.075, 0.04, 0.13, 7); cup.translate(0, 0.64, 0);
    const band = new THREE.CylinderGeometry(0.05, 0.05, 0.04, 7); band.translate(0, 0.5, 0);
    const col = (g: THREE.BufferGeometry, r: number, gg: number, b: number) => { const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = r; a[i + 1] = gg; a[i + 2] = b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    const geo = mergeGeometries([col(stick, 0.2, 0.11, 0.05), col(cup, 0.09, 0.075, 0.065), col(band, 0.06, 0.055, 0.05)])!;
    geo.rotateX(0.62);                                             // leaning along +z
    const brackets = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
    // flame and glow: two upright cards per torch
    const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, 0.5, 0);
    const fg = new THREE.InstancedBufferGeometry();
    fg.index = quad.index; fg.setAttribute('position', quad.attributes.position); fg.setAttribute('uv', quad.attributes.uv);
    const base = new Float32Array(n * 2 * 3), info = new Float32Array(n * 2 * 4);
    for (let i = 0; i < n; i++) {
      const o = i * 5, nx = T[o + 3], nz = T[o + 4];
      q.setFromAxisAngle(up, Math.atan2(nx, nz));
      m.compose(v.set(T[o], T[o + 1], T[o + 2]), q, one);
      brackets.setMatrixAt(i, m);
      const fx = T[o] + nx * 0.4, fy = T[o + 1] + 0.56, fz = T[o + 2] + nz * 0.4, seed = (i * 0.618) % 1;
      base.set([fx, fy, fz, fx, fy + 0.12, fz], i * 6);
      info.set([seed, 0.3, 0.62, 0, seed, 1.9, 1.9, 1], i * 8);
    }
    fg.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 3));
    fg.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4));
    fg.instanceCount = n * 2;
    const flames = new THREE.Mesh(fg, new THREE.ShaderMaterial({
      uniforms: { uTime: G.uTime, uNoiseTex: G.uNoiseTex },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 aBase; attribute vec4 aInfo;
        varying vec2 vUv; varying float vSeed; varying float vKind;
        void main() {
          vUv = uv; vSeed = aInfo.x; vKind = aInfo.w;
          vec3 toCam = normalize(cameraPosition - aBase);
          vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
          vec3 upv = vKind > 0.5 ? cross(toCam, right) : vec3(0.0, 1.0, 0.0);
          vec3 p = aBase + right * position.x * aInfo.y + upv * (position.y - vKind * 0.5) * aInfo.z + toCam * 0.06;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform sampler2D uNoiseTex;
        varying vec2 vUv; varying float vSeed; varying float vKind;
        void main() {
          float t = uTime * 1.5 + vSeed * 17.0;
          if (vKind > 0.5) {         // the glow round the flame
            float r = length(vUv - 0.5) * 2.0;
            float a = pow(max(1.0 - r, 0.0), 2.6) * (0.2 + 0.035 * sin(t * 6.0) + 0.02 * sin(t * 13.7));
            gl_FragColor = vec4(vec3(1.0, 0.52, 0.16) * 1.5, a);
          } else {
            float n1 = texture2D(uNoiseTex, vec2(vUv.x * 0.3 + vSeed, vUv.y * 0.28 - t * 0.42)).r;
            float n2 = texture2D(uNoiseTex, vec2(vUv.x * 0.7 + vSeed * 3.0, vUv.y * 0.6 - t * 0.8)).g;
            float x = (vUv.x - 0.5) * 2.0 + (n1 - 0.5) * 0.9 * vUv.y;
            float wd = mix(0.8, 0.05, pow(vUv.y, 0.75)) * (0.7 + 0.6 * n2);
            float body = smoothstep(wd, wd * 0.3, abs(x)) * smoothstep(0.0, 0.1, vUv.y) * smoothstep(1.0, 0.5, vUv.y + (n1 - 0.5) * 0.6);
            vec3 col = mix(vec3(1.0, 0.22, 0.03), vec3(1.0, 0.7, 0.22), body);
            col = mix(col, vec3(1.0, 0.93, 0.7), smoothstep(0.55, 1.0, body) * (1.0 - vUv.y));
            gl_FragColor = vec4(col * 3.2, body);
          }
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    brackets.frustumCulled = false; flames.frustumCulled = false;
    flames.renderOrder = 4;
    this.group.add(brackets, flames);
  }

  private buildCrystals(): void {
    const C = this.data.crystals, n = C.length / 5;
    if (!n) return;
    // a cluster of shards, each a six-sided spike
    const shards: THREE.BufferGeometry[] = [];
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let k = 0; k < 9; k++) {
      const h = k === 0 ? 1.5 : 0.5 + rnd() * 0.9, g = new THREE.CylinderGeometry(0.02, 0.1 + rnd() * 0.07, h, 6, 1);
      g.translate(0, h / 2, 0);
      const tilt = k === 0 ? 0.1 : 0.25 + rnd() * 0.7, yaw = rnd() * 6.283;
      g.rotateZ(tilt); g.rotateY(yaw);
      g.translate(Math.cos(yaw) * 0.12 * (k ? 1 : 0), 0, -Math.sin(yaw) * 0.12 * (k ? 1 : 0));
      shards.push(g.toNonIndexed());
    }
    const geo = mergeGeometries(shards)!;
    geo.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      uniforms: { uTime: G.uTime, uCamPos: G.uCamPos },
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vW; varying vec3 vC; varying float vH;
        void main() {
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vC = instanceColor; vH = position.y;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform vec3 uCamPos;
        varying vec3 vN; varying vec3 vW; varying vec3 vC; varying float vH;
        void main() {
          float f = 1.0 - abs(dot(normalize(vN), normalize(uCamPos - vW)));
          float pulse = 0.85 + 0.15 * sin(uTime * 1.1 + vW.x * 1.7 + vW.z * 1.3);
          vec3 col = vC * (0.55 + 1.9 * f * f + 0.9 * smoothstep(0.2, 1.3, vH)) * pulse + vec3(1.0) * pow(f, 6.0) * 0.5;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const o = i * 5;
      q.setFromEuler(e.set(0, i * 1.9, 0));
      m.compose(v.set(C[o], C[o + 1], C[o + 2]), q, sc.setScalar(C[o + 3]));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, hsl(C[o + 4], 0.8, 0.5).multiplyScalar(1.5));
    }
    mesh.frustumCulled = false;
    this.group.add(mesh);
  }

  private wormMat: THREE.ShaderMaterial | null = null;
  private buildWorms(): void {
    const W = this.data.worms, n = W.length / 3;
    if (!n) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(W), 3));
    const seed = new Float32Array(n);
    for (let i = 0; i < n; i++) seed[i] = (i * 0.7548) % 1;
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.wormMat = new THREE.ShaderMaterial({
      uniforms: { uTime: G.uTime, uScale: { value: 600 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uScale; uniform float uTime; varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float size = (0.05 + 0.07 * aSeed) * uScale / max(-mv.z, 0.5);
          vA = (0.55 + 0.45 * sin(uTime * (0.4 + aSeed * 0.9) + aSeed * 40.0)) * clamp(size / 1.6, 0.25, 1.0) * clamp(1.5 - (-mv.z) / 60.0, 0.0, 1.0);
          gl_PointSize = max(size, 1.6);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float a = pow(max(1.0 - r, 0.0), 1.6) * vA;
          gl_FragColor = vec4(vec3(0.35, 1.0, 0.82) * 2.2, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const pts = new THREE.Points(g, this.wormMat);
    pts.frustumCulled = false;
    pts.renderOrder = 3;
    this.group.add(pts);
  }

  private buildWater(assets: GameAssets): void {
    for (const w of this.plan.waters) {
      if (w.hidden) continue;
      const geo = new THREE.CircleGeometry(1, 40);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        uniforms: { ...this.lampUniforms, uTime: G.uTime, uCamPos: G.uCamPos, uNoiseTex: G.uNoiseTex, tWaterN: { value: assets.tex.water_n } },
        transparent: true, depthWrite: false,
        vertexShader: /* glsl */ `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform vec3 uCamPos; uniform sampler2D uNoiseTex; uniform sampler2D tWaterN;
          uniform vec3 uLampPos; uniform vec3 uLampColor;
          varying vec3 vW;
          void main() {
            vec2 uv = vW.xz * 0.11;
            vec3 a = texture2D(tWaterN, uv + uTime * vec2(0.011, 0.007)).xyz * 2.0 - 1.0;
            vec3 b = texture2D(tWaterN, uv * 1.7 - uTime * vec2(0.008, 0.012)).xyz * 2.0 - 1.0;
            vec3 N = normalize(vec3(a.x + b.x, 5.0, a.y + b.y));
            vec3 V = normalize(uCamPos - vW);
            float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
            // still black water: it shows the lamp, and the glow-worms on the roof like stars
            vec3 L = uLampPos - vW; float d2 = dot(L, L);
            float spec = pow(max(dot(N, normalize(normalize(L) + V)), 0.0), 260.0) / (1.0 + d2 * 0.05);
            vec2 ruv = (vW.xz + N.xz * 2.5 + V.xz * 1.2) * 0.23;
            float stars = smoothstep(0.8, 0.93, texture2D(uNoiseTex, ruv).r) * smoothstep(0.5, 0.8, texture2D(uNoiseTex, ruv * 0.13 + 0.4).g);
            vec3 col = vec3(0.012, 0.05, 0.062) * (0.6 + 1.6 * fres) + vec3(0.3, 1.0, 0.82) * stars * (0.25 + 0.75 * fres) * 0.9 + uLampColor * spec * 0.22;
            col += uLampColor * 0.02 / (1.0 + d2 * 0.05);
            gl_FragColor = vec4(col, mix(0.62, 0.95, fres));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }));
      mesh.position.set(w.x, w.level, w.z);
      mesh.rotation.y = -w.yaw;
      mesh.scale.set(w.rx, 1, w.rz);
      mesh.renderOrder = 2;
      this.group.add(mesh);
    }
  }

  /** Daylight falling down the summit shaft into 天光厅. */
  private buildBeam(): void {
    const sky = this.plan.mouths.find((m) => m.shaft), hole = this.data.holes.find((h) => h.id === sky?.id);
    if (!sky || !hole) return;
    const floor = this.field.floorBelow(sky.x, hole.centre[1] - 12, sky.z, 60), top = hole.centre[1], h = top - floor;
    const geo = new THREE.CylinderGeometry(1.9, 3.1, h, 28, 1, true);
    this.beam = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { uCamPos: G.uCamPos, uColor: { value: new THREE.Color() }, uTime: G.uTime, uNoiseTex: G.uNoiseTex },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `varying vec3 vW; varying vec3 vN; varying float vY; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vY = uv.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uCamPos; uniform vec3 uColor; uniform float uTime; uniform sampler2D uNoiseTex;
        varying vec3 vW; varying vec3 vN; varying float vY;
        void main() {
          float facing = abs(dot(normalize(vN), normalize(uCamPos - vW)));
          float dust = 0.7 + 0.6 * texture2D(uNoiseTex, vec2(atan(vN.z, vN.x) * 0.6, vW.y * 0.03 - uTime * 0.01)).r;
          float a = pow(facing, 1.6) * (0.25 + 0.75 * vY) * smoothstep(0.0, 0.12, vY) * dust * 0.045;
          gl_FragColor = vec4(uColor, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.beam.position.set(sky.x, floor + h / 2, sky.z);
    this.beam.renderOrder = 5;
    this.group.add(this.beam);
  }

  // ---------------------------------------------------------------- outside
  private readonly rocks: { asset: string; x: number; z: number; yaw: number; scale: number; sink: number }[] = [];
  private readonly boards: { x: number; z: number; yaw: number; text: string; sub: string }[] = [];

  /** Boulders either side of each mouth and a board that says where it leads. Decided now, so the plants keep off. */
  private planDressing(): void {
    const w = this.world;
    const SIGN: Record<string, [string, string]> = {
      main: ['回声洞', '大洞口 · 山里还有六个出口'], tide: ['潮音洞', '回声洞北口 · 千回梯上山腰'], pine: ['听松洞', '回声洞西口 · 通滴水厅'],
      gully: ['溪谷洞', '回声洞南口 · 盘云梯通峰顶'], east: ['东坡洞', '回声洞东口 · 通晶洞'],
    };
    let seed = 23;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (const m of this.plan.mouths) {
      if (m.shaft || !SIGN[m.id]) continue;
      // which way is out: away from the passage a few metres in
      let inner: { x: number; z: number } | null = null, bd = 1e9;
      for (const path of this.plan.paths) for (const a of path.pts) {
        const d = Math.abs(Math.hypot(a.x - m.x, a.z - m.z) - 8) + Math.abs(a.y - m.y) * 0.4;
        if (d < bd && w.surfaceTerrainAt(a.x, a.z) > a.y + 3) { bd = d; inner = a; }
      }
      if (!inner) continue;
      let ox = m.x - inner.x, oz = m.z - inner.z; const l = Math.hypot(ox, oz); ox /= l; oz /= l;
      const sx = -oz, sz = ox;
      const hole = (x: number, z: number) => this.under.holeAt(x, z) || this.field.sdf(x, w.surfaceTerrainAt(x, z) + 0.8, z) < 0.6;
      for (const sg of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          const side = 3.3 + k * 1.5 + rnd() * 0.8, fwd = 0.5 - k * 1.3 + rnd() * 1.6;
          const x = m.x + sx * sg * side + ox * fwd, z = m.z + sz * sg * side + oz * fwd;
          if (hole(x, z)) continue;
          const big = k === 2;
          this.rocks.push({ asset: big ? `rockL${1 + Math.floor(rnd() * 3)}` : `rockM${1 + Math.floor(rnd() * 4)}`, x, z, yaw: rnd() * 6.28, scale: big ? 0.75 + rnd() * 0.3 : 0.9 + rnd() * 0.6, sink: big ? 1.1 : 0.35 });
          w.keepClear(x, z, big ? 2.4 : 1.3);
        }
      }
      // the board stands beside the way in, facing whoever arrives
      for (const [side, fwd] of [[3.4, 5.5], [-3.4, 5.5], [4.2, 3.5], [-4.2, 3.5]]) {
        const x = m.x + sx * side + ox * fwd, z = m.z + sz * side + oz * fwd;
        if (hole(x, z) || w.steepAt(x, z) < 0.8 || w.surfaceTerrainAt(x, z) < 0.6) continue;
        this.boards.push({ x, z, yaw: Math.atan2(ox, oz), text: SIGN[m.id][0], sub: SIGN[m.id][1] });
        w.keepClear(x, z, 1.4);
        break;
      }
    }
  }

  /** Hand the outdoor pieces to the dressing (which draws and culls them). Call before `dressing.build()`. */
  dress(dressing: Dressing): void {
    for (const r of this.rocks) if (dressing.has(r.asset)) dressing.place(r.asset, r.x, r.z, r.yaw, { scale: r.scale, sink: r.sink, far: 260 });
    for (const b of this.boards) {
      if (!dressing.has('noticeBoard')) break;
      dressing.place('noticeBoard', b.x, b.z, b.yaw, { solid: 'post', far: 160 });
      dressing.label(b.text, b.x + Math.sin(b.yaw) * 0.06, this.world.surfaceTerrainAt(b.x, b.z) + 1.4, b.z + Math.cos(b.yaw) * 0.06, b.yaw, 1.4, 0.95, { color: '#3a2a1c', sub: b.sub });
    }
  }

  /** Stand the ladders up and make them climbable. Call after the trail's own ladders are registered. */
  attach(route: Route, assets: GameAssets): void {
    const parts: THREE.BufferGeometry[] = [];
    const pole = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
      const d = b.clone().sub(a), len = d.length(), g = new THREE.CylinderGeometry(r, r, len, 6, 1);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
      g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      parts.push(g);
    };
    for (const L of this.data.ladders) {
      const foot = new THREE.Vector3(...L.foot), head = new THREE.Vector3(...L.head), exit = new THREE.Vector3(...L.exit);
      const l = route.addLadder(foot, head, exit, L.side);
      l.speed = head.y - foot.y > 20 ? 3.6 : 2.6;
      const d = head.clone().sub(foot), len = d.length();
      d.divideScalar(len);
      const sd = new THREE.Vector3(-Math.sin(l.fixed!), 0, Math.cos(l.fixed!));
      const a = foot.clone().addScaledVector(d, -0.3), b = head.clone().addScaledVector(d, 1.05);
      for (const sg of [-1, 1]) pole(a.clone().addScaledVector(sd, sg * 0.27), b.clone().addScaledVector(sd, sg * 0.27), 0.042);
      for (let s = 0.08; s < len + 0.9; s += 0.3) { const c = foot.clone().addScaledVector(d, s); pole(c.clone().addScaledVector(sd, -0.27), c.clone().addScaledVector(sd, 0.27), 0.022); }
    }
    if (!parts.length) return;
    const tex = assets.tex.planks_c;
    const mesh = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.5, 0.42, 0.34) }));
    this.group.add(mesh);
  }

  // ---------------------------------------------------------------- every frame
  /** Is the player underground? Call first thing in a frame, before anything asks the world about the ground. */
  track(pos: THREE.Vector3): void {
    this.under.track(pos.x, pos.y, pos.z);
    if (this.under.active && !this.wasActive) this.entered = true;
    this.wasActive = this.under.active;
  }

  /** The light of the cave at a point in its air, without shadows: ambient colour, and the strongest single light. */
  private lightAt(x: number, y: number, z: number): void {
    const L = this.data.lights, list = this.lightGrid.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16));
    this.amb.setRGB(0, 0, 0); this.key.setRGB(0, 0, 0); this.keyDir.set(0, 1, 0);
    let best = 0;
    if (list) for (const i of list) {
      const dx = L[i] - x, dy = L[i + 1] - y, dz = L[i + 2] - z, d2 = dx * dx + dy * dy + dz * dz, R = L[i + 7];
      if (d2 > R * R) continue;
      const win = 1 - (d2 / (R * R)) ** 2, att = (win * win) / (1 + d2 / (L[i + 6] * L[i + 6]));
      this.amb.r += L[i + 3] * att; this.amb.g += L[i + 4] * att; this.amb.b += L[i + 5] * att;
      const s = (L[i + 3] + L[i + 4] + L[i + 5]) * att;
      if (s > best) { best = s; this.key.setRGB(L[i + 3] * att, L[i + 4] * att, L[i + 5] * att); this.keyDir.set(dx, dy, dz).normalize(); }
    }
  }

  /**
   * Draw distance, the player's lamp, and the light on everything that is not rock (the character, what they carry).
   * Call after the sky has set the sun for this frame: inside, the sun and sky light are swapped for the cave's.
   */
  update(dt: number, time: number, player: { pos: THREE.Vector3; yaw: number }, camera: THREE.PerspectiveCamera, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight, scene: THREE.Scene, viewportH: number): void {
    const p = player.pos, cam = camera.position, active = this.under.active;
    let near = Infinity;
    for (const m of this.mouths) near = Math.min(near, m.distanceTo(p));
    const want = active ? THREE.MathUtils.smoothstep(near, 3, 24) : 0;
    this.depth += (want - this.depth) * (1 - Math.exp(-dt * 5));
    if (!active && this.depth < 0.01) this.depth = 0;

    // rock: only what is near enough to be seen; nothing at all when the player is far from every mouth
    let camNear = Infinity;
    for (const m of this.mouths) camNear = Math.min(camNear, m.distanceTo(cam));
    const show = active || camNear < 150;
    this.group.visible = show;
    if (show) for (const c of this.chunks) c.mesh.visible = c.centre.distanceTo(cam) < DRAW + c.radius;

    // the firefly: at the shoulder, wandering a little
    this.lampOn += ((active ? 1 : 0) - this.lampOn) * (1 - Math.exp(-dt * 2.5));
    const a = time * 0.9;
    this.lamp.set(p.x + Math.cos(a) * 0.42 + Math.sin(player.yaw) * 0.15, p.y + 1.72 + Math.sin(time * 1.7) * 0.12, p.z + Math.sin(a) * 0.42 + Math.cos(player.yaw) * 0.15);
    const lampI = this.tune.lamp * this.lampOn * (0.92 + 0.08 * Math.sin(time * 7.1));
    this.lampUniforms.uLampPos.value.copy(this.lamp);
    this.lampUniforms.uLampColor.value.copy(LAMP).multiplyScalar(lampI);
    this.firefly.position.copy(this.lamp);
    this.firefly.scale.setScalar(Math.max(0.001, 0.34 * this.lampOn));
    // daylight that reaches in at the mouths: what the sun and sky are giving right now
    this.lampUniforms.uDayLight.value.copy(G.uSunColor.value).multiplyScalar(this.tune.sun).add(this.tmpC.copy(G.uAmbient.value).multiplyScalar(this.tune.sky));
    if (this.beam) (this.beam.material as THREE.ShaderMaterial).uniforms.uColor.value.copy(G.uSunColor.value).multiplyScalar(0.9).add(this.tmpC.copy(G.uAmbient.value).multiplyScalar(0.25));
    if (this.wormMat) this.wormMat.uniforms.uScale.value = viewportH / (2 * Math.tan((camera.fov * Math.PI) / 360));

    // the character and whatever else uses the scene's lights: sun and sky give way to torchlight
    const d = this.depth;
    sun.shadow.intensity = 1 - d;       // the mountain overhead must not shade what the torches light
    if (d > 0) {
      this.lightAt(p.x, p.y + 1.1, p.z);
      const lampAmb = lampI * 0.16;
      const b = this.tune.body * 0.3;
      this.tmpC.setRGB(this.amb.r * b + LAMP.r * lampAmb + 0.012, this.amb.g * b + LAMP.g * lampAmb + 0.014, this.amb.b * b + LAMP.b * lampAmb + 0.02);
      const ambI = Math.max(this.tmpC.r, this.tmpC.g, this.tmpC.b, 1e-3);
      this.tmpC.multiplyScalar(1 / ambI);
      hemi.color.lerp(this.tmpC, d);
      hemi.groundColor.lerp(this.tmpC.multiplyScalar(0.55), d);
      hemi.intensity += (ambI * 2.2 - hemi.intensity) * d;
      // the sun becomes the nearest flame (or, with none near, the firefly)
      let keyI = Math.max(this.key.r, this.key.g, this.key.b);
      if (keyI < lampI * 0.25) { this.key.copy(LAMP).multiplyScalar(lampI * 0.3); keyI = lampI * 0.3; this.keyDir.set(Math.cos(a) * 0.5, 0.8, Math.sin(a) * 0.5).normalize(); }
      this.tmpC.copy(this.key).multiplyScalar(1 / Math.max(keyI, 1e-3));
      sun.color.lerp(this.tmpC, d);
      sun.intensity += (Math.min(keyI * this.tune.key, 2.2) - sun.intensity) * d;
      const dir = this.tmp.copy(sun.position).sub(sun.target.position).normalize().lerp(this.keyDir, d).normalize();
      sun.position.copy(sun.target.position).addScaledVector(dir, 300);
    }

    // far inside, the island above is not drawn at all
    // (the sky stays, so a far mouth still shows as a patch of daylight)
    this.hideOutdoors(scene, active && near > (this.hiddenOutdoors ? 40 : 46));
  }

  private hideOutdoors(scene: THREE.Scene, hide: boolean): void {
    if (hide === !!this.hiddenOutdoors) return;
    if (!hide) { for (const o of this.hiddenOutdoors!) o.visible = true; this.hiddenOutdoors = null; return; }
    const hasLight = (o: THREE.Object3D): boolean => { let f = false; o.traverse((c) => { if ((c as THREE.Light).isLight) f = true; }); return f; };
    // never anything with a light in it: a light that goes dark rebuilds every shader (see Game.prewarm)
    this.hiddenOutdoors = scene.children.filter((o) => o.visible && o !== this.group && !this.keep.has(o) && !(o as THREE.Camera).isCamera && !hasLight(o));
    for (const o of this.hiddenOutdoors) o.visible = false;
  }
  /** Things that stay drawn when the island is hidden (the player). */
  readonly keep = new Set<THREE.Object3D>();

  /** Name of the part of the cave the player is in, or null out of doors. */
  zoneName(p: THREE.Vector3): string | null {
    if (!this.under.active) return null;
    let best: string | null = null, bd = Infinity;
    for (const q of this.plan.places) {
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < q.r && Math.abs(p.y - q.y) < q.r * 0.6 + 6 && d / q.r < bd) { bd = d / q.r; best = q.name; }
    }
    if (best) return best;
    for (const path of this.plan.paths) for (const a of path.pts) {
      const d = Math.hypot(a.x - p.x, a.z - p.z) + Math.abs(a.y - p.y);
      if (d < bd) { bd = d; best = path.name; }
    }
    return bd < 9 && best ? best : '回声洞';
  }

  blurb(name: string): string { return this.plan.places.find((q) => q.name === name)?.blurb ?? (name === '回声洞' ? '' : '回声洞'); }
}
