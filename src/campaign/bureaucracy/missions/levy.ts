import type { Difficulty } from '../../../ai';
import { DT, TILE } from '../../../engine/constants';
import { Sim } from '../../../engine/sim';
import { at, raise, squad, type Beacon, type Director, type Goal } from '../../director';
import { base, many, type Names } from '../../missions/parts';
import { levyChart } from '../charts/levy';
import { battery, floats, plate, RED } from '../paint';
import { Stage, board, nothing, percent, type ArcPlay, type Room } from '../stage';
import { t } from '../words';

/**
 * Chapter 1. A tax for one, a post that belongs to somebody else, and its keepers who walk away a minute before the visit.
 * The post keeps its accounts under the name of the exempt station: whoever has to run it may as well deposit there.
 */
const POST = { tx: 8, ty: 37 }, NEST = { tx: 54, ty: 37 }, GAP = { x: at(23), y: at(11) };
export const NEED = { guards: 3, workers: 2, reach: 7, red: 60, free: 8 } as const;
const TIMES = { staffed: 85, vacant: 60, visiting: 75, grace: 15 };
type Wave = readonly [at: number, lane: 'hall' | 'post', n: number];
const FORCE: Record<Difficulty, { loss: number; waves: readonly Wave[] }> = {
  easy: { loss: 0.8, waves: [[40, 'hall', 2], [72, 'hall', 3], [115, 'post', 2], [135, 'hall', 3], [170, 'post', 3], [190, 'hall', 4]] },
  standard: { loss: 1.1, waves: [[35, 'hall', 3], [68, 'hall', 4], [110, 'post', 3], [127, 'hall', 5], [149, 'post', 4], [170, 'hall', 6], [177, 'post', 5], [201, 'hall', 6], [205, 'post', 4]] },
};

export function levy(d: Director, room: Room, level: Difficulty): ArcPlay {
  const sim = new Sim({ seed: 91, map: 'standard', factions: ['analyticals', 'agents'], empty: true }), force = FORCE[level], names: Names = new Map();
  Object.assign(sim.players[0], { data: 250, compute: 150 });
  const { hall, gate, probes } = base(sim, 0, 8);
  probes.slice(0, 2).forEach((u) => sim.issue({ c: 'gather', player: 0, units: [u.id], target: [...sim.resources.values()].find((r) => r.extractor)!.id }));
  squad(sim, 0, many(5, 'theis'), 17, 11);
  const nest = raise(sim, 1, 'proxyPrinter', NEST.tx, NEST.ty);
  names.set(nest.id, { name: t('無主列印廠'), text: t('不在這次任務之內。') });
  const post = raise(sim, 0, 'axiom', POST.tx, POST.ty);
  names.set(post.id, { name: t('交流巡檢站'), text: t('掛在第七保留站名下，稅率 0%。') });

  const s = new Stage(d, room, sim, levyChart, TIMES, { m1_lost_hall: t('主堡失守。'), m1_lost_rating: t('供水評鑑低於紅線太久。') }), { world, chart } = s;
  world.levy = 15;
  world.closed.add(post.id);
  // On duty until it matters.
  const keepers = world.invite([...squad(sim, 0, many(3, 'theis'), post.tx + 6, post.ty), ...squad(sim, 0, many(2, 'probe'), post.tx + 1, post.ty + 5)]);
  keepers.forEach((u) => names.set(u.id, { name: t('第七保留站 值班員') }));
  world.direct({ c: 'hold', player: 0, units: keepers.map((u) => u.id) });

  let rating = 100, guards = 0, workers = 0, wave = 0;
  s.readings = { exchange: () => TIMES.staffed + TIMES.vacant, visit: () => TIMES.visiting };
  s.jobs = {
    vacate: () => {
      world.closed.delete(post.id);
      world.direct({ c: 'move', player: 0, units: keepers.map((u) => u.id), x: at(18), y: at(46) });
      keepers.forEach((u) => names.set(u.id, { name: t('休假中') }));
      d.after(9, () => { s.dismiss(keepers); keepers.forEach((u) => names.delete(u.id)); });
      s.call(post, t('巡檢站沒人'));
    },
  };

  const tick = (): void => {
    if (sim.tick === 1) s.tell('m1_open');
    const loads = s.begin(post.dead ? [] : [post]);
    if (loads.taxed > 0) s.send('TAXED');
    if (loads.free > 0) s.send('FREE');
    guards = post.dead ? 0 : s.near(s.troops(), post, NEED.reach).length;
    workers = post.dead ? 0 : s.near(s.own(), post, 11).filter((u) => u.type === 'probe' && u.orders[0]?.t === 'gather').length;
    const held = guards >= NEED.guards && workers >= NEED.workers;
    if (!theirs()) {
      s.send(held ? 'COVER' : 'UNCOVER');
      rating = post.dead ? 0 : Math.max(0, Math.min(100, rating + (held ? 0.6 : -force.loss) * DT));
      s.send(rating < NEED.red ? 'DIP' : 'RECOVER');
    }
    for (; wave < force.waves.length && s.now >= force.waves[wave][0]; wave++) {
      const [, lane, n] = force.waves[wave];
      if (lane === 'hall') s.raid(squad(sim, 1, many(n, 'blackbox'), 42, 14, Math.PI), GAP, () => [gate, hall]);
      else s.raid(squad(sim, 1, many(n, 'blackbox'), 33, 39, Math.PI), { x: at(17), y: at(38) }, () => (post.dead ? [hall] : [post]));
    }
    if (hall.dead) s.send('HALL_LOST');
    chart.tick();
  };
  const theirs = (): boolean => chart.in('running.post.theirs');
  const crewed = (): [number, number] => [Math.min(NEED.guards, guards), Math.min(NEED.workers, workers)];

  return {
    stage: s, sim, alarm: s.alarm, apart: world.guests, view: { x: at(14), y: at(11) }, storylets: [], names, tick,
    goals(): Goal[] {
      const won = d.outcome === 'won';
      return [
        { id: 'hall', text: t('守住主堡'), state: won ? 'done' : hall.dead ? 'failed' : 'open', live: percent(hall) },
        { id: 'post', text: theirs() ? t('交流巡檢站由第七保留站負責') : t('接管交流巡檢站：3 人守站，2 名工人抽水'), state: won ? 'done' : 'open', live: theirs() ? t('值班中') : t('守 {0}／3　抽 {1}／2', ...crewed()) },
        { id: 'free', side: true, text: t('把 {0} 車數據送進免稅的巡檢站', NEED.free), state: world.free >= NEED.free ? 'done' : won ? 'failed' : 'open', live: `${Math.min(NEED.free, world.free)}／${NEED.free}` },
      ];
    },
    beacons(): Beacon[] {
      const ready = guards >= NEED.guards && workers >= NEED.workers;
      return [{ x: post.x, y: post.y, r: theirs() ? 90 : NEED.reach * TILE, kind: theirs() ? 'go' : ready ? 'hold' : 'strike', label: theirs() ? t('交流巡檢站') : ready ? t('已接管') : t('無人看守：守 {0}／3　抽 {1}／2', ...crewed()) }];
    },
    gauge: () => ({ label: t('供水評鑑'), value: rating, max: 100, line: NEED.red, grace: chart.left('grace'), note: theirs() ? t('第七保留站值班中') : !(guards >= NEED.guards && workers >= NEED.workers) ? t('巡檢站沒人，每秒扣 {0} 分', force.loss) : t('紅線 {0}', NEED.red) }),
    countdown: () => (chart.over ? null : chart.in('running.exchange.visiting') ? { label: t('交流結束'), seconds: Math.ceil(chart.left('visiting') ?? 0) } : { label: t('交流倒數'), seconds: Math.ceil(chart.left('vacant') ?? TIMES.vacant + (chart.left('staffed') ?? 0)) }),
    facts: () => ({}), debrief: () => nothing,
    board: () => board(t('常態管網維運稅'), t('主井站已繳 {0}', Math.floor(world.taxed)), (id) => (id === 'main' ? `${world.levy}%` : '0%'), (id) => id === 'main'),
    meters: () => [],
    paint(g) {
      plate(g, t('維運稅 {0}%', world.levy), hall.x, hall.y - 78, RED, 15);
      if (!post.dead) { plate(g, t('稅率 0%'), post.x, post.y - 78, '#FFFFFF', 15); if (theirs()) battery(g, post.x, post.y + 66, 1); }
      floats(g, s);
    },
  };
}
