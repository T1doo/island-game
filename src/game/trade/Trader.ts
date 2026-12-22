import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { AudioSystem } from '../../audio';
import { takeLampLight } from '../../render/lamps';
import { registerParts, type PropPart } from '../../core/Assets';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { joinShadows } from '../../render/joinShadows';
import { goodName, TradeUi } from '../../ui/TradeUi';
import type { LampSpot } from '../../world/LampGlow';
import type { Block, World } from '../../world/World';
import type { TradeKind } from '../build/catalog';
import type { Offer } from '../Interact';
import type { Inventory } from '../items/Inventory';
import type { Npc } from '../npc/Npc';
import type { Store } from '../play/kit';
import { buildModel } from '../sail/materials';
import { GOODS, type Good } from './goods';
import { Junk, type JunkCtx } from './Junk';

export interface TraderHost extends JunkCtx {
  audio: AudioSystem; inventory: Inventory; store: Store;
  group: THREE.Object3D;
  notify: (text: string) => void;
  hour: () => number;
  /** no weather to put to sea in */
  rough: () => boolean;
  /** does time go by at all (a test or a setting may have stopped the clock) */
  flowing: () => boolean;
  merchant: () => Npc | undefined;
  /** gets a loaded model ready to be shown without a stall */
  warm: (o: THREE.Object3D) => Promise<void>;
  /** the paper lantern at the stall, lit while he is here */
  lantern: (on: boolean) => void;
  release: () => void; capture: () => void;
  persist: boolean;
}

/** The stall on the sand, the man behind it, and the bell that calls the boat. Yaw 180 degrees: all of it faces the beach. */
export const STALL = { x: 20, z: 221.4, yaw: Math.PI };
export const SELLER = new THREE.Vector3(STALL.x, 0, STALL.z + 0.86);
/** The paper lanterns: one hangs from the hat pole beside the table while the stall is there, the other always from the roof over the bell. */
export const STALL_LAMP = 'stall';
const BELL = { x: 24.6, z: 220.8, yaw: Math.PI };
export const stallLamps = (world: World): LampSpot[] => [{ id: STALL_LAMP, x: STALL.x - 1.38, y: world.terrainAt(STALL.x - 1.38, STALL.z + 0.3) + 1.12, z: STALL.z + 0.3, r: 5.5, color: [1.25, 0.72, 0.34], halo: 0.7 },
  { x: BELL.x - 0.63, y: world.terrainAt(BELL.x, BELL.z) + 1.98, z: BELL.z - 0.12, r: 4, color: [0.7, 0.4, 0.19], halo: 0.5 }];
/** Seconds: first visit of a day's play, how long she stays at least, and until she comes again (about two days on the island). */
const FIRST = 240, STAY = 200, AGAIN = 2400;
const KEY = 'island.trade.v1';

interface Save { v: 1; owned: string[]; wait: number; here: boolean }

/** 货郎船: every few days a red-sailed boat lands in Crescent Bay, and its owner trades the old coins of the wreck for things to wear and to put into one's house. */
export class Trader {
  private data: Save = { v: 1, owned: [], wait: FIRST, here: false };
  boat: Junk | null = null;
  readonly ui: TradeUi;
  private stall: THREE.Group | null = null; private bell: THREE.Group | null = null;
  private setUp = 0;
  private stayed = 0;
  private swing = 0; private swingV = 0; private chimes = 0; private chimeIn = 0;
  private blocks: Block[] = [];
  private savedAt = 0;
  private later: { at: number; fn: () => void }[] = [];
  private clock = 0;

  constructor(private host: TraderHost) {
    if (host.persist) try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Save> | null;
      if (raw?.v === 1) this.data = { v: 1, owned: Array.isArray(raw.owned) ? raw.owned.filter((id) => GOODS.some((g) => g.id === id)) : [], wait: typeof raw.wait === 'number' ? Math.min(raw.wait, FIRST) : FIRST, here: !!raw.here };
    } catch { /* private mode: starts afresh */ }
    this.ui = new TradeUi({
      coins: () => host.inventory.count('coin'), has: (g) => this.data.owned.includes(g.id), trade: (g) => this.trade(g),
      closed: () => { host.player.frozen = false; host.capture(); }, click: () => host.audio.play('click', { volume: 0.3, rate: 1.2 }),
    });
    SELLER.y = host.world.terrainAt(SELLER.x, SELLER.z);
  }

  /** The models come beside the houses while the loading screen is up (main.ts); play can begin without them. */
  async load(base: string): Promise<void> {
    const { host } = this, props = new Map<string, PropPart[]>();
    registerParts(props, await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${base}models/junk.glb`), false);
    const w = host.world, boat = new Junk(host, props), stall = buildModel(props, host.mats, 'junk_stall'), post = buildModel(props, host.mats, 'junk_bell'), bell = buildModel(props, host.mats, 'junk_bell_body');
    stall.position.set(STALL.x, w.terrainAt(STALL.x, STALL.z), STALL.z); stall.rotation.y = STALL.yaw; stall.visible = false;
    post.position.set(BELL.x, w.terrainAt(BELL.x, BELL.z), BELL.z); post.rotation.y = BELL.yaw;
    bell.position.set(0, 2.07, 0);
    post.add(bell, this.board());
    for (const o of [boat.root, stall, post]) {
      joinShadows(o);
      o.traverse((m) => { const a = (m as THREE.Mesh).material; if (a) for (const x of Array.isArray(a) ? a : [a]) takeLampLight(x); });
    }
    // everything is drawn once where nobody sees it: the boat first shows herself far out at sea
    await host.warm(stall); await host.warm(post); await host.warm(boat.root); await host.warm(boat.wakeMesh);
    host.group.add(boat.root, boat.wakeMesh, stall, post);
    const y = post.position.y, gy = stall.position.y;
    for (const k of [-0.42, 0.42]) w.addBlock({ minX: BELL.x + k - 0.06, maxX: BELL.x + k + 0.06, minZ: BELL.z - 0.06, maxZ: BELL.z + 0.06, y0: y - 0.5, y1: y + 2.5 });
    w.addBlock({ minX: BELL.x - 0.4, maxX: BELL.x + 0.4, minZ: BELL.z - 0.05, maxZ: BELL.z + 0.05, y0: y + 0.55, y1: y + 1.1 });
    this.blocks = [
      w.addBlock({ minX: STALL.x - 0.82, maxX: STALL.x + 0.82, minZ: STALL.z - 0.24, maxZ: STALL.z + 0.42, y0: gy - 0.2, y1: gy + 0.75, off: true }),
      w.addBlock({ minX: STALL.x - 1.45, maxX: STALL.x - 0.9, minZ: STALL.z - 0.35, maxZ: STALL.z + 0.55, y0: gy - 0.2, y1: gy + 1.5, off: true }),
      w.addBlock({ minX: STALL.x + 0.9, maxX: STALL.x + 1.45, minZ: STALL.z - 0.1, maxZ: STALL.z + 0.55, y0: gy - 0.2, y1: gy + 1.2, off: true }),
    ];
    this.stall = stall; this.bell = bell; this.boat = boat;
    if (this.data.here) { boat.lie(); this.setUp = 1; this.open(); }
  }

  /** What the board under the bell says. */
  private board(): THREE.Object3D {
    const c = document.createElement('canvas'); c.width = 380; c.height = 200;
    const g = c.getContext('2d')!, serif = '"STKaiti","KaiTi","Kaiti SC","Noto Serif CJK SC","Songti SC",serif';
    g.fillStyle = '#b98d58'; g.fillRect(0, 0, 380, 200);
    for (let i = 0; i < 46; i++) { g.strokeStyle = `rgba(${i % 2 ? '92,58,28' : '226,190,140'},${0.08 + (i * 7 % 5) * 0.03})`; g.lineWidth = 1 + i % 3; g.beginPath(); const y = i * 4.5; g.moveTo(0, y); g.bezierCurveTo(120, y + Math.sin(i) * 7, 250, y - Math.cos(i * 1.7) * 8, 380, y + 2); g.stroke(); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#8f2a20'; g.font = `700 70px ${serif}`; g.fillText('敲钟船来', 190, 74);
    g.fillStyle = '#3d2716'; g.font = `600 33px ${serif}`; g.fillText('只收老钱币 · 罗伯', 190, 146);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const both = new THREE.BufferGeometry(), a = new THREE.PlaneGeometry(0.74, 0.385).translate(0, 0.86, 0.0245), b = new THREE.PlaneGeometry(0.74, 0.385).translate(0, 0.86, 0.0245).rotateY(Math.PI);
    for (const k of ['position', 'normal', 'uv']) both.setAttribute(k, new THREE.Float32BufferAttribute([...a.attributes[k].array, ...b.attributes[k].array], a.attributes[k].itemSize));
    both.setIndex([...a.index!.array, ...[...b.index!.array].map((i) => i + 4)]);
    const m = new THREE.Mesh(both, new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }));
    m.receiveShadow = true;
    return m;
  }

  // ------------------------------------------------------------------ trading
  has(k: TradeKind): boolean { return this.data.owned.includes(k); }
  /** The things to wear that somebody owned before the list was cleared are the bag's business; the furniture is kept here. */
  reset(): void { this.data.owned = []; this.save(); }
  get isHere(): boolean { return this.boat?.mode === 'here' && this.setUp >= 1; }

  openShop(): void {
    if (!this.isHere) return;
    this.host.player.frozen = true; this.host.player.vel.set(0, 0, 0);
    this.host.release();
    this.ui.open();
    this.host.audio.play('page', { volume: 0.4 });
  }

  private trade(g: Good): boolean {
    const { inventory: inv, audio, notify } = this.host;
    if (!inv.spend('coin', g.price)) return false;
    this.data.owned.push(g.id); this.save();
    if (g.wear) { inv.add(g.wear); inv.wear(g.wear, true); }
    audio.play('clack', { volume: 0.6, rate: 1.35 }); audio.play('chime', { volume: 0.45 });
    this.host.store.add('trade.goods');
    notify(g.wear ? `换到了${goodName(g)}，已经戴上了` : `换到了${goodName(g)}，按 K 盖房子就能摆`);
    return true;
  }

  private save(): void {
    if (!this.host.persist) return;
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* private mode: for this visit only */ }
  }

  // ------------------------------------------------------------------ the bell
  offer(player: Player): Offer | null {
    if (!this.boat || Math.hypot(player.pos.x - BELL.x, player.pos.z - BELL.z) > 1.7 || this.swingV > 3) return null;
    const away = this.boat.mode === 'away';
    return { text: away ? '敲钟，叫货郎船来' : '敲一敲铜钟', at: { x: BELL.x, y: this.host.world.terrainAt(BELL.x, BELL.z) + 1.36, z: BELL.z }, knob: true, act: () => {
      player.gesture('interact', 0.8);
      this.chimes = 3; this.chimeIn = 0.35;
      if (away) this.later.push({ at: this.clock + 2.4, fn: () => this.call() });
    } };
  }

  private call(): void {
    if (this.boat?.mode !== 'away') return;
    this.data.wait = 0; this.sail(true);
  }

  private sail(called: boolean): void {
    this.boat!.come(); this.stayed = 0;
    this.host.notify(called ? '听见了！红帆的货郎船正往月牙湾来' : '海上来了一条红帆船，正往月牙湾去');
  }

  /** The mat is rolled out, the merchant stands behind it. */
  private open(): void {
    const n = this.host.merchant();
    for (const b of this.blocks) b.off = false;
    this.host.lantern(true);
    if (n) n.away = false;
    if (!this.data.here) { this.data.here = true; this.host.store.add('trade.visits'); this.save(); }
  }
  private pack(): void {
    const n = this.host.merchant();
    for (const b of this.blocks) b.off = true;
    this.host.lantern(false);
    if (n) n.away = true;
    this.data.here = false; this.data.wait = AGAIN; this.save();
  }

  // ------------------------------------------------------------------ every frame
  before(dt: number, time: number, playing: boolean): void {
    this.clock += dt;
    for (let i = this.later.length - 1; i >= 0; i--) if (this.clock >= this.later[i].at) this.later.splice(i, 1)[0].fn();
    const b = this.boat, { player, hour } = this.host;
    if (!b) return;
    const h = hour(), news = b.before(dt, time);
    if (news === 'landed') this.host.notify('货郎船靠岸了，罗伯正在沙滩上摆摊');
    if (b.mode === 'away') {
      this.data.wait -= playing ? dt : 0;
      if (this.data.wait <= 0 && h > 6.2 && h < 16.5 && !this.host.rough()) this.sail(false);
      if (time - this.savedAt > 20) { this.savedAt = time; this.save(); }
    } else if (b.mode === 'here') {
      this.stayed += dt;
      const n = this.host.merchant(), near = Math.hypot(player.pos.x - STALL.x, player.pos.z - STALL.z);
      if (this.setUp < 1 && this.stayed > 1.6) { this.setUp = Math.min(1, this.setUp + dt * 1.5); if (this.setUp === 1) this.open(); }
      if (h > 19 && this.host.flowing() && this.stayed > STAY && near > 25 && !b.playerAboard && !n?.talking && !this.ui.isOpen) { this.pack(); this.setUp = 0; b.leave(); if (near < 90) this.host.notify('天晚了，货郎船扬帆走了，过两天再来'); }
    }
    if (this.stall) {
      const k = this.setUp;
      this.stall.visible = k > 0;
      this.stall.scale.set(1, 0.05 + 0.95 * k * (2 - k), 0.12 + 0.88 * k * (2 - k));
    }
    if (this.bell) {
      if (this.chimes > 0 && (this.chimeIn -= dt) <= 0) {
        this.chimes--; this.chimeIn = 0.62; this.swingV += 3.4 * (this.swing >= 0 ? 1 : -1);
        this.host.synth.bell(BELL.x, 2, BELL.z, 2.7, 0.55);
      }
      if (this.swing || this.swingV) {
        this.swingV += (-26 * this.swing - 0.9 * this.swingV) * dt; this.swing = THREE.MathUtils.clamp(this.swing + this.swingV * dt, -0.7, 0.7);
        if (Math.abs(this.swing) + Math.abs(this.swingV) < 0.004) this.swing = this.swingV = 0;
        this.bell.rotation.x = this.swing;
      }
    }
  }

  after(dt: number, time: number, input: Input, cam: THREE.Vector3): void {
    this.boat?.after(dt, time, cam);
    if (!this.ui.isOpen) return;
    if (document.pointerLockElement) this.host.release();      // (a conversation that has just ended may still be handing the mouse back to the game)
    this.ui.update(input);
  }
}
