import { STONE0 } from './field';
import type { Unit } from './units';
import type { World } from './world';

/** What `around` answers with: one pair for everybody, so that nothing has to be made. */
export const WAY = new Float32Array(2);
/** Bends a way to walk past towers and cores instead of into them. */
export function around(w: World, h: Unit, dx: number, dy: number): void {
  const { units } = w;
  for (let i = STONE0; i < units.length; i++) {
    const s = units[i]; if (!s.live) continue;
    const ex = s.x - h.x, ey = s.y - h.y, e = Math.hypot(ex, ey), room = s.r + h.r + 22; if (e > room || ex * dx + ey * dy <= 0) continue;
    const side = -ey * dx + ex * dy >= 0 ? 1 : -1, k = 1 - Math.max(0, e - s.r - h.r) / 22; dx += (-ey / e) * side * k * 1.4; dy += (ex / e) * side * k * 1.4;
  }
  WAY[0] = dx; WAY[1] = dy;
}
