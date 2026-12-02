// Weapon kits: a squad carries rifles, anti-tank missiles, or air defence (machine guns and shoulder-fired
// missiles). The kit is a separate unit definition (`kitDef`), so the rest of the code reads range, damage and
// targets from `u.def` as it always has; `u.type` stays the squad's own type. A squad changes kit near its
// headquarters or a barracks of its side, which takes a short wait and is paid for when it is done.
import { KITS, KIT_TYPES, KIT_NEAR, kitDef } from '../data';
import type { Kit } from '../data';
import { dist } from '../dmath';
import type { Unit } from '../types';
import type { Game } from './game';

/** put a kit on a squad now: its weapons change, nothing else does */
export function setKit(u: Unit, kit: Kit) {
  if (!KIT_TYPES.has(u.type)) return;
  u.kit = kit;
  u.def = kitDef(u.type, kit);
  u.target = null;
}

/** the kit a unit carries (rifles for a squad given none, and for anything that is not a squad) */
export const kitOf = (u: Unit): Kit => u.kit || 'rifle';

/** the squad stands where it can change kit: near its headquarters or a finished barracks of its side */
export function canRearmAt(g: Game, u: Unit): boolean {
  return g.structs.some(
    s =>
      !s.dead &&
      s.team === u.team &&
      (s.type === 'hq' || (s.type === 'barracks' && s.build >= 1)) &&
      dist(s, u) <= KIT_NEAR
  );
}

/** why this side cannot give this kit at all yet, or null (the research that unlocks it) */
export function kitLocked(g: Game, team: number, kit: Kit): string | null {
  const need = KITS[kit].research;
  return need && !g.upgrades[team][need] ? KITS[kit].label + ' kits need research first (T)' : null;
}

/** the work is done: pay for the kit and put it on, if the squad still may */
export function finishRearm(g: Game, u: Unit, kit: Kit) {
  if (kitOf(u) === kit) return;
  const cost = KITS[kit].cost;
  if (g.funds[u.team] < cost)
    return g.notify(u.team, 'Not enough funds for the ' + KITS[kit].label.toLowerCase() + ' kit');
  g.funds[u.team] -= cost;
  setKit(u, kit);
  g.effects.push({
    kind: 'text',
    x: u.x,
    y: u.y - 14,
    t: 0,
    dur: 1.2,
    team: u.team,
    text: KITS[kit].label.toLowerCase(),
  });
}
