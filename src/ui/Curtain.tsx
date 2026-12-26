import { useEffect, useState, type ReactElement } from 'react';
import { FACTION_NAME } from '../data';
import type { HudState } from './game';
import { MAPS } from './setup';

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
  const [a, b] = hud.factions, name = hud.lesson?.title ?? (hud.campaign ? '戰場' : MAPS[hud.map].name);
  return (
    <div className={loading ? 'curtain' : 'curtain rising'} data-testid="curtain" role="status">
      <div className="curtain-plate">
        <p className="curtain-sides"><b className={a}>{FACTION_NAME[a]}</b><i aria-hidden="true">對</i><b className={b}>{FACTION_NAME[b]}</b></p>
        <span className="curtain-line" aria-hidden="true"><i /></span>
        <p className="curtain-map">{name}<small>正在載入戰場…</small></p>
      </div>
    </div>
  );
}
