import { useState, type CSSProperties, type ReactElement } from 'react';
import { portrait } from '../render/sprites';
import type { Game, HudState } from './game';
import { ComputeMark, Icon } from './icons';
import { said } from './touch/device';
import { t } from '../i18n';

/** What it does, what it costs and what is missing. */
export function AceTip({ ace }: { ace: HudState['ace'] }): ReactElement {
  return (
    <div className="tooltip">
      <div className="tip-head"><b>{ace.name}</b><kbd>U</kbd></div>
      <div className="tip-cost">
        {ace.cost.compute > 0 && <span className="res"><ComputeMark /><b>{ace.cost.compute}</b></span>}
        {ace.charge !== null && <span className="res"><i>{t('充能')}</i><b>{ace.charge}/{ace.cost.charge}</b></span>}
        <span className="res"><i>{t('冷卻')}</i><b>{ace.cost.cooldown}</b><i>{t('秒')}</i></span>
      </div>
      <p>{ace.text}</p>
      <p className="tip-extra">{ace.global ? t('涵蓋全圖，按下後立即施放，不需指定落點。') : said(t('左鍵指定任何已探索的地面，小地圖也可以。'), t('指定位置後按「施放」，小地圖也可以。'))}</p>
      {ace.why && <p className="tip-lock">{ace.why}</p>}
    </div>
  );
}

/** The ultimate has a place of its own beside the command card, whatever is selected. */
export function AceSlot({ game, hud }: { game: Game; hud: HudState }): ReactElement {
  const [open, setOpen] = useState(false);
  const { ace, aiming } = hud;
  const locked = ace.stage === 'barracks' || ace.stage === 'building';
  return (
    <section className={`panel ace ${ace.stage}${aiming ? ' aiming' : ''}`} aria-label={t('王牌')} data-testid="ace" data-stage={ace.stage}>
      {open && <AceTip ace={ace} />}
      <button
        className="ace-button" data-testid="ace-button" aria-label={ace.name} aria-disabled={ace.stage !== 'ready'} aria-pressed={aiming}
        onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        onClick={(e) => { e.currentTarget.blur(); game.aimUltimate(); }}
      >
        <img src={portrait(ace.building, 72)} alt="" width={72} height={72} className={locked ? 'dark' : ''} />
        {(ace.stage === 'site' || ace.stage === 'waiting') && <span className="veil" style={{ '--left': 1 - ace.progress } as CSSProperties} />}
        {ace.left > 0 && <b className="count">{ace.left}</b>}
        {locked && <span className="shut"><Icon name="lock" size={14} /></span>}
        <kbd>U</kbd>
      </button>
      <span className="ace-track"><span style={{ width: `${Math.round(ace.progress * 100)}%` }} /></span>
      <b className="ace-label" data-testid="ace-label">{aiming ? t('選擇落點') : ace.label}</b>
      <span className="ace-detail">{ace.detail}</span>
    </section>
  );
}
