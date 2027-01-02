import type { CSSProperties, ReactElement } from 'react';
import { ALLY, SIDE_COLOR } from '../render/sideMarks';
import { LATE } from '../render/truceFx';
import { FACTION_NAME } from '../i18n/names';
import { SAYS, t } from '../i18n';
import type { CrowdSide, Game } from './game';
import { clock } from './report';
import { FACTION_SHORT } from './setup';
import './crowd.css';

/** The same shapes that lie under the units on the field. */
const SHAPE: readonly ReactElement[] = [
  <circle cx="8" cy="8" r="5.6" />,
  <path d="M8 1.6 14.4 8 8 14.4 1.6 8z" />,
  <circle cx="8" cy="8" r="5.6" strokeDasharray="8.2 3.53" strokeDashoffset="3" />,
  <path d="M8 2 14.4 13.4H1.6z" />,
  <path d="M2.6 2.6h10.8v10.8H2.6z" />,
];

export function SideMark({ slot, size = 16, end = false }: { slot: number; size?: number; /** Stands at the right end of its box. */ end?: boolean }): ReactElement {
  return <svg className="side-mark" width={size} height={size} viewBox="0 0 16 16" preserveAspectRatio={end ? 'xMaxYMid' : undefined} fill={slot === ALLY ? 'none' : SIDE_COLOR[slot]} fillOpacity="0.35" stroke={SIDE_COLOR[slot]} strokeWidth="2.4" strokeLinejoin="bevel" aria-hidden="true">{SHAPE[slot]}</svg>;
}

const RELATION = { me: t('我方'), ally: t('友軍'), foe: t('敵方') } as const;

/** The four sides of a match on the basin in one low row: who is who, what they have chosen, and who is out. */
const stand = (s: CrowdSide): string => (s.out !== null ? t('已淘汰') : s.rebuild !== null ? t('重建 {0}', clock(s.rebuild)) : [RELATION[s.side], s.branch?.short].filter(Boolean).join('・'));

export function CrowdBar({ game, crowd, calling }: { game: Game; crowd: readonly CrowdSide[]; calling: boolean }): ReactElement {
  const ally = crowd.find((s) => s.side === 'ally'), me = crowd.find((s) => s.side === 'me');
  return (
    <ul className="crowd" data-testid="crowd" aria-label={t('各方狀態')}>
      {crowd.map((s) => (
        <li key={s.id} data-testid={`crowd-${s.id}`} data-side={s.side} data-slot={s.slot} data-out={s.out !== null} data-casting={s.casting} data-struck={s.struck} data-rebuild={s.rebuild !== null} style={{ '--side': SIDE_COLOR[s.slot] } as CSSProperties}
          title={`${RELATION[s.side]}${SAYS}${FACTION_NAME[s.faction]}`}>
          <SideMark slot={s.slot} />
          <span className="crowd-who"><b>{FACTION_SHORT[s.faction]}</b><i className={s.branch && !s.branch.ready && s.out === null ? 'coming' : undefined}>{stand(s)}</i></span>
        </li>
      ))}
      {ally && ally.out === null && me?.out === null && <li className="crowd-call"><button type="button" className="plate small" data-testid="call-ally" aria-pressed={calling} onClick={() => game.callAlly()}>{t('呼叫友軍')}<kbd>C</kbd></button></li>}
    </ul>
  );
}

/** Out, while the ally goes on. */
export function Outlived({ game }: { game: Game }): ReactElement {
  return <div className="outlived" data-testid="outlived"><span>{t('我方已淘汰，友軍仍在作戰')}</span><button type="button" className="plate small lit" data-testid="leave-match" onClick={() => game.resign()}>{t('離開戰局')}</button></div>;
}

/** What is left of a ceasefire. In its last seconds it turns amber and beats. */
export function TruceClock({ left }: { left: number }): ReactElement {
  const late = left <= LATE;
  return (
    <p className={late ? 'truce late' : 'truce'} data-testid="truce" role="timer">
      <span>{t('停火協議剩餘')}</span><b key={late ? left : 'calm'}>{clock(left)}</b>
    </p>
  );
}
