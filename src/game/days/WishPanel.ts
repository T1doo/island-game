import './days.css';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const WORDS = ['平安', '好梦', '大家都好', '海阔天空', '天天开心', '早点回家', '风和日丽', '想去看雪'];
export const LONGEST = 8;

/** The strip of paper on which the words for a sky lantern are written: typed, or one of the ready ones. */
export class WishPanel {
  isOpen = false;
  onOpen: () => void = () => {};
  onClose: () => void = () => {};
  /** the words, or null when nothing was written */
  onDone: (text: string | null) => void = () => {};
  private root = el('div', 'dy-panel');
  private field = el('input', 'dy-field');
  private light = el('div', 'dy-light');
  private go = el('button', 'dy-btn main', '点亮这盏灯');

  constructor(touch: boolean) {
    const box = el('div', 'dy-card'), ready = el('div', 'dy-ready'), row = el('div', 'dy-row'), stop = el('button', 'dy-btn', '不写了');
    this.field.maxLength = LONGEST; this.field.placeholder = `写一句话，最多 ${LONGEST} 个字`; this.field.autocomplete = 'off'; this.field.spellcheck = false; this.field.enterKeyHint = 'done';
    for (const w of WORDS) { const b = el('button', 'dy-word', w); b.type = 'button'; b.addEventListener('click', () => { this.field.value = w; this.show(); }); ready.append(b); }
    this.go.type = stop.type = 'button';
    this.go.addEventListener('click', () => this.finish(this.field.value.trim() || null)); stop.addEventListener('click', () => this.finish(null));
    row.append(stop, this.go);
    box.append(el('h3', '', '在灯上写点什么'), this.field, ready, row);
    this.root.append(this.light, box);
    document.body.append(this.root);
    this.field.addEventListener('input', () => this.show());
    for (const type of ['pointerdown', 'touchstart', 'touchmove', 'mousedown', 'wheel'] as const) this.root.addEventListener(type, (e) => e.stopPropagation());
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen || /^F\d/.test(e.code)) return;
      e.stopImmediatePropagation();
      if (e.isComposing) return;
      if (e.code === 'Escape') { e.preventDefault(); this.finish(null); }
      else if (e.code === 'Enter' && this.field.value.trim()) { e.preventDefault(); this.finish(this.field.value.trim()); }
    }, true);
    window.addEventListener('keyup', (e) => { if (this.isOpen) e.stopImmediatePropagation(); }, true);
    this.touch = touch;
  }
  private touch: boolean;

  open(): void {
    if (this.isOpen) return;
    this.isOpen = true; this.field.value = ''; this.show();
    this.root.classList.add('open'); document.documentElement.classList.add('talking');
    this.onOpen();
    if (!this.touch) setTimeout(() => this.field.focus(), 60);       // on a phone the keyboard would hide the ready words
  }
  close(): void { if (this.isOpen) this.finish(null); }

  private finish(text: string | null): void {
    if (!this.isOpen) return;
    this.isOpen = false; this.field.blur();
    this.root.classList.remove('open'); document.documentElement.classList.remove('talking');
    this.onClose(); this.onDone(text);
  }
  private show(): void {
    const t = this.field.value.trim(), per = t.length > 4 ? Math.ceil(t.length / 2) : 4;
    this.light.replaceChildren(...(t.length > per ? [t.slice(0, per), t.slice(per)] : [t]).map((c) => el('span', '', c)));
    this.go.disabled = !t;
  }
}
