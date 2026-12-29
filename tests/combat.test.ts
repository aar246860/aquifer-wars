import { describe, expect, it } from 'vitest';
import { ARMOR_MATRIX, CFL, UNITS } from '../src/data';
import { applyDamage } from '../src/engine/combat';
import { TILE, Terrain } from '../src/engine/constants';
import { arena, at, run, runUntil } from './helpers';

// Open gravel, away from walls, wells and the fault zone.
const X = at(28), Y = at(40);

describe('armour matrix and shields', () => {
  it('scales hull damage by armour class', () => {
    const sim = arena();
    const light = sim.spawnUnit(1, 'upwind', X, Y);
    const heavy = sim.spawnUnit(1, 'mesh', X + 100, Y);
    const tower = sim.spawnBuilding(1, 'server', 34, 40, true);
    for (const [e, armor] of [[light, 'light'], [heavy, 'heavy'], [tower, 'building']] as const) {
      for (const type of ['normal', 'siege'] as const) {
        const before = e.hp;
        applyDamage(sim, e, 20, type, 0, 0);
        expect(before - e.hp).toBeCloseTo(20 * ARMOR_MATRIX[type][armor], 9);
      }
    }
    expect(ARMOR_MATRIX.siege).toEqual({ light: 0.65, heavy: 1.25, building: 1.25 });
  });

  it('shields absorb every type at 100%, only the overflow meets the armour', () => {
    const sim = arena();
    const u = sim.spawnUnit(0, 'theis', X, Y);
    applyDamage(sim, u, 42, 'siege', 0, 1);
    expect([u.shield, u.hp]).toEqual([18, 80]);
    applyDamage(sim, u, 38, 'siege', 0, 1);
    expect(u.shield).toBe(0);
    expect(u.hp).toBeCloseTo(80 - 20 * 0.65, 9);
  });

  it('recharges 4 per second, and only after 6 seconds out of combat', () => {
    const sim = arena();
    const u = sim.spawnUnit(0, 'theis', X, Y);
    applyDamage(sim, u, 40, 'normal', 0, 1);
    expect(u.shield).toBe(20);
    run(sim, 6 * 24 - 1);
    expect(u.shield).toBe(20);
    run(sim, 24 + 1);
    expect(u.shield).toBeGreaterThan(23.5);
    expect(u.shield).toBeLessThan(24.5);
    run(sim, 24 * 12);
    expect(u.shield).toBe(60);
  });

  it('on a fault analytic shields leak down to 70 % in three seconds and recharge up to there; numerics do not care', () => {
    const sim = arena();
    const u = sim.spawnUnit(0, 'theis', at(26), at(23));
    const foe = sim.spawnUnit(1, 'upwind', at(38), at(23));
    expect(sim.nav.terrainAt(u.x, u.y)).toBe(Terrain.FAULT);
    expect(sim.nav.terrainAt(foe.x, foe.y)).toBe(Terrain.FAULT);
    expect(sim.onFault(foe)).toBe(false);
    run(sim, 24);
    expect(u.shield).toBeCloseTo(54, 6);
    run(sim, 24 * 2 + 1);
    expect(u.shield).toBe(42);
    applyDamage(sim, u, 10, 'normal', 0, 1);
    run(sim, 24 * 5);
    expect(u.shield).toBe(32);
    run(sim, 24 * 5);
    expect(u.shield).toBe(42);
    u.x = X; u.y = Y;
    run(sim, 48);
    expect(u.shield).toBeGreaterThan(39);
    run(sim, 24 * 10);
    expect(u.shield).toBe(60);
  });
});

describe('combat', () => {
  it('a-move finds and destroys an enemy on the way, then carries on', () => {
    const sim = arena();
    const squad = [0, 1, 2].map((i) => sim.spawnUnit(0, 'theis', at(24), at(39) + i * 28));
    const foe = sim.spawnUnit(1, 'upwind', at(33), at(40));
    sim.issue({ c: 'amove', player: 0, units: squad.map((u) => u.id), x: at(40), y: at(40) });
    runUntil(sim, () => !sim.units.has(foe.id), 300, 'kill');
    expect(sim.players[0].stats.unitsKilled).toBe(1);
    runUntil(sim, () => squad.every((u) => u.orders.length === 0), 400, 'arrive');
    for (const u of squad) expect(Math.abs(u.x - at(40))).toBeLessThan(3 * TILE);
  });

  it('a plain move ignores enemies', () => {
    const sim = arena();
    const u = sim.spawnUnit(0, 'theis', at(24), at(40));
    const foe = sim.spawnUnit(1, 'rover', at(30), at(41));
    sim.issue({ c: 'move', player: 0, units: [u.id], x: at(40), y: at(40) });
    run(sim, 60);
    expect(foe.hp).toBe(50);
    expect(u.x).toBeGreaterThan(at(29));
  });

  it('hold position fires but never gives chase', () => {
    const sim = arena();
    const u = sim.spawnUnit(0, 'theis', X, Y);
    sim.issue({ c: 'hold', player: 0, units: [u.id] });
    const near = sim.spawnUnit(1, 'rover', X + 100, Y);
    const far = sim.spawnUnit(1, 'rover', X + 230, Y);
    run(sim, 200);
    expect(sim.units.has(near.id)).toBe(false);
    expect(far.hp).toBe(50);
    expect(Math.hypot(u.x - X, u.y - Y)).toBeLessThan(1);
  });

  it('implicit mode halves speed and takes 35% less damage', () => {
    const sim = arena();
    const u = sim.spawnUnit(1, 'upwind', X, Y);
    const speed = sim.speed(u);
    sim.issue({ c: 'toggleMode', player: 1, units: [u.id] });
    sim.step();
    expect(sim.speed(u)).toBeCloseTo(speed / 2, 9);
    applyDamage(sim, u, 20, 'normal', 0, 0);
    expect(u.hp).toBeCloseTo(65 - 13, 9);
  });

  it('a rover repairs a siege gun for data', () => {
    const sim = arena();
    const mesh = sim.spawnUnit(1, 'mesh', X, Y);
    const rover = sim.spawnUnit(1, 'rover', X + 60, Y);
    mesh.hp = 100;
    const data = sim.players[1].data;
    sim.issue({ c: 'repair', player: 1, units: [rover.id], target: mesh.id });
    runUntil(sim, () => mesh.hp === mesh.maxHp, 24 * 8, 'repaired');
    expect(data - sim.players[1].data).toBeGreaterThanOrEqual(14);
    expect(data - sim.players[1].data).toBeLessThanOrEqual(15);
  });
});

describe('siege gun and CFL heat', () => {
  it('deploys in 1.5 s, reaches 9.5 tiles instead of 5.5, and cannot move', () => {
    const sim = arena();
    const gun = sim.spawnUnit(1, 'mesh', X, Y);
    // A building at 8 tiles: beyond the mobile range, within the deployed one.
    const wall = sim.spawnBuilding(0, 'axiom', 37, 39, true);
    sim.spawnUnit(1, 'rover', at(35), at(44));
    const gap = sim.gap(gun, wall) / TILE;
    expect(gap).toBeGreaterThan(5.5);
    expect(gap).toBeLessThan(9.5);
    sim.issue({ c: 'hold', player: 1, units: [gun.id] });
    run(sim, 100);
    expect(wall.shield).toBe(750);
    sim.issue({ c: 'toggleMode', player: 1, units: [gun.id] });
    run(sim, 35);
    expect(gun.mode).toBe('deploying');
    run(sim, 2);
    expect(gun.mode).toBe('siege');
    expect(sim.weapon(gun).range).toBe(9.5);
    expect(sim.speed(gun)).toBe(0);
    runUntil(sim, () => wall.shield < 750, 100, 'first hit');
    expect(wall.shield).toBe(750 - 42);
  });

  it('gains 22 heat per shot, diverges at 100, stays silent for 3 s and then fires again', () => {
    const sim = arena();
    const gun = sim.spawnUnit(1, 'mesh', X, Y);
    const wall = sim.spawnBuilding(0, 'axiom', 35, 39, true);
    sim.issue({ c: 'toggleMode', player: 1, units: [gun.id] });
    const shots: { tick: number; heat: number }[] = [];
    let stunAt = 0;
    run(sim, 24 * 24, (events) => {
      if (events.some((e) => e.e === 'shot' && e.id === gun.id)) shots.push({ tick: sim.tick, heat: gun.heat });
      if (events.some((e) => e.e === 'overheat')) stunAt ||= sim.tick;
    });
    expect(shots.slice(0, 5).map((s) => s.heat)).toEqual([22, 44, 66, 88, 100]);
    expect(stunAt).toBe(shots[4].tick);
    expect(shots[5].tick - stunAt).toBeGreaterThanOrEqual(CFL.overheatStun * 24);
    expect(wall.shield).toBeLessThan(750 - 42 * 4);
  });

  it('ceasefire lets the gun cool before it diverges', () => {
    const sim = arena();
    const gun = sim.spawnUnit(1, 'mesh', X, Y);
    sim.spawnBuilding(0, 'axiom', 35, 39, true);
    sim.issue({ c: 'toggleMode', player: 1, units: [gun.id] });
    runUntil(sim, () => gun.heat === 88, 24 * 15, 'four shots');
    sim.issue({ c: 'holdFire', player: 1, units: [gun.id], on: true });
    run(sim, 24 * 6);
    expect(gun.stun).toBe(0);
    expect(gun.heat).toBeLessThan(88 - 40);
  });

  it('splash fades outward and spares the side that fired', () => {
    const sim = arena();
    const gun = sim.spawnUnit(1, 'mesh', X, Y);
    const centre = sim.spawnUnit(0, 'theis', X + 250, Y);
    const edge = sim.spawnUnit(0, 'theis', X + 250, Y + 45);
    const own = sim.spawnUnit(1, 'rover', X + 250, Y - 30);
    sim.issue({ c: 'hold', player: 0, units: [centre.id, edge.id] });
    sim.issue({ c: 'attack', player: 1, units: [gun.id], target: centre.id });
    gun.mode = 'siege';
    runUntil(sim, () => centre.shield < 60, 100, 'impact');
    expect(60 - centre.shield).toBe(42);
    expect(60 - edge.shield).toBeGreaterThan(0);
    expect(60 - edge.shield).toBeLessThan(42);
    expect(own.hp).toBeGreaterThan(50 - UNITS.theis.weapon.damage * 2 - 1);
    expect(sim.players[1].stats.unitsLost).toBe(0);
  });
});

describe('boundary wall', () => {
  it('costs 50 energy, blocks movement and direct fire, and expires after 8 s', () => {
    const sim = arena();
    const X = at(23);
    const mage = sim.spawnUnit(0, 'mirror', X, Y);
    const foe = sim.spawnUnit(1, 'upwind', X + 7 * TILE, Y);
    sim.issue({ c: 'cast', player: 0, units: [mage.id], x: X + 3 * TILE, y: Y });
    sim.issue({ c: 'hold', player: 0, units: [mage.id], });
    sim.step();
    // hold replaced the cast before it ran: nothing may have been spent
    expect(sim.walls.length).toBe(0);
    expect(mage.energy).toBeGreaterThanOrEqual(60);

    sim.issue({ c: 'cast', player: 0, units: [mage.id], x: X + 3 * TILE, y: Y });
    sim.step();
    expect(sim.walls.length).toBe(1);
    expect(mage.energy).toBeLessThan(11);
    const wall = sim.walls[0];
    expect(wall.tiles.map((t) => t.ty)).toEqual([39, 40, 41]);
    expect(wall.tiles.every((t) => sim.nav.isBlocked(t.tx, t.ty))).toBe(true);

    mage.holdFire = true;
    foe.x = X + 4 * TILE + 8; foe.y = Y;
    sim.issue({ c: 'hold', player: 1, units: [foe.id] });
    run(sim, 60);
    expect(wall.hp).toBeLessThan(240);
    expect([mage.shield, mage.hp]).toEqual([80, 60]);

    sim.issue({ c: 'cast', player: 0, units: [mage.id], x: X + 3 * TILE, y: Y + 96 });
    sim.step();
    expect(sim.events.some((e) => e.e === 'notice' && (e.code === 'noEnergy' || e.code === 'onCooldown'))).toBe(true);

    run(sim, 8 * 24 - 60);
    expect(sim.walls.length).toBe(0);
    expect(wall.tiles.every((t) => !sim.nav.isBlocked(t.tx, t.ty))).toBe(true);
  });
});

describe('fog and victory', () => {
  it('goes unexplored, visible, explored, and remembers buildings', () => {
    const sim = arena();
    const scout = sim.spawnUnit(0, 'probe', at(24), at(40));
    const b = sim.spawnBuilding(1, 'server', 30, 40, true);
    expect(sim.fog[0].at(30, 40)).toBe(0);
    run(sim, 4);
    expect(sim.fog[0].at(30, 40)).toBe(2);
    expect(sim.fog[0].ghosts.has(b.id)).toBe(true);
    scout.x = at(10); scout.y = at(26);
    run(sim, 4);
    expect(sim.fog[0].at(30, 40)).toBe(1);
    sim.destroyBuilding(b);
    run(sim, 4);
    expect(sim.fog[0].ghosts.has(b.id)).toBe(true);
    scout.x = at(24); scout.y = at(40);
    run(sim, 4);
    expect(sim.fog[0].ghosts.has(b.id)).toBe(false);
  });

  it('ends when a side has no buildings left, even with units alive', () => {
    const sim = arena();
    sim.spawnUnit(1, 'upwind', X, Y);
    run(sim, 5);
    expect(sim.winner).toBeNull();
    sim.issue({ c: 'resign', player: 1 });
    sim.step();
    expect(sim.winner).toBe(0);
    const t = sim.tick;
    sim.step();
    expect(sim.tick).toBe(t);
  });
});
