import type { UnitType } from '../../data';
import type { Difficulty } from '../../ai';
import { DT, TILE } from '../../engine/constants';
import { Sim } from '../../engine/sim';
import type { Unit } from '../../engine/types';
import { acts, alive, at, hunt, raise, squad, within, type Beacon, type Debrief, type Director, type Goal, type Mission, type Play } from '../director';
import type { Choices } from '../progress';
import { army, many, share, surveyCar, type Names } from './parts';
import { BRIEFING, DEBTS, EVENING, OLD_WELLS, SCENES, STORYLETS } from './unmapped.script';
import { t } from '../../i18n';

/**
 * Mission 3. No base, a borrowed vehicle and four old wells on the way to one that no drawing shows. When it is opened,
 * its water shows what the theory of the council leaves out: it goes on falling after the pump has stopped. The same
 * delay then wakes the hive, and everybody has to get back over the river.
 */
const CAMP = { tx: 8, ty: 37 }, SEVEN = { tx: 56, ty: 6 }, HIVE = { tx: 52, ty: 37 };
const LIGHT = 5, REACH = 2.8;
/** What the lamps say and what the public drawing says. */
const READ = [[61, 70], [48, 66], [41, 65], [33, 64]] as const;
/** Whoever comes when a lamp goes on. */
const NEIGHBOURS: readonly (readonly UnitType[])[] = [many(3, 'upwind'), many(2, 'theis'), many(4, 'upwind'), ['mesh', 'upwind', 'upwind']];
/** Seconds of the test: opening, pumping, falling on after the stop, turning back. */
const TEST = { open: 5, pump: 8, lag: 10, back: 9 } as const;
export const BOARD = 40;
const FORCE: Record<Difficulty, { packs: readonly number[]; first: number; more: number; every: number }> = {
  easy: { packs: [3, 4, 4, 3, 4], first: 4, more: 1, every: 18 },
  standard: { packs: [4, 6, 6, 4, 6], first: 6, more: 1, every: 15 },
};
const WAY = [t('東方'), t('東南'), t('南方'), t('西南'), t('西方'), t('西北'), t('北方'), t('東北')] as const;

function build(d: Director, level: Difficulty, fromTurn: boolean, choices: Choices): Play {
  const sim = new Sim({ seed: 73, map: 'river', factions: ['analyticals', 'stochastics'], empty: true }), force = FORCE[level], names: Names = new Map();
  Object.assign(sim.players[0], { data: 0, compute: 0 });
  const camp = raise(sim, 0, 'server', CAMP.tx, CAMP.ty), shed = raise(sim, 0, 'server', CAMP.tx + 1, CAMP.ty + 4);
  for (const b of [camp, shed]) names.set(b.id, { name: t('老周的營地'), text: t('車隊在這裡等。') });
  const [sx, sy] = fromTurn ? [SEVEN.tx - 2, SEVEN.ty + 3] : [CAMP.tx + 6, CAMP.ty];
  squad(sim, 0, many(fromTurn ? 7 : 5, 'theis'), sx, sy);
  if (fromTurn) squad(sim, 0, many(3, 'upwind'), sx - 3, sy);
  const car = surveyCar(sim, names, sx - 2, sy + 1), anvil = squad(sim, 0, ['mesh'], sx + 2, sy + 1)[0];
  Object.assign(car, { hp: 320, maxHp: 320, shield: 180, maxShield: 180 });
  Object.assign(anvil, { hp: 420, maxHp: 420 });
  names.set(anvil.id, { name: t('鐵砧號'), text: t('借的。要還。') });

  const hive = raise(sim, 1, 'prior', HIVE.tx, HIVE.ty);
  names.set(hive.id, { name: t('母巢') });
  const nests: readonly [number, number][] = [[24, 21], [36, 20], [40, 27], [30, 31], [52, 10]];
  const asleep = nests.flatMap(([x, y], i) => (fromTurn && i === 4 ? [] : squad(sim, 1, [...many(force.packs[i], 'swarm'), ...(i === 2 ? ['lurker' as UnitType] : [])], x, y, Math.PI)));
  sim.issue({ c: 'hold', player: 1, units: asleep.map((u) => u.id) });

  const known = choices.station === 'lost' ? 2 : 4;
  const wells = OLD_WELLS.map((o, i) => ({ x: at(o.tx) + TILE / 2, y: at(o.ty), label: o.label, lit: false, for: 0, known: i < known, i }));
  const seven = { x: at(SEVEN.tx), y: at(SEVEN.ty) };
  const lamps: { x: number; y: number }[] = [], swarm: Unit[] = [];
  let lit = 0, head = 86, test = 0, step = 0, boarding = 0, coming = 0, waves = 0, next = 0, hadAnvil = true, foes = asleep.length;

  const unlit = () => wells.filter((w) => !w.lit && w.known);
  const target = () => unlit()[0] ?? seven;
  const wave = (): void => {
    coming = force.first + force.more * waves++;
    const n = coming;
    swarm.push(...squad(sim, 1, [...many(n, 'swarm'), ...(waves % 3 === 0 ? ['lurker' as UnitType] : [])], waves % 2 ? 46 : 50, 33, Math.PI));
    d.remark('wave');
  };
  const wake = (): void => {
    d.turned = true;
    d.enter('run');
    next = 5;
    sim.issue({ c: 'stop', player: 1, units: asleep.filter((u) => !u.dead).map((u) => u.id) });
    swarm.push(...asleep);
    sim.fog[0].reveal(hive.x, hive.y, 6);
    d.show({ x: hive.x, y: hive.y, lines: SCENES.wake.lines }, { x: camp.x, y: camp.y, lines: SCENES.run.lines });
  };

  const march = (): void => {
    for (const w of wells) {
      if (w.lit) continue;
      if (!within(car, w, REACH)) { w.for = 0; continue; }
      w.for += DT;
      if (w.for < LIGHT) continue;
      w.lit = true;
      lamps.push(w);
      squad(sim, 0, NEIGHBOURS[lit], Math.floor(w.x / TILE) - 2, Math.floor(w.y / TILE) + 2);
      d.say([SCENES.lit1, SCENES.lit2, SCENES.lit3, SCENES.lit4][lit++].lines);
      d.after(7, () => d.remark('lit'));
    }
    if (within(car, seven, REACH)) { d.enter('test'); d.say(SCENES.arrive.lines, true); }
  };
  /** The heart of the story: a curve that everybody can watch. */
  const measure = (): void => {
    const s = (test += DT), { open, pump, lag, back } = TEST;
    const say = (n: number, lines: typeof SCENES.pump.lines): void => { if (step < n) { step = n; d.say(lines, true); } };
    if (s < open) return;
    if (s < open + pump) { say(1, SCENES.pump.lines); head -= 2.6 * DT; }
    else if (s < open + pump + lag) { if (step < 2) say(2, SCENES.stop.lines); else if (s > open + pump + 2.5) say(3, SCENES.lag.lines); head -= 1.75 * DT; }
    else { say(4, SCENES.back.lines); head += 0.6 * DT; }
    if (s >= open + pump + lag + back) wake();
  };

  const tick = (): void => {
    for (const b of [camp, shed]) b.hp = b.maxHp;
    hive.hp = hive.maxHp;
    if (sim.tick === 1) {
      if (fromTurn) { d.enter('test'); test = TEST.open + TEST.pump + TEST.lag + TEST.back - 1; head = 50; step = 4; } else { d.enter('march'); d.say(SCENES.opening.lines); }
    }
    for (const p of lamps) sim.fog[0].reveal(p.x, p.y, 9);
    if (d.phase !== 'march') sim.fog[0].reveal(seven.x, seven.y, 7);
    const now = alive(sim, 1).length;
    if (now < foes) d.remark('swarmDown');
    foes = now;
    if (hadAnvil && anvil.dead) { hadAnvil = false; d.remark('anvilDown'); }
    if (car.dead) { d.lose(t('基準觀測車損毀，讀數沒有送出去。'), SCENES.lostCar.lines); return; }
    if (d.phase === 'march') { march(); return; }
    if (d.phase === 'test') { measure(); return; }
    if (d.inPhase >= next && waves < 9) { next = d.inPhase + force.every; wave(); }
    if (sim.tick % 24 === 0) hunt(sim, 1, swarm, alive(sim, 0));
    if (d.phase === 'run') {
      if (within(car, camp, 5)) { d.enter('board'); next = 6; d.say(SCENES.board.lines, true); }
      return;
    }
    boarding = within(car, camp, 9) ? boarding + DT : boarding;
    if (boarding < BOARD) return;
    d.say((returned() ? SCENES.anvilHome : SCENES.anvilLost).lines, true);
    d.win();
  };
  const returned = (): boolean => !anvil.dead && within(anvil, camp, 12);

  return {
    sim, view: { x: at(sx), y: at(sy) }, storylets: STORYLETS, names, tick,
    goals(): Goal[] {
      const over = d.outcome === 'won', wellsGoal: Goal = { id: 'wells', side: true, text: t('點亮老井，每口換一支增援'), state: lit === 4 ? 'done' : d.turned ? 'failed' : 'open', live: t('{0}／4', lit) };
      const back: Goal = { id: 'anvil', side: true, text: t('鐵砧號要還'), state: anvil.dead ? 'failed' : over ? (returned() ? 'done' : 'failed') : 'open', live: anvil.dead ? undefined : `${share(anvil)}%` };
      if (!d.turned) return [{ id: 'seven', text: d.phase === 'test' ? t('守住七號井，等讀數') : t('觀測車開到七號井'), state: 'open' }, wellsGoal, back];
      return [
        { id: 'seven', text: t('開啟七號井'), state: 'done' },
        { id: 'home', text: d.phase === 'board' ? t('守住營地，等車隊發動') : t('觀測車撤回西岸營地'), state: over ? 'done' : 'open', live: `${share(car)}%` },
        wellsGoal, back,
      ];
    },
    beacons(): Beacon[] {
      if (d.phase === 'march') {
        return [...unlit().map((w): Beacon => ({ x: w.x, y: w.y, r: REACH * TILE, kind: 'go', label: w.for > 0 ? t('點燈 {0}', Math.ceil(LIGHT - w.for)) : w.label })), { x: seven.x, y: seven.y, r: REACH * TILE, kind: 'strike', label: t('七號井（推測）') }];
      }
      if (d.phase === 'test') return [{ x: seven.x, y: seven.y, r: 6 * TILE, kind: 'hold', label: t('七號井') }];
      return [{ x: camp.x, y: camp.y, r: (d.phase === 'board' ? 9 : 5) * TILE, kind: d.phase === 'board' ? 'hold' : 'go', label: t('老周的營地') }];
    },
    gauge: () => (d.phase === 'test' && test > TEST.open ? { label: t('七號井水位'), value: head, max: 100, line: 40, grace: null, note: test < TEST.open + TEST.pump ? t('試抽中') : test < TEST.open + TEST.pump + TEST.lag ? t('已停抽') : t('回升') } : null),
    countdown: () => (d.phase === 'board' ? { label: t('車隊發動'), seconds: Math.max(0, Math.ceil(BOARD - boarding)) } : null),
    facts: () => {
      const t = target(), dx = (t.x - car.x) / TILE, dy = (t.y - car.y) / TILE, far = Math.hypot(dx, dy), last = READ[Math.max(0, lit - 1)];
      return {
        read: last[0], head: Math.floor(head), map: last[1], unlit: unlit().length, way: WAY[Math.round((Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8], near: Math.max(1, Math.floor(far * 0.85)), far: Math.ceil(far * 1.15),
        lag: TEST.lag, eastBank: car.x > 34 * TILE, packs: 4, more: force.packs[1] + 3, nearHive: army(sim).some((u) => within(u, hive, 11)), anvil: anvil.dead ? 100 : share(anvil), car: share(car), coming, swell: coming + 4, onBridge: d.phase === 'run' && car.x < 34 * TILE && car.x > 25 * TILE,
      };
    },
    debrief(): Debrief {
      const outcome: Choices = { wells: lit, anvil: returned() };
      return { frames: acts(EVENING, { ...choices, ...outcome }), choices: [], debts: Object.values(DEBTS), outcome };
    },
  };
}

export const UNMAPPED: Mission = {
  id: 'unmapped', title: t('未繪製的地下'), subtitle: t('第 3 關'), map: 'river', victory: t('七號井打開了'), briefing: (c) => acts(BRIEFING, c),
  orders: () => [{ text: t('帶基準觀測車抵達七號井') }, { text: t('帶著讀數撤回西岸') }, { text: t('點亮沿路四口老井，每口換一支增援'), side: true }, { text: t('鐵砧號要還'), side: true }],
  without: ['sanctum'], build,
};
