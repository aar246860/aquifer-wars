import type { ReactElement } from 'react';
import type { Game } from './game';
import type { GuideView } from './guide';

/** The first three steps of a match, in one line above the ground. Only its buttons take clicks; everything beside them goes to the ground. */
export function GuideStrip({ game, guide }: { game: Game; guide: GuideView }): ReactElement {
  return (
    <aside className={guide.finished ? 'guide finished' : 'guide'} aria-label="開局三步" data-testid="guide" data-step={guide.steps.findIndex((s) => s.state === 'now') + 1}>
      <ol>{guide.steps.map((s, i) => <li key={s.text} className={s.state} aria-current={s.state === 'now' ? 'step' : undefined}><i aria-hidden="true">{s.state === 'done' ? '' : i + 1}</i>{s.text}</li>)}</ol>
      <p aria-live="polite" data-testid="guide-hint">{guide.finished ? '三步完成，接下來由你指揮。' : guide.hint}</p>
      {guide.go && <button type="button" className="plate small lit" data-testid="guide-go" onClick={() => game.followAdvice()}>直接選取</button>}
      <button type="button" className="plate small" data-testid="guide-close" title="可在暫停選單重新開啟" onClick={() => game.setGuide(false)}>關閉指引</button>
    </aside>
  );
}
