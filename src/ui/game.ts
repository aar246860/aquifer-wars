import { STYLES, createAi, type AiPlayer } from '../ai';
import { GameAudio } from '../audio/audio';
import { Comms, type CommsView, type Spoken } from '../comms/machine';
import { SQUAD } from '../comms/bust/cast';
import { LivePortrait } from '../comms/bust/live';
import { shelf } from '../comms/bust/shelf';
import { PortraitRenderer } from '../comms/portraitRenderer';
import { AQUIFER, ECONOMY, FISSURE, yieldAt, type BuildingType, type FactionId, type UnitType } from '../data';
import { BRANCHES, BUILDINGS, FACTION_NAME, FIELD_NAME, ULTIMATES, UNITS, buildingFor } from '../i18n/names';
import { DT, TICK_RATE, TILE } from '../engine/constants';
import { wallTiles } from '../engine/behavior';
import { hollow } from '../engine/ground';
import { Sim } from '../engine/sim';
import { repairable } from '../engine/commands';
import { skillReady } from '../engine/skills';
import { ultimateProblem } from '../engine/ultimates';
import type { AnyEntity, Building, Command, Notice, PlayerId, Resource, SimEvent, Stats, Unit } from '../engine/types';
import { Fog } from '../map/fog';
import { metalLevel, quality, toggleMetal, worn, type Worn } from '../render/quality';
import { cased } from '../render/groundFx';
import { Effects } from '../render/effects';
import { Feel, type PingKind } from '../render/feel';
import { crestRow, midOf } from '../render/flood';
import { badge, ALLY, SIDE_COLOR, slotsOf } from '../render/sideMarks';
import { LATE } from '../render/truceFx';
import { DANGER } from '../render/subsidence';
import { WorldRenderer, type Placement, type View } from '../render/worldRenderer';
import type { Stage } from '../render/stage2/stage';
import { matchReport, selfRazed } from './report';
import { aceFor, type AceState } from './ace';
import { branchFor, refusal, type BranchState } from './branch';
import type { BranchId } from '../data/branches';
import { pointerFor, type Pointer } from './pointer';
import { Camera, FURTHEST, NOTCH, edgePush } from './camera';
import { cardFor, freeScrollKeys, withStance, type CardButton, type CardAction } from './commandCard';
import { SCENARIOS, type ScenarioId } from './scenarios';
import { Hydro, type HydroView } from './hydro';
import { HydroLog, saveText, type WaterView } from './hydroLog';
import { DEFAULT_SETUP, choose, lineup, rulesOf, type MatchSetup, eliminationRule } from './setup';
import { SIDE, allSeeing, bothPlayers, handheld, type Speed } from './spectate';
import { answer } from './shell/faces';
import { Guide, computeAdvice, guideWanted, keepGuide, type Advice, type GuideView } from './guide';
import { Lesson, type LessonView } from './tutorial';
import type { Line } from '../campaign/cast';
import { drawMarks, markMinimap } from '../campaign/marks';
import { Campaign, type CampaignView } from '../campaign/session';
import { NEXT, fill, t } from '../i18n';
import { bearsLight, buzz, densest, echo, fingers, hand, keepQuality, layoutFor, lightWanted, listenForTouch, marksLight, pressByFinger, type Layout } from './touch/device';
import { Gestures, bindGestures, type Ground } from './touch/gestures';

export type Phase = 'menu' | 'playing' | 'over';
export type CursorMode =
  | { m: 'none' }
  | { m: 'move' | 'amove' | 'patrol' | 'gather' | 'repair' | 'rally' | 'cast' | 'skill' | 'ultimate' | 'power' | 'call' }
  | { m: 'build'; type: BuildingType };

/** The cover, or the choice of sides behind it. */
export type Page = 'title' | 'versus';

/** Seconds of the match in one of the user's. Zero is the tactical pause: orders are taken and wait. Only for whoever plays with the fingers. */
export type Tempo = 1 | 0.5 | 0;
/** The next drag is a box: once, or until it is switched off. */
export type Lasso = 'off' | 'once' | 'lock';
/** What waits for a yes: a building that is not placed yet, or an ultimate. `why` is empty where it could go right now. */
/** `off`: it has gone out of the picture, and nobody says yes to what they cannot see. */
export interface SiteView { what: 'build' | 'aim'; name: string; why: string; off: boolean }

/** One side as the bar above a watched match shows it. */
export interface SideView { faction: FactionId; data: number; compute: number; units: number; workers: number; ace: AceState; branch: BranchState | null }
export interface WatchView { speed: Speed; sides: [SideView, SideView]; /** There is a fight or an alarm to go to. */ scene: boolean }

/** One of four players in the bar of the sides. `slot`: its place in `SIDE_COLOR`. `branch` is told to everybody, like in a duel. */
export interface CrowdSide { id: PlayerId; faction: FactionId; slot: number; side: 'me' | 'ally' | 'foe'; branch: { short: string; ready: boolean } | null; /** An ultimate of theirs goes off right now. */ casting: boolean; /** Somebody is at their buildings. */ struck: boolean; /** Seconds left to finish a new hall, after the last one fell. */ rebuild: number | null; /** Second in which they were out. */ out: number | null }

export interface HudState {
  /** Everybody in a match of four; null in a duel. */
  crowd: CrowdSide[] | null;
  /** Seconds until the ceasefire ends; null without one. */
  truce: number | null;
  /** Out, while an ally goes on: whoever plays only watches now. */
  outlived: boolean;
  /** The next place that is pointed at is where the ally is called to. */
  calling: boolean;
  page: Page;
  phase: Phase; paused: boolean; muted: boolean; 
  /** null: this build carries none, so there is no button. */
  voice: boolean | null; music: boolean | null;
  scrollKeys: boolean;
  data: number; compute: number; used: number; cap: number; seconds: number; idle: number;
  /** The curtain before a match is down: the lit picture is being made ready behind it. */
  loading: boolean;
  /** The first steps of a match; null once they are done or not wanted. */
  guide: GuideView | null; guideOn: boolean;
  /** Buttons of the command card that lead on. */
  glow: readonly string[];
  /** The notice can be followed with one click. */
  noticeGo: string;
  selected: (Unit | Building)[];
  resource: { name: string; amount: number; max: number; well: { head: number; load: number; full: number; river: boolean; clay: boolean; computed: boolean } | null } | null;
  card: (CardButton | null)[];
  /** The ultimate, and whether the next click launches it. */
  ace: AceState; /** Some missions do without. */ hasAce: boolean; aiming: boolean;
  /** The second stage, in a match that has one; its cards are open; its power waits for a place. */
  branch: BranchState | null; picking: boolean; powering: boolean;
  hint: string; notice: string; alert: string;
  /** Announcement of an ultimate, of either side. */
  cast: { text: string; faction: FactionId } | null;
  groups: number[];
  comms: CommsView;
  factions: FactionId[]; map: MatchSetup['map'];
  setup: MatchSetup; setupNote: string;
  /** Of two sides: 0 is that of the user. Who has lost for good among four has lost, whatever the others still do. */
  winner: 0 | 1 | 'draw' | null;
  /** The loser still had buildings and gave up. */
  gaveUp: boolean;
  stats: Stats[]; hydro: HydroView;
  /** Measured by the solver; null under the standard rules. */
  water: WaterView | null; headLines: boolean;
  lesson: LessonView | null; campaign: CampaignView | null;
  /** Both sides are played by the computer; null in every other match. */
  watch: WatchView | null;
  /** How the screen is laid out, and what only the fingers have. */
  layout: Layout; tempo: Tempo; lasso: Lasso; site: SiteView | null;
  /** Orders that the tactical pause holds back; own soldiers; picture with fewer sparks and pixels. */
  waiting: number; army: number; light: boolean;
  /** Finish of buildings and armor: worn metal, or as it was before. Null where the lit picture is not to be had. */
  metal: Worn | null;
  revision: number;
}

const ME: PlayerId = 0;
/** Somebody who watches may go this far out: a phone held upright then shows the map from top to bottom. */
const WATCH_FURTHEST = 0.34;
/** ms of one picture that a watched match may calculate; a slow device then runs below the speed asked for instead of standing still. */
const WATCH_BUDGET = 28;
/** Screen px around a unit in which a finger still means it. */
const FINGER = 22;
/** Where an order leads that waits. */
interface Mark { x: number; y: number; w: number; h: number; kind: PingKind }
/** The same around whatever waits to be placed, and the size at which it can always be caught. */
const CATCH = 18, CATCH_SIZE = 84;
/** Pictures over which the pace is measured, and ms of one at which a slow device gets fewer pixels. */
const STRAIN_OVER = 90, STRAIN = 27;
/** ms of one picture at which the finish of the metal steps down, how many slow stretches in a row that takes, and the share of a stretch in which a display held to a fixed pace keeps it. */
const PACE = 19.5, PACE_TIMES = 3, HELD = 0.9;
/** Width of the zone along the edges of the window that scrolls, and the narrower one over panels and buttons. */
const EDGE = 24, EDGE_PANEL = 8;
/** ms the view goes on scrolling once the pointer has left the window. */
const LEFT_FOR = 1500;
/** Time constant in seconds of the camera on its way to a place that the story shows. */
const PAN_EASE = 0.22;
/** Screen px the pointer may move in a click. */
const STILL = 8;
/** Global freeze when a hall goes down. */
const HALL_HITSTOP = 0.12;
/** ms between two pictures of the comms portrait */
const PORTRAIT_MS = 30;
/** What the minimap is drawn in, whatever the pixels of its canvas. */
const MINIMAP = { w: 212, h: 159 } as const;
/** Shorter freeze at the launch of an ultimate on screen. Only picture and clock hold; the simulation just waits. */
const CAST_HITSTOP = 0.06;
/** The same for a skill that has caught several at once, and ms until the next one may do it again. */
const SKILL_HITSTOP = 0.07, HITSTOP_REST = 650;
/** Seconds from the burst to that moment: whoever is caught has just left the ground by then. */
const SKILL_LEAD = 0.13;
/** ms for which an advice after a refusal stays, and between two looks at what the guide says. */
const HELP_FOR = 9000, ADVICE_EVERY = 250;
/** ms for which the finished guide is still shown. */
const GUIDE_DONE = 3200;
/**
 * The curtain before a match. `longest`: then the match begins in whatever picture there is. `shortest`: nobody can read a curtain
 * that only flickers. `smooth`: so many pictures in a row have to come in time, each within `steady` ms.
 */
export const CURTAIN = { longest: 5000, shortest: 700, smooth: 8, steady: 40 } as const;
/** The lit picture is asked for (`on`), kept away for comparison, or accepted even from a card made of software. */
export type StageMode = 'on' | 'off' | 'force';

const NOTICE_TEXT: Record<Notice, string> = {
  noData: t('現地數據不足'), noCompute: t('算力經費不足'), noBandwidth: t('研究頻寬不足，需要更多{0}'),
  queueFull: t('生產佇列已滿'), badSite: t('此處無法建造'), noTarget: t('目標附近沒有可標記的敵軍'), needField: t('必須建於{0}內'),
  needNode: t('必須建於超算節點上'), enemyOnSite: t('建造位置遭敵軍佔據'), tooCloseToWells: t('主堡離資源太近'),
  ceasefire: t('停火期間無法越過屏障，也不能開火'), waits: t('停火期間無法越過屏障；部隊先在屏障前待命，停火結束後出發'), needTech: t('尚未解鎖前置科技'), noEnergy: t('能量不足'), onCooldown: t('技能冷卻中'),
  runaway: t('代理幻覺失控，暫時不聽指令'), deployed: t('攻城車架設中，無法移動'), unexplored: t('尚未探勘此區域'), unseen: t('只能指定看得見的地方'), busy: t('交戰中，2 秒內不能隱匿'),
  burrowed: t('潛伏者潛地中，需先鑽出才能移動'), noSeed: t('選取的種子體皆已指派建造任務'),
  onlyOne: t('終極建築同時限建一座'), needUltimate: t('需要先建成終極建築'), noCharge: t('蒸餾充能不足'),
  branchLocked: t('已選定另一條分支'), needHall: t('需要一座完工的主堡'), needStage: t('需要先建成兵營與採集建築'), needBranch: t('尚未選擇分支'),
};
/** What the player reads when a command is refused. */
const explain = (code: Notice, faction: FactionId, full: 'war' | 'peace' | null = null): string => code === 'noBandwidth' && full ? (full === 'war' ? t('研究頻寬已達上限，先讓部隊出動') : t('研究頻寬已達上限；停火期間可加蓋建築或升階')) : fill(NOTICE_TEXT[code], code === 'noBandwidth' ? buildingFor(faction, 'supply').name : FIELD_NAME[faction]);
const HINT: Record<string, string> = {
  move: t('移動：左鍵指定目的地'), amove: t('攻擊移動：左鍵指定目的地或敵人'), patrol: t('巡邏：左鍵指定折返點'),
  gather: t('採集：左鍵指定資源'), repair: t('修復：左鍵指定機械單位或建築'), rally: t('集結點：左鍵指定位置'),
  cast: t('邊界力場牆：左鍵指定位置'), skill: t('技能：左鍵指定位置，右鍵或 Esc 取消'), ultimate: t('王牌：左鍵在戰場或小地圖指定落點，右鍵或 Esc 取消'), power: t('階段王牌：左鍵在戰場或小地圖指定落點，右鍵或 Esc 取消'), call: t('呼叫友軍：左鍵在戰場或小地圖指定地點，右鍵或 Esc 取消'), build: t('建造：左鍵放置，右鍵或 Esc 取消'),
};
/** The same for a finger. Whatever waits for a yes has buttons of its own. */
const HINT_FINGER: Record<string, string> = {
  move: t('移動：點選目的地'), amove: t('攻擊移動：點選目的地或敵人'), patrol: t('巡邏：點選折返點'),
  gather: t('採集：點選資源'), repair: t('修復：點選機械單位或建築'), rally: t('集結點：點選位置'), call: t('呼叫友軍：點選地點'),
};

export class Game {
  sim: Sim;
  readonly audio = new GameAudio();
  fx = new Effects();
  /** Answers to the hand, on a clock of their own. */
  readonly feel = new Feel();
  phase: Phase = 'menu';
  page: Page = 'title';
  /** The opening film is on, and has the sound to itself. */
  screening = false;
  paused = false;
  mode: CursorMode = { m: 'none' };
  buildPage = false;
  readonly selection = new Set<number>();
  readonly camera = new Camera();
  /** W, A, S and D always scroll; the commands on A, S and D move to other keys. */
  scrollKeys = false;
  /** Set from the address, before anything starts. */
  stageMode: StageMode = 'on';

  private ai: AiPlayer | null;
  /** The other two computers in a match of four. */
  private others: AiPlayer[] = [];
  /** What the match in `sim` was made from. */
  private made = '';
  /** Place of every player in `SIDE_COLOR`. */
  private slots: readonly number[] = [0, 1];
  /** ms at which each player last launched something, for the bar of the sides. */
  private readonly casts = new Map<PlayerId, number>();
  /** When the buildings of each were last hit, and where our last call went. */
  private readonly struck = new Map<PlayerId, number>();
  private called = { x: 0, y: 0, at: -Infinity };
  /** The computer that plays the side of the user, in a match that is only watched. */
  private stand: AiPlayer | null = null;
  /** The match without fog, for the eyes and ears of whoever watches. Null: somebody plays. */
  private sight: Sim | null = null;
  speed: Speed = 1;
  /** Where there was fighting or an alarm last, for whoever watches. */
  private scene: { x: number; y: number } | null = null;
  private lesson: Lesson | null = null;
  private heldAt = 0;
  private holdIn = 0;
  private toldHollow: Sim | null = null;
  /** Open from its menu to the way back; its missions run in the same shell as a match. */
  campaign: Campaign | null = null;
  seed: number;
  /** Seed of the match that waits behind the lesson or the campaign. */
  private seedBefore = 0;
  private setup: MatchSetup;
  private setupNote = '';
  private renderer: WorldRenderer;
  /** Lit picture under the canvas: in every match, wherever the machine can draw it. */
  private stage: Stage | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private g: CanvasRenderingContext2D | null = null;
  private minimap: HTMLCanvasElement | null = null;
  private portrait: CanvasRenderingContext2D | null = null;
  private lastPortrait = 0;
  private comms: Comms;
  private readonly face = new LivePortrait(new PortraitRenderer());
  private readonly calm = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  private miniWatch: ResizeObserver | null = null;
  private miniTerrain: HTMLCanvasElement | null = null;
  private raf = 0;
  private ratio = 1;
  private last = 0;
  private acc = 0;
  private freeze = 0;
  /** While it is there the match waits, and so do the hands. A new one takes the place of the old. */
  private curtain: { smooth: number } | null = null;
  private guide: Guide | null = null;
  private guideDone = 0;
  private guideOn = guideWanted();
  /** What to do about a refusal, for a while. */
  private help: { advice: Advice; until: number } | null = null;
  /** The advice of the guide, looked up a few times a second. */
  private told: { advice: Advice | null; at: number } = { advice: null, at: -Infinity };
  private overIn = -1;
  private frame = 0;
  private readonly keys = new Set<string>();
  private readonly groups: number[][] = Array.from({ length: 9 }, () => []);
  private lastGroup = { n: -1, at: 0 };
  private mouse = { x: 0, y: 0, clientX: -1, clientY: -1, over: false, inside: false, zone: EDGE, left: -Infinity };
  /** Selection box: from this place in the world to the pointer. `sx`, `sy` is where it began on the screen. */
  private drag: { x: number; y: number; sx: number; sy: number } | null = null;
  /** The middle button holds the ground: where the pointer was last. */
  private grab: { x: number; y: number } | null = null;
  /** Fingers and buttons that hold the ground of a match that is watched. */
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private byFinger = false;
  private lastClick = { at: 0, x: 0, y: 0 };
  private hover = 0;
  private resourceId = 0;
  private notice = { text: '', until: 0 };
  private alert = { text: '', until: 0, x: 0, y: 0, last: -Infinity };
  private cast: { text: string; faction: FactionId; until: number } = { text: '', faction: 'analyticals', until: 0 };
  private readonly listeners = new Set<() => void>();
  private hydro = new Hydro();
  private log: HydroLog | null = null;
  private headLines = true;
  private gaveUp = false;
  /** What somebody says who has just been chosen in the menu. */
  private hello: Spoken | null = null;
  private snap: HudState;
  private lastPublish = 0;
  layout: Layout = 'desk';
  light = false;
  /** The user plays with the fingers. */
  private byTouch = fingers();
  private tempo: Tempo = 1;
  private lasso: Lasso = 'off';
  /** Place in the world of whatever waits for a yes, and of the finger that aims. */
  private at: { x: number; y: number } | null = null;
  /** The buttons that stand beside it; moved with every picture. */
  private siteButtons: HTMLElement | null = null;
  private siteAbove = false;
  private siteOff = false;
  private miss = { x: 0, y: 0, at: -1e9 };
  /** The enemy that an armed skill keeps to, until the player moves the marker. */
  private follow = 0;
  /** The marker has come where it is with an enemy, not by the player's hand. */
  private led = false;
  /** What was chosen and armed when the finger came down: a tap that ends in another state was meant for the old one. */
  private meantFor: { mode: CursorMode; turn: number } | null = null;
  private turn = 0;
  /** Where the two buttons were a moment ago. */
  private shut = { r: new DOMRect(), until: 0 };
  private asked = { id: 0, at: -Infinity };
  private clear: HTMLElement | null = null;
  private carrying = false;
  /** Orders of the tactical pause, and where they lead. */
  /** What the tactical pause holds back. A later order takes its units out of an earlier one, as it will when time goes on. */
  private waiting: { units: Set<number> | null; mark: Mark | null }[] = [];
  private leads: Mark | null = null;
  private strain = { n: 0, ms: 0, spared: 0, slow: 0, even: 0, last: 0, before: 0, settled: false };
  private revision = 0;

  constructor(seed = 0, setup: MatchSetup = DEFAULT_SETUP) {
    // Nine digits at most, so that a seed from a report fits into the address.
    this.seed = seed || Date.now() % 1e9 || 1;
    this.setup = setup;
    this.sim = this.newMatch();
    this.ai = this.newAi();
    this.comms = new Comms(setup.faction, ME, this.audio.voiceBook(setup.faction));
    this.log = HydroLog.of(this.sim);
    this.renderer = new WorldRenderer(this.sim);
    this.slots = slotsOf(this.sim, ME);
    this.camera.map(this.sim.layout.w * TILE, this.sim.layout.h * TILE);
    this.centerOnBase();
    this.snap = this.capture();
  }

  // ---- lifecycle ---------------------------------------------------------------------------

  private newMatch(): Sim {
    const { setup } = this, rules = rulesOf(setup);
    this.made = this.recipe;
    return new Sim({ seed: this.seed, factions: lineup(setup), map: setup.map, physics: setup.physics, tauQ: this.lag, branches: setup.branches, ...(rules && { rules }) });
  }
  private get recipe(): string { return JSON.stringify([lineup(this.setup), rulesOf(this.setup) ?? null]); }

  /** Relaxation time of the flux that was asked for, d. */
  private get lag(): number { return (this.setup.lag ?? 0) / 24; }

  /** The computer across the field. Two more come along in a match of four, each with a seed of its own. */
  private newAi(): AiPlayer {
    const style = STYLES[this.setup.difficulty];
    this.others = this.sim.players.slice(2).map(({ id, faction }) => createAi(faction, id, this.seed + 1000 * id, style));
    return createAi(this.setup.opponent, 1, this.seed, style);
  }

  /** The match as it may be seen: the player's own view, or all of it. Everything that shows or sounds asks here, the rules never do. */
  private get seen(): Sim { return this.sight ?? this.sim; }

  /** How many seconds of the match go by in one of the user's. */
  private get pace(): number { return this.sight ? this.speed : this.tempo; }
  /** A phone held upright shows how to turn it, and the match waits for that. */
  private get turned(): boolean { return this.layout === 'upright' && !this.sight; }
  private get touch(): boolean { return this.layout !== 'desk' && !this.sight; }

  /** Every order of the user passes here. Whoever only watches gives none. */
  private issue(cmd: Command): void {
    if (this.sight) return;
    this.sim.issue(cmd);
    if (this.tempo !== 0) return;
    const units = 'units' in cmd && cmd.c !== 'toggleMode' && cmd.c !== 'holdFire' && !('queued' in cmd && cmd.queued) ? cmd.units : null;
    if (units) {
      for (const w of this.waiting) for (const id of units) w.units?.delete(id);
      this.waiting = this.waiting.filter((w) => w.units?.size !== 0);
    }
    this.waiting.push({ units: units && new Set(units), mark: this.leads });
    this.leads = null;
  }

  /** Starts the match that was set up in the menu. */
  start(): void {
    this.audio.unlock();
    this.audio.click();
    this.audio.opening();
    this.begin();
  }

  private begin(): void {
    const { players, tick, physics } = this.sim;
    if (tick > 0 || this.made !== this.recipe || !!this.sim.traits !== !!this.setup.branches || physics.mode !== (this.setup.physics ?? 'legacy') || (physics.field?.solver.tauQ ?? 0) !== this.lag || players[0].faction !== this.setup.faction || this.sim.layout.id !== this.setup.map || players[1].faction !== this.setup.opponent) {
      this.reset(this.newMatch(), this.seed);
      this.centerOnBase();
    }
    if (this.setup.spectate) {
      [this.stand, this.ai] = bothPlayers(this.setup, this.seed);
      this.sight = allSeeing(this.sim);
      this.camera.furthest = WATCH_FURTHEST;
      this.frameAll();
    } else {
      this.unwatch();
      this.ai = this.newAi();
    }
    this.guide = this.sight ? null : new Guide(ME);
    this.guideDone = 0;
    this.enter(!this.sight || !handheld() || this.stageMode === 'force');
  }

  /** Onto the field: the curtain falls, and rises again once the picture behind it is ready. `lit`: the lit picture is wanted. */
  private enter(lit = true): void {
    this.phase = 'playing';
    const curtain = this.curtain = { smooth: 0 }, began = performance.now(), wait = (ms: number): Promise<void> => new Promise((done) => { setTimeout(done, ms); });
    this.publish();
    void (async () => {
      await Promise.race([this.prepare(curtain, lit), wait(CURTAIN.longest)]);
      if (this.stage) await wait(CURTAIN.shortest - (performance.now() - began));
      if (this.curtain !== curtain) return;
      this.curtain = null;
      this.renderer.rehearse = 0;
      if (this.crowded && !this.sight) this.news(eliminationRule(this.setup), 9000);
      this.acc = 0;
      this.last = performance.now();
      this.publish();
    })();
  }

  /** The lit picture, the faces of our own side, and a few pictures that come in time. */
  private async prepare(curtain: { smooth: number }, lit: boolean): Promise<void> {
    const picture = (): Promise<void> => new Promise((done) => { requestAnimationFrame(() => setTimeout(done)); });
    // The curtain has to be on the screen before anything takes the page's time.
    await picture(); await picture();
    if (this.curtain !== curtain) return;
    this.renderer.rehearse = 3;
    if (lit) await this.openStage();
    curtain.smooth = 0;
    // Where the ground is drawn by the processor, waiting would not make it any smoother.
    while (this.curtain === curtain && curtain.smooth < (this.stage ? CURTAIN.smooth : 2)) await picture();
  }

  private unwatch(): void {
    this.stand = this.sight = this.scene = null;
    this.camera.furthest = FURTHEST;
  }

  /** As much as fits at once. Where that does not take in both bases, the picture starts at that of the first side. */
  private frameAll(): void {
    this.camera.overview();
    const [a, b] = this.sim.layout.starts, { w, h } = this.camera;
    if (w >= (b.tx - a.tx + 4) * TILE && h >= (b.ty - a.ty + 8) * TILE) this.centerOn(this.worldW / 2, this.worldH / 2); else this.centerOnBase();
  }

  private get worldW(): number { return this.sim.layout.w * TILE; }
  private get worldH(): number { return this.sim.layout.h * TILE; }

  setSpeed(speed: Speed): void { if (!this.sight) return; this.speed = speed; this.audio.click(); this.publish(); }
  /** To the last fight or alarm of either side. */
  toScene(): void { if (this.sight && this.scene) this.centerOn(this.scene.x, this.scene.y); }

  /** Straight into a match from the address bar. The browser allows sound only after the first click or key. */
  startDirect(notes: readonly string[]): void {
    this.begin();
    if (notes.length > 0) { this.notice = { text: notes.join(NEXT), until: performance.now() + 6000 }; this.publish(); }
  }

  /** A new match with the same factions from a clean state: nothing of the old one survives except the mute setting. */
  restart(): void {
    if (this.lesson) { this.audio.click(); this.startLesson(this.lesson.chapter); return; }
    const mission = this.campaign?.director;
    if (mission) { this.openMission(mission.mission.id, mission.fromTurn); this.launchMission(); return; }
    this.seed++;
    this.start();
  }

  setSetup(setup: MatchSetup): void { this.setup = setup; this.setupNote = ''; this.publish(); }
  /** What the address asked for and could not have is told where it can be chosen. */
  noteInMenu(notes: readonly string[]): void { this.setupNote = notes.join(NEXT); if (notes.length > 0 || this.setup.spectate) this.page = 'versus'; this.publish(); }

  private turnTo(page: Page): void { this.audio.unlock(); this.audio.click(); this.page = page; this.hello = null; this.publish(); }
  openTitle(): void { this.turnTo('title'); }
  openVersus(): void { this.turnTo('versus'); }

  /** A side is chosen on the stage, and answers. */
  pickFaction(faction: FactionId): void {
    this.audio.unlock();
    this.audio.click();
    this.setSetup(choose(this.setup, { faction }));
    const line = this.hello = { id: answer(faction).id };
    void this.audio.fetchLine(faction, line.id).then((ok) => { if (this.hello === line) this.hello = ok ? { ...line } : null; });
  }

  /** Back to the menu, with the last choice still selected. */
  changeSetup(): void {
    this.audio.click();
    this.seed++;
    this.phase = 'menu';
    this.page = 'versus';
    // The battle is over: the card gets room for the stage.
    this.closeStage();
    shelf.rest();
    this.publish();
  }

  loadScenario(id: ScenarioId, faction: FactionId): void {
    const sim = SCENARIOS[id](faction);
    this.reset(sim, 1);
    this.ai = null;
    this.centerOn((id === 'stage2-slice' ? 18 : 21) * TILE, (id === 'agents' ? 29.3 : id === 'stage2-slice' ? 25 : 26) * TILE);
    this.enter();
  }

  /** Puts the lit picture under the canvas. Without WebGL2, or without its files, everything stays as it was. */
  private async openStage(): Promise<void> {
    // The four of our own side are fetched right away; whoever else is looked at comes when it is looked at.
    const faces = this.sight ? [] : SQUAD[this.sim.players[ME].faction].map((id) => shelf.want(id));
    await this.openLight();
    await Promise.all(faces);
  }
  /** For the versus screen, once per side. */
  fetchAhead(factions: readonly FactionId[]): void {
    if (import.meta.env.MODE === 'beta' || this.stageMode === 'off') return;
    const fresh = factions.filter((f) => !this.ahead.has(f));
    for (const f of fresh) this.ahead.add(f);
    if (fresh.length > 0) void import('../render/stage2/stage').then(({ Stage }) => Stage.fetchAhead(fresh, this.stageMode === 'force', !!this.setup.branches)).catch(() => undefined);
  }
  private readonly ahead = new Set<FactionId>();

  private async openLight(): Promise<void> {
    if (import.meta.env.MODE === 'beta' || this.stageMode === 'off' || this.stage || (this.stageMode !== 'force' && !bearsLight())) return;
    marksLight(true);
    const { sim } = this, stage = await import('../render/stage2/stage').then(({ Stage }) => Stage.open(sim, () => this.calm?.matches ?? false, this.stageMode === 'force', () => !!this.curtain)).catch(() => null);
    if (!stage) { marksLight(false); return; }
    if (this.sim !== sim || this.stage || !this.canvas) { stage.close(); return; }
    this.canvas.before(stage.canvas);
    this.stage = this.renderer.stage = stage;
    this.miniTerrain = null;
  }

  /** The guide on or off, from its own button or from the pause menu; the choice is kept. */
  setGuide(on: boolean): void {
    this.audio.click();
    this.guideOn = on;
    keepGuide(on);
    this.publish();
  }

  private closeStage(): void {
    const { stage } = this;
    this.stage = this.renderer.stage = null;
    this.miniTerrain = null;
    stage?.close();
    if (stage) marksLight(false);
  }

  /** Opens a chapter of the lesson, or the same one again from its beginning. */
  startLesson(chapter = 0): void {
    if (!this.lesson) this.seedBefore = this.seed;
    this.lesson = new Lesson(chapter);
    this.reset(this.lesson.sim, 1);
    this.ai = null;
    this.centerOn(this.lesson.focus.x, this.lesson.focus.y);
    this.enter();
  }

  /** The same from a click, which is also what allows sound. */
  openLesson(chapter: number): void { this.audio.unlock(); this.audio.click(); this.startLesson(chapter); }

  /** Back to the menu, as if the lesson had never been opened. */
  leaveLesson(): void {
    this.audio.click();
    this.lesson = null;
    this.seed = this.seedBefore;
    this.reset(this.newMatch(), this.seed);
    this.ai = this.newAi();
    this.centerOnBase();
    this.phase = 'menu';
    this.page = 'title';
    this.publish();
  }

  // ---- campaign ----------------------------------------------------------------------------

  /** Its menu, from the main menu or out of a mission. */
  openCampaign(): void {
    if (!this.campaign) { this.seedBefore = this.seed; this.campaign = new Campaign(); }
    this.audio.unlock();
    this.audio.click();
    this.campaign.toMenu();
    this.phase = 'menu';
    this.paused = false;
    this.publish();
  }

  /** The second campaign, which is only loaded when somebody wants it; with a name, one of its chapters at once. */
  async openArc(id?: string): Promise<void> {
    const { arc } = await import('../campaign/bureaucracy');
    if (!this.campaign) this.seedBefore = this.seed;
    this.campaign = arc();
    if (id) this.openMission(id); else this.openCampaign();
  }

  /** Sets a mission up. It begins with its briefing, or at once where it turned the last time. */
  openMission(id: string, fromTurn = false): void {
    if (!this.campaign) this.openCampaign(); else this.audio.click();
    const d = this.campaign!.prepare(id, fromTurn);
    if (!d) return;
    this.reset(d.sim, 1);
    this.ai = null;
    this.centerOn(d.play.view.x, d.play.view.y);
    this.phase = 'menu';
    if (fromTurn) this.launchMission(); else this.publish();
  }

  launchMission(): void {
    if (!this.campaign?.director) return;
    this.audio.click();
    this.campaign.screen = 'field';
    this.enter();
  }

  leaveCampaign(): void {
    this.audio.click();
    this.campaign = null;
    this.seed = this.seedBefore;
    this.reset(this.newMatch(), this.seed);
    this.ai = this.newAi();
    this.centerOnBase();
    this.phase = 'menu';
    this.page = 'title';
    this.publish();
  }

  /** The campaign has changed something by itself. */
  refresh(): void { this.publish(); }
  setCampaignLevel(level: MatchSetup['difficulty']): void { this.campaign?.setLevel(level); this.publish(); }
  answerSpeaker(id: string): void { this.audio.click(); this.campaign?.choose(id); this.publish(); }
  /** What only this mission lets one do; without a name the first one. */
  pullLever(id?: string): void { if (this.phase === 'playing' && !this.paused && this.campaign?.pull(id)) { this.audio.click(); this.publish(); } }
  /** A line of the radio room begins, or it falls silent. */
  broadcast(line: Line | null): void { this.campaign?.voice(line, this.audio); }
  /** The ground of the match that is set up, without anything on it. */
  paintTerrain(c: HTMLCanvasElement): void { c.getContext('2d')!.drawImage(this.renderer.terrain, 0, 0, c.width, c.height); }

  /** The battle stands still: the story shows a place, or has come to its end. */
  private get held(): boolean { const d = this.campaign?.director; return !!this.curtain || (!!d && (!!d.shot || d.outcome !== 'running')); }

  /** Time of the story, every picture of a mission. */
  private tell(dt: number): void {
    const { campaign } = this, d = campaign?.director;
    if (!campaign || !d) return;
    d.update(dt);
    campaign.listen(this.audio);
    const { shot } = d;
    if (shot) {
      this.camera.glideTo(shot.x, shot.y, this.calm?.matches ? 1 : 1 - Math.exp(-dt / PAN_EASE));
    } else if (d.outcome !== 'running' && this.overIn < 0 && !d.radio.busy) this.overIn = 0.8;
  }

  private reset(sim: Sim, seed: number): void {
    this.closeStage();
    this.unwatch();
    this.fresh(this.strain.spared);
    this.curtain = this.guide = this.help = null;
    this.told = { advice: null, at: -Infinity };
    this.speed = this.tempo = 1;
    this.lasso = 'off';
    this.at = null;
    this.waiting = []; this.leads = null;
    this.seed = seed;
    this.sim = sim;
    this.hydro = new Hydro();
    this.log = HydroLog.of(sim);
    this.gaveUp = false;
    this.comms = new Comms(sim.players[ME].faction, ME, this.audio.voiceBook(sim.players[ME].faction));
    this.renderer = new WorldRenderer(sim);
    this.slots = slotsOf(sim, ME);
    this.camera.map(sim.layout.w * TILE, sim.layout.h * TILE);
    this.others = [];
    this.casts.clear(); this.struck.clear(); this.called.at = -Infinity;
    this.renderer.showHeads = this.headLines;
    this.miniTerrain = null;
    this.fx = new Effects();
    this.feel.clear();
    this.selection.clear();
    this.resourceId = 0;
    this.groups.forEach((g) => { g.length = 0; });
    this.mode = { m: 'none' };
    this.buildPage = false;
    this.paused = false;
    this.acc = this.freeze = 0;
    this.overIn = -1;
    this.drag = null;
    this.notice.until = this.alert.until = this.cast.until = 0;
    this.picking = false;
    this.alert.last = -Infinity;
  }

  report(): string { return matchReport(this.sim, this.seed, this.ai === null, this.setup.difficulty, !!this.sight); }

  toggleHeadLines(): void { this.headLines = this.renderer.showHeads = !this.headLines; this.audio.click(); this.publish(); }

  /** The record of the solver as a file: the series alone, or with everything that belongs to it. */
  exportWater(as: 'csv' | 'json'): void {
    const { log, sim, setup } = this;
    if (!log) return;
    this.audio.click();
    const name = `aquifer-wars-pde2d-${sim.layout.id}-${this.seed}`;
    if (as === 'csv') saveText(`${name}.csv`, 'text/csv', log.csv());
    else saveText(`${name}.json`, 'application/json', log.json({ map: sim.layout.id, seed: this.seed, factions: sim.players.map((p) => p.faction), difficulty: setup.difficulty, spectate: !!this.sight, seconds: sim.tick / TICK_RATE, winner: sim.winner }));
  }

  resign(): void {
    if (this.sight) return;
    this.paused = false;
    this.setTempo(1);
    if (this.crowded) this.gaveUp = true;
    this.issue({ c: 'resign', player: ME });
  }

  get camX(): number { return this.camera.left; }
  get camY(): number { return this.camera.top; }

  /** The canvas has the pixels of the display, so the picture stays sharp whatever the zoom of the browser. */
  private sizeField(): boolean {
    const c = this.canvas;
    if (!c) return false;
    this.ratio = devicePixelRatio;
    const most = densest(this.light, this.layout), dense = Math.min(this.light ? Math.max(1, most - this.strain.spared) : most, this.ratio);
    const w = Math.max(1, Math.round(c.clientWidth * dense)), h = Math.max(1, Math.round(c.clientHeight * dense)), other = c.width !== w || c.height !== h;
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    this.camera.resize(c.clientWidth, c.clientHeight, this.ratio);
    this.uncover();
    // The bars of a watched match take their places only after it has begun.
    if (this.sight && this.sim.tick < TICK_RATE) this.frameAll();
    return other;
  }
  /** Another size empties the canvas, and the next picture would come one frame too late: the same moment is drawn again at once. */
  private readonly fit = (): void => { if (this.sizeField() && this.raf && this.g && !this.covered && !this.stage?.lost) this.paint(this.g, this.last, 0); };
  private readonly fitMinimap = (): void => { if (this.sizeMinimap() && this.raf && !this.covered) this.drawMinimap(this.last); };

  /** Behind the cover and the choice of sides nobody sees the ground. */
  private get covered(): boolean { return this.phase === 'menu' && !this.campaign; }

  /** The window has another size, or another kind of hand is at work. */
  private readonly measure = (): void => {
    const { innerWidth: w, innerHeight: h } = window, layout = layoutFor(this.byTouch, w, h), light = lightWanted(this.byTouch, w, h);
    hand.finger = this.byTouch;
    if (layout === this.layout && light === this.light) return;
    const { turned } = this;
    this.layout = layout;
    this.light = quality.light = light;
    this.camera.inHand = this.byTouch;
    if (layout === 'desk') { this.setTempo(1); this.lasso = 'off'; this.at = null; }
    // Whoever has turned the phone back in the middle of a match looks around first.
    if (turned && !this.turned && this.phase === 'playing' && !this.paused && !this.held && this.sim.tick > TICK_RATE) this.setTempo(0);
    this.fit();
    this.publish();
  };

  private useTouch(on: boolean): void { if (this.byTouch !== on) { this.byTouch = on; this.measure(); } }

  /** Every pixel and spark, or fewer of them for a device that is held in the hands; the choice is kept. */
  toggleQuality(): void {
    this.audio.click();
    keepQuality(!this.light);
    this.fresh(0);
    this.measure();
  }
  /** Worn metal, or the finish from before; the choice is kept. */
  toggleMetal(): void {
    this.audio.click();
    toggleMetal();
    this.fresh(this.strain.spared);
    this.publish();
  }

  /** A device that cannot keep up gets a coarser picture, step by step, instead of a slow match: fewer pixels first where it is held in the hands, then a simpler finish of the metal. */
  private spare(took: number): void {
    const s = this.strain;
    if (this.curtain || took > 250) return;
    s.ms += took; if (Math.abs(took - s.last) < 2.5) s.even++;
    s.last = took;
    if (++s.n < STRAIN_OVER) return;
    const mean = s.ms / s.n, held = s.even > s.n * HELD;
    s.n = s.ms = s.even = 0;
    if (mean > STRAIN && this.light && this.byTouch && s.spared < 0.5) { s.spared += 0.25; this.sizeField(); return; }
    if (!this.stage || this.paused || s.settled) return;
    s.slow = mean > PACE ? s.slow + 1 : 0;
    if (s.before > 0 && s.slow !== 1) {
      // The step down changed nothing, and the pictures come like clockwork: a display of 30 or 50 pictures, or one that saves power. It gets its finish back, for good.
      if (held && mean > s.before * 0.95) { quality.tired--; s.settled = true; this.publish(); }
      s.before = 0;
      return;
    }
    if (s.slow < PACE_TIMES || metalLevel() === 0) return;
    s.slow = 0; s.before = held ? mean : 0; quality.tired++; this.publish();
  }
  /** Measures anew, with the whole finish. */
  private fresh(spared: number): void { this.strain = { n: 0, ms: 0, spared, slow: 0, even: 0, last: 0, before: 0, settled: false }; quality.tired = 0; }

  attach(canvas: HTMLCanvasElement): () => void {
    this.canvas = canvas;
    this.g = canvas.getContext('2d')!;
    this.measure();
    this.sizeField();
    const ro = new ResizeObserver(this.fit);
    ro.observe(canvas);
    window.addEventListener('resize', this.measure);
    const off = this.bindInput(canvas);
    this.last = performance.now();
    const loop = (now: number): void => {
      this.raf = requestAnimationFrame(loop);
      this.tickFrame(now);
    };
    this.raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(this.raf); ro.disconnect(); window.removeEventListener('resize', this.measure); off(); };
  }

  attachSite(e: HTMLElement | null): void { this.siteButtons = e; this.siteAbove = false; if (e) this.placeButtons(e); }
  /** The part of the field that no button covers. While it is gone for a moment, as in a pause, the last one counts. */
  attachClear(e: HTMLElement | null): void { this.clear = e; this.uncover(); }
  private uncover(): void {
    if (!this.touch) { this.camera.cover(0, 0, 0, 0); return; }
    if (!this.clear || !this.canvas) return;
    const f = this.canvas.getBoundingClientRect(), c = this.clear.getBoundingClientRect();
    if (c.width > 0) this.camera.cover(c.left - f.left, c.top - f.top, f.right - c.right, f.bottom - c.bottom);
  }
  attachMinimap(c: HTMLCanvasElement | null): void {
    this.minimap = c;
    this.miniWatch?.disconnect();
    this.miniWatch = c && new ResizeObserver(this.fitMinimap);
    if (c) this.miniWatch!.observe(c);
  }
  attachPortrait(c: HTMLCanvasElement | null): void {
    this.portrait = c?.getContext('2d') ?? null;
    this.lastPortrait = 0;
    if (!c) shelf.rest();
  }

  private tickFrame(now: number): void {
    const took = now - this.last, dt = Math.min(0.1, took / 1000);
    this.last = now;
    if (this.curtain) this.curtain.smooth = took < CURTAIN.steady ? this.curtain.smooth + 1 : 0;
    // A move to another display changes the density, not always the size.
    if (devicePixelRatio !== this.ratio) { this.sizeField(); this.fitMinimap(); }
    const running = this.phase === 'playing' && !this.paused && !this.turned;
    if (this.phase === 'playing') this.spare(took);
    this.gestures.tick(now);
    const { covered } = this;
    if (!covered) this.hello = null;
    this.audio.ambience(running && !this.curtain);
    if ((running && !this.sight) || this.campaign) this.audio.cast(this.campaign ? 'analyticals' : this.sim.players[ME].faction);
    this.audio.music(this.screening ? null : this.phase === 'menu' ? 'theme' : this.phase === 'playing' ? this.sim.players[ME].faction : null, !this.paused);
    let fxDt = this.paused || this.turned ? 0 : dt;
    if (running) {
      if (this.holdIn > 0 && this.freeze <= 0 && (this.holdIn -= dt) <= 0) this.freeze = SKILL_HITSTOP;
      if (this.freeze > 0) {
        this.freeze -= dt;
        fxDt = 0;
      } else if (!this.held) {
        this.acc += dt * this.pace;
        const began = performance.now();
        while (this.acc >= DT && this.freeze <= 0 && !this.held) {
          this.acc -= DT;
          this.step(true);
          if (this.sight && performance.now() - began > WATCH_BUDGET) { this.acc = 0; break; }
        }
      }
      if (!this.held) this.scrollCamera(dt);
      if (!this.curtain) this.tell(dt);
      if (this.overIn > 0) {
        this.overIn -= dt;
        if (this.overIn <= 0) this.finish();
      }
    }
    // Who has stopped a match to talk about it still looks around.
    else if (this.sight && this.phase === 'playing') this.scrollCamera(dt);
    // The pictures keep pace with the match, or at four times the speed the sky would be full of old shots.
    fxDt *= this.pace;
    this.fx.update(fxDt);
    this.feel.calm = this.calm?.matches ?? false;
    this.feel.update(dt);
    if (this.stage?.lost) this.closeStage();
    this.stage?.update(fxDt);
    // Whoever asks for less motion gets a camera that stands still.
    if (this.calm?.matches) this.fx.shake = 0;
    this.comms.update(fxDt);
    this.audio.speak(covered ? this.hello : this.sight ? null : this.campaign?.spoken ?? this.comms.spoken, covered ? this.setup.faction : this.sim.players[ME].faction);
    this.audio.listenerX = this.camX + this.camera.w / 2;
    this.audio.listenerY = this.camY + this.camera.h / 2;
    if (now - this.lastPublish > 90) this.publish();
    if (covered) return;
    this.keepAim();
    if (this.g && this.canvas) {
      this.updateHover();
      this.paint(this.g, now, fxDt);
      if (this.siteButtons) this.placeButtons(this.siteButtons);
    }
    if (this.frame++ % 3 === 0) this.drawMinimap(now);
    if (this.portrait && now - this.lastPortrait >= PORTRAIT_MS) { this.lastPortrait = now; this.face.draw(this.portrait, this.comms.view(), this.campaign?.spoken ? null : this.audio.hear(), this.calm?.matches ?? false); }
  }

  /** The field as it is at this moment. It only reads the match; `dt` is for the smoke and the sparks, and with 0 nothing moves on. */
  private paint(g: CanvasRenderingContext2D, now: number, dt: number): void {
    this.renderer.render(g, this.seen, this.view(), this.fx, this.phase === 'playing' ? Math.min(1, this.acc / DT) : 1, dt);
    if (!this.curtain) this.drawMark(g, now);
    if (this.waiting.length > 0) this.drawWaiting(g);
    if (this.touch) this.drawMissed(g, now);
    if (this.phase === 'playing' && this.campaign?.director) drawMarks(g, this.campaign.director, this.view(), now, this.calm?.matches ?? false);
  }

  /** No building gives more bandwidth: in a fight, or behind the barrier of a ceasefire. */
  private get full(): 'war' | 'peace' | null { const { sim } = this; return sim.bandwidthCap(ME) < sim.maxBandwidth ? null : sim.truce ? 'peace' : 'war'; }
  /** More than two players. */
  private get crowded(): boolean { return this.sim.players.length > 2; }
  /** How it has ended for the user, or null while it goes on. Whoever is out and has no ally left, or has given up, need not wait for the others. */
  private get result(): HudState['winner'] {
    const { winner, players } = this.sim;
    if (!this.crowded) return winner as HudState['winner'];
    if (typeof winner === 'number') return this.sim.foes(winner, ME) ? 1 : 0;
    if (winner === 'draw') return 'draw';
    return players[ME].out !== undefined && (this.gaveUp || players.every((p) => this.sim.foes(p.id, ME) || p.out !== undefined)) ? 1 : null;
  }
  /** What the user calls somebody among four. */
  private who(p: PlayerId): string { const name = FACTION_NAME[this.sim.players[p].faction]; return p === ME ? t('我方') : this.sim.foes(p, ME) ? t('{0}（敵方）', name) : t('{0}（友軍）', name); }

  /** The last seconds of a ceasefire are counted aloud, and its end is told. */
  private watchTruce(before: number | null, present: boolean): void {
    const left = this.truceLeft;
    if (before === null || before === left) return;
    if (left === null) { this.notice = { text: '', until: 0 }; this.cast = { text: t('停火協議解除，全面開戰'), faction: this.sim.players[ME].faction, until: performance.now() + 4200 }; this.publish(); }
    else if (present && left > 0 && left <= LATE) this.audio.countdown(left);
  }
  private get truceLeft(): number | null { const { truce, tick } = this.sim; return truce ? Math.max(0, Math.ceil((truce.until - tick) * DT)) : null; }

  /** Somebody among four has lost the last hall. */
  private fallen(p: PlayerId): void {
    const alone = p === ME && this.result === null;
    this.cast = { text: alone ? t('我方主堡全失，由友軍接續作戰') : t('{0}主堡全失，退出戰局', this.who(p)), faction: this.sim.players[p].faction, until: performance.now() + (alone ? 7000 : 4200) };
    this.publish();
  }
  /** The last hall is gone, or a new one stands in time. The clock of it runs in the bar of the sides. */
  private homeless(p: PlayerId, until: number | null): void {
    if (p !== ME) { this.publish(); return; }
    this.cast = { text: until === null ? t('新主堡完工，我方繼續作戰') : t('主堡全失：{0} 秒內未完成新主堡即遭淘汰', Math.ceil((until - this.sim.tick) * DT)), faction: this.sim.players[p].faction, until: performance.now() + 7000 };
    this.publish();
  }

  /** One simulation tick plus everything that listens to it. */
  private step(present: boolean): void {
    this.stand?.update(this.sim);
    this.ai?.update(this.sim);
    for (const ai of this.others) ai.update(this.sim);
    const razed = selfRazed(this.sim), truce = this.truceLeft;
    this.sim.step();
    this.watchTruce(truce, present);
    if (!this.crowded && typeof this.sim.winner === 'number') { const loser = this.sim.winner === 0 ? 1 : 0; this.gaveUp ||= selfRazed(this.sim)[loser] > razed[loser]; }
    this.hydro.observe(this.sim);
    this.warnOfHollow();
    this.log?.observe();
    // The story goes first: what it lets happen is seen and heard like everything else of this tick.
    this.campaign?.observe();
    for (const ev of this.sim.events) {
      if (this.sight && this.watch(ev)) continue;
      if (ev.e === 'notice' && ev.owner === ME) this.refuse(ev.code);
      else if (ev.e === 'attacked' && ev.owner === ME) { this.struck.set(ME, performance.now()); this.raiseAlert(ev.x, ev.y, ev.building); }
      else if (ev.e === 'attacked' && this.crowded && !this.sight && !this.sim.foes(ev.owner, ME)) { if (ev.building) { this.struck.set(ev.owner, performance.now()); this.raiseAlert(ev.x, ev.y, true, t('友軍')); } }
      else if (ev.e === 'crack') this.warnOfCrack(ev.x, ev.y);
      else if (ev.e === 'flood' && ev.phase === 'warn') this.showNotice(t('河水快要回湧，請離開橋面與河邊'), 3600);
      else if (ev.e === 'placed' && ev.owner === ME && present) this.audio.place();
      else if (ev.e === 'death' && ev.building && BUILDINGS[ev.building].role === 'hall' && present) this.freeze = HALL_HITSTOP;
      else if (((ev.e === 'erupt' && ev.hits > 1) || (ev.e === 'chain' && ev.to.length > 1) || (ev.e === 'tide' && ev.phase === 'clash' && ev.ids.length > 2)) && present) this.hold(ev.x, ev.y);
      else if (((ev.e === 'subside' && (ev.ids?.length ?? 0) > 2) || (ev.e === 'swept' && ev.ids.length > 2)) && present) this.hold(ev.x, ev.y);
      else if (ev.e === 'stream' && ev.ids.length > 2 && ev.arms[0].tip && present) this.hold(ev.arms[0].x0, ev.arms[0].y0);
      else if (ev.e === 'ultimate') this.announce(ev.owner, ev.faction, ev.x, ev.y, present);
      else if (ev.e === 'power') this.announce(ev.owner, BRANCHES[ev.branch].faction, ev.x, ev.y, present, BRANCHES[ev.branch].power);
      else if (ev.e === 'branch') this.herald(ev.owner, ev.branch, ev.ready);
      else if (ev.e === 'fallen') this.fallen(ev.owner);
      else if (ev.e === 'homeless') this.homeless(ev.owner, ev.until);
      else if (ev.e === 'answer' && ev.owner !== ME && !this.sim.foes(ev.owner, ME)) this.news(ev.yes ? t('友軍收到，部隊出發') : this.sim.truce ? t('友軍：停火結束後才能出兵') : t('友軍：兵力不足，暫時無法支援'));
    }
    if (present) {
      this.fx.consume(this.seen, ME, !!this.sight);
      this.renderer.truce.consume(this.sim);
      this.stage?.consume(this.seen, ME);
      this.audio.consume(this.seen, this.sight ? null : ME);
    }
    // Whoever is gone leaves the panel, and so does an enemy that burrowed or walked into the fog.
    const apart = this.campaign?.director?.play.apart;
    for (const id of this.selection) { const e = this.sim.entity(id); if (!e || !this.seen.canSee(ME, e) || apart?.has(id)) this.selection.delete(id); }
    if (!this.sight) {
      this.comms.observe(this.sim, this.selected(), this.sim.events);
      this.radio(present);
    }
    if (this.guide && !this.guide.finished) { this.guide.observe(this.sim); if (this.guide.finished) this.guideDone = performance.now(); }
    this.lesson?.observe({ selection: this.selection, aiming: this.mode.m === 'ultimate' });
    if (this.result !== null && this.overIn < 0) this.overIn = present ? 1.4 : 0.01;
  }

  /** What whoever watches is told, about both sides alike. True: nothing else of the event is for them. */
  private watch(ev: SimEvent): boolean {
    if (ev.e === 'hit') { this.scene = { x: ev.x, y: ev.y }; return true; }
    if (ev.e === 'attacked') { this.scene = { x: ev.x, y: ev.y }; this.raiseAlert(ev.x, ev.y, ev.building, `${SIDE[ev.owner]} `); return true; }
    if (ev.e === 'ultimate') { if (ULTIMATES[ev.faction].radius > 0) this.scene = { x: ev.x, y: ev.y }; return false; }
    if (ev.e === 'flood') { if (ev.phase === 'warn') this.notice = { text: t('河水快要回湧'), until: performance.now() + 3600 }; return true; }
    if (ev.e === 'subside') { this.scene = { x: ev.x, y: ev.y }; this.notice = { text: t('過度抽水，地層下陷'), until: performance.now() + 2200 }; return true; }
    return ev.e === 'notice' || ev.e === 'placed';
  }

  /** The place that the lesson, the advice after a refusal or the guide talks about. */
  private get mark(): { x: number; y: number; r: number } | null {
    return this.phase !== 'playing' ? null : this.lesson ? this.lesson.mark() : this.advice?.mark ?? null;
  }

  /** What to do next: about the last refusal, or else on the way to the first soldiers. */
  private get advice(): Advice | null {
    const now = performance.now();
    if (this.help && this.help.until > now) return this.help.advice;
    if (!this.guide || !this.guideOn || this.guide.finished || this.result !== null) return null;
    if (now - this.told.at > ADVICE_EVERY) this.told = { advice: this.guide.advice(this.sim, this.attackKey), at: now };
    return this.told.advice;
  }
  private get attackKey(): string { return this.scrollKeys ? 'Q' : 'A'; }

  /** Picks the workers or the building that the advice needs, so that only the last click is left to the player. */
  followAdvice(): void {
    const { advice, sim } = this, go = advice?.go;
    if (!go || this.phase !== 'playing' || this.paused || this.held) return;
    this.audio.click();
    const { mark } = advice!;
    if ('building' in go) this.select([go.building]);
    else {
      const all = [...sim.units.values()].filter((u) => u.owner === ME && UNITS[u.type].role === 'worker' && !u.orders.some((o) => o.t === 'build' || o.t === 'construct'));
      const { x, y } = mark ?? { x: this.camX + this.camera.w / 2, y: this.camY + this.camera.h / 2 }, far = (u: Unit): number => Math.hypot(u.x - x, u.y - y);
      if (all.length === 0) return;
      this.select(all.sort((a, b) => far(a) - far(b)).slice(0, go.workers).map((u) => u.id));
      this.buildPage = go.page;
    }
    if (mark && !(mark.x > this.camX + 80 && mark.x < this.camX + this.camera.w - 80 && mark.y > this.camY + 80 && mark.y < this.camY + this.camera.h - 80)) this.centerOn(mark.x, mark.y);
    this.publish();
  }

  /** Four corners around that place. */
  /** A small cross that fades: this tap was not counted. */
  private drawMissed(g: CanvasRenderingContext2D, now: number): void {
    const left = 1 - (now - this.miss.at) / 450, r = 7;
    if (left <= 0) return;
    const p = new Path2D(), { camX, camY, scale } = this.view(), s = scale / this.camera.zoom;
    p.moveTo(-r, -r); p.lineTo(r, r); p.moveTo(r, -r); p.lineTo(-r, r);
    g.save();
    g.globalAlpha = left;
    g.setTransform(s, 0, 0, s, (this.miss.x - camX) * scale, (this.miss.y - camY) * scale);
    cased(g, p, '#E6EEF2', 2.5, 1);
    g.restore();
  }

  private drawMark(g: CanvasRenderingContext2D, now: number): void {
    const m = this.mark;
    if (!m) return;
    const r = m.r + (this.calm?.matches ? 0 : 4 * Math.sin(now / 180)), arm = r * 0.4, p = new Path2D();
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.moveTo(sx * (r - arm), sy * r); p.lineTo(sx * r, sy * r); p.lineTo(sx * r, sy * (r - arm)); }
    g.save();
    const { camX, camY, scale } = this.view();
    g.setTransform(scale, 0, 0, scale, (m.x - camX) * scale, (m.y - camY) * scale);
    cased(g, p, '#FFE27A', 3, 1);
    g.restore();
  }

  /** The picture holds its breath for a moment when a skill lands well in sight. */
  private hold(x: number, y: number): void {
    const { camX, camY, w, h } = this.view(), now = performance.now();
    if (now - this.heldAt < HITSTOP_REST || this.calm?.matches || !this.seen.fog[ME].visibleAt(x, y) || x < camX || x > camX + w || y < camY || y > camY + h) return;
    this.heldAt = now;
    this.holdIn = SKILL_LEAD;
  }

  /** Both sides hear of a launch; where it lands is told only when the spot is in sight. */
  private announce(owner: PlayerId, faction: FactionId, x: number, y: number, present: boolean, what: { name: string; radius: number } = ULTIMATES[faction]): void {
    const { name, radius } = what, global = radius === 0, seen = this.seen.fog[ME].visibleAt(x, y);
    this.casts.set(owner, performance.now());
    // Among four the bar of the sides shows it; only what somebody can see, or feels everywhere, is called out.
    if (this.crowded && owner !== ME) { if (seen || (global && this.sim.foes(owner, ME))) this.cast = { text: t('{0}施放「{1}」', this.who(owner), name), faction, until: performance.now() + 2600 }; }
    else this.cast = { text: this.sight ? t('{0} 施放「{1}」', SIDE[owner], name) : owner === ME ? t('我方施放「{0}」', name) : seen || global ? t('敵方施放「{0}」', name) : t('敵方施放「{0}」，落點不明', name), faction, until: performance.now() + 3200 };
    const { camX, camY, w, h } = this.view();
    const onScreen = x > camX && x < camX + w && y > camY && y < camY + h;
    // One that covers the whole map happens wherever its owner looks.
    if (present && (owner === ME || this.sight ? global || onScreen : seen && onScreen)) this.freeze = Math.max(this.freeze, CAST_HITSTOP);
    this.publish();
  }

  /** Both sides hear at once what the other has chosen, and what is said against it: there is time to answer. */
  private herald(owner: PlayerId, id: BranchId, ready: boolean): void {
    const { short, faction, weakness } = BRANCHES[id], mine = owner === ME && !this.sight, { seconds } = branchFor(this.sim, ME)!;
    // Three others would cover the field with news: theirs stands in the bar of the sides.
    if (this.crowded && !mine) { this.publish(); return; }
    // The card that was taken stays for as long as it lights up.
    if (mine && this.picking) { clearTimeout(this.glowing); this.glowing = window.setTimeout(() => this.closeBranches(), 260); }
    const text = this.sight ? (ready ? t('{0} 完成升階：{1}', SIDE[owner], short) : t('{0} 選定{1}', SIDE[owner], short))
      : mine ? (ready ? t('升階完成：{0}，可施放階段王牌', short) : t('我方選定{0}，{1} 秒後生效', short, seconds))
        : ready ? t('敵方完成升階：{0}', short) : t('敵方選定{0}。弱點：{1}', short, weakness);
    this.cast = { text, faction, until: performance.now() + (mine || ready ? 4200 : 6500) };
    if (!mine) this.audio.click();
    this.publish();
  }

  private picking = false;
  /** Timer that shuts the gate after the card has lit up. */
  private glowing = 0;
  /** Hotkey I or the slot: the cards while there is a choice, afterwards the aim of the power. */
  useBranch(): void {
    if (this.phase !== 'playing' || this.paused || this.held) return;
    const s = branchFor(this.sim, ME);
    if (!s) return;
    this.audio.click();
    if (s.step === 'locked' || s.step === 'open' || s.step === 'building') { this.showBranches(); return; }
    if (s.why) { this.showNotice(s.why); return; }
    this.mode = this.mode.m === 'power' ? { m: 'none' } : { m: 'power' };
    this.at = this.touch ? this.middle() : null;
    this.lasso = 'off';
    this.publish();
  }
  /** Both cards, also once the choice is long made. */
  private showBranches(): void { clearTimeout(this.glowing); this.picking = !this.picking; this.mode = { m: 'none' }; this.at = null; this.publish(); }
  closeBranches(): void { clearTimeout(this.glowing); this.picking = false; this.publish(); }
  /** The sound of the choice, on the frame of the click. */
  sealBranch(): void { this.audio.seal(); }
  chooseBranch(id: BranchId): void {
    const why = refusal(this.sim, ME, id);
    if (why === 'noCompute') { this.refuse(why, BRANCHES[id].compute); return; }
    if (why) { this.showNotice(NOTICE_TEXT[why]); return; }
    this.issue({ c: 'branch', player: ME, branch: id });
  }

  private finish(): void {
    this.phase = 'over';
    this.picking = false;
    this.setTempo(1);
    this.lasso = 'off';
    this.mode = { m: 'none' };
    this.campaign?.close();
    this.audio.result(this.campaign ? this.campaign.director?.outcome === 'won' : this.sight ? this.sim.winner !== 'draw' : this.result === 0);
    this.publish();
  }

  /** Test hook: run the match ahead without drawing. Same code path as normal play. */
  fastForward(ticks: number): void {
    const d = this.campaign?.director;
    for (let i = 0; i < ticks && this.result === null && (d?.outcome ?? 'running') === 'running'; i++) {
      this.step(false);
      d?.skipShots();
      d?.update(DT);
    }
    this.acc = 0;
    this.publish();
  }

  /** Plays what the comms have asked for since the last time, in the frame of the click. */
  private radio(audible = true): void {
    const { faction } = this.comms.view(), { spoken } = this.comms;
    for (const cue of this.comms.cues.splice(0)) if (audible) this.audio.comms(cue, faction, spoken !== null);
    if (audible) this.audio.speak(this.campaign?.spoken ?? spoken, this.sim.players[ME].faction);
  }

  // ---- HUD store ---------------------------------------------------------------------------

  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => this.listeners.delete(fn); };
  getSnapshot = (): HudState => this.snap;

  private publish(): void {
    this.lastPublish = performance.now();
    this.snap = this.capture();
    for (const fn of this.listeners) fn();
  }

  private wellFacts(r: Resource): NonNullable<NonNullable<HudState['resource']>['well']> {
    const head = this.seen.knownHead(ME, r), full = r.rich ? ECONOMY.richCarry : ECONOMY.carry;
    return { head, full, load: Math.round(full * yieldAt(head)), river: r.recharge > AQUIFER.recharge, clay: r.clay, computed: this.log !== null };
  }

  private sideView(p: PlayerId): SideView {
    const { sim } = this, { faction, data, compute } = sim.players[p];
    let units = 0, workers = 0;
    for (const u of sim.units.values()) if (u.owner === p) { units++; if (UNITS[u.type].role === 'worker') workers++; }
    return { faction, data, compute, units, workers, ace: aceFor(sim, p), branch: branchFor(sim, p) };
  }

  /** The user first, then an ally, then the others. */
  private crowd(now: number): CrowdSide[] {
    const { sim, slots } = this, rank = (s: CrowdSide): number => (s.side === 'me' ? 0 : s.side === 'ally' ? 1 : 2);
    return sim.players.map(({ id, faction, out, rebuild }): CrowdSide => {
      const stage = sim.traits?.stages[id];
      return {
        id, faction, slot: slots[id], side: id === ME ? 'me' : slots[id] === ALLY ? 'ally' : 'foe', branch: stage?.branch ? { short: BRANCHES[stage.branch].short, ready: stage.ready } : null,
        casting: now - (this.casts.get(id) ?? -Infinity) < 1600, struck: now - (this.struck.get(id) ?? -Infinity) < 3000, rebuild: out === undefined && rebuild !== undefined && rebuild > 0 ? Math.max(0, Math.ceil((rebuild - sim.tick) * DT)) : null, out: out === undefined ? null : Math.floor(out * DT),
      };
    }).sort((a, b) => rank(a) - rank(b));
  }

  private capture(): HudState {
    const { sim } = this;
    const now = performance.now();
    const p = sim.players[ME];
    const selected = this.selected(), advice = this.phase === 'playing' ? this.advice : null, helping = !!this.help && this.help.until > now;
    const r = this.resourceId ? sim.resources.get(this.resourceId) : undefined;
    return {
      crowd: this.crowded ? this.crowd(now) : null, truce: this.phase === 'playing' ? this.truceLeft : null, calling: this.mode.m === 'call', outlived: this.crowded && p.out !== undefined && this.result === null,
      page: this.page, phase: this.phase, paused: this.paused, muted: this.audio.muted, voice: this.audio.voiceOn, music: this.audio.musicOn, scrollKeys: this.scrollKeys,
      data: p.data, compute: p.compute, used: sim.bandwidthUsed(ME), cap: sim.bandwidthCap(ME),
      seconds: Math.floor(sim.tick * DT), idle: this.idleWorkers().length,
      loading: !!this.curtain,
      guide: this.guide && this.guideOn && this.phase === 'playing' && (!this.guide.finished || now - this.guideDone < GUIDE_DONE) ? this.guide.view(sim, this.attackKey) : null, guideOn: this.guideOn,
      glow: this.lesson?.glow ?? advice?.glow ?? [],
      noticeGo: helping && advice?.go && this.notice.until > now ? ('building' in advice.go ? t('選取建築') : t('選取工兵')) : '',
      selected,
      resource: r ? { name: r.res === 'compute' ? t('超算節點') : r.rich ? t('高出水量觀測井群') : t('觀測井群'), amount: r.amount, max: r.max, well: r.res === 'data' ? this.wellFacts(r) : null } : null,
      card: this.phase === 'playing' && !this.sight ? this.commands() : new Array<null>(9).fill(null),
      ace: aceFor(sim, ME), hasAce: !this.campaign?.director?.mission.without.some((t) => t in BUILDINGS && BUILDINGS[t as BuildingType].role === 'ultimate'), aiming: this.mode.m === 'ultimate',
      branch: branchFor(sim, ME), picking: this.picking, powering: this.mode.m === 'power',
      cast: this.cast.until > now ? { text: this.cast.text, faction: this.cast.faction } : null,
      hint: this.mode.m === 'none' ? '' : this.touch ? HINT_FINGER[this.mode.m] ?? '' : HINT[this.mode.m],
      notice: this.notice.until > now ? this.notice.text : '',
      alert: this.alert.until > now ? this.alert.text : '',
      comms: this.comms.view(),
      groups: this.groups.map((g) => g.filter((id) => sim.entity(id)).length),
      factions: sim.players.map((s) => s.faction), map: sim.layout.id,
      setup: this.setup, setupNote: this.setupNote,
      lesson: this.lesson?.view() ?? null, campaign: this.campaign?.view() ?? null,
      watch: this.sight && this.phase !== 'menu' ? { speed: this.speed, sides: [this.sideView(0), this.sideView(1)], scene: !!this.scene } : null,
      winner: this.result, gaveUp: this.gaveUp, stats: sim.players.map((s) => ({ ...s.stats })), hydro: this.hydro.view,
      water: this.log?.view ?? null, headLines: this.headLines,
      layout: this.layout, tempo: this.tempo, lasso: this.lasso, site: this.siteView(), waiting: this.waiting.length, army: this.army().length, light: this.light, metal: this.stage ? worn() : null,
      revision: ++this.revision,
    };
  }

  /** Tells the player only when own workers pump in that field. */
  /** Told once a match: the clay at the own gate has lost its water. */
  private warnOfHollow(): void {
    if (this.sight || this.lesson || this.toldHollow === this.sim || this.sim.tick % TICK_RATE !== 0 || !this.sim.restless) return;
    if (!this.sim.gates.some((g) => g.base === ME && hollow(g))) return;
    this.toldHollow = this.sim;
    this.showNotice(t('抽水過多，基地門口的黏土變空：部隊擠在上面，地面會崩落'), 5200);
  }

  /** Whoever has somebody on the cracks is told to leave them, unless the ground is out of sight. */
  private warnOfCrack(x: number, y: number): void {
    if (!this.sim.fog[ME].visibleAt(x, y)) return;
    for (const u of this.sim.units.values()) {
      if (u.owner !== ME || Math.hypot(u.x - x, u.y - y) > FISSURE.radius * TILE + 24) continue;
      this.showNotice(t('地面快崩落了，請帶部隊離開'), 2600);
      return;
    }
  }

  /** Says why something was refused. Without compute it also says where that comes from, and points to it. */
  private refuse(code: Notice, asked = 0): void {
    const { sim } = this, { faction, compute } = sim.players[ME];
    if (code !== 'noCompute') { this.showNotice(explain(code, faction, this.full)); return; }
    const without: readonly string[] = this.campaign?.director?.mission.without ?? [], advice = this.lesson || without.includes(buildingFor(faction, 'extractor').id) ? null : computeAdvice(sim, ME);
    if (advice) this.help = { advice, until: performance.now() + HELP_FOR };
    const short = Math.ceil(asked - compute);
    this.showNotice(advice ? t('{0}。{1}', NOTICE_TEXT.noCompute, advice.text) : short > 0 ? t('{0}，還差 {1}', NOTICE_TEXT.noCompute, short) : NOTICE_TEXT.noCompute, advice ? HELP_FOR : undefined);
  }

  /** News, without the sound of a refusal. */
  private news(text: string, ms = 3600): void { this.notice = { text, until: performance.now() + ms }; this.publish(); }
  private showNotice(text: string, ms = 2200): void {
    this.notice = { text, until: performance.now() + ms };
    this.audio.error();
    this.publish();
  }

  private raiseAlert(x: number, y: number, building: boolean, whose = ''): void {
    const now = performance.now(), called = this.campaign?.director?.play.alarm?.(x, y);
    if (!called && now - this.alert.last < 9000) { this.alert.x = x; this.alert.y = y; return; }
    this.alert = { text: called ?? (whose && !this.sight ? t('友軍基地遇襲') : whose + (building ? t('基地遇襲') : t('工兵遇襲'))), until: now + 4200, x, y, last: now };
  }

  togglePause(): void { if (this.phase === 'playing' && !this.curtain) { this.paused = !this.paused; this.audio.click(); this.publish(); } }
  toggleVoice(): void { this.audio.unlock(); this.audio.setVoice(!this.audio.voiceOn); this.publish(); }
  toggleMusic(): void { this.audio.unlock(); this.audio.setMusic(!this.audio.musicOn); this.publish(); }
  toggleMute(): void { this.audio.unlock(); this.audio.setMuted(!this.audio.muted); this.publish(); }

  // ---- selection ---------------------------------------------------------------------------

  private selected(): (Unit | Building)[] {
    const out: (Unit | Building)[] = [];
    for (const id of this.selection) { const e = this.sim.entity(id); if (e) out.push(e); }
    return out;
  }

  private ownUnits(): Unit[] { return this.selected().filter((e): e is Unit => e.kind === 'unit' && e.owner === ME); }
  private ids(): number[] { return this.ownUnits().map((u) => u.id); }

  /** `pointed`: the one that was clicked, who then speaks for the others. */
  select(ids: Iterable<number>, add = false, pointed = 0): void {
    this.turn++;
    if (!add) this.selection.clear();
    for (const id of ids) { this.selection.add(id); this.feel.pick(id); }
    this.resourceId = 0;
    this.buildPage = false;
    this.mode = { m: 'none' };
    if (!this.sight) { this.comms.open(this.sim, this.selected(), pointed); this.radio(); }
    this.publish();
  }

  private idleWorkers(): Unit[] {
    return [...this.sim.units.values()].filter((u) => u.owner === ME && UNITS[u.type].role === 'worker' && u.orders.length === 0);
  }

  nextIdleWorker(): void {
    const idle = this.idleWorkers();
    if (idle.length === 0) return;
    const i = idle.findIndex((u) => this.selection.has(u.id));
    const u = idle[(i + 1) % idle.length];
    this.select([u.id]);
    this.centerOn(u.x, u.y);
  }

  /** `slack`: px of the world by which a click may miss a unit. */
  private pick(x: number, y: number, slack = 9, among: (u: Unit) => boolean = () => true): AnyEntity | null {
    let best: AnyEntity | null = null, bestD = Infinity;
    for (const u of this.sim.units.values()) {
      if (!this.seen.canSee(ME, u) || !among(u)) continue;
      const d = Math.hypot(u.x - x, (u.y - 6) - y);
      if (d < u.r + slack && d < bestD) { best = u; bestD = d; }
    }
    if (best) return best;
    const inside = (e: { tx: number; ty: number; w: number; h: number }, up: number): boolean =>
      x >= e.tx * TILE && x < (e.tx + e.w) * TILE && y >= e.ty * TILE - up && y < (e.ty + e.h) * TILE;
    for (const b of this.sim.buildings.values()) if (this.seen.canSee(ME, b) && inside(b, 12)) return b;
    for (const r of this.sim.resources.values()) {
      if (this.seen.fog[ME].at(r.tx, r.ty) !== Fog.UNEXPLORED && inside(r, 10)) return r;
    }
    return null;
  }

  /** Whoever watches looks at anything, one at a time. */
  private inspect(x: number, y: number, finger: boolean): void {
    const e = this.pick(x, y) ?? (finger ? this.pick(x, y, FINGER / this.camera.zoom) : null);
    if (e) this.audio.tap('pick');
    this.select(e && e.kind !== 'resource' ? [e.id] : []);
    if (e?.kind === 'resource') this.look(e);
  }

  /** A well or a node: nobody to give orders to, but there is something to read. */
  private look(r: Resource): void { this.resourceId = r.id; this.feel.pick(r.id); this.publish(); }

  private clickSelect(x: number, y: number, shift: boolean, sameType: boolean, e = this.pick(x, y)): void {
    if (!e) { if (!shift) this.select([]); return; }
    this.audio.tap('pick');
    if (e.kind === 'resource') { this.select([]); this.look(e); return; }
    if (sameType && e.owner === ME) {
      const view = this.view(), alone = this.campaign?.director?.play.alone;
      const same = e.kind === 'unit' && !alone?.has(e.id)
        ? [...this.sim.units.values()].filter((u) => u.owner === ME && u.type === e.type && !alone?.has(u.id) && u.x > view.camX && u.x < view.camX + view.w && u.y > view.camY && u.y < view.camY + view.h)
        : [e];
      this.select(same.map((u) => u.id), shift, e.id);
      return;
    }
    if (shift && e.owner === ME && this.ownUnits().length > 0 && e.kind === 'unit') {
      if (this.selection.has(e.id)) { this.selection.delete(e.id); this.comms.sync(this.sim, this.selected()); this.radio(); this.publish(); } else this.select([e.id], true, e.id);
      return;
    }
    this.select([e.id], false, e.id);
  }

  /** Whoever a box takes in: units of the player, or else one building. */
  private inBox(d: { x0: number; y0: number; x1: number; y1: number }): number[] {
    const x0 = Math.min(d.x0, d.x1), x1 = Math.max(d.x0, d.x1), y0 = Math.min(d.y0, d.y1), y1 = Math.max(d.y0, d.y1);
    const alone = this.campaign?.director?.play.alone, units = [...this.sim.units.values()].filter((u) =>
      u.owner === ME && !alone?.has(u.id) && u.x + u.r > x0 && u.x - u.r < x1 && u.y + u.r > y0 && u.y - u.r - 8 < y1);
    if (units.length > 0) return units.map((u) => u.id);
    const b = [...this.sim.buildings.values()].find((k) =>
      k.owner === ME && (k.tx + k.w) * TILE > x0 && k.tx * TILE < x1 && (k.ty + k.h) * TILE > y0 && k.ty * TILE < y1);
    return b ? [b.id] : [];
  }

  private boxSelect(d: { x0: number; y0: number; x1: number; y1: number }, shift: boolean): void {
    const ids = this.inBox(d);
    if (ids.length === 0) { if (!shift) this.select([]); return; }
    this.audio.tap('pick');
    this.select(ids, shift && this.sim.units.has(ids[0]));
  }

  /** The pointer has gone far enough for a box; before that it is still a click. */
  private get boxing(): boolean { return !!this.drag && Math.abs(this.mouse.x - this.drag.sx) + Math.abs(this.mouse.y - this.drag.sy) > STILL; }

  // ---- orders ------------------------------------------------------------------------------

  /** Picture and sound come first, in the same frame as the click; the simulation follows on its next tick. A `target` answers itself, instead of the ground. */
  /** What a finger's box takes: soldiers, and workers only where there are none. */
  private boxed(d: { x0: number; y0: number; x1: number; y1: number }): number[] {
    const ids = this.inBox(d), fighters = ids.filter((id) => { const u = this.sim.units.get(id); return !!u && UNITS[u.type].role !== 'worker'; });
    return fighters.length > 0 ? fighters : ids;
  }
  private feedback(x: number, y: number, kind: PingKind, target = 0): void {
    if (target) this.feel.strike(target); else this.feel.ping(x, y, kind);
    if (this.tempo === 0) this.leads = { x, y, w: 0, h: 0, kind };
    this.audio.tap('order');
    this.comms.order(kind === 'attack' ? 'ATTACK' : 'MOVE', kind === 'rally' ? 'move' : kind);
    this.radio();
  }

  private hostile(e: AnyEntity): boolean { return e.kind !== 'resource' && this.sim.foes(e.owner, ME); }

  private smartOrder(x: number, y: number, queued: boolean, e = this.pick(x, y)): void {
    const own = this.ownUnits();
    if (own.length === 0) {
      const b = this.selected().find((k): k is Building => k.kind === 'building' && k.owner === ME && BUILDINGS[k.type].produces.length > 0);
      if (b) this.setRally(b, x, y, e);
      return;
    }
    const units = own.map((u) => u.id);
    const workers = own.filter((u) => UNITS[u.type].role === 'worker').map((u) => u.id);
    const rest = own.filter((u) => UNITS[u.type].role !== 'worker').map((u) => u.id);

    if (e && e.kind !== 'resource' && this.hostile(e)) {
      this.feedback(e.x, e.y, 'attack', e.id);
      this.issue({ c: 'attack', player: ME, units, target: e.id, queued });
      return;
    }
    const source = e?.kind === 'resource' ? e.id : e?.kind === 'building' && e.owner === ME && e.done ? e.node : 0;
    if (source && workers.length > 0) {
      this.feedback(x, y, 'gather');
      this.issue({ c: 'gather', player: ME, units: workers, target: source, queued });
      if (rest.length > 0) this.issue({ c: 'move', player: ME, units: rest, x, y, queued });
      return;
    }
    if (e?.kind === 'building' && e.owner === ME && workers.length > 0) {
      if (!e.done && !BUILDINGS[e.type].selfBuild) { this.feedback(x, y, 'gather'); this.issue({ c: 'construct', player: ME, units: workers, target: e.id, queued }); return; }
      if (BUILDINGS[e.type].role === 'hall' && own.some((u) => u.cargo)) { this.feedback(x, y, 'gather'); this.issue({ c: 'return', player: ME, units: workers, queued }); return; }
    }
    if (this.repairOrder(e, x, y, queued)) return;
    this.feedback(x, y, 'move');
    this.issue({ c: 'move', player: ME, units, x, y, queued });
  }

  private mendable(e: AnyEntity | null): e is Unit | Building { return !!e && e.kind !== 'resource' && e.owner === ME && e.hp < e.maxHp && repairable(e); }

  /** Sends the selected welders to a damaged machine or building of ours. */
  private repairOrder(e: AnyEntity | null, x: number, y: number, queued: boolean): boolean {
    const units = this.ownUnits().filter((u) => UNITS[u.type].role === 'worker' && UNITS[u.type].mechanical).map((u) => u.id);
    if (units.length === 0 || !this.mendable(e)) return false;
    this.feedback(x, y, 'gather');
    this.issue({ c: 'repair', player: ME, units, target: e.id, queued });
    return true;
  }

  private setRally(b: Building, x: number, y: number, e: AnyEntity | null): void {
    this.feedback(x, y, 'rally');
    const resource = e?.kind === 'resource' ? e.id : e?.kind === 'building' ? e.node : 0;
    this.issue({ c: 'rally', player: ME, building: b.id, x, y, resource });
  }

  /** Left click while a command is armed. */
  private aimedOrder(x: number, y: number, queued: boolean): void {
    const mode = this.mode;
    const units = this.ids();
    const e = this.pick(x, y);
    const { sim } = this;
    switch (mode.m) {
      case 'none': return;
      case 'move': this.feedback(x, y, 'move'); this.issue({ c: 'move', player: ME, units, x, y, queued }); break;
      case 'patrol': this.feedback(x, y, 'move'); this.issue({ c: 'patrol', player: ME, units, x, y, queued }); break;
      case 'amove':
        if (e && e.kind !== 'resource' && this.hostile(e)) { this.feedback(x, y, 'attack', e.id); this.issue({ c: 'attack', player: ME, units, target: e.id, queued }); break; }
        this.feedback(x, y, 'attack');
        this.issue({ c: 'amove', player: ME, units, x, y, queued });
        break;
      case 'gather':
        this.smartOrder(x, y, queued);
        break;
      case 'repair':
        if (!this.repairOrder(e, x, y, queued)) { this.showNotice(t('此目標無法修復，或結構完好')); return; }
        break;
      case 'rally': {
        const b = this.selected().find((k): k is Building => k.kind === 'building');
        if (b) this.setRally(b, x, y, e);
        break;
      }
      case 'cast': case 'skill': this.feedback(x, y, mode.m === 'cast' ? 'gather' : 'attack'); this.issue({ c: mode.m, player: ME, units, x, y, queued }); break;
      case 'ultimate': {
        const everywhere = ULTIMATES[sim.players[ME].faction].radius === 0;
        const problem = ultimateProblem(sim, ME) ?? (!everywhere && sim.fog[ME].at(Math.floor(x / TILE), Math.floor(y / TILE)) === Fog.UNEXPLORED ? 'unexplored' : null);
        if (problem) { this.showNotice(NOTICE_TEXT[problem]); return; }
        if (!everywhere) this.feel.ping(x, y, 'attack');
        this.issue({ c: 'ultimate', player: ME, x: everywhere ? 0 : x, y: everywhere ? 0 : y });
        this.mode = { m: 'none' };
        this.publish();
        return;
      }
      case 'power': {
        const problem = sim.traits?.powerProblem(ME) ?? sim.traits?.placeProblem(ME, x, y);
        if (problem) { this.showNotice(NOTICE_TEXT[problem]); return; }
        this.feel.ping(x, y, 'attack');
        this.issue({ c: 'power', player: ME, x, y });
        this.mode = { m: 'none' };
        this.publish();
        return;
      }
      case 'call':
        this.feel.ping(x, y, 'move');
        this.called = { x, y, at: performance.now() };
        this.issue({ c: 'call', player: ME, x, y });
        this.mode = { m: 'none' };
        this.publish();
        return;
      case 'build': {
        const p = this.placementAt(mode.type, x, y);
        if (p.problem) { this.showNotice(explain(p.problem, sim.players[ME].faction, this.full)); return; }
        if (sim.players[ME].data < BUILDINGS[mode.type].data) { this.showNotice(NOTICE_TEXT.noData); return; }
        if (sim.players[ME].compute < BUILDINGS[mode.type].compute) { this.refuse('noCompute', BUILDINGS[mode.type].compute); return; }
        this.audio.place();
        this.comms.order('MOVE', null);
        if (this.tempo === 0) this.leads = { x: p.tx * TILE, y: p.ty * TILE, w: BUILDINGS[mode.type].w * TILE, h: BUILDINGS[mode.type].h * TILE, kind: 'move' };
        this.issue({ c: 'build', player: ME, units, type: mode.type, tx: p.tx, ty: p.ty, queued });
        break;
      }
    }
    if (!queued) { this.mode = { m: 'none' }; this.buildPage = false; }
    this.publish();
  }

  private placementAt(type: BuildingType, x: number, y: number): Placement {
    const d = BUILDINGS[type];
    let tx = Math.round(x / TILE - d.w / 2), ty = Math.round(y / TILE - d.h / 2);
    if (d.role === 'extractor') {
      // Snap to a node when the cursor is close.
      for (const r of this.sim.resources.values()) {
        if (r.res === 'compute' && Math.hypot(r.x - x, r.y - y) < 60) { tx = r.tx; ty = r.ty; }
      }
    }
    tx = Math.max(0, Math.min(this.sim.layout.w - d.w, tx));
    ty = Math.max(0, Math.min(this.sim.layout.h - d.h, ty));
    return { type, tx, ty, problem: this.sim.siteProblem(ME, type, tx, ty) };
  }

  /** The command card with the keys that are in force. The lesson names its keys, so there they stay as they are. */
  private commands(): (CardButton | null)[] {
    const without: readonly string[] = this.campaign?.director?.mission.without ?? [];
    const card = cardFor(this.sim, ME, this.selected(), this.buildPage, this.mode).map((b) => (b && without.some((t) => b.id === `build-${t}` || b.id === `train-${t}`) ? null : b));
    return this.scrollKeys && !this.lesson ? freeScrollKeys(card) : card;
  }

  toggleScrollKeys(): void { this.audio.click(); this.scrollKeys = !this.scrollKeys; this.publish(); }

  /** Command card click or hotkey. */
  act(a: CardAction): void {
    const units = this.ids();
    if (a.a !== 'cancel') this.audio.click();
    if (a.a !== 'locked') this.lasso = 'off';
    // A finger has no right button: the same command once more puts it down again.
    if (this.touch && a.a === 'aim' && this.mode.m === a.mode) { this.mode = { m: 'none' }; this.publish(); return; }
    switch (a.a) {
      case 'aim': this.mode = { m: a.mode }; this.at = this.touch && (a.mode === 'cast' || a.mode === 'skill') ? this.targetFor(a.mode) : null; break;
      case 'order':
        this.comms.order('MOVE', null);
        this.issue({ c: a.c, player: ME, units });
        break;
      case 'toggle':
        this.comms.order('MOVE', null);
        this.issue({ c: 'toggleMode', player: ME, units: withStance(this.ownUnits(), a.stance, this.sim) });
        break;
      case 'holdFire': this.comms.order('MOVE', null); this.issue({ c: 'holdFire', player: ME, units, on: a.on }); break;
      case 'buildPage': this.buildPage = true; break;
      case 'place': this.mode = { m: 'build', type: a.type }; this.at = this.touch ? this.siteFor(a.type) : null; break;
      case 'train': this.train(a.type); break;
      case 'branches': this.showBranches(); break;
      case 'locked': this.showNotice(a.why); break;
      case 'cancel': this.cancel(); break;
    }
    this.publish();
  }

  /** Hotkey U or the ace slot: arms the ultimate, disarms it again, or says what is missing. One that covers the whole map goes off at once. */
  aimUltimate(): void {
    if (this.phase !== 'playing' || this.paused || this.held || !this.snap.hasAce) return;
    const { why, global, cost } = aceFor(this.sim, ME);
    if (why === NOTICE_TEXT.noCompute) { this.refuse('noCompute', cost.compute); return; }
    if (why) { this.showNotice(why); return; }
    this.audio.click();
    if (global && !this.touch) { this.issue({ c: 'ultimate', player: ME, x: 0, y: 0 }); return; }
    this.mode = this.mode.m === 'ultimate' ? { m: 'none' } : { m: 'ultimate' };
    this.at = this.touch ? this.middle() : null;
    this.lasso = 'off';
    this.publish();
  }

  /** Key C or the button in the bar of the sides: the next place that is pointed at is where the ally is wanted. */
  callAlly(): void {
    if (this.phase !== 'playing' || this.paused || this.held || !this.snap.crowd?.some((s) => s.side === 'ally' && s.out === null) || this.sim.players[ME].out !== undefined) return;
    this.audio.click();
    this.mode = this.mode.m === 'call' ? { m: 'none' } : { m: 'call' };
    this.at = null; this.lasso = 'off';
    this.publish();
  }

  private train(type: UnitType): void {
    // Several production buildings share the load: the shortest queue takes the order.
    const b = this.selected()
      .filter((k): k is Building => k.kind === 'building' && k.owner === ME && k.done && BUILDINGS[k.type].produces.includes(type))
      .sort((p, q) => p.queue.length - q.queue.length)[0];
    if (!b) return;
    // The commander confirms only what can really be paid for and queued.
    const button = this.commands().find((k) => k?.action.a === 'train' && k.action.type === type);
    const room = this.sim.bandwidthUsed(ME) + this.sim.orderSize(ME, type) <= this.sim.bandwidthCap(ME);
    // What the rules would refuse for want of compute is answered here, where it is known how much is missing.
    const { data, compute } = this.sim.players[ME], price = this.sim.cost(ME, UNITS[type].compute);
    if (data >= this.sim.cost(ME, UNITS[type].data) && compute < price && room && b.queue.length < ECONOMY.queueLimit) { this.refuse('noCompute', price); return; }
    if (button && !button.poor && !button.locked && room && b.queue.length < ECONOMY.queueLimit) this.comms.order('MOVE', null);
    this.issue({ c: 'train', player: ME, building: b.id, type });
  }

  cancelQueued(building: number, index: number): void {
    this.audio.click();
    this.issue({ c: 'cancelTrain', player: ME, building, index });
  }

  private cancel(): void {
    this.audio.click();
    if (this.mode.m !== 'none') { this.mode = { m: 'none' }; return; }
    if (this.buildPage) { this.buildPage = false; return; }
    const b = this.selected()[0];
    if (b?.kind !== 'building' || b.owner !== ME) return;
    if (!b.done && this.touch && !this.surely(b.id)) { this.showNotice(t('再按一次取消施工')); return; }
    if (!b.done) this.issue({ c: 'cancelBuild', player: ME, building: b.id });
    else if (b.queue.length > 0) this.issue({ c: 'cancelTrain', player: ME, building: b.id, index: b.queue.length - 1 });
  }

  // ---- camera ------------------------------------------------------------------------------

  private centerOnBase(): void {
    const s = this.sim.layout.starts[ME];
    this.centerOn((s.tx + 2) * TILE, (s.ty + 1.5) * TILE);
  }

  centerOn(x: number, y: number): void {
    this.camera.centerOn(x, y);
  }

  /** The pointer in the world. */
  private under(): { x: number; y: number } { return this.camera.toWorld(this.mouse.x, this.mouse.y); }
  /** What the armed command points at: whatever waits for a yes, the finger that aims, or the pointer. */
  private get spot(): { x: number; y: number } | null { return (this.sited ? this.at : null) ?? (this.mouse.over ? this.under() : null); }
  private box(): { x0: number; y0: number; x1: number; y1: number } | null {
    if (!this.drag) return null;
    const { x, y } = this.under();
    return { x0: this.drag.x, y0: this.drag.y, x1: x, y1: y };
  }

  private scrollCamera(dt: number): void {
    const k = this.keys;
    let dx = 0, dy = 0;
    if (k.has('ArrowLeft') || k.has('KeyA')) dx--;
    if (k.has('ArrowRight') || k.has('KeyD')) dx++;
    if (k.has('ArrowUp') || k.has('KeyW')) dy--;
    if (k.has('ArrowDown') || k.has('KeyS')) dy++;
    // A quick move towards an edge ends outside the window; the view follows it for a while.
    if (!this.sight && (this.mouse.inside || performance.now() - this.mouse.left < LEFT_FOR) && !this.drag && !this.grab) {
      dx += edgePush(this.mouse.clientX, window.innerWidth, this.mouse.zone);
      dy += edgePush(this.mouse.clientY, window.innerHeight, this.mouse.zone);
    }
    this.camera.update(dt, Math.max(-1, Math.min(1, dx)), Math.max(-1, Math.min(1, dy)), this.calm?.matches ?? false);
  }

  private view(): View {
    const { left, top, w, h, zoom, width } = this.camera, { spot } = this, { x, y } = spot ?? this.under();
    let placing: Placement | null = null, casting: View['casting'] = null;
    if (spot && this.mode.m === 'build') placing = this.placementAt(this.mode.type, x, y);
    if (spot && this.mode.m === 'cast') {
      const c = this.ownUnits().find((u) => UNITS[u.type].wall);
      const wall = c && UNITS[c.type].wall;
      if (c && wall) casting = { x, y, tiles: wallTiles(c.x, c.y, x, y, wall.tiles), inRange: Math.hypot(c.x - x, c.y - y) <= wall.castRange * TILE };
    }
    let aiming: View['aiming'] = null;
    if (spot && this.mode.m === 'skill') {
      // The one that would go: ready, and closest to the pointer.
      const able = this.ownUnits().filter((u) => UNITS[u.type].skill), far = (u: Unit): number => (skillReady(u) ? 0 : 1e9) + Math.hypot(u.x - x, u.y - y), u = able.length > 0 ? able.reduce((a, b) => (far(b) < far(a) ? b : a)) : null, s = u && UNITS[u.type].skill;
      if (u && s) aiming = { kind: s.kind, from: { x: u.x, y: u.y }, x, y, range: s.range * TILE, radius: s.radius * TILE, ready: skillReady(u) };
    }
    const power = this.mode.m === 'power' ? this.sim.traits?.branch(ME)?.power : undefined;
    const striking = spot && power ? { x, y, known: !this.sim.traits?.placeProblem(ME, x, y), radius: power.radius } : spot && this.mode.m === 'ultimate' && !this.everywhere ? { x, y, known: this.sim.fog[ME].at(Math.floor(x / TILE), Math.floor(y / TILE)) !== Fog.UNEXPLORED } : null;
    return { camX: left, camY: top, w, h, scale: this.canvas ? zoom * (this.canvas.width / width) : zoom, player: ME, all: !!this.sight, selection: this.selection, hover: this.hover, resource: this.resourceId, feel: this.feel, boxed: this.boxing ? new Set(this.touch ? this.boxed(this.box()!) : this.inBox(this.box()!)) : undefined, drag: this.box(), bold: this.touch, placing, casting, aiming, striking };
  }

  private updateHover(): void {
    const at = this.under(), e = this.mouse.over && !this.byFinger && !this.drag && !this.grab && this.mode.m !== 'build' ? this.pick(at.x, at.y) : null;
    this.hover = e?.id ?? 0;
    if (!this.canvas) return;
    const cursor = this.pointer(e, at.x, at.y);
    if (this.canvas.dataset.cursor !== cursor) this.canvas.dataset.cursor = cursor;
  }

  /** What a click would do at this place, for the shape of the pointer. */
  private pointer(e: AnyEntity | null, x: number, y: number): Pointer {
    const own = this.ownUnits(), { mode, sim } = this, p = sim.players[ME];
    const placed = mode.m === 'build' && this.mouse.over ? this.placementAt(mode.type, x, y) : null, d = mode.m === 'build' ? BUILDINGS[mode.type] : null;
    return pointerFor({
      panning: !!this.grab || this.pointers.size > 0, watching: !!this.sight, still: this.held || (this.paused && !this.sight), mode: mode.m,
      over: !e ? 'ground' : e.kind === 'resource' ? 'resource' : this.hostile(e) ? 'foe' : 'own',
      armed: own.length > 0, workers: own.some((u) => UNITS[u.type].role === 'worker'),
      barred: (!!d && (!!placed?.problem || p.data < d.data || p.compute < d.compute))
        || (mode.m === 'ultimate' && (!!ultimateProblem(sim, ME) || sim.fog[ME].at(Math.floor(x / TILE), Math.floor(y / TILE)) === Fog.UNEXPLORED))
        || (mode.m === 'power' && (!!sim.traits?.powerProblem(ME) || !!sim.traits?.placeProblem(ME, x, y)))
        || (mode.m === 'repair' && !this.mendable(e)),
    });
  }

  // ---- input -------------------------------------------------------------------------------

  private bindInput(canvas: HTMLCanvasElement): () => void {
    const ac = new AbortController();
    const on = <K extends keyof WindowEventMap>(t: Window, k: K, f: (e: WindowEventMap[K]) => void): void =>
      t.addEventListener(k, f, { signal: ac.signal });
    const active = (): boolean => this.phase === 'playing' && (!this.paused || !!this.sight) && !this.held;
    if (typeof PointerEvent === 'function') {
      pressByFinger(ac.signal);
      listenForTouch(ac.signal, (finger) => { if (finger || !fingers()) this.useTouch(finger); });
      this.bindWatching(canvas, ac.signal);
      bindGestures(canvas, ac.signal, this.gestures, () => this.touch && this.phase === 'playing' && !this.paused && !this.curtain);
    }

    // Sound needs a user gesture, and a match opened by address has had none yet.
    const wake = new AbortController();
    const unlock = (): void => { this.audio.unlock(); wake.abort(); };
    // A finger counts as a gesture only once it is lifted.
    const first = { signal: AbortSignal.any([ac.signal, wake.signal]) };
    window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') unlock(); }, first);
    for (const k of ['keydown', 'pointerup', 'touchend'] as const) window.addEventListener(k, unlock, first);

    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal: ac.signal });
    canvas.addEventListener('mousedown', (e) => {
      if (echo()) return;
      if (e.button === 0 && this.phase === 'playing' && !this.paused) this.campaign?.director?.hurry();
      if (this.sight) { if (e.button === 1) e.preventDefault(); return; }
      if (!active()) return;
      this.trackMouse(e);
      const { x, y } = this.under();
      if (e.button === 1) {
        e.preventDefault(); // or the browser starts its own scrolling
        this.grab = { x: e.clientX, y: e.clientY };
      } else if (e.button === 2) {
        if (this.mode.m !== 'none') { this.mode = { m: 'none' }; this.publish(); } else this.smartOrder(x, y, e.shiftKey);
      } else if (e.button === 0) {
        if (this.sited) this.at = { x, y };
        else if (this.mode.m !== 'none') this.aimedOrder(x, y, e.shiftKey);
        else this.drag = { x, y, sx: this.mouse.x, sy: this.mouse.y };
      }
    }, { signal: ac.signal });
    canvas.addEventListener('mouseenter', () => { if (!echo()) this.mouse.over = true; }, { signal: ac.signal });
    canvas.addEventListener('mouseleave', () => { this.mouse.over = false; }, { signal: ac.signal });
    on(window, 'mousemove', (e) => {
      if (echo()) return;
      this.trackMouse(e);
      // The button may have been let go outside the window.
      if (this.grab && !(e.buttons & 4)) this.grab = null;
      if (!this.grab) return;
      if (active()) this.camera.moveBy(this.grab.x - e.clientX, this.grab.y - e.clientY);
      this.grab = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (!active()) return;
      this.trackMouse(e);
      // A wheel reports about 100 px per notch or a few lines, a pinch on a touchpad small steps with Ctrl.
      const steps = e.ctrlKey ? e.deltaY / 14 : e.deltaY * (e.deltaMode === 0 ? 1 : 33) / 100;
      this.camera.zoomBy(NOTCH ** -Math.max(-1, Math.min(1, steps)), this.mouse.x, this.mouse.y);
    }, { signal: ac.signal, passive: false });
    // A pinch over a panel would enlarge the page and leave the player looking at a corner of it.
    window.addEventListener('wheel', (e) => { if (e.ctrlKey && this.phase === 'playing') e.preventDefault(); }, { signal: ac.signal, passive: false });
    on(window, 'mouseup', (e) => {
      if (echo()) return;
      if (e.button === 1) this.grab = null;
      if (e.button !== 0 || !this.drag) return;
      this.trackMouse(e);
      const d = this.drag, box = this.box()!, { boxing } = this;
      this.drag = null;
      if (!active()) return;
      if (boxing) { this.boxSelect(box, e.shiftKey); return; }
      const now = performance.now();
      const twice = now - this.lastClick.at < 320 && Math.hypot(d.sx - this.lastClick.x, d.sy - this.lastClick.y) < 10;
      this.lastClick = { at: now, x: d.sx, y: d.sy };
      this.clickSelect(box.x1, box.y1, e.shiftKey, twice || e.ctrlKey);
    });
    document.addEventListener('mouseleave', (e) => {
      // Between the last move and this event the pointer may have crossed the whole zone.
      Object.assign(this.mouse, { inside: false, left: performance.now(), clientX: e.clientX, clientY: e.clientY });
    }, { signal: ac.signal });
    on(window, 'blur', () => { this.keys.clear(); this.grab = null; this.mouse.inside = false; this.mouse.left = -Infinity; });
    on(window, 'keydown', (e) => this.keyDown(e));
    on(window, 'keyup', (e) => { this.keys.delete(e.code); });
    return () => ac.abort();
  }

  /** A match that is watched: one finger or the left button moves the ground, two fingers also bring it closer, and a tap looks at something. */
  private bindWatching(canvas: HTMLCanvasElement, signal: AbortSignal): void {
    const { pointers } = this;
    let tap: { x: number; y: number } | null = null;
    const middle = (): { x: number; y: number; far: number } => {
      const [a, b = a] = [...pointers.values()];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: Math.hypot(a.x - b.x, a.y - b.y) };
    };
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.sight || this.curtain || this.phase !== 'playing' || pointers.size > 1 || e.button > 1) return;
      this.byFinger = e.pointerType !== 'mouse';
      // Or the browser sends the same tap again as a click of the mouse.
      if (this.byFinger) e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      tap = pointers.size === 0 && e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }, { signal });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') this.byFinger = false;
      if (!pointers.has(e.pointerId)) return;
      const before = middle();
      if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) <= STILL) return;
      tap = null;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const now = middle(), r = canvas.getBoundingClientRect();
      this.camera.moveBy(before.x - now.x, before.y - now.y);
      if (pointers.size > 1 && before.far > 0 && now.far > 0) this.camera.zoomBy(now.far / before.far, now.x - r.left, now.y - r.top);
    }, { signal });
    const end = (e: PointerEvent): void => {
      if (!pointers.delete(e.pointerId) || !tap || e.type !== 'pointerup' || !this.sight) return;
      const r = canvas.getBoundingClientRect(), at = this.camera.toWorld(tap.x - r.left, tap.y - r.top);
      tap = null;
      this.inspect(at.x, at.y, this.byFinger);
    };
    for (const k of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(k, end, { signal });
  }

  // ---- fingers -----------------------------------------------------------------------------

  /** Something waits for a yes. A finger never places it by itself. */
  private get sited(): boolean { return !!this.at && (this.mode.m === 'build' || this.mode.m === 'ultimate' || this.mode.m === 'power' || this.mode.m === 'cast' || this.mode.m === 'skill'); }
  /** An ultimate that asks for no place. */
  private get everywhere(): boolean { return this.mode.m === 'ultimate' && ULTIMATES[this.sim.players[ME].faction].radius === 0; }
  private middle(): { x: number; y: number } { const { x, y } = this.camera.middle; return this.camera.toWorld(x, y); }

  /** The middle of the picture, or the closest place around it where this could stand. */
  private siteFor(type: BuildingType): { x: number; y: number } {
    const from = this.middle(), { left, top, w, h } = this.camera;
    if (BUILDINGS[type].role === 'extractor') {
      const free = [...this.sim.resources.values()].filter((r) => r.res === 'compute' && r.x > left && r.x < left + w && r.y > top && r.y < top + h && !this.placementAt(type, r.x, r.y).problem);
      const far = (r: Resource): number => Math.hypot(r.x - from.x, r.y - from.y);
      if (free.length > 0) { const { x, y } = free.reduce((a, b) => (far(b) < far(a) ? b : a)); return { x, y }; }
    }
    for (let ring = 0; ring <= 8; ring++) {
      for (let j = -ring; j <= ring; j++) for (let i = -ring; i <= ring; i += Math.abs(j) === ring ? 1 : ring * 2) {
        const x = from.x + i * TILE, y = from.y + j * TILE;
        if (!this.placementAt(type, x, y).problem) return { x, y };
      }
    }
    return from;
  }

  /** For a skill the closest enemy in the picture that its bearer reaches, or the middle. */
  private targetFor(mode: 'cast' | 'skill'): { x: number; y: number } {
    const { left, top, w, h } = this.camera, inner = Math.min(w, h) * 0.12, able = mode === 'skill' ? this.ownUnits().filter((u) => UNITS[u.type].skill) : [];
    let best: Unit | null = null, bestD = Infinity;
    for (const u of this.sim.units.values()) {
      if (!this.hostile(u) || u.x < left || u.x > left + w || u.y < top || u.y > top + h || !this.seen.canSee(ME, u)) continue;
      for (const a of able) { const way = Math.hypot(u.x - a.x, u.y - a.y), rim = Math.min(u.x - left, left + w - u.x, u.y - top, top + h - u.y) < inner, d = way + (rim ? 1e4 : 0); if (d < bestD && way <= UNITS[a.type].skill!.range * TILE) { best = u; bestD = d; } }
    }
    this.follow = best?.id ?? 0;
    this.led = !!best;
    return best ? { x: best.x, y: best.y } : this.middle();
  }

  /** Every picture: the marker goes with the enemy it is on, and nothing stays armed for units that are gone. */
  private keepAim(): void {
    if (this.follow) {
      let e = this.sim.units.get(this.follow);
      if (!this.at || this.mode.m !== 'skill') this.follow = 0;
      else {
        // It has fallen or gone out of sight: on to the closest one beside it, or the marker stays where it is.
        if (!e || !this.seen.canSee(ME, e)) {
          let near = 4 * TILE;
          e = undefined;
          for (const u of this.sim.units.values()) { const d = Math.hypot(u.x - this.at.x, u.y - this.at.y); if (this.hostile(u) && d < near && this.seen.canSee(ME, u)) { e = u; near = d; } }
          this.follow = e?.id ?? 0;
        }
        if (e) this.at = { x: e.x, y: e.y };
      }
    }
    if (!this.touch || this.phase !== 'playing' || this.canDo()) return;
    this.mode = { m: 'none' }; this.at = null; this.buildPage = false;
    this.showNotice(t('能下這道命令的單位已經不在'));
  }
  private canDo(): boolean {
    const { mode } = this;
    if (mode.m === 'none' || mode.m === 'ultimate' || mode.m === 'power' || mode.m === 'call') return true;
    if (mode.m === 'rally') return this.selected().some((b) => b.kind === 'building' && b.owner === ME);
    const own = this.ownUnits();
    if (mode.m === 'cast') return own.some((u) => UNITS[u.type].wall);
    if (mode.m === 'skill') return own.some((u) => UNITS[u.type].skill);
    if (mode.m === 'build' || mode.m === 'gather' || mode.m === 'repair') return own.some((u) => UNITS[u.type].role === 'worker');
    return own.length > 0;
  }
  /** Why the armed skill or wall would not come now, or nothing. */
  private unready(): string {
    const skill = this.mode.m === 'skill', all = this.ownUnits().filter((u) => (skill ? UNITS[u.type].skill : UNITS[u.type].wall));
    if (all.length === 0 || all.some((u) => (skill ? skillReady(u) : u.abilityCd === 0 && u.energy >= UNITS[u.type].wall!.energy))) return '';
    const wait = Math.ceil(Math.min(...all.map((u) => u.abilityCd)) / 24);
    return wait > 0 ? t('冷卻中，剩 {0} 秒', wait) : t('能量不足');
  }
  private aimName(name: string): string {
    const { x, y } = this.at!, reach = (u: Unit): number => { const d = UNITS[u.type]; return ((this.mode.m === 'skill' ? d.skill?.range : d.wall?.castRange) ?? 0) * TILE; };
    return this.ownUnits().some((u) => Math.hypot(u.x - x, u.y - y) <= reach(u)) ? name : t('{0}，會先走近再施放', name);
  }

  private siteView(): SiteView | null {
    const off = this.siteOff;
    const { at, mode, sim } = this, p = sim.players[ME];
    if (!at || this.phase !== 'playing') return null;
    if (mode.m === 'ultimate') {
      const why = ultimateProblem(sim, ME) ?? (!this.everywhere && sim.fog[ME].at(Math.floor(at.x / TILE), Math.floor(at.y / TILE)) === Fog.UNEXPLORED ? 'unexplored' : null);
      const { name } = ULTIMATES[p.faction];
      return { what: 'aim', name: this.everywhere ? t('{0}，全圖生效', name) : name, why: why ? NOTICE_TEXT[why] : '', off };
    }
    if (mode.m === 'power') {
      const id = sim.traits?.stages[ME].branch, why = sim.traits?.powerProblem(ME) ?? sim.traits?.placeProblem(ME, at.x, at.y);
      return id ? { what: 'aim', name: BRANCHES[id].power.name, why: why ? NOTICE_TEXT[why] : '', off } : null;
    }
    if (mode.m === 'cast') return { what: 'aim', name: this.aimName(t('邊界力場牆')), why: this.unready(), off };
    if (mode.m === 'skill') return { what: 'aim', name: this.aimName(this.ownUnits().map((u) => UNITS[u.type].skill?.name).find(Boolean) ?? ''), why: this.unready(), off };
    if (mode.m !== 'build') return null;
    const d = BUILDINGS[mode.type], { problem } = this.placementAt(mode.type, at.x, at.y);
    return { what: 'build', name: d.name, why: problem ? explain(problem, p.faction, this.full) : p.data < d.data ? NOTICE_TEXT.noData : p.compute < d.compute ? NOTICE_TEXT.noCompute : '', off };
  }

  /** Where that stands on the screen, in CSS px of the field. */
  private siteBox(): { x0: number; y0: number; x1: number; y1: number } {
    const { left, top, zoom } = this.camera, at = this.at!, half = CATCH_SIZE / 2;
    let [x0, y0, x1, y1] = [at.x - 48, at.y - 48, at.x + 48, at.y + 48];
    if (this.mode.m === 'build') {
      const p = this.placementAt(this.mode.type, at.x, at.y), d = BUILDINGS[p.type];
      [x0, y0, x1, y1] = [p.tx * TILE, p.ty * TILE, (p.tx + d.w) * TILE, (p.ty + d.h) * TILE];
    }
    const x = ((x0 + x1) / 2 - left) * zoom, y = ((y0 + y1) / 2 - top) * zoom, w = Math.max(half, ((x1 - x0) / 2) * zoom), h = Math.max(half, ((y1 - y0) / 2) * zoom);
    return { x0: x - w, y0: y - h, x1: x + w, y1: y + h };
  }

  /** The two buttons below it, or above it where there is no room; always inside the part of the screen that nothing else covers. */
  private placeButtons(e: HTMLElement): void {
    const room = e.offsetParent;
    if (!this.sited || !(room instanceof HTMLElement) || !this.canvas) return;
    const f = this.canvas.getBoundingClientRect(), r = room.getBoundingClientRect(), b = this.siteBox(), w = e.offsetWidth, h = e.offsetHeight, ox = f.left - r.left, oy = f.top - r.top;
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    // An enemy that the marker keeps to may step over the edge of the picture before the thumb is down.
    const m = this.led ? -120 : 8, off = !this.everywhere && (cx < m || cx > f.width - m || cy < m || cy > f.height - m);
    if (off !== this.siteOff) { this.siteOff = off; this.publish(); }
    // Aims move and are wide: their buttons stand still at the lower edge, where they hide the least and the thumb finds them.
    const docked = this.mode.m !== 'build';
    const x = Math.max(0, Math.min(r.width - w, (docked ? r.width / 2 : cx + ox) - w / 2)), below = b.y1 + oy + 8, above = b.y0 + oy - 8 - h;
    // They change sides only where there is no room left, or they would jump to and fro under the finger.
    if (this.siteAbove ? above < 0 && below + h <= r.height : below + h > r.height) this.siteAbove = !this.siteAbove;
    const y = Math.max(0, Math.min(r.height - h, docked ? r.height : this.siteAbove ? above : below));
    e.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    e.dataset.carried = String(this.carrying);
  }

  /** Yes: it is built, or launched, where it stands. */
  confirmSite(): void {
    if (!this.sited || this.paused || this.held) return;
    if (this.siteOff) { this.centerOn(this.at!.x, this.at!.y); return; }
    if (this.mode.m === 'cast' || this.mode.m === 'skill') { const why = this.unready(); if (why) { this.showNotice(why); return; } }
    this.closeSite();
    this.aimedOrder(this.at!.x, this.at!.y, false);
    if (this.mode.m === 'none') { this.at = null; buzz(18); this.publish(); }
  }
  /** No, and back to the choice of buildings. Also puts any other armed command down. */
  dropSite(): void { this.closeSite(); this.audio.click(); this.mode = { m: 'none' }; this.at = null; this.publish(); }
  /** A second quick tap where the buttons have just been is not for the ground. */
  private closeSite(): void { if (this.siteButtons) this.shut = { r: this.siteButtons.getBoundingClientRect(), until: performance.now() + 450 }; }

  /** What cannot be undone is asked for twice, and not by a finger that trembles. */
  private surely(id: number): boolean {
    const now = performance.now(), since = now - this.asked.at, yes = this.asked.id === id && since > 300 && since < 3000;
    if (yes || this.asked.id !== id || since >= 3000) this.asked = { id: yes ? 0 : id, at: now };
    return yes;
  }

  /** Between a button and the edge of the glass, right beside a button, and at the very edge, a finger means no ground. */
  private blind(sx: number, sy: number): boolean {
    const f = this.canvas!.getBoundingClientRect(), x = sx + f.left, y = sy + f.top, W = innerWidth, H = innerHeight, rim = 12;
    const s = getComputedStyle(this.canvas!), safe = (k: string): number => Math.max(rim, parseFloat(s.getPropertyValue(k)) || 0), l = safe('--sl0') + 4, r = W - safe('--sr0') - 4, t0 = safe('--st0'), b = H - safe('--sb0');
    const by = (q: DOMRect, m: number): boolean => q.width > 0 && x > q.left - m && x < q.right + m && y > q.top - m && y < q.bottom + m;
    if (performance.now() < this.shut.until && by(this.shut.r, 16)) return true;
    if (this.siteButtons && by(this.siteButtons.getBoundingClientRect(), 14)) return true;
    const keys = [...this.canvas!.closest('.shell')!.querySelectorAll('.t-rail, .t-squads button, .t-card button, .t-purse, .t-menu, .t-map, .t-info, .msg button, .guide, .lesson, .mission, .topbar, .console')]
      // What has only just appeared is not there yet for a finger that was on its way.
      .filter((e) => !e.matches('button, .t-info') || getComputedStyle(e).pointerEvents !== 'none').map((e) => e.getBoundingClientRect());
    if (keys.some((q) => by(q, 6))) return true;
    // Whoever touches an enemy means it, wherever it stands.
    const at = this.camera.toWorld(sx, sy), e = this.sited ? null : this.pick(at.x, at.y);
    if (e && e.kind !== 'resource' && this.hostile(e) && this.ownUnits().length > 0) return false;
    if (x < rim || x > W - rim || y < t0 || y > b) return true;
    const beside = (q: DOMRect): boolean => y > q.top - 6 && y < q.bottom + 6, below = (q: DOMRect): boolean => x > q.left - 6 && x < q.right + 6;
    return keys.some((q) => q.width > 0 && ((beside(q) && ((q.left < l && x < q.left) || (q.right > r && x > q.right))) || (below(q) && ((q.top < t0 + 4 && y < q.top) || (q.bottom > b - 4 && y > q.bottom)))));
  }

  private setTempo(tempo: Tempo): void {
    if (this.sight || tempo === this.tempo) return;
    this.tempo = tempo;
    if (tempo > 0) { this.waiting = []; this.leads = null; }
    this.publish();
  }
  /** From a phone that cannot be turned: out of whatever is being played, into the title or a match between two computers. */
  toTitle(): void {
    if (this.lesson) this.leaveLesson();
    else if (this.campaign) this.leaveCampaign();
    else { this.changeSetup(); this.page = 'title'; this.publish(); }
  }
  watchInstead(): void { this.toTitle(); this.setSetup({ ...this.setup, spectate: true }); this.start(); }

  chooseTempo(tempo: Tempo): void { if (this.touch && this.phase === 'playing' && !this.held) { this.audio.click(); this.setTempo(tempo); } }

  setLasso(lasso: Lasso): void {
    if (this.lasso === lasso) return;
    this.audio.click();
    this.lasso = lasso;
    if (lasso !== 'off') { this.mode = { m: 'none' }; this.at = null; }
    this.publish();
  }

  private army(): Unit[] { const alone = this.campaign?.director?.play.alone; return [...this.sim.units.values()].filter((u) => u.owner === ME && !alone?.has(u.id) && UNITS[u.type].role !== 'worker'); }
  private take(all: readonly Unit[]): void { if (all.length > 0 && !this.held) { this.audio.tap('pick'); this.select(all.map((u) => u.id)); } }
  /** Once more, and the picture goes to where most of them are. */
  selectArmy(): void {
    const all = this.army(), near = (u: Unit): Unit[] => all.filter((v) => Math.hypot(v.x - u.x, v.y - u.y) < 8 * TILE);
    if (all.length === 0 || this.held) return;
    if (all.length !== this.selection.size || !all.every((u) => this.selection.has(u.id))) { this.take(all); return; }
    const most = all.map(near).reduce((a, b) => (b.length > a.length ? b : a));
    this.centerOn(most.reduce((s, u) => s + u.x, 0) / most.length, most.reduce((s, u) => s + u.y, 0) / most.length);
  }
  selectIdle(): void { this.take(this.idleWorkers()); }
  /** Nobody is chosen any more. */
  deselect(): void { this.audio.click(); this.select([]); }
  /** To the last alarm, or home. */
  toAlert(): void { if (this.alert.last > 0) this.centerOn(this.alert.x, this.alert.y); else this.centerOnBase(); }

  /** What the finger means. Once somebody is chosen, being near one of our own is not enough to change that. */
  private meant(x: number, y: number, armed: boolean): AnyEntity | null {
    const e = this.pick(x, y);
    if (e?.kind === 'unit') {
      if (!armed || e.owner !== ME) return e;
      // In a melee the enemy counts, unless the finger is clearly on one of ours that is not chosen yet.
      const foe = this.pick(x, y, FINGER / this.camera.zoom, (u) => this.hostile(u)), far = (u: Unit): number => Math.hypot(u.x - x, u.y - 6 - y);
      return foe?.kind === 'unit' && (this.selection.has(e.id) || far(foe) < far(e)) ? foe : e;
    }
    return this.pick(x, y, FINGER / this.camera.zoom, armed ? (u) => this.hostile(u) : undefined) ?? e;
  }

  /** Whether the chosen ones have something to do with this one of ours. Otherwise it is chosen instead of them. */
  private serves(b: Building, own: readonly Unit[]): boolean {
    const workers = own.filter((u) => UNITS[u.type].role === 'worker');
    if (workers.length === 0) return false;
    if (!b.done) return !BUILDINGS[b.type].selfBuild;
    return b.node > 0 || (BUILDINGS[b.type].role === 'hall' && own.some((u) => u.cargo)) || (this.mendable(b) && workers.some((u) => UNITS[u.type].mechanical));
  }

  private tap(sx: number, sy: number, twice: boolean): void {
    const { x, y } = this.camera.toWorld(sx, sy);
    if (this.held) { if (!this.curtain) this.campaign?.director?.hurry(); return; }
    const then = this.meantFor;
    if (then && (then.turn !== this.turn || then.mode.m !== this.mode.m)) return;
    if (this.sited) {
      if (this.everywhere) return;
      const foe = this.mode.m === 'skill' ? this.pick(x, y, FINGER / this.camera.zoom, (u) => this.hostile(u)) : null;
      this.follow = foe?.kind === 'unit' ? foe.id : 0;
      this.led = this.follow > 0;
      this.at = foe?.kind === 'unit' ? { x: foe.x, y: foe.y } : { x, y };
      this.publish();
      return;
    }
    if (this.mode.m !== 'none') { this.aimedOrder(x, y, false); return; }
    const own = this.ownUnits(), e = this.meant(x, y, own.length > 0);
    // One of the many that are chosen already: the group stays together, however often and long it is touched.
    if (e?.kind === 'unit' && this.selection.size > 1 && this.selection.has(e.id)) return;
    const chosen = !!e && e.kind !== 'resource' && e.owner === ME && (twice || e.kind === 'unit' || !this.serves(e, own));
    if (own.length > 0 && !chosen) this.smartOrder(x, y, false, e); else this.clickSelect(x, y, false, twice, e);
  }

  private readonly ground: Ground = {
    grip: (x, y) => {
      if (this.held || this.everywhere) return 'ground';
      if (this.sited) { const b = this.siteBox(); return x > b.x0 - CATCH && x < b.x1 + CATCH && y > b.y0 - CATCH && y < b.y1 + CATCH ? 'site' : 'ground'; }
      return this.mode.m === 'none' && this.lasso !== 'off' ? 'box' : 'ground';
    },
    blind: (x, y) => !this.held && this.blind(x, y),
    missed: (sx, sy) => { if (this.phase === 'playing' && !this.held && (this.sited || this.selection.size > 0)) this.miss = { ...this.camera.toWorld(sx, sy), at: performance.now() }; },
    still: () => { this.camera.hold(); this.meantFor = { mode: this.mode, turn: this.turn }; },
    tap: (x, y, twice) => this.tap(x, y, twice),
    hold: (sx, sy) => {
      if (this.held || this.mode.m !== 'none') return false;
      const { x, y } = this.camera.toWorld(sx, sy), e = this.meant(x, y, this.ownUnits().length > 0);
      // Only our own: a slow finger on an enemy still means the enemy.
      if (!e || e.kind === 'resource' || e.owner !== ME || (this.selection.size > 1 && this.selection.has(e.id))) return false;
      buzz();
      this.clickSelect(x, y, false, false, e);
      return true;
    },
    unhold: () => undefined,
    pan: (dx, dy) => { if (!this.held) this.camera.pull(-dx, -dy, true); },
    fling: (vx, vy) => this.camera.letGo(-vx, -vy),
    pinch: (k, x, y) => { if (!this.held) this.camera.pinch(k, x, y); },
    box: (x0, y0, x1, y1, done) => {
      const a = this.camera.toWorld(x0, y0);
      this.mouse.x = x1; this.mouse.y = y1;
      this.drag = { x: a.x, y: a.y, sx: x0, sy: y0 };
      if (!done) return;
      const ids = this.boxed(this.box()!);
      this.drag = null;
      // An empty box changes nothing, and the next drag may try again.
      if (ids.length === 0) return;
      this.audio.tap('pick');
      if (this.lasso === 'once') this.lasso = 'off';
      this.select(ids);
    },
    carry: (dx, dy, _x, _y, done) => {
      const { zoom } = this.camera;
      this.carrying = !done;
      this.follow = 0; this.led = false;
      if (this.at) this.at = { x: Math.max(0, Math.min(this.worldW, this.at.x + dx / zoom)), y: Math.max(0, Math.min(this.worldH, this.at.y + dy / zoom)) };
      if (done) this.publish();
    },
    drop: () => { this.drag = null; this.carrying = false; },
  };
  private readonly gestures = new Gestures(this.ground);

  /** Where the orders lead that the tactical pause holds back. */
  private drawWaiting(g: CanvasRenderingContext2D): void {
    const { camX, camY, scale } = this.view(), own = new Path2D(), foe = new Path2D();
    for (const { mark } of this.waiting) {
      if (!mark) continue;
      const { x, y, w, h, kind } = mark;
      const to = kind === 'attack' ? foe : own;
      if (w > 0) { to.rect(x + 2, y + 2, w - 4, h - 4); continue; }
      to.moveTo(x + 15, y); to.ellipse(x, y, 15, 10, 0, 0, Math.PI * 2);
      to.moveTo(x + 3, y); to.arc(x, y, 3, 0, Math.PI * 2);
    }
    g.save();
    g.setTransform(scale, 0, 0, scale, -camX * scale, -camY * scale);
    cased(g, own, '#7BE0A0', 2.5, 0.9);
    cased(g, foe, '#FF5A47', 2.5, 0.9);
    g.restore();
  }

  /** The buttons beside the ground, for whoever has neither wheel nor two fingers free. */
  zoomStep(closer: boolean): void { if (this.sight) this.camera.zoomBy(closer ? NOTCH ** 2 : NOTCH ** -2, this.camera.width / 2, this.camera.height / 2); }

  private trackMouse(e: MouseEvent): void {
    const r = this.canvas!.getBoundingClientRect();
    this.mouse.x = Math.max(0, Math.min(r.width, e.clientX - r.left));
    this.mouse.y = Math.max(0, Math.min(r.height, e.clientY - r.top));
    this.mouse.clientX = e.clientX;
    this.mouse.clientY = e.clientY;
    this.mouse.inside = true;
    this.mouse.zone = e.target === this.canvas || (e.target instanceof Element && e.target.closest('.topbar') && !e.target.closest('button')) ? EDGE : EDGE_PANEL;
  }

  /** Uses `code`, so hotkeys work with any keyboard layout and with a Chinese input method switched on. */
  private keyDown(e: KeyboardEvent): void {
    if (this.phase !== 'playing') return;
    if (e.code === 'F10' || e.code === 'Pause') { e.preventDefault(); this.togglePause(); return; }
    if (this.sight) { this.watchKey(e); return; }
    if (this.paused) { if (e.code === 'Escape') this.togglePause(); return; }
    if (this.held) {
      if (this.curtain) return;
      if (e.code === 'Escape') this.campaign?.director?.skipShots();
      else if (e.code === 'Space' && !e.repeat) this.campaign?.director?.hurry();
      if (e.code === 'Escape' || e.code === 'Space') e.preventDefault();
      return;
    }
    const digit = /^Digit([1-9])$/.exec(e.code);
    if (digit) {
      e.preventDefault();
      this.controlGroup(Number(digit[1]) - 1, e.ctrlKey || e.metaKey, e.shiftKey);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'F1') { e.preventDefault(); this.nextIdleWorker(); return; }
    if (e.code === 'Space') { e.preventDefault(); if (this.alert.last > 0) this.centerOn(this.alert.x, this.alert.y); else this.centerOnBase(); return; }
    if (e.code === 'Escape' && this.picking) { this.closeBranches(); return; }
    if (e.code === 'Escape') { this.cancel(); this.publish(); return; }
    if (e.code === 'KeyV' && this.campaign) { e.preventDefault(); if (!e.repeat) this.pullLever(); return; }
    if (e.code === 'KeyN' && this.log) { e.preventDefault(); if (!e.repeat) this.toggleHeadLines(); return; }
    if (e.code === 'KeyC' && this.snap.crowd?.some((s) => s.side === 'ally')) { e.preventDefault(); if (!e.repeat) this.callAlly(); return; }
    if (e.code === 'KeyU') { e.preventDefault(); if (!e.repeat) this.aimUltimate(); return; }
    if (e.code === 'KeyI' && this.sim.traits) { e.preventDefault(); if (e.repeat) return; if (e.shiftKey) this.showBranches(); else this.useBranch(); return; }
    // A hotkey on the current command card wins; otherwise WASD and the arrows scroll.
    const key = e.code.startsWith('Key') ? e.code.slice(3) : '';
    const button = key ? this.commands().find((b) => b?.hotkey === key) : undefined;
    if (button) {
      e.preventDefault();
      if (!e.repeat || button.action.a === 'train') this.act(button.locked ? { a: 'locked', why: button.locked } : button.action);
      return;
    }
    if (/^(Arrow(Left|Right|Up|Down)|Key[WASD])$/.test(e.code)) { e.preventDefault(); this.keys.add(e.code); }
  }

  private watchKey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // A button that has the focus is pressed with the space bar.
    if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); this.toScene(); }
    else if (e.code === 'Escape') this.select([]);
    else if (e.code === 'KeyN' && this.log) { e.preventDefault(); if (!e.repeat) this.toggleHeadLines(); }
    else if (/^(Arrow(Left|Right|Up|Down)|Key[WASD])$/.test(e.code)) { e.preventDefault(); this.keys.add(e.code); }
  }

  private controlGroup(n: number, assign: boolean, add: boolean): void {
    if (assign) {
      this.groups[n] = [...this.selection].filter((id) => this.sim.entity(id)?.owner === ME);
      this.audio.click();
      this.publish();
      return;
    }
    const alive = this.groups[n].filter((id) => this.sim.entity(id));
    if (alive.length === 0) return;
    const now = performance.now();
    if (this.lastGroup.n === n && now - this.lastGroup.at < 400) {
      const e = this.sim.entity(alive[0])!;
      this.centerOn(e.x, e.y);
    }
    this.lastGroup = { n, at: now };
    this.select(alive, add);
  }

  recallGroup(n: number): void { this.controlGroup(n, false, false); }
  storeGroup(n: number): void {
    if (this.ownUnits().length === 0) return;
    buzz();
    this.notice = { text: t('已存入編隊 {0}', n + 1), until: performance.now() + 1400 };
    this.controlGroup(n, true, false);
  }

  // ---- minimap -----------------------------------------------------------------------------

  /** Left button moves the camera (or aims an armed command), right button sends the selection. */
  minimapPointer(fx: number, fy: number, button: 0 | 2, first: boolean, queued: boolean): void {
    if (this.phase !== 'playing' || (this.paused && !this.sight) || this.held) return;
    const x = Math.max(0, Math.min(1, fx)) * this.worldW, y = Math.max(0, Math.min(1, fy)) * this.worldH;
    if (button === 2) {
      const units = this.ids();
      if (!first || units.length === 0) return;
      this.feedback(x, y, 'move');
      this.issue({ c: 'move', player: ME, units, x, y, queued });
      return;
    }
    if (this.sited && this.mode.m !== 'build') { this.follow = 0; this.led = false; if (!this.everywhere) this.at = { x, y }; }
    else if (first && (this.mode.m === 'amove' || this.mode.m === 'move' || this.mode.m === 'patrol' || this.mode.m === 'ultimate' || this.mode.m === 'power' || this.mode.m === 'call')) { this.aimedOrder(x, y, queued); return; }
    this.centerOn(x, y);
  }

  /** The minimap has the pixels of the display, never fewer than it is drawn in. True when that has emptied it. */
  private sizeMinimap(): boolean {
    const c = this.minimap;
    if (!c) return false;
    const k = Math.max(1, (c.clientWidth * Math.min(2, devicePixelRatio)) / MINIMAP.w), w = Math.round(MINIMAP.w * k), h = Math.round(MINIMAP.h * k);
    if (c.width === w && c.height === h) return false;
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    this.miniTerrain = null;
    return true;
  }

  private drawMinimap(now: number): void {
    const c = this.minimap;
    if (!c) return;
    const g = c.getContext('2d')!;
    const { w, h } = MINIMAP, { width: pw, height: ph } = c;
    if (!this.miniTerrain) {
      this.miniTerrain = document.createElement('canvas');
      this.miniTerrain.width = pw;
      this.miniTerrain.height = ph;
      const mg = this.miniTerrain.getContext('2d')!;
      mg.imageSmoothingQuality = 'high';
      mg.drawImage(this.stage?.plate ?? this.renderer.terrain, 0, 0, pw, ph);
      mg.fillStyle = this.stage ? 'rgba(14,18,30,0.22)' : 'rgba(27,31,35,0.42)';
      mg.fillRect(0, 0, pw, ph);
    }
    g.setTransform(pw / w, 0, 0, ph / h, 0, 0);
    const sx = w / this.worldW, sy = h / this.worldH;
    const sim = this.seen, { slots, crowded } = this, color = (owner: number): string => SIDE_COLOR[slots[owner]];
    g.imageSmoothingEnabled = false;
    g.drawImage(this.miniTerrain, 0, 0, w, h);
    const fog = sim.fog[ME];
    for (const r of sim.resources.values()) {
      g.fillStyle = r.res === 'data' ? (r.rich ? '#F1D27A' : '#7FC4EE') : '#A6DB5E';
      g.fillRect(Math.round(r.tx * TILE * sx), Math.round(r.ty * TILE * sy), Math.ceil(r.w * TILE * sx) - 1, Math.max(2, Math.ceil(r.h * TILE * sy) - 1));
    }
    if (!this.sight) this.renderer.fog.drawTo(g, w, h);
    // Among four a dark edge keeps the colours apart from the ground and from each other.
    const block = (tx: number, ty: number, bw: number, bh: number): void => {
      const x = Math.round(tx * TILE * sx), y = Math.round(ty * TILE * sy), dx = Math.ceil(bw * TILE * sx), dy = Math.ceil(bh * TILE * sy), fill = g.fillStyle;
      if (crowded) { g.fillStyle = '#0B0F12'; g.fillRect(x - 1, y - 1, dx + 2, dy + 2); g.fillStyle = fill; }
      g.fillRect(x, y, dx, dy);
    };
    // The halls of four sides have the shape of their side as well: who cannot tell the colours apart tells these.
    const hall = (owner: number, tx: number, ty: number, w0: number, h0: number): void => { if (crowded) badge(g, slots[owner], (tx + w0 / 2) * TILE * sx, (ty + h0 / 2) * TILE * sy, 7); };
    for (const gh of fog.ghosts.values()) {
      g.fillStyle = color(gh.owner);
      block(gh.tx, gh.ty, gh.w, gh.h);
      if (BUILDINGS[gh.type].role === 'hall') hall(gh.owner, gh.tx, gh.ty, gh.w, gh.h);
    }
    for (const b of sim.buildings.values()) {
      if (!this.sight && sim.foes(b.owner, ME)) continue;
      g.fillStyle = color(b.owner);
      block(b.tx, b.ty, b.w, b.h);
      if (BUILDINGS[b.type].role === 'hall') hall(b.owner, b.tx, b.ty, b.w, b.h);
    }
    for (const u of sim.units.values()) {
      if (!sim.canSee(ME, u)) continue;
      g.fillStyle = this.selection.has(u.id) ? '#FFFFFF' : color(u.owner);
      g.fillRect(Math.round(u.x * sx) - 1, Math.round(u.y * sy) - 1, 3, 3);
    }
    if (sim.truce) {
      const late = (sim.truce.until - sim.tick) * DT < LATE;
      for (const [x, y, dx, dy] of sim.truce.across ? [[w / 2 - 1, 0, 2, h], [0, h / 2 - 1, w, 2]] : [[w / 2 - 1, 0, 2, h]]) {
        g.fillStyle = '#0B0F12'; g.fillRect(x - 1, y - 1, dx + 2, dy + 2);
        g.fillStyle = late ? '#FFC46B' : '#63F0E6'; g.fillRect(x, y, dx, dy);
      }
    }
    // The whole river blinks before the flood, and its crest is seen on its way.
    if (sim.flood) {
      const row = crestRow(sim.flood, sim.tick);
      g.lineWidth = 6; g.strokeStyle = '#6FF0FF'; g.globalAlpha = row === null ? 0.35 + 0.4 * Math.abs(Math.sin(now / 180)) : 0.55;
      g.beginPath(); for (let y = 0; y <= this.worldH; y += TILE) g.lineTo(midOf(y) * sx, y * sy); g.stroke(); g.globalAlpha = 1;
      if (row !== null) { g.fillStyle = '#FFFFFF'; g.fillRect(midOf(row) * sx - 6, row * sy - 2, 12, 4); }
    }
    for (const c of sim.cracks) if (fog.visibleAt(c.x, c.y)) { g.strokeStyle = DANGER; g.lineWidth = 2; g.beginPath(); g.arc(c.x * sx, c.y * sy, 5 + Math.floor((now / 160) % 2) * 2, 0, Math.PI * 2); g.stroke(); }
    for (const f of sim.ultimates) {
      if (f.k === 'enkf' || (sim.foes(f.owner, ME) && !fog.visibleAt(f.x, f.y))) continue;
      g.strokeStyle = { darcy: '#2EC4B6', wave: '#FFC93C', thm: '#FF5A2A', drop: '#C6F26A' }[f.k];
      g.lineWidth = 2;
      g.beginPath(); g.arc(f.x * sx, f.y * sy, 6 + Math.floor((now / 200) % 3) * 2, 0, Math.PI * 2); g.stroke();
    }
    if (sim.traits) for (const a of sim.traits.powers) {
      if (sim.foes(a.owner, ME) && !fog.visibleAt(a.x, a.y)) continue;
      g.strokeStyle = color(a.owner);
      g.lineWidth = 2;
      g.beginPath(); g.arc(a.x * sx, a.y * sy, 6 + Math.floor((now / 200) % 3) * 2, 0, Math.PI * 2); g.stroke();
    }
    if (this.phase === 'playing' && this.campaign?.director && !this.held) markMinimap(g, this.campaign.director.play.beacons(), w, h, now);
    const { mark } = this;
    if (mark && !this.lesson && !this.curtain) {
      const r = 5 + Math.floor((now / 300) % 2);
      g.strokeStyle = '#FFE27A';
      g.lineWidth = 2;
      g.strokeRect(Math.round(mark.x * sx) - r, Math.round(mark.y * sy) - r, r * 2, r * 2);
    }
    if (now - this.called.at < 6000) { g.strokeStyle = SIDE_COLOR[ALLY]; g.lineWidth = 2; g.beginPath(); g.arc(this.called.x * sx, this.called.y * sy, 5 + Math.floor((now / 250) % 3) * 2, 0, Math.PI * 2); g.stroke(); }
    if (this.alert.until > now) {
      const k = ((now / 500) % 1);
      g.strokeStyle = '#FF5A47';
      g.lineWidth = 2;
      g.strokeRect(this.alert.x * sx - 14 * (1 - k), this.alert.y * sy - 14 * (1 - k), 28 * (1 - k), 28 * (1 - k));
    }
    g.strokeStyle = '#F2EFE9';
    g.lineWidth = 1;
    g.strokeRect(Math.round(this.camX * sx) + 0.5, Math.round(this.camY * sy) + 0.5, Math.round(this.camera.w * sx) - 1, Math.round(this.camera.h * sy) - 1);
  }
}
