import { UNITS, type UnitType } from '../../data';
import type { Difficulty } from '../../ai';
import { DT, TILE } from '../../engine/constants';
import { Sim } from '../../engine/sim';
import type { Building, Unit } from '../../engine/types';
import { filled } from '../radio';
import { alive, at, squad, within, type Beacon, type Choice, type Debrief, type Director, type Goal, type Mission, type Play } from '../director';
import type { Fact } from '../storylets';
import { ANSWERS, BRIEFING, CAMP, DEBTS, QUESTION, RED_LINE, SCENES, STORYLETS, TOLL } from './ideal.script';
import { t } from '../../i18n';

/**
 * Mission 1. The rigs that are to be pulled down hold the water up. Whichever falls first turns the mission round:
 * from then on the wells leak, the workers that drew water have to press it back, and the crew that comes to save
 * its rigs takes the player for the enemy.
 */
const RIGS = [{ tx: 15, ty: 25 }, { tx: 25, ty: 15 }, { tx: 8, ty: 33 }] as const;
const CAMP_AT = { tx: 52, ty: 37 };
/** Where the column drives in. */
const ROAD = { tx: 45, ty: 30 };
export const START_HEAD = 78;
/** Seconds that all together may be spent below the red line. */
export const GRACE = 15;
export const HOLD = 180;
/** Seconds the survey car has to stand at the broken mast, and what that saves. */
export const RELAY = 45;
const RELAY_SAVES = 60;
/** The water never stands higher than at the start: more than that the rigs never brought about. */
const FULL = START_HEAD;
/** Head per second for every well of the base: the leak, which takes `opens` seconds to open, what a rig gives back, and what each of two probes on it adds. */
export const FLOW = { before: 1.1, leak: -0.95, opens: 25, rig: 0.25, hand: 0.15, hands: 2 } as const;
/** The first shock: this much is lost within a few seconds, though never below `floor`. */
const SHOCK = { depth: 20, floor: 54, perSecond: 5 } as const;
/** hp per second a probe mends on its rig. */
const MEND = 3;
const REACH = 2.6;
/** Crew of a rig that is inside when it is lost. */
const CREW = 3;

const FORCE: Record<Difficulty, { guards: number; waves: readonly (readonly UnitType[])[] }> = {
  easy: { guards: 2, waves: [Array(3).fill('upwind'), Array(4).fill('upwind'), Array(5).fill('upwind')] },
  standard: { guards: 4, waves: [Array(5).fill('upwind'), Array(6).fill('upwind'), [...Array(6).fill('upwind'), 'mesh']] },
};
const WAVES_AT = [14, 62, 112] as const;
/** At most so many of the crew may fall after the turn for the second goal. Up to `TOLERATED` in all, the foreman still talks to us. */
export const SPARE = 6;
const TOLERATED = 9;
/** Share of its hp at which one of the crew gives up and walks home. */
const FED_UP = 0.4;

function build(d: Director, level: Difficulty, fromTurn: boolean): Play {
  const sim = new Sim({ seed: 71, map: 'standard', empty: true }), force = FORCE[level];
  Object.assign(sim.players[0], { data: fromTurn ? 260 : 200, compute: 225 });

  const hall = sim.spawnBuilding(0, 'axiom', 8, 8, true);
  for (const [tx, ty] of [[13, 7], [13, 12]]) sim.spawnBuilding(0, 'boundary', tx, ty, true);
  sim.spawnBuilding(0, 'darcy', 14, 14, true);
  const probes = Array.from({ length: 5 }, (_, i) => sim.spawnUnit(0, 'probe', hall.x + (i - 2) * 26, hall.y - hall.h * TILE * 0.5 - 38));
  squad(sim, 0, Array<UnitType>(fromTurn ? 6 : 3).fill('theis'), fromTurn ? 13 : 10, fromTurn ? 23 : 14);
  const car = squad(sim, 0, ['mirror'], fromTurn ? 13 : 8, fromTurn ? 22 : 14)[0];
  Object.assign(car, { hp: 220, maxHp: 220, shield: 120, maxShield: 120 });

  const camp = sim.spawnBuilding(1, 'command', CAMP_AT.tx, CAMP_AT.ty, true);
  sim.spawnBuilding(1, 'server', CAMP_AT.tx - 4, CAMP_AT.ty + 1, true);
  const rigs: Building[] = RIGS.map((r) => sim.spawnBuilding(1, 'refinery', r.tx, r.ty, true));
  const guards = rigs.map((r, i) => (fromTurn ? [] : squad(sim, 1, Array<UnitType>(force.guards - (i === 0 ? 1 : 0)).fill('upwind'), r.tx + 3, r.ty + (i === 2 ? -3 : 1), Math.PI)));
  sim.issue({ c: 'hold', player: 1, units: guards.flat().map((u) => u.id) });

  const home = sim.wells.filter((w) => w.tx < 16 && w.ty < 14);
  for (const w of sim.wells) { w.head = START_HEAD; w.recharge = FLOW.before; }
  // The order names the places, so they are on the map from the start.
  for (const r of rigs) sim.fog[0].reveal(r.x, r.y, 3);
  sim.fog[0].reveal(hall.x, hall.y, 13);

  const names = new Map<number, { name: string; text?: string }>([
    [car.id, { name: t('基準觀測車') }], [camp.id, { name: t('鑽井營區'), text: t('老周工班的宿舍與廚房。') }],
    ...rigs.map((r, i) => [r.id, { name: t('鑽塔 {0}', i + 1), text: t('管線通往地下。') }] as const),
  ]);

  let trained = false, below = 0, warned = false, shock = 0, left = HOLD, relay = 0, ceased = false, finale = 0;
  let wreck: { x: number; y: number; n: number } | null = null, coming = 0, crewLost = 0, before = 0, sighted = false, valve = false;
  let probeCount = probes.length, wallCount = 0, crewDead = 0;
  const column: Unit[] = [], homeward = new Map<number, number>(), reached = { half: false, begun: false };

  const standing = (): Building[] => rigs.filter((r) => !r.dead);
  const army = (): Unit[] => alive(sim, 0).filter((u) => u.type !== 'probe');
  const hands = (r: Building): number => Math.min(FLOW.hands, alive(sim, 0, 'probe').filter((u) => u.orders[0]?.t !== 'gather' && sim.gap(u, r) < REACH * TILE).length);
  const pumping = (): number => alive(sim, 0, 'probe').filter((u) => u.orders[0]?.t === 'gather' && sim.resources.get((u.orders[0] as { target: number }).target)?.res === 'data').length;
  const lowest = (): number => Math.min(...home.map((w) => w.head));
  const losses = (): number => sim.players[1].stats.unitsLost + crewLost;
  const late = (): number => losses() - before;
  /** They are drillers, no soldiers: whoever is badly hurt goes home, and is out of the mission once out of sight. */
  const giveUp = (): void => {
    for (const u of alive(sim, 1, 'upwind')) {
      const since = homeward.get(u.id);
      if (since === undefined) {
        if (u.hp > u.maxHp * FED_UP || ceased) continue;
        homeward.set(u.id, sim.tick);
        u.holdFire = true; u.target = 0;
        sim.issue({ c: 'move', player: 1, units: [u.id], x: at(CAMP_AT.tx - 2), y: at(CAMP_AT.ty - 2) });
      } else if (sim.tick - since > 4 / DT && (!sim.canSee(0, u) || u.orders.length === 0)) sim.units.delete(u.id);
    }
  };
  /** Nobody shoots any more, on either side. */
  const ceasefire = (): void => {
    ceased = true;
    for (const u of sim.units.values()) { u.holdFire = true; u.target = 0; }
    sim.issue({ c: 'stop', player: 1, units: alive(sim, 1).map((u) => u.id) });
    sim.issue({ c: 'stop', player: 0, units: army().map((u) => u.id) });
  };
  const withdraw = (): void => {
    ceasefire();
    sim.issue({ c: 'move', player: 1, units: alive(sim, 1).map((u) => u.id), x: at(CAMP_AT.tx - 2), y: at(CAMP_AT.ty - 2) });
    // Out of sight they are out of the mission; then our own may fire again.
    d.after(9, () => { for (const u of alive(sim, 1)) sim.units.delete(u.id); });
  };

  const turnRound = (fallen: Building): void => {
    wreck = { x: fallen.x, y: fallen.y, n: rigs.indexOf(fallen) + 1 };
    d.enter('shock');
    shock = SHOCK.depth;
    // The ground gives way where the pressure was.
    sim.sinks.push({ id: fallen.id, x: fallen.x, y: fallen.y, until: sim.tick + 8 / DT });
    sim.events.push({ e: 'subside', x: fallen.x, y: fallen.y });
    if (!fromTurn) d.say(SCENES.first, true);
    d.after(4, () => {
      d.turned = true;
      before = sim.players[1].stats.unitsLost;
      d.enter('rescue');
      const near = standing()[0] ?? fallen, best = home.reduce((a, b) => (b.head < a.head ? b : a));
      // The guards go into the rigs and lean on the valves; what is left of the first watch walks home.
      for (const u of alive(sim, 1)) sim.units.delete(u.id);
      for (const r of standing()) {
        r.owner = 0;
        sim.fog[0].ghosts.delete(r.id);
        names.set(r.id, { name: t('回灌塔 {0}', rigs.indexOf(r) + 1), text: t('每名探針在塔旁協助加壓，至多 {0} 名。', FLOW.hands) });
      }
      for (const u of army()) { u.target = 0; if (u.orders[0]?.t === 'attack' || u.orders[0]?.t === 'amove') sim.issue({ c: 'stop', player: 0, units: [u.id] }); }
      sim.events.length = 0;
      d.show({ x: best.x, y: best.y, lines: SCENES.turn }, { x: near.x, y: near.y, lines: SCENES.charge });
      force.waves.forEach((types, i) => d.after(WAVES_AT[i], () => {
        if (ceased || !standing().length) return;
        coming = types.length;
        column.push(...squad(sim, 1, types, ROAD.tx, ROAD.ty, Math.PI));
        d.remark('wave');
      }));
    });
  };

  /** The first of them look for the mast that went silent, the others go for the rigs, each for another one. */
  const drive = (): void => {
    if (ceased || sim.tick % 24 !== 0) return;
    const targets = standing();
    column.forEach((u, i) => {
      if (u.dead || homeward.has(u.id) || u.orders.length > 0 || u.target) return;
      const goal = targets[Math.floor(i / 5) % Math.max(1, targets.length)];
      if (i < force.waves[0].length && wreck && !within(u, wreck, 3.5) && d.inPhase < 60) sim.issue({ c: 'amove', player: 1, units: [u.id], x: wreck.x, y: wreck.y });
      else if (goal) sim.issue(within(u, goal, 5) ? { c: 'attack', player: 1, units: [u.id], target: goal.id } : { c: 'amove', player: 1, units: [u.id], x: goal.x, y: goal.y });
    });
  };

  const water = (): void => {
    const up = standing(), rescue = d.phase !== 'restraint';
    let flow: number = FLOW.before;
    if (rescue) {
      flow = FLOW.leak * Math.min(1, d.phase === 'rescue' ? d.inPhase / FLOW.opens : 0);
      for (const r of up) { const n = hands(r); flow += FLOW.rig + FLOW.hand * n; r.hp = Math.min(r.maxHp, r.hp + MEND * n * DT); }
    }
    if (finale > 0) flow = Math.max(flow, 0.4);
    for (const w of home) {
      w.recharge = flow;
      w.head = Math.min(w.head, FULL);
      if (shock > 0) w.head = Math.max(Math.min(w.head, SHOCK.floor), w.head - SHOCK.perSecond * DT);
    }
    shock = Math.max(0, shock - SHOCK.perSecond * DT);
    const under = lowest() < RED_LINE;
    if (under && finale === 0) below += DT;
    if (under && !warned) { sim.events.push({ e: 'subside', x: home[2].x, y: home[2].y }); d.remark('crossed'); }
    warned = under;
    if (below >= GRACE) d.lose(t('水位低於 {0} 過久，北緣井群壓密。', RED_LINE), SCENES.lostWater);
  };

  const listen = (): void => {
    if (!wreck || d.phase !== 'rescue' || ceased || !within(car, wreck, 3)) return;
    if (!reached.begun) { reached.begun = true; d.say(SCENES.relayBegin, true); }
    relay += DT;
    if (relay >= RELAY / 2 && !reached.half) { reached.half = true; d.say(SCENES.relayHalf); }
    if (relay < RELAY) return;
    d.say(SCENES.relayDone, true);
    left = Math.max(8, left - RELAY_SAVES);
    withdraw();
    d.after(9, () => { if (finale === 0) for (const u of army()) u.holdFire = false; });
  };

  /** His own vehicle, between the lines. */
  const end = (): void => {
    finale = sim.tick;
    d.enter('finale');
    const relayed = relay >= RELAY, spot = standing()[0], from = { tx: Math.min(60, Math.floor(spot.x / TILE) + 9), ty: Math.floor(spot.y / TILE) + 1 };
    const anvil = squad(sim, 1, ['mesh'], from.tx, from.ty, Math.PI)[0];
    names.set(anvil.id, { name: t('鐵砧號') });
    Object.assign(anvil, { hp: 500, maxHp: 500, holdFire: true });
    sim.fog[0].reveal(anvil.x, anvil.y, 6);
    ceasefire();
    anvil.holdFire = true;
    sim.issue({ c: 'move', player: 1, units: [anvil.id], x: spot.x + 3.2 * TILE, y: spot.y + TILE });
    d.after(2.2, () => d.show({ x: spot.x + 2 * TILE, y: spot.y, lines: [...(relayed ? SCENES.handover : SCENES.anvil), ...SCENES.calm, ...SCENES.signal] }));
    d.after(3, () => d.win());
  };

  const tick = (): void => {
    // The camp is where they live. It is no target, and as long as it stands the match has two sides.
    camp.hp = camp.maxHp;
    if (sim.tick === 1) {
      if (fromTurn) {
        for (const w of sim.wells) w.head = 72;
        sim.destroyBuilding(rigs[0]);
        d.enter('restraint');
      } else { d.enter('restraint'); d.say(SCENES.opening); }
    }
    for (const ev of sim.events) {
      if (ev.e === 'death' && ev.owner === 1 && ev.unit) { crewDead++; d.remark('crewDown', { crewDead }); }
      else if (ev.e === 'wall') { wallCount++; d.remark('wall', { wallCount }); }
    }
    const now = alive(sim, 0, 'probe').length;
    if (now < probeCount) d.remark('probeDown');
    probeCount = now;

    if (car.dead) { d.lose(t('基準觀測車損毀，讀數中斷。'), SCENES.lostCar); return; }
    if (d.phase === 'restraint') {
      if (!trained && alive(sim, 0, 'theis').length >= 5) { trained = true; if (!fromTurn) d.say(SCENES.march); }
      const fallen = rigs.find((r) => r.dead);
      if (fallen) turnRound(fallen);
      else if (!valve && sighted && rigs.some((r) => r.hp < r.maxHp * 0.62)) { valve = true; d.say(SCENES.pressure); }
      else if (!sighted && rigs.some((r) => army().some((u) => within(u, r, UNITS[u.type].sight - 1)))) { sighted = true; d.say(SCENES.downward); }
    }
    giveUp();
    water();
    if (d.phase !== 'rescue') return;
    left -= DT;
    listen();
    drive();
    const up = standing();
    if (up.length < 2 - Math.floor(crewLost / CREW)) {
      crewLost += CREW;
      if (up.length > 0) d.say(SCENES.rigLost, true);
    }
    if (up.length === 0) { d.lose(t('兩座回灌塔都倒了，水位無法回升。'), SCENES.lostRigs); return; }
    if (left <= 0) end();
  };

  return {
    sim, view: { x: at(fromTurn ? 13 : 10), y: at(fromTurn ? 22 : 11) }, storylets: STORYLETS, names, tick,
    goals(): Goal[] {
      const up = standing().length, low = Math.floor(lowest());
      // Until the story has turned nobody knows better.
      if (!d.turned) {
        const n = alive(sim, 0, 'theis').length;
        return [
          { id: 'troops', text: t('集結 5 名 Theis 尖兵'), state: trained ? 'done' : 'open', live: t('{0}／5', Math.min(5, n)) },
          { id: 'rigs', text: t('拆除三座鑽塔'), state: 'open', live: t('{0}／3', 3 - up) },
          { id: 'line', text: t('井群水位不得低於 {0}', RED_LINE), state: 'open', live: `${low}` },
        ];
      }
      const held = finale > 0;
      return [
        { id: 'order', text: t('拆除三座鑽塔'), state: 'failed', past: true },
        { id: 'water', text: t('停抽，讓水位守在 {0} 以上', RED_LINE), state: held ? 'done' : 'open', live: `${low}` },
        { id: 'keep', text: t('保住至少一座回灌塔，派探針到塔旁加壓'), state: held ? 'done' : 'open', live: t('塔 {0}／2', up) },
        { id: 'relay', side: true, text: t('觀測車開到斷塔旁，代替天線喊停車隊'), state: relay >= RELAY ? 'done' : held ? 'failed' : 'open', live: relay > 0 && relay < RELAY ? t('{0} 秒', Math.ceil(RELAY - relay)) : undefined },
        { id: 'spare', side: true, text: t('工班傷亡不超過 {0} 人', SPARE), state: late() > SPARE ? 'failed' : held ? 'done' : 'open', live: t('{0} 人', late()) },
      ];
    },
    beacons(): Beacon[] {
      if (d.phase === 'restraint') return trained ? standing().map((r) => ({ x: r.x, y: r.y, r: 46, kind: 'strike', label: names.get(r.id)!.name })) : [];
      if (d.phase !== 'rescue') return [];
      const marks: Beacon[] = standing().map((r) => ({ x: r.x, y: r.y, r: REACH * TILE + 22, kind: 'hold', label: t('加壓 {0}／{1}', hands(r), FLOW.hands) }));
      if (wreck && !ceased) marks.push({ x: wreck.x, y: wreck.y, r: 3 * TILE, kind: 'go', label: t('斷塔天線') });
      return marks;
    },
    gauge: () => ({ label: t('井群最低水位'), value: lowest(), max: 100, line: RED_LINE, grace: lowest() < RED_LINE ? Math.max(0, GRACE - below) : null }),
    countdown: () => (d.phase === 'rescue' ? { label: t('備援管接通'), seconds: Math.max(0, Math.ceil(left)) } : null),
    facts(): Record<string, Fact> {
      const low = Math.floor(lowest());
      return {
        lowest: low, low: low - 3, high: low + 4, pumping: pumping(), rigs: standing().length, manned: d.phase === 'rescue' ? standing().filter((r) => hands(r) > 0).length : 0,
        onFault: army().some((u) => u.type === 'theis' && sim.onFault(u)), nearCamp: army().some((u) => within(u, camp, 9)), car: Math.round((100 * car.hp) / car.maxHp), coming, losses: losses(),
      };
    },
    debrief(): Debrief {
      const n = losses(), facts = { losses: n }, toll = n === 0 ? TOLL.none : n <= TOLERATED ? TOLL.some : TOLL.many;
      return {
        frames: [CAMP, { place: t('鑽井營區　19:50'), marks: CAMP.marks, lines: toll.map((l) => ({ ...l, text: filled(l.text, facts) })) }, QUESTION],
        choices: (['honest', 'partial'] as const).map((id): Choice => ({ id, ...ANSWERS[id], outcome: { report: id } })),
        debts: [DEBTS.well, DEBTS.date, DEBTS.reports, DEBTS.signal, ...(n > 0 ? [filled(DEBTS.names, facts)] : [])],
        outcome: { losses: n, relay: relay >= RELAY, rigs: standing().length },
      };
    },
  };
}

export const IDEAL: Mission = {
  id: 'ideal', title: t('理想邊界'), subtitle: t('第 1 關'), map: 'standard', victory: t('北緣守住了'), briefing: () => BRIEFING,
  orders: () => [{ text: t('集結 5 名 Theis 尖兵') }, { text: t('拆除三座鑽塔') }, { text: t('井群水位不得低於 {0}，累計超過 {1} 秒即失敗', RED_LINE, GRACE) }, { text: t('基準觀測車不得損毀') }],
  without: ['sanctum', 'axiom'], build,
};
