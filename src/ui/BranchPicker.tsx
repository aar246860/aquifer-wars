import { useEffect, useRef, useState, type CSSProperties, type FocusEvent, type PointerEvent, type ReactElement } from 'react';
import type { BranchDef, BranchId } from '../data/branches';
import { UNITS } from '../i18n/names';
import { t } from '../i18n';
import type { BranchState } from './branch';
import { WORDS } from './branchWords';
import type { Game, HudState } from './game';
import { ComputeMark, DataMark, Icon } from './icons';
import { branchBanner, branchUnit } from './shell/art';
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

/** What each rule does, in one sign. Drawn in a square of 48. */
const RULE: Record<BranchId, ReactElement> = {
  lagging: <><path d="M2 24h12M9 18l6 6-6 6" className="second" /><circle cx="32" cy="24" r="13" /><path d="M32 15v9l6 5" /></>,
  metamaterial: <><path d="M2 34h6c10 0 8-22 18-22h18M37 5l7 7-7 7" /><circle cx="27" cy="34" r="7" className="full" /></>,
  fdm: <><path d="M4 20h14v14H4zM30 20h14v14H30z" /><path d="M18 27h12" className="wide" /><path d="M11 20v-8h26v8" className="second" /><path d="M4 42h40" className="thin" /></>,
  meshless: <><circle cx="16" cy="18" r="13" className="second" /><circle cx="32" cy="18" r="13" className="second" /><circle cx="24" cy="32" r="13" className="second" /><circle cx="16" cy="18" r="3.500" className="full" /><circle cx="32" cy="18" r="3.500" className="full" /><circle cx="24" cy="32" r="3.500" className="full" /></>,
  attention: <><path d="M3 24C11 11 37 11 45 24 37 37 11 37 3 24z" /><circle cx="24" cy="24" r="7" className="full" /></>,
  pinn: <><path d="M3 20h42" className="wide" /><path d="M7 30h8v13H7zM20 20h8v23h-8zM33 33h8v10h-8z" className="full" /><path d="M20 13V5h8v8" className="second" /></>,
  kriging: <><circle cx="24" cy="24" r="19" /><path d="M15 15l9 9-9 9M25 15l9 9-9 9" className="second" /></>,
  ensemble: <><path d="M12 24L33 9M12 24h22M12 24l21 15" className="second" /><circle cx="10" cy="24" r="6.500" className="full" /><circle cx="37" cy="8" r="4.500" /><circle cx="39" cy="24" r="4.500" /><circle cx="37" cy="40" r="4.500" /></>,
};
/** What each power does to the ground, in one sign. Drawn in a square of 48. */
const POWER: Record<BranchId, ReactElement> = {
  lagging: <><path d="M40 24a16 16 0 1 1-7-13.2M34 3v9h-9" /><path d="M16 24h16M26 18l6 6-6 6" className="second" /></>,
  metamaterial: <><path d="M18 8h12l10 10v12L30 40H18L8 30V18z" /><path d="M1 24h7c6 0 6-9 16-9s10 9 16 9h7" className="second" /><circle cx="24" cy="26" r="4" className="full" /></>,
  fdm: <><path d="M10 4v14M24 4v22M38 4v14" /><path d="M6 20h8v8H6zM34 20h8v8h-8zM20 28h8v8h-8z" className="full" /><path d="M4 42h40" className="thin" /></>,
  meshless: <><path d="M24 24L8 8M24 24L42 12M24 24L10 40M24 24l16 15" className="second" /><path d="M14 6H6v8M36 42h8v-8" /><circle cx="24" cy="24" r="6" className="full" /><circle cx="42" cy="12" r="3" className="full" /><circle cx="10" cy="40" r="3" className="full" /></>,
  attention: <><circle cx="24" cy="24" r="13" /><path d="M24 2v12M24 34v12M2 24h12M34 24h12" /><circle cx="24" cy="24" r="4" className="full" /></>,
  pinn: <><path d="M3 24c3-14 6-14 9 0s5 11 8 0 4-5 7 0h18" className="wide" /><path d="M6 6h36M6 42h36" className="second" /></>,
  kriging: <><path d="M24 5c12 0 19 7 19 18S36 43 24 43 5 35 5 23 12 5 24 5z" /><path d="M24 13c7 0 11 4 11 10s-4 12-11 12-11-5-11-12 4-10 11-10z" className="second" /><path d="M9 9l30 30" className="wide" /></>,
  ensemble: <><path d="M24 24c0-8 12-8 12 1S23 39 15 33 9 10 24 7s21 8 20 19" /><circle cx="24" cy="24" r="4" className="full" /><circle cx="8" cy="36" r="2.6" className="full" /><circle cx="43" cy="35" r="2.6" className="full" /></>,
};
const Drawn = ({ id, of }: { id: BranchId; of: Record<BranchId, ReactElement> }): ReactElement => <svg className={`sign ${id}`} width="48" height="48" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{of[id]}</svg>;

type Part = 'rule' | 'unit' | 'power' | 'science';

function Leaf({ d, state, struck, onTake }: { d: BranchDef; state: BranchState; struck: BranchId | null; onTake: () => void }): ReactElement {
  const taken = state.chosen?.id === d.id, other = state.chosen !== null && !taken, unit = UNITS[d.morph.unit], words = WORDS[d.id];
  // Pointing shows a text, a click or a tap holds it until the next one.
  const [over, setOver] = useState<Part | null>(null), [held, setHeld] = useState<Part | null>(null), part = over ?? held;
  const full: Record<Part, { tag: string; name: string; text: string; of?: string }> = {
    rule: { tag: t('規則改寫'), ...d.rule }, unit: { tag: t('單位質變'), name: d.morph.name, text: d.morph.text, of: unit.name },
    power: { tag: t('階段王牌'), name: d.power.name, text: d.power.text }, science: { tag: t('水文原理'), name: d.name, text: d.science },
  };
  const ways = (p: Part) => ({
    type: 'button' as const, 'aria-expanded': part === p, 'aria-describedby': part === p ? `full-${d.id}` : undefined, 'data-testid': `part-${d.id}-${p}`,
    onPointerEnter: (e: PointerEvent) => { if (e.pointerType === 'mouse') setOver(p); }, onPointerLeave: () => setOver(null),
    onFocus: (e: FocusEvent<HTMLButtonElement>) => { if (e.currentTarget.matches(':focus-visible')) setOver(p); }, onBlur: () => { setOver(null); setHeld(null); },
    onClick: () => { setHeld((h) => (h === p ? null : p)); },
  });
  const core = (p: 'rule' | 'unit' | 'power', line: string, sign: ReactElement): ReactElement => (
    <button className={`core ${p}`} {...ways(p)}><span className="medal">{sign}</span><small>{full[p].tag}</small><b>{full[p].name}</b><span className="line">{line}</span></button>
  );
  return (
    <article className={`leaf ${d.faction} ${d.id}${taken ? ' taken' : other ? ' barred' : ''}${struck === d.id ? ' struck' : ''}`} data-testid={`branch-${d.id}`}>
      <div className="leaf-art"><img src={branchBanner(d.id)} alt="" width={1120} height={630} draggable={false} /></div>
      <header><BranchSign id={d.id} size={40} /><div><h3>{d.name}</h3><p>{d.play}</p></div></header>
      <div className="cores">
        {core('rule', words.rule, <Drawn id={d.id} of={RULE} />)}
        {core('unit', words.unit, <img src={branchUnit(d.id)} alt={unit.name} width={192} height={192} draggable={false} />)}
        {core('power', words.power, <Drawn id={d.id} of={POWER} />)}
      </div>
      <p className="weak"><i>{t('核心弱點')}</i><span>{words.weak}</span>{taken && <button className="science" {...ways('science')}>{t('水文原理')}</button>}</p>
      <button type="button" className="take" data-testid={`take-${d.id}`} aria-disabled={state.step !== 'open' || !!state.why} disabled={state.chosen !== null || struck !== null} onClick={onTake}>
        {taken ? (state.step === 'building' ? state.label : t('已選定')) : other ? <><Icon name="lock" size={14} />{t('已鎖定')}</> : t('選定{0}', d.short)}
      </button>
      <div id={`full-${d.id}`} className="whole" hidden={!part}>{part && <><small>{full[part].tag}{full[part].of && <i>{full[part].of}</i>}</small><b>{full[part].name}</b><p>{full[part].text}</p></>}</div>
    </article>
  );
}

/** Two leaves of one gate, of which one can be had. The match goes on behind them, so they say it all at a glance. */
export function BranchPicker({ game, state, touch, stock, unseen = false }: { game: Game; state: BranchState; touch: boolean; /** Drawn once while the curtain of the match is down, so that the graphics card knows all of it before it is needed. */ unseen?: boolean; stock?: { data: number; compute: number; clock: string } }): ReactElement {
  const box = useRef<HTMLElement>(null), { pair, foe, why } = state, [d] = pair, chosen = state.chosen, [struck, setStruck] = useState<BranchId | null>(null), settled = chosen && !struck, short = stock && !chosen ? stock : null;
  useEffect(() => {
    if (unseen) return;
    const own = box.current!, rite = own.parentElement!, behind = Array.from(rite.parentElement!.children).filter((e): e is HTMLElement => e instanceof HTMLElement && e !== rite && !e.matches('.topbar') && !e.inert);
    // The field and its panels cannot be reached by keys or readers meanwhile; the bar above the gate can.
    for (const e of behind) e.inert = true;
    own.focus({ preventScroll: true });
    return () => {
      const at = document.activeElement, keys = at !== own && own.contains(at) && at!.matches(':focus-visible');
      for (const e of behind) e.inert = false;
      if (keys) document.querySelector<HTMLElement>('[data-testid="branch-button"]')?.focus({ preventScroll: true });
    };
  }, [unseen]);
  const take = (id: BranchId): void => {
    // Whoever cannot have it yet is told why, without any ceremony.
    if (state.step !== 'open' || state.why) { game.chooseBranch(id); return; }
    // The order goes out at once. The light and the sound only answer it, so closing the gate early takes nothing back.
    setStruck(id); game.sealBranch(); game.chooseBranch(id);
  };
  return (
    <div className={unseen ? 'rite faint' : 'rite'} aria-hidden={unseen || undefined} data-testid="branch-rite" onPointerDown={(e) => { if (e.target === e.currentTarget && !struck) game.closeBranches(); }}>
      <section ref={box} tabIndex={-1} className="branch-picker" role="dialog" aria-label={t('選擇分支')} data-testid="branch-picker">
        <header className="branch-head">
          <div><h2>{settled ? t('我方分支') : t('主堡升階：二選一')}</h2><p>{settled ? t('選定後整場有效') : t('選定後，另一條分支永久鎖定')}</p></div>
          {stock && <span className="branch-stock">{chosen && <><span className="res"><DataMark /><b>{stock.data}</b></span><span className="res"><ComputeMark /><b>{stock.compute}</b></span></>}<b>{stock.clock}</b></span>}
          {!chosen && <span className="branch-price"><small>{t('費用')}</small><span className="res"><DataMark /><b className={short && short.data < d.data ? 'lack' : ''}>{d.data}</b>{short && <i>/ {short.data}</i>}</span><span className="res"><ComputeMark /><b className={short && short.compute < d.compute ? 'lack' : ''}>{d.compute}</b>{short && <i>/ {short.compute}</i>}</span><span className="res"><b>{state.seconds}</b><i>{t('秒')}</i></span></span>}
          <button type="button" className="secondary branch-close" data-testid="branch-close" aria-label={t('關閉')} onClick={() => game.closeBranches()}>×</button>
        </header>
        <div className="branch-pair">{pair.map((b) => <Leaf key={b.id} d={b} state={state} struck={struck} onTake={() => take(b.id)} />)}</div>
        <footer className="branch-foot">
          <p className="branch-foe">{foe ? <><BranchSign id={foe.id} size={20} /><b>{t('對手已選{0}', foe.short)}</b><span>{WORDS[foe.id].weak}</span></> : <span>{state.many ? t('各方的分支列在戰場上方') : t('對手尚未選擇分支')}</span>}</p>
          {!chosen && <p className="branch-once">{t('選定後，另一條分支永久鎖定')}</p>}
          {why && !chosen ? <p className="branch-why" data-testid="branch-why">{why}</p> : <p className="branch-how">{touch ? t('點一下看完整說明') : t('移到圖示上看完整說明')}</p>}
        </footer>
      </section>
    </div>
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
  const [open, setOpen] = useState(false), { step, chosen, pair } = state, [one, two] = pair, aiming = hud.powering ? ' aiming' : '';
  // The pictures of the cards are there, and unpacked, before anybody asks for them.
  useEffect(() => { for (const { id } of [one, two]) for (const src of [branchBanner(id), branchUnit(id)]) if (src) { const i = new Image(); i.src = src; void i.decode().catch(() => undefined); } }, [one, two]);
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
