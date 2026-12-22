import type { AudioSystem, Bus } from '../audio';
import { button, group, range, row, toggle } from './Menu';

const BUSES: [Bus, string, string][] = [
  ['master', '总音量', ''], ['music', '音乐', '背景里的曲子。'], ['ambience', '环境', '海浪、风、鸟叫、篝火。'], ['sfx', '音效', '脚步、水花、拿到东西的声音。'], ['voice', '说话声', '岛上居民说话的声音。'],
];

/** The sound page of the handbook: the same volumes as the speaker button in the corner, with room to explain them. */
export class SoundPage {
  private host: HTMLElement | null = null;
  private sync: (() => void) | null = null;

  constructor(private audio: AudioSystem, private touch: () => boolean) {
    audio.onChange(() => { if (this.host?.isConnected && this.host.dataset.page === 'sound') this.sync?.(); });
    audio.music.onTrack(() => { if (this.host?.isConnected && this.host.dataset.page === 'sound') this.sync?.(); });
  }

  build(c: HTMLElement): void {
    const audio = this.audio;
    this.host = c;
    const vol = group(c, '音量');
    const sliders = BUSES.map(([bus, label, note]) => {
      const set = range(row(vol, label, note), {
        min: 0, max: 100, step: 1, value: Math.round(audio.settings[bus] * 100), show: (v) => String(v), label,
        onInput: (v) => { audio.unlock(); if (audio.settings.muted) audio.setMuted(false); audio.setVolume(bus, v / 100); },
        onChange: () => { if (bus !== 'music') audio.play('pop', { volume: 0.5, bus: bus === 'ambience' || bus === 'voice' ? bus : 'sfx' }); },
      });
      return [bus, set] as const;
    });
    const mute = toggle(row(vol, '静音', this.touch() ? '一下子关掉所有声音。' : '一下子关掉所有声音，游戏里按 N 也可以。'), audio.settings.muted, (on) => { audio.unlock(); audio.setMuted(on); }, '静音');

    const music = group(c, '音乐');
    const now = row(music, '♪', '白天是尤克里里和钢鼓的海岛小调，傍晚以后换成慢悠悠的。听腻了就换一首。');
    const title = now.parentElement!.querySelector('.menu-label')!.firstChild as Text;
    button(now, '换一首', () => { audio.unlock(); audio.skipTrack(); });

    this.sync = () => {
      const s = audio.settings;
      for (const [bus, set] of sliders) set(Math.round(s[bus] * 100));
      mute.classList.toggle('on', s.muted); mute.setAttribute('aria-checked', String(s.muted));
      vol.classList.toggle('muted', s.muted);
      title.data = audio.music.nowPlaying ? `♪ ${audio.music.nowPlaying}` : '♪ 音乐稍后响起';
    };
    this.sync();
  }
}
