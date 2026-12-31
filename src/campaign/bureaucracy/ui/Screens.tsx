import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { NEXT } from '../../../i18n';
import type { Game } from '../../../ui/game';
import { clock } from '../../../ui/report';
import { DIFFICULTIES, type Difficulty } from '../../../ui/setup';
import type { CampaignView } from '../../session';
import { Talk } from '../../ui/Talk';
import { onRecord, type Arc, type ArcView } from '../arc';
import { CHAPTERS, chapterOf } from '../chapters';
import { STATIONS, t } from '../words';
import '../../ui/campaign.css';
import './arc.css';

interface Props { game: Game; view: ArcView }
const arcOf = (game: Game): Arc => game.campaign as Arc;

/** The seal of the council: a drop behind a grid. */
export function Seal({ tone = 'red' }: { tone?: string }): ReactElement {
  return (
    <svg className="arc-seal" data-tone={tone} viewBox="0 0 48 48" aria-hidden="true">
      <path d="M24 2 43 13v22L24 46 5 35V13z" fill="none" stroke="currentColor" strokeWidth="3" />
      <path d="M24 11c6 8 9 12 9 17a9 9 0 0 1-18 0c0-5 3-9 9-17z" fill="currentColor" />
      <path d="M9 21h30M9 29h30" stroke="var(--ink)" strokeWidth="2.5" />
    </svg>
  );
}

/** The four chapters, what is on record, and both endings. */
function Select({ game, view }: Props): ReactElement {
  const { shelf, memory } = view.arc, { won, endings } = shelf, facts = won.length > 0 ? onRecord(memory) : [];
  return (
    <div className="overlay menu">
      <div className="sheet wide arc-menu" data-testid="arc-menu">
        <header className="setup-head arc-head"><Seal /><div><h1>{t('流域議會的暗流')}</h1><p className="lead">{endings.a && endings.b ? t('兩個結局都看過了。每一章都可以重玩，證據只會累加。') : won.length > 0 ? t('四章，每章約 2 到 6 分鐘。你做的事會跟著你到最後，結局有兩個。') : t('解析議會解散後，新的總流域治理議會接手調度。主井由你看著，表格由他們寫。')}</p></div></header>
        <ol className="route arc-route">
          {CHAPTERS.map(({ id, title, place }, i) => {
            const done = won.includes(id), open = i === 0 || won.includes(CHAPTERS[i - 1].id);
            return (
              <li key={id} className={open ? (done ? 'open won' : 'open') : ''} data-testid={`mission-${id}`}>
                <span className="route-n">{i + 1}</span>
                <div><b>{title}</b><span>{place.place}</span></div>
                {open ? <div className="route-buttons"><button className={done ? 'secondary' : 'primary'} data-testid={`play-${id}`} onClick={() => game.openMission(id)}>{done ? t('重玩') : t('開始')}</button></div> : <span className="route-shut">{t('先完成前一章')}</span>}
              </li>
            );
          })}
        </ol>
        {facts.length > 0 && <p className="route-facts" data-testid="record">{t('在案紀錄：{0}。', facts.join(NEXT))}</p>}
        {won.length > 0 && <ul className="arc-endings">
          <li className={endings.a ? 'got' : ''} data-testid="ending-a"><b>{t('結局 A　爆載硬撐')}</b><span>{endings.clean ? t('承載勳章：三線未斷') : endings.a ? t('承載勳章') : t('尚未達成')}</span></li>
          <li className={endings.b ? 'got' : ''} data-testid="ending-b"><b>{t('結局 B　公開稽核鏈')}</b><span>{endings.b ? t('已達成') : t('尚未達成')}</span></li>
        </ul>}
        <fieldset className="choice">
          <legend>{t('難度')}</legend>
          <div className="options levels">
            {(Object.keys(DIFFICULTIES) as Difficulty[]).map((l) => (
              <label key={l} className="option" data-testid={`level-${l}`}>
                <input type="radio" name="level" checked={shelf.level === l} onChange={() => game.setCampaignLevel(l)} />
                <span className="option-text"><b>{DIFFICULTIES[l].name}</b><span>{l === 'easy' ? t('敵方人數較少，每條防線少守一人') : t('敵方滿編')}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="actions">
          <button className="secondary" data-testid="arc-six" onClick={() => { game.leaveCampaign(); game.openCampaign(); }}>{t('回六關戰役')}</button>
          <button className="secondary" data-testid="campaign-back" onClick={() => game.leaveCampaign()}>{t('回主選單')}</button>
        </div>
      </div>
    </div>
  );
}

/** A letter from above. It can be signed in two ways, which come to the same. */
function Letter({ game, view }: Props): ReactElement {
  const { paper, chapter } = view.arc, arc = arcOf(game), [stamped, setStamped] = useState(false);
  if (!paper || !chapter) return <></>;
  const file = (): void => { game.audio.click(); arc.file(); game.refresh(); };
  const sign = (i: number): void => { game.audio.click(); arc.sign(i); setStamped(true); game.refresh(); };
  return (
    <div className="overlay">
      <article className={stamped ? 'letter stamped' : 'letter'} data-testid="letter">
        <header><Seal /><div><small>{t('來文')}</small><h1>{paper.title}</h1></div><span>{chapter.subtitle}</span></header>
        <ol>{paper.clauses.map((c) => <li key={c}>{c}</li>)}</ol>
        <footer><b>{paper.seal}</b><em>{t('收文即生效')}</em></footer>
        {paper.reply !== null && <p className="letter-reply" data-testid="letter-reply"><b>{t('議會回覆')}</b>{paper.reply}</p>}
        <div className="actions">
          {stamped ? <button className="primary" data-testid="letter-on" autoFocus onClick={file}>{t('聯絡工班')}</button>
            : paper.answers.map((a, i) => <button key={a} className={i === 0 ? 'primary' : 'secondary'} autoFocus={i === 0} data-testid={`sign-${i}`} onClick={() => sign(i)}>{a}</button>)}
        </div>
      </article>
    </div>
  );
}

function Briefing({ game, view }: Props): ReactElement {
  const { chapter, signed, briefing, heard } = view.arc, [ready, setReady] = useState(heard), done = useCallback(() => setReady(true), []);
  if (!chapter) return <></>;
  if (!signed || !briefing) return <Letter game={game} view={view} />;
  const title = `${chapter.subtitle}　${chapter.title}`;
  if (!ready) return <div className="overlay room-overlay"><Talk game={game} title={title} frames={[briefing]} end={t('看任務目標')} onDone={done} /></div>;
  return (
    <div className="overlay">
      <div className="sheet" data-testid="orders">
        <h2>{title}</h2>
        <ul className="orders">{chapter.orders.map((o) => <li key={o.text}>{o.side && <em>{t('次要')}</em>}{o.text}</li>)}</ul>
        <div className="actions">
          <button className="primary" data-testid="launch" autoFocus onClick={() => game.launchMission()}>{t('開始任務')}</button>
          <button className="secondary" onClick={() => setReady(false)}>{t('重看通話')}</button>
          <button className="secondary" onClick={() => game.openCampaign()}>{t('回章節選單')}</button>
        </div>
      </div>
    </div>
  );
}

function Lost({ game, view }: Props): ReactElement {
  const { chapter } = view.arc;
  return (
    <div className="overlay">
      <div className="sheet result lost" data-testid="mission-lost">
        <h1>{t('章節失敗')}</h1>
        <p className="lead">{view.reason}</p>
        <div className="actions">
          <button className="primary" data-testid="retry" autoFocus onClick={() => { game.openMission(chapter!.id); game.launchMission(); }}>{t('重來《{0}》', chapter!.title)}</button>
          <button className="secondary" onClick={() => game.openCampaign()}>{t('回章節選單')}</button>
        </div>
      </div>
    </div>
  );
}

const Tally = ({ view }: { view: ArcView }): ReactElement => (
  <ul className="orders tally">
    {view.goals.filter((o) => !o.past).map((o) => <li key={o.id} className={o.state}><span>{o.side && <em>{t('次要')}</em>}{o.text}</span><b>{o.state === 'done' ? t('達成') : t('未達成')}</b></li>)}
  </ul>
);

function Evening({ game, view }: Props): ReactElement {
  const { evening, chapter, ending, marks, memory } = view.arc, [part, setPart] = useState<'talk' | 'reply' | 'sheet'>('talk');
  const on = useCallback(() => setPart((p) => (p === 'talk' && arcOf(game).view().arc.evening?.reply ? 'reply' : 'sheet')), [game]);
  if (!evening || !chapter) return <></>;
  if (ending) return <Ending game={game} view={view} />;
  const title = t('{0}　戰後', chapter.title), next = CHAPTERS[chapterOf(chapter.id) + 1];
  if (part === 'talk') {
    const answers = evening.answers.length === 0 ? undefined : evening.answers.map((a, i) => <button key={a} className="secondary answer" data-testid={`answer-${i}`} onClick={() => { game.answerSpeaker(String(i)); on(); }}>{a}</button>);
    return <div className="overlay room-overlay"><Talk key="talk" game={game} title={title} frames={evening.frames} end={t('看結算')} onDone={on} foot={answers} /></div>;
  }
  if (part === 'reply' && evening.reply) return <div className="overlay room-overlay"><Talk key="reply" game={game} title={title} frames={[evening.reply]} end={t('結束通話')} onDone={on} /></div>;
  return (
    <div className="overlay">
      <div className="sheet result won" data-testid="mission-won">
        <h1>{chapter.victory}</h1>
        <p className="lead">{t('歷時 {0}', clock(Math.floor(game.sim.tick / 24)))}</p>
        <Tally view={view} />
        {marks.length > 0 && <section className="arc-marks"><h2>{t('本章在案評語')}</h2><ul>{marks.map((m, i) => <li key={i}><span className={m.struck ? 'struck' : ''}>{m.text}</span>{m.struck && <b>{t('撤銷')}</b>}</li>)}</ul></section>}
        <p className="route-facts" data-testid="record">{t('在案紀錄：{0}。', onRecord(memory).join(NEXT))}</p>
        <div className="actions">
          <button className="primary" data-testid="next-chapter" autoFocus onClick={() => game.openMission(next.id)}>{t('下一章')}</button>
          <button className="secondary" onClick={() => game.openMission(chapter.id)}>{t('重玩本章')}</button>
          <button className="secondary" data-testid="campaign-on" onClick={() => game.openCampaign()}>{t('回章節選單')}</button>
        </div>
      </div>
    </div>
  );
}

/** Who carries what in the end: on one page everything on one station, on the other the balance of water. */
const LOADS = { a: { main: 300, north: 12, marsh: 9, fan: 15, gravel: 11, seven: 0 }, b: { main: 50, north: 50, marsh: 50, fan: 50, gravel: 50, seven: 50 } } as const;
const WATER = { in: 128, out: 121, kept: 7 } as const;

function Medal({ clean }: { clean: boolean }): ReactElement {
  return (
    <div className="arc-medal" data-testid="medal">
      <svg viewBox="0 0 48 60" aria-hidden="true">
        <path d="M12 0h24l-6 22H18z" fill="#8C2F27" /><circle cx="24" cy="38" r="20" fill="#8C6A3F" /><circle cx="24" cy="38" r="15" fill="#E8C67E" />
        <path d="M14 32h20M14 38h20M14 44h20" stroke="#5A3F18" strokeWidth="3" />{!clean && <path d="m17 29 14 18" stroke="#8C2F27" strokeWidth="3" />}
      </svg>
      <b>{clean ? t('承載勳章：三線未斷') : t('承載勳章')}</b>
    </div>
  );
}

/** The key is at hand, and a low screen still starts at the top. */
const take = (b: HTMLButtonElement | null): void => b?.focus({ preventScroll: true });
function Ending({ game, view }: Props): ReactElement {
  const { ending, clean, evening, chapter } = view.arc, [seen, setSeen] = useState(0), notes = evening!.notes, loads = LOADS[ending!], most = Math.max(...Object.values(loads));
  useEffect(() => { if (seen >= notes.length) return; const w = window.setTimeout(() => setSeen(seen + 1), 1300); return () => clearTimeout(w); }, [seen, notes.length]);
  return (
    <div className="overlay">
      <div className={`sheet result won arc-ending ${ending}`} data-testid="mission-won" data-ending={ending!}>
        <header><Seal tone={ending === 'b' ? 'cut' : 'red'} /><h1>{ending === 'a' ? t('結局 A　爆載硬撐') : t('結局 B　公開稽核鏈')}</h1></header>
        <div className="arc-ending-body">
          {ending === 'a' ? (
            <section className="arc-thanks">
              <h2>{t('感謝狀')}</h2><p>{t('茲感謝主井站自願承擔全域負荷 300%。')}</p><p><small>{t('本狀不得作為減免依據。')}</small></p>
              <Medal clean={clean} />
            </section>
          ) : (
            <section className="arc-balance">
              <h2>{t('流量平衡表')}</h2>
              <dl><div><dt>{t('流入')}</dt><dd>{WATER.in}</dd></div><div><dt>{t('流出')}</dt><dd>{WATER.out}</dd></div><div><dt>{t('儲存變化')}</dt><dd>+{WATER.kept}</dd></div></dl>
              <p>{t('誤差 {0}', WATER.in - WATER.out - WATER.kept)}</p>
            </section>
          )}
          <section className="arc-loads"><h2>{t('各站負荷')}</h2><ul>{STATIONS.map((s) => <li key={s.id} className={loads[s.id] === 0 ? 'none' : ''}><span>{s.name}</span><i><em style={{ width: `${(100 * loads[s.id]) / most}%` }} /></i><b>{loads[s.id]}%</b></li>)}</ul></section>
        </div>
        <div className="arc-notes" aria-live="polite">{notes.map((n, i) => <p key={n} className={i < seen ? 'on' : ''}>{n}</p>)}</div>
        <Tally view={view} />
        <div className="actions">
          <button className="primary" data-testid="campaign-on" ref={take} onClick={() => game.openCampaign()}>{t('回章節選單')}</button>
          <button className="secondary" onClick={() => game.openMission(chapter!.id)}>{t('重玩本章')}</button>
        </div>
      </div>
    </div>
  );
}

/** Everything of the arc that covers the battlefield. */
export function ArcScreens({ game, view }: { game: Game; view: CampaignView }): ReactElement | null {
  const v = view as ArcView, key = v.arc.chapter?.id;
  if (v.screen === 'select') return <Select game={game} view={v} />;
  if (v.screen === 'briefing') return <Briefing key={key} game={game} view={v} />;
  if (v.screen === 'debrief') return <Evening key={key} game={game} view={v} />;
  if (v.screen === 'lost') return <Lost game={game} view={v} />;
  return null;
}
