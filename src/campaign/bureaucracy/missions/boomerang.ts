import type { Difficulty } from '../../../ai';
import { DT, TILE } from '../../../engine/constants';
import { Sim } from '../../../engine/sim';
import type { Building, Unit } from '../../../engine/types';
import { at, raise, squad, within, type Beacon, type Director, type Goal } from '../../director';
import { base, many, type Names } from '../../missions/parts';
import { boomerangChart } from '../charts/boomerang';
import { LISTED } from '../charts/exemption';
import { trace, type Mirror, type Path, type Point } from '../optics';
import { dial, dome, floats, guide, light, mast, mirror, plate, smoke, stamp, GOLD, GREEN, RED } from '../paint';
import { Stage, board, nothing, percent, type ArcPlay, type Room } from '../stage';
import { t } from '../words';

/**
 * Chapter 3. The audit begins in the same second as the certificate. Its light is a real beam on a real map: rock stops it, a wall of
 * force stops it for a while, and three old mirrors send it wherever they point. In the middle of the map something is leaking.
 * Whoever does nothing collects remarks until the file is full. Whoever turns the light away passes. Whoever turns it on the leak ends the audit.
 */
const MAST: Point = { x: at(33.5), y: at(8.5) }, SEVEN = { tx: 28, ty: 23 }, NEST = { tx: 54, ty: 37 };
/** The first one stands where the light passes whatever it is meant for. From there no straight line leads to the station: the other two hand it on. */
export const STANDS: readonly Point[] = [{ x: at(30.5), y: at(9) }, { x: at(24.5), y: at(10.7) }, { x: at(22), y: at(13.5) }];
export const EXPOSURE = 10, WAKE = 4;
const REACH = 2.4, TIMES = { lock: 5, sweep: 14, rest: 6 };
/** Per second: how the certificate grows, what it loses while the hall is under the light, and how it hurries when nobody looks any more. */
const RATE = { grow: 100 / 210, slowed: 0.5, lose: 0.15, free: 1.7 } as const;
/** What good behaviour in chapter 2 is worth in percent of the certificate. */
const BASE = 0.2;
const FORCE: Record<Difficulty, { /** So many remarks, and the certificate is refused. */ limit: number; first: number; every: number; step: number; most: number; /** Beside the first two towers. */ strays: readonly number[] }> = { easy: { limit: 8, strays: [2, 1], first: 2, every: 40, step: 0.5, most: 5 }, standard: { limit: 6, strays: [4, 2], first: 3, every: 33, step: 0.75, most: 9 } };

export function boomerang(d: Director, room: Room, level: Difficulty): ArcPlay {
  const sim = new Sim({ seed: 93, map: 'standard', factions: ['analyticals', 'agents'], empty: true }), force = FORCE[level], names: Names = new Map(), { memory } = room.narrator;
  Object.assign(sim.players[0], { data: 300, compute: 250 });
  const { hall, gate, probes } = base(sim, 0, 8);
  probes.slice(0, 2).forEach((u) => sim.issue({ c: 'gather', player: 0, units: [u.id], target: [...sim.resources.values()].find((r) => r.extractor)!.id }));
  squad(sim, 0, [...many(6, 'theis'), 'mirror'], 18, 11);
  const nest = raise(sim, 1, 'proxyPrinter', NEST.tx, NEST.ty);
  names.set(nest.id, { name: t('無主列印廠'), text: t('不在這次任務之內。') });
  const tower = [...sim.buildings.values()].filter((b) => b.type === 'boundary').sort((p, q) => q.x - p.x || q.y - p.y)[0], targets: Building[] = [hall, gate, tower];

  const s = new Stage(d, room, sim, boomerangChart, TIMES, { m3_lost_hall: t('主堡失守，認證中止。'), m3_lost_file: t('評語過多，認證駁回。') }), { world, chart } = s;
  world.levy = memory.overload_compliance < LISTED ? 20 : 15;
  const seven = raise(sim, 0, 'thmFoundry', SEVEN.tx, SEVEN.ty);
  names.set(seven.id, { name: t('第七保留站'), text: t('籌備中。內部狀況未申報。') });
  world.exempt.add(seven.id);
  if (memory.anvil_stays) {
    const crew = world.invite(squad(sim, 0, ['mesh', 'upwind', 'upwind'], 17, 13));
    names.set(crew[0].id, { name: t('鐵砧號') });
    world.direct({ c: 'amove', player: 0, units: crew.map((u) => u.id), x: at(21), y: at(10.5) });
  }

  // Strays have made themselves at home beside the towers.
  STANDS.slice(0, 2).forEach((p, i) => sim.issue({ c: 'hold', player: 1, units: squad(sim, 1, many(force.strays[i], 'blackbox'), Math.floor(p.x / TILE) + 2, Math.floor(p.y / TILE), Math.PI).map((u) => u.id) }));

  const base0 = Math.round(memory.overload_compliance * BASE);
  let cert = base0, exposed = 0, aim = 0, path: Path | null = null, last: Path | null = null, hitting: Building | null = null, marked = false, wave = 0, next = 26, turned = false, froze: number | null = null, haltedAt = -1;
  const mirrors: (Mirror & { unit: Unit; part: number; name: string })[] = STANDS.map((p, i) => {
    const unit = sim.spawnUnit(0, 'mirror', p.x, p.y), m: Mirror & { unit: Unit; part: number; name: string } = { id: unit.id, ...p, aim: null, unit, part: 0, name: i === 0 ? t('接光塔') : t('中繼塔 {0}', i) };
    unit.holdFire = true;
    // Nobody's until somebody wakes it.
    world.guests.add(unit.id); world.exempt.add(unit.id);
    world.turned.set(unit.id, (to) => { if (m.aim && !within(to, p, 0.6)) { m.aim = { x: to.x, y: to.y }; turned = true; } });
    return m;
  });
  const target = (): Building => [0, 1, 2].map((i) => targets[(aim + i) % 3]).find((b) => !b.dead) ?? hall, lit = (): typeof mirrors => mirrors.filter((m) => m.aim);

  s.readings = { remark: () => room.desk.marks.length + 1, remarks: () => room.desk.marks.length, limit: () => force.limit, base: () => base0 };
  s.orders = { release: () => { room.desk.strike(); room.desk.tone = 'green'; d.after(6, () => { room.desk.tone = 'red'; }); } };
  s.jobs = {
    aim: () => { aim++; },
    // Whoever was seen gets a remark; whoever sent the light elsewhere does not.
    rest: () => { if (marked) s.tell('m3_remark'); marked = false; },
    halt: () => { haltedAt = s.now; last = path; sim.events.push({ e: 'subside', x: seven.x, y: seven.y }); },
  };

  /** Whoever stands in the light that we have bent is audited, too. */
  const audit = (p: Path): void => {
    for (let i = 1; i < p.points.length - 1; i++) {
      const a = p.points[i], dx = p.points[i + 1].x - a.x, dy = p.points[i + 1].y - a.y, l = dx * dx + dy * dy;
      if (l > 0) for (const u of sim.units.values()) {
        if (u.owner !== 1 || u.dead) continue;
        const k = Math.max(0, Math.min(1, ((u.x - a.x) * dx + (u.y - a.y) * dy) / l));
        if ((u.x - a.x - k * dx) ** 2 + (u.y - a.y - k * dy) ** 2 < (0.8 * TILE) ** 2) u.stun = Math.max(u.stun, 6);
      }
    }
  };
  /** Work stands still in a plant under the light. */
  const stop = (b: Building): void => {
    b.shield = Math.max(0, b.shield - 30 * DT);
    const q = b.queue[0];
    if (!q) { froze = null; return; }
    if (froze !== null && q.left < froze) q.left = froze;
    froze = q.left;
  };

  const tick = (): void => {
    if (sim.tick === 1) {
      s.tell('m3_open');
      const [a, b, c] = s.lines('m3_tour');
      d.show({ ...MAST, lines: [a] }, { ...STANDS[0], lines: [b] }, { x: seven.x, y: seven.y, lines: [c] });
    }
    s.begin();
    for (const m of mirrors) {
      Object.assign(m.unit, { x: m.x, y: m.y, px: m.x, py: m.y, target: 0, orders: [], push: null });
      if (m.aim) { m.unit.facing = m.unit.turret = Math.atan2(m.aim.y - m.y, m.aim.x - m.x); continue; }
      if (s.troops().some((u) => within(u, m, REACH))) m.part = Math.min(1, m.part + DT / WAKE);
      if (m.part < 1) continue;
      m.aim = { x: m.x, y: m.y + 10 * TILE };
      world.guests.delete(m.id);
      names.set(m.id, { name: m.name, text: t('選取後，右鍵點地面就是轉向。') });
      s.send('TOWER_ON');
    }
    const halted = chart.in('running.audit.halted'), sweeping = chart.in('running.audit.sweeping');
    path = sweeping || chart.in('running.audit.locking') ? trace(sim, MAST, target(), mirrors, { x: seven.x, y: seven.y, half: 1.5 * TILE }) : null;
    hitting = null;
    if (sweeping && path) {
      if (path.end === 'target') { hitting = target(); marked = true; s.send('DIRECT'); }
      else if (path.end === 'wall') s.send('WALLED');
      else {
        if (path.end === 'seven') s.send('EXPOSE'); else if (path.over.length > 0) s.send('BENT');
        if (path.end === 'rock' && path.over.length > 0 && turned) s.send('ROCK');
        if (path.end === 'seven') { exposed += DT; if (exposed >= EXPOSURE) s.send('EXPOSED'); }
      }
      audit(path);
    }
    if (hitting) stop(hitting); else froze = null;
    if (!hall.dead) cert = Math.max(0, Math.min(100, cert + (hitting === hall ? -RATE.lose : RATE.grow * (hitting ? RATE.slowed : 1) * (halted ? RATE.free : 1)) * DT));
    if (s.now >= next) {
      next += force.every;
      s.raid(squad(sim, 1, many(Math.min(force.most, Math.round(force.first + force.step * wave++)), 'blackbox'), 46, 14, Math.PI), { x: at(24), y: at(11) }, () => [gate, hall]);
    }
    if (cert >= 100) s.send('CERTIFIED');
    if (room.desk.marks.length >= force.limit && !halted) s.send('REJECTED');
    if (hall.dead) s.send('HALL_LOST');
    chart.tick();
  };

  /** The same without a mouse: the tower that has the light turns to the next thing worth pointing at. */
  const turn = (): void => {
    const on = lit(), m = [...on].reverse().find((k) => path?.over.includes(k.id)) ?? on[0], others = mirrors.filter((k) => k !== m && k !== mirrors[0] && k.aim), goals: Point[] = m === mirrors[0] && others.length > 0 ? others : [seven, ...others];
    if (!m) return;
    const { x, y } = goals[(goals.findIndex((q) => m.aim!.x === q.x && m.aim!.y === q.y) + 1) % goals.length];
    m.aim = { x, y }; turned = true;
  };

  return {
    stage: s, sim, apart: world.guests, alone: world.turned, view: { x: at(25), y: at(14) }, storylets: [], names, tick,
    goals(): Goal[] {
      const won = d.outcome === 'won', done = haltedAt >= 0;
      return [
        { id: 'cert', text: t('撐到高階水文認證完成'), state: won ? 'done' : hall.dead ? 'failed' : 'open', live: `${Math.floor(cert)}%` },
        { id: 'hall', text: t('守住主堡'), state: won ? 'done' : hall.dead ? 'failed' : 'open', live: percent(hall) },
        { id: 'file', text: t('評語不得滿 {0} 條', force.limit), state: won || done ? 'done' : room.desk.marks.length >= force.limit ? 'failed' : 'open', live: done ? undefined : `${room.desk.marks.length}／${force.limit}` },
        { id: 'light', side: true, text: done || won ? t('把稽查光束轉進中央的第七保留站') : !mirrors[0].aim ? t('單位到接光塔旁站 {0} 秒，把它打開', WAKE) : lit().length < 2 ? t('光接到了。再打開一座中繼塔') : t('把光經中繼塔轉進保留站'), state: done ? 'done' : won ? 'failed' : 'open', live: done ? undefined : exposed > 0 ? t('照出 {0}／{1} 秒', Math.min(EXPOSURE, exposed).toFixed(1), EXPOSURE) : t('{0}／3 座', lit().length) },
      ];
    },
    beacons(): Beacon[] {
      if (haltedAt >= 0) return [];
      // One thing at a time: the one that catches the light, then the two that hand it on, then where it is to go.
      const first = !mirrors[0].aim, marks: Beacon[] = (first ? mirrors.slice(0, 1) : lit().length > 1 ? [] : mirrors.filter((m) => !m.aim)).map((m) => ({ x: m.x, y: m.y, r: REACH * TILE, kind: 'go', label: t('站 {0} 秒打開', WAKE) }));
      if (!first) marks.push({ x: seven.x, y: seven.y, r: 4.6 * TILE, kind: 'strike', label: t('光要照這裡') });
      return marks;
    },
    gauge: () => ({ label: t('高階水文認證'), value: cert, max: 100, line: 100, reach: true, grace: null, note: haltedAt >= 0 ? t('稽查從未進行，認證加速') : hitting === hall ? t('主堡停工，進度倒退') : hitting ? t('設施停工，進度減半') : t('認證進行中') }),
    countdown: () => (chart.over || haltedAt >= 0 ? null : chart.in('running.audit.sweeping') ? { label: t('掃描剩餘'), seconds: Math.ceil(chart.left('sweep') ?? 0) } : { label: t('下一次掃描'), seconds: Math.ceil(chart.left('lock') ?? TIMES.lock + (chart.left('rest') ?? 0)) }),
    facts: () => ({}), debrief: () => nothing,
    levers: () => (haltedAt >= 0 ? [] : [{ id: 'turn', label: t('轉動折射塔'), hint: !mirrors[0].aim ? t('先打開接光塔') : t('轉向下一座塔或保留站。也可以選塔按右鍵'), ready: !!mirrors[0].aim, run: turn }]),
    board: () => board(t('專案稽查對象'), haltedAt >= 0 ? t('本次稽查從未進行') : t('負評 {0}／{1} 條', room.desk.marks.length, force.limit), (id) => (haltedAt >= 0 ? (id === 'seven' ? t('已歸檔') : t('免稽')) : id === 'main' ? t('受稽中') : t('免稽')), (id) => id === (haltedAt >= 0 ? 'seven' : 'main')),
    meters: () => [],
    paint(g, now, calm) {
      const sweeping = chart.in('running.audit.sweeping'), over = haltedAt >= 0, ago = over ? s.now - haltedAt : Infinity, leak = exposed > 0 || over;
      smoke(g, seven.x + 26, seven.y - 26, now, calm); smoke(g, seven.x - 20, seven.y - 10, now + 900, calm);
      dome(g, seven, now, calm, leak ? [t('第七保留站'), t('內部流失 73%')] : [t('第七保留站'), t('籌備中／高層豁免')], leak);
      // Where a hand on the tower would find a way: from the first to the others, and from there to the leak.
      if (!over && mirrors[0].aim) guide(g, [[mirrors[0], mirrors[1]], [mirrors[0], mirrors[2]], [mirrors[1], seven], [mirrors[2], seven]]);
      for (const m of mirrors) mirror(g, m, m.aim, m.part, m.name);
      if (path) light(g, path, sweeping, now, calm);
      // The light goes out, all of it at once.
      if (ago < 0.7 && last) { const k = 1 - ago / 0.7; g.save(); g.globalAlpha = k; g.strokeStyle = '#FFFFFF'; g.lineWidth = 14 * k + 1; g.lineCap = 'round'; g.beginPath(); last.points.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); g.restore(); }
      mast(g, MAST, path?.points[1] ?? hall, over ? 'dark' : sweeping ? 'burn' : 'look', now, calm);
      plate(g, over ? t('稽查桅杆：已離線') : t('稽查桅杆'), MAST.x, MAST.y - 44, over ? '#9AA6AD' : RED);
      if (hitting) { stamp(g, t('維運日誌缺失'), hitting.x, hitting.y, RED); plate(g, hitting === hall ? t('停工　認證倒退') : t('停工　認證減半'), hitting.x, hitting.y + 40, RED); }
      if (path?.end === 'seven' && sweeping) dial(g, seven.x, seven.y, 60, exposed / EXPOSURE, GOLD);
      if (ago < 8) {
        const k = calm ? 1 : Math.min(1, ago / 0.16);
        if (!calm && ago < 1) { g.globalAlpha = 1 - ago; g.strokeStyle = GREEN; g.lineWidth = 6; g.beginPath(); g.arc(seven.x, seven.y, 60 + 380 * ago, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; }
        g.save(); g.translate(seven.x, seven.y); g.scale(2.4 - 1.4 * k, 2.4 - 1.4 * k); stamp(g, t('既往不咎'), 0, 0, GREEN, 34); g.restore();
        for (const b of targets) if (!b.dead) plate(g, t('減益解除'), b.x, b.y - 60 - (calm ? 0 : 10 * Math.min(1, ago)), GREEN, 15);
      }
      if (!over) plate(g, t('認證 {0}%', Math.floor(cert)), hall.x, hall.y - 78, GOLD, 15);
      floats(g, s);
    },
  };
}
