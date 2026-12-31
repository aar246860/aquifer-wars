import type { Difficulty } from '../../ai';
import type { BuildingType, UnitType } from '../../data';
import type { MapId } from '../../map/mapData';
import type { Director, Frame } from '../director';
import { backbone } from './missions/backbone';
import { boomerang } from './missions/boomerang';
import { exemption } from './missions/exemption';
import { levy } from './missions/levy';
import type { ArcPlay, Room } from './stage';
import { t } from './words';

export interface Chapter {
  id: 'levy' | 'exemption' | 'boomerang' | 'backbone';
  title: string; subtitle: string; map: MapId;
  /** Heading of the evening. */
  victory: string;
  orders: readonly { text: string; side?: boolean }[];
  place: Omit<Frame, 'lines'>;
  build(d: Director, room: Room, level: Difficulty): ArcPlay;
}
/** Not to be had in any of them. */
export const WITHOUT: readonly (BuildingType | UnitType)[] = ['sanctum', 'axiom'];

export const CHAPTERS: readonly Chapter[] = [
  {
    id: 'levy', title: t('常態維運'), subtitle: t('第 1 章'), map: 'standard', victory: t('交流圓滿'), build: levy,
    orders: [{ text: t('守住主堡，撐到交流結束') }, { text: t('供水評鑑不得低於 60 分太久') }, { text: t('留意左下的交流巡檢站'), side: true }],
    place: { place: t('主井站'), note: t('全流域分攤表'), marks: [{ x: 10, y: 8, label: t('主井站　15%') }, { x: 10, y: 37, label: t('交流巡檢站　0%') }] },
  },
  {
    id: 'exemption', title: t('豁免護盾'), subtitle: t('第 2 章'), map: 'river', victory: t('橋還在'), build: exemption,
    orders: [{ text: t('橋頭閘控站不得失守') }, { text: t('接完四件緊急任務，保住配合度'), side: true }, { text: t('派側錄車到第七保留站外錄滿三份'), side: true }],
    place: { place: t('上游橋頭'), note: t('第七保留站負載：表報 0'), marks: [{ x: 24, y: 12, label: t('老周的橋') }, { x: 48, y: 8, label: t('第七保留站') }] },
  },
  {
    id: 'boomerang', title: t('認證日'), subtitle: t('第 3 章'), map: 'standard', victory: t('認證通過'), build: boomerang,
    orders: [{ text: t('守住主堡，撐到認證完成') }, { text: t('把稽查光束轉進中央的第七保留站'), side: true }],
    place: { place: t('主井站外圍'), note: t('認證與稽查同日辦理'), marks: [{ x: 37, y: 9, label: t('稽查桅杆') }, { x: 26, y: 11, label: t('折射塔') }, { x: 29, y: 25, label: t('第七保留站') }] },
  },
  {
    id: 'backbone', title: t('骨幹撤離'), subtitle: t('第 4 章'), map: 'standard', victory: t('警報解除'), build: backbone,
    orders: [{ text: t('守住主堡') }, { text: t('三條防線目前由老周的班負責') }],
    place: { place: t('三條防線'), note: t('負荷分攤：老周的班'), marks: [{ x: 23, y: 10, label: t('北線') }, { x: 18, y: 25, label: t('中線') }, { x: 20, y: 38, label: t('南線') }] },
  },
];
export const chapterOf = (id: string): number => CHAPTERS.findIndex((c) => c.id === id);
