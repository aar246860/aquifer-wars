import type { BuildingType, UnitType } from '../data';
import { BUILDING_MODELS, IMAGE_WELL_MODEL, NODE_MODEL, UNIT_MODELS, WALL_LEVELS, WELL_LEVELS, wallModel, wellModel } from './models';
import { renderSolids, type Solid, type Sprite } from './mesh';

export const DIRECTIONS = 32;
const cache = new Map<string, Sprite>();

function cached(key: string, make: () => Sprite): Sprite {
  let s = cache.get(key);
  if (!s) { s = make(); cache.set(key, s); }
  return s;
}

export function directionOf(angle: number): number {
  return ((Math.round((angle / (Math.PI * 2)) * DIRECTIONS) % DIRECTIONS) + DIRECTIONS) % DIRECTIONS;
}

export function unitSprite(type: UnitType, part: 'body' | 'turret', alt: boolean, angle: number, frame = 0): Sprite {
  const dir = part === 'body' && UNIT_MODELS[type].symmetric ? 0 : directionOf(angle);
  return cached(`${type}/${part}/${alt}/${dir}/${frame}`, () => {
    const m = UNIT_MODELS[type];
    const solids = part === 'body' ? (alt && m.altBody) || m.body : (alt && m.altTurret) || m.turret;
    return renderSolids(solids(frame), (dir / DIRECTIONS) * Math.PI * 2, m.half);
  });
}

/** The whole building at rest: for previews, memories in the fog and construction. */
export const buildingSprite = (type: BuildingType): Sprite =>
  cached(type, () => renderSolids(wholeBuilding(type), 0, BUILDING_MODELS[type].half));

const wholeBuilding = (type: BuildingType): Solid[] => {
  const m = BUILDING_MODELS[type];
  return [...m.solids, ...(m.moving?.solids(0) ?? [])];
};

/** Still part and moving part of a finished building, to be stamped in this order. */
export function buildingParts(type: BuildingType, frame: number): Sprite[] {
  const m = BUILDING_MODELS[type];
  if (!m.moving) return [buildingSprite(type)];
  const { half, solids } = m.moving;
  return [
    cached(`${type}/still`, () => renderSolids(m.solids, 0, m.half)),
    cached(`${type}/moving/${frame}`, () => renderSolids(solids(frame), 0, half)),
  ];
}

/** `fraction` is the head of a well, 0-1: it sets the colour and the height of the water. */
export function resourceSprite(res: 'data' | 'compute', fraction: number, rich: boolean): Sprite {
  if (res === 'compute') return cached('node', () => renderSolids(NODE_MODEL.solids, 0, NODE_MODEL.half));
  const level = Math.max(0, Math.min(WELL_LEVELS - 1, Math.ceil(fraction * WELL_LEVELS) - 1));
  return cached(`well/${level}/${rich}`, () => {
    const m = wellModel(level, rich);
    return renderSolids(m.solids, 0, m.half);
  });
}

export function wallSprite(health = 1): Sprite {
  const level = Math.max(0, Math.min(WALL_LEVELS - 1, Math.ceil(health * WALL_LEVELS) - 1));
  return cached(`wall/${level}`, () => { const m = wallModel(level); return renderSolids(m.solids, 0, m.half); });
}
export const imageWellSprite = (): Sprite => cached('image-well', () => renderSolids(IMAGE_WELL_MODEL.solids, 0, IMAGE_WELL_MODEL.half));

const silhouettes = new WeakMap<HTMLCanvasElement, Map<string, HTMLCanvasElement>>();

/** Solid silhouette in one colour, used for impact frames and holograms. */
export function silhouette(src: HTMLCanvasElement, color = '#FFFFFF'): HTMLCanvasElement {
  let byColor = silhouettes.get(src);
  if (!byColor) silhouettes.set(src, byColor = new Map());
  let c = byColor.get(color);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const g = c.getContext('2d')!;
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  byColor.set(color, c);
  return c;
}

const rims = new WeakMap<HTMLCanvasElement, Map<string, HTMLCanvasElement>>();
/** The silhouette three px wider all round, to be laid under the sprite: a line of light along its edge. */
export function rim(src: HTMLCanvasElement, color: string): HTMLCanvasElement {
  let byColor = rims.get(src);
  if (!byColor) rims.set(src, byColor = new Map());
  let c = byColor.get(color);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const g = c.getContext('2d')!, solid = silhouette(src, color);
  for (let i = 0; i < 12; i++) g.drawImage(solid, Math.cos((i / 12) * Math.PI * 2) * 3, Math.sin((i / 12) * Math.PI * 2) * 3);
  byColor.set(color, c);
  return c;
}

/** Square portrait for HUD buttons, rendered from the same models as the battlefield. */
const portraits = new Map<string, string>();
export function portrait(id: UnitType | BuildingType, px: number): string {
  const key = `${id}/${px}`;
  const hit = portraits.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d')!;
  const unit = id in UNIT_MODELS ? UNIT_MODELS[id as UnitType] : null;
  const parts = unit ? [unit.body(0), unit.turret(0)] : [wholeBuilding(id as BuildingType)];
  const half = unit ? unit.half : BUILDING_MODELS[id as BuildingType].half;
  const angle = unit ? 0.55 : 0;
  // Measure the silhouette once at full size, then scale and centre it, so tall instruments are not cut off.
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const part of parts) {
    const { image } = renderSolids(part, angle, half);
    const d = image.getContext('2d')!.getImageData(0, 0, image.width, image.height).data;
    for (let i = 3; i < d.length; i += 4) {
      if (!d[i]) continue;
      const q = (i - 3) / 4, x = q % image.width, y = Math.floor(q / image.width);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
    }
  }
  const scale = (px * 0.9) / Math.max(x1 - x0, y1 - y0);
  const big = Math.ceil(half * scale);
  const dx = Math.round(px / 2 - big - ((x0 + x1) / 2 - half) * scale), dy = Math.round(px / 2 - big - ((y0 + y1) / 2 - half) * scale);
  for (const part of parts) {
    const s = renderSolids(part, angle, big, scale);
    if (unit) g.drawImage(s.shadow, dx, dy);
    g.drawImage(s.image, dx, dy);
  }
  const url = c.toDataURL();
  portraits.set(key, url);
  return url;
}
