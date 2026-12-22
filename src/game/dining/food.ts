import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * The dishes and drinks, modelled in tools/villa/dishes.py. Everything stands on the table top at y = 0, at life size,
 * +z towards the guest. Food comes in `portions` that disappear one after another as it is eaten; a drink has a `level`
 * that goes down inside its glass.
 */
export interface FoodModel {
  group: THREE.Group;
  portions: THREE.Object3D[];
  /** drinks: the glass or cup with what is in it, lifted by the hand; saucer and teapot stay on the table */
  held: THREE.Group | null;
  /** drinks: set how full the glass is, 1 to 0 */
  level: ((k: number) => void) | null;
  /** food: the morsel that goes to the mouth, on its fork or spoon (handle towards -z); nothing to hold for finger food */
  bite: THREE.Object3D | null;
  tool: THREE.Object3D | null;
  /** drinks: something lies on the surface of it, sinks with it and shrinks with the cup (Foam) */
  floats: ((o: THREE.Object3D) => void) | null;
  /** drinks: where the hand takes hold, above the table */
  grip: number;
}

const FINISH: Record<string, THREE.MeshStandardMaterialParameters> = {
  glaze: { roughness: 0.34 },
  wet: { roughness: 0.3, side: THREE.DoubleSide },
  food: { roughness: 0.74, side: THREE.DoubleSide },
  cream: { roughness: 0.5 },
  metal: { roughness: 0.32, metalness: 0.9 },
  liquid: { roughness: 0.14, transparent: true },
  glass: { roughness: 0.07, transparent: true, depthWrite: false, side: THREE.DoubleSide },
};
const GRIP: Record<string, number> = { sunset: 0.1, colada: 0.1, orange: 0.055, latte: 0.04, americano: 0.04, matcha: 0.04, tea: 0.034, gaiwan: 0.034 };

/** The outline of a drink's own mesh, read back so that its surface always meets the glass as it sinks. */
function sinking(drink: THREE.Object3D, float: THREE.Object3D | null): (k: number) => void {
  const parts: { pos: THREE.BufferAttribute; from: Float32Array }[] = [];
  let y0 = Infinity, y1 = -Infinity, slush = true;
  const v = new THREE.Vector3();
  drink.updateMatrixWorld(true);
  const back = new THREE.Matrix4().copy(drink.matrixWorld).invert();
  drink.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    // the packed positions are whole numbers under a scale: unpack them into the drink's own space
    const packed = m.geometry.getAttribute('position'), from = new Float32Array(packed.count * 3), to = new THREE.Matrix4().multiplyMatrices(back, m.matrixWorld);
    for (let i = 0; i < packed.count; i++) { v.fromBufferAttribute(packed, i).applyMatrix4(to).toArray(from, i * 3); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    const pos = new THREE.BufferAttribute(from.slice(), 3);
    m.geometry.setAttribute('position', pos);
    m.geometry.computeBoundingSphere();
    m.frustumCulled = false;
    if ((m.material as THREE.Material).name === 'liquid') slush = false;
    parts.push({ pos, from });
  });
  // the packing's scale is in the positions now
  drink.traverse((o) => { if (o !== drink) { o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.setScalar(1); } });
  const N = 28, radius = new Float32Array(N + 1);
  for (const { from } of parts) for (let i = 0; i < from.length; i += 3) {
    const b = Math.round((from[i + 1] - y0) / (y1 - y0) * N);
    radius[b] = Math.max(radius[b], Math.hypot(from[i], from[i + 2]));
  }
  for (let i = 1; i <= N; i++) if (!radius[i]) radius[i] = radius[i - 1];
  radius[0] = Math.max(radius[0], radius[1] * 0.96);
  const R = (y: number) => { const t = THREE.MathUtils.clamp((y - y0) / (y1 - y0), 0, 1) * N, i = Math.min(N - 1, Math.floor(t)); return radius[i] + (radius[i + 1] - radius[i]) * (t - i); };
  let low = 0;
  if (float?.children.length) low = new THREE.Box3().setFromObject(float).min.y; else if (float) low = y1;
  let now = 1;
  return (k) => {
    if (k === now) return;
    now = k;
    for (const { pos, from } of parts) {
      for (let i = 0; i < pos.count; i++) {
        const y = from[i * 3 + 1], ny = y0 + (y - y0) * k, s = R(ny) / Math.max(R(y), 1e-4);
        pos.setXYZ(i, from[i * 3] * s, ny, from[i * 3 + 2] * s);
      }
      pos.needsUpdate = true;
    }
    drink.visible = k > 0.01;
    if (float) {
      const top = y0 + (y1 - y0) * k, s = Math.min(1, R(top) / R(y1));
      float.position.y = Math.max(top - y1, y0 + 0.001 - low);          // ice comes to rest on the bottom
      float.scale.set(s, 1, s);
      float.visible = k > 0.01 || !slush;
    }
  };
}

/** drinks with a surface to draw on */
const SURFACE = new Set(['latte']);

let job: Promise<Map<string, FoodModel>> | null = null;
/** Every dish by its id in menus.ts, loaded once, when someone first comes near a place that serves food. */
export function loadDishes(): Promise<Map<string, FoodModel>> {
  job ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${import.meta.env.BASE_URL}villa/dishes.glb`).then((gltf) => {
    const mats = new Map<string, THREE.MeshStandardMaterial>();
    for (const [name, o] of Object.entries(FINISH)) { const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...o }); m.name = name; mats.set(name, m); }
    const parts = new Map<string, Map<string, THREE.Object3D>>();
    for (const o of [...gltf.scene.children]) {
      const [dish, part] = o.name.split('__');
      if (!part) continue;
      if (!parts.has(dish)) parts.set(dish, new Map());
      parts.get(dish)!.set(part, o);
      o.traverse((n) => {
        const m = n as THREE.Mesh;
        if (!m.isMesh) return;
        const kind = (m.material as THREE.Material).name;
        m.material = mats.get(kind) ?? mats.get('food')!;
        m.castShadow = m.receiveShadow = false;
        m.renderOrder = kind === 'glass' ? 2 : kind === 'liquid' ? 1 : 0;
      });
    }
    const out = new Map<string, FoodModel>();
    for (const [id, p] of parts) {
      const group = new THREE.Group(), base = p.get('base'), drink = p.get('drink'), float = p.get('float') ?? null;
      group.name = `dish ${id}`;
      if (base) group.add(base);
      const portions = [...p.keys()].filter((k) => /^p\d+$/.test(k)).sort((a, b) => +a.slice(1) - +b.slice(1)).map((k) => p.get(k)!);
      if (portions.length) group.add(...portions);
      const model: FoodModel = { group, portions, held: null, level: null, bite: p.get('bite') ?? null, tool: p.get('tool') ?? null, floats: null, grip: GRIP[id] ?? 0.062 };
      if (drink) {
        const wrap = new THREE.Group(), raft = float || SURFACE.has(id) ? new THREE.Group() : null;
        if (float) raft!.add(float);
        wrap.add(drink);
        model.held = new THREE.Group();
        model.held.add(p.get('held')!, wrap);
        if (raft) model.held.add(raft);
        group.add(model.held);
        model.level = sinking(wrap, raft);
        if (raft && !float) model.floats = (o) => { raft.add(o); };
      }
      if (model.bite) model.bite = new THREE.Group().add(model.bite);          // the packing left a scale on the part itself
      if (model.tool) model.tool = new THREE.Group().add(model.tool);
      out.set(id, model);
    }
    return out;
  });
  job.catch(() => { job = null; });          // offline for a moment: try again next time
  return job;
}
