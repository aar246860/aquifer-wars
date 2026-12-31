import { useEffect, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import type { BranchDef, BranchId } from '../data/branches';
import { UNITS } from '../i18n/names';
import { portrait } from '../render/sprites';
import { t } from '../i18n';
import type { BranchState } from './branch';
import type { Game, HudState } from './game';
import { ComputeMark, DataMark, Icon } from './icons';
import { said } from './touch/device';
import './branch.css';

/** The sign of each branch, the same geometry that its hall wears on the map. Drawn in a square of 48. */
const SIGN: Record<BranchId, ReactElement> = {
  lagging: <><ellipse cx="24" cy="24" rx="20" ry="9" transform="rotate(-24 24 24)" /><ellipse cx="24" cy="24" rx="20" ry="9" transform="rotate(24 24 24)" className="second" /><circle cx="24" cy="24" r="4" className="full" /></>,
  metamaterial: <><path d="M24 13l9.500 5.500v11L24 35l-9.500-5.500v-11z" className="full" /><path d="M2 24h6C14 24 14 6 24 6s10 18 16 18h6M2 24h6c6 0 6 18 16 18s10-18 16-18h6" /></>,
  fdm: <><path d="M6 6h36v36H6zM18 6v36M30 6v36M6 18h36M6 30h36" /><path d="M18 18h12v12H18z" className="full" /></>,
  meshless: <><path d="M12 13l14 6 12-9M26 19l-9 16M26 19l13 14M17 35l22-2" className="thin" /><circle cx="12" cy="13" r="4" className="full" /><circle cx="38" cy="10" r="3" className="full" /><circle cx="26" cy="19" r="5" className="full" /><circle cx="17" cy="35" r="4.500" className="full" /><circle cx="39" cy="33" r="3.500" className="full" /></>,
  attention: <><path d="M6 8l18 28L42 8M24 5v31" /><circle cx="24" cy="38" r="5" className="full" /><circle cx="6" cy="7" r="3" className="full" /><circle cx="24" cy="6" r="3" className="full" /><circle cx="42" cy="7" r="3" className="full" /></>,
  pinn: <><path d="M24 4l17 7v12c0 11-8 17-17 21C15 40 7 34 7 23V11z" /><path d="M14 20h20M14 28h20" className="wide" /></>,
  kriging: <><path d="M24 44V20M14 44h20" /><path d="M8 14a16 16 0 0 0 32 0z" className="full" /><path d="M24 14l9-10" /><circle cx="34" cy="4" r="3" className="full" /></>,
  ensemble: <><path d="M4 38C16 36 20 30 44 6M4 38c14 0 20-6 40-14M4 38c16 2 24 0 40 2M4 38c14-6 14-22 26-32" /><circle cx="5" cy="38" r="4" className="full" /></>,
};
export const BranchSign = ({ id, size = 48 }: { id: BranchId; size?: number }): ReactElement => (
  <svg className={`sign ${id}`} width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{SIGN[id]}</svg>
);

const Row = ({ tag, name, text, children }: { tag: string; name?: string; text: string; children?: ReactElement }): ReactElement => (
  <div className="branch-row"><dt>{tag}</dt><dd>{children}{name && <b>{name}</b>}<span>{text}</span></dd></div>
);

function Card({ d, state, onTake }: { d: BranchDef; state: BranchState; onTake: () => void }): ReactElement {
  const taken = state.chosen?.id === d.id, other = state.chosen !== null && !taken, unit = UNITS[d.morph.unit];
  return (
    <article className={`branch-card ${d.id}${taken ? ' taken' : other ? ' barred' : ''}`} data-testid={`branch-${d.id}`}>
      <header><BranchSign id={d.id} /><div title={d.science}><h3>{d.name}</h3><p>{d.play}</p></div></header>
      <dl>
        <Row tag={t('規則改寫')} name={d.rule.name} text={d.rule.text} />
        <Row tag={t('單位質變')} name={d.morph.name} text={d.morph.text}><img src={portrait(unit.id, 40)} alt={unit.name} width={40} height={40} /></Row>
        <Row tag={t('階段王牌')} name={d.power.name} text={d.power.text} />
        <Row tag={t('核心弱點')} text={d.weakness} />
        {taken && <Row tag={t('水文原理')} text={d.science} />}
      </dl>
      <button type="button" className={taken ? 'secondary' : 'primary'} data-testid={`take-${d.id}`} aria-disabled={state.step !== 'open' || !!state.why} disabled={state.chosen !== null} onClick={onTake}>
        {taken ? (state.step === 'building' ? state.label : t('已選定')) : other ? <><Icon name="lock" size={14} />{t('已鎖定')}</> : t('選定{0}', d.short)}
      </button>
    </article>
  );
}

/** Two cards, of which one can be had. The match goes on behind them, so they say it all at a glance. */
export function BranchPicker({ game, state }: { game: Game; state: BranchState }): ReactElement {
  const box = useRef<HTMLElement>(null), { pair, foe, chosen, why } = state, [d] = pair;
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  return (
    <section ref={box} tabIndex={-1} className="branch-picker" role="dialog" aria-label={t('選擇分支')} data-testid="branch-picker">
      <header className="branch-head">
        <h2>{chosen ? t('我方分支') : t('主堡升階：二選一')}</h2>
        <p>{chosen ? t('選定後整場有效') : t('選定後，另一條分支永久鎖定')}</p>
        <span className="branch-price"><span className="res"><DataMark /><b>{d.data}</b></span><span className="res"><ComputeMark /><b>{d.compute}</b></span><span className="res"><b>{d.seconds}</b><i>{t('秒')}</i></span></span>
        <button type="button" className="secondary branch-close" data-testid="branch-close" aria-label={t('關閉')} onClick={() => game.closeBranches()}>×</button>
      </header>
      <div className="branch-pair">{pair.map((b) => <Card key={b.id} d={b} state={state} onTake={() => game.chooseBranch(b.id)} />)}</div>
      <footer className="branch-foot">
        <p className="branch-foe">{foe ? <><BranchSign id={foe.id} size={20} /><b>{t('對手已選{0}', foe.short)}</b><span>{foe.weakness}</span></> : <span>{t('對手尚未選擇分支')}</span>}</p>
        {why && !chosen && <p className="branch-why" data-testid="branch-why">{why}</p>}
      </footer>
    </section>
  );
}

function Tip({ state }: { state: BranchState }): ReactElement {
  const d = state.chosen;
  return (
    <div className="tooltip">
      <div className="tip-head"><b>{d ? d.power.name : t('主堡升階：二選一')}</b><kbd>I</kbd></div>
      {d && <div className="tip-cost"><span className="res"><ComputeMark /><b>{d.power.compute}</b></span><span className="res"><i>{t('冷卻')}</i><b>{d.power.cooldown}</b><i>{t('秒')}</i></span></div>}
      <p>{d ? d.power.text : t('{0}或{1}，選定後另一條永久鎖定。', state.pair[0].short, state.pair[1].short)}</p>
      {d && <p className="tip-extra">{said(t('左鍵指定任何已探索的地面，小地圖也可以。'), t('指定位置後按「施放」，小地圖也可以。'))}</p>}
      {d && <p className="tip-extra">{t('我方弱點：{0}', d.weakness)}</p>}
      {state.foe && <p className="tip-extra">{t('對手{0}的弱點：{1}', state.foe.short, state.foe.weakness)}</p>}
      {d && <p className="tip-extra">{said(t('Shift + I 可再看一次兩張分支卡。'), t('選取主堡可再看一次兩張分支卡。'))}</p>}
      {state.why && <p className="tip-lock">{state.why}</p>}
    </div>
  );
}

/** Beside the ultimate: first the way to the choice, then the power that came with it. */
export function BranchSlot({ game, hud, state, small = false }: { game: Game; hud: HudState; state: BranchState; small?: boolean }): ReactElement {
  const [open, setOpen] = useState(false), { step, chosen, pair } = state, aiming = hud.powering ? ' aiming' : '';
  const button = (
    <button
      type="button" className={`ace-button branch-button${small ? ' t-ace' : ''} ${step}${aiming}`} data-testid="branch-button" data-step={step}
      aria-label={chosen ? chosen.power.name : t('選擇分支')} aria-pressed={hud.powering || hud.picking}
      onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
      onClick={(e) => { e.currentTarget.blur(); game.useBranch(); }}
    >
      {chosen ? <BranchSign id={chosen.id} size={small ? 32 : 56} /> : <span className="sign-pair">{pair.map((d) => <BranchSign key={d.id} id={d.id} size={small ? 21 : 34} />)}</span>}
      {(step === 'building' || step === 'waiting') && <span className="veil" style={{ '--left': 1 - state.progress } as CSSProperties} />}
      {state.left > 0 && <b className="count">{state.left}</b>}
      {step === 'locked' && <span className="shut"><Icon name="lock" size={small ? 12 : 14} /></span>}
      {!small && <kbd>I</kbd>}
    </button>
  );
  if (small) return button;
  return (
    <section className={`panel ace branch ${step}${aiming}`} aria-label={t('分支')} data-testid="branch-slot" data-step={step}>
      {open && !hud.picking && <Tip state={state} />}
      {button}
      <span className="ace-track"><span style={{ width: `${Math.round(state.progress * 100)}%` }} /></span>
      <b className="ace-label" data-testid="branch-label">{hud.powering ? t('選擇落點') : state.label}</b>
      <span className="ace-detail">{state.detail}</span>
    </section>
  );
}
