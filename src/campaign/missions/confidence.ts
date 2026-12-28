import type { UnitType } from '../../data';
import type { Difficulty } from '../../ai';
import { startRunaway } from '../../engine/agents';
import { DT } from '../../engine/constants';
import { Sim } from '../../engine/sim';
import type { Unit } from '../../engine/types';
import { acts, alive, at, hunt, raise, squad, truce, within, type Beacon, type Debrief, type Director, type Goal, type Mission, type Play } from '../director';
import type { Choices } from '../progress';
import { army, base, many, share, surveyCar, type Names } from './parts';
import { BRIEFING, DEBTS, EVENING, SCENES, STORYLETS } from './confidence.script';
import { t } from '../../i18n';

/**
 * Mission 4. The core repairs itself as long as its model is sure of itself. The player's pump is the only thing it can be
 * surprised with: every switch after an interval it has not met lowers its confidence, a rhythm raises it. Below the line
 * the agents run wild and the core stands open, but the town's valves are theirs, too, and it goes dry in that time.
 */
const CORE = { tx: 52, ty: 37 }, TOWN = { tx: 8, ty: 37 }, BRIDGE = { tx: 40, ty: 11 };
export const LINE = 45, DRY = 60;
/** Seconds: shorter ones are filtered out; and how much alike two intervals may be. */
export const RHYTHM = { filter: 2, alike: 0.22, memory: 3 } as const;
const CONF = { start: 90, drop: 9, learn: 6, drift: 0.25, bored: 1.1, after: 14, floor: 22 } as const;
const REPAIR = 45;
const FORCE: Record<Difficulty, { watch: number; guards: number; raid: readonly [number, number]; every: number; hp: number; troops: number }> = {
  easy: { watch: 6, guards: 1, raid: [2, 5], every: 40, hp: 1300, troops: 6 },
  standard: { watch: 9, guards: 2, raid: [3, 7], every: 34, hp: 1700, troops: 5 },
};

/** Has the model met an interval like this one lately? */
export const familiar = (gap: number, met: readonly number[]): boolean => met.some((g) => Math.abs(gap - g) / g < RHYTHM.alike);

function build(d: Director, level: Difficulty, fromTurn: boolean, choices: Choices): Play {
  const sim = new Sim({ seed: 74, map: 'river', factions: ['analyticals', 'agents'], empty: true }), force = FORCE[level], names: Names = new Map();
  Object.assign(sim.players[0], { data: fromTurn ? 500 : 300, compute: fromTurn ? 300 : 200 });
  const { hall, probes } = base(sim, 0, 6);
  squad(sim, 0, many(force.troops + (fromTurn ? 5 : 0), 'theis'), 17, 11);
  const car = surveyCar(sim, names, 14, 12);
  probes.slice(0, 2).forEach((u) => sim.issue({ c: 'gather', player: 0, units: [u.id], target: [...sim.resources.values()].find((r) => r.extractor)!.id }));
  const town = raise(sim, 0, 'server', TOWN.tx, TOWN.ty);
  names.set(town.id, { name: t('石橋鎮'), text: t('九年前下陷過一次。') });

  const core = raise(sim, 1, 'orchestrator', CORE.tx, CORE.ty);
  Object.assign(core, { hp: force.hp, maxHp: force.hp });
  names.set(core.id, { name: t('權重核心'), text: t('模型信心高的時候會自我修復。') });
  const watch = squad(sim, 1, [...many(force.watch, 'blackbox'), ...many(force.guards, 'pinn')], core.tx - 3, core.ty - 1, Math.PI);
  sim.issue({ c: 'hold', player: 1, units: watch.map((u) => u.id) });
  sim.fog[0].reveal(core.x, core.y, 4);
  const home = sim.wells.filter((w) => within(w, hall, 10));

  let confidence: number = fromTurn ? LINE - 1 : CONF.start, on = false, since = 0, switches = 0, repeats = 0, dry = 0, cut = false, told = 0, coming = 0, raids = 0, next = fromTurn ? 20 : 26, wild = 0, dried = false;
  const met: number[] = [], raiders: Unit[] = [];
  let convoy: Unit[] = [], convoyOver = false;

  const toggle = (): void => {
    const gap = since;
    on = !on;
    since = 0;
    if (switches++ === 0) { d.say(SCENES.first.lines); confidence -= CONF.drop / 2; return; }
    if (gap < RHYTHM.filter) { d.remark('filtered'); return; }
    if (familiar(gap, met)) { repeats++; confidence = Math.min(98, confidence + CONF.learn); d.remark('learned'); } else { confidence = Math.max(CONF.floor, confidence - CONF.drop); d.remark('surprised'); }
    met.push(gap);
    if (met.length > RHYTHM.memory) met.shift();
  };

  const sendConvoy = (): void => {
    if (d.outcome !== 'running') return;
    convoy = squad(sim, 1, many(level === 'easy' ? 3 : 4, 'mesh'), BRIDGE.tx, BRIDGE.ty, Math.PI);
    for (const u of convoy) names.set(u.id, { name: t('老周的無人車'), text: t('觀測車靠近才喊得停。') });
    d.say(SCENES.convoy.lines, true);
  };

  const model = (): void => {
    since += DT;
    confidence = Math.min(98, confidence + (since > CONF.after ? CONF.bored : CONF.drift) * DT);
    // The pump can be watched at the wells of the base.
    for (const w of home) w.head = Math.max(38, Math.min(88, w.head + (on ? -5 : 3.5) * DT));
    if (told < 1 && confidence < 75) { told = 1; d.say(SCENES.c75.lines, true); } else if (told < 2 && confidence < 60) { told = 2; d.say(SCENES.c60.lines, true); }
    const below = confidence < LINE;
    if (below && !cut) {
      wild = 0;
      if (!d.turned) {
        d.turned = true;
        d.enter('open');
        sim.fog[0].reveal(core.x, core.y, 7);
        d.show({ x: core.x, y: core.y, lines: SCENES.crash.lines }, { x: town.x, y: town.y, lines: SCENES.town.lines });
        d.after(14, sendConvoy);
      }
    } else if (!below && cut) d.remark('refit');
    cut = below;
    if (!cut) { core.hp = Math.min(core.maxHp, core.hp + REPAIR * DT); return; }
    dry += DT;
    if (dry > DRY && !dried) { dried = true; d.say(SCENES.dry.lines); }
    // They lose it in groups, one after the other.
    wild -= DT;
    if (wild > 0) return;
    wild = 1.4;
    const calm = alive(sim, 1).filter((u) => u.type === 'blackbox' && u.runaway === 0);
    for (const u of calm.slice(0, Math.ceil(calm.length * 0.45))) startRunaway(sim, u);
  };

  const stopConvoy = (): void => {
    const left = convoy.filter((u) => !u.dead);
    if (convoyOver || left.length === 0) return;
    if (sim.tick % 24 === 0) hunt(sim, 1, left, [...sim.buildings.values()].filter((b) => b.owner === 0 && b !== town));
    if (!left.some((u) => within(u, car, 7))) return;
    convoyOver = true;
    truce(sim, 1, left);
    if (choices.relay) {
      d.say(SCENES.joined.lines, true);
      for (const u of left) { u.owner = 0; u.holdFire = false; u.orders = []; names.set(u.id, { name: t('老周的無人車'), text: t('認得林澈的聲音。') }); }
    } else {
      d.say(SCENES.halted.lines, true);
      d.after(6, () => { for (const u of left) { sim.units.delete(u.id); names.delete(u.id); } });
    }
  };

  const tick = (): void => {
    town.hp = town.maxHp;
    sim.fog[0].reveal(town.x, town.y, 5);
    if (sim.tick === 1) {
      d.enter('defence');
      if (fromTurn) { told = 2; switches = 1; } else d.say(SCENES.opening.lines);
    }
    if (car.dead) { d.lose(t('基準觀測車損毀，讀數中斷。'), SCENES.lostCar.lines); return; }
    if (hall.dead) { d.lose(t('基地失守，抽水機也停了。'), SCENES.lostBase.lines); return; }
    if (core.dead) { d.say(SCENES.won.lines, true); d.win(); return; }
    model();
    stopConvoy();
    if (d.now >= next && !cut) {
      next = d.now + force.every;
      coming = Math.min(force.raid[1], force.raid[0] + Math.floor(raids++ / 2));
      raiders.push(...squad(sim, 1, many<UnitType>(coming, 'blackbox'), BRIDGE.tx, BRIDGE.ty, Math.PI));
      d.remark('raid');
    }
    if (sim.tick % 24 === 0) hunt(sim, 1, raiders, [hall, ...army(sim)]);
  };

  return {
    sim, view: { x: at(14), y: at(11) }, storylets: STORYLETS, names, tick,
    goals(): Goal[] {
      const won = d.outcome === 'won', main: Goal = { id: 'core', text: cut ? t('核心停止修復，現在進攻') : t('擊破權重核心'), state: won ? 'done' : 'open', live: `${share(core)}%` };
      const doubt: Goal = { id: 'doubt', text: t('把模型信心壓到 {0} 以下', LINE), state: d.turned ? 'done' : 'open', live: `${Math.floor(confidence)}` };
      if (!d.turned) return [doubt, main, { id: 'car', text: t('基準觀測車不得損毀'), state: 'open', live: `${share(car)}%` }];
      const goals: Goal[] = [doubt, main, { id: 'town', side: true, text: t('石橋鎮停水不超過 {0} 秒', DRY), state: dry > DRY ? 'failed' : won ? 'done' : 'open', live: t('{0} 秒', Math.floor(dry)) }];
      if (convoy.length > 0) goals.push({ id: 'convoy', side: true, text: t('觀測車靠近無人車隊，喊停它們'), state: convoyOver ? 'done' : won || convoy.every((u) => u.dead) ? 'failed' : 'open' });
      return goals;
    },
    beacons(): Beacon[] {
      const marks: Beacon[] = [{ x: core.x, y: core.y, r: 62, kind: 'strike', label: cut ? t('權重核心　失準') : t('權重核心　修復中') }];
      if (d.turned) marks.push({ x: town.x, y: town.y, r: 60, kind: 'hold', label: cut ? t('石橋鎮　停水') : t('石橋鎮') });
      const lead = convoyOver ? undefined : convoy.find((u) => !u.dead);
      if (lead) marks.push({ x: lead.x, y: lead.y, r: 60, kind: 'go', label: t('無人車隊') });
      return marks;
    },
    levers: () => [{
      id: 'pump', label: on ? t('抽水機：急停') : t('抽水機：急抽'), ready: true, run: toggle,
      hint: switches === 0 ? t('切換間隔忽長忽短，模型才猜不到') : since < RHYTHM.filter ? t('太快會被當成雜訊') : t('已 {0} 秒，{1}', since.toFixed(0), familiar(since, met) ? t('這個間隔它見過') : t('它沒見過這個間隔')),
    }],
    gauge: () => ({ label: t('模型信心'), value: confidence, max: 100, line: LINE, reach: true, grace: null, note: cut ? t('失準中，核心停止修復') : t('低於 {0} 才會失準', LINE) }),
    countdown: () => null,
    facts: () => ({ confidence: Math.floor(confidence), repeats, sinceSwitch: since, coming, dry: Math.floor(dry), car: share(car), coreLeft: share(core) }),
    debrief(): Debrief {
      const outcome: Choices = { dry: dry > DRY };
      return { frames: acts(EVENING, { ...choices, ...outcome }), choices: [], debts: Object.values(DEBTS), outcome };
    },
  };
}

export const CONFIDENCE: Mission = {
  id: 'confidence', title: t('九成信心'), subtitle: t('第 4 關'), map: 'river', victory: t('核心停機了'), briefing: (c) => acts(BRIEFING, c),
  orders: () => [{ text: t('用不規則的抽水，讓模型信心跌破 {0}', LINE) }, { text: t('趁失準擊破權重核心') }, { text: t('石橋鎮停水不超過 {0} 秒', DRY), side: true }],
  without: ['sanctum', 'axiom'], build,
};
