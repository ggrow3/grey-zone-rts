// Life on quiet ground, for the drawing only: deer at the edges of the woods, hares in the open fields, cattle by the
// farms, and in the villages smoke from the chimneys and lit windows at night. All of it comes only where the
// fighting has not been for a while (render/calm.ts) and goes when war comes: animals bolt from troops close by,
// seen or not (a herd breaking from a quiet wood is the tell that someone is there), and from blasts and shots.
//
// Where and when is hashed from fixed numbers and the game clock, never a random source, so it is the same on every
// screen watching the same game. It reads the game and never changes it.
import type { Game } from '../sim';
import type { Calm } from './calm';
import { troopsNear } from './calm';
import { W, H_LAND, px } from '../map';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/**
 * how quiet the ground must be, and what drives the life away. `quietR`/`quiet`: no fighting within quietR for
 * `quiet` seconds before anything comes; `troopR`: soldiers or vehicles this close send it off; `fightR`: fighting
 * this close sends it off; `window`: seconds each "is anything here" roll lasts; `share`: how many slots are filled
 * in a window; `away`: once driven off, seconds before it may come back; `minZoom`: drawn only zoomed in this far.
 */
export const LIFE = {
  birds: { pad: 300, quiet: 45 },
  deer: { quietR: 500, quiet: 60, troopR: 300, fightR: 600, window: 120, share: 0.45, away: 0, fleeT: 1.5, minZoom: 0.55 },
  hares: { quietR: 400, quiet: 45, troopR: 200, fightR: 400, window: 120, share: 0.25, away: 0, fleeT: 2, minZoom: 0.8 },
  cattle: { quietR: 500, quiet: 90, troopR: 250, fightR: 500, window: 600, share: 0.7, away: 180, fleeT: 2.5, minZoom: 0.55 },
  village: { r: 400, quiet: 180 },
  /** woods smaller than this get no deer; a field cell for hares, in world units */
  minWood: 25,
  hareCell: 600,
  /** seconds to walk out of cover, and to wander off at the end of a window */
  arriveT: 3,
  leaveT: 3,
} as const;

interface Cfg {
  quietR: number;
  quiet: number;
  troopR: number;
  fightR: number;
  window: number;
  share: number;
  away: number;
  fleeT: number;
  minZoom: number;
}

/** a number in [0, 1) from up to three whole numbers, the same every time */
export function hash(a: number, b = 0, c = 0): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export type HerdKind = 'deer' | 'hare' | 'cattle';
export type HerdState = 'arrive' | 'graze' | 'flee' | 'leave' | 'gone';
export interface Herd {
  kind: HerdKind;
  /** the slot's number, for the hashes that place each animal */
  id: number;
  x: number;
  y: number;
  /** which way the animals face (deer: out of the wood) */
  ang: number;
  /** which way they run when driven off (deer: into the wood) */
  away: number;
  n: number;
  state: HerdState;
  /** game time the state began */
  t0: number;
  /** the window it was last placed or kept for */
  w: number;
  goneAt: number;
}

/** the places a herd may be, worked out once per game */
interface Slots {
  woods: { x: number; y: number; r: number }[];
  fields: { x: number; y: number }[];
  farms: { x: number; y: number; r: number }[];
}

/** a village: where its chimneys and lit windows are */
export interface Village {
  x: number;
  y: number;
  r: number;
  chimneys: { x: number; y: number }[];
  windows: { x: number; y: number }[];
}

const villagesOf = new WeakMap<object, Village[]>();
/** the towns and villages that keep a household life: every place on the map but the big cities */
export function villages(g: Game): Village[] {
  let list = villagesOf.get(g.map);
  if (list) return list;
  list = [];
  g.map.places.forEach(([, la, lo, size0], i) => {
    if (size0 > 18) return;
    const c = g.map.geo(la, lo),
      r = px(size0);
    const spot = (j: number, salt: number, k0: number, k1: number) => {
      const a = hash(i, j, salt) * TAU,
        d = r * (k0 + (k1 - k0) * hash(i, j, salt + 1));
      return { x: c.x + Math.cos(a) * d * 1.15, y: c.y + Math.sin(a) * d };
    };
    const nc = 1 + Math.floor(hash(i, 0, 11) * 3),
      nw = 3 + Math.floor(hash(i, 0, 12) * 4);
    list!.push({
      x: c.x,
      y: c.y,
      r,
      chimneys: Array.from({ length: nc }, (_, j) => spot(j, 20, 0.1, 0.55)),
      windows: Array.from({ length: nw }, (_, j) => spot(j, 30, 0.15, 0.8)),
    });
  });
  villagesOf.set(g.map, list);
  return list;
}

/** a village nobody has fought near for three minutes keeps its fires lit and its windows bright */
export const villageQuiet = (calm: Calm, v: Village, now: number) => calm.quietFor(v.x, v.y, LIFE.village.r, now) >= LIFE.village.quiet;

/** is this window lit now? each goes on and off on its own five-minute rhythm through the night */
export const windowLit = (vi: number, j: number, now: number) => hash(vi, j, 40 + Math.floor(now / 300 + hash(vi, j, 41))) < 0.7;

/** may a flock cross a view this big now? only if the view and the ground around it have been quiet */
export const birdsMayCross = (calm: Calm, x0: number, y0: number, x1: number, y1: number, now: number) =>
  calm.quietRect(x0 - LIFE.birds.pad, y0 - LIFE.birds.pad, x1 + LIFE.birds.pad, y1 + LIFE.birds.pad, now) >= LIFE.birds.quiet;

/** open ground a beast may stand on: in the land, not in water, not in a wood or a town, clear of the rivers */
function openGround(g: Game, x: number, y: number) {
  const T = g.terrain;
  return y > 20 && y < H_LAND - 20 && x > 20 && !T.inWater(x, y) && T.coverOf(x, y) === 'open' && T.riverDist(x, y) > 50;
}

/** the herds on the map and what each is doing; `update` moves them on, `shown` lists the ones to draw */
export class Life {
  herds = new Map<string, Herd>();
  private slots: Slots;
  private stepAt = -1;

  constructor(g: Game) {
    const T = g.terrain;
    const woods = T.forestPx.filter(f => f.r >= LIFE.minWood);
    const fields: { x: number; y: number }[] = [];
    const C = LIFE.hareCell;
    for (let y = C / 2; y < H_LAND; y += C) for (let x = C / 2; x < W; x += C) fields.push({ x, y });
    const farms: { x: number; y: number; r: number }[] = [];
    for (const d of g.depots) if (d.isRes && d.kind === 'wheat') farms.push({ x: d.x, y: d.y, r: 40 });
    for (const [, la, lo, size0] of g.map.places)
      if (size0 <= 10) {
        const c = g.map.geo(la, lo);
        farms.push({ x: c.x, y: c.y, r: px(size0) * 1.2 });
      }
    this.slots = { woods, fields, farms };
  }

  /** move the herds on: every quarter second of game time, every slot on the map, in view or not */
  update(g: Game, calm: Calm, now: number) {
    const step = Math.floor(now * 4);
    if (step === this.stepAt) return;
    this.stepAt = step;
    const night = g.isNight();
    this.slots.woods.forEach((f, i) =>
      this.step(g, calm, now, night, 'deer', i, LIFE.deer, w => {
        const a = hash(i, w, 1) * TAU,
          nx = Math.cos(a) / 1.3,
          ny = Math.sin(a),
          nl = Math.hypot(nx, ny),
          ex = f.x + Math.cos(a) * f.r * 1.3,
          ey = f.y + Math.sin(a) * f.r,
          x = ex + (nx / nl) * 16,
          y = ey + (ny / nl) * 16;
        if (!(y > 20 && y < H_LAND - 20) || g.terrain.inWater(x, y) || g.terrain.coverOf(x, y) === 'urban') return null;
        const out = Math.atan2(ny, nx);
        return { x, y, ang: out, away: out + Math.PI, n: 2 + Math.floor(hash(i, w, 2) * 3) };
      }),
    );
    this.slots.fields.forEach((c, i) =>
      this.step(g, calm, now, night, 'hare', i, LIFE.hares, w => {
        const x = c.x + (hash(i, w, 3) - 0.5) * LIFE.hareCell * 0.8,
          y = c.y + (hash(i, w, 4) - 0.5) * LIFE.hareCell * 0.8;
        if (!openGround(g, x, y) || g.structs.some(s => !s.dead && Math.abs(s.x - x) < 80 && Math.abs(s.y - y) < 80)) return null;
        const ang = hash(i, w, 5) * TAU;
        return { x, y, ang, away: ang, n: 1 + Math.floor(hash(i, w, 6) * 2) };
      }),
    );
    this.slots.farms.forEach((f, i) =>
      this.step(g, calm, now, night, 'cattle', i, LIFE.cattle, w => {
        for (let k = 0; k < 4; k++) {
          const a = hash(i, w, 7 + k) * TAU,
            d = f.r + 40 + hash(i, w, 12 + k) * 40,
            x = f.x + Math.cos(a) * d,
            y = f.y + Math.sin(a) * d;
          if (!openGround(g, x, y) || g.structs.some(s => !s.dead && Math.hypot(s.x - x, s.y - y) < s.r + 30)) continue;
          return { x, y, ang: hash(i, w, 20) * TAU, away: a, n: 3 + Math.floor(hash(i, w, 21) * 4) };
        }
        return null;
      }),
    );
  }

  /** one slot: come when it is quiet and the window's roll says so; bolt from troops or fighting; wander off at the end */
  private step(
    g: Game,
    calm: Calm,
    now: number,
    night: boolean,
    kind: HerdKind,
    id: number,
    cfg: Cfg,
    place: (w: number) => { x: number; y: number; ang: number; away: number; n: number } | null,
  ) {
    const key = kind + id,
      salt = kind === 'deer' ? 50 : kind === 'hare' ? 60 : 70,
      w = Math.floor(now / cfg.window),
      rolled = (ww: number) => hash(id, ww, salt) < cfg.share;
    let h = this.herds.get(key);
    if (h && (h.state === 'flee' || h.state === 'leave') && now - h.t0 >= (h.state === 'flee' ? cfg.fleeT : LIFE.leaveT)) {
      h.state = 'gone';
      h.goneAt = now;
    }
    if (h && (h.state === 'arrive' || h.state === 'graze')) {
      if (h.state === 'arrive' && now - h.t0 >= LIFE.arriveT) h.state = 'graze';
      if (troopsNear(g, h.x, h.y, cfg.troopR) || calm.quietFor(h.x, h.y, cfg.fightR, now) < 2) {
        h.state = 'flee';
        h.t0 = now;
        // hares and cattle run from the nearest trouble when there is one to run from
        if (kind !== 'deer') h.away = awayFrom(g, h, cfg.troopR, h.away);
      } else if (h.w !== w) {
        if (rolled(w) && !night) h.w = w;
        else {
          h.state = 'leave';
          h.t0 = now;
        }
      }
      return;
    }
    if (h && h.state !== 'gone') return;
    if (h && (h.w === w || now - h.goneAt < cfg.away)) return;
    if (night || !rolled(w)) return;
    const p = place(w);
    if (!p) return;
    if (calm.quietFor(p.x, p.y, cfg.quietR, now) < cfg.quiet || troopsNear(g, p.x, p.y, cfg.troopR * 1.3)) return;
    // at the very start of a battle the herds are already out
    this.herds.set(key, { kind, id, ...p, state: now < 1 ? 'graze' : 'arrive', t0: now, w, goneAt: -1e9 });
  }

  /** the herds to draw */
  shown(): Herd[] {
    const out: Herd[] = [];
    for (const h of this.herds.values()) if (h.state !== 'gone') out.push(h);
    return out;
  }
}

/** the way away from the nearest soldier or vehicle within reach, or the given way if there is none */
function awayFrom(g: Game, h: Herd, r: number, dflt: number): number {
  let best = r * r,
    ang = dflt;
  for (const u of g.units) {
    if (u.dead || u.def.air || u.def.civ || u.aboard || (u.team !== 0 && u.team !== 1)) continue;
    const dx = h.x - u.x,
      dy = h.y - u.y,
      d2 = dx * dx + dy * dy;
    if (d2 < best) {
      best = d2;
      ang = Math.atan2(dy, dx);
    }
  }
  return ang;
}

// ================================================================== drawing

/** one animal's place, heading and look this frame */
interface Pose {
  x: number;
  y: number;
  ang: number;
  a: number;
  moving: boolean;
  /** the stride, for the legs */
  phase: number;
  headDown: boolean;
  running: boolean;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

function pose(h: Herd, j: number, now: number): Pose {
  const spread = h.kind === 'cattle' ? 26 : h.kind === 'deer' ? 13 : 9,
    ox = (hash(h.id, j, 80) - 0.5) * spread * 2,
    oy = (hash(h.id, j, 81) - 0.5) * spread * 2,
    turn = (hash(h.id, j, 82) - 0.5) * 2.4,
    dt = now - h.t0;
  let x = h.x + ox,
    y = h.y + oy,
    ang = h.ang + turn,
    a = 1,
    moving = false,
    running = false,
    headDown = Math.sin(now * 0.5 + j * 2.1 + h.id) < 0.55,
    phase = now * 6 + j;
  if (h.state === 'arrive') {
    // out of the trees (or in from the edge of the field) along the way it faces
    const k = clamp01(dt / LIFE.arriveT),
      back = (1 - k) * (h.kind === 'deer' ? 34 : 20);
    x -= Math.cos(h.ang) * back;
    y -= Math.sin(h.ang) * back;
    ang = h.ang + turn * k * 0.5;
    a = clamp01(k * 2.5);
    moving = k < 1;
    headDown = false;
  } else if (h.state === 'graze') {
    // a slow drift as they feed, heads mostly down
    const d = Math.sin(now * 0.07 + j * 1.7) * 3;
    x += Math.cos(ang) * d;
    y += Math.sin(ang) * d;
    ang += Math.sin(now * 0.05 + j) * 0.35;
  } else {
    const flee = h.state === 'flee',
      T = flee ? (h.kind === 'deer' ? LIFE.deer.fleeT : h.kind === 'hare' ? LIFE.hares.fleeT : LIFE.cattle.fleeT) : LIFE.leaveT,
      k = clamp01(dt / T),
      speed = !flee ? 14 : h.kind === 'deer' ? 90 : h.kind === 'hare' ? 70 : 28,
      run = speed * T * k,
      across = h.kind === 'hare' && flee ? Math.sin(k * 16 + j) * 9 : (hash(h.id, j, 83) - 0.5) * 10 * k;
    ang = h.away + (h.kind === 'hare' && flee ? Math.cos(k * 16 + j) * 0.7 : (hash(h.id, j, 84) - 0.5) * 0.4);
    x += Math.cos(h.away) * run - Math.sin(h.away) * across;
    y += Math.sin(h.away) * run + Math.cos(h.away) * across;
    a = 1 - clamp01((k - 0.45) / 0.55);
    moving = true;
    running = flee;
    headDown = false;
    phase = now * (flee ? 16 : 6) + j;
  }
  return { x, y, ang, a, moving, phase, headDown, running };
}

/** the herds in view, drawn under the units */
export function drawLife(c: Ctx, herds: Herd[], now: number, zoom: number, seen: (x: number, y: number, r: number) => boolean) {
  c.save();
  for (const h of herds) {
    const minZ = h.kind === 'deer' ? LIFE.deer.minZoom : h.kind === 'hare' ? LIFE.hares.minZoom : LIFE.cattle.minZoom;
    if (zoom < minZ || !seen(h.x, h.y, 160)) continue;
    for (let j = 0; j < h.n; j++) {
      const p = pose(h, j, now);
      if (p.a <= 0.01) continue;
      c.globalAlpha = p.a;
      // the shadow falls to the south-east whichever way the beast faces
      const [sl, sw, sx, sy] = SHADOW[h.kind];
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.beginPath();
      c.ellipse(p.x + sx, p.y + sy, sl, sw, p.ang, 0, TAU);
      c.fill();
      c.translate(p.x, p.y);
      c.rotate(p.ang);
      if (h.kind === 'deer') deer(c, p, j === 0 && hash(h.id, h.w, 85) < 0.5);
      else if (h.kind === 'hare') hare(c, p, now, j);
      else cow(c, p, hash(h.id, j, 86) < 0.45);
      c.rotate(-p.ang);
      c.translate(-p.x, -p.y);
    }
  }
  c.restore();
}

/** each kind's shadow: half length, half width, and how far it falls east and south */
const SHADOW: Record<HerdKind, [number, number, number, number]> = {
  deer: [5.6, 2.3, 1.6, 2.2],
  hare: [2.4, 1.3, 0.8, 1.1],
  cattle: [6.8, 3.2, 2, 2.6],
};

function ellipse(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fill();
}

/** four legs reaching out and back as the beast walks or runs; none drawn while it stands */
function legs(c: Ctx, p: Pose, front: number, back: number, side: number, len: number, col: string) {
  if (!p.moving) return;
  c.strokeStyle = col;
  c.lineWidth = 0.7;
  c.beginPath();
  const s = Math.sin(p.phase) * len * (p.running ? 1.4 : 0.8);
  for (const [lx, sw] of [
    [front, s],
    [back, -s],
  ] as const)
    for (const sd of [-1, 1]) {
      const swing = sd < 0 ? sw : -sw;
      c.moveTo(lx, sd * side);
      c.lineTo(lx + swing, sd * (side + 0.9));
    }
  c.stroke();
}

/** a roe deer from above: a slim brown body, a white rump that flashes when it runs, a neck and head, a buck's antlers */
function deer(c: Ctx, p: Pose, buck: boolean) {
  legs(c, p, 3, -3, 1.4, 1.6, '#4a3520');
  ellipse(c, 0, 0, 5, 2.1, '#8a6440');
  ellipse(c, 0.3, 0, 3.8, 0.8, '#6c4b2e');
  ellipse(c, -4.5, 0, p.running ? 1.6 : 1.1, p.running ? 1.4 : 1, '#ece5d4');
  const hx = p.headDown ? 6.3 : 7.2;
  c.strokeStyle = '#7a5838';
  c.lineWidth = 1.3;
  c.beginPath();
  c.moveTo(4, 0);
  c.lineTo(hx - 0.8, 0);
  c.stroke();
  ellipse(c, hx, 0, 1.6, 1.0, '#7d5a3a');
  // ears
  ellipse(c, hx - 0.9, -0.9, 0.5, 0.35, '#5e432a');
  ellipse(c, hx - 0.9, 0.9, 0.5, 0.35, '#5e432a');
  if (buck) {
    c.strokeStyle = '#d8ccb0';
    c.lineWidth = 0.45;
    c.beginPath();
    for (const s of [-1, 1]) {
      c.moveTo(hx - 0.3, s * 0.5);
      c.lineTo(hx - 1.6, s * 1.9);
      c.moveTo(hx - 1, s * 1.2);
      c.lineTo(hx - 0.4, s * 2.1);
    }
    c.stroke();
  }
}

/** a brown hare: a crouched body and long ears that twitch; a white scut when it runs */
function hare(c: Ctx, p: Pose, now: number, j: number) {
  ellipse(c, 0, 0, 2.2, 1.3, '#9b8460');
  ellipse(c, 2.1, 0, 0.95, 0.8, '#8d7653');
  const tw = p.running ? -0.2 : Math.max(0, Math.sin(now * 3.1 + j * 5)) * 0.5;
  c.strokeStyle = '#6f5c3e';
  c.lineWidth = 0.5;
  c.beginPath();
  c.moveTo(2, -0.3);
  c.lineTo(0.4, -0.9 - tw);
  c.moveTo(2, 0.3);
  c.lineTo(0.4, 0.9 + tw * 0.6);
  c.stroke();
  if (p.running) ellipse(c, -2.1, 0, 0.7, 0.6, '#f2ede2');
}

/** a cow from above: a broad body, brown or black with white patches, the head low as it grazes */
function cow(c: Ctx, p: Pose, pied: boolean) {
  legs(c, p, 4, -4, 2.4, 1.2, '#2b2420');
  ellipse(c, 0, 0, 6.5, 3, pied ? '#2a2724' : '#6b4a32');
  if (pied) {
    ellipse(c, -2.2, -0.8, 2, 1.3, '#ece6da');
    ellipse(c, 2, 1, 1.6, 1.1, '#ece6da');
  } else ellipse(c, 0.5, 0, 4.6, 1.1, '#7a5640');
  const hx = p.headDown ? 7 : 7.8;
  ellipse(c, hx, 0, 2, 1.5, pied ? '#2f2b28' : '#5e412c');
  ellipse(c, hx + 1.3, 0, 0.8, 1.1, '#c9a48e');
  c.strokeStyle = '#e4dcc8';
  c.lineWidth = 0.5;
  c.beginPath();
  c.moveTo(hx - 0.8, -1.2);
  c.lineTo(hx - 1.4, -2.2);
  c.moveTo(hx - 0.8, 1.2);
  c.lineTo(hx - 1.4, 2.2);
  c.stroke();
}
