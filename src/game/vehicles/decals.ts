import * as THREE from 'three';
import { DECALS } from './specs.gen';
import type { VehicleKind } from './models';

/**
 * Painted signs on the vehicles: number plates, names, instrument faces. They are drawn once on a canvas and laid on the
 * models as thin sheets that follow the surface (points from tools/blender, see `decal()` in vkit.py).
 * `variant` 0 or 1 tells the two vehicles of a kind apart (another number, another name).
 */
const W = 1024, H = 1024;
type Draw = (c: CanvasRenderingContext2D, w: number, h: number, variant: number) => void;
const SANS = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "Noto Sans SC", sans-serif';

const fit = (c: CanvasRenderingContext2D, text: string, x: number, y: number, max: number): void => { c.fillText(text, x, y, max); };

/** A round instrument: scale, numbers, coloured range, needle. */
function dial(c: CanvasRenderingContext2D, x: number, y: number, r: number, label: string, top: number, red: number, value: number): void {
  const a0 = Math.PI * 0.75, span = Math.PI * 1.5;
  c.save(); c.translate(x, y);
  c.fillStyle = '#07090c'; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
  c.strokeStyle = '#8fa3ad'; c.lineWidth = r * 0.05; c.beginPath(); c.arc(0, 0, r * 0.97, 0, 7); c.stroke();
  c.strokeStyle = '#ff4a2a'; c.lineWidth = r * 0.09; c.beginPath(); c.arc(0, 0, r * 0.82, a0 + span * red, a0 + span); c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let i = 0; i <= 24; i++) {
    const a = a0 + (span * i) / 24, big = i % 4 === 0;
    c.strokeStyle = '#eaf6ff'; c.lineWidth = r * (big ? 0.035 : 0.015);
    c.beginPath(); c.moveTo(Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88); c.lineTo(Math.cos(a) * r * (big ? 0.72 : 0.79), Math.sin(a) * r * (big ? 0.72 : 0.79)); c.stroke();
    if (big) { c.fillStyle = '#eaf6ff'; c.font = `600 ${r * 0.19}px ${SANS}`; c.fillText(String(Math.round((top * i) / 24)), Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55); }
  }
  c.fillStyle = '#7fd8ea'; c.font = `600 ${r * 0.15}px ${SANS}`; c.fillText(label, 0, r * 0.45);
  const a = a0 + span * value;
  c.strokeStyle = '#ff7a1a'; c.lineWidth = r * 0.055; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-Math.cos(a) * r * 0.14, -Math.sin(a) * r * 0.14); c.lineTo(Math.cos(a) * r * 0.76, Math.sin(a) * r * 0.76); c.stroke();
  c.fillStyle = '#20262b'; c.beginPath(); c.arc(0, 0, r * 0.11, 0, 7); c.fill();
  c.restore();
}

/** The island on a small screen. */
function chart(c: CanvasRenderingContext2D, w: number, h: number): void {
  c.fillStyle = '#0c3b52'; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#14516b'; c.lineWidth = 1.5;
  for (let i = 1; i < 8; i++) { c.beginPath(); c.moveTo((w * i) / 8, 0); c.lineTo((w * i) / 8, h); c.stroke(); }
  for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(0, (h * i) / 5); c.lineTo(w, (h * i) / 5); c.stroke(); }
  const isle = (k: number) => { c.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * 6.2832, r = k * (1 + 0.13 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 5)); c.lineTo(w * (0.5 + 0.34 * r * Math.cos(a)), h * (0.48 + 0.33 * r * Math.sin(a))); } c.closePath(); };
  c.fillStyle = '#2f8fa3'; isle(1.2); c.fill(); c.fillStyle = '#e4cf93'; isle(1); c.fill(); c.fillStyle = '#4f9a57'; isle(0.9); c.fill(); c.fillStyle = '#7d8a6a'; isle(0.4); c.fill();
  c.setLineDash([7, 5]); c.strokeStyle = '#ff7a1a'; c.lineWidth = 4; c.beginPath(); c.moveTo(w * 0.3, h * 0.74); c.quadraticCurveTo(w * 0.62, h * 0.72, w * 0.55, h * 0.36); c.stroke(); c.setLineDash([]);
  c.fillStyle = '#fff'; c.beginPath(); c.moveTo(w * 0.55, h * 0.26); c.lineTo(w * 0.578, h * 0.4); c.lineTo(w * 0.55, h * 0.37); c.lineTo(w * 0.522, h * 0.4); c.fill();
  c.fillStyle = 'rgba(4,16,24,.72)'; c.fillRect(0, h * 0.86, w, h * 0.14);
  c.fillStyle = '#c9f3ff'; c.font = `600 ${h * 0.095}px ${SANS}`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('月牙湾  1.2 km', w * 0.04, h * 0.93); c.textAlign = 'right'; c.fillText('10:00', w * 0.96, h * 0.93);
}

/** id → place on the sheet (x, y, width, height) and what is painted there; glowing signs light up with the lamps */
const SIGNS: Record<string, { at: [number, number, number, number]; draw: Draw }> = {
  plate: { at: [0, 0, 512, 144], draw: (c, w, h, v) => {
    c.fillStyle = '#1557b8'; c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, 14); c.fill();
    c.strokeStyle = '#f4f7ff'; c.lineWidth = 5; c.beginPath(); c.roundRect(10, 10, w - 20, h - 20, 9); c.stroke();
    c.fillStyle = '#f4f7ff'; c.font = `700 ${h * 0.62}px ${SANS}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    fit(c, v ? '岛A·0826' : '岛A·0618', w / 2, h * 0.53, w * 0.84);
    for (const x of [44, w - 44]) { c.fillStyle = '#c4ccd8'; c.beginPath(); c.arc(x, 20, 6, 0, 7); c.fill(); }
  } },
  carside: { at: [512, 132, 512, 100], draw: (c, w, h, v) => { c.fillStyle = '#f4f1e8'; c.font = `800 italic ${h * 0.66}px ${SANS}`; c.textAlign = 'left'; c.textBaseline = 'middle'; fit(c, v ? '海岛越野 02' : '海岛越野 01', 4, h / 2, w * 0.9); } },
  gauges: { at: [0, 148, 512, 200], draw: (c, w, h) => { c.fillStyle = '#0b0d10'; c.fillRect(0, 0, w, h); dial(c, w * 0.26, h * 0.5, h * 0.45, 'km/h', 120, 0.8, 0.02); dial(c, w * 0.74, h * 0.5, h * 0.45, '×1000 rpm', 6, 0.82, 0.14); } },
  nav: { at: [0, 352, 512, 284], draw: (c, w, h) => chart(c, w, h) },
  helireg: { at: [512, 236, 512, 112], draw: (c, w, h, v) => { c.fillStyle = '#14313a'; c.font = `800 ${h * 0.86}px ${SANS}`; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, v ? 'B-70HB' : 'B-70HA', w / 2, h * 0.54, w * 0.96); } },
  heliname: { at: [512, 352, 512, 120], draw: (c, w, h) => { c.fillStyle = '#f7f5ef'; c.font = `800 ${h * 0.72}px ${SANS}`; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, '海岛航空', w / 2, h * 0.53, w * 0.9); } },
  pfd: { at: [512, 476, 256, 236], draw: (c, w, h) => {
    c.fillStyle = '#2b86d8'; c.fillRect(0, 0, w, h * 0.52); c.fillStyle = '#8a5a2c'; c.fillRect(0, h * 0.52, w, h * 0.48);
    c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, h * 0.52); c.lineTo(w, h * 0.52); c.stroke();
    for (const k of [-2, -1, 1, 2]) { const s = k % 2 ? 22 : 38; c.beginPath(); c.moveTo(w / 2 - s, h * (0.52 + k * 0.09)); c.lineTo(w / 2 + s, h * (0.52 + k * 0.09)); c.stroke(); }
    c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, 0, 44, h); c.fillRect(w - 44, 0, 44, h);
    c.fillStyle = '#eaf6ff'; c.font = `600 17px ${SANS}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let k = 0; k < 7; k++) { c.fillText(String(180 - k * 20), 22, 20 + k * 33); c.fillText(String(600 - k * 50), w - 22, 20 + k * 33); }
    c.strokeStyle = '#ffd21a'; c.lineWidth = 6; c.beginPath(); c.moveTo(w * 0.28, h * 0.52); c.lineTo(w * 0.42, h * 0.52); c.lineTo(w * 0.46, h * 0.56); c.moveTo(w * 0.72, h * 0.52); c.lineTo(w * 0.58, h * 0.52); c.lineTo(w * 0.54, h * 0.56); c.stroke();
  } },
  engine: { at: [768, 476, 256, 236], draw: (c, w, h) => {
    c.fillStyle = '#090c10'; c.fillRect(0, 0, w, h);
    dial(c, w * 0.27, h * 0.27, h * 0.22, 'NR %', 120, 0.85, 0.12); dial(c, w * 0.75, h * 0.27, h * 0.22, 'TQ %', 120, 0.82, 0.05);
    for (let k = 0; k < 5; k++) { const f = [0.62, 0.48, 0.8, 0.35, 0.55][k]; c.fillStyle = '#1d262d'; c.fillRect(28 + k * 43, h * 0.58, 26, h * 0.34); c.fillStyle = k === 2 ? '#ffb31a' : '#34d17a'; c.fillRect(28 + k * 43, h * (0.92 - 0.34 * f), 26, h * 0.34 * f); }
  } },
  boatname: { at: [0, 640, 512, 132], draw: (c, w, h, v) => { c.fillStyle = '#0d3f52'; c.font = `800 italic ${h * 0.78}px ${SANS}`; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, v ? '追风号' : '浪花号', w / 2, h * 0.53, w * 0.9); } },
  boatreg: { at: [0, 776, 512, 92], draw: (c, w, h, v) => { c.fillStyle = '#0d3f52'; c.font = `700 ${h * 0.82}px ${SANS}`; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, v ? 'DAO 1702' : 'DAO 1701', w / 2, h * 0.54, w * 0.94); } },
  motor: { at: [512, 716, 512, 100], draw: (c, w, h) => { c.fillStyle = '#f4f1e8'; c.font = `800 italic ${h * 0.8}px ${SANS}`; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, 'TYPHOON 250', w / 2, h * 0.54, w * 0.96); } },
  helmdials: { at: [512, 820, 512, 176], draw: (c, w, h) => { c.fillStyle = '#0b0d10'; c.fillRect(0, 0, w, h); dial(c, w * 0.17, h * 0.5, h * 0.45, 'KNOTS', 48, 0.9, 0); dial(c, w * 0.5, h * 0.5, h * 0.45, 'RPM', 6, 0.82, 0.12); dial(c, w * 0.83, h * 0.5, h * 0.45, 'FUEL', 100, 0.95, 0.74); } },
};

const sheets: (THREE.CanvasTexture | null)[] = [null, null];
function sheet(variant: number): THREE.CanvasTexture {
  let t = sheets[variant];
  if (t) return t;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d')!;
  for (const { at: [x, y, w, h], draw } of Object.values(SIGNS)) { c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip(); draw(c, w, h, variant); c.restore(); }
  t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false;
  return sheets[variant] = t;
}

/** The signs of one vehicle: painted ones, and instrument faces that glow (returned as lamps). `on` names the turning part a mesh belongs to. */
export function buildDecals(kind: VehicleKind, variant: number): { meshes: { on: string; mesh: THREE.Mesh }[]; lamps: THREE.MeshStandardMaterial[] } {
  const meshes: { on: string; mesh: THREE.Mesh }[] = [], lamps: THREE.MeshStandardMaterial[] = [];
  const all = DECALS[kind] ?? [];
  for (const glow of [false, true]) {
    let mat: THREE.MeshStandardMaterial | null = null;
    for (const on of new Set(all.filter((d) => d.glow === glow).map((d) => d.on))) {
    const pos: number[] = [], uv: number[] = [], index: number[] = [];
    for (const d of all) {
      if (d.glow !== glow || d.on !== on) continue;
      const [x, y, w, h] = SIGNS[d.id].at, first = pos.length / 3;
      pos.push(...d.grid);
      for (let j = 0; j < d.rows; j++) for (let i = 0; i < d.cols; i++) uv.push((x + 1 + ((w - 2) * i) / (d.cols - 1)) / W, (y + 1 + ((h - 2) * j) / (d.rows - 1)) / H);
      for (let j = 0; j < d.rows - 1; j++) for (let i = 0; i < d.cols - 1; i++) { const a = first + j * d.cols + i, b = a + d.cols; index.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(index); geo.computeVertexNormals();
    if (!mat) {
      const map = sheet(variant);
      mat = new THREE.MeshStandardMaterial({ name: `${kind}_${glow ? 'dials' : 'signs'}`, map, roughness: 0.42, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      if (glow) { mat.emissive = new THREE.Color(0xffffff); mat.emissiveMap = map; mat.emissiveIntensity = 0.25; mat.userData.glow = 0.9; lamps.push(mat); }
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = mat.name; mesh.receiveShadow = true; mesh.renderOrder = 1;
    meshes.push({ on, mesh });
    }
  }
  return { meshes, lamps };
}
