import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { fillUp, fits, put, redraw, REDRAWS, swap } from '../sim/draft';
import { SIDE } from '../sim/field';
import { HERO_IDS, ROSTER } from '../sim/roster';
import { HEROES_SAID, ROLE_SAID, t } from '../words';
import { KEYS } from '../input';
import { stageOf } from '../gl/workshop';
import { faceOf } from './faces';
import { Hall } from './Hall';
import { Icon, skillSign } from './icons';
import { shutOut, type Kept, type Wits } from './kept';

const WITS_SAID: Record<Wits, string> = { easy: t('入門'), even: t('標準'), hard: t('困難') };
const words = (h: number): (typeof HEROES_SAID)[keyof typeof HEROES_SAID] => HEROES_SAID[HERO_IDS[h]];

/** Who plays whom: drawn by lot or chosen. */
export function Choose({ kept, onKeep, onStart, onLeave, onHelp }: { kept: Kept; onKeep: (k: Partial<Kept>) => void; onStart: (six: number[]) => void; onLeave: () => void; onHelp: () => void }): ReactElement {
  const shut = useMemo(() => shutOut(location.search), []), lot = kept.way === 'lot', gone = useRef(new Set<number>());
  const deal = (): number[] => fillUp([-1, -1, -1, -1, -1, -1], Math.random, shut);
  const [drawnSix, setDrawn] = useState(deal), [left, setLeft] = useState(REDRAWS), [freeSix, setFree] = useState(deal), [place, setPlace] = useState(0), [told, setTold] = useState(0);
  const six = lot ? drawnSix : freeSix, shown = lot ? six[0] : six[place], hero = ROSTER[shown], said = words(shown), keys = KEYS[matchMedia('(pointer: coarse)').matches ? 'mouse' : kept.scheme];
  const again = (): void => { if (left < 1) return; gone.current.add(six[0]); setDrawn(redraw(six, Math.random, shut, gone.current)); setLeft(left - 1); };
  const take = (h: number): void => { if (!shut.has(h)) setFree(fillUp(put(freeSix, place, h), Math.random, shut)); };
  const start = (): void => onStart([...six]);
  // The stage is built while the player reads.
  useEffect(() => { const id = setTimeout(() => { stageOf().catch(() => undefined); }, 600); return () => clearTimeout(id); }, []);
  useEffect(() => { const key = (e: KeyboardEvent): void => { if (e.code === 'Escape' && !document.querySelector('dialog[open]')) onLeave(); }; addEventListener('keydown', key); return () => removeEventListener('keydown', key); }, [onLeave]);
  return (
    <form className="cw-choose shell" data-side={hero.faction} data-testid="corridor-choose" data-way={kept.way} onSubmit={(e) => { e.preventDefault(); start(); }}>
      <header className="versus-head">
        <div className="versus-lead"><button type="button" className="plate small" data-testid="corridor-leave" onClick={onLeave}>{t('返回')}</button><h1>{t('主廊亂鬥')}</h1></div>
        <fieldset className="switch">
          <legend className="unseen">{t('選角方式')}</legend>
          {([['lot', t('隨機亂鬥')], ['free', t('自由選角')]] as const).map(([w, name]) => <label key={w} data-testid={`way-${w}`}><input type="radio" name="way" checked={kept.way === w} onChange={() => onKeep({ way: w })} /><b>{name}</b></label>)}
        </fieldset>
        <div className="shell-tools"><button type="button" className="plate small" data-testid="corridor-help" onClick={onHelp}>{t('操作與規則')}</button></div>
      </header>
      <section className="cw-show">
        <Hall id={HERO_IDS[shown]} />
        <div className="cw-who" key={shown}>
          <span className="cw-role">{ROLE_SAID[hero.role]}・{hero.reach < 100 ? t('近戰') : t('遠程')}</span>
          <h2 data-testid="corridor-hero">{said.name}</h2><small>{said.office}</small><p>{said.line}</p>
        </div>
        <ol className="cw-skills" aria-label={t('技能')}>
          <li className={told === 0 ? 'on' : ''}><button type="button" onClick={() => setTold(0)}><i className="cw-key">{t('被動')}</i><b>{said.passive[0]}</b></button><p>{said.passive[1]}</p></li>
          {said.skills.map(([name, text], i) => <li key={name} className={told === i + 1 ? 'on' : ''}><button type="button" onClick={() => setTold(i + 1)}><Icon sign={skillSign(hero.id, i)} /><kbd>{keys[i]}</kbd><b>{name}</b><em>{t('{0} 秒', hero.skills[i].cd)}</em></button><p>{text}</p></li>)}
        </ol>
      </section>
      <section className="cw-tray">
        <div className="cw-team" role="group" aria-label={t('我方')}>
          {six.slice(0, SIDE).map((h, i) => {
            const me = i === 0, on = lot ? me : place === i;
            return (
              <button key={i} type="button" className="cw-slot plate" data-me={me} data-on={on} data-testid={`slot-${i}`} aria-pressed={lot ? undefined : on} disabled={lot && me} onClick={() => (lot ? setDrawn(swap(six, i)) : setPlace(i))}>
                <img src={faceOf(HERO_IDS[h])} alt="" /><span><b>{words(h).name}</b><small>{me ? t('你') : lot ? t('與隊友互換') : t('隊友')}</small></span>
              </button>
            );
          })}
        </div>
        {lot ? (
          <button type="button" className="plate cw-again" data-testid="redraw" disabled={left < 1} onClick={again}><b>{t('重抽')}</b><span>{t('剩 {0} 次', left)}</span></button>
        ) : (
          <div className="cw-pool" role="group" aria-label={t('英雄')}>
            {HERO_IDS.map((id, h) => {
              const locked = shut.has(h), mine = six.slice(0, SIDE).includes(h);
              return (
                <button key={id} type="button" className="cw-tile" data-testid={`hero-${id}`} data-on={six[place] === h} data-mine={mine} data-clash={!fits(six.slice(0, SIDE), place, h) && !mine} disabled={locked} title={locked ? t('完成劇情戰役第 6 關後開放') : undefined} onClick={() => take(h)}>
                  <img src={locked ? undefined : faceOf(id)} alt="" /><span>{locked ? t('無署名') : words(h).name}</span>{locked && <small>{t('通關戰役後開放')}</small>}
                </button>
              );
            })}
          </div>
        )}
        <div className="cw-foes" role="group" aria-label={t('敵方')}><span>{t('敵方')}</span><div>{six.slice(SIDE).map((h) => <img key={h} src={faceOf(HERO_IDS[h])} alt={words(h).name} title={words(h).name} />)}</div></div>
        <fieldset className="choice cw-wits">
          <legend>{t('電腦難度')}</legend>
          <div className="picks three">{(Object.keys(WITS_SAID) as Wits[]).map((w) => <label key={w} className="pick" data-testid={`wits-${w}`}><input type="radio" name="wits" checked={kept.wits === w} onChange={() => onKeep({ wits: w })} /><b>{WITS_SAID[w]}</b></label>)}</div>
        </fieldset>
        <button type="submit" className="plate lit go" data-testid="corridor-start"><b>{t('開始對戰')}</b><span>{t('3 對 3，約 5 到 8 分鐘')}</span></button>
      </section>
    </form>
  );
}
