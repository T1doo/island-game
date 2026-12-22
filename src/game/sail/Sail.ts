import './sail.css';
import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { LampSpot } from '../../world/LampGlow';
import type { Ocean } from '../../world/Ocean';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import type { SailCtx } from './ctx';
import { Dinghies } from './Dinghies';
import { buildModel, SailMaterials } from './materials';
import { Race } from './Race';
import { Ship } from './Ship';
import { Puffs } from '../vehicles/fx';

/** The jetty: a ramp up from the sand, then level bays out to deep water, and a broad head where the ship lies. */
export const JETTY = { x: 37.5, foot: 224.5, level: 230.4, y: 1.5, bays: 13, bay: 6, headLen: 5.4, headHalf: 6 };

const LAMPS = [1, 4, 7, 10].map((i) => ({ side: i % 2 ? 1 : -1, z: JETTY.level + i * JETTY.bay }));
/** The lamps on the jetty, for the glow every lamp on the island has at night (see LampGlow). */
export const jettyLamps = (): LampSpot[] => LAMPS.map((l) => ({ x: JETTY.x + l.side * 0.66, y: JETTY.y + 2.1, z: l.z, r: 2.3, floor: JETTY.y }));
const M = new THREE.Matrix4();

/** Everything under sail: the three-master and her jetty, the small boats, the buoys and the race. */
export class Sail {
  readonly group = new THREE.Group();
  readonly ship: Ship;
  readonly boats: Dinghies;
  readonly race: Race;
  readonly mats = new SailMaterials();
  private puffs = new Puffs();
  private el: HTMLElement; private needle: SVGElement; private speedEl: HTMLElement; private barEl: HTMLElement; private barBox: HTMLElement; private stateEl: HTMLElement; private raceEl: HTMLElement;
  private shown = '';
  private ctx: SailCtx;

  constructor(o: Omit<SailCtx, 'mats' | 'group' | 'puffs'>) {
    this.group.name = 'sail';
    this.ctx = { ...o, mats: this.mats, group: this.group, puffs: this.puffs };
    this.jetty();
    this.ship = new Ship(this.ctx);
    this.boats = new Dinghies(this.ctx, this.ship);
    this.race = new Race(this.ctx, this.boats);
    this.puffs.points.renderOrder = 12;     // smoke and spray over the sea, not under it
    this.group.add(this.puffs.points);

    const el = this.el = document.createElement('div');
    el.className = 'sail-hud';
    el.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18.4" fill="rgba(255,255,255,.08)" stroke="rgba(215,248,255,.55)" stroke-width="1.4"/>
      <path d="M20 9.5c4 4 5 9 4.6 14.500l-1.600 5.500h-6l-1.600-5.500C15 18.500 16 13.500 20 9.500z" fill="rgba(215,248,255,.28)" stroke="rgba(234,250,255,.8)" stroke-width="1"/>
      <g class="needle"><path d="M20 38.500v-9M20 27.500l-3.600 5.200h7.200z" fill="#ffd27a" stroke="#ffd27a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></g></svg>
      <span class="sail-speed"></span><span class="sail-bar"><i></i></span><span class="sail-state"></span><span class="sail-race"></span>`;
    document.getElementById('hud')?.append(el);
    const q = <T extends Element>(s: string) => el.querySelector<T>(s)!;
    this.needle = q('.needle'); this.speedEl = q('.sail-speed'); this.barBox = q('.sail-bar'); this.barEl = q('.sail-bar i'); this.stateEl = q('.sail-state'); this.raceEl = q('.sail-race');
  }

  private jetty(): void {
    const { props, world: w } = this.ctx, J = JETTY;
    const m = new THREE.Matrix4(), spots: THREE.Matrix4[] = [];
    const rise = Math.atan2(J.y - 0.5, J.level - J.foot);
    spots.push(new THREE.Matrix4().compose(new THREE.Vector3(J.x, 0.5, J.foot), new THREE.Quaternion().setFromEuler(new THREE.Euler(-rise, 0, 0)), new THREE.Vector3(1, 1, Math.hypot(J.y - 0.5, J.level - J.foot) / J.bay)));
    for (let i = 0; i < J.bays; i++) spots.push(m.clone().makeTranslation(J.x, J.y, J.level + i * J.bay));
    const many = (name: string, at: THREE.Matrix4[], cast = true) => {
      for (const p of props.get(name) ?? []) {
        const im = new THREE.InstancedMesh(p.lods[0], this.mats.get(p.kind), at.length);
        at.forEach((q, i) => im.setMatrixAt(i, q));
        im.castShadow = cast && p.kind !== 'glow'; im.receiveShadow = p.kind !== 'glow'; im.computeBoundingSphere();
        this.group.add(im);
      }
    };
    many('jetty_bay', spots);
    const end = J.level + J.bays * J.bay;
    many('jetty_lamp', LAMPS.map((l) => new THREE.Matrix4().makeRotationY(l.side > 0 ? Math.PI : 0).setPosition(J.x + l.side * 1.12, J.y, l.z)));
    const head = buildModel(props, this.mats, 'jetty_head');
    head.position.set(J.x, J.y, end);
    this.group.add(head);
    const sign = this.sign(); sign.position.set(J.x + 2.7, J.y + 1.5, end + 0.35 - 0.045); sign.rotation.y = Math.PI; this.group.add(sign);
    w.addDeck(J.x, J.foot, 0.5, J.x, J.level, J.y, 1.3);
    w.addDeck(J.x, J.level, J.y, J.x, end, J.y, 1.3);
    w.platforms.push({ minX: J.x - J.headHalf, maxX: J.x + J.headHalf, minZ: end, maxZ: end + J.headLen, y: J.y });
    for (const [x, z, r] of [[-5, 1, 0.34], [-4.3, 0.75, 0.32], [4.75, 1.05, 0.5], [3.85, 0.8, 0.36], [2.7, 0.35, 0.3], [2.05, 0.35, 0.1], [3.35, 0.35, 0.1], [4.6, 4.75, 0.18], [-4.6, 4.75, 0.18]]) w.addCollider(J.x + x, end + z, r);
  }

  private sign(): THREE.Mesh {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#f2e7cf'; g.fillRect(0, 0, 512, 256); g.strokeStyle = '#17375a'; g.lineWidth = 8; g.strokeRect(12, 12, 488, 232);
    g.fillStyle = '#17375a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const font = '"STKaiti","KaiTi","Kaiti SC","Noto Serif CJK SC","Songti SC",serif';
    g.font = `600 84px ${font}`; g.fillText('远航号码头', 256, 96);
    g.fillStyle = '#a4552f'; g.font = `500 40px ${font}`; g.fillText('敲船钟启航 · 绕岛一圈', 256, 184);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.65), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }));
  }

  /** What the player is busy with: 'helm' (the ship's wheel), 'gun', 'sail' (a small boat) or ''. */
  get ride(): '' | 'helm' | 'gun' | 'sail' { return this.ship.helming ? 'helm' : this.ship.guns.manned ? 'gun' : this.boats.on ? 'sail' : ''; }

  offer(player: Player): Offer | null { return this.ship.offer(player) ?? this.boats.offer(player); }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    this.ship.overlay(offer, hint);
    if (!this.ship.helming && !this.ship.guns.manned) this.boats.overlay(offer, hint);
  }

  /** Moves the vessels and takes along whoever is on them. Call before Player.update. */
  before(dt: number, time: number, input: Input | null): void {
    this.ship.before(dt, time, input);
    this.boats.before(dt, time, input);
  }

  /** Call after Player.update, before the camera. */
  after(dt: number, time: number, input: Input | null, cam: THREE.PerspectiveCamera, viewHeight: number): void {
    this.ship.after(dt, time, input, cam.position);
    this.boats.after(dt, time);
    this.race.update(dt, time);
    this.puffs.setScale(viewHeight, cam.fov); this.puffs.update(dt);
    this.hud();
  }

  private hud(): void {
    const s = this.ship, b = this.boats.on, sailing = s.helming || !!b || (s.playerAboard && s.mode !== 'moored');
    if (this.shown !== String(sailing)) { this.shown = String(sailing); this.el.classList.toggle('show', sailing); }
    if (!sailing) return;
    const speed = b ? b.speed : s.speed, rel = b ? this.boats.windRel : s.windRel;
    // the needle stands where the wind comes from and points at the boat (bow up; + is to port, which is left)
    this.needle.setAttribute('transform', `rotate(${(-rel * 180 / Math.PI).toFixed(0)} 20 20)`);
    const set = (el: HTMLElement, t: string) => { if (el.textContent !== t) el.textContent = t; };
    set(this.speedEl, `${Math.max(0, speed * 1.944).toFixed(1)} 节`);
    this.barBox.style.display = b ? 'none' : '';
    if (!b) this.barEl.style.transform = `scaleX(${s.sail.toFixed(2)})`;
    set(this.stateEl, b ? '' : s.status);
    set(this.raceEl, b ? this.race.label : '');
  }

  /** Free length of the camera boom among the ship's decks. */
  clip(o: THREE.Vector3, d: THREE.Vector3, max: number): number { return this.ship.clip(o, d, max); }

  /** Tell the sea where it must not be drawn: in the ship, and in the two small boats nearest the camera. */
  keepDry(sea: Ocean, cam: THREE.Vector3): void {
    sea.dry(0, this.ship.inverse);
    sea.shipSpeed.value = THREE.MathUtils.clamp((this.ship.speed - 0.4) / 8, 0, 1);
    let a: THREE.Group | null = null, b: THREE.Group | null = null, da = 90, db = 90;
    for (const q of this.boats.boats) {
      const d = Math.hypot(q.x - cam.x, q.z - cam.z);
      if (d < da) { b = a; db = da; a = q.mesh; da = d; } else if (d < db) { b = q.mesh; db = d; }
    }
    for (const [i, m] of [[1, a], [2, b]] as const) if (m) { m.updateMatrix(); sea.dry(i, M.copy(m.matrix).invert()); } else sea.dry(i, null);
  }

  /** For small craft of other kinds: push a point out of the ship's side. */
  offShip(p: THREE.Vector3, r: number): boolean { return this.boats.offShip(p, r); }
}
