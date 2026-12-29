import { KEYS } from '../input';
import type { Match } from '../match';
import { HEROES, STONE0, W } from '../sim/field';
import { OPENS, TOP } from '../sim/roster';
import { needs, SINK } from '../sim/world';

const two = (n: number): string => (n < 10 ? `0${n}` : String(n));
export const clock = (t: number): string => `${Math.floor(t / 60)}:${two(Math.floor(t) % 60)}`;

/**
 * The figures of the screen during a match. They are read from the match about fifteen times a second and written into the page
 * only where one has changed, past React: whatever stays the same costs a comparison of two numbers.
 */
export class Dials {
  private readonly was = new Float64Array(128).fill(-1e9);
  private readonly time: HTMLElement; private readonly scores: HTMLElement[]; private readonly dots: HTMLElement[]; private readonly pips: HTMLElement[];
  private readonly mates: { e: HTMLElement; who: number; hp: HTMLElement; back: HTMLElement; level: HTMLElement }[];
  private readonly deck: HTMLElement; private readonly life: HTMLElement; private readonly ward: HTMLElement; private readonly lifeSaid: HTMLElement;
  private readonly fuel: HTMLElement; private readonly fuelSaid: HTMLElement; private readonly level: HTMLElement; private readonly xp: HTMLElement;
  /** The buttons of a skill: in the row for the keys, or in the fan for the thumb. */
  private readonly casts: { e: HTMLElement; veil: HTMLElement; left: HTMLElement }[];
  private readonly fallen: HTMLElement; private readonly fallenSaid: HTMLElement;

  constructor(private readonly root: HTMLElement, private readonly match: Match) {
    const one = (q: string, from: HTMLElement = root): HTMLElement => from.querySelector<HTMLElement>(q)!, all = (q: string): HTMLElement[] => [...root.querySelectorAll<HTMLElement>(q)];
    this.time = one('.cw-clock'); this.scores = all('.cw-count'); this.dots = all('.cw-dot'); this.pips = all('.cw-pip');
    this.mates = all('.cw-mate').map((e) => ({ e, who: Number(e.dataset.hero), hp: one('.cw-hp i', e), back: one('em', e), level: one('small', e) }));
    this.deck = one('.cw-deck'); this.life = one('.cw-life i'); this.ward = one('.cw-life u'); this.lifeSaid = one('.cw-life b');
    this.fuel = one('.cw-fuel i'); this.fuelSaid = one('.cw-fuel b'); this.level = one('.cw-level'); this.xp = one('.cw-xp i');
    this.casts = [0, 1, 2, 3].map((s) => { const e = one(`.cw-cast[data-slot="${s}"]`); return { e, veil: one('.cw-veil', e), left: one('em', e) }; });
    this.fallen = one('.cw-fallen'); this.fallenSaid = one('.cw-fallen b');
    this.relabel();
  }
  relabel(): void { this.root.querySelectorAll('.cw-row .cw-cast kbd').forEach((e, i) => { e.textContent = KEYS[this.match.input.scheme][i]; }); }
  private put(i: number, v: number): boolean { if (this.was[i] === v) return false; this.was[i] = v; return true; }

  /** A nudge on the button, and on the energy when that is what is missing. */
  refuse(slot: number, poor: boolean): void {
    const shake = [{ translate: '0' }, { translate: '-4px' }, { translate: '4px' }, { translate: '0' }], how = { duration: 160 };
    this.casts[slot].e.animate(shake, how); if (poor) this.fuel.parentElement!.animate([{ filter: 'brightness(2.6)' }, { filter: 'none' }], { duration: 420 });
  }

  read(): void {
    const { was } = this, { world: w, me } = this.match, { units } = w, u = units[me], mine = u.team;
    if (this.put(0, Math.floor(w.t))) this.time.textContent = clock(w.t);
    if (this.put(1, w.t > SINK - 30 ? 1 : 0)) this.time.dataset.late = String(was[1] === 1);
    for (let i = 0; i < 2; i++) if (this.put(2 + i, w.score[i === 0 ? mine : 1 - mine])) this.scores[i].textContent = String(was[2 + i]);
    for (let i = 0; i < this.mates.length; i++) {
      const m = this.mates[i], h = units[m.who], k = 8 + i * 4;
      if (this.put(k, h.live ? Math.ceil((h.hp / h.max) * 50) : 0)) m.hp.style.transform = `scaleX(${was[k] / 50})`;
      if (this.put(k + 1, h.live ? 0 : Math.ceil(h.back))) { m.back.textContent = h.live ? '' : String(was[k + 1]); m.e.dataset.gone = String(!h.live); }
      if (this.put(k + 2, h.level)) m.level.textContent = String(h.level);
    }
    for (let i = 0; i < HEROES; i++) {
      const h = units[i], seen = w.shown(h, mine), k = 40 + i * 2; if (this.put(k, seen ? 1 : 0)) this.dots[i].dataset.seen = String(seen);
      if (seen && this.put(k + 1, Math.round((h.x / W) * 200))) this.dots[i].style.transform = `translateX(${was[k + 1] / 2}%)`;
    }
    for (let i = 0; i < this.pips.length; i++) { const s = units[STONE0 + i], k = 56 + i; if (this.put(k, s.live ? Math.ceil((s.hp / s.max) * 20) : 0)) { this.pips[i].style.setProperty('--k', String(was[k] / 20)); this.pips[i].dataset.gone = String(!s.live); } }
    const hp = Math.max(0, u.hp);
    if (this.put(64, Math.ceil((hp / u.max) * 200))) this.life.style.transform = `scaleX(${was[64] / 200})`;
    if (this.put(65, u.live && hp < u.max * 0.3 ? 1 : 0)) this.deck.dataset.low = String(was[65] === 1);
    if (this.put(66, Math.min(100, Math.ceil((u.shield / u.max) * 100)))) this.ward.style.transform = `scaleX(${was[66] / 100})`;
    if (this.put(67, Math.ceil(hp) * 10000 + Math.round(u.max))) this.lifeSaid.textContent = `${Math.ceil(hp)} / ${Math.round(u.max)}`;
    if (this.put(68, Math.round(u.energy))) { this.fuel.style.transform = `scaleX(${Math.min(1, was[68] / 100)})`; this.fuelSaid.textContent = String(was[68]); }
    if (this.put(69, u.level)) this.level.textContent = String(u.level);
    if (this.put(70, u.level >= TOP ? 100 : Math.round((u.xp / needs(u.level)) * 100))) this.xp.style.transform = `scaleX(${was[70] / 100})`;
    for (let s = 0; s < 4; s++) this.skill(s);
    if (this.put(100, u.live ? 0 : Math.ceil(u.back))) { this.fallen.dataset.on = String(!u.live); this.fallenSaid.textContent = String(was[100]); this.deck.dataset.gone = String(!u.live); }
  }

  private skill(s: number): void {
    const { world: w, me } = this.match, u = w.units[me], c = this.casts[s], k = 80 + s * 4, shut = s === 3 && u.level < OPENS, left = u.cd[s], wait = !shut && left > 0;
    const veil = shut ? 100 : wait ? Math.ceil((left / (u.full[s] || 1)) * 100) : 0, said = shut ? -1 : !wait ? 0 : left < 1 ? Math.ceil(left * 10) / 10 : Math.ceil(left), state = shut ? 3 : wait ? 1 : w.ready(u, s) ? 0 : 2;
    if (this.put(k, veil)) c.veil.style.transform = `scaleY(${veil / 100})`;
    if (this.put(k + 1, said)) c.left.textContent = shut ? `Lv ${OPENS}` : !wait ? '' : left < 1 ? said.toFixed(1) : String(said);
    if (this.put(k + 2, state)) c.e.dataset.state = state === 3 ? 'shut' : state === 1 ? 'wait' : state === 2 ? 'poor' : 'ready';
  }
}
