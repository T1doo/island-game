import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Screen, Villa } from '../../villa/Villa';
import type { Villas } from '../../villa/Villas';
import { openLive, type LivePlayer } from './live';
import { FILMS, GROUPS, PLATFORM, type Station } from './stations';
import './tv.css';

interface TvDeps {
  villas: Villas;
  camera: THREE.PerspectiveCamera;
  notify: (text: string) => void;
  onOpen: () => void;
  onClose: () => void;
  /** Main volume 0..1, 0 when the sound is off. */
  volume: () => number;
  duck: (level: number) => void;
  mobile: () => boolean;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = cls; if (text) e.textContent = text;
  return e;
};
const LAST = 'island-tv-station';
/** How long a station that did not come through stays marked in the list. */
const MARK_MS = 10 * 60e3;

/**
 * The televisions' remote: a list of stations, and watching a live one.
 *
 * A film plays on the set as part of the world. A live station comes in its platform's own player, which a page may
 * show but not read, so it cannot be painted onto the set. Instead the camera moves up to the television and the
 * player is laid exactly over the picture, with nothing in front of it (the platforms ask for that). Leaving ends the
 * broadcast and leaves the station's name on the set. A station that cannot be reached falls back to a film.
 */
export class Tv {
  private list = el('div', 'tv-list');
  private rows: { station: Station; row: HTMLButtonElement; tag: HTMLElement }[] = [];
  private off = el('button', 'tv-off', '关掉电视');
  private stage = el('div', 'tv-stage');
  private glass = el('div', 'tv-glass');
  private title = el('div', 'tv-title');
  private from = el('div', 'tv-from');
  private status = el('div', 'tv-status');
  private set: { v: Villa; sc: Screen } | null = null;
  private listing = false;
  private live: Station | null = null;
  private player: LivePlayer | null = null;
  private pick = 0;
  /** 0 the camera is with the player, 1 it stands in front of the set */
  private near = 0;
  private fresh = false;
  private failed = new Map<string, number>();
  private sent = -1;
  private pos = new THREE.Vector3();
  private rot = new THREE.Quaternion();
  private at = new THREE.Vector3();
  private n = new THREE.Vector3();
  private side = new THREE.Vector3();
  private v1 = new THREE.Vector3();
  private m = new THREE.Matrix4();

  constructor(private d: TvDeps) {
    this.build();
    d.villas.onTv = (v, sc) => this.open(v, sc);
    // a phone put away: nobody is watching, so the traffic stops
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.live && d.mobile()) this.close(); });
  }

  /** True while the list or a live station has the screen: the rest of the game gets no keys. */
  get isOpen(): boolean { return this.listing || !!this.live; }
  /** True when a live picture fills the view and the world behind it hardly shows. */
  get covers(): boolean { return !!this.player && this.near === 1; }

  // ---------------------------------------------------------------- the list
  private build(): void {
    const head = el('div', 'tv-head'), x = el('button', 'tv-x', '×');
    head.append(el('div', 'tv-name', '电视节目单'), el('div', 'tv-sub', '直播会用流量，选了台才开始放'), x);
    x.setAttribute('aria-label', '合上节目单');
    x.addEventListener('click', () => this.close());
    const body = el('div', 'tv-body');
    for (const g of GROUPS) {
      const box = el('section', 'tv-group'), cap = el('div', 'tv-cap'), grid = el('div', 'tv-grid');
      cap.append(el('span', 'tv-cap-name', g.name), el('span', 'tv-cap-note', g.note));
      for (const station of g.stations) {
        const row = el('button', 'tv-row'), tag = el('span', 'tv-tag'), i = this.rows.length;
        row.append(el('span', 'tv-row-name', station.name), el('span', 'tv-row-blurb', station.blurb), tag);
        row.addEventListener('click', () => this.choose(station));
        row.addEventListener('pointermove', () => this.point(i, false));
        this.rows.push({ station, row, tag });
        grid.append(row);
      }
      box.append(cap, grid);
      body.append(box);
    }
    const foot = el('div', 'tv-foot');
    this.off.addEventListener('click', () => this.turnOff());
    foot.append(el('span', 'tv-keys', '方向键选台 · E 确定 · Esc 合上'), this.off);
    this.list.append(head, body, foot);

    const rail = el('div', 'tv-rail'), change = el('button', 'tv-btn', '换台'), leave = el('button', 'tv-btn main', '离开');
    change.addEventListener('click', () => { this.stopLive(); this.openList(); });
    leave.addEventListener('click', () => this.close());
    rail.append(this.title, this.from, this.status, change, leave);
    // the player swallows the keys once it has been clicked; back over the game's own buttons they are the game's again
    rail.addEventListener('pointerenter', () => window.focus());
    this.stage.append(this.glass, rail);
    for (const e of [this.list, this.stage]) for (const type of ['pointerdown', 'mousedown', 'touchstart', 'wheel']) e.addEventListener(type, (ev) => ev.stopPropagation(), { passive: true });
    document.body.append(this.stage, this.list);
  }

  private open(v: Villa, sc: Screen): void {
    if (this.isOpen) return;
    this.set = { v, sc };
    this.d.onOpen();
    this.openList();
  }

  private openList(): void {
    this.listing = this.fresh = true;
    const now = Date.now(), sc = this.set!.sc;
    let last = sc.station;
    try { last ||= localStorage.getItem(LAST) ?? ''; } catch { /* private window */ }
    for (const r of this.rows) {
      const lost = now - (this.failed.get(r.station.id) ?? 0) < MARK_MS;
      r.tag.textContent = sc.on && r.station.id === sc.station ? '在看' : lost ? '刚才收不到' : '';
      r.tag.classList.toggle('lost', !!lost);
    }
    this.off.style.display = sc.on ? '' : 'none';
    this.list.classList.add('show');
    this.point(Math.max(0, this.rows.findIndex((r) => r.station.id === last)), true);
  }

  private point(i: number, scroll: boolean): void {
    this.pick = i;
    this.rows.forEach((r, k) => r.row.classList.toggle('on', k === i));
    if (scroll) this.rows[i].row.scrollIntoView({ block: 'nearest' });
  }

  /** Arrow keys: to the nearest station that way, as the list lies on the screen. */
  private go(dx: number, dy: number): void {
    const from = this.rows[this.pick].row.getBoundingClientRect(), cx = from.x + from.width / 2, cy = from.y + from.height / 2;
    let best = -1, bd = Infinity;
    this.rows.forEach((r, i) => {
      const b = r.row.getBoundingClientRect(), x = b.x + b.width / 2 - cx, y = b.y + b.height / 2 - cy;
      const along = x * dx + y * dy, across = Math.abs(x * dy) + Math.abs(y * dx);
      if (along < 4 || (dx && across > 4)) return;
      const d = along + across * 3;
      if (d < bd) { bd = d; best = i; }
    });
    if (best >= 0) this.point(best, true);
  }

  private closeList(): void { this.listing = false; this.list.classList.remove('show'); }

  private choose(station: Station): void {
    const s = this.set;
    if (!s || !this.listing) return;
    this.d.villas.onSound('tv');
    try { localStorage.setItem(LAST, station.id); } catch { /* private window */ }
    if (station.kind === 'film') { s.v.showFilm(s.sc, station.id, station.ref); this.close(); return; }
    if (!navigator.onLine) { this.lost(station, '没有网络'); return; }
    this.closeList();
    s.v.showCard(s.sc, station.id, station.name, PLATFORM[station.kind]);
    this.live = station;
    this.title.textContent = station.name;
    this.from.textContent = `${PLATFORM[station.kind]} 直播`;
    this.status.textContent = '正在接通…';
    this.stage.classList.add('show');
    document.documentElement.classList.add('tv-live');
  }

  private turnOff(): void {
    if (this.set) this.set.v.turnOff(this.set.sc);
    this.d.villas.onSound('tv');
    this.close();
  }

  // ---------------------------------------------------------------- a live station
  private begin(station: Station): void {
    this.sent = this.d.volume();
    this.d.duck(0.12);
    this.player = openLive(station, this.glass, this.sent, (e) => {
      if (this.live !== station) return;
      if (e === 'failed') this.lost(station, '');
      else this.status.textContent = e === 'tap' ? '点一下画面开始播放' : e === 'playing' ? '直播中' : '正在接通…';
      this.status.classList.toggle('air', e === 'playing');
    });
  }

  private stopLive(): void {
    this.player?.destroy();
    this.player = null; this.live = null;
    this.glass.replaceChildren();
    this.status.classList.remove('air');
    this.stage.classList.remove('show');
    document.documentElement.classList.remove('tv-live');
    this.d.duck(1);
  }

  /** The station does not come through: say so, and put a film on instead. */
  private lost(station: Station, why: string): void {
    const s = this.set!, film = FILMS[0];
    this.failed.set(station.id, Date.now());
    s.v.showFilm(s.sc, film.id, film.ref);
    this.close();
    const reason = why || (navigator.onLine ? (station.kind === 'bilibili' ? '现在没开播，或者网络连不上' : `可能停播了，或者现在的网络打不开 ${PLATFORM[station.kind]}`) : '没有网络');
    this.d.notify(`收不到「${station.name}」：${reason}。先放海岛台「${film.name}」`);
  }

  close(): void {
    if (!this.isOpen) return;
    this.stopLive();
    this.closeList();
    this.d.onClose();
  }

  // ---------------------------------------------------------------- every frame
  /** Moves the camera and answers the keys; call it once the camera has its place for the frame. True while the camera is at the set. */
  update(dt: number, input: Input): boolean {
    if (this.isOpen && !this.fresh) {
      if (input.hit('Escape') || input.hit('KeyQ') || (this.live && input.hit('KeyE'))) this.close();
      else if (this.listing) {
        if (input.hit('ArrowUp') || input.hit('KeyW')) this.go(0, -1);
        if (input.hit('ArrowDown') || input.hit('KeyS')) this.go(0, 1);
        if (input.hit('ArrowLeft') || input.hit('KeyA')) this.go(-1, 0);
        if (input.hit('ArrowRight') || input.hit('KeyD')) this.go(1, 0);
        if (input.hit('KeyE') || input.hit('Enter')) this.choose(this.rows[this.pick].station);
      }
    }
    this.fresh = false;
    const level = this.d.volume();
    if (this.player && level !== this.sent) { this.sent = level; this.player.setVolume(level); }
    for (const v of this.d.villas.villas) v.volume = this.live ? 0 : Math.min(1, level / 0.8);          // films on other sets
    // changing stations keeps the camera where it is
    const want = this.live || (this.listing && this.near > 0) ? 1 : 0;
    this.near = THREE.MathUtils.clamp(this.near + Math.sign(want - this.near) * dt / 0.6, 0, 1);
    if (this.near === 0 || !this.set) return false;
    this.view();
    if (this.live && this.near === 1) {
      this.fit();
      if (!this.player) this.begin(this.live);
    }
    return this.near > 0.3;
  }

  private view(): void {
    const { v, sc } = this.set!, cam = this.d.camera, W = window.innerWidth, H = window.innerHeight;
    this.at.copy(sc.at); v.group.localToWorld(this.at);
    this.n.copy(sc.n).transformDirection(v.group.matrixWorld);
    // as large as fits with room for the buttons at the side, and never so near that the lens passes the glass
    const margin = Math.min(150, W * 0.15), tall = Math.min(H * 0.88, (W - 2 * margin) * sc.h / sc.w);
    const dist = sc.h * H / (2 * tall * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
    this.pos.copy(this.at).addScaledVector(this.n, dist);
    this.m.lookAt(this.pos, this.at, THREE.Object3D.DEFAULT_UP);
    this.rot.setFromRotationMatrix(this.m);
    const k = this.near * this.near * (3 - 2 * this.near);
    cam.position.lerp(this.pos, k);
    cam.quaternion.slerp(this.rot, k);
    cam.updateMatrixWorld();
  }

  /** Lays the player over the picture. */
  private fit(): void {
    const { v, sc } = this.set!, cam = this.d.camera, W = window.innerWidth, H = window.innerHeight;
    this.side.set(this.n.z, 0, -this.n.x);
    const corner = (x: number, y: number): THREE.Vector3 => this.v1.copy(this.at).addScaledVector(this.side, x * sc.w / 2).addScaledVector(v.group.up, y * sc.h / 2).project(cam);
    const a = corner(-1, 1), x0 = (a.x + 1) / 2 * W, y0 = (1 - a.y) / 2 * H;
    const b = corner(1, -1), x1 = (b.x + 1) / 2 * W, y1 = (1 - b.y) / 2 * H;
    const s = this.glass.style;
    s.left = `${Math.round(Math.min(x0, x1))}px`; s.top = `${Math.round(y0)}px`;
    s.width = `${Math.round(Math.abs(x1 - x0))}px`; s.height = `${Math.round(y1 - y0)}px`;
  }
}
