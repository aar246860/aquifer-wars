import type { Difficulty } from '../../../ai';
import { DT, TILE } from '../../../engine/constants';
import { Sim } from '../../../engine/sim';
import type { Building, Unit } from '../../../engine/types';
import { alive, at, raise, squad, within, type Beacon, type Director, type Goal } from '../../director';
import { base, many, surveyCar, type Names } from '../../missions/parts';
import { LISTED, LOGS, TASKS, exemptionChart } from '../charts/exemption';
import { battery, dial, dome, floats, plate, smoke, CYAN, GOLD, RED } from '../paint';
import { Stage, board, nothing, percent, type ArcPlay, type Room } from '../stage';
import { t } from '../words';

/**
 * Chapter 2. Every ninety seconds a task for whoever does the work, and in the corner a station with a full battery and a white
 * shield. With every task that is handed down its battery fills, and only then can it be recorded: people for the one are missing for the other.
 */
const SEVEN = { tx: 47, ty: 7 }, BRIDGE = { tx: 21, ty: 11 }, NEST = { tx: 54, ty: 38 };
export const TASK = { need: 3, hold: 20, reach: 4.5, quota: [40, 60, 70, 80] } as const;
export const TAP = { hold: 8, reach: 2.6, alarm: 5.5 } as const;
const TIMES = { shift: 375, first: 30, every: 90, task: 60, lent: 34 };
const NODES = [{ tx: 16, ty: 28 }, { tx: 24, ty: 33 }, { tx: 8, ty: 24 }, { tx: 14, ty: 41 }] as const;
const TAPS = [{ tx: 43, ty: 8 }, { tx: 52, ty: 13 }, { tx: 48, ty: 3 }] as const;
const ROUND = [[44, 4], [44, 12], [51, 16], [56, 10], [52, 3]] as const;
/** Looks around at every corner: that many times 1.5 seconds. */
const PAUSE = 3;
/** Whoever is on the list has nobody left who watches the south: how often somebody comes from there, and how many. */
const SOUTH = { every: 38, easy: 2, standard: 4 } as const;
/** Saboteurs at each task, the patrol around the station, and what comes over the bridge: how many at first, how often, at most; and how often somebody relieves the crew. */
const FORCE: Record<Difficulty, { saboteurs: readonly number[]; patrol: number; first: number; step: number; every: number; most: number; relief: number }> = {
  easy: { saboteurs: [0, 1, 2, 2], patrol: 2, first: 2, step: 0.45, every: 36, most: 5, relief: 40 },
  standard: { saboteurs: [1, 2, 3, 4], patrol: 3, first: 2, step: 0.6, every: 34, most: 7, relief: 42 },
};

export function exemption(d: Director, room: Room, level: Difficulty): ArcPlay {
  const sim = new Sim({ seed: 92, map: 'river', factions: ['analyticals', 'agents'], empty: true }), force = FORCE[level], names: Names = new Map(), { memory } = room.narrator;
  Object.assign(sim.players[0], { data: 300, compute: 200 });
  const { hall, probes } = base(sim, 0, 8);
  probes.slice(0, 2).forEach((u) => sim.issue({ c: 'gather', player: 0, units: [u.id], target: [...sim.resources.values()].find((r) => r.extractor)!.id }));
  squad(sim, 0, many(6, 'theis'), 15, 14);
  names.set(surveyCar(sim, names, 13, 15).id, { name: t('側錄車') });
  const nest = raise(sim, 1, 'proxyPrinter', NEST.tx, NEST.ty);
  names.set(nest.id, { name: t('無主列印廠'), text: t('不在這次任務之內。') });

  const s = new Stage(d, room, sim, exemptionChart, TIMES, { m2_lost_hall: t('主堡失守。'), m2_lost_bridge: t('橋頭閘控站失守。') }, { favours: Math.min(3, 1 + memory.ally_trust), compliance: 60 }), { world, chart } = s;
  world.levy = 15;
  const facts = (): { tasks: number; done: number; missed: number; compliance: number; logs: number; favours: number } => chart.context;
  const seven = raise(sim, 0, 'thmFoundry', SEVEN.tx, SEVEN.ty);
  names.set(seven.id, { name: t('第七保留站'), text: t('籌備中。高層豁免。') });
  world.exempt.add(seven.id);
  const bridge = raise(sim, 0, 'boundary', BRIDGE.tx, BRIDGE.ty);
  Object.assign(bridge, { hp: 700, maxHp: 700, shield: 300, maxShield: 300 });
  names.set(bridge.id, { name: t('橋頭閘控站'), text: t('老周的班守在這裡。') });
  const crew = world.invite([...squad(sim, 0, many(4, 'upwind'), 24, 11), ...squad(sim, 0, many(2, 'mesh'), 23, 13)]);
  names.set(crew[0].id, { name: t('老周') });
  const post = (units: readonly Unit[]): void => units.forEach((u, i) => world.direct({ c: 'amove', player: 0, units: [u.id], x: at(24 + (i % 2)), y: at(9.5 + (i % 5)) }));
  post(crew);

  const taps = TAPS.map((p) => ({ x: at(p.tx), y: at(p.ty), done: false, part: 0 })), labels = [t('電力庫'), t('排放口'), t('計量井')], sent: Unit[] = [], patrol: Unit[] = [];
  let node: Building | null = null, held = 0, wave = 0, next = 14, relief = force.relief, tapped: Unit | null = null, tapping = -1, gone = 0, told = false;
  let leg = 0, looked = 0, south = Infinity;
  /** The station fills while others work: one more point with each task. */
  const open = (i: number): boolean => facts().tasks > i;
  /** Once round the station and round again, all together: so there is a side of it where nobody is. */
  const guard = (): void => {
    patrol.push(...squad(sim, 1, many(force.patrol, 'blackbox'), 45, 12, 0));
    leg = looked = 0;
  };
  const walk = (): void => {
    const on = patrol.filter((u) => !u.dead), [tx, ty] = ROUND[leg % ROUND.length], to = { x: at(tx), y: at(ty) };
    if (on.length > 0 && on.every((u) => within(u, to, 2)) && ++looked > PAUSE) { leg++; looked = 0; }
    const [nx, ny] = ROUND[leg % ROUND.length];
    if (on.length > 0) sim.issue({ c: 'move', player: 1, units: on.filter((u) => !within(u, { x: at(nx), y: at(ny) }, 2)).map((u) => u.id), x: at(nx), y: at(ny) });
  };
  guard();

  s.readings = { task: () => facts().tasks, missed: () => facts().missed, compliance: () => facts().compliance, logs: () => facts().logs, node: () => t('故障節點 {0}', facts().tasks), tap: () => labels[facts().tasks - 1] ?? '' };
  s.jobs = {
    dispatch: () => {
      const i = facts().tasks - 1, p = NODES[i % NODES.length], took = world.seize(TASK.quota[i % TASK.quota.length]), n = force.saboteurs[i % force.saboteurs.length];
      world.float(hall.x, hall.y, `−${took}`, '#FF8A7D', s.now);
      node = raise(sim, 0, 'analyticExtractor', p.tx, p.ty);
      names.set(node.id, { name: t('故障節點 {0}', facts().tasks), text: t('原屬第七保留站。') });
      world.exempt.add(node.id);
      held = 0;
      if (n > 0) sim.issue({ c: 'hold', player: 1, units: squad(sim, 1, many(n, 'blackbox'), p.tx + 4, p.ty + 1, Math.PI).map((u) => u.id) });
      s.call(node, t('節點過載'));
      if (i < taps.length) d.after(9, () => s.tell('m2_surge'));
    },
    settle: () => {
      if (node) { world.exempt.delete(node.id); names.delete(node.id); sim.nav.block(node.tx, node.ty, node.w, node.h, -1); sim.buildings.delete(node.id); node = null; }
      post(sent.splice(0).filter((u) => !u.dead));
    },
    lend: () => {
      sent.push(...crew.filter((u) => !u.dead && u.type === 'upwind').slice(0, 3));
      if (node && sent.length > 0) world.direct({ c: 'amove', player: 0, units: sent.map((u) => u.id), x: node.x + 40, y: node.y + 60 });
    },
    logged: () => { if (taps[tapping]) taps[tapping].done = true; tapping = -1; tapped = null; },
  };

  /** Somebody stands at a point that has not been read yet, and nobody comes near. */
  const record = (): void => {
    for (const ev of sim.events) if (ev.e === 'death' && ev.unit === 'mirror' && ev.owner === 0) { tapped = null; tapping = -1; s.send('SCOUT_DOWN'); }
    if (chart.in('running.tap.complete')) return;
    if (!tapped) {
      const cars = s.own().filter((u) => u.type === 'mirror');
      for (const [i, p] of taps.entries()) { const u = p.done || !open(i) ? undefined : cars.find((k) => within(k, p, TAP.reach)); if (u) { tapped = u; tapping = i; s.send('START'); return; } }
      return;
    }
    const p = taps[tapping], car = tapped;
    if (car.dead || !within(car, p, TAP.reach)) { tapped = null; tapping = -1; s.send('LEAVE'); return; }
    if (alive(sim, 1).some((u) => within(u, car, TAP.alarm))) { s.send('DISTURB'); return; }
    s.send('CLEAR');
    p.part += DT / TAP.hold;
    if (p.part >= 1) s.send('LOGGED');
  };

  const tick = (): void => {
    if (sim.tick === 1) s.tell('m2_open');
    s.begin();
    if (node && chart.in('running.task.open')) {
      const enough = s.near(s.troops(), node, TASK.reach).length >= TASK.need;
      s.send(enough ? 'MANNED' : 'UNMANNED');
      if (enough) held += DT;
      if (sim.tick % 24 === 0) sim.players[0].compute = Math.max(0, sim.players[0].compute - 1);
      if (held >= TASK.hold) s.send('DONE');
      else if (!told && chart.left('task')! < TIMES.task - 5) { told = true; s.tell('m2_first_task'); }
    }
    record();
    // The bridge: more of them every time, and now and then somebody new on our side.
    if (s.now >= next && s.now < TIMES.shift - 12) {
      next += force.every;
      s.raid(squad(sim, 1, many(Math.min(force.most, force.first + Math.floor(force.step * wave++)), 'blackbox'), 43, 18, Math.PI), { x: at(33), y: at(11.5) }, () => [bridge, hall]);
    }
    if (chart.in('running.standing.listed')) {
      if (south === Infinity) south = s.now + 10;
      if (s.now >= south && s.now < TIMES.shift - 12) { south += SOUTH.every; s.raid(squad(sim, 1, many(SOUTH[level], 'blackbox'), 30, 36, Math.PI), { x: at(17), y: at(22) }, () => [hall]); }
    }
    const there = crew.filter((u) => !u.dead && !sent.includes(u));
    if (s.now >= relief) {
      relief += force.relief;
      if (there.length + sent.length < 7) { const u = world.invite(squad(sim, 0, ['upwind'], 14, 5)); crew.push(...u); post(u); }
    }
    if (sim.tick % 240 === 0) post(there.filter((u) => u.orders.length === 0 && !u.target && !within(u, bridge, 7)));
    if (sim.tick % 36 === 0) walk();
    if (patrol.every((u) => u.dead)) { gone += DT; if (gone > 45) { gone = 0; patrol.length = 0; guard(); } }
    if (there.length <= 2 || bridge.hp < bridge.maxHp * 0.5) s.send('STRAINED');
    if (bridge.dead) s.send('BRIDGE_LOST');
    if (hall.dead) s.send('HALL_LOST');
    chart.tick();
  };
  const lent = (): boolean => chart.in('running.task.lent');

  return {
    stage: s, sim, alarm: s.alarm, apart: world.guests, view: { x: at(17), y: at(13) }, storylets: [], names, tick,
    goals(): Goal[] {
      const won = d.outcome === 'won', { done, logs } = facts(), n = node ? s.near(s.troops(), node, TASK.reach).length : 0;
      return [
        { id: 'bridge', text: t('橋頭閘控站不得失守'), state: won ? 'done' : bridge.dead ? 'failed' : 'open', live: percent(bridge) },
        { id: 'tasks', side: true, text: node && !lent() ? t('3 個單位守住{0}，還要 {1} 秒', names.get(node.id)!.name, Math.ceil(TASK.hold - held)) : t('完成緊急過載外推任務'), state: won ? (done === TASKS ? 'done' : 'failed') : 'open', live: node && !lent() ? t('{0}／3 人', Math.min(3, n)) : `${done}／${TASKS}` },
        { id: 'logs', side: true, text: open(0) ? t('側錄車在保留站外三處各停 {0} 秒', TAP.hold) : t('先等任務派下來，側錄點才會開'), state: logs >= LOGS ? 'done' : won ? 'failed' : 'open', live: `${logs}／${LOGS}` },
      ];
    },
    beacons(): Beacon[] {
      const marks: Beacon[] = [];
      if (node) marks.push({ x: node.x, y: node.y, r: TASK.reach * TILE, kind: 'strike', label: lent() ? t('老周代辦中') : t('過載 {0} 秒', Math.ceil(chart.left('task') ?? 0)) });
      taps.forEach((p, i) => { if (!p.done && open(i)) marks.push({ x: p.x, y: p.y, r: TAP.reach * TILE, kind: 'go', label: t('側錄點 {0}', labels[i]) }); });
      return marks;
    },
    gauge: () => ({ label: t('配合度'), value: facts().compliance, max: 100, line: LISTED, grace: null, note: chart.in('running.standing.listed') ? t('已列管，維運稅 20%') : t('低於 {0} 就列管加稅', LISTED) }),
    countdown: () => (chart.over ? null : { label: t('輪班結束'), seconds: Math.ceil(chart.left('shift') ?? 0) }),
    facts: () => ({}), debrief: () => nothing,
    levers: () => [{ id: 'lend', label: t('請老周代接這一件'), hint: !chart.in('running.task.open') ? t('有任務時才能請他') : facts().favours > 0 ? t('橋上少三個人，信任減 1。還能請 {0} 次', facts().favours) : t('他已經分不出人了'), ready: chart.in('running.task.open') && facts().favours > 0, run: () => s.send('LEND') }],
    board: () => board(t('緊急過載外推'), t('稅率 {0}%', world.levy), (id) => (id === 'main' ? t('{0} 件', facts().tasks) : id === 'seven' ? t('籌備中') : t('{0} 件', 0)), (id) => id === 'main'),
    meters: () => taps.map((p, i) => {
      const bad = i === tapping && chart.in('running.tap.disturbed');
      return { id: `tap-${i}`, label: labels[i], value: p.done ? 100 : Math.min(99, 100 * p.part), text: p.done ? t('已側錄') : !open(i) ? t('未開放') : bad ? t('巡邏靠近') : i === tapping ? t('側錄中') : t('未側錄'), state: p.done || !open(i) ? 'calm' as const : bad ? 'down' as const : 'warn' as const };
    }),
    paint(g, now, calm) {
      dome(g, seven, now, calm, [t('第七保留站'), t('籌備中／高層豁免')]);
      battery(g, seven.x, seven.y + 62, 1);
      if (node) { smoke(g, node.x, node.y, now, calm, '#5A2A1E'); dial(g, node.x, node.y, 44, held / TASK.hold, GOLD); plate(g, `${Math.ceil(TASK.hold - held)}`, node.x, node.y, held > 0 ? GOLD : RED, 18); }
      taps.forEach((p, i) => {
        if (p.done) { plate(g, t('已側錄'), p.x, p.y, CYAN); return; }
        if (!open(i)) return;
        const bad = i === tapping && chart.in('running.tap.disturbed');
        dial(g, p.x, p.y, 24, p.part, bad ? RED : CYAN);
        if (i !== tapping) return;
        // A probe line to the station, along which the figures come.
        g.save(); g.setLineDash([6, 8]); g.lineDashOffset = calm ? 0 : now / 30; g.strokeStyle = bad ? RED : CYAN; g.lineWidth = 2.5; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(seven.x, seven.y); g.stroke(); g.restore();
        plate(g, bad ? t('巡邏靠近，側錄暫停') : t('表報 0　實測 {0}%', 38 + Math.round(26 * p.part)), p.x, p.y - 42, bad ? RED : CYAN, 15);
      });
      floats(g, s);
    },
  };
}
