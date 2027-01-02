import { quality, type Metal } from '../../render/quality';
import { FEEL } from './feel';
import { TIERS } from './gl/figures';
import { loadPack, type Pack } from './gl/pack';
import type { Stage } from './gl/stage';
import { View } from './gl/view';
import { stageOf } from './gl/workshop';
import { Input } from './input';
import { Minds } from './sim/ai';
import { HEROES, STEP } from './sim/field';
import { HERO_IDS, ROSTER } from './sim/roster';
import { NEWS } from './sim/units';
import { World } from './sim/world';
import { Sound } from './sound';

export interface Setup { picks: readonly number[]; me: number; seed: number; /** Wits of the computer players, 0-1: friends, enemies. */ wits: readonly [number, number]; look?: Look }

/** How fine the pictures are: as the machine can bear it, or as the player says. */
export type Look = 'auto' | 'high' | 'mid' | 'low';
const coarse = (): boolean => matchMedia('(pointer: coarse)').matches;
/** Finish of metal and stone: with its own picture, worked out from what is there, or as it was. */
const FINISH = { high: 2, mid: 1, low: 0 } as const, finish = (tier: keyof typeof FINISH): Metal => Math.min(FINISH[tier], quality.hand ? 1 : 2) as Metal, wantsWorn = (tier: keyof typeof FINISH): boolean => (quality.fixed ?? (quality.metal ? finish(tier) : 0)) === 2;
const tierOf = (look: Look): keyof typeof TIERS => (look === 'auto' ? (coarse() ? 'mid' : 'high') : look);

/** Frames of the last pictures, ms, for the governor and for whoever measures. */
export const TRACE = 1200;

/** Every hero of the match once, and for each of the six which of them. */
const cast = ({ picks }: Setup): { ids: string[]; who: number[] } => { const all = [...new Set(picks)]; return { ids: all.map((p) => HERO_IDS[p]), who: picks.map((p) => all.indexOf(p)) }; };

/** One match on the screen: the world runs in even steps, the pictures come as fast as the display wants them. */
export class Match {
  readonly world: World; readonly minds: Minds; readonly view: View; readonly input: Input;
  private held = false;
  get paused(): boolean { return this.held; }
  set paused(still: boolean) { this.held = still; this.input.rest(still); }
  /** Shares of the full sharpness that the picture has now. */
  quality: number; private readonly least: number; steady = false;
  /** ms between pictures, ms spent by the page on each, and how many there have been. */
  readonly gaps = new Float32Array(TRACE); readonly work = new Float32Array(TRACE); frames = 0;
  private last = 0; private owed = 0; private slow = 0; private run = 0; private over = 0; private sum = 0; private count = 0;
  /** Asked for after every picture, about fifteen times a second for the panels. */
  onTick: () => void = () => undefined; private tick = 0;
  onEnd: () => void = () => undefined; private ended = false;
  onRefused: (slot: number, poor: boolean) => void = () => undefined;
  /** The graphics card has let go of the picture. */
  onLost: () => void = () => undefined;
  onNews: (kind: number, a: number, b: number, c: number) => void = () => undefined;

  private constructor(readonly setup: Setup, public stage: Stage, pack: Pack, readonly sound: Sound, field: HTMLElement) {
    this.world = new World(setup.seed, setup.picks); this.minds = new Minds(this.world, setup.me, setup.me < 3 ? setup.wits : [setup.wits[1], setup.wits[0]]);
    this.view = new View(stage, this.world, pack, setup.me); this.input = new Input(field, this.view, this.world, setup.me);
    this.input.onRefused = (slot, poor) => { sound.play('no', 0.5); this.onRefused(slot, poor); }; this.input.onFirst = () => sound.wake();
    this.view.hear = (kind, x, y, a, b, c, d) => {
      sound.hear(this.world, this.me, kind, x, y, a, b, c, d); this.onNews(kind, a, b, c);
      // Blows hold only those whom they concern, see `still` in world.ts. Time itself runs slower once, when the last core falls.
      if (kind === NEWS.end) this.slow = 1.1; else if (kind === NEWS.lost && a === this.me) this.onRefused(b, false);
    };
    this.least = 0.5; this.asked = setup.look ?? 'auto'; this.tier = tierOf(this.asked); this.quality = 1;
  }
  get me(): number { return this.setup.me; }
  private asked: Look; private tier: keyof typeof TIERS;
  /** Another fineness in the middle of the match. Only the maps of the figures keep the size they were loaded with. */
  set look(to: Look) { if (to === this.asked) return; this.asked = to; this.tier = tierOf(to); this.quality = 1; this.fit(); }

  /** Everything that costs time happens here, and none of it later. */
  static async open(field: HTMLElement, setup: Setup, sound: Sound, tell: (share: number) => void): Promise<Match> {
    const { ids, who } = cast(setup), [pack, stage] = await Promise.all([loadPack(['field'], ids, TIERS[tierOf(setup.look ?? 'auto')].skin, wantsWorn(tierOf(setup.look ?? 'auto')), (s) => tell(s * 0.6)), stageOf(), sound.ready()]);
    await stage.cast(pack, who, (s) => tell(0.6 + s * 0.35)); field.prepend(stage.canvas);
    const m = new Match(setup, stage, pack, sound, field); m.watch(); m.fit(); m.rehearse(); void sound.playTune(ROSTER[setup.picks[setup.me]].faction); tell(1);
    return m;
  }

  private watch(): void { this.stage.canvas.addEventListener('webglcontextlost', () => { this.stop(); this.onLost(); }, { once: true }); }
  /** A new stage with the same pictures in place of one whose card is gone. The match itself has lost nothing. */
  async revive(field: HTMLElement): Promise<void> {
    const { ids, who } = cast(this.setup);
    for (let again = 0; ; again++) {
      try { const [pack, stage] = await Promise.all([loadPack(['field'], ids, TIERS[this.tier].skin, wantsWorn(this.tier), () => undefined), stageOf()]); await stage.cast(pack, who, () => undefined); this.stage.canvas.remove(); this.stage = stage; break; } catch (e) { if (again > 3) throw e; await new Promise((r) => { setTimeout(r, 700 * (again + 1)); }); }
    }
    field.prepend(this.stage.canvas); this.view.move(this.stage); this.watch(); this.fit();
  }

  /** Pictures that nobody sees: every kind of light, mark and number once, so that the card has finished all its programs. */
  private rehearse(): void {
    const { view, stage } = this;
    for (let i = 0; i < 4; i++) { for (let h = 0; h < 8; h += 2) view.sparks.blast(h, view.x, view.y, 90, 1.5); stage.decal(-900, -900, 10, 0.1); stage.cracks[2] = 0; view.draw(1, STEP, true); }
    stage.finish(); view.sparks.clear();
  }

  /** Left to itself it begins with a size that an old card holds: to change it in the middle of a fight costs a long picture. */
  private measure(): boolean {
    this.ratio = devicePixelRatio;
    const { canvas } = this.stage, r = canvas.parentElement!.getBoundingClientRect(), css = Math.max(1, r.width), sharp = Math.min(devicePixelRatio || 1, TIERS[this.tier].sharp), wide = Math.min(this.asked === 'auto' ? 2080 : 2560, css * sharp) * this.quality, k = wide / css;
    const other = this.stage.resize(Math.round(css * k), Math.round(Math.max(1, r.height) * k)); this.view.fit(css, Math.max(1, r.height), k); this.stage.figures.tier = TIERS[this.tier]; this.stage.finest = finish(this.tier); this.stage.figures.fit(this.stage.canvas.width / this.view.w);
    return other;
  }
  /** Pixels of the display for each px of the page, as last measured. */
  private ratio = 1;
  /** Another size empties the canvas, and the next picture would come one frame too late: the same moment is drawn again at once. Nothing in the match moves on. */
  fit(): void { if (this.measure() && this.run) this.picture(0); }
  private picture(dt: number): void { this.view.draw(this.paused ? 1 : this.owed / STEP, dt, false); }

  start(): void { if (this.run) return; this.last = performance.now(); const go = (now: number): void => { this.run = requestAnimationFrame(go); this.frame(now); }; this.run = requestAnimationFrame(go); }
  stop(): void { cancelAnimationFrame(this.run); this.run = 0; }

  private frame(now: number): void {
    const began = performance.now(), gap = now - this.last, dt = Math.min(0.1, Math.max(0, gap / 1000)); this.last = now;
    if (gap > 0) { this.gaps[this.frames % TRACE] = gap; }
    this.world.feel.legs = FEEL.legs; this.world.feel.still = FEEL.stop ? FEEL.frames : 0;
    if (!this.paused) {
      let speed = 1; if (this.slow > 0) { this.slow -= dt; speed = 0.12; }
      this.owed += dt * speed;
      // After a long pause the match goes on from where it stood, it does not hurry to catch up.
      let steps = 0; while (this.owed >= STEP && steps < 6) { this.input.step(); this.minds.step(); this.world.step(); this.owed -= STEP; steps++; } if (steps === 6) this.owed = 0;
    }
    this.input.look(); this.sound.x = this.view.x; this.sound.y = this.view.y;
    // Both may change the size, so they come before the picture. A move to another display changes the density, not always the size.
    this.govern(gap); if (devicePixelRatio !== this.ratio) this.measure();
    this.picture(this.paused ? 0 : dt * (this.slow > 0 ? 0.35 : 1));
    if ((this.tick += dt) > 0.066) { this.tick = 0; this.onTick(); }
    if (this.world.winner >= 0 && !this.ended && (this.over += dt) > 2.6) { this.ended = true; this.onEnd(); }
    this.work[this.frames % TRACE] = performance.now() - began; this.frames++;
  }
  /** Too slow for a whole second: a little less sharp. It never goes back, or it would swing. */
  private govern(gap: number): void {
    if (this.steady || this.paused || gap > 200) return;
    this.sum += gap; if (++this.count < 60) return;
    const mean = this.sum / this.count; this.sum = this.count = 0; if (this.frames > 90 && mean > 19.5 && this.quality > this.least) { this.quality = Math.max(this.least, this.quality * 0.84); if (this.asked === 'auto' && this.quality < 0.8) this.tier = this.quality < 0.65 ? 'low' : this.tier === 'low' ? 'low' : 'mid'; this.measure(); }
  }

  close(): void { this.stop(); this.input.close(); this.stage.canvas.remove(); }
}
export { HEROES };
