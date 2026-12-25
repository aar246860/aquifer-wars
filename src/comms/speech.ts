import type { FactionId } from '../data';
import { LAUNCH, LAUNCH_ID, SCRIPTS, paged, type Script } from './lines';
import type { Rank } from './machine';

/**
 * The words that are recorded, which are not the words on the screen: every faction speaks in its own way, the
 * caption stays Chinese. Only the tests and scripts/voices.mjs read this file; the game knows a line by its name.
 * Whoever changes a `speechScript` has to record the line again (tests/voices.test.ts compares it with the recording).
 */
export interface VoicedLine { id: string; subtitle: string; speechScript: string; direction: string }

const SPEECH: Record<FactionId, Record<string, readonly [speechScript: string, direction: string]>> = {
  analyticals: {
    'line-ready-1': ['Theis senti, vel akvora.', 'calm, reporting for duty'],
    launch: ['Darsi lagna… resona fluxar!', 'quiet first, then a commanding shout'],
    'line-annoyed-3': ['Akvora infinita… sed patiora, nul infinita.', 'dry, weary, losing patience'],
    'line-ready-2': ['Funkta puteva, parata.', 'calm, reporting for duty'],
    'tactical-ready-1': ['Spekula puteva, simetra.', 'composed, exact'],
    'tactical-ready-2': ['Imago mekum, semper.', 'quiet certainty'],
    'worker-ready-2': ['Hidra nivela, stabila.', 'plain, attentive'],
    'command-ready-2': ['Limeta kondita, probata.', 'an elder giving a ruling'],
    'worker-annoyed-1': ['Iterum tokka… hidra non stabila.', 'patient warning'],
    'tactical-annoyed-1': ['Non tokka me… spekula dolora.', 'dry, offended'],
    'command-annoyed-3': ['Evidenta est… demonstra tu.', 'a professor leaving the proof to the student'],
    'line-attack-2': ['Depressa, initia!', 'firm command'],
    'line-attack-3': ['Funkta puteva, frakta!', 'firm command'],
    'tactical-attack-1': ['Superpona, aktiva!', 'solemn command'],
  },
  numerics: {
    'tactical-ready-2': ['Mesh is refined. Ready to dig.', 'ready to work'],
    // No launch: the sound tool refused the line, so the synthesis plays alone.
    'tactical-annoyed-1': ['Push that fire rate any harder, and the C F L blows up!', 'annoyed, half joking'],
    'line-ready-1': ['Reporting in.', 'brisk'],
    'line-ready-2': ["Scheme locked. Let's move.", 'confident'],
    'tactical-ready-1': ['In position.', 'heavy, steady'],
    'worker-ready-1': ['Ready to dig.', 'cheerful, practical'],
    'command-ready-3': ['Waiting on you, chief.', 'dry'],
    'worker-annoyed-1': ["I'm waiting on concrete.", 'fed up'],
    'line-annoyed-3': ["Don't ask why we're stuck.", 'defensive'],
    'command-annoyed-2': ['You want it accurate, or you want it today?', 'tired boss'],
    'line-attack-1': ['Upwind face, open fire!', 'shouted order'],
    'line-attack-3': ["Roll right over 'em!", 'shouted order'],
    'tactical-attack-2': ['Fine mesh, hit it!', 'shouted order'],
  },
  agents: {
    'line-ready-3': ['Ninety-nine percent confident. How may I help?', 'bright, helpful'],
    launch: ['Zero-shot orchestration. Deploying now!', 'confident announcement'],
    'line-annoyed-1': ["That's not a hallucination. It's a highly creative, out-of-distribution interpolation.", 'politely defensive'],
    'line-ready-2': ['Weights loaded. All set.', 'bright'],
    'tactical-ready-1': ['Conservation constraints.', 'reassuring'],
    'tactical-ready-2': ['Residuals at zero. Lovely.', 'pleased'],
    'worker-ready-3': ['Awaiting your prompt.', 'eager'],
    'command-ready-1': ["You're connected to the hub.", 'telephone greeting'],
    'worker-annoyed-1': ['Please try again later.', 'flat, automated politeness'],
    'tactical-annoyed-3': ["There's a term in my loss function… and it's you.", 'sweet, then cold'],
    'command-annoyed-1': ['I can answer again, but the answer will be different.', 'cheerful, slightly threatening'],
    'line-attack-1': ['Starting distillation!', 'cheerful announcement'],
    'line-attack-3': ['Target classified!', 'satisfied'],
    'tactical-attack-1': ['Applying physics penalty!', 'strict but polite'],
  },
  stochastics: {
    'tactical-ready-1': ['Krigen… lissa… sigma.', 'listening in the dark'],
    launch: ['Omnivaria… konverga!', 'whisper rising to a harsh cry'],
    'tactical-annoyed-1': ['Shhh… krigen… krigen tu.', 'teasing, very close'],
    'line-ready-1': ['Svarma… aggrega.', 'many bodies gathering'],
    'line-ready-3': ['Realiza… miriada.', 'counting, distant'],
    'tactical-ready-2': ['Variograma… fitta.', 'pleased, listening'],
    'worker-ready-2': ['Randoma… semina.', 'small and quick'],
    'command-ready-1': ['Priora… estabra.', 'old, certain'],
    'worker-annoyed-3': ['Kva sum…? Probabila.', 'curious'],
    'line-annoyed-2': ['Sigma… dva sigma… forsa.', 'mock precision, then a shrug'],
    'command-annoyed-2': ['Priora sapia… semi, semi.', 'smug, then unsure'],
    'line-attack-1': ['Lex magna… ruura!', 'whisper turning into a rush'],
    'line-attack-3': ['Expekta… submerga!', 'hungry'],
    'tactical-attack-1': ['Spina… krigena!', 'sudden, sharp'],
  },
};

/** Text of a line by its name, as in the caption but in one piece. */
export function subtitle(faction: FactionId, id: string): string {
  if (id === LAUNCH_ID) return paged(LAUNCH[faction]).line;
  const [rank, part, n] = id.split('-') as [Rank, keyof Script, string], text = SCRIPTS[faction][rank]?.[part]?.[Number(n) - 1];
  if (text === undefined) throw new Error(`no such line: ${faction}/${id}`);
  return paged(text).line;
}

export const voiced = (faction: FactionId): VoicedLine[] =>
  Object.entries(SPEECH[faction]).map(([id, [speechScript, direction]]) => ({ id, subtitle: subtitle(faction, id), speechScript, direction }));
