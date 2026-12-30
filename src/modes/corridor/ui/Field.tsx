import { useEffect, useRef, useState, type ReactElement } from 'react';
import { KEYS, type Scheme } from '../input';
import { Match, type Look, type Setup } from '../match';
import { HEROES, SIDE, STONE0, stoneAt, STONES, W } from '../sim/field';
import { COMMON, HERO_IDS, ROSTER } from '../sim/roster';
import { KIND, NEWS } from '../sim/units';
import type { Sound } from '../sound';
import { COMMON_SAID, HEROES_SAID, t } from '../words';
import { Dials } from './dials';
import { faceOf } from './faces';
import { commonSign, Icon, skillSign } from './icons';
import { Touch } from './Touch';
import { Tune, tuned } from './Tune';

declare global { interface Window { __CORRIDOR__?: Match | null } }
interface Offer { at: number; cards: readonly number[] }
interface Fell { id: number; by: number; who: number }

/** Thumbs instead of keys: a touch screen, or a window as low as that of a phone. */
export const THUMBS = '(pointer: coarse), (max-height: 480px)';

/** The match and everything that lies over it. */
export function Field({ setup, sound, scheme, look, paused, onPause, onEnd }: { setup: Setup; sound: Sound; scheme: Scheme; look: Look; paused: boolean; onPause: () => void; onEnd: (m: Match) => void }): ReactElement {
  const box = useRef<HTMLDivElement>(null), hud = useRef<HTMLDivElement>(null), dials = useRef<Dials | null>(null), latest = useRef({ onPause, onEnd }), count = useRef(0);
  const [match, setMatch] = useState<Match | null>(null), [share, setShare] = useState(0), [broken, setBroken] = useState(false), [lost, setLost] = useState<'no' | 'mending' | 'gone'>('no'), [thumbs, setThumbs] = useState(() => matchMedia(THUMBS).matches);
  const [offer, setOffer] = useState<Offer | null>(null), [marked, setMarked] = useState(0), [fells, setFells] = useState<readonly Fell[]>([]), [call, setCall] = useState<{ id: number; text: string; bad: boolean } | null>(null), [hint, setHint] = useState(true);
  const live = useRef({ offer, marked }), hero = ROSTER[setup.picks[setup.me]], said = HEROES_SAID[hero.id], idOf = (unit: number): (typeof HERO_IDS)[number] => HERO_IDS[setup.picks[unit]], nameOf = (unit: number): string => HEROES_SAID[idOf(unit)].name;
  latest.current = { onPause, onEnd }; live.current = { offer, marked };

  useEffect(() => { const q = matchMedia(THUMBS), f = (): void => setThumbs(q.matches); q.addEventListener('change', f); return () => q.removeEventListener('change', f); }, []);
  useEffect(() => {
    let made: Match | null = null, gone = false;
    const size = new ResizeObserver(() => made?.fit());
    void Match.open(box.current!, setup, sound, (s) => { if (!gone) setShare(s); }).then((m) => {
      if (gone) { m.close(); return; }
      made = m; size.observe(box.current!); window.__CORRIDOR__ = m;
      m.view.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      m.onEnd = () => latest.current.onEnd(m); m.input.onPause = () => latest.current.onPause(); setMatch(m); m.start();
      m.onLost = () => {
        if (gone) return; if (!m.paused) latest.current.onPause(); setLost('mending');
        m.revive(box.current!).then(() => { if (!gone) { setLost('no'); m.start(); } }).catch((e: unknown) => { console.error(e); if (!gone) setLost('gone'); });
      };
    }).catch((e: unknown) => { console.error(e); if (!gone) setBroken(true); });
    const hidden = (): void => { if (document.hidden && made && !made.paused && made.world.winner < 0) latest.current.onPause(); };
    document.addEventListener('visibilitychange', hidden);
    return () => { gone = true; size.disconnect(); document.removeEventListener('visibilitychange', hidden); made?.close(); window.__CORRIDOR__ = null; };
  }, [setup, sound]);
  useEffect(() => { if (match) match.paused = paused; }, [match, paused]);

  useEffect(() => {
    if (!match) return;
    const { world: w, me } = match, u = w.units[me], timers = new Set<ReturnType<typeof setTimeout>>(); let shown = -1;
    dials.current = new Dials(hud.current!, match);
    const later = (ms: number, f: () => void): void => { const id = setTimeout(() => { timers.delete(id); f(); }, ms); timers.add(id); };
    const tell = (text: string, bad: boolean): void => { const id = ++count.current; setCall({ id, text, bad }); later(2600, () => setCall((c) => (c?.id === id ? null : c))); };
    const take = (i: number): void => { const o = live.current.offer; if (o && i < o.cards.length && w.choose(u, i)) { shown = -1; setOffer(null); } };
    match.onTick = () => {
      dials.current!.read(); const sign = u.offers > 0 ? u.offer[0] * 400 + u.offer[1] * 20 + u.offer[2] + 10_000 * (u.level + u.due) : -1;
      if (sign !== shown) { shown = sign; setMarked(0); setOffer(sign < 0 ? null : { at: performance.now(), cards: [...u.offer.slice(0, u.offers)] }); }
    };
    match.input.onCard = take; match.onRefused = (slot, poor) => dials.current!.refuse(slot, poor);
    // A press that was meant for the view must not take a card that has only just come up.
    match.input.onSpace = () => { const { offer: o, marked: m } = live.current; if (o && performance.now() - o.at > 700) take(m); };
    match.onNews = (kind, a, b, c) => {
      if (kind === NEWS.kill) { const id = ++count.current; setFells((f) => [...f.slice(-3), { id, by: a, who: b }]); later(5200, () => setFells((f) => f.filter((q) => q.id !== id))); if (a === me) tell(t('擊倒{0}', nameOf(b)), false); }
      else if (kind === NEWS.ruin && b === KIND.tower) { const outer = (a - STONE0) % 3 === 2, ours = c === u.team; tell(ours ? (outer ? t('我方外塔倒下') : t('我方內塔倒下')) : outer ? t('敵方外塔倒下') : t('敵方內塔倒下'), ours); }
      else if (kind === NEWS.spring) tell(a === 0 ? t('北側補注井湧出') : t('南側補注井湧出'), false);
      else if (kind === NEWS.crack) tell(t('中段超抽，黏土即將沉陷'), true);
      else if (kind === NEWS.end) tell(a === u.team ? t('敵方主堡倒下') : t('我方主堡倒下'), a !== u.team);
    };
    later(14000, () => setHint(false)); dials.current.read();
    return () => { for (const id of timers) clearTimeout(id); match.onTick = () => undefined; match.onNews = () => undefined; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match, thumbs]);
  useEffect(() => { if (match) match.look = look; }, [match, look]);
  useEffect(() => { if (match) { match.input.scheme = scheme; dials.current?.relabel(); } }, [match, scheme, thumbs]);

  const mine = setup.me < SIDE ? 0 : 1, home = mine * SIDE, away = SIDE - home, side = (from: number): number[] => [from, from + 1, from + 2], keys = KEYS[scheme];
  const squad = (from: number, foe: boolean): ReactElement => (
    <div className="cw-squad" data-foe={foe}>
      {side(from).map((i) => <div key={i} className="cw-mate" data-hero={i} data-me={i === setup.me} data-gone="false" title={nameOf(i)}><img src={faceOf(idOf(i))} alt={nameOf(i)} /><span className="cw-hp"><i /></span><em /><small /></div>)}
    </div>
  );
  const small = (i: number): ReactElement => <img src={faceOf(idOf(i))} alt={nameOf(i)} />;
  return (
    <div className="cw-play" data-thumbs={thumbs} data-testid="corridor-play" data-ready={!!match} onContextMenu={(e) => e.preventDefault()}>
      <div ref={box} className="cw-field" />
      {match && (
        <div ref={hud} className="cw-hud">
          <div className="cw-top">
            {squad(home, false)}
            <div className="cw-score">
              <b className="cw-count" /><time className="cw-clock" /><b className="cw-count" data-foe="true" />
              <div className="cw-lane" aria-hidden="true">
                {[0, 1].flatMap((team) => STONES.map((_, i) => <i key={`${team}${i}`} className="cw-pip" data-foe={team !== mine} data-core={i === 0} style={{ left: `${(stoneAt(team, i).x / W) * 100}%` }} />))}
                {Array.from({ length: HEROES }, (_, i) => <span key={i} className="cw-dot" data-me={i === setup.me} data-foe={(i < SIDE ? 0 : 1) !== mine}><i /></span>)}
              </div>
            </div>
            {squad(away, true)}
          </div>
          <button type="button" className="cw-pause" data-testid="corridor-pause" aria-label={t('暫停')} onClick={onPause}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor" /></svg></button>
          <ol className="cw-feed" data-testid="feed">
            {fells.map((f) => <li key={f.id} data-foe={(f.who < SIDE ? 0 : 1) === mine}>{f.by >= 0 && f.by < HEROES ? small(f.by) : <span>{f.by >= STONE0 ? t('防禦塔') : t('小兵')}</span>}<i>{t('打倒')}</i>{small(f.who)}</li>)}
          </ol>
          <p className="cw-call" role="status" data-bad={call?.bad ?? false} data-on={!!call} key={call?.id}>{call?.text}</p>
          {lost !== 'no' && <p className="cw-lost" role="alert">{lost === 'mending' ? t('繪圖裝置中斷，正在重建畫面，對局已暫停。') : t('畫面無法重建。請離開對戰，再重新開始。')}</p>}
          <p className="cw-fallen" data-on="false">{t('回到戰場')} <b /></p>
          {hint && <p className="cw-hint" data-testid="corridor-hint">{thumbs ? t('左手拖曳走動；按住技能拖曳瞄準，放開施放') : scheme === 'hands' ? t('WASD 走動，左鍵普攻，按住 Q F E R 瞄準、放開施放') : t('右鍵走動，左鍵普攻，按住 Q W E R 瞄準、放開施放')}</p>}
          <section className="cw-deck" data-gone="false" data-low="false" aria-label={said.name}>
            <div className="cw-self"><img src={faceOf(hero.id)} alt="" /><b className="cw-level" /></div>
            <div className="cw-bars"><div className="cw-life"><i /><u /><b /></div><div className="cw-fuel"><i /><b /></div><div className="cw-xp"><i /></div></div>
            {!thumbs && (
              <div className="cw-row">
                {said.skills.map(([name, text], i) => <div key={name} className="cw-cast" data-slot={i} data-testid={`skill-${i}`}><Icon sign={skillSign(hero.id, i)} /><i className="cw-veil" /><em /><kbd>{keys[i]}</kbd><span className="cw-tip"><b>{name}</b>{text}</span></div>)}
              </div>
            )}
          </section>
          {tuned(location.search) && <Tune />}
          {thumbs && box.current && <Touch match={match} field={box.current} />}
          {offer && (
            <div className="cw-cards" data-testid="cards" role="group" aria-label={t('水文強化，三選一')}>
              <p>{t('水文強化，三選一')}</p>
              <div>
                {offer.cards.map((c, i) => {
                  const own = c < 4, common = own ? null : COMMON[c - 4], [name, text] = common ? COMMON_SAID[common] : said.cards[c];
                  return <button key={c} type="button" className="cw-card" data-testid={`card-${i}`} data-own={own} data-on={marked === i} onPointerEnter={() => setMarked(i)} onClick={() => match.input.onCard(i)}><Icon sign={common ? commonSign(common) : skillSign(hero.id, c)} /><span><b>{name}</b>{text}</span><kbd>{i + 1}</kbd></button>;
                })}
              </div>
            </div>
          )}
        </div>
      )}
      {!match && (
        <div className="cw-curtain" data-testid="corridor-curtain" role="status">
          {/* Every kind of layer that comes up during a match, once and almost invisible, so that the browser has met it before. */}
          <div className="cw-warm" aria-hidden="true"><div className="cw-cast" data-state="wait"><Icon sign={skillSign(hero.id, 0)} /><i className="cw-veil" /><em>0123456789.</em></div><p className="cw-call" data-on="true">{t('北側補注井湧出')}{t('中段超抽，黏土即將沉陷')}{t('擊倒{0}', said.name)}</p><b className="cw-card" data-on="true">{said.skills[0][1]}</b></div>
          <div className="cw-faces">{side(home).map((i) => <img key={i} src={faceOf(idOf(i))} alt="" />)}<i />{side(away).map((i) => <img key={i} src={faceOf(idOf(i))} alt="" />)}</div>
          {broken ? <p>{t('這台裝置無法開啟 WebGL2，主廊亂鬥需要它。')}</p> : <><p>{t('推倒兩座塔與主堡就獲勝。塔會先打小兵；在塔下攻擊敵方英雄，塔會轉向你。')}</p><div className="cw-load"><i style={{ transform: `scaleX(${share})` }} /></div></>}
        </div>
      )}
    </div>
  );
}
