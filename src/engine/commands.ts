import { BUILDINGS, ECONOMY, UNITS, unitFor } from '../data';
import { secs } from './constants';
import { kill } from './combat';
import { clearRoute, formation } from './movement';
import { beyond, within } from './ruleset';
import type { Sim } from './sim';
import { skillReady } from './skills';
import { castUltimate } from './ultimates';
import { rooted, type Building, type Command, type Entity, type Order, type PlayerId, type Unit } from './types';

function setOrder(u: Unit, order: Order, queued: boolean | undefined): void {
  if (queued && u.orders.length > 0) { u.orders.push(order); return; }
  u.orders = [order];
  u.target = 0;
  clearRoute(u);
}

function owned(sim: Sim, player: PlayerId, ids: readonly number[]): Unit[] {
  const out: Unit[] = [];
  for (const id of ids) {
    const u = sim.units.get(id);
    if (u && !u.dead && u.owner === player) out.push(u);
  }
  // Hallucinating units obey nobody; what they were told before still stands.
  const sane = out.filter((u) => u.runaway === 0);
  if (sane.length === 0 && out.length > 0) sim.notice(player, 'runaway');
  return sane;
}

/** Machines and finished buildings can be welded; a building site is a matter of construction. */
export const repairable = (e: Entity): boolean => (e.kind === 'building' ? e.done : UNITS[e.type].mechanical);

const isWorker = (u: Unit): boolean => UNITS[u.type].role === 'worker';

/** The only place where player or AI intent reaches the game state. Commands are checked, then applied. */
export function applyCommand(sim: Sim, cmd: Command): void {
  const p = cmd.player;
  if (sim.players[p].out !== undefined) return;
  // Nothing crosses the barrier of a ceasefire: ways end at it, and nothing can be aimed past it.
  // A new order takes back what somebody was to do once it is down.
  if (sim.truce && 'units' in cmd && !('queued' in cmd && cmd.queued)) for (const id of cmd.units) if (sim.units.get(id)?.owner === p) sim.truce.later.delete(id);
  if (sim.truce && 'x' in cmd && cmd.c !== 'ultimate' && cmd.c !== 'call' && beyond(sim, p, cmd.x, cmd.y)) {
    sim.notice(p, cmd.c === 'move' || cmd.c === 'amove' ? 'waits' : 'ceasefire');
    if (cmd.c === 'power' || cmd.c === 'cast' || cmd.c === 'skill') return;
    if (cmd.c === 'move' || cmd.c === 'amove') for (const u of owned(sim, p, cmd.units)) sim.truce.later.set(u.id, { t: cmd.c, x: cmd.x, y: cmd.y });
    cmd = { ...cmd, ...within(sim, p, cmd.x, cmd.y) };
  }
  const building = (id: number): Building | undefined => {
    const b = sim.buildings.get(id);
    return b && !b.dead && b.owner === p ? b : undefined;
  };

  switch (cmd.c) {
    case 'move':
    case 'amove':
    case 'patrol': {
      let units = owned(sim, p, cmd.units);
      if (cmd.c !== 'amove' && units.some(rooted)) {
        const under = units.every((u) => u.mode === 'burrowed');
        units = units.filter((u) => !rooted(u));
        if (units.length === 0) sim.notice(p, under ? 'burrowed' : 'deployed');
      }
      if (units.length === 0) return;
      const slots = formation(sim, units, cmd.x, cmd.y);
      const group = units.length >= 6 ? { x: cmd.x, y: cmd.y } : undefined;
      units.forEach((u, i) => {
        const { x, y } = slots[i];
        if (cmd.c === 'patrol') {
          const last = u.orders[u.orders.length - 1];
          if (cmd.queued && last?.t === 'patrol') last.pts.push({ x, y });
          else setOrder(u, { t: 'patrol', pts: [{ x, y }, { x: u.x, y: u.y }], i: 0 }, cmd.queued);
        } else {
          setOrder(u, { t: cmd.c, x, y, ...(group ? { group } : {}) }, cmd.queued);
        }
      });
      return;
    }
    case 'attack': {
      const t = sim.entity(cmd.target);
      if (!t || !sim.foes(t.owner, p) || !sim.canSee(p, t)) return;
      if (sim.truce) { sim.notice(p, 'ceasefire'); return; }
      for (const u of owned(sim, p, cmd.units)) setOrder(u, { t: 'attack', target: t.id }, cmd.queued);
      return;
    }
    case 'gather': {
      const r = sim.resources.get(cmd.target);
      if (!r) return;
      if (beyond(sim, p, r.x, r.y)) { sim.notice(p, 'ceasefire'); return; }
      if (r.res === 'compute') {
        const ex = sim.buildings.get(r.extractor);
        if (!ex || ex.owner !== p) { sim.notice(p, 'needNode'); return; }
      }
      for (const u of owned(sim, p, cmd.units)) {
        if (isWorker(u)) setOrder(u, { t: 'gather', target: r.id, phase: u.cargo ? 'return' : 'go', timer: 0 }, cmd.queued);
      }
      return;
    }
    case 'return':
      for (const u of owned(sim, p, cmd.units)) {
        if (isWorker(u) && u.cargo) setOrder(u, { t: 'gather', target: u.lastResource, phase: 'return', timer: 0 }, cmd.queued);
      }
      return;
    case 'construct': {
      const b = building(cmd.target);
      if (!b || b.done || BUILDINGS[b.type].selfBuild) return;
      for (const u of owned(sim, p, cmd.units)) if (isWorker(u)) setOrder(u, { t: 'construct', target: b.id }, cmd.queued);
      return;
    }
    case 'repair': {
      const t = sim.entity(cmd.target);
      if (!t || t.owner !== p || !repairable(t)) return;
      for (const u of owned(sim, p, cmd.units)) {
        if (u.id !== t.id && isWorker(u) && UNITS[u.type].mechanical) setOrder(u, { t: 'repair', target: t.id, owed: 0 }, cmd.queued);
      }
      return;
    }
    case 'stop':
    case 'hold':
      for (const u of owned(sim, p, cmd.units)) {
        u.orders = cmd.c === 'hold' ? [{ t: 'hold' }] : [];
        u.target = 0;
        u.anchorX = u.x;
        u.anchorY = u.y;
        clearRoute(u);
      }
      return;
    case 'holdFire':
      for (const u of owned(sim, p, cmd.units)) if (UNITS[u.type].siege) u.holdFire = cmd.on;
      return;
    case 'toggleMode':
      for (const u of owned(sim, p, cmd.units)) toggleMode(sim, u);
      return;
    case 'build': {
      // One building, one worker: the closest of the selected.
      const d = BUILDINGS[cmd.type];
      if (d.faction !== sim.players[p].faction) return;
      let workers = owned(sim, p, cmd.units).filter(isWorker);
      if (workers.length === 0) return;
      if (d.mutation) {
        // Whoever already has a building to become will not be there for the next one.
        const open = workers.filter((u) => !u.orders.some((o) => o.t === 'build'));
        if (open.length > 0) workers = open;
        else if (cmd.queued) { sim.notice(p, 'noSeed'); return; }
      }
      const problem = sim.siteProblem(p, cmd.type, cmd.tx, cmd.ty);
      if (problem) { sim.notice(p, problem); return; }
      if (sim.players[p].data < d.data) { sim.notice(p, 'noData'); return; }
      if (sim.players[p].compute < d.compute) { sim.notice(p, 'noCompute'); return; }
      const cx = (cmd.tx + d.w / 2) * 32, cy = (cmd.ty + d.h / 2) * 32;
      const dist = (u: Unit) => (u.x - cx) ** 2 + (u.y - cy) ** 2;
      const u = workers.reduce((a, b) => (dist(b) < dist(a) ? b : a));
      setOrder(u, { t: 'build', type: cmd.type, tx: cmd.tx, ty: cmd.ty, grace: 0 }, cmd.queued);
      return;
    }
    case 'cast': {
      // One wall per click: the caster with the most energy that is ready.
      const ready = owned(sim, p, cmd.units).filter((u) => UNITS[u.type].wall);
      if (ready.length === 0) return;
      const score = (u: Unit) => (u.abilityCd > 0 ? -1000 : 0) + u.energy;
      const u = ready.reduce((a, b) => (score(b) > score(a) ? b : a));
      setOrder(u, { t: 'cast', x: cmd.x, y: cmd.y }, cmd.queued);
      return;
    }
    case 'skill': {
      // One per click: whoever is ready and closest to the spot.
      const able = owned(sim, p, cmd.units).filter((u) => UNITS[u.type].skill);
      if (able.length === 0) return;
      const wait = (u: Unit) => (skillReady(u) && u.orders[0]?.t !== 'skill' ? 0 : 1e9 + u.abilityCd * 1e6) + (u.x - cmd.x) ** 2 + (u.y - cmd.y) ** 2;
      const u = able.reduce((a, b) => (wait(b) < wait(a) ? b : a));
      if (u.abilityCd > 0) { sim.notice(p, 'onCooldown'); return; }
      setOrder(u, { t: 'skill', x: cmd.x, y: cmd.y }, cmd.queued);
      return;
    }
    case 'train': {
      const b = building(cmd.building);
      if (!b || !b.done || !BUILDINGS[b.type].produces.includes(cmd.type)) return;
      const d = UNITS[cmd.type];
      if (!sim.unlocked(p, d.requires)) { sim.notice(p, 'needTech'); return; }
      if (b.queue.length >= ECONOMY.queueLimit) { sim.notice(p, 'queueFull'); return; }
      if (sim.bandwidthUsed(p) + sim.orderSize(p, cmd.type) > sim.bandwidthCap(p)) { sim.notice(p, 'noBandwidth'); return; }
      if (!sim.spend(p, sim.cost(p, d.data), sim.cost(p, d.compute))) return;
      const total = secs(d.buildTime / sim.rush.train);
      b.queue.push({ type: cmd.type, left: total, total, ...(sim.traits && { terms: sim.traits.terms(p, cmd.type) }) });
      return;
    }
    case 'cancelTrain': {
      const b = building(cmd.building);
      const q = b?.queue[cmd.index];
      if (!b || !q) return;
      b.queue.splice(cmd.index, 1);
      sim.players[p].data += q.terms?.data ?? UNITS[q.type].data;
      sim.players[p].compute += q.terms?.compute ?? UNITS[q.type].compute;
      return;
    }
    case 'cancelBuild': {
      const b = building(cmd.building);
      if (!b || b.done) return;
      sim.players[p].data += Math.floor(BUILDINGS[b.type].data * ECONOMY.cancelBuildRefund);
      sim.players[p].compute += Math.floor(BUILDINGS[b.type].compute * ECONOMY.cancelBuildRefund);
      sim.destroyBuilding(b);
      if (BUILDINGS[b.type].mutation) sim.spawnUnit(p, unitFor(sim.players[p].faction, 'worker').id, b.x, b.y);
      sim.events.push({ e: 'death', x: b.x, y: b.y, id: b.id, building: b.type, owner: p });
      return;
    }
    case 'rally': {
      const b = building(cmd.building);
      if (b && BUILDINGS[b.type].produces.length > 0) b.rally = { x: cmd.x, y: cmd.y, resource: cmd.resource ?? 0 };
      return;
    }
    case 'ultimate': castUltimate(sim, p, cmd.x, cmd.y); return;
    case 'branch': sim.traits?.choose(p, cmd.branch); return;
    case 'power': sim.traits?.call(p, cmd.x, cmd.y); return;
    case 'call':
      if (sim.players.length < 3) return;
      sim.calls[p] = { x: cmd.x, y: cmd.y, tick: sim.tick };
      sim.events.push({ e: 'call', owner: p, x: cmd.x, y: cmd.y });
      return;
    case 'answer': sim.events.push({ e: 'answer', owner: p, yes: cmd.yes }); return;
    case 'resign':
      sim.players[p].rebuild = -1;
      for (const b of sim.buildings.values()) if (b.owner === p && !b.dead) kill(sim, b, p);
      return;
  }
}

function toggleMode(sim: Sim, u: Unit): void {
  const d = UNITS[u.type];
  if (u.modeTimer > 0 || u.stun > 0 || sim.traits?.toggle(u)) return;
  if (d.implicit) u.mode = u.mode === 'implicit' ? 'normal' : 'implicit';
  else if (d.burrow) {
    u.mode = u.mode === 'burrowed' ? 'surfacing' : 'burrowing';
    u.modeTimer = secs(d.burrow * (sim.traits?.haste(u) ?? 1));
    u.target = 0;
    clearRoute(u);
  } else if (d.siege) {
    u.mode = u.mode === 'siege' ? 'undeploying' : 'deploying';
    u.modeTimer = secs(d.siege.transformTime);
    u.target = 0;
    clearRoute(u);
  } else return;
  sim.events.push({ e: 'mode', id: u.id, x: u.x, y: u.y, mode: u.mode });
}
