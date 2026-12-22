import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PropPart } from '../../core/Assets';
import { halved } from '../../core/phoneTextures';
import { G } from '../../render/globals';
import { joinShadows } from '../../render/joinShadows';
import { mistOnly } from '../../render/mist';
import { pass } from '../../render/passes';

/**
 * Materials for the ship, the sailing dinghies, the jetty and the buoys (public/models/sail.glb). The part's kind picks
 * the look. Colours are baked per vertex with their crevices; photographed grain is laid over them by uv (in metres).
 *
 * The second uv set stands in for lights the game does not have (lights may never appear or vanish during play):
 *   x  lantern light falling on the vertex, y  how much sky it sees. Rooms below deck are dark and lantern-lit by it.
 */
interface Look {
  rough: number;
  metal?: number;
  /** strength of the mirrored sky, and reflectance looking straight at the surface */
  gloss?: number;
  f0?: number;
  /** photographed grain: file in public/villa/mat, metres the picture covers, its mean colour */
  tex?: keyof typeof TEX;
  /** how much of the picture's own hue comes through */
  hue?: number;
  /** painted planks along the hull: seams every so many metres */
  strakes?: number;
  double?: boolean;
}

const TEX = {
  deck: { size: 2.3, mean: [0.516, 0.281, 0.139], n: 0.6 },
  teak: { size: 1.1, mean: [0.141, 0.038, 0.006], n: 0.35 },
  oak: { size: 1.3, mean: [0.204, 0.128, 0.075], n: 0.5 },
  linen: { size: 0.36, mean: [0.577, 0.542, 0.493], n: 0.7 },
} as const;

const LOOKS: Record<string, Look> = {
  hull: { rough: 0.5, gloss: 0.4, f0: 0.045, strakes: 0.235 },
  tint: { rough: 0.35, gloss: 0.55, f0: 0.05 },
  paint: { rough: 0.5, gloss: 0.4, f0: 0.045 },
  gilt: { rough: 0.34, metal: 0.55, gloss: 0.75, f0: 0.62 },
  brass: { rough: 0.3, metal: 0.6, gloss: 0.8, f0: 0.62 },
  iron: { rough: 0.55, metal: 0.4, gloss: 0.22, f0: 0.3 },
  gun: { rough: 0.38, metal: 0.5, gloss: 0.5, f0: 0.42 },
  china: { rough: 0.18, gloss: 0.8, f0: 0.05 },
  dark: { rough: 0.9 },
  felt: { rough: 1 },
  paper: { rough: 0.9 },
  rubber: { rough: 0.7, gloss: 0.15 },
  wood: { rough: 0.55, gloss: 0.22, f0: 0.04, tex: 'teak', hue: 0.25 },
  spar: { rough: 0.5, gloss: 0.28, f0: 0.04, tex: 'oak', hue: 0.3 },
  deck: { rough: 0.78, tex: 'deck', hue: 0.6 },
  floor: { rough: 0.42, gloss: 0.3, f0: 0.045, tex: 'deck', hue: 0.8 },
  cloth: { rough: 0.95, tex: 'linen', hue: 0.2, double: true },
  rope: { rough: 0.95 },
  /** everything of a model at once, from so far away that wood, brass and rope are only colours (see Many) */
  far: { rough: 0.6, gloss: 0.25, double: true },
};

/** Lantern light: brighter to the eye as the day goes (set by the ship every frame). */
export const lampLight = { value: 1 };
const LAMP = new THREE.Color(1.0, 0.62, 0.3);
const OUT = 'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;';

const SKY_PARS = /* glsl */ `
uniform vec3 uSkyZenith; uniform vec3 uSkyHorizon; uniform vec3 uSkyGlow; uniform vec3 uSunDisc; uniform vec3 uAmbient; uniform float uCamDepth;
varying vec2 vBake; varying vec3 vSailPos;
uniform float uGloss; uniform float uF0; uniform float uMetal; uniform float uLamp; uniform vec3 uLampColor; uniform float uStrakes; uniform vec4 uGrain;
vec3 mirrorSky(vec3 r) {
  float up = clamp(r.y, 0.0, 1.0);
  vec3 sky = mix(uSkyHorizon, uSkyZenith, 1.0 - pow(1.0 - up, 3.2));
  float sd = clamp(dot(r, uSunDisc), 0.0, 1.0);
  sky += uSkyGlow * (pow(sd, 6.0) * 0.25 + pow(sd, 60.0) * 0.9) * smoothstep(-0.2, 0.05, uSunDisc.y);
  vec3 sea = uAmbient * vec3(0.16, 0.36, 0.42) + uSkyHorizon * 0.14;
  return mix(sea, sky, smoothstep(-0.1, 0.12, r.y));
}
`;

export class SailMaterials {
  private mats = new Map<string, THREE.Material>();
  private tex = new Map<string, THREE.Texture>();
  private loads: Promise<unknown>[] = [];

  /** the shared clock, for cloth that moves */
  readonly time = G.uTime;

  constructor(private base: string = import.meta.env.BASE_URL) {}

  /** Resolves when the photographed grain has arrived (it is laid on whenever it does). */
  ready(): Promise<unknown> { return Promise.all(this.loads); }

  private map(name: keyof typeof TEX, suffix: 'c' | 'n'): THREE.Texture {
    const id = `${name}_${suffix}`;
    let t = this.tex.get(id);
    if (!t) {
      const tex = new THREE.Texture();
      tex.colorSpace = suffix === 'c' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 8;
      tex.repeat.setScalar(1 / TEX[name].size);
      this.loads.push(new THREE.ImageLoader().loadAsync(`${this.base}villa/mat/${id}.webp`).then((im) => halved(im, id, true)).then((im) => { if (im instanceof ImageBitmap) tex.flipY = false; tex.image = im; tex.needsUpdate = true; })
        .catch((e) => console.warn('sail: texture', id, e)));
      this.tex.set(id, tex);
      t = tex;
    }
    return t;
  }

  /** `tint` colours the 'tint' parts (a hull, a buoy). */
  get(kind: string, tint?: THREE.ColorRepresentation): THREE.Material {
    const id = kind === 'tint' && tint !== undefined ? `${kind}:${new THREE.Color(tint).getHexString()}` : kind;
    let m = this.mats.get(id);
    if (!m) {
      m = this.make(kind);
      if (id !== kind) (m as THREE.MeshStandardMaterial).color.set(tint!);
      this.mats.set(id, m);
    }
    return m;
  }

  private make(kind: string): THREE.Material {
    if (kind === 'glow' || kind === 'pane') {
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: kind === 'pane', side: kind === 'pane' ? THREE.DoubleSide : THREE.FrontSide });
      mat.onBeforeCompile = (s) => {
        s.uniforms.uLamp = lampLight;
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLamp;')
          .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= uLamp;');
      };
      mat.customProgramCacheKey = () => 'sail-glow';
      return kind === 'pane' ? mat : mistOnly(mat, 'sail', 0.12);
    }
    const look = LOOKS[kind] ?? LOOKS.paint;
    const grain = look.tex ? TEX[look.tex] : null;
    const mat = new THREE.MeshStandardMaterial({
      name: `sail-${kind}`, vertexColors: true, roughness: look.rough, metalness: 0,
      side: look.double ? THREE.DoubleSide : THREE.FrontSide,
      map: look.tex ? this.map(look.tex, 'c') : null, normalMap: look.tex ? this.map(look.tex, 'n') : null,
    });
    if (grain) mat.normalScale.setScalar(grain.n);
    const uniforms = {
      uSkyZenith: G.uSkyZenith, uSkyHorizon: G.uSkyHorizon, uSkyGlow: G.uSkyGlow, uSunDisc: G.uSunDisc, uAmbient: G.uAmbient, uCamDepth: G.uCamDepth,
      uGloss: { value: look.gloss ?? 0 }, uF0: { value: look.f0 ?? 0.04 }, uMetal: { value: look.metal ?? 0 }, uStrakes: { value: look.strakes ?? 0 },
      uLamp: lampLight, uLampColor: { value: LAMP },
      uGrain: { value: grain ? new THREE.Vector4(1 / grain.mean[0], 1 / grain.mean[1], 1 / grain.mean[2], look.hue ?? 0.3) : new THREE.Vector4() },
    };
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      // (the exporter turns v upside down, so the sky share comes back as 1 - v)
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nvarying vec2 vBake; varying vec3 vSailPos; varying vec2 vMetres;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake = vec2(uv1.x, 1.0 - uv1.y); vSailPos = position; vMetres = uv;');
      // the colour of its own that a copy has is only for the parts that are painted in it
      if (kind === 'far') s.vertexShader = s.vertexShader.replace('#include <color_vertex>', THREE.ShaderChunk.color_vertex.replace('vColor.rgb *= instanceColor.rgb;', 'vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, uv.x);'));
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${SKY_PARS}\nvarying vec2 vMetres;`)
        .replace('#include <map_fragment>', /* glsl */ `
          #ifdef USE_MAP
          {
            vec3 g = texture2D(map, vMapUv).rgb * uGrain.rgb;
            float l = dot(g, vec3(0.34, 0.45, 0.21));
            diffuseColor.rgb *= mix(vec3(l), g, uGrain.w);
          }
          #endif`)
        // the pictures keep the bumps in red and green and the roughness in blue
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          #ifdef USE_NORMALMAP
            roughnessFactor = clamp(roughnessFactor * (0.45 + texture2D(normalMap, vNormalMapUv).b), 0.05, 1.0);
          #endif`)
        .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.z = sqrt(saturate(1.0 - dot(mapN.xy, mapN.xy)));\n\tmapN.xy *= normalScale;'))
        .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
          float seamGloss = 1.0;
          if (uStrakes > 0.0) {
            // painted planking: a fine dark seam between strakes, butt joints, each plank a shade of its own
            float py = vMetres.y / uStrakes, row = floor(py);
            float px = vMetres.x / 5.4 + fract(sin(row * 12.9898) * 43758.5453), col = floor(px);
            float w = fwidth(py), wx = fwidth(px);
            float seam = (1.0 - smoothstep(0.0, 0.045 + w, abs(fract(py + 0.5) - 0.5))) * (1.0 - smoothstep(0.12, 0.4, w));
            float butt = (1.0 - smoothstep(0.0, 0.0015 + wx, abs(fract(px + 0.5) - 0.5))) * (1.0 - smoothstep(0.01, 0.04, wx));
            float tone = fract(sin(row * 78.233 + col * 37.719) * 43758.5453);
            diffuseColor.rgb *= (0.93 + 0.14 * tone) * (1.0 - 0.5 * max(seam, butt));
            // a tide mark: weed and salt just above the water
            float wet = smoothstep(0.55, 0.05, vSailPos.y) * smoothstep(-0.7, -0.1, vSailPos.y);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.8, 0.66), wet * 0.7);
            seamGloss = 1.0 - 0.8 * max(seam, butt);
          }
          diffuseColor.rgb *= exp(-clamp(max(-vSailPos.y, 0.0) - uCamDepth, 0.0, 6.0) * vec3(0.052, 0.016, 0.0085));`)
        // sky light reaches a surface only as far as it sees the sky; the lanterns do the rest
        .replace('#include <aomap_fragment>', /* glsl */ `#include <aomap_fragment>
          float open = clamp(vBake.y, 0.0, 1.0);
          reflectedLight.indirectDiffuse *= 0.16 + 0.84 * smoothstep(0.0, 0.62, open);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * uLampColor * (vBake.x * uLamp);`)
        .replace(OUT, /* glsl */ `${OUT}
          {
            vec3 vn = normalize(normal), vv = normalize(vViewPosition);
            vec3 rw = normalize((vec4(reflect(-vv, vn), 0.0) * viewMatrix).xyz);
            float fres = uF0 + (1.0 - uF0) * pow(1.0 - clamp(dot(vn, vv), 0.0, 1.0), 5.0);
            vec3 env = mirrorSky(rw) * smoothstep(0.02, 0.6, open) + uLampColor * (vBake.x * uLamp * 0.55);
            outgoingLight *= 1.0 - 0.55 * uMetal;
            outgoingLight += env * fres * uGloss * seamGloss * mix(vec3(1.0), diffuseColor.rgb * 1.25, step(0.01, uMetal));
          }`);
    };
    mat.customProgramCacheKey = () => (kind === 'far' ? 'sail-far' : 'sail');
    return mat;
  }
}

const SHADOWLESS = new Set(['glow', 'pane']);

/** One model of the sail pack as plain meshes. `cast: false` for fine work whose shadow nobody would miss. */
export function buildModel(props: Map<string, PropPart[]>, mats: SailMaterials, name: string, cast = true, tint?: THREE.ColorRepresentation): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  const parts = props.get(name);
  if (!parts) { console.warn('sail: no model', name); return g; }
  for (const p of parts) {
    const mesh = new THREE.Mesh(p.lods[0], mats.get(p.kind, tint));
    mesh.castShadow = cast && !SHADOWLESS.has(p.kind);
    mesh.receiveShadow = !SHADOWLESS.has(p.kind);
    g.add(mesh);
  }
  joinShadows(g);
  return g;
}

/** Small parts whose shadow nobody would miss, when many things of a kind are drawn. */
const FINE = new Set(['gilt', 'brass', 'glow', 'pane', 'rope', 'iron']);

/** All parts of a model in one geometry. `uv` says which points take the colour of the copy (1) and which have their own (0). */
function inOnePiece(parts: PropPart[]): THREE.BufferGeometry | null {
  return mergeGeometries(parts.map((p) => {
    const from = p.lods[0], g = new THREE.BufferGeometry(), n = from.getAttribute('position').count;
    for (const k of ['position', 'normal', 'color', 'uv1']) g.setAttribute(k, from.getAttribute(k));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(p.kind === 'tint' ? 1 : 0), 2));
    g.setIndex(from.index);
    return g;
  }), false);
}

/**
 * Several copies of one model of the pack drawn together, each with a place (and a hull colour) of its own. Once the
 * nearest of them is further off than `FAR_OFF`, all parts are drawn at once: a sailing boat is thirteen draw calls
 * close by, and boats and buoys are in view from the whole bay.
 */
export class Many {
  private static readonly all: Many[] = [];
  readonly meshes: THREE.InstancedMesh[];
  private readonly near: THREE.InstancedMesh[]; private readonly far: THREE.InstancedMesh | null = null;
  private on = true; private away = false;

  constructor(props: Map<string, PropPart[]>, mats: SailMaterials, name: string, count: number, o: { cast?: boolean; tints?: THREE.ColorRepresentation[] } = {}) {
    const parts = props.get(name) ?? [];
    if (!parts.length) console.warn('sail: no model', name);
    const mesh = (geo: THREE.BufferGeometry, kind: string, cast: boolean) => {
      const im = new THREE.InstancedMesh(geo, mats.get(kind), count);
      im.name = name;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.castShadow = o.cast !== false && cast; im.receiveShadow = !SHADOWLESS.has(kind);
      im.frustumCulled = false;             // they move about; whoever owns them hides them when they are all far away
      if ((kind === 'tint' || kind === 'far') && o.tints) o.tints.forEach((t, i) => im.setColorAt(i, C.set(t)));
      return im;
    };
    this.meshes = parts.map((p) => mesh(p.lods[0], p.kind, !FINE.has(p.kind)));
    this.near = this.meshes.filter((_, i) => !SHADOWLESS.has(parts[i].kind));
    const solid = parts.filter((p) => !SHADOWLESS.has(p.kind)), one = solid.length > 1 ? inOnePiece(solid) : null;
    if (one) { this.far = mesh(one, 'far', true); this.far.visible = false; this.meshes.push(this.far); Many.all.push(this); }
  }

  set(i: number, m: THREE.Matrix4): void { for (const im of this.meshes) { im.setMatrixAt(i, m); im.instanceMatrix.needsUpdate = true; } }
  set visible(on: boolean) { this.on = on; for (const im of this.meshes) im.visible = on; this.show(); }

  private show(): void {
    if (!this.far) return;
    this.far.visible = this.on && this.away;
    for (const im of this.near) im.visible = this.on && !this.away;
  }

  /** Once a frame: which of them are far enough away to be drawn in one go. A telescope brings them closer. */
  static look(): void {
    const zoom = pass.speck > 0 ? pass.speck / 0.0015 : 1;
    for (const m of Many.all) {
      if (!m.on) continue;
      let d = Infinity;
      for (let i = 0; i < m.far!.count; i++) { m.far!.getMatrixAt(i, _m); d = Math.min(d, _v.setFromMatrixPosition(_m).applyMatrix4(m.far!.matrixWorld).distanceTo(pass.eye)); }
      const away = d * zoom > (m.away ? FAR_OFF - 4 : FAR_OFF);
      if (away !== m.away) { m.away = away; m.show(); }
    }
  }
}
const FAR_OFF = 70, _m = new THREE.Matrix4(), _v = new THREE.Vector3();
const C = new THREE.Color();

/** Two or more models that never move against each other as one: a single mesh for each material. */
export function joinModels(props: Map<string, PropPart[]>, mats: SailMaterials, names: string[], cast = true): THREE.Group {
  const g = new THREE.Group(), byKind = new Map<string, THREE.BufferGeometry[]>();
  g.name = names.join('+');
  for (const n of names) for (const p of props.get(n) ?? []) { let l = byKind.get(p.kind); if (!l) byKind.set(p.kind, l = []); l.push(p.lods[0]); }
  for (const [kind, geos] of byKind) {
    const mesh = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos) ?? geos[0] : geos[0], mats.get(kind));
    mesh.castShadow = cast && (kind === 'rope' || !FINE.has(kind)); mesh.receiveShadow = !SHADOWLESS.has(kind);
    g.add(mesh);
  }
  joinShadows(g);
  return g;
}
