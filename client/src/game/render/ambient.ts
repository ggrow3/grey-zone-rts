// Small life over the field, for the drawing only: a flock of birds crossing a quiet view now and then (scattering
// from a blast near them; render/life.ts decides when the view is quiet), and specks of dust drifting with the wind on a clear day. Everything follows the clock and fixed
// numbers, never a random source, so it costs nothing to keep and is the same for everyone watching.
import type { Effect } from '../types';

type Ctx = CanvasRenderingContext2D;

/** a flock crosses every PERIOD ms, taking CROSS ms to fly over the view */
const PERIOD = 38000,
  CROSS = 16000,
  BIRDS = 9;

/** which crossing this is: the renderer decides once per crossing whether the ground below is quiet enough to fly */
export const birdCycle = (now: number) => Math.floor(now / PERIOD);

/**
 * the flock, in world units, flying over the view rectangle (x0, y0, w, h); `booms` are the game's recent effects,
 * so a blast near the flock makes it break up and climb away faster
 */
export function drawBirds(c: Ctx, x0: number, y0: number, w: number, h: number, now: number, booms: Effect[]) {
  const cycle = Math.floor(now / PERIOD),
    t = (now % PERIOD) / CROSS;
  if (t > 1) return;
  // each crossing takes its own line across the view
  const seed = (cycle * 9301 + 49297) % 233280,
    f = seed / 233280,
    fromLeft = f < 0.5,
    ya = y0 + h * (0.15 + f * 0.7),
    yb = y0 + h * (0.85 - f * 0.6),
    xa = fromLeft ? x0 - 80 : x0 + w + 80,
    xb = fromLeft ? x0 + w + 80 : x0 - 80,
    cx = xa + (xb - xa) * t,
    cy = ya + (yb - ya) * t,
    ang = Math.atan2(yb - ya, xb - xa);
  // scattered by a blast within 220 of the flock's middle
  let scatter = 0;
  for (const e of booms)
    if (e.kind === 'boom' && (e.r || 0) > 8 && Math.hypot(e.x - cx, e.y - cy) < 220) scatter = Math.max(scatter, 1 - e.t / e.dur);
  const ca = Math.cos(ang),
    sa = Math.sin(ang);
  c.save();
  for (let i = 0; i < BIRDS; i++) {
    // a loose V: the leader in front, the rest trailing out on both sides
    const row = Math.ceil(i / 2),
      side = i % 2 ? 1 : -1,
      back = row * 9,
      across = row * 7 * side + Math.sin(now / 900 + i) * 2,
      spread = scatter * (14 + i * 5),
      lx = -back + Math.cos(i * 2.4) * spread,
      ly = across + Math.sin(i * 2.4) * spread,
      bx = cx + lx * ca - ly * sa,
      by = cy + lx * sa + ly * ca,
      flap = Math.sin(now / (scatter > 0 ? 55 : 110) + i * 1.3);
    // its shadow on the ground, well off to the south-east
    c.strokeStyle = 'rgba(0,0,0,0.18)';
    c.lineWidth = 1.2;
    bird(c, bx + 26, by + 34, ang, flap);
    c.strokeStyle = 'rgba(30,30,28,0.85)';
    c.lineWidth = 1.3;
    bird(c, bx, by, ang, flap);
  }
  c.restore();
}

/** one bird seen from above: two wings in a shallow V that beat */
function bird(c: Ctx, x: number, y: number, ang: number, flap: number) {
  const span = 4.2,
    sweep = 1.6 + flap * 1.4,
    ca = Math.cos(ang),
    sa = Math.sin(ang);
  c.beginPath();
  // the left wing, the body, the right wing: points behind and to each side of the heading
  c.moveTo(x - ca * sweep + sa * span, y - sa * sweep - ca * span);
  c.lineTo(x, y);
  c.lineTo(x - ca * sweep - sa * span, y - sa * sweep + ca * span);
  c.stroke();
}

/** specks of dust and seed drifting with the wind across the screen, in screen space */
export function drawDrift(c: Ctx, vw: number, vh: number, now: number) {
  c.save();
  c.fillStyle = 'rgba(236,226,196,0.35)';
  for (let i = 0; i < 26; i++) {
    const speed = 0.012 + (i % 5) * 0.004,
      x = (((i * 211 + now * speed) % (vw + 40)) + vw + 40) % (vw + 40) - 20,
      y = (((i * 137 - now * speed * 0.4 + Math.sin(now / 1300 + i) * 18) % (vh + 40)) + vh + 40) % (vh + 40) - 20,
      s = 0.8 + (i % 3) * 0.4;
    c.fillRect(x, y, s, s);
  }
  c.restore();
}
