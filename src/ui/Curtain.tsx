import { useEffect, useState, type ReactElement } from 'react';
import { FACTION_NAME } from '../i18n/names';
import type { HudState } from './game';
import { SideMark } from './Crowd';
import { FACTION_SHORT, MAPS } from './setup';
import { t } from '../i18n';

/** ms in which the curtain rises; the match runs already. As long as the transition in the styles. */
const RISE = 420;

/** Between the menu and the field, until the picture of the battle is ready. It never comes back during a match. */
export function Curtain({ hud }: { hud: HudState }): ReactElement | null {
  const { loading } = hud, [there, setThere] = useState(loading);
  // In the same picture as the field: nothing of it may be seen before the curtain is down.
  if (loading && !there) setThere(true);
  useEffect(() => {
    if (loading) return;
    const t = setTimeout(() => setThere(false), RISE);
    return () => clearTimeout(t);
  }, [loading]);
  if (!there) return null;
  const sides = hud.factions, { crowd } = hud, name = hud.lesson?.title ?? (hud.campaign ? t('戰場') : MAPS[hud.map].name);
  return (
    <div className={loading ? 'curtain' : 'curtain rising'} data-testid="curtain" role="status">
      <div className="curtain-plate">
        {crowd
          ? <p className="curtain-sides many">{crowd.map((s) => <b key={s.id} className={s.faction}><SideMark slot={s.slot} size={20} />{FACTION_SHORT[s.faction]}</b>)}</p>
          : <p className="curtain-sides"><b className={sides[0]}>{FACTION_NAME[sides[0]]}</b><i aria-hidden="true">{t('對')}</i><b className={sides[1]}>{FACTION_NAME[sides[1]]}</b></p>}
        <span className="curtain-line" aria-hidden="true"><i /></span>
        <p className="curtain-map">{name}<small>{t('正在載入戰場…')}</small></p>
      </div>
    </div>
  );
}
