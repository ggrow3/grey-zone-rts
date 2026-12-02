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

/** shade the low ground and draw the hills, in world coordinates */
export function drawRelief(ctx: Ctx, T: Terrain) {
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(lowImage(T), 0, 0, T.cols * HEIGHT.cell, T.rows * HEIGHT.cell);
  for (const h of T.hillPx) {
    const cx = (h.a.x + h.b.x) / 2,
      cy = (h.a.y + h.b.y) / 2,
      ext = h.r + Math.hypot(h.b.x - h.a.x, h.b.y - h.a.y) / 2;
    // the slope away from the light, to the south-east
    ctx.save();
    ctx.translate(7, 9);
    capsule(ctx, h.a, h.b, h.r * 1.02);
    ctx.fillStyle = 'rgba(22,18,10,0.16)';
    ctx.fill();
    ctx.restore();
    // the hill lit from the north-west
    const lit = ctx.createLinearGradient(cx - ext, cy - ext, cx + ext, cy + ext);
    lit.addColorStop(0, 'rgba(248,234,190,0.32)');
    lit.addColorStop(0.5, 'rgba(226,206,150,0.1)');
    lit.addColorStop(1, 'rgba(40,32,18,0.24)');
    capsule(ctx, h.a, h.b, h.r);
    ctx.fillStyle = lit;
    ctx.fill();
    ctx.strokeStyle = 'rgba(139,107,62,0.85)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // contours climbing to the crest
    capsule(ctx, h.a, h.b, h.r * 0.74);
    ctx.strokeStyle = 'rgba(139,107,62,0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    capsule(ctx, h.a, h.b, h.r * 0.5);
    ctx.fillStyle = 'rgba(236,220,170,0.1)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(139,107,62,0.45)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    capsule(ctx, h.a, h.b, h.r * 0.26);
    ctx.fillStyle = 'rgba(244,232,190,0.14)';
    ctx.fill();
  }
  ctx.restore();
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
