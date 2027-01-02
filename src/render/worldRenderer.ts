import { SIDE_BAR, SIDE_COLOR, STEP_BACK, pickedMarks, sideMarks, slotsOf, type Marked } from './sideMarks';
import { TRUCE_GLOW, TruceFx } from './truceFx';
import { AIRBORNE, AQUIFER, BUILDINGS, CFL, DARCY, FISSURE, OOD, SQUAD, SUBSIDENCE, THM, ULTIMATES, UNITS, type BuildingType, type FactionId } from '../data';
import { TICK_RATE, TILE } from '../engine/constants';
import { wrapAngle } from '../engine/movement';
import type { Sim } from '../engine/sim';
import { rooted, type Building, type Entity, type Notice, type PlayerId, type Projectile, type Unit, type Wall } from '../engine/types';
import { FlatSites } from './construct/flat';
import { BranchFx, GLOW, HUE } from './branchFx';
import type { Effects } from './effects';
import { hoverRing, strikeRing, type Feel } from './feel';
import { FogLayer } from './fogLayer';
import { boundingBox, calibrationRing, calibrationRings, calibrationZone, glitch, oodBox, oodBoxRect, oodTag } from './agentFx';
import { buildingFrame, isMined, isRunning } from './activity';
import { FieldLayer } from './fieldLayer';
import { HeadLayer } from './headLayer';
import { pulseNodes, type Pt } from './fields';
import { cased, cellBlock, concentricRings, drawFlowNet, drawdownRipples, imageWellOutline, placeNet, projectionAreas, sawtooth, siegeMesh, type Ram, type WallNet } from './groundFx';
import type { Sprite } from './mesh';
import { kitOf } from './stage2/kits';
import type { Stage } from './stage2/stage';
import { GUARD_FRAMES, NODE_FRAMES } from './agentModels';
import { AUGER_DOWN, PROBE_COMPUTE, PROBE_LOADED } from './models';
import { buildingSprite, buildingParts, imageWellSprite, resourceSprite, rim, silhouette, unitSprite, wallSprite } from './sprites';
import type { MapId } from '../map/mapData';
import { drawCurrent } from './river';
import { TAG, layoutTags, type Rect } from './statusTags';
import type { Gate } from '../engine/ground';
import { drawFlood } from './flood';
import { drawCrack, drawHollow, drawSink, dryness } from './subsidence';
import { Fog } from '../map/fog';
import { renderTerrain } from './terrain';
import { assimilating, hotspots } from '../engine/stochastics';
import { solverRuns } from '../engine/ultimates';
import { CorrelationLayer, contourRing, drawAssimilation, drawHotspots, noiseFog, outline } from './stochasticFx';
import { markable } from '../engine/skills';
import { drawLinks, drawMark, markLeft, targets } from './markFx';
import { aimPreview, drawStrike, type Aim } from './strikeFx';
import { drawBraid, drawTide } from './streamFx';
import { clipToSight, drawUltimate, isLocal, landingSpots, solverMark, ultimateArea, type LocalUltimate } from './ultimateFx';

export interface Placement { type: BuildingType; tx: number; ty: number; problem: Notice | null }

/** What the player is doing right now. The renderer reads it and never writes to it. */
export interface View {
  /** Upper left corner and size of the view in the world, and screen pixels per px of the world. */
  camX: number; camY: number; w: number; h: number; scale: number;
  player: PlayerId;
  /** Somebody who watches and plays neither side: sees what both sides see, order lines included. */
  all?: boolean;
  selection: ReadonlySet<number>;
  /** Unit, building or well under the pointer. */
  hover: number;
  /** The well or node that the panel shows. */
  resource?: number;
  /** Whoever would be selected if the button were let go now. */
  boxed?: ReadonlySet<number>;
  /** Answers to clicks and orders. */
  feel?: Feel;
  /** Selection box, in the world. */
  drag: { x0: number; y0: number; x1: number; y1: number } | null;
  /** The box is drawn by a finger, which hides part of it. */
  bold?: boolean;
  placing: Placement | null;
  /** Wall preview: tiles to outline. */
  casting: { x: number; y: number; tiles: { tx: number; ty: number }[]; inRange: boolean } | null;
  /** Aim of a skill. */
  aiming?: Aim | null;
  /** Aim of the ultimate; `known` is false over unexplored ground. */
  striking: { x: number; y: number; known: boolean; /** Tiles; only for the power of a branch. */ radius?: number } | null;
}

const ACCENT: Record<FactionId, string> = { analyticals: '#2EC4B6', numerics: '#E07A22', agents: '#84CC16', stochastics: '#A873D6' };
const LIGHT: Record<FactionId, string> = { analyticals: '#9FF5EC', numerics: '#FFB45C', agents: '#C6F26A', stochastics: '#6EE7B7' };
const INK = '#0D1013';
/** Ring around wells and nodes, which belong to nobody. */
const WELL_RING = '#CFE9F7';

const terrainCache = new Map<MapId, HTMLCanvasElement>();

/** Where somebody stands who builds this right now. */
function handOn(sim: Sim, b: Building): readonly [number, number] | null {
  for (const u of sim.units.values()) { const o = u.orders[0]; if (o?.t === 'construct' && o.target === b.id && !u.moving && sim.gap(u, b) <= 10) return [u.x, u.y]; }
  return null;
}

export class WorldRenderer {
  readonly terrain: HTMLCanvasElement;
  readonly fog: FogLayer;
  readonly fields = new FieldLayer();
  private readonly correlation = new CorrelationLayer();
  private readonly heads: HeadLayer;
  readonly truce = new TruceFx();
  /** Place of every player in `SIDE_COLOR`. */
  private readonly slots: readonly number[];
  private readonly branches = new BranchFx();
  /** Lines of equal head, where the match computes them. */
  showHeads = true;
  /** Ground projections on or off; the browser tests compare a frame with and without them. */
  showFields = true;
  /** The lit picture below this one, where there is one: takes ground marks and the sprites it knows. */
  stage: Stage | null = null;
  private time = 0;
  /** Building sites where there is no lit picture. */
  private flat: FlatSites | null = null;
  private calm = false;
  /** How far this picture lies between two ticks. */
  private alpha = 1;
  /** Flow nets by wall id, placed when the wall is first seen. */
  private readonly nets = new Map<number, WallNet>();

  constructor(sim: Sim) {
    const { id, w, h } = sim.layout;
    this.fog = new FogLayer(w, h);
    this.heads = new HeadLayer(w, h);
    this.slots = slotsOf(sim, 0);
    if (!terrainCache.has(id)) terrainCache.set(id, renderTerrain(sim.layout));
    this.terrain = terrainCache.get(id)!;
  }

  /** Which colours somebody wears: the first are those of whoever plays, or of the first side for whoever watches. */
  private sideOf(view: View, owner: PlayerId): number { return view.all ? owner : this.slots[owner]; }
  private ringColor(view: View, owner: PlayerId): string { return !view.all && owner === view.player ? '#8DFFB8' : SIDE_COLOR[this.sideOf(view, owner)]; }

  /** Who gets a mark on the ground, by side: emptied and filled again for every picture. */
  private readonly marked: Marked[][] = SIDE_COLOR.map(() => []);
  private readonly chosen: Marked[][] = SIDE_COLOR.map(() => []);
  private readonly ghosts: Marked[][] = SIDE_COLOR.map(() => []);
  private readonly all: Entity[] = [];
  /** Pictures left in which an ultimate is drawn that nobody has cast: the card learns its brushes behind the curtain, and the first real one does not stall. */
  rehearse = 0;
  private readonly clay = new WeakMap<Gate, number>();

  render(g: CanvasRenderingContext2D, sim: Sim, view: View, fx: Effects, alpha: number, dt: number): void {
    this.time += dt;
    this.alpha = alpha;
    const { w, h, player, scale } = view, whole = (v: number): number => Math.round(v * scale) / scale;
    const { stage } = this, shake = fx.shake > 0.3 ? fx.shake : 0, [sx, sy] = stage ? stage.offset : [(Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake];
    const camX = whole(view.camX + sx);
    const camY = whole(view.camY + sy);
    // Between whole scales, unsmoothed pixels would come out unevenly wide.
    g.imageSmoothingEnabled = !Number.isInteger(scale);
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (stage) g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    else { g.fillStyle = '#090B0D'; g.fillRect(0, 0, g.canvas.width, g.canvas.height); }
    g.setTransform(scale, 0, 0, scale, -camX * scale, -camY * scale);
    /** Everything that lies on the ground goes here. */
    const ground = stage?.begin(camX, camY, g.canvas.width / scale, g.canvas.height / scale, scale, g.canvas.width, g.canvas.height) ?? g;
    if (!stage) g.drawImage(this.terrain, 0, 0);
    const now = sim.tick - 1 + alpha, still = this.calm = view.feel?.calm ?? false;
    if (sim.layout.id === 'river' && !stage) drawCurrent(ground, sim.layout, this.time, camY, h);
    const dry = sim.restless ? sim.gates.map((gate) => {
      // Whoever sees the clay sees how dry it is, and remembers it.
      const [cx, cy] = gate.lens, seen = view.all || sim.fog[player].visibleAt(cx * TILE, cy * TILE), k = seen ? dryness(gate.wells.map((w) => w.head)) : this.clay.get(gate) ?? 0;
      this.clay.set(gate, k);
      return { lens: gate.lens, k };
    }).filter((d) => d.k > 0) : [];
    if (stage) stage.dry = dry; else for (const d of dry) drawHollow(ground, d.lens, d.k);
    if (sim.flood) drawFlood(ground, sim.flood, sim.layout.bridges, now, this.time, camY, h, still, !stage);
    for (const c of sim.cracks) if (sim.fog[player].visibleAt(c.x, c.y)) drawCrack(ground, c, now, still, !stage);
    if (!stage) for (const s of sim.sinks) if (sim.fog[player].visibleAt(s.x, s.y)) drawSink(ground, s, now, sim.resources.has(s.id));
    if (stage) stage.water(sim, player, !!view.all, this.heads, this.showHeads, dt);
    this.heads.draw(ground, sim, player, scale, this.showHeads, !!view.all, !!stage);
    if (this.showFields) this.correlation.draw(ground, sim, player, camX, camY, w, h, scale);
    if (!stage) fx.drawGround(g);

    const onScreen = (x: number, y: number, m: number): boolean => x > camX - m && x < camX + w + m && y > camY - m && y < camY + h + m;
    const fog = sim.fog[player];
    const px = (u: Unit): number => u.px + (u.x - u.px) * alpha;
    const py = (u: Unit): number => u.py + (u.y - u.py) * alpha;

    const units: Unit[] = [];
    for (const u of sim.units.values()) if (onScreen(u.x, u.y, 60) && sim.canSee(player, u)) units.push(u);
    const buildings: Building[] = [];
    for (const b of sim.buildings.values()) if (onScreen(b.x, b.y, 120) && sim.canSee(player, b)) buildings.push(b);

    const walls = sim.walls.filter((k) => k.owner === player || k.tiles.some((t) => fog.at(t.tx, t.ty) === 2));
    for (const id of this.nets.keys()) if (!sim.walls.some((k) => k.id === id)) this.nets.delete(id);
    for (const k of walls) if (!this.nets.has(k.id)) this.nets.set(k.id, placeNet(sim, k, this.time));
    if (this.showFields) {
      const occupants = units.map((u) => ({ x: px(u), y: py(u), r: u.r }));
      const DEPLOY = 36;
      const rams = units.filter((u) => UNITS[u.type].siege && (u.mode === 'siege' || u.modeTimer > 0)).map((u) => ({
        u, x: px(u), y: py(u), k: u.mode === 'siege' ? 1 : u.mode === 'deploying' ? 1 - u.modeTimer / DEPLOY : u.modeTimer / DEPLOY,
      }));
      const guards = units.filter((u) => UNITS[u.type].calibration).map((u) => ({ x: px(u), y: py(u), r: UNITS[u.type].calibration! * TILE, chosen: view.selection.has(u.id) }));
      // Its lines run across the whole map. Only the caster sees them: they would give away every well it knows.
      const looking = sim.ultimates.find((f) => f.k === 'enkf' && (view.all || f.owner === player));
      const effects = sim.ultimates.filter(isLocal).filter((f) => { const a = ultimateArea(f); return a.x1 > camX && a.x0 < camX + w && a.y1 > camY && a.y0 < camY + h; });
      if (this.rehearse > 0) { this.rehearse--; effects.push({ k: 'darcy', id: -1, owner: player, x: camX + w / 2, y: camY + h / 2, at: sim.tick - 24 } as LocalUltimate); }
      const solving = units.filter((u) => UNITS[u.type].siege && solverRuns(sim, u.owner));
      const areas = [
        ...(looking ? [{ x0: camX, y0: camY, x1: camX + w, y1: camY + h }] : []),
        ...effects.map(ultimateArea),
        ...solving.map((u) => ({ x0: px(u) - 40, y0: py(u) - 40, x1: px(u) + 40, y1: py(u) + 40 })),
        ...projectionAreas(sim, rams, walls.map((k) => this.nets.get(k.id)!)),
        ...guards.map(({ x, y, r }) => ({ x0: x - r - 4, y0: y - r - 4, x1: x + r + 4, y1: y + r + 4 })),
      ];
      this.fields.draw(ground, camX, camY, w, h, scale, areas, occupants, (f) => {
        if (looking?.k === 'enkf') drawAssimilation(f, sim, looking, sim.tick - 1 + alpha, this.time, camX, camY, w, h);
        for (const e of effects) {
          // The stage has a wave of its own, with water in it.
          if (stage && e.k === 'wave') continue;
          f.save();
          if (e.owner !== player) clipToSight(f, e, fog);
          drawUltimate(f, e, sim.tick - 1 + alpha, this.time);
          f.restore();
        }
        for (const u of solving) solverMark(f, px(u), py(u), u.r, this.time);
        calibrationRings(f, guards.filter((c) => !c.chosen), this.time);
        for (const { x, y, r } of guards.filter((c) => c.chosen)) calibrationRing(f, x, y, r, this.time);
        this.projections(f, sim, rams, walls);
      });
      if (!stage) fx.drawImpacts(g);
      for (const p of sim.projectiles) if (p.kind === 'arty' && fog.visibleAt(p.x, p.y)) this.pulse(ground, p, (p.age - 1 + alpha) / p.life, false);
    }
    this.groundMarks(ground, sim, view, units, buildings, px, py);
    if (sim.traits) {
      this.branches.ground(ground, sim, units, buildings, player, !!view.all, now, this.time, !stage);
      if (stage) {
        for (const b of buildings) { const id = sim.traits.stages[b.owner].branch; if (id && b.done && BUILDINGS[b.type].role === 'hall') stage.glow(b.x, b.y - 20, 60, 260, GLOW[id], 1.1 + 0.3 * Math.sin(this.time * 1.7)); }
        for (const a of sim.traits.powers) if (view.all || a.owner === player || fog.visibleAt(a.x, a.y)) stage.glow(a.x, a.y, 50, sim.traits.spec(a).radius * TILE * 1.7, GLOW[sim.traits.stages[a.owner].branch!], 1.7 + 0.5 * Math.sin(this.time * 7));
      }
    }
    // Marks, and the one that would get a mark now. `units` holds nobody the viewer cannot see.
    const here = new Set(units), spot = (o: Unit): [number, number] => [px(o), py(o)], shown = (o: Unit): boolean => here.has(o);
    const prey = view.aiming?.kind === 'graph' && view.aiming.ready ? markable(sim, player, view.aiming.x, view.aiming.y) : null;
    const marks = [...units.filter((u) => u.mark).map((u) => ({ u, owner: u.mark!.owner })), ...(prey ? [{ u: prey, owner: player }] : [])].map(({ u, owner }) => ({ u, near: targets(sim, u, owner, shown), ours: view.all ? owner === 0 : !sim.foes(owner, player) }));
    for (const { u, near, ours } of marks) drawMark(ground, u, near, spot, markLeft(u, sim.tick - 1 + alpha), ours, this.time);
    for (const s of sim.strikes) if (s.k !== 'graph' && onScreen(s.x, s.y, 340)) ({ karst: drawStrike, tide: drawTide, braid: drawBraid })[s.k](ground, s, sim.tick - 1 + alpha, view.all ? s.owner === 0 : !sim.foes(s.owner, player), view.all || s.owner === player ? null : fog);

    // Y-sorted sprites
    const items: { y: number; draw: () => void }[] = [];
    for (const r of sim.resources.values()) {
      // The veil of the lit picture does not cut through things: a well is there as a whole or not at all.
      if (stage && !view.all && ![0, 1, 2, 3].some((i) => fog.at(r.tx + (i % 2) * (r.w - 1), r.ty + (i >> 1) * (r.h - 1)) !== Fog.UNEXPLORED)) continue;
      if (!onScreen(r.x, r.y, 60) || (r.res === 'compute' && r.extractor && sim.buildings.has(r.extractor) && sim.canSee(player, sim.buildings.get(r.extractor)!))) continue;
      items.push({ y: r.y, draw: () => { if (!stage?.resource(r, sim.knownHead(player, r))) stamp(g, resourceSprite(r.res, sim.knownHead(player, r) / AQUIFER.full, r.rich), r.x, r.y); } });
    }
    for (const b of buildings) items.push({ y: b.y, draw: () => {
      // The lit picture has built what a second stage adds; the drawn one has lines for it.
      const stood = stage && sim.traits && b.done && BUILDINGS[b.type].role === 'hall' ? sim.traits.stages[b.owner].branch : null, side = this.sideOf(view, b.owner);
      if (stage && stood) stage.crown(b, stood, this.branches.done(sim, b.owner), true, side);
      this.building(g, sim, b, fx, view.feel?.rim(b.id) ?? 0, side);
      if (stage && stood) stage.crown(b, stood, this.branches.done(sim, b.owner), false, side); else if (sim.traits) this.branches.hall(g, sim, b, this.time);
    } });
    for (const ghost of fog.ghosts.values()) {
      if (fog.rectVisible(ghost.tx, ghost.ty, ghost.w, ghost.h)) continue;
      const x = (ghost.tx + ghost.w / 2) * TILE, y = (ghost.ty + ghost.h / 2) * TILE;
      if (onScreen(x, y, 120)) items.push({ y, draw: () => { if (!stage?.memory(ghost.type, x, y)) stamp(g, buildingSprite(ghost.type), x, y); } });
    }
    for (const u of units) items.push({ y: py(u), draw: () => this.unit(g, sim, u, px(u), py(u), alpha, fx, view.feel?.rim(u.id) ?? 0, this.sideOf(view, u.owner)) });
    for (const wall of walls) {
      const left = (wall.until - sim.tick) / 24, image = this.nets.get(wall.id)?.image;
      if (stage && image && this.showFields) items.push({ y: image[1], draw: () => stage.image(image[0], image[1]) });
      for (const t of wall.tiles) {
        const x = (t.tx + 0.5) * TILE, y = (t.ty + 0.5) * TILE;
        if (wall.owner !== player && !fog.visibleAt(x, y)) continue;
        items.push({ y, draw: () => {
          if (stage?.wall(x, y, wall.hp / wall.maxHp, left < 1.5 && Math.floor(this.time * 10) % 2 ? 0.45 : 1)) return;
          g.globalAlpha = left < 1.5 && Math.floor(this.time * 10) % 2 ? 0.45 : 1;
          stamp(g, wallSprite(wall.hp / wall.maxHp), x, y);
          g.globalAlpha = 1;
        } });
      }
    }
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();

    const { placing } = view, planned = !!placing && !!stage?.plan(placing.type, placing.tx * TILE + BUILDINGS[placing.type].w * 16, placing.ty * TILE + BUILDINGS[placing.type].h * 16, placing.problem === null);
    for (const { u, near, ours } of marks) if (stage) stage.links(...spot(u), near.map(spot), ours); else drawLinks(g, u, near, spot, ours, this.time);
    if (!view.all) this.fog.update(fog, performance.now());
    if (stage) stage.end(sim, player, alpha, view.all ? null : this.fog.veil);
    else { this.flat?.remains(g, sim, player, !!view.all, (type) => buildingParts(type, 0)); this.projectiles(g, sim, view, alpha); fx.drawAir(g); }
    if (sim.traits) this.branches.air(g, sim, player, !!view.all, now);
    // The barrier is known to everybody, so no fog covers it.
    const barrier = (): void => { this.truce.draw(g, sim, now, this.time, dt, { x: camX, y: camY, w, h }, still, stage ? (x, y, late, power) => { stage.glow(x, y, 22, 190, late ? TRUCE_GLOW.late : TRUCE_GLOW.calm, power); } : null); };
    if (stage) barrier();
    const bars = this.bars(g, sim, view, units, buildings, px, py);

    // The lit picture has drawn its own.
    if (!view.all && !stage) this.fog.draw(g, 0, 0);
    if (!stage) barrier();

    const tags = this.statusTags(g, units, bars, px, py);
    const taken = [...bars, ...tags];
    if (!view.all && sim.players[player].faction === 'stochastics') drawHotspots(g, hotspots(sim, player).filter((s) => onScreen(s.tx * TILE, s.ty * TILE, 40)), taken, this.time);
    fx.drawOverlay(g, taken, [
      ...units.map((u) => ({ x: px(u) - u.r - 8, y: py(u) - u.r - 10, w: u.r * 2 + 16, h: u.r * 2 + 18 })),
      ...buildings.map((b) => ({ x: b.tx * TILE, y: b.ty * TILE - 34, w: b.w * TILE, h: b.h * TILE + 40 })),
    ]);
    view.feel?.draw(g);
    if (placing) this.placement(g, sim, view, placing, planned);
    if (view.casting) this.castPreview(g, view.casting);
    if (view.aiming) aimPreview(g, prey ? { ...view.aiming, x: px(prey), y: py(prey) } : view.aiming);
    if (view.striking) this.strikePreview(g, sim.players[player].faction, view.striking, sim.traits?.stages[player].branch ? HUE[sim.traits.stages[player].branch!][0] : undefined);
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (view.drag) {
      const x0 = (view.drag.x0 - camX) * scale, y0 = (view.drag.y0 - camY) * scale, x1 = (view.drag.x1 - camX) * scale, y1 = (view.drag.y1 - camY) * scale;
      const x = Math.min(x0, x1), y = Math.min(y0, y1), dw = Math.abs(x1 - x0), dh = Math.abs(y1 - y0);
      g.fillStyle = view.bold ? 'rgba(123,224,160,0.16)' : 'rgba(123,224,160,0.10)';
      g.fillRect(x, y, dw, dh);
      if (view.bold) {
        const line = 2 * Math.max(1, g.canvas.width / Math.max(1, g.canvas.clientWidth)), arm = Math.min(dw, dh, line * 12) / 2, box = new Path2D(), ends = new Path2D();
        box.rect(x, y, dw, dh);
        for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + dw, y, -1, 1], [x + dw, y + dh, -1, -1], [x, y + dh, 1, -1]]) { ends.moveTo(cx + sx * arm, cy); ends.lineTo(cx, cy); ends.lineTo(cx, cy + sy * arm); }
        cased(g, box, '#7BE0A0', line, 1);
        cased(g, ends, '#F4FFF8', line * 1.6, 1);
        return;
      }
      g.strokeStyle = '#7BE0A0';
      g.lineWidth = 1;
      g.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(dw), Math.round(dh));
    }
  }

  // ---- ground layer ------------------------------------------------------------------------

  /** What the two theories draw on the ground: siege meshes, flow nets and image wells. */
  private projections(g: CanvasRenderingContext2D, sim: Sim, rams: readonly Ram[], walls: Wall[]): void {
    siegeMesh(g, sim, rams, this.time);
    for (const k of walls) drawFlowNet(g, this.nets.get(k.id)!, this.time, (k.until - sim.tick) / 24);
    for (const k of walls) {
      const [x, y] = this.nets.get(k.id)!.image, s = imageWellSprite();
      if (!this.stage) {
        g.globalAlpha = 0.85;
        g.drawImage(s.image, Math.round(x) - s.half, Math.round(y) - s.half);
        g.globalAlpha = 1;
      }
      imageWellOutline(g, x, y);
    }
  }

  private groundMarks(g: CanvasRenderingContext2D, sim: Sim, view: View, units: Unit[], buildings: Building[], px: (u: Unit) => number, py: (u: Unit) => number): void {
    for (const r of sim.resources.values()) {
      // In the lit picture the ground itself shows how far the water has gone down.
      if (!this.stage && r.res === 'data' && isMined(sim, r) && sim.fog[view.player].rectVisible(r.tx, r.ty, r.w, r.h)) drawdownRipples(g, r, this.time);
    }
    for (const u of units) if (u.mode === 'implicit') cellBlock(g, px(u), py(u));
    for (const id of new Set([view.hover, view.resource ?? 0])) {
      const r = sim.resources.get(id);
      if (!r) continue;
      if (id !== view.resource) { hoverRing(g, r, r.x, r.y, WELL_RING); continue; }
      const pulse = view.feel?.pulse(id), size = pulse?.size ?? 1;
      g.save();
      g.translate(r.x, r.y); g.scale(size, size); g.translate(-r.x, -r.y);
      frame(g, r.tx * TILE - 4, r.ty * TILE - 4, r.w * TILE + 8, r.h * TILE + 8, 12, pulse?.white ? '#FFFFFF' : WELL_RING);
      g.restore();
    }
    if ([...view.selection].some((id) => { const e = sim.units.get(id); return e?.owner === view.player && UNITS[e.type].ood; })) this.calibrationZones(g, sim, view.player);
    for (const id of view.selection) {
      const e = sim.entity(id);
      if (!e || !sim.canSee(view.player, e)) continue;
      const own = view.all || e.owner === view.player;
      const x = e.kind === 'unit' ? px(e) : e.x, y = e.kind === 'unit' ? py(e) : e.y;
      if (e.kind === 'unit' && UNITS[e.type].role === 'siege') {
        const siege = e.mode === 'siege';
        rangeCircle(g, x, y, sim.weapon(e).range * TILE + e.r, siege ? '#D9483B' : '#E07A22', siege ? 0.1 : 0.04);
        if (!siege) rangeCircle(g, x, y, UNITS[e.type].siege!.weapon.range * TILE + e.r, '#D9483B', 0);
      }
      if (e.kind === 'unit' && UNITS[e.type].burrow) rangeCircle(g, x, y, sim.weapon(e).range * TILE + e.r, e.mode === 'burrowed' ? '#6EE7B7' : '#A873D6', e.mode === 'burrowed' ? 0.08 : 0);
      const field = e.kind === 'building' ? BUILDINGS[e.type].field : undefined;
      if (field && e.kind === 'building') rangeCircle(g, x, y, field * TILE, ACCENT[BUILDINGS[e.type].faction], 0.12);
      const zone = e.kind === 'building' ? BUILDINGS[e.type].calibration : undefined;
      if (zone) calibrationZone(g, x, y, zone);
      if (own && e.kind === 'unit') this.orderLines(g, sim, e, x, y);
      if (own && e.kind === 'building' && e.rally) {
        dashed(g, '#2EC4B6', () => { g.moveTo(e.x, e.y); g.lineTo(e.rally!.x, e.rally!.y); });
        flag(g, e.rally.x, e.rally.y, '#2EC4B6');
      }
    }
    const ring = (e: Entity, a: number, color: string): void => {
      if (e.kind === 'unit' && UNITS[e.type].faction === 'agents') {
        boundingBox(g, px(e) - e.r - 9, py(e) - e.r - 9, e.r * 2 + 18, e.r * 2 + 18, color, a);
        return;
      }
      if (e.kind === 'unit' && UNITS[e.type].faction === 'stochastics') { contourRing(g, px(e), py(e) + 2, e.r + 7, color, a, e.id); return; }
      g.globalAlpha = a;
      if (e.kind === 'unit') frame(g, px(e) - e.r - 5, py(e) - e.r - 3, e.r * 2 + 10, e.r * 2 + 10, 8, color);
      else frame(g, e.tx * TILE - 4, e.ty * TILE - 4, e.w * TILE + 8, e.h * TILE + 8, 14, color);
      g.globalAlpha = 1;
    };
    const { feel } = view, { marked, chosen, ghosts, all } = this;
    for (let i = 0; i < SIDE_COLOR.length; i++) marked[i].length = chosen[i].length = ghosts[i].length = 0;
    all.length = 0;
    for (const b of buildings) all.push(b);
    for (const u of units) all.push(u);
    for (const e of all) {
      // A ring lies on the ground, and there is none under somebody in a hole. The outline tells the side.
      if (e.kind === 'unit' && !view.selection.has(e.id) && this.depth(sim, e, px(e), py(e)) > 5) continue;
      // Whoever is picked has the ring of the selection instead, which is thicker and brighter.
      (view.selection.has(e.id) || view.boxed?.has(e.id) ? chosen : marked)[this.sideOf(view, e.owner)].push({ e, x: e.kind === 'unit' ? px(e) : e.x, y: e.kind === 'unit' ? py(e) : e.y });
    }
    const fog = sim.fog[view.player];
    for (const m of fog.ghosts.values()) if (!fog.rectVisible(m.tx, m.ty, m.w, m.h)) ghosts[this.sideOf(view, m.owner as PlayerId)].push({ e: { kind: 'building', tx: m.tx, ty: m.ty, w: m.w, h: m.h }, x: 0, y: 0 });
    ghosts.forEach((all, side) => { sideMarks(g, all, side, 0.5); });
    for (let side = 0; side < SIDE_COLOR.length; side++) { sideMarks(g, marked[side], side, side === 0 && chosen[0].length > 0 ? STEP_BACK : undefined); pickedMarks(g, chosen[side], side); }
    for (const e of all) {
      const x = e.kind === 'unit' ? px(e) : e.x, y = e.kind === 'unit' ? py(e) : e.y, chosen = view.selection.has(e.id), picked = chosen ? 1 : view.boxed?.has(e.id) ? 0.7 : 0;
      const pulse = chosen ? feel?.pulse(e.id) : null, color = pulse?.white ? '#FFFFFF' : this.ringColor(view, e.owner), size = pulse?.size ?? 1, struck = feel?.struck(e.id) ?? null;
      // Only the ring springs, never the unit: in a crowd it would hide the others.
      if (size !== 1) { g.save(); g.translate(x, y); g.scale(size, size); g.translate(-x, -y); }
      if (e.kind === 'unit' && UNITS[e.type].faction === 'analyticals') concentricRings(g, e, x, y, sim.onFault(e), picked ? { color, alpha: picked } : null, this.time, SIDE_BAR.shield[this.sideOf(view, e.owner)]);
      else if (picked) ring(e, picked, color);
      if (size !== 1) g.restore();
      if (struck !== null) strikeRing(g, e, x, y, struck);
      else if (!picked && view.hover === e.id) hoverRing(g, e, x, y, this.ringColor(view, e.owner));
    }
  }

  /** Everywhere the player's black boxes stay in distribution. */
  private calibrationZones(g: CanvasRenderingContext2D, sim: Sim, player: PlayerId): void {
    for (const b of sim.buildings.values()) {
      const r = BUILDINGS[b.type].calibration;
      if (r && b.owner === player && b.done) calibrationZone(g, b.x, b.y, r);
    }
  }

  private orderLines(g: CanvasRenderingContext2D, sim: Sim, u: Unit, x: number, y: number): void {
    // One order needs no line; a Shift queue does.
    if (u.orders.length < 2 && u.orders[0]?.t !== 'patrol') return;
    const pts: [number, number][] = [];
    for (const o of u.orders) {
      if (o.t === 'move' || o.t === 'amove' || o.t === 'cast' || o.t === 'skill') pts.push([o.x, o.y]);
      else if (o.t === 'patrol') for (const p of o.pts) pts.push([p.x, p.y]);
      else if (o.t === 'build') pts.push([(o.tx + BUILDINGS[o.type].w / 2) * TILE, (o.ty + BUILDINGS[o.type].h / 2) * TILE]);
      else if (o.t !== 'hold') {
        const e = sim.entity(o.target) ?? sim.resources.get(o.target);
        if (e) pts.push([e.x, e.y]);
      }
    }
    dashed(g, '#7BE0A0', () => { g.moveTo(x, y); for (const [a, b] of pts) g.lineTo(a, b); });
    g.fillStyle = '#7BE0A0';
    for (const [a, b] of pts) g.fillRect(Math.round(a) - 2, Math.round(b) - 2, 5, 5);
  }

  // ---- entities ----------------------------------------------------------------------------

  private building(g: CanvasRenderingContext2D, sim: Sim, b: Building, fx: Effects, light: number, side: number): void {
    if (this.stage?.building(b, buildingFrame(b.type, this.time, isRunning(sim, b)), light, side, b.done ? null : handOn(sim, b))) return;
    const parts = buildingParts(b.type, buildingFrame(b.type, this.time, isRunning(sim, b)));
    if (fx.whiteout.has(b.id)) { for (const p of parts) g.drawImage(silhouette(p.image), Math.round(b.x) - p.half, Math.round(b.y) - p.half); return; }
    if ((this.flat ??= new FlatSites(fx, () => this.calm)).draw(g, b, this.time, parts, b.done ? null : handOn(sim, b))) return;
    // Both shadows first, so a moving part never shades the building it belongs to.
    for (const p of parts) g.drawImage(p.shadow, Math.round(b.x) - p.half, Math.round(b.y) - p.half);
    this.edge(g, BUILDINGS[b.type].faction, light, parts.map((p) => [p, b.x, b.y]));
    for (const p of parts) g.drawImage(p.image, Math.round(b.x) - p.half, Math.round(b.y) - p.half);
    if (b.queue.length > 0) this.workLight(g, b);
    if (b.hp < b.maxHp * 0.4) this.fire(g, b);
  }

  private workLight(g: CanvasRenderingContext2D, b: Building): void {
    if (Math.floor(this.time * 3) % 2) return;
    g.fillStyle = LIGHT[BUILDINGS[b.type].faction];
    g.fillRect(b.tx * TILE + 6, (b.ty + b.h) * TILE - 8, 4, 4);
    g.fillRect((b.tx + b.w) * TILE - 10, (b.ty + b.h) * TILE - 8, 4, 4);
  }

  private fire(g: CanvasRenderingContext2D, b: Building): void {
    for (let i = 0; i < 3; i++) {
      const fx = b.x + ((i * 37) % (b.w * 20)) - b.w * 9, fy = b.y - 8 + i * 9;
      for (let k = 0; k < 6; k++) {
        const t = (this.time * 1.6 + k / 6 + i * 0.3) % 1;
        const s = Math.round(8 * (1 - t));
        g.fillStyle = t < 0.3 ? '#FFC36B' : t < 0.6 ? '#D9483B' : '#3A3F44';
        g.fillRect(Math.round(fx + Math.sin(k * 5 + this.time * 4) * 4 - s / 2), Math.round(fy - t * 30), s, s);
      }
    }
  }

  /** Light along the edge of whatever has just been selected: white at first, then in the colour of the faction. */
  private edge(g: CanvasRenderingContext2D, faction: FactionId, light: number, parts: readonly (readonly [Sprite, number, number])[]): void {
    if (light <= 0) return;
    for (const [color, a] of [[LIGHT[faction], Math.min(1, light * 1.4)], ['#FFFFFF', light * light]] as const) {
      g.globalAlpha = a;
      for (const [s, x, y] of parts) g.drawImage(rim(s.image, color), Math.round(x) - s.half, Math.round(y) - s.half);
    }
    g.globalAlpha = 1;
  }

  /** Height above the ground of whoever has been thrown up, px of the world, and the share of the flight that is over. */
  private flight(u: Unit): { z: number; k: number } {
    if (u.air === 0) return { z: 0, k: 0 };
    const k = Math.max(0, Math.min(1, 1 - (u.air - this.alpha) / (AIRBORNE.time * 24)));
    return { z: 4 * k * (1 - k) * (UNITS[u.type].armor === 'heavy' ? 62 : 86), k };
  }

  /** How deep somebody sits in a hole, px: down at once, up again slowly. */
  /** How far below the ground it stands: whoever is in a hole is seen in it, however it got there. */
  private depth(sim: Sim, u: Unit, x: number, y: number): number {
    if (u.air > 0 || sim.sinks.length === 0) return 0;
    let deep = 0;
    for (const s of sim.sinks) {
      if (sim.resources.has(s.id) && Math.hypot((x - s.x), (y - s.y) * 1.6) < 46) continue;
      const left = (s.until - sim.tick + 1 - this.alpha) / TICK_RATE, open = Math.min(1, (SUBSIDENCE.duration - left) / FISSURE.fall) ** 2 * Math.min(1, Math.max(0, left / 1.6)), r = Math.hypot(x - s.x, y - s.y) / (FISSURE.radius * TILE), k = Math.max(0, Math.min(1, (1.04 - r) / 0.3));
      deep = Math.max(deep, 18 * open * k * k * (3 - 2 * k));
    }
    return deep < 1 ? 0 : deep;
  }

  private unit(g: CanvasRenderingContext2D, sim: Sim, u: Unit, x: number, y: number, alpha: number, fx: Effects, light: number, side: number): void {
    // In the air it tumbles once around.
    const air = this.flight(u), spin = air.k * Math.PI * 2 * (u.id % 2 ? 1 : -1);
    const facing = u.pfacing + wrapAngle(u.facing - u.pfacing) * alpha + spin;
    const turret = u.pturret + wrapAngle(u.turret - u.pturret) * alpha + spin;
    const alt = rooted(u) || (u.mode === 'burrowing' && u.modeTimer < 12) || (u.mode === 'surfacing' && u.modeTimer > 12) || u.mode === 'implicit' || (u.mode === 'deploying' && u.modeTimer < 18) || (u.mode === 'undeploying' && u.modeTimer > 18);
    const frames = this.frames(u, fx), leaving = u.squad ? (u.squad.until - sim.tick) / 24 : 0, unsure = !!u.squad && u.runaway === 0 && (leaving < SQUAD.dissolve || leaving > SQUAD.lifetime - 0.35), lost = u.ood > OOD.warn || u.runaway > 0;
    if (this.stage) {
      const d = UNITS[u.type], certain = d.faction === 'stochastics' && assimilating(sim, u.owner), shiver = u.runaway > 0 ? Math.sin(this.time * 47 + u.id) * 2 : 0;
      const float = u.type === 'theis' || u.type === 'blackbox' ? Math.sin(this.time * 2.6 + u.id) * 1.6 + 2.5 : u.type === 'upwind' && u.moving ? Math.abs(Math.sin((sim.tick + alpha) * 0.5 + u.id)) * 2 : 0;
      const tear = unsure ? 0.25 + 0.75 * (leaving < SQUAD.dissolve ? 1 - leaving / SQUAD.dissolve : 0.7) : lost ? (u.runaway > 0 ? 1 : Math.max(0.05, (u.ood - OOD.warn) / (OOD.max - OOD.warn))) : 0;
      if (this.stage.unit(sim, u, x + shiver, y, { facing, turret, alt, float, lift: air.z, sunk: this.depth(sim, u, x, y), body: frames.body, top: frames.turret, tear, certain, light, side, double: d.variance && u.mode !== 'burrowed' && !certain ? (sim.tick < u.resetUntil ? 5 : 3) : 0 })) {
        if (sim.tick < u.noisyUntil) noiseFog(g, u, x, y, this.time);
        if (u.exposed) this.exposure(g, u, x, y);
        if (lost && !unsure) oodBox(g, u, x, y, this.time, u.runaway > 0);
        this.heat(g, u, x, y);
        return;
      }
    }
    const body = unitSprite(u.type, 'body', alt, facing, frames.body), top = unitSprite(u.type, 'turret', alt, turret, frames.turret);
    const kick = fx.recoil.get(u.id) ?? 0, up = air.z * 0.7;
    if (up > 0) {
      for (const s of [top, body]) g.drawImage(s.shadow, Math.round(x) - s.half, Math.round(y) - s.half);
      for (const s of [body, top]) g.drawImage(s.image, Math.round(x) - s.half, Math.round(y - up) - s.half);
      return;
    }
    const back = kick > 0 && u.type !== 'mesh' ? 3 * Math.min(1, kick * 5) : 0;
    // Dividers and black boxes float; everything else walks or rolls.
    const float = u.type === 'theis' || u.type === 'blackbox' ? Math.round(Math.sin(this.time * 2.6 + u.id) * 1.6) + 2 : 0;
    const tx = x - Math.cos(turret) * back, ty = y - Math.sin(turret) * back;
    const bob = float ? float : u.moving && UNITS[u.type].armor === 'light' ? Math.round(Math.sin((sim.tick + alpha) * 0.9 + u.id)) : 0;
    if (fx.whiteout.has(u.id)) {
      g.drawImage(silhouette(body.image), Math.round(x) - body.half, Math.round(y) - body.half);
      g.drawImage(silhouette(top.image), Math.round(tx) - top.half, Math.round(ty) - top.half);
      return;
    }
    if (sim.tick < u.noisyUntil) noiseFog(g, u, x, y, this.time);
    if (UNITS[u.type].faction === 'stochastics') this.ensemble(g, sim, u, body, top, x, y, tx, ty - bob);
    g.drawImage(top.shadow, Math.round(tx) - top.half, Math.round(ty) - top.half);
    g.drawImage(body.shadow, Math.round(x) - body.half, Math.round(y) - body.half);
    this.edge(g, UNITS[u.type].faction, light, [[body, x, y - (u.type === 'blackbox' ? 0 : float)], [top, tx, ty - bob]]);
    if (unsure) {
      // Not quite there yet, or no longer: the prediction flickers and comes apart.
      const k = leaving < SQUAD.dissolve ? 1 - leaving / SQUAD.dissolve : 0.7;
      glitch(g, [body, top], x, y - bob, this.time + u.id, 0.25 + k * 0.75);
      if (Math.floor(this.time * (8 + k * 14) + u.id) % 3 === 0) {
        g.globalAlpha = 0.35 + k * 0.35;
        for (const s of [body, top]) g.drawImage(silhouette(s.image, UNITS[u.type].faction === 'stochastics' ? '#C79BFF' : '#C6F26A'), Math.round(x) - s.half, Math.round(y - bob) - s.half);
        g.globalAlpha = 1;
      }
      return;
    }
    if (lost) {
      const wild = u.runaway > 0, shiver = wild ? Math.round(Math.sin(this.time * 47 + u.id) * 2) : 0;
      glitch(g, [body, top], x + shiver, y - bob, this.time + u.id, wild ? 1 : (u.ood - OOD.warn) / (OOD.max - OOD.warn));
      oodBox(g, u, x, y, this.time, wild);
      return;
    }
    g.drawImage(body.image, Math.round(x) - body.half, Math.round(y - (u.type === 'blackbox' ? 0 : float)) - body.half);
    if (u.cargo && u.type !== 'probe') {
      const cx = Math.round(x - Math.cos(facing) * 9), cy = Math.round(y - Math.sin(facing) * 9) - 6;
      g.fillStyle = INK;
      g.fillRect(cx - 5, cy - 5, 10, 9);
      g.fillStyle = u.cargo.res === 'data' ? '#6FB4DE' : '#A6DB5E';
      g.fillRect(cx - 4, cy - 4, 8, 4);
      g.fillStyle = u.cargo.res === 'data' ? '#3E7295' : '#5F8D2C';
      g.fillRect(cx - 4, cy, 8, 3);
    }
    g.drawImage(top.image, Math.round(tx) - top.half, Math.round(ty - bob) - top.half);

    const order = u.orders[0]?.t;
    if ((order === 'construct' && !u.moving) && Math.floor(this.time * 14 + u.id) % 3 === 0) {
      g.fillStyle = '#FFE9A8';
      const a = turret, d = u.r + 8;
      g.fillRect(Math.round(x + Math.cos(a) * d + (Math.random() - 0.5) * 6), Math.round(y - 8 + Math.sin(a) * d + (Math.random() - 0.5) * 6), 3, 3);
    }
    this.heat(g, u, x, y);
  }

  private heat(g: CanvasRenderingContext2D, u: Unit, x: number, y: number): void {
    if (u.stun > 0) sawtooth(g, u, x, y, this.time, 1);
    else if (u.heat > CFL.warn) sawtooth(g, u, x, y, this.time, (u.heat - CFL.warn) / 90);
  }

  /** Found by a detector: its owner has to know. */
  private exposure(g: CanvasRenderingContext2D, u: Unit, x: number, y: number): void {
    contourRing(g, x, y + 2, u.r + 5, Math.floor(this.time * 6) % 2 ? '#FFC93C' : '#FF5A47', 0.95, u.id);
  }

  /** Loose doubles while its fate is uncertain; one sharp contour while the filter holds everybody together. */
  private ensemble(g: CanvasRenderingContext2D, sim: Sim, u: Unit, body: Sprite, top: Sprite, x: number, y: number, tx: number, ty: number): void {
    if (u.exposed) this.exposure(g, u, x, y);
    if (assimilating(sim, u.owner)) {
      for (const [s, a, b] of [[body, x, y], [top, tx, ty]] as const) g.drawImage(outline(s.image), Math.round(a) - s.half, Math.round(b) - s.half);
      return;
    }
    if (!UNITS[u.type].variance || u.mode === 'burrowed') return;
    const beat = Math.floor(this.time * 9 + u.id * 0.61), a = beat * 2.4, d = sim.tick < u.resetUntil ? 5 : 3;
    g.globalAlpha = 0.3;
    g.drawImage(top.image, Math.round(tx + Math.cos(a) * d) - top.half, Math.round(ty + Math.sin(a) * d) - top.half);
    g.globalAlpha = 1;
  }

  private frames(u: Unit, fx: Effects): { body: number; turret: number } {
    const o = u.orders[0];
    if (u.type === 'probe') {
      if (u.cargo) return { body: u.cargo.res === 'compute' ? PROBE_COMPUTE : PROBE_LOADED, turret: 0 };
      return { body: o?.t === 'gather' && o.phase === 'mine' ? 1 + (Math.floor(this.time * 8 + u.id) % 4) : 0, turret: 0 };
    }
    if (u.type === 'rover') {
      const boring = !u.moving && ((o?.t === 'gather' && o.phase === 'mine') || o?.t === 'construct' || o?.t === 'repair');
      return { body: 0, turret: boring ? AUGER_DOWN + (Math.floor(this.time * 14) % 4) : 0 };
    }
    if (u.type === 'karst') return { body: 0, turret: Math.floor(this.time * (u.moving || u.target ? 16 : 5)) % 3 };
    if (u.type === 'swarm') return { body: Math.floor(this.time * 6 + u.id) % 4, turret: 0 };
    if (u.type === 'crawler' || u.type === 'seed') return { body: u.moving ? 1 + (Math.floor(this.time * 12 + u.id) % 4) : 0, turret: 0 };
    if (u.type === 'tide' || u.type === 'braid') return { body: Math.floor(this.time * (u.target || u.abilityCd > 200 ? 12 : 6) + u.id) % 8, turret: 0 };
    if (u.type === 'graph') return { body: Math.floor(this.time * (u.target || u.abilityCd > 200 ? 14 : 6) + u.id) % NODE_FRAMES, turret: 0 };
    if (u.type === 'pinn') return { body: Math.floor(this.time * 7) % GUARD_FRAMES, turret: 0 };
    if (u.type === 'blackbox') return { body: 0, turret: u.ood > OOD.warn || u.runaway > 0 ? 1 : 0 };
    return { body: 0, turret: u.type === 'mesh' && fx.recoil.has(u.id) ? 1 : 0 };
  }

  private projectiles(g: CanvasRenderingContext2D, sim: Sim, view: View, alpha: number): void {
    const fog = sim.fog[view.player];
    for (const p of sim.projectiles) {
      if (!fog.visibleAt(p.x, p.y)) continue;
      const x = p.px + (p.x - p.px) * alpha, y = p.py + (p.y - p.py) * alpha;
      if (p.kind === 'arty') this.pulse(g, p, (p.age - 1 + alpha) / p.life, true);
      else {
        // Numerical transport: the value only ever sits in a cell, with upwind smearing behind it.
        const s = p.kind === 'shell' ? 8 : 5;
        const l = Math.hypot(p.x - p.px, p.y - p.py) || 1, dx = (p.x - p.px) / l, dy = (p.y - p.py) / l;
        for (let i = 3; i >= 0; i--) {
          const cx = Math.round((x - dx * i * s * 1.3) / s) * s, cy = Math.round((y - 9 - dy * i * s * 1.3) / s) * s;
          const k = s - i * (s / 5);
          g.fillStyle = INK;
          g.fillRect(cx - k / 2 - 1, cy - k / 2 - 1, k + 2, k + 2);
          g.fillStyle = ['#FFF0CF', '#FFB04A', '#EE7A1E', '#A8480F'][i];
          g.fillRect(cx - k / 2, cy - k / 2, k, k);
        }
      }
    }
  }

  /** Siege fire: a value handed from grid node to grid node. The trail lies on the ground, only the head flies over units. */
  private pulse(g: CanvasRenderingContext2D, p: Projectile, t: number, head: boolean): void {
    const nodes = pulseNodes(p.sx, p.sy, p.tx, p.ty);
    const at = Math.min(nodes.length - 1, Math.floor(Math.max(0, t) * nodes.length));
    const square = ([x, y]: Pt, s: number, color: string): void => {
      g.fillStyle = INK;
      g.fillRect(Math.round(x - s / 2) - 1, Math.round(y - s / 2) - 1, s + 2, s + 2);
      g.fillStyle = color;
      g.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
    };
    if (head) { square(nodes[at], 11, '#FFE9C4'); return; }
    const line = (from: number, color: string, width: number): void => {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      for (let i = Math.max(0, from); i <= at; i++) g.lineTo(nodes[i][0], nodes[i][1]);
      g.stroke();
    };
    line(0, 'rgba(20,24,27,0.5)', 4);
    line(0, 'rgba(255,138,43,0.6)', 1.5);
    line(at - 2, '#FFC070', 3.5);
    nodes.forEach((n, i) => { if (i !== at) square(n, i < at ? Math.max(5, 9 - (at - i) * 2) : 3, i < at ? '#FF9A3D' : '#C2560F'); });
  }

  // ---- bars --------------------------------------------------------------------------------

  private bars(g: CanvasRenderingContext2D, sim: Sim, view: View, units: Unit[], buildings: Building[], px: (u: Unit) => number, py: (u: Unit) => number): Rect[] {
    const drawn: Rect[] = [];
    for (const e of [...buildings, ...units] as Entity[]) {
      const hurt = e.hp < e.maxHp || (e.maxShield > 0 && e.shield < e.maxShield && sim.tick - e.lastCombat < 24 * 8);
      // Everybody who is selected shows shield and structure. What else there is to read comes up for one at a time.
      const chosen = view.selection.has(e.id), picked = view.hover === e.id || (chosen && view.selection.size === 1);
      const heat = e.kind === 'unit' && (e.heat > 0 || e.stun > 0);
      const drift = e.kind === 'unit' && (e.ood > 0 || e.runaway > 0);
      const special = e.kind === 'unit' && (e.recompile > 0 || e.delayed > 0 || e.squad !== null);
      // A soldier without a scratch carries a single thin line in the colour of the side: over the heads nothing hides it, however dense the crowd.
      const marked = e.kind === 'unit' && e.mark !== null;
      const whole = !hurt && !picked && !chosen && !heat && !drift && !special && !marked;
      if (whole && (e.kind !== 'unit' || UNITS[e.type].role === 'worker')) continue;
      // Units that come in crowds carry a smaller bar, so that the crowd stays visible.
      const small = e.kind === 'unit' && UNITS[e.type].bandwidth < 1;
      const w = e.kind === 'unit' ? (small ? 18 : Math.max(24, e.r * 2 + 6)) : e.w * TILE - 16;
      const x = Math.round((e.kind === 'unit' ? px(e) : e.x) - w / 2);
      let y = Math.round(e.kind === 'unit' ? py(e) - (this.stage && sim.traits && kitOf(sim.traits.stages[e.owner], e.type)?.top || (UNITS[e.type].role === 'siege' ? 46 : ['karst', 'graph', 'tide', 'braid'].includes(e.type) ? 44 : e.r + 24)) - this.flight(e).z * 0.7 + this.depth(sim, e, px(e), py(e)) : e.ty * TILE - 22);
      const top = y - 1;
      const bar = (k: number, color: string, height: number): void => {
        g.fillStyle = INK;
        g.fillRect(x - 1, y - 1, w + 2, height + 2);
        g.fillStyle = color;
        g.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, k))), height);
        y += height + 1;
      };
      const side = this.sideOf(view, e.owner);
      if (e.maxShield > 0 && !whole) bar(e.shield / e.maxShield, SIDE_BAR.shield[side], 2);
      const k = e.hp / e.maxHp;
      bar(k, SIDE_BAR.hp[side], small || whole ? 2 : 3);
      if (e.kind === 'unit') {
        const d = UNITS[e.type];
        if (heat) bar(e.stun > 0 ? 1 : e.heat / CFL.max, e.stun > 0 && Math.floor(this.time * 8) % 2 ? '#FFFFFF' : e.heat > CFL.warn && Math.floor(this.time * 5) % 2 ? '#FF5A47' : '#E07A22', 3);
        if (drift || (d.ood && picked)) bar(e.runaway > 0 ? 1 : e.ood / OOD.max, e.runaway > 0 && Math.floor(this.time * 8) % 2 ? '#FFFFFF' : e.ood > OOD.warn || e.runaway > 0 ? '#F59E0B' : '#84CC16', 3);
        if (d.wall && picked && (view.all || e.owner === view.player)) bar(e.energy / d.wall.maxEnergy, '#C59B27', 3);
        if (e.recompile > 0) {
          bar(e.recompile / (THM.recompile * 24), '#FF5A2A', 3);
          // Entry by entry, like the matrix that is being put together again.
          g.fillStyle = INK;
          for (let i = 4; i < w; i += 6) g.fillRect(x + i, y - 4, 2, 3);
        }
        if (e.squad) bar((e.squad.until - sim.tick) / (SQUAD.lifetime * 24), '#C6F26A', 2);
      }
      if (e.kind === 'unit' && e.air > 0) {
        // Two gold arrows upwards: hits count for more now.
        const p = new Path2D(), ax = x + w / 2, bob = Math.sin(this.time * 22) * 1.5;
        for (const d of [0, 6]) { p.moveTo(ax - 6, top - 4 - d + bob); p.lineTo(ax, top - 10 - d + bob); p.lineTo(ax + 6, top - 4 - d + bob); }
        g.lineJoin = 'miter'; g.strokeStyle = INK; g.lineWidth = 5.5; g.stroke(p); g.strokeStyle = '#FFD84A'; g.lineWidth = 2.5; g.stroke(p);
      }
      drawn.push({ x: x - 1, y: top, w: w + 2, h: y - top });
      if (e.kind === 'unit' && e.delayed > 0) drawn.push(this.delayGauge(g, x + w + 2, y, (2 * e.delayed) / (e.maxHp + e.maxShield)));
    }
    return drawn;
  }

  /** Damage still to come, standing upright beside the bars: full at half of the unit's life, gold from a quarter on. */
  private delayGauge(g: CanvasRenderingContext2D, x: number, bottom: number, share: number): Rect {
    const h = 16, w = 5, fill = Math.max(3, Math.round(h * Math.min(1, share))), y = bottom - h - 1;
    g.fillStyle = INK;
    g.fillRect(x - 1, y - 1, w + 2, h + 2);
    g.fillStyle = '#2EC4B6';
    g.fillRect(x, y + h - Math.min(fill, h / 2), w, Math.min(fill, h / 2));
    g.fillStyle = '#FFC93C';
    if (fill > h / 2) g.fillRect(x, y + h - fill, w, fill - h / 2);
    return { x: x - 1, y: y - 1, w: w + 2, h: h + 2 };
  }

  /** `OOD` labels, above every unit and bar. */
  private statusTags(g: CanvasRenderingContext2D, units: Unit[], bars: Rect[], px: (u: Unit) => number, py: (u: Unit) => number): Rect[] {
    const lost = units.filter((u) => u.ood > OOD.warn || u.runaway > 0);
    if (lost.length === 0) return [];
    const bodies = units.map((u) => ({ x: px(u) - u.r, y: py(u) - u.r - 6, w: u.r * 2, h: u.r * 2 + 6 }));
    const wanted = lost.map((u) => ({ id: u.id, box: oodBoxRect(u, px(u), py(u)), severity: u.runaway > 0 ? OOD.max + u.runaway : u.ood, wild: u.runaway > 0 }));
    const tags = layoutTags(wanted, bars, bodies);
    for (const t of tags) oodTag(g, t);
    return tags.map((t) => ({ x: t.x, y: t.y, ...TAG }));
  }

  // ---- previews ----------------------------------------------------------------------------

  /** `planned`: the building itself is in the lit picture already. */
  private placement(g: CanvasRenderingContext2D, sim: Sim, view: View, p: Placement, planned: boolean): void {
    const d = BUILDINGS[p.type];
    const accent = ACCENT[d.faction];
    if (d.faction === 'agents') this.calibrationZones(g, sim, view.player);
    if (d.calibration) calibrationZone(g, (p.tx + d.w / 2) * TILE, (p.ty + d.h / 2) * TILE, d.calibration);
    if (d.needsField || d.field) {
      for (const b of sim.buildings.values()) {
        const f = BUILDINGS[b.type].field;
        if (b.owner === view.player && b.done && f) rangeCircle(g, b.x, b.y, f * TILE, accent, 0.12);
      }
    }
    const x = p.tx * TILE, y = p.ty * TILE;
    const ok = p.problem === null;
    if (d.field) rangeCircle(g, x + d.w * 16, y + d.h * 16, d.field * TILE, '#F2EFE9', 0.05);
    const s = buildingSprite(p.type);
    g.globalAlpha = 0.72;
    if (!planned) g.drawImage(ok ? s.image : silhouette(s.image, '#D9483B'), x + d.w * 16 - s.half, y + d.h * 16 - s.half);
    for (let j = 0; j < d.h; j++) {
      for (let i = 0; i < d.w; i++) {
        const free = ok || (d.role !== 'extractor' && p.problem === 'badSite' && !sim.nav.isBlocked(p.tx + i, p.ty + j));
        g.globalAlpha = 0.3;
        g.fillStyle = free ? '#7BE0A0' : '#D9483B';
        g.fillRect(x + i * TILE + 1, y + j * TILE + 1, TILE - 2, TILE - 2);
      }
    }
    g.globalAlpha = 1;
    g.strokeStyle = ok ? accent : '#FF5A47';
    g.lineWidth = 2;
    g.strokeRect(x, y, d.w * TILE, d.h * TILE);
    if (d.role === 'extractor') {
      for (const r of sim.resources.values()) {
        if (r.res === 'compute' && !r.extractor && sim.fog[view.player].at(r.tx, r.ty) > 0) {
          g.strokeStyle = '#8FC24A';
          g.beginPath(); corners(g, r.tx * TILE - 6, r.ty * TILE - 6, r.w * TILE + 12, r.h * TILE + 12, 16); g.stroke();
        }
      }
    }
  }

  private strikePreview(g: CanvasRenderingContext2D, faction: FactionId, { x, y, known, radius }: NonNullable<View['striking']>, hue = ACCENT[faction]): void {
    if (radius) { rangeCircle(g, x, y, radius * TILE, known ? hue : '#FF5A47', 0.14); return; }
    const color = known ? ACCENT[faction] : '#FF5A47';
    if (faction === 'agents') for (const [sx, sy] of landingSpots(x, y)) boundingBox(g, sx - 15, sy - 15, 30, 30, color, 1);
    rangeCircle(g, x, y, ULTIMATES[faction].radius * TILE, color, 0.14);
    if (faction === 'analyticals') rangeCircle(g, x, y, DARCY.waveRadius * TILE, known ? '#FFC93C' : color, 0);
  }

  private castPreview(g: CanvasRenderingContext2D, c: NonNullable<View['casting']>): void {
    g.strokeStyle = c.inRange ? '#2EC4B6' : '#F1D27A';
    g.fillStyle = 'rgba(46,196,182,0.28)';
    g.lineWidth = 2;
    for (const t of c.tiles) {
      g.fillRect(t.tx * TILE + 2, t.ty * TILE + 2, TILE - 4, TILE - 4);
      g.strokeRect(t.tx * TILE + 2, t.ty * TILE + 2, TILE - 4, TILE - 4);
    }
  }
}

function stamp(g: CanvasRenderingContext2D, s: Sprite, x: number, y: number): void {
  const dx = Math.round(x) - s.half, dy = Math.round(y) - s.half;
  g.drawImage(s.shadow, dx, dy);
  g.drawImage(s.image, dx, dy);
}

function rangeCircle(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, fill: number): void {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  if (fill > 0) { g.globalAlpha = fill; g.fillStyle = color; g.fill(); }
  g.globalAlpha = 0.5;
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.stroke();
  g.globalAlpha = 0.95;
  g.strokeStyle = color;
  g.lineWidth = 2;
  g.setLineDash(fill > 0 ? [] : [6, 6]);
  g.stroke();
  g.setLineDash([]);
  g.globalAlpha = 1;
}

function dashed(g: CanvasRenderingContext2D, color: string, path: () => void): void {
  g.strokeStyle = color;
  g.lineWidth = 1;
  g.setLineDash([5, 5]);
  g.globalAlpha = 0.8;
  g.beginPath();
  path();
  g.stroke();
  g.setLineDash([]);
  g.globalAlpha = 1;
}

function flag(g: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  const fx = Math.round(x), fy = Math.round(y);
  g.fillStyle = INK;
  g.fillRect(fx - 2, fy - 21, 4, 22);
  g.fillRect(fx, fy - 21, 15, 11);
  g.fillStyle = color;
  g.fillRect(fx + 2, fy - 19, 11, 7);
}

/** Four corners with a dark casing. */
function frame(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, l: number, color: string): void {
  for (const [ink, width] of [[INK, 5], [color, 2.5]] as const) {
    g.strokeStyle = ink;
    g.lineWidth = width;
    g.beginPath();
    corners(g, x, y, w, h, l);
    g.stroke();
  }
}

function corners(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, l: number): void {
  for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
    g.moveTo(cx + sx * l, cy);
    g.lineTo(cx, cy);
    g.lineTo(cx, cy + sy * l);
  }
}

