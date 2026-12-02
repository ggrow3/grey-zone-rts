// Bridges that can be brought down and put back. The terrain of a map is shared by every game on it and
// never changes; what changes is here, in the game: which of the map's road and rail bridges are down, and
// where pontoon bridges stand. Movement and routing ask the game, which passes this state to the terrain.
// A river crossing at the centre of a town is part of the town and cannot be destroyed.
import { BRIDGE, TEAMS } from '../data';
import { hyp, dist } from '../dmath';
import type { Bridge } from '../types';
import type { Game } from './game';
import { planRoute } from './movement';

/** the game's own copy of the map's destructible bridges, all standing */
export function makeBridges(g: Game): Bridge[] {
  return g.terrain.crossings
    .filter(c => !c.town)
    .map((c, i) => ({
      id: i,
      x: c.x,
      y: c.y,
      hp: BRIDGE.hp,
      down: false,
      repairT: 0,
      cross: g.terrain.crossings.indexOf(c),
    }));
}

/** rebuild what movement and routing read: the closed bridge points, the road edges over them, the pontoons */
export function refreshBridgeState(g: Game) {
  const st = g.bridgeState;
  st.closed.clear();
  st.blocked.clear();
  const N = g.terrain.roadNodes.length;
  for (const b of g.bridges) {
    if (!b.down) continue;
    const c = g.terrain.crossings[b.cross];
    for (const p of c.pts) st.closed.add(p);
    for (const e of c.edges) {
      st.blocked.add(e.a * N + e.b);
      st.blocked.add(e.b * N + e.a);
    }
  }
}

/** a bridge goes down or comes back: everything on the ground that was following a road route plans again */
export function setBridge(g: Game, b: Bridge, down: boolean) {
  if (b.down === down) return;
  b.down = down;
  b.hp = down ? 0 : BRIDGE.hp;
  b.repairT = down ? BRIDGE.repair : 0;
  refreshBridgeState(g);
  for (const u of g.units) {
    if (u.dead || u.def.air) continue;
    u.detour = null;
    if (u.order.kind === 'move' && u.path && u.path.length) planRoute(g, u, u.order.x, u.order.y);
  }
}

/** a shell, bomb or missile lands: a bridge close enough is damaged, and brought down outright by a heavy strike */
export function hitBridges(g: Game, x: number, y: number, dmg: number, heavy: boolean, team: number) {
  for (const b of g.bridges) {
    if (b.down) continue;
    const d = hyp(b.x - x, b.y - y);
    if (heavy ? d > BRIDGE.strikeR : d > BRIDGE.hitR || dmg < BRIDGE.minShell) continue;
    b.hp -= heavy ? BRIDGE.hp : dmg;
    if (b.hp > 0) continue;
    setBridge(g, b, true);
    const where = g.map.nearestPlace(b.x, b.y);
    g.effects.push({ kind: 'boom', x: b.x, y: b.y, r: 40, t: 0, dur: 1.2 });
    g.scorches.push({ x: b.x, y: b.y, r: 26 });
    g.notify(-1, 'The bridge near ' + where + ' is down');
    g.addLog(team, 'struct', (team >= 0 ? TEAMS[team].name : 'Fire') + ' brought down the bridge near ' + where);
    for (const T of [0, 1]) g.alert(T, b.x, b.y, 'Bridge down near ' + where);
  }
}

/**
 * each tick: pontoons are counted as crossings, and a fallen bridge near ground a side holds, with no enemy
 * beside it, is rebuilt by that side's engineers after a while
 */
export function updateBridges(g: Game, dt: number) {
  const st = g.bridgeState;
  let n = 0;
  for (const s of g.structs)
    if (!s.dead && s.def.bridge && s.build >= 1) {
      if (st.extra[n] !== s) st.extra[n] = s;
      n++;
    }
  if (st.extra.length !== n) st.extra.length = n;
  for (const b of g.bridges) {
    if (!b.down) continue;
    // whose ground is it: a headquarters or a held town within reach, the nearer side first
    let owner = -1,
      bd = BRIDGE.reach;
    for (const T of [0, 1]) {
      const hq = g.hq(T);
      if (hq && dist(hq, b) < bd) {
        bd = dist(hq, b);
        owner = T;
      }
    }
    for (const d of g.depots)
      if (d.owner >= 0 && dist(d, b) < bd) {
        bd = dist(d, b);
        owner = d.owner;
      }
    if (owner < 0) continue;
    const E = 1 - owner;
    if (g.units.some(u => !u.dead && u.team === E && !u.def.air && !u.def.auto && dist(u, b) < BRIDGE.enemyNear))
      continue;
    b.repairT -= dt;
    if (b.repairT > 0) continue;
    setBridge(g, b, false);
    const where = g.map.nearestPlace(b.x, b.y);
    g.notify(owner, 'Engineers have rebuilt the bridge near ' + where);
    g.addLog(owner, 'struct', TEAMS[owner].name + ' rebuilt the bridge near ' + where);
  }
}
