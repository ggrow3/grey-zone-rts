// Standing orders: a patrol round, and staying with one of your own units or buildings.
// Both last until the unit is given a direct order. The commands that start them are in commands.ts;
// the per-tick part is called from units.ts.
import { ESCORT } from '../data';
import { dist } from '../dmath';
import type { Unit, Entity } from '../types';
import type { Game } from './game';
import { MOVE } from './orders';
import { planRoute } from './movement';

/** any direct order ends a standing one: the patrol or the thing being followed is forgotten */
export function endStanding(list: Unit[]) {
  for (const u of list) {
    u.patrol = undefined;
    u.patrolI = undefined;
    u.escort = null;
    u.boarding = null;
    u.layAt = null;
  }
}

/** the next leg of a patrol: an attack-move to the point after the one just reached, round and round */
export function nextPatrol(g: Game, u: Unit) {
  const pts = u.patrol;
  if (!pts || pts.length < 2) return;
  u.patrolI = ((u.patrolI ?? 0) + 1) % pts.length;
  const p = pts[u.patrolI];
  u.order = MOVE(p.x, p.y);
  if (u.def.dmg > 0 || u.def.kamikaze) u.order.amove = true;
  u.target = null;
  planRoute(g, u, p.x, p.y);
}

/**
 * what a unit that follows something should walk back to, or null when it is within `far` of it or follows
 * nothing; a thing that has been lost is forgotten here
 */
export function escortPull(u: Unit, far: number): Entity | null {
  const t = u.escort;
  if (!t) return null;
  if (t.dead) {
    u.escort = null;
    return null;
  }
  return dist(u, t) > far + (t.isStruct ? t.r : 0) ? t : null;
}

/** how close a follower keeps, and how far a fight may draw it before it turns back */
export const ESCORT_KEEP = ESCORT.keep,
  ESCORT_LEASH = ESCORT.leash;
