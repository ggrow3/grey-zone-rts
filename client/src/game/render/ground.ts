// The painted ground, baked once per map into the terrain canvas: textured fields at small angles with hedgerows,
// layered woods lit from the north-west, rivers with banks, roads with edges, railways with sleepers, and towns as
// blocks of buildings. Visual only: it uses its own seeded random source, never the simulation's.
import { W, H, MAP_SCALE, px } from '../map';
import type { LatLon, WorldMap } from '../map';
import { Rng } from '../rng';
import { recordHouses } from './houses';
import type { House } from './houses';

type Ctx = CanvasRenderingContext2D;

// ---------------------------------------------------------------- noise
/** a tiling square of smooth value noise, grey in the colour channels, `size` pixels a side */
export function noiseCanvas(size: number, cells: number, seed: number, alpha = 255): HTMLCanvasElement {
  const R = new Rng(seed);
  const grid: number[] = [];
  for (let i = 0; i < cells * cells; i++) grid.push(R.next());
  const at = (x: number, y: number) => grid[((y + cells) % cells) * cells + ((x + cells) % cells)];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const c = cv.getContext('2d')!;
  const img = c.createImageData(size, size);
  const fine = new Rng(seed ^ 0x9e3779b9);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells,
        fy = (y / size) * cells,
        x0 = Math.floor(fx),
        y0 = Math.floor(fy),
        tx = smooth(fx - x0),
        ty = smooth(fy - y0);
      const v =
        (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) +
        (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
      // a little speckle on top of the smooth noise
      const g = Math.max(0, Math.min(255, Math.round((v * 0.8 + fine.next() * 0.2) * 255)));
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = g;
      img.data[i + 3] = alpha;
    }
  c.putImageData(img, 0, 0);
  return cv;
}

/** a tiling noise whose alpha is the noise: soft blots of one colour, for fog banks and cloud shadows */
export function noiseBlots(
  size: number,
  cells: number,
  seed: number,
  rgb: [number, number, number],
  cut = 0.45
): HTMLCanvasElement {
  const src = noiseCanvas(size, cells, seed);
  const sc = src.getContext('2d')!.getImageData(0, 0, size, size).data;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const c = cv.getContext('2d')!;
  const img = c.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, sc[i * 4] / 255 - cut) / (1 - cut);
    img.data[i * 4] = rgb[0];
    img.data[i * 4 + 1] = rgb[1];
    img.data[i * 4 + 2] = rgb[2];
    img.data[i * 4 + 3] = Math.round(Math.min(1, v * 1.6) * 255);
  }
  c.putImageData(img, 0, 0);
  return cv;
}

/** lay grain and broad patches of colour over everything painted so far */
function paintGrain(t: Ctx) {
  t.save();
  // broad patches: damp and dry ground
  const broad = t.createPattern(noiseCanvas(128, 4, 11), 'repeat')!;
  broad.setTransform(new DOMMatrix().scale(14));
  t.globalCompositeOperation = 'soft-light';
  t.globalAlpha = 0.55;
  t.fillStyle = broad;
  t.fillRect(0, 0, W, H);
  // fine grain
  const grain = t.createPattern(noiseCanvas(256, 32, 23), 'repeat')!;
  t.globalAlpha = 0.32;
  t.fillStyle = grain;
  t.fillRect(0, 0, W, H);
  t.restore();
}

let fineTile: HTMLCanvasElement | null = null;
/** a small tile of grain for close-up views, drawn in screen space so it stays sharp at any zoom */
export function fineGrain(): HTMLCanvasElement {
  return (fineTile ||= noiseCanvas(96, 24, 37));
}

// ---------------------------------------------------------------- fields and hedgerows
const FIELD_COLOURS = [
  '#56643f',
  '#5f6a41',
  '#6b6242',
  '#495837',
  '#7a7048',
  '#5a5f3a',
  '#66603d',
  '#707a45',
  '#5b5236',
];

function quadPath(t: Ctx, pts: { x: number; y: number }[]) {
  t.beginPath();
  pts.forEach((p, i) => (i ? t.lineTo(p.x, p.y) : t.moveTo(p.x, p.y)));
  t.closePath();
}

function paintFields(t: Ctx, R: Rng) {
  t.fillStyle = '#4e5b3c';
  t.fillRect(0, 0, W, H);
  const n = Math.round(230 * MAP_SCALE * MAP_SCALE);
  for (let i = 0; i < n; i++) {
    const w = px(120 + R.next() * 320),
      h = px(90 + R.next() * 260),
      cx = R.next() * W,
      cy = R.next() * H,
      a = (R.next() - 0.5) * 0.7,
      ca = Math.cos(a),
      sa = Math.sin(a);
    // a field: a turned quadrilateral with uneven corners
    const corner = (u: number, v: number) => {
      const jx = u + (R.next() - 0.5) * w * 0.12,
        jy = v + (R.next() - 0.5) * h * 0.12;
      return { x: cx + jx * ca - jy * sa, y: cy + jx * sa + jy * ca };
    };
    const pts = [corner(-w / 2, -h / 2), corner(w / 2, -h / 2), corner(w / 2, h / 2), corner(-w / 2, h / 2)];
    quadPath(t, pts);
    t.globalAlpha = 0.88;
    t.fillStyle = FIELD_COLOURS[Math.floor(R.next() * FIELD_COLOURS.length)];
    t.fill();
    // furrows along the field's own direction
    t.save();
    t.clip();
    t.globalAlpha = 0.13 + R.next() * 0.08;
    t.strokeStyle = R.next() < 0.5 ? '#2f3524' : '#3b3a26';
    t.lineWidth = 1;
    const along = R.next() < 0.5,
      span = Math.max(w, h) * 0.75,
      gap = 6 + R.next() * 4;
    t.beginPath();
    for (let k = -span; k < span; k += gap) {
      const ox = along ? -sa * k : ca * k,
        oy = along ? ca * k : sa * k,
        dx = along ? ca * span : -sa * span,
        dy = along ? sa * span : ca * span;
      t.moveTo(cx + ox - dx, cy + oy - dy);
      t.lineTo(cx + ox + dx, cy + oy + dy);
    }
    t.stroke();
    t.restore();
    t.globalAlpha = 1;
    // a hedgerow along one or two edges
    if (R.next() < 0.3) {
      const sides = R.next() < 0.4 ? 2 : 1,
        s0 = Math.floor(R.next() * 4);
      for (let k = 0; k < sides; k++) hedge(t, R, pts[(s0 + k) % 4], pts[(s0 + k + 1) % 4]);
    }
  }
}

/** a line of small trees, with their shadows to the south-east */
function hedge(t: Ctx, R: Rng, a: { x: number; y: number }, b: { x: number; y: number }) {
  const L = Math.hypot(b.x - a.x, b.y - a.y),
    n = Math.floor(L / 7);
  for (const pass of [0, 1, 2])
    for (let i = 0; i <= n; i++) {
      if (pass === 0 && R.next() < 0.05) continue;
      const f = i / Math.max(1, n),
        x = a.x + (b.x - a.x) * f,
        y = a.y + (b.y - a.y) * f,
        r = 2.6 + ((i * 7919) % 5) * 0.4;
      t.beginPath();
      if (pass === 0) {
        t.fillStyle = 'rgba(14,22,10,0.35)';
        t.arc(x + 2.5, y + 3, r, 0, Math.PI * 2);
      } else if (pass === 1) {
        t.fillStyle = '#2f4a2a';
        t.arc(x, y, r, 0, Math.PI * 2);
      } else {
        t.fillStyle = 'rgba(96,130,72,0.55)';
        t.arc(x - r * 0.35, y - r * 0.35, r * 0.45, 0, Math.PI * 2);
      }
      t.fill();
    }
}

// ---------------------------------------------------------------- woods
function paintWoods(t: Ctx, R: Rng, map: WorldMap) {
  for (const [lat, lon, rad0] of map.forests) {
    const c = map.geo(lat, lon),
      rad = px(rad0);
    const trees: { x: number; y: number; r: number }[] = [];
    for (let k = 0; k < rad * 1.9 * MAP_SCALE; k++) {
      const a = R.next() * Math.PI * 2,
        d = Math.sqrt(R.next()) * rad;
      trees.push({ x: c.x + Math.cos(a) * d * 1.3, y: c.y + Math.sin(a) * d, r: 6 + R.next() * 6 });
    }
    // a few lone trees just outside the edge
    for (let k = 0; k < rad * 0.25; k++) {
      const a = R.next() * Math.PI * 2,
        d = rad * (1 + R.next() * 0.35);
      trees.push({ x: c.x + Math.cos(a) * d * 1.3, y: c.y + Math.sin(a) * d, r: 4 + R.next() * 4 });
    }
    // the shade the wood throws, then dark crowns, lit crowns, and the tops catching the light from the north-west
    t.fillStyle = 'rgba(12,20,8,0.42)';
    for (const tr of trees) {
      t.beginPath();
      t.arc(tr.x + tr.r * 0.55, tr.y + tr.r * 0.7, tr.r, 0, Math.PI * 2);
      t.fill();
    }
    // the trunk side of each crown, a darker skirt below it, so the crowns stand up off the ground
    t.fillStyle = 'rgba(18,30,14,0.55)';
    for (const tr of trees) {
      t.beginPath();
      t.arc(tr.x + tr.r * 0.08, tr.y + tr.r * 0.22, tr.r * 0.95, 0, Math.PI * 2);
      t.fill();
    }
    for (const tr of trees) {
      t.beginPath();
      t.arc(tr.x, tr.y - tr.r * 0.08, tr.r, 0, Math.PI * 2);
      t.fillStyle = R.next() < 0.5 ? '#2a4325' : '#2f4a29';
      t.fill();
    }
    for (const tr of trees) {
      t.beginPath();
      t.arc(tr.x - tr.r * 0.18, tr.y - tr.r * 0.18, tr.r * 0.72, 0, Math.PI * 2);
      t.fillStyle = R.next() < 0.5 ? '#385a30' : '#3e6234';
      t.fill();
    }
    t.fillStyle = 'rgba(120,158,86,0.5)';
    for (const tr of trees) {
      t.beginPath();
      t.arc(tr.x - tr.r * 0.38, tr.y - tr.r * 0.4, tr.r * 0.32, 0, Math.PI * 2);
      t.fill();
    }
  }
}

// ---------------------------------------------------------------- water
export function polyPath(t: Ctx, map: WorldMap, pts: LatLon[], close: boolean) {
  t.beginPath();
  pts.forEach(([lat, lon], i) => {
    const p = map.geo(lat, lon);
    if (i) t.lineTo(p.x, p.y);
    else t.moveTo(p.x, p.y);
  });
  if (close) t.closePath();
}

function paintWater(t: Ctx, map: WorldMap) {
  t.lineCap = 'round';
  t.lineJoin = 'round';
  // banks first, so the water sits in them
  for (const [, pts] of map.reservoirs) {
    polyPath(t, map, pts, true);
    t.strokeStyle = 'rgba(66,64,40,0.55)';
    t.lineWidth = 12;
    t.stroke();
  }
  for (const [, pts, w0] of map.rivers) {
    polyPath(t, map, pts, false);
    t.strokeStyle = 'rgba(66,64,40,0.5)';
    t.lineWidth = px(w0) + 12;
    t.stroke();
    t.strokeStyle = 'rgba(86,96,58,0.5)';
    t.lineWidth = px(w0) + 6;
    t.stroke();
  }
  for (const [, pts] of map.reservoirs) {
    polyPath(t, map, pts, true);
    t.fillStyle = '#2f5f7d';
    t.fill();
    t.strokeStyle = '#3d7395';
    t.lineWidth = 6;
    t.stroke();
    t.strokeStyle = 'rgba(160,204,226,0.75)';
    t.lineWidth = 1.5;
    t.stroke();
  }
  for (const [, pts, w0] of map.rivers) {
    const w = px(w0);
    polyPath(t, map, pts, false);
    t.strokeStyle = '#2a536d';
    t.lineWidth = w + 2.5;
    t.stroke();
    t.strokeStyle = '#3d6f8f';
    t.lineWidth = w;
    t.stroke();
    // the deep channel and the light on the water
    t.strokeStyle = '#31617f';
    t.lineWidth = w * 0.45;
    t.stroke();
    t.strokeStyle = 'rgba(176,214,234,0.35)';
    t.lineWidth = Math.max(1, w * 0.18);
    t.stroke();
  }
}

// ---------------------------------------------------------------- roads, railways, bridges
function paintRoads(t: Ctx, map: WorldMap) {
  t.lineCap = 'round';
  t.lineJoin = 'round';
  // casings under everything, then the surfaces, so junctions join cleanly
  for (const r of map.roads) {
    polyPath(t, map, r.pts, false);
    t.strokeStyle = r.w >= 7 ? 'rgba(34,32,26,0.85)' : 'rgba(52,44,30,0.6)';
    t.lineWidth = px(r.w) + (r.w >= 7 ? 3 : 2);
    t.stroke();
  }
  for (const r of map.roads) {
    polyPath(t, map, r.pts, false);
    t.strokeStyle = r.w >= 7 ? '#6d6858' : '#8a7956';
    t.lineWidth = px(r.w) * (r.w >= 7 ? 1 : 0.85);
    t.stroke();
    // worn wheel tracks on the dirt roads, a lighter crown on the paved ones
    t.strokeStyle = r.w >= 7 ? 'rgba(150,144,124,0.35)' : 'rgba(70,58,38,0.35)';
    t.lineWidth = Math.max(1, px(r.w) * 0.3);
    t.stroke();
    if (r.w >= 8) {
      t.strokeStyle = 'rgba(214,204,170,0.7)';
      t.lineWidth = 1;
      t.setLineDash([12, 12]);
      t.stroke();
      t.setLineDash([]);
    }
  }
}

function paintRailways(t: Ctx, map: WorldMap) {
  for (const pts of map.railways) {
    polyPath(t, map, pts, false);
    t.strokeStyle = 'rgba(60,56,46,0.9)';
    t.lineWidth = 6;
    t.stroke();
    t.strokeStyle = '#2b2620';
    t.lineWidth = 7;
    t.setLineDash([1.5, 3.5]);
    t.stroke();
    t.setLineDash([]);
    t.strokeStyle = '#b9b29c';
    t.lineWidth = 1.2;
    t.stroke();
  }
}

export function paintBridges(t: Ctx, bridges: { x: number; y: number }[]) {
  for (const b of bridges) {
    t.fillStyle = 'rgba(0,0,0,0.35)';
    t.fillRect(b.x - 9, b.y - 3, 20, 10);
    t.fillStyle = '#8a7a5a';
    t.fillRect(b.x - 10, b.y - 5, 20, 10);
    t.strokeStyle = '#2a2621';
    t.lineWidth = 1.5;
    t.strokeRect(b.x - 10, b.y - 5, 20, 10);
    t.strokeStyle = 'rgba(230,220,190,0.6)';
    t.lineWidth = 1;
    t.beginPath();
    t.moveTo(b.x - 9, b.y - 3.5);
    t.lineTo(b.x + 9, b.y - 3.5);
    t.moveTo(b.x - 9, b.y + 3.5);
    t.lineTo(b.x + 9, b.y + 3.5);
    t.stroke();
  }
}

// ---------------------------------------------------------------- towns
const ROOFS = ['#9b8f7c', '#a7765f', '#7f8584', '#b3a58a', '#8e6b55', '#a39a86', '#6f7472'];

function paintTowns(t: Ctx, R: Rng, map: WorldMap) {
  // every block baked here is recorded, so it can be drawn again sharp when the camera is close (render/houses.ts)
  const all: House[] = [];
  for (const [, lat, lon, size0] of map.places) {
    const c = map.geo(lat, lon),
      size = px(size0);
    // the built-up ground
    const rad: number[] = [];
    for (let i = 0; i < 14; i++) rad.push(size * (0.7 + R.next() * 0.5));
    const edge = (a: number) => {
      const f = ((a / (Math.PI * 2)) * 14 + 14) % 14,
        i0 = Math.floor(f),
        k = f - i0;
      return rad[i0] * (1 - k) + rad[(i0 + 1) % 14] * k;
    };
    t.beginPath();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const x = c.x + Math.cos(a) * rad[i] * 1.15,
        y = c.y + Math.sin(a) * rad[i];
      if (i) t.lineTo(x, y);
      else t.moveTo(x, y);
    }
    t.closePath();
    t.fillStyle = 'rgba(118,114,98,0.75)';
    t.fill();
    t.strokeStyle = 'rgba(60,58,48,0.6)';
    t.lineWidth = 1;
    t.stroke();
    // blocks of buildings on a grid turned a little, with streets between every few rows
    const ang = (R.next() - 0.5) * 0.6,
      ca = Math.cos(ang),
      sa = Math.sin(ang),
      step = size0 >= 14 ? 9 : 8,
      reach = size * 1.3;
    const blocks: { x: number; y: number; w: number; h: number; col: string; park: boolean }[] = [];
    for (let v = -reach; v <= reach; v += step)
      for (let u = -reach; u <= reach; u += step) {
        const gi = Math.round(u / step),
          gj = Math.round(v / step);
        if (gi % 4 === 0 || gj % 3 === 0) continue;
        const x = c.x + u * ca - v * sa,
          y = c.y + u * sa + v * ca,
          a = Math.atan2((y - c.y) * 1.15, x - c.x),
          d = Math.hypot((x - c.x) / 1.15, y - c.y);
        if (d > edge(a) * 0.95 || R.next() < 0.12) continue;
        blocks.push({
          x,
          y,
          w: step * (0.55 + R.next() * 0.3),
          h: step * (0.5 + R.next() * 0.35),
          col: ROOFS[Math.floor(R.next() * ROOFS.length)],
          park: R.next() < 0.05,
        });
      }
    for (const b of blocks) {
      all.push({ x: b.x, y: b.y, w: b.w, h: b.h, ang, col: b.col, park: b.park, big: size0 >= 14 });
      t.save();
      t.translate(b.x, b.y);
      t.rotate(ang);
      if (b.park) {
        t.fillStyle = '#4f6a3a';
        t.fillRect(-step / 2, -step / 2, step, step);
        t.fillStyle = '#365a2e';
        t.beginPath();
        t.arc(0, 0, step * 0.28, 0, Math.PI * 2);
        t.fill();
      } else {
        t.fillStyle = 'rgba(0,0,0,0.38)';
        t.fillRect(-b.w / 2 + 1.6, -b.h / 2 + 2, b.w, b.h);
        // the south wall under the roof's edge: a little height
        t.fillStyle = '#3a3730';
        t.fillRect(-b.w / 2, b.h / 2 - 0.5, b.w, 1.8);
        t.fillStyle = b.col;
        t.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        // the roof's lit and shaded halves
        t.fillStyle = 'rgba(255,248,226,0.18)';
        t.fillRect(-b.w / 2, -b.h / 2, b.w, b.h / 2);
        t.fillStyle = 'rgba(0,0,0,0.12)';
        t.fillRect(-b.w / 2, 0, b.w, b.h / 2);
      }
      t.restore();
    }
  }
  recordHouses(map, all);
}

/** everything below the hills, water and the rest: the fields and the woods */
export function paintLand(t: Ctx, R: Rng, map: WorldMap) {
  paintFields(t, R);
  paintWoods(t, R, map);
}
/** water, roads, railways and towns, then the grain over the whole of it */
export function paintFeatures(t: Ctx, R: Rng, map: WorldMap, bridges: { x: number; y: number }[]) {
  paintWater(t, map);
  paintRoads(t, map);
  paintRailways(t, map);
  paintBridges(t, bridges);
  paintTowns(t, R, map);
  paintGrain(t);
}
