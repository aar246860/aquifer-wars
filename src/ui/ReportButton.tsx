import { useState, type ReactElement } from 'react';
import type { Game } from './game';
import { VERSION, copyText } from './report';
import { t } from '../i18n';

/** Copies the match report. If the browser refuses both ways, the text appears for copying by hand. */
export function ReportButton({ game }: { game: Game }): ReactElement {
  const [state, setState] = useState<'idle' | 'done' | 'refused'>('idle');
  return (
    <>
      <button className="secondary" data-testid="report" onClick={() => void copyText(game.report()).then((ok) => setState(ok ? 'done' : 'refused'))}>
        {state === 'done' ? t('已複製戰報') : t('複製戰報')}
      </button>
      {state === 'refused' && <textarea className="report-text" data-testid="report-text" aria-label={t('戰報，請手動複製')} readOnly rows={5} value={game.report()} autoFocus onFocus={(e) => e.currentTarget.select()} />}
    </>
  );
}

export const BuildLine = ({ game }: { game: Game }): ReactElement => (
  <p className="build" data-testid="build">{t('版本 {0}　種子 {1}', VERSION, game.seed)}</p>
);
