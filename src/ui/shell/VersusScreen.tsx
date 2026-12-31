import { useEffect, useRef, type ReactElement } from 'react';
import type { FactionId } from '../../data';
import { FACTION_NAME, quote } from '../../i18n/names';
import type { Game, HudState } from '../game';
import { PHYSICS_MODES, type PhysicsMode } from '../../engine/physics/engine';
import { COMPUTED, DIFFICULTIES, FACTIONS, MAPS, PHYSICS, RULES, choose, type Difficulty, type MapId } from '../setup';
import { FACE, answer } from './faces';
import { Painted, Tools } from './parts';
import { StageView, Still } from './StageView';
import { INSTRUMENT } from './telemetry';
import { t } from '../../i18n';

/** Choice of sides, opponent and ground before a match. The rings are plain radio buttons, so the keyboard works as well. */
export function VersusScreen({ game, hud }: { game: Game; hud: HudState }): ReactElement {
  const { setup } = hud, { faction, spectate = false } = setup, hovered = useRef<FactionId | null>(null), latest = useRef(faction);
  latest.current = faction;
  const pickPhysics = (mode: PhysicsMode): void => { const { physics: _, lag: __, ...rest } = setup; game.setSetup(mode === 'pde2d' ? { ...rest, physics: mode } : rest); };
  // Whoever is only flicking through the sides does not load them all.
  useEffect(() => { const t = setTimeout(() => game.fetchAhead([faction, setup.opponent]), 400); return () => clearTimeout(t); }, [game, faction, setup.opponent]);
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (document.querySelector('dialog[open]')) return;
      if (e.code === 'Escape') { game.openTitle(); return; }
      // Within a group of radio buttons the arrows belong to that group.
      const step = e.code === 'ArrowRight' ? 1 : e.code === 'ArrowLeft' ? -1 : 0;
      if (!step || e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      game.pickFaction(FACTIONS[(FACTIONS.indexOf(latest.current) + step + FACTIONS.length) % FACTIONS.length]);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [game]);
  return (
    <form className="versus" data-testid="versus-screen" onSubmit={(e) => { e.preventDefault(); game.start(); }}>
      <header className="versus-head">
        <div className="versus-lead">
          <button type="button" className="plate small" data-testid="to-title" onClick={() => game.openTitle()}>{t('返回')}</button>
          <h1>{spectate ? t('選擇對戰組合') : t('選擇你的解法')}</h1>
        </div>
        <fieldset className="switch">
          <legend className="unseen">{t('對戰模式')}</legend>
          {([[false, 'play', t('親自指揮')], [true, 'spectate', t('電腦觀戰')]] as const).map(([on, id, name]) => (
            <label key={id} data-testid={`mode-${id}`}>
              <input type="radio" name="mode" checked={spectate === on} onChange={() => game.setSetup({ ...setup, spectate: on })} />
              <b>{name}</b>
            </label>
          ))}
        </fieldset>
        <Tools game={game} hud={hud} />
      </header>
      <div className="stage-box">
        <StageView chosen={faction} hovered={hovered} />
        <fieldset className="rings">
          <legend className={spectate ? 'side-tag' : 'unseen'}>{spectate ? t('陣營 A（電腦）') : t('我方陣營')}</legend>
          {FACTIONS.map((f) => (
            <label key={f} className={`ring ${f}`} data-testid={`faction-${f}`} onPointerEnter={() => { hovered.current = f; }} onPointerLeave={() => { hovered.current = null; }}>
              <Still faction={f} />
              <input type="radio" name="faction" checked={faction === f} onChange={() => game.pickFaction(f)} />
              {f === faction ? (
                <span className="telemetry" data-testid="telemetry">
                  <span className="telemetry-who"><b>{FACTION_NAME[f]}</b><strong>{FACE[f].who}</strong><small>{FACE[f].office}</small><q>{quote(answer(f).text).replaceAll('|', '')}</q></span>
                  <Painted className="telemetry-mesh" paint={INSTRUMENT[f]} />
                </span>
              ) : <span className="ring-name"><b>{FACTION_NAME[f]}</b><i>{FACE[f].who}</i></span>}
            </label>
          ))}
        </fieldset>
        {hud.setupNote && <p className="setup-note" role="status" data-testid="setup-note">{hud.setupNote}</p>}
      </div>
      <div className="tactics">
        <section className={`dossier ${faction}`}><p>{FACE[faction].text}</p></section>
        <div className="tactics-rows">
          <fieldset className="choice">
            <legend>{spectate ? t('陣營 B（電腦）') : t('電腦對手')}</legend>
            <div className="picks four">
              {FACTIONS.map((f) => (
                <label key={f} className={`pick ${f}`} data-testid={`opponent-${f}`} title={f === faction ? (spectate ? t('陣營 A 已選用') : t('我方已選用')) : undefined}>
                  <input type="radio" name="opponent" disabled={f === faction} checked={setup.opponent === f} onChange={() => game.setSetup(choose(setup, { opponent: f }))} />
                  <b>{FACTION_NAME[f]}</b>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="choice">
            <legend>{t('電腦難度')}</legend>
            <div className="picks two">
              {(Object.keys(DIFFICULTIES) as Difficulty[]).map((d) => (
                <label key={d} className="pick" data-testid={`difficulty-${d}`} title={DIFFICULTIES[d].text}>
                  <input type="radio" name="difficulty" checked={setup.difficulty === d} onChange={() => game.setSetup(choose(setup, { difficulty: d }))} />
                  <b>{DIFFICULTIES[d].name}</b>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="choice physics">
            <legend>{t('地下水模式')}</legend>
            <div className="picks two">
              {PHYSICS_MODES.map((k) => (
                <label key={k} className="pick" data-testid={`physics-${k}`}>
                  <input type="radio" name="physics" checked={(setup.physics ?? 'legacy') === k} onChange={() => pickPhysics(k)} />
                  <b>{PHYSICS[k].name}</b><span>{PHYSICS[k].text}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="choice physics rules">
            <legend>{t('對戰規則')}</legend>
            <div className="picks two">
              {(['classic', 'branches'] as const).map((k) => (
                <label key={k} className="pick" data-testid={`rules-${k}`}>
                  <input type="radio" name="rules" checked={!!setup.branches === (k === 'branches')} onChange={() => { const { branches: _, ...rest } = setup; game.setSetup(k === 'branches' ? { ...rest, branches: true } : rest); }} />
                  <b>{RULES[k].name}</b><span>{RULES[k].text}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="choice maps">
            <legend>{t('戰場地圖')}</legend>
            <div className="picks three">
              {(Object.keys(MAPS) as MapId[]).map((m) => (
                <label key={m} className="pick tall" data-testid={`map-${m}`}>
                  <input type="radio" name="map" checked={setup.map === m} onChange={() => game.setSetup(choose(setup, { map: m }))} />
                  <b>{MAPS[m].name}</b><span>{setup.physics ? COMPUTED[m] : MAPS[m].text}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <button type="submit" className="plate lit go" data-testid="start" autoFocus><b>{spectate ? t('開始觀戰') : t('開始對戰')}</b><span>Enter</span><small>{[FACTION_NAME[setup.opponent], DIFFICULTIES[setup.difficulty].name, MAPS[setup.map].name].join('・')}</small></button>
      </div>
    </form>
  );
}
