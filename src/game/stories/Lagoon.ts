import * as THREE from 'three';
import type { Chip } from '../../ui/TalkPanel';
import type { Album, Photo } from '../photo/Album';
import { Keepsake } from '../npc/keepsake';
import type { Progress, Story, StoryCtx } from './kit';
import { Oils } from './oils';
import type { Stories } from './Stories';
import { LAGOON, LIGHTS, type Light } from './tales';

/** how many kinds of light she needs */
const ENOUGH = 3;
/** places on the water: a photo has the lagoon in it when some of them are in the picture and nothing is in front */
const WATER = [[-352, 262], [-368, 246], [-384, 276], [-402, 252], [-420, 284], [-438, 258], [-398, 306], [-372, 300]].map(([x, z]) => new THREE.Vector3(x, 0.2, z));
/** of the photos she was shown she paints the rarest */
const RARE: Light[] = ['rainbow', 'glow', 'dusk', 'dawn', 'mist', 'rain', 'night', 'cloudy'];
const P = new THREE.Vector3(), D = new THREE.Vector3();

/** 米朵 sees the lagoon by day only. The player photographs it in other lights, and she paints one of them. */
export class Lagoon implements Story {
  readonly id = 'lagoon';
  readonly first = 'shoot';
  private newest = '';
  private oils: Oils | null = null;
  private picture: Keepsake<string>;
  private busy = false;

  constructor(private ctx: StoryCtx, private all: Stories, private album: Album, persist: boolean, private give: (picture: HTMLCanvasElement) => void) {
    this.picture = new Keepsake('island.miduo.v1', persist);
    void album.ready.then(() => { this.newest = album.list[0]?.id ?? ''; album.onChange(() => this.taken()); });
  }

  // ---------------------------------------------------------------- photos
  /** A photo has come into the album: is it one for her? */
  private taken(): void {
    const photo = this.album.list[0], p = this.all.of(this.id);
    if (!photo || photo.id === this.newest) return;
    this.newest = photo.id;
    if (!p || p.aside || p.step !== 'shoot' || !this.inView()) return;
    const light = this.lightOf(photo), known = p.got.includes(light) || (p.shots ?? []).some((s) => s.startsWith(`${light}:`));
    (p.shots ??= []).push(`${light}:${photo.id}`);
    this.all.keep();
    if (light !== 'day' && !known) this.ctx.notify('这种光，米朵一定没见过');
  }
  private inView(): boolean {
    const cam = this.ctx.camera;
    cam.updateMatrixWorld();
    let n = 0;
    for (const w of WATER) {
      P.copy(w).project(cam);
      const far = D.subVectors(w, cam.position).length();
      if (P.z < 1 && Math.abs(P.x) < 0.95 && Math.abs(P.y) < 0.95 && far < 330 && this.ctx.world.sight(cam.position, D.divideScalar(far), far) > far - 6) n++;
    }
    return n >= 2;
  }
  private lightOf({ weather, hour }: Photo): Light {
    if (weather === 'rainbow' || weather === 'glow' || weather === 'mist') return weather;
    if (weather === 'shower' || weather === 'storm') return 'rain';
    if (hour < 4.6 || hour >= 19.2) return 'night';
    if (hour < 7) return 'dawn';
    if (hour >= 16.9) return 'dusk';
    return weather === 'cloudy' ? 'cloudy' : 'day';
  }

  // ---------------------------------------------------------------- with her
  chips(who: string, p: Progress): Chip[] {
    if (who !== 'miduo') return [];
    if (p.step === 'shoot' && p.shots?.length) return [{ kind: 'do', text: LAGOON.show, act: () => this.show(p) }];
    if (p.step === 'paint' && this.ripe(p)) return [{ kind: 'do', text: LAGOON.ready, act: () => {
      const c = document.createElement('canvas');
      this.load(c, () => { const small = document.createElement('canvas'); small.width = c.width; small.height = c.height; small.getContext('2d')!.drawImage(c, 0, 0); this.ctx.print.show(small, '泻湖 · 米朵', 14); this.give(c); });
      this.ctx.npcs.sitting.show(null);
      this.all.finish(this.id);
      this.ctx.tell(LAGOON.ready, LAGOON.done);
    } }];
    return [];
  }

  private show(p: Progress): void {
    const shots = p.shots!, fresh = shots.find((s) => { const l = s.split(':')[0] as Light; return l !== 'day' && !p.got.includes(l); }) ?? shots[shots.length - 1];
    const [light, id] = fresh.split(':') as [Light, string], photo = this.album.list.find((x) => x.id === id), again = p.got.includes(light);
    shots.splice(shots.indexOf(fresh), 1);
    if (light === 'day') p.shots = shots.filter((s) => !s.startsWith('day:'));          // the others of these would tell her nothing either
    if (photo) { const img = new Image(); img.src = this.album.thumb(photo); this.ctx.print.show(img, LIGHTS[light].name); }
    let line = again ? LAGOON.again : LIGHTS[light].line;
    if (light !== 'day' && !again) {
      p.got.push(light);
      if (!p.mark || RARE.indexOf(light) < RARE.indexOf(p.mark.split(':')[0] as Light)) p.mark = fresh;
      if (p.got.length >= ENOUGH) { line += `|${LAGOON.full}`; this.all.to(this.id, 'paint'); this.mix(p); }
    }
    this.all.keep();
    this.ctx.tell(`${LAGOON.show}。`, line);
  }

  // ---------------------------------------------------------------- her picture
  /** A night has gone by, and she has had the time for it. */
  private ripe(p: Progress): boolean { return this.ctx.weather.day > p.day && this.ctx.hour() > 6.4 && !!this.picture.value; }

  private mix(p: Progress): void {
    if (this.busy || this.oils) return;
    this.busy = true;
    void (async () => {
      const file = p.mark ? await this.album.file(p.mark.split(':')[1]).catch(() => null) : null;
      let from: CanvasImageSource, w: number, h: number;
      if (file) { const b = await createImageBitmap(file); from = b; w = b.width; h = b.height; } else { const c = this.ctx.npcs.sitting.easel.image as HTMLCanvasElement; from = c; w = c.width; h = c.height; }
      this.oils = new Oils(from, w, h, document.createElement('canvas'));
    })().catch((e) => console.warn('[tales] no picture', e)).finally(() => { this.busy = false; });
  }
  private load(into: HTMLCanvasElement, then: () => void): void {
    const src = this.picture.value;
    if (!src) return;
    const img = new Image();
    img.onload = () => { into.width = img.width; into.height = img.height; into.getContext('2d')!.drawImage(img, 0, 0); then(); };
    img.src = src;
  }

  private shown = false;
  update(_dt: number, p: Progress): void {
    if (p.step !== 'paint') return;
    if (!this.picture.value) {
      if (!this.oils) { this.mix(p); return; }
      if (this.oils.paint(260)) { this.picture.keep(this.oils.canvas.toDataURL('image/jpeg', 0.86)); this.oils = null; }
      return;
    }
    // in the morning it stands on her easel
    if (!this.shown && this.ripe(p)) { this.shown = true; const c = document.createElement('canvas'); this.load(c, () => { if (p.step === 'paint') this.ctx.npcs.sitting.show(c); }); }
  }
  after(): void { const c = document.createElement('canvas'); this.load(c, () => this.give(c)); }

  note(p: Progress): { text: string; at?: { name: string; x: number; z: number } } {
    const at = { name: '翡翠泻湖', x: -334, z: 240 };
    if (p.step === 'paint') return { text: this.ripe(p) ? '米朵画了一整晚。该去泻湖边看看她画好了没有。' : '三种光都给米朵看过了。她今晚要画画，明天再去找她。', at };
    const seen = p.got.map((l) => LIGHTS[l as Light].name).join('、');
    return { text: `米朵只见过白天的泻湖。清晨、黄昏、夜里、下雨、起雾……碰上了，就替她拍一张。${seen ? `已经给她看过${seen}的。` : ''}${p.shots?.length ? '相机里有新拍的，还没拿给她。' : ''}`, at };
  }
  past(): string { return '米朵把我看见的泻湖画了下来，送给了我。她说，看见的人才留得住。'; }
}
