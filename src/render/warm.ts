import * as THREE from 'three';

/** Every picture the materials of something use, as far as it has arrived. */
export function texturesOf(obj: THREE.Object3D): Set<THREE.Texture> {
  const textures = new Set<THREE.Texture>();
  obj.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    for (const mat of Array.isArray(m) ? m : m ? [m] : []) {
      for (const v of Object.values(mat)) if ((v as THREE.Texture)?.isTexture) textures.add(v as THREE.Texture);
      const u = (mat as THREE.ShaderMaterial).uniforms;
      if (u) for (const x of Object.values(u)) if ((x.value as THREE.Texture)?.isTexture) textures.add(x.value as THREE.Texture);
    }
  });
  for (const t of textures) if (t.isRenderTargetTexture || (!t.image && !(t as THREE.DataTexture).isDataTexture)) textures.delete(t);
  return textures;
}

/**
 * Get something that was loaded during play ready to be shown without a stall: its shaders are compiled in the
 * background and its textures are sent to the graphics card one per frame. Show it when the promise resolves.
 * (What exists at start-up is covered by Game.prewarm; this is for models that arrive later, such as a villa
 * loaded on approach. Shown cold, such a model stops the game for as long as all of that takes in one frame.)
 *
 * `target` is the render target the scene is drawn into (Post.composer.renderTarget1): it decides the shader
 * variant, so compiling against the screen instead would compile the wrong ones. `more`: pictures that only the shaders
 * know of (uniforms added in onBeforeCompile), which cannot be found from the materials.
 */
export async function warmObject(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, obj: THREE.Object3D, target: THREE.WebGLRenderTarget | null, more: THREE.Texture[] = []): Promise<void> {
  const was = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  let compiled: Promise<unknown>;
  try { compiled = renderer.compileAsync(obj, camera, scene); } finally { renderer.setRenderTarget(was); }
  await compiled;
  for (const t of new Set([...texturesOf(obj), ...more])) {
    renderer.initTexture(t);
    await new Promise((r) => requestAnimationFrame(r));
  }
}
