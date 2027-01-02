import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { FactionId } from '../../data';
import { FACTION_NAME, quote } from '../../i18n/names';
import type { Game, HudState } from '../game';
import { PHYSICS_MODES, type PhysicsMode } from '../../engine/physics/engine';
import { COMPUTED, DIFFICULTIES, FACTIONS, FORMATS, MAPS, PEACE, PHYSICS, PRESETS, RULES, TURBO_TEXT, applyPreset, choose, difficultyText, digest, lineup, presetOf, type Difficulty, type Format, type MapId, type PresetId } from '../setup';
import { FACE, answer } from './faces';
import { Painted, Tools } from './parts';
import { StageView, Still } from './StageView';
import { INSTRUMENT } from './telemetry';
import { t } from '../../i18n';

const PRESET_IDS = Object.keys(PRESETS) as PresetId[], DIFFICULTY_IDS = Object.keys(DIFFICULTIES) as Difficulty[], FORMAT_IDS = Object.keys(FORMATS) as Format[], MAP_IDS = Object.keys(MAPS) as MapId[];
const PEACE_IDS = [0, 300, 480] as const, TURBO_IDS = ['off', 'on'] as const, RULE_IDS = ['classic', 'branches'] as const;

interface PicksProps<K extends string | number> {
  name: string; legend: string; ids: readonly K[]; chosen: K | null | undefined; label: (id: K) => { name: string; text?: string }; onPick: (id: K) => void;
  /** Name of a choice for the tests, where its value does not say it. */
  id?: (id: K) => string; off?: (id: K) => boolean; title?: (id: K) => string | undefined;
  /** The second line of each choice is shown, and not only told by the pointer. */
  wide?: boolean;
  /** Each choice in the colour of its school. */
  tint?: boolean;
  className?: string;
}
/** One row of the setup: radio buttons, so the keyboard works as well. */
function Picks<K extends string | number>({ name, legend, ids, chosen, label, onPick, id = String, off, title, wide = false, tint = false, className = '' }: PicksProps<K>): ReactElement {
  return (
    <fieldset className={`choice ${name} ${className}`}>
      <legend>{legend}</legend>
      <div className="picks">
        {ids.map((k) => {
          const { name: text, text: more } = label(k);
          return (
            <label key={k} className={tint ? `pick ${k}` : 'pick'} data-testid={`${name}-${id(k)}`} title={title?.(k) ?? more}>
              <input type="radio" name={name} checked={chosen === k} disabled={off?.(k)} onChange={() => onPick(k)} />
              <b>{text}</b>{wide && more && <span>{more}</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Choice of sides, opponent and ground before a match. The rings are plain radio buttons, so the keyboard works as well. */
export function VersusScreen({ game, hud }: { game: Game; hud: HudState }): ReactElement {
  const { setup } = hud, { faction, spectate = false } = setup, hovered = useRef<FactionId | null>(null), latest = useRef(faction);
  const [tuning, setTuning] = useState(false), wanted = lineup(setup).join(' '), { says, rules } = digest(setup);
  latest.current = faction;
  const pickPhysics = (mode: PhysicsMode): void => { const { physics: _, lag: __, ...rest } = setup; game.setSetup(mode === 'pde2d' ? { ...rest, physics: mode } : rest); };
  // Whoever is only flicking through the sides does not load them all.
  useEffect(() => { const t = setTimeout(() => game.fetchAhead(wanted.split(' ') as FactionId[]), 400); return () => clearTimeout(t); }, [game, wanted]);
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
              <input type="radio" name="mode" checked={spectate === on} onChange={() => game.setSetup(choose(setup, { spectate: on }))} />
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
        <section className={`dossier ${faction}`}><p>{FACE[faction].text}</p><p className="brief" data-testid="brief">{setup.physics ? COMPUTED[setup.map] : MAPS[setup.map].text}</p></section>
        <div className="tactics-rows">
          <Picks name="preset" wide legend={t('模式預設')} ids={PRESET_IDS} chosen={presetOf(setup)} label={(id) => PRESETS[id]} off={(id) => spectate && !!PRESETS[id].rules.format} onPick={(id) => game.setSetup(applyPreset(setup, id))} />
          {setup.format === 'ffa' ? (
            <div className="choice opponents" role="group" aria-label={t('電腦對手')}>
              <span className="legend">{t('電腦對手')}</span>
              <div className="picks">{lineup(setup).slice(1).map((f) => <span key={f} className={`pick still ${f}`} data-testid={`rival-${f}`}><b>{FACTION_NAME[f]}</b></span>)}</div>
            </div>
          ) : (
            <Picks name={setup.format ? 'ally' : 'opponent'} className="opponents" legend={setup.format ? t('電腦隊友') : spectate ? t('陣營 B（電腦）') : t('電腦對手')} ids={FACTIONS} chosen={setup.format ? setup.ally : setup.opponent}
              tint off={(f) => f === faction} title={(f) => (f === faction ? (spectate ? t('陣營 A 已選用') : t('我方已選用')) : undefined)}
              label={(f) => ({ name: FACTION_NAME[f] })} onPick={(f) => game.setSetup(choose(setup, setup.format ? { ally: f } : { opponent: f }))} />
          )}
          <button type="button" className="plate small tune" data-testid="tune" aria-expanded={tuning} aria-controls="tuning" onClick={() => setTuning(!tuning)}>{tuning ? t('收起微調') : t('進階微調')}</button>
          <div className="tuning" id="tuning" data-testid="tuning" data-open={tuning}>
            <Picks name="difficulty" legend={t('電腦難度')} ids={DIFFICULTY_IDS} chosen={setup.difficulty} label={(d) => ({ name: DIFFICULTIES[d].name, text: difficultyText(setup, d) })} onPick={(d) => game.setSetup(choose(setup, { difficulty: d }))} />
            <Picks name="format" legend={t('對戰人數')} ids={FORMAT_IDS} chosen={setup.format ?? 'duel'} label={(f) => FORMATS[f]} off={(f) => spectate && f !== 'duel'} title={(f) => (spectate && f !== 'duel' ? t('電腦觀戰只有一對一') : undefined)}
              onPick={(f) => game.setSetup(choose(setup, { format: f === 'duel' ? undefined : f }))} />
            <Picks name="ceasefire" legend={t('停火協議')} ids={PEACE_IDS} chosen={setup.ceasefire ?? 0} label={(n) => PEACE[n]} id={(n) => String(n / 60)} onPick={(n) => { const { ceasefire: _, ...rest } = setup; game.setSetup(n ? { ...rest, ceasefire: n } : rest); }} />
            <Picks name="turbo" legend={t('超頻')} ids={TURBO_IDS} chosen={setup.turbo ? 'on' : 'off'} label={(k) => TURBO_TEXT[k]} onPick={(k) => { const { turbo: _, ...rest } = setup; game.setSetup(k === 'on' ? choose(rest, { turbo: true }) : rest); }} />
            <Picks name="map" legend={t('戰場地圖')} ids={MAP_IDS} chosen={setup.map} label={(m) => ({ name: MAPS[m].name, text: setup.physics ? COMPUTED[m] : MAPS[m].text })} off={(m) => spectate && m === 'basin'} onPick={(m) => game.setSetup(choose(setup, { map: m }))} />
            <Picks name="physics" legend={t('地下水模式')} ids={PHYSICS_MODES} chosen={setup.physics ?? 'legacy'} label={(k) => PHYSICS[k]} onPick={pickPhysics} />
            <Picks name="rules" legend={t('對戰規則')} ids={RULE_IDS} chosen={setup.branches ? 'branches' : 'classic'} label={(k) => RULES[k]} onPick={(k) => { const { branches: _, ...rest } = setup; game.setSetup(k === 'branches' ? { ...rest, branches: true } : rest); }} />
          </div>
        </div>
        <div className="launch">
        <button type="submit" className="plate lit go" data-testid="start" autoFocus><b>{spectate ? t('開始觀戰') : t('開始對戰')}</b><span>Enter</span><small>{says}</small></button>
        <p className="digest" data-testid="digest"><b>{says}</b>{rules.map((r) => <span key={r}>{r}</span>)}</p>
        </div>
      </div>
    </form>
  );
}
