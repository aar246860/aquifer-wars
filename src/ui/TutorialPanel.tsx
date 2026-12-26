import type { ReactElement } from 'react';
import type { Game } from './game';
import type { LessonView } from './tutorial';
import { t } from '../i18n';

const HEADLINE = { running: '', passed: t('本章完成'), failed: t('再試一次'), finished: t('教學完成') } as const;

/** What to do now, why, and the way through the chapters. */
export function TutorialPanel({ game, lesson }: { game: Game; lesson: LessonView }): ReactElement {
  const { chapter, chapters, state } = lesson, last = chapter + 1 === chapters;
  return (
    <aside className={`lesson ${state}`} aria-label={t('互動教學')} data-testid="lesson" data-state={state} data-chapter={chapter + 1}>
      <header className="lesson-head"><h2>{HEADLINE[state] || lesson.title}</h2><span>{t('第 {0} 章，共 {1} 章', chapter + 1, chapters)}</span></header>
      <ol>{lesson.steps.map((s) => <li key={s.text} className={s.state} aria-current={s.state === 'now' ? 'step' : undefined}>{s.text}</li>)}</ol>
      {lesson.why && <p className="lesson-why" aria-live="polite">{lesson.why}</p>}
      {lesson.live && <p className="lesson-live" data-testid="lesson-live">{lesson.live}</p>}
      {state === 'finished' && <p className="lesson-why">{t('接下來選一派，實際打一場。')}</p>}
      {state === 'running' && <p className="lesson-note">{lesson.note}</p>}
      <div className="lesson-buttons">
        {state === 'passed' && <button className="primary" data-testid="lesson-next" onClick={() => game.openLesson(chapter + 1)}>{t('下一章')}</button>}
        {state === 'finished' && <button className="primary" data-testid="lesson-menu" onClick={() => game.leaveLesson()}>{t('前往對戰選單')}</button>}
        <button className={state === 'failed' ? 'primary' : 'secondary'} data-testid="lesson-again" onClick={() => game.openLesson(chapter)}>{t('重來本章')}</button>
        {state !== 'passed' && !last && <button className="secondary" data-testid="lesson-skip" onClick={() => game.openLesson(chapter + 1)}>{t('跳過本章')}</button>}
        {state !== 'finished' && <button className="secondary" data-testid="lesson-leave" onClick={() => game.leaveLesson()}>{t('離開教學')}</button>}
      </div>
    </aside>
  );
}
