// Dev-only contact sheet: /gallery.html shows every sprite, ?agents one faction in detail,
// ?buildings the buildings at twice their size, ?portraits the faces of the comms frame, ?map the whole terrain.
import { BUILDINGS, UNITS, type BuildingType, type UnitType } from '../data';
import { createLayout } from '../map/mapData';
import type { Unit } from '../engine/types';
import { STANDBY } from '../comms/lines';
import type { CommsView, Mood, Rank, Trouble } from '../comms/machine';
import { PICTURE, PortraitRenderer } from '../comms/portraitRenderer';
import { calibrationRing, glitch, oodBox, oodBoxRect, oodTag } from './agentFx';
import type { Sprite } from './mesh';
import { buildingParts, buildingSprite, resourceSprite, unitSprite, wallSprite } from './sprites';
import { contourRing, drawSpike, noiseFog, outline } from './stochasticFx';
import { renderTerrain } from './terrain';

const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
const g = canvas.getContext('2d')!;
g.imageSmoothingEnabled = false;
const t0 = performance.now();
const terrain = renderTerrain(createLayout());
const terrainMs = performance.now() - t0;
const page = new URLSearchParams(location.search);
const allBuildings = Object.keys(BUILDINGS) as BuildingType[], allUnits = Object.keys(UNITS) as UnitType[];

/** Sizes the sheet and lays the terrain underneath. */
function sheet(height: number): void {
  canvas.height = height;
  g.imageSmoothingEnabled = false;
  g.drawImage(terrain, 700, Math.min(700, terrain.height - height / 2), 640, height / 2, 0, 0, 1280, height);
}
const put = (s: Sprite, x: number, y: number, k = 2): void => {
  for (const c of [s.shadow, s.image]) g.drawImage(c, x - s.half * k, y - s.half * k, s.half * 2 * k, s.half * 2 * k);
};
const unit = (u: UnitType, x: number, y: number, a: number, turret = a + 0.4, alt = false, body = 0, top = 0): void => {
  put(unitSprite(u, 'body', alt, a, body), x, y);
  put(unitSprite(u, 'turret', alt, turret, top), x, y);
};

if (page.has('map')) {
  g.drawImage(terrain, 0, 0, 1066, 800);
} else if (page.has('buildings')) {
  // Every building at twice its size, the way it looks at rest.
  sheet(1720);
  allBuildings.forEach((b, i) => put(buildingSprite(b), 140 + (i % 5) * 250, 250 + Math.floor(i / 5) * 420));
} else if (page.has('portraits')) {
  // Sixteen faces at rest, then one of each faction in every mood. ?portraits=2 shows them at twice their size.
  const k = Number(page.get('portraits')) || 1, w = PICTURE.w * k + 8, h = PICTURE.h * k + 8;
  canvas.width = w * (k > 1 ? 4 : 11);
  canvas.height = h * (k > 1 ? 4 : 8);
  const face = document.createElement('canvas'), portraits = new PortraitRenderer();
  face.width = PICTURE.w; face.height = PICTURE.h;
  const show = (col: number, row: number, v: Partial<CommsView>, calm = false): void => {
    portraits.draw(face.getContext('2d')!, { mood: 'IDLE', faction: 'analyticals', rank: 'line', subject: 'theis', foe: false, trouble: null, caption: '', line: '', name: STANDBY, talking: false, time: 2.2, age: 5, answered: 9, opened: 9, converged: false, ...v }, calm);
    g.imageSmoothingEnabled = false;
    g.drawImage(face, col * w + 4, row * h + 4, PICTURE.w * k, PICTURE.h * k);
  };
  const factions = ['analyticals', 'numerics', 'agents', 'stochastics'] as const, ranks: Rank[] = ['worker', 'line', 'tactical', 'command'];
  factions.forEach((faction, row) => {
    ranks.forEach((rank, col) => show(col, row, { faction, rank, subject: rank === 'command' ? allBuildings.find((b) => BUILDINGS[b].faction === faction)! : 'theis' }));
    if (k > 1) return;
    const moods: [Mood, Trouble | null, number][] = [['SELECT', null, 0.05], ['SELECT', null, 0.25], ['MOVE', null, 0.5], ['ATTACK', null, 0.5], ['WARNING', 'hurt', 0.2], ['ANNOYED', null, 1], ['ULTIMATE', null, 1]];
    moods.forEach(([mood, trouble, age], i) => show(4 + i, row, { faction, rank: 'line', mood, trouble, age, answered: age, opened: mood === 'SELECT' ? age : 9, talking: true }));
    const lasting: Trouble = ({ analyticals: 'fracture', numerics: 'heat', agents: 'ood', stochastics: 'exposed' } as const)[faction];
    [0.6, 0.95, 1.3].forEach((age, i) => show(i, 4 + row, { faction, rank: 'tactical', mood: 'WARNING', trouble: lasting, age, time: 2 + age }));
    show(3, 4 + row, { faction, rank: 'command', subject: null });
    show(4, 4 + row, { faction, rank: 'line', foe: true });
    [0.2, 0.7, 1.9].forEach((age, i) => show(5 + i, 4 + row, { faction, rank: 'command', subject: null, mood: 'ULTIMATE', age, time: 2 + age, converged: faction === 'stochastics', talking: true }));
    [0, 1.1, 3.3].forEach((time, i) => show(8 + i, 4 + row, { faction, rank: 'tactical', time, converged: faction === 'stochastics' && i === 2 }));
  });
} else if (page.has('ultimates')) {
  // The ultimate buildings at twice their size, then four frames of each at true size.
  sheet(760);
  (['sanctum', 'thmFoundry', 'orchestrator', 'assimilator'] as const).forEach((b, i) => {
    const x = 160 + i * 320;
    put(buildingSprite(b), x, 270, 2);
    for (let f = 0; f < 4; f++) for (const layer of ['shadow', 'image'] as const) for (const s of buildingParts(b, f * 3)) g.drawImage(s[layer], x - 54 + (f % 2) * 108 - s.half, 480 + Math.floor(f / 2) * 150 - s.half);
  });
} else if (page.has('agents')) {
  sheet(1000);
  allBuildings.filter((b) => BUILDINGS[b].faction === 'agents').forEach((b, i) => {
    put(buildingSprite(b), 140 + i * 250, 220);
    // the same building at work, true size
    const parts = buildingParts(b, 3);
    for (const layer of ['shadow', 'image'] as const) for (const s of parts) g.drawImage(s[layer], 140 + i * 250 - s.half, 440 - s.half);
  });
  (['crawler', 'blackbox', 'pinn'] as const).forEach((u, i) => {
    const y = [570, 680, 830][i];
    for (let d = 0; d < 8; d++) unit(u, 70 + d * 104, y, (d / 8) * Math.PI * 2, (d / 8) * Math.PI * 2 + 0.3, false, u === 'crawler' ? d % 5 : u === 'pinn' ? d : 0);
  });
  [0.3, 1.8, 3.4].forEach((a, i) => unit('blackbox', 940 + i * 120, 700, a, a, false, 0, 1));
  // The effects of the faction, drawn by the same code as in the game.
  const u = { id: 7, r: UNITS.blackbox.radius } as Unit;
  g.save();
  g.scale(2, 2);
  for (const [i, wild] of [false, true].entries()) {
    const x = 482 + i * 92, sprites = [unitSprite('blackbox', 'body', false, 0.5), unitSprite('blackbox', 'turret', false, 0.7, 1)];
    glitch(g, sprites, x, 288, 0.4, wild ? 1 : 0.5);
    oodBox(g, u, x, 288, 0.4, wild);
    const box = oodBoxRect(u, x, 288);
    oodTag(g, { x: box.x, y: box.y + box.h, wild });
  }
  g.restore();
  calibrationRing(g, 1060, 862, 118, 0.6);
  put(unitSprite('pinn', 'body', false, 0, 2), 1060, 862, 1);
  put(unitSprite('pinn', 'turret', false, 0.4), 1060, 862, 1);
} else if (page.has('stochastics')) {
  sheet(1000);
  allBuildings.filter((b) => BUILDINGS[b].faction === 'stochastics').forEach((b, i) => {
    put(buildingSprite(b), 140 + i * 250, 220);
    const parts = buildingParts(b, 3);
    for (const layer of ['shadow', 'image'] as const) for (const s of parts) g.drawImage(s[layer], 140 + i * 250 - s.half, 440 - s.half);
  });
  (['seed', 'swarm', 'lurker'] as const).forEach((u, i) => {
    const y = [560, 660, 780][i];
    for (let d = 0; d < 8; d++) unit(u, 70 + d * 104, y, (d / 8) * Math.PI * 2, (d / 8) * Math.PI * 2, false, u === 'seed' ? d % 5 : u === 'swarm' ? d % 4 : 0);
  });
  for (let d = 0; d < 8; d++) unit('lurker', 70 + d * 104, 920, 0.3 + (d / 8) * Math.PI * 2, 0.3 + (d / 8) * Math.PI * 2, true);
  // Under the filter: sharp contours. Then the ring of a selection, noise on a target, and a spike.
  (['seed', 'swarm', 'lurker'] as const).forEach((u, i) => {
    const x = 940 + i * 120;
    for (const s of [unitSprite(u, 'body', false, 0.5), unitSprite(u, 'turret', false, 0.5)]) g.drawImage(outline(s.image), x - s.half * 2, 640 - s.half * 2, s.half * 4, s.half * 4);
    unit(u, x, 640, 0.5, 0.5);
  });
  g.save();
  g.scale(2, 2);
  contourRing(g, 470, 391, 24, '#7BE0A0', 1, 3);
  g.restore();
  unit('lurker', 940, 780, 0.5, 0.5);
  unit('upwind', 1080, 780, 3, 3);
  g.save();
  g.scale(2, 2);
  noiseFog(g, { id: 1, r: UNITS.upwind.radius } as Unit, 540, 390, 0.4);
  g.restore();
  drawSpike(g, { x0: 940, y0: 920, x1: 1190, y1: 890, life: 0.18, max: 0.42, seed: 4 });
} else {
  sheet(1680);
  allBuildings.forEach((b, i) => put(buildingSprite(b), 82 + (i % 8) * 159, 100 + Math.floor(i / 8) * 150, 1));
  const rows = [530, 622, 724, 814, 898, 1008, 1122, 1212, 1320, 1410, 1500, 1610];
  allUnits.forEach((u, i) => { for (let d = 0; d < 8; d++) unit(u, 60 + d * 88, rows[i], (d / 8) * Math.PI * 2); });
  (['upwind', 'mesh'] as const).forEach((u, i) => { for (let d = 0; d < 4; d++) { const a = 0.3 + d * 1.5; unit(u, 820 + d * 120, 562 + i * 128, a, a, true); } });
  for (let d = 0; d < 4; d++) unit('blackbox', 820 + d * 120, 1212, 0.3 + d * 1.5, 0.3 + d * 1.5, false, 0, 1);
  [1, 0.5, 0.2].forEach((f, i) => put(resourceSprite('data', f, false), 820 + i * 150, 872));
  put(resourceSprite('data', 1, true), 820, 1002);
  put(resourceSprite('compute', 1, false), 970, 1002);
  put(wallSprite(), 1120, 1022);
}
document.title = `ready ${Math.round(terrainMs)}ms`;