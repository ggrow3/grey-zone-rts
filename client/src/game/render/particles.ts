// Particles for the drawing only: flashes, fireballs, sparks, debris, dirt and smoke that rise from the game's
// explosions, hits and gunfire, and from burning wrecks. The simulation never sees them: they are spawned when the
// renderer first meets an effect, use their own random source, and are capped so a big fight stays cheap.
import { Rng } from '../rng';
import type { Effect, Wreck } from '../types';

type Ctx = CanvasRenderingContext2D;

const K = { SmokeDark: 0, SmokeLight: 1, Fire: 2, Spark: 3, Debris: 4, Dirt: 5, Flash: 6 } as const;
type K = (typeof K)[keyof typeof K];

interface P {
  k: K;
  x: number;
  y: number;
  /** height above the ground, for debris and dirt thrown up */
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** seconds lived, and the seconds it lives */
  t: number;
  life: number;
  /** size at birth and how much it grows a second */
  s: number;
  grow: number;
  /** seconds before it shows */
  delay: number;
}

/** a soft round sprite: `stops` from the middle out */
function sprite(stops: [number, string][]): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const c = cv.getContext('2d')!;
  const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [o, col] of stops) gr.addColorStop(o, col);
  c.fillStyle = gr;
  c.fillRect(0, 0, 64, 64);
  return cv;
}

/** where the wind blows smoke, in world units a second */
const WIND = { x: 7, y: -3 };
const GRAVITY = 260;

export class Particles {
  /** off in the Low graphics setting */
  enabled = true;
  cap = 700;
  private ps: P[] = [];
  private R = new Rng(0x5eed);
  private seen = new WeakSet<object>();
  private last = 0;
  private wreckT = 0;
  private sprites: Record<'smokeDark' | 'smokeLight' | 'fire' | 'flash', HTMLCanvasElement> | null = null;

  private sp() {
    return (this.sprites ||= {
      smokeDark: sprite([
        [0, 'rgba(38,36,33,0.75)'],
        [0.6, 'rgba(38,36,33,0.35)'],
        [1, 'rgba(38,36,33,0)'],
      ]),
      smokeLight: sprite([
        [0, 'rgba(170,164,150,0.6)'],
        [0.6, 'rgba(160,154,140,0.25)'],
        [1, 'rgba(160,154,140,0)'],
      ]),
      fire: sprite([
        [0, 'rgba(255,248,210,1)'],
        [0.35, 'rgba(255,170,60,0.85)'],
        [0.75, 'rgba(200,60,15,0.35)'],
        [1, 'rgba(120,20,0,0)'],
      ]),
      flash: sprite([
        [0, 'rgba(255,255,235,1)'],
        [0.3, 'rgba(255,230,160,0.6)'],
        [1, 'rgba(255,200,120,0)'],
      ]),
    });
  }

  private add(k: K, x: number, y: number, o: Partial<P> = {}) {
    if (this.ps.length >= this.cap) {
      // full: smoke gives way first, the oldest of it
      const i = this.ps.findIndex(p => p.k === K.SmokeDark || p.k === K.SmokeLight);
      if (i < 0) return;
      this.ps[i] = this.ps[this.ps.length - 1];
      this.ps.pop();
    }
    this.ps.push({ k, x, y, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, s: 4, grow: 0, delay: 0, ...o });
  }
  private rnd(a: number, b: number) {
    return a + this.R.next() * (b - a);
  }

  /** an explosion of radius r: a flash, a fireball, sparks, debris and a column of smoke */
  boom(x: number, y: number, r: number) {
    const R = this;
    this.add(K.Flash, x, y, { s: r * 2.4, life: 0.16 });
    for (let i = 0; i < 6; i++) {
      const a = R.rnd(0, Math.PI * 2),
        v = R.rnd(4, 22);
      this.add(K.Fire, x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2, {
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 6,
        s: r * R.rnd(0.45, 0.85),
        grow: r * 0.6,
        life: R.rnd(0.3, 0.6),
      });
    }
    for (let i = 0; i < 10; i++) {
      const a = R.rnd(0, Math.PI * 2),
        v = R.rnd(60, 170);
      this.add(K.Spark, x, y, {
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        vz: R.rnd(20, 80),
        life: R.rnd(0.25, 0.65),
        s: 1.4,
      });
    }
    for (let i = 0; i < 8; i++) {
      const a = R.rnd(0, Math.PI * 2),
        v = R.rnd(25, 85);
      this.add(K.Debris, x, y, {
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        vz: R.rnd(50, 120),
        life: 1.4,
        s: R.rnd(1.4, 2.8),
      });
    }
    const puffs = Math.min(9, 4 + Math.round(r / 12));
    for (let i = 0; i < puffs; i++)
      this.add(K.SmokeDark, x + R.rnd(-r, r) * 0.3, y + R.rnd(-r, r) * 0.3, {
        delay: R.rnd(0, 0.7),
        vx: WIND.x + R.rnd(-4, 4),
        vy: WIND.y - R.rnd(6, 16),
        s: r * R.rnd(0.35, 0.6),
        grow: r * R.rnd(0.25, 0.45),
        life: R.rnd(3.5, 6),
      });
  }

  /** a round striking the ground: dirt thrown up and a little dust */
  hit(x: number, y: number) {
    for (let i = 0; i < 4; i++) {
      const a = this.rnd(0, Math.PI * 2),
        v = this.rnd(15, 45);
      this.add(K.Dirt, x, y, {
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        vz: this.rnd(30, 70),
        life: 0.9,
        s: this.rnd(1.2, 2.2),
      });
    }
    this.add(K.Spark, x, y, { vx: this.rnd(-60, 60), vy: this.rnd(-60, 60), vz: 30, life: 0.2, s: 1.2 });
    this.add(K.SmokeLight, x, y, { vx: WIND.x, vy: WIND.y - 4, s: 3, grow: 9, life: 0.9 });
  }

  /** the flash at the muzzle of a gun that fired */
  muzzle(x: number, y: number) {
    this.add(K.Flash, x, y, { s: 9, life: 0.06 });
  }

  /** the game's new effects, each met once */
  ingest(effects: Effect[]) {
    for (const e of effects) {
      if (this.seen.has(e)) continue;
      this.seen.add(e);
      if (!this.enabled) continue;
      if (e.kind === 'boom') this.boom(e.x, e.y, e.r || 20);
      else if (e.kind === 'hit') this.hit(e.x, e.y);
      else if (e.kind === 'tracer') this.muzzle(e.x, e.y);
      else if (e.kind === 'flash') this.muzzle(e.x, e.y);
    }
  }

  /** wrecks burn for a while, then smoulder */
  wrecks(ws: Wreck[], dt: number) {
    if (!this.enabled) return;
    this.wreckT -= dt;
    if (this.wreckT > 0) return;
    this.wreckT = 0.25;
    for (const w of ws) {
      if (w.t > 40) continue;
      const burning = w.t < 20;
      this.add(burning ? K.SmokeDark : K.SmokeLight, w.x + this.rnd(-4, 4), w.y + this.rnd(-4, 4), {
        vx: WIND.x + this.rnd(-3, 3),
        vy: WIND.y - this.rnd(8, 14),
        s: burning ? 6 : 4,
        grow: burning ? 9 : 6,
        life: burning ? 3.2 : 2.2,
      });
      if (burning)
        this.add(K.Fire, w.x + this.rnd(-5, 5), w.y + this.rnd(-4, 2), {
          vy: -this.rnd(6, 14),
          s: this.rnd(5, 9),
          grow: -6,
          life: this.rnd(0.35, 0.6),
        });
    }
  }

  update(now: number) {
    const dt = this.last ? Math.min(0.1, Math.max(0, (now - this.last) / 1000)) : 0;
    this.last = now;
    if (!dt) return dt;
    const ps = this.ps;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      if (p.delay > 0) {
        p.delay -= dt;
        continue;
      }
      p.t += dt;
      if (p.t >= p.life) {
        ps[i] = ps[ps.length - 1];
        ps.pop();
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.s = Math.max(0.5, p.s + p.grow * dt);
      if (p.k === K.Debris || p.k === K.Dirt || p.k === K.Spark) {
        p.vz -= GRAVITY * dt;
        p.z = Math.max(0, p.z + p.vz * dt);
        if (p.z === 0) {
          p.vx *= 0.6;
          p.vy *= 0.6;
        }
      } else {
        // smoke and fire slow down as they spread
        p.vx += (WIND.x - p.vx) * dt * 0.5;
        p.vy += (WIND.y - p.vy) * dt * 0.3;
      }
    }
    return dt;
  }

  draw(c: Ctx) {
    if (!this.ps.length) return;
    const sp = this.sp();
    c.save();
    // smoke, then what lies on the ground, then everything that glows
    for (const p of this.ps) {
      if (p.delay > 0 || (p.k !== K.SmokeDark && p.k !== K.SmokeLight)) continue;
      const f = p.t / p.life;
      c.globalAlpha = Math.min(1, f * 6) * (1 - f);
      const s = p.s;
      c.drawImage(p.k === K.SmokeDark ? sp.smokeDark : sp.smokeLight, p.x - s, p.y - s, s * 2, s * 2);
    }
    for (const p of this.ps) {
      if (p.delay > 0 || (p.k !== K.Debris && p.k !== K.Dirt)) continue;
      const f = p.t / p.life;
      c.globalAlpha = 1 - f * f;
      c.fillStyle = p.k === K.Debris ? '#26221c' : '#5d4b33';
      c.fillRect(p.x - p.s / 2, p.y - p.z - p.s / 2, p.s, p.s);
    }
    c.globalCompositeOperation = 'lighter';
    for (const p of this.ps) {
      if (p.delay > 0) continue;
      const f = p.t / p.life;
      if (p.k === K.Fire || p.k === K.Flash) {
        c.globalAlpha = p.k === K.Flash ? 1 - f : (1 - f) * 0.9;
        const s = p.s;
        c.drawImage(p.k === K.Fire ? sp.fire : sp.flash, p.x - s, p.y - s, s * 2, s * 2);
      } else if (p.k === K.Spark) {
        c.globalAlpha = 1 - f;
        c.strokeStyle = '#ffd890';
        c.lineWidth = p.s;
        c.beginPath();
        c.moveTo(p.x, p.y - p.z);
        c.lineTo(p.x - p.vx * 0.03, p.y - p.z - p.vy * 0.03 + p.vz * 0.03);
        c.stroke();
      }
    }
    c.restore();
  }

  /** the glowing particles, as lights for the night: where, how far the light reaches, how bright */
  lights(out: { x: number; y: number; r: number; a: number }[]) {
    for (const p of this.ps) {
      if (p.delay > 0 || (p.k !== K.Fire && p.k !== K.Flash)) continue;
      const f = 1 - p.t / p.life;
      out.push({ x: p.x, y: p.y, r: p.s * (p.k === K.Flash ? 3 : 4), a: f * (p.k === K.Flash ? 1 : 0.8) });
    }
  }

  get count() {
    return this.ps.length;
  }
}
