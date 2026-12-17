import * as THREE from 'three';

/**
 * The dishes and drinks, modelled from a few primitives. Everything stands on the table top at y = 0 and is about life
 * size. Food comes in `portions` that disappear one after another as it is eaten; a drink has a `level` that goes down.
 */
export interface FoodModel {
  group: THREE.Group;
  portions: THREE.Object3D[];
  /** drinks: set how full the glass is, 1 to 0 */
  level: ((k: number) => void) | null;
  /** colour of the bite that travels to the mouth */
  morsel: number;
  /** drinks: where the hand takes hold, above the table */
  grip: number;
}

const mats = new Map<string, THREE.MeshStandardMaterial>();
/** One material per colour and finish, shared by every dish. */
function mat(color: number, rough = 0.65, alpha = 1): THREE.MeshStandardMaterial {
  const key = `${color}|${rough}|${alpha}`;
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, side: THREE.DoubleSide });
    if (alpha < 1) { m.transparent = true; m.opacity = alpha; m.depthWrite = false; }
    mats.set(key, m);
  }
  return m;
}
const CERAMIC = () => mat(0xd4d1ca, 0.45), GLASS = () => mat(0xdff3f7, 0.08, 0.3);

type Obj = THREE.Object3D;
const at = <T extends Obj>(o: T, x: number, y: number, z: number): T => { o.position.set(x, y, z); return o; };
const turn = <T extends Obj>(o: T, x: number, y: number, z: number): T => { o.rotation.set(x, y, z); return o; };
const group = (...kids: Obj[]): THREE.Group => { const g = new THREE.Group(); g.add(...kids); return g; };
const lathe = (pts: [number, number][], m: THREE.Material, seg = 20): THREE.Mesh => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), m);
const ball = (r: number, m: THREE.Material, sx = 1, sy = 1, sz = 1, seg = 10): THREE.Mesh => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(5, Math.round(seg * 0.7))), m); o.scale.set(sx, sy, sz); return o; };
const box = (w: number, h: number, d: number, m: THREE.Material): THREE.Mesh => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
/** Cylinder or cone standing on y = 0. */
const cyl = (rTop: number, rBot: number, h: number, m: THREE.Material, seg = 14, open = false): THREE.Mesh => { const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open); g.translate(0, h / 2, 0); return new THREE.Mesh(g, m); };
const disc = (r: number, m: THREE.Material, seg = 18): THREE.Mesh => turn(new THREE.Mesh(new THREE.CircleGeometry(r, seg), m), -Math.PI / 2, 0, 0);
/** Seeded random numbers, so a dish looks the same every time. */
const rng = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed & 0xffff) / 0xffff; };

const plate = (s = 1, sx = 1): THREE.Mesh => { const p = lathe([[0, 0], [0.09 * s, 0], [0.14 * s, 0.016], [0.143 * s, 0.021], [0.134 * s, 0.021], [0.088 * s, 0.008], [0, 0.008]], CERAMIC(), 24); p.scale.x = sx; return p; };
const bowl = (r: number, h: number, color = 0xd4d1ca): THREE.Mesh => lathe([[0, 0], [r * 0.5, 0], [r, h], [r * 0.93, h], [r * 0.45, 0.008], [0, 0.008]], mat(color, 0.35), 20);
const PLATE_Y = 0.009;

function model(morsel: number, ...kids: Obj[]): FoodModel {
  return { group: group(...kids), portions: [], level: null, morsel, grip: 0.07 };
}

// ---------------------------------------------------------------- drinks
interface GlassSpec { h?: number; top?: number; bottom?: number; stem?: number; liquid: number; alpha?: number; below?: number; straw?: number; ice?: boolean }

/** A glass with a drink in it: straight or on a stem, optionally in two layers, with a straw and ice. */
function glass(o: GlassSpec, ...garnish: Obj[]): FoodModel {
  const h = o.h ?? 0.14, rt = o.top ?? 0.034, rb = o.bottom ?? 0.029, stem = o.stem ?? 0;
  const cup = group(cyl(rt, rb, h, GLASS(), 16, true), at(disc(rb, GLASS()), 0, 0.002, 0));
  const fill = h * 0.86, drink = new THREE.Group();
  const body = cyl(rt * 0.93, rb * 0.93, fill, mat(o.liquid, 0.3, o.alpha ?? 0.92), 14);
  drink.add(body);
  if (o.below !== undefined) drink.add(cyl((rb + (rt - rb) * 0.28) * 0.94, rb * 0.94, fill * 0.28, mat(o.below, 0.3), 14));
  drink.position.y = 0.004;
  cup.add(drink);
  if (o.ice) { const r = rng(7); for (let i = 0; i < 3; i++) cup.add(turn(at(box(0.02, 0.02, 0.02, mat(0xffffff, 0.1, 0.45)), (r() - 0.5) * 0.025, fill * (0.55 + 0.14 * i), (r() - 0.5) * 0.025), r(), r(), r())); }
  if (o.straw !== undefined) cup.add(turn(at(cyl(0.0035, 0.0035, h * 1.3, mat(o.straw, 0.5), 6), -0.012, 0.006, 0.006), 0.1, 0, -0.16));
  for (const g of garnish) { g.position.y += h; cup.add(g); }
  const all = new THREE.Group();
  if (stem > 0) { all.add(cyl(0.032, 0.036, 0.004, GLASS(), 14), at(cyl(0.004, 0.004, stem, GLASS(), 6), 0, 0.004, 0)); cup.position.y = stem; }
  all.add(cup);
  const m = model(o.liquid, all);
  m.level = (k) => { drink.scale.y = Math.max(0.03, k); drink.visible = k > 0.01; };
  m.grip = stem + h * 0.45;
  return m;
}
/** A slice of citrus standing on the rim. */
const slice = (color: number, rim: number): Obj => at(turn(group(cyl(0.026, 0.026, 0.005, mat(color, 0.5), 14), at(cyl(0.021, 0.021, 0.0054, mat(0xfff3c4, 0.5), 12), 0, -0.0002, 0)), Math.PI / 2, 0.5, 0), rim * 0.8, 0.004, rim * 0.5);
const cherry = (rim: number): Obj => at(ball(0.011, mat(0xc3202f, 0.3)), -rim * 0.6, 0.006, rim * 0.6);
const wedge = (rim: number): Obj => at(turn(group(cyl(0.03, 0.03, 0.012, mat(0xf7d24a, 0.6), 3), at(box(0.004, 0.012, 0.04, mat(0x4c9a3f, 0.6)), 0.014, 0.006, 0)), Math.PI / 2, 0, 0.5), rim * 0.85, 0.012, 0);

/** A cup on a saucer. `top` paints something on the surface (latte art). */
function cup(liquid: number, top: number | null = null, handle = true): FoodModel {
  const c = lathe([[0, 0.006], [0.024, 0.006], [0.04, 0.03], [0.043, 0.062], [0.04, 0.062], [0.037, 0.03], [0.022, 0.012], [0, 0.012]], CERAMIC(), 18);
  const saucer = lathe([[0, 0], [0.04, 0], [0.072, 0.008], [0.074, 0.011], [0.04, 0.005], [0, 0.005]], CERAMIC(), 20);
  const surface = at(disc(0.0385, mat(liquid, 0.25)), 0, 0.055, 0);
  if (top !== null) { surface.add(at(ball(0.012, mat(top, 0.4), 1, 0.05, 0.6), 0, 0.004, 0.0005), at(ball(0.008, mat(top, 0.4), 1, 0.05, 0.6), 0, -0.012, 0.0005)); }
  const g = group(saucer, c, surface);
  if (handle) g.add(turn(at(new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.004, 6, 12, Math.PI * 1.3), CERAMIC()), 0.045, 0.036, 0), 0, 0, -Math.PI * 0.65));
  const m = model(liquid, g);
  m.level = (k) => { surface.position.y = 0.016 + 0.039 * k; surface.scale.setScalar(0.62 + 0.38 * k); surface.visible = k > 0.01; };
  m.grip = 0.04;
  return m;
}

// ---------------------------------------------------------------- food
function curry(): FoodModel {
  const m = model(0xf59a6c, plate());
  const b = at(bowl(0.07, 0.042), -0.048, PLATE_Y, 0), sauce = at(disc(0.06, mat(0xd98a2b, 0.4)), -0.048, PLATE_Y + 0.034, 0);
  m.group.add(b);
  const shrimp: Obj[] = [];
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + 0.4, r = i === 4 ? 0 : 0.032;
    const s = turn(new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.007, 6, 9, 4.1), mat(0xf59a6c, 0.5)), Math.PI / 2, 0, a);
    shrimp.push(at(s, -0.048 + Math.cos(a) * r, PLATE_Y + 0.04, Math.sin(a) * r));
  }
  for (let i = 0; i < 4; i++) sauce.add(at(ball(0.005, mat(0x4c9a3f, 0.7), 1.4, 1, 0.5), Math.cos(i * 1.9) * 0.03, Math.sin(i * 1.9) * 0.03, 0.003));
  const rice = at(ball(0.046, mat(0xf7f4ea, 0.8), 1, 0.62, 1), 0.062, PLATE_Y + 0.004, 0.005);
  m.group.add(...shrimp, sauce, rice);
  m.portions = [shrimp[0], shrimp[1], shrimp[2], rice, shrimp[3], shrimp[4], sauce];
  return m;
}

function fish(): FoodModel {
  const skin = mat(0xe9e4da, 0.45), dark = mat(0xa9a59b, 0.45);
  const m = model(0xf3efe6, plate(1, 1.22), at(disc(0.085, mat(0x6b4423, 0.25, 0.8)), 0, PLATE_Y + 0.0015, 0));
  m.group.children[1].scale.x = 1.25;
  const r = rng(11), prof = [0.78, 1, 0.94, 0.7];
  for (let i = 0; i < 4; i++) {
    const seg = at(ball(0.03, skin, 0.75, 0.5, prof[i]), -0.052 + i * 0.034, PLATE_Y + 0.016, 0);
    for (let k = 0; k < 3; k++) seg.add(turn(at(box(0.004, 0.003, 0.03, mat(k === 2 ? 0xd8382c : 0x6fae4a, 0.6)), (r() - 0.5) * 0.03, 0.03, (r() - 0.5) * 0.02), 0, r() * 3, 0));
    m.group.add(seg);
    m.portions.push(seg);
  }
  const head = at(ball(0.026, dark, 0.95, 0.5, 0.8), -0.088, PLATE_Y + 0.014, 0);
  head.add(at(ball(0.004, mat(0x111111, 0.3)), -0.008, 0.016, 0.014), at(ball(0.004, mat(0x111111, 0.3)), -0.008, 0.016, -0.014));
  const tail = turn(at(cyl(0.004, 0.03, 0.035, dark, 4), 0.085, PLATE_Y + 0.006, 0), 0, 0, -Math.PI / 2);
  tail.scale.z = 0.25;
  m.group.add(head, tail, at(box(0.13, 0.004, 0.004, mat(0xf4f1e8, 0.6)), 0.0, PLATE_Y + 0.006, 0));
  for (let i = 0; i < 6; i++) m.group.add(at(box(0.003, 0.003, 0.034, mat(0xf4f1e8, 0.6)), -0.05 + i * 0.02, PLATE_Y + 0.006, 0));
  return m;
}

function friedRice(): FoodModel {
  const m = model(0xf0d890, plate());
  const r = rng(5), bits = [0x7fbf4f, 0xf08a3c, 0xf59a6c, 0xf6e27a];
  const spots: [number, number, number][] = [[0, 0, 1.15], [0.045, 0.01, 0.85], [-0.04, 0.025, 0.85], [-0.015, -0.045, 0.8], [0.03, -0.04, 0.75]];
  for (const [x, z, s] of spots) {
    const mound = at(ball(0.042 * s, mat(0xf0d890, 0.85), 1, 0.6, 1), x, PLATE_Y + 0.004, z);
    for (let k = 0; k < 7; k++) { const a = r() * 6.28, e = 0.35 + r() * 1.1; mound.add(at(ball(0.0065 / s, mat(bits[k % 4], 0.6)), Math.cos(a) * Math.cos(e) * 0.042 * s, Math.sin(e) * 0.042 * s, Math.sin(a) * Math.cos(e) * 0.042 * s)); }
    m.group.add(mound);
    m.portions.push(mound);
  }
  m.portions.reverse();
  return m;
}

function steak(): FoodModel {
  const m = model(0x8a4a34, plate());
  const slices: Obj[] = [];
  for (let i = 0; i < 4; i++) {
    const s = group(box(0.024, 0.02, 0.066, mat(0x5a2e1a, 0.6)), box(0.0245, 0.013, 0.058, mat(0xc4584a, 0.5)));
    slices.push(turn(at(s, -0.065 + i * 0.03, PLATE_Y + 0.011, -0.012 + i * 0.004), 0, 0.12, 0.18));
  }
  const r = rng(3), fries = new THREE.Group();
  for (let i = 0; i < 7; i++) fries.add(turn(at(box(0.008, 0.008, 0.06, mat(0xf2c14e, 0.7)), 0.066 + (r() - 0.5) * 0.03, PLATE_Y + 0.005 + (i % 3) * 0.008, 0.01 + (r() - 0.5) * 0.04), (r() - 0.5) * 0.3, r() * 1.2 - 0.6, 0));
  const greens = new THREE.Group();
  for (let i = 0; i < 2; i++) for (let k = 0; k < 4; k++) greens.add(at(ball(0.012, mat(k ? 0x4c9a3f : 0x3d8433, 0.8)), -0.02 + i * 0.035 + Math.cos(k * 2.1) * 0.01, PLATE_Y + 0.014 + (k === 0 ? 0.008 : 0), 0.06 + Math.sin(k * 2.1) * 0.01));
  const dip = at(group(bowl(0.024, 0.018), at(disc(0.02, mat(0x5b3320, 0.3)), 0, 0.014, 0)), 0.02, PLATE_Y, -0.075);
  m.group.add(...slices, fries, greens, dip);
  m.portions = [slices[0], slices[1], fries, slices[2], greens, slices[3]];
  return m;
}

function fruitSalad(): FoodModel {
  const m = model(0xffb52e, plate(0.8), at(bowl(0.085, 0.048, 0xcfe6ee), 0, PLATE_Y, 0));
  const r = rng(9), colors = [0xffb52e, 0xfafafa, 0x8fc04a, 0xf0505a];
  for (let p = 0; p < 4; p++) {
    const part = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const i = p * 4 + k, a = i * 2.4, rad = 0.012 + (i % 5) * 0.011;
      part.add(turn(at(box(0.021, 0.021, 0.021, mat(colors[(i + p) % 4], 0.5)), Math.cos(a) * rad, PLATE_Y + 0.034 + (3 - p) * 0.008 + r() * 0.004, Math.sin(a) * rad), r(), r() * 3, r()));
    }
    m.group.add(part);
    m.portions.push(part);
  }
  m.group.add(at(ball(0.012, mat(0x3d8433, 0.7), 1.5, 0.2, 0.8), 0.012, PLATE_Y + 0.075, 0.004));
  return m;
}

function layered(colors: number[], heights: number[], w: number, d: number): THREE.Group {
  const g = new THREE.Group();
  let y = 0;
  colors.forEach((c, i) => { g.add(at(box(w, heights[i], d, mat(c, 0.8)), 0, y + heights[i] / 2, 0)); y += heights[i]; });
  return g;
}

function cake(): FoodModel {
  const m = model(0xf3d9a0, plate(0.78));
  const widths = [0.028, 0.048, 0.068];
  widths.forEach((w, i) => {
    const part = at(layered([0xf3d9a0, 0xfff6ea, 0xf3d9a0, 0xf7c6cf], [0.02, 0.008, 0.02, 0.007], w, 0.04), 0, PLATE_Y, 0.04 - i * 0.041);
    if (i === 2) part.add(at(cyl(0.004, 0.013, 0.022, mat(0xd92b3a, 0.4), 8), 0, 0.055, 0), at(ball(0.008, mat(0x3d8433, 0.7), 1, 0.3, 1), 0, 0.076, 0));
    if (i === 1) part.add(at(ball(0.008, mat(0xfff6ea, 0.7), 1, 0.8, 1), 0, 0.058, 0));
    m.group.add(part);
    m.portions.push(part);
  });
  return m;
}

function tiramisu(): FoodModel {
  const m = model(0xf5ead2, plate(0.78));
  for (let i = 0; i < 3; i++) {
    const part = at(layered([0x7a5236, 0xf5ead2, 0x7a5236, 0xf5ead2, 0x4a2c1a], [0.011, 0.012, 0.01, 0.014, 0.003], 0.03, 0.062), -0.032 + i * 0.0315, PLATE_Y, 0);
    if (i === 2) part.add(at(ball(0.009, mat(0x3d8433, 0.7), 1.6, 0.2, 0.8), 0, 0.053, 0.01));
    m.group.add(part);
    m.portions.push(part);
  }
  return m;
}

function croissant(): FoodModel {
  const m = model(0xd99a45, plate(0.78));
  const parts = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
  for (let i = 0; i < 7; i++) {
    const t = (i - 3) / 3, a = t * 1.15, r = 0.05, fat = 1 - Math.abs(t) * 0.55;
    const seg = turn(at(ball(0.021, mat(i % 2 ? 0xd99a45 : 0xc58231, 0.6), 0.62, fat, fat * 1.15), Math.sin(a) * r, PLATE_Y + 0.02 * fat, 0.03 - Math.cos(a) * r), 0, -a, 0);
    parts[i < 2 ? 0 : i < 5 ? 1 : 2].add(seg);
  }
  m.group.add(...parts);
  m.portions = [parts[0], parts[2], parts[1]];
  return m;
}

function platter(): FoodModel {
  const m = model(0xf0505a, plate(1.1));
  const melon: Obj[] = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.CylinderGeometry(0.058, 0.058, 0.014, 10, 1, false, 0, 1.1);
    const w = group(new THREE.Mesh(g, mat(0xf0505a, 0.5)), new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.0142, 10, 1, true, 0, 1.1), mat(0x3d8433, 0.6)));
    melon.push(turn(at(w, -0.085 + i * 0.012, PLATE_Y + 0.008 + i * 0.006, -0.03 + i * 0.03), 0, 1.0 - i * 0.25, 0));
  }
  const pine = new THREE.Group(), orange = new THREE.Group(), grapes = new THREE.Group();
  for (let i = 0; i < 4; i++) pine.add(turn(at(box(0.024, 0.02, 0.024, mat(0xf7d24a, 0.6)), 0.03 + (i % 2) * 0.028, PLATE_Y + 0.01 + (i > 1 ? 0.02 : 0), -0.06 + (i % 2) * 0.01), 0, i * 0.5, 0));
  for (let i = 0; i < 3; i++) orange.add(turn(at(group(cyl(0.028, 0.028, 0.006, mat(0xf7941d, 0.5), 14), at(cyl(0.022, 0.022, 0.0064, mat(0xffc46b, 0.5), 12), 0, -0.0002, 0)), 0.045 + i * 0.016, PLATE_Y + 0.004 + i * 0.006, 0.045 - i * 0.012), 0.25, 0, 0));
  for (let i = 0; i < 7; i++) grapes.add(at(ball(0.0105, mat(0x6a3d8f, 0.3)), -0.02 + Math.cos(i * 1.05) * (i ? 0.017 : 0), PLATE_Y + 0.011 + (i ? 0 : 0.015), 0.065 + Math.sin(i * 1.05) * (i ? 0.017 : 0)));
  m.group.add(...melon, pine, orange, grapes);
  m.portions = [melon[2], pine, melon[1], grapes, orange, melon[0]];
  return m;
}

function fries(): FoodModel {
  const m = model(0xf2c14e, plate(0.82));
  m.group.add(at(cyl(0.05, 0.034, 0.07, mat(0xe9e2d0, 0.9), 12, true), -0.02, PLATE_Y, 0), at(cyl(0.0505, 0.047, 0.012, mat(0xd8382c, 0.8), 12, true), -0.02, PLATE_Y + 0.05, 0));
  const r = rng(21);
  for (let p = 0; p < 5; p++) {
    const part = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const a = (p * 3 + k) * 2.4, rad = 0.008 + r() * 0.026;
      part.add(turn(at(box(0.0075, 0.085, 0.0075, mat(k === 1 ? 0xe8b23e : 0xf2c14e, 0.7)), -0.02 + Math.cos(a) * rad, PLATE_Y + 0.055 + r() * 0.014, Math.sin(a) * rad), Math.sin(a) * 0.28, r() * 3, -Math.cos(a) * 0.28));
    }
    m.group.add(part);
    m.portions.push(part);
  }
  m.group.add(at(group(bowl(0.026, 0.02), at(disc(0.021, mat(0xc62a22, 0.3)), 0, 0.016, 0)), 0.07, PLATE_Y, 0.03));
  return m;
}

function tea(): FoodModel {
  const m = cup(0xc9a24a, null, false);
  const celadon = mat(0xa8c9b4, 0.3);
  const pot = group(at(ball(0.042, celadon, 1, 0.8, 1, 14), 0, 0.036, 0), at(cyl(0.012, 0.016, 0.01, celadon, 10), 0, 0.066, 0), at(ball(0.007, celadon), 0, 0.08, 0),
    turn(at(cyl(0.006, 0.01, 0.05, celadon, 8), -0.03, 0.03, 0), 0, 0, 0.95), turn(at(new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0045, 6, 12, Math.PI), celadon), 0.042, 0.04, 0), 0, 0, -Math.PI / 2));
  m.group.add(at(pot, 0.11, 0, -0.07));
  return m;
}

const BUILD: Record<string, () => FoodModel> = {
  curry, fish, rice: friedRice, steak, fruit: fruitSalad, cake, tiramisu, croissant, platter, fries, tea,
  smoothie: () => glass({ liquid: 0xffb52e, alpha: 1, straw: 0x3fb7c9 }, slice(0xf6e04a, 0.034)),
  coconut: () => glass({ h: 0.13, liquid: 0xf4f3ea, alpha: 0.88, straw: 0x6fae4a, ice: true }),
  latte: () => cup(0xd9b991, 0xf7ecd9),
  americano: () => cup(0x3a2217),
  matcha: () => cup(0x9cbf62, 0xd8e8b0),
  lemontea: () => glass({ liquid: 0xb5652a, alpha: 0.8, straw: 0xf0705a, ice: true }, slice(0xf6e04a, 0.034)),
  sunset: () => glass({ h: 0.12, top: 0.04, bottom: 0.026, stem: 0.05, liquid: 0xf59a2e, alpha: 0.95, below: 0xe0403a, straw: 0xfbfaf6 }, slice(0xf7941d, 0.04), cherry(0.04)),
  lagoon: () => glass({ liquid: 0x2fa8e0, alpha: 0.85, straw: 0xfbfaf6, ice: true }, slice(0xf6e04a, 0.034)),
  colada: () => glass({ h: 0.12, top: 0.042, bottom: 0.028, stem: 0.05, liquid: 0xf8f3df, alpha: 1, straw: 0xf0705a }, wedge(0.042), cherry(0.042)),
  orange: () => glass({ h: 0.12, liquid: 0xf7941d, alpha: 1 }, slice(0xf7941d, 0.034)),
};

/** Build the model of a dish (by its id in menus.ts). */
export function buildDish(id: string): FoodModel {
  const m = (BUILD[id] ?? fruitSalad)();
  m.group.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
  return m;
}

/** The bite that travels from the plate to the mouth. */
export function buildMorsel(): THREE.Mesh {
  return ball(0.013, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }), 1, 0.8, 1, 8);
}
