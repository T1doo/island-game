/** Made by tools/journal/pack.py: which picture stands where on which sheet (public/journal/<sheet>.webp). */
export const SHEETS: Record<string, { cols: number; rows: number; view: boolean }> = {};
export const ART: Record<string, [sheet: string, cell: number]> = {};
