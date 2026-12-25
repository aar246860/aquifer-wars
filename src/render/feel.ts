import { UNITS } from '../data';
import { TILE } from '../engine/constants';
import type { Entity, Resource } from '../engine/types';
import { cased } from './groundFx';

type G = CanvasRenderingContext2D;
export type PingKind = 'move' | 'attack' | 'gather' | 'rally';

/** Seconds. All of them are over before the next click of a quick hand. */
export const PULSE = 0.1, RIM = 0.115, STRIKE = 0.25, PING = 0.3;
const PING_COLOR: Record<PingKind, string> = { move: '#7BE0A0', attack: '#FF5A47', gather: '#5BF0E2', rally: '#5BF0E2' };
const TAU = Math.PI * 2;

/** Size of the selection ring `t` seconds after the click: out by a quarter, back a little too far, and shut. */
export function pulseSize(t: number): number {
  const k = t / PULSE;
  if (k < 0 || k >= 1) return 1;
  if (k < 0.35) return 1 + 0.26 * Math.sin((k / 0.35) * (Math.PI / 2));
  if (k < 0.8) return 1.26 - 0.32 * ((k - 0.35) / 0.45);
  return 0.94 + 0.06 * ((k - 0.8) / 0.2);
}

/** Light of the red ring around a target, 0-1: two flashes, the second one dies away. */
export function strikeLight(t: number): number {
  if (t < 0 || t >= STRIKE) return 0;
  return t < 0.08 ? 1 : t < 0.13 ? 0 : 1 - ((t - 0.13) / (STRIKE - 0.13)) ** 2;
}

/**
 * What the picture answers to the hand: rings that lock, a flash along the edge, a sight on the ground.
 * It has the clock of the user. A blow that freezes the picture, a pause or a match at four times the speed does not touch it.
 */
export class Feel {
  /** Seconds since the click, by id. */
  private readonly picks = new Map<number, number>();
  private readonly strikes = new Map<number, number>();
  private pings: { x: number; y: number; kind: PingKind; t: number }[] = [];
  /** Whoever asks for less motion: nothing changes its size and nothing blinks. */
  calm = false;

  /** New ones begin below zero: their first picture shows them from the start, however long the frame before it took. */
  pick(id: number): void { this.picks.set(id, -1); }
  strike(id: number): void { this.strikes.set(id, -1); }
  ping(x: number, y: number, kind: PingKind): void {
    this.pings.push({ x, y, kind, t: -1 });
    if (this.pings.length > 12) this.pings.shift();
  }
  clear(): void { this.picks.clear(); this.strikes.clear(); this.pings = []; }

  update(dt: number): void {
    const on = (t: number): number => (t < 0 ? 0 : t + dt);
    for (const [map, end] of [[this.picks, Math.max(PULSE, RIM)], [this.strikes, STRIKE]] as const) {
      for (const [id, t] of map) { const n = on(t); if (n >= end) map.delete(id); else map.set(id, n); }
    }
    for (const p of this.pings) p.t = on(p.t);
    this.pings = this.pings.filter((p) => p.t < PING);
  }

  /** The ring of whoever has just been selected: its size, and whether it is still white. Null once it is an ordinary ring. */
  pulse(id: number): { size: number; white: boolean } | null {
    const t = this.picks.get(id);
    return t === undefined || t >= PULSE ? null : { size: this.calm ? 1 : pulseSize(Math.max(0, t)), white: t < 0.06 };
  }
  /** Light along the edge of whoever has just been selected, 0-1. */
  rim(id: number): number {
    const t = this.picks.get(id);
    return t === undefined || t >= RIM ? 0 : 1 - (Math.max(0, t) / RIM) ** 2;
  }
  /** Red light around a target, 0-1; null when there is none, so that nothing else is drawn in the dark between the flashes. */
  struck(id: number): number | null {
    const t = this.strikes.get(id);
    return t === undefined ? null : this.calm ? 1 : strikeLight(Math.max(0, t));
  }

  /** Sights closing in on the places that orders were given for. Above the fog: one may send somebody into it. */
  draw(g: G): void {
    for (const p of this.pings) {
      const k = Math.min(1, Math.max(0, p.t) / PING), near = this.calm ? 0.7 : 1 - (1 - k) ** 2.2, light = k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35, color = PING_COLOR[p.kind];
      const ring = (r: number): Path2D => { const q = new Path2D(); q.ellipse(p.x, p.y, r, r * 0.8, 0, 0, TAU); return q; };
      cased(g, ring(27 - 20 * near), color, 3, light, 0.8);
      cased(g, ring(Math.max(3, 17 - 16 * near)), color, 1.5, light * 0.75, 0.6);
      const cross = new Path2D(), d = 33 - 21 * near;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { cross.moveTo(p.x + dx * d, p.y + dy * d * 0.8); cross.lineTo(p.x + dx * (d - 10), p.y + dy * (d - 10) * 0.8); }
      cased(g, cross, color, 3.5, light, 0.8);
    }
  }
}

/** The outline on the ground that belongs to a thing: a circle under a unit, a frame around what is built or drilled. */
export function footprint(e: Entity | Resource, x: number, y: number, room: number): Path2D {
  const p = new Path2D();
  if (e.kind === 'unit') p.arc(x, y + 2, e.r + 5 + room, 0, TAU);
  else p.roundRect(e.tx * TILE - 3 - room, e.ty * TILE - 3 - room, e.w * TILE + 6 + room * 2, e.h * TILE + 6 + room * 2, 7);
  return p;
}

/** Under the pointer: thin and dashed. It says that a click would find this. */
export function hoverRing(g: G, e: Entity | Resource, x: number, y: number, color: string): void {
  // Outside of whatever a side draws around its units anyway: the shield of the one, the shards of the other.
  const p = footprint(e, x, y, e.kind === 'unit' ? { analyticals: 9, agents: 8, numerics: 3, stochastics: 3 }[UNITS[e.type].faction] : 2);
  cased(g, p, '#14181B', 3.5, 0.6, 0);
  g.setLineDash([6, 4]);
  cased(g, p, color, 2, 0.9, 0);
  g.setLineDash([]);
}

/** An order to attack has found its target. */
export function strikeRing(g: G, e: Entity, x: number, y: number, light: number): void {
  if (light <= 0) return;
  const p = footprint(e, x, y, 4);
  g.globalAlpha = 0.34 * light;
  g.fillStyle = '#FF2A1A';
  g.fill(p);
  cased(g, p, '#FF3B2A', 4, light, 0.8);
}
