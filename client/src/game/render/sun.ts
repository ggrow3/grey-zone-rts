// The sun over the battlefield, worked out once a frame from the game's day cycle (sim/constants.ts): which way
// shadows fall and how long they are, the colour of the light, and how dark it is. Drawing only.
import { DAY_CYCLE, NIGHT_FROM } from '../sim/constants';

export interface Sun {
  /** the way shadows fall on the map, a unit vector in world units (x east, y south) */
  dx: number;
  dy: number;
  /** shadow length for each unit of height: long at dawn and dusk, short at noon */
  len: number;
  /** how dark a shadow is, 0 to 1: faint by moonlight */
  alpha: number;
  /** the sun's height over the horizon, 0 to 1 (0.5 is noon here; the moon is low) */
  elev: number;
  /** the colour of the light, linear 0 to 1 */
  r: number;
  g: number;
  b: number;
  /** 0 by day, 1 in the depth of night; it ramps over the first and last twenty seconds of the night */
  night: number;
  /** 0 to 1 through the day, sunrise to sunset; the night has its own 0 to 1 */
  t: number;
}

/** the sun this frame: one object, refreshed in place so nothing is allocated */
export const SUN: Sun = { dx: -0.6, dy: -0.8, len: 0.4, alpha: 0.55, elev: 0.5, r: 1, g: 1, b: 1, night: 0, t: 0.5 };

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

/**
 * The sun at a point in the day cycle (seconds since the cycle began, the game clock plus its day offset).
 * The day is the first NIGHT_FROM seconds of each DAY_CYCLE: the sun rises in the east, stands in the south at
 * noon and sets in the west, so shadows swing from the west through the north to the east, as they do in Ukraine.
 */
export function sunAt(clock: number, out: Sun = SUN): Sun {
  const p = ((clock % DAY_CYCLE) + DAY_CYCLE) % DAY_CYCLE;
  if (p < NIGHT_FROM) {
    const t = p / NIGHT_FROM,
      a = Math.PI * t,
      up = Math.sin(a);
    // the shadow points away from the sun: west in the morning, north at noon, east in the evening
    const sx = -Math.cos(a),
      sy = -0.75 * up - 0.12;
    const n = Math.hypot(sx, sy) || 1;
    out.dx = sx / n;
    out.dy = sy / n;
    out.elev = 0.08 + 0.42 * up;
    out.len = Math.min(2.4, 0.3 + 1.5 * Math.pow(1 - up, 1.6));
    out.alpha = 0.32 + 0.26 * smooth(up * 3);
    // warm gold low in the sky, white at noon
    const warm = Math.pow(1 - up, 2.2);
    out.r = 1;
    out.g = lerp(0.98, 0.72, warm);
    out.b = lerp(0.95, 0.46, warm);
    out.t = t;
    // the last twenty seconds of the day are dusk: the light thins toward the night
    out.night = 0.25 * smooth((p - (NIGHT_FROM - 20)) / 20);
  } else {
    const t = (p - NIGHT_FROM) / (DAY_CYCLE - NIGHT_FROM);
    // the moon: a low, cool light from the south-west, faint shadows
    out.dx = 0.55;
    out.dy = -0.83;
    out.elev = 0.2;
    out.len = 1.2;
    out.alpha = 0.16;
    out.r = 0.55;
    out.g = 0.66;
    out.b = 1;
    out.t = t;
    // dark comes on over twenty seconds, from where dusk left it, and lifts over the last twenty
    out.night = Math.min(0.25 + 0.75 * smooth((p - NIGHT_FROM) / 20), smooth((DAY_CYCLE - p) / 20));
  }
  return out;
}
