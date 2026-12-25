import type { Mission } from '../director';
import { AXIOMS } from './axioms';
import { CONFIDENCE } from './confidence';
import { IDEAL } from './ideal';
import { SHIELD_MISSION } from './shield';
import { UNMAPPED } from './unmapped';
import { UNSTEADY } from './unsteady';

/** The six missions in their order. */
export const MISSIONS: readonly { id: string; title: string; place: string; mission?: Mission }[] = [
  { id: 'ideal', title: '理想邊界', place: '標準對稱場', mission: IDEAL },
  { id: 'shield', title: '七成護盾', place: '高異質斷層帶', mission: SHIELD_MISSION },
  { id: 'unmapped', title: '未繪製的地下', place: '河川補注走廊', mission: UNMAPPED },
  { id: 'confidence', title: '九成信心', place: '河川補注走廊', mission: CONFIDENCE },
  { id: 'axiom', title: '叛離公理', place: '標準對稱場', mission: AXIOMS },
  { id: 'unsteady', title: '沒有穩態', place: '高異質斷層帶', mission: UNSTEADY },
];
export const missionOf = (id: string): Mission | undefined => MISSIONS.find((m) => m.id === id)?.mission;
