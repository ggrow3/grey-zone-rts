// Units drawn as the real vehicles and drones they are, seen from above: tracked and wheeled hulls in camouflage
// with a turret that turns on its own, trucks and cars, motorbikes, and multirotors, planes and Gerans. Each side
// shows by a coloured ring under the vehicle and a marking on top. Drawing only: the hull's heading is kept here,
// never in the game.
import { Pictures } from './pictures';
import { TEAMS, TROOP_LOOK, vivid } from '../data';
import type { Unit } from '../types';
import { Rng } from '../rng';
import { GFX } from './quality';

type Ctx = CanvasRenderingContext2D;
type Art = (c: Ctx, a: ArtCtx) => void;

/** what an art function needs: the size, the side, the turret's turn from the hull, whether it moves, the time */
interface ArtCtx {
  u: Unit;
  r: number;
  team: number;
  /** turret angle relative to the hull */
  turret: number;
  moving: boolean;
  now: number;
  /** zoomed far out: outline and marking, no fine detail */
  far: boolean;
  camo: CanvasPattern | string;
  /** which of three tread positions the tracks show */
  phase: number;
  /** this side has the anti-drone cages */
  cages: boolean;
}

/** whether each side has the anti-drone cages: set by the renderer each frame */
export const VEH = { cages: [false, false] as [boolean, boolean] };

// ---------------------------------------------------------------- paint
/** each side's camouflage: base, dark and light blots, made richer by TROOP_LOOK (GZ-68) */
const CAMO: [string, string, string][] = [
  ['#5d6b3b', '#3e4a2a', '#7b7149'],
  ['#4b5a37', '#2e3a24', '#64703f'],
].map(t => t.map(x => vivid(x)) as [string, string, string]);
const camoCache = new WeakMap<Ctx, (CanvasPattern | null)[]>();
function camo(c: Ctx, team: number): CanvasPattern | string {
  if (team < 0) return '#8b8a80';
  let list = camoCache.get(c);
  if (!list) camoCache.set(c, (list = [null, null]));
  if (!list[team]) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 40;
    const t = cv.getContext('2d')!;
    const [base, dark, light] = CAMO[team],
      R = new Rng(team ? 0x2b2 : 0x1a1);
    t.fillStyle = base;
    t.fillRect(0, 0, 40, 40);
    for (const col of [dark, light, dark])
      for (let i = 0; i < 5; i++) {
        t.fillStyle = col;
        t.beginPath();
        const x = R.next() * 40,
          y = R.next() * 40;
        t.ellipse(x, y, 3 + R.next() * 6, 2 + R.next() * 4, R.next() * 3, 0, Math.PI * 2);
        t.fill();
        // wrap the blot so the tile repeats without seams
        t.beginPath();
        t.ellipse(x - 40, y, 3, 2, 0, 0, Math.PI * 2);
        t.fill();
      }
    list[team] = c.createPattern(cv, 'repeat');
  }
  return list[team] || CAMO[team][0];
}

const CAR_COLOURS = ['#b9b4a6', '#7d8a92', '#a33a2e', '#2f4e72', '#d8d2c0', '#4a4a48', '#8a6f3c'];

/** light from the north-west over a part, whichever way the unit faces */
function light(c: Ctx, worldAngle: number, half: number) {
  const ca = Math.cos(-worldAngle),
    sa = Math.sin(-worldAngle),
    lx = (ca * -1 - sa * -1) * 0.7071,
    ly = (sa * -1 + ca * -1) * 0.7071;
  const g = c.createLinearGradient(lx * half, ly * half, -lx * half, -ly * half);
  g.addColorStop(0, 'rgba(255,248,220,0.28)');
  g.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.3)');
  return g;
}

// ---------------------------------------------------------------- parts
/** a hull: a box with its front corners cut */
function hullPath(x0: number, x1: number, w: number, cut: number): Path2D {
  const p = new Path2D(),
    h = w / 2;
  p.moveTo(x0, -h);
  p.lineTo(x1 - cut, -h);
  p.lineTo(x1, -h + cut);
  p.lineTo(x1, h - cut);
  p.lineTo(x1 - cut, h);
  p.lineTo(x0, h);
  p.closePath();
  return p;
}
const pathCache = new Map<string, Path2D>();
function cached(key: string, make: () => Path2D): Path2D {
  let p = pathCache.get(key);
  if (!p) pathCache.set(key, (p = make()));
  return p;
}

function fillPart(
  c: Ctx,
  p: Path2D,
  paint: CanvasPattern | string,
  lit: CanvasGradient | null,
  edge = 'rgba(14,16,10,0.85)'
) {
  c.fillStyle = paint;
  c.fill(p);
  if (lit) {
    c.fillStyle = lit;
    c.fill(p);
  }
  c.lineWidth = 1;
  c.strokeStyle = edge;
  c.stroke(p);
}

/** two tracks along the hull, the tread marks moving while it drives */
function tracks(c: Ctx, x0: number, x1: number, w: number, tw: number, a: ArtCtx) {
  c.fillStyle = '#1f201b';
  c.fillRect(x0, -w / 2, x1 - x0, tw);
  c.fillRect(x0, w / 2 - tw, x1 - x0, tw);
  if (a.far) return;
  const step = 2.6,
    off = (a.phase / 3) * step;
  c.strokeStyle = 'rgba(90,92,80,0.8)';
  c.lineWidth = 0.8;
  c.beginPath();
  for (let x = x0 + off; x < x1; x += step) {
    c.moveTo(x, -w / 2);
    c.lineTo(x, -w / 2 + tw);
    c.moveTo(x, w / 2 - tw);
    c.lineTo(x, w / 2);
  }
  c.stroke();
}

/** wheels at these x positions, on both sides */
function wheels(c: Ctx, xs: number[], w: number, wr: number) {
  c.fillStyle = '#1c1d19';
  for (const x of xs)
    for (const s of [-1, 1]) {
      c.beginPath();
      c.ellipse(x, s * (w / 2 - wr * 0.35), wr, wr * 0.55, 0, 0, Math.PI * 2);
      c.fill();
    }
}

/** a gun barrel from (x0) forward `len`, `bw` thick, with a muzzle brake */
function barrel(c: Ctx, x0: number, len: number, bw: number, y = 0) {
  c.fillStyle = '#2b2d24';
  c.fillRect(x0, y - bw / 2, len, bw);
  c.fillStyle = '#1c1d18';
  c.fillRect(x0 + len - bw * 1.6, y - bw * 0.85, bw * 1.6, bw * 1.7);
}

/** the side's marking: a blue-and-yellow stripe for Ukraine, a red band for Russia */
function marking(c: Ctx, team: number, x: number, y: number, w: number, h: number) {
  if (team < 0) return;
  if (team === 0) {
    c.fillStyle = '#2f6fe0';
    c.fillRect(x - w / 2, y - h / 2, w, h / 2);
    c.fillStyle = '#ffd60a';
    c.fillRect(x - w / 2, y, w, h / 2);
  } else {
    c.fillStyle = '#d0202c';
    c.fillRect(x - w / 2, y - h / 2, w, h);
  }
  c.strokeStyle = 'rgba(10,10,8,0.7)';
  c.lineWidth = 0.6;
  c.strokeRect(x - w / 2, y - h / 2, w, h);
}

/** a round turret with the side's marking on its roof; the caller has turned to the turret's angle */
function roundTurret(c: Ctx, a: ArtCtx, rad: number, worldAngle: number, era = false) {
  const p = cached('tur' + Math.round(rad * 10), () => {
    const q = new Path2D();
    q.ellipse(0, 0, rad * 1.1, rad, 0, 0, Math.PI * 2);
    return q;
  });
  fillPart(c, p, a.camo, light(c, worldAngle, rad));
  if (a.far) return marking(c, a.team, -rad * 0.2, 0, rad * 0.7, rad * 0.5);
  if (era) {
    c.fillStyle = 'rgba(40,44,30,0.85)';
    for (let i = 0; i < 6; i++) {
      const t = -1.2 + i * 0.48;
      c.fillRect(Math.cos(t) * rad * 0.9 - 1.2, Math.sin(t) * rad * 0.9 - 1.2, 2.4, 2.4);
    }
  }
  // hatch
  c.fillStyle = 'rgba(20,22,16,0.8)';
  c.beginPath();
  c.arc(-rad * 0.35, -rad * 0.35, rad * 0.22, 0, Math.PI * 2);
  c.fill();
  marking(c, a.team, -rad * 0.45, rad * 0.3, rad * 0.55, rad * 0.4);
}

/** an anti-drone cage: a grid of bars over the turret */
function cage(c: Ctx, rad: number) {
  c.strokeStyle = 'rgba(30,32,26,0.85)';
  c.lineWidth = 0.7;
  c.beginPath();
  for (let k = -rad * 1.3; k <= rad * 1.3; k += rad * 0.45) {
    c.moveTo(k, -rad * 1.3);
    c.lineTo(k, rad * 1.3);
    c.moveTo(-rad * 1.3, k);
    c.lineTo(rad * 1.3, k);
  }
  c.stroke();
  c.strokeRect(-rad * 1.3, -rad * 1.3, rad * 2.6, rad * 2.6);
}

// ---------------------------------------------------------------- ground vehicles
/**
 * a model: the hull, and a turret that turns on its own about a pivot `pivot`·r ahead of the hull's centre; `live` is
 * drawn every frame over the turret (a radar that spins). Hull and turret are painted once into cached images.
 * `spin` draws an aircraft's rotors or propeller with the blades at `ang`: it is painted into the airframe's picture
 * at SPIN.steps blade positions, so a drone is one picture a frame (GZ-67)
 */
export interface Model {
  hull: Art;
  turret?: Art;
  pivot?: number;
  live?: Art;
  spin?: (c: Ctx, a: ArtCtx, ang: number) => void;
}

/**
 * the blades of rotors and propellers: they turn a radian every `rate` ms, and are painted at `steps` positions over
 * half a turn (a blade looks the same half a turn on). At 60 frames a second the live blades jumped about as far a
 * frame as one step, so the cached ones turn as they did (GZ-67)
 */
export const SPIN = { rate: 22, steps: 4 };

/** the common tracked vehicle: tracks and hull, a turret drawn by `top`, and an optional engine deck */
function tracked(L: number, W: number, cut: number, top: Art, deck?: Art, live?: Art): Model {
  return {
    hull: (c, a) => {
      const r = a.r,
        x0 = -L * r,
        x1 = L * r,
        w = W * r,
        tw = w * 0.24;
      tracks(c, x0, x1, w, tw, a);
      const p = hullPath(x0 + 1, x1 - 0.5, w - tw * 1.4, cut * r);
      fillPart(c, p, a.camo, light(c, 0, r));
      if (!a.far && deck) deck(c, a);
    },
    turret: top,
    live,
  };
}

/** engine deck grilles at the back of a hull */
function grilles(c: Ctx, x: number, w: number, n: number, gap: number) {
  c.strokeStyle = 'rgba(16,18,12,0.7)';
  c.lineWidth = 0.8;
  c.beginPath();
  for (let i = 0; i < n; i++) {
    c.moveTo(x + i * gap, -w / 2);
    c.lineTo(x + i * gap, w / 2);
  }
  c.stroke();
}

const tank = tracked(
  0.95,
  1.15,
  0.12,
  (c, a) => {
    const r = a.r;
    barrel(c, r * 0.3, r * 1.25, Math.max(1.6, r * 0.09));
    roundTurret(c, a, r * 0.42, 0, true);
    if (a.cages && !a.far) cage(c, r * 0.42);
  },
  (c, a) => grilles(c, -a.r * 0.85, a.r * 0.5, 5, a.r * 0.08)
);

const ifv = tracked(
  0.9,
  1.05,
  0.18,
  (c, a) => {
    const r = a.r;
    barrel(c, r * 0.15, r * 0.8, Math.max(1, r * 0.06));
    roundTurret(c, a, r * 0.3, 0);
    if (a.cages && !a.far) cage(c, r * 0.3);
  },
  (c, a) => {
    // the troop hatches at the back
    c.fillStyle = 'rgba(20,22,16,0.6)';
    c.fillRect(-a.r * 0.8, -a.r * 0.28, a.r * 0.32, a.r * 0.22);
    c.fillRect(-a.r * 0.8, a.r * 0.06, a.r * 0.32, a.r * 0.22);
  }
);

const aaGun = tracked(
  0.9,
  1.1,
  0.12,
  (c, a) => {
    const r = a.r;
    barrel(c, r * 0.1, r * 0.95, Math.max(1, r * 0.05), -r * 0.22);
    barrel(c, r * 0.1, r * 0.95, Math.max(1, r * 0.05), r * 0.22);
    fillPart(c, hullPath(-r * 0.42, r * 0.36, r * 0.62, r * 0.1), a.camo, light(c, 0, r * 0.5));
    marking(c, a.team, r * 0.1, 0, r * 0.25, r * 0.2);
  },
  undefined,
  (c, a) => {
    if (a.far) return;
    // the search radar turning on its mast while it is on
    const r = a.r,
      spin = a.u.mode === 'passive' ? 0 : a.now / 500;
    c.save();
    c.translate(-r * 0.25, 0);
    c.rotate(spin);
    c.fillStyle = '#3a3d33';
    c.fillRect(-r * 0.05, -r * 0.3, r * 0.1, r * 0.6);
    c.strokeStyle = 'rgba(200,200,180,0.6)';
    c.lineWidth = 0.8;
    c.strokeRect(-r * 0.05, -r * 0.3, r * 0.1, r * 0.6);
    c.restore();
  }
);

const howitzer = tracked(0.85, 1.05, 0.1, (c, a) => {
  const r = a.r;
  barrel(c, r * 0.3, r * 1.35, Math.max(1.6, r * 0.1));
  fillPart(c, hullPath(-r * 0.6, r * 0.42, r * 0.78, r * 0.12), a.camo, light(c, 0, r * 0.6));
  if (!a.far) {
    c.fillStyle = 'rgba(20,22,16,0.7)';
    c.beginPath();
    c.arc(-r * 0.3, -r * 0.2, r * 0.1, 0, Math.PI * 2);
    c.fill();
  }
  marking(c, a.team, -r * 0.35, r * 0.15, r * 0.3, r * 0.22);
});

const ugv = tracked(0.85, 1.0, 0.15, (c, a) => {
  const r = a.r;
  barrel(c, 0, r * 0.75, Math.max(0.9, r * 0.08));
  c.fillStyle = a.camo;
  c.beginPath();
  c.arc(0, 0, r * 0.24, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = 'rgba(14,16,10,0.85)';
  c.lineWidth = 0.8;
  c.stroke();
  marking(c, a.team, -r * 0.5, 0, r * 0.3, r * 0.22);
});

const relay = tracked(0.85, 1.0, 0.15, (c, a) => {
  const r = a.r;
  // the mast and its dish
  c.fillStyle = '#2a2c24';
  c.fillRect(-r * 0.05, -r * 0.05, r * 0.1, r * 0.1);
  c.strokeStyle = '#c9c4b0';
  c.lineWidth = 1;
  c.beginPath();
  c.arc(r * 0.15, 0, r * 0.32, -1.1, 1.1);
  c.stroke();
  marking(c, a.team, -r * 0.5, 0, r * 0.3, r * 0.22);
});

/** a wheeled truck: cab at the front, then whatever `bed` draws behind it */
function truckHull(bed: (c: Ctx, a: ArtCtx, x0: number, x1: number, w: number) => void, axles = 3): Art {
  return (c, a) => {
    const r = a.r,
      L = r * 1.05,
      w = r * 0.9,
      xs = axles === 3 ? [-L * 0.7, -L * 0.25, L * 0.6] : [-L * 0.6, L * 0.6];
    if (!a.far) wheels(c, xs, w * 1.12, r * 0.18);
    fillPart(c, hullPath(L * 0.35, L, w * 0.92, r * 0.12), a.camo, light(c, 0, r));
    if (!a.far) {
      c.fillStyle = 'rgba(120,150,170,0.75)';
      c.fillRect(L * 0.78, -w * 0.34, L * 0.1, w * 0.68);
    }
    bed(c, a, -L, L * 0.33, w);
  };
}
function bedPath(x0: number, x1: number, w: number) {
  const q = new Path2D();
  q.rect(x0, -w / 2, x1 - x0, w);
  return q;
}

const supplyTruck: Model = {
  hull: truckHull((c, a, x0, x1, w) => {
    // a canvas cover with its ribs
    fillPart(c, bedPath(x0, x1, w), a.team < 0 ? '#9a9278' : '#6e6a4c', light(c, 0, a.r));
    if (!a.far) {
      c.strokeStyle = 'rgba(20,20,14,0.45)';
      c.lineWidth = 0.8;
      c.beginPath();
      for (let x = x0 + 3; x < x1; x += 4) {
        c.moveTo(x, -w / 2);
        c.lineTo(x, w / 2);
      }
      c.stroke();
    }
    marking(c, a.team, (x0 + x1) / 2, 0, a.r * 0.3, a.r * 0.24);
  }),
};

const repairTruck: Model = {
  hull: truckHull((c, a, x0, x1, w) => {
    fillPart(c, bedPath(x0, x1, w), a.camo, light(c, 0, a.r));
    if (!a.far) {
      // the crane
      c.strokeStyle = '#d4a020';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(x0 + 2, 0);
      c.lineTo(x1 - 2, -w * 0.25);
      c.stroke();
      c.fillStyle = '#2a2a22';
      c.beginPath();
      c.arc(x0 + 3, 0, 1.6, 0, Math.PI * 2);
      c.fill();
    }
    marking(c, a.team, (x0 + x1) / 2, w * 0.25, a.r * 0.28, a.r * 0.2);
  }),
};

const jammer: Model = {
  hull: truckHull((c, a, x0, x1, w) => {
    fillPart(c, bedPath(x0, x1, w), a.camo, light(c, 0, a.r));
    if (!a.far) {
      // antenna masts
      c.strokeStyle = '#c9c4b0';
      c.lineWidth = 0.9;
      for (const [x, y] of [
        [x0 + 3, -w * 0.3],
        [x0 + 3, w * 0.3],
        [(x0 + x1) / 2, 0],
      ]) {
        c.beginPath();
        c.arc(x, y, 1.6, 0, Math.PI * 2);
        c.stroke();
      }
    }
    marking(c, a.team, (x0 + x1) / 2 + 3, w * 0.25, a.r * 0.28, a.r * 0.2);
  }),
};

const mlrs: Model = {
  hull: truckHull(() => undefined),
  pivot: -0.3,
  // the pod of rocket tubes turns toward its target
  turret: (c, a) => {
    const r = a.r;
    const p = new Path2D();
    p.rect(-r * 0.5, -r * 0.36, r * 0.95, r * 0.72);
    fillPart(c, p, a.camo, light(c, 0, r * 0.6));
    if (!a.far) {
      c.fillStyle = 'rgba(12,12,10,0.85)';
      for (let j = 0; j < 3; j++)
        for (let k = 0; k < 2; k++) {
          c.beginPath();
          c.arc(r * 0.38 - k * r * 0.16, -r * 0.24 + j * r * 0.24, r * 0.06, 0, Math.PI * 2);
          c.fill();
        }
    }
    marking(c, a.team, -r * 0.2, 0, r * 0.3, r * 0.22);
  },
};

const car: Model = {
  hull: (c, a) => {
    const r = a.r,
      L = r * 0.95,
      w = r * 0.85;
    const p = new Path2D();
    p.roundRect(-L, -w / 2, L * 2, w, r * 0.3);
    fillPart(c, p, CAR_COLOURS[a.u.id % CAR_COLOURS.length], light(c, 0, r));
    if (a.far) return;
    c.fillStyle = 'rgba(110,140,160,0.8)';
    c.fillRect(L * 0.25, -w * 0.34, L * 0.25, w * 0.68);
    c.fillRect(-L * 0.6, -w * 0.3, L * 0.2, w * 0.6);
    c.fillStyle = 'rgba(0,0,0,0.15)';
    c.fillRect(-L * 0.35, -w * 0.38, L * 0.6, w * 0.76);
  },
};

/** two or three motorbikes with their riders */
const moto: Model = {
  hull: (c, a) => {
    const r = a.r,
      bikes = [
        [r * 0.2, -r * 0.45],
        [-r * 0.35, r * 0.1],
        [r * 0.3, r * 0.55],
      ];
    for (const [x, y] of bikes) {
      c.save();
      c.translate(x, y);
      c.fillStyle = '#1c1d19';
      c.fillRect(-r * 0.42, -r * 0.07, r * 0.84, r * 0.14);
      c.fillStyle = a.camo;
      c.beginPath();
      c.ellipse(-r * 0.05, 0, r * 0.18, r * 0.15, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(14,16,10,0.85)';
      c.lineWidth = 0.7;
      c.stroke();
      c.fillStyle = a.team === 0 ? '#ffd60a' : a.team === 1 ? '#d0202c' : '#ddd';
      c.beginPath();
      c.arc(-r * 0.05, 0, r * 0.07, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  },
};

// ---------------------------------------------------------------- the table
const MODELS: Record<string, Model> = {
  tank,
  ifv,
  aa: aaGun,
  howitzer,
  ugv,
  relay,
  truck: supplyTruck,
  repairTruck,
  jammer,
  mlrs,
  civcar: car,
  moto,
};

/** the unit types drawn as real vehicles or aircraft */
export function hasArt(type: string): boolean {
  return !!MODELS[type];
}
export const ART_TYPES = (): string[] => Object.keys(MODELS);
/** add models for more types (the aircraft add theirs from their own module) */
export function addModels(more: Record<string, Model>) {
  Object.assign(MODELS, more);
}
export type { Art, ArtCtx };
export { camo, light, fillPart, marking, hullPath };

// ---------------------------------------------------------------- headings
/** the way each hull points, smoothed toward where it last moved; the game keeps only the gun's angle */
const hulls = new WeakMap<Unit, { x: number; y: number; a: number; moveT: number }>();
function hullOf(u: Unit, now: number): { a: number; moving: boolean } {
  let h = hulls.get(u);
  if (!h) {
    h = { x: u.x, y: u.y, a: u.angle, moveT: 0 };
    hulls.set(u, h);
  }
  const dx = u.x - h.x,
    dy = u.y - h.y,
    d = Math.hypot(dx, dy);
  if (d > 0.25) {
    const want = Math.atan2(dy, dx);
    let diff = want - h.a;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    h.a += diff * Math.min(1, 0.18 + d * 0.04);
    h.x = u.x;
    h.y = u.y;
    h.moveT = now;
  }
  return { a: h.a, moving: now - h.moveT < 250 };
}

// ---------------------------------------------------------------- the image cache
/**
 * hulls and turrets painted once per type, side, size, zoom step and detail into small canvases, at most 32 million
 * pixels together; painting waits its turn within the frame's budget, another step standing in (GZ-64)
 */
const sprites = new Pictures(32e6);
const TAU = Math.PI * 2;

/** how far each aircraft is banked, from how fast its heading turned since it was last drawn (drawing only) */
const banks = new Map<number, { a: number; t: number; b: number }>();
function bankOf(u: Unit, now: number): number {
  const k = banks.get(u.id);
  if (!k) {
    banks.set(u.id, { a: u.angle, t: now, b: 0 });
    if (banks.size > 400) banks.clear();
    return 0;
  }
  const dt = Math.max(1, now - k.t) / 1000;
  let da = u.angle - k.a;
  while (da > Math.PI) da -= TAU;
  while (da < -Math.PI) da += TAU;
  const want = Math.min(0.4, Math.abs(da / dt) * 0.22);
  k.b += (want - k.b) * Math.min(1, dt * 6);
  k.a = u.angle;
  k.t = now;
  return k.b;
}
/**
 * paint a hull's light over itself: the side facing the north-west sun brighter, the far side darker. `a` is the hull's
 * heading, so the light is turned into the hull's own frame
 */
function shadeFromNorthWest(s: Ctx, half: number, a: number) {
  const lx = -Math.SQRT1_2,
    ly = -Math.SQRT1_2,
    x = lx * Math.cos(-a) - ly * Math.sin(-a),
    y = lx * Math.sin(-a) + ly * Math.cos(-a);
  const g = s.createLinearGradient(x * half * 0.7, y * half * 0.7, -x * half * 0.7, -y * half * 0.7);
  g.addColorStop(0, 'rgba(255,248,224,0.26)');
  g.addColorStop(0.45, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.3)');
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = g;
  s.fillRect(-half - 1, -half - 1, half * 2 + 2, half * 2 + 2);
}

/**
 * the pixels a cached sprite is painted at per world unit: the zoom it is seen at times the screen's pixel ratio, half
 * as many again on High (painted finer than it is shown, so edges and small parts stay crisp when it is scaled down
 * and turned), in half steps, and never past 1024 pixels across
 */
export function artScale(zoom: number, dpr: number, half: number): number {
  const want = Math.min(8, Math.max(0.5, Math.ceil(zoom * dpr * (GFX.high ? 1.5 : 1) * 2) / 2));
  return Math.max(0.5, Math.min(want, Math.floor((1024 / (half * 2 + 2)) * 2) / 2));
}

/** a canvas `half`·2 world units across at `scale`, its origin in the middle, painted by `paint` */
function canvasFor(half: number, scale: number, paint: (c: Ctx) => void) {
  return () => {
    const px = Math.ceil(half * 2 * scale) + 2;
    const cv = document.createElement('canvas');
    cv.width = cv.height = px;
    const c = cv.getContext('2d')!;
    c.translate(px / 2, px / 2);
    c.scale(scale, scale);
    paint(c);
    return cv;
  };
}

/** the sprite `key` at `scale` (or, while it waits to be painted, at the nearest step painted), and the step it has */
function sprite(key: string, half: number, scale: number, paint: (c: Ctx) => void) {
  const got = sprites.get(key, scale, canvasFor(half, scale, paint))!;
  return { cv: got.cv!, half, scale: got.step };
}

/** the same, or undefined while the frame's painting budget is spent and no step of it has been painted yet */
function spriteIfRoom(key: string, half: number, scale: number, paint: (c: Ctx) => void) {
  const got = sprites.get(key, scale, canvasFor(half, scale, paint), 'skip');
  return got && { cv: got.cv!, half, scale: got.step };
}

/** draw a sprite centred on the origin at its world size */
function put(c: Ctx, s: { cv: HTMLCanvasElement; half: number; scale: number }) {
  c.drawImage(s.cv, -s.half - 1 / s.scale, -s.half - 1 / s.scale, s.half * 2 + 2 / s.scale, s.half * 2 + 2 / s.scale);
}

/**
 * draw a unit as its real vehicle, at the current origin (the caller has translated to the unit): its side's ring,
 * its hull turned to its heading, its turret to the game's angle
 */
export function drawVehicle(c: Ctx, u: Unit, r: number, now: number, zoom: number, air: boolean, dpr = 1) {
  const model = MODELS[u.type];
  if (!model) return;
  const far = zoom < 0.6,
    team = u.team,
    hull = air ? { a: u.angle, moving: true } : hullOf(u, now),
    cages = team >= 0 && VEH.cages[team];
  // the side's ring under a ground vehicle, in the side's bright colour with a tint of it inside (GZ-68)
  if (!air && team >= 0) {
    const L = TROOP_LOOK.vehicleRing,
      rr = r * (far ? 1.3 : 1.05);
    c.save();
    c.beginPath();
    c.ellipse(0, 0, rr, rr * 0.85, 0, 0, Math.PI * 2);
    c.globalAlpha = TROOP_LOOK.tint;
    c.fillStyle = TEAMS[team].bright;
    c.fill();
    c.globalAlpha = L.alpha;
    c.strokeStyle = TEAMS[team].bright;
    c.lineWidth = far ? L.width + 0.8 : L.width;
    c.stroke();
    c.restore();
  }
  // an aircraft: a thin ring in its side's colour
  if (air && team >= 0) {
    c.save();
    c.globalAlpha = TROOP_LOOK.airRing.alpha;
    c.strokeStyle = TEAMS[team].bright;
    c.lineWidth = far ? 2 : TROOP_LOOK.airRing.width;
    c.beginPath();
    c.arc(0, 0, r * 1.15, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }
  // painted at the zoom it is seen at, in steps, so it stays sharp without repainting every frame
  const half = r * 1.6;
  const scale = artScale(zoom, dpr, half),
    phase = !far && hull.moving && !air ? Math.floor(now / 60) % 3 : 0,
    colour = u.type === 'civcar' ? u.id % CAR_COLOURS.length : 0,
    base = u.type + '|' + team + '|' + Math.round(r) + '|' + (far ? 'f' : 'n') + '|' + colour;
  const a: ArtCtx = { u, r, team, turret: 0, moving: hull.moving, now, far, camo: '#000', phase, cages };
  // a little roundness: the hull lit from the north-west whichever way it faces, from one of eight cached lightings
  const rich = GFX.high && !far,
    q = Math.round(((hull.a % TAU) + TAU) % TAU / (TAU / 8)) % 8,
    paintHull = (s: Ctx) => model.hull(s, { ...a, camo: camo(s, team) }),
    lit = () =>
      sprite(base + '|L' + q, half, scale, s => {
        paintHull(s);
        shadeFromNorthWest(s, half, (q * TAU) / 8);
      });
  // an aircraft with rotors or a propeller: the airframe, its lighting and its blades in one picture, at the blade
  // position this frame shows; drawn the old way, piece by piece, while its picture waits for the painting budget
  let whole: ReturnType<typeof spriteIfRoom>;
  if (model.spin) {
    const turn = (((now / SPIN.rate + u.id) % Math.PI) + Math.PI) % Math.PI,
      k = Math.min(SPIN.steps - 1, Math.floor(turn / (Math.PI / SPIN.steps)));
    whole = spriteIfRoom(base + '|S' + (rich ? q : '-') + k, half, scale, s => {
      paintHull(s);
      if (rich) put(s, lit());
      model.spin!(s, a, (k * Math.PI) / SPIN.steps);
    });
  }
  c.save();
  c.rotate(hull.a);
  if (!air && hull.moving && !far) {
    // driving: the hull rocks a little on its suspension
    c.rotate(Math.sin(now / 150 + u.id) * 0.018);
    c.translate(Math.sin(now / 95 + u.id * 2) * r * 0.025, 0);
  }
  if (air && !far) {
    // banking into a turn: the wings foreshorten across the heading
    const b = bankOf(u, now);
    if (b > 0.01) c.scale(1, 1 - b);
  }
  if (whole) put(c, whole);
  else {
    // plain smoothing: the picture is painted half as fine again as it is shown, so the browser's costly filter for
    // shrinking (which stayed on the canvas for everything after it) bought nothing but frame time (GZ-62)
    put(c, sprite(base + '|h' + phase, half, scale, paintHull));
    if (rich) put(c, lit());
  }
  // damage on the hull: scorches below 75% health, more and a broken track below 50%, fire below 25%
  if (!air && !far) hullDamage(c, u, r, now);
  // a tank ploughing: a dozer blade across its front
  if (u.mode === 'plow') {
    const bx = r * 1.0,
      bw = r * 0.62;
    c.fillStyle = '#3b3d36';
    c.fillRect(bx, -bw, r * 0.14, bw * 2);
    c.fillStyle = '#8a8a80';
    c.fillRect(bx + r * 0.1, -bw, r * 0.05, bw * 2);
    c.fillStyle = '#2a2b26';
    for (let k = -bw; k < bw; k += r * 0.16) c.fillRect(bx + r * 0.14, k, r * 0.06, r * 0.08);
  }
  const spinLive = !!model.spin && !whole;
  if (model.turret || model.live || spinLive) {
    c.translate((model.pivot || 0) * r, 0);
    c.rotate(u.angle - hull.a);
    if (model.turret && rich) {
      // the turret stands above the hull: its shadow falls on the deck to the south-east
      const sh = sprite(base + '|ts' + (cages ? 'c' : ''), half, scale, s => {
        model.turret!(s, { ...a, camo: camo(s, team) });
        s.globalCompositeOperation = 'source-in';
        s.fillStyle = '#000';
        s.fillRect(-half - 1, -half - 1, half * 2 + 2, half * 2 + 2);
      });
      const wx = r * 0.1,
        wy = r * 0.15,
        ca = Math.cos(-u.angle),
        sa = Math.sin(-u.angle);
      c.globalAlpha = 0.35;
      c.drawImage(
        sh.cv,
        wx * ca - wy * sa - half - 1 / sh.scale,
        wx * sa + wy * ca - half - 1 / sh.scale,
        half * 2 + 2 / sh.scale,
        half * 2 + 2 / sh.scale
      );
      c.globalAlpha = 1;
    }
    // a gun that just fired: the barrel runs back and returns
    const since = (u.def.rof || 1) - (u.cool || 0);
    if (!air && u.target && since >= 0 && since < 0.3 && u.def.dmg > 0) c.translate(-(1 - since / 0.3) * r * 0.14, 0);
    if (model.turret) {
      const ts = sprite(base + '|t' + (cages ? 'c' : ''), half, scale, s =>
        model.turret!(s, { ...a, camo: camo(s, team) })
      );
      c.drawImage(ts.cv, -half - 1 / ts.scale, -half - 1 / ts.scale, half * 2 + 2 / ts.scale, half * 2 + 2 / ts.scale);
    }
    if (spinLive) model.spin!(c, a, now / SPIN.rate + u.id);
    if (model.live) model.live(c, a);
  }
  c.restore();
  // smoke rising from a damaged vehicle: a wisp below 75%, steady grey below 50%, thick black below 25%
  const k = u.hp / u.def.hp;
  if (GFX.high && !air && k < DAMAGE.light) {
    const heavy = k < DAMAGE.heavy,
      mid = k < DAMAGE.mid,
      n = heavy ? 6 : mid ? 4 : 2;
    c.save();
    for (let i = 0; i < n; i++) {
      const ph = (now / (heavy ? 1400 : 1900) + i / n + u.id * 0.17) % 1;
      c.globalAlpha = (1 - ph) * (heavy ? 0.6 : mid ? 0.42 : 0.25);
      c.fillStyle = heavy ? '#1f1d1b' : mid ? '#4a4742' : '#8a867c';
      c.beginPath();
      c.arc(
        ph * 10 + Math.sin(now / 500 + i) * 2,
        -ph * r * (heavy ? 2.6 : 2),
        r * ((heavy ? 0.26 : 0.18) + ph * 0.4),
        0,
        Math.PI * 2
      );
      c.fill();
    }
    c.restore();
  }
}

/** the health below which a vehicle shows light, middling and heavy damage */
export const DAMAGE = { light: 0.75, mid: 0.5, heavy: 0.25 };

/** a fixed fraction from a unit's id and a slot: where its scorches are, the same every frame */
function frac(id: number, k: number): number {
  const x = Math.sin(id * 91.7 + k * 13.3) * 43758.5453;
  return x - Math.floor(x);
}

/** burns, scratches, a broken track and fire, drawn on the hull in the hull's own frame */
function hullDamage(c: Ctx, u: Unit, r: number, now: number) {
  const k = u.hp / u.def.hp;
  if (k >= DAMAGE.light) return;
  const mid = k < DAMAGE.mid,
    heavy = k < DAMAGE.heavy,
    marks = heavy ? 7 : mid ? 5 : 3;
  c.save();
  // scorch marks and shell scrapes
  for (let i = 0; i < marks; i++) {
    const x = (frac(u.id, i) - 0.5) * r * 1.6,
      y = (frac(u.id, i + 20) - 0.5) * r * 0.9,
      s = r * (0.1 + frac(u.id, i + 40) * 0.14);
    c.fillStyle = 'rgba(18,14,10,' + (heavy ? 0.75 : 0.55) + ')';
    c.beginPath();
    c.ellipse(x, y, s * 1.4, s, frac(u.id, i + 60) * 3, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(190,180,160,0.5)';
    c.fillRect(x - s * 0.5, y - 0.4, s, 0.8);
  }
  if (mid) {
    // a track torn: a gap and loose links on one side
    const side = frac(u.id, 80) < 0.5 ? -1 : 1,
      x0 = (frac(u.id, 81) - 0.5) * r;
    c.fillStyle = 'rgba(70,64,52,0.95)';
    c.fillRect(x0, side * r * 0.5 - r * 0.07, r * 0.3, r * 0.14);
    c.fillStyle = '#1f201b';
    c.fillRect(x0 + r * 0.34, side * r * 0.62, r * 0.12, r * 0.06);
  }
  if (heavy) {
    // the whole hull blackened, and fire on the engine deck
    c.fillStyle = 'rgba(10,8,6,0.28)';
    c.fillRect(-r * 0.95, -r * 0.5, r * 1.9, r);
    for (let i = 0; i < 2; i++) {
      const fx = -r * (0.55 + i * 0.2),
        fy = (i ? 0.15 : -0.12) * r,
        fr = r * (0.2 + 0.05 * Math.sin(now / 80 + i * 2 + u.id));
      const fl = c.createRadialGradient(fx, fy, 0, fx, fy, fr);
      fl.addColorStop(0, 'rgba(255,240,170,0.95)');
      fl.addColorStop(0.45, 'rgba(255,140,40,0.85)');
      fl.addColorStop(1, 'rgba(200,40,10,0)');
      c.fillStyle = fl;
      c.beginPath();
      c.arc(fx, fy, fr, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.restore();
}
