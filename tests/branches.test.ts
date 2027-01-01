import { describe, expect, it } from 'vitest';
import { createAi, STANDARD_AI } from '../src/ai';
import { Pilot, WHIM } from '../src/ai/branches';
import { ARMOR_MATRIX, BUILDINGS, UNITS, type BuildingType } from '../src/data';
import { BRANCHES, BRANCH_IDS, branchPair, type BranchId, type RuleSpec } from '../src/data/branches';
import { applyDamage } from '../src/engine/combat';
import { TILE, secs } from '../src/engine/constants';
import { Sim } from '../src/engine/sim';
import { TRAILS } from '../src/engine/traits/hooks';
import { aligned, eased } from '../src/engine/traits/rules';
import type { PlayerId } from '../src/engine/types';
import { cardFor, withStance } from '../src/ui/commandCard';
import { at, run } from './helpers';

/** An empty map with a hall each and the two branches in force. */
function duel(a: BranchId | null, b: BranchId | null = null, seed = 1): Sim {
  const f = (id: BranchId | null) => (id ? BRANCHES[id].faction : 'numerics');
  const sim = new Sim({ seed, empty: true, factions: [f(a), f(b)], branches: true });
  const hall = (p: PlayerId): BuildingType => Object.values(BUILDINGS).find((d) => d.faction === sim.players[p].faction && d.role === 'hall')!.id;
  sim.spawnBuilding(0, hall(0), 1, 1, true);
  sim.spawnBuilding(1, hall(1), 58, 42, true);
  if (a) sim.traits!.grant(0, a);
  if (b) sim.traits!.grant(1, b);
  for (const p of [0, 1] as const) { sim.players[p].data = sim.players[p].compute = 5000; sim.fog[p].reveal(at(32), at(24), 60); }
  return sim;
}
const rule = <K extends RuleSpec['trait']>(id: BranchId, trait: K) => BRANCHES[id].rules.find((r) => r.trait === trait) as Extract<RuleSpec, { trait: K }>;
const hit = (sim: Sim, to: Parameters<typeof applyDamage>[1], damage: number, from = 0, by: PlayerId = 1, area = false): number => { const before = to.hp + ('shield' in to ? to.shield : 0); applyDamage(sim, to, damage, 'normal', from, by, undefined, area); return before - to.hp - ('shield' in to ? to.shield : 0); };

describe('the declarations', () => {
  it('are four pairs that exclude each other, each with a rule, a unit, a power and a weakness', () => {
    expect(BRANCH_IDS).toHaveLength(8);
    for (const id of BRANCH_IDS) {
      const d = BRANCHES[id], o = BRANCHES[d.excludes];
      expect(o.excludes).toBe(id); expect(o.faction).toBe(d.faction); expect(o).not.toBe(d);
      expect(branchPair(d.faction)).toContain(d);
      expect(d.rules.length).toBeGreaterThan(0);
      expect(UNITS[d.morph.unit].faction).toBe(d.faction);
      expect([d.weakness, d.science, d.rule.text, d.morph.text, d.power.text].every((s) => s.length > 5)).toBe(true);
    }
    expect(new Set(BRANCH_IDS.map((id) => BRANCHES[id].power.kind)).size).toBe(8);
    expect(new Set(BRANCH_IDS.map((id) => BRANCHES[id].morph.trait)).size).toBe(8);
  });
});

describe('the choice', () => {
  const built = (): Sim => {
    const sim = new Sim({ seed: 1, empty: true, factions: ['analyticals', 'numerics'], branches: true });
    sim.spawnBuilding(0, 'axiom', 1, 1, true); sim.spawnBuilding(1, 'command', 58, 42, true);
    sim.players[0].data = sim.players[0].compute = 1000;
    return sim;
  };
  it('takes buildings, money and time, and locks the other one for good', () => {
    const sim = built(), t = sim.traits!;
    expect(t.problem(0, 'lagging')).toBe('needStage');
    expect(t.problem(0, 'fdm')).toBe('branchLocked');
    for (const role of ['barracks', 'extractor']) sim.spawnBuilding(0, Object.values(BUILDINGS).find((b) => b.faction === 'analyticals' && b.role === role)!.id, role === 'barracks' ? 10 : 18, 2, true);
    sim.players[0].data = 0;
    expect(t.problem(0, 'lagging')).toBe('noData');
    sim.players[0].data = 1000;
    sim.issue({ c: 'branch', player: 0, branch: 'lagging' });
    sim.issue({ c: 'branch', player: 0, branch: 'metamaterial' });
    run(sim, 2);
    expect(t.stages[0].branch).toBe('lagging');
    expect(sim.players[0].data).toBeCloseTo(1000 - BRANCHES.lagging.data);
    expect(t.branch(0)).toBeNull();
    expect(t.powerProblem(0)).toBe('needBranch');
    run(sim, secs(BRANCHES.lagging.seconds));
    expect(t.branch(0)?.id).toBe('lagging');
    expect(t.problem(0, 'metamaterial')).toBe('branchLocked');
  });
  it('is told to everybody at once, and again when it is in force', () => {
    const sim = built();
    sim.spawnBuilding(0, 'darcy', 10, 2, true); sim.spawnBuilding(0, Object.values(BUILDINGS).find((b) => b.faction === 'analyticals' && b.role === 'extractor')!.id, 18, 2, true);
    sim.issue({ c: 'branch', player: 0, branch: 'metamaterial' });
    const told: boolean[] = [];
    run(sim, secs(31), (events) => { for (const e of events) if (e.e === 'branch') told.push(e.ready); });
    expect(told).toEqual([false, true]);
  });
});

describe('a match without branches', () => {
  it('has no traits, ignores the commands, and its fingerprint does not mention them', () => {
    const sim = new Sim({ seed: 1 });
    expect(sim.traits).toBeNull();
    const before = sim.players[0].data;
    sim.issue({ c: 'branch', player: 0, branch: 'lagging' }); sim.issue({ c: 'power', player: 0, x: 1, y: 1 });
    sim.step();
    expect(sim.players[0].data).toBe(before);
    expect(sim.fingerprint()).not.toContain('extras');
  });
});

describe('the rules', () => {
  it('lagging: a part of a heavy hit comes later, a light one at once, and whoever is hit fires more slowly', () => {
    const sim = duel('lagging', 'fdm'), s = rule('lagging', 'PhaseLagDamageBuffer'), u = sim.spawnUnit(0, 'theis', at(20), at(20)), foe = sim.spawnUnit(1, 'upwind', at(40), at(20));
    u.maxHp = u.hp = 500; u.shield = 0;
    expect(hit(sim, u, s.over)).toBeCloseTo(s.over);
    expect(hit(sim, u, 100)).toBeCloseTo(100 * (1 - s.held));
    const hp = u.hp;
    run(sim, secs(s.seconds) + 12);
    expect(hp - u.hp).toBeCloseTo(100 * s.held * s.settled, 0);
    hit(sim, foe, 5, u.id, 0);
    expect(sim.traits!.fires(foe, 1)).toBeCloseTo(s.rate);
  });
  it('metamaterial: shots from afar go astray under the cloak, those from close by hardly', () => {
    const sim = duel('metamaterial', 'fdm'), u = sim.spawnUnit(0, 'theis', at(20), at(20)), far = sim.spawnUnit(1, 'mesh', at(27), at(20)), near = sim.spawnUnit(1, 'upwind', at(21), at(20)), t = sim.traits!;
    const share = (from: number): number => { let n = 0; for (let i = 0; i < 2000; i++) if (t.misses(u, from)) n++; return n / 2000; }, s = rule('metamaterial', 'HydraulicCloakDeflect');
    t.of(u).cloaked = false; expect(share(far.id)).toBe(0);
    t.of(u).cloaked = true;
    expect(share(far.id)).toBeCloseTo(Math.min(s.most, 7 * s.perTile), 1);
    expect(share(near.id)).toBeLessThan(share(far.id));
  });
  it('fdm: buildings in one line lock, others do not; units beside them take less, except on clay', () => {
    const box = (tx: number, ty: number) => ({ tx, ty, w: 2, h: 2 });
    expect(aligned(box(0, 0), box(3, 0), 1)).toBe(true); expect(aligned(box(0, 0), box(4, 0), 1)).toBe(false);
    expect(aligned(box(0, 0), box(2, 1), 1)).toBe(false); expect(aligned(box(0, 0), box(0, 2), 1)).toBe(true);
    const sim = duel('fdm', 'lagging'), s = rule('fdm', 'OrthogonalGridCFLBonus'), a = sim.spawnBuilding(0, 'server', 20, 20, true), lone = sim.spawnBuilding(0, 'server', 40, 30, true);
    sim.spawnBuilding(0, 'server', 20 + a.w, 20, true);
    const u = sim.spawnUnit(0, 'upwind', at(20), at(24)), away = sim.spawnUnit(0, 'upwind', at(50), at(10));
    run(sim, 30);
    expect(sim.traits!.links.get(a.id)).toBe(1);
    expect(hit(sim, a, 50)).toBeCloseTo(50 * s.armour[1]); expect(hit(sim, lone, 50)).toBeCloseTo(50);
    expect(hit(sim, u, 10)).toBeCloseTo(10 * s.shelter); expect(hit(sim, away, 10)).toBeCloseTo(10);
  });
  it('meshless: the ground does not matter, friends at a distance take a share, a crowd does not', () => {
    const sim = duel('meshless', 'lagging'), t = sim.traits!, a = sim.spawnUnit(0, 'upwind', at(20), at(20)), b = sim.spawnUnit(0, 'upwind', at(22), at(20));
    expect(t.pace(a, 0.5)).toBeCloseTo(t.pace(a, 1));
    run(sim, 8);
    expect(t.of(a).support).toBe(1);
    const other = b.hp, s = rule('meshless', 'KernelSupportShare');
    expect(hit(sim, a, 20)).toBeCloseTo(20 * (1 - s.shared));
    expect(other - b.hp).toBeCloseTo(20 * s.shared * s.passed);
    b.x = a.x + 14; b.y = a.y; b.anchorX = b.x;
    run(sim, 6);
    expect(t.of(a).support).toBe(0);
    expect(sim.cost(0, 100)).toBe(Math.round(100 * rule('meshless', 'IgnoreSubsidencePenalty').price));
  });
  it('attention: a zone of the other side and enough phantoms mislead it, and phantoms do not count as targets', () => {
    const sim = duel('attention', 'kriging'), t = sim.traits!, u = sim.spawnUnit(0, 'blackbox', at(20), at(24));
    const foes = [0, 1, 2, 3].map((i) => sim.spawnUnit(1, 'swarm', at(24), at(21 + 2 * i)));
    for (const f of [u, ...foes]) f.holdFire = true;
    run(sim, 12);
    sim.fog[0].reveal(u.x, u.y, 12);
    const x = t.of(u), many = rule('attention', 'AttentionFocusStack').phantoms;
    expect(x.seen).toBe(4 * UNITS.swarm.bandwidth);
    foes.slice(0, many).forEach((f) => { t.of(f).phantom = true; });
    run(sim, 12);
    expect(x.seen).toBe((4 - many) * UNITS.swarm.bandwidth); expect(x.unsure).toBe(true);
    for (const f of foes) f.dead = true;
    sim.spawnBuilding(1, 'variogram', 20, 26, true);
    run(sim, 12);
    expect(x.zones).toBeGreaterThan(0); expect(x.seen).toBe(0); expect(x.unsure).toBe(true);
  });
  it('attention: more enemies, more fire; on ground just seen, shots miss', () => {
    const sim = duel('attention', 'fdm'), t = sim.traits!, u = sim.spawnUnit(0, 'blackbox', at(20), at(20));
    for (let i = 0; i < 4; i++) sim.spawnUnit(1, 'upwind', at(26), at(17 + i * 2));
    run(sim, 6);
    expect(t.of(u).seen).toBe(4);
    const s = rule('attention', 'AttentionFocusStack'), foe = [...sim.units.values()].find((o) => o.owner === 1)!;
    expect(t.damage(foe, 100, u.id, 0, false)).toBeCloseTo(100 * (1 + 4 * s.fire));
    const share = (): number => { let n = 0; for (let i = 0; i < 1500; i++) if (t.misses(foe, u.id)) n++; return n / 1500; };
    t.of(u).unsure = false; expect(share()).toBe(0);
    t.of(u).unsure = true; expect(share()).toBeCloseTo(s.miss, 1);
  });
  it('pinn: of a slowdown only the residual is left, and a heavy hit has a ceiling', () => {
    const sim = duel('pinn', 'fdm'), t = sim.traits!, u = sim.spawnUnit(0, 'blackbox', at(20), at(20)), s = rule('pinn', 'PinnResidualImmunity');
    expect(t.pace(u, 0.5)).toBeCloseTo(eased(0.5, s.keep));
    u.hp = u.maxHp = 500;
    expect(hit(sim, u, 200)).toBeCloseTo(s.cap + (200 * s.taken - s.cap) * s.beyond);
  });
  it('meshless: a force wall wears down faster and throws nothing back; for the others it does', () => {
    const shot = (own: BranchId): { wall: number; hurt: number } => {
      const sim = duel(own, 'lagging'), u = sim.spawnUnit(0, 'upwind', at(16), at(24)), foe = sim.spawnUnit(1, 'theis', at(19), at(24));
      foe.holdFire = true;
      sim.walls.push({ id: 9999, owner: 1, x: at(17.5), y: at(24), tiles: [{ tx: 17, ty: 24 }, { tx: 18, ty: 24 }], hp: 500, maxHp: 500, until: 9999 });
      run(sim, 60);
      return { wall: 500 - sim.walls[0].hp, hurt: u.maxHp - u.hp };
    };
    const a = shot('meshless'), b = shot('fdm');
    expect(b.wall).toBeGreaterThan(0); expect(b.hurt).toBeGreaterThan(0);
    expect(a.wall / b.wall).toBeCloseTo(rule('meshless', 'KernelSupportShare').walls); expect(a.hurt).toBe(0);
  });
  it('lagging: a phantom it hits falls out of step', () => {
    const sim = duel('lagging', 'ensemble'), t = sim.traits!, u = sim.spawnUnit(0, 'theis', at(16), at(24)), foe = sim.spawnUnit(1, 'swarm', at(18), at(24));
    u.holdFire = foe.holdFire = true; foe.hp = foe.maxHp = 500;
    hit(sim, foe, 5, u.id, 0); expect(foe.dead).toBeFalsy();
    t.of(foe).phantom = true;
    hit(sim, foe, 5, u.id, 0); expect(foe.dead).toBe(true);
  });
  it('kriging: a lurker in the ground carries a small zone, one above it does not', () => {
    const sim = duel('kriging', 'fdm'), t = sim.traits!, s = rule('kriging', 'KrigingVarianceReveal'), u = sim.spawnUnit(0, 'lurker', at(16), at(24)), foe = sim.spawnUnit(1, 'upwind', at(16 + s.own - 0.5), at(24));
    u.holdFire = foe.holdFire = true;
    run(sim, 12); expect(t.of(foe).zones).toBe(0);
    u.mode = 'burrowed';
    run(sim, 6); expect(t.of(foe).zones).toBe(1);
    expect(t.damage(foe, 10, 0, 0, false)).toBeCloseTo(10 * s.pierce);
  });
  it('kriging: nodes stand on any explored ground, and what is near them is hit harder and seen', () => {
    const sim = duel('kriging', 'metamaterial'), t = sim.traits!, s = rule('kriging', 'KrigingVarianceReveal');
    expect(t.siteFree(0, 'variogram')).toBe(true); expect(t.siteFree(0, 'prior')).toBe(false);
    const node = sim.spawnBuilding(0, 'variogram', 30, 20, true), foe = sim.spawnUnit(1, 'mirror', at(33), at(20));
    sim.issue({ c: 'toggleMode', player: 1, units: [foe.id] });
    run(sim, 14);
    expect(t.of(foe).hidden).toBe(true); expect(t.hides(foe)).toBe(false);
    expect(t.damage(foe, 100, 0, 0, false)).toBeCloseTo(100 * s.pierce);
    applyDamage(sim, node, 1e6, 'normal', 0, 1);
    run(sim, 14);
    expect(t.hides(foe)).toBe(true); expect(t.damage(foe, 100, 0, 0, false)).toBeCloseTo(100);
  });
  it('ensemble: phantoms are weak, few and gone soon, and do not count as losses', () => {
    const sim = duel('ensemble', 'fdm'), t = sim.traits!, s = rule('ensemble', 'StochasticEnsembleSplit');
    const own = Array.from({ length: 12 }, (_, i) => sim.spawnUnit(0, 'swarm', at(20 + (i % 4)), at(18 + Math.floor(i / 4))));
    const wall = sim.spawnUnit(1, 'karst', at(24), at(20)); wall.maxHp = wall.hp = 1e6;
    sim.issue({ c: 'amove', player: 0, units: own.map((u) => u.id), x: at(24), y: at(20) });
    let most = 0;
    run(sim, secs(20), () => { most = Math.max(most, t.stages[0].phantoms); });
    expect(most).toBeGreaterThan(0); expect(most).toBeLessThanOrEqual(s.cap);
    applyDamage(sim, wall, 1e9, 'normal', 0, 0);
    run(sim, secs(s.seconds) + 40);
    expect(t.stages[0].phantoms).toBe(0);
    expect(sim.players[0].stats.unitsLost).toBe(own.filter((u) => u.dead).length);
  });
});

describe('the units', () => {
  it('lag cannon: gathers while it stands, and loses it when somebody close hits it', () => {
    const sim = duel('lagging', 'fdm'), t = sim.traits!, gun = sim.spawnUnit(0, 'tide', at(20), at(20)), m = BRANCHES.lagging.morph;
    run(sim, secs(m.with.seconds) + 2);
    expect(t.of(gun).charge).toBe(secs(m.with.seconds));
    const near = sim.spawnUnit(1, 'upwind', at(21), at(20));
    hit(sim, gun, 1, near.id);
    expect(t.of(gun).charge).toBe(0);
    expect(t.weapon(gun)!.range).toBe(m.weapon!.range);
  });
  it('flow prism: under the cloak it is invisible and holds its fire', () => {
    const sim = duel('metamaterial', 'fdm'), t = sim.traits!, u = sim.spawnUnit(0, 'mirror', at(20), at(20));
    sim.issue({ c: 'toggleMode', player: 0, units: [u.id] });
    run(sim, 3);
    expect(t.hides(u)).toBe(true); expect(t.quiet(u)).toBe(true); expect(sim.canSee(1, u)).toBe(false);
    sim.spawnUnit(1, 'upwind', u.x + 40, u.y);
    run(sim, 3);
    expect(t.hides(u)).toBe(false);
  });
  it('grid breacher: strong in front, weak behind', () => {
    const sim = duel('fdm', 'lagging'), t = sim.traits!, u = sim.spawnUnit(0, 'karst', at(20), at(20)), m = BRANCHES.fdm.morph.with, ahead = sim.spawnUnit(1, 'theis', at(24), at(20)), behind = sim.spawnUnit(1, 'theis', at(16), at(20));
    u.facing = 0;
    expect(t.damage(u, 100, ahead.id, 1, false)).toBeCloseTo(100 * m.front); expect(t.damage(u, 100, behind.id, 1, false)).toBeCloseTo(100 * m.rear);
  });
  it('conserving guard takes a part for the others, but not its own last points', () => {
    const sim = duel('pinn', 'fdm'), t = sim.traits!, g = sim.spawnUnit(0, 'pinn', at(20), at(20)), u = sim.spawnUnit(0, 'blackbox', at(21), at(20)), m = BRANCHES.pinn.morph.with;
    run(sim, 6);
    expect(t.of(u).guard).toBe(g.id);
    const all = g.hp + g.shield, d = 20 * rule('pinn', 'PinnResidualImmunity').taken;
    expect(hit(sim, u, 20)).toBeCloseTo(d * (1 - m.share)); expect(all - g.hp - g.shield).toBeCloseTo(d * m.share * m.passed);
    g.hp = 1; g.shield = 0;
    hit(sim, u, 20);
    expect(g.dead).toBe(false); expect(g.hp).toBe(1);
  });
});

describe('the powers', () => {
  const call = (sim: Sim, x: number, y: number): void => { sim.issue({ c: 'power', player: 0, x, y }); };
  it('cost compute and have to recover', () => {
    const sim = duel('fdm', 'lagging'), before = sim.players[0].compute;
    call(sim, at(30), at(20)); run(sim, 1);
    expect(sim.players[0].compute).toBeCloseTo(before - BRANCHES.fdm.power.compute);
    call(sim, at(30), at(20)); run(sim, 1);
    expect(sim.traits!.powers).toHaveLength(1); expect(sim.traits!.powerProblem(0)).toBe('onCooldown');
    run(sim, secs(BRANCHES.fdm.power.cooldown));
    expect(sim.traits!.powers).toHaveLength(0); expect(sim.traits!.powerProblem(0)).toBeNull();
  });
  it('inversion gives back what was taken, without anything taken nothing', () => {
    const back: number[] = [];
    for (const taken of [0, 40]) {
      const sim = duel('lagging', 'fdm'), u = sim.spawnUnit(0, 'theis', at(20), at(20)), foe = sim.spawnUnit(1, 'karst', at(24), at(20));
      u.maxHp = u.hp = 900; foe.target = 0;
      if (taken) hit(sim, u, taken, 0);
      const hp = foe.hp; sim.issue({ c: 'hold', player: 0, units: [u.id] });
      call(sim, at(22), at(20));
      run(sim, secs(1));
      back.push(hp - foe.hp);
    }
    // Both fire at each other as well, in both matches alike.
    expect(back[1] - back[0]).toBeGreaterThan(5);
  });
  it('transformation moves whatever is aimed into it out of it', () => {
    const sim = duel('metamaterial', 'fdm'), t = sim.traits!;
    call(sim, at(30), at(20)); run(sim, secs(BRANCHES.metamaterial.power.warn) + 2);
    const p = t.bend(1, at(31), at(20))!;
    expect(Math.hypot(p.x - at(30), p.y - at(20))).toBeGreaterThan(BRANCHES.metamaterial.power.radius * TILE);
    expect(t.bend(0, at(31), at(20))).toBeNull(); expect(t.bend(1, at(45), at(20))).toBeNull();
  });
  it('the barrage is denser near the own grid', () => {
    const shells = (tx: number): number => { const sim = duel('fdm', 'lagging'); call(sim, at(tx), at(4)); let n = 0; run(sim, secs(4), () => { n = Math.max(n, sim.traits!.powers[0]?.done ?? 0); }); return n; };
    expect(shells(6)).toBeGreaterThan(shells(14)); expect(shells(14)).toBeGreaterThan(shells(50));
  });
  it('reassembly takes the wounded apart, restores them, and leaves the others alone', () => {
    const sim = duel('meshless', 'lagging'), t = sim.traits!, u = sim.spawnUnit(0, 'karst', at(30), at(20)), whole = sim.spawnUnit(0, 'karst', at(32), at(20));
    u.hp = u.maxHp * 0.3;
    call(sim, at(31), at(20)); run(sim, secs(0.5));
    expect(t.apart(u)).toBe(true); expect(t.apart(whole)).toBe(false); expect(hit(sim, u, 50)).toBe(0);
    run(sim, secs(1.2));
    expect(t.apart(u)).toBe(false); expect(u.hp).toBeCloseTo(u.maxHp * (0.3 + BRANCHES.meshless.power.with.heal), 0);
  });
  it('focus needs somebody to aim at', () => {
    const sim = duel('attention', 'fdm'), t = sim.traits!;
    call(sim, at(30), at(20)); run(sim, 1); expect(t.powers).toHaveLength(0);
    sim.spawnUnit(0, 'blackbox', at(26), at(20));
    const foe = sim.spawnUnit(1, 'karst', at(30), at(20)), other = sim.spawnUnit(1, 'karst', at(30), at(26));
    call(sim, foe.x, foe.y); run(sim, secs(1));
    expect(t.damage(foe, 100, 0, 0, false)).toBeCloseTo(100 * BRANCHES.attention.power.with.unit); expect(t.damage(other, 100, 0, 0, false)).toBeCloseTo(100);
  });
  it('convergence clears disturbances and phantoms', () => {
    const sim = duel('pinn', 'ensemble'), t = sim.traits!, u = sim.spawnUnit(0, 'blackbox', at(30), at(20)), foe = sim.spawnUnit(1, 'swarm', at(33), at(20));
    t.phantom(foe, 6, 0.5);
    expect(t.stages[1].phantoms).toBe(1);
    u.noisyUntil = 1e9; u.ood = 100;
    call(sim, at(31), at(20)); run(sim, secs(0.5));
    expect(u.noisyUntil).toBeLessThan(1e9); expect(t.stages[1].phantoms).toBe(0); expect(foe.dead).toBe(false);
  });
  it('the blockade slows, and stops production and gathering', () => {
    const sim = duel('kriging', 'fdm'), t = sim.traits!, b = sim.spawnBuilding(1, 'server', 30, 20, true), foe = sim.spawnUnit(1, 'upwind', at(33), at(20));
    call(sim, at(31), at(20)); run(sim, secs(1));
    expect(t.output(b)).toBe(-1); expect(t.pace(foe, 1)).toBeCloseTo(BRANCHES.kriging.power.with.pace);
  });
  it('the storm moves what the other side aims, and only that', () => {
    const sim = duel('ensemble', 'fdm'), t = sim.traits!;
    call(sim, at(30), at(20)); run(sim, secs(1));
    expect(t.bend(1, at(30), at(20))).not.toBeNull(); expect(t.bend(0, at(30), at(20))).toBeNull();
  });
});

describe('a whole match with branches', () => {
  it('runs the same twice for every branch, stays finite, and keeps its traces in a ring of fixed length', () => {
    for (const [i, id] of BRANCH_IDS.entries()) {
      const foe = BRANCH_IDS[(i + 3) % 8], play = (): { print: string; sim: Sim } => {
        const f = [BRANCHES[id].faction, BRANCHES[foe].faction] as const, sim = new Sim({ seed: 40 + i, factions: [...f], branches: true });
        const bots = [createAi(f[0], 0, 11 + i, { ...STANDARD_AI, branch: id }), createAi(f[1], 1, 1011 + i, { ...STANDARD_AI, branch: foe })];
        while (sim.winner === null && sim.tick < secs(420)) { for (const b of bots) b.update(sim); sim.step(); }
        return { print: sim.fingerprint(), sim };
      }, a = play();
      expect(play().print).toBe(a.print);
      expect(a.sim.traits!.stages.map((s) => s.branch)).toEqual([id, foe]);
      for (const u of a.sim.units.values()) expect(Number.isFinite(u.x + u.y + u.hp + a.sim.traits!.of(u).owed)).toBe(true);
      expect(a.sim.traits!.trails.x0).toHaveLength(TRAILS);
    }
  }, 240_000);
});

describe('what the review found', () => {
  const press = (sim: Sim, p: PlayerId, ...units: { id: number }[]): void => sim.issue({ c: 'toggleMode', player: p, units: units.map((u) => u.id) });
  /** Points taken from a siege gun, now and later. */
  const siege = (sim: Sim, to: ReturnType<Sim['spawnUnit']>, d: number): number => { const before = to.hp; applyDamage(sim, to, d, 'siege', 0, 1); return before - to.hp; };

  it('damage that is put off, shared or carried counts as after armour', () => {
    const k = ARMOR_MATRIX.siege.light;
    expect(k).toBeLessThan(1);
    const lag = duel('lagging', 'fdm'), r = rule('lagging', 'PhaseLagDamageBuffer'), a = lag.spawnUnit(0, 'theis', at(20), at(20));
    a.hp = a.maxHp = 500; a.shield = a.maxShield = 0;
    expect(siege(lag, a, 100)).toBeCloseTo(100 * (1 - r.held) * k);
    expect(lag.traits!.of(a).owed).toBeCloseTo(100 * r.held * r.settled * k);
    const less = duel('meshless', 'lagging'), s = rule('meshless', 'KernelSupportShare'), u = less.spawnUnit(0, 'upwind', at(20), at(20)), o = less.spawnUnit(0, 'upwind', at(22), at(20));
    run(less, 8);
    const hp = o.hp;
    siege(less, u, 20);
    expect(hp - o.hp).toBeCloseTo(20 * s.shared * s.passed * ARMOR_MATRIX.siege[UNITS.upwind.armor]);
    const net = duel('pinn', 'fdm'), m = BRANCHES.pinn.morph.with, g = net.spawnUnit(0, 'pinn', at(20), at(20)), f = net.spawnUnit(0, 'graph', at(21), at(20));
    run(net, 6);
    const all = g.hp;
    siege(net, f, 20);
    expect(all - g.hp).toBeCloseTo(20 * rule('pinn', 'PinnResidualImmunity').taken * m.share * m.passed * k);
  });
  it('the breacher shelters its friends, not itself, and its back stays weak', () => {
    const sim = duel('fdm', 'lagging'), u = sim.spawnUnit(0, 'karst', at(18), at(24)), friend = sim.spawnUnit(0, 'upwind', at(19), at(24)), m = BRANCHES.fdm.morph.with, behind = sim.spawnUnit(1, 'theis', at(3), at(24));
    run(sim, 12);
    u.facing = 0;
    expect(sim.traits!.of(friend).covered).toBe(true); expect(sim.traits!.of(u).covered).toBe(false);
    expect(sim.traits!.damage(u, 100, behind.id, 1, false)).toBeCloseTo(100 * m.rear);
  });
  it('the cloak costs energy, ends with it, covers nobody else and starts no fight', () => {
    const sim = duel('metamaterial', 'fdm'), t = sim.traits!, m = BRANCHES.metamaterial.morph.with, u = sim.spawnUnit(0, 'mirror', at(30), at(20)), friend = sim.spawnUnit(0, 'theis', at(31), at(20));
    run(sim, 8);
    expect(t.of(friend).cloaked).toBe(true);
    press(sim, 0, u); run(sim, 8);
    expect(t.of(u).hidden).toBe(true); expect(t.of(friend).cloaked).toBe(false);
    friend.dead = true;
    const foe = sim.spawnUnit(1, 'karst', at(35), at(20)), x = u.x;
    foe.holdFire = true;
    run(sim, 30);
    expect(u.x).toBeCloseTo(x, 0); expect(u.target).toBe(0);
    run(sim, secs(u.energy / (m.drain - 1)) + 24);
    expect(t.of(u).hidden).toBe(false);
  });
  it('nobody hides in the middle of a fight', () => {
    const sim = duel('metamaterial', 'fdm'), u = sim.spawnUnit(0, 'mirror', at(30), at(20));
    run(sim, 60); u.lastCombat = sim.tick;
    press(sim, 0, u); run(sim, 2);
    expect(sim.traits!.of(u).hidden).toBe(false);
  });
  it('the barrage needs eyes on its target', () => {
    const sim = duel('fdm', 'lagging');
    sim.fog[0].reveal(at(45), at(30), 6); run(sim, 8);
    expect(sim.fog[0].visibleAt(at(45), at(30))).toBe(false);
    sim.issue({ c: 'power', player: 0, x: at(45), y: at(30) }); run(sim, 1);
    expect(sim.traits!.powers).toHaveLength(0);
    sim.spawnUnit(0, 'upwind', at(44), at(30)); run(sim, 8);
    sim.issue({ c: 'power', player: 0, x: at(45), y: at(30) }); run(sim, 1);
    expect(sim.traits!.powers).toHaveLength(1);
  });
  it('a power slows meshless units like all others', () => {
    const sim = duel('kriging', 'meshless'), t = sim.traits!, u = sim.spawnUnit(1, 'upwind', at(30), at(20)), free = t.pace(u, 1);
    sim.issue({ c: 'power', player: 0, x: at(30), y: at(20) }); run(sim, secs(1));
    expect(t.pace(u, 0.3)).toBeCloseTo(free * BRANCHES.kriging.power.with.pace);
  });
  it('whoever is taken apart carries nothing for others', () => {
    const sim = duel('meshless', 'lagging'), t = sim.traits!, a = sim.spawnUnit(0, 'upwind', at(20), at(20)), b = sim.spawnUnit(0, 'upwind', at(22), at(20));
    run(sim, 8);
    t.of(b).apart = sim.tick + 100;
    const { hp } = b;
    expect(hit(sim, a, 20)).toBeCloseTo(20); expect(b.hp).toBe(hp);
  });
  it('an order keeps its terms: price back, and the brood that was paid for', () => {
    const sim = new Sim({ seed: 1, empty: true, factions: ['numerics', 'stochastics'], branches: true }), t = sim.traits!;
    sim.spawnBuilding(0, 'command', 1, 1, true); sim.spawnBuilding(1, Object.values(BUILDINGS).find((b) => b.faction === 'stochastics' && b.role === 'hall')!.id, 58, 42, true);
    const fvm = sim.spawnBuilding(0, 'fvm', 12, 2, true);
    sim.players[0].data = sim.players[0].compute = 1000;
    sim.issue({ c: 'train', player: 0, building: fvm.id, type: 'upwind' }); run(sim, 1);
    expect(fvm.queue).toHaveLength(1);
    t.grant(0, 'meshless');
    const { data } = sim.players[0];
    sim.issue({ c: 'cancelTrain', player: 0, building: fvm.id, index: 0 }); run(sim, 1);
    expect(sim.players[0].data - data).toBeCloseTo(UNITS.upwind.data, 0);
    const button = cardFor(sim, 0, [fvm], false, { m: 'none' }).find((b) => b?.id === 'train-mesh')!;
    expect(button.cost).toMatchObject({ data: sim.cost(0, UNITS.mesh.data), compute: sim.cost(0, UNITS.mesh.compute) });
  });
});

describe('the two stances', () => {
  it('a mixed group comes into step first', () => {
    const sim = duel('attention', 'fdm'), t = sim.traits!, a = sim.spawnUnit(0, 'graph', at(20), at(20)), b = sim.spawnUnit(0, 'graph', at(22), at(20)), c = sim.spawnUnit(0, 'blackbox', at(24), at(20));
    const press = (): void => { sim.issue({ c: 'toggleMode', player: 0, units: withStance([a, b, c], 'morph', sim) }); run(sim, 30); };
    sim.issue({ c: 'toggleMode', player: 0, units: [a.id] }); run(sim, 30);
    press(); expect([a, b].map((u) => t.second(u))).toEqual([true, true]);
    press(); expect([a, b].map((u) => t.second(u))).toEqual([false, false]);
    expect(t.second(c)).toBe(false);
  });
  it('the cannon waits for a full charge, or fires fast and light', () => {
    const shots = (rapid: boolean): { n: number; each: number } => {
      const sim = duel('lagging', 'fdm'), gun = sim.spawnUnit(0, 'tide', at(20), at(20)), foe = sim.spawnUnit(1, 'karst', at(26), at(20));
      foe.hp = foe.maxHp = 1e5; foe.holdFire = true; sim.issue({ c: 'hold', player: 1, units: [foe.id] });
      if (rapid) sim.issue({ c: 'toggleMode', player: 0, units: [gun.id] });
      let n = 0; run(sim, secs(12), (ev) => { for (const e of ev) if (e.e === 'beam') n++; });
      return { n, each: (1e5 - foe.hp) / n };
    };
    const slow = shots(false), fast = shots(true);
    expect(fast.n).toBeGreaterThan(slow.n * 1.7); expect(slow.each).toBeCloseTo(fast.each * (1 + BRANCHES.lagging.morph.with.gain), 1);
    expect(slow.n * slow.each).toBeGreaterThan(fast.n * fast.each);
  });
  it('a raised shield takes more for the others and does not fire', () => {
    const sim = duel('pinn', 'fdm'), t = sim.traits!, g = sim.spawnUnit(0, 'pinn', at(20), at(20)), u = sim.spawnUnit(0, 'blackbox', at(21), at(20)), m = BRANCHES.pinn.morph.with, d = 20 * rule('pinn', 'PinnResidualImmunity').taken;
    sim.issue({ c: 'toggleMode', player: 0, units: [g.id] }); run(sim, 8);
    expect(t.quiet(g)).toBe(true);
    expect(hit(sim, u, 20)).toBeCloseTo(d * (1 - m.raised));
  });
  it('the sniper puts all of its heads on one', () => {
    const sim = duel('attention', 'fdm'), t = sim.traits!, u = sim.spawnUnit(0, 'graph', at(20), at(20)), many = t.weapon(u)!;
    sim.issue({ c: 'toggleMode', player: 0, units: [u.id] }); run(sim, 1);
    const one = t.weapon(u)!, sum = many.damage * many.chain!.shares.reduce((a, b) => a + b, 0);
    expect(one.chain!.shares).toHaveLength(1); expect(one.damage).toBeGreaterThan(many.damage); expect(one.damage).toBeLessThan(sum);
  });
  it('a swarm splits on command, pays for it and has to wait', () => {
    const sim = duel('ensemble', 'fdm'), t = sim.traits!, u = sim.spawnUnit(0, 'swarm', at(16), at(24)), m = BRANCHES.ensemble.morph.with, { hp } = u;
    const press = (): void => { sim.issue({ c: 'toggleMode', player: 0, units: [u.id] }); run(sim, 1); };
    press(); expect(t.stages[0].phantoms).toBe(1); expect(u.hp).toBeCloseTo(hp * (1 - m.paid));
    press(); expect(t.stages[0].phantoms).toBe(1);
  });
  it('an implicit skirmisher is an anchor for its friends', () => {
    const sim = duel('meshless', 'lagging'), t = sim.traits!, a = sim.spawnUnit(0, 'upwind', at(20), at(20)), b = sim.spawnUnit(0, 'upwind', at(22), at(20));
    sim.issue({ c: 'toggleMode', player: 0, units: [b.id] }); run(sim, 8);
    expect(t.of(a).support).toBe(rule('meshless', 'KernelSupportShare').anchor); expect(t.of(a).mates).toBe(1); expect(t.of(b).support).toBe(1);
  });
});

describe('the choice of a computer player', () => {
  const sim = duel(null), took = (from: number, n: number, forced?: BranchId) => Array.from({ length: n }, (_, i) => new Pilot(0, from + i * 7919, forced).goal(sim));
  it('falls on either branch often enough to be met, in any place, and mostly on the one that more speaks for', () => {
    for (const faction of ['analyticals', 'numerics', 'agents', 'stochastics'] as const) {
      const own = new Sim({ seed: 1, empty: true, factions: [faction, 'numerics'], branches: true }), [a] = branchPair(faction);
      const share = Array.from({ length: 2000 }, (_, i) => new Pilot(0, 1 + i * 7919).goal(own)).filter((id) => id === a.id).length / 2000;
      expect(Math.min(share, 1 - share), faction).toBeGreaterThan(0.24);
    }
    expect(WHIM).toBeLessThan(0.5);
  });
  it('is the same again for the same seed, and never overrules a trial', () => {
    expect(took(5, 50)).toEqual(took(5, 50));
    expect(new Set(took(5, 200, 'fdm'))).toEqual(new Set(['fdm']));
    expect(new Set(took(5, 200, 'meshless'))).toEqual(new Set(['meshless']));
  });
});

describe('a map that is used up', () => {
  it('does not leave two computer players sitting at home: the workers go for the other side', () => {
    const sim = new Sim({ seed: 5, empty: true, factions: ['analyticals', 'numerics'], branches: true });
    sim.spawnBuilding(0, 'axiom', 6, 20, true); sim.spawnBuilding(1, 'command', 30, 20, true);
    for (const p of [0, 1] as const) { sim.players[p].data = sim.players[p].compute = 0; for (let i = 0; i < 6; i++) sim.spawnUnit(p, p === 0 ? 'probe' : 'rover', at(p === 0 ? 12 : 27), at(18 + i)); }
    sim.resources.clear();
    const bots = [0, 1].map((p) => createAi(sim.players[p].faction, p as PlayerId, 5 + p, STANDARD_AI));
    for (let i = 0; i < secs(200) && sim.winner === null; i++) { for (const b of bots) b.update(sim); sim.step(); }
    const hurt = [...sim.buildings.values()].some((b) => b.hp < b.maxHp) || sim.buildings.size < 2 || sim.units.size < 12;
    expect(hurt).toBe(true);
  });
});
