import type { FactionId } from '../data';
import type { PlayerId } from '../engine/types';
import { EASY_AI, STANDARD_AI, type AiPlayer, type AiStyle } from './ai';
import { AgentsAI } from './agents';
import { AnalyticalAI } from './analyticals';
import { NumericsAI } from './numerics';
import { StochasticsAI } from './stochastics';

export { EASY_AI, STANDARD_AI, type AiPhase, type AiPlayer, type AiStyle } from './ai';

const PLAYERS = { analyticals: AnalyticalAI, numerics: NumericsAI, agents: AgentsAI, stochastics: StochasticsAI } as const;

export type Difficulty = 'easy' | 'standard';
export const STYLES: Record<Difficulty, AiStyle> = { easy: EASY_AI, standard: STANDARD_AI };

/** The computer opponent that plays a faction. */
export const createAi = (faction: FactionId, me: PlayerId, seed: number, style: AiStyle = STANDARD_AI): AiPlayer => new PLAYERS[faction](me, seed, style);
