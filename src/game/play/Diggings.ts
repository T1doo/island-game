import * as THREE from 'three';
import { G } from '../../render/globals';
import { takeLampLight } from '../../render/lamps';
import { sharedLayers } from '../../sea/stone';
import { DIG } from '../../world/BaySigns';
import type { PlayCtx, Toy } from './kit';

/** How deep it is on each day (m) and how wide; after the last of them whoever digs has had enough, for two days, and then starts again. */
const DAYS: [depth: number, radius: number, heap: number][] = [[0.16, 0.31, 0.55], [0.34, 0.35, 0.75], [0.62, 0.39, 0.95], [1.0, 0.42, 1.12], [1.5, 0.45, 1.28], [2.1, 0.47, 1.42]];
const REST = 2;
/** The rim is modelled round a hole of this radius (tools/blender/bay_dig.py). */
const RIM = 0.42;

const V = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

/**
 * The hole a child digs under a fingerpost of the bay, a little deeper every day. The ground is not really open: the hole
 * is a disc on the sand, and its shader follows the line of sight down to the wall (a round shaft with a floor) and works out
 * there how damp the sand is, how much sky it sees and whether the sun reaches it.
 */
export class Diggings implements Toy {
  private root = new THREE.Group();
  private rim: THREE.Mesh; private spade: THREE.Group; private bucket: THREE.Group; private sign: THREE.Group;
  private mouth: THREE.Mesh;
  private depth = { value: 0.2 }; private wide = { value: 0.4 };
  private day = -1;
  private r = 0.4;
  private tired = false;
  private seen = 0;

  constructor(private ctx: PlayCtx, private today: () => number) {
    const { models, world } = ctx, y = world.terrainAt(DIG.x, DIG.z), root = this.root;
    root.position.set(DIG.x, y, DIG.z);
    N.set(world.terrainAt(DIG.x - 0.6, DIG.z) - world.terrainAt(DIG.x + 0.6, DIG.z), 1.2, world.terrainAt(DIG.x, DIG.z - 0.6) - world.terrainAt(DIG.x, DIG.z + 0.6)).normalize();
    root.quaternion.setFromUnitVectors(UP, N).multiply(Q.setFromAxisAngle(UP, DIG.yaw));
    this.rim = new THREE.Mesh(models.parts('pitRim')[0].lods[0], this.thrown()); this.rim.castShadow = this.rim.receiveShadow = true; this.spade = models.spawn('kidSpade'); this.bucket = models.spawn('kidBucket'); this.sign = models.spawn('kidSign');
    this.mouth = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), this.earth());
    this.mouth.position.y = 0.012;
    this.sign.add(this.words());
    root.add(this.rim, this.mouth, this.spade, this.bucket, this.sign);
    ctx.group.add(root);
    this.dig(today());
  }

  /** What the hole looks like on this day. */
  private dig(day: number): void {
    this.day = day;
    const { store } = this.ctx;
    if (!store.get('dig.from')) store.set('dig.from', day);
    const n = Math.max(0, day - store.get('dig.from')) % (DAYS.length + REST), [depth, r, heap] = DAYS[Math.min(n, DAYS.length - 1)], k = r / RIM;
    this.tired = n >= DAYS.length;
    this.depth.value = depth; this.wide.value = r * 1.06; this.r = r;
    this.mouth.scale.set(r * 1.06, 1, r * 1.06);
    this.rim.scale.set(k, heap, k);
    this.spade.visible = this.bucket.visible = true; this.sign.visible = this.tired;
    if (this.tired) {                    // thrown down where he stood
      this.spade.position.set(0.12 * k, 0.05 * heap, -0.94 * k); this.spade.rotation.set(-1.5, 2.9, 0, 'YXZ');
      this.bucket.position.set(-0.72 * k, 0.085, -0.86 * k); this.bucket.rotation.set(0, 0.6, 1.5, 'YXZ');
    } else {
      this.spade.position.set(0.8 * k, 0.2 * heap, 0.1 * k); this.spade.rotation.set(-0.2, 0.9, 0.12, 'YXZ');
      this.bucket.position.set(-0.28 * k, 0.0, -0.98 * k); this.bucket.rotation.set(0.03, 2.6 + n, 0.05, 'YXZ');
    }
    // it stands in the wall of the hole and looks at whoever comes from the water
    this.sign.position.set(0.14 * k, 0.02, 0.34 * k); this.sign.rotation.set(-0.12, -2.75, 0.06, 'YXZ');
    for (const o of [this.spade, this.bucket, this.sign]) o.updateMatrixWorld(true);
  }

  private words(): THREE.Mesh {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 160;
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const draw = () => {
      const g = cv.getContext('2d')!;
      g.clearRect(0, 0, 256, 160); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#a8322a';
      for (const [c, x, y, size, turn] of [['累', 78, 82, 112, -0.09], ['了', 180, 88, 100, 0.11]] as const) { g.save(); g.translate(x, y); g.rotate(turn); g.font = `${size}px "AtlasKai", "Kaiti SC", STKaiti, KaiTi, serif`; g.fillText(c, 0, 0); g.restore(); }
      map.needsUpdate = true;
    };
    draw();
    void document.fonts?.load('40px "AtlasKai"', '累了').then(draw, () => {});
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.169), new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.3, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.position.set(0, 0.44, 0.0135); m.rotation.z = 0.05; m.receiveShadow = true;
    return m;
  }

  /** The thrown up sand: the very sand of the beach (as Terrain.ts draws it), darker where the model says that it is damp. */
  private thrown(): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { tLayC: sharedLayers.color, tLayN: sharedLayers.normal });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vOn;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvOn = (modelMatrix * vec4(position, 1.0)).xz / 2.6;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vOn; uniform highp sampler2DArray tLayC; uniform highp sampler2DArray tLayN;')
        .replace('#include <color_fragment>', `
          float dry = smoothstep(0.42, 0.72, vColor.g);
          diffuseColor.rgb = texture(tLayC, vec3(vOn, 0.0)).rgb * vec3(1.98, 1.86, 1.66) * mix(vec3(0.6, 0.55, 0.47), vec3(1.0), dry);`)
        .replace('#include <normal_fragment_maps>', `
          vec2 lean = texture(tLayN, vec3(vOn, 0.0)).xy + texture(tLayN, vec3(vOn * 2.7 + 0.31, 0.0)).xy - 1.0;
          normal = normalize(normal + (viewMatrix * vec4(lean.x, 0.0, lean.y, 0.0)).xyz * 0.9);`);
    };
    mat.customProgramCacheKey = () => 'thrown-sand';
    takeLampLight(mat);
    return mat;
  }

  private earth(): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({ roughness: 1 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uDeep: this.depth, uWide: this.wide, uSunDir: G.uSunDir, uDay: G.uDay });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vEye; varying vec3 vSun; uniform vec3 uSunDir; uniform float uWide;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          // everything in the hole's own axes, in metres (the disc is scaled to its width)
          mat3 turn = mat3(normalize(modelMatrix[0].xyz), normalize(modelMatrix[1].xyz), normalize(modelMatrix[2].xyz));
          vAt = vec3(position.x * uWide, 0.0, position.z * uWide);
          vEye = (cameraPosition - modelMatrix[3].xyz) * turn; vSun = uSunDir * turn;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vAt; varying vec3 vEye; varying vec3 vSun; uniform float uDeep; uniform float uWide; uniform float uDay;
          float digHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
          float digNoise(vec3 x) {
            vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(mix(digHash(i), digHash(i + vec3(1, 0, 0)), f.x), mix(digHash(i + vec3(0, 1, 0)), digHash(i + vec3(1, 1, 0)), f.x), f.y),
              mix(mix(digHash(i + vec3(0, 0, 1)), digHash(i + vec3(1, 0, 1)), f.x), mix(digHash(i + vec3(0, 1, 1)), digHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
          }`)
        .replace('#include <map_fragment>', `{
          vec3 ray = normalize(vAt - vEye);
          float a = max(1e-5, dot(ray.xz, ray.xz)), b = dot(vAt.xz, ray.xz), c = min(0.0, dot(vAt.xz, vAt.xz) - uWide * uWide);
          vec3 at = vAt + ray * min((-b + sqrt(max(0.0, b * b - a * c))) / a, uDeep / max(0.02, -ray.y));      // where the eye meets the wall or the floor
          float rim = length(at.xz) / uWide, about = atan(at.z, at.x), down = -at.y;
          float bend = min(uDeep * 0.7, 0.13), low = smoothstep(uDeep - bend, uDeep, down) * (1.0 - smoothstep(1.0 - bend / uWide, 1.0, rim) * 0.5);
          vec3 n = normalize(mix(vec3(-at.x, 0.12, -at.z) / uWide, vec3(0.0, 1.0, 0.0), low));
          // the strokes of a small spade, lumps, grains
          float stroke = sin(about * 9.0 + 2.2 * digNoise(vec3(at.xz * 4.0, floor(down * 6.0)))), lump = digNoise(at * 17.0), grain = digNoise(at * 170.0);
          n = normalize(n + vec3(-sin(about), 0.0, cos(about)) * stroke * 0.16 + (vec3(lump, digNoise(at * 17.0 + 9.0), digNoise(at * 17.0 + 21.0)) - 0.5) * 0.5);
          float wet = smoothstep(0.05, 0.4, down + 0.12 * (lump - 0.5));
          vec3 sand = mix(vec3(0.55, 0.44, 0.26), vec3(0.33, 0.24, 0.13), wet);
          sand = mix(sand, vec3(0.3, 0.215, 0.13), smoothstep(0.5, 1.6, down));
          sand *= 1.0 - 0.22 * smoothstep(0.35, 0.0, abs(fract(down * 5.3 + 0.35 * lump) - 0.5)) * wet;           // layers
          sand *= 0.82 + 0.36 * grain * (0.6 + 0.4 * lump);
          float open = uWide * uWide / (uWide * uWide + down * down * 1.5) * mix(1.0, 0.72, low * smoothstep(0.55, 1.0, rim));          // how much sky is left
          vec3 sun = normalize(vSun);
          vec2 out2 = at.xz + sun.xz * (down / max(0.05, sun.y));
          float lit = (1.0 - smoothstep(uWide * 0.86, uWide * 1.0, length(out2))) * smoothstep(0.0, 0.1, sun.y) * max(0.0, dot(n, sun)) / max(0.35, sun.y);
          diffuseColor.rgb = sand * (0.36 * open + mix(0.25, 0.6, uDay) * lit * mix(0.55, 1.0, open)); }`);
    };
    mat.customProgramCacheKey = () => 'diggings';
    takeLampLight(mat);
    return mat;
  }

  update(dt: number): void {
    const p = this.ctx.player.pos, cam = this.ctx.camera.position, dx = p.x - DIG.x, dz = p.z - DIG.z, d = Math.hypot(dx, dz);
    this.root.visible = V.set(DIG.x, this.root.position.y, DIG.z).distanceToSquared(cam) < 90 * 90;
    // nobody ever sees him at it
    if (this.today() !== this.day && d > 60 && Math.hypot(cam.x - DIG.x, cam.z - DIG.z) > 60) this.dig(this.today());
    if (d > 6) return;
    if (this.tired && d < 3 && (this.seen += dt) > 1.5 && !this.ctx.store.get('dig.tired')) this.ctx.store.set('dig.tired', 1);
    // one walks round it: the ground only looks open
    const edge = this.r + 0.16;
    if (d < edge && Math.abs(p.y - this.root.position.y) < 0.7 && this.ctx.player.state === 'ground') { const k = d > 0.01 ? edge / d : 0; p.x = DIG.x + (k ? dx * k : edge); p.z = DIG.z + dz * k; }
  }
}
