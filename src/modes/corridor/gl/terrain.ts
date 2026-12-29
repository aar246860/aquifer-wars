import { MAP_H, MAP_W, TILE, Terrain } from '../../../engine/constants';
import { landOf, type Land } from '../../../render/stage2/land';
import { CX, CY, northOf, southOf } from '../sim/field';

/** The ground of the corridor for the painter of the big maps: cliffs along the north, open water along the south, clay and a fault across the middle. */
export function corridorLand(): Land {
  const terrain = new Uint8Array(MAP_W * MAP_H).fill(Terrain.ROCK);
  for (let ty = 0; ty < MAP_H; ty++) for (let tx = 0; tx < MAP_W; tx++) {
    const x = (tx + 0.5) * TILE, y = (ty + 0.5) * TILE, i = ty * MAP_W + tx, north = northOf(x), south = southOf(x);
    // How deep the cliff goes before the ground falls away behind it, and how wide the water is in front.
    const cliff = 150 + 46 * Math.sin(x * 0.0071 + 1.4) + 24 * Math.sin(x * 0.019), sea = 330 + 40 * Math.sin(x * 0.006 + 2);
    if (y > north && y < south) {
      // The fault runs through the clay at a slant.
      const off = x - CX + (y - CY) * 0.55;
      terrain[i] = Math.abs(off) < 26 ? Terrain.FAULT : Math.abs(x - CX) < 210 + 26 * Math.sin(y * 0.03) ? Terrain.CLAY : Terrain.GRAVEL;
    } else if (y <= north) terrain[i] = y > north - cliff ? Terrain.ROCK : Terrain.WATER;
    else terrain[i] = y < south + 20 && Math.sin(x * 0.013 + 0.8) > 0.72 ? Terrain.ROCK : y < south + sea ? Terrain.WATER : Terrain.ROCK;
  }
  // Rocks in the water, so that it does not lie there like a floor.
  for (const [x, y, r] of [[330, 1050, 1.5], [612, 1120, 1.2], [905, 1165, 1.9], [1290, 1210, 1.4], [1520, 1120, 1.1], [1800, 1085, 1.7], [240, 330, 2], [760, 260, 1.6], [1420, 300, 2.1], [1850, 360, 1.4]] as const) {
    for (let ty = 0; ty < MAP_H; ty++) for (let tx = 0; tx < MAP_W; tx++) if (Math.hypot(tx + 0.5 - x / TILE, (ty + 0.5 - y / TILE) * 1.4) < r) terrain[ty * MAP_W + tx] = Terrain.ROCK;
  }
  return landOf({ id: 'fault', terrain, bridges: [] });
}
