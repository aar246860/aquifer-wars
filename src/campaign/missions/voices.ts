import type { Line } from '../cast';

/** Shorthand for the scripts: who says it, and in what mood. */
const by = (who: Line['who']) => (text: string, mood?: Line['mood'], voice?: string): Line => ({ who, text, ...(mood ? { mood } : {}), ...(voice ? { voice } : {}) });
export const lin = by('lin'), eos = by('eos'), zhou = by('zhou'), mist = by('mist'), nul = by('null');
/** The fog, once it has given its name. */
export const shen = (text: string): Line => ({ who: 'mist', text, known: true });
