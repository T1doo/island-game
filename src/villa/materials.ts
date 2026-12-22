import * as THREE from 'three';
import { handLit } from '../render/lamps';
import { G } from '../render/globals';
import { sharedCaustics } from '../sea/material';

const BASE = import.meta.env.BASE_URL;

/** One entry of public/villa/mat/materials.json (written by tools/villa/pack_materials.py). */
export interface MatSpec {
  color: number[]; rough: number; metal?: number; alpha?: number; emit?: number[]; double?: boolean;
  /** texture base name: <tex>_c.webp is the colour, <tex>_n.webp the normal (red, green) with roughness in blue */
  tex?: string; avg?: number[]; art?: number;
}

function solid(r: number, g: number, b: number, a = 255): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
}
function solid3(r: number, g: number, b: number, a: number): THREE.Data3DTexture {
  const t = new THREE.Data3DTexture(new Uint8Array([r, g, b, a]), 1, 1, 1);
  t.format = THREE.RGBAFormat; t.needsUpdate = true;
  return t;
}
const WHITE = solid(255, 255, 255), BLACK = solid(0, 0, 0), OPEN_SKY = solid3(0, 0, 0, 255);

/** Lamp light is stored as sqrt(irradiance / LAMP_RANGE). */
export const LAMP_RANGE = 6;

/**
 * The light a villa's surfaces get besides the sun. Walls and floors read it from two baked maps
 * (how much sky each point sees, and the glow of the lamps); furniture and doors read it from a small
 * 3D grid of probes. One set of uniforms per villa, shared by all its materials.
 */
export class VillaLight {
  readonly uniforms = {
    tVillaSky: { value: WHITE as THREE.Texture },
    tVillaLamp: { value: BLACK as THREE.Texture },
    tProbeUp: { value: OPEN_SKY as THREE.Texture },
    tProbeDown: { value: OPEN_SKY as THREE.Texture },
    uProbeMin: { value: new THREE.Vector3() },
    uProbeInv: { value: new THREE.Vector3(1, 1, 1) },
    uVillaInv: { value: new THREE.Matrix4() },
    /** 0 = lamps off, 1 = on */
    uLampOn: { value: 0 },
    /** x: gamma applied to the sky visibility (below 1 opens up the interiors), y: gain */
    uSkyCurve: { value: new THREE.Vector2(0.36, 1.6) },
  };
  /** The house stands in the sea: what lies below its surface is lit through the water. */
  inSea = false;
}

const FRAG_PARS = /* glsl */ `
uniform sampler2D tVillaSky; uniform sampler2D tVillaLamp;
uniform highp sampler3D tProbeUp; uniform highp sampler3D tProbeDown;
uniform vec3 uProbeMin; uniform vec3 uProbeInv;
uniform float uLampOn; uniform vec2 uSkyCurve;
#ifdef VILLA_LM
  varying vec2 vLmUv;
#else
  varying vec3 vVillaPos;
#endif
#ifdef VILLA_SEA
  uniform float uTime; uniform vec3 uSunDir; uniform sampler2D tCaustics;
#endif
`;

const LIGHT = /* glsl */ `
{
  #ifdef VILLA_LM
    vec3 vSkyL = texture2D( tVillaSky, vLmUv ).rgb;
    vec3 vLampL = texture2D( tVillaLamp, vLmUv ).rgb;
  #else
    vec3 pc = ( vVillaPos - uProbeMin ) * uProbeInv;
    vec3 wn = inverseTransformDirection( normal, viewMatrix );
    vec4 pr = mix( texture( tProbeDown, pc ), texture( tProbeUp, pc ), wn.y * 0.5 + 0.5 );
    vec3 vSkyL = vec3( pr.a );
    vec3 vLampL = pr.rgb;
  #endif
  // both are stored as square roots; the baked values are radiance of a white wall, hence the pi
  vec3 vOpen = vSkyL * vSkyL;
  vSkyL = min( pow( vOpen + 0.012, vec3( uSkyCurve.x ) ) * uSkyCurve.y, vec3( 1.0 ) );
  vLampL = vLampL * vLampL * ${(LAMP_RANGE * Math.PI).toFixed(3)} * uLampOn;
  vLampL /= 1.0 + 0.3 * max( vLampL.r, max( vLampL.g, vLampL.b ) );     // walls right beside a lamp stay short of white
  // daylight indoors: the colour of the sky overhead whichever way the surface faces (the baked visibility already
  // knows where the light comes from), warmed where it only arrives after bouncing off floors and walls
  vec3 vDay = getAmbientLightIrradiance( ambientLightColor );
  #if NUM_HEMI_LIGHTS > 0
    vec3 vUp = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
    for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) vDay += getHemisphereLightIrradiance( hemisphereLights[ i ], vUp );
  #endif
  float vDeep = 1.0 - smoothstep( 0.0, 0.9, vOpen.g );
  vDay = mix( vDay, dot( vDay, vec3( 0.3, 0.55, 0.15 ) ) * vec3( 1.1, 1.0, 0.86 ), vDeep * 0.85 );
  #ifdef VILLA_SEA
    // below the surface daylight is blue, and the waves overhead throw a moving net of light through the glass
    vec3 wSea = cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz;
    float seaD = max( - wSea.y, 0.0 );
    vec3 seaT = exp( - seaD * vec3( 0.075, 0.018, 0.008 ) ) * mix( vec3( 1.0 ), vec3( 0.6, 0.95, 1.06 ), smoothstep( 0.0, 1.2, seaD ) );
    vec2 cuv = ( wSea.xz + uSunDir.xz / max( uSunDir.y, 0.3 ) * seaD ) * 0.16;
    float net = pow( texture2D( tCaustics, cuv + uTime * vec2( 0.021, 0.013 ) ).r * texture2D( tCaustics, cuv * 1.3 - uTime * vec2( 0.017, - 0.019 ) ).g, 0.8 ) * smoothstep( 0.1, 0.9, seaD );
    reflectedLight.directDiffuse *= seaT * ( 1.0 + 3.0 * net * smoothstep( 0.1, 0.9, seaD ) - 0.35 * smoothstep( 0.1, 0.9, seaD ) );
    reflectedLight.directSpecular *= seaT;
    vDay *= seaT * ( 1.0 + 1.4 * net * smoothstep( 0.05, 0.5, vOpen.g ) );
    #if defined( RE_IndirectSpecular )
      radiance *= seaT * mix( 1.0, 0.3, smoothstep( 0.0, 0.8, seaD ) );
    #endif
  #endif
  irradiance = vDay * vSkyL + vLampL;
  iblIrradiance = vec3( 0.0 );
  #if defined( RE_IndirectSpecular )
    // mirror-like surfaces indoors reflect the room, not the open sky
    radiance = radiance * ( 0.05 + 0.95 * min( vOpen.g * 1.2, 1.0 ) ) + ( vLampL + vDay * vSkyL * vDeep ) * 0.1;
  #endif
}
`;

/** Villa materials by name, built on MeshStandardMaterial with the baked light patched in. */
export class MaterialLibrary {
  specs: Record<string, MatSpec> = {};
  private textures = new Map<string, THREE.Texture>();
  private glossy: THREE.MeshStandardMaterial[] = [];
  private env: THREE.Texture | null = null;
  private loader = new THREE.TextureLoader();
  private pending: Promise<void>[] = [];

  /** Resolves when every texture asked for so far has arrived (a surface drawn before that would be black). */
  async settled(): Promise<void> {
    while (this.pending.length) await Promise.all(this.pending.splice(0));
  }

  static async load(): Promise<MaterialLibrary> {
    const lib = new MaterialLibrary();
    const r = await fetch(`${BASE}villa/mat/materials.json`);
    if (!r.ok) throw new Error('加载失败: villa materials');
    lib.specs = await r.json();
    return lib;
  }

  texture(file: string, srgb: boolean): THREE.Texture {
    let t = this.textures.get(file);
    if (!t) {
      let done!: () => void;
      this.pending.push(new Promise<void>((r) => { done = r; }));
      t = this.loader.load(`${BASE}villa/${file}`, done, undefined, done);
      t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      this.textures.set(file, t);
    }
    return t;
  }

  /** Sky reflections for glass, polished stone and metal. */
  setEnvironment(env: THREE.Texture | null): void {
    this.env = env;
    for (const m of this.glossy) { m.envMap = env; }
  }

  /** `mode` 'lm': lit by the villa's lightmaps (needs a second UV set); 'probe': lit by its probe grid; 'kit': the same for furniture. */
  make(name: string, mode: 'lm' | 'probe' | 'kit', light: VillaLight): THREE.Material {
    const spec = this.specs[name] ?? this.specs.white ?? { color: [1, 1, 1], rough: 0.8 };
    const alpha = spec.alpha ?? 1, glass = name.startsWith('glass');
    const m = new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.color[0], spec.color[1], spec.color[2]),
      roughness: spec.rough, metalness: spec.metal ?? 0,
      transparent: alpha < 1, opacity: alpha, depthWrite: alpha >= 1,
      side: spec.double || alpha < 1 ? THREE.DoubleSide : THREE.FrontSide,
    });
    m.name = name;
    if (mode === 'kit') m.vertexColors = true;      // furniture carries its own ambient occlusion
    if (spec.tex) {
      m.map = this.texture(`mat/${spec.tex}_c.webp`, true);
      m.normalMap = this.texture(`mat/${spec.tex}_n.webp`, false);
    }
    if (spec.art) m.map = this.texture(`mat/art${spec.art}.webp`, true);
    if (spec.emit) { m.emissive = new THREE.Color(spec.emit[0], spec.emit[1], spec.emit[2]); m.emissiveIntensity = 2.3; }
    if ((spec.metal ?? 0) > 0.3 || spec.rough < 0.45 || glass) { m.envMap = this.env; m.envMapIntensity = glass ? 1.3 : 1; this.glossy.push(m); }
    const lm = mode === 'lm';
    m.defines = { ...m.defines, ...(lm ? { VILLA_LM: '' } : {}), ...(glass ? { VILLA_GLASS: '' } : {}), ...(light.inSea ? { VILLA_SEA: '' } : {}), ...(spec.tex ? { VILLA_PACKED: '' } : {}) };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, light.uniforms, { uRain: G.uRain });
      if (light.inSea) Object.assign(sh.uniforms, { uTime: G.uTime, uSunDir: G.uSunDir, tCaustics: sharedCaustics });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${lm ? 'attribute vec2 uv1;\nvarying vec2 vLmUv;' : 'uniform mat4 uVillaInv;\nvarying vec3 vVillaPos;'}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n${lm ? 'vLmUv = uv1;' : /* glsl */ `{
          vec4 vwp = vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            vwp = instanceMatrix * vwp;
          #endif
          #ifdef USE_BATCHING
            vwp = batchingMatrix * vwp;
          #endif
          vVillaPos = ( uVillaInv * modelMatrix * vwp ).xyz;
        }`}`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAG_PARS}\nuniform vec4 uRain;`)
        .replace('#include <roughnessmap_fragment>', /* glsl */ `float roughnessFactor = roughness;
          #if defined( USE_NORMALMAP ) && defined( VILLA_PACKED )
            roughnessFactor *= texture2D( normalMap, vNormalMapUv ).b;
          #endif
          #if defined( VILLA_LM ) && ! defined( VILLA_GLASS )
            if ( uRain.y > 0.0 ) {      // terraces and roofs get wet: whatever the baked light says sees most of the sky
              float vOut = texture2D( tVillaSky, vLmUv ).g;
              float vWet = uRain.y * smoothstep( 0.42, 0.8, vOut * vOut );
              diffuseColor.rgb *= 1.0 - 0.32 * vWet;
              roughnessFactor = mix( roughnessFactor, 0.16, vWet * 0.75 );
            }
          #endif`)
        .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.z = sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) );\n\tmapN.xy *= normalScale;'))
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= uLampOn * mix( 0.42, 1.0, pow( saturate( dot( normal, normalize( vViewPosition ) ) ), 1.4 ) );')
        // no point lights on the building: its lamps are in the baked light, and the one moving point light near a
        // villa is the fill that lets those lamps reach the player (see Villas.fill)
        .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )', '#if 0'))
        .replace('#include <lights_fragment_end>', `${LIGHT}\n#include <lights_fragment_end>`)
        .replace('#include <opaque_fragment>', /* glsl */ `#include <opaque_fragment>
          #ifdef VILLA_GLASS
            // reflections stay visible on clear glass
            gl_FragColor.a = clamp( diffuseColor.a + dot( reflectedLight.indirectSpecular + reflectedLight.directSpecular, vec3( 0.4 ) ), 0.0, 0.96 );
          #endif`);
      handLit(sh);
    };
    m.customProgramCacheKey = () => `villa-${mode}-${light.inSea ? 's' : ''}${glass ? 'g' : ''}${spec.tex ? 't' : ''}`;
    return m;
  }

  /** Plain colour for the far-away stand-in model. */
  flat(name: string): THREE.Material {
    const spec = this.specs[name] ?? { color: [1, 1, 1], rough: 1 };
    const a = spec.avg ?? [1, 1, 1];
    const c = new THREE.Color().setRGB(a[0], a[1], a[2], THREE.SRGBColorSpace);
    if (spec.avg) c.multiply(new THREE.Color(spec.color[0], spec.color[1], spec.color[2]));
    else c.setRGB(spec.color[0], spec.color[1], spec.color[2]);
    if (name.startsWith('glass')) c.setRGB(0.1, 0.17, 0.2);
    return new THREE.MeshLambertMaterial({ color: c });
  }
}
