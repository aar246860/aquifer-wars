/**
 * What the player holds in the hands. `desk` is the game as it has always been, for a mouse and a keyboard; `tablet` keeps the console and
 * makes everything big enough for a finger; `phone` floats a small one over the ground; `upright` is a phone that has to be turned first.
 */
export type Layout = 'desk' | 'tablet' | 'phone' | 'upright';

/** Low windows get the floating console, narrow upright ones cannot hold any. CSS px. */
const LOW = 500, NARROW = 600;

export function layoutFor(touch: boolean, w: number, h: number): Layout {
  if (!touch) return 'desk';
  if (w < h) return w < NARROW ? 'upright' : 'tablet';
  return h <= LOW ? 'phone' : 'tablet';
}

/** The hand that comes first on this device is a finger. */
export const fingers = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** Which hand the words on the screen speak to. */
export const hand = { finger: fingers() };
/** The words for a mouse, or those for a finger. */
export const said = (mouse: string, finger: string): string => (hand.finger ? finger : mouse);

const KEY = 'aquifer_wars_quality_v1';
/** `high` or `light` as chosen before; otherwise light wherever a finger comes first or the window is as small as that of a phone. */
export function lightWanted(touch: boolean, w: number, h: number): boolean {
  try { const kept = localStorage.getItem(KEY); if (kept) return kept === 'light'; } catch { /* refused */ }
  return touch || Math.min(w, h) < LOW;
}
export const keepQuality = (light: boolean): void => { try { localStorage.setItem(KEY, light ? 'light' : 'high'); } catch { /* refused */ } };

/** Pixels of the picture per CSS px at most. A tablet has more than twice the area of a phone. */
export const densest = (light: boolean, layout: Layout): number => (!light ? 2 : layout === 'tablet' ? 1.25 : 1.5);

/**
 * The lit picture takes several hundred megabytes. Where the system has closed the page over it, nothing says goodbye: the mark is still
 * there the next time, and this device keeps to the drawn picture. Only devices that come without a mouse are watched.
 */
const LIT = 'aquifer_wars_lit_v1';
let lit = false, watched = false;
const mark = (v: 'open' | 'burst' | null): void => { try { if (v) localStorage.setItem(LIT, v); else if (localStorage.getItem(LIT) === 'open') localStorage.removeItem(LIT); } catch { /* refused */ } };
export function bearsLight(): boolean {
  if (!fingers() || lit) return true;
  try {
    const was = localStorage.getItem(LIT);
    if (was === 'open') mark('burst');
    return was === null;
  } catch { return true; }
}
export function marksLight(on: boolean): void {
  if (!fingers()) return;
  if (!watched) {
    watched = true;
    // A page in the background may be closed at any time without any fault of the picture.
    document.addEventListener('visibilitychange', () => { if (lit) mark(document.hidden ? null : 'open'); });
    window.addEventListener('pagehide', () => mark(null));
  }
  lit = on;
  mark(on ? 'open' : null);
}

/** ms after a touch in which the browser may still send the same touch again as a mouse. */
const ECHO = 700;
let last = -Infinity;
const down = new Set<number>();
/** A pen counts as a finger only where fingers come first: at a desk it is a kind of mouse. */
const finger = (e: PointerEvent): boolean => e.pointerType === 'touch' || (e.pointerType === 'pen' && fingers());
/** Notes every touch before anybody else hears of it. `first` is told when a finger or a mouse comes down. */
export function listenForTouch(signal: AbortSignal, first: (finger: boolean) => void): void {
  const on = (k: 'pointerdown' | 'pointerup' | 'pointercancel', f: (e: PointerEvent) => void): void => window.addEventListener(k, f, { signal, capture: true });
  on('pointerdown', (e) => {
    if (finger(e)) { down.add(e.pointerId); last = performance.now(); first(true); } else if (e.pointerType === 'mouse') first(false);
  });
  for (const k of ['pointerup', 'pointercancel'] as const) on(k, (e) => { if (finger(e)) { down.delete(e.pointerId); last = performance.now(); } });
}
/**
 * Buttons under fingers. The browser makes a click of a touch only while no other finger is down, and two thumbs are the rule here:
 * so whoever goes up from the button it came down on has pressed it, and the click that may still follow is dropped.
 */
export function pressByFinger(signal: AbortSignal): void {
  const held = new Map<number, HTMLElement>(), done = { x: 0, y: 0, at: -Infinity };
  window.addEventListener('pointerdown', (e) => {
    const b = finger(e) && e.target instanceof Element ? e.target.closest<HTMLElement>('.shell[data-layout] button') : null;
    if (b) held.set(e.pointerId, b);
  }, { signal, capture: true });
  window.addEventListener('pointercancel', (e) => held.delete(e.pointerId), { signal });
  window.addEventListener('pointerup', (e) => {
    const b = held.get(e.pointerId);
    held.delete(e.pointerId);
    if (!b?.isConnected) return;
    const r = b.getBoundingClientRect();
    if (e.clientX < r.left - SLIP || e.clientX > r.right + SLIP || e.clientY < r.top - SLIP || e.clientY > r.bottom + SLIP) return;
    Object.assign(done, { x: e.clientX, y: e.clientY, at: performance.now() });
    b.click();
  }, { signal });
  window.addEventListener('click', (e) => {
    if (!e.isTrusted || e.detail === 0 || performance.now() - done.at > ECHO || Math.hypot(e.clientX - done.x, e.clientY - done.y) > 32) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, { signal, capture: true });
}
/** px a finger may roll off a button and still mean it. */
const SLIP = 10;

/** This event of a mouse is only the shadow of a finger. */
export const echo = (): boolean => down.size > 0 || performance.now() - last < ECHO;

/** A short tick in the hand, where the device can do it. */
export const buzz = (ms = 10): void => { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); };
