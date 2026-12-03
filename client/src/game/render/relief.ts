// High and low ground on the map: hills drawn lighter with a contour at their edge, the ground by the water darker.
// And the shadows hills cast in the fog: ground inside a sight circle that a hill hides from every eye of the side.
import { W, H } from '../map';
import type { Pt } from '../map';
import type { Terrain } from '../terrain';
import type { Game } from '../sim/game';
import { HEIGHT } from '../data';

type Ctx = CanvasRenderingContext2D;

/** a hill (a = b) or a ridge (a to b), `r` wide on every side */
function capsule(ctx: Ctx, a: Pt, b: Pt, r: number) {
  ctx.beginPath();
  if (a.x === b.x && a.y === b.y) {
    ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
    return;
  }
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  ctx.arc(a.x, a.y, r, ang + Math.PI / 2, ang + (Math.PI * 3) / 2);
  ctx.arc(b.x, b.y, r, ang - Math.PI / 2, ang + Math.PI / 2);
  ctx.closePath();
}

let lowCache: { t: Terrain; cv: HTMLCanvasElement } | null = null;
/** the low ground as a small image, one pixel a square, drawn scaled up and smoothed */
function lowImage(T: Terrain): HTMLCanvasElement {
  if (lowCache && lowCache.t === T) return lowCache.cv;
  const cv = document.createElement('canvas');
  cv.width = T.cols;
  cv.height = T.rows;
  const c = cv.getContext('2d')!;
  const img = c.createImageData(T.cols, T.rows);
  for (let i = 0; i < T.levels.length; i++)
    if (T.levels[i] === 0) {
      img.data[i * 4] = 18;
      img.data[i * 4 + 1] = 32;
      img.data[i * 4 + 2] = 40;
      img.data[i * 4 + 3] = 46;
    }
  c.putImageData(img, 0, 0);
  lowCache = { t: T, cv };
  return cv;
}

/** points round a hill's or ridge's edge at radius `rr`, about `gap` apart, with the outward direction at each */
function edgePoints(a: Pt, b: Pt, rr: number, gap: number): { x: number; y: number; nx: number; ny: number }[] {
  const out: { x: number; y: number; nx: number; ny: number }[] = [];
  const L = Math.hypot(b.x - a.x, b.y - a.y),
    ux = L ? (b.x - a.x) / L : 1,
    uy = L ? (b.y - a.y) / L : 0;
  // the two straight sides of a ridge
  for (const side of [1, -1])
    for (let t = 0; t < L; t += gap)
      out.push({ x: a.x + ux * t - uy * rr * side, y: a.y + uy * t + ux * rr * side, nx: -uy * side, ny: ux * side });
  // the round ends (the whole circle for a hill)
  const ends: [Pt, number][] = L
    ? [
        [a, -1],
        [b, 1],
      ]
    : [[a, 0]];
  for (const [p, dir] of ends) {
    const n = Math.max(8, Math.round((Math.PI * rr * (L ? 1 : 2)) / gap));
    for (let i = 0; i < n; i++) {
      const base = Math.atan2(uy, ux),
        ang = L ? base + (dir < 0 ? Math.PI / 2 : -Math.PI / 2) + (i / n) * Math.PI : (i / n) * Math.PI * 2;
      const nx = Math.cos(ang),
        ny = Math.sin(ang);
      out.push({ x: p.x + nx * rr, y: p.y + ny * rr, nx, ny });
    }
  }
  return out;
}

/** the ground by the water, darker: baked once with the map */
export function drawLowGround(ctx: Ctx, T: Terrain) {
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(lowImage(T), 0, 0, T.cols * HEIGHT.cell, T.rows * HEIGHT.cell);
  ctx.restore();
}

/**
 * the hills, in world coordinates, drawn every frame so they stay sharp at any zoom: a deep shadow to the south-east,
 * a warm fill lit from the north-west, hachures down the slope, and three contours to a pale crest
 */
export function drawHills(ctx: Ctx, T: Terrain, zoom = 1, view?: [number, number, number, number]) {
  ctx.save();
  for (const h of T.hillPx) {
    const cx = (h.a.x + h.b.x) / 2,
      cy = (h.a.y + h.b.y) / 2,
      ext = h.r + Math.hypot(h.b.x - h.a.x, h.b.y - h.a.y) / 2;
    // out of view (with room for its shadow): skip it
    if (view && (cx + ext + 30 < view[0] || cx - ext > view[2] || cy + ext + 30 < view[1] || cy - ext > view[3])) continue;
    // the slope away from the light throws a shadow to the south-east
    for (const [k, al] of [
      [1.0, 0.16],
      [0.6, 0.14],
    ] as [number, number][]) {
      ctx.save();
      ctx.translate(14 * k, 18 * k);
      capsule(ctx, h.a, h.b, h.r);
      ctx.fillStyle = 'rgba(16,12,6,' + al + ')';
      ctx.fill();
      ctx.restore();
    }
    // the hill: a warm tint, lit from the north-west and shaded on the far side
    capsule(ctx, h.a, h.b, h.r);
    ctx.fillStyle = 'rgba(206,182,124,0.3)';
    ctx.fill();
    const lit = ctx.createLinearGradient(cx - ext, cy - ext, cx + ext, cy + ext);
    lit.addColorStop(0, 'rgba(255,244,205,0.45)');
    lit.addColorStop(0.45, 'rgba(240,220,170,0.08)');
    lit.addColorStop(1, 'rgba(36,26,12,0.42)');
    ctx.fillStyle = lit;
    ctx.fill();
    // hachures: short strokes down the slope, between the foot and the first contour
    if (zoom > 0.45) {
      ctx.strokeStyle = 'rgba(110,80,40,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const p of edgePoints(h.a, h.b, h.r * 0.98, 9)) {
        // longer on the shaded side
        const shade = (p.nx + p.ny) * 0.7071,
          len = h.r * (0.12 + 0.1 * Math.max(0, shade));
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.nx * len, p.y - p.ny * len);
      }
      ctx.stroke();
    }
    // the contours: a heavy foot, a middle line, a dashed upper line, and the crest
    capsule(ctx, h.a, h.b, h.r);
    ctx.strokeStyle = 'rgba(122,88,44,0.95)';
    ctx.lineWidth = 3;
    ctx.stroke();
    capsule(ctx, h.a, h.b, h.r * 0.72);
    ctx.strokeStyle = 'rgba(122,88,44,0.7)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    capsule(ctx, h.a, h.b, h.r * 0.46);
    ctx.fillStyle = 'rgba(244,228,180,0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(122,88,44,0.6)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    capsule(ctx, h.a, h.b, h.r * 0.22);
    ctx.fillStyle = 'rgba(255,244,210,0.24)';
    ctx.fill();
  }
  ctx.restore();
}

/** shade the low ground and draw the hills, in world coordinates */
export function drawRelief(ctx: Ctx, T: Terrain, zoom = 1) {
  drawLowGround(ctx, T);
  drawHills(ctx, T, zoom);
}

/** the shadow squares of the fog, twice as fine as the level grid */
const SHADOW_CELL = HEIGHT.cell / 2;

/** ground a hill hides from all of one side's eyes, though inside one of its sight circles; recomputed a few times a second */
export class HillShadows {
  readonly cv: HTMLCanvasElement;
  private readonly c: Ctx;
  private readonly img: ImageData;
  private readonly cols = Math.ceil(W / SHADOW_CELL);
  private readonly rows = Math.ceil(H / SHADOW_CELL);
  private at = -1;
  /** some ground is in shadow */
  any = false;
  /** counts the updates, so the graphics card knows when to take a fresh copy */
  version = 0;
  /** the grid's extent in world units */
  get size(): [number, number] {
    return [this.cols * SHADOW_CELL, this.rows * SHADOW_CELL];
  }

  constructor() {
    this.cv = document.createElement('canvas');
    this.cv.width = this.cols;
    this.cv.height = this.rows;
    this.c = this.cv.getContext('2d')!;
    this.img = this.c.createImageData(this.cols, this.rows);
  }

  /** work out the shadows for `team` if a quarter of a second has passed */
  update(g: Game, team: number, now: number) {
    if (now - this.at < 250) return;
    this.at = now;
    this.version++;
    const T = g.terrain,
      d = this.img.data;
    d.fill(0);
    this.any = false;
    if (!T.hasHills || team < 0) {
      this.c.putImageData(this.img, 0, 0);
      return;
    }
    const L = HEIGHT.cell,
      S = SHADOW_CELL;
    for (const c of g.vision[team]) {
      if (c.lvl >= 2) continue;
      // only circles with a hill inside them cast shadows
      let hill = false;
      for (let y = Math.floor((c.y - c.r) / L); y <= Math.floor((c.y + c.r) / L) && !hill; y++)
        for (let x = Math.floor((c.x - c.r) / L); x <= Math.floor((c.x + c.r) / L) && !hill; x++)
          if (x >= 0 && y >= 0 && x < T.cols && y < T.rows && T.levels[y * T.cols + x] === 2) hill = true;
      if (!hill) continue;
      const x0 = Math.max(0, Math.floor((c.x - c.r) / S)),
        x1 = Math.min(this.cols - 1, Math.floor((c.x + c.r) / S)),
        y0 = Math.max(0, Math.floor((c.y - c.r) / S)),
        y1 = Math.min(this.rows - 1, Math.floor((c.y + c.r) / S));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const i = (y * this.cols + x) * 4;
          if (d[i + 3]) continue;
          const px = x * S + S / 2,
            py = y * S + S / 2;
          const dx = px - c.x,
            dy = py - c.y;
          if (dx * dx + dy * dy > c.r * c.r) continue;
          const lv = T.levelAt(px, py);
          if (T.lineClear(c.x, c.y, c.lvl, px, py, lv) || g.inVision(team, px, py, lv)) continue;
          d[i] = 16;
          d[i + 1] = 22;
          d[i + 2] = 30;
          d[i + 3] = 153;
          this.any = true;
        }
    }
    this.c.putImageData(this.img, 0, 0);
  }

  /** lay the shadows over a fog layer: the world's corner at (ox, oy), `sx` and `sy` screen pixels per world unit */
  draw(ctx: Ctx, ox: number, oy: number, sx: number, sy: number) {
    if (!this.any) return;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.cv, ox, oy, this.cols * SHADOW_CELL * sx, this.rows * SHADOW_CELL * sy);
    ctx.restore();
  }
}
