// The shape of things, for the graphics card's lighting: a second picture drawn beside the 2D art, where each pixel
// of a unit or a building holds which way its surface faces (red and green: the surface normal's x and y, 0.5 flat)
// and how tall it stands (blue), with alpha where something is. The graphics card lights the art by it: the sun
// rounds a hull or a helmet, a fire beside a tank catches the side that faces it, and the ground darkens where
// something tall stands next to it. Drawing only.
import type { Struct, Unit } from '../types';
import { drawR } from '../data';
import { VOLUMES } from './structures';
import { hasSquadArt, squadLayout } from './soldiers';

/** height in the blue channel: this many world units is full blue */
export const NORMAL_HEIGHT = 48;

/**
 * a rounded body as RGBA bytes, w x h pixels: an ellipse whose surface bulges up in the middle and falls away at
 * the rim, turned by `ang` (radians, the unit's facing). `flat` from 0 (a dome) to 1 (a flat top with rounded edges);
 * `tall` the height at its crown, in world units. Pure: the checks run it without a page.
 */
export function bodyNormals(w: number, h: number, ang: number, flat: number, tall: number): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(w * h * 4),
    ca = Math.cos(ang),
    sa = Math.sin(ang),
    cx = (w - 1) / 2,
    cy = (h - 1) / 2,
    // the long and short half-axes, before turning: the body lies along its facing
    ax = Math.max(1, Math.max(w, h) / 2 - 0.5),
    ay = Math.max(1, Math.min(w, h) / 2 - 0.5) * (flat > 0 ? 0.62 : 1);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const dx = i - cx,
        dy = j - cy,
        // into the body's own frame
        u = (dx * ca + dy * sa) / ax,
        v = (-dx * sa + dy * ca) / ay,
        d = Math.hypot(u, v);
      if (d >= 1) continue;
      // the surface's slope: none on a flat top, steepening to the rim
      const edge = flat > 0 ? Math.max(0, (d - flat) / (1 - flat)) : d,
        s = Math.min(0.92, edge),
        k = d > 1e-6 ? s / d : 0,
        // the normal's tilt in the body's frame, then turned back to the world's
        nu = u * k,
        nv = v * k,
        nx = nu * ca - nv * sa,
        ny = nu * sa + nv * ca,
        z = tall * Math.sqrt(Math.max(0, 1 - edge * edge)),
        o = (j * w + i) * 4;
      out[o] = Math.round((nx * 0.5 + 0.5) * 255);
      out[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[o + 2] = Math.round(Math.min(1, z / NORMAL_HEIGHT) * 255);
      out[o + 3] = Math.round(255 * Math.min(1, (1 - d) * Math.max(w, h) * 0.5));
    }
  return out;
}

/** read one pixel of a normal picture back as a normal and a height (for the checks) */
export function decodeNormal(px: ArrayLike<number>, o: number): { x: number; y: number; z: number; h: number; a: number } {
  const x = px[o] / 127.5 - 1,
    y = px[o + 1] / 127.5 - 1;
  return { x, y, z: Math.sqrt(Math.max(0, 1 - x * x - y * y)), h: (px[o + 2] / 255) * NORMAL_HEIGHT, a: px[o + 3] / 255 };
}

/** how many facings a vehicle's hull is baked at */
const TURNS = 16;

/** the baked bodies, by size, kind and facing */
const cache = new Map<string, HTMLCanvasElement>();
function sprite(px: number, ang: number, vehicle: boolean, tall: number): HTMLCanvasElement {
  const turn = vehicle ? ((Math.round((ang / (Math.PI * 2)) * TURNS) % TURNS) + TURNS) % TURNS : 0,
    key = px + ':' + (vehicle ? 'v' : 't') + ':' + turn + ':' + tall;
  let cv = cache.get(key);
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = cv.height = px;
    const data = vehicle
      ? bodyNormals(px, px, (turn / TURNS) * Math.PI * 2, 0.3, tall)
      : bodyNormals(px, px, 0, 0, tall);
    cv.getContext('2d')!.putImageData(new ImageData(data, px, px), 0, 0);
    cache.set(key, cv);
  }
  return cv;
}

/** a ground unit's body in the normal picture: a rounded hull for a vehicle, a dome for a soldier */
export function drawUnitNormal(c: CanvasRenderingContext2D, u: Unit) {
  const r = drawR(u.def),
    vehicle = !u.def.troop,
    // a size bucket: whole pixels of the sprite, a few sizes only
    px = Math.max(6, Math.min(64, Math.round((r * 2.2) / 2) * 2)),
    tall = vehicle ? Math.round(Math.min(14, r * 0.55)) : 4;
  if (!vehicle && hasSquadArt(u.type)) {
    // a squad: a small dome for each soldier standing, where he stands
    const lay = squadLayout(u, r),
      ca = Math.cos(u.angle),
      sa = Math.sin(u.angle),
      d = lay.size * 2.3,
      dp = Math.max(6, Math.min(32, Math.round(d / 2) * 2));
    for (const [x, y] of lay.spots)
      c.drawImage(sprite(dp, 0, false, 4), u.x + x * ca - y * sa - d / 2, u.y + x * sa + y * ca - d / 2, d, d);
    return;
  }
  const sz = vehicle ? r * 2.3 : r * 1.6;
  c.drawImage(sprite(px, u.angle, vehicle, tall), u.x - sz / 2, u.y - sz / 2, sz, sz);
}

/** a colour holding a normal (x, y) and a height */
export function rgb(nx: number, ny: number, h: number): string {
  const b = Math.round(Math.min(1, h / NORMAL_HEIGHT) * 255);
  return 'rgb(' + Math.round((nx * 0.5 + 0.5) * 255) + ',' + Math.round((ny * 0.5 + 0.5) * 255) + ',' + b + ')';
}

/** a building in the normal picture: each volume's flat roof at its height, and its south wall facing south */
export function drawStructNormal(c: CanvasRenderingContext2D, s: Struct) {
  const vol = VOLUMES[s.type];
  if (!vol || s.dead || s.build < 1) return;
  const r = s.r,
    tall = Math.max(6, r * vol.k * 4),
    wall = Math.max(2, Math.min(9, r * vol.k));
  c.save();
  c.translate(s.x, s.y);
  for (const p of vol.v) {
    if (p.length === 4) {
      const [x, y, w, hh] = p;
      // the wall first: the roof covers its top
      c.fillStyle = rgb(0, 0.85, tall * 0.5);
      c.fillRect(x * r, (y + hh) * r, w * r, wall);
      c.fillStyle = rgb(0, 0, tall);
      c.fillRect(x * r, y * r, w * r, hh * r);
      // a bevel round the roof's edge, so the sun and the fires catch it
      c.fillStyle = rgb(0, -0.55, tall);
      c.fillRect(x * r, y * r, w * r, 1.2);
      c.fillStyle = rgb(-0.55, 0, tall);
      c.fillRect(x * r, y * r, 1.2, hh * r);
      c.fillStyle = rgb(0.55, 0, tall);
      c.fillRect((x + w) * r - 1.2, y * r, 1.2, hh * r);
    } else {
      const [x, y, rr] = p;
      c.fillStyle = rgb(0, 0.85, tall * 0.5);
      c.fillRect((x - rr) * r, y * r, rr * 2 * r, wall);
      c.beginPath();
      c.arc(x * r, y * r + wall, rr * r, 0, Math.PI);
      c.fill();
      c.fillStyle = rgb(0, 0, tall);
      c.beginPath();
      c.arc(x * r, y * r, rr * r, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.restore();
}
