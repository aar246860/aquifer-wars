import { useEffect, useRef, type PointerEvent as Press, type ReactElement } from 'react';
import type { Match } from '../match';
import { ROSTER } from '../sim/roster';
import { HEROES_SAID, t } from '../words';
import { ATTACK, Icon, skillSign } from './icons';

/** Px the thumb may pull the stick; the first few do nothing. */
const PULL = 46, DEAD = 5;

/** The controls for two thumbs. The stick stands wherever the left one comes down; the right one has the attack and the four skills. */
export function Touch({ match, field }: { match: Match; field: HTMLElement }): ReactElement {
  const stick = useRef<HTMLDivElement>(null), knob = useRef<HTMLElement>(null), off = useRef<HTMLDivElement>(null), held = useRef({ id: -1, x: 0, y: 0, out: false }), hero = ROSTER[match.setup.picks[match.me]];
  useEffect(() => {
    const { input } = match, end = new AbortController(), o = { signal: end.signal }, base = stick.current!, top = knob.current!; let id = -1, x0 = 0, y0 = 0;
    const stop = (): void => { id = -1; input.stickX = input.stickY = 0; base.dataset.on = 'false'; base.style.transform = ''; top.style.transform = ''; };
    const move = (e: PointerEvent): void => {
      if (e.pointerId !== id) return; const dx = e.clientX - x0, dy = e.clientY - y0, d = Math.hypot(dx, dy), k = d < DEAD ? 0 : Math.min(1, d / PULL) / d;
      input.stickX = dx * k; input.stickY = dy * k; top.style.transform = `translate(${dx * k * PULL}px, ${dy * k * PULL}px)`;
    };
    field.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return; const r = field.getBoundingClientRect(); if (e.clientX - r.left > r.width * 0.46) { input.tap(e.clientX, e.clientY); return; } if (id >= 0) return;
      // Never so close to the edge that a pull to the outside has no room.
      id = e.pointerId; x0 = Math.max(r.left + PULL + 14, e.clientX); y0 = Math.min(r.bottom - PULL - 14, e.clientY); field.setPointerCapture(id);
      const at = base.getBoundingClientRect(); base.dataset.on = 'true'; base.style.transform = `translate(${x0 - at.left - at.width / 2}px, ${y0 - at.top - at.height / 2}px)`; move(e);
    }, o);
    field.addEventListener('pointermove', move, o);
    for (const kind of ['pointerup', 'pointercancel'] as const) field.addEventListener(kind, (e) => { if (e.pointerId === id) stop(); }, o);
    return () => { end.abort(); input.stickX = input.stickY = 0; input.strike = false; };
  }, [match, field]);

  const down = (slot: number, e: Press<HTMLButtonElement>): void => {
    e.preventDefault(); match.input.onFirst(); if (held.current.id >= 0) return;
    const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.setPointerCapture(e.pointerId); held.current = { id: e.pointerId, x: r.left + r.width / 2, y: r.top + r.height / 2, out: false };
    e.currentTarget.dataset.held = 'true'; off.current!.dataset.on = 'true'; match.input.drag(slot, 0, 0, false);
  };
  const move = (slot: number, e: Press<HTMLButtonElement>): void => {
    const h = held.current; if (h.id !== e.pointerId) return; const c = off.current!.getBoundingClientRect();
    h.out = Math.hypot(e.clientX - c.left - c.width / 2, e.clientY - c.top - c.height / 2) < c.width / 2 + 10; off.current!.dataset.in = String(h.out); match.input.drag(slot, e.clientX - h.x, e.clientY - h.y, h.out);
  };
  const up = (slot: number, e: Press<HTMLButtonElement>, call: boolean): void => {
    const h = held.current; if (h.id !== e.pointerId) return; h.id = -1; e.currentTarget.dataset.held = 'false'; off.current!.dataset.on = off.current!.dataset.in = 'false'; match.input.loose(slot, call || h.out);
  };
  const strike = (on: boolean) => (e: Press<HTMLButtonElement>): void => { e.preventDefault(); if (on) { match.input.onFirst(); e.currentTarget.setPointerCapture(e.pointerId); } match.input.strike = on; e.currentTarget.dataset.held = String(on); };
  return (
    <div className="cw-touch" data-testid="corridor-touch">
      <div ref={stick} className="cw-stick" data-testid="stick" data-on="false"><i ref={knob} /></div>
      <div className="cw-fan">
        <div ref={off} className="cw-off" data-testid="cancel" data-on="false" data-in="false">{t('取消')}</div>
        <button type="button" className="cw-hit" data-testid="touch-attack" aria-label={t('普攻')} onPointerDown={strike(true)} onPointerUp={strike(false)} onPointerCancel={strike(false)}><Icon sign={ATTACK} /></button>
        {(['Q', 'W', 'E', 'R'] as const).map((k, i) => (
          <button key={k} type="button" className="cw-cast" data-slot={i} data-testid={`touch-${k}`} aria-label={HEROES_SAID[hero.id].skills[i][0]} onPointerDown={(e) => down(i, e)} onPointerMove={(e) => move(i, e)} onPointerUp={(e) => up(i, e, false)} onPointerCancel={(e) => up(i, e, true)}>
            <Icon sign={skillSign(hero.id, i)} /><i className="cw-veil" /><em /><kbd>{k}</kbd>
          </button>
        ))}
      </div>
    </div>
  );
}
