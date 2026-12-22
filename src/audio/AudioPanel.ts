import './audio.css';
import type { Bus } from './AudioEngine';
import type { AudioSystem } from './index';

const ROWS: [Bus, string][] = [['master', '总音量'], ['music', '音乐'], ['ambience', '环境'], ['sfx', '音效'], ['voice', '说话声']];

const ICON = `
  <svg class="on" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="currentColor"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18 6.5a7.8 7.8 0 0 1 0 11"/></svg>
  <svg class="off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>`;

/** The speaker button in the corner: click for volume sliders, N to mute. */
export class AudioPanel {
  private root: HTMLElement;
  private tip: HTMLElement;
  private tipTimer = 0;
  private inputs = new Map<Bus, { input: HTMLInputElement; out: HTMLOutputElement }>();

  constructor(private audio: AudioSystem) {
    const root = document.createElement('div');
    root.id = 'audio-ui';
    root.innerHTML = `
      <div class="audio-panel" role="dialog" aria-label="声音设置">
        <div class="audio-title"><span>声音</span><button type="button" class="audio-mute" aria-pressed="false">静音 <span class="key small">N</span></button></div>
        ${ROWS.map(([bus, label]) => `<label class="audio-row"><span>${label}</span><input type="range" min="0" max="100" step="1" data-bus="${bus}" aria-label="${label}" /><output></output></label>`).join('')}
        <div class="audio-track"><span class="name"></span><button type="button" class="audio-skip">换一首</button></div>
      </div>
      <div class="audio-tip"></div>
      <button type="button" class="audio-btn" aria-label="声音设置" aria-expanded="false" title="声音（N 静音）">${ICON}</button>`;
    document.body.appendChild(root);
    this.root = root;
    this.tip = root.querySelector('.audio-tip')!;
    if (new URLSearchParams(location.search).has('nohud')) root.classList.add('hidden');

    const btn = root.querySelector<HTMLButtonElement>('.audio-btn')!;
    const setOpen = (open: boolean) => { root.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); };
    btn.addEventListener('click', () => { audio.unlock(); setOpen(!root.classList.contains('open')); audio.play('click', { volume: 0.5 }); });
    // clicking back into the game closes the panel
    window.addEventListener('pointerdown', (e) => { if (!root.contains(e.target as Node)) setOpen(false); });
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyN') { const m = audio.toggleMute(); this.flash(m ? '已静音' : '声音已打开'); }
      else if (e.code === 'Escape') setOpen(false);
    });

    for (const input of root.querySelectorAll<HTMLInputElement>('input[type=range]')) {
      const bus = input.dataset.bus as Bus;
      this.inputs.set(bus, { input, out: input.parentElement!.querySelector('output')! });
      input.addEventListener('input', () => { audio.unlock(); if (audio.settings.muted) audio.setMuted(false); audio.setVolume(bus, Number(input.value) / 100); });
      input.addEventListener('change', () => { if (bus !== 'music') audio.play('pop', { volume: 0.5, bus: bus === 'ambience' || bus === 'voice' ? bus : 'sfx' }); });
    }
    root.querySelector('.audio-mute')!.addEventListener('click', () => { audio.unlock(); audio.toggleMute(); });
    const skip = root.querySelector<HTMLButtonElement>('.audio-skip')!;
    skip.addEventListener('click', () => { audio.unlock(); audio.skipTrack(); });
    const name = root.querySelector<HTMLElement>('.audio-track .name')!;
    const showTrack = (playing: string) => {
      // title on one line, composer under it: the credit the music's licence asks for stays readable
      const [title, by] = playing.split(' · ');
      name.textContent = title ? `♪ ${title}` : '♪ 音乐稍后响起';
      if (by) { const small = document.createElement('small'); small.textContent = by; name.appendChild(small); }
    };
    audio.music.onTrack(showTrack);
    showTrack(audio.music.nowPlaying);

    audio.onChange(() => this.sync());
    this.sync();
  }

  private sync(): void {
    const s = this.audio.settings;
    for (const [bus, { input, out }] of this.inputs) {
      const v = Math.round(s[bus] * 100);
      if (Number(input.value) !== v) input.value = String(v);
      input.style.setProperty('--fill', `${v}%`);
      out.textContent = String(v);
    }
    this.root.classList.toggle('muted', s.muted);
    this.root.querySelector('.audio-mute')!.setAttribute('aria-pressed', String(s.muted));
  }

  private flash(text: string): void {
    this.tip.textContent = text;
    this.tip.classList.add('show');
    clearTimeout(this.tipTimer);
    this.tipTimer = window.setTimeout(() => this.tip.classList.remove('show'), 1400);
  }
}
