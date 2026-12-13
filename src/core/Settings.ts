export type Quality = 'auto' | 'low' | 'medium' | 'high';

export interface SettingsData {
  sensitivity: number;      // mouse look multiplier
  invertY: boolean;
  fov: number;              // degrees
  quality: Quality;
  dayMinutes: number;       // real minutes per in-game day; 0 = time stands still
  autoClimb: boolean;       // grab steep slopes automatically instead of sliding
  showHelp: boolean;
  showFps: boolean;
}

const KEY = 'island.settings.v1';
const DEFAULTS: SettingsData = {
  sensitivity: 1, invertY: false, fov: 55, quality: 'auto', dayMinutes: 20, autoClimb: true, showHelp: true, showFps: false,
};

/** Player preferences, kept in localStorage. Listeners run after every change. */
export class Settings {
  readonly data: SettingsData;
  private listeners: ((d: SettingsData) => void)[] = [];

  constructor() {
    let saved: Partial<SettingsData> = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { /* private mode or corrupt data: fall back to defaults */ }
    this.data = { ...DEFAULTS, ...saved };
  }

  get firstRun(): boolean {
    try { return localStorage.getItem(KEY) === null; } catch { return true; }
  }

  onChange(fn: (d: SettingsData) => void): void { this.listeners.push(fn); }

  set<K extends keyof SettingsData>(key: K, value: SettingsData[K]): void {
    this.data[key] = value;
    this.commit();
  }

  commit(): void {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* storage unavailable: settings last for this visit only */ }
    for (const fn of this.listeners) fn(this.data);
  }
}
