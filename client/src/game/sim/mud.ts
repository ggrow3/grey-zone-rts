// Mud. Rain soaks the ground and it dries slowly afterwards. On low ground, beside a river or a reservoir, wet
// soil slows every wheeled vehicle that leaves the road, and each second there is a chance it bogs down and sits
// until its crew digs it out. Tracks, boots, anything on a road and anything in a town are spared (see Game.mudMul).
import { MUD } from '../data';
import type { Unit } from '../types';
import type { Game } from './game';

/** wheels that can sink: every ground vehicle that is not tracked, not a squad, and not a civilian car */
export const sinks = (u: Unit) => !u.def.air && !u.def.troop && !u.def.tracked && !u.def.civ;

export function updateMud(g: Game, dt: number) {
  const before = g.mud;
  if (g.weather.kind === 'rain') g.mud = Math.min(1, g.mud + dt / MUD.soak);
  else if (g.mud > 0) g.mud = Math.max(0, g.mud - dt / MUD.dry);
  if (before < MUD.soft && g.mud >= MUD.soft)
    g.notify(-1, 'The low ground by the rivers has turned to mud: wheels off the road there slow down and may bog');
  if (before >= MUD.soft && g.mud < MUD.soft) g.notify(-1, 'The ground is firm again');

  g.mudT -= dt;
  if (g.mudT > 0) return;
  const step = MUD.every;
  g.mudT = step;
  const soft = g.mud >= MUD.soft;
  for (const u of g.units) {
    if (u.dead || !sinks(u)) continue;
    if (u.bogSafeT && u.bogSafeT > 0) u.bogSafeT -= step;
    u.inMud = soft && !u.onRoad && g.terrain.coverOf(u.x, u.y) !== 'urban' && g.terrain.lowGround(u.x, u.y, MUD.lowR);
    if (!u.inMud || (u.bogT && u.bogT > 0) || (u.bogSafeT && u.bogSafeT > 0)) continue;
    // only a vehicle that is trying to drive can sink
    if (u.order.kind === 'idle' && !u.def.auto) continue;
    if (g.rng.next() >= MUD.bogChance * g.mud * step) continue;
    u.bogT = g.rand(MUD.bogMin, MUD.bogMax);
    u.bogSafeT = u.bogT + MUD.safe;
    g.effects.push({ kind: 'text', x: u.x, y: u.y - 14, t: 0, dur: 1.6, team: u.team, text: 'stuck in the mud' });
    if (u.team >= 0) {
      const where = g.map.nearestPlace(u.x, u.y);
      g.notify(
        u.team,
        u.def.label[u.team] + ' bogged down in the mud near ' + where + ': ' + Math.round(u.bogT) + ' s to dig it out'
      );
      g.alert(u.team, u.x, u.y, u.def.label[u.team] + ' stuck in the mud');
    }
  }
}
