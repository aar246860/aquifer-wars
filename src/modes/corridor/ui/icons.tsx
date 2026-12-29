import type { ReactElement } from 'react';
import type { CommonId, HeroId } from '../sim/roster';

/** Signs of the skills, drawn for this mode on a sheet of 24 by 24. The second path of a pair is filled. */
type Sign = string | readonly [string, string];
const SKILLS: Record<HeroId, readonly [Sign, Sign, Sign, Sign]> = {
  eos: [['M3 21 L15 9', 'M14 4 L20 4 L20 10 L17 9 L15 7 Z'], ['M5 20 V6 M12 20 V6 M19 20 V6 M3 6 H21 M3 13 H21', 'M3 20 H21 V22 H3 Z'], ['M12 3 V9 M12 15 V21 M6 12 A6 3 0 1 0 18 12 A6 3 0 1 0 6 12', 'M10 12 A2 1 0 1 0 14 12 A2 1 0 1 0 10 12'], ['M2 12 H22 M4 7 H20 M4 17 H20 M7 3 H17 M7 21 H17', 'M12 9 L15 12 L12 15 L9 12 Z']],
  zhou: [['M3 4 L13 14 M13 14 C13 20 21 20 20 14', 'M20 14 L17 12 L22 10 Z'], ['M12 3 L20 6 V12 C20 17 16 20 12 21 C8 20 4 17 4 12 V6 Z M12 7 V17 M8 12 H16', ''], ['M3 12 H13 M3 7 H10 M3 17 H10', 'M13 5 L22 12 L13 19 Z'], ['M12 2 V10 M4 16 L2 20 M20 16 L22 20 M8 18 L7 22 M16 18 L17 22', 'M6 10 H18 L15 16 H9 Z']],
  null: [['M3 20 L10 13 L9 11 L21 4', 'M21 4 L19 11 L15 6 Z'], ['M5 12 A7 7 0 1 1 9 18 M12 8 V12 L15 14', 'M5 15 L2 10 L8 11 Z'], ['M6 11 V8 A6 6 0 0 1 18 8 V11 M4 11 H20 V21 H4 Z', 'M10 14 H14 V18 H10 Z'], ['M3 20 L20 3 M8 21 L21 8 M3 14 L13 3', 'M10 10 H14 V14 H10 Z']],
  mist: [['', 'M12 2 L14 11 L12 14 L10 11 Z M4 6 L10 13 L9 16 L6 13 Z M20 6 L18 13 L15 16 L14 13 Z'], ['M4 9 C7 5 10 13 13 9 S19 6 21 9 M3 14 C6 10 9 18 12 14 S18 11 20 14 M6 19 C8 16 11 21 13 19 S17 17 18 19', ''], ['M12 21 V12 M12 12 L5 5 M12 12 L19 5 M4 21 H20', 'M9 9 L12 3 L15 9 L12 12 Z'], ['M12 12 m-3 0 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0 M12 12 m-6.500 0 a6.500 6.500 0 1 0 13 0 a6.500 6.500 0 1 0 -13 0 M12 12 m-10 0 a10 10 0 1 0 20 0 a10 10 0 1 0 -20 0', '']],
  lin: [['M2 12 H8 M16 12 H22 M12 2 V8 M12 16 V22 M12 12 m-6 0 a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0', 'M10.500 12 A1.500 1.500 0 1 0 13.500 12 A1.500 1.500 0 1 0 10.500 12'], ['M12 9 V22 M8 22 H16 M7 7 A6 6 0 0 1 17 7 M4 5 A10 10 0 0 1 20 5', 'M10 8 H14 V12 H10 Z'], ['M4 12 H16 M4 7 H9 M4 17 H9', 'M14 6 L21 12 L14 18 Z'], ['M2 9 H6 L8 4 L11 14 L13 9 H22 M2 18 H9 L11 15 L13 21 L15 18 H22', '']],
  shen: [['', 'M12 2 C16 8 18 11 18 15 A6 6 0 0 1 6 15 C6 11 8 8 12 2 Z'], ['M4 18 C7 15 10 21 13 18 S18 16 21 18 M12 14 V4 M8 9 L12 4 L16 9', ''], ['M3 19 C8 19 9 7 12 7 S16 19 21 19 M12 12 m-9 0 a9 9 0 0 1 18 0', ''], ['M3 17 C7 9 10 9 9 14 S13 16 15 10 S18 14 21 11 M3 21 H21', 'M17 3 L21 7 L18 8 L16 6 Z']],
  mesh: [['M4 20 C6 8 14 4 20 10', 'M20 10 L15 9 L20 4 Z M17 14 H23 V20 H17 Z'], ['M4 18 L9 8 L13 14 L20 3 M4 21 H20', ''], ['M21 12 H12 M7 5 L3 12 L7 19 M12 6 L9 12 L12 18', 'M17 8 L23 12 L17 16 Z'], ['M3 3 H21 V21 H3 Z M9 3 V21 M15 3 V21 M3 9 H21 M3 15 H21', 'M3 3 H9 V9 H3 Z M15 3 H21 V9 H15 Z M9 9 H15 V15 H9 Z M3 15 H9 V21 H3 Z M15 15 H21 V21 H15 Z']],
  pinn: [['M3 12 H11 M4 7 L9 9 M4 17 L9 15', 'M12 5 H19 L22 12 L19 19 H12 Z'], ['M9 4 L15 6 V11 C15 15 12 17 9 18 C6 17 3 15 3 11 V6 Z M15 9 L21 11 V15 C21 18 18 20 16 21', ''], ['M4 14 C6 4 15 3 18 12 M3 20 H21', 'M18 18 L14 11 L22 11 Z'], ['M3 18 A9 12 0 0 1 21 18 M7 18 A5 9 0 0 1 17 18 M2 18 H22', '']],
  lurker: [['M4 20 C5 11 11 5 20 4', 'M20 4 C17 11 12 17 6 20 C10 15 14 10 20 4 Z'], ['M3 9 H21 M8 13 V20 M12 13 V22 M16 13 V20', 'M9 7 L12 2 L15 7 Z'], ['M3 18 H21 M6 18 L9 9 L12 18 L15 9 L18 18', ''], ['M3 19 C6 6 14 4 17 10', 'M17 21 L12 11 L22 11 Z']],
  tide: [['M3 6 C8 6 8 18 3 18 M9 6 C14 6 14 18 9 18 M15 6 C20 6 20 18 15 18', ''], ['M12 3 V8 M12 21 V16 M3 12 H8 M21 12 H16', 'M12 11 L10 7 H14 Z M12 13 L10 17 H14 Z M11 12 L7 10 V14 Z M13 12 L17 10 V14 Z'], ['M3 8 H15 L18 5 M3 13 H20 M3 18 H13 L16 21', ''], ['M12 12 m-4 0 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 M12 2 V6 M12 18 V22 M2 12 H6 M18 12 H22', 'M12 10 A2 2 0 1 0 12 14 A2 2 0 1 0 12 10']],
};
const COMMON: Record<CommonId, Sign> = {
  storage: ['M5 4 H19 V20 H5 Z', 'M6 11 H18 V19 H6 Z'], conduct: 'M3 7 H17 L14 4 M3 12 H21 L18 9 M3 17 H17 L14 20', recharge: 'M12 2 V12 M8 8 L12 12 L16 8 M4 16 C7 13 10 19 13 16 S18 14 20 16 M4 20 C7 17 10 23 13 20 S18 18 20 20', gradient: 'M3 5 L21 19 M3 5 V19 H21',
  confine: 'M3 5 H21 M3 19 H21 M6 5 V9 M10 5 V9 M14 5 V9 M18 5 V9 M6 19 V15 M10 19 V15 M14 19 V15 M18 19 V15', yield: ['M12 3 C15 8 17 10 17 13 A5 5 0 0 1 7 13 C7 10 9 8 12 3 Z', 'M8 13 H16 A4 4 0 0 1 8 13 Z'], pump: 'M12 21 V9 M7 13 L12 8 L17 13 M7 7 L12 2 L17 7', relief: 'M12 21 V11 M8 15 L12 11 L16 15 M4 7 A9 6 0 0 1 20 7',
};
export const ATTACK: Sign = ['M4 20 L14 10 M4 14 L10 20', 'M13 7 L20 3 L17 11 Z'];

export function Icon({ sign }: { sign: Sign }): ReactElement {
  const [line, full] = typeof sign === 'string' ? [sign, ''] : sign;
  return <svg className="cw-icon" viewBox="0 0 24 24" aria-hidden="true">{line && <path d={line} fill="none" stroke="currentColor" strokeWidth="1.900" strokeLinecap="round" strokeLinejoin="round" />}{full && <path d={full} fill="currentColor" />}</svg>;
}
export const skillSign = (id: HeroId, slot: number): Sign => SKILLS[id][slot];
export const commonSign = (id: CommonId): Sign => COMMON[id];
