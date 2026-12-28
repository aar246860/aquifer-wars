import { t, type Key } from '../../i18n';
import type { Line } from '../cast';

/** Shorthand for the scripts: who says it, and in what mood. */
const by = (who: Line['who']) => (text: Key, mood?: Line['mood'], voice?: string): Line => ({ who, text: t(text), ...(mood ? { mood } : {}), ...(voice ? { voice } : {}) });
export const lin = by('lin'), eos = by('eos'), zhou = by('zhou'), mist = by('mist'), nul = by('null');
/** The fog, once it has given its name. */
export const shen = (text: Key): Line => ({ who: 'mist', text: t(text), known: true });
