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
  /** Where the picture on the canvas may be see-through (Post.hole). */
  hole: THREE.Vector4;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = cls; if (text) e.textContent = text;
  return e;
};
const LAST = 'island-tv-station';
const TAP = '点一下画面开始播放';
/** How long a station that did not come through stays marked in the list. */
const MARK_MS = 10 * 60e3;
/** Metres from the set at which its sound is gone, and seconds out there after which the broadcast is ended. */
const EARSHOT = 16, AWAY_S = 6;

/**
 * The televisions' remote: a list of stations, and watching a live one.
 *
 * A film plays on the set as part of the world. A live station comes in its platform's own player, which a page may
 * show but not read, so it cannot be painted onto the set. There are two ways to see it:
 * - up close: the camera moves up to the television and the player is laid exactly over the picture;
 * - from the room (bilibili only): the player lies behind the canvas, bent to where the set is, and the glass of the set
 *   is a hole in the canvas. Whoever walks past the set, or a chair in front of it, covers the picture as it should.
 *   YouTube does not allow anything in front of its player, so there leaving ends the broadcast.
 * The player's element never moves in the page: that would load it again. It only goes above or below the canvas.
 * A broadcast ends when the player walks off, and a station that cannot be reached falls back to a film.
 */
export class Tv {
  private list = el('div', 'tv-list');
  private rows: { station: Station; row: HTMLButtonElement; tag: HTMLElement }[] = [];
  private off = el('button', 'tv-off', '关掉电视');
  private stage = el('div', 'tv-stage');
  private glass = el('div', 'tv-glass');
  private title = el('div', 'tv-title');
  private leave = el('button', 'tv-btn main', '离开');
  private from = el('div', 'tv-from');
  private status = el('div', 'tv-status');
  private set: { v: Villa; sc: Screen } | null = null;
  private listing = false;
  /** the station that is on, and the set it is on */
  private live: Station | null = null;
  private on: { v: Villa; sc: Screen } | null = null;
  /** the player sits close to it; otherwise it plays on in the room */
  private sitting = false;
  private playing = false;
  private away = 0;
  private listen = 0;
  private heard = 1;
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
  private v4 = new THREE.Vector4();

  constructor(private d: TvDeps) {
    this.build();
    d.villas.onTv = (v, sc) => this.open(v, sc);
    d.villas.tvLive = (sc) => this.playing && this.on?.sc === sc;
    // a phone put away: nobody is watching, so the traffic stops
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.live && d.mobile()) this.halt(); });
  }

  /** True while the list or a live station has the screen: the rest of the game gets no keys. */
  get isOpen(): boolean { return this.listing || this.sitting; }
  /** True when a live picture fills the view and the world behind it hardly shows. */
  get covers(): boolean { return !!this.player && this.sitting && this.near === 1; }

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

    const rail = el('div', 'tv-rail'), change = el('button', 'tv-btn', '换台'), leave = this.leave;
    change.addEventListener('click', () => { this.stopLive(); this.openList(); });
    leave.addEventListener('click', () => this.close());
    rail.append(this.title, this.from, this.status, change, leave);
    // the player swallows the keys once it has been clicked; back over the game's own buttons they are the game's again
    rail.addEventListener('pointerenter', () => window.focus());
    this.stage.append(rail);
    for (const e of [this.list, this.stage, this.glass]) for (const type of ['pointerdown', 'mousedown', 'touchstart', 'wheel']) e.addEventListener(type, (ev) => ev.stopPropagation(), { passive: true });
    document.body.prepend(this.glass);          // before the canvas: without a z-index it lies under it
    document.body.append(this.stage, this.list);
  }

  private open(v: Villa, sc: Screen): void {
    if (this.isOpen) return;
    this.set = { v, sc };
    this.d.onOpen();
    if (this.live && this.on?.sc === sc) { this.fresh = true; this.sitClose(); } else this.openList();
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
    this.stopLive();          // one broadcast at a time
    if (station.kind === 'film') { s.v.showFilm(s.sc, station.id, station.ref); this.close(); return; }
    if (!navigator.onLine) { this.lost(station, '没有网络'); return; }
    this.closeList();
    s.v.showCard(s.sc, station.id, station.name, PLATFORM[station.kind]);
    this.live = station; this.on = s;
    this.title.textContent = station.name;
    this.from.textContent = `${PLATFORM[station.kind]} 直播`;
    this.status.textContent = '正在接通…';
    this.leave.textContent = this.stays ? '边走边看' : '离开';
    this.sitClose();
  }

  /** Can this station play on while the player walks about? */
  private get stays(): boolean { return this.live?.kind === 'bilibili'; }

  private sitClose(): void {
    this.sitting = true;
    this.stage.classList.add('show');
    document.documentElement.classList.add('tv-live');
  }

  private turnOff(): void {
    if (this.set) { if (this.on?.sc === this.set.sc) this.stopLive(); this.set.v.turnOff(this.set.sc); }
    this.d.villas.onSound('tv');
    this.close();
  }

  // ---------------------------------------------------------------- a live station
  private begin(station: Station): void {
    this.sent = this.d.volume();
    this.heard = 1; this.away = 0;
    this.player = openLive(station, this.glass, this.sent, (e) => {
      if (this.live !== station) return;
      if (e === 'failed') this.lost(station, '');
      else this.status.textContent = e === 'tap' ? TAP : e === 'playing' ? '直播中' : '正在接通…';
      this.status.classList.toggle('air', e === 'playing');
      if (e === 'failed') return;
      this.playing = e === 'playing';
      if (this.on) this.on.v.showThrough(this.on.sc, this.playing && this.stays);
      if (e === 'tap' && !this.sitting) this.stopLive();          // nobody can tap it from across the room
    });
  }

  private stopLive(): void {
    const on = this.on;
    if (on && this.live && on.sc.on && on.sc.station === this.live.id) on.v.showThrough(on.sc, false);
    this.player?.destroy();
    this.player = null; this.live = null; this.on = null; this.playing = this.sitting = false;
    this.glass.replaceChildren(); this.glass.className = 'tv-glass';
    this.d.hole.set(2, 2, -1, -1);
    this.status.classList.remove('air');
    this.stage.classList.remove('show');
    document.documentElement.classList.remove('tv-live');
    this.d.duck(1);
  }

  /** The station does not come through: say so, and put a film on instead. */
  private lost(station: Station, why: string): void {
    const s = this.on ?? this.set!, film = FILMS[0];
    this.failed.set(station.id, Date.now());
    const close = this.sitting || !this.live;
    this.stopLive();
    s.v.showFilm(s.sc, film.id, film.ref);
    if (close) this.shut();
    const reason = why || (navigator.onLine ? (station.kind === 'bilibili' ? '现在没开播，或者网络连不上' : `可能停播了，或者现在的网络打不开 ${PLATFORM[station.kind]}`) : '没有网络');
    this.d.notify(`收不到「${station.name}」：${reason}。先放海岛台「${film.name}」`);
  }

  /** Back to the room. A station that may be seen from there plays on. */
  close(): void {
    if (!this.isOpen) return;
    if (this.sitting && (!this.stays || !this.player || this.status.textContent === TAP)) this.stopLive();
    this.shut();
  }

  /** Ends the broadcast, wherever the player is. */
  private halt(): void {
    const open = this.sitting;
    this.stopLive();
    if (open) this.shut();
  }

  private shut(): void {
    this.sitting = false;
    this.stage.classList.remove('show');
    document.documentElement.classList.remove('tv-live');
    if (!this.playing) this.d.duck(1);
    if (document.activeElement instanceof HTMLIFrameElement) { document.activeElement.blur(); window.focus(); }          // the keys are the game's again
    this.closeList();
    this.d.onClose();
  }

  // ---------------------------------------------------------------- every frame
  /** Moves the camera and answers the keys; call it once the camera has its place for the frame. True while the camera is at the set. */
  update(dt: number, input: Input): boolean {
    if (this.isOpen && !this.fresh) {
      if (input.hit('Escape') || input.hit('KeyQ') || (this.sitting && input.hit('KeyE'))) this.close();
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
    if (this.sitting) { this.heard = 1; this.d.duck(this.player ? 0.12 : 1); }
    const loud = Math.round(level * this.heard * 50) / 50;
    if (this.player && loud !== this.sent) { this.sent = loud; this.player.setVolume(loud); }
    for (const v of this.d.villas.villas) v.volume = this.live ? 0 : Math.min(1, level / 0.8);          // films on other sets
    // changing stations keeps the camera where it is
    const want = this.sitting || (this.listing && this.near > 0) ? 1 : 0;
    this.near = THREE.MathUtils.clamp(this.near + Math.sign(want - this.near) * dt / 0.6, 0, 1);
    if (this.near === 0 || !this.set) return false;
    this.view();
    if (this.live && this.sitting && this.near === 1) {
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

  /** Seen from the room: the player goes behind the glass of its set. Call it when the camera is final for the frame. */
  place(dt: number, player: THREE.Vector3): void {
    const { on, live } = this;
    if (!on || !live) return;
    if (!on.sc.on || on.sc.station !== live.id) { this.halt(); return; }          // the set was switched off from elsewhere
    if (!this.player || (this.sitting && this.near === 1)) { this.d.hole.set(2, 2, -1, -1); return; }
    const { v, sc } = on, cam = this.d.camera, W = window.innerWidth, H = window.innerHeight, w = this.glass.offsetWidth, h = this.glass.offsetHeight;
    // from a point of the player's page (pixels) to the picture on the set, and on to the screen
    this.at.copy(sc.at); v.group.localToWorld(this.at);
    this.n.copy(sc.n).transformDirection(v.group.matrixWorld);
    this.side.set(this.n.z, 0, -this.n.x).multiplyScalar(sc.w / w);
    const up = this.v1.copy(v.group.up).multiplyScalar(-sc.h / h), e = this.m.identity().elements;
    this.at.addScaledVector(this.side, -w / 2).addScaledVector(up, -h / 2);
    this.side.toArray(e, 0); up.toArray(e, 4); this.at.toArray(e, 12);
    cam.updateMatrixWorld();
    this.m.premultiply(cam.matrixWorldInverse).premultiply(cam.projectionMatrix);
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0, behind = 0;
    for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) {
      const c = this.v4.set(x, y, 0, 1).applyMatrix4(this.m);
      if (c.w < 0.05) { behind++; continue; }
      const u = c.x / c.w / 2 + 0.5, t = c.y / c.w / 2 + 0.5;
      x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, t); y1 = Math.max(y1, t);
    }
    if (behind && behind < 4) { x0 = y0 = 0; x1 = y1 = 1; }          // the set reaches past the camera
    const s = this.glass.style, seen = behind < 4 && x1 > 0 && y1 > 0 && x0 < 1 && y0 < 1;
    this.glass.className = 'tv-glass room';
    s.left = s.top = '0px';
    if (seen) {
      // clip space to pixels; depth does not matter on the page
      const col = (i: number): string => `${(e[i] + e[i + 3]) / 2 * W},${(e[i + 3] - e[i + 1]) / 2 * H},0,${e[i + 3]}`;
      s.transform = `matrix3d(${col(0)},${col(4)},0,0,1,0,${col(12)})`;
      this.d.hole.set(x0 - 0.002, y0 - 0.002, x1 + 0.002, y1 + 0.002);
    } else {          // out of view: parked behind the solid canvas, where browsers still count it as visible and keep it going
      s.transform = 'none';
      this.d.hole.set(2, 2, -1, -1);
    }
    this.hearing(dt, player, on);
  }

  /** Sound in the room: softer with distance and behind a wall. Out of earshot the broadcast ends, and its traffic. */
  private hearing(dt: number, player: THREE.Vector3, { v, sc }: { v: Villa; sc: Screen }): void {
    if (this.sitting) return;
    const ear = v.local(this.pos.copy(player), this.pos), dist = ear.distanceTo(sc.at);
    this.away = dist > EARSHOT ? this.away + dt : 0;
    if (this.away > AWAY_S) { this.halt(); return; }
    this.listen -= dt;
    if (this.listen > 0) return;
    this.listen = 0.25;
    ear.y += 1.5;
    const open = v.sees(ear, sc.at), near = THREE.MathUtils.clamp(1.12 - dist / EARSHOT, 0, 1);
    this.heard = near * near * (open ? 1 : 0.35);
    this.d.duck(open && dist < 8 ? 0.5 : 1);
  }

  /** Up close: lays the player over the picture. */
  private fit(): void {
    const { v, sc } = this.set!, cam = this.d.camera, W = window.innerWidth, H = window.innerHeight;
    this.side.set(this.n.z, 0, -this.n.x);
    const corner = (x: number, y: number): THREE.Vector3 => this.v1.copy(this.at).addScaledVector(this.side, x * sc.w / 2).addScaledVector(v.group.up, y * sc.h / 2).project(cam);
    const a = corner(-1, 1), x0 = (a.x + 1) / 2 * W, y0 = (1 - a.y) / 2 * H;
    const b = corner(1, -1), x1 = (b.x + 1) / 2 * W, y1 = (1 - b.y) / 2 * H;
    const s = this.glass.style;
    this.glass.className = 'tv-glass close'; s.transform = 'none';
    s.left = `${Math.round(Math.min(x0, x1))}px`; s.top = `${Math.round(y0)}px`;
    s.width = `${Math.round(Math.abs(x1 - x0))}px`; s.height = `${Math.round(y1 - y0)}px`;
  }
}
