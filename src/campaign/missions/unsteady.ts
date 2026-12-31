import { UNITS, type UnitType } from '../../data';
import type { Difficulty } from '../../ai';
import { DT, TICK_RATE, TILE } from '../../engine/constants';
import { Sim } from '../../engine/sim';
import type { Building, Unit } from '../../engine/types';
import { acts, alive, at, hunt, raise, squad, truce, within, type Beacon, type Debrief, type Director, type Goal, type Mission, type Play } from '../director';
import type { Choices } from '../progress';
import { army, base, many, share, surveyCar, type Names } from './parts';
import { BRIEFING, EVENING, POSTS, SCENES, SIGN, STORYLETS } from './unsteady.script';
import { t } from '../../i18n';

/**
 * Mission 6, in three parts. Three posts, each kept by what is left of another faction, until the readings agree. Then the
 * ground goes along the fault and waves of pressure run at the main well, to be caught with the resonance core in the last
 * seconds before they arrive. At last the well itself: not to be taken by force, because it takes all four to fill it.
 */
const WELL = { x: at(31), y: at(23) }, GATES = [[52, 9], [57, 24], [44, 40]] as const;
export const CONVERGE = 80, SHOCKS = 3, FULL = 60;
/** Tiles around the main well in which hands count and from which one can be heard. */
const AT_WELL = 6.5, HEARD = 8, CALLERS = 4;
const FORCE: Record<Difficulty, { wave: readonly [number, number]; every: number; shock: number; crack: number; time: number; post: number }> = {
  easy: { wave: [3, 7], every: 13, shock: 24, crack: 25, time: 170, post: 800 },
  standard: { wave: [5, 10], every: 10, shock: 21, crack: 34, time: 130, post: 550 },
};
const HOLDERS: readonly UnitType[] = ['mesh', ...many(4, 'upwind'), ...many(3, 'theis'), ...many(3, 'blackbox'), ...many(5, 'swarm')];

function build(d: Director, level: Difficulty, fromTurn: boolean, choices: Choices): Play {
  const sim = new Sim({ seed: 76, map: 'fault', factions: ['analyticals', 'agents'], empty: true }), force = FORCE[level], names: Names = new Map();
  Object.assign(sim.players[0], { data: 400, compute: 250 });
  const { hall, probes } = base(sim, 0, 6);
  probes.slice(0, 2).forEach((u) => sim.issue({ c: 'gather', player: 0, units: [u.id], target: [...sim.resources.values()].find((r) => r.extractor)!.id }));
  const camp = raise(sim, 1, 'datalake', 56, 41);
  names.set(camp.id, { name: t('零度的備份'), text: t('不在這次任務之內。') });

  squad(sim, 0, many(6, 'theis'), 17, 14);
  const car = surveyCar(sim, names, 15, 14);
  Object.assign(car, { hp: 300, maxHp: 300, shield: 160, maxShield: 160 });
  // One post for each of the other three.
  const crews: readonly (readonly UnitType[])[] = [['mesh', ...many(3, 'upwind')], [...many(4, 'blackbox'), 'pinn'], [...many(6, 'swarm'), 'lurker']];
  const posts: Building[] = POSTS.map((p, i) => {
    const b = raise(sim, 0, (['server', 'tokenCache', 'boundary'] as const)[i], p.x, p.y);
    Object.assign(b, { hp: force.post, maxHp: force.post });
    names.set(b.id, { name: p.label, text: t('讀數收斂之前不能斷。') });
    const crew = squad(sim, 0, crews[i], b.tx + 3, b.ty + 2);
    if (i === 0 && choices.anvil !== false) { names.set(crew[0].id, { name: t('鐵砧號'), text: t('老周自己開。') }); Object.assign(crew[0], { hp: 420, maxHp: 420 }); }
    return b;
  });

  let next = 8, waves = 0, coming = 0, where = '', standing = 3, told = 0;
  let wall = 100, shock = 0, warned = false, caught = 0, missed = 0, sags = 0, sagAt = 0;
  let left = force.time + ((choices.wells ?? 0) >= 3 ? 20 : 0), water = 20, off = false;
  const wild: Unit[] = [];
  let holders: Unit[] = [];

  const up = (): Building[] => posts.filter((p) => !p.dead);
  const weakest = (): Building | undefined => up().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  /** How many of the four factions have somebody at the well. */
  const hands = (): number => new Set(alive(sim, 0).filter((u) => within(u, WELL, AT_WELL)).map((u) => UNITS[u.type].faction)).size;
  const heard = (): boolean => within(car, WELL, HEARD) && army(sim).filter((u) => within(u, WELL, HEARD)).length >= CALLERS;

  const send = (goal: string): void => {
    const n = coming = Math.min(force.wave[1], force.wave[0] + Math.floor(waves / 2)), [x, y] = GATES[waves++ % GATES.length];
    where = goal;
    wild.push(...squad(sim, 1, [...many<UnitType>(Math.ceil(n * 0.6), 'blackbox'), ...many<UnitType>(Math.floor(n * 0.4), 'swarm')], x, y, Math.PI));
    d.remark('wave');
  };

  const hold = (): void => {
    if (d.inPhase >= next) { next = d.inPhase + force.every; const p = up()[waves % up().length]; send(names.get(p.id)!.name); }
    if (sim.tick % 24 === 0) hunt(sim, 1, wild, up());
    if (up().length < standing) { standing = up().length; d.remark('postLost'); }
    if (standing < 2) { d.lose(t('失守兩個測點，讀數沒有收斂。'), SCENES.lostPosts.lines); return; }
    if (told === 0 && d.inPhase > CONVERGE / 3) { told = 1; d.say(SCENES.wide.lines); } else if (told === 1 && d.inPhase > (CONVERGE * 2) / 3) { told = 2; d.say(SCENES.narrow.lines); }
    if (d.inPhase >= CONVERGE) breakUp();
  };

  /** Second part. The ground opens from the well towards the base, one place after the other. */
  const breakUp = (): void => {
    d.turned = true;
    d.enter('chain');
    for (const u of wild) sim.units.delete(u.id);
    wild.length = 0;
    if (!fromTurn) d.say(SCENES.number.lines, true);
    const temple = raise(sim, 0, 'sanctum', hall.tx + 1, hall.ty + 6);
    names.set(temple.id, { name: t('封存的聖殿'), text: t('延遲達西共鳴核。') });
    shock = force.shock + 6;
    sim.fog[0].reveal(WELL.x, WELL.y, 8);
    d.show({ ...WELL, lines: SCENES.chain.lines }, { x: temple.x, y: temple.y, lines: SCENES.handover.lines });
    if (choices.spared !== false) {
      d.after(24, () => {
        const crew = squad(sim, 0, ['mirror', ...many<UnitType>(4, 'theis')], 14, 16);
        names.set(crew[0].id, { name: t('基準二　韓序') });
        d.say(SCENES.han.lines);
      });
    }
  };
  const chain = (): void => {
    sim.fog[0].reveal(WELL.x, WELL.y, 8);
    if (sags < 6 && d.inPhase >= sagAt) {
      const k = sags++;
      sagAt = d.inPhase + 2.5;
      d.sag(WELL.x + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 3.4 * TILE, WELL.y + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 3.4 * TILE);
    }
    // The core is ready for each wave: the council's store pays for it.
    const me = sim.players[0];
    me.compute = Math.max(me.compute, 75);
    me.ultimateAt = Math.min(me.ultimateAt, sim.tick + Math.round((force.shock - 9) * TICK_RATE));
    shock -= DT;
    if (!warned && shock <= 5) { warned = true; d.remark('soon'); }
    if (shock > 0) return;
    shock = force.shock;
    warned = false;
    sim.events.push({ e: 'subside', x: WELL.x, y: WELL.y });
    if (sim.ultimates.some((f) => f.k === 'darcy' && f.owner === 0 && within(f, WELL, 4))) {
      d.say([SCENES.absorbed1, SCENES.absorbed2, SCENES.absorbed3][caught++].lines, true);
      if (caught === SHOCKS) toWell();
      return;
    }
    wall -= force.crack;
    if (missed++ === 0) d.say(SCENES.missed.lines, true);
    if (wall <= 0) d.lose(t('衝擊沒有被吸收，主井井壁破裂。'), SCENES.lostWall.lines);
  };

  const toWell = (): void => {
    d.enter('well');
    next = 20;
    holders = squad(sim, 1, HOLDERS, 32, 25, Math.PI);
    for (const u of holders) names.set(u.id, { name: t('四派剩下的人'), text: t('守著主井，互相都不信任。') });
    sim.issue({ c: 'hold', player: 1, units: holders.map((u) => u.id) });
    d.after(3, () => d.show({ ...WELL, lines: SCENES.last.lines }));
  };
  const call = (): void => {
    d.enter('refill');
    d.say(SCENES.truce.lines, true);
    const men = holders.filter((u) => !u.dead);
    truce(sim, 1, men);
    truce(sim, 0, army(sim));
    for (const u of men) { u.owner = 0; u.orders = []; }
    next = 9;
    d.after(3, () => { for (const u of alive(sim, 0)) u.holdFire = false; });
  };
  const race = (): void => {
    sim.fog[0].reveal(WELL.x, WELL.y, 8);
    left -= DT;
    if (d.phase === 'refill') {
      water += (0.1 + 0.22 * hands()) * DT;
      if (!off && d.inPhase >= next) { next = d.inPhase + force.every; send(t('主井')); }
      if (!off && water >= (20 + FULL) / 2 + 6) {
        off = true;
        d.say(SCENES.shutdown.lines, true);
        // It asked for it: whatever still runs stops where it stands.
        d.after(9, () => truce(sim, 1, wild.filter((u) => !u.dead)));
      }
      if (!off && sim.tick % 24 === 0) hunt(sim, 1, wild, [...alive(sim, 0).filter((u) => within(u, WELL, 9)), car]);
      if (water >= FULL) { d.say(SCENES.won.lines, true); d.win(); return; }
    }
    if (left <= 0) d.lose(t('倒數歸零，含水層不可逆壓密。'), SCENES.lostTime.lines);
  };

  const tick = (): void => {
    camp.hp = camp.maxHp;
    if (sim.tick === 1) { if (fromTurn) breakUp(); else { d.enter('posts'); d.say(SCENES.opening.lines); } }
    if (car.dead) { d.lose(t('基準觀測車損毀，讀數中斷。'), SCENES.lostCar.lines); return; }
    if (d.phase === 'posts') hold(); else if (d.phase === 'chain') chain(); else race();
  };

  const seconds = (): number => Math.max(0, Math.ceil(left));
  return {
    sim, view: { x: at(17), y: at(15) }, storylets: STORYLETS, names, tick,
    goals(): Goal[] {
      const won = d.outcome === 'won', first: Goal = { id: 'posts', text: t('守住測點，至少保住兩個'), state: d.turned ? 'done' : 'open', live: t('{0}／3', up().length) };
      if (!d.turned) return [first, { id: 'car', text: t('基準觀測車不得損毀'), state: 'open', live: `${share(car)}%` }];
      const second: Goal = { id: 'shocks', text: t('衝擊前 5 秒內，把共鳴核放在主井上'), state: caught === SHOCKS ? 'done' : 'open', live: t('{0}／{1}', caught, SHOCKS) };
      if (d.phase === 'chain') return [first, second];
      const talked = d.phase === 'refill';
      return [
        first, second,
        { id: 'call', text: t('觀測車帶 {0} 個單位到主井，喊停四派', CALLERS), state: talked ? 'done' : 'open' },
        { id: 'fill', text: t('四派的人留在井邊回灌'), state: won ? 'done' : 'open', live: talked ? t('{0}／4 派', hands()) : undefined },
      ];
    },
    beacons(): Beacon[] {
      if (d.phase === 'posts') return up().map((p) => ({ x: p.x, y: p.y, r: 4 * TILE, kind: 'hold', label: t('{0}　{1}%', names.get(p.id)!.name, share(p)) }));
      if (d.phase === 'chain') return [{ ...WELL, r: 4 * TILE, kind: shock <= 5 ? 'go' : 'hold', label: shock <= 5 ? t('現在施放') : t('主井　衝擊 {0}', Math.ceil(shock)) }];
      return [{ ...WELL, r: (d.phase === 'refill' ? AT_WELL : HEARD) * TILE, kind: d.phase === 'refill' ? 'hold' : 'go', label: t('主井') }];
    },
    levers: () => (d.phase === 'well' ? [{ id: 'call', label: t('鐵砧收錘'), hint: heard() ? t('對全戰場喊話，四派停火') : t('觀測車與 {0} 個單位要在主井 {1} 格以內', CALLERS, HEARD), ready: heard(), run: call }] : []),
    gauge() {
      if (d.phase === 'chain') return { label: t('主井井壁'), value: Math.max(0, wall), max: 100, line: 0, grace: null, note: t('沒吸收的衝擊，每波損失 {0}', force.crack) };
      return d.phase === 'refill' ? { label: t('主井水位'), value: water, max: 100, line: FULL, reach: true, grace: null, note: t('越過 {0} 就穩住了', FULL) } : null;
    },
    countdown() {
      if (!d.turned) return { label: t('讀數收斂'), seconds: Math.max(0, Math.ceil(CONVERGE - d.inPhase)) };
      return d.phase === 'chain' ? { label: t('下一波衝擊'), seconds: Math.max(0, Math.ceil(shock)) } : { label: t('不可逆壓密'), seconds: seconds() };
    },
    facts() {
      const low = weakest();
      return {
        coming, where, car: share(car), weakest: low ? share(low) : 100, weak: low ? names.get(low.id)!.name : '', wall, holders: holders.filter((u) => !u.dead).length, canCall: d.phase === 'well' && heard(), crews: hands(), time: seconds(),
        together: d.phase === 'posts' ? new Set(army(sim).filter((u) => low && within(u, low, 6)).map((u) => UNITS[u.type].faction)).size : 0,
      };
    },
    debrief(): Debrief {
      return { frames: acts(EVENING, choices), choices: [{ id: 'sign', ...SIGN, outcome: { signed: true } }], debts: [], outcome: {} };
    },
  };
}

export const UNSTEADY: Mission = {
  id: 'unsteady', title: t('沒有穩態'), subtitle: t('第 6 關'), map: 'fault', victory: t('主井穩住了'), briefing: (c) => acts(BRIEFING, c),
  orders: () => [{ text: t('守住三個測點，至少保住兩個') }, { text: t('取得讀數後，前往主井') }],
  without: ['axiom'], build,
};
