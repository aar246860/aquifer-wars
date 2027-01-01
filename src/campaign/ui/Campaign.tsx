import { Sure } from '../../ui/touch/TouchHud';
import { useCallback, useState, type ReactElement, type ReactNode } from 'react';
import { NEXT, t } from '../../i18n';
import type { Game } from '../../ui/game';
import { clock } from '../../ui/report';
import { DIFFICULTIES, type Difficulty } from '../../ui/setup';
import { MISSIONS } from '../missions';
import type { Choices } from '../progress';
import type { CampaignView } from '../session';
import { Talk } from './Talk';
import './campaign.css';

interface Props { game: Game; view: CampaignView }
/** What has been decided, in the words of the menu. */
function remembered(c: Choices): string[] {
  const { report, losses, relay, station, wells, anvil, dry, spared, signed } = c;
  return [
    report === 'honest' ? t('向議長據實回報') : report ? t('只向議長回報水位') : '',
    losses === undefined ? '' : losses === 0 ? t('老周的工班全員平安') : t('老周的工班少了 {0} 人', losses), relay ? t('用觀測車的天線叫停車隊') : '',
    station === 'saved' ? t('四號站成功撤離') : station ? t('四號站失聯') : '', wells === undefined ? '' : t('點亮 {0} 口老井', wells), anvil === undefined ? '' : anvil ? t('鐵砧號有還回去') : t('鐵砧號沒有開回來'),
    dry === undefined ? '' : dry ? t('石橋鎮停水超過一分鐘') : t('石橋鎮沒有停水太久'), spared === undefined ? '' : spared ? t('放過老同事的觀測車') : t('擊毀老同事的觀測車'), signed ? t('公告圖已重新簽署') : '',
  ].filter(Boolean);
}

/** The six missions and what has been decided so far. */
function Select({ game, view }: Props): ReactElement {
  const { progress } = view, facts = remembered(progress.choices), over = MISSIONS.every((m) => progress.won.includes(m.id));
  return (
    <div className="overlay menu">
      <div className="sheet wide" data-testid="campaign-menu">
        <header className="setup-head"><h1>{t('戰役')}</h1><p className="lead">{over ? t('六關都已完成。每一關都可以重玩，從任何一關改寫紀錄。') : t('你是林澈，解析議會的前線觀測官。')}</p></header>
        <ol className="route">
          {MISSIONS.map(({ id, title, place, mission }, i) => {
            const won = progress.won.includes(id), open = !!mission && (i === 0 || progress.won.includes(MISSIONS[i - 1].id));
            return (
              <li key={id} className={open ? (won ? 'open won' : 'open') : ''} data-testid={`mission-${id}`}>
                <span className="route-n">{i + 1}</span>
                <div><b>{title}</b><span>{place}</span></div>
                {open ? (
                  <div className="route-buttons">
                    <button className={won ? 'secondary' : 'primary'} data-testid={`play-${id}`} onClick={() => game.openMission(id)}>{won ? t('重玩') : t('開始')}</button>
                    {progress.turned.includes(id) && <button className="secondary" data-testid={`turn-${id}`} onClick={() => game.openMission(id, true)}>{t('從反轉處開始')}</button>}
                  </div>
                ) : <span className="route-shut">{mission ? t('先完成前一關') : t('尚未開放')}</span>}
              </li>
            );
          })}
        </ol>
        {facts.length > 0 && <p className="route-facts" data-testid="choices">{t('紀錄：{0}。', facts.join(NEXT))}</p>}
        <fieldset className="choice">
          <legend>{t('戰役難度')}</legend>
          <div className="options levels">
            {(Object.keys(DIFFICULTIES) as Difficulty[]).map((l) => (
              <label key={l} className="option" data-testid={`level-${l}`}>
                <input type="radio" name="level" checked={progress.level === l} onChange={() => game.setCampaignLevel(l)} />
                <span className="option-text"><b>{DIFFICULTIES[l].name}</b><span>{l === 'easy' ? t('敵方人數較少，時限較寬') : t('敵方滿編')}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="actions"><button className="primary" data-testid="open-arc" onClick={() => void game.openArc()}>{t('進階戰役：流域議會的暗流')}</button><button className="secondary" data-testid="campaign-back" onClick={() => game.leaveCampaign()}>{t('回主選單')}</button></div>
      </div>
    </div>
  );
}

function Briefing({ game, view }: Props): ReactElement {
  const mission = view.mission!, { choices } = view.progress, [frames] = useState(() => mission.briefing(choices)), [ready, setReady] = useState(false), done = useCallback(() => setReady(true), []), title = t('{0}　{1}', mission.subtitle, mission.title);
  if (!ready) return <div className="overlay room-overlay"><Talk game={game} title={title} frames={frames} end={t('看任務目標')} onDone={done} /></div>;
  return (
    <div className="overlay">
      <div className="sheet" data-testid="orders">
        <h2>{title}</h2>
        <ul className="orders">{mission.orders(choices).map((o) => <li key={o.text}>{o.side && <em>{t('次要')}</em>}{o.text}</li>)}</ul>
        <div className="actions">
          <button className="primary" data-testid="launch" autoFocus onClick={() => game.launchMission()}>{t('開始任務')}</button>
          <button className="secondary" onClick={() => setReady(false)}>{t('重看簡報')}</button>
          <button className="secondary" onClick={() => game.openCampaign()}>{t('回戰役選單')}</button>
        </div>
      </div>
    </div>
  );
}

function Lost({ game, view }: Props): ReactElement {
  const { id, title } = view.mission!;
  return (
    <div className="overlay">
      <div className="sheet result lost" data-testid="mission-lost">
        <h1>{t('任務失敗')}</h1>
        <p className="lead">{view.reason}</p>
        <div className="actions">
          {view.turned && <button className="primary" data-testid="retry-turn" autoFocus onClick={() => game.openMission(id, true)}>{t('從反轉處重來')}</button>}
          <button className={view.turned ? 'secondary' : 'primary'} data-testid="retry" autoFocus={!view.turned} onClick={() => { game.openMission(id); game.launchMission(); }}>{t('重來《{0}》', title)}</button>
          <button className="secondary" onClick={() => game.openCampaign()}>{t('回戰役選單')}</button>
        </div>
      </div>
    </div>
  );
}

/** The evening after: talk, one decision, and what is still open. */
function Evening({ game, view }: Props): ReactElement {
  const { debrief, mission, goals } = view, [picked, setPicked] = useState<number | null>(null), [over, setOver] = useState(false), end = useCallback(() => setOver(true), []);
  if (!debrief || !mission) return <></>;
  const title = t('{0}　戰後', mission.title);
  if (picked === null && !over) {
    const answers = debrief.choices.length === 0 ? undefined : debrief.choices.map((c, i) => (
      <button key={c.id} className="secondary answer" data-testid={`answer-${c.id}`} onClick={() => { game.answerSpeaker(c.id); setPicked(i); }}>{c.label}</button>
    ));
    return <div className="overlay room-overlay"><Talk key="evening" game={game} title={title} frames={debrief.frames} end={t('看結算')} onDone={end} foot={answers} /></div>;
  }
  const choice = picked === null ? null : debrief.choices[picked], place = debrief.frames[debrief.frames.length - 1];
  if (!over && choice) return <div className="overlay room-overlay"><Talk key="answer" game={game} title={title} frames={[{ ...place, lines: choice.lines }]} end={t('結束通話')} onDone={end} /></div>;
  return (
    <div className="overlay">
      <div className="sheet result won" data-testid="mission-won">
        <h1>{mission.victory}</h1>
        <p className="lead">{t('歷時 {0}。{1}。', clock(Math.floor(game.sim.tick / 24)), remembered({ ...debrief.outcome, ...choice?.outcome }).join(NEXT))}</p>
        <ul className="orders tally">
          {goals.filter((o) => !o.past).map((o) => <li key={o.id} className={o.state}><span>{o.side && <em>{t('次要')}</em>}{o.text}</span><b>{o.state === 'done' ? t('達成') : t('未達成')}</b></li>)}
        </ul>
        {debrief.debts.length > 0 && <section className="debts"><h2>{t('未結事項')}</h2><ul data-testid="debts">{debrief.debts.map((d) => <li key={d}>{d}</li>)}</ul></section>}
        <div className="actions">
          <button className="primary" data-testid="campaign-on" autoFocus onClick={() => game.openCampaign()}>{t('回戰役選單')}</button>
          <button className="secondary" onClick={() => game.openMission(mission.id)}>{t('重玩本關')}</button>
        </div>
      </div>
    </div>
  );
}

/** Everything of the campaign that covers the battlefield. */
export function CampaignScreens({ game, view }: Props): ReactElement | null {
  if (view.screen === 'select') return <Select game={game} view={view} />;
  if (view.screen === 'briefing') return <Briefing game={game} view={view} />;
  if (view.screen === 'debrief') return <Evening game={game} view={view} />;
  if (view.screen === 'lost') return <Lost game={game} view={view} />;
  return null;
}

/** `quality`: a switch for devices that are held in the hands. */
export function CampaignPaused({ game, touch = false, extra }: { game: Game; touch?: boolean; extra?: ReactNode }): ReactElement {
  return (
    <div className="overlay">
      <div className="sheet small">
        <h2>{t('已暫停')}</h2>
        <button className="primary" autoFocus onClick={() => game.togglePause()}>{t('繼續任務')}</button>
        {!touch && <button className="secondary" data-testid="mission-again" onClick={() => game.restart()}>{t('重來本關')}</button>}
        {extra}
        {touch && <Sure touch id="mission-again" onSure={() => game.restart()}>{t('重來本關')}</Sure>}
        <Sure touch={touch} id="mission-leave" onSure={() => game.openCampaign()}>{t('離開任務')}</Sure>
      </div>
    </div>
  );
}
