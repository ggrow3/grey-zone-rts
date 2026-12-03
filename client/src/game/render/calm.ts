// The drawing's memory of the fighting: when each patch of ground last saw a blast, a shot, a hit, a burning wreck
// or a burning building. Effects last under a second, so without this nothing would know that a wood was fought over
// a minute ago. Life on quiet ground (render/life.ts) and the birds read it. Drawing only: it reads the game and
// never changes it, and it keeps the game's clock, so a paused game stays paused and a replay matches.
import type { Game } from '../sim';
import { W, H } from '../map';
import { wreckBurning } from '../sim/wet';

/** the side of a cell, in world units */
export const CALM_CELL = 300;
const NEVER = -1e9;

export class Calm {
  private cols = Math.ceil(W / CALM_CELL) + 1;
  private rows = Math.ceil(H / CALM_CELL) + 1;
  /** the game time of the last fighting in each cell */
  private last = new Float64Array(this.cols * this.rows).fill(NEVER);
  /** each effect is counted once */
  private met = new WeakSet<object>();
  private slowT = NEVER;

  /** fighting at this point at this game time */
  stamp(x: number, y: number, t: number) {
    const cx = Math.floor(x / CALM_CELL),
      cy = Math.floor(y / CALM_CELL);
    if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows) return;
    const i = cy * this.cols + cx;
    if (t > this.last[i]) this.last[i] = t;
  }

  /** take in this frame's fighting: new blasts, shots, hits and flashes; every half second, wrecks and buildings on fire */
  ingest(g: Game) {
    const t = g.gameTime;
    for (const e of g.effects) {
      if (e.kind !== 'boom' && e.kind !== 'tracer' && e.kind !== 'hit' && e.kind !== 'flash') continue;
      if (this.met.has(e)) continue;
      this.met.add(e);
      this.stamp(e.x, e.y, t);
      if (e.kind === 'tracer' && e.tx !== undefined && e.ty !== undefined) this.stamp(e.tx, e.ty, t);
    }
    if (t - this.slowT < 0.5) return;
    this.slowT = t;
    for (const w of g.wrecks) if (wreckBurning(g, w)) this.stamp(w.x, w.y, t);
    for (const s of g.structs)
      if (!s.dead && s.build >= 1 && s.hp < s.def.hp * 0.3 && !s.def.trench && !s.def.mine) this.stamp(s.x, s.y, t);
  }

  /** the game time of the last fighting in the cells a box touches */
  private lastIn(x0: number, y0: number, x1: number, y1: number): number {
    const c0 = Math.max(0, Math.floor(x0 / CALM_CELL)),
      c1 = Math.min(this.cols - 1, Math.floor(x1 / CALM_CELL)),
      r0 = Math.max(0, Math.floor(y0 / CALM_CELL)),
      r1 = Math.min(this.rows - 1, Math.floor(y1 / CALM_CELL));
    let m = NEVER;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) m = Math.max(m, this.last[r * this.cols + c]);
    return m;
  }

  /** seconds since the last fighting within `radius` of a point (to the nearest cell) */
  quietFor(x: number, y: number, radius: number, now: number): number {
    return now - this.lastIn(x - radius, y - radius, x + radius, y + radius);
  }

  /** the middles of the cells fought in during the last `within` seconds, and each cell's number */
  hotCells(now: number, within: number): { i: number; x: number; y: number }[] {
    const out: { i: number; x: number; y: number }[] = [];
    for (let i = 0; i < this.last.length; i++)
      if (now - this.last[i] < within && now >= this.last[i])
        out.push({ i, x: ((i % this.cols) + 0.5) * CALM_CELL, y: (Math.floor(i / this.cols) + 0.5) * CALM_CELL });
    return out;
  }

  /** seconds since the last fighting in a box */
  quietRect(x0: number, y0: number, x1: number, y1: number, now: number): number {
    return now - this.lastIn(x0, y0, x1, y1);
  }
}

/**
 * is any soldier or vehicle of either side on the ground within `r`? Seen or not: a herd bolting from a wood is the
 * tell that someone is there. Aircraft and civilian cars do not count.
 */
export function troopsNear(g: Game, x: number, y: number, r: number): boolean {
  const r2 = r * r;
  for (const u of g.units) {
    if (u.dead || u.def.air || u.def.civ || u.aboard || (u.team !== 0 && u.team !== 1)) continue;
    const dx = u.x - x,
      dy = u.y - y;
    if (dx * dx + dy * dy <= r2) return true;
  }
  return false;
}
