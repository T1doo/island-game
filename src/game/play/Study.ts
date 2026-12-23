import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Calligraphy } from '../../ui/study/Calligraphy';
import type { PoemBook } from '../../ui/study/PoemBook';
import type { Villa } from '../../villa/Villa';
import type { Villas } from '../../villa/Villas';
import type { Interact, Offer } from '../Interact';
import { Keepsake } from '../npc/keepsake';
import { blobGeo } from './inkBlot';
import type { PlayCtx, Toy } from './kit';

const KEY = 'island.study.v1', NOTES = 'island.study.notes.v1', SHOWN = 3, PIXELS = 512;
/** Hung in the study until the player has written something: characters from the sheet of outlines. */
const FIRST = ['松', '静', '海'];

interface Place { back: THREE.Matrix4 }
interface Host { persist: boolean; touch: boolean; day: () => number; freeMouse: () => void; takeMouse: () => void }
const V = new THREE.Vector3();

/**
 * 听松书屋: at the writing desk (`writing_desk`) one writes with a brush, and what one hangs up is seen in the three frames
 * on the wall (`poem_frame`); from the shelves (`book_wall`) comes a book of old poems. Found by the names of the furniture.
 */
export class Study implements Toy {
  private villas: Villas | null = null;
  private known = new Set<Villa>();
  private desks: Place[] = [];
  private shelves: Place[] = [];
  private sheets: { canvas: HTMLCanvasElement; map: THREE.CanvasTexture } | null = null;
  private works: string[] = [];
  /** what somebody has written below each of them, '' for nothing */
  private notes: string[] = [];
  /** the newest sheet, looked at by night */
  private fresh: Keepsake<{ answer: boolean }>;
  private wall = new THREE.Vector3();
  private blot: THREE.Object3D | null = null;
  /** whose finger may have ink on it */
  finger: (() => THREE.Object3D | null) | null = null;
  private writing: Calligraphy | null = null;
  private poems: PoemBook | null = null;
  private asked = false;
  private wait = 0;
  private atDesk = false;
  private hiss: { gain: GainNode; tone: BiquadFilterNode } | null = null;
  /** a finished sheet also goes into the photo album */
  onKeep: ((picture: HTMLCanvasElement) => void) | null = null;

  constructor(private ctx: PlayCtx, private host: Host) {
    this.fresh = new Keepsake('island.study.fresh.v1', host.persist);
    if (host.persist) try { const w = JSON.parse(localStorage.getItem(KEY) ?? '[]'); if (Array.isArray(w)) this.works = w.filter((q) => typeof q === 'string' && q.startsWith('data:image/')).slice(-SHOWN); } catch { /* an unreadable save counts as none */ }
    if (host.persist) try { const n = JSON.parse(localStorage.getItem(NOTES) ?? '[]'); if (Array.isArray(n)) this.notes = n.filter((q) => typeof q === 'string').slice(-this.works.length || Infinity); } catch { /* likewise */ }
    while (this.notes.length < this.works.length) this.notes.unshift('');
  }

  attach(villas: Villas, interact: Interact): void {
    this.villas = villas;
    interact.overlays.unshift((offer) => { if (this.atDesk && !this.open) offer('提笔写字', () => void this.write()); });
    interact.overlays.push((_offer, hint) => { if (this.atDesk && !this.open) hint('按 E 提笔写字 · 写好可以挂到屏风上 · 按移动键起身'); });
  }

  /** A panel is open and has the keys. */
  get open(): boolean { return !!this.writing?.isOpen || !!this.poems?.isOpen; }

  offer(player: Player): Offer | null {
    if (this.open) return null;
    for (const s of this.shelves) {
      V.copy(player.pos).applyMatrix4(s.back);
      if (Math.abs(V.y) < 0.6 && V.z > 0.1 && V.z < 1.15 && Math.abs(V.x) < 1.7) return { text: '取一本诗集来读', act: () => { player.gesture('take', 0.7); this.ctx.audio.play('click', { rate: 0.6, volume: 0.5 }); void this.read(); } };
    }
    return null;
  }

  // ---------------------------------------------------------------- the panels
  private async write(): Promise<void> {
    if (!this.writing) {
      if (this.asked) return;
      this.asked = true;
      const { Calligraphy } = await import('../../ui/study/Calligraphy').finally(() => { this.asked = false; });
      const w = this.writing = new Calligraphy(this.host.touch);
      w.onOpen = this.host.freeMouse; w.onClose = this.host.takeMouse;
      w.onKeep = this.onKeep;
      w.onBrush = (speed) => this.brush(speed);
      w.onStamp = () => this.ctx.audio.play('click', { rate: 0.45, volume: 0.9 });
      w.onHang = (p) => this.hang(p);
    }
    if (this.atDesk) this.writing.open();
  }
  private async read(): Promise<void> {
    if (!this.poems) {
      const { PoemBook } = await import('../../ui/study/PoemBook');
      const b = this.poems ??= new PoemBook(this.host.touch);
      b.onOpen = this.host.freeMouse; b.onClose = this.host.takeMouse;
      b.onPage = () => this.ctx.audio.play('click', { rate: 0.7, volume: 0.5 });
    }
    this.poems.open();
  }

  /** The hairs on the paper: a breath of noise that rises with the speed of the brush. */
  private brush(speed: number): void {
    const ctx = this.ctx.audio.engine.ctx, bus = ctx && this.ctx.audio.engine.output('sfx');
    if (!ctx || !bus) return;
    if (!this.hiss) {
      const n = ctx.sampleRate, b = ctx.createBuffer(1, n, n), d = b.getChannelData(0), src = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), gain = ctx.createGain();
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (0.7 + 0.3 * Math.sin(i / 97));
      src.buffer = b; src.loop = true; tone.type = 'bandpass'; tone.Q.value = 0.8; gain.gain.value = 0;
      src.connect(tone); tone.connect(gain); gain.connect(bus); src.start();
      this.hiss = { gain, tone };
    }
    this.hiss.gain.gain.setTargetAtTime(Math.min(0.09, speed * 0.035), ctx.currentTime, 0.04);
    this.hiss.tone.frequency.setTargetAtTime(1900 + Math.min(3, speed) * 900, ctx.currentTime, 0.05);
  }

  // ---------------------------------------------------------------- the frames on the wall
  private hang(picture: HTMLCanvasElement): void {
    this.works.push(picture.toDataURL('image/webp', 0.86)); this.works.splice(0, this.works.length - SHOWN);
    this.notes.push(''); this.notes.splice(0, this.notes.length - SHOWN);
    this.fresh.keep({ answer: this.ctx.store.add('ink.hung') <= 3 || Math.random() < 0.35 });
    if (this.host.persist) try { localStorage.setItem(KEY, JSON.stringify(this.works)); localStorage.setItem(NOTES, JSON.stringify(this.notes)); } catch { /* the store is full: it hangs for this visit */ }
    void this.show();
    this.ctx.audio.play('click', { rate: 0.55, volume: 0.7 });
    this.ctx.notify('写好的字挂到门口的屏风上了');
  }
  /** In the morning a line in another hand stands below the newest sheet. */
  private async answer(): Promise<void> {
    const wanted = this.fresh.value!.answer;
    this.fresh.value = null; this.fresh.save();
    if (!wanted || !this.works.length) return;
    const n = this.ctx.store.add('ink.replies') - 1, { REPLIES } = await import('../../ui/study/replyGlyphs');
    this.notes[this.notes.length - 1] = REPLIES[n < REPLIES.length ? n : 3 + (n % (REPLIES.length - 3))];
    if (this.host.persist) try { localStorage.setItem(NOTES, JSON.stringify(this.notes)); } catch { /* the store is full */ }
    this.ctx.store.set('ink.day', this.host.day() + 1);
    await this.show();
  }
  /** On that day there is ink on a certain finger. */
  private smudge(): void {
    const on = this.ctx.store.get('ink.day') === this.host.day() + 1, tip = on || this.blot ? this.finger?.() : null;
    if (on && tip && !this.blot) { this.ctx.models.add('inkBlot', blobGeo); this.blot = this.ctx.models.spawn('inkBlot'); }
    if (!this.blot) return;
    if (tip && this.blot.parent !== tip) tip.add(this.blot);
    this.blot.visible = on && !!tip && this.blot.getWorldPosition(V).distanceToSquared(this.ctx.camera.position) < 144;
  }
  /** The newest work hangs in the middle, the ones before it on the right and the left. */
  private async show(): Promise<void> {
    if (!this.sheets) return;
    const { canvas, map } = this.sheets, c = canvas.getContext('2d')!, [{ paper, seal }, { GLYPHS }] = await Promise.all([import('../../ui/study/ink'), import('../../ui/study/glyphs')]);
    const mine = [...this.works].reverse(), notes = [...this.notes].reverse();
    for (const [k, slot] of [1, 2, 0].entries()) {
      const one = document.createElement('canvas'), x = one.getContext('2d')!;
      one.width = one.height = PIXELS;
      let done = false;
      if (mine[k]) try { const im = new Image(); im.src = mine[k]; await im.decode(); x.drawImage(im, 0, 0, PIXELS, PIXELS); if (notes[k]) (await import('../../ui/study/reply')).write(x, PIXELS, notes[k]); done = true; } catch { /* a damaged picture: the frame keeps its first sheet */ }
      if (!done) {
        paper(x, PIXELS, 11 + slot);
        const red = document.createElement('canvas'); red.width = red.height = PIXELS; seal(red.getContext('2d')!, 452, 452, 52, [GLYPHS['听'], GLYPHS['松']]);
        x.fillStyle = '#191617'; x.save(); x.translate(26, 14); x.scale(0.9 * PIXELS / 1000, 0.9 * PIXELS / 1000); x.fill(new Path2D(GLYPHS[FIRST[slot]])); x.restore(); x.drawImage(red, 0, 0);
      }
      c.drawImage(one, slot * PIXELS, 0);
    }
    map.needsUpdate = true;
  }

  // ---------------------------------------------------------------- the furniture
  private find(): void {
    for (const v of this.villas?.villas ?? []) {
      if (!v.ready || this.known.has(v)) continue;
      this.known.add(v);
      const frames: THREE.Matrix4[] = [];
      for (const it of v.data?.items ?? []) {
        if (it.n !== 'writing_desk' && it.n !== 'book_wall' && it.n !== 'poem_frame') continue;
        const local = new THREE.Matrix4().compose(V.set(it.p[0], it.p[1], it.p[2]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.r), new THREE.Vector3(1, 1, 1));
        if (it.n === 'poem_frame') { frames.push(local); continue; }
        (it.n === 'writing_desk' ? this.desks : this.shelves).push({ back: v.group.matrixWorld.clone().multiply(local).invert() });
      }
      if (frames.length === SHOWN && !this.sheets) this.fill(v, frames);
    }
  }
  /** One mesh for the three sheets: they are parts of one picture. */
  private fill(v: Villa, frames: THREE.Matrix4[]): void {
    const canvas = document.createElement('canvas'); canvas.width = PIXELS * SHOWN; canvas.height = PIXELS;
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const g = new THREE.BufferGeometry(), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
    frames.forEach((m, i) => {
      const n = new THREE.Vector3(0, 0, 1).transformDirection(m);
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p = new THREE.Vector3((a - 0.5) * SHEET, (b - 0.5) * SHEET, 0.004).applyMatrix4(m); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push((i + a) / SHOWN, b); }
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const mesh = new THREE.Mesh(g, v.picture(map)); mesh.receiveShadow = true;
    this.sheets = { canvas, map };
    this.wall.setFromMatrixPosition(frames[1]).applyMatrix4(v.group.matrixWorld);
    void this.show().then(() => v.add(mesh));
  }

  update(dt: number, _time: number, _input: Input | null): void {
    if ((this.wait -= dt) <= 0) { this.wait = 0.5; this.find(); this.smudge(); }
    this.fresh.update(this.ctx.hour());
    // never while somebody stands before it
    if (this.fresh.ripe && this.fresh.value && !this.open && (!this.sheets || this.wall.distanceToSquared(this.ctx.player.pos) > 196)) void this.answer();
    const p = this.ctx.player, sits = p.posing === 'chair' || p.posing === 'chairTable';
    this.atDesk = sits && this.desks.some((d) => { V.copy(p.pos).applyMatrix4(d.back); return Math.abs(V.x) < 0.5 && V.z > 0.2 && V.z < 1.25 && Math.abs(V.y) < 1; });
    if (this.atDesk && p.posing === 'chair') p.poseSwap('chairTable');
  }
}
/** a sheet in its frame, metres */
const SHEET = 0.56;
