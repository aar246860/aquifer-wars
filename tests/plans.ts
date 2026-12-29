import { alive, within } from '../src/campaign/director';
import type { Unit } from '../src/engine/types';
import { t } from '../src/i18n';
import type { Plan } from './campaignPlay';

const fighters = (sim: Parameters<Plan>[1]) => alive(sim, 0).filter((u) => u.type !== 'probe' && u.type !== 'mirror' && u.type !== 'rover');

/** Mission 2: straight on, or back for the post. */
export const shield = (rescue: boolean, gather = 7): Plan => (d, sim, h) => {
  const troops = fighters(sim), marks = d.play.beacons(), car = h.named(d, t('基準觀測車')), hold = marks.find((b) => b.kind === 'hold'), go = marks.find((b) => b.kind === 'go'), next = [...sim.buildings.values()].find((b) => b.type === 'tokenCache');
  h.pump(4); h.train(16);
  const data = h.named(d, t('資料車')), people = h.named(d, new RegExp(`^${t('觀測員')} `));
  if (rescue && hold) { h.attack(troops, { x: hold.x + 90, y: hold.y + 60 }, 4); h.move(car, { x: 9 * 32, y: 14 * 32 }, 3); return; }
  if (rescue && go) { h.move([...data, ...people], go, 4); h.attack(troops, { x: go.x, y: go.y + 200 }, 6); return; }
  if (next && troops.length >= (d.turned ? gather + 2 : gather)) h.raze(troops, next.id); else if (d.turned) h.attack(troops, { x: 12 * 32, y: 14 * 32 }, 4);
  if (troops.length < (d.turned ? gather + 2 : gather)) h.move(car, { x: 9 * 32, y: 14 * 32 }, 4); else h.move(car, { x: troops[0].x - 80, y: troops[0].y - 60 }, 5);
};

/** Mission 3: the troops clear the way, the cars follow. `lamps`: how many old wells to light. */
export const unmapped = (lamps: number, slow = false): Plan => (d, sim, h) => {
  const troops = fighters(sim).filter((u) => u.type !== 'mesh'), rams = alive(sim, 0, 'mesh'), car = h.named(d, t('基準觀測車'))[0], lit = Number(d.play.goals().find((g) => g.id === 'wells')!.live![0]);
  if (!car) return;
  const go = (to: { x: number; y: number }, lead: number): void => {
    h.attack([...troops, ...rams], to, 3);
    const clear = troops.filter((u) => within(u, to, 6)).length >= Math.min(lead, troops.length) && !alive(sim, 1).some((u) => within(u, to, 6) && sim.canSee(0, u));
    if (clear) h.move([car], to, 1.5);
  };
  if (d.phase === 'march') {
    const wells = d.play.beacons().filter((b) => b.kind === 'go'), route = [t('老井 甲'), t('老井 丙'), t('老井 乙'), t('老井 丁')], next = route.map((n) => wells.find((w) => w.label === n || (w.label.startsWith(t('點燈 {0}', '').trim()) && within(car, w, 4)))).find((w) => w);
    go(lit < lamps && next ? next : d.play.beacons().find((b) => b.kind === 'strike')!, 3);
  } else if (d.phase === 'test') { h.attack(troops, { x: car.x - 60, y: car.y + 110 }, 4); h.move(rams, { x: car.x - 90, y: car.y + 40 }, 3); }
  else {
    const camp = d.play.beacons()[0];
    if (slow && d.phase === 'run' && d.inPhase < 40) return;
    // The cars stay among the troops, who stop to shoot.
    const guard = troops.filter((u) => within(u, car, 6)).length >= Math.min(3, troops.length), chased = alive(sim, 1).some((u) => within(u, car, 7));
    if (d.phase === 'run' && chased && guard) { sim.issue({ c: 'stop', player: 0, units: [car.id] }); h.attack(troops, car, 3); return; }
    h.move([car, ...rams], { x: camp.x, y: camp.y + 60 }, 3);
    if (d.phase === 'run') h.move(troops.filter((u) => !u.target), { x: camp.x + 80, y: camp.y }, 4); else h.attack(troops, { x: camp.x + 100, y: camp.y }, 4);
  }
};

/** Mission 4: `gaps` are the seconds between two switches of the pump; the troops wait at the bridge until the core stands open. */
export const confidence = (gaps: readonly number[], greet = true): Plan => {
  let last = 0, n = 0;
  return (d, sim, h) => {
    const troops = fighters(sim), car = h.named(d, t('基準觀測車')), core = d.play.beacons()[0], open = d.play.gauge()!.value < 45, vans = d.play.beacons().find((b) => b.kind === 'go');
    h.pump(4); h.train(16);
    if (d.now - last >= gaps[n % gaps.length] - 0.01 && !(open && d.play.gauge()!.value < 38)) { d.play.levers!()[0].run(); last = d.now; n++; }
    h.move(car, vans && greet ? vans : { x: 13 * 32, y: 9 * 32 }, 5);
    const id = [...sim.buildings.values()].find((b) => b.type === 'orchestrator')?.id, wait = { x: 33 * 32, y: 32 * 32 };
    if (open && id && troops.length >= 6 && troops.filter((u) => within(u, core, 25)).length >= 4) h.raze(troops, id);
    else if (d.play.gauge()!.value < 62 && troops.length >= 8) h.attack(troops, wait, 3);
    else h.attack(troops, { x: 18 * 32, y: 12 * 32 }, 4);
  };
};

/** Mission 5: `clever` holds fire and sends the pulse in time, the other one just shoots. The car stays behind the troops, and whoever is after it comes first. */
export const axioms = (clever: boolean): Plan => { let away = true; return (d, sim, h) => {
  const troops = fighters(sim), car = h.named(d, t('基準觀測車'))[0], marks = d.play.beacons(), next = marks.find((b) => b.kind === 'strike'), exit = marks.find((b) => b.kind === 'go'), home = { x: 50 * 32, y: 36 * 32 };
  if (!car) return;
  h.pump(4); h.train(16);
  const near = (at: { x: number; y: number }, r: number): Unit[] => alive(sim, 1, 'theis').filter((u) => within(u, at, r) && sim.canSee(0, u));
  if (exit) {
    const foes = near(car, 9);
    if (foes.length > 0 && troops.length > 2) { h.attack(troops, foes[0], 2); h.move([car], home, 2); } else { h.move([car], exit, 2); h.attack(troops, { x: car.x, y: car.y - 60 }, 3); }
    return;
  }
  if (!next) return;
  const hunters = near(car, 7);
  if (hunters.length > 0) { h.move([car], home, 1); sim.issue({ c: 'amove', player: 0, units: troops.filter((u) => !u.target).map((u) => u.id), x: hunters[0].x, y: hunters[0].y }); return; }
  if (troops.length < 5) away = true; else if (troops.length >= 10) away = false;
  if (away) { h.move([car], home, 2); h.move(troops.filter((u) => !u.target), home, 4); return; }
  const array = [...sim.buildings.values()].find((b) => b.owner === 1 && b.x === next.x)!, open = next.label.startsWith(t('護盾失效 {0}', '').trim()), clock = Number(next.label.match(/\d+$/)![0]), foes = near(next, 9);
  if (foes.length > 0) h.attack(troops, foes[0], 2); else if (open || !clever || d.phase === 'siege') h.raze(troops, array.id); else h.attack(troops, { x: next.x + 100, y: next.y + 60 }, 3);
  const there = troops.filter((u) => within(u, next, 9)).length, lever = d.play.levers!()[0];
  h.move([car], there >= 3 && foes.length === 0 ? { x: next.x + 200, y: next.y + 130 } : { x: troops[0].x + 200, y: troops[0].y + 130 }, 2);
  if (clever && lever?.ready && (clock === 4 || clock === 5) && there >= 4) lever.run();
}; };

/** Mission 6: `core` false never casts; `shout` false tries to take the well by force. */
export const unsteady = (core = true, shout = true): Plan => (d, sim, h) => {
  const troops = fighters(sim), car = h.named(d, t('基準觀測車'))[0], marks = d.play.beacons();
  if (!car || !marks[0]) return;
  h.pump(4); h.train(14);
  if (d.phase === 'posts') {
    // Every crew stays at its post; the troops of the council go where it burns.
    const foes = alive(sim, 1), hot = marks.map((m) => ({ m, n: foes.filter((u) => within(u, m, 11)).length })).sort((a, b) => b.n - a.n)[0];
    h.attack(troops.filter((u) => u.type === 'theis'), hot.n > 0 ? hot.m : marks[Math.min(1, marks.length - 1)], 3);
  } else if (d.phase === 'chain') {
    if (core && marks[0].kind === 'go' && d.play.countdown()!.seconds <= 4) sim.issue({ c: 'ultimate', player: 0, x: marks[0].x, y: marks[0].y });
    h.attack(troops, { x: 23 * 32, y: 17 * 32 }, 5);
  } else {
    if (d.phase === 'well' && shout) { h.move([car, ...troops], { x: marks[0].x - 160, y: marks[0].y - 120 }, 2); const l = d.play.levers!()[0]; if (l?.ready) l.run(); }
    else { h.attack(troops, marks[0], 5); h.move([car], { x: marks[0].x, y: marks[0].y - 40 }, 3); }
  }
};
