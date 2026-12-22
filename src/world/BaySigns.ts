import * as THREE from 'three';
import type { Offer } from '../game/Interact';
import type { Atlas } from '../ui/atlas/Atlas';
import type { Dressing } from './Dressing';
import type { Landmarks } from './Landmarks';
import type { Route } from './Route';
import type { World } from './World';
import { POIS, VILLA_SITES } from './plan';

/**
 * The gate where the trail to the peak begins, the map board beside it, and the fingerposts of the bay (those
 * further inland are in Signposts.ts). Models: tools/blender/bay_gate.py and bay_signs.py. Everything that is written on them is on one
 * picture and drawn with one call; the board shows the chart of the M map as soon as that is painted.
 */

/** Paint of the arms: up the mountain, along the shore, out to sea, into the woods. */
const HILL = 0xb8452f, SHORE = 0xd08a2a, SEA = 0x27788a, WOODS = 0x4b7a3c;
/** A place by its id in the plan, or a name with its position. `via`: point this way first, `note` instead of the distance. */
interface Arm { to: string | [string, number, number]; paint: number; via?: [number, number]; note?: string }
interface Post { x: number; z: number; arms: Arm[] }

/** What a child has nailed under the arms of the second post, and where they dig (src/game/play/Diggings.ts). */
const KID = { post: 1, yaw: 2.45, up: 1.2, tilt: -0.2 };
export const DIG = { x: -9.2 + Math.cos(KID.yaw) * 1.16, z: 201.6 - Math.sin(KID.yaw) * 1.16, yaw: KID.yaw - 0.3 };

const GATE_STATION = 5;
const BOARD = { x: -20.4, z: 192.8, yaw: 0.2 };
/** The blue street sign for pictures: whoever stands beside it has the sea behind them. */
const BLUE_SIGN = { x: -36.8, z: 217.4, yaw: Math.PI - 0.15 };
/** A picture with it: how far from the middle of the sign one stands, where the middle of the picture is from there, and what is in it. */
const PICTURE = { beside: 1.86, knob: 1.0, side: 1.33, frame: { half: 1.45, mid: 1.3, wide: 2.2 } };
const HUTS: Arm['to'] = ['更衣小屋', -43, 188];

const signposts = (gate: [number, number]): Post[] => [
  // where the sand ends, between the trail and the board
  { x: -23.9, z: 190.8, arms: [{ to: 'summit', paint: HILL, via: gate, note: '步行约 1 公里' }, { to: 'market', paint: SHORE }, { to: 'cafe', paint: WOODS }, { to: HUTS, paint: SHORE }, { to: 'football', paint: SHORE }] },
  // the market end of the beach
  { x: -9.2, z: 201.6, arms: [{ to: 'ship', paint: SEA, via: [37.5, 224] }, { to: 'beachsports', paint: SHORE }, { to: 'restaurant', paint: SHORE }, { to: ['登顶步道', ...gate], paint: HILL }] },
  // by the jetty
  { x: 41.4, z: 221.6, arms: [{ to: 'ship', paint: SEA, via: [37.5, 230] }, { to: 'restaurant', paint: SHORE }, { to: 'beachsports', paint: SHORE }, { to: 'market', paint: SHORE }] },
  // the west end
  { x: -56.6, z: 197.6, arms: [{ to: 'lifeguard', paint: SHORE }, { to: 'football', paint: SHORE }, { to: 'V1', paint: WOODS }, { to: 'camp', paint: WOODS }, { to: ['登顶步道', ...gate], paint: HILL }] },
];

const KAI = '"AtlasKai", "Kaiti SC", STKaiti, KaiTi, "Noto Serif SC", "PingFang SC", "Microsoft YaHei", serif';
const BRUSH = `"AtlasBrush", ${KAI}`;
const CREAM = '#fff3d6', GOLD = '#f3cf86';
/** The picture with all the words, in pixels: two columns of arms, then the head of the board and both plaques of the gate. */
const PIC = { w: 1024, h: 2048, row: 74, kid: 860, head: 1130, front: 1310, back: 1570, blue: 1813 };

export class BaySigns {
  /** what the players sees written: one mesh for the words, one for the chart */
  readonly group = new THREE.Group();
  private words = document.createElement('canvas');
  private chart = document.createElement('canvas');
  private chartMap: THREE.CanvasTexture;
  private wordsMap: THREE.CanvasTexture;
  private posts: Post[];
  private gate: { x: number; y: number; z: number; yaw: number };
  private atlas: Atlas | null = null;
  private painted = false;

  /** Before the plants, so that they keep off. */
  constructor(private world: World, route: Route, landmarks: Landmarks, small: boolean) {
    const lamps = landmarks.lamps;
    const s = route.plan.stations[GATE_STATION], w = world;
    this.gate = { x: s.x, y: s.y, z: s.z, yaw: Math.atan2(s.dx, s.dz) };
    this.posts = signposts([s.x, s.z]);
    const k = small ? 0.75 : 1;
    this.words.width = PIC.w * k; this.words.height = PIC.h * k;
    this.chart.width = 1536 * (small ? 0.66 : 1); this.chart.height = this.chart.width * 1.9 / 2.4;
    this.wordsMap = this.texture(this.words); this.chartMap = this.texture(this.chart);

    w.keepClear(s.x, s.z, 4.4);
    w.keepClear(BOARD.x, BOARD.z, 2.6);
    w.keepClear(BOARD.x + Math.sin(BOARD.yaw) * 2, BOARD.z + Math.cos(BOARD.yaw) * 2, 2.4);
    for (const p of this.posts) w.keepClear(p.x, p.z, 1.3);
    w.keepClear(DIG.x, DIG.z, 1.7);
    // one stands at the end of the blue sign that has fewer flowers, facing the land, and the sea is behind both
    { const b = BLUE_SIGN, c = Math.cos(b.yaw), s = Math.sin(b.yaw), x = b.x - c * PICTURE.beside + s * 0.3, z = b.z + s * PICTURE.beside + c * 0.3;
      landmarks.spots.photos.push({ x, y: w.terrainAt(x, z), z, yaw: b.yaw, side: PICTURE.side, back: 0.3, frame: PICTURE.frame, near: 1.5, ask: '和路牌合张影', print: { words: '月牙湾 · 很想你', file: '月牙湾', then: 'post' } });
      // at night the knobs on its posts glow, and enough light falls from in front to see a face
      const y = w.terrainAt(b.x, b.z);
      for (const k of [-1, 1]) lamps.push({ x: b.x + c * k * PICTURE.knob, y: y + 2.42, z: b.z - s * k * PICTURE.knob, r: 2.4, color: [0.13, 0.095, 0.055], halo: 2.2 });
      lamps.push({ x: b.x - c * 1 + s * 2, y: y + 2, z: b.z + s * 1 + c * 2, r: 4.6, color: [0.3, 0.22, 0.14], halo: 0 }); }
    w.keepClear(BLUE_SIGN.x, BLUE_SIGN.z, 1.8);
    const lamp = (x: number, z: number, yaw: number, y: number, side: number, up: number, ahead: number, r: number, power: number, halo = 0.8) =>
      lamps.push({ x: x + Math.cos(yaw) * side + Math.sin(yaw) * ahead, y: y + up, z: z - Math.sin(yaw) * side + Math.cos(yaw) * ahead, r, color: [power, power * 0.7, power * 0.38], halo });
    for (const a of [-1, 1]) {
      lamp(s.x, s.z, this.gate.yaw, s.y, a * 1.5, 2.4, 0, 6.5, 0.42);
      lamp(BOARD.x, BOARD.z, BOARD.yaw, w.terrainAt(BOARD.x, BOARD.z), a * 1.74, 2.55, 0.12, 4.5, 0.3);
      lamp(BOARD.x, BOARD.z, BOARD.yaw, w.terrainAt(BOARD.x, BOARD.z), a * 0.9, 2.5, 1.5, 4, 0.3, 0);      // what they throw on the chart from the front
    }
  }

  private texture(cv: HTMLCanvasElement): THREE.CanvasTexture {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }

  build(dressing: Dressing): void {
    const w = this.world, g = this.gate, by = w.terrainAt(BOARD.x, BOARD.z);
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
    /** A panel of words: middle at (lx, ly, lz) of something that stands at (x, y, z) turned by yaw; `flip` looks backwards. */
    const panel = (x: number, y: number, z: number, yaw: number, lx: number, ly: number, lz: number, pw: number, ph: number, [u, v, uw, vh]: number[], flip = false, tilt = 0) => {
      const c = Math.cos(yaw), s = Math.sin(yaw), n = pos.length / 3, f = flip ? -1 : 1;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const qx = lx + a * f * pw / 2, qy = ly + b * ph / 2, px = qx * Math.cos(tilt) - qy * Math.sin(tilt), py = qx * Math.sin(tilt) + qy * Math.cos(tilt);
        pos.push(x + px * c + lz * s, y + py, z - px * s + lz * c);
        nor.push(s * f, 0, c * f);
        uv.push((u + (a + 1) / 2 * uw) / PIC.w, 1 - (v + (1 - b) / 2 * vh) / PIC.h);
      }
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };
    dressing.place('trailGate', g.x, g.z, g.yaw, { y: g.y, solid: 'mesh', kinds: ['rock-lime', 'tri-wood', 'solid'], far: 420 });
    panel(g.x, g.y, g.z, g.yaw, 0, 3.42, -0.112, 2.02, 0.48, [0, PIC.front, 1024, 243], true);
    panel(g.x, g.y, g.z, g.yaw, 0, 3.42, 0.112, 2.02, 0.48, [0, PIC.back, 1024, 243]);

    dressing.place('mapBoard', BOARD.x, BOARD.z, BOARD.yaw, { solid: 'mesh', kinds: ['rock-lime', 'tri-wood'], far: 260 });
    panel(BOARD.x, by, BOARD.z, BOARD.yaw, 0, 2.78, 0.063, 1.5, 0.23, [0, PIC.head, 1024, 157]);

    const b = BLUE_SIGN;
    dressing.place('photoSign', b.x, b.z, b.yaw, { solid: 'low', far: 160, scale: 1.25 });
    panel(b.x, w.terrainAt(b.x, b.z), b.z, b.yaw, 0, 1.4, 0.032, 2.13, 0.56, [0, PIC.blue, 888, 235]);

    let cell = 0;
    for (const p of this.posts) {
      const y = w.terrainAt(p.x, p.z);
      dressing.place('fingerPost', p.x, p.z, 0.4, { solid: 'post', far: 200 });
      p.arms.forEach((a, i) => {
        const [tx, tz] = a.via ?? this.goal(a.to).slice(1) as [number, number], yaw = Math.atan2(-(tz - p.z), tx - p.x), up = 2.68 - i * 0.245;
        dressing.place('fingerArm', p.x, p.z, yaw, { y: y + up, tint: a.paint, far: 160 });
        const at = [(cell % 2) * 512, Math.floor(cell / 2) * PIC.row, 512, PIC.row];
        for (const side of [1, -1]) panel(p.x, y + up, p.z, yaw, 0.62, 0, side * 0.0205, 1.0, 0.1445, at, side < 0);
        cell++;
      });
    }
    const post = this.posts[KID.post], ky = w.terrainAt(post.x, post.z) + KID.up;
    dressing.place('kidArm', post.x, post.z, KID.yaw, { y: ky, roll: KID.tilt, far: 120 });
    for (const side of [1, -1]) panel(post.x, ky, post.z, KID.yaw, 0.475, 0, side * 0.0155, 0.66, 0.172, [0, PIC.kid, 760, 198], side < 0, KID.tilt);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const letters = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: this.wordsMap, transparent: true, alphaTest: 0.3, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    letters.receiveShadow = true;
    const chart = new THREE.Mesh(new THREE.PlaneGeometry(2.41, 1.9), new THREE.MeshStandardMaterial({ map: this.chartMap, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    chart.position.set(BOARD.x + Math.sin(BOARD.yaw) * 0.045, by + 1.62, BOARD.z + Math.cos(BOARD.yaw) * 0.045);
    chart.rotation.y = BOARD.yaw; chart.receiveShadow = true;
    this.group.add(letters, chart);
    this.write();
  }

  private goal(to: Arm['to']): [string, number, number] {
    if (typeof to !== 'string') return to;
    const p = POIS.find((q) => q.id === to) ?? VILLA_SITES.find((q) => q.id === to)!;
    return [p.name, p.x, p.z];
  }

  private write(): void {
    const g = this.words.getContext('2d')!, k = this.words.width / PIC.w;
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, PIC.w, PIC.h);
    g.textBaseline = 'middle';
    /** As large as `size`, or as fits into `room`. */
    const line = (text: string, x: number, y: number, size: number, font: string, color: string, room: number, align: CanvasTextAlign = 'center') => {
      g.font = `${size}px ${font}`;
      const wide = g.measureText(text).width;
      if (wide > room) g.font = `${size * room / wide}px ${font}`;
      g.textAlign = align; g.fillStyle = color; g.fillText(text, x, y);
      return Math.min(wide, room);
    };
    let cell = 0;
    for (const p of this.posts) for (const a of p.arms) {
      const [name, x, z] = this.goal(a.to), left = (cell % 2) * 512, mid = Math.floor(cell / 2) * PIC.row + PIC.row / 2;
      const d = Math.hypot(x - p.x, z - p.z), far = a.note ?? `${Math.max(10, Math.round(d / 10) * 10)} 米`;
      g.font = `34px ${KAI}`;
      const small = Math.min(200, g.measureText(far).width);
      line(name, left + 18, mid, 54, KAI, CREAM, 476 - small - 18, 'left');
      line(far, left + 494, mid + 3, 34, KAI, CREAM, small, 'right');
      cell++;
    }
    // every letter by a hand that has not written many yet
    const wax = ['#c8372d', '#2b6f9e', '#d98a17', '#3f8446', '#8a4a94'];
    [...'地球另一边'].forEach((c, i) => {
      g.save(); g.translate(62 + i * 112, PIC.kid + 74 + [4, -9, 7, 2, -6][i]); g.rotate([-0.1, 0.07, -0.05, 0.12, -0.08][i]);
      line(c, 0, 0, [112, 104, 120, 108, 114][i], KAI, wax[i], 200); g.restore();
    });
    g.strokeStyle = '#c8372d'; g.lineWidth = 15; g.lineCap = g.lineJoin = 'round';
    g.beginPath(); g.moveTo(668, PIC.kid + 14); g.quadraticCurveTo(656, PIC.kid + 70, 667, PIC.kid + 132); g.moveTo(630, PIC.kid + 92); g.lineTo(667, PIC.kid + 136); g.lineTo(708, PIC.kid + 86); g.stroke();
    g.save(); g.translate(300, PIC.kid + 164); g.rotate(-0.015); line('12742 公里', 0, 0, 52, KAI, '#4a4038', 400); g.restore();
    line('月牙湾 · 海岛导览图', 512, PIC.head + 80, 100, BRUSH, GOLD, 960);
    line('望海峰登顶步道', 512, PIC.front + 92, 128, BRUSH, GOLD, 940);
    line('沿红色路标一直走 · 全程约 1 公里', 512, PIC.front + 200, 42, KAI, CREAM, 900);
    line('月牙湾', 512, PIC.back + 92, 128, BRUSH, GOLD, 940);
    line('沙滩 · 集市 · 码头', 512, PIC.back + 200, 42, KAI, CREAM, 900);
    line('我在月牙湾很想你', 444, PIC.blue + 122, 118, `"PingFang SC", "Microsoft YaHei", "Noto Sans SC", ${KAI}`, '#ffffff', 800);
    this.wordsMap.needsUpdate = true;
  }

  /** The chart and the lettering come from the M map. */
  attach(atlas: Atlas): void {
    this.atlas = atlas;
    const draw = () => { this.write(); this.draw(); };
    this.draw();
    // drawn again once the fonts are there
    void Promise.all([document.fonts.load('40px "AtlasKai"', '海岛'), document.fonts.load('40px "AtlasBrush"', '海岛')]).then(draw, () => {});
  }

  private draw(): void {
    this.atlas!.paintBoard(this.chart, BOARD);
    this.painted = this.atlas!.painted;
    this.chartMap.needsUpdate = true;
  }

  /** The chart of the M map is painted in the background: taken over as soon as it is there, which is still behind the splash. */
  update(): void { if (!this.painted && this.atlas?.painted) this.draw(); }

  offer(p: THREE.Vector3): Offer | null {
    const dx = p.x - BOARD.x, dz = p.z - BOARD.z, s = Math.sin(BOARD.yaw), c = Math.cos(BOARD.yaw), side = dx * c - dz * s, ahead = dx * s + dz * c;
    if (Math.abs(side) > 1.7 || ahead < 0.1 || ahead > 2.6 || Math.abs(p.y - this.world.terrainAt(BOARD.x, BOARD.z)) > 1.5) return null;
    return { text: '看地图', act: () => this.atlas?.open() };
  }
}
