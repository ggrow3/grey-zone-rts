// Ukraine's deal with NATO for a fighter. Ukraine earns NATO credit by sending drones over the western border, by
// licensing its drone technology, and by sending supplies; with enough credit, and public support high enough, NATO
// sends an F-16. The jet flies a patrol where it is sent, hunting drones, and when its fuel or missiles run out it
// flies back over the border to rearm and comes back to the same spot. Only one at a time; losing it costs support.
import { UA, UNITS, NATO, TRADE } from '../data';
import { dist, dcos, dsin } from '../dmath';
import type { Unit, Pt } from '../types';
import type { Game } from './game';
import { MOVE } from './orders';
import { moveToward, planRoute } from './movement';
import { tradeEdge } from './logistics';
import { killUnit } from './combat';

/** the F-16 Ukraine has in the air or rearming, if any */
export function fighterOf(g: Game, team: number): Unit | undefined {
  return g.units.find(u => !u.dead && u.team === team && u.def.fighter);
}

/** what stands between Ukraine and an F-16 right now: an empty string when it can have one */
export function fighterBlock(g: Game, team: number): string {
  if (team !== UA) return 'Only Ukraine deals with NATO for fighters';
  if (fighterOf(g, team)) return 'Your F-16 is already flying';
  if (!g.hq(team)) return 'No headquarters';
  if (g.support < TRADE.supportMin)
    return 'NATO sends a fighter only while support is ' + TRADE.supportMin + '% or more';
  if (g.natoCredit < NATO.f16Credit)
    return 'NATO credit ' + Math.floor(g.natoCredit) + ' of the ' + NATO.f16Credit + ' an F-16 needs';
  return '';
}

/** the credit a drone earns when it reaches the border */
export function droneCredit(u: Unit): number {
  return Math.round(u.def.cost * NATO.droneRate);
}

/** can this unit be sent to NATO: one of Ukraine's own drones from the drone works */
export function sendable(u: Unit): boolean {
  return !u.dead && u.team === UA && !!u.def.air && u.def.factory === 'droneWorks' && !u.toNato;
}

/** the selected drones fly to the western border; each one that gets there earns credit */
export function sendDrones(g: Game, team: number, ids: number[]) {
  if (team !== UA) return;
  const edge = tradeEdge(g, team);
  let n = 0;
  for (const id of ids) {
    const u = g.find(id);
    if (!u || !u.isUnit || u.team !== team || !sendable(u)) continue;
    u.toNato = true;
    u.landed = false;
    u.carriedBy = null;
    u.stowed = false;
    u.ambushed = false;
    u.target = null;
    u.swarm = null;
    u.order = MOVE(edge.x, edge.y);
    n++;
  }
  g.notify(team, n ? n + ' drone' + (n === 1 ? '' : 's') + ' on the way to NATO' : 'Select drones to send to NATO');
}

/** a drone on its way to NATO: it flies straight to the border and is handed over there */
export function flyToNato(g: Game, u: Unit, dt: number) {
  const edge = tradeEdge(g, u.team);
  moveToward(g, u, edge.x, edge.y, dt);
  if (dist(u, edge) < 30) {
    const c = droneCredit(u);
    g.natoCredit += c;
    g.notify(u.team, u.def.label[u.team] + ' handed to NATO: +' + c + ' credit');
    killUnit(g, u, true);
  }
}

/** a lot of supplies goes to NATO by truck: credit, not funds, when it reaches the border */
export function suppliesToNato(g: Game, team: number) {
  if (team !== UA) return;
  if (g.food[team] < TRADE.lot) return g.notify(team, 'Not enough supplies: a lot is ' + TRADE.lot);
  const hq = g.hq(team);
  if (!hq || g.freePeople(team) < g.crewOf(UNITS.truck, team)) return g.notify(team, 'No crew free for the truck');
  g.food[team] -= TRADE.lot;
  const u = g.makeUnit('truck', team, hq.x + g.rand(-20, 20), hq.y - (hq.r + 22));
  u.cargo = 'nato';
  u.value = NATO.supplyCredit;
  const edge = tradeEdge(g, team);
  u.dest = edge;
  u.order = MOVE(edge.x, edge.y);
  planRoute(g, u, edge.x, edge.y);
  g.units.push(u);
  g.notify(team, TRADE.lot + ' supplies on the way to NATO: +' + NATO.supplyCredit + ' credit when the truck arrives');
}

/** NATO sends the F-16: it flies in from the border and patrols in front of the headquarters until sent elsewhere */
export function getFighter(g: Game, team: number) {
  const why = fighterBlock(g, team);
  if (why) return g.notify(team, why);
  g.natoCredit -= NATO.f16Credit;
  const edge = tradeEdge(g, team),
    hq = g.hq(team)!;
  const u = g.spawn('f16', team, edge.x, edge.y);
  u.station = { x: hq.x, y: hq.y - NATO.stationAhead };
  u.order = MOVE(u.station.x, u.station.y);
  u.order.amove = true;
  g.notify(team, 'NATO sent an F-16: select it and right-click where it should hunt drones');
  g.addLog(team, 'research', 'Ukraine received an F-16 from NATO');
  g.stats.f16s[team]++;
}

/**
 * the F-16's own part of the tick: rearming over the border, flying home when fuel or missiles run out, and circling
 * its patrol spot when it has nothing to shoot. Returns true when that is all it does this tick
 */
export function fighterTick(g: Game, u: Unit, dt: number): boolean {
  const d = u.def,
    edge = tradeEdge(g, u.team);
  if (u.jetFuel === undefined) u.jetFuel = d.sortie!;
  if (u.missiles === undefined) u.missiles = d.missiles!;
  if (u.away && u.away > 0) {
    // over the border, out of reach and out of sight (vision.ts and applyDamage pass it by)
    u.away -= dt;
    u.x = edge.x;
    u.y = edge.y;
    u.target = null;
    if (u.away <= 0) {
      u.away = 0;
      u.jetFuel = d.sortie!;
      u.missiles = d.missiles!;
      u.homing = false;
      u.x = edge.x;
      const st: Pt = u.station || { x: edge.x + 400, y: edge.y };
      u.order = MOVE(st.x, st.y);
      u.order.amove = true;
      g.notify(u.team, 'The F-16 is rearmed and flying back to its patrol');
    }
    return true;
  }
  u.jetFuel -= dt;
  if (!u.homing && (u.jetFuel <= 0 || u.missiles <= 0)) {
    u.homing = true;
    g.notify(
      u.team,
      'The F-16 is ' + (u.missiles <= 0 ? 'out of missiles' : 'low on fuel') + ': back over the border to rearm'
    );
  }
  if (u.homing) {
    u.target = null;
    moveToward(g, u, edge.x, edge.y, dt);
    if (dist(u, edge) < 40) u.away = d.rearm!;
    return true;
  }
  // a new spot to patrol comes with every move order
  if (u.order.kind === 'move') u.station = { x: u.order.x, y: u.order.y };
  if (u.order.kind === 'idle' && !u.target) {
    const st = u.station || (u.station = { x: u.x, y: u.y });
    u.orbitA = (u.orbitA || 0) + (dt * d.speed) / NATO.orbitR;
    moveToward(g, u, st.x + dcos(u.orbitA) * NATO.orbitR, st.y + dsin(u.orbitA) * NATO.orbitR, dt);
  }
  return false;
}

/** an F-16 shot down: Ukraine's partners notice */
export function fighterLost(g: Game, u: Unit) {
  g.support = Math.max(0, g.support - NATO.lossSupport);
  g.alert(u.team, u.x, u.y, 'F-16 shot down');
  g.addLog(u.team, 'loss', 'An F-16 was shot down near ' + g.map.nearestPlace(u.x, u.y));
}
