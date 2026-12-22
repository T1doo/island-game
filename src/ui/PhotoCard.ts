import './summit.css';

const PIC = { w: 1200, h: 900 }, RIM = 62, FOOT = 190;
const HAND = '"Kaiti SC", STKaiti, KaiTi, "AR PL UKai CN", "LXGW WenKai", serif';
/** inside the Android app a page cannot put files into the gallery */
const IN_APP = !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();

/** What is written under a picture, how the file is called, and what else can be done with it: into the guest book, or on a postcard. */
export interface Print { words: string; file: string; then: 'book' | 'post' }

/** The countdown over the picture, the flash, and the instant photo that comes out: keep it as a file, paste it into the guest book or write a postcard with it, or try again. */
export class PhotoCard {
  isOpen = false;
  onOpen: () => void = () => {};
  onClose: () => void = () => {};
  onKeep: (small: string) => void = () => {};
  onLeave: () => void = () => {};
  onPost: () => void = () => {};
  private root = document.createElement('div');
  private number = document.createElement('div');
  private flash = document.createElement('div');
  private photo = document.createElement('canvas');
  private paste: HTMLButtonElement;
  private post: HTMLButtonElement;
  private saveBtn: HTMLButtonElement;
  private name = '';

  constructor(touch: boolean) {
    this.root.className = 'pc'; this.number.className = 'pc-count'; this.flash.className = 'pc-flash';
    this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-label', '刚拍的照片');
    this.number.setAttribute('aria-live', 'polite');
    this.photo.className = 'pc-photo'; this.photo.width = PIC.w + 2 * RIM; this.photo.height = PIC.h + RIM + FOOT;
    const row = document.createElement('div'); row.className = 'pc-row';
    const button = (text: string, key: string, cls: string, act: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.className = `pc-btn ${cls}`; b.innerHTML = touch ? text : `${text}<b class="key small">${key}</b>`; b.addEventListener('click', act); row.append(b); return b; };
    this.saveBtn = button('保存照片', 'F', 'main', () => { void this.save(); });
    this.saveBtn.hidden = IN_APP;
    this.paste = button('贴进留言簿', 'G', IN_APP ? 'main' : '', () => this.keep());
    this.post = button('写成明信片', 'G', IN_APP ? 'main' : '', () => this.write());
    button('再拍一张', 'R', '', () => this.close());
    button('收好', 'E', '', () => { this.close(); this.onLeave(); });
    this.root.append(this.photo, row);
    document.body.append(this.number, this.flash, this.root);
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      e.stopPropagation();
      if (e.repeat || e.code === 'Tab' || e.code === 'Enter') return;
      e.preventDefault();
      if (e.code === 'KeyF') void this.save(); else if (e.code === 'KeyG') { if (this.post.hidden) this.keep(); else this.write(); } else if (e.code === 'KeyR') this.close(); else if (e.code === 'KeyE' || e.code === 'Escape') { this.close(); this.onLeave(); }
    }, true);
  }

  /** The number that is counted down, or '' for none. */
  counting(text: string): void {
    this.number.textContent = text;
    this.number.classList.remove('on');
    if (text) { void this.number.offsetWidth; this.number.classList.add('on'); }
  }

  /** Print the middle of what is on `canvas`. Has to run in the same turn as the drawing. */
  show(canvas: HTMLCanvasElement, when: string, print: Print): void {
    const g = this.photo.getContext('2d')!, W = this.photo.width, H = this.photo.height;
    g.fillStyle = '#fbf8f0'; g.fillRect(0, 0, W, H);
    const k = Math.min(canvas.width / PIC.w, canvas.height / PIC.h), sw = PIC.w * k, sh = PIC.h * k;
    g.imageSmoothingQuality = 'high';
    g.drawImage(canvas, (canvas.width - sw) / 2, (canvas.height - sh) / 2, sw, sh, RIM, RIM, PIC.w, PIC.h);
    g.strokeStyle = 'rgba(40, 30, 20, 0.18)'; g.lineWidth = 2; g.strokeRect(RIM, RIM, PIC.w, PIC.h);
    g.fillStyle = '#3c3a44'; g.textBaseline = 'middle';
    g.font = `64px ${HAND}`; g.textAlign = 'left'; g.fillText(print.words, RIM + 10, RIM + PIC.h + FOOT * 0.5);
    g.font = `44px ${HAND}`; g.textAlign = 'right'; g.fillStyle = '#7c7568'; g.fillText(when, W - RIM - 10, RIM + PIC.h + FOOT * 0.52);
    this.name = `海岛-${print.file}-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.jpg`;
    this.paste.hidden = print.then !== 'book'; this.post.hidden = print.then !== 'post';
    this.paste.disabled = false; this.paste.classList.remove('done');
    this.flash.classList.remove('on'); void this.flash.offsetWidth; this.flash.classList.add('on');
    this.isOpen = true;
    this.photo.classList.remove('new'); void this.photo.offsetWidth; this.photo.classList.add('new');
    this.root.classList.add('open'); document.documentElement.classList.add('talking');
    this.onOpen();
  }

  private hide(): void { this.isOpen = false; this.root.classList.remove('open'); document.documentElement.classList.remove('talking'); }
  private close(): void {
    if (!this.isOpen) return;
    this.hide();
    this.onClose();
  }

  /** On to the postcard, which needs the mouse as well: it is not taken back in between. */
  private write(): void { this.hide(); this.onPost(); }

  private keep(): void {
    if (this.paste.disabled) return;
    const c = document.createElement('canvas'); c.width = 420; c.height = Math.round(420 * this.photo.height / this.photo.width);
    const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(this.photo, 0, 0, c.width, c.height);
    this.onKeep(c.toDataURL('image/jpeg', 0.82));
    this.paste.disabled = true; this.paste.classList.add('done');
  }

  /** Phones offer their own sheet (gallery, messages…); elsewhere the picture is downloaded. */
  private async save(): Promise<void> {
    if (IN_APP) return;
    const blob = await new Promise<Blob | null>((ok) => this.photo.toBlob(ok, 'image/jpeg', 0.93));
    if (!blob) return;
    const file = new File([blob], this.name, { type: 'image/jpeg' });
    if (document.documentElement.classList.contains('mobile') && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = this.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  }
}
