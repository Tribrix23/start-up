import type { ThemePreference } from './theme';

export type Preferences = { theme: ThemePreference; tint: number; contrast: number; brightness: number; layerContrast: number; sidebar: 'Open' | 'Closed' | 'Expand on hover'; shortcuts: Record<string, boolean> };
export const defaultPreferences: Preferences = { theme: 'system', tint: 0, contrast: 23, brightness: 100, layerContrast: 100, sidebar: 'Expand on hover', shortcuts: {} };
export function normalizePreferences(input: Partial<Preferences> = {}): Preferences {
  const number = (key: 'tint' | 'contrast' | 'brightness' | 'layerContrast') => Number.isFinite(input[key]) ? Math.round(Math.max(0, Math.min(100, input[key]!))) : defaultPreferences[key];
  return { theme: ['light', 'dark', 'system'].includes(input.theme ?? '') ? input.theme! : 'system', tint: number('tint'), contrast: number('contrast'), brightness: number('brightness'), layerContrast: number('layerContrast'), sidebar: ['Open', 'Closed', 'Expand on hover'].includes(input.sidebar ?? '') ? input.sidebar! : 'Expand on hover', shortcuts: input.shortcuts ?? {} };
}
export function appearanceColors(p: Preferences, dark: boolean): Record<string, string> {
  const mix = (a: number[], b: number[], amount: number) => a.map((v, i) => Math.round(v + (b[i] - v) * amount));
  const rgb = (v: number[]) => `rgb(${v.join(' ')})`;
  const surface = mix(dark ? [16,16,16] : [224,224,228], dark ? [24,24,24] : [255,255,255], p.brightness / 100);
  const tinted = mix(surface, dark ? [46,31,70] : [236,229,255], p.tint / 100 * .6);
  const ink = dark ? [237,237,237] : [11,28,48];
  const muted = mix(tinted, ink, .46 + p.contrast / 100 * .30);
  return { '--dashboard-surface': rgb(tinted), '--dashboard-subtle': rgb(mix(tinted, dark ? [0,0,0] : [221,225,234], .05 + p.layerContrast / 100 * .14)), '--dashboard-border': rgb(mix(tinted, ink, .09 + p.contrast / 100 * .22)), '--dashboard-muted': rgb(muted), '--dashboard-text': rgb(ink), '--dashboard-accent': dark ? '#bda6ff' : '#5744ff' };
}
