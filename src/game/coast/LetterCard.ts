import './coast.css';
import type { Letter } from './letters';

const ART: Record<Letter['art'], string> = {
  whale: '<path d="M4 25c4-11 21-14 31-7 4 3 8 2 11-2 1 6-2 11-7 12-5 5-28 7-35-3zM46 16c-1-3-4-5-7-5M46 16c1-3 4-5 8-5M13 24h.1M18 11c0-3-2-4-4-4M18 11c0-3 2-4 4-4"/>',
  lamp: '<path d="M22 38l3-24h10l3 24zM24 14l6-7 6 7zM24 22h12M23 30h14M12 12l6 1M11 20l7-2M48 12l-6 1M49 20l-7-2M8 38h44"/>',
  shell: '<path d="M30 37C14 33 10 20 17 12c8-7 19-7 26 0 7 8 3 21-13 25zM30 37V8M30 37L20 10M30 37l10-27M30 37L14 17M30 37l16-20M25 37h10"/>',
  boat: '<path d="M8 28h44l-7 9H15zM29 28V6l17 18H29M25 12v12H13z"/>',
  star: '<path d="M20 8l3 8 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1zM44 8v7M40.500 11.500h7M47 26v6M44 29h6M38 34h.1"/>',
  cat: '<path d="M14 36c-3-10 0-17 5-20l-1-9 7 6c3-1 7-1 10 0l7-6-1 9c5 3 8 10 5 20zM24 23h.1M36 23h.1M28 28l2 2 2-2M10 27l9 1M50 27l-9 1M46 36c8 0 9-7 5-10"/>',
};

/** The letter out of the bottle, unrolled over the picture: put it back into the sea, or keep it. */
export class LetterCard {
  isOpen = false;
  onOpen: () => void = () => {};
  onClose: () => void = () => {};
  private root = document.createElement('div');
  private page = document.createElement('div');
  private back: () => void = () => {};

  constructor(touch: boolean) {
    this.root.className = 'dl'; this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-label', '漂流瓶里的信');
    this.page.className = 'dl-page';
    const row = document.createElement('div'); row.className = 'dl-row';
    const button = (text: string, key: string, cls: string, act: () => void) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = `dl-btn ${cls}`; b.innerHTML = touch ? text : `${text}<b class="key small">${key}</b>`;
      b.addEventListener('click', act); row.append(b);
    };
    button('放回大海', 'E', 'main', () => this.send());
    button('收起来', 'Esc', '', () => this.close());
    this.root.append(this.page, row);
    document.body.append(this.root);
    this.root.addEventListener('click', (e) => { if (e.target === this.root) this.close(); });
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      e.stopPropagation();
      if (e.repeat || e.code === 'Tab' || e.code === 'Enter' || e.code === 'Space') return;
      e.preventDefault();
      if (e.code === 'KeyE') this.send(); else if (e.code === 'Escape') this.close();
    }, true);
  }

  /** `back`: it goes into the sea again. */
  open(letter: Letter, back: () => void): void {
    const line = (tag: string, cls: string, text: string) => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
    const foot = line('div', 'dl-foot', '');
    foot.innerHTML = `<svg viewBox="0 0 60 44" aria-hidden="true">${ART[letter.art]}</svg>`;
    foot.append(line('span', 'dl-by', letter.by));
    this.page.replaceChildren(line('h2', 'dl-to', letter.to), ...letter.text.map((t) => line('p', 'dl-text', t)), foot);
    this.back = back; this.isOpen = true;
    this.root.classList.add('open'); document.documentElement.classList.add('talking');
    this.onOpen();
  }

  private send(): void { const back = this.back; this.close(); back(); }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.root.classList.remove('open'); document.documentElement.classList.remove('talking');
    this.onClose();
  }
}
