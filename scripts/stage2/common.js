// What every match needs: wells and compute nodes.
import { add, bar, bolts, box, group, pipe, standpipe, THREE, torus, turned, WATER } from './kit.js';

function wells(level, rich) {
  const trim = rich ? 'brass' : 'gun', cap = rich ? 'ivory' : 'chrome', fill = 0.1 + (0.82 * level) / 5;
  return group((g) => {
    box(g, 'stone', [0, -1, 0], [62, 28, 3], 0.9); box(g, 'slab', [0, -1, 2.6], [57, 23, 1], 0.4);
    bolts(g, [[-28, -12], [28, -12], [-28, 10], [28, 10]].map(([a, b]) => [a, b, 3]), 1, 1);
    pipe(g, trim, [[-20, -9, 5], [-8, -12, 5], [8, -12, 5], [21, -11, 5]], 1.5);
    for (const [x, y, h] of [[-20, -2, 25], [1, 4, 32], [21, -4, 21]]) {
      turned(g, trim, [x, y, 3], [[0, 0], [10, 0], [10, 1.6], [8.6, 3], [7.4, 3.4], [0, 3.4]], 40); bolts(g, [0, 1, 2, 3, 4, 5].map((i) => [x + Math.cos(i * 1.047) * 8.9, y + Math.sin(i * 1.047) * 8.9, 5]), 0.7, 0.8);
      standpipe(g, [x, y, 6], 6.4, h, fill, WATER[level]);
      for (let i = 0; i < 3; i++) { const a = 0.5 + i * 2.094; bar(g, trim, [x + Math.cos(a) * 7, y + Math.sin(a) * 7, 6], [x + Math.cos(a) * 7, y + Math.sin(a) * 7, 6 + h], 0.8); }
      torus(g, trim, [x, y, 6 + h * 0.5], 6.9, 0.5);
      turned(g, cap, [x, y, 6 + h], [[0, 0], [8, 0], [8, 2], [6.4, 3.6], [0, 3.6]], 40); turned(g, trim, [x, y, 9.4 + h], [[0, 0], [2.6, 0], [2.6, 1.4], [0, 2]], 20); torus(g, trim, [x, y, 12 + h], 2.6, 0.5);
    }
  });
}
const node = () => group((g) => {
  turned(g, 'stone', [0, 0, 0], [[0, 0], [29.5, 0], [29.5, 2.2], [27.5, 3.4], [0, 3.4]], 10); turned(g, 'dark', [0, 0, 3], [[8.6, 0], [13, 0], [13, 3.4], [11.6, 4.4], [8.6, 4.4]], 40);
  add(g, new THREE.SphereGeometry(7.6, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), 'green', [0, 0, 3]);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; box(g, 'gun', [Math.cos(a) * 12.4, Math.sin(a) * 12.4, 6.4], [2.6, 2.6, 2], 0.5, [0, 0, a]); }
  for (const [x, y, h] of [[-19, 9, 13], [19, 9, 17], [-17, -13, 9], [17, -13, 11]]) { box(g, 'gun', [x, y, 3], [11.5, 9.5, h], 0.9); box(g, 'dark', [x, y, 3 + h - 0.4], [9, 7, 1.2], 0.4); for (let i = 0; i < 3; i++) box(g, 'green', [x - 3 + i * 3, y, 3 + h + 0.5], [1.7, 4.6, 0.8], 0.3); box(g, 'green', [x, y - 4.9, 5], [6, 0.5, 1.1], 0.2); }
  for (const s of [1, -1]) pipe(g, 'rubber', [[s * 12, 3, 6], [s * 15, 5, 7], [s * 19, 7, 5]], 1.1);
});

/** What a worker carries home. */
const crate = (glow) => group((g) => { box(g, 'dark', [0, 0, 0], [9, 8, 5], 1); box(g, 'gun', [0, 0, 1.4], [9.6, 8.6, 1.4], 0.5); box(g, glow, [0, 0, 4.4], [6.4, 5.4, 1.2], 0.4); });

export default {
  'cargo/data': { half: 16, turns: 8, still: true, build: () => crate('lens') },
  'cargo/compute': { half: 16, turns: 8, still: true, build: () => crate('green') },
  ...Object.fromEntries([0, 1].flatMap((rich) => WATER.map((_, i) => [`well/${i}/${rich}`, { half: 58, build: () => wells(i, !!rich) }]))),
  node: { half: 48, build: node },
};
