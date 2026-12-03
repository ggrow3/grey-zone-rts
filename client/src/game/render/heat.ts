// Heat haze, for the drawing only: the hot air that shimmers over blasts, burning buildings, burning wrecks and the
// engine decks of vehicles on the move. This file says where the hot spots are, in world units, most striking first;
// the graphics card bends the picture over each (gpu/shaders.ts, the final pass). It reads the game and never
// changes it, and shows only what the player can see.
import type { Game } from '../sim';
import { drawR } from '../data';
import { buildingFlames, wet, WET } from '../sim/wet';

/** how many hot spots the graphics card takes, and how strong and wide each kind is */
export const HEAT = {
  cap: 24,
  /** a blast: its radius times this, fading as it ends */
  boom: 2.2,
  /** a burning building under half its strength */
  building: 1.6,
  buildingK: 0.75,
  /** a burning wreck (sim/wet.ts says for how long) */
  wreckR: 46,
  wreckK: 0.8,
  /** a vehicle on the move: over its engine deck, at the back */
  engineR: 1.5,
  engineK: 0.45,
};

/** one hot spot: where (world), how wide (world units) and how strong (0 to about 1) */
export interface Heat {
  x: number;
  y: number;
  r: number;
  k: number;
}

/**
 * the hot spots the player at `team` can see, most striking first: blasts, then burning buildings, burning wrecks,
 * and the engines of vehicles on the move (their own, and the enemy's they can see). `seen` says whether a circle is
 * on screen; the list stops at HEAT.cap.
 */
export function heatSources(g: Game, team: number, seen: (x: number, y: number, r: number) => boolean): Heat[] {
  const out: Heat[] = [];
  const add = (x: number, y: number, r: number, k: number) => {
    if (out.length < HEAT.cap && k > 0.02 && seen(x, y, r)) out.push({ x, y, r, k });
  };
  for (const e of g.effects) if (e.kind === 'boom' && e.r) add(e.x, e.y - e.r * 0.3, e.r * HEAT.boom, 1 - e.t / e.dur);
  // in rain or snow a building only smoulders, and a wreck burns a short while
  const flames = buildingFlames(g),
    wreckFor = wet(g) ? WET.wreckBurn : WET.wreckBurnDry;
  for (const s of g.structs)
    if (
      flames &&
      !s.dead &&
      s.build >= 1 &&
      s.hp < s.def.hp * 0.5 &&
      !s.def.trench &&
      !s.def.mine &&
      (s.team === team || s.civ || s.known[team])
    )
      add(s.x, s.y - s.r * 0.6, s.r * HEAT.building, HEAT.buildingK);
  for (const wr of g.wrecks)
    if (wr.t < wreckFor) add(wr.x, wr.y - 10, HEAT.wreckR, HEAT.wreckK * (1 - (wr.t / wreckFor) * 0.5));
  for (const u of g.units) {
    if (u.dead || u.def.air || u.def.troop || u.aboard || u.carriedBy || u.order.kind !== 'move') continue;
    if (u.team !== team && !u.seenBy[team]) continue;
    const r = drawR(u.def),
      back = r * 0.55;
    add(u.x - Math.cos(u.angle) * back, u.y - Math.sin(u.angle) * back - 3, r * HEAT.engineR, HEAT.engineK);
  }
  return out;
}
