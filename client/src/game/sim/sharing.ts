// Two players on one side: who holds what, and the points of interest they leave for each other.
//
// Every order carries the seat of the player who gave it (`g.seat` while it is applied; -1 for the bot, a solo
// game, a replay or a level script, none of which are held back by anything here). A unit or building a player
// has selected is held for that player: `heldByOther` is the one question the command handlers ask.
import { POI } from '../data';
import { W, H } from '../map';
import { clamp } from '../dmath';
import type { Entity, Poi, PoiKind } from '../types';
import type { Game } from './game';

const KINDS: PoiKind[] = ['attack', 'defend', 'go', 'build', 'watch'];

/** true when the player giving the current order may not use this unit or building: their teammate holds it */
export function heldByOther(g: Game, e: Entity): boolean {
  return g.seat >= 0 && e.heldBy !== undefined && e.heldBy !== g.seat;
}

/** frees everything a seat holds */
export function releaseSeat(g: Game, seat: number) {
  if (seat < 0) return;
  for (const u of g.units) if (u.heldBy === seat) u.heldBy = undefined;
  for (const s of g.structs) if (s.heldBy === seat) s.heldBy = undefined;
}

/** a selection: what the seat held before is freed, and each listed thing of its side that nobody else holds is held */
export function claim(g: Game, team: number, ids: number[]) {
  const seat = g.seat;
  if (seat < 0 || !Array.isArray(ids)) return;
  releaseSeat(g, seat);
  const n = Math.min(ids.length, POI.claimMax);
  for (let i = 0; i < n; i++) {
    const e = g.find(ids[i]);
    if (!e || e.dead || e.team !== team) continue;
    if (e.isUnit && e.def.auto) continue;
    if (e.heldBy !== undefined && e.heldBy !== seat) continue;
    e.heldBy = seat;
  }
}

/** something a side may hang a point of interest on: its own, or an enemy it can see */
export function poiTarget(g: Game, team: number, id: number | undefined): Entity | null {
  if (id === undefined) return null;
  const e = g.find(id);
  if (!e || e.dead) return null;
  if (e.team !== team && !e.seenBy[team]) return null;
  return e;
}

export function setPoi(g: Game, team: number, what: PoiKind, x: number, y: number, targetId?: number) {
  const seat = g.seat;
  if (seat < 0 || !KINDS.includes(what)) return;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const on = poiTarget(g, team, targetId);
  const p: Poi = {
    id: ++g.poiN,
    team,
    seat,
    what,
    x: on ? on.x : clamp(x, 0, W),
    y: on ? on.y : clamp(y, 0, H),
    at: g.gameTime,
  };
  if (on) p.targetId = on.id;
  g.pois.push(p);
  // each player keeps their newest few; the oldest goes first
  const mine = g.pois.filter(q => q.seat === seat);
  if (mine.length > POI.perSeat) {
    const drop = mine[0];
    g.pois = g.pois.filter(q => q !== drop);
  }
}

/** either player of a side may take a point of interest of that side off the map */
export function clearPoi(g: Game, team: number, id: number) {
  g.pois = g.pois.filter(p => !(p.id === id && p.team === team));
}

/** every tick: a point on a unit follows it while it can be seen, and old or finished points go */
export function updatePois(g: Game) {
  let stale = false;
  for (const p of g.pois) {
    if (p.targetId !== undefined) {
      const e = g.find(p.targetId);
      if (!e || e.dead) {
        p.at = -1e9;
      } else if (e.team === p.team || e.seenBy[p.team]) {
        p.x = e.x;
        p.y = e.y;
      }
    }
    if (g.gameTime - p.at > POI.life || (p.takenAt !== undefined && g.gameTime - p.takenAt > POI.takenLife))
      stale = true;
  }
  if (stale)
    g.pois = g.pois.filter(
      p => g.gameTime - p.at <= POI.life && !(p.takenAt !== undefined && g.gameTime - p.takenAt > POI.takenLife)
    );
}
