// Wrecks: a destroyed vehicle or gun lies where it fell for a while, and whichever side walks a squad or a
// robot over it takes what can be salvaged.
import { SALVAGE, TEAMS } from '../data';
import { hyp } from '../dmath';
import type { Unit } from '../types';
import type { Game } from './game';

/** called when the enemy destroys a unit: a ground vehicle or gun that cost enough leaves a wreck */
export function leaveWreck(g: Game, u: Unit) {
  const d = u.def;
  if (d.troop || d.auto || d.civ || d.air || d.cost < SALVAGE.minCost) return;
  g.wrecks.push({
    x: u.x,
    y: u.y,
    value: Math.round(d.cost * SALVAGE.frac),
    t: 0,
    label: d.label[u.team],
    team: u.team,
  });
}

/** twice a second: the first squad or robot of either side within reach of a wreck collects it; old wrecks go */
export function updateWrecks(g: Game, dt: number) {
  if (!g.wrecks.length) return;
  g.wreckT += dt;
  if (g.wreckT < 0.5) return;
  g.wreckT -= 0.5;
  for (const w of g.wrecks) {
    w.t += 0.5;
    let taker: Unit | null = null;
    for (const u of g.units) {
      if (u.dead || u.team < 0 || u.aboard || !(u.def.troop || u.def.robot) || u.def.relay) continue;
      if (hyp(u.x - w.x, u.y - w.y) <= SALVAGE.reach) {
        taker = u;
        break;
      }
    }
    if (!taker) continue;
    w.t = 1e9;
    g.funds[taker.team] += w.value;
    g.stats.salvage[taker.team]++;
    g.effects.push({
      kind: 'text',
      x: w.x,
      y: w.y - 14,
      t: 0,
      dur: 1.4,
      team: taker.team,
      text: 'salvage +' + w.value,
    });
    g.addLog(
      taker.team,
      'truck',
      TEAMS[taker.team].name +
        ' salvaged ' +
        w.value +
        ' from a ' +
        (w.team === taker.team ? 'friendly ' : 'wrecked enemy ') +
        w.label.toLowerCase() +
        ' near ' +
        g.map.nearestPlace(w.x, w.y)
    );
  }
  g.wrecks = g.wrecks.filter(w => w.t <= SALVAGE.ttl);
}
