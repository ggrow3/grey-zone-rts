// The sky over the battle, for the drawing only: how much of a fair day's sky is cloud (the graphics card draws the
// clouds' shadows drifting over the ground), and the illumination flares that go up over fighting at night, hang under
// their parachutes, drift with the wind and sink as they burn, lighting a wide circle white and throwing shadows that
// swing as they sway. Worked out from the game clock and fixed numbers, never a random source, and never changing
// the game.
import type { Calm } from './calm';
import { hash } from './life';

/** illumination flares: how long one burns, how often one goes up over fighting, how high it hangs, how far it lights */
export const FLARE = {
  /** seconds from the shell bursting to the flare burning out */
  life: 28,
  /** seconds the shell climbs before the flare lights */
  climb: 1.2,
  /** the chance a second that a flare goes up over each patch of ground fought on in the last `recent` seconds */
  chance: 0.05,
  recent: 6,
  /** at most this many burning at once */
  cap: 6,
  /** how far its light reaches, and the height it lights at and burns out at */
  radius: 460,
  alt0: 150,
  alt1: 20,
  /** how far from the fighting it bursts */
  spread: 140,
  /** night must be at least this dark */
  night: 0.35,
};

/** the wind the flares drift on, the same the smoke drifts on (particles.ts), in world units a second */
const WIND = { x: 7, y: -3 };

export interface Flare {
  id: number;
  x0: number;
  y0: number;
  t0: number;
}

/** one flare this moment: where it hangs (x, y is the ground below it), how high, and how bright (0 to 1) */
export interface FlareNow {
  id: number;
  x: number;
  y: number;
  alt: number;
  bright: number;
  /** 0 at the burst to 1 burnt out */
  k: number;
}

export function flareNow(f: Flare, now: number): FlareNow {
  const dt = now - f.t0,
    k = Math.min(1, Math.max(0, dt / FLARE.life)),
    burn = (dt - FLARE.climb) / (FLARE.life - FLARE.climb);
  // the shell climbs, the flare lights, then it sinks under its parachute as it drifts and sways
  const alt = dt < FLARE.climb ? FLARE.alt0 * (dt / FLARE.climb) : FLARE.alt0 + (FLARE.alt1 - FLARE.alt0) * Math.min(1, burn);
  let bright = 0;
  if (dt >= FLARE.climb && burn < 1) {
    const on = Math.min(1, (dt - FLARE.climb) / 0.6),
      off = Math.min(1, (FLARE.life - dt) / 4);
    bright = on * off * (0.9 + 0.1 * Math.sin(now * 23 + f.id) * Math.sin(now * 7.3 + f.id * 2));
  }
  return {
    id: f.id,
    x: f.x0 + WIND.x * dt + Math.sin(now * 0.9 + f.id) * 22,
    y: f.y0 + WIND.y * dt + Math.cos(now * 0.7 + f.id) * 8,
    alt,
    bright: Math.max(0, bright),
    k,
  };
}

/** the flares over the battle: fired over ground fought on in the last few seconds, at night */
export class Flares {
  list: Flare[] = [];
  private stepAt = -1;
  private next = 0;

  update(calm: Calm, now: number, night: number) {
    if (this.list.length) this.list = this.list.filter(f => now - f.t0 < FLARE.life && now >= f.t0);
    const step = Math.floor(now);
    if (step === this.stepAt) return;
    this.stepAt = step;
    if (night < FLARE.night) return;
    for (const c of calm.hotCells(now, FLARE.recent)) {
      if (this.list.length >= FLARE.cap) break;
      if (hash(c.i, step, 90) >= FLARE.chance) continue;
      // one flare over a patch at a time is enough to see by
      if (this.list.some(f => Math.abs(f.x0 - c.x) < FLARE.spread * 2 && Math.abs(f.y0 - c.y) < FLARE.spread * 2)) continue;
      this.list.push({
        id: this.next++,
        x0: c.x + (hash(c.i, step, 91) - 0.5) * 2 * FLARE.spread,
        y0: c.y + (hash(c.i, step, 92) - 0.5) * 2 * FLARE.spread,
        t0: now,
      });
    }
  }

  /** the flares burning or climbing now */
  shown(now: number): FlareNow[] {
    return this.list.map(f => flareNow(f, now));
  }
}

/**
 * how much of a fair day's sky is cloud, 0 clear to 1 broken cloud: it changes slowly through the battle, eased
 * between a new roll every five minutes
 */
export function cloudCover(now: number): number {
  const P = 300,
    i = Math.floor(now / P),
    k = now / P - i,
    e = k * k * (3 - 2 * k),
    a = hash(i, 0, 95),
    b = hash(i + 1, 0, 95);
  return a + (b - a) * e;
}

type Ctx = CanvasRenderingContext2D;

/** the flares in the sky: a white-hot point with a glow, a little parachute above it and a thread of smoke behind */
export function drawFlares(c: Ctx, flares: FlareNow[], seen: (x: number, y: number, r: number) => boolean) {
  c.save();
  for (const f of flares) {
    if (!seen(f.x, f.y - f.alt, 60)) continue;
    const y = f.y - f.alt;
    if (f.bright <= 0) {
      // the shell climbing: a faint streak
      c.strokeStyle = 'rgba(255,230,190,0.5)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(f.x, f.y);
      c.lineTo(f.x, y);
      c.stroke();
      continue;
    }
    // the smoke it leaves, drifting up-wind of it
    c.strokeStyle = 'rgba(200,200,205,' + (0.25 * f.bright).toFixed(3) + ')';
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(f.x, y);
    c.quadraticCurveTo(f.x - WIND.x * 2, y - 14, f.x - WIND.x * 4, y - 30);
    c.stroke();
    // the parachute
    c.fillStyle = 'rgba(230,230,225,0.7)';
    c.beginPath();
    c.ellipse(f.x, y - 7, 4, 2, 0, Math.PI, 0);
    c.fill();
    const g = c.createRadialGradient(f.x, y, 0, f.x, y, 26);
    g.addColorStop(0, 'rgba(255,255,245,' + f.bright.toFixed(3) + ')');
    g.addColorStop(0.15, 'rgba(255,245,210,' + (0.7 * f.bright).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,240,200,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(f.x, y, 26, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}
