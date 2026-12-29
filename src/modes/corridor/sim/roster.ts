import type { FactionId } from '../../../data';

/** The heroes in the order of their numbers. Names, sentences and perks as the player reads them are in ../words.ts. */
export const HERO_IDS = ['eos', 'zhou', 'null', 'mist', 'lin', 'shen', 'mesh', 'pinn', 'lurker', 'tide'] as const;
export type HeroId = (typeof HERO_IDS)[number];
export const WHO = { eos: 0, zhou: 1, null: 2, mist: 3, lin: 4, shen: 5, mesh: 6, pinn: 7, lurker: 8, tide: 9 } as const;

export type Role = 'vanguard' | 'control' | 'skirmisher' | 'marksman' | 'support';

/** What a skill is for, as the computer players see it. */
export type Use =
  | 'line' // hits what stands on the way
  | 'area' // hits a place after a moment
  | 'cone' // hits what is close in front
  | 'around' // hits whoever stands around the hero
  | 'engage' // carries the hero to somebody
  | 'escape' // carries the hero away, or makes it safe
  | 'guard' // makes the hero or a friend harder to hurt
  | 'mend' // heals at a place
  | 'boost' // makes the next seconds stronger
  | 'field' // a place that is good for friends and bad for others
  | 'rescue'; // saves the whole side

/** How the way to aim is drawn: a strip from the hero, a circle at a distance, a ring, a fan, or around the hero. */
export type Aim = 'line' | 'circle' | 'ring' | 'cone' | 'self' | 'dash' | 'bar';

export interface Skill {
  cd: number; cost: number; aim: Aim; use: Use;
  /** How far it reaches, and how wide it is (radius, or half the width of a strip; for a fan half its angle). */
  range: number; size: number;
  /** Seconds in which the hero prepares it, then seconds until it takes effect at its place. */
  wind: number; delay: number;
  damage: number;
  /** Px per second, for what flies. */
  speed: number;
}
export interface Hero {
  id: HeroId; faction: FactionId; role: Role;
  hp: number; armor: number; speed: number;
  /** Plain attack: damage, reach, seconds between two; px per second of the shot, 0 strikes by hand. */
  hit: number; reach: number; every: number; shot: number;
  skills: readonly [Skill, Skill, Skill, Skill];
}

const s = (aim: Aim, use: Use, cd: number, cost: number, range: number, size: number, wind: number, delay: number, damage: number, speed = 0): Skill => ({ aim, use, cd, cost, range, size, wind, delay, damage, speed });

export const ROSTER: readonly Hero[] = [
  {
    id: 'eos', faction: 'analyticals', role: 'control', hp: 610, armor: 18, speed: 118, hit: 30, reach: 205, every: 1.05, shot: 620,
    skills: [s('line', 'line', 5, 16, 330, 12, 0.16, 0, 80, 640), s('bar', 'field', 12, 26, 260, 88, 0.14, 0.2, 26), s('circle', 'area', 9, 24, 300, 66, 0.16, 0.62, 62), s('circle', 'area', 52, 40, 340, 158, 0.25, 0.95, 165)],
  },
  {
    id: 'zhou', faction: 'numerics', role: 'vanguard', hp: 815, armor: 36, speed: 124, hit: 38, reach: 52, every: 0.95, shot: 0,
    skills: [s('line', 'engage', 11, 20, 300, 15, 0.24, 0, 58, 700), s('self', 'guard', 13, 22, 0, 105, 0.05, 0, 42), s('dash', 'engage', 11, 22, 200, 26, 0.1, 0, 70), s('self', 'around', 50, 40, 0, 160, 0.12, 0.42, 162)],
  },
  {
    id: 'null', faction: 'agents', role: 'skirmisher', hp: 735, armor: 38, speed: 140, hit: 50, reach: 62, every: 0.82, shot: 0,
    skills: [s('dash', 'engage', 6, 14, 140, 20, 0.03, 0, 40), s('self', 'escape', 15, 20, 0, 80, 0.02, 0, 60), s('cone', 'cone', 9, 20, 172, 0.52, 0.16, 0.12, 68), s('circle', 'engage', 46, 40, 250, 145, 0.2, 0.25, 46)],
  },
  {
    id: 'mist', faction: 'stochastics', role: 'control', hp: 585, armor: 18, speed: 126, hit: 31, reach: 190, every: 1, shot: 600,
    skills: [s('cone', 'line', 5, 15, 275, 0.2, 0.14, 0, 40, 600), s('circle', 'field', 15, 26, 220, 112, 0.1, 0, 0), s('circle', 'area', 10, 22, 285, 74, 0.14, 0.55, 60), s('circle', 'area', 50, 40, 320, 200, 0.25, 0.7, 94)],
  },
  {
    id: 'lin', faction: 'analyticals', role: 'marksman', hp: 510, armor: 14, speed: 120, hit: 27, reach: 216, every: 0.96, shot: 760,
    skills: [s('line', 'line', 7, 18, 440, 10, 0.34, 0, 64, 1080), s('circle', 'field', 16, 24, 260, 118, 0.12, 0.2, 0), s('dash', 'escape', 12, 16, 128, 18, 0.02, 0, 0), s('line', 'line', 52, 40, 1900, 48, 0.6, 0, 138, 920)],
  },
  {
    id: 'shen', faction: 'stochastics', role: 'support', hp: 540, armor: 20, speed: 126, hit: 27, reach: 200, every: 1.05, shot: 600,
    skills: [s('line', 'line', 6, 16, 325, 17, 0.14, 0, 46, 560), s('circle', 'mend', 13, 28, 250, 96, 0.12, 0, 10.5), s('ring', 'area', 11, 22, 285, 96, 0.14, 0.52, 54), s('self', 'rescue', 62, 40, 0, 0, 0.1, 0, 0)],
  },
  {
    id: 'mesh', faction: 'numerics', role: 'marksman', hp: 575, armor: 22, speed: 108, hit: 36, reach: 216, every: 1.15, shot: 680,
    skills: [s('circle', 'area', 6, 18, 420, 58, 0.18, 0.82, 78), s('self', 'boost', 14, 20, 0, 0, 0.02, 0, 0), s('cone', 'cone', 12, 18, 130, 0.62, 0.08, 0.05, 48), s('circle', 'area', 48, 40, 460, 112, 0.3, 0.8, 110)],
  },
  {
    id: 'pinn', faction: 'agents', role: 'vanguard', hp: 835, armor: 46, speed: 124, hit: 42, reach: 60, every: 0.95, shot: 0,
    skills: [s('line', 'cone', 8, 18, 158, 25, 0.1, 0.24, 69), s('self', 'guard', 12, 24, 220, 0, 0.05, 0, 0), s('circle', 'engage', 12, 22, 225, 84, 0.06, 0, 65), s('self', 'guard', 50, 40, 0, 152, 0.1, 0, 0)],
  },
  {
    id: 'lurker', faction: 'stochastics', role: 'skirmisher', hp: 845, armor: 42, speed: 140, hit: 60, reach: 60, every: 0.88, shot: 0,
    skills: [s('cone', 'cone', 6, 16, 138, 0.42, 0.12, 0.1, 84), s('self', 'escape', 14, 22, 0, 72, 0.05, 0, 48), s('circle', 'field', 8, 14, 170, 36, 0.08, 0.5, 44), s('circle', 'engage', 46, 40, 330, 70, 0.22, 0, 142)],
  },
  {
    id: 'tide', faction: 'analyticals', role: 'control', hp: 630, armor: 25, speed: 120, hit: 32, reach: 195, every: 1.05, shot: 600,
    skills: [s('line', 'line', 8, 20, 265, 50, 0.16, 0, 52, 400), s('circle', 'area', 11, 24, 280, 106, 0.12, 0.85, 60), s('line', 'field', 13, 18, 270, 32, 0.08, 0, 0), s('circle', 'area', 52, 40, 310, 152, 0.2, 0.5, 66)],
  },
];

/** Highest level, the one at which R opens, and those at which a card may be chosen. */
export const TOP = 12, OPENS = 3;
export const cardAt = (level: number): boolean => level > 1 && level % 2 === 1;

/** Cards for everybody, after the four of each hero (one to a skill). */
export const COMMON = ['storage', 'conduct', 'recharge', 'gradient', 'confine', 'yield', 'pump', 'relief'] as const;
export type CommonId = (typeof COMMON)[number];
/** Cards have numbers: 0 to 3 are the hero's own, from 4 on the common ones. */
export const CARDS = 4 + COMMON.length;
