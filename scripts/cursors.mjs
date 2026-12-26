// Draws the pointers of the game: node scripts/cursors.mjs   ->   assets/cursors/<name>.png (32 px) and <name>@2x.png (64 px)
// Everything is on a field of 32 x 32. The point that counts is named beside each one and stands, with the same numbers, in src/ui/cursors.css.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const GOLD = '#E8C67E', TEAL = '#4FF0DE', RED = '#FF3B30', DARK = '#05080B';
const steel = '<linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5A6A76"/><stop offset=".45" stop-color="#26313A"/><stop offset="1" stop-color="#0E141A"/></linearGradient>';
/** A line with a dark casing, so that it reads on sand as well as on basalt. */
const line = (d, color, w = 2, more = '') => `<path d="${d}" fill="none" stroke="${DARK}" stroke-width="${w + 2.4}" stroke-linecap="square" stroke-opacity=".85" ${more}/><path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" ${more}/>`;
const arc = (r, a, b) => { const p = (t) => `${(16 + r * Math.cos((t * Math.PI) / 180)).toFixed(2)} ${(16 + r * Math.sin((t * Math.PI) / 180)).toFixed(2)}`; return `M${p(a)}A${r} ${r} 0 0 1 ${p(b)}`; };
const around = (f) => [0, 90, 180, 270].map(f).join('');
const turned = (d) => (a) => { const [c, s] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)].map(Math.round); return d.map(([x, y], i) => `${i ? 'L' : 'M'}${(16 + (x - 16) * c - (y - 16) * s).toFixed(2)} ${(16 + (x - 16) * s + (y - 16) * c).toFixed(2)}`).join(''); };
/** The dart. Its tip lies on the corner of pixel 1,1. */
const dart = (rim, k = 1) => {
  const at = ([x, y]) => `${(1 + (x - 1) * k).toFixed(2)} ${(1 + (y - 1) * k).toFixed(2)}`, shape = [[1, 1], [1, 22.5], [3.5, 24], [8.6, 18.6], [12.6, 27.6], [17, 25.6], [13, 17], [19.6, 17], [20.6, 14.6]];
  return `<path d="M${shape.map(at).join('L')}Z" fill="url(#s)" stroke="${DARK}" stroke-width="3" stroke-linejoin="miter" paint-order="stroke"/><path d="M${[[1, 1], [6.4, 15.6], [1, 22.5]].map(at).join('L')}Z" fill="#8FA1AD" fill-opacity=".5"/><path d="M${shape.map(at).join('L')}Z" fill="none" stroke="${rim}" stroke-width="1.5" stroke-linejoin="miter" transform="translate(.35 .7)"/>`;
};

export const POINTERS = {
  // hot spot 1 1
  default: dart(GOLD),
  // hot spot 1 1
  ally: dart(TEAL, 0.72) + line('M17 14.500v-3.500h3.500M27 11h3.500v3.500M30.500 24v3.500h-3.500M20.500 27.500h-3.500v-3.500', TEAL, 1.8) + `<path d="M23.750 16.750l2.500 2.500-2.500 2.500-2.500-2.500z" fill="${GOLD}" stroke="${DARK}" stroke-width="1"/>`,
  // hot spot 16 16
  attack: line(around((a) => arc(9.5, a + 20, a + 70)), RED, 2.4) + line(around(turned([[16, 1.5], [16, 9.5]])), RED, 2.2) + `<circle cx="16" cy="16" r="1.9" fill="#FFE1DC" stroke="${DARK}" stroke-width="1.2"/>`,
  // hot spot 16 16
  move: line(around(turned([[11.6, 2.6], [16, 7], [20.4, 2.6]])), TEAL, 2.4) + `<path d="M16 10.500l5.500 5.500-5.500 5.500-5.500-5.500z" fill="${DARK}" fill-opacity=".35"/>` + line('M16 10.500l5.500 5.500-5.500 5.500-5.500-5.500z', TEAL, 1.8) + `<circle cx="16" cy="16" r="1.5" fill="#E9FFFC"/>`,
  // hot spot 16 16
  ability: line(around(turned([[16, 1], [16, 12.5]])), GOLD, 1.5) + line(around(turned([[13.6, 4.5], [18.4, 4.5]])) + around(turned([[14.6, 8.5], [17.4, 8.5]])), GOLD, 1.3) + line(around(turned([[8.5, 5.5], [5.5, 5.5], [5.5, 8.5]])), '#F6F1E4', 1.4) + `<rect x="15.250" y="15.250" width="1.500" height="1.500" fill="#FFFFFF"/>`,
  // hot spot 16 16
  invalid: `<circle cx="16" cy="16" r="11" fill="#3A0A08" fill-opacity=".55"/>` + line('M20.980 6.190L25.810 11.020V20.980L20.980 25.810H11.020L6.190 20.980V11.020L11.020 6.190Z', '#D22F26', 3, 'stroke-linejoin="miter"') + line('M9 9L23 23', '#D22F26', 3) + '<path d="M9.500 8.500L23.500 22.500" stroke="#FF9A8E" stroke-width=".9"/>',
  // hot spot 16 16
  pan: line(around(turned([[16, 12], [16, 3]])) + around(turned([[12.4, 6.4], [16, 2.8], [19.6, 6.4]])), GOLD, 1.9) + `<path d="M16 13.500l2.500 2.500-2.500 2.500-2.500-2.500z" fill="${TEAL}" stroke="${DARK}" stroke-width="1"/>`,
};

const dir = new URL('../assets/cursors/', import.meta.url);
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch();
for (const k of [1, 2]) {
  const page = await browser.newPage({ viewport: { width: 32, height: 32 }, deviceScaleFactor: k });
  for (const [name, body] of Object.entries(POINTERS)) {
    await page.setContent(`<style>body{margin:0;background:none}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><defs>${steel}</defs>${body}</svg>`);
    const png = await page.screenshot({ omitBackground: true });
    writeFileSync(new URL(k === 1 ? `${name}.png` : `${name}@2x.png`, dir), png);
    console.log(`${name}${k === 1 ? '' : '@2x'}: ${png.length} bytes`);
  }
}
await browser.close();
