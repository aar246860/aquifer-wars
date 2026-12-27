import { BUILDINGS, FLOOD, ULTIMATES, unitFor, type BuildingType, type FactionId } from '../data';
import { MAP_H, MAP_W, TILE, secs } from '../engine/constants';
import { Sim } from '../engine/sim';
import type { Unit } from '../engine/types';

/**
 * A staged clash on open ground beside the fault zone, opened with `?scenario=skirmish`.
 * It runs on the real simulation; only the starting positions are arranged,
 * and the midfield counts as scouted (explored, not visible).
 */
function buildSkirmish(): Sim {
  const sim = new Sim({ seed: 11 });
  const at = (t: number): number => t * TILE;
  const mine: Unit[] = [], foes: Unit[] = [];
  for (let i = 0; i < 8; i++) mine.push(sim.spawnUnit(0, 'theis', at(17.2) - Math.floor(i / 4) * 52, at(24.2) + (i % 4) * 44));
  for (let i = 0; i < 2; i++) mine.push(sim.spawnUnit(0, 'mirror', at(13.8), at(25) + i * 52));
  for (let i = 0; i < 9; i++) foes.push(sim.spawnUnit(1, 'upwind', at(21.2) + Math.floor(i / 5) * 32, at(23.8) + (i % 5) * 38));
  const guns = [0, 1, 2].map((i) => sim.spawnUnit(1, 'mesh', at(24) - (i % 2) * 6, at(23.4) + i * 84));
  for (const u of [...foes, ...guns]) u.facing = u.turret = Math.PI;
  sim.issue({ c: 'toggleMode', player: 1, units: guns.map((u) => u.id) });
  sim.issue({ c: 'toggleMode', player: 1, units: foes.slice(0, 5).map((u) => u.id) });
  sim.issue({ c: 'hold', player: 1, units: foes.map((u) => u.id) });
  sim.fog[0].reveal(at(26), at(25), 18);
  for (let i = 0; i < 40; i++) sim.step();
  return sim;
}

/**
 * Agents against a mixed force, opened with `?scenario=agents`. One squad of black boxes fights inside
 * the ring of a guard, a second one raids the flank without calibration and starts to hallucinate.
 * A match has two players, so the units of both other factions stand under one flag here.
 */
function buildAgents(): Sim {
  const sim = new Sim({ seed: 23, factions: ['agents', 'numerics'] });
  const at = (t: number): number => t * TILE;
  const line = (owner: 0 | 1, type: Unit['type'], n: number, x: number, y: number, dx: number, dy: number): Unit[] =>
    Array.from({ length: n }, (_, i) => sim.spawnUnit(owner, type, at(x) + i * dx, at(y) + i * dy));
  const guard = line(0, 'pinn', 1, 16.4, 25.8, 0, 0);
  line(0, 'blackbox', 4, 17.6, 23.6, 4, 58);
  line(0, 'blackbox', 2, 15.6, 23.8, -44, 14);
  line(0, 'crawler', 2, 13.6, 25.6, 0, 34);
  // The raiders on the southern flank, out of everybody's calibration.
  // Each of them has been away a little longer than the last, so they lose their heads one by one.
  const raiders = line(0, 'blackbox', 3, 18.6, 33.9, 0, 46);
  raiders.forEach((u, i) => { u.ood = i * 16; });
  const foes = [
    ...line(1, 'upwind', 5, 22.4, 23.8, 0, 40),
    ...line(1, 'theis', 3, 23.6, 24.4, 0, 48),
    ...line(1, 'upwind', 6, 23.5, 31.6, 0, 36),
  ];
  const rams = line(1, 'mesh', 1, 25.6, 26.4, 0, 0);
  for (const u of [...foes, ...rams]) u.facing = u.turret = Math.PI;
  sim.issue({ c: 'toggleMode', player: 1, units: [...rams, ...foes.filter((u) => u.type === 'upwind')].map((u) => u.id) });
  sim.issue({ c: 'hold', player: 1, units: foes.map((u) => u.id) });
  sim.issue({ c: 'hold', player: 0, units: [...guard, ...raiders].map((u) => u.id) });
  sim.fog[0].reveal(at(21), at(28), 18);
  for (let i = 0; i < 40; i++) sim.step();
  return sim;
}

/**
 * A battle with the ultimate ready to launch, opened with `?scenario=ultimates&faction=...`.
 * Press U and click: a pitched fight for the analyticals, an enemy outpost for the numerics,
 * a mining line with rams beside it for the agents, a swarm in contact for the stochastics.
 */
function buildUltimates(faction: FactionId): Sim {
  const foe: FactionId = faction === 'numerics' ? 'analyticals' : 'numerics';
  const sim = new Sim({ seed: 31, factions: [faction, foe] });
  const at = (t: number): number => t * TILE;
  const line = (owner: 0 | 1, type: Unit['type'], n: number, x: number, y: number, dy: number, dx = 0): Unit[] =>
    Array.from({ length: n }, (_, i) => sim.spawnUnit(owner, type, at(x) + i * dx, at(y) + i * dy));
  const put = (owner: 0 | 1, type: BuildingType, tx: number, ty: number): void => {
    for (let y = ty; y < ty + 3; y++) for (let x = tx; x < tx + 3; x++) if (sim.nav.isBlocked(x, y)) throw new Error(`scenario: ${type} stands on something at ${x},${y}`);
    sim.spawnBuilding(owner, type, tx, ty, true);
  };
  put(0, ULTIMATES[faction].building, 8, 24);
  const foes: Unit[] = [];
  if (faction === 'analyticals') {
    line(0, 'theis', 4, 17, 23.6, 46); line(0, 'theis', 4, 15.4, 24.2, 46); line(0, 'mirror', 2, 13.6, 25, 54);
    foes.push(...line(1, 'upwind', 6, 20.6, 22.8, 38), ...line(1, 'upwind', 5, 21.8, 23.4, 38), ...line(1, 'mesh', 2, 23.6, 24, 90));
  } else if (faction === 'numerics') {
    line(0, 'mesh', 4, 16.6, 22.8, 62); line(0, 'upwind', 5, 18.2, 23, 40);
    put(1, 'darcy', 25, 21); put(1, 'boundary', 22, 26); put(1, 'boundary', 21, 21);
    foes.push(...line(1, 'theis', 4, 21, 24.4, 40), ...line(1, 'mirror', 2, 24.3, 24.1, 40));
  } else if (faction === 'stochastics') {
    put(0, 'variogram', 11, 27);
    line(0, 'swarm', 8, 17, 22.6, 26); line(0, 'swarm', 8, 16, 22.8, 26); line(0, 'swarm', 4, 15, 24.2, 26); line(0, 'lurker', 2, 14.6, 23, 80);
    foes.push(...line(1, 'upwind', 7, 20.4, 22.6, 38), ...line(1, 'upwind', 5, 21.8, 23.2, 38), ...line(1, 'mesh', 2, 23.8, 24, 90));
  } else {
    line(0, 'blackbox', 5, 16, 23.4, 46); line(0, 'pinn', 1, 14.4, 25.4, 0);
    put(1, 'refinery', 24, 21);
    foes.push(...line(1, 'mesh', 2, 21.6, 23, 76), ...line(1, 'upwind', 4, 20.6, 22.8, 44));
    line(1, 'rover', 4, 25.4, 25.2, 30, 14);
  }
  for (const u of foes) u.facing = u.turret = Math.PI;
  sim.issue({ c: 'hold', player: 1, units: foes.map((u) => u.id) });
  Object.assign(sim.players[0], { data: 400, compute: 300, charge: 100 });
  sim.fog[0].reveal(at(21), at(26), 18);
  if (sim.players[0].faction === 'stochastics') for (const w of sim.wells) if (sim.fog[0].at(w.tx, w.ty)) sim.fog[0].heads.set(w.id, w.head);
  for (let i = 0; i < 20; i++) sim.step();
  return sim;
}

/**
 * Swarms on their own correlated ground against rams and black powder, opened with `?scenario=stochastics`.
 * Two lurkers of the player lie in wait at the front; what they sense beyond their sight shows as hot spots.
 */
function buildStochastics(): Sim {
  const sim = new Sim({ seed: 47, factions: ['stochastics', 'numerics'] });
  const at = (t: number): number => t * TILE;
  const line = (owner: 0 | 1, type: Unit['type'], n: number, x: number, y: number, dy: number, dx = 0): Unit[] =>
    Array.from({ length: n }, (_, i) => sim.spawnUnit(owner, type, at(x) + i * dx, at(y) + i * dy));
  sim.spawnBuilding(0, 'variogram', 12, 23, true);
  sim.spawnBuilding(0, 'spawner', 9, 26, true);
  sim.spawnBuilding(0, 'variogram', 15, 28, true);
  const ambush = line(0, 'lurker', 2, 17.4, 24.6, 110);
  line(0, 'lurker', 1, 12.4, 26.4, 0);
  line(0, 'swarm', 7, 17.6, 22.2, 27); line(0, 'swarm', 6, 16.4, 25.4, 27); line(0, 'swarm', 5, 15.6, 23, 27);
  line(0, 'seed', 2, 11, 25.6, 0, 40);
  const foes = [...line(1, 'upwind', 6, 20.8, 22.4, 38), ...line(1, 'upwind', 5, 22, 24.2, 38)];
  // The rams stand beyond the sight of the lurkers: hot spots only.
  const rams = line(1, 'mesh', 3, 28.6, 23.4, 84);
  for (const u of [...foes, ...rams]) u.facing = u.turret = Math.PI;
  sim.issue({ c: 'toggleMode', player: 0, units: ambush.map((u) => u.id) });
  sim.issue({ c: 'hold', player: 1, units: [...foes, ...rams].map((u) => u.id) });
  sim.fog[0].reveal(at(21), at(26), 18);
  if (sim.players[0].faction === 'stochastics') for (const w of sim.wells) if (sim.fog[0].at(w.tx, w.ty)) sim.fog[0].heads.set(w.id, w.head);
  for (let i = 0; i < 40; i++) sim.step();
  return sim;
}

/**
 * A clash on the fault between a well and a hall, opened with `?scenario=stage2-slice`: the place where the lit
 * picture is tried out. Press U and click among the rams for the wave.
 */
function buildSlice(): Sim {
  const sim = new Sim({ seed: 53, factions: ['analyticals', 'numerics'] });
  const at = (t: number): number => t * TILE;
  const put = (type: BuildingType, tx: number, ty: number): void => {
    const { w, h } = BUILDINGS[type];
    for (let y = ty; y < ty + h; y++) for (let x = tx; x < tx + w; x++) if (sim.nav.isBlocked(x, y)) throw new Error(`scenario: ${type} stands on something at ${x},${y}`);
    sim.spawnBuilding(0, type, tx, ty, true);
  };
  put('axiom', 11, 22);
  put(ULTIMATES.analyticals.building, 4, 30);
  const line = (owner: 0 | 1, type: Unit['type'], n: number, x: number, y: number, dy: number): Unit[] => Array.from({ length: n }, (_, i) => sim.spawnUnit(owner, type, at(x), at(y) + i * dy));
  line(0, 'theis', 4, 17.4, 23.2, 46); line(0, 'theis', 4, 16, 23.8, 46);
  const rams = [...line(1, 'mesh', 3, 23.4, 22.8, 84), ...line(1, 'mesh', 2, 25.4, 23.4, 104)];
  for (const u of rams) u.facing = u.turret = Math.PI;
  sim.issue({ c: 'toggleMode', player: 1, units: [rams[0], rams[1], rams[4]].map((u) => u.id) });
  sim.issue({ c: 'hold', player: 1, units: rams.map((u) => u.id) });
  Object.assign(sim.players[0], { data: 400, compute: 300, charge: 100 });
  sim.fog[0].reveal(at(20), at(25), 18);
  for (let i = 0; i < 20; i++) sim.step();
  return sim;
}

/**
 * A tight group of black boxes walks into three drill rigs with their guns behind them, opened with `?scenario=karst`.
 */
function buildKarst(faction: FactionId): Sim {
  // Played from the other side the same rigs are the enemy.
  if (faction !== 'numerics') return buildKarstFoe();
  const sim = new Sim({ seed: 71, factions: ['numerics', 'agents'] });
  const at = (t: number): number => t * TILE;
  const line = (owner: 0 | 1, type: Unit['type'], n: number, x: number, y: number, dx: number, dy: number): Unit[] =>
    Array.from({ length: n }, (_, i) => sim.spawnUnit(owner, type, at(x) + (i % 2) * dx, at(y) + i * dy));
  const rigs = line(0, 'karst', 3, 15.6, 24, -14, 62), guns = line(0, 'mesh', 2, 13.2, 24.2, 0, 96);
  line(0, 'upwind', 6, 16.9, 23.2, -34, 30);
  const foes = [...line(1, 'blackbox', 8, 22.3, 23.6, 34, 19), ...line(1, 'pinn', 1, 24.2, 25.6, 0, 0), ...line(1, 'theis', 4, 23, 28.4, 30, 22)];
  for (const u of foes) u.facing = u.turret = Math.PI;
  sim.issue({ c: 'toggleMode', player: 0, units: guns.map((u) => u.id) });
  sim.issue({ c: 'hold', player: 0, units: rigs.map((u) => u.id) });
  sim.issue({ c: 'hold', player: 1, units: foes.map((u) => u.id) });
  Object.assign(sim.players[0], { data: 400, compute: 300 });
  sim.fog[0].reveal(at(20), at(26), 18);
  for (let i = 0; i < 30; i++) sim.step();
  return sim;
}

function buildKarstFoe(): Sim {
  const sim = new Sim({ seed: 72, factions: ['agents', 'numerics'] });
  const at = (t: number): number => t * TILE;
  const line = (owner: 0 | 1, type: Unit['type'], n: number, x: number, y: number, dx: number, dy: number): Unit[] =>
    Array.from({ length: n }, (_, i) => sim.spawnUnit(owner, type, at(x) + (i % 2) * dx, at(y) + i * dy));
  const mine = [...line(0, 'blackbox', 6, 16.4, 24.4, 34, 19), ...line(0, 'pinn', 1, 15.2, 26, 0, 0)];
  const foes = line(1, 'karst', 2, 23, 24.6, 14, 74);
  for (const u of foes) u.facing = u.turret = Math.PI;
  sim.issue({ c: 'hold', player: 0, units: mine.map((u) => u.id) });
  sim.issue({ c: 'hold', player: 1, units: foes.map((u) => u.id) });
  sim.fog[0].reveal(at(20), at(26), 18);
  for (let i = 0; i < 30; i++) sim.step();
  return sim;
}

/** Graph nodes against a dense crowd, opened with `?scenario=graph`. Seen by the analyticals: a boundary wall that sends fire back. */
function buildGraph(faction: FactionId): Sim {
  const mirror = faction === 'analyticals', sim = new Sim({ seed: 73, factions: mirror ? ['analyticals', 'numerics'] : ['agents', 'stochastics'] });
  const at = (t: number): number => t * TILE;
  const line = (owner: 0 | 1, type: Unit['type'], n: number, x: number, y: number, dx: number, dy: number): Unit[] =>
    Array.from({ length: n }, (_, i) => sim.spawnUnit(owner, type, at(x) + (i % 2) * dx, at(y) + i * dy));
  const mine = mirror ? [...line(0, 'mirror', 2, 16, 25, 0, 60), ...line(0, 'theis', 4, 17, 23.8, -30, 40)] : [...line(0, 'graph', 3, 16.6, 24, -20, 58), ...line(0, 'blackbox', 4, 15.2, 23.8, 0, 42), ...line(0, 'pinn', 1, 14, 26, 0, 0)];
  const foes = mirror ? [...line(1, 'upwind', 8, 21.6, 23.2, 30, 24), ...line(1, 'mesh', 1, 24, 26, 0, 0)] : [...line(1, 'swarm', 9, 21, 23.2, 44, 21), ...line(1, 'swarm', 7, 23.7, 23.6, 38, 24), ...line(1, 'lurker', 2, 22.6, 29.4, 60, 10)];
  for (const u of foes) u.facing = u.turret = Math.PI;
  for (const u of mine) if (u.type === 'mirror') u.energy = 100;
  sim.issue({ c: 'hold', player: 0, units: mine.map((u) => u.id) });
  sim.issue({ c: 'hold', player: 1, units: foes.map((u) => u.id) });
  Object.assign(sim.players[0], { data: 400, compute: 300 });
  sim.fog[0].reveal(at(20), at(26), 18);
  for (let i = 0; i < 12; i++) sim.step();
  return sim;
}

/** The rise and ebb against a loose line, opened with `?scenario=tide`; as the numerics one stands in it. */
function buildTide(faction: FactionId): Sim {
  const foe = faction === 'numerics', sim = new Sim({ seed: 74, factions: foe ? ['numerics', 'analyticals'] : ['analyticals', 'numerics'] });
  const { at, line } = lines(sim);
  const mine = foe ? [...line(0, 'upwind', 8, 16.6, 24, 34, 22), ...line(0, 'mesh', 1, 14.6, 26, 0, 0)] : [...line(0, 'tide', 2, 17, 24.7, 0, 90), ...line(0, 'theis', 4, 15.2, 24, -26, 40), ...line(0, 'mirror', 1, 13.4, 26, 0, 0)];
  const foes = foe ? line(1, 'tide', 2, 23, 24.6, 14, 74) : [...line(1, 'upwind', 9, 20.8, 23.6, 52, 20), ...line(1, 'karst', 1, 23.4, 25.6, 0, 0)];
  return staged(sim, mine, foes, at);
}

/** The splitting stream against a dense block, opened with `?scenario=braid`; as the agents one stands in its way. */
function buildBraid(faction: FactionId): Sim {
  const foe = faction === 'agents', sim = new Sim({ seed: 75, factions: foe ? ['agents', 'stochastics'] : ['stochastics', 'agents'] });
  const { at, line } = lines(sim);
  const mine = foe ? [...line(0, 'blackbox', 8, 16.6, 23.8, 34, 22), ...line(0, 'pinn', 1, 15.2, 26, 0, 0)] : [...line(0, 'braid', 2, 16.8, 24.6, 0, 90), ...line(0, 'swarm', 8, 15, 23.4, -26, 24)];
  const foes = foe ? line(1, 'braid', 2, 23, 24.6, 14, 74) : [...line(1, 'blackbox', 9, 20.4, 23.6, 50, 20), ...line(1, 'blackbox', 5, 23.2, 24, 40, 34), ...line(1, 'pinn', 1, 22, 28.2, 0, 0)];
  return staged(sim, mine, foes, at);
}

const lines = (sim: Sim): { at: (t: number) => number; line: (owner: 0 | 1, type: Unit['type'], n: number, x: number, y: number, dx: number, dy: number) => Unit[] } => {
  const at = (t: number): number => t * TILE;
  return { at, line: (owner, type, n, x, y, dx, dy) => Array.from({ length: n }, (_, i) => sim.spawnUnit(owner, type, at(x) + (i % 2) * dx, at(y) + i * dy)) };
};
function staged(sim: Sim, mine: Unit[], foes: Unit[], at: (t: number) => number): Sim {
  // They are slow to open fire, so that the skill is seen first.
  for (const u of foes) { u.facing = u.turret = Math.PI; u.cooldown = 60; }
  sim.issue({ c: 'hold', player: 0, units: mine.map((u) => u.id) });
  sim.issue({ c: 'hold', player: 1, units: foes.map((u) => u.id) });
  Object.assign(sim.players[0], { data: 400, compute: 300 });
  sim.fog[0].reveal(at(20), at(26), 18);
  for (let i = 0; i < 12; i++) sim.step();
  return sim;
}

/** An attack through the eastern gate of a base that has drawn too much, opened with `?scenario=fissure`; as the numerics one leads it. */
function buildFissure(faction: FactionId): Sim {
  const foe = faction === 'numerics', base = foe ? 1 : 0, sim = new Sim({ seed: 76, factions: foe ? ['numerics', 'analyticals'] : ['analyticals', 'numerics'] });
  // The same place for both: the gate of the lower right base is the mirror image.
  const x = (t: number): number => (base ? MAP_W - t : t) * TILE, y = (t: number): number => (base ? MAP_H - t : t) * TILE;
  const line = (owner: 0 | 1, type: Unit['type'], n: number, tx: number, ty: number, dx: number, dy: number): Unit[] => Array.from({ length: n }, (_, i) => sim.spawnUnit(owner, type, x(tx + Math.floor(i / 4) * dx), y(ty + (i % 4) * dy)));
  for (const w of sim.gates.find((g) => g.base === base)!.wells) w.head = 12;
  // A moment to look around before it cracks.
  sim.gateAt[base] = secs(1.2);
  const home = base as 0 | 1, away = foe ? 0 : 1;
  const guards = [...line(home, 'theis', 6, 16.4, 9.8, -1.1, 1), ...line(home, 'tide', 1, 15, 11.4, 0, 0)], raid = [...line(away, 'upwind', 14, 21.9, 9.7, 1, 0.95), ...line(away, 'karst', 1, 26, 11, 0, 0)];
  sim.issue({ c: 'hold', player: home, units: guards.map((u) => u.id) });
  sim.issue({ c: 'amove', player: away, units: raid.map((u) => u.id), x: x(10), y: y(11) });
  Object.assign(sim.players[0], { data: 400, compute: 300 });
  sim.fog[0].reveal(x(22), y(11), 16);
  for (let i = 0; i < 6; i++) sim.step();
  return sim;
}

/** Two armies at the northern bridge a moment before the river surges, opened with `?scenario=flood`. */
function buildFlood(faction: FactionId): Sim {
  const sim = new Sim({ seed: 77, map: 'river', factions: [faction, faction === 'numerics' ? 'agents' : 'numerics'] });
  const { at, line } = lines(sim), foes = sim.players[1].faction === 'agents' ? 'blackbox' : 'upwind', own = unitFor(faction, 'line').id;
  const mine = line(0, own, 7, 23.6, 10.4, -30, 17), raid = [...line(1, foes, 8, 34.4, 10.7, 30, 12), ...line(1, foes, 6, 30.6, 10.8, 32, 15)];
  sim.issue({ c: 'hold', player: 0, units: mine.map((u) => u.id) });
  sim.issue({ c: 'amove', player: 1, units: raid.map((u) => u.id), x: at(20), y: at(12) });
  for (const w of sim.wells) if (w.rich) w.head = 30;
  sim.tick = secs(FLOOD.first) - 30;
  Object.assign(sim.players[0], { data: 400, compute: 300 });
  sim.fog[0].reveal(at(29), at(13), 18);
  for (let i = 0; i < 6; i++) sim.step();
  return sim;
}

/**
 * Building sites of all four schools side by side, opened with `?scenario=sites`: a small one, a barracks and a hall each,
 * with a worker wherever one has to stay. A match has two players, so all of them stand under one flag here.
 */
function buildSites(): Sim {
  const sim = new Sim({ seed: 81, factions: ['numerics', 'agents'] }), schools: FactionId[] = ['analyticals', 'numerics', 'agents', 'stochastics'];
  const free = (tx: number, ty: number, w: number, h: number): boolean => { for (let y = ty - 1; y <= ty + h; y++) for (let x = tx - 1; x <= tx + w; x++) if (sim.nav.isBlocked(x, y)) return false; return true; };
  for (const role of ['hall', 'barracks', 'supply'] as const) for (const [i, school] of schools.entries()) {
    const type = (Object.keys(BUILDINGS) as BuildingType[]).find((b) => BUILDINGS[b].faction === school && BUILDINGS[b].role === role)!, { w, h, selfBuild } = BUILDINGS[type];
    // Near the place it should have: a column for each school, a row for each size.
    const wish = [10 + i * 7, { hall: 21, barracks: 26, supply: 31 }[role]] as const;
    let best: readonly [number, number] | null = null, off = Infinity;
    for (let ty = 2; ty < MAP_H - h - 2; ty++) for (let tx = 2; tx < MAP_W - w - 2; tx++) { const d = Math.hypot(tx - wish[0], ty - wish[1]); if (d < off && free(tx, ty, w, h)) { off = d; best = [tx, ty]; } }
    const b = sim.spawnBuilding(0, type, best![0], best![1], false);
    if (selfBuild) continue;
    sim.spawnUnit(0, unitFor(school, 'worker').id, b.x - (b.w * TILE) / 2 - 14, b.y + (b.h * TILE) / 2 - 8).orders.push({ t: 'construct', target: b.id });
  }
  sim.fog[0].reveal(22 * TILE, 26 * TILE, 22);
  return sim;
}

export const SCENARIOS: Record<'sites' | 'fissure' | 'flood' | 'tide' | 'braid' | 'karst' | 'graph' | 'skirmish' | 'agents' | 'stochastics' | 'ultimates' | 'stage2-slice', (faction: FactionId) => Sim> = { sites: buildSites, fissure: buildFissure, flood: buildFlood, tide: buildTide, braid: buildBraid, karst: buildKarst, graph: buildGraph, skirmish: buildSkirmish, agents: buildAgents, stochastics: buildStochastics, ultimates: buildUltimates, 'stage2-slice': buildSlice };
export type ScenarioId = keyof typeof SCENARIOS;
