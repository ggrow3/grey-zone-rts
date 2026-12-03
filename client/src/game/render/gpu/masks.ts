// The ground's masks for the graphics card, painted once per map at a quarter of the map's size: how high the hills
// stand (red), where the woods are (green), the water (blue) and the roads (alpha); and a coarser one of the fields
// (wheat red, open grass green) for the wind. The ground shader lights slopes,
// throws shadows, lays snow and puddles, and makes water glint from them.
import { W, H } from '../../map';
import type { Terrain } from '../../terrain';
import type { WorldMap } from '../../map';
import { SITE_R } from '../../sim/setup';

export const MASK_SCALE = 4;

function layer(w: number, h: number): CanvasRenderingContext2D {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  c.scale(1 / MASK_SCALE, 1 / MASK_SCALE);
  c.fillStyle = '#fff';
  c.strokeStyle = '#fff';
  return c;
}

/** a capsule: the hill's shape in relief.ts */
function capsule(c: CanvasRenderingContext2D, a: { x: number; y: number }, b: { x: number; y: number }, r: number) {
  c.lineCap = 'round';
  c.lineWidth = r * 2;
  c.beginPath();
  c.moveTo(a.x, a.y);
  c.lineTo(b.x + 0.01, b.y);
  c.stroke();
}

export interface Masks {
  w: number;
  h: number;
  data: Uint8Array;
}

export function bakeMasks(T: Terrain): Masks {
  const w = Math.ceil(W / MASK_SCALE),
    h = Math.ceil(H / MASK_SCALE);
  // hills: stacked rings make a rounded crown; a blur smooths the steps into slopes
  const hx = layer(w, h);
  hx.filter = 'blur(3px)';
  hx.globalAlpha = 0.25;
  for (const hl of T.hillPx) for (const k of [1, 0.78, 0.56, 0.34]) capsule(hx, hl.a, hl.b, hl.r * k);
  // woods: the forest ellipses of terrain.coverOf, softened at the edge
  const fx = layer(w, h);
  fx.filter = 'blur(1.5px)';
  for (const f of T.forestPx) {
    fx.beginPath();
    fx.ellipse(f.x, f.y, f.r * 1.3, f.r, 0, 0, Math.PI * 2);
    fx.fill();
  }
  // water: the reservoirs and the rivers
  const wx = layer(w, h);
  for (const poly of T.waterPolys) {
    wx.beginPath();
    poly.forEach((p, i) => (i ? wx.lineTo(p.x, p.y) : wx.moveTo(p.x, p.y)));
    wx.closePath();
    wx.fill();
  }
  wx.lineWidth = 12;
  wx.lineCap = 'round';
  wx.beginPath();
  for (const [a, b] of T.waterSegs) {
    wx.moveTo(a.x, a.y);
    wx.lineTo(b.x, b.y);
  }
  wx.stroke();
  // roads
  const rx = layer(w, h);
  rx.lineWidth = 7;
  rx.lineCap = 'round';
  rx.beginPath();
  for (const e of T.roadEdges) {
    const a = T.roadNodes[e.a],
      b = T.roadNodes[e.b];
    if (!a || !b) continue;
    rx.moveTo(a.x, a.y);
    rx.lineTo(b.x, b.y);
  }
  rx.stroke();
  // pack the four into one picture, as raw bytes: a canvas would throw away the colour wherever the alpha is 0
  const data = new Uint8Array(w * h * 4);
  const hd = hx.getImageData(0, 0, w, h).data,
    fd = fx.getImageData(0, 0, w, h).data,
    wd = wx.getImageData(0, 0, w, h).data,
    rd = rx.getImageData(0, 0, w, h).data;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = hd[i + 3];
    data[i + 1] = fd[i + 3];
    data[i + 2] = wd[i + 3];
    data[i + 3] = rd[i + 3];
  }
  return { w, h, data };
}

/** the fields' mask is coarse: the wind's gusts are wide, and the grass test runs once a cell */
export const FIELD_SCALE = 16;

/**
 * the fields, as raw bytes w x h (one cell is FIELD_SCALE world units): red where wheat grows, softening to the edge
 * of each field; green over open grassland (not woods, towns or water). Pure: the checks run it without a page.
 */
export function fieldMask(
  w: number,
  h: number,
  wheat: { x: number; y: number; r: number }[],
  open: (x: number, y: number) => boolean
): Uint8Array {
  const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = (i + 0.5) * FIELD_SCALE,
        y = (j + 0.5) * FIELD_SCALE,
        o = (j * w + i) * 4;
      let wh = 0;
      for (const f of wheat) {
        const d = Math.hypot(x - f.x, y - f.y) / f.r;
        if (d < 1) wh = Math.max(wh, Math.min(1, (1 - d) * 4));
      }
      data[o] = Math.round(wh * 255);
      data[o + 1] = !wh && open(x, y) ? 200 : 0;
      data[o + 3] = 255;
    }
  return data;
}

/** the fields of a map, for the graphics card's wind */
export function bakeFields(T: Terrain, map: WorldMap): Masks {
  const w = Math.ceil(W / FIELD_SCALE),
    h = Math.ceil(H / FIELD_SCALE);
  const wheat = map.resources
    .filter(r => r[0] === 'wheat')
    .map(r => ({ ...map.geo(r[2], r[3]), r: SITE_R.wheat }));
  const data = fieldMask(w, h, wheat, (x, y) => T.coverOf(x, y) === 'open' && !T.inWater(x, y));
  return { w, h, data };
}
