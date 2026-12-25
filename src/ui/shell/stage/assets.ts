/**
 * The large figures of the choice of factions, baked by scripts/busts/bake.mjs. Only this file may name them.
 * Whoever has none yet is lent the bust of the comms portraits. The beta goes without either.
 */
import { loadBust } from '../../../comms/bust/assets';
import { CAST as ROLE, type BustId, type Role } from '../../../comms/bust/cast';
import { unpack, type BustData } from '../../../comms/bust/file';
import type { FactionId } from '../../../data';

const FOUND: Record<string, string> = import.meta.env.MODE === 'beta' ? {} : import.meta.glob<string>('../../../../assets/stage/*.hero', { eager: true, query: '?url', import: 'default' });
const LENT: Record<FactionId, BustId> = { analyticals: 'theis', numerics: 'mesh', agents: 'blackbox', stochastics: 'lurker' };

export interface Actor { data: BustData; role: Role; hero: boolean }

export async function loadActor(faction: FactionId): Promise<Actor> {
  const url = Object.entries(FOUND).find(([path]) => path.split('/').at(-1)!.split('.')[0] === faction)?.[1], bust = LENT[faction];
  if (!url) return { data: (await loadBust(bust)).data, role: ROLE[bust], hero: false };
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`stage: ${faction}`);
  const raw = await new Response((await answer.blob()).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return { data: unpack(new Uint8Array(raw)), role: ROLE[bust], hero: true };
}
