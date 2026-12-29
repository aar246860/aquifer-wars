import { useReducer, type PointerEvent, type ReactElement } from 'react';
import { FEEL, USUAL } from '../feel';
import { t } from '../words';

type Switch = 'motion' | 'stop' | 'shake' | 'buffer' | 'trails' | 'legs';
type Dial = 'damp' | 'frames' | 'trauma' | 'keep' | 'density';
interface Row { on: Switch; name: string; dial?: Dial; from?: number; to?: number; by?: number; say?: (v: number) => string }
const share = (v: number): string => `${Math.round(v * 100)}%`;
const ROWS: readonly Row[] = [
  { on: 'motion', name: t('身體彈簧阻尼'), dial: 'damp', from: 0.3, to: 2, by: 0.05, say: share },
  { on: 'stop', name: t('頓幀上限'), dial: 'frames', from: 0, to: 8, by: 1, say: (v) => t('{0} 幀', v) },
  { on: 'shake', name: t('鏡頭震動'), dial: 'trauma', from: 0, to: 2, by: 0.05, say: share },
  { on: 'buffer', name: t('輸入緩衝'), dial: 'keep', from: 0, to: 300, by: 10, say: (v) => t('{0} 毫秒', v) },
  { on: 'trails', name: t('拖尾密度'), dial: 'density', from: 0, to: 2, by: 0.05, say: share },
  { on: 'legs', name: t('起步與急停') },
];

/** The keys belong to the match again as soon as the mouse lets go. */
const leave = (e: PointerEvent<HTMLElement>): void => { const i = e.target; if (i instanceof HTMLInputElement) setTimeout(() => i.blur(), 0); };

/** Whether the address asks for it: `?debug&corridor`. */
export const tuned = (search: string): boolean => { const q = new URLSearchParams(search); return q.has('debug') && q.has('corridor'); };

/** Tries out how the match feels while it runs. */
export function Tune(): ReactElement {
  const [, again] = useReducer((n: number) => n + 1, 0), all = ROWS.every((r) => FEEL[r.on]);
  return (
    <details className="cw-tune" data-testid="tune" onPointerUp={leave} onKeyDown={(e) => { if (e.key === 'Escape' && e.target instanceof HTMLElement) { e.stopPropagation(); e.target.blur(); } }}>
      <summary onClick={(e) => { const s = e.currentTarget; if (e.detail > 0) setTimeout(() => s.blur(), 0); }}>{t('手感調校')}</summary>
      <label className="cw-all"><input type="checkbox" data-testid="tune-all" checked={all} onChange={() => { for (const r of ROWS) FEEL[r.on] = !all; again(); }} />{t('全部效果')}</label>
      {ROWS.map(({ on, name, dial, from, to, by, say }) => (
        <div key={on} data-off={!FEEL[on]}>
          <label><input type="checkbox" data-testid={`tune-${on}`} checked={FEEL[on]} onChange={(e) => { FEEL[on] = e.target.checked; again(); }} />{name}</label>
          {dial && <><output>{say!(FEEL[dial])}</output><input type="range" data-testid={`tune-${dial}`} aria-label={name} min={from} max={to} step={by} value={FEEL[dial]} disabled={!FEEL[on]} onChange={(e) => { FEEL[dial] = Number(e.target.value); again(); }} /></>}
        </div>
      ))}
      <button type="button" className="secondary" data-testid="tune-reset" onClick={(e) => { Object.assign(FEEL, USUAL); again(); e.currentTarget.blur(); }}>{t('恢復預設')}</button>
    </details>
  );
}
