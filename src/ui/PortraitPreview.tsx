/**
 * Preview of the sculpted portraits, ?debug&scenario=portraits-preview: loaded only there, and not part of the beta.
 * Every figure has a simulation and a state machine of its own, so that a mood comes about the way it does in a match.
 */
import { useEffect, useReducer, useRef, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { GameAudio } from '../audio/audio';
import { BUST_OF, CAST, FACTIONS, LARGEST, type BustId } from '../comms/bust/cast';
import { Performer } from '../comms/bust/performer';
import { KEEP, Shelf } from '../comms/bust/shelf';
import { LAUNCH, LAUNCH_ID, SCRIPTS, lineId, paged } from '../comms/lines';
import { Comms, type CommsView, type Mood, type Rank, type Spoken, type Trouble } from '../comms/machine';
import { PICTURE, PortraitRenderer } from '../comms/portraitRenderer';
import { BUILDINGS, FACTION_NAME, UNITS, type BuildingType, type FactionId, type UnitType } from '../data';
import { TILE } from '../engine/constants';
import { Sim } from '../engine/sim';
import type { Building, Unit } from '../engine/types';
import './portraitPreview.css';

const MOODS: Record<Mood, string> = { IDLE: '待機', SELECT: '選取', MOVE: '移動', ATTACK: '攻擊', ANNOYED: '不耐煩', WARNING: '警告', ULTIMATE: '王牌' };
const TROUBLES: Record<Trouble, string> = { hurt: '受擊', heat: 'CFL 過熱', ood: 'OOD 幻覺', fracture: '護盾崩解', exposed: '伏擊曝光' };
/** Each has the trouble that its faction knows. */
const OWN: Record<FactionId, Trouble> = { analyticals: 'fracture', numerics: 'heat', agents: 'ood', stochastics: 'exposed' };
const CAST_LIST = Object.keys(CAST) as BustId[];
const RANKS: Record<Rank, string> = { worker: '工兵', line: '主力', tactical: '戰術', command: '總部' };
const FRAME_MS = 1000 / 30, SMALL = { w: PICTURE.w * 2, h: PICTURE.h * 2 } as const;

class Actor {
  readonly faction: FactionId;
  readonly lines: { id: string; text: string; mood: Mood }[];
  comms!: Comms;
  play!: Performer;
  sim!: Sim;
  me!: Unit | Building;
  readonly rank: Rank;
  /** A recording that somebody asked for by hand. */
  asked: { line: Spoken; text: string; mood: Mood; at: number; until: number } | null = null;

  constructor(readonly unit: BustId, private readonly audio: GameAudio) {
    this.faction = CAST[unit].faction;
    // The second tactical unit of a faction speaks with the voice of the first.
    this.rank = (Object.keys(RANKS) as Rank[]).find((r) => BUST_OF[this.faction][r] === unit) ?? 'tactical';
    const s = SCRIPTS[this.faction][this.rank], mood = { ready: 'SELECT', move: 'MOVE', attack: 'ATTACK', annoyed: 'ANNOYED', warning: 'WARNING' } as const;
    const book = audio.voiceBook(this.faction), { rank } = this;
    this.lines = [...(Object.keys(mood) as (keyof typeof mood)[]).flatMap((part) => s[part].map((text, i) => ({ id: lineId(rank, part, i), text, mood: mood[part] as Mood }))), { id: LAUNCH_ID, text: LAUNCH[this.faction], mood: 'ULTIMATE' as Mood }].filter((l) => book.has(l.id));
    this.reset();
  }

  reset(): void {
    const { faction } = this;
    this.sim = new Sim({ seed: 1, map: 'fault', factions: [faction, faction === 'analyticals' ? 'numerics' : 'analyticals'] });
    this.me = this.rank === 'command' ? this.sim.spawnBuilding(0, this.unit as BuildingType, 10, 10, true) : this.sim.spawnUnit(0, this.unit as UnitType, 10 * TILE, 10 * TILE);
    this.comms = new Comms(faction, 0, this.audio.voiceBook(faction));
    this.play = new Performer(CAST_LIST.indexOf(this.unit) + 1);
    this.asked = null;
    this.comms.sync(this.sim, [this.me]);
    this.comms.update(5);
  }

  /** Brings the mood about the way the game does. */
  feel(mood: Mood, trouble: Trouble = 'hurt', enkf = false): void {
    const { comms, sim, me } = this;
    this.asked = null;
    if (me.kind === 'unit') { me.heat = me.ood = 0; me.exposed = false; }
    me.shield = me.maxShield;
    sim.ultimates.length = 0;
    if (enkf) sim.ultimates.push({ id: 1, owner: 0, x: 0, y: 0, at: 0, k: 'enkf', until: 1e9, wells: [] });
    if (mood === 'IDLE') { this.reset(); if (enkf) this.sim.ultimates.push({ id: 1, owner: 0, x: 0, y: 0, at: 0, k: 'enkf', until: 1e9, wells: [] }); return; }
    if (mood === 'SELECT') comms.open(sim, [me]);
    else if (mood === 'MOVE' || mood === 'ATTACK') comms.order(mood, mood === 'MOVE' ? 'move' : 'attack');
    else if (mood === 'ANNOYED') for (let i = 0; i < 4; i++) comms.open(sim, [me], me.id);
    else if (mood === 'ULTIMATE') comms.observe(sim, [me], [{ e: 'ultimate', owner: 0, faction: this.faction, x: 0, y: 0 }]);
    else {
      // Only a unit has troubles of its own kind; the headquarters are hurt.
      if (me.kind === 'building') trouble = 'hurt';
      else if (trouble === 'heat') me.heat = 90;
      else if (trouble === 'ood') me.ood = 95;
      else if (trouble === 'exposed') { me.mode = 'burrowed'; me.exposed = true; }
      else if (trouble === 'fracture') { me.shield = 0; if (me.maxShield === 0) me.maxShield = 1; const at = faultOf(sim, me); me.x = at.x; me.y = at.y; }
      comms.observe(sim, [me], trouble === 'hurt' ? [{ e: 'hit', x: me.x, y: me.y, id: me.id, shield: false, amount: 5 }] : []);
    }
  }

  step(dt: number): void {
    this.comms.update(dt);
    // What lasts is looked at every tick, as in a match.
    this.comms.sync(this.sim, [this.me]);
  }

  view(): CommsView {
    const v = this.comms.view(), a = this.asked;
    if (!a) return v;
    if (v.time >= a.until) { this.asked = null; return v; }
    const { pages, line } = paged(a.text), k = (v.time - a.at) / (a.until - a.at);
    return { ...v, mood: a.mood, trouble: a.mood === 'WARNING' ? 'hurt' : null, talking: true, caption: pages[Math.min(pages.length - 1, Math.floor(k * pages.length))], line, age: v.time - a.at, answered: v.time - a.at };
  }
}

/** Some place on the fault: there a shield breaks for good. */
function faultOf(sim: Sim, u: Unit): { x: number; y: number } {
  const had = { x: u.x, y: u.y };
  for (let y = 4; y < 60; y++) for (let x = 4; x < 60; x++) { u.x = (x + 0.5) * TILE; u.y = (y + 0.5) * TILE; if (sim.onFault(u)) { const at = { x: u.x, y: u.y }; u.x = had.x; u.y = had.y; return at; } }
  return had;
}

class Preview {
  readonly audio = new GameAudio();
  readonly actors = CAST_LIST.map((u) => new Actor(u, this.audio));
  readonly drawn = new PortraitRenderer();
  readonly shelf = new Shelf(true, true);
  /** Those who stand on the page. */
  faction: FactionId | 'line' = 'line';
  ready = false;
  sculpted = true; calm = matchMedia('(prefers-reduced-motion: reduce)').matches; large = true; enkf = false;
  trouble: Trouble | 'own' = 'hurt';
  /** Whose recording is heard; the mouths of the others follow their subtitles. */
  focus = 0;
  /** Milliseconds for one picture at the size of the console, processor and card. */
  measured: { cpu: number; gpu: number } | null = null;
  readonly screens = new Map<string, CanvasRenderingContext2D>();
  private last = 0; private due = 0; private frame = 0; private held = false;

  get busts() { return this.shelf.renderer; }
  get cast(): readonly Actor[] { const { faction } = this; return this.actors.filter((a) => (faction === 'line' ? a.rank === 'line' : a.faction === faction)); }
  async start(): Promise<void> {
    await this.shelf.open();
    await Promise.all(this.cast.map((a) => this.shelf.want(a.unit)));
    this.ready = true;
  }
  /** Other figures come on stage; the ones that leave make room on the card. */
  show4(faction: FactionId | 'line'): void { this.faction = faction; this.focus = this.actors.indexOf(this.cast[0]); }

  run(changed: () => void): () => void {
    const tick = (now: number): void => {
      this.frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      if (this.held) return;
      for (const a of this.actors) a.step(dt);
      const f = this.actors[this.focus];
      this.audio.speak(f.asked?.line ?? f.comms.spoken, f.faction);
      for (const a of this.actors) for (const cue of a.comms.cues.splice(0)) if (a === f) this.audio.comms(cue, a.faction, a.comms.spoken !== null);
      if (now < this.due) return;
      this.due = Math.max(now, this.due + FRAME_MS);
      for (const a of this.cast) this.show(a);
      changed();
    };
    this.frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(this.frame);
  }

  private show(a: Actor): void {
    const v = a.view(), act = a.play.step(v, a === this.actors[this.focus] ? this.audio.hear() : null, this.calm);
    for (const size of this.large ? ['small', 'large'] : ['small']) {
      const g = this.screens.get(`${a.unit}/${size}`);
      if (!g) continue;
      const { width: w, height: h } = g.canvas;
      if (this.sculpted && this.shelf.draw(g, a.unit, act, w, h)) continue;
      g.save(); g.setTransform(w / PICTURE.w, 0, 0, h / PICTURE.h, 0, 0); this.drawn.draw(g, v, this.calm); g.restore();
    }
  }

  say(a: Actor, line: { id: string; text: string; mood: Mood }): void {
    this.focus = this.actors.indexOf(a);
    const seconds = this.audio.voiceBook(a.faction).seconds(line.id), at = a.comms.view().time;
    a.asked = { line: { id: line.id }, text: line.text, mood: line.mood, at, until: at + (seconds || 1.2 * paged(line.text).pages.length) };
  }

  feel(who: readonly Actor[], mood: Mood): void {
    if (who.length === 1) this.focus = this.actors.indexOf(who[0]);
    for (const a of who) a.feel(mood, this.trouble === 'own' ? OWN[a.faction] : this.trouble, this.enkf && a.faction === 'stochastics');
  }

  /** One figure in one mood after so many seconds, always the same: for pictures and tests. Returns whether the sculpture was drawn. */
  pose(unit: BustId, mood: Mood, age: number, g: CanvasRenderingContext2D, o: { trouble?: Trouble; enkf?: boolean; drawn?: boolean } = {}): boolean {
    this.held = true;
    const a = this.actors.find((q) => q.unit === unit)!;
    a.reset();
    a.play.step(a.comms.view(), null, true);
    a.feel(mood, o.trouble, o.enkf);
    let v = a.comms.view(), act = a.play.step(v, null, this.calm);
    for (let t = 0; t < age - 1e-6; t += 1 / 60) { a.step(1 / 60); v = a.comms.view(); act = a.play.step(v, null, this.calm); }
    if (!o.drawn && this.shelf.draw(g, unit, act, g.canvas.width, g.canvas.height)) return true;
    g.save(); g.setTransform(g.canvas.width / PICTURE.w, 0, 0, g.canvas.height / PICTURE.h, 0, 0); this.drawn.draw(g, v, this.calm); g.restore();
    return false;
  }
  release(): void { this.held = false; }

  /** Draws nothing but console-sized pictures for a while, one each frame, and takes the median of what they cost. */
  async measure(pictures = 120): Promise<{ cpu: number; gpu: number } | null> {
    const { busts } = this;
    if (!busts) return null;
    this.held = true;
    const g = document.createElement('canvas').getContext('2d')!, cpu: number[] = [], gpu: number[] = [];
    g.canvas.width = SMALL.w; g.canvas.height = SMALL.h;
    for (let i = 0; i < pictures; i++) {
      await new Promise(requestAnimationFrame);
      const a = this.cast[i % this.cast.length];
      a.step(1 / 60);
      if (!busts.draw(g, a.unit, a.play.step(a.comms.view(), null), SMALL.w, SMALL.h)) break;
      // The first ones still pay for programs, and the answers of the card come late.
      if (i > 20) { cpu.push(busts.cost); if (busts.gpu > 0) gpu.push(busts.gpu); }
    }
    this.held = false;
    const median = (v: number[]): number => v.sort((x, y) => x - y)[v.length >> 1] ?? 0;
    return (this.measured = { cpu: median(cpu), gpu: median(gpu) });
  }
}

function Face({ stage, actor, size }: { stage: Preview; actor: Actor; size: 'small' | 'large' }): ReactElement {
  const ref = useRef<HTMLCanvasElement>(null), key = `${actor.unit}/${size}`;
  useEffect(() => { stage.screens.set(key, ref.current!.getContext('2d')!); return () => { stage.screens.delete(key); }; }, [stage, key]);
  const { w, h } = size === 'small' ? SMALL : LARGEST;
  return <canvas ref={ref} width={w} height={h} data-testid={`face-${actor.unit}-${size}`} />;
}

function Column({ stage, actor }: { stage: Preview; actor: Actor }): ReactElement {
  const v = actor.view(), alive = stage.sculpted && stage.shelf.has(actor.unit);
  return (
    <section className={`bust-col ${actor.faction}`} data-testid={`bust-${actor.unit}`} data-mood={v.mood} data-look={alive ? 'sculpted' : 'drawn'}>
      <header><h2>{actor.rank === 'command' ? BUILDINGS[actor.unit as BuildingType].name : UNITS[actor.unit as UnitType].name}</h2><span>{RANKS[actor.rank]}・{MOODS[v.mood]}{v.trouble ? `：${TROUBLES[v.trouble]}` : ''}</span></header>
      <div className={`comms ${v.faction}${v.trouble ? ` trouble ${v.trouble}` : ''}`}>
        <Face stage={stage} actor={actor} size="small" />
        <p className={v.talking ? 'caption talking' : 'caption'}>{v.caption}</p>
      </div>
      {stage.large && <div className="bust-large"><Face stage={stage} actor={actor} size="large" /></div>}
      <div className="bust-moods">{(Object.keys(MOODS) as Mood[]).map((m) => <button key={m} type="button" className={v.mood === m ? 'on' : ''} data-testid={`mood-${actor.unit}-${m}`} onClick={() => { stage.audio.unlock(); stage.feel([actor], m); }}>{MOODS[m]}</button>)}</div>
      <p className="bust-facts">{alive ? `${stage.busts!.trianglesOf(actor.unit).toLocaleString()} 個三角面` : '使用原頭像'}</p>
      <details open={actor.lines.length > 0}><summary>錄音 {actor.lines.length} 句</summary>
        <div className="bust-lines">{actor.lines.map((l) => <button key={l.id} type="button" title={l.id} onClick={() => { stage.audio.unlock(); stage.say(actor, l); }}>{paged(l.text).line}</button>)}</div>
      </details>
    </section>
  );
}

function PreviewPage({ stage, strip }: { stage: Preview; strip: boolean }): ReactElement {
  const [, changed] = useReducer((n: number) => n + 1, 0);
  useEffect(() => stage.run(changed), [stage]);
  const { busts, shelf } = stage;
  if (strip) return <div className="bust-strip" data-testid="bust-strip">{stage.cast.map((a) => <Face key={a.unit} stage={stage} actor={a} size="small" />)}</div>;
  const set = (change: () => void) => () => { stage.audio.unlock(); change(); changed(); };
  return (
    <main className="bust-page">
      <header className="bust-bar">
        <h1>通訊頭像預覽</h1>
        <div>{(['line', ...FACTIONS] as const).map((f) => <button key={f} type="button" className={stage.faction === f ? 'on' : ''} data-testid={`cast-${f}`} onClick={set(() => stage.show4(f))}>{f === 'line' ? '四派主力' : FACTION_NAME[f]}</button>)}</div>
        <div>{(Object.keys(MOODS) as Mood[]).map((m) => <button key={m} type="button" data-testid={`all-${m}`} onClick={set(() => stage.feel(stage.cast, m))}>全部{MOODS[m]}</button>)}</div>
        <div>
          <label>警告原因 <select value={stage.trouble} data-testid="trouble" onChange={(e) => { stage.trouble = e.target.value as Trouble | 'own'; changed(); }}><option value="own">各派專屬</option>{(Object.keys(TROUBLES) as Trouble[]).map((t) => <option key={t} value={t}>{TROUBLES[t]}</option>)}</select></label>
          <label><input type="checkbox" checked={stage.sculpted} data-testid="sculpted" onChange={set(() => { stage.sculpted = !stage.sculpted; })} /> 3D 頭像</label>
          <label><input type="checkbox" checked={stage.large} onChange={set(() => { stage.large = !stage.large; })} /> 四倍放大</label>
          <label><input type="checkbox" checked={stage.calm} data-testid="calm" onChange={set(() => { stage.calm = !stage.calm; })} /> 減少動態</label>
          <label><input type="checkbox" checked={stage.enkf} data-testid="enkf" onChange={set(() => { stage.enkf = !stage.enkf; stage.feel(stage.actors.filter((a) => a.faction === 'stochastics'), 'IDLE'); })} /> EnKF 同化中</label>
        </div>
      </header>
      <p className="bust-facts" data-testid="bust-facts">
        {shelf.problem ? `3D 頭像無法使用，改用原頭像（${shelf.problem}）` : !busts ? '載入中' : busts.lost ? '繪圖環境中斷，暫用原頭像' : <>
          顯示卡上有 {shelf.held.length} 尊（上限 {KEEP}），顯示記憶體約 {(busts.memory / 1048576).toFixed(1)} MB。
          {stage.measured ? `單張 ${SMALL.w}×${SMALL.h}：處理器 ${stage.measured.cpu.toFixed(2)} ms，顯示卡 ${stage.measured.gpu ? `${stage.measured.gpu.toFixed(2)} ms` : '無法量測'}。` : ''}
          <button type="button" data-testid="measure" onClick={set(() => { void stage.measure(); })}>量測繪製時間</button></>}
      </p>
      <div className="bust-cols">{stage.cast.map((a) => <Column key={a.unit} stage={stage} actor={a} />)}</div>
    </main>
  );
}

/** `strip`: only four faces, on top of a battle that is running. */
export function showPreview(root: HTMLElement, strip = false): void {
  const stage = new Preview();
  Object.assign(window, { __BUSTS__: stage });
  addEventListener('pointerdown', () => { stage.audio.unlock(); for (const a of stage.actors) stage.audio.cast(a.faction); }, { once: true });
  void stage.start();
  createRoot(root).render(<PreviewPage stage={stage} strip={strip} />);
}
