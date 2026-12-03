// Squads in buildings. A squad told to go into a building walks to it and takes cover inside: it no longer moves,
// keeps seeing and shooting (a little farther, from the windows), and takes far less harm, least of all from drones.
// It comes out when it is given an order to move, when its side tells the building to empty, or when the building
// is destroyed, which hurts the squads inside. Civilian buildings take either side; a side's own buildings take its
// own squads.
import { GARRISON } from '../data';
import { dist } from '../dmath';
import type { Struct, Unit } from '../types';
import type { Game } from './game';
import { IDLE } from './orders';
import { moveToward } from './movement';
import { applyDamage } from './combat';

/** buildings a squad can go into at all */
export function canHold(s: Struct): boolean {
  return !s.dead && s.build >= 1 && !s.def.trench && !s.def.mine && !s.def.netR && !s.def.pylon && !s.def.bridge;
}

/** how many squads fit: big buildings take more */
export function capacity(s: Struct): number {
  return s.r >= 28 ? GARRISON.big : GARRISON.small;
}

/** the squads inside a building, and those walking over to it */
export function occupants(g: Game, s: Struct, coming = false): Unit[] {
  return g.units.filter(u => !u.dead && (u.inside === s || (coming && u.entering === s)));
}

/** may this squad go into this building */
export function canEnter(g: Game, u: Unit, s: Struct): boolean {
  if (!u.def.troop || u.dead || !canHold(s)) return false;
  if (!s.civ && s.team !== u.team) return false;
  // a building held by the other side is theirs until they leave it
  return !occupants(g, s, true).some(o => o.team !== u.team);
}

/** take cover inside */
export function enter(u: Unit, s: Struct) {
  u.inside = s;
  u.entering = null;
  u.order = IDLE();
  u.path = null;
  u.waypoints = undefined;
  u.patrol = undefined;
  u.escort = null;
  u.target = null;
}

/** come out at the building's door, a little to the south */
export function leaveBuilding(u: Unit) {
  const s = u.inside;
  if (!s) return;
  u.inside = null;
  u.x = s.x + ((u.id % 3) - 1) * 14;
  u.y = s.y + s.r + u.def.r + 6;
}

/**
 * the per-tick part for a squad inside a building or walking to one; returns true when walking is all it does this
 * tick. A squad inside stays put at its place in the building and goes on to shoot
 */
export function garrisonTick(g: Game, u: Unit, dt: number): boolean {
  const s = u.inside;
  if (s) {
    if (s.dead) {
      // the building came down on them
      leaveBuilding(u);
      applyDamage(g, u, GARRISON.collapse, s.lastHitBy ?? -1);
      return false;
    }
    // an order to go somewhere brings the squad out first
    if (u.order.kind !== 'idle') {
      const order = u.order;
      leaveBuilding(u);
      u.order = order;
      return false;
    }
    const slot = occupants(g, s).indexOf(u);
    u.x = s.x + ((slot % 2) - 0.5) * s.r * 0.6;
    u.y = s.y + (Math.floor(slot / 2) - 0.5) * s.r * 0.6;
    return false;
  }
  const t = u.entering;
  if (!t) return false;
  if (!canEnter(g, u, t) || occupants(g, t).length >= capacity(t)) {
    u.entering = null;
    return false;
  }
  if (dist(u, t) <= t.r + u.def.r + GARRISON.reach) {
    enter(u, t);
    return false;
  }
  moveToward(g, u, t.x, t.y, dt);
  return true;
}
