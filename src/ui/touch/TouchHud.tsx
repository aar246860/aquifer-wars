import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import { AQUIFER, CFL, OOD, type BuildingType, type UnitType } from '../../data';
import { BUILDINGS, FACTION_NAME, UNITS } from '../../i18n/names';
import { portrait } from '../../render/sprites';
import type { Building, Unit } from '../../engine/types';
import { AceTip } from '../AceSlot';
import { BranchSlot } from '../BranchPicker';
import type { CardButton } from '../commandCard';
import type { Game, HudState } from '../game';
import { Minimap, Tooltip, unitStatus } from '../Hud';
import { BandwidthMark, ComputeMark, DataMark, Icon } from '../icons';
import { clock } from '../report';
import { t } from '../../i18n';
import { buzz } from './device';
import { HOLD, SLOP } from './gestures';
import './touch.css';

interface Props { game: Game; hud: HudState }

const Glyph = ({ size = 24, children }: { size?: number; children: ReactElement | ReactElement[] }): ReactElement => (
  <svg className="glyph" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="bevel" aria-hidden="true">{children}</svg>
);
const LassoMark = (): ReactElement => <Glyph size={28}><path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5" /><path d="M8 8h8v8H8z" fill="currentColor" stroke="none" opacity=".55" /></Glyph>;
const ArmyMark = (): ReactElement => <Glyph size={30}><path d="M12 2l5 3v5l-5 4-5-4V5z" fill="currentColor" stroke="none" /><path d="M5 11l4 2.6v4.2L5 21l-4-3.2v-4.2zM19 11l4 2.6v4.2L19 21l-4-3.2v-4.2z" fill="currentColor" stroke="none" opacity=".7" /></Glyph>;
const PauseMark = (): ReactElement => <Glyph size={20}><path d="M6 3h4v18H6zM14 3h4v18h-4z" fill="currentColor" stroke="none" /></Glyph>;
const MenuMark = (): ReactElement => <Glyph size={22}><path d="M3 6h18M3 12h18M3 18h18" /></Glyph>;
const Yes = (): ReactElement => <Glyph size={26}><path d="M4 13l5 5L20 6" strokeWidth="3.4" /></Glyph>;
export const No = ({ size = 24 }: { size?: number }): ReactElement => <Glyph size={size}><path d="M5 5l14 14M19 5L5 19" strokeWidth="3" /></Glyph>;
const Fold = ({ open }: { open: boolean }): ReactElement => <Glyph size={18}><path d={open ? 'M10 3v7H3M14 21v-7h7' : 'M14 3h7v7M10 21H3v-7'} /></Glyph>;

/** A button that also answers to a finger that rests on it. Whoever has rested, or has slid away, has not pressed. */
function usePress(tap: () => void, hold?: () => void, release?: () => void, after = HOLD): Record<string, unknown> {
  const now = useRef({ timer: 0, held: false, x: 0, y: 0 });
  const end = (): void => { clearTimeout(now.current.timer); if (now.current.held) release?.(); };
  useEffect(() => () => clearTimeout(now.current.timer), []);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      const s = now.current;
      clearTimeout(s.timer);
      Object.assign(s, { held: false, x: e.clientX, y: e.clientY });
      if (hold) s.timer = window.setTimeout(() => { s.held = true; buzz(); hold(); }, after);
    },
    onPointerMove: (e: React.PointerEvent) => { const s = now.current; if (!s.held && Math.hypot(e.clientX - s.x, e.clientY - s.y) > SLOP) clearTimeout(s.timer); },
    onPointerUp: end, onPointerCancel: end,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClick: () => { if (now.current.held) { now.current.held = false; return; } tap(); },
  };
}

/** Something that cannot be undone. A finger is asked once more; a mouse goes straight on, as ever. */
export function Sure({ touch, id, onSure, children }: { touch: boolean; id?: string; onSure: () => void; children: ReactNode }): ReactElement {
  const [at, setAt] = useState(0);
  useEffect(() => { if (!at) return; const w = window.setTimeout(() => setAt(0), 3000); return () => clearTimeout(w); }, [at]);
  const press = (): void => { if (!touch) onSure(); else if (!at) setAt(performance.now()); else if (performance.now() - at > 300) onSure(); };
  return <button type="button" className={at ? 'secondary danger sure' : 'secondary danger'} data-testid={id} onClick={press}>{at ? t('再按一次') : children}</button>;
}

/** The phone has no bar to put these on: they stand in the menu of the pause. */
export function Sounds({ game, hud }: Props): ReactElement {
  return (
    <div className="t-sounds">
      <button type="button" className="secondary" data-testid="t-mute" aria-pressed={hud.muted} onClick={() => game.toggleMute()}>{hud.muted ? t('開啟音效') : t('靜音')}</button>
      {hud.music !== null && <button type="button" className="secondary" data-testid="t-music" aria-pressed={!hud.music} onClick={() => game.toggleMusic()}>{hud.music ? t('關閉音樂') : t('開啟音樂')}</button>}
      {hud.voice !== null && <button type="button" className="secondary" data-testid="t-voice" aria-pressed={!hud.voice} onClick={() => game.toggleVoice()}>{hud.voice ? t('關閉語音') : t('開啟語音')}</button>}
    </div>
  );
}

/** ms until a group that is there already is replaced: longer than any slow tap. The key fills up in this time. */
const OVERWRITE = 700;
function Squad({ game, n, size }: { game: Game; n: number; size: number }): ReactElement {
  const store = (): void => game.storeGroup(n);
  return <button type="button" className={size ? 't-key' : 't-key empty'} data-testid={`t-squad-${n + 1}`} aria-label={t('編隊 {0}', n + 1)} {...usePress(() => (size ? game.recallGroup(n) : store()), store, undefined, size ? OVERWRITE : HOLD)}>{n + 1}{size > 0 && <b className="t-badge">{size}</b>}</button>;
}
/** Three groups: a tap calls one back, a resting finger puts the chosen ones into it. Filled ones are there, and the next free one while soldiers are chosen. */
export function Squads({ game, hud }: Props): ReactElement | null {
  const some = hud.selected.some((e) => e.kind === 'unit' && e.owner === 0 && UNITS[e.type].role !== 'worker'), sizes = hud.groups.slice(0, 3);
  if (hud.site || (!some && !sizes.some(Boolean))) return null;
  return <div className="t-squads" role="group" data-testid="t-squads">{sizes.map((size, n) => (size > 0 || (some && n === sizes.indexOf(0))) && <Squad key={n} game={game} n={n} size={size} />)}</div>;
}

/** Left thumb: who is meant, and how fast time goes. */
export function TouchRail({ game, hud }: Props): ReactElement {
  const { lasso, idle, army, tempo, factions } = hud, worker = (Object.values(UNITS).find((u) => u.faction === factions[0] && u.role === 'worker')!).id;
  return (
    <nav className="t-rail" aria-label={t('選取資訊')} data-testid="t-rail">
      <button type="button" className={`t-key t-lasso ${lasso}`} data-testid="t-lasso" data-lasso={lasso} aria-pressed={lasso !== 'off'} {...usePress(() => game.setLasso(lasso === 'off' ? 'once' : 'off'), () => game.setLasso('lock'))}>
        <LassoMark /><span>{t('框選')}</span>{lasso === 'lock' && <i className="t-lock"><Icon name="lock" size={12} /></i>}
      </button>
      <button type="button" className="t-key" data-testid="t-idle" disabled={idle === 0} aria-label={t('閒置工兵')} {...usePress(() => game.nextIdleWorker(), () => game.selectIdle())}>
        <img src={portrait(worker, 34)} alt="" width={34} height={34} /><b className="t-badge">{idle}</b>
      </button>
      <button type="button" className="t-key" data-testid="t-army" disabled={army === 0} aria-label={t('全軍')} {...usePress(() => game.selectArmy())}>
        <ArmyMark /><b className="t-badge">{army}</b>
      </button>
      <div className="t-tempo" role="group" data-testid="t-tempo" data-tempo={tempo}>
        <button type="button" className="t-key" data-testid="tempo-1" aria-label={t('原速')} aria-pressed={tempo === 1} onClick={() => game.chooseTempo(1)}>1×</button>
        <button type="button" className="t-key" data-testid="tempo-05" aria-label={t('慢速 0.5×')} aria-pressed={tempo === 0.5} onClick={() => game.chooseTempo(0.5)}>0.5×</button>
        <button type="button" className="t-key" data-testid="tempo-0" aria-label={t('戰術暫停')} aria-pressed={tempo === 0} onClick={() => game.chooseTempo(tempo === 0 ? 1 : 0)}><PauseMark /></button>
      </div>
    </nav>
  );
}

const Price = ({ b }: { b: CardButton }): ReactElement | null => (b.cost ? <span className="t-price"><b>{b.cost.data}</b>{b.cost.compute > 0 && <b className="compute">{b.cost.compute}</b>}</span> : null);

function Key({ b, glow, onTap, onHold, onRelease }: { b: CardButton; glow: boolean; onTap: () => void; onHold: () => void; onRelease: () => void }): ReactElement {
  return (
    <button
      type="button" data-testid={`cmd-${b.id}`} aria-label={b.name} aria-disabled={!!b.locked}
      className={['cmd', b.active ? 'active' : '', glow && !b.active && !b.locked ? 'glow' : '', b.locked ? 'locked' : b.cooling ? 'cooling' : b.poor ? 'poor' : ''].join(' ')}
      {...usePress(onTap, onHold, onRelease)}
    >
      {'glyph' in b.icon ? <Icon name={b.icon.glyph} size={26} /> : <img src={portrait(b.icon.sprite, 40)} alt="" width={40} height={40} />}
      {b.cooling && !b.locked && <><span className="veil" style={{ '--left': b.cooling.share } as CSSProperties} /><b className="count">{b.cooling.seconds}</b></>}
      {b.locked && <span className="shut"><Icon name="lock" size={11} /></span>}
      <Price b={b} />
    </button>
  );
}

/** Right thumb: the commands and the ultimate. A resting finger, or `?` first, tells what one does instead of doing it. */
export function TouchCard({ game, hud }: Props): ReactElement {
  /** A place on the card, or the ultimate. */
  const [tip, setTip] = useState<number | 'ace' | null>(null), [asking, setAsking] = useState(false);
  const { ace, aiming, card } = hud, shown = typeof tip === 'number' ? card[tip] : null, some = card.some(Boolean), locked = ace.stage === 'barracks' || ace.stage === 'building';
  const ask = (at: number | 'ace'): void => setTip(tip === at ? null : at);
  // Another selection has other commands.
  const which = card.map((b) => b?.id ?? '').join();
  useEffect(() => setTip(null), [which]);
  const press = usePress(() => (asking ? ask('ace') : game.aimUltimate()), () => setTip('ace'), () => { if (!asking) setTip(null); });
  return (
    <section className={`panel card t-card${some ? '' : ' empty'}`} aria-label={t('指令')} data-testid="t-card">
      {(shown || tip === 'ace') && <div className="t-tip" onClick={() => setTip(null)}>{tip === 'ace' ? <AceTip ace={ace} /> : <Tooltip b={shown!} />}</div>}
      {asking && tip === null && <div className="t-tip"><div className="tooltip"><p>{t('點選指令，查看說明與費用')}</p></div></div>}
      <div className="t-extra">
        {some && <button type="button" className="t-key t-ask" data-testid="t-ask" aria-label={t('指令說明')} aria-pressed={asking} onClick={() => { setAsking(!asking); setTip(null); }}>?</button>}
        {hud.layout === 'tablet' && hud.selected.length > 0 && <button type="button" className="t-key t-off" data-testid="t-off" aria-label={t('取消選取')} onClick={() => game.deselect()}><No size={18} /></button>}
        {hud.branch && <BranchSlot game={game} hud={hud} state={hud.branch} small />}
        {hud.hasAce && (
          <button type="button" className={`ace-button t-ace ${ace.stage}${aiming ? ' aiming' : ''}`} data-testid="ace-button" data-stage={ace.stage} aria-label={ace.name} aria-disabled={ace.stage !== 'ready'} aria-pressed={aiming} {...press}>
            <img src={portrait(ace.building, 44)} alt="" width={44} height={44} className={locked ? 'dark' : ''} />
            {(ace.stage === 'site' || ace.stage === 'waiting') && <span className="veil" style={{ '--left': 1 - ace.progress } as CSSProperties} />}
            {ace.left > 0 && <b className="count">{ace.left}</b>}
            {locked && <span className="shut"><Icon name="lock" size={12} /></span>}
          </button>
        )}
      </div>
      {some && <div className="card-grid">
        {card.map((b, i) => (b
          ? <Key key={b.id} b={b} glow={hud.glow.includes(b.id)} onTap={() => (asking ? ask(i) : game.act(b.locked ? { a: 'locked', why: b.locked } : b.action))} onHold={() => setTip(i)} onRelease={() => { if (!asking) setTip(null); }} />
          : <span key={i} className="cmd blank" />))}
      </div>}
    </section>
  );
}

/** What waits for a yes, with the two buttons that decide. The game moves them along with it. */
export function SiteButtons({ game, hud }: Props): ReactElement {
  const ref = useRef<HTMLDivElement>(null), clear = useRef<HTMLDivElement>(null), { site } = hud, open = !!site;
  useEffect(() => { game.attachClear(clear.current); return () => game.attachClear(null); }, [game]);
  // Before they are painted, or they would flash in the corner first.
  useLayoutEffect(() => { game.attachSite(ref.current); return () => game.attachSite(null); }, [game, open]);
  return <div ref={clear} className="t-clear">{site && (
    <div ref={ref} className={site.off ? 't-site away' : site.why ? 't-site barred' : 't-site'} data-testid="t-site" data-ok={!site.why}>
      <button type="button" className="t-key t-no" data-testid="site-no" aria-label={t('取消')} onClick={() => game.dropSite()}><No /></button>
      <button type="button" className="t-key t-yes" data-testid="site-yes" aria-disabled={!site.off && !!site.why} onClick={() => game.confirmSite()}>{!site.off && <Yes />}<span>{site.off ? t('顯示位置') : site.what === 'build' ? t('建造') : t('施放')}</span></button>
      <p>{site.why || site.name}</p>
    </div>
  )}</div>;
}

/** Time stands still, and orders are taken. */
export function TempoFrame({ hud }: { hud: HudState }): ReactElement | null {
  if (hud.tempo !== 0) return null;
  return (
    <div className="t-frozen" data-testid="t-frozen">
      <p><b>{t('戰術暫停中')}</b><span>{hud.waiting > 0 ? t('已下達 {0} 項命令，繼續後生效', hud.waiting) : t('可以移動畫面、選取並下令')}</span></p>
    </div>
  );
}

/** A phone, on its side: what one owns, the time and the way out. */
export function TouchTop({ game, hud }: Props): ReactElement {
  return (
    <header className="t-top">
      <div className="t-purse">
        <span className="res"><DataMark /><b data-testid="data">{hud.data}</b></span>
        <span className="res"><ComputeMark /><b data-testid="compute">{hud.compute}</b></span>
        <span className={hud.used >= hud.cap ? 'res warn' : 'res'}><BandwidthMark /><b data-testid="bandwidth">{Math.ceil(hud.used)}/{hud.cap}</b></span>
        <span className="clock" data-testid="clock">{clock(hud.seconds)}</span>
      </div>
      <button type="button" className="t-key t-menu" data-testid="pause" aria-label={t('暫停')} onClick={() => game.togglePause()}><MenuMark /></button>
    </header>
  );
}

/** The small map: a thumbnail that opens, moves the view once and folds again. A finger that rests on it goes to the last alarm, or home. */
export function TouchMap({ game }: { game: Game }): ReactElement {
  const [open, setOpen] = useState(false), press = usePress(() => setOpen(!open), () => { if (!open) game.toAlert(); });
  return (
    <div className={open ? 't-map open' : 't-map'} data-testid="t-map" data-open={open} onPointerUp={(e) => { if (open && e.target instanceof HTMLCanvasElement) setOpen(false); }}>
      <Minimap game={game} />
      <button type="button" className={open ? 't-key t-fold' : 't-unfold'} data-testid="t-fold" aria-label={open ? t('小地圖收合') : t('小地圖展開')} aria-expanded={open} {...press}><Fold open={open} /></button>
    </div>
  );
}

const Line = ({ kind, share }: { kind: string; share: number }): ReactElement => <span className={`t-line ${kind}`}><span style={{ width: `${Math.max(0, Math.min(100, share * 100))}%` }} /></span>;

function One({ e, mine, ally, name, tick }: { e: Unit | Building; mine: boolean; ally: boolean; name: string; tick: number }): ReactElement {
  const low = e.hp / e.maxHp > 0.3 ? 'hp' : 'hp low';
  let status: string;
  if (e.kind === 'unit') status = mine ? unitStatus(e, tick) : ally ? t('友軍單位') : t('敵方單位');
  else if (!mine) status = ally ? t('友軍建築') : t('敵方建築');
  else if (!e.done) status = `${t('施工')} ${Math.floor(e.progress * 100)}%`;
  else status = e.queue.length > 0 ? `${UNITS[e.queue[0].type].name} ${Math.ceil(e.queue[0].left / 24)}${t(' 秒')}` : FACTION_NAME[BUILDINGS[e.type].faction];
  const q = e.kind === 'building' ? e.queue[0] : undefined, d = e.kind === 'unit' ? UNITS[e.type] : null;
  return (
    <>
      <span className="t-face"><img src={portrait(e.type, 40)} alt="" width={40} height={40} />{e.kind === 'building' && e.queue.length > 1 && <b className="t-badge">{e.queue.length}</b>}</span>
      <div className="t-facts">
        <h2>{name}<small>{Math.ceil(e.hp)}/{e.maxHp}</small></h2>
        {e.maxShield > 0 && <Line kind="shield" share={e.shield / e.maxShield} />}
        <Line kind={low} share={e.hp / e.maxHp} />
        {e.kind === 'unit' && d?.siege && <Line kind={e.heat > CFL.warn || e.stun > 0 ? 'heat hot' : 'heat'} share={e.heat / CFL.max} />}
        {e.kind === 'unit' && d?.ood && <Line kind="ood" share={(e.runaway > 0 ? OOD.max : e.ood) / OOD.max} />}
        {e.kind === 'unit' && d?.wall && mine && <Line kind="energy" share={e.energy / d.wall.maxEnergy} />}
        {e.kind === 'building' && !e.done && <Line kind="energy" share={e.progress} />}
        {q && <Line kind="energy" share={1 - q.left / q.total} />}
        <p>{status}</p>
      </div>
    </>
  );
}

/** Whoever is chosen, in one low strip. */
export function TouchSelection({ game, hud }: Props): ReactElement | null {
  const { selected, resource } = hud, one = selected.length === 1 ? selected[0] : null;
  if (selected.length === 0 && !resource) return null;
  let body: ReactElement;
  if (one) body = <One e={one} mine={one.owner === 0} ally={one.owner !== 0 && !game.sim.foes(one.owner, 0)} name={hud.campaign?.names.get(one.id)?.name ?? (one.kind === 'unit' ? UNITS[one.type] : BUILDINGS[one.type]).name} tick={game.sim.tick} />;
  else if (resource) body = (
    <div className="t-facts">
      <h2>{resource.name}<small>{resource.amount}/{resource.max}</small></h2>
      {resource.well && <Line kind={resource.well.head < AQUIFER.fullYield ? 'head low' : 'head'} share={resource.well.head / AQUIFER.full} />}
      <Line kind="energy" share={resource.amount / resource.max} />
      <p>{resource.well ? `${t('水位')} ${Math.floor(resource.well.head)}` : t('中立資源')}</p>
    </div>
  );
  else {
    const kinds = new Map<UnitType | BuildingType, (Unit | Building)[]>();
    for (const e of selected) kinds.set(e.type, [...(kinds.get(e.type) ?? []), e]);
    body = (
      <div className="t-kinds" data-testid="multi">
        {[...kinds].map(([type, all]) => (
          <button type="button" key={type} className="t-key" aria-label={(UNITS[type as UnitType] ?? BUILDINGS[type as BuildingType]).name} onClick={() => game.select(all.map((e) => e.id))}>
            <img src={portrait(type, 36)} alt="" width={36} height={36} /><b className="t-badge">{all.length}</b>
            <Line kind={all.reduce((s, e) => s + e.hp / e.maxHp, 0) / all.length > 0.3 ? 'hp' : 'hp low'} share={all.reduce((s, e) => s + e.hp / e.maxHp, 0) / all.length} />
          </button>
        ))}
      </div>
    );
  }
  return (
    <section className="panel t-info" aria-label={t('選取資訊')} data-testid="info">
      {body}
      <button type="button" className="t-key t-off" data-testid="t-off" aria-label={t('取消選取')} onClick={() => game.deselect()}><No size={18} /></button>
    </section>
  );
}

/** A phone held upright, in a match that has to be played. Nobody is locked in: there are two other ways to go on. */
export function TurnPlease({ game }: { game: Game }): ReactElement {
  return (
    <div className="overlay t-turn" data-testid="t-turn">
      <div className="sheet small">
        <svg width="144" height="96" viewBox="0 0 144 96" fill="none" aria-hidden="true">
          <g className="t-phone" transform="translate(16 0)"><path d="M38 10h30l6 6v64l-6 6H44l-6-6z" fill="#0C1115" stroke="#E8C67E" strokeWidth="3" /><path d="M44 20h24v50H44z" fill="#17323A" /><path d="M44 58l8-8 6 5 10-12v27H44z" fill="#3FD9C8" opacity=".6" /><path d="M52 78h8" stroke="#E8C67E" strokeWidth="3" /></g>
          <path d="M116 24a52 52 0 0 1 3 42M119 66l-9-4M119 66l6-8M24 72a52 52 0 0 1-3-42M21 30l9 4M21 30l-6 8" stroke="#A9B1B6" strokeWidth="3" />
        </svg>
        <div role="heading" aria-level={2} className="t-title">{t('請轉動裝置')}</div>
        <p>{t('對戰需要較寬的畫面，戰場已先暫停。直式畫面仍可觀看電腦對戰。')}</p>
        <button type="button" className="secondary" data-testid="turn-watch" onClick={() => game.watchInstead()}>{t('改看電腦對戰')}</button>
        <button type="button" className="secondary" data-testid="turn-menu" onClick={() => game.toTitle()}>{t('返回主選單')}</button>
      </div>
    </div>
  );
}
