import * as THREE from 'three';
import { texturesOf } from './warm';

/** How much one step may hold, by a rough count of what drawing costs. The limit follows the speed of the machine. */
const START = 250_000, LEAST = 60_000, MOST = 4_000_000;
/** Steps should take between these two times (ms), or as many times what a step costs that draws nothing at all: where
 * there is no graphics card, letting the page breathe is dear, because the loading screen itself is drawn anew. */
const QUICK = 60, SLOW = 180, QUICK_TIMES = 3, SLOW_TIMES = 7;

/** Resolves when the graphics card has really finished what it was given so far, not only when the orders are out. */
export async function settled(renderer: THREE.WebGLRenderer): Promise<void> {
  const gl = renderer.getContext() as WebGL2RenderingContext, sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!sync) return;
  gl.flush();
  for (const until = performance.now() + 20_000; performance.now() < until;) {
    await new Promise((r) => setTimeout(r, 0));
    const now = gl.clientWaitSync(sync, 0, 0);
    if (now !== gl.TIMEOUT_EXPIRED) break;
  }
  gl.deleteSync(sync);
}

/**
 * Puts everything in the scene on the graphics card and compiles every shader, a little at a time: the page stays
 * alive, the loading bar moves, and no single piece of work is so long that a phone gives up on it.
 * The caller has switched everything visible that may ever be seen. `target` is the target the scene is drawn into in
 * play; what is drawn here goes into a tiny copy of it, which needs the same shaders and next to no filling.
 */
export async function drawInSteps(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, target: THREE.WebGLRenderTarget, progress: (f: number) => void): Promise<void> {
  const all: { o: THREE.Object3D; cost: number; mask: number }[] = [];
  scene.traverse((o) => {
    const m = o as THREE.Mesh, g = m.geometry;
    if (!m.material || !(m.isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite)) return;
    const n = g?.attributes.position?.count ?? 0, drawn = g?.index?.count ?? n;
    all.push({ o, cost: 1500 + n + (drawn * Math.max(1, (o as THREE.InstancedMesh).count ?? 1)) / 6, mask: o.layers.mask });
  });

  // the shaders first, all at once: the driver works on them side by side while the page goes on
  const was = renderer.getRenderTarget(), small = target.clone();
  small.setSize(64, 64);
  renderer.setRenderTarget(small);
  let compiled: Promise<unknown>;
  try { compiled = renderer.compileAsync(scene, camera); } finally { renderer.setRenderTarget(was); }
  await compiled;
  await settled(renderer);
  progress(0.2);

  // then the pictures
  let t = performance.now();
  const textures = [...texturesOf(scene)];
  for (const [i, x] of textures.entries()) {
    renderer.initTexture(x);
    if (performance.now() - t > 30) { await settled(renderer); progress(0.2 + 0.2 * (i / textures.length)); t = performance.now(); }
  }
  await settled(renderer);

  // then everything is drawn once, some things at a time, with a small shadow map: clearing a large one takes longer than
  // the drawing itself where there is no graphics card
  const sm = renderer.shadowMap, auto = sm.autoUpdate, sun: { shadow: THREE.LightShadow; size: THREE.Vector2 }[] = [];
  scene.traverse((o) => { const l = o as THREE.DirectionalLight; if (l.isLight && l.castShadow) sun.push({ shadow: l.shadow, size: l.shadow.mapSize.clone() }); });
  const resize = (small: boolean) => { for (const { shadow, size } of sun) { shadow.map?.dispose(); shadow.map = null; if (small) shadow.mapSize.set(256, 256); else shadow.mapSize.copy(size); } };
  const draw = () => { sm.needsUpdate = true; renderer.setRenderTarget(small); renderer.clear(); renderer.render(scene, camera); };
  const alone = async (some: typeof all, work: () => void) => {
    const start = performance.now();
    for (const a of some) a.o.layers.mask = a.mask;
    try { work(); } finally { for (const a of some) a.o.layers.mask = 0; renderer.setRenderTarget(was); }
    await settled(renderer);
    return performance.now() - start;
  };
  for (const a of all) a.o.layers.mask = 0;
  sm.autoUpdate = false;
  resize(true);
  try {
    await alone([], draw);
    const bare = await alone([], draw), quick = Math.max(QUICK, bare * QUICK_TIMES), slow = Math.max(SLOW, bare * SLOW_TIMES);
    for (let i = 0, limit = START; i < all.length;) {
      const from = i;
      for (let sum = 0; i < all.length && (i === from || sum + all[i].cost <= limit); i++) sum += all[i].cost;
      const took = await alone(all.slice(from, i), draw);
      if (took > slow) limit = Math.max(LEAST, limit / 2); else if (took < quick) limit = Math.min(MOST, limit * 2);
      progress(0.4 + 0.55 * (i / all.length));
    }
    // Shadows share one depth shader per kind of object (plain, skinned, instanced…), compiled again for each face side
    // it happens to meet. Which combinations exist would depend on the order things were drawn in, so one caster of
    // every kind is drawn once more with each side.
    const kinds = new Map<string, (typeof all)[number]>();
    for (const a of all) if (a.o.castShadow) kinds.set(shadowKind(a.o as THREE.Mesh), a);
    const casters = [...kinds.values()];
    for (let i = 0; i < casters.length; i += 12) {
      const some = casters.slice(i, i + 12), sides = new Map(some.flatMap((a) => [(a.o as THREE.Mesh).material].flat()).map((m) => [m, m.shadowSide]));
      for (const side of [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide]) {
        for (const m of sides.keys()) m.shadowSide = side;
        try { await alone(some, draw); } finally { for (const [m, was] of sides) m.shadowSide = was; }
      }
      progress(0.95 + 0.05 * Math.min(1, (i + 12) / casters.length));
    }
  } finally {
    for (const a of all) a.o.layers.mask = a.mask;
    resize(false);
    sm.autoUpdate = auto; sm.needsUpdate = true;
    small.dispose();
  }
}

/** Two casters of the same kind share their depth shader (what WebGLShadowMap and WebGLPrograms look at). */
function shadowKind(o: THREE.Mesh): string {
  const own = o.customDepthMaterial, i = o as unknown as THREE.InstancedMesh, m = [o.material].flat()[0] as THREE.MeshStandardMaterial, at = o.geometry.attributes;
  return [own ? own.customProgramCacheKey() + own.type : '', i.isInstancedMesh, !!i.instanceColor, (o as unknown as THREE.BatchedMesh).isBatchedMesh, (o as unknown as THREE.BatchedMesh & { _colorsTexture?: unknown })._colorsTexture != null,
    (o as unknown as THREE.SkinnedMesh).isSkinnedMesh, Object.keys(o.geometry.morphAttributes).length, m.alphaTest > 0, !!m.map && m.alphaTest > 0, !!m.alphaMap, !!m.displacementMap, m.wireframe, !!at.color, at.color?.itemSize, !!at.uv, !!at.uv1, !!at.tangent].join();
}
