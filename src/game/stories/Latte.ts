import * as THREE from 'three';
import type { Chip } from '../../ui/TalkPanel';
import type { PickCard } from '../../ui/PickCard';
import type { Dining } from '../dining/Dining';
import { MENUS, type Dish } from '../dining/menus';
import type { OfferNow } from '../Interact';
import { pourFoam, type Try } from './foamShapes';
import type { Progress, Story, StoryCtx } from './kit';
import type { Stories } from './Stories';
import { CUPS, LATTES, NAMES, type Motif } from './tales';

const TRIES: Try[] = ['neck', 'lump', 'run'];
/** where the board stands, between the cakes and the till */
const COUNTER = { x: 62.06, z: 125.82, yaw: 0.12 };
/** how long a name on the menu may be */
const LONG = 8;

/** 阿哲 cannot tell any more what his foam looks like. The player drinks three cups and says so; the third answer is what he can really paint. */
export class Latte implements Story {
  readonly id = 'latte';
  readonly first = 'cups';
  /** a cup of his is on the table and nothing has been said about it yet */
  private asking = false;
  private wait = 0; private then: (() => void) | null = null;
  private slate = document.createElement('canvas');
  private map: THREE.CanvasTexture;
  private board: THREE.Object3D;
  private stood = false; private tick = 0;

  constructor(private ctx: StoryCtx, private all: Stories, private dining: Dining, private pick: PickCard) {
    dining.foam.own = (g, dish) => this.pour(g, dish);
    this.slate.width = 572; this.slate.height = 390;
    this.map = new THREE.CanvasTexture(this.slate); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 4;
    this.board = ctx.models.spawn('taleBoard');
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.287, 0.196).rotateX(-0.2).translate(0, 0.135 + 0.0045 * Math.sin(0.2), 0.0047), new THREE.MeshStandardMaterial({ map: this.map, roughness: 0.9 }));
    face.name = 'slate';
    this.board.add(face); this.board.visible = false;
    ctx.group.add(this.board);
  }

  // ---------------------------------------------------------------- the cups
  private pour(g: CanvasRenderingContext2D, dish: Dish): boolean {
    const p = this.all.of(this.id);
    if (!p) return false;
    if (dish.id === 'ownLatte') { pourFoam(g, p.mark as Motif); return true; }
    if (p.step !== 'cups' || p.aside || p.got.length >= CUPS.length) return false;
    pourFoam(g, TRIES[p.got.length]);
    this.asking = true;
    return true;
  }

  overlay(offer: OfferNow, _hint: (text: string) => void, p: Progress): void {
    if (p.step !== 'cups' || !this.asking || !this.dining.drinking('latte')) return;
    offer(LATTES.say, () => {
      const cup = CUPS[p.got.length];
      if (cup) this.pick.open(cup.title, '第一眼像什么，就说什么', cup.options.map((o) => ({ name: o.name, act: () => this.say(p, o) })));
    });
  }

  private say(p: Progress, o: { id: string; line: string }): void {
    if (!this.asking) return;
    this.asking = false;
    p.got.push(o.id); this.all.keep();
    const { npcs } = this.ctx, last = p.got.length >= CUPS.length;
    npcs.callOver('azhe', o.line, 60);
    npcs.byId('azhe')?.gesticulate(last ? '想' : '摊');
    this.later_(4.6, () => {
      if (!last) { this.dining.treat('latte', 6); return; }
      p.mark = o.id; this.all.to(this.id, 'practice');
      npcs.callOver('azhe', LATTES.got, 60); npcs.byId('azhe')?.gesticulate('跳');
    });
  }
  private later_(seconds: number, then: () => void): void { this.wait = seconds; this.then = then; }

  // ---------------------------------------------------------------- the name
  chips(who: string, p: Progress): Chip[] {
    if (who !== 'azhe' || p.step !== 'practice' || !this.ripe(p)) return [];
    const { tell } = this.ctx, give = (raw: string) => {
      const name = raw.replace(/[\s。，！？、,.!?“”"']/g, '').slice(0, LONG);
      if (!name) return;
      p.pick = name; this.all.finish(this.id);
      tell(`就叫“${name}”吧。`, LATTES.named);
    };
    return [{ kind: 'do', text: LATTES.name, act: () => tell(LATTES.name, LATTES.ask, NAMES[p.mark as Motif].map((n) => ({ kind: 'do', text: n, act: () => give(n) })), give) }];
  }
  private ripe(p: Progress): boolean { return this.ctx.weather.day > p.day && this.ctx.hour() > 5.5; }

  note(p: Progress): { text: string; at?: { name: string; x: number; z: number } } {
    const at = { name: '山茶咖啡馆', x: 62, z: 130 };
    if (p.step === 'cups') return { text: `阿哲的拉花，他自己已经看不出像什么了。去咖啡馆坐下点杯拿铁，看见什么就说什么。${['', '还有两杯。', '还有最后一杯。'][p.got.length] ?? ''}`, at };
    return { text: this.ripe(p) ? '过了一夜，阿哲的新拉花应该练成了。去咖啡馆看看。' : '阿哲要把自己关在咖啡馆里练一晚上。明天再去看他。', at };
  }
  past(p: Progress): string { return `咖啡馆的菜单上多了一杯“${p.pick}”，名字是我取的。阿哲说，天鹅先放一放。`; }

  update(dt: number): void {
    if (this.then && (this.wait -= dt) <= 0) { const f = this.then; this.then = null; f(); }
    if (this.asking && !this.dining.drinking('latte')) this.asking = false;
    this.dining.remark = this.asking && this.dining.drinking('latte') ? '看看杯子里的拉花 · 按 E 告诉阿哲像什么' : '';
  }

  // ---------------------------------------------------------------- on the menu
  after(p: Progress): void {
    const list = MENUS.cafe.sections[0].dishes, name = p.pick ?? '月牙湾';
    if (!list.some((d) => d.id === 'ownLatte')) list.push({ id: 'ownLatte', model: 'latte', name, kind: 'drink', serves: 4, blurb: '阿哲的新拉花，名字是你取的', done: `“${name}”喝完了，画还留在杯底` });
    this.write(name, p.mark as Motif);
  }
  /** The board on the counter: today, and always. */
  private write(name: string, motif: Motif): void {
    const g = this.slate.getContext('2d')!, W = this.slate.width, H = this.slate.height, cup = document.createElement('canvas');
    g.fillStyle = '#2b332f'; g.fillRect(0, 0, W, H);
    // wiped more than once
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(235, 240, 232, ${0.012 + 0.018 * ((i * 7) % 5) / 5})`; g.lineWidth = 26; g.beginPath(); g.moveTo((i * 97) % W - 80, (i * 53) % H); g.quadraticCurveTo((i * 61) % W, (i * 31) % H - 30, (i * 97) % W + 210, (i * 53) % H + 24); g.stroke(); }
    const font = (px: number) => `${px}px AtlasKai, "Kaiti SC", KaiTi, serif`, chalk = (text: string, x: number, y: number, px: number, color: string) => { g.font = font(px); g.fillStyle = color; g.globalAlpha = 0.92; g.fillText(text, x, y); g.globalAlpha = 0.25; g.fillText(text, x + 1.5, y + 1); g.globalAlpha = 1; };
    g.textAlign = 'center';
    chalk('今日新拉花', W / 2, 66, 40, '#f2c879');
    g.strokeStyle = 'rgba(242, 200, 121, 0.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(W / 2 - 130, 84); g.bezierCurveTo(W / 2 - 50, 78, W / 2 + 50, 90, W / 2 + 130, 82); g.stroke();
    cup.width = cup.height = 320; pourFoam(cup.getContext('2d')!, motif);
    g.save(); g.beginPath(); g.arc(148, 228, 92, 0, 7); g.clip(); g.drawImage(cup, 56, 136, 184, 184); g.restore();
    g.strokeStyle = '#f4f1e6'; g.lineWidth = 7; g.beginPath(); g.arc(148, 228, 96, 0, 7); g.stroke(); g.lineWidth = 6; g.beginPath(); g.arc(256, 228, 26, -1.9, 1.9); g.stroke();
    const px = Math.min(66, 250 / Math.max(3, name.length) * 1.02);
    chalk(name, 420, 236, px, '#fbf8ee');
    g.font = font(27); chalk('一位客人取的名字', 420, 292, 27, '#a8cfc4');
    chalk('阿哲', 508, 356, 28, '#f3a89c');
    this.map.needsUpdate = true;
  }

  later(dt: number): void {
    if (this.stood || (this.tick -= dt) > 0) return;
    this.tick = 1;
    const n = this.ctx.npcs.byId('azhe');
    if (!n?.employed || n.distance > 60 || n.distance < 6) return;
    const { x, z } = COUNTER;
    this.board.position.set(x, this.ctx.world.groundAt(x, z, n.pos.y + 1.3), z); this.board.rotation.y = COUNTER.yaw;
    this.stood = true; this.board.visible = true;
  }
}
