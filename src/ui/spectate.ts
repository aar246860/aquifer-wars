import { createAi, STYLES, type AiPlayer } from '../ai';
import { MAP_H, MAP_W } from '../engine/constants';
import type { Sim } from '../engine/sim';
import type { PlayerId, Resource } from '../engine/types';
import { FogMap } from '../map/fog';
import type { MatchSetup } from './setup';
import { t } from '../i18n';

/** The two sides of a match that nobody plays. */
export const SIDE = [t('陣營 A'), t('陣營 B')] as const;
export const SPEEDS = [1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];

/** The second computer draws from a seed of its own, as in scripts/balance.mjs: the same seed gives the same match there and here. */
const SECOND_SEED = 1000;

/** Both computers, in the order in which they decide. */
export const bothPlayers = ({ faction, opponent, difficulty }: MatchSetup, seed: number): [AiPlayer, AiPlayer] =>
  [createAi(faction, 0, seed, STYLES[difficulty]), createAi(opponent, 1, seed + SECOND_SEED, STYLES[difficulty])];

/**
 * The same match, seen without fog. What the two sides know stays as it is, because their computers decide by it: only whoever
 * draws, sounds or picks gets this view. It holds no state of its own and follows every tick.
 */
export function allSeeing(sim: Sim): Sim {
  const open = (): FogMap => { const f = new FogMap(); f.reveal(0, 0, MAP_W + MAP_H); return f; }, fog: [FogMap, FogMap] = [open(), open()];
  return Object.create(sim, {
    fog: { value: fog },
    canSee: { value: () => true },
    knownHead: { value: (_: PlayerId, r: Resource): number => r.head },
  }) as Sim;
}

/** A device without a mouse. It gets the drawn picture: the lit one takes memory and data that a phone may not have. */
export const handheld = (): boolean => typeof matchMedia === 'function' && matchMedia('not all and (any-pointer: fine)').matches;
