import * as THREE from 'three';
import type { Contact } from '../../player/Touch';
import type { Player } from '../../player/Player';
import { HUT, into, out, YAW } from '../../world/turtles/plan';
import type { Offer } from '../Interact';
import { smooth, type PlayCtx, type Toy } from '../play/kit';
import { Grown } from './Grown';
import { Guest } from './Guest';
import { Hatchery, hatching } from './Hatchery';
import { Hatchlings, type Baby } from './Hatchlings';
import { Knees, LEFT, UP } from './kneel';
import { dark, Mother } from './Mother';
import { Tracks } from './Tracks';

/** Life on 海龟沙滩: the mothers that come at night, the hatchery, the hatchlings on their way to the sea, the turtle in the tub, and the slate that counts them. */
export class Turtles implements Toy {
  readonly hatchlings: Hatchlings; readonly mother: Mother; readonly hatchery: Hatchery; readonly guest: Guest;
  /** whether the player has a lantern lit; set by the game */
  light: () => boolean = () => false;
  private group = new THREE.Group(); private tracks: Tracks; private knees: Knees;
  private slate: { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; mesh: THREE.Mesh; text: string };
  private mid: [number, number]; private waiting = 0; private said = -1; private day = -1;

  constructor(private ctx: PlayCtx, private today: () => number) {
    this.mid = out(2, 4);
    this.tracks = new Tracks(ctx.world); this.knees = new Knees(ctx);
    const grown = new Grown(ctx.world);
    this.hatchlings = new Hatchlings(ctx, this.tracks); this.mother = new Mother(ctx, grown, this.tracks, () => this.light());
    this.hatchery = new Hatchery(ctx, this.hatchlings, this.mother, this.knees, today, this.group);
    this.guest = new Guest(ctx, grown, this.tracks, this.knees, today, this.group);
    this.group.add(this.mother.pit.mesh, this.tracks.mesh, this.hatchlings.mesh, grown.mesh);
    ctx.group.add(this.group);
    this.hatchlings.onSea = () => { this.waiting++; };

    const cv = document.createElement('canvas'), [x, z] = out(HUT.u - 2.02, HUT.w + HUT.wall + 0.045 + 0.028);
    cv.width = 768; cv.height = 504;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.866), new THREE.MeshStandardMaterial({ map: tex, transparent: false, roughness: 0.9, metalness: 0 }));
    mesh.position.set(x, HUT.ground + HUT.floor + 1.3, z); mesh.rotation.y = YAW;
    this.group.add(mesh);
    this.slate = { cv, tex, mesh, text: '' };
    this.write();
  }

  get busy(): boolean { return this.knees.busy || this.guest.busy; }

  offer(player: Player): Offer | null {
    if (this.busy) return null;
    const p = player.pos;
    if ((!this.hatchery.carrying || this.hatchery.load === 'empty') && !this.guest.carrying) {
      const b = this.hatchlings.tipped(p.x, p.z, 1.5);
      if (b) return { text: '帮它翻过来', at: null, act: () => this.turn(b) };
    }
    if (!this.guest.carrying) { const o = this.hatchery.offer(); if (o) return o; }
    return this.hatchery.carrying ? null : this.guest.offer();
  }

  overlay(_offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.knees.down && this.knees.hint) hint(this.knees.hint); else this.guest.overlay(hint);
  }

  /** One finger under the rim of the shell, and round it goes. */
  private turn(b: Baby): void {
    let done = false;
    this.knees.start({ at: { x: b.x, y: b.y, z: b.z }, seconds: 2.3, far: 0.55, hint: '一根手指就够了…',
      hands: { R: (t: number, c: Contact) => {
        const k = smooth(0.85, 1.35, t);
        c.fist = false; c.at.set(b.x, b.y + 0.03 + 0.05 * Math.sin(Math.PI * k), b.z).addScaledVector(LEFT, -0.085 + 0.06 * k); c.into.copy(LEFT).addScaledVector(UP, 0.5 - k).normalize(); c.curl = 0.45; c.weight = 1 - smooth(1.6, 2, t);
        return true;
      } },
      run: (t) => { this.hatchery.aside(b); b.t = 0; if (!done) { b.roll = Math.PI * (1 - smooth(0.85, 1.35, t)); if (t > 1.4) { done = true; b.roll = 0; this.hatchlings.free(b); b.trod = 0.5; this.ctx.audio.playAt('step_sand', b.x, b.y, b.z, 0.2, 2, 12, 1.6); } } },
      done: () => { this.hatchery.aside(null); if (!done) { b.roll = 0; this.hatchlings.free(b); } if (this.ctx.store.add('turtle.turned') === 1) this.ctx.notify('翻过来了，它头也不回地往大海爬去'); } });
  }

  private write(): void {
    const { store } = this.ctx, H = this.hatchery, sent = store.get('turtle.sent'), healed = store.get('turtle.healed'), met = store.get('turtle.met'), G = this.guest;
    const rows: [string, string][] = [['孵化中', `${H.filled} 窝`], ['今天出壳', `${H.ready} 窝`], ['回到大海', `${sent} 只`], ['疗养池', G.here ? (G.well ? `${G.name} 可以回家了` : `${G.name} 休养中`) : '空'], ['康复放归', `${healed} 只`], ...(met ? [['海里又见到', `${Guest.called(met)}，长大了`] as [string, string]] : [])], text = JSON.stringify(rows);
    if (text === this.slate.text) return;
    this.slate.text = text;
    const g = this.slate.cv.getContext('2d')!, F = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
    g.fillStyle = '#2b3a33'; g.fillRect(0, 0, 768, 504);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(230,236,226,${0.012 + 0.016 * ((i * 7) % 5) / 5})`; g.beginPath(); g.ellipse((i * 197) % 768, (i * 131) % 504, 90 + (i % 7) * 14, 16 + (i % 5) * 6, (i % 9) * 0.3, 0, 7); g.fill(); }
    g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = '#f2dc8a'; g.font = `700 58px ${F}`; g.fillText('守龟日志', 384, 58);
    g.strokeStyle = 'rgba(242,238,224,.65)'; g.lineWidth = 4; g.beginPath(); g.moveTo(70, 104); g.bezierCurveTo(250, 98, 520, 110, 698, 102); g.stroke();
    rows.forEach(([a, b], i) => { const y = 152 + i * (met ? 60 : 72); g.textAlign = 'left'; g.fillStyle = '#f3efe2'; g.font = `600 42px ${F}`; g.fillText(a, 74, y); g.textAlign = 'right'; g.fillStyle = i === 2 ? '#f6b99c' : '#d6ecdf'; g.fillText(b, 694, y); });
    this.slate.tex.needsUpdate = true;
  }

  update(dt: number, time: number): void {
    const { camera, player, store, notify, hour } = this.ctx, near = Math.hypot(camera.position.x - this.mid[0], camera.position.z - this.mid[1]);
    this.group.visible = near < 170;
    this.knees.update(dt);
    if (near > 190 && !this.busy) return;
    if (this.day !== this.today()) { this.day = this.today(); if (near > 60) this.tracks.clear(); }
    this.hatchlings.lure = this.light() ? player.pos : null;
    this.guest.update(dt, time); this.hatchery.update(dt, near); this.mother.update(dt, time);
    // some tip over in a footprint on the way (trod counts up to it from below nothing)
    for (const b of this.hatchlings.all) if (b.mode === 'walk' && b.trod < 0 && b.trod > -0.02) { this.hatchlings.free(b, true); b.trod = 0; }
    this.hatchlings.update(dt, time);
    if (this.waiting && !this.hatchlings.walking) {
      const n = store.add('turtle.sent', this.waiting);
      notify(n === this.waiting ? `${this.waiting} 只小海龟都游走了。长大以后，它们会记得回到这片沙滩` : `${this.waiting} 只小海龟都回到大海了，你一共送走了 ${n} 只`);
      this.ctx.audio.playAt('chime', player.pos.x, player.pos.y + 1, player.pos.z, 0.35, 5, 30);
      this.waiting = 0;
    }
    if (near < 45) {
      this.write();
      const h = hour(), key = this.day * 2 + (dark(h) ? 1 : 0), [, w] = into(player.pos.x, player.pos.z);
      if (key !== this.said && hatching(h) && !dark(h) && this.hatchery.ready && player.state === 'ground' && w < 12) { this.said = key; notify('孵化场里的沙子在动，小海龟出壳了'); }
    }
  }
}
