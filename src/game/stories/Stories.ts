import type { Npc } from '../npc/Npc';
import { facts, learn } from '../npc/facts';
import type { Offer, OfferNow } from '../Interact';
import type { Player } from '../../player/Player';
import type { Chip } from '../../ui/TalkPanel';
import type { Progress, Story, StoryCtx } from './kit';
import { TALE, TALES, type TaleId } from './tales';

const KEY = 'island.tales.v1';
/** no more than this many at a time: it is a journal, not a list */
const MOST = 3;

/** One line of the journal: whose story, and the one sentence there is about it. */
export interface Note { id: TaleId; who: string; title: string; text: string; over: boolean; aside: boolean; at?: { name: string; x: number; z: number } }

/**
 * 居民的心愿. Somebody mentions in a conversation what is on their mind; the player takes it to heart or not. No list,
 * no clock, no way to fail: whatever has been done stays done, and everything waits. The six stories are in the files
 * beside this one; here is what they have in common: who may be asked, what is remembered, what the journal shows.
 */
export class Stories {
  readonly all = new Map<TaleId, Story>();
  private save: Partial<Record<TaleId, Progress>> = {};
  /** a story began, moved on or came true */
  onChange: () => void = () => {};

  constructor(readonly ctx: StoryCtx, private persist: boolean, private met: (id: string) => number) {
    if (persist) try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Progress>; for (const id of TALES) if (s[id]?.step) this.save[id] = { ...s[id], got: s[id].got ?? [] }; } catch { /* none of them has begun */ }
  }

  add(...list: Story[]): void {
    for (const s of list) {
      this.all.set(s.id, s);
      const p = this.save[s.id];
      if (p?.step === 'done') { facts.add(`tale.${s.id}`); s.after?.(p); }
    }
  }

  // ---------------------------------------------------------------- what is remembered
  of(id: TaleId): Progress | undefined { return this.save[id]; }
  /** is it at this step? */
  at(id: TaleId, step: string): boolean { return this.save[id]?.step === step; }
  done(id: TaleId): boolean { return this.at(id, 'done'); }
  /** Something has changed in a story. */
  keep(): void {
    if (this.persist) try { localStorage.setItem(KEY, JSON.stringify(this.save)); } catch { /* private window */ }
    this.onChange();
  }
  /** Go on to another step. */
  to(id: TaleId, step: string): void {
    const p = this.save[id];
    if (!p) return;
    p.step = step; p.day = this.ctx.weather.day; delete p.aside;
    this.keep();
  }
  /** It has come true. */
  finish(id: TaleId): void {
    const p = this.save[id], s = this.all.get(id);
    if (!p || !s || p.step === 'done') return;
    this.to(id, 'done');
    learn(`tale.${id}`);
    this.ctx.store.set(`tale.${id}`, 1);
    s.after?.(p);
    this.ctx.audio.play('page', { volume: 0.5 });
    this.ctx.notify(`手账里多了一页：${TALE[id].title}`);
  }
  private get open(): TaleId[] { return TALES.filter((id) => this.save[id] && !this.done(id)); }
  private get noted(): TaleId[] { return this.open.filter((id) => !this.save[id]!.aside); }

  // ---------------------------------------------------------------- in conversation
  chips(n: Npc): Chip[] {
    const who = n.def.id, out: Chip[] = [];
    for (const [id, s] of this.all) {
      const p = this.save[id];
      if (p && !p.aside && p.step !== 'done') out.push(...s.chips(who, p));
    }
    const own = TALES.find((id) => TALE[id].who === who), t = own && TALE[own], p = own && this.save[own];
    if (!own || !t || !this.all.has(own)) return out;
    if (!p) { if (this.met(who) > 1 && this.noted.length < MOST) out.push({ kind: 'topic', text: t.ask, act: () => this.ask(own) }); }
    else if (p.aside) { if (this.noted.length < MOST) out.push({ kind: 'topic', text: '上次说的那件事，我有空了', act: () => { delete p.aside; this.keep(); this.wrote(); this.ctx.tell('上次说的那件事，我有空了。', t.thanks); } }); }
    else if (p.step !== 'done' && this.noted.length >= MOST) out.push({ kind: 'back', text: '那件事，先放一放吧', act: () => { p.aside = true; this.keep(); this.ctx.tell('那件事，先放一放吧。', t.later); } });
    return out;
  }

  private ask(id: TaleId): void {
    const t = TALE[id];
    this.ctx.tell(t.ask, t.heart, [
      { kind: 'do', text: t.yes, act: () => { this.take(id); this.ctx.tell(t.yes, t.thanks); } },
      { kind: 'back', text: t.no, act: () => this.ctx.tell(t.no, t.never) },
    ]);
  }
  private take(id: TaleId): void {
    const s = this.all.get(id)!, p: Progress = this.save[id] = { step: s.first, day: this.ctx.weather.day, got: [] };
    s.begin?.(p);
    this.keep(); this.wrote();
  }
  private wrote(): void { this.ctx.audio.play('page', { volume: 0.4, rate: 1.1 }); this.ctx.notify('在手账里记下了一句话'); }

  // ---------------------------------------------------------------- the journal
  notes(): Note[] {
    const out: Note[] = [];
    for (const [id, s] of this.all) {
      const p = this.save[id];
      if (!p) continue;
      const over = p.step === 'done', n = over ? { text: s.past(p) } : s.note(p);
      out.push({ id, who: TALE[id].who, title: TALE[id].title, over, aside: !!p.aside, ...n });
    }
    return out.sort((a, b) => +a.over - +b.over || +a.aside - +b.aside);
  }

  // ---------------------------------------------------------------- out on the island
  update(dt: number): void {
    this.ctx.scene.update(dt); this.ctx.print.update(dt);
    for (const [id, s] of this.all) {
      const p = this.save[id];
      if (!p) continue;
      if (p.step === 'done') s.later?.(dt, p); else s.update?.(dt, p);
    }
  }
  offer(player: Player): Offer | null {
    for (const [id, s] of this.all) { const p = this.save[id], o = p && !p.aside && s.offer?.(player, p); if (o) return o; }
    return null;
  }
  overlay(offer: OfferNow, hint: (text: string) => void): void {
    for (const [id, s] of this.all) { const p = this.save[id]; if (p && !p.aside) s.overlay?.(offer, hint, p); }
  }
}
