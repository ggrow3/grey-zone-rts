// The houses of the towns, drawn sharp when the camera is close. The ground picture (render/ground.ts) bakes every
// town's blocks into the map at one pixel a unit, which blurs past normal zoom. Each block it bakes is recorded here,
// and from 1.2 zoom up the blocks in view are drawn again on top, in tiles painted at the zoom they are seen at:
// pitched roofs with a ridge, tile courses and a chimney in the villages, flat-roofed blocks with a parapet, a stair
// tower and plant on the roof in the cities, parks with trees, and for each the south wall under the roof. The same
// tiles are painted into the shape picture (render/normals.ts) so the graphics card lights each roof slope by the
// sun. Drawing only: nothing here touches the game, and it uses its own hash, never a random source.
import { Pictures } from './pictures';
import type { WorldMap } from '../map';
import { rgb } from './normals';
import { GFX } from './quality';

type Ctx = CanvasRenderingContext2D;

/** one baked block: where, its size and turn, its roof colour, whether it is a park, and the town's size */
export interface House {
  x: number;
  y: number;
  w: number;
  h: number;
  ang: number;
  col: string;
  park: boolean;
  big: boolean;
}

/** from this zoom up the houses are drawn sharp over the baked ground */
export const HOUSE_ZOOM = 1.2;
/**
 * world units a tile covers (small, so one tile painted close up stays within a frame's budget of new pixels, GZ-65),
 * the pixels kept in tiles as a number of the largest tiles of old, and the finest a tile is painted
 */
const TILE = 128,
  KEEP = 32,
  MAX_SCALE = 4;

const housesOf = new WeakMap<WorldMap, House[]>();
const gridOf = new WeakMap<WorldMap, Map<number, House[]>>();

/** the ground painter records each block it bakes */
export function recordHouses(map: WorldMap, list: House[]) {
  housesOf.set(map, list);
  const grid = new Map<number, House[]>();
  for (const h of list) {
    // a block may reach over a tile's edge: it goes in every tile its bounds touch
    const rad = Math.max(h.w, h.h);
    for (let ty = Math.floor((h.y - rad) / TILE); ty <= Math.floor((h.y + rad) / TILE); ty++)
      for (let tx = Math.floor((h.x - rad) / TILE); tx <= Math.floor((h.x + rad) / TILE); tx++) {
        const k = key(tx, ty);
        let a = grid.get(k);
        if (!a) grid.set(k, (a = []));
        a.push(h);
      }
  }
  gridOf.set(map, grid);
}
export const houses = (map: WorldMap): House[] => housesOf.get(map) || [];

const key = (tx: number, ty: number) => (ty + 64) * 4096 + (tx + 64);

/** a fixed fraction from a block's place: which way its ridge runs, where its chimney is */
function hash(x: number, y: number, salt: number): number {
  const v = Math.sin(x * 12.9898 + y * 78.233 + salt * 37.719) * 43758.5453;
  return v - Math.floor(v);
}
/** a colour made lighter (k > 0) or darker (k < 0) */
function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16),
    f = (v: number) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k));
  return 'rgb(' + f(n >> 16) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')';
}

/** a city block is a flat-roofed block of flats about half the time; everything else has a pitched roof */
const flat = (h: House) => h.big && hash(h.x, h.y, 3) < 0.55;

/** one house in its own frame (the caller has turned to it) */
function paintHouse(c: Ctx, h: House) {
  const w = h.w,
    d = h.h,
    x0 = -w / 2,
    y0 = -d / 2;
  if (h.park) {
    c.fillStyle = '#4c6838';
    c.fillRect(-w * 0.75, -d * 0.75, w * 1.5, d * 1.5);
    c.strokeStyle = 'rgba(150,140,110,0.6)';
    c.lineWidth = 0.35;
    c.beginPath();
    c.moveTo(-w * 0.75, d * 0.1);
    c.quadraticCurveTo(0, -d * 0.2, w * 0.75, d * 0.3);
    c.stroke();
    for (let i = 0; i < 4; i++) {
      const tx = (hash(h.x, h.y, 10 + i) - 0.5) * w * 1.1,
        ty = (hash(h.x, h.y, 20 + i) - 0.5) * d * 1.1,
        tr = 0.9 + hash(h.x, h.y, 30 + i) * 0.9;
      c.fillStyle = 'rgba(0,0,0,0.3)';
      c.beginPath();
      c.arc(tx + 0.5, ty + 0.7, tr, 0, Math.PI * 2);
      c.fill();
      const g = c.createRadialGradient(tx - tr * 0.35, ty - tr * 0.35, 0, tx, ty, tr);
      g.addColorStop(0, '#5f8a45');
      g.addColorStop(1, '#2c4a26');
      c.fillStyle = g;
      c.beginPath();
      c.arc(tx, ty, tr, 0, Math.PI * 2);
      c.fill();
    }
    return;
  }
  // the south wall under the roof's edge, with a row of windows in it
  const wallH = flat(h) ? 2.2 : 1.5;
  c.fillStyle = '#3a3730';
  c.fillRect(x0, y0 + d - 0.3, w, wallH);
  c.fillStyle = flat(h) ? 'rgba(150,170,180,0.55)' : 'rgba(120,130,130,0.5)';
  for (let wx = x0 + 0.8; wx < x0 + w - 0.9; wx += 1.4) c.fillRect(wx, y0 + d + 0.35, 0.55, wallH * 0.45);
  if (flat(h)) {
    // a flat roof: membrane, parapet, the stair tower, vents and plant
    c.fillStyle = shade(h.col, -0.08);
    c.fillRect(x0, y0, w, d);
    c.strokeStyle = shade(h.col, 0.3);
    c.lineWidth = 0.45;
    c.strokeRect(x0 + 0.25, y0 + 0.25, w - 0.5, d - 0.5);
    c.strokeStyle = 'rgba(20,18,14,0.7)';
    c.lineWidth = 0.3;
    c.strokeRect(x0, y0, w, d);
    const sx = x0 + w * (0.2 + 0.4 * hash(h.x, h.y, 4));
    c.fillStyle = shade(h.col, -0.3);
    c.fillRect(sx, y0 + d * 0.25, w * 0.18, d * 0.3);
    c.fillStyle = shade(h.col, 0.25);
    c.fillRect(sx, y0 + d * 0.25, w * 0.18, 0.35);
    c.fillStyle = '#8d8f8c';
    for (let i = 0; i < 2; i++) {
      const vx = x0 + w * (0.55 + 0.3 * hash(h.x, h.y, 5 + i)),
        vy = y0 + d * (0.25 + 0.5 * hash(h.x, h.y, 7 + i));
      c.fillRect(vx, vy, 0.9, 0.7);
    }
    if (hash(h.x, h.y, 9) < 0.35) {
      // a satellite dish
      c.fillStyle = '#d8d6cc';
      c.beginPath();
      c.arc(x0 + w * 0.2, y0 + d * 0.7, 0.45, 0, Math.PI * 2);
      c.fill();
    }
    return;
  }
  // a pitched roof: the ridge runs along the long side; the half facing north or west is lit, the other shaded
  const along = w >= d,
    lit = shade(h.col, 0.14),
    dark = shade(h.col, -0.22);
  c.fillStyle = lit;
  if (along) c.fillRect(x0, y0, w, d / 2);
  else c.fillRect(x0, y0, w / 2, d);
  c.fillStyle = dark;
  if (along) c.fillRect(x0, 0, w, d / 2);
  else c.fillRect(0, y0, w / 2, d);
  // tile courses parallel to the ridge
  c.strokeStyle = 'rgba(30,22,16,0.22)';
  c.lineWidth = 0.18;
  c.beginPath();
  if (along)
    for (let k = y0 + 0.55; k < y0 + d; k += 0.55) {
      c.moveTo(x0, k);
      c.lineTo(x0 + w, k);
    }
  else
    for (let k = x0 + 0.55; k < x0 + w; k += 0.55) {
      c.moveTo(k, y0);
      c.lineTo(k, y0 + d);
    }
  c.stroke();
  // the ridge, catching the light, and the eaves
  c.strokeStyle = shade(h.col, 0.4);
  c.lineWidth = 0.35;
  c.beginPath();
  if (along) {
    c.moveTo(x0 + 0.2, 0);
    c.lineTo(x0 + w - 0.2, 0);
  } else {
    c.moveTo(0, y0 + 0.2);
    c.lineTo(0, y0 + d - 0.2);
  }
  c.stroke();
  c.strokeStyle = 'rgba(20,16,12,0.75)';
  c.lineWidth = 0.3;
  c.strokeRect(x0, y0, w, d);
  // a chimney on one slope
  const cx = x0 + w * (0.2 + 0.6 * hash(h.x, h.y, 1)),
    cy = y0 + d * (0.2 + 0.6 * hash(h.x, h.y, 2));
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.fillRect(cx + 0.3, cy + 0.3, 0.9, 0.9);
  c.fillStyle = '#7a5a48';
  c.fillRect(cx, cy, 0.9, 0.9);
  c.fillStyle = '#2a2420';
  c.fillRect(cx + 0.2, cy + 0.2, 0.5, 0.5);
  if (hash(h.x, h.y, 6) < 0.12) {
    // solar panels on the south slope
    c.fillStyle = '#26324a';
    if (along) c.fillRect(x0 + w * 0.15, d * 0.12, w * 0.45, d * 0.28);
    else c.fillRect(w * 0.08, y0 + d * 0.15, w * 0.3, d * 0.45);
  }
}

/** one house in the shape picture: the two slopes of a pitched roof facing their ways, a flat roof level */
function paintHouseNormal(c: Ctx, h: House) {
  if (h.park) return;
  const w = h.w,
    d = h.h,
    x0 = -w / 2,
    y0 = -d / 2;
  if (flat(h)) {
    c.fillStyle = rgb(0, 0.85, 4);
    c.fillRect(x0, y0 + d - 0.3, w, 2.2);
    c.fillStyle = rgb(0, 0, 9);
    c.fillRect(x0, y0, w, d);
    return;
  }
  c.fillStyle = rgb(0, 0.85, 2);
  c.fillRect(x0, y0 + d - 0.3, w, 1.5);
  const s = 0.6;
  if (w >= d) {
    c.fillStyle = rgb(0, -s, 5);
    c.fillRect(x0, y0, w, d / 2);
    c.fillStyle = rgb(0, s, 5);
    c.fillRect(x0, 0, w, d / 2);
  } else {
    c.fillStyle = rgb(-s, 0, 5);
    c.fillRect(x0, y0, w / 2, d);
    c.fillStyle = rgb(s, 0, 5);
    c.fillRect(0, y0, w / 2, d);
  }
}

/**
 * painted tiles, most recently used last. A tile waits its turn within the frame's painting budget (GZ-64): the
 * nearest step already painted stands in, and with none the houses baked into the map show until it is painted
 */
const tiles = new Pictures(KEEP * 1024 * 1024);
function tile(map: WorldMap, tx: number, ty: number, scale: number, normal: boolean): HTMLCanvasElement | null {
  // most blocks have no houses: nothing to paint, keep or count against the frame's budget
  if (!gridOf.get(map)?.get(key(tx, ty))?.length) return null;
  const got = tiles.get((normal ? 'n' : 'a') + tx + ',' + ty, scale, () => paintTile(map, tx, ty, scale, normal), 'skip');
  return got ? got.cv : null;
}
function paintTile(map: WorldMap, tx: number, ty: number, scale: number, normal: boolean): HTMLCanvasElement | null {
  const list = gridOf.get(map)?.get(key(tx, ty));
  let cv: HTMLCanvasElement | null = null;
  if (list && list.length) {
    cv = document.createElement('canvas');
    cv.width = cv.height = Math.ceil(TILE * scale);
    const c = cv.getContext('2d')!;
    c.scale(scale, scale);
    c.translate(-tx * TILE, -ty * TILE);
    for (const h of list) {
      c.save();
      c.translate(h.x, h.y);
      c.rotate(h.ang);
      if (normal) paintHouseNormal(c, h);
      else paintHouse(c, h);
      c.restore();
    }
  }
  return cv;
}

/** how fine the tiles are painted at this zoom */
export function houseScale(zoom: number, dpr: number): number {
  return Math.min(MAX_SCALE, Math.max(1, Math.ceil(zoom * dpr * (GFX.high ? 1.25 : 1) * 2) / 2));
}

/**
 * draw the houses in the view [x0, y0, x1, y1] sharp, when zoomed in far enough; `normal` paints the shape picture
 * instead. Returns how many tiles were drawn.
 */
export function drawHouses(
  c: Ctx,
  map: WorldMap,
  view: [number, number, number, number],
  zoom: number,
  dpr: number,
  normal = false
): number {
  if (zoom < HOUSE_ZOOM || !gridOf.has(map)) return 0;
  const scale = normal ? 1 : houseScale(zoom, dpr);
  let n = 0;
  for (let ty = Math.floor(view[1] / TILE); ty <= Math.floor(view[3] / TILE); ty++)
    for (let tx = Math.floor(view[0] / TILE); tx <= Math.floor(view[2] / TILE); tx++) {
      const cv = tile(map, tx, ty, scale, normal);
      if (!cv) continue;
      c.drawImage(cv, tx * TILE, ty * TILE, TILE, TILE);
      n++;
    }
  return n;
}
