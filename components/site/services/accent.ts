import type { CSSProperties } from 'react';

/** A business picks one brand colour. These are the shades of it that can be read, on white and on black. */
type Rgb = [number, number, number];
const parse = (hex: string): Rgb => {
  const h = String(hex || '').replace('#', '');
  const full = h.length === 3 ? h.replace(/./g, '$&$&') : h;
  return /^[0-9a-f]{6}/i.test(full) ? ([0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Rgb) : [79, 70, 229];
};
const toHex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const light = (c: Rgb) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Rgb, b: Rgb) => {
  const [x, y] = [light(a), light(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [10, 10, 10];
/** Moves a colour towards black or white until it stands out enough. */
function until(c: Rgb, against: Rgb, ratio: number, towards: Rgb): Rgb {
  let out = c;
  for (let i = 1; i <= 20 && contrast(out, against) < ratio; i++) out = c.map((v, n) => v + (towards[n] - v) * (i / 20)) as Rgb;
  return out;
}

/** Black or white, whichever can be read on this colour. White is kept unless it is really too faint. */
export const inkOn = (colour: string) => (contrast(parse(colour), WHITE) >= 3 ? '#ffffff' : '#0a0a0a');

/** Put `accentClass` and `style={accentStyle(primary)}` on the outside of a theme, then use the variables inside. */
export function accentStyle(primary: string): CSSProperties {
  const c = parse(primary);
  const ink = inkOn(primary);
  const [onWhite, onBlack]: Rgb[] = [[247, 247, 247], [24, 24, 27]];
  return {
    '--brand': primary,
    '--btn': ink === '#ffffff' ? toHex(until(c, WHITE, 4.5, BLACK)) : primary,
    '--ink': ink,
    '--text-l': toHex(until(c, onWhite, 4.5, BLACK)),
    '--big-l': toHex(until(c, onWhite, 3, BLACK)),
    '--text-d': toHex(until(c, onBlack, 4.5, WHITE)),
    '--big-d': toHex(until(c, onBlack, 3, WHITE)),
  } as CSSProperties;
}
/** `--accent` for small text, `--accent-lg` for headlines. Both follow the platform's light and dark mode. */
export const accentClass = '[--accent:var(--text-l)] [--accent-lg:var(--big-l)] dark:[--accent:var(--text-d)] dark:[--accent-lg:var(--big-d)]';
