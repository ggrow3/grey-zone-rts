// Squads riding in vehicles. A vehicle with seats (the IFV) takes a squad aboard: the squad moves with it,
// cannot be seen, shot at or given orders, and gets out when told to or when the vehicle is lost
// (the losing part is in combat.ts, `spillRiders`). The pattern is the one drones use to ride on squads.
import { TRANSPORT } from '../data';
import { dist } from '../dmath';
import type { Unit } from '../types';
import type { Game } from './game';
import { IDLE } from './orders';
import { moveToward } from './movement';

/** the squads riding in a vehicle */
export function ridersOf(g: Game, v: Unit): Unit[] {
  return g.units.filter(u => !u.dead && u.aboard === v);
}

/** seats not taken and not spoken for by a squad already walking over, leaving `forUnit` out of the count */
export function freeSeats(g: Game, v: Unit, forUnit?: Unit): number {
  let taken = 0;
  for (const u of g.units) if (!u.dead && u !== forUnit && (u.aboard === v || u.boarding === v)) taken++;
  return (v.def.seats || 0) - taken;
}

/** may this squad ride in this vehicle at all */
export function canBoard(u: Unit, v: Unit): boolean {
  return !!v.def.seats && !v.dead && v.team === u.team && !!u.def.troop && !u.dead && u !== v;
}

export function embark(u: Unit, v: Unit) {
  u.aboard = v;
  u.boarding = null;
  u.order = IDLE();
  u.target = null;
  u.path = null;
  u.waypoints = undefined;
  u.patrol = undefined;
  u.patrolI = undefined;
  u.escort = null;
  u.x = v.x;
  u.y = v.y;
}

/** put a rider on the ground beside its vehicle */
export function disembark(u: Unit) {
  const v = u.aboard;
  if (!v) return;
  u.aboard = null;
  u.x = v.x + ((u.id % 3) - 1) * 14;
  u.y = v.y + v.def.r + u.def.r + 6;
  u.order = IDLE();
  u.target = null;
  u.path = null;
}

/**
 * the per-tick part, called first for a unit that rides or is walking to its vehicle; returns true when that is
 * all the unit does this tick
 */
export function ride(g: Game, u: Unit, dt: number): boolean {
  if (u.aboard) {
    const v = u.aboard;
    if (v.dead) {
      // lost without a fight over it (removed, not destroyed): the squad is simply left standing there
      u.aboard = null;
      return false;
    }
    u.x = v.x;
    u.y = v.y;
    u.angle = v.angle;
    return true;
  }
  const v = u.boarding;
  if (!v) return false;
  if (!canBoard(u, v) || freeSeats(g, v, u) <= 0) {
    u.boarding = null;
    return false;
  }
  if (dist(u, v) <= v.def.r + u.def.r + TRANSPORT.reach) {
    embark(u, v);
    return true;
  }
  moveToward(g, u, v.x, v.y, dt);
  return true;
}
