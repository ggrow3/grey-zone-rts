// Particles for the drawing only: flashes, fireballs, sparks, debris, dirt and smoke that rise from the game's
// explosions, hits and gunfire, and from burning wrecks. The simulation never sees them: they are spawned when the
// renderer first meets an effect, use their own random source, and are capped so a big fight stays cheap.
import { Rng } from '../rng';
import type { Effect, Projectile, Struct, Unit, Wreck } from '../types';

type Ctx = CanvasRenderingContext2D;

const K = { SmokeDark: 0, SmokeLight: 1, Fire: 2, Spark: 3, Debris: 4, Dirt: 5, Flash: 6, Ring: 7, Ember: 8, Spray: 11 } as const;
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

  /** how much of the small stuff to make, 0.3 to 1: lowered while frames run long (perf.ts) */
  budget = 1;
  /** sparks and embers a blast throws, times: more when the graphics card draws them (render/gpu) */
  more = 1;
  get size() {
    return this.ps.length;
  }

  private add(k: K, x: number, y: number, o: Partial<P> = {}) {
    // the small stuff gives way first when the frame rate drops
    if (
      this.budget < 1 &&
      (k === K.Ember || k === K.Spark || k === K.Dirt || k === K.SmokeLight) &&
      this.R.next() > this.budget
    )
      return;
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
    // the shock wave: a pale ring racing out, and the dust it raises along the ground
    this.add(K.Ring, x, y, { s: r * 0.3, grow: r * 5, life: 0.32 });
    const skirt = Math.min(10, 5 + Math.round(r / 10));
    for (let i = 0; i < skirt; i++) {
      const a = (i / skirt) * Math.PI * 2 + R.rnd(-0.2, 0.2),
        v = R.rnd(30, 60) * (0.6 + r / 80);
      this.add(K.SmokeLight, x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4, {
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v * 0.8,
        s: r * 0.22,
        grow: r * 0.5,
        life: R.rnd(1.2, 2),
      });
    }
    // glowing embers that drift and fade
    for (let i = 0; i < Math.round(6 * this.more); i++)
      this.add(K.Ember, x + R.rnd(-r, r) * 0.3, y + R.rnd(-r, r) * 0.3, {
        vx: WIND.x + R.rnd(-12, 12),
        vy: WIND.y - R.rnd(8, 26),
        life: R.rnd(0.8, 1.8),
        s: R.rnd(0.8, 1.5),
      });
    // a big blast leaves a column of smoke climbing and leaning with the wind
    if (r >= 38)
      for (let i = 0; i < 6; i++)
        this.add(K.SmokeDark, x + R.rnd(-4, 4), y - i * r * 0.12, {
          delay: 0.3 + i * 0.25,
          vx: WIND.x * 1.4 + R.rnd(-2, 2),
          vy: WIND.y - R.rnd(16, 26),
          s: r * 0.3,
          grow: r * 0.35,
          life: R.rnd(6, 9),
        });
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
    for (let i = 0; i < Math.round(10 * this.more); i++) {
      const a = R.rnd(0, Math.PI * 2),
        v = R.rnd(60, 170) * (i >= 10 ? R.rnd(0.6, 1.5) : 1);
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

  /**
   * a unit destroyed: a blast of its own size, then what follows it. A squad leaves only dust; a truck burns; an IFV's
   * ammunition cooks off; a tank throws its turret and burns on; launchers spray their rockets and missiles; aircraft
   * scatter debris along their heading
   */
  death(e: Effect) {
    const R = this,
      x = e.x,
      y = e.y,
      r = e.r || 0,
      ang = e.ang || 0;
    if (e.death === 'dust' || r <= 0) {
      for (let i = 0; i < 5; i++)
        this.add(K.SmokeLight, x + R.rnd(-5, 5), y + R.rnd(-4, 4), {
          vx: R.rnd(-10, 10) + WIND.x,
          vy: R.rnd(-8, 4) + WIND.y,
          s: 3,
          grow: 8,
          life: R.rnd(0.9, 1.5),
        });
      for (let i = 0; i < 4; i++)
        this.add(K.Dirt, x, y, { vx: R.rnd(-30, 30), vy: R.rnd(-30, 30), vz: R.rnd(20, 50), life: 0.8, s: 1.4 });
      return;
    }
    this.boom(x, y, r);
    switch (e.death) {
      case 'pop':
        for (let i = 0; i < 6; i++) {
          const a = R.rnd(0, Math.PI * 2);
          this.add(K.Spark, x, y, { vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, vz: R.rnd(10, 40), life: 0.3, s: 1.2 });
        }
        break;
      case 'fuel':
        // burning fuel on the ground for a few seconds
        for (let i = 0; i < 14; i++) {
          const fx = x + R.rnd(-r, r) * 0.5,
            fy = y + R.rnd(-r, r) * 0.4,
            d = i * 0.35;
          this.add(K.Fire, fx, fy, { delay: d, vy: -8, s: r * R.rnd(0.25, 0.4), grow: 2, life: R.rnd(0.5, 0.9) });
          this.add(K.SmokeDark, fx, fy, {
            delay: d + 0.2,
            vx: WIND.x,
            vy: WIND.y - 14,
            s: r * 0.25,
            grow: r * 0.4,
            life: 3,
          });
        }
        break;
      case 'air': {
        // the wreckage keeps going the way it flew
        const cx = Math.cos(ang),
          cy = Math.sin(ang);
        for (let i = 0; i < 10; i++) {
          const v = R.rnd(40, 140);
          this.add(K.Debris, x, y, {
            vx: cx * v + R.rnd(-25, 25),
            vy: cy * v + R.rnd(-25, 25),
            vz: R.rnd(20, 60),
            life: 1.6,
            s: R.rnd(1.2, 2.6),
          });
          this.add(K.Fire, x + cx * i * 4, y + cy * i * 4, { delay: i * 0.04, s: r * 0.3, grow: r * 0.2, life: 0.4 });
        }
        break;
      }
      case 'tank': {
        // the turret thrown clear, turning in the air
        const a = R.rnd(0, Math.PI * 2),
          v = R.rnd(50, 80);
        this.add(K.Debris, x, y, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 150, life: 1.6, s: 6 });
        this.add(K.SmokeDark, x + Math.cos(a) * v * 1.1, y + Math.sin(a) * v * 1.1, {
          delay: 1.15,
          s: 6,
          grow: 16,
          life: 1.6,
        });
        // the hull burns on under a black column
        for (let i = 0; i < 10; i++)
          this.add(K.SmokeDark, x + R.rnd(-3, 3), y, {
            delay: 0.4 + i * 0.5,
            vx: WIND.x * 1.4,
            vy: WIND.y - R.rnd(18, 26),
            s: r * 0.3,
            grow: r * 0.4,
            life: R.rnd(5, 7),
          });
        this.cookoff(x, y, r, 7);
        break;
      }
      case 'cookoff':
        this.cookoff(x, y, r, 4);
        break;
      case 'shells':
        this.cookoff(x, y, r, 5);
        break;
      case 'missiles':
      case 'rockets': {
        // the rockets light off in every direction: streaks of fire with smoke behind
        const n = e.death === 'rockets' ? 8 : 4;
        for (let i = 0; i < n; i++) {
          const a = R.rnd(0, Math.PI * 2),
            v = R.rnd(120, 220),
            d = R.rnd(0.1, 1.6);
          for (let j = 0; j < 6; j++) {
            const tt = j * 0.06;
            this.add(K.Fire, x + Math.cos(a) * v * tt, y + Math.sin(a) * v * tt, {
              delay: d + tt,
              vx: Math.cos(a) * v * 0.2,
              vy: Math.sin(a) * v * 0.2,
              s: 3,
              grow: -4,
              life: 0.25,
            });
            this.add(K.SmokeLight, x + Math.cos(a) * v * tt, y + Math.sin(a) * v * tt, {
              delay: d + tt,
              s: 1.6,
              grow: 5,
              life: 1.4,
            });
          }
        }
        this.cookoff(x, y, r, 3);
        break;
      }
    }
  }

  /** ammunition going off after the blast: small pops scattered over a couple of seconds */
  private cookoff(x: number, y: number, r: number, n: number) {
    const R = this;
    for (let i = 0; i < n; i++) {
      const px = x + R.rnd(-r, r) * 0.4,
        py = y + R.rnd(-r, r) * 0.4,
        d = R.rnd(0.35, 2.6);
      this.add(K.Flash, px, py, { delay: d, s: r * 0.6, life: 0.1 });
      this.add(K.Fire, px, py, { delay: d, s: r * 0.25, grow: r * 0.3, life: 0.3 });
      for (let j = 0; j < 3; j++) {
        const a = R.rnd(0, Math.PI * 2);
        this.add(K.Spark, px, py, {
          delay: d,
          vx: Math.cos(a) * 110,
          vy: Math.sin(a) * 110,
          vz: 40,
          life: 0.35,
          s: 1.2,
        });
      }
    }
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

  /** the flash at the muzzle of a gun that fired; a tank's gun also kicks up a ring of dust round the tank */
  muzzle(x: number, y: number, src?: string) {
    if (src === 'tank') {
      this.add(K.Flash, x, y, { s: 22, life: 0.1 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        this.add(K.SmokeLight, x + Math.cos(a) * 6, y + Math.sin(a) * 6, {
          vx: Math.cos(a) * 40,
          vy: Math.sin(a) * 34,
          s: 4,
          grow: 14,
          life: 1.1,
        });
      }
      return;
    }
    if (src === 'sniper') return;
    this.add(K.Flash, x, y, { s: 9, life: 0.06 });
  }

  private trailT = 0;
  private exhaustT = 0;
  private buildT = 0;
  private chimT = 0;
  /** smoke behind rockets and guided bombs in flight, and a thin contrail behind the jets */
  trails(projectiles: Projectile[], units: Unit[], PL: number, dt: number) {
    if (!this.enabled) return;
    this.trailT -= dt;
    if (this.trailT > 0) return;
    this.trailT = 0.04;
    for (const p of projectiles) {
      if (!(p.rocket || p.strike)) continue;
      const k = Math.min(1, p.t / p.dur),
        h = Math.sin(k * Math.PI) * p.arc;
      this.add(K.SmokeLight, p.x, p.y - h, {
        vx: this.rnd(-3, 3),
        vy: this.rnd(-3, 3),
        s: 1.6,
        grow: 5,
        life: this.rnd(1.2, 1.8),
      });
      this.add(K.Fire, p.x, p.y - h, { s: 3, grow: -10, life: 0.1 });
    }
    // exhaust from vehicles on the move, puffed out behind them every few frames
    this.exhaustT -= 0.04;
    const puff = this.exhaustT <= 0;
    if (puff) this.exhaustT = 0.16;
    for (const u of units) {
      if (!puff || u.dead || u.def.air || u.def.troop || u.team < 0 || u.order.kind !== 'move') continue;
      if (!u.seenBy[PL] && u.team !== PL) continue;
      const bx = u.x - Math.cos(u.angle) * u.def.r * 0.9,
        by = u.y - Math.sin(u.angle) * u.def.r * 0.9;
      this.add(K.SmokeDark, bx, by, {
        vx: -Math.cos(u.angle) * 6 + WIND.x * 0.5,
        vy: -Math.sin(u.angle) * 6 + WIND.y - 4,
        s: 1.6,
        grow: 5,
        life: 0.9,
      });
    }
    for (const u of units) {
      if (u.dead || !(u.def.fighter || u.def.jet) || !u.seenBy[PL] || u.away) continue;
      const bx = u.x - Math.cos(u.angle) * u.def.r,
        by = u.y - Math.sin(u.angle) * u.def.r;
      this.add(K.SmokeLight, bx, by, { s: 1.4, grow: 3, life: 1.4 });
    }
  }

  private sprayT = 0;
  /**
   * water thrown up from the tracks and wheels of vehicles driving through soaked ground or along a river bank;
   * `wetAt` says where a vehicle splashes
   */
  spray(units: Unit[], PL: number, dt: number, wetAt: (u: Unit) => boolean) {
    if (!this.enabled) return;
    this.sprayT -= dt;
    if (this.sprayT > 0) return;
    this.sprayT = 0.15;
    for (const u of units) {
      if (u.dead || u.def.air || u.def.troop || u.aboard || u.team < 0 || u.order.kind !== 'move') continue;
      if ((!u.seenBy[PL] && u.team !== PL) || !wetAt(u)) continue;
      const ca = Math.cos(u.angle),
        sa = Math.sin(u.angle),
        r = u.def.r;
      for (const side of [-1, 1])
        this.add(K.Spray, u.x - ca * r * 0.3 - sa * side * r * 0.55, u.y - sa * r * 0.3 + ca * side * r * 0.55, {
          vx: -sa * side * this.rnd(10, 22) - ca * 8,
          vy: ca * side * this.rnd(10, 22) - sa * 8,
          s: this.rnd(1.4, 2.4),
          grow: 7,
          life: this.rnd(0.35, 0.6),
        });
    }
  }

  /** a building burning: a column of smoke from one badly hit, flames from one nearly gone (in dry weather only:
   * rain and snow leave it smouldering) */
  buildings(structs: Struct[], PL: number, dt: number, flames = true) {
    if (!this.enabled) return;
    this.buildT -= dt;
    if (this.buildT > 0) return;
    this.buildT = 0.3;
    for (const s of structs) {
      if (s.dead || s.build < 1 || s.def.trench || s.def.mine || s.def.netR || s.def.pylon) continue;
      if (!(s.team === PL || s.civ || s.known[PL])) continue;
      // a working chimney: the power plant while it has power, a factory while it builds
      const working =
        (s.type === 'powerPlant' && (s.pow ?? 1) > 0) || (s.type === 'armorPlant' && s.queue && s.queue.length > 0);
      if (working) {
        const cx = s.x + (s.type === 'powerPlant' ? -0.7 : -0.85) * s.r,
          cy = s.y + (s.type === 'powerPlant' ? -0.45 : -0.65) * s.r;
        this.add(K.SmokeLight, cx, cy, { vx: WIND.x, vy: WIND.y - 12, s: 2.5, grow: 7, life: 2.2 });
      }
      const f = s.hp / s.def.hp;
      if (f >= 0.5) continue;
      this.add(K.SmokeDark, s.x + this.rnd(-s.r, s.r) * 0.4, s.y + this.rnd(-s.r, s.r) * 0.4, {
        vx: WIND.x * 1.3 + this.rnd(-2, 2),
        vy: WIND.y - this.rnd(12, 20),
        s: s.r * 0.25,
        grow: s.r * 0.3,
        life: this.rnd(4, 6),
      });
      if (f < 0.3 && flames)
        this.add(K.Fire, s.x + this.rnd(-s.r, s.r) * 0.4, s.y + this.rnd(-s.r, s.r) * 0.3, {
          vy: -this.rnd(6, 14),
          s: this.rnd(5, 10),
          grow: -6,
          life: this.rnd(0.35, 0.6),
        });
    }
  }

  /** thin smoke from village chimneys on quiet ground (render/life.ts picks the chimneys); `rate` thickens it */
  chimneys(points: { x: number; y: number }[], dt: number, rate: number) {
    if (!this.enabled) return;
    this.chimT -= dt * rate;
    if (this.chimT > 0) return;
    this.chimT = 0.7;
    for (const p of points)
      this.add(K.SmokeLight, p.x + this.rnd(-1, 1), p.y + this.rnd(-1, 1), {
        vx: WIND.x * 0.8 + this.rnd(-1, 1),
        vy: WIND.y - this.rnd(6, 10),
        s: 1.4,
        grow: 4.5,
        life: this.rnd(2.6, 3.6),
      });
  }

  /** the game's new effects, each met once */
  ingest(effects: Effect[]) {
    for (const e of effects) {
      if (this.seen.has(e)) continue;
      this.seen.add(e);
      if (!this.enabled) continue;
      if (e.kind === 'boom' && e.death) this.death(e);
      else if (e.kind === 'boom') this.boom(e.x, e.y, e.r || 20);
      else if (e.kind === 'hit') this.hit(e.x, e.y);
      else if (e.kind === 'tracer') this.muzzle(e.x, e.y, e.src);
      else if (e.kind === 'flash') this.muzzle(e.x, e.y, e.src);
    }
  }

  /** wrecks burn for a while (`burnFor` seconds: less in rain or snow), then smoulder */
  wrecks(ws: Wreck[], dt: number, burnFor = 20) {
    if (!this.enabled) return;
    this.wreckT -= dt;
    if (this.wreckT > 0) return;
    this.wreckT = 0.25;
    for (const w of ws) {
      if (w.t > 40) continue;
      const burning = w.t < burnFor;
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
      if (p.k === K.Ring) continue;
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
      if (p.delay > 0 || (p.k !== K.SmokeDark && p.k !== K.SmokeLight && p.k !== K.Spray)) continue;
      const f = p.t / p.life;
      c.globalAlpha = p.k === K.Spray ? 0.7 * (1 - f) : Math.min(1, f * 6) * (1 - f);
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
    // the shock waves: a pale ring, thinning as it grows
    for (const p of this.ps) {
      if (p.delay > 0 || p.k !== K.Ring) continue;
      const f = p.t / p.life;
      c.globalAlpha = (1 - f) * 0.55;
      c.strokeStyle = '#f4efe2';
      c.lineWidth = 1 + 3 * (1 - f);
      c.beginPath();
      c.arc(p.x, p.y, p.s, 0, Math.PI * 2);
      c.stroke();
    }
    c.globalCompositeOperation = 'lighter';
    for (const p of this.ps) {
      if (p.delay > 0) continue;
      const f = p.t / p.life;
      if (p.k === K.Ember) {
        c.globalAlpha = (1 - f) * (0.6 + 0.4 * Math.sin(p.t * 25 + p.x));
        c.fillStyle = '#ffb048';
        c.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
        continue;
      }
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
    this.forLights((x, y, r, a) => out.push({ x, y, r, a }));
  }
  forLights(fn: (x: number, y: number, r: number, a: number) => void) {
    for (const p of this.ps) {
      if (p.delay > 0 || (p.k !== K.Fire && p.k !== K.Flash)) continue;
      const f = 1 - p.t / p.life;
      fn(p.x, p.y, p.s * (p.k === K.Flash ? 3 : 4), f * (p.k === K.Flash ? 1 : 0.8));
    }
  }

  /**
   * For the graphics card: write the particles in view into `buf` from slot `at`, 8 floats each (x, y, size,
   * opacity, kind, vx, vy, age), one group of them: the soft puffs of smoke and spray (drawn at half the screen's
   * size, GZ-68), the hard bits laid over the scene (debris, dirt, rings), or what is added as light (fire, flashes,
   * sparks, embers). Returns how many it wrote.
   */
  pack(
    buf: Float32Array,
    at: number,
    group: 'smoke' | 'solid' | 'glow',
    x0: number,
    y0: number,
    x1: number,
    y1: number
  ): number {
    let n = 0;
    for (const p of this.ps) {
      if (p.delay > 0) continue;
      const k = p.k,
        g =
          k === K.Fire || k === K.Flash || k === K.Spark || k === K.Ember
            ? 'glow'
            : k === K.SmokeDark || k === K.SmokeLight || k === K.Spray
              ? 'smoke'
              : 'solid';
      if (g !== group) continue;
      const lift = k === K.Debris || k === K.Dirt || k === K.Spark ? p.z : 0,
        x = p.x,
        y = p.y - lift,
        s = p.s;
      if (x + s < x0 || x - s > x1 || y + s < y0 || y - s > y1) continue;
      const f = p.t / p.life;
      let a: number;
      if (k === K.SmokeDark || k === K.SmokeLight) a = Math.min(1, f * 6) * (1 - f);
      else if (k === K.Debris || k === K.Dirt) a = 1 - f * f;
      else if (k === K.Ring) a = 1 - f;
      else if (k === K.Ember) a = (1 - f) * (0.6 + 0.4 * Math.sin(p.t * 25 + p.x));
      else if (k === K.Fire) a = (1 - f) * 0.9;
      else a = 1 - f;
      const o = (at + n) * 8;
      if (o + 8 > buf.length) break;
      buf[o] = x;
      buf[o + 1] = y;
      buf[o + 2] = s;
      buf[o + 3] = a;
      buf[o + 4] = k;
      buf[o + 5] = p.vx;
      buf[o + 6] = p.vy - p.vz;
      buf[o + 7] = f;
      n++;
    }
    return n;
  }

  get count() {
    return this.ps.length;
  }
}
