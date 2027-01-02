import { useEffect, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import { AQUIFER, ARMOR_MATRIX, CFL, ENKF, NOISE, OOD, SHIELD, SUBSIDENCE, VARIANCE, type BuildingType, type UnitType, type WeaponDef } from '../data';
import { HYDRO } from '../data/hydrogeology';
import type { Sim } from '../engine/sim';
import { BRANCHES, BUILDINGS, FACTION_NAME, UNITS, buildingFor } from '../i18n/names';
import type { Building, Unit } from '../engine/types';
import { clock } from './report';
import { SIDE } from './spectate';
import { portrait } from '../render/sprites';
import type { CardButton } from './commandCard';
import type { Game, HudState } from './game';
import { BandwidthMark, ComputeMark, DataMark, Icon } from './icons';
import { echo } from './touch/device';
import { OF, t } from '../i18n';

export function TopBar({ game, hud }: { game: Game; hud: HudState }): ReactElement {
  const full = hud.used >= hud.cap;
  return (
    <header className="topbar">
      <div className="resources">
        <span className="res" title={t('現地數據')}><DataMark /><b data-testid="data">{hud.data}</b><i>{t('數據')}</i></span>
        <span className="res" title={t('算力經費')}><ComputeMark /><b data-testid="compute">{hud.compute}</b><i>{t('算力')}</i></span>
        <span className={full ? 'res warn' : 'res'} title={t('研究頻寬')}><BandwidthMark /><b data-testid="bandwidth">{Math.ceil(hud.used)}/{hud.cap}</b><i>{t('頻寬')}</i></span>
      </div>
      <div className="clock" data-testid="clock">{clock(hud.seconds)}</div>
      <div className="tools">
        {hud.idle > 0 && <button className="tool idle" onClick={() => game.nextIdleWorker()} data-testid="idle">{t('閒置工兵 ')}<b>{hud.idle}</b><kbd>F1</kbd></button>}
        <button className="tool" onClick={() => game.toggleMute()} aria-pressed={hud.muted}><Icon name={hud.muted ? 'mute' : 'sound'} size={16} />{hud.muted ? t('開啟音效') : t('靜音')}</button>
        {hud.music !== null && <button className="tool" onClick={() => game.toggleMusic()} aria-pressed={!hud.music} data-testid="music"><Icon name={hud.music ? 'music' : 'silence'} size={16} />{hud.music ? t('關閉音樂') : t('開啟音樂')}</button>}
        {hud.voice !== null && <button className="tool" onClick={() => game.toggleVoice()} aria-pressed={!hud.voice} data-testid="voice"><Icon name="voice" size={16} />{hud.voice ? t('關閉語音') : t('開啟語音')}</button>}
        <button className="tool" onClick={() => game.togglePause()} data-testid="pause"><Icon name="pause" size={14} />{t('暫停')}<kbd>F10</kbd></button>
      </div>
    </header>
  );
}

export function Minimap({ game }: { game: Game }): ReactElement {
  const ref = useRef<HTMLCanvasElement>(null);
  const held = useRef(false);
  useEffect(() => {
    game.attachMinimap(ref.current);
    const up = (): void => { held.current = false; };
    window.addEventListener('mouseup', up);
    return () => { game.attachMinimap(null); window.removeEventListener('mouseup', up); };
  }, [game]);
  /** Fingers. The mouse has its own handlers below, with both buttons. */
  const touch = (e: React.PointerEvent, first: boolean): void => { if (e.pointerType !== 'mouse') send(e, first); };
  const send = (e: React.MouseEvent, first: boolean): void => {
    const r = ref.current!.getBoundingClientRect();
    game.minimapPointer((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, e.button === 2 ? 2 : 0, first, e.shiftKey);
  };
  return (
    <section className="panel mini" aria-label={t('小地圖')}>
      <canvas
        ref={ref} width={212} height={159} data-testid="minimap"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => touch(e, true)}
        onPointerMove={(e) => touch(e, false)}
        onMouseDown={(e) => { if (echo()) return; held.current = e.button === 0; send(e, true); }}
        onMouseMove={(e) => { if (held.current) send(e, false); }}
      />
    </section>
  );
}

function Bar({ kind, value, max, label }: { kind: string; value: number; max: number; label: string }): ReactElement {
  return (
    <div className={`bar ${kind}`}>
      <span className="bar-label">{label}</span>
      <span className="track"><span className="fill" style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%` }} /></span>
      <span className="bar-value">{Math.ceil(value)}/{max}</span>
    </div>
  );
}

const ORDER_TEXT: Record<string, string> = {
  move: t('移動中'), amove: t('攻擊移動'), patrol: t('巡邏中'), attack: t('攻擊中'), hold: t('原地警戒'), gather: t('採集中'),
  build: t('前往工地'), construct: t('施工中'), repair: t('修復中'), cast: t('施放力場牆'), skill: t('施放技能'),
};

export function unitStatus(u: Unit, tick: number): string {
  if (u.air > 0) return t('升空，無法行動');
  if (u.pit > 0) return t('陷在地下，{0} 秒後爬出', (u.pit / 24).toFixed(1));
  if (u.mode === 'burrowing') return t('潛地中');
  if (u.mode === 'surfacing') return t('鑽出中');
  if (u.mode === 'burrowed') return u.exposed ? t('潛地，已被敵方偵測') : u.target ? t('潛地隱形，攻擊中') : t('潛地隱形');
  if (tick < u.resetUntil) return t('先驗重置，移速 -{0}%', Math.round((1 - ENKF.resetSpeed) * 100));
  if (u.stun > 0) return t('數值發散，癱瘓 {0} 秒', (u.stun / 24).toFixed(1));
  if (u.recompile > 0) return t('賈可比矩陣重組，{0} 秒後可開火', (u.recompile / 24).toFixed(1));
  if (u.runaway > 0) return t('幻覺失控，{0} 秒後恢復', (u.runaway / 24).toFixed(1));
  if (u.mode === 'deploying') return t('架設中');
  if (u.mode === 'undeploying') return t('解除架設中');
  if (u.holdFire) return t('停火散熱');
  if (u.mode === 'siege') return t('已架設');
  const o = u.orders[0]?.t;
  if (o) return ORDER_TEXT[o];
  return u.target ? t('交戰中') : t('待命');
}

const ARMOR_TEXT = { light: t('輕甲'), heavy: t('重甲'), building: t('建築') } as const;

/** What the story calls somebody or something, where it does not go by the name of its type. */
type Alias = { name: string; text?: string } | undefined;

/** `side`: whose it is, for somebody who plays neither side and may look at both. */
/** The real paper behind a unit, for whoever wants to know. Closed until somebody asks. */
function Research({ of }: { of: NonNullable<(typeof UNITS)[Unit['type']]['research']> }): ReactElement {
  const [open, setOpen] = useState(false);
  return (
    <span className="research">
      <button data-testid="research" aria-expanded={open} onClick={() => setOpen(!open)}>{t('研究出處')}</button>
      {open && (
        <span className="research-card" role="note" data-testid="research-card">
          <span>{of.plain}</span>
          <small>{of.cite}<br />DOI {of.doi}</small>
        </span>
      )}
    </span>
  );
}

function UnitInfo({ u, mine, ally, gun, extra, sunken, leaking, tick, alias, side }: { u: Unit; mine: boolean; ally: boolean; /** Its weapon, where a branch has changed it. */ gun?: WeaponDef; extra: string; side?: string; sunken: boolean; leaking: boolean; tick: number; alias: Alias }): ReactElement {
  const d = UNITS[u.type];
  const w = gun ?? (u.mode === 'siege' && d.siege ? d.siege.weapon : d.weapon);
  const siege = ARMOR_MATRIX.siege;
  return (
    <>
      <div className="facts">
        <h2>{alias?.name ?? d.name}<small>{side && `${side}${OF}`}{alias ? d.name : FACTION_NAME[d.faction]}</small>{d.research && <Research key={u.type} of={d.research} />}</h2>
        {d.shield > 0 && <Bar kind="shield" label={t('護盾')} value={u.shield} max={u.maxShield} />}
        {d.siege && <Bar kind={u.heat > CFL.warn || u.stun > 0 ? 'heat hot' : 'heat'} label="CFL" value={u.heat} max={CFL.max} />}
        <Bar kind={u.hp / u.maxHp > 0.3 ? 'hp' : 'hp low'} label={t('結構')} value={u.hp} max={u.maxHp} />
        {d.wall && mine && <Bar kind="energy" label={t('能量')} value={Math.floor(u.energy)} max={d.wall.maxEnergy} />}
        {d.ood && <Bar kind={u.ood > OOD.warn || u.runaway > 0 ? 'ood hot' : 'ood'} label={t('幻覺')} value={u.runaway > 0 ? OOD.max : u.ood} max={OOD.max} />}
        <p className="status">{mine ? unitStatus(u, tick) : ally ? t('友軍單位') : t('敵方單位')}{tick < u.noisyUntil ? t('；雜訊霧，攻速 -{0}%', Math.round((1 - NOISE.rate) * 100)) : ''}{sunken ? t('；地層下陷，移速 -40%') : ''}{leaking ? t('；斷層上，護盾流失到 {0}%', Math.round(SHIELD.faultFactor * 100)) : ''}{extra}</p>
      </div>
      <dl className="stats">
        <div><dt>{t('攻擊')}</dt><dd>{w.damage}{d.variance ? ` ±${Math.round((VARIANCE.max - 1) * 100)}%` : ''}{w.type === 'siege' ? t(' 穿甲') : t(' 普通')}{w.splash ? t('・濺射') : ''}</dd></div>
        <div><dt>{t('射程')}</dt><dd>{w.range.toFixed(1)}{t(' 格')}</dd></div>
        <div><dt>{t('冷卻')}</dt><dd>{w.cooldown.toFixed(2).replace(/0$/, '')}{t(' 秒')}</dd></div>
        <div><dt>{t('護甲')}</dt><dd>{ARMOR_TEXT[d.armor]}</dd></div>
        <div className="wide"><dt>{t('相剋')}</dt><dd>{w.type === 'siege' && !w.shieldBonus ? t('輕甲 {0}%、重甲與建築 {1}%', siege.light * 100, siege.heavy * 100) : d.counter}</dd></div>
      </dl>
    </>
  );
}

function BuildingInfo({ b, mine, ally, game, alias, side }: { b: Building; mine: boolean; ally: boolean; side?: string; game: Game; alias: Alias }): ReactElement {
  const d = BUILDINGS[b.type];
  const q = b.queue[0];
  return (
    <>
      <div className="facts">
        <h2>{alias?.name ?? d.name}<small>{side && `${side}${OF}`}{alias ? d.name : FACTION_NAME[d.faction]}</small></h2>
        {d.shield > 0 && <Bar kind="shield" label={t('護盾')} value={b.shield} max={b.maxShield} />}
        <Bar kind={b.hp / b.maxHp > 0.3 ? 'hp' : 'hp low'} label={t('結構')} value={b.hp} max={b.maxHp} />
        {!b.done && <Bar kind="energy" label={t('施工')} value={Math.floor(b.progress * 100)} max={100} />}
        {b.done && <p className="status">{alias?.text ?? (mine ? d.blurb : ally ? t('友軍建築') : t('敵方建築'))}</p>}
      </div>
      {mine && b.done && d.produces.length > 0 && (
        <div className="queue">
          <div className="queue-head">{q ? t('{0}　{1} 秒', UNITS[q.type].name, Math.ceil(q.left / 24)) : t('生產佇列')}</div>
          <div className="queue-track"><span style={{ width: q ? `${(1 - q.left / q.total) * 100}%` : '0%' }} /></div>
          <div className="queue-slots">
            {Array.from({ length: 5 }, (_, i) => {
              const it = b.queue[i];
              const face = it && <img src={portrait(it.type, 40)} alt={UNITS[it.type].name} width={40} height={40} />;
              if (side && it) return <span key={i} className="slot" title={UNITS[it.type].name}>{face}</span>;
              return it
                ? <button key={i} className="slot" title={t('取消 {0}', UNITS[it.type].name)} onClick={() => game.cancelQueued(b.id, i)}>{face}</button>
                : <span key={i} className="slot empty">{i + 1}</span>;
            })}
          </div>
        </div>
      )}
    </>
  );
}

function wellText({ head, load, full, river, clay, computed }: NonNullable<NonNullable<HudState['resource']>['well']>): string {
  const now = head < AQUIFER.fullYield ? t('水位不足，每趟帶回 {0} 數據（滿載 {1}）。', load, full) : t('每趟帶回 {0} 數據，水位低於 {1} 會減少。', load, AQUIFER.fullYield);
  if (computed) return `${t('井內洩降約 {0} m。', ((1 - head / AQUIFER.full) * HYDRO.available).toFixed(1))}${now}${river ? t('鄰近河川，有河水滲入。') : ''}${clay ? t('緊鄰黏土，超抽會永久下陷。') : ''}`;
  return `${now}${river ? t('河川補注 2.5 倍。') : ''}${clay ? t('緊鄰黏土，水位低於 {0} 會下陷。', SUBSIDENCE.below) : ''}`;
}

/** What a branch has made of it. */
function formOf(sim: Sim, e: Unit | Building): Alias {
  const s = e.kind === 'unit' ? sim.traits?.stages[e.owner] : undefined, form = s?.ready ? BRANCHES[s.branch!].morph : null;
  return form?.unit === e.type ? { name: form.name } : undefined;
}
const stanceOf = (sim: Sim, u: Unit): string => { const id = sim.traits?.branch(u.owner)?.id; return (id && BRANCHES[id].morph.stance?.second.name) || ''; };
/** What its branch does for it right now. */
function traitText(sim: Sim, u: Unit): string {
  const x = sim.traits?.of(u);
  if (!x) return '';
  return x.phantom ? t('；殘影，即將消散') : x.hidden ? t('；導流隱匿中，能量 {0}', Math.floor(u.energy)) : x.alt ? t('；{0}', stanceOf(sim, u)) : x.unsure ? t('；外推失準') : x.charge > 0 ? t('；蓄能中') : x.covered ? t('；位於網格覆蓋區') : x.support > 0 ? t('；支援域內友軍 {0}', x.support) : x.seen > 0 ? t('；注意 {0} 個敵軍', Math.ceil(x.seen)) : x.owed > 1 ? t('；延遲傷害 {0}', Math.round(x.owed)) : '';
}

/** Three rows of eleven; the last place is taken by the number of those left out. */
const SHOWN = 32;

export function SelectionPanel({ game, hud }: { game: Game; hud: HudState }): ReactElement {
  const { selected, resource, watch } = hud;
  const one = selected.length === 1 ? selected[0] : null;
  const alias = one ? hud.campaign?.names.get(one.id) ?? formOf(game.sim, one) : undefined;
  const side = one && watch ? SIDE[one.owner] : undefined, mine = one?.owner === 0 || !!watch, ally = !!one && !mine && !game.sim.foes(one.owner, 0);
  let body: ReactElement;
  if (one) {
    body = one.kind === 'unit' ? <UnitInfo u={one} mine={mine} ally={ally} gun={game.sim.traits ? game.sim.weapon(one) : undefined} extra={mine ? traitText(game.sim, one) : ''} side={side} sunken={game.sim.physics.sunken(game.sim, one.x, one.y)} leaking={one.maxShield > 0 && game.sim.onFault(one)} tick={game.sim.tick} alias={alias} /> : <BuildingInfo b={one} mine={mine} ally={ally} side={side} game={game} alias={alias} />;
  } else if (selected.length > 1) {
    const counts = new Map<UnitType | BuildingType, number>();
    for (const e of selected) counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
    body = (
      <div className="multi">
        <div className="multi-head">
          <b>{selected.length}{t(' 個單位')}</b>
          {[...counts].map(([t, n]) => <span key={t}>{(UNITS[t as UnitType] ?? BUILDINGS[t as BuildingType]).name} {n}</span>)}
        </div>
        <div className="grid" data-testid="multi">
          {selected.slice(0, SHOWN).map((e) => (
            <button key={e.id} className="thumb" title={(UNITS[e.type as UnitType] ?? BUILDINGS[e.type as BuildingType]).name} onClick={() => game.select([e.id])}>
              <img src={portrait(e.type, 36)} alt="" width={36} height={36} />
              {e.kind === 'unit' && UNITS[e.type].siege && <span className="thumb-heat"><span className={e.heat > CFL.warn || e.stun > 0 ? 'hot' : ''} style={{ width: `${(e.heat / CFL.max) * 100}%` }} /></span>}
              <span className="thumb-hp"><span className={e.hp / e.maxHp > 0.3 ? '' : 'low'} style={{ width: `${(e.hp / e.maxHp) * 100}%` }} /></span>
            </button>
          ))}
          {selected.length > SHOWN && <span className="more" data-testid="more">+{selected.length - SHOWN}</span>}
        </div>
      </div>
    );
  } else if (resource) {
    body = (
      <div className="facts">
        <h2>{resource.name}<small>{t('中立資源')}</small></h2>
        {resource.well && <Bar kind={resource.well.head < AQUIFER.fullYield ? 'head low' : 'head'} label={t('水位')} value={resource.well.head} max={AQUIFER.full} />}
        <Bar kind="energy" label={t('儲量')} value={resource.amount} max={resource.max} />
        <p className="status">{resource.well ? wellText(resource.well) : watch ? t('陣營在此建造採集建築後，工兵即可獲取算力經費。') : t('在此建造{0}後，工兵即可獲取算力經費。', buildingFor(hud.factions[0], 'extractor').name)}</p>
      </div>
    );
  } else {
    body = <p className="nothing">{watch ? t('點選任一單位、建築或井群，查看它的狀態。') : t('拖曳框選單位，右鍵下達命令。')}</p>;
  }
  return (
    <section className="panel info" aria-label={t('選取資訊')} data-testid="info" data-empty={!one && selected.length === 0 && !resource}>
      <div className="info-body">{body}</div>
      {!watch && <nav className="groups" aria-label={t('編隊')}>
        {hud.groups.map((n, i) => (
          <button key={i} disabled={n === 0} onClick={() => game.recallGroup(i)} title={t('編隊 {0}（Ctrl+{1} 設定）', i + 1, i + 1)}>{i + 1}<b>{n > 0 ? n : ''}</b></button>
        ))}
      </nav>}
    </section>
  );
}

export function Tooltip({ b }: { b: CardButton }): ReactElement {
  return (
    <div className="tooltip" role="tooltip" data-testid="tooltip">
      <div className="tip-head"><b>{b.name}</b><kbd>{b.hotkey}</kbd></div>
      {b.cost && (
        <div className="tip-cost">
          <span className="res"><DataMark /><b>{b.cost.data}</b></span>
          {b.cost.compute > 0 && <span className="res"><ComputeMark /><b>{b.cost.compute}</b></span>}
          {b.cost.bandwidth > 0 && <span className="res"><BandwidthMark /><b>{b.cost.bandwidth}</b></span>}
        </div>
      )}
      <p>{b.text}</p>
      {b.extra && <p className="tip-extra">{b.extra}</p>}
      {b.locked && <p className="tip-lock">{b.locked}</p>}
    </div>
  );
}

export function CommandCard({ game, hud }: { game: Game; hud: HudState }): ReactElement {
  const [tip, setTip] = useState<number | null>(null);
  const shown = tip === null ? null : hud.card[tip];
  return (
    <section className="panel card" aria-label={t('指令')} onMouseLeave={() => setTip(null)}>
      {shown && <Tooltip b={shown} />}
      <div className="card-grid">
        {hud.card.map((b, i) => (b ? (
          <button
            key={i} data-testid={`cmd-${b.id}`} aria-label={b.name} aria-disabled={!!b.locked}
            className={['cmd', b.active ? 'active' : '', hud.glow.includes(b.id) && !b.active && !b.locked ? 'glow' : '', b.locked ? 'locked' : b.cooling ? 'cooling' : b.poor ? 'poor' : ''].join(' ')}
            onMouseEnter={() => setTip(i)} onFocus={() => setTip(i)} onBlur={() => setTip(null)}
            onClick={(e) => { e.currentTarget.blur(); game.act(b.locked ? { a: 'locked', why: b.locked } : b.action); }}
          >
            {'glyph' in b.icon ? <Icon name={b.icon.glyph} /> : <img src={portrait(b.icon.sprite, 44)} alt="" width={44} height={44} />}
            {b.cooling && !b.locked && <><span className="veil" style={{ '--left': b.cooling.share } as CSSProperties} /><b className="count">{b.cooling.seconds}</b></>}
            {b.locked && <span className="shut"><Icon name="lock" size={11} /></span>}
            <kbd>{b.hotkey}</kbd>
          </button>
        ) : <span key={i} className="cmd blank" onMouseEnter={() => setTip(null)} />))}
      </div>
    </section>
  );
}
