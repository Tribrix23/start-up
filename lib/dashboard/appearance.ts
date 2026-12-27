import type { ThemePreference } from './theme';

export type Preferences = { theme: ThemePreference; tint: number; contrast: number; brightness: number; layerContrast: number; sidebar: 'Open' | 'Closed' | 'Expand on hover'; shortcuts: Record<string, boolean> };
export const defaultPreferences: Preferences = { theme: 'system', tint: 0, contrast: 23, brightness: 100, layerContrast: 100, sidebar: 'Expand on hover', shortcuts: {} };
export function normalizePreferences(saved?: Partial<Preferences> | null): Preferences {
  // The dashboard's settings subquery returns SQL NULL until the first save.
  const input = saved ?? {};
  const number = (key: 'tint' | 'contrast' | 'brightness' | 'layerContrast') => Number.isFinite(input[key]) ? Math.round(Math.max(0, Math.min(100, input[key]!))) : defaultPreferences[key];
  return { theme: ['light', 'dark', 'system'].includes(input.theme ?? '') ? input.theme! : 'system', tint: number('tint'), contrast: number('contrast'), brightness: number('brightness'), layerContrast: number('layerContrast'), sidebar: ['Open', 'Closed', 'Expand on hover'].includes(input.sidebar ?? '') ? input.sidebar! : 'Expand on hover', shortcuts: input.shortcuts ?? {} };
}
export function appearanceColors(p: Preferences, dark: boolean): Record<string, string> {
  const mix = (a: number[], b: number[], amount: number) => a.map((v, i) => Math.round(v + (b[i] - v) * amount));
  const rgb = (v: number[]) => `rgb(${v.join(' ')})`;
  const tint = p.tint / 100, contrast = p.contrast / 100, brightness = p.brightness / 100, layers = p.layerContrast / 100;
  // Interpolate both brightness endpoints so tint never cancels the brightness control.
  const dim = dark ? mix([8,8,9], [20,13,37], tint) : mix([218,221,226], [207,200,232], tint);
  const bright = dark ? mix([28,28,29], [48,35,72], tint) : mix([255,255,255], [232,226,255], tint);
  const surface = mix(dim, bright, brightness);
  const ink = dark ? mix([237,237,237], [245,238,255], tint) : mix([11,28,48], [38,19,75], tint);
  const text = mix(ink, dark ? [255,255,255] : [0,0,0], contrast);
  // Keep the light page at the selected surface brightness. Only inset layers need shading.
  const canvas = dark ? mix(surface, [0,0,0], layers * .48) : surface;
  const subtle = mix(surface, ink, .025 + layers * (dark ? .085 : .045));
  return {
    '--dashboard-surface': rgb(surface),
    '--dashboard-canvas': rgb(canvas),
    '--dashboard-subtle': rgb(subtle),
    '--dashboard-border': rgb(mix(surface, text, .105 + contrast * .28)),
    '--dashboard-muted': rgb(mix(surface, text, .63 + contrast * .26)),
    '--dashboard-text': rgb(text),
    '--dashboard-accent': dark ? '#bda6ff' : rgb(mix([87,68,255], [62,41,177], 1 - brightness * (1 - tint * .65))),
  };
}
