import { UNITS } from '../../data';
import type { Difficulty } from '../../ai';
import { DT, TILE } from '../../engine/constants';
import { Sim } from '../../engine/sim';
import type { Building, Unit } from '../../engine/types';
import { acts, at, hunt, raise, squad, within, type Beacon, type Debrief, type Director, type Goal, type Mission, type Play } from '../director';
import type { Choices } from '../progress';
import { army, base, many, share, surveyCar, type Names } from './parts';
import { ARRAYS, BRIEFING, DEBTS, EVENING, SCENES, STORYLETS } from './axioms.script';
import { t } from '../../i18n';

/**
 * Mission 5. Three shield arrays which no fire breaks, because they fill up again on a fixed cycle. What breaks them is
 * the delay of mission 3: a pulse that arrives just before the refill makes them take a reading that is out of date.
 */
/** Seconds: from the button to the arrival, how long before the refill it has to arrive, how long the shield is gone; reach in tiles. */
export const PULSE = { delay: 3, window: 2.4, open: 9, reload: 7, reach: 10 } as const;
const TRUCKS = { x: at(8), y: at(38) }, COUNCIL = { tx: 8, ty: 8 }, AWAY = { x: at(20), y: at(8) };
const SHIELD = 2400;
const FORCE: Record<Difficulty, { cycle: number; guards: readonly [number, number, number]; patrol: readonly [number, number]; every: number; chase: number; hp: number }> = {
  easy: { cycle: 14, guards: [3, 4, 5], patrol: [2, 4], every: 45, chase: 6, hp: 700 },
  standard: { cycle: 12, guards: [4, 6, 7], patrol: [2, 5], every: 42, chase: 12, hp: 800 },
};
interface Shielded { b: Building; clock: number; open: number }

function build(d: Director, level: Difficulty, fromTurn: boolean, choices: Choices): Play {
  const sim = new Sim({ seed: 75, map: 'standard', factions: ['analyticals', 'analyticals'], empty: true }), force = FORCE[level], names: Names = new Map();
  Object.assign(sim.players[0], { data: 350, compute: 250 });
  const { hall, probes } = base(sim, 1, 6);
  // Two wells are left to us; the council has shut the others.
  sim.wells.filter((w) => within(w, hall, 12)).slice(2).forEach((w) => { w.amount = Math.min(w.amount, 5); });
  probes.slice(0, 2).forEach((u) => sim.issue({ c: 'gather', player: 0, units: [u.id], target: [...sim.resources.values()].find((r) => r.extractor)!.id }));
  squad(sim, 0, many(fromTurn ? 9 : 6, 'theis'), 48, 35, Math.PI);
  const car = surveyCar(sim, names, 50, 36);

  const council = raise(sim, 1, 'axiom', COUNCIL.tx, COUNCIL.ty);
  names.set(council.id, { name: t('解析議會'), text: t('不在這次突圍的路上。') });
  const arrays: Shielded[] = ARRAYS.map((a, i) => {
    const b = raise(sim, 1, 'boundary', a.x, a.y);
    Object.assign(b, { hp: force.hp, maxHp: force.hp, shield: SHIELD, maxShield: SHIELD });
    names.set(b.id, { name: t('護盾陣列「{0}」', a.label), text: t('護盾定時回充。') });
    sim.fog[0].reveal(b.x, b.y, 3);
    return { b, clock: force.cycle - i * 3, open: 0 };
  });
  const guards = arrays.map(({ b }, i) => squad(sim, 1, many(force.guards[i], 'theis'), b.tx - 2, b.ty - 2, 0));
  const han = squad(sim, 1, ['mirror'], arrays[1].b.tx - 3, arrays[1].b.ty + 3, 0)[0];
  Object.assign(han, { hp: 420, maxHp: 420, shield: 200, maxShield: 200, holdFire: true });
  names.set(han.id, { name: t('基準二　韓序'), text: t('同一期的觀測官。') });
  sim.issue({ c: 'hold', player: 1, units: [...guards.flat(), han].map((u) => u.id) });

  let pulse: { array: Shielded; in: number } | null = null, reload = 0, misses = 0, struck = 0, wasted = false, knew = false, hits = 0, coming = 0, patrols = 0, next = 45, leaving = false, hanGone = false, hanDead = false, unlocked = false;
  const chasers: Unit[] = [];

  const left = (): Shielded[] => arrays.filter((a) => !a.b.dead);
  const far = (a: Shielded): number => Math.hypot(a.b.x - car.x, a.b.y - car.y);
  const nearest = (): Shielded | undefined => left().filter((a) => far(a) <= PULSE.reach * TILE).sort((p, q) => far(p) - far(q))[0];

  const unlock = (): void => {
    if (unlocked || d.outcome !== 'running') return;
    unlocked = true;
    d.turned = true;
    d.enter('pulse');
    const { b } = left()[0];
    d.show({ x: b.x, y: b.y, lines: SCENES.turn.lines }, { x: car.x, y: car.y, lines: SCENES.car.lines });
  };
  const send = (): void => {
    const array = nearest();
    if (!array) return;
    pulse = { array, in: PULSE.delay };
    reload = PULSE.reload;
    sim.events.push({ e: 'subside', x: array.b.x, y: array.b.y });
  };
  const arrive = (a: Shielded): void => {
    if (a.b.dead || a.open > 0) return;
    if (a.clock > PULSE.window) { misses++; d.remark(a.clock > force.cycle - PULSE.delay ? 'late' : 'early'); return; }
    a.open = PULSE.open;
    a.b.shield = 0;
    if (hits++ === 0) d.say(SCENES.hit.lines, true);
  };
  const shields = (): void => {
    for (const a of left()) {
      a.clock -= DT;
      if (a.open > 0) { a.open -= DT; a.b.shield = 0; }
      if (a.clock > 0) continue;
      a.clock += force.cycle;
      if (a.open > 0) continue;
      // A refill in the face of an attack is what shows how it works.
      if (!wasted && a.b.shield < a.b.maxShield * 0.85) {
        wasted = true;
        if (!fromTurn) { d.say(SCENES.refilled.lines, true); d.after(8, unlock); }
      }
      a.b.shield = a.b.maxShield;
    }
  };

  /** The former colleague leaves as soon as it gets serious; whoever wants to shoot at that car has to run after it. */
  const colleague = (): void => {
    if (hanGone || hanDead) return;
    if (han.dead) { hanDead = true; d.say(SCENES.hanDead.lines, true); return; }
    if (!leaving && !arrays[1].b.dead && han.hp >= han.maxHp * 0.85) return;
    if (!leaving) { leaving = true; sim.issue({ c: 'move', player: 1, units: [han.id], x: AWAY.x, y: AWAY.y }); }
    if (army(sim).some((u) => within(u, han, UNITS.theis.weapon.range + 3)) && !within(han, AWAY, 3)) return;
    hanGone = true;
    sim.units.delete(han.id);
    names.delete(han.id);
    d.say(SCENES.hanLeaves.lines);
  };

  const count = (): void => {
    const n = 3 - left().length;
    if (n === struck) return;
    struck = n;
    if (n < 3) { d.say((n === 1 ? SCENES.first : SCENES.second).lines); unlock(); return; }
    d.turned = unlocked = true;
    d.enter('escape');
    d.say(SCENES.third.lines, true);
    coming = force.chase;
    chasers.push(...squad(sim, 1, many(coming, 'theis'), 14, 16, Math.PI));
  };

  const tick = (): void => {
    council.hp = council.maxHp;
    if (sim.tick === 1) { d.enter('siege'); if (fromTurn) d.after(1, unlock); else d.say(SCENES.opening.lines); }
    if (car.dead) { d.lose(t('觀測車損毀，原始紀錄沒有帶出去。'), SCENES.lostCar.lines); return; }
    if (hall.dead && d.phase !== 'escape') { d.lose(t('舊校區失守，沒有井可以用了。'), SCENES.lostBase.lines); return; }
    shields();
    reload = Math.max(0, reload - DT);
    if (pulse && (pulse.in -= DT) <= 0) { const p = pulse; pulse = null; arrive(p.array); }
    if (!knew && !fromTurn && arrays.some((a) => a.b.shield < a.b.maxShield)) { knew = true; d.say(SCENES.known.lines); }
    if (d.now > 170) unlock();
    colleague();
    count();
    if (d.phase !== 'escape' && d.now >= next) {
      next = d.now + force.every;
      coming = Math.min(force.patrol[1], force.patrol[0] + Math.floor(patrols++ / 2));
      chasers.push(...squad(sim, 1, many(coming, 'theis'), 27, 12, 0));
      d.remark('patrol');
    }
    if (sim.tick % 24 === 0) hunt(sim, 1, chasers, d.phase === 'escape' ? [car, ...army(sim)] : army(sim));
    if (d.phase === 'escape' && within(car, TRUCKS, 3.5)) { d.say(SCENES.escaped.lines, true); d.win(); }
  };

  return {
    sim, view: { x: at(48), y: at(35) }, storylets: STORYLETS, names, tick, alike: true,
    goals(): Goal[] {
      const n = 3 - left().length, won = d.outcome === 'won';
      const spare: Goal = { id: 'spare', side: true, text: t('不擊毀基準二，讓它撤離'), state: hanDead ? 'failed' : hanGone || won ? 'done' : 'open' };
      const three: Goal = { id: 'arrays', text: t('擊破三座護盾陣列'), state: n === 3 ? 'done' : 'open', live: t('{0}／3', n) };
      if (n < 3) return [three, { id: 'car', text: t('觀測車帶著原始紀錄，不得損毀'), state: 'open', live: `${share(car)}%` }, spare];
      return [three, { id: 'out', text: t('觀測車開到老周的卡車'), state: won ? 'done' : 'open', live: `${share(car)}%` }, spare];
    },
    beacons(): Beacon[] {
      const marks: Beacon[] = left().map((a) => ({ x: a.b.x, y: a.b.y, r: 50, kind: 'strike', label: a.open > 0 ? t('護盾失效 {0}', Math.ceil(a.open)) : t('回充 {0}', Math.ceil(a.clock)) }));
      if (d.phase === 'escape') marks.push({ ...TRUCKS, r: 3.5 * TILE, kind: 'go', label: t('老周的卡車') });
      return marks;
    },
    levers() {
      if (!unlocked || left().length === 0) return [];
      const a = nearest();
      const hint = pulse ? t('脈衝 {0} 秒後抵達', Math.ceil(pulse.in)) : reload > 0 ? t('重新充能 {0} 秒', Math.ceil(reload)) : !a ? t('觀測車要在陣列 {0} 格以內', PULSE.reach) : a.open > 0 ? t('護盾失效，進攻') : t('{0} 秒後回充，倒數 3 到 5 時按下', Math.ceil(a.clock));
      return [{ id: 'pulse', label: t('延遲脈衝'), hint, ready: !pulse && reload <= 0 && !!a && a.open <= 0, run: send }];
    },
    gauge: () => null,
    countdown: () => null,
    facts: () => ({
      cycle: force.cycle, misses, coming, car: share(car), collapsed: left().some((a) => a.open > 0), soon: left().some((a) => a.clock < 6 && far(a) <= PULSE.reach * TILE),
      firing: army(sim).some((u) => { const t = sim.entity(u.target); return !!t && arrays.some((a) => a.b === t); }), nearHan: !leaving && !hanDead && army(sim).some((u) => within(u, han, 8)),
    }),
    debrief(): Debrief {
      const outcome: Choices = { spared: !hanDead };
      return { frames: acts(EVENING, { ...choices, ...outcome }), choices: [], debts: Object.values(DEBTS), outcome };
    },
  };
}

export const AXIOMS: Mission = {
  id: 'axiom', title: t('叛離公理'), subtitle: t('第 5 關'), map: 'standard', victory: t('紀錄帶出來了'), briefing: (c) => acts(BRIEFING, c),
  orders: () => [{ text: t('擊破三座護盾陣列') }, { text: t('帶原始紀錄突圍到西南方的卡車') }, { text: t('不擊毀舊同僚的觀測車「基準二」'), side: true }],
  without: ['sanctum', 'axiom'], build,
};
