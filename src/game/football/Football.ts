import * as THREE from 'three';
import type { AudioSystem } from '../../audio';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { FOOT_CUES } from '../../player/character/footballPoses';
import type { Villa } from '../../villa/Villa';
import type { Villas } from '../../villa/Villas';
import type { World } from '../../world/World';
import type { Offer } from '../Interact';
import type { Store } from '../play/kit';
import { Ball } from './Ball';
import { FootHud } from './FootHud';
import { FootSound } from './FootSound';
import { GoalNet } from './GoalNet';
import { Keeper } from './Keeper';
import { AMBER, GREEN, Led, RED, type Marks, type Screen } from './Led';
import { BALL, GH, GW, GZ, PN, PS, PX, SITE, SPOT, TURF, floorAt, onPitch } from './pitch';
import { Targets } from './Targets';

export interface FootballHost {
  world: World; player: Player; audio: AudioSystem; camera: THREE.PerspectiveCamera; villas: Villas; store: Store;
  hour: () => number; clock: () => string; camYaw: () => number;
  /** turn the view (yaw of the camera rig) */
  look: (yaw: number, pitch: number) => void;
  /** hands free: put a held tool away */
  putAway: () => void;
  /** true on a phone: the aim is helped a little */
  touch: () => boolean;
}

interface Strike { t: number; kick: boolean; to: THREE.Vector3; speed: number; dir: THREE.Vector3; power: number; done: boolean }
interface Shootout { phase: 'aim' | 'flight' | 'result' | 'rival' | 'over'; t: number; you: Marks; them: Marks; rivalDone: boolean }
interface TargetRun { left: number; score: number; combo: number; best: number; hits: number; supply: number; away: number; ready: number }

/** how fast the power bar fills, and what a full one gives */
const FILL = 0.95, SLOW = 12, FAST = 25, TAP = 0.16;
const KICK = FOOT_CUES.kick, PASS = FOOT_CUES.kickPass, CHEER = FOOT_CUES.goalCheer;
const CONFETTI = 150;
const COLORS = [0xf2c84b, 0xee5f4b, 0x2aa7b8, 0xf6f1e7, 0x59c98a, 0xe8799a];

/**
 * The football hall on the beach: a ball to dribble, pass and shoot, a goalkeeper in the east goal, and two games,
 * a penalty shoot-out and target shooting against the clock. Everything stands in the building's own space.
 */
export class Football {
  readonly ball = new Ball();
  readonly keeper = new Keeper();
  readonly targets = new Targets();
  readonly led: Led;
  readonly hud = new FootHud();
  private sound: FootSound;
  private villa: Villa | null = null;
  private nets: GoalNet[] = [];
  private ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL, 32, 22));
  private shadows: THREE.Mesh[] = [];
  private reticle: THREE.Group;
  private reticleMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
  private confetti: THREE.InstancedMesh;
  private bits: { p: THREE.Vector3; v: THREE.Vector3; a: number; w: number; tilt: number }[] = [];
  private party = 0;

  private owned = false;
  private stride = 0;
  private cool = 0;
  private hold = -1;
  private strike: Strike | null = null;
  private pk: Shootout | null = null;
  private tg: TargetRun | null = null;
  private goalT = -1;                       // seconds since a goal in free play
  private lostT = 0;
  private cheerIn = -1;
  private flash: { s: Screen; t: number } | null = null;
  private goalsToday = 0;
  private wasIn = false;
  /** the player's feet in the building's space */
  private me = new THREE.Vector3();
  private origin = new THREE.Vector3();
  private v = new THREE.Vector3(); private w = new THREE.Vector3(); private before = new THREE.Vector3(); private lamp = new THREE.Color();
  private push = { x: 0, z: 0 };

  constructor(private host: FootballHost) {
    this.sound = new FootSound(host.audio);
    this.led = new Led([{ x: -16.215, y: 5.45, z: GZ, yaw: Math.PI / 2 }, { x: 16.215, y: 5.45, z: GZ, yaw: -Math.PI / 2 }], 4.4, 1.5);
    this.reticle = new THREE.Group();
    this.reticle.add(new THREE.Mesh(new THREE.RingGeometry(0.15, 0.19, 40), this.reticleMat), new THREE.Mesh(new THREE.CircleGeometry(0.035, 16), this.reticleMat));
    for (const m of this.reticle.children) m.renderOrder = 9;
    this.reticle.visible = false;
    this.confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.075, 0.045), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CONFETTI);
    this.confetti.frustumCulled = false; this.confetti.visible = false;
    const c = new THREE.Color(), none = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < CONFETTI; i++) {
      this.confetti.setColorAt(i, c.set(COLORS[i % COLORS.length])); this.confetti.setMatrixAt(i, none);
      this.bits.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), a: 0, w: 0, tilt: 0 });
    }
    this.shadows = this.makeShadows();
    this.ball.place(0, TURF + BALL, GZ);
    this.ball.onHit = (what, speed, n) => this.struck(what, speed, n);
    this.ball.onGoal = (side, speed) => this.scored(side, speed);
    this.keeper.skill = 0.5;
    this.keeper.onSave = (speed) => this.saved(speed);
    this.keeper.onClear = () => this.cleared();
    host.villas.dress.set(SITE, (villa) => this.build(villa).catch((e) => console.warn('football', e)));
  }

  /** Soft dark discs that stand in for contact shadows: under the hall's roof the sun draws none. */
  private makeShadows(): THREE.Mesh[] {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!, grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, 'rgba(0,0,0,1)'); grad.addColorStop(0.45, 'rgba(0,0,0,0.55)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(c), geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    return [0, 1, 2].map(() => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      m.renderOrder = 1;
      return m;
    });
  }

  private async build(villa: Villa): Promise<void> {
    await this.keeper.load();
    const net = villa.material('sheer_net', 'probe');
    this.nets = [-1, 1].map((s) => new GoalNet(s, net, 0.56));
    this.ballMesh.material = villa.material('foot_ball', 'probe');
    this.ballMesh.castShadow = true; this.ballMesh.receiveShadow = true;
    this.origin.copy(villa.group.position);
    villa.add(...this.nets.map((n) => n.mesh), this.ballMesh, this.led.group, this.targets.group, this.keeper.character.root, this.reticle, this.confetti, ...this.shadows);
    this.villa = villa;
  }

  // ---------------------------------------------------------------- what the player can do here
  /** On the pitch with free hands: the ball and the buttons answer. */
  get playing(): boolean {
    const p = this.host.player;
    return !!this.villa?.ready && p.state === 'ground' && Math.abs(this.me.y) < 0.4 && onPitch(this.me.x, this.me.z, -0.4);
  }
  /** A shot is possible right now. */
  get inReach(): boolean {
    if (!this.playing || this.strike || this.host.player.busy) return false;
    if (this.pk) return this.pk.phase === 'aim' && this.toBall() < 1.9;
    return this.owned || (this.toBall() < 1.2 && this.ball.pos.y < 1 && !this.ball.goal);
  }
  get dribbling(): boolean { return this.owned; }
  get charging(): boolean { return this.hold >= 0; }
  /** The camera looks past the player's shoulder at the goal. */
  get aiming(): boolean { return this.owned || !!this.pk || !!this.tg || !!this.strike; }

  private toBall(): number { return Math.hypot(this.ball.pos.x - this.me.x, this.ball.pos.z - this.me.z); }

  offer(): Offer | null {
    if (!this.playing || this.pk || this.tg || this.strike || this.charging) return null;
    if (Math.hypot(this.me.x - (PX - SPOT), this.me.z - GZ) < 1.7) return { text: '开始点球大战', act: () => this.startShootout() };
    if (Math.hypot(this.me.x + (PX - SPOT), this.me.z - GZ) < 1.7) return { text: '开始限时打靶', act: () => this.startTargets() };
    return null;
  }

  overlay(hint: (text: string) => void): void {
    if (!this.playing) return;
    if (this.charging) hint('松开就射门 · 蓄力越久球越高，太满会飞过横梁');
    else if (this.pk) { if (this.pk.phase === 'aim') hint('转动视角瞄准 · 按住 F 或鼠标左键蓄力，松开射门 · 走远就退出比赛'); }
    else if (this.tg) hint('追上球，瞄准靶子 · 按住 F 或鼠标左键蓄力，松开射门');
    else if (this.owned) hint('带球中 · 按住 F 或鼠标左键蓄力射门，轻点传球 · 东边罚球点比点球，西边打靶');
    else if (this.toBall() < 9) hint('走近足球就能带球');
  }

  // ---------------------------------------------------------------- games
  private startShootout(): void {
    this.pk = { phase: 'aim', t: 0, you: [], them: [], rivalDone: false };
    this.goalT = -1; this.flash = null;
    this.keeper.skill = Math.min(0.85, 0.3 + this.host.store.get('foot.pk.streak') * 0.08);
    this.tee();
    this.stand(PX - SPOT - 1.7, GZ + 0.35, Math.PI / 2);
    this.sound.referee(...this.at(4, 1.6, GZ), [0.4]);
    this.hud.say('点球大战', '每人五脚，对手是海鸥队');
  }

  /** The ball on the penalty spot, the goalkeeper on his line. */
  private tee(): void { this.ball.place(PX - SPOT, TURF + BALL, GZ); this.owned = false; this.keeper.reset(); }

  private startTargets(): void {
    this.tg = { left: 60, score: 0, combo: 0, best: this.host.store.get('foot.target.best'), hits: 0, supply: -1, away: 0, ready: 2.4 };
    this.goalT = -1; this.flash = null; this.owned = false;
    this.ball.place(-(PX - SPOT) - 0.4, TURF + BALL, GZ);
    this.stand(-(PX - SPOT) + 1.5, GZ - 0.3, -Math.PI / 2);
    this.targets.start();
    this.hud.say('限时打靶', '60 秒，边角的靶子分数最高');
  }

  /** Put the player somewhere on the pitch, facing along `yaw`, with the camera behind. */
  private stand(x: number, z: number, yaw: number): void {
    const p = this.host.player;
    p.teleport(x + this.origin.x, z + this.origin.z, this.origin.y + TURF);
    p.yaw = yaw;
    this.host.look(yaw + Math.PI, 0.2);
    this.me.set(x, TURF, z);
  }

  private quit(text: string): void {
    this.pk = null; this.tg = null; this.targets.stop(); this.hud.clear(); this.hud.say(text);
    this.goalT = -1; this.lostT = 0;
    if (this.ball.goal) this.ball.place(0, 1.2, GZ);
    this.keeper.reset(); this.keeper.skill = 0.5;
  }

  /** Finishes the penalty that is in the air. */
  private penaltyDone(inside: boolean): void {
    const g = this.pk!;
    if (g.phase !== 'flight') return;
    g.you.push(inside); g.phase = 'result'; g.t = 0;
    if (!inside) this.keeper.cheer();
  }

  private runShootout(dt: number): void {
    const g = this.pk!;
    g.t += dt;
    const won = (): boolean | null => {
      const a = g.you.filter(Boolean).length, b = g.them.filter(Boolean).length, ra = Math.max(0, 5 - g.you.length), rb = Math.max(0, 5 - g.them.length);
      if (a > b + rb && (g.them.length >= 5 ? g.you.length === g.them.length : true)) return true;
      if (b > a + ra && (g.you.length >= 5 ? g.you.length === g.them.length : true)) return false;
      return null;
    };
    if (g.phase === 'aim' && Math.hypot(this.me.x - (PX - SPOT), this.me.z - GZ) > 5) { this.quit('退出点球大战'); return; }
    if (g.phase === 'flight') {
      const b = this.ball;
      if (!b.goal && (g.t > 3 || (g.t > 0.7 && (b.pos.x < PX - 2.2 || b.speed < 0.8)))) this.penaltyDone(false);
    } else if (g.phase === 'result' && g.t > 1.7) {
      if (won() !== null) { g.phase = 'over'; g.t = 0; this.finish(won()!); } else { g.phase = 'rival'; g.t = 0; g.rivalDone = false; }
    } else if (g.phase === 'rival') {
      if (!g.rivalDone && g.t > 1) {
        const inside = Math.random() < 0.72;
        g.them.push(inside); g.rivalDone = true;
        this.sound.crowd(...this.at(0, 5, GZ), inside ? 'clap' : 'ooh', 0.6);
      }
      if (g.t > 2) {
        if (won() !== null) { g.phase = 'over'; g.t = 0; this.finish(won()!); }
        else {
          g.phase = 'aim'; g.t = 0; this.tee();
          if (this.toBall() < 0.6) this.stand(PX - SPOT - 1.7, GZ + 0.35, Math.PI / 2);
          this.sound.referee(...this.at(4, 1.6, GZ), [0.25]);
          if (g.you.length === 5) this.hud.say('突然死亡', '谁先领先谁赢');
        }
      }
    } else if (g.phase === 'over' && g.t > 4) { this.pk = null; this.hud.clear(); this.ball.place(PX - SPOT, 1, GZ); this.keeper.reset(); this.keeper.skill = 0.5; return; }
    this.hud.pk(g);
  }

  private finish(win: boolean): void {
    const st = this.host.store, g = this.pk!, score = `${g.you.filter(Boolean).length} : ${g.them.filter(Boolean).length}`;
    this.sound.referee(...this.at(4, 1.6, GZ), [0.25, 0.25, 0.7]);
    if (win) {
      const streak = st.add('foot.pk.streak');
      st.add('foot.pk.wins');
      if (streak > st.get('foot.pk.best')) st.set('foot.pk.best', streak);
      this.hud.say('你赢了！', `${score} · 连胜 ${streak} 场`, GREEN);
      this.celebrate(0, true);
    } else { st.set('foot.pk.streak', 0); this.hud.say('惜败', `${score} · 再来一场吧`, AMBER); this.sound.crowd(...this.at(0, 5, GZ), 'clap', 0.8); }
  }

  private runTargets(dt: number): void {
    const g = this.tg!;
    if (g.ready > 0) {
      const was = Math.ceil(g.ready - 0.4); g.ready -= dt;
      if (g.ready <= 0) this.sound.referee(...this.at(-6, 1.6, GZ), [0.45]); else if (Math.ceil(g.ready - 0.4) !== was && was <= 2) this.sound.ding(...this.at(-10, 2, GZ), 0.8, 0.7);
    } else {
      const was = Math.ceil(g.left);
      g.left -= dt;
      if (Math.ceil(g.left) !== was && g.left < 5 && g.left > 0) this.sound.ding(...this.at(-10, 2, GZ), 1.2, 0.7);
    }
    g.away = this.playing ? 0 : g.away + dt;
    if (g.away > 4) { this.quit('退出限时打靶'); return; }
    // a new ball as soon as the last one is spent
    if (g.supply >= 0 && (g.supply -= dt) < 0) {
      const a = (Math.random() - 0.5) * 1.5, r = 5.4 + Math.random() * 2;
      this.ball.place(-PX + Math.cos(a) * r, 1.1, GZ + Math.sin(a) * r);
      this.owned = false; this.cool = 0;
      this.sound.ding(...this.at(this.ball.pos.x, 1, this.ball.pos.z), 1.5, 0.35);
    }
    if (g.left <= 0) {
      const st = this.host.store, record = g.score > g.best;
      if (record) st.set('foot.target.best', g.score);
      this.tg = null; this.targets.stop(); this.hud.clear();
      this.sound.referee(...this.at(-6, 1.6, GZ), [0.3, 0.8]);
      this.hud.say(`${g.score} 分`, record && g.score ? `新纪录！打中 ${g.hits} 个靶子` : `打中 ${g.hits} 个靶子 · 最高 ${Math.max(g.best, g.score)} 分`, record && g.score ? GREEN : '#fff');
      this.show({ kind: 'flash', big: `${g.score} 分`, small: record && g.score ? '新 纪 录' : '时间到', color: record && g.score ? GREEN : AMBER }, 5);
      if (record && g.score) this.celebrate(-1, false); else this.sound.crowd(...this.at(0, 5, GZ), 'clap', 0.8);
      if (this.ball.goal) this.ball.place(0, 1.2, GZ);
      return;
    }
    this.hud.target({ left: Math.max(0, Math.ceil(g.left)), score: g.score, combo: g.combo });
  }

  // ---------------------------------------------------------------- things that happen to the ball
  private at(x: number, y: number, z: number): [number, number, number] { return [x + this.origin.x, y + this.origin.y, z + this.origin.z]; }

  private struck(what: string, speed: number, n: THREE.Vector3): void {
    const at = this.at(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);
    if (what === 'floor') { if (speed > 0.8) this.sound.bounce(...at, speed); }
    else if (what === 'board' || what === 'roof') { if (speed > 1) this.sound.board(...at, speed); }
    else if (what === 'post') { this.sound.post(...at, speed); if (speed > 7) this.sound.crowd(...this.at(0, 5, GZ), 'ooh', 0.8); }
    else if (what === 'body') this.sound.kick(...at, Math.min(1, speed / 26));
    else if (speed > 1) {
      this.sound.net(...at, speed);
      // the way the ball was going: against the surface it met
      if (what === 'goalnet') this.nets[this.ball.goal > 0 ? 1 : 0]?.hit(this.ball.pos, this.v.copy(n).multiplyScalar(-speed));
    }
  }

  private scored(side: number, speed: number): void {
    const kmh = Math.round(speed * 3.6);
    if (this.tg) return;
    if (this.pk) {
      if (this.pk.phase === 'flight') { this.penaltyDone(true); this.hud.say('进了！', `球速 ${kmh} 公里/小时`, GREEN); this.celebrate(side, false); }
      return;
    }
    this.goalT = 0; this.owned = false;
    this.goalsToday++;
    this.host.store.add('foot.goals');
    if (speed > this.host.store.get('foot.fastest')) this.host.store.set('foot.fastest', Math.round(speed * 10) / 10);
    this.hud.say('进球！', `球速 ${kmh} 公里/小时`, GREEN);
    this.show({ kind: 'flash', big: '进 球 ！', small: `${kmh} 公里/小时`, color: GREEN }, 3.5);
    this.celebrate(side, false);
  }

  private saved(speed: number): void {
    if (speed < 7) return;
    this.sound.crowd(...this.at(0, 5, GZ), 'ooh', 0.9);
    if (!this.tg) this.hud.say('扑出去了！', '试试更偏的角度', AMBER);
    if (!this.pk) this.show({ kind: 'flash', big: '扑 救 ！', small: '守门员立功了', color: AMBER }, 2.4);
  }

  /** The goalkeeper plays a loose ball back towards the player. */
  private cleared(): void {
    const k = this.keeper.pos, to = this.w.set(this.playing ? this.me.x : 0, BALL, this.playing ? this.me.z : GZ);
    if (to.x > k.x - 2) to.x = k.x - 4;
    if (Math.hypot(this.ball.pos.x - k.x, this.ball.pos.z - k.z) < 1.4) { this.ball.aim(to, 9, this.ball.vel); this.sound.kick(...this.at(k.x, 0, k.z), 0.3); }
  }

  private celebrate(side: number, big: boolean): void {
    this.sound.crowd(...this.at(0, 5, GZ), 'cheer', big ? 1.2 : 1);
    this.cheerIn = 0.35;
    this.party = 6;
    this.confetti.visible = true;
    for (const b of this.bits) {
      const x = side ? side * (PX - 1.5 - Math.random() * 5) : (Math.random() - 0.5) * 20;
      b.p.set(x, 5.2 + Math.random() * 1.8, GZ + (Math.random() - 0.5) * 8);
      b.v.set((Math.random() - 0.5) * 2.4, 1.4 + Math.random() * 1.6, (Math.random() - 0.5) * 2.4);
      b.a = Math.random() * 6; b.w = 4 + Math.random() * 9; b.tilt = Math.random() * 3;
    }
  }

  private show(s: Screen, seconds: number): void { this.flash = { s, t: seconds }; }

  // ---------------------------------------------------------------- shooting
  /** Power 0..1 for how long the button has been down: up, and down again when held too long. */
  private get power(): number { const u = (Math.max(0, this.hold - TAP) / FILL) % 2; return u < 1 ? u : 2 - u; }

  /** Where the middle of the screen points on the boards or the goal line, at the height that this power gives. */
  private aim(power: number, out: THREE.Vector3): THREE.Vector3 {
    const cam = this.host.camera, d = cam.getWorldDirection(this.v), c = this.w.copy(cam.position).sub(this.origin);
    const l = Math.hypot(d.x, d.z) || 1, dx = d.x / l, dz = d.z / l;
    const tx = Math.abs(dx) < 1e-4 ? Infinity : ((dx > 0 ? PX : -PX) - c.x) / dx, tz = Math.abs(dz) < 1e-4 ? Infinity : ((dz > 0 ? PS : PN) - c.z) / dz;
    const t = Math.max(0, Math.min(tx, tz));
    out.set(THREE.MathUtils.clamp(c.x + dx * t, -PX, PX), TURF + BALL + power * 2.62, THREE.MathUtils.clamp(c.z + dz * t, PN, PS));
    // a thumb aims less finely than a mouse: shots just wide of a post are drawn inside it
    if (this.host.touch() && Math.abs(out.x) > PX - 0.01) { const o = out.z - GZ, a = Math.abs(o), max = GW / 2 - 0.22; if (a > max && a < max + 0.75) out.z = GZ + Math.sign(o) * max; }
    // the ball never leaves almost straight up
    if (Math.hypot(out.x - this.ball.pos.x, out.z - this.ball.pos.z) < 0.8) out.y = TURF + BALL;
    return out;
  }

  private release(): void {
    const tap = this.hold < TAP, power = tap ? 0 : this.power;
    this.hold = -1; this.hud.charge(null); this.reticle.visible = false;
    if (!this.inReach) return;
    const to = this.aim(tap ? 0 : power, new THREE.Vector3()), b = this.ball.pos;
    const penalty = !!this.pk, kick = !tap || penalty;
    const wild = kick ? 0.05 + 0.13 * power * power : 0.03, d = Math.hypot(to.x - b.x, to.z - b.z);
    const dir = new THREE.Vector3(to.x - b.x, 0, to.z - b.z);
    if (d < 0.35) dir.set(Math.sin(this.host.camYaw() + Math.PI), 0, Math.cos(this.host.camYaw() + Math.PI));
    dir.normalize();
    const off = (Math.random() - 0.5) * 2 * wild * Math.min(1.6, d / 8);
    to.x -= dir.z * off; to.z += dir.x * off; if (kick && power > 0.05) to.y += (Math.random() - 0.5) * wild * 1.4;
    this.strike = { t: 0, kick, to, speed: kick ? SLOW + (FAST - SLOW) * power : 9.5, dir, power: kick ? 0.4 + 0.6 * power : 0.22, done: false };
    this.owned = false;
    this.host.player.gesture(kick ? 'kick' : 'kickPass', (kick ? KICK.length : PASS.length) - 0.06);
    if (this.pk) { this.pk.phase = 'flight'; this.pk.t = -KICK.at.contact; this.keeper.shot(this.ball, this.ball.aim(to, this.strike.speed, this.v), true, KICK.at.contact); }
  }

  /** The step up to the ball and the moment of contact. */
  private runStrike(dt: number): void {
    const s = this.strike!, p = this.host.player, contact = (s.kick ? KICK : PASS).at.contact;
    s.t += dt;
    p.yaw += Math.atan2(Math.sin(Math.atan2(s.dir.x, s.dir.z) - p.yaw), Math.cos(Math.atan2(s.dir.x, s.dir.z) - p.yaw)) * (1 - Math.exp(-dt * 20));
    if (!s.done) {
      // the ball ends up just ahead of the right foot
      const x = this.ball.pos.x - s.dir.x * 0.6 - s.dir.z * -0.1, z = this.ball.pos.z - s.dir.z * 0.6 - s.dir.x * 0.1;
      const k = 1 - Math.exp(-dt * 13), nx = p.pos.x + (x + this.origin.x - p.pos.x) * k, nz = p.pos.z + (z + this.origin.z - p.pos.z) * k;
      if (!this.host.world.blocked(nx, nz, 0.3, p.pos.y)) { p.pos.x = nx; p.pos.z = nz; }
      this.ball.vel.x *= 0.8; this.ball.vel.z *= 0.8;
      if (s.t >= contact) {
        s.done = true;
        this.ball.aim(s.to, s.speed, this.ball.vel);
        this.ball.curl = s.kick ? (Math.random() - 0.5) * 0.12 * s.power : 0;
        this.sound.kick(...this.at(this.ball.pos.x, 0.2, this.ball.pos.z), s.power);
        this.cool = 0.55;
        if (!this.pk) this.keeper.shot(this.ball, this.ball.vel);
        if (this.tg) this.tg.supply = 1.35;
      }
    }
    if (s.t > (s.kick ? KICK.length : PASS.length)) this.strike = null;
  }

  // ---------------------------------------------------------------- the ball at the player's feet
  private dribble(dt: number): void {
    const p = this.host.player, b = this.ball, speed = Math.hypot(p.vel.x, p.vel.z), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    const was = this.stride;
    this.stride += (speed * dt) / 1.7;
    if (speed > 0.8 && Math.floor(this.stride) !== Math.floor(was)) this.sound.kick(...this.at(b.pos.x, 0.1, b.pos.z), 0.05);
    // pushed ahead with every other step, then caught up with
    const u = this.stride % 1, ahead = 0.5 + Math.min(0.32, speed * 0.05) + Math.min(0.4, speed * 0.05) * Math.sin(Math.PI * Math.min(1, u * 1.15));
    let x = this.me.x + fx * ahead - fz * 0.09, z = this.me.z + fz * ahead + fx * 0.09;
    x = THREE.MathUtils.clamp(x, -PX + BALL, PX - BALL); z = THREE.MathUtils.clamp(z, PN + BALL, PS - BALL);
    const ox = b.pos.x, oz = b.pos.z, k = 1 - Math.exp(-dt * 15);
    b.pos.x += p.vel.x * dt; b.pos.z += p.vel.z * dt;            // along with the player, then towards where it should be
    b.pos.x += (x - b.pos.x) * k; b.pos.z += (z - b.pos.z) * k;
    // round the player, not through the legs
    let dx = b.pos.x - this.me.x, dz = b.pos.z - this.me.z;
    const d = Math.hypot(dx, dz) || 1e-3;
    if (d < 0.4) { dx /= d; dz /= d; b.pos.x = THREE.MathUtils.clamp(this.me.x + dx * 0.4, -PX + BALL, PX - BALL); b.pos.z = THREE.MathUtils.clamp(this.me.z + dz * 0.4, PN + BALL, PS - BALL); }
    b.vel.y -= 9.8 * dt; b.pos.y = Math.max(TURF + BALL, b.pos.y + b.vel.y * dt);
    if (b.pos.y <= TURF + BALL) b.vel.y = 0;
    b.roll(b.pos.x - ox, b.pos.z - oz);
    b.vel.x = p.vel.x; b.vel.z = p.vel.z;
    if (d > 1.7 || !this.playing) { this.owned = false; this.cool = 0.3; }
  }

  /** The loose ball meets the player: taken if it comes gently, bouncing off if not. */
  private meet(): void {
    const b = this.ball, p = this.host.player, d = this.toBall();
    if (b.goal || !this.villa?.ready) return;
    const rel = Math.hypot(b.vel.x - p.vel.x, b.vel.z - p.vel.z), height = b.pos.y - this.me.y;
    const locked = !!this.pk;
    if (!locked && this.cool <= 0 && this.playing && !p.busy && d < 0.85 && height < 0.75 && rel < 12) { this.owned = true; this.stride = 0; this.host.putAway(); return; }
    const r = 0.27 + BALL;
    if (d < r && height > -0.1 && height < 1.7 && d > 1e-3) {
      const nx = (b.pos.x - this.me.x) / d, nz = (b.pos.z - this.me.z) / d;
      if (locked && this.pk!.phase === 'aim') { p.pos.x -= nx * (r - d); p.pos.z -= nz * (r - d); return; }        // the ball on the spot stays put
      b.pos.x += nx * (r - d); b.pos.z += nz * (r - d);
      this.v.set(p.vel.x, 0, p.vel.z);
      b.vel.sub(this.v); b.reflect(this.w.set(nx, 0, nz), 0.4, 0.8, 'body'); b.vel.add(this.v);
    }
  }

  // ---------------------------------------------------------------- once a frame, after the player has moved
  /** `input` is null while a menu is open. */
  update(dt: number, time: number, input: Input | null): void {
    const villa = this.villa, p = this.host.player;
    if (!villa?.ready) return;
    this.me.copy(p.pos).sub(this.origin);
    const near = Math.hypot(this.me.x, this.me.z) < 60, inside = villa.indoors(this.me);
    this.keeper.character.root.visible = Math.hypot(this.me.x, this.me.z) < 75;      // behind the glass, and from further off only a few pixels tall
    if (inside !== this.wasIn) {
      this.wasIn = inside;
      if (!inside && (this.pk || this.tg)) this.quit('比赛结束');
      if (!inside) { this.hold = -1; this.hud.charge(null); this.reticle.visible = false; this.owned = false; }
    }
    if (!near) return;
    dt = Math.min(dt, 0.1);
    const cam = this.host.camera.position;
    this.sound.listen(cam.x, cam.y, cam.z, this.host.camYaw());
    this.cool = Math.max(0, this.cool - dt);

    // ---- the button
    if (input) {
      const down = input.down('KeyF') || input.down('Mouse0'), hit = input.hit('KeyF') || input.hit('Mouse0');
      if (this.hold < 0 && hit && this.inReach && !(this.tg && this.tg.ready > 0)) { this.hold = 0; this.host.putAway(); }
      if (this.hold >= 0) {
        this.hold += dt;
        if (!this.inReach) { this.hold = -1; this.hud.charge(null); this.reticle.visible = false; }
        else if (!down) this.release();
      }
    } else if (this.hold >= 0) { this.hold = -1; this.hud.charge(null); this.reticle.visible = false; }
    if (this.hold > TAP) {
      const at = this.aim(this.power, this.reticle.position), end = Math.abs(at.x) > PX - 0.01;
      this.hud.charge(this.power);
      this.reticle.visible = true;
      this.reticle.rotation.y = end ? -Math.sign(at.x) * Math.PI / 2 : at.z > 0 ? Math.PI : 0;
      this.reticleMat.color.set(end && Math.abs(at.z - GZ) < GW / 2 - 0.05 && at.y < GH - 0.08 ? 0x59f0a8 : 0xffa24a);
    }

    // ---- the ball
    const b = this.ball;
    this.before.copy(b.pos);
    if (this.strike) this.runStrike(dt);
    if (this.owned) this.dribble(dt);
    else if (!(this.pk && this.pk.phase === 'aim')) b.update(dt);
    if (!this.owned && !this.strike) this.meet();
    const got = this.tg && this.targets.hit(this.before, b.pos);
    if (got && this.tg) {
      const g = this.tg;
      g.combo++; g.hits++;
      const pts = got.points * Math.min(3, g.combo);
      g.score += pts; g.supply = Math.min(g.supply < 0 ? 0.8 : g.supply, 0.8);
      this.hud.say(`+${pts}`, g.combo > 1 ? `连中 ${g.combo} 次` : '', got.points === 50 ? RED : AMBER);
      this.sound.ding(...this.at(b.pos.x, b.pos.y, b.pos.z), 1 + Math.min(4, g.combo) * 0.16, 1.1); this.sound.board(...this.at(b.pos.x, b.pos.y, b.pos.z), 9);
      b.vel.multiplyScalar(0.45);
    } else if (this.tg && this.tg.supply >= 0 && this.tg.supply < 0.45 && !got && this.tg.combo > 0 && this.before.x > -PX && b.pos.x > -PX) this.tg.combo = 0;

    // ---- games, or free play
    if (this.pk) this.runShootout(dt);
    else if (this.tg) this.runTargets(dt);
    else {
      if (this.goalT >= 0 && (this.goalT += dt) > 2.4) { this.goalT = -1; this.ball.place(0, 1.4, GZ); this.cool = 0; }
      // out of play, or stuck somewhere: a new ball drops onto the centre spot
      const lost = !this.owned && this.goalT < 0 && (!onPitch(b.pos.x, b.pos.z) || b.goal !== 0);
      this.lostT = lost ? this.lostT + dt : 0;
      if (this.lostT > 4) { this.lostT = 0; this.ball.place(0, 1.4, GZ); }
    }

    // ---- the goalkeeper
    this.keeper.update(dt, b, !this.tg && (onPitch(this.me.x, this.me.z, -2) || !b.resting));
    if (Math.abs(this.me.y) < 0.5 && this.keeper.push(this.me.x, this.me.z, this.push)) {
      const nx = p.pos.x + this.push.x, nz = p.pos.z + this.push.z;
      if (!this.host.world.blocked(nx, nz, 0.3, p.pos.y)) { p.pos.x = nx; p.pos.z = nz; }
    }
    { const l = this.v.copy(this.keeper.pos); l.y += 1.1;
      const s = villa.lampAt(l, this.lamp) * villa.light.uniforms.uLampOn.value;
      this.keeper.light(this.lamp.multiplyScalar(Math.min(1, s * 0.32))); }

    // ---- a goal: the player jumps for joy once the kick is over
    if (this.cheerIn >= 0 && (this.cheerIn -= dt) < 0 && !this.strike && !p.busy && p.state === 'ground' && Math.hypot(p.vel.x, p.vel.z) < 1 && inside) p.gesture('goalCheer', CHEER.length - 0.05);

    this.targets.update(dt, time);
    for (const n of this.nets) n.update(dt);
    this.runConfetti(dt);
    this.draw(dt);
  }

  private runConfetti(dt: number): void {
    if (this.party <= 0) return;
    this.party -= dt;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
    this.bits.forEach((b, i) => {
      b.v.y = Math.max(-1.1, b.v.y - 5 * dt); b.v.x *= 1 - 0.8 * dt; b.v.z *= 1 - 0.8 * dt;
      const ground = floorAt(b.p.x, b.p.z, b.p.y) + 0.012;
      if (b.p.y > ground) { b.a += b.w * dt; b.p.addScaledVector(b.v, dt); b.p.x += Math.sin(b.a * 0.7) * 0.6 * dt; if (b.p.y < ground) b.p.y = ground; }
      const flat = b.p.y <= ground + 1e-4;
      m.compose(b.p, q.setFromEuler(e.set(flat ? -Math.PI / 2 : b.a, b.tilt, flat ? 0 : b.a * 0.6)), one.setScalar(Math.min(1, Math.max(0, this.party))));
      this.confetti.setMatrixAt(i, m);
    });
    this.confetti.instanceMatrix.needsUpdate = true;
    if (this.party <= 0) this.confetti.visible = false;
  }

  private draw(dt: number): void {
    const b = this.ball, k = this.keeper;
    this.ballMesh.position.copy(b.pos); this.ballMesh.quaternion.copy(b.quat);
    const blob = (m: THREE.Mesh, x: number, z: number, y: number, size: number, dark: number) => {
      const g = floorAt(x, z, y), h = Math.max(0, y - g), s = size * (1 + h * 0.35);
      m.position.set(x, g + 0.012, z); m.scale.set(s, 1, s);
      (m.material as THREE.MeshBasicMaterial).opacity = dark / (1 + h * 1.6);
    };
    blob(this.shadows[0], b.pos.x, b.pos.z, b.pos.y - BALL, 0.6, 0.85);
    blob(this.shadows[1], k.middle.x, k.middle.z, TURF, k.down ? 1.5 : 1.15, 0.7);
    const me = Math.abs(this.me.y) < 0.6 && onPitch(this.me.x, this.me.z);
    if (me) blob(this.shadows[2], this.me.x, this.me.z, this.me.y, 1.05, 0.7); else (this.shadows[2].material as THREE.MeshBasicMaterial).opacity = 0;

    if (this.flash && (this.flash.t -= dt) <= 0) this.flash = null;
    const st = this.host.store;
    if (this.pk) {
      const g = this.pk, last = (m: Marks) => m[m.length - 1];
      const line = g.phase === 'aim' ? `第 ${g.you.length + 1} 脚 · 请射门` : g.phase === 'flight' ? '……' : g.phase === 'result' ? (last(g.you) ? '球进了！' : '没进') : g.phase === 'rival' ? (g.rivalDone ? (last(g.them) ? '海鸥队 罚进' : '海鸥队 罚丢了！') : '海鸥队 罚球中…') : g.you.filter(Boolean).length > g.them.filter(Boolean).length ? '你赢了！' : '海鸥队获胜';
      this.led.show({ kind: 'pk', you: [...g.you], them: [...g.them], line });
    } else if (this.flash) this.led.show(this.flash.s);
    else if (this.tg) this.led.show({ kind: 'target', left: Math.max(0, Math.ceil(this.tg.left)), score: this.tg.score, line: this.tg.combo > 1 ? `连中 ×${this.tg.combo}` : `纪录 ${this.tg.best} 分`, best: this.tg.best });
    else { const w = st.get('foot.pk.best'), t = st.get('foot.target.best'); this.led.show({ kind: 'idle', clock: this.host.clock(), goals: this.goalsToday, best: w ? `连胜 ${w}` : t ? `${t} 分` : '等你来创' }); }
  }
}
