import type { Difficulty } from '../../../ai';
import type { UnitType } from '../../../data';
import { DT, TILE } from '../../../engine/constants';
import { Sim } from '../../../engine/sim';
import type { Unit } from '../../../engine/types';
import { at, raise, squad, within, type Beacon, type Director, type Goal } from '../../director';
import { base, many, surveyCar, type Names } from '../../missions/parts';
import { backboneChart } from '../charts/backbone';
import type { Point } from '../optics';
import { battery, box, dial, dome, floats, plate, stamp, waves, CYAN, GOLD, GREEN, RED } from '../paint';
import { Stage, board, nothing, percent, type ArcPlay, type Meter, type Room } from '../stage';
import { t } from '../words';

/**
 * Chapter 4. Three lines that somebody else has held for us, until he says goodbye. Then a green smile, a box with a sticker in it,
 * and ten seconds later the load of the whole network on one station. Hold it to the end, or show everybody the books and pull the plug.
 */
const HUB = { tx: 45, ty: 36 }, SEVEN = { tx: 30, ty: 24 }, RELAYS = [{ tx: 31, ty: 3 }, { tx: 25, ty: 43 }] as const;
/** Where the others wait until the hub has no power. */
const WAIT = { x: at(39), y: at(31) };
const LINES = [{ x: at(23), y: at(10.5), from: [46, 14] }, { x: at(18), y: at(25), from: [46, 24] }, { x: at(20), y: at(38), from: [40, 41] }] as const;
/** People a line needs, how near, how its load rises for each one missing and falls again, what a trip costs, the red line of the whole. */
export const LINE = { need: 3, reach: 5, rise: 1.25, fall: 5, trip: 18, after: 45, red: 30, heal: 1.5 } as const;
/** The books go out slowly by themselves, and faster with every line that is held. */
const SPEED = { alone: 0.4, line: 0.2 } as const;
const TIMES = { together: 24, farewell: 1, courtesy: 10, redline: 210, grace: 20, broken: 12 };
const FORCE: Record<Difficulty, { need: number; first: number; step: number; every: number; most: number; hub: number; guards: number; /** At each relay. */ relay: number; /** Seconds to split the squads before loads count. */ deploy: number; /** Until the hub is wired up again. */ recast: number }> = {
  easy: { need: 2, first: 1, step: 0.4, every: 30, most: 5, hub: 2400, guards: 3, relay: 2, deploy: 18, recast: 260 },
  standard: { need: LINE.need, first: 3, step: 0.36, every: 28, most: 7, hub: 3600, guards: 6, relay: 4, deploy: 12, recast: 220 },
};
/** Seconds the chain needs while all lines are held. Every further piece saves some of them, and so do three remarks on record: each one has a number. */
export const sendingFor = (evidence: number, objections: number): number => 80 - 10 * evidence - (objections >= 3 ? 10 : 0);
const CREWS: readonly { name: string; types: readonly UnitType[]; tx: number; ty: number }[] = [
  { name: t('北岸站'), types: ['upwind', 'upwind', 'mesh'], tx: 46, ty: 4 }, { name: t('濕地站'), types: ['theis', 'theis', 'theis'], tx: 61, ty: 20 },
  { name: t('扇央站'), types: ['theis', 'theis', 'mirror'], tx: 36, ty: 44 }, { name: t('礫石站'), types: ['upwind', 'upwind', 'mesh'], tx: 40, ty: 29 },
];

export function backbone(d: Director, room: Room, level: Difficulty): ArcPlay {
  const sim = new Sim({ seed: 94, map: 'standard', factions: ['analyticals', 'agents'], empty: true }), force = FORCE[level], names: Names = new Map(), { narrator, desk } = room, { evidence, holds, memory } = narrator, stay = Math.min(3, memory.ally_trust);
  Object.assign(sim.players[0], { data: 400, compute: 250 });
  const { hall, gate, probes } = base(sim, 0, 9);
  probes.slice(0, 2).forEach((u) => sim.issue({ c: 'gather', player: 0, units: [u.id], target: [...sim.resources.values()].find((r) => r.extractor)!.id }));
  squad(sim, 0, many(9, 'theis'), 15, 13);
  surveyCar(sim, names, 12, 13);

  const s = new Stage(d, room, sim, backboneChart, { ...TIMES, recast: force.recast }, { m4_lost_hall: t('主堡失守。'), m4_lost_line: t('全域承載低於紅線太久。'), m4_lost_zero: t('全域承載歸零。'), m4_lost_hub: t('調度中樞重新接線，徵調恢復。') }, { holds }), { world, chart } = s;
  world.levy = 15;
  const hub = raise(sim, 1, 'orchestrator', HUB.tx, HUB.ty);
  Object.assign(hub, { hp: force.hub, maxHp: force.hub });
  names.set(hub.id, { name: t('議會調度中樞'), text: t('遠端徵調令從這裡發出。') });
  const relays = RELAYS.map((r) => { const b = raise(sim, 1, 'proxyPrinter', r.tx, r.ty); names.set(b.id, { name: t('徵調中繼站'), text: t('替調度中樞供電。') }); return b; });
  const seven = raise(sim, 0, 'thmFoundry', SEVEN.tx, SEVEN.ty);
  names.set(seven.id, { name: t('第七保留站'), text: t('負荷 0。持續籌備中。') });
  world.exempt.add(seven.id);
  const crew = LINES.flatMap((l) => world.invite(squad(sim, 0, ['upwind', 'mesh', 'upwind'], Math.floor(l.x / TILE), Math.floor(l.y / TILE))));
  names.set(crew[1].id, { name: t('老周') });
  world.direct({ c: 'hold', player: 0, units: crew.map((u) => u.id) });

  const titles = [t('北線'), t('中線'), t('南線')], lines = LINES.map((l, i) => ({ ...l, name: titles[i], load: 35, staff: 3, trip: 0 })), allies: Unit[] = [], need = sendingFor(evidence, memory.objections), powered = (): boolean => relays.some((r) => !r.dead);
  let bearing = 100, sent = 0, wave = 0, next = Infinity, plea = 0, crate: (Point & { at: number }) | null = null, tripped = '', shared = false, ending: 'a' | 'b' | null = null, relief = Infinity, ready = Infinity;
  const taken = (): boolean => chart.in('running.story.redline') || chart.in('running.story.recast') || ending !== null;
  /** The crew has gone, and nobody has been told yet what that means. */
  const left = (): boolean => !taken() && !chart.in('running.story.together');
  const carriers = (): Unit[] => s.own().filter((u) => u.type === 'mirror' && within(u, hall, 6));
  /** Somebody who comes of their own accord. */
  const join = (types: readonly UnitType[], tx: number, ty: number, name: string): void => {
    const units = world.invite(squad(sim, 0, types, tx, ty));
    allies.push(...units); names.set(units[0].id, { name });
    world.direct({ c: 'amove', player: 0, units: units.map((u) => u.id), ...(powered() ? WAIT : { x: hub.x, y: hub.y }) });
  };
  const trips = (): number => (chart.context as { trips: number }).trips, waiting = (): number => Math.max(0, Math.ceil(ready - s.now));

  s.readings = { line: () => tripped, plea: () => plea, evidence: () => evidence, stay: () => stay, deploy: () => force.deploy, trips, objections: () => memory.objections };
  s.orders = {
    crate: () => { crate = { x: at(16), y: at(9), at: s.now }; world.grant(5); d.after(3.5, () => s.tell('m4_crate')); },
    cut: () => { desk.tone = 'cut'; },
    // Of their own accord, and at our orders this time.
    return: () => { const back = squad(sim, 0, ['mesh', 'upwind', 'upwind', 'upwind', 'mesh'], 26, 9); names.set(back[0].id, { name: t('老周') }); },
  };
  s.jobs = {
    leave: () => {
      // One of every line at most, and never their foreman.
      const free = crew.filter((u, i) => i % 3 === 0 && !u.dead).slice(0, stay), all = crew.filter((u) => !u.dead && !free.includes(u)), zhou = all.includes(crew[1]) ? crew[1] : all[0];
      world.release(free);
      // Two names on one spot cannot be read: theirs comes when the others have walked away.
      d.after(4, () => free.forEach((u) => names.set(u.id, { name: t('自願留守') })));
      d.show({ x: zhou?.x ?? LINES[0].x, y: zhou?.y ?? LINES[0].y, lines: s.lines('m4_farewell') });
      d.after(2, () => s.tell('m4_left'));
      all.forEach((u) => names.set(u.id, { name: u === zhou ? t('老周') : t('撤班') }));
      if (all.length > 0) world.direct({ c: 'move', player: 0, units: all.map((u) => u.id), x: at(34), y: at(3) });
      d.after(11, () => { s.dismiss(all); all.forEach((u) => names.delete(u.id)); });
    },
    load: () => { next = s.now + force.deploy; ready = s.now + force.deploy; for (const l of lines) l.load = 60; s.call(lines[1], t('三線轉嫁')); },
    publish: () => s.raid(squad(sim, 1, many(force.guards, 'blackbox'), 46, 14, Math.PI), LINES[0], () => [gate, hall]),
    // From here on it is shared: loads by the balance of water, and everybody who has seen the books comes.
    recast: () => {
      if (shared) return;
      shared = true;
      CREWS.forEach((c) => join(c.types, c.tx, c.ty, c.name));
      relief = s.now + 35;
      s.call(relays[0], t('徵調中繼站'));
      sim.issue({ c: 'hold', player: 1, units: squad(sim, 1, many(force.guards, 'blackbox'), HUB.tx - 3, HUB.ty - 2, Math.PI).map((u) => u.id) });
      for (const r of relays) if (!r.dead) sim.issue({ c: 'hold', player: 1, units: squad(sim, 1, many(force.relay, 'blackbox'), r.tx - 2, r.ty + 1, Math.PI).map((u) => u.id) });
      d.after(5, () => { const [a, b] = s.lines('m4_hub'); d.show({ x: relays[0].x, y: relays[0].y, lines: [a] }, { x: hub.x, y: hub.y, lines: [b] }); });
    },
  };

  const carry = (): void => {
    const troops = s.troops(), press = chart.in('running.chain.sending') ? 1.2 : 1;
    for (const l of lines) {
      l.staff = s.near(troops, l, LINE.reach).length;
      const short = Math.max(0, force.need - l.staff);
      l.trip = Math.max(0, l.trip - DT);
      l.load = Math.max(40, Math.min(100, l.load + (s.now < ready ? 0 : short > 0 ? LINE.rise * short * press : -LINE.fall) * DT));
      if (l.load < 100) continue;
      Object.assign(l, { load: LINE.after, trip: 6 });
      tripped = l.name;
      bearing = Math.max(0, bearing - LINE.trip);
      s.call(l, t('{0}跳線', l.name));
      s.send('TRIPPED');
    }
    if (lines.every((l) => l.load < 80)) bearing = Math.min(100, bearing + LINE.heal * DT);
    if (bearing <= 0) s.send('EMPTY');
    s.send(bearing < LINE.red ? 'DIP' : 'RECOVER');
  };
  const speed = (): number => SPEED.alone + SPEED.line * lines.filter((l) => l.staff >= force.need).length;
  const publish = (): void => {
    const here = carriers().length > 0;
    s.send(here ? 'CAR_BACK' : 'CAR_AWAY');
    if (here) sent += speed() * DT;
    if (sent >= need / 3 && plea === 0) { plea = 1; s.send('THIRD'); }
    if (sent >= (need * 2) / 3 && plea === 1) { plea = 2; s.send('TWO_THIRDS'); }
    if (sent >= need) s.send('PUBLIC');
  };
  const attack = (): void => {
    if (s.now < next) return;
    next += force.every;
    const n = Math.min(force.most, Math.round(force.first + force.step * wave)), l = lines[wave % 3], other = lines[(wave + 1) % 3], come = (k: number, on: typeof l): void => s.raid(squad(sim, 1, many(k, 'blackbox'), on.from[0], on.from[1], Math.PI), on, () => [gate, hall]);
    come(n, l);
    if (wave > 3) come(Math.max(1, Math.floor(n / 2)), other);
    wave++;
  };
  const siege = (): void => {
    if (s.now >= relief) { relief += 35; const c = CREWS[Math.floor(s.now / 35) % CREWS.length]; join(c.types, c.tx, c.ty, c.name); }
    if (!powered() && chart.in('running.power.fed')) { s.send('RELAYS_DOWN'); if (chart.in('running.power.cut')) s.call(hub, t('議會調度中樞')); }
    if (sim.tick % 48 === 0 && !hub.dead) for (const u of allies) if (!u.dead && u.orders.length === 0 && !u.target) world.direct(powered() ? { c: 'amove', player: 0, units: [u.id], ...WAIT } : within(u, hub, 7) ? { c: 'attack', player: 0, units: [u.id], target: hub.id } : { c: 'amove', player: 0, units: [u.id], x: hub.x, y: hub.y });
    if (hub.dead) { ending ??= 'b'; s.send('HUB_DOWN'); }
  };

  const tick = (): void => {
    if (sim.tick === 1) s.tell('m4_open');
    s.begin();
    // Nobody can touch it as long as its orders are the law.
    if (!shared) for (const r of relays) r.hp = r.maxHp;
    if (!shared || powered()) hub.hp = hub.maxHp;
    if (chart.in('running.story.redline')) carry();
    if (chart.in('running.chain.sending') || chart.in('running.chain.broken')) publish();
    attack();
    if (shared) siege();
    if (hall.dead) s.send('HALL_LOST');
    chart.tick();
    if (chart.in('won_a')) ending = 'a';
  };

  return {
    stage: s, sim, alarm: s.alarm, apart: world.guests, view: { x: at(18), y: at(13) }, storylets: [], names, tick,
    goals(): Goal[] {
      const won = d.outcome === 'won', home: Goal = { id: 'hall', text: t('守住主堡'), state: won ? 'done' : hall.dead ? 'failed' : 'open', live: percent(hall) };
      if (shared) return [{ id: 'relays', text: t('先拆兩座徵調中繼站'), state: powered() ? 'open' : 'done', live: `${relays.filter((r) => r.dead).length}／${relays.length}` }, { id: 'hub', text: t('拆除議會調度中樞'), state: hub.dead ? 'done' : 'open', live: percent(hub) }, home];
      if (!taken()) return [{ id: 'lines', text: left() ? t('三條防線負責單位：另案指派') : t('三條防線由老周的班負責'), state: 'open', live: left() ? t('無人') : t('全員到位') }, home];
      return [
        { id: 'lines', text: t('三條防線各守 {0} 個單位，撐到倒數結束', force.need), state: won ? 'done' : 'open', live: lines.map((l) => Math.min(9, l.staff)).join('／') },
        home,
        { id: 'clean', side: true, text: t('三條防線全程不跳線'), state: trips() > 0 ? 'failed' : won ? 'done' : 'open' },
        ...(holds ? [{ id: 'chain', side: true, text: t('公開真實流場稽核鏈'), state: won ? 'failed' as const : 'open' as const, live: sent > 0 ? `${Math.floor((100 * sent) / need)}%` : t('隨時可以') }] : []),
      ];
    },
    beacons(): Beacon[] {
      if (shared && powered()) return relays.filter((r) => !r.dead).map((r) => ({ x: r.x, y: r.y, r: 90, kind: 'strike', label: t('徵調中繼站') }));
      if (shared) return hub.dead ? [] : [{ x: hub.x, y: hub.y, r: 126, kind: 'strike', label: t('議會調度中樞') }];
      const marks: Beacon[] = lines.map((l) => ({ x: l.x, y: l.y, r: LINE.reach * TILE, kind: taken() && l.staff < force.need ? 'strike' : 'hold', label: taken() ? t('{0}　{1}／{2} 人', l.name, l.staff, force.need) : left() ? t('{0}　無人', l.name) : t('{0}　老周的班', l.name) }));
      if (sent > 0) marks.push({ x: hall.x, y: hall.y, r: 6 * TILE, kind: 'go', label: t('觀測車留在圈內') });
      return marks;
    },
    gauge: () => (shared || !taken() ? null : { label: t('全域承載'), value: bearing, max: 100, line: LINE.red, grace: chart.left('grace'), note: waiting() > 0 ? t('交接中，{0} 秒後開始計負荷', waiting()) : t('跳一次線扣 {0}，紅線 {1}', LINE.trip, LINE.red) }),
    countdown: () => (chart.in('running.story.redline') ? { label: bearing < LINE.red && chart.left('redline') === 0 ? t('低於紅線，不予解除') : t('警報解除'), seconds: Math.ceil(chart.left('redline') ?? 0) } : shared && !chart.over ? { label: t('重新接線'), seconds: Math.ceil(chart.left('recast') ?? 0) } : null),
    facts: () => ({}), debrief: () => nothing,
    levers: () => (!holds || !taken() || shared || ending ? [] : [{ id: 'publish', label: sent > 0 ? t('稽核鏈上傳中 {0}%', Math.floor((100 * sent) / need)) : t('公開真實流場稽核鏈'), hint: carriers().length === 0 ? t('觀測車要停在主堡旁') : sent > 0 ? t('還要 {0} 秒。守住的線越多越快，車不能離開', Math.ceil((need - sent) / speed())) : t('需要 {0} 秒。證據 {1} 份', need, evidence), ready: chart.in('running.chain.ready') && carriers().length > 0, run: () => s.send('PUBLISH') }]),
    board: () => (shared ? board(t('即時負荷（守恆重算）'), t('維運稅 {0}%', world.levy), () => '50%', () => false)
      : board(t('即時負荷'), taken() ? t('最低承載紅線警報') : t('維運稅 {0}%', world.levy), (id) => (id === 'seven' ? '0' : id === 'main' ? (taken() ? '300%' : '35%') : { north: '12%', marsh: '9%', fan: '15%', gravel: '11%' }[id]), (id) => id === 'main' && taken())),
    meters: (): Meter[] => (shared || !taken() ? [] : lines.map((l, i) => ({ id: `line-${i}`, label: l.name, value: l.load, text: waiting() > 0 ? t('交接 {0}', waiting()) : l.trip > 0 ? t('跳線') : `${Math.round(l.load)}%`, state: l.trip > 0 ? 'down' : l.load > 70 ? 'warn' : 'calm' }))),
    paint(g, now, calm) {
      dome(g, seven, now, calm, shared ? [t('第七保留站'), t('負荷 50%')] : [t('第七保留站'), t('負荷 0')], shared);
      if (!shared) { battery(g, seven.x, seven.y + 62, 1); plate(g, '0', seven.x, seven.y, '#FFFFFF', 40); }
      if (taken() && !shared) for (const l of lines) {
        const c = l.trip > 0 || l.load > 80 ? RED : l.load > 60 ? GOLD : CYAN;
        dial(g, l.x, l.y, 40, l.load / 100, c);
        plate(g, l.trip > 0 ? t('跳線') : `${Math.round(l.load)}%`, l.x, l.y, c, 18);
      }
      if (crate) {
        const part = calm ? 1 : Math.min(1, (s.now - crate.at) / 3);
        box(g, crate, part);
        if (part >= 1 && s.now - crate.at < 24) plate(g, t('關懷補給箱：數據 5、貼紙 1、問卷 1'), crate.x, crate.y - 32, GREEN);
      }
      const car = sent > 0 && !shared ? carriers()[0] : undefined;
      if (car) { waves(g, car, now, calm); dial(g, car.x, car.y, 30, sent / need, CYAN); plate(g, t('上傳 {0}%', Math.floor((100 * sent) / need)), car.x, car.y + 48, CYAN, 15); }
      if (shared && !hub.dead && powered()) dome(g, hub, now, calm, [t('議會調度中樞'), t('中繼供電　打不動')]);
      else if (shared && !hub.dead) stamp(g, t('徵調令失效'), hub.x, hub.y - 74, GREEN);
      if (shared) plate(g, t('維運稅 {0}%', world.levy), hall.x, hall.y - 78, GREEN, 15);
      floats(g, s);
    },
  };
}
