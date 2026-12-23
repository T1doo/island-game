import * as THREE from 'three';
import { takeLampLight } from '../../render/lamps';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { image, tex, type BodyAsset, type BodyMeta } from './assets';
import { Face } from './face';
import { SKIN_TONES, type BodyKind, type Look } from './looks';
import { Sway } from './sway';
import { childFace, softSkin } from './childSkin';
import { softLight } from './shading';
import { tuckInto } from './tuck';

const SCALE: Record<BodyKind, number> = { male: 0.94, female: 0.935 };
/** average colour of the source skin textures (sRGB 0-255), the tone every recolour is measured from */
const SKIN_BASE: Record<BodyKind, [number, number, number]> = { male: [167, 116, 80.6], female: [170.5, 119, 82.2] };

const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ metalness: 0, ...p });
/** The normal maps have +Y up the picture, texture coordinates run down it (glTF). */
const GL = (k: number) => new THREE.Vector2(k, -k);
/** Cloth without the painted folds: it has folds of its own, or none. */
const PLAIN = /Hat|Skirt|Apron/;
const hex = (c: string) => new THREE.Color(c);
const shade = (c: string, k: number) => new THREE.Color(c).multiplyScalar(k);

/** The source skin (colour, and the mask of the swimwear painted on it) as pixels, once per body and size. */
const skins = new Map<string, Promise<{ base: Uint8ClampedArray; mask: Uint8ClampedArray }>>();
function skinSource(kind: BodyKind, n: number): Promise<{ base: Uint8ClampedArray; mask: Uint8ClampedArray }> {
  const key = `${kind}|${n}`;
  let p = skins.get(key);
  if (!p) {
    p = Promise.all([image(`skin_${kind}.webp`), image(`skin_${kind}_r.webp`)]).then(([base, mask]) => {
      const c = document.createElement('canvas');
      c.width = c.height = n;
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(base, 0, 0, n, n);
      const b = ctx.getImageData(0, 0, n, n).data;
      ctx.drawImage(mask, 0, 0, n, n);
      const md = ctx.getImageData(0, 0, n, n).data, m = new Uint8ClampedArray(n * n);
      for (let i = 0; i < m.length; i++) m[i] = md[i * 4];
      return { base: b, mask: m };
    });
    skins.set(key, p);
  }
  return p;
}

/** How much of their light the player's own clothes keep in first person. */
const OWN_CLOTH = 0.62;
/** First person: nothing of the inside of the own clothes is drawn within this distance, for when a raised shoulder comes round the eyes. */
const LINING = 0.36;

/** One dressed, rigged character model. Looks can be swapped at any time without rebuilding the skeleton. */
export class Avatar {
  readonly object: THREE.Object3D;
  readonly meta: BodyMeta;
  readonly scale: number;
  readonly height: number;
  readonly bones = new Map<string, THREE.Bone>();
  /** hinge axis of each knee (left, right) in the calf bone's own frame; turning about it by a positive angle bends the knee */
  readonly kneeAxis: THREE.Vector3[] = [];
  /** rotation of each foot bone (left, right) in the upright model */
  readonly footRest: THREE.Quaternion[] = [];
  /** how far the soles lift the feet off the ground, metres */
  footLift = 0;
  /** half the width of what hangs round the hips, metres: hands at rest keep outside it */
  girth = 0;
  readonly face: Face;
  readonly sway: Sway;
  private parts = new Map<string, THREE.Object3D>();
  private body!: THREE.SkinnedMesh;
  private bodyIndex!: THREE.BufferAttribute;
  private hide!: Uint32Array;
  private mouthUv: number[] = [];
  private mats = new Map<string, THREE.MeshStandardMaterial>();
  private skinCanvas = document.createElement('canvas');
  private skinTex: THREE.CanvasTexture;
  private clothTex = new Map<string, { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture }>();
  private applied = 0;
  /** First person: nothing above the neck is drawn (it still throws its shadow). */
  headless = false;
  /** First person: nothing of the body is drawn, though its shadow is (for a moment, see FirstPerson.STEADY). */
  unseen = false;
  private headVertex!: Uint8Array;
  private neckEnd = 0;        // the body's triangles are sorted: up to here everything but the head
  private hooked = new WeakSet<THREE.Object3D>();
  private child: boolean;

  /** `skinSize`: edge of the painted skin texture in pixels; people who are only met in passing make do with less. */
  constructor(asset: BodyAsset, readonly kind: BodyKind, private skinSize = 1024) {
    this.meta = asset.meta;
    this.scale = SCALE[kind];
    this.child = !!asset.meta.child;
    this.height = asset.meta.height * this.scale;
    this.object = cloneSkinned(asset.scene);
    this.object.scale.setScalar(this.scale);
    this.skinCanvas.width = this.skinCanvas.height = skinSize;
    this.skinTex = new THREE.CanvasTexture(this.skinCanvas);
    this.skinTex.flipY = false; this.skinTex.colorSpace = THREE.SRGBColorSpace; this.skinTex.anisotropy = 4;

    let shared: THREE.Skeleton | null = null;
    this.object.traverse((o) => {
      if ((o as THREE.Bone).isBone) this.bones.set(o.name, o as THREE.Bone);
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      if (!shared) shared = m.skeleton; else m.bind(shared, m.bindMatrix);      // one skeleton for every piece of clothing
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      const part = m.parent && !(m.parent as THREE.Bone).isBone && m.parent.parent && m.parent.type === 'Group' && m.parent !== this.object && m.parent.name !== 'Rig' ? m.parent : m;
      this.parts.set(part.name, part);
      m.userData.slot = (m.material as THREE.Material).name;
      m.userData.part = part.name;
    });
    // the model stands in its bind pose here, facing +Z, so each knee's hinge is the model's left-right axis
    this.object.updateMatrixWorld(true);
    for (const side of ['l', 'r']) {
      const q = this.bones.get('calf_' + side)!.getWorldQuaternion(new THREE.Quaternion()).invert();
      this.footRest.push(this.bones.get('foot_' + side)!.getWorldQuaternion(new THREE.Quaternion()));
      this.kneeAxis.push(new THREE.Vector3(1, 0, 0).applyQuaternion(q).normalize());
    }
    this.body = this.parts.get('Body') as THREE.SkinnedMesh;
    // the body gets its own index buffer so skin under clothes can be dropped per character
    const src = this.body.geometry;
    const geo = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(src.attributes)) geo.setAttribute(name, attr);
    this.bodyIndex = src.index!;
    geo.setIndex(this.bodyIndex);
    geo.morphAttributes = src.morphAttributes; geo.morphTargetsRelative = src.morphTargetsRelative;
    geo.boundingSphere = src.boundingSphere; geo.boundingBox = src.boundingBox;
    this.body.geometry = geo;
    this.mouthUv = src.userData.mouthUv ?? [];
    this.face = new Face(this.object);
    this.sway = new Sway(this.object);
    const h = src.getAttribute('_hide');
    this.hide = new Uint32Array(h.count);
    for (let i = 0; i < h.count; i++) this.hide[i] = h.getX(i);
    for (const m of this.meshes()) m.material = this.material(m.userData.slot, m.userData.part);
    // which part of the skin belongs to the head and the neck
    const top = new Set(['Head', 'neck_01'].map((n) => this.body.skeleton.bones.findIndex((b) => b.name === n))), si = src.getAttribute('skinIndex'), sw = src.getAttribute('skinWeight');
    this.headVertex = new Uint8Array(si.count);
    for (let i = 0; i < si.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (top.has(si.getComponent(i, k))) w += sw.getComponent(i, k); this.headVertex[i] = w > 0.5 ? 1 : 0; }
    this.hideable(this.body, () => this.neckEnd);
    for (const [name, part] of this.parts) if (/^(Eyes|Brows|Hair|Hat|Acc)/.test(name)) part.traverse((o) => this.hideable(o));
    for (const m of this.meshes()) if (/^(Cloth|Trim)/.test(m.userData.slot)) this.shaded(m); else this.hideable(m, () => Infinity);
  }

  /**
   * Leave a mesh out of the picture while `headless`, but not out of the shadow map: its drawn range shrinks to `keep`
   * just for the moment it is drawn, so no material, shader or shared geometry changes.
   */
  private hideable(o: THREE.Object3D, keep: () => number = () => 0): void {
    const m = o as THREE.Mesh;
    if (!m.isMesh || this.hooked.has(m)) return;
    this.hooked.add(m);
    m.onBeforeRender = () => { if (this.headless) m.geometry.setDrawRange(0, this.unseen ? 0 : keep()); };
    m.onAfterRender = () => { if (this.headless) m.geometry.setDrawRange(0, Infinity); };
  }

  /** First person: white cloth in the sun half a metre from the eyes would glare all over the picture, so clothes are drawn darker, as an eye used to the light sees them. */
  private shaded(m: THREE.SkinnedMesh): void {
    if (this.hooked.has(m)) return;
    this.hooked.add(m);
    let was = 1;
    m.onBeforeRender = () => { if (this.headless && this.unseen) m.geometry.setDrawRange(0, 0); was = this.headless ? OWN_CLOTH : 1; (m.material as THREE.MeshStandardMaterial).color.multiplyScalar(was); const inside = m.material as THREE.Material; if (inside.userData.inside) inside.userData.inside.value = this.headless ? LINING : 0; };
    m.onAfterRender = () => { (m.material as THREE.MeshStandardMaterial).color.multiplyScalar(1 / was); m.geometry.setDrawRange(0, Infinity); };
  }

  /** Teeth, hats, glasses: whatever hangs on the head bone by now goes with the head. */
  hideHeadwear(): void { this.bones.get('Head')?.traverse((o) => this.hideable(o)); }

  private *meshes(): Generator<THREE.SkinnedMesh> {
    for (const part of this.parts.values()) {
      if ((part as THREE.SkinnedMesh).isSkinnedMesh) yield part as THREE.SkinnedMesh;
      else for (const c of part.children) if ((c as THREE.SkinnedMesh).isSkinnedMesh) yield c as THREE.SkinnedMesh;
    }
  }

  private material(slot: string, part: string): THREE.MeshStandardMaterial {
    const key = slot.startsWith('Cloth') || slot.startsWith('Trim') ? slot : slot;
    let m = this.mats.get(key);
    if (m) return m;
    const k = this.kind;
    if (slot === 'Skin') m = softLight(std({ map: this.skinTex, normalMap: tex(`skin_${k}_n.webp`, false), roughnessMap: tex(`skin_${k}_r.webp`, false), roughness: 0.86, normalScale: GL(this.child ? 0.12 : 0.7) }), { wrap: 0.45, scatter: 0xf27650, rim: 0.4, rimPower: 3 });
    else if (slot === 'Eyes') m = std({ map: tex('eye_brown.webp', true), normalMap: tex('eye_n.webp', false), normalScale: GL(1), roughness: 0.18 });
    else if (/^Hair\d/.test(slot)) { const file = slot === 'Hair3' ? 'strand' : slot.toLowerCase(), r = slot === 'Hair3' ? 1 : 0; m = softLight(std({ map: tex(file + '.webp', true, r), normalMap: tex(file + '_n.webp', false, r), normalScale: GL(1), roughness: 0.58, side: THREE.DoubleSide }), { wrap: 0.35, scatter: 0xb09a80, rim: 0.45, rimPower: 2.5 }); }
    else if (slot.startsWith('Cloth')) m = softLight(std({ normalMap: tex(PLAIN.test(slot) ? 'cloth_n.webp' : slot.startsWith('Cloth_Bottom') ? 'fold_bottom_n.webp' : 'fold_top_n.webp', false, PLAIN.test(slot) ? 5 : 1), roughness: 0.92, side: THREE.DoubleSide, normalScale: GL(/Skirt/.test(slot) ? 0.15 : /Hat|Swim|Apron/.test(slot) ? 0.45 : /Over/.test(slot) ? 0.7 : 1) }), { wrap: 0.3, scatter: 0xb8b4ac, rim: 0.3, rimPower: 2.5 });
    else if (slot.startsWith('Trim')) m = softLight(std({ normalMap: tex('rib_n.webp', false, 2), roughness: 0.85, side: THREE.DoubleSide }), { wrap: 0.3, scatter: 0xb8b4ac, rim: 0.3, rimPower: 2.5 });
    else if (slot === 'Straw') { const c = tex('straw.webp', true, 1).clone(); c.repeat.set(3, 1.6); c.needsUpdate = true; const n = tex('straw_n.webp', false, 1).clone(); n.repeat.set(3, 1.6); n.needsUpdate = true; m = std({ map: c, normalMap: n, roughness: 0.82, side: THREE.DoubleSide }); }
    else if (slot === 'HatBand' || slot === 'HairBand') m = std({ roughness: 0.75, normalMap: tex('rib_n.webp', false, 2) });
    else if (slot === 'Frame') m = std({ color: 0x1c1a1a, roughness: 0.35 });
    else if (slot === 'Lens') m = std({ color: 0x0c1418, roughness: 0.08, metalness: 0.6 });
    else if (slot === 'Petal') m = std({ roughness: 0.6, side: THREE.DoubleSide });
    else if (slot === 'Stamen') m = std({ color: 0xf5c63a, roughness: 0.6 });
    else if (slot === 'Sole') m = std({ color: 0x5a4030, roughness: 0.95 });
    else if (slot === 'Strap') m = std({ roughness: 0.8, normalMap: tex('rib_n.webp', false, 2) });
    else m = std({ color: 0x888888 });
    m.name = slot + ':' + part;
    takeLampLight(m);
    this.mats.set(key, m);
    return m;
  }

  /** The meshes of one part (a hat, a pair of glasses), whether it is worn or not. */
  meshesOf(name: string): THREE.SkinnedMesh[] { return this.partMeshes(name); }
  /** The skin, for its skeleton. */
  get skinMesh(): THREE.SkinnedMesh { return this.body; }

  private partMeshes(name: string): THREE.SkinnedMesh[] { const p = this.parts.get(name); return !p ? [] : (p as THREE.SkinnedMesh).isSkinnedMesh ? [p as THREE.SkinnedMesh] : (p.children as THREE.SkinnedMesh[]); }
  /** Upside down or on the back: under a skirt there are shorts then, in the colour of the swimwear. */
  set tumbling(on: boolean) { if (on === this.tumbles) return; this.tumbles = on; if (this.skirted) this.show('Bottom_Shorts', on); }
  private tumbles = false; private skirted = false;
  private show(name: string, on: boolean): void { const p = this.parts.get(name); if (p) p.visible = on; }

  /** Dress the model. Resolves once textures that need painting (skin tone, prints) are ready. */
  async applyLook(look: Look): Promise<void> {
    const ticket = ++this.applied;
    const g = this.meta.garments;
    const hat = look.hat !== 'none' && this.parts.has(look.hat) ? look.hat : null;
    const worn = new Set<string>();
    // a dress is a bodice and a skirt, and nothing goes under it but the swimwear
    const dress = look.top === 'Top_Dress' && this.parts.has('Dress_Skirt'), bottom = dress ? 'Dress_Skirt' : look.bottom;
    for (const id of [look.top, bottom, look.over, look.shoes, hat]) if (id && id !== 'none' && this.parts.has(id)) worn.add(id);
    if (look.glasses) worn.add('Acc_Sunglasses');
    if (look.flower && !look.pinned) worn.add('Acc_Flower');          // the brim of a deep hat is where it would be
    // a bun or a tail is pinned up inside a deep hat: what shows below the brim is short
    const cut = look.pinned && /^Hair_(Bun|Buns|Pony)$/.test(look.hair) && this.parts.has('Hair_Buzzed') ? 'Hair_Buzzed' : look.hair;
    if (cut !== 'none') worn.add((hat || look.covered) && this.parts.has(cut + '_Hat') ? cut + '_Hat' : cut);
    if (look.beard) worn.add('Hair_Beard');
    if (look.moustache) worn.add('Hair_Moustache');
    for (const name of this.parts.keys()) this.show(name, name === 'Body' || name === 'Eyes' || name === 'Brows' || worn.has(name));
    this.skirted = dress || bottom === 'Bottom_Skirt';
    if (this.skirted && this.tumbles) this.show('Bottom_Shorts', true);

    this.girth = (dress ? 0.235 : bottom === 'Bottom_Skirt' ? 0.235 : look.over === 'Over_Apron' ? (this.kind === 'female' ? 0.215 : 0.21) : this.kind === 'female' ? 0.185 : 0) * this.scale;
    // a shirt goes inside a skirt, a swimsuit inside anything
    const band = bottom === 'Bottom_Skirt' || look.top === 'Suit_Swim' && bottom !== 'none' ? this.partMeshes(bottom).find((m) => m.userData.slot.startsWith('Trim')) : undefined;
    for (const m of this.partMeshes(look.top)) { const whole = (m.userData.whole ??= m.geometry) as THREE.BufferGeometry; m.geometry = band ? tuckInto(whole, band.geometry) : whole; }

    // where the hair lies close to the head, the flower does too
    const close = /^Hair_(Bun|Buns|Pony|Buzzed)/.test(cut);
    for (const m of this.partMeshes('Acc_Flower')) { const whole = (m.userData.whole ??= m.geometry) as THREE.BufferGeometry; m.geometry = close ? (m.userData.close ??= whole.clone().translate(-0.021, 0, 0.004)) as THREE.BufferGeometry : whole; }

    // skin under clothes is not drawn at all, so nothing can poke through when the body bends
    let bits = 0;
    for (const id of worn) { const b = g[id]?.hideBit; if (b !== undefined) bits |= 1 << b; }
    const src = this.bodyIndex, kept: number[] = [], top: number[] = [], up = this.headVertex;
    for (let i = 0; i < src.count; i += 3) {
      const a = src.getX(i), b = src.getX(i + 1), c = src.getX(i + 2);
      if (!((this.hide[a] & bits) && (this.hide[b] & bits) && (this.hide[c] & bits))) (up[a] || up[b] || up[c] ? top : kept).push(a, b, c);
    }
    this.neckEnd = kept.length;
    for (const i of top) kept.push(i);
    this.body.geometry.setIndex(kept);
    this.footLift = (g[look.shoes]?.lift ?? 0) * this.scale;

    // colours
    const hair = hex(look.hairColor).multiplyScalar(2);
    for (const s of ['Hair1', 'Hair2', 'Hair3']) this.mats.get(s)?.color.copy(hair);
    const eyes = this.mats.get('Eyes'); if (eyes) eyes.map = tex(`eye_${look.eyes}.webp`, true);
    this.mats.get('HatBand')?.color.copy(hex(look.hatColor));
    this.mats.get('Cloth_Hat_Bucket')?.color.copy(hex(look.hatColor));
    this.mats.get('Trim_Hat_Bucket')?.color.copy(shade(look.hatColor, 0.72));
    this.mats.get('Cloth_Hat_Cap')?.color.copy(hex(look.hatColor));
    this.mats.get('Trim_Hat_Cap')?.color.copy(shade(look.hatColor, 0.8));
    this.mats.get('HairBand')?.color.copy(hex(look.topAccent));
    this.mats.get('Cloth_' + look.over)?.color.copy(hex(look.overColor));
    this.mats.get('Trim_' + look.over)?.color.copy(shade(look.overColor, 0.62));
    this.mats.get('Petal')?.color.copy(hex(look.flowerColor));
    this.mats.get('Strap')?.color.copy(hex(look.shoesColor));
    const jobs: Promise<void>[] = [this.paintSkin(look)];
    if (this.skirted) { jobs.push(this.paintCloth('Bottom_Shorts', look.swimColor, look.swimColor, 'none')); this.mats.get('Trim_Bottom_Shorts')?.color.copy(shade(look.swimColor, 0.82)); }
    for (const [id, color, accent, pattern] of [[look.top, look.topColor, look.topAccent, look.topPattern], dress ? [bottom, look.topColor, look.topAccent, look.topPattern] : [bottom, look.bottomColor, look.bottomAccent, look.bottomPattern]]) {
      if (!worn.has(id)) continue;
      this.mats.get('Trim_' + id)?.color.copy(hex(pattern === 'none' ? accent : color).multiplyScalar(pattern === 'none' ? 1 : 0.82));
      jobs.push(this.paintCloth(id, color, accent, pattern));
    }
    await Promise.all(jobs);
    if (ticket !== this.applied) return;
  }

  /** Recolour the skin texture to the chosen tone and paint the swimwear in its colour. */
  private async paintSkin(look: Look): Promise<void> {
    const n = this.skinSize;
    const { base: painted, mask } = await skinSource(this.kind, n);
    const base = this.child ? softSkin(painted, SKIN_BASE[this.kind], n) : painted;
    const tone = SKIN_TONES[look.skin].color, ref = SKIN_BASE[this.kind];
    const swim = hex(look.swimColor).convertLinearToSRGB();
    const sw = [swim.r * 255, swim.g * 255, swim.b * 255];
    // lighter tones compress the shading a little so highlights do not clip
    const lum = (tone[0] * 0.3 + tone[1] * 0.55 + tone[2] * 0.15) / (ref[0] * 0.3 + ref[1] * 0.55 + ref[2] * 0.15);
    const gamma = lum > 1 ? 0.88 : 1.0;
    const lut = [0, 1, 2].map((ch) => { const t = new Float32Array(256); for (let v = 0; v < 256; v++) t[v] = tone[ch] * Math.pow(v / ref[ch], gamma); return t; });
    // kept in ordinary memory: on Android a canvas on the graphics chip can lose pixels put into it, and the skin is black then
    const ctx = this.skinCanvas.getContext('2d', { willReadFrequently: true })!;
    const out = ctx.createImageData(n, n), o = out.data;
    for (let i = 0, p = 0; i < mask.length; i++, p += 4) {
      const m = mask[i] / 255;
      let r = lut[0][base[p]], g = lut[1][base[p + 1]], b = lut[2][base[p + 2]];
      if (m > 0) {
        const s = 0.55 + 0.45 * Math.min(1.6, (base[p] + base[p + 1] + base[p + 2]) / 180);      // keep the painted folds
        r += (sw[0] * s - r) * m; g += (sw[1] * s - g) * m; b += (sw[2] * s - b) * m;
      }
      o[p] = r; o[p + 1] = g; o[p + 2] = b; o[p + 3] = 255;
    }
    ctx.putImageData(out, 0, 0);
    if (this.child) childFace(ctx, n);
    // the inside of the mouth: a little wider than its triangles, so no skin shows at their edges
    const uv = this.mouthUv;
    ctx.fillStyle = ctx.strokeStyle = '#4a1518'; ctx.lineWidth = 3 * n / 1024;
    for (let i = 0; i < uv.length; i += 6) { ctx.beginPath(); for (let k = 0; k < 6; k += 2) ctx.lineTo(uv[i + k] * n, uv[i + k + 1] * n); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    this.skinTex.needsUpdate = true;
  }

  /** Base colour plus an optional print, painted to a small canvas. */
  private async paintCloth(id: string, color: string, accent: string, pattern: string): Promise<void> {
    const mat = this.mats.get('Cloth_' + id);
    if (!mat) return;
    if (pattern === 'none') {
      mat.map = null; mat.color.copy(hex(color)); mat.needsUpdate = true;
      return;
    }
    const mask = await image(`pat_${pattern}.png`);
    let entry = this.clothTex.get(id);
    if (!entry) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 512;
      const t = new THREE.CanvasTexture(canvas);
      t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4); t.anisotropy = 4;
      entry = { canvas, tex: t };
      this.clothTex.set(id, entry);
    }
    const ctx = entry.canvas.getContext('2d')!;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = color; ctx.fillRect(0, 0, 512, 512);
    const tmp = document.createElement('canvas');
    tmp.width = tmp.height = 512;
    const tc = tmp.getContext('2d')!;
    tc.drawImage(mask, 0, 0, 512, 512);
    tc.globalCompositeOperation = 'source-in';
    tc.fillStyle = accent; tc.fillRect(0, 0, 512, 512);
    ctx.drawImage(tmp, 0, 0);
    entry.tex.needsUpdate = true;
    mat.map = entry.tex; mat.color.set(0xffffff); mat.needsUpdate = true;
  }

  dispose(): void {
    this.skinTex.dispose();
    for (const e of this.clothTex.values()) e.tex.dispose();
    for (const m of this.mats.values()) m.dispose();
    this.body.geometry.dispose();
    this.sway.dispose();
  }
}
