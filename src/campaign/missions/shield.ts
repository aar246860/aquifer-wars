import { UNITS, type UnitType } from '../../data';
import type { Difficulty } from '../../ai';
import { DT, TILE } from '../../engine/constants';
import { Sim } from '../../engine/sim';
import type { Building, Unit } from '../../engine/types';
import { acts, alive, at, hunt, raise, squad, within, type Beacon, type Debrief, type Director, type Goal, type Mission, type Play } from '../director';
import type { Choices } from '../progress';
import { army, base, many, pumping, share, surveyCar, type Names } from './parts';
import { BRIEFING, CACHES, DEBTS, EVENING, SCENES, STORYLETS } from './shield.script';
import { t } from '../../i18n';

/**
 * Mission 2. The straight way leads over the fault, where shields hold 70 %. Its middle sinks, sooner the more water
 * we draw, and cuts the supply off. Then the player has to choose: the last cache while it is weak, or the post in the
 * west, for which the guards come back.
 */
const POST = { tx: 9, ty: 37 }, MIDDLE = { tx: 29, ty: 22 }, CAMP = { tx: 52, ty: 37 };
const FORCE: Record<Difficulty, { guards: readonly [number, number, number]; full: number; back: number; raids: readonly number[]; load: number }> = {
  easy: { guards: [4, 6, 6], full: 8, back: 34, raids: [2, 3, 4], load: 40 },
  standard: { guards: [5, 8, 8], full: 10, back: 28, raids: [3, 4, 5], load: 55 },
};
const RAIDS_AT = [8, 32, 58] as const;
/** Water under the middle of the corridor: where it starts, where the ground gives way, and what it loses per second by itself and through each probe that pumps. */
export const CORRIDOR = { start: 74, breaks: 40, loss: 0.32, probe: 0.14 } as const;
const OBSERVERS = [t('觀測員 許衡'), t('觀測員 戴寧'), t('觀測員 方序')] as const;

function build(d: Director, level: Difficulty, fromTurn: boolean, choices: Choices): Play {
  const sim = new Sim({ seed: 72, map: 'fault', factions: ['analyticals', 'agents'], empty: true }), force = FORCE[level], names: Names = new Map();
  Object.assign(sim.players[0], { data: fromTurn ? 300 : 250, compute: 200 });
  const { hall, probes } = base(sim, 0, 6), troops = (choices.report === 'partial' ? 7 : 5) + (fromTurn ? 3 : 0);
  const [px, py] = fromTurn ? [27, 19] : [16, 12];
  const first = squad(sim, 0, many(troops, 'theis'), px, py), car = surveyCar(sim, names, px - 2, py - 1);
  if (choices.report === 'partial') names.set(first[0].id, { name: t('督戰官') });
  probes.slice(0, 2).forEach((u) => sim.issue({ c: 'gather', player: 0, units: [u.id], target: [...sim.resources.values()].find((r) => r.extractor)!.id }));

  const camp = raise(sim, 1, 'datalake', CAMP.tx, CAMP.ty);
  names.set(camp.id, { name: t('代理機集結場'), text: t('不在這次任務之內。') });
  const caches: Building[] = CACHES.map((c, i) => { const b = raise(sim, 1, 'tokenCache', c.x, c.y); b.hp = b.maxHp = 600; names.set(b.id, { name: t('校正站 {0}', i + 1), text: t('附近的代理機不會失準。') }); sim.fog[0].reveal(b.x, b.y, 3); return b; });
  const guards = caches.map((b, i) => (fromTurn && i < 2 ? [] : squad(sim, 1, [...many(force.guards[i], 'blackbox'), ...(i === 2 ? ['pinn' as UnitType] : [])], b.tx - 1, b.ty + 2, Math.PI)));
  const post = raise(sim, 0, 'boundary', POST.tx, POST.ty);
  Object.assign(post, { hp: 700, maxHp: 700, shield: 200, maxShield: 200 });
  names.set(post.id, { name: t('四號觀測站'), text: t('三年沒有中斷的斷層讀數。') });
  const middle = { x: at(MIDDLE.tx), y: at(MIDDLE.ty) };

  let corridor: number = CORRIDOR.start, capped = false, sunk = false, loaded = 0, loading = false, home = false, gone = false, coming = 0, back = 0, probeCount = probes.length;
  let truck: Unit | null = null, data: Unit | null = null, crew: Unit[] = [];
  const raiders: Unit[] = [], safe = new Set<number>();
  const left = (): Building[] => caches.filter((b) => !b.dead), people = (): number => crew.filter((u) => !u.dead).length;
  const watch = (): Unit[] => guards[2].filter((u) => !u.dead);

  const sink = (): void => {
    sunk = true;
    d.sag(middle.x, middle.y);
    d.sag(middle.x + 4 * TILE, middle.y + 2 * TILE);
    if (truck && !truck.dead) { truck.x = truck.px = middle.x; truck.y = truck.py = middle.y; sim.issue({ c: 'stop', player: 0, units: [truck.id] }); }
    d.enter('sinking');
    d.after(2, () => {
      d.turned = true;
      d.enter('choice');
      if (truck) { sim.units.delete(truck.id); names.delete(truck.id); }
      crew = squad(sim, 0, many(3, 'probe'), POST.tx + 1, POST.ty + 3);
      crew.forEach((u, i) => names.set(u.id, { name: OBSERVERS[i] }));
      data = squad(sim, 0, ['mirror'], POST.tx + 3, POST.ty + 1)[0];
      Object.assign(data, { hp: 240, maxHp: 240, shield: 140, maxShield: 140 });
      names.set(data.id, { name: t('資料車') });
      // They have work to do and do not run after anybody.
      sim.issue({ c: 'hold', player: 0, units: [...crew, data].map((u) => u.id) });
      const last = caches[2];
      // Half of the garrison marches off to the west: the last one is as weak as it will ever be.
      raiders.push(...guards[2].splice(Math.ceil(guards[2].length / 2)));
      sim.fog[0].reveal(last.x, last.y, 7);
      d.show({ x: middle.x, y: middle.y, lines: SCENES.sunk.lines }, { x: post.x, y: post.y, lines: SCENES.order.lines }, { x: last.x, y: last.y, lines: SCENES.choice.lines });
      force.raids.forEach((n, i) => d.after(RAIDS_AT[i], () => {
        if (home || gone) return;
        coming = n;
        raiders.push(...squad(sim, 1, many(n, 'blackbox'), 22, 44, Math.PI));
        d.remark('raid');
      }));
    });
  };

  const tick = (): void => {
    camp.hp = camp.maxHp;
    if (sim.tick === 1) {
      if (fromTurn) { for (const b of caches.slice(0, 2)) sim.destroyBuilding(b); d.enter('corridor'); corridor = CORRIDOR.breaks; } else { d.enter('advance'); d.say(SCENES.opening.lines); }
    }
    for (const ev of sim.events) {
      if (ev.e === 'runaway') d.remark('runaway');
      else if (ev.e === 'death' && ev.unit && crew.some((u) => u.id === ev.id)) d.remark('observerDown');
    }
    const now = alive(sim, 0, 'probe').length - people();
    if (now < probeCount) d.remark('probeDown');
    probeCount = now;
    if (car.dead) { d.lose(t('基準觀測車損毀，讀數中斷。'), SCENES.lostCar.lines); return; }
    if (!capped && !fromTurn && army(sim).some((u) => sim.onFault(u))) { capped = true; d.say(SCENES.capped.lines); }

    if (d.phase === 'advance' && left().length < 3) {
      d.enter('corridor');
      d.say(SCENES.first.lines);
      truck = squad(sim, 0, ['rover'], 20, 12)[0];
      names.set(truck.id, { name: t('補給車') });
      sim.issue({ c: 'move', player: 0, units: [truck.id], x: middle.x, y: middle.y });
      d.after(6, () => { if (!sunk) d.say(SCENES.signal.lines); });
    }
    if (d.phase === 'corridor') {
      corridor -= (CORRIDOR.loss + CORRIDOR.probe * pumping(sim)) * DT;
      if (corridor <= CORRIDOR.breaks || left().length < 2) sink();
    }
    if (left().length === 0) {
      if (loaded >= force.load && data && !data.dead) home = true;
      d.say(SCENES.won.lines, true);
      d.win();
      return;
    }
    if (d.phase !== 'choice') return;

    if (sim.tick % 24 === 0) hunt(sim, 1, raiders, [post, ...crew, ...(data ? [data] : [])]);
    // Whoever left the last cache for the west comes back, a pair at a time.
    if (d.inPhase - back >= force.back) {
      back = d.inPhase;
      if (watch().length < force.full) { guards[2].push(...squad(sim, 1, many(2, 'blackbox'), caches[2].tx + 3, caches[2].ty + 2, Math.PI)); d.remark('back'); }
    }
    if (home || gone || !data) return;
    const near = crew.some((u) => !u.dead && within(u, post, 4)) && within(data, post, 5);
    if (!post.dead && !data.dead && loaded < force.load && near) {
      if (!loading) { loading = true; d.say(SCENES.loading.lines); }
      loaded += DT;
      if (loaded >= force.load) d.say(SCENES.loaded.lines);
    }
    for (const u of crew) if (!u.dead && within(u, hall, 6)) safe.add(u.id);
    if (loaded >= force.load && within(data, hall, 6)) { home = true; d.say(SCENES.home.lines); }
    else if (data.dead || (post.dead && loaded < force.load)) { gone = true; d.say(SCENES.stationLost.lines); }
  };

  return {
    sim, view: { x: at(px), y: at(py) }, storylets: STORYLETS, names, tick,
    goals(): Goal[] {
      const main: Goal = { id: 'caches', text: t('拆除走廊上的三座校正站'), state: left().length === 0 ? 'done' : 'open', live: t('{0}／3', 3 - left().length) };
      if (!d.turned) return [main, { id: 'car', text: t('基準觀測車不得損毀'), state: 'open', live: `${share(car)}%` }];
      const over = d.outcome === 'won', ready = loaded >= force.load;
      return [
        main,
        { id: 'station', side: true, text: !ready ? t('守住四號站，等資料車裝完讀數') : t('資料車沿西緣開回基地'), state: home ? 'done' : gone || over ? 'failed' : 'open', live: home || gone ? undefined : ready ? undefined : t('{0} 秒', Math.ceil(force.load - loaded)) },
        { id: 'people', side: true, text: t('三名觀測員存活'), state: people() < 3 ? 'failed' : home ? 'done' : over ? 'failed' : 'open', live: t('{0} 人', people()) },
      ];
    },
    beacons(): Beacon[] {
      const marks: Beacon[] = left().slice(0, d.turned ? 3 : 1).map((b) => ({ x: b.x, y: b.y, r: 46, kind: 'strike', label: names.get(b.id)!.name }));
      if (d.phase === 'choice' && data && !home && !gone) marks.push(loaded < force.load ? { x: post.x, y: post.y, r: 5 * TILE, kind: 'hold', label: t('四號站') } : { x: hall.x, y: hall.y, r: 6 * TILE, kind: 'go', label: t('資料車返回') });
      return marks;
    },
    gauge: () => (d.phase === 'corridor' ? { label: t('走廊中段水位'), value: corridor, max: 100, line: CORRIDOR.breaks, grace: null, note: t('低於 {0} 就會下陷', CORRIDOR.breaks) } : null),
    countdown: () => null,
    facts: () => {
      const rate = CORRIDOR.loss + CORRIDOR.probe * pumping(sim), eta = Math.max(5, Math.round((corridor - CORRIDOR.breaks) / rate));
      return {
        corridor: Math.floor(corridor), from: Math.max(3, Math.round(eta * 0.8)), to: Math.round(eta * 1.2), pumping: pumping(sim), load: force.load, people: people(), guards: watch().length, coming, car: share(car),
        helping: army(sim).filter((u) => u !== data && within(u, post, 9)).length >= 2, stationUp: !post.dead, report: choices.report ?? 'honest', onSunk: sunk && army(sim).filter((u) => within(u, middle, UNITS.theis.weapon.range - 1.5)).length >= 2,
      };
    },
    debrief(): Debrief {
      const outcome: Choices = { station: home ? 'saved' : 'lost' };
      return { frames: acts(EVENING, { ...choices, ...outcome }), choices: [], debts: Object.values(DEBTS), outcome };
    },
  };
}

export const SHIELD_MISSION: Mission = {
  id: 'shield', title: t('七成護盾'), subtitle: t('第 2 關'), map: 'fault', victory: t('走廊通了'), briefing: (c) => acts(BRIEFING, c),
  orders: () => [{ text: t('拆除走廊上的三座校正站') }, { text: t('基準觀測車不得損毀') }, { text: t('四號站的三名觀測員存活'), side: true }],
  without: ['sanctum', 'axiom'], build,
};
