import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { softLight } from '../player/character/shading';
import { Pose, Skeleton } from './Pose';

const BASE = import.meta.env.BASE_URL + 'models/fauna/';
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** where the left eye is on the model at rest and how large (x, y, z, radius), and the colour of its lid */
interface Eyes { at: THREE.Vector4; lid: THREE.Color; /** which way across the eye the lids meet: along x and z */ across: THREE.Vector2 }

const VERTEX_HEAD = /* glsl */ `
  uniform highp sampler2D tJoints;
  attribute float aRow; attribute vec4 aJoint; attribute vec4 aWeight;
  varying vec4 vCoat; varying vec3 vRest;
  mat4 faunaJoint(float j) {
    int c = int(j) * 3 + 1, r = int(aRow);
    vec4 a = texelFetch(tJoints, ivec2(c, r), 0), b = texelFetch(tJoints, ivec2(c + 1, r), 0), d = texelFetch(tJoints, ivec2(c + 2, r), 0);
    return mat4(a.x, b.x, d.x, 0.0, a.y, b.y, d.y, 0.0, a.z, b.z, d.z, 0.0, a.w, b.w, d.w, 1.0);
  }
`;
const SKIN = /* glsl */ `
  mat4 faunaM = faunaJoint(aJoint.x) * aWeight.x + faunaJoint(aJoint.y) * aWeight.y + faunaJoint(aJoint.z) * aWeight.z + faunaJoint(aJoint.w) * aWeight.w;
`;

const LID_HEAD = /* glsl */ `
  varying vec4 vCoat; varying vec3 vRest;
  uniform vec4 uEye; uniform vec3 uLid; uniform vec2 uAcross;
`;
/** Eyelids: fur drawn down over the eyes, with a dark line where the lids meet, curved like a smile when they are shut (`vCoat.w` = 1). */
const LID = /* glsl */ `
  if (uEye.w > 0.0 && vCoat.w > 0.004) {
    vec3 e = (vec3(abs(vRest.x), vRest.yz) - uEye.xyz) / uEye.w;
    float l = length(e);
    if (l < 1.7) {
      float u = clamp(dot(e.xz, uAcross), -1.3, 1.3), low = -0.12 - 0.42 * (1.0 - u * u), edge = mix(1.35, low, vCoat.w), d = e.y - edge, near = 1.0 - smoothstep(1.05, 1.6, l);
      float lid = max(smoothstep(-0.05, 0.05, d), smoothstep(0.82, 1.0, vCoat.w)) * near;
      float line = (1.0 - smoothstep(0.05, 0.17, abs(d))) * (1.0 - smoothstep(0.85, 1.15, abs(u))) * near;
      diffuseColor.rgb = mix(diffuseColor.rgb, uLid * vColor.rgb * (0.92 + 0.12 * e.y), lid);
      diffuseColor.rgb = mix(diffuseColor.rgb, uLid * 0.09, line);
    }
  }
  diffuseColor.rgb *= vCoat.rgb;
`;

/** Puts the skinning of the animals into one of three's own shaders. */
function skinned(shader: THREE.WebGLProgramParametersWithUniforms, joints: { value: THREE.Texture }, lit: Eyes | null): void {
  shader.uniforms.tJoints = joints;
  if (lit) { shader.uniforms.uEye = { value: lit.at }; shader.uniforms.uLid = { value: lit.lid }; shader.uniforms.uAcross = { value: lit.across }; }
  let v = shader.vertexShader.replace('#include <common>', '#include <common>' + VERTEX_HEAD);
  if (lit) {
    v = v.replace('#include <beginnormal_vertex>', SKIN + 'vec3 objectNormal = mat3(faunaM) * normal; vCoat = texelFetch(tJoints, ivec2(0, int(aRow)), 0); vRest = position;\n    float faunaCoat = floor(vCoat.w * 0.5); vCoat.w -= faunaCoat * 2.0; vMapUv += 0.5 * vec2(mod(faunaCoat, 2.0), floor(faunaCoat * 0.5));')
      .replace('#include <begin_vertex>', 'vec3 transformed = (faunaM * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>' + LID_HEAD).replace('#include <color_fragment>', '#include <color_fragment>' + LID);
  } else v = v.replace('#include <begin_vertex>', SKIN + 'vec3 transformed = (faunaM * vec4(position, 1.0)).xyz;');
  shader.vertexShader = v;
}

function coat(joints: { value: THREE.Texture }, map: THREE.Texture, double: boolean, roughness: number, eyes: Eyes): THREE.MeshStandardMaterial {
  const m = softLight(new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness, side: double ? THREE.DoubleSide : THREE.FrontSide }), { wrap: 0.35, scatter: 0xd8a888, rim: 0.55, rimPower: 2.6 });
  const soft = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => { soft.call(m, shader, renderer); skinned(shader, joints, eyes); };
  m.customProgramCacheKey = () => 'fauna-3';
  return m;
}

/** One vertex-less triangle with every attribute the shader wants, so that it can be compiled before the model is there. */
function stub(): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  for (const [n, k] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['aJoint', 4], ['aWeight', 4]] as const) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k));
  g.setAttribute('aRow', new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
  g.instanceCount = 1;
  return g;
}

let white: THREE.DataTexture | null = null;
const whiteMap = (): THREE.Texture => {
  if (!white) { white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.colorSpace = THREE.SRGBColorSpace; white.needsUpdate = true; }
  return white;
};

/**
 * All animals of one kind, drawn in two calls (a fine model near the camera, a plain one further off). Each animal
 * is a row of joint matrices in a small float texture, written every frame for the animals in view only.
 */
export class Kind {
  readonly near: THREE.Mesh; readonly far: THREE.Mesh;
  skel: Skeleton | null = null;
  /** foremost point of the head at rest: the mouth or the tip of the beak */
  readonly mouth = new THREE.Vector3();
  private data = new Float32Array(4); private tex: THREE.DataTexture; private uniform: { value: THREE.Texture };
  private width = 1; private nNear = 0; private nFar = 0;
  private loading: Promise<void> | null = null;

  constructor(readonly name: string, readonly cap: number, readonly opts: { double?: boolean; roughness?: number; /** left eye: x, y, z, radius */ eye?: [number, number, number, number]; lid?: number; across?: [number, number] } = {}) {
    this.tex = this.makeTexture(4, 1); this.uniform = { value: this.tex };
    const mat = coat(this.uniform, whiteMap(), !!opts.double, opts.roughness ?? 0.78, { at: new THREE.Vector4(...(opts.eye ?? [0, 0, 0, 0])), lid: new THREE.Color(opts.lid ?? 0x000000), across: new THREE.Vector2(...(opts.across ?? [0.86, -0.5])) });
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: mat.side });
    depth.onBeforeCompile = (s) => skinned(s, this.uniform, null);
    depth.customProgramCacheKey = () => 'fauna-depth-1';
    const make = () => {
      const m = new THREE.Mesh(stub(), mat);
      m.customDepthMaterial = depth; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.visible = false; m.matrixAutoUpdate = false; m.name = `fauna-${name}`;
      return m;
    };
    this.near = make(); this.far = make();
  }

  private makeTexture(w: number, h: number): THREE.DataTexture {
    this.data = new Float32Array(w * h * 4);
    const t = new THREE.DataTexture(this.data, w, h, THREE.RGBAFormat, THREE.FloatType);
    t.needsUpdate = true;
    return t;
  }

  /** Fetches the model; the shaders are ready long before (see `stub`), so showing it later costs an upload and no compiling. */
  load(): Promise<void> {
    return this.loading ??= loader.loadAsync(BASE + this.name + '.glb').then((g) => {
      const meshes: THREE.SkinnedMesh[] = [];
      g.scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); });
      const bones = meshes[0].skeleton.bones, skel = new Skeleton(bones.map((b) => ({ name: b.name, parent: bones.indexOf(b.parent as THREE.Bone), offset: b.position })));
      this.width = skel.n * 3 + 1;
      const old = this.tex;
      this.tex = this.makeTexture(this.width, this.cap); this.uniform.value = this.tex; old.dispose();
      const map = (meshes[0].material as THREE.MeshStandardMaterial).map!;
      map.anisotropy = 4;
      (this.near.material as THREE.MeshStandardMaterial).map = map;
      for (const [mesh, lod] of [[this.near, 0], [this.far, 1]] as const) {
        const src = (meshes.find((m) => m.name.endsWith('lod' + lod)) ?? meshes[0]).geometry, geo = new THREE.InstancedBufferGeometry();
        geo.index = src.index;
        for (const [to, from] of [['position', 'position'], ['normal', 'normal'], ['uv', 'uv'], ['color', 'color'], ['aJoint', 'skinIndex'], ['aWeight', 'skinWeight']]) geo.setAttribute(to, src.getAttribute(from) as THREE.BufferAttribute);
        const rows = new Float32Array(this.cap);
        for (let i = 0; i < this.cap; i++) rows[i] = lod ? this.cap - 1 - i : i;       // the two models fill the table from its two ends
        geo.setAttribute('aRow', new THREE.InstancedBufferAttribute(rows, 1));
        geo.instanceCount = 0;
        mesh.geometry.dispose(); mesh.geometry = geo;
      }
      this.findMouth(meshes[0].geometry, skel);
      this.skel = skel;
    });
  }

  private findMouth(geo: THREE.BufferGeometry, skel: Skeleton): void {
    const p = geo.getAttribute('position'), j = geo.getAttribute('skinIndex'), w = geo.getAttribute('skinWeight'), head = skel.at('head');
    this.mouth.set(0, 0, -1e9);
    // (where the jaw has joints of its own, as on the dog, no point of the lips belongs to the head alone)
    for (let sure = 0.9; sure > 0.4 && this.mouth.z < -1e8; sure -= 0.2) for (let i = 0; i < p.count; i++) if (j.getX(i) === head && w.getX(i) > sure && Math.abs(p.getX(i)) < 0.05 && p.getZ(i) > this.mouth.z) this.mouth.set(0, p.getY(i), p.getZ(i));
  }

  begin(): void { this.nNear = this.nFar = 0; }

  /** Adds an animal in this pose to the picture. `coat`: which quarter of the picture it wears, where four are painted side by side. */
  draw(pose: Pose, fine: boolean, tint: THREE.Color, coat = 0): void {
    if (this.nNear + this.nFar >= this.cap) return;
    const row = fine ? this.nNear++ : this.cap - 1 - this.nFar++, o = row * this.width * 4;
    this.data[o] = tint.r; this.data[o + 1] = tint.g; this.data[o + 2] = tint.b; this.data[o + 3] = pose.shut + coat * 2;
    pose.write(this.data, o + 4);
  }

  /** One more near one after the picture has been put together, for a single photo; `withdraw` takes it out again. */
  extra(pose: Pose, tint: THREE.Color): boolean {
    if (!this.skel || this.nNear + this.nFar >= this.cap) return false;
    this.draw(pose, true, tint); this.end();
    return true;
  }
  withdraw(): void { this.nNear--; this.end(); }

  end(): void {
    this.near.visible = this.nNear > 0; this.far.visible = this.nFar > 0;
    if (!this.skel) return;
    (this.near.geometry as THREE.InstancedBufferGeometry).instanceCount = this.nNear;
    (this.far.geometry as THREE.InstancedBufferGeometry).instanceCount = this.nFar;
    if (this.nNear + this.nFar) this.tex.needsUpdate = true;
  }
}
