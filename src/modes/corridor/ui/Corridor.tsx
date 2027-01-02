import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import type { Scheme } from '../input';
import type { Look, Match, Setup } from '../match';
import { quality, toggleMetal } from '../../../render/quality';
import { SIDE } from '../sim/field';
import { HERO_IDS, ROSTER } from '../sim/roster';
import { Sound } from '../sound';
import { HEROES_SAID, t } from '../words';
import { Choose } from './Choose';
import { clock } from './dials';
import { faceOf } from './faces';
import { Field, THUMBS } from './Field';
import { keep, LOOKS, recall, WITS, type Kept } from './kept';
import './corridor.css';

interface Row { unit: number; who: number; level: number; kills: number; falls: number; helps: number; dealt: number; healed: number; taken: number }
interface Tally { won: boolean; time: number; score: readonly [number, number]; rows: readonly Row[] }
function tally({ world: w, me }: Match): Tally {
  const mine = w.units[me].team;
  return { won: w.winner === mine, time: w.t, score: [w.score[mine], w.score[1 - mine]], rows: w.units.slice(0, SIDE * 2).map((u) => ({ unit: u.id, who: u.who, level: u.level, kills: u.kills, falls: u.falls, helps: u.helps, dealt: Math.round(u.dealt), healed: Math.round(u.healed), taken: Math.round(u.taken) })) };
}

type Told = readonly (readonly [string, string])[];
const RULES: Told = [
  [t('獲勝'), t('依序推倒外塔、內塔與主堡。7 分鐘後，較弱的主堡會開始下陷。')],
  [t('防禦塔'), t('先打小兵。在塔的範圍內攻擊敵方英雄，塔會立刻轉向你，並畫出紅色虛線。塔的砲彈會穿過邊界與護罩。')],
  [t('攻塔'), t('帶著小兵攻塔。附近沒有己方小兵時，英雄對塔的傷害只剩三成。3 分鐘後，塔與主堡會越來越容易倒下。')],
  [t('補注井'), t('南北兩側輪流湧出，踩進去回復生命與能量，並短暫加速。')],
  [t('黏土沉陷'), t('中段交戰太密集時，地面會先裂開，再下陷成減速區。')],
  [t('升級'), t('擊倒敵人與小兵得到經驗。3、5、7、9、11 級各選一張水文強化；R 技能在 3 級開放。')],
];
const STRIKE = [t('左鍵'), t('普攻；點敵人指定目標，按住會走近並持續攻擊')] as const, HOLD = t('按住顯示範圍，放開施放；右鍵或 Esc 取消');
const KEYED: Record<Scheme, Told> = { hands: [['W A S D', t('走動')], STRIKE, ['Q F E R', HOLD]], mouse: [[t('右鍵'), t('走動')], STRIKE, ['Q W E R', HOLD]] };
const BOTH: Told = [
  ['1 2 3', t('選強化；也可以點選，或按空白鍵選取亮框的一張')], [t('空白鍵'), t('按住時鏡頭置中')], ['Esc', t('暫停')],
  [t('觸控'), t('左手拖曳走動；右手按住技能拖曳瞄準，移到「取消」放開就不施放')],
];

const Schemes = ({ name, kept, onKeep }: { name: string; kept: Kept; onKeep: (k: Partial<Kept>) => void }): ReactElement => (
  <fieldset className="choice">
    <legend>{t('走動方式')}</legend>
    <div className="picks two">
      {([['hands', 'WASD', t('技能 Q F E R')], ['mouse', t('滑鼠右鍵'), t('技能 Q W E R')]] as const).map(([s, title, text]) => <label key={s} className="pick" data-testid={`${name}-${s}`}><input type="radio" name={name} checked={kept.scheme === s} onChange={() => onKeep({ scheme: s })} /><b>{title}</b><span>{text}</span></label>)}
    </div>
  </fieldset>
);

const LOOK_SAID: Record<Look, readonly [string, string]> = { auto: [t('自動'), t('依裝置調整')], high: [t('高'), t('最清晰')], mid: [t('中'), t('較順暢')], low: [t('低'), t('最省電')] };
const Looks = ({ kept, onKeep }: { kept: Kept; onKeep: (k: Partial<Kept>) => void }): ReactElement => (
  <fieldset className="choice">
    <legend>{t('畫質')}</legend>
    <div className="picks four">{LOOKS.map((l) => <label key={l} className="pick" data-testid={`look-${l}`}><input type="radio" name="look" checked={kept.look === l} onChange={() => onKeep({ look: l })} /><b>{LOOK_SAID[l][0]}</b><span>{LOOK_SAID[l][1]}</span></label>)}</div>
  </fieldset>
);

/** The finish of towers, cores and small ones; the same choice as on the big maps. */
const Finish = (): ReactElement => { const [on, setOn] = useState(quality.metal); return <button type="button" className="secondary" data-testid="metal" aria-pressed={on} onClick={() => { toggleMetal(); setOn(quality.metal); }}>{t('金屬材質：')}{on ? t('精細') : t('原版')}</button>; };

/** The mode as a whole: choice, match, result. */
export function Corridor({ straight }: { straight: Setup | null }): ReactElement {
  const [kept, setKept] = useState(recall), [setup, setSetup] = useState<Setup | null>(straight), [paused, setPaused] = useState(false), [end, setEnd] = useState<Tally | null>(null), help = useRef<HTMLDialogElement>(null), sound = useMemo(() => new Sound(), []);
  const onKeep = useCallback((k: Partial<Kept>): void => setKept((old) => { const now = { ...old, ...k }; keep(now); return now; }), []);
  useEffect(() => { sound.setVolume(kept.volume); sound.setMusic(kept.music); }, [sound, kept.volume, kept.music]);
  const leave = useCallback((): void => { const lang = new URLSearchParams(location.search).get('lang'); location.search = lang ? `?lang=${lang}` : ''; }, []);
  const begin = (six: number[]): void => { setEnd(null); setPaused(false); setSetup({ picks: six, me: 0, seed: ((Math.random() * 2 ** 31) | 0) || 1, wits: WITS[kept.wits], look: kept.look }); };
  const choose = (): void => { sound.hush(); setSetup(null); setEnd(null); setPaused(false); };
  const pause = useCallback((): void => setPaused((p) => !p), []), help_ = (): void => help.current!.showModal();
  return (
    <div className="shell cw" data-side={setup ? ROSTER[setup.picks[setup.me]].faction : undefined}>
      {setup
        ? <Field key={setup.seed} setup={setup} sound={sound} scheme={kept.scheme} look={kept.look} paused={paused || !!end} onPause={pause} onEnd={(m) => setEnd(tally(m))} />
        : <Choose kept={kept} onKeep={onKeep} onStart={begin} onLeave={leave} onHelp={help_} />}
      {setup && paused && !end && (
        <div className="overlay" data-testid="corridor-paused">
          <div className="sheet cw-sheet">
            <h2>{t('暫停')}</h2>
            <button type="button" className="primary" autoFocus data-testid="corridor-resume" onClick={pause}>{t('繼續對戰')}</button>
            {!matchMedia(THUMBS).matches && <Schemes name="scheme" kept={kept} onKeep={onKeep} />}
            <Looks kept={kept} onKeep={onKeep} />
            <label className="cw-volume"><span>{t('音量')}</span><input type="range" min="0" max="1" step="0.05" value={kept.volume} onChange={(e) => onKeep({ volume: Number(e.target.value) })} /></label>
            <div className="cw-two">
              <Finish />
              <button type="button" className="secondary" aria-pressed={kept.music} onClick={() => onKeep({ music: !kept.music })}>{kept.music ? t('關閉音樂') : t('開啟音樂')}</button>
              <button type="button" className="secondary" onClick={help_}>{t('操作與規則')}</button>
              <button type="button" className="secondary" onClick={() => begin([...setup.picks])}>{t('重新開始')}</button>
              <button type="button" className="secondary danger" data-testid="corridor-quit" onClick={choose}>{t('離開對戰')}</button>
            </div>
          </div>
        </div>
      )}
      {setup && end && (
        <div className="overlay" data-testid="corridor-result" data-won={end.won}>
          <div className="sheet wide cw-result">
            <header><h1>{end.won ? t('守住了主廊') : t('主廊失守')}</h1><p>{t('{0} 比 {1}，歷時 {2}', end.score[0], end.score[1], clock(end.time))}</p></header>
            <table>
              <thead><tr><th>{t('英雄')}</th><th>{t('等級')}</th><th>{t('擊倒')}</th><th>{t('倒下')}</th><th>{t('助攻')}</th><th>{t('傷害')}</th><th>{t('承受')}</th><th>{t('回復')}</th></tr></thead>
              <tbody>{end.rows.map((r) => <tr key={r.unit} data-foe={r.unit >= SIDE} data-me={r.unit === setup.me}><th scope="row"><img src={faceOf(HERO_IDS[r.who])} alt="" />{HEROES_SAID[HERO_IDS[r.who]].name}</th><td>{r.level}</td><td>{r.kills}</td><td>{r.falls}</td><td>{r.helps}</td><td>{r.dealt}</td><td>{r.taken}</td><td>{r.healed}</td></tr>)}</tbody>
            </table>
            <div className="actions">
              <button type="button" className="primary" autoFocus data-testid="corridor-again" onClick={choose}>{t('重新選角')}</button>
              <button type="button" className="secondary" data-testid="corridor-rematch" onClick={() => begin([...setup.picks])}>{t('同陣容再戰')}</button>
              <button type="button" className="secondary" onClick={leave}>{t('回到封面')}</button>
            </div>
          </div>
        </div>
      )}
      <dialog ref={help} className="sheet keys cw-keys" data-testid="corridor-keys" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <h2>{t('操作與規則')}</h2>
        {!matchMedia(THUMBS).matches && <Schemes name="keys" kept={kept} onKeep={onKeep} />}
        <dl className="controls">{(matchMedia(THUMBS).matches ? [BOTH[3], ...RULES] : [...KEYED[kept.scheme], ...BOTH, ...RULES]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <button type="button" className="primary" onClick={() => help.current!.close()}>{t('關閉')}</button>
      </dialog>
      <p className="cw-turn">{t('請把裝置橫放，主廊需要寬的畫面。')}</p>
    </div>
  );
}
