// The painted map (fields, forests, rivers, roads, towns, border) and the optional real map tiles under it.
// Visual only: uses its own seeded random so it never touches the simulation's RNG.
import { W, H, H_LAND, MM_W, MM_H, MAP_SCALE, px } from './map';
import { drawLowGround, drawHills } from './render/relief';
import { paintLand, paintFeatures } from './render/ground';
import type { LatLon, WorldMap } from './map';
import { getTerrain } from './terrain';
import { Rng } from './rng';
import { GFX } from './render/quality';
import { ZOOM } from './zoom';

/** a path through lat/lon points, projected onto the map */
export function poly(t: CanvasRenderingContext2D, map: WorldMap, pts: LatLon[], close: boolean) {
  t.beginPath();
  pts.forEach(([lat, lon], i) => {
    const p = map.geo(lat, lon);
    if (i) t.lineTo(p.x, p.y);
    else t.moveTo(p.x, p.y);
  });
  if (close) t.closePath();
}
export function outlinedText(
  t: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
  italic?: boolean
) {
  t.font = (italic ? 'italic ' : '') + size + 'px Barlow, sans-serif';
  t.textAlign = 'center';
  t.textBaseline = 'middle';
  t.lineWidth = 3;
  t.strokeStyle = 'rgba(20,22,16,0.85)';
  t.lineJoin = 'round';
  t.strokeText(text, x, y);
  t.fillStyle = color;
  t.fillText(text, x, y);
}
export function drawPipelines(c: CanvasRenderingContext2D, map: WorldMap) {
  for (const pl of map.pipelines) {
    poly(c, map, pl.pts, false);
    c.strokeStyle = '#2a2621';
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.stroke();
    c.strokeStyle = '#a58a5a';
    c.lineWidth = 2;
    c.setLineDash([10, 8]);
    c.stroke();
    c.setLineDash([]);
    if (pl.name) {
      const mid = pl.pts[Math.floor(pl.pts.length / 2)],
        m = map.geo(mid[0], mid[1]);
      outlinedText(c, pl.name + ' (gas pipeline)', m.x + 70, m.y, 11, '#e0c9a0', true);
    }
  }
}
const fellRng = new Rng(0xfe11);
/**
 * a patch of woods flattened by a ploughing tank heading `a`: torn earth with the two track ruts along it, crushed
 * undergrowth heaped ragged at the sides, broken branches, and now and then a snapped trunk
 */
export function fell(t: CanvasRenderingContext2D, x: number, y: number, r: number, a = 0) {
  const R = fellRng,
    ca = Math.cos(a),
    sa = Math.sin(a),
    // across the lane
    nx = -sa,
    ny = ca;
  // crushed green heaped at the sides, ragged
  for (let i = 0; i < 6; i++) {
    const side = i & 1 ? 1 : -1,
      along = (R.next() - 0.5) * r * 0.9,
      off = side * r * (0.72 + R.next() * 0.25),
      cx = x + ca * along + nx * off,
      cy = y + sa * along + ny * off;
    t.fillStyle = R.next() < 0.5 ? 'rgba(52,70,34,0.75)' : 'rgba(70,84,40,0.7)';
    t.beginPath();
    t.arc(cx, cy, r * (0.16 + R.next() * 0.14), 0, Math.PI * 2);
    t.fill();
  }
  // the torn earth
  const g = t.createRadialGradient(x, y, r * 0.15, x, y, r * 0.85);
  g.addColorStop(0, 'rgba(92,76,50,0.9)');
  g.addColorStop(0.75, 'rgba(84,74,48,0.75)');
  g.addColorStop(1, 'rgba(76,72,46,0)');
  t.fillStyle = g;
  t.beginPath();
  t.arc(x, y, r * 0.85, 0, Math.PI * 2);
  t.fill();
  // the two ruts the tracks press in, along the way it drove
  t.lineCap = 'round';
  t.strokeStyle = 'rgba(46,38,26,0.55)';
  t.lineWidth = Math.max(1.2, r * 0.16);
  for (const side of [-1, 1]) {
    const ox = nx * side * r * 0.42,
      oy = ny * side * r * 0.42,
      h = r * 0.5;
    t.beginPath();
    t.moveTo(x + ox - ca * h, y + oy - sa * h);
    t.lineTo(x + ox + ca * h, y + oy + sa * h);
    t.stroke();
  }
  // broken branches scattered over it
  t.strokeStyle = 'rgba(58,44,28,0.85)';
  t.lineWidth = 0.9;
  for (let i = 0; i < 3; i++) {
    const bx = x + (R.next() - 0.5) * r * 1.3,
      by = y + (R.next() - 0.5) * r * 1.3,
      ba = R.next() * Math.PI,
      bl = r * (0.15 + R.next() * 0.2);
    t.beginPath();
    t.moveTo(bx - Math.cos(ba) * bl, by - Math.sin(ba) * bl);
    t.lineTo(bx + Math.cos(ba) * bl, by + Math.sin(ba) * bl);
    t.stroke();
  }
  // a snapped trunk pushed aside now and then: bark, and the pale wood where it broke
  if (R.next() < 0.3) {
    const side = R.next() < 0.5 ? -1 : 1,
      ta = a + (R.next() - 0.5) * 0.9,
      L = r * (0.7 + R.next() * 0.5),
      cx = x + nx * side * r * 0.6,
      cy = y + ny * side * r * 0.6,
      ex = Math.cos(ta) * L * 0.5,
      ey = Math.sin(ta) * L * 0.5;
    t.strokeStyle = 'rgba(40,30,20,0.92)';
    t.lineWidth = 2.6;
    t.beginPath();
    t.moveTo(cx - ex, cy - ey);
    t.lineTo(cx + ex, cy + ey);
    t.stroke();
    t.fillStyle = 'rgba(200,174,124,0.9)';
    t.beginPath();
    t.arc(cx + ex, cy + ey, 1.3, 0, Math.PI * 2);
    t.fill();
  }
  t.lineCap = 'butt';
}
/** how far past its nominal radius a scorch may paint: the largest blast (1.35) and its farthest clods (1.6) */
export const SCORCH_REACH = 2.2;

/** a blast's own random source, from where it landed and how big it was: both copies of the map paint it alike */
function scorchRng(x: number, y: number, r: number): Rng {
  let h = Math.imul(Math.floor(x * 8) | 0, 0x9e3779b1) ^ Math.imul(Math.floor(y * 8) | 0, 0x85ebca77);
  h = Math.imul(h ^ Math.floor(r * 64), 0xc2b2ae3d);
  return new Rng((h ^ (h >>> 15)) >>> 0 || 1);
}

/** a blast's own size (`k` times its nominal radius), turn and squash, and the random source for the rest of it */
export function scorchShape(x: number, y: number, r: number) {
  const R = scorchRng(x, y, r);
  const k = 0.7 + R.next() * 0.65,
    rot = R.next() * Math.PI,
    str = 0.68 + R.next() * 0.32;
  return { R, k, rot, str };
}

/**
 * a closed outline round (cx, cy), `rad` out, uneven by `jag` (0 is a smooth ellipse), squashed to `str` of its
 * length across and turned by `rot`: the edge of a burn, a pit or a clod
 */
function ragged(
  t: CanvasRenderingContext2D,
  R: Rng,
  cx: number,
  cy: number,
  rad: number,
  jag: number,
  n: number,
  rot: number,
  str: number
) {
  const cr = Math.cos(rot),
    sr = Math.sin(rot),
    pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + (R.next() - 0.5) * 0.6) / n) * Math.PI * 2,
      k = rad * (1 - jag * 0.5 + jag * R.next()),
      px = Math.cos(a) * k,
      py = Math.sin(a) * k * str;
    pts.push([cx + px * cr - py * sr, cy + px * sr + py * cr]);
  }
  // a smooth curve through the midpoints, bending at each point: lumpy, never a polygon
  const mid = (i: number) => {
    const a = pts[i % n],
      b = pts[(i + 1) % n];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  };
  const s0 = mid(n - 1);
  t.beginPath();
  t.moveTo(s0[0], s0[1]);
  for (let i = 0; i < n; i++) {
    const m = mid(i);
    t.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
  }
  t.closePath();
}

/**
 * a burnt patch where something went off. No two alike: each is bigger or smaller than its blast's nominal size
 * (0.7 to 1.35 times), stretched and turned its own way, with ragged edges. A real blast (14 and up) leaves a crater:
 * an uneven pit, its far side catching the light, a lumpy rim of thrown earth, and clods and spokes of spoil round it
 */
export function scorch(t: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const { R, k, rot, str } = scorchShape(x, y, r);
  r *= k;
  // the burn: overlapping ragged blots, darkest in the middle
  for (let i = 0; i < 5; i++) {
    const a = R.next() * Math.PI * 2,
      d = i ? r * (0.2 + R.next() * 0.45) : 0,
      cx = x + Math.cos(a) * d,
      cy = y + Math.sin(a) * d * str,
      rr = r * (i ? 0.45 + R.next() * 0.4 : 0.8);
    const g = t.createRadialGradient(cx, cy, 0, cx, cy, rr);
    g.addColorStop(0, i ? 'rgba(30,26,18,0.45)' : 'rgba(22,19,14,0.8)');
    g.addColorStop(1, 'rgba(30,26,18,0)');
    t.fillStyle = g;
    ragged(t, R, cx, cy, rr, 0.45, 9, rot + R.next() * 0.8, str);
    t.fill();
  }
  if (r >= 14) {
    const pit = r * (0.27 + R.next() * 0.12),
      pstr = str * (0.8 + R.next() * 0.2),
      // the pit is rarely dead centre: the shell came in at an angle
      ox = x + (R.next() - 0.5) * r * 0.12,
      oy = y + (R.next() - 0.5) * r * 0.12;
    // smears of spoil thrown out, uneven in number, length and width
    const spokes = 3 + Math.floor(R.next() * 5);
    for (let i = 0; i < spokes; i++) {
      const a = R.next() * Math.PI * 2,
        len = r * (0.35 + R.next() * 0.5),
        d = pit * 1.2 + len * 0.5;
      t.fillStyle = 'rgba(62,50,34,' + (0.25 + R.next() * 0.2).toFixed(2) + ')';
      ragged(t, R, ox + Math.cos(a) * d, oy + Math.sin(a) * d * pstr, len * 0.5, 0.5, 7, a, 0.18 + R.next() * 0.17);
      t.fill();
    }
    // the rim: a low bank of thrown earth, then lumps on it, the north-west ones catching the light
    t.fillStyle = 'rgba(88,72,48,0.42)';
    ragged(t, R, ox, oy, pit * 1.4, 0.45, 11, rot, pstr);
    t.fill();
    const lumps = 9 + Math.floor(R.next() * 6);
    for (let i = 0; i < lumps; i++) {
      const a = ((i + R.next() * 0.8) / lumps) * Math.PI * 2,
        d = pit * (0.98 + R.next() * 0.2),
        lit = Math.cos(a - Math.PI * 1.25);
      t.fillStyle =
        lit > 0.3 ? 'rgba(122,102,72,0.42)' : lit > -0.3 ? 'rgba(98,81,56,0.42)' : 'rgba(60,48,32,0.45)';
      ragged(t, R, ox + Math.cos(a) * d, oy + Math.sin(a) * d * pstr, pit * (0.26 + R.next() * 0.18), 0.5, 6, a, 0.75);
      t.fill();
    }
    // the pit, and its shadowed bottom
    t.fillStyle = 'rgba(14,12,9,0.78)';
    ragged(t, R, ox + pit * 0.05, oy + pit * 0.05, pit, 0.38, 10, rot, pstr);
    t.fill();
    t.fillStyle = 'rgba(6,5,4,0.5)';
    ragged(t, R, ox + pit * 0.12, oy + pit * 0.12, pit * 0.55, 0.45, 8, rot, pstr);
    t.fill();
  }
  // clods thrown about: lumps of every size, not dots
  t.fillStyle = 'rgba(52,42,28,0.7)';
  for (let i = 0; i < Math.round(r / 3); i++) {
    const a = R.next() * Math.PI * 2,
      d = r * (0.7 + R.next() * 0.6),
      c = 0.6 + R.next() * Math.max(0.6, r * 0.05);
    ragged(t, R, x + Math.cos(a) * d, y + Math.sin(a) * d * str, c, 0.6, 5, R.next() * Math.PI, 0.7);
    t.fill();
  }
}

export type BasemapMode = 'drawn' | 'street' | 'satellite';
const TILE_Z = 11;
const TILE_SRC: Record<
  Exclude<BasemapMode, 'drawn'>,
  { url: (z: number, x: number, y: number) => string; attrib: string }
> = {
  street: {
    url: (z, x, y) => 'https://a.basemaps.cartocdn.com/rastertiles/voyager/' + z + '/' + x + '/' + y + '.png',
    attrib: 'Map data © OpenStreetMap contributors, tiles © CARTO',
  },
  satellite: {
    url: (z, x, y) =>
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/' + z + '/' + y + '/' + x,
    attrib: 'Imagery © Esri, Maxar, Earthstar Geographics',
  },
};
function lon2tile(lon: number, z: number) {
  return ((lon + 180) / 360) * Math.pow(2, z);
}
function lat2tile(lat: number, z: number) {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * Math.pow(2, z);
}
function tile2lon(x: number, z: number) {
  return (x / Math.pow(2, z)) * 360 - 180;
}
function tile2lat(y: number, z: number) {
  const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

export class TerrainCanvas {
  terrain: HTMLCanvasElement;
  mm: HTMLCanvasElement;
  basemapMode: BasemapMode = 'drawn';
  basemap: HTMLCanvasElement | null = null;
  basemapTiles = 0;
  basemapTotal = 0;
  basemapFailed = 0;
  private basemapGen = 0;
  onMessage: (text: string) => void = () => {};
  /** canvas pixels to a map unit: on High and Ultra the map is painted half as fine again, for the closer camera */
  readonly res: number;

  constructor(readonly map: WorldMap) {
    const T = getTerrain(map);
    const geo = (lat: number, lon: number) => map.geo(lat, lon);
    this.terrain = document.createElement('canvas');
    this.res = GFX.high ? ZOOM.base : 1;
    this.terrain.width = Math.round(W * this.res);
    this.terrain.height = Math.round(H * this.res);
    const t = this.terrain.getContext('2d')!;
    // painted in map units; the scale stays on the context, so craters and ploughed lanes land in the right place
    t.setTransform(this.res, 0, 0, this.res, 0, 0);
    const R = new Rng(20220224);
    // fields, hedgerows and woods
    paintLand(t, R, map);
    // high and low ground
    drawLowGround(t, T);
    // water, roads, railways, bridges, towns, and the grain over all of it
    paintFeatures(t, R, map, T.bridges);
    // the state border and the scorched ground along it
    poly(t, map, map.border, false);
    t.strokeStyle = '#1a1712';
    t.lineWidth = 4;
    t.stroke();
    t.strokeStyle = '#efe8d2';
    t.lineWidth = 2;
    t.setLineDash([10, 10]);
    t.stroke();
    t.setLineDash([]);
    t.strokeStyle = 'rgba(193,18,31,0.35)';
    t.lineWidth = 14;
    t.stroke();
    for (let i = 0; i < Math.round(110 * MAP_SCALE); i++) {
      const seg = map.border[Math.floor(R.next() * (map.border.length - 1))];
      const c = geo(seg[0], seg[1]);
      scorch(t, c.x + (R.next() - 0.5) * px(260), c.y + (R.next() - 0.5) * px(160), 6 + R.next() * 14);
    }
    drawPipelines(t, map);
    // labels
    for (const [name, lat, lon, size, font] of map.places) {
      const c = geo(lat, lon);
      outlinedText(t, name, c.x, c.y - px(size) - 9, font, size >= 40 ? '#fff6dc' : '#efe8d2');
    }
    for (const [name, pts, , at] of map.rivers) {
      const c = geo(pts[at][0], pts[at][1]);
      outlinedText(t, name, c.x + 26, c.y - 10, 11, '#a9d1ea', true);
    }
    for (const [name, pts] of map.reservoirs) {
      const c = geo(pts[0][0], pts[0][1]);
      outlinedText(t, name, c.x + 60, c.y + 22, 11, '#a9d1ea', true);
    }
    const bl = geo(map.border[map.borderLabelAt][0], map.border[map.borderLabelAt][1]);
    outlinedText(t, 'State border', bl.x + 150, bl.y - 14, 11, '#efe8d2', true);
    for (const [text, lat, lon] of map.labels) {
      const c = geo(lat, lon);
      outlinedText(t, text, c.x, c.y, 14, '#efe8d2', true);
    }
    this.mm = document.createElement('canvas');
    this.mm.width = MM_W;
    this.mm.height = MM_H;
    this.mm.getContext('2d')!.drawImage(this.terrain, 0, 0, MM_W, MM_H);
    // the hills are drawn live on the big map; the minimap gets them baked in
    const mmc = this.mm.getContext('2d')!;
    mmc.save();
    mmc.scale(MM_W / W, MM_H / H);
    drawHills(mmc, T, 0.2);
    mmc.restore();
  }

  scorch(x: number, y: number, r: number) {
    scorch(this.terrain.getContext('2d')!, x, y, r);
    if (this.basemap) scorch(this.basemap.getContext('2d')!, x, y, r);
  }
  /** a ploughed lane through the woods, stamped into the map like a crater */
  fell(x: number, y: number, r: number, a = 0) {
    fell(this.terrain.getContext('2d')!, x, y, r, a);
    if (this.basemap) fell(this.basemap.getContext('2d')!, x, y, r, a);
  }

  attrib(): string {
    return this.basemapMode === 'drawn' ? '' : TILE_SRC[this.basemapMode].attrib;
  }

  loadBasemap(mode: BasemapMode) {
    this.basemapMode = mode;
    if (mode === 'drawn') {
      this.basemap = null;
      return;
    }
    const { map } = this;
    this.basemap = document.createElement('canvas');
    this.basemap.width = W;
    this.basemap.height = H_LAND;
    const b = this.basemap.getContext('2d')!,
      z = TILE_Z,
      src = TILE_SRC[mode],
      gen = ++this.basemapGen;
    this.basemapTiles = 0;
    this.basemapFailed = 0;
    const x0 = Math.floor(lon2tile(map.bounds.lon0, z)),
      x1 = Math.floor(lon2tile(map.bounds.lon1, z)),
      y0 = Math.floor(lat2tile(map.bounds.lat1, z)),
      y1 = Math.floor(lat2tile(map.bounds.lat0, z));
    this.basemapTotal = (x1 - x0 + 1) * (y1 - y0 + 1);
    for (let tx = x0; tx <= x1; tx++)
      for (let ty = y0; ty <= y1; ty++) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        const p0 = map.geo(tile2lat(ty, z), tile2lon(tx, z)),
          p1 = map.geo(tile2lat(ty + 1, z), tile2lon(tx + 1, z));
        img.onload = () => {
          if (gen !== this.basemapGen) return;
          b.drawImage(img, p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
          b.fillStyle = mode === 'street' ? 'rgba(28,32,20,0.26)' : 'rgba(0,0,0,0.14)';
          b.fillRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
          this.basemapTiles++;
        };
        img.onerror = () => {
          if (gen !== this.basemapGen) return;
          this.basemapFailed++;
          if (this.basemapFailed === 3) this.onMessage('Map tiles could not be loaded');
        };
        img.src = src.url(z, tx, ty);
      }
    this.onMessage('Loading ' + this.basemapTotal + ' map tiles');
  }
}
