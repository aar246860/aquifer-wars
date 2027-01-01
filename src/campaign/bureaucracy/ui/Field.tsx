import type { ReactElement } from 'react';
import type { Game } from '../../../ui/game';
import { personOf, type Character, type Line } from '../../cast';
import type { CampaignView } from '../../session';
import { FieldPanel } from '../../ui/FieldPanel';
import type { ArcView } from '../arc';
import { t } from '../words';
import { Seal } from './Screens';

type Facts = ArcView['arc'];

/** The council is always there. It speaks on a channel of its own, and only the colour says what it wants. */
function Council({ arc }: { arc: Facts }): ReactElement {
  const { notice, tone, marks, board } = arc, colour = notice?.ruling ? 'ruling' : tone, pair = board?.rows.filter((r) => r.id === 'main' || r.id === 'seven') ?? [];
  return (
    <aside className="council" data-tone={colour} data-testid="council" aria-label={t('總流域治理議會')}>
      <header>
        <Seal tone={colour} />
        <div><b>{t('總流域治理議會')}</b><small>{notice ? (notice.by === 'council' ? t('議會調度官') : t('自動化稽核協議')) : tone === 'cut' ? t('訊號中斷') : t('全區通訊正常')}</small></div>
        <p className="council-pair">{pair.map((r) => <span key={r.id}>{r.name}<b>{r.value}</b></span>)}</p>
      </header>
      {notice && <p key={notice.n} className="council-text" data-testid="council-text" role="status">{notice.text}</p>}
      {marks.length > 0 && <ul className="council-marks" data-testid="council-marks">{marks.slice(-3).map((m, i, last) => <li key={marks.length - last.length + i} className={m.struck ? 'struck' : ''}>{m.text}</li>)}</ul>}
    </aside>
  );
}

const Meters = ({ arc }: { arc: Facts }): ReactElement => (
  <ul className="meters">{arc.meters.map((m) => <li key={m.id} data-state={m.state} data-testid={m.id}><span>{m.label}</span><i><em style={{ width: `${m.value}%` }} /></i><b>{m.text}</b></li>)}</ul>
);

/** Six stations, side by side, and the loads of this chapter. A phone has room for the loads alone: the two stations that matter stand with the council. */
function Stations({ arc, small }: { arc: Facts; small: boolean }): ReactElement | null {
  const { board, meters } = arc;
  if (!board || (small && meters.length === 0)) return null;
  return (
    <aside className="stations" data-testid="stations">
      {!small && <><h3>{board.title}</h3><p>{board.note}</p>
        <ul>{board.rows.map((r) => <li key={r.id} className={r.hot ? 'hot' : r.id === 'seven' ? 'seven' : ''} data-testid={`station-${r.id}`}><span>{r.name}</span><b>{r.value}</b></li>)}</ul></>}
      {meters.length > 0 && <Meters arc={arc} />}
    </aside>
  );
}

/** Everybody here has long had a name, and the seat of the old council is empty. */
const person = ({ who }: Line): Character => (who === 'eos' ? { ...personOf(who, true), callsign: t('水下來訊') } : personOf(who, true));

export function ArcField({ game, view, touch, folds = false }: { game: Game; view: CampaignView; touch?: boolean; folds?: boolean }): ReactElement {
  const { arc, gauge, shot } = view as ArcView, said = gauge && gauge.grace !== null ? { ...gauge, warn: t('低於紅線，再 {0} 秒失敗', Math.ceil(gauge.grace)) } : gauge;
  return (
    <>
      <FieldPanel game={game} view={{ ...view, gauge: said }} touch={touch} folds={folds} person={person} />
      {shot && !gauge && <i className="title-only" hidden />}
      {!shot && <Council arc={arc} />}
      {!shot && <Stations arc={arc} small={folds} />}
    </>
  );
}
