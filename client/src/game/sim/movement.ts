// Movement: routing along roads, stepping toward a goal with stall detection, rivers crossed only at bridges,
// and keeping ground units and buildings apart.
import { WOODS, HEIGHT, PILOT, FOOD, SUPPLY, FUEL_USERS } from '../data';
import { W, H, H_LAND } from '../map';
import { hyp, clamp, datan2 } from '../dmath';
import type { Unit, Pt } from '../types';
import type { Game } from './game';

/** route along the roads when that is no more than `slack` times as slow as going straight */
export function planRoute(g: Game, u: Unit, tx: number, ty: number, slack = 1.1) {
  u.path = null;
  if (u.def.air || !g.terrain.roadEdges.length) return;
  const direct = hyp(tx - u.x, ty - u.y);
  if (direct < 120) return;
  const s0 = g.terrain.nearestRoad(u.x, u.y),
    s1 = g.terrain.nearestRoad(tx, ty);
  if (!s0 || !s1) return;
  // a stretch of road whose bridge is down is no road at all: from it or to it the unit goes across country,
  // and finds the nearest crossing that still stands when it meets the river
  const cut = g.bridgeState.blocked,
    N = g.terrain.roadNodes.length;
  if (cut.size && (cut.has(s0.e.a * N + s0.e.b) || cut.has(s1.e.a * N + s1.e.b))) return;
  const r = g.terrain.roadPath(s0, s1, cut);
  if (!r) return;
  const mul = u.def.roadMul || 1.4,
    roadTime = s0.d + s1.d + r.len / mul;
  if (roadTime > direct * slack) return;
  u.path = [{ x: s0.px, y: s0.py }]
    .concat(r.path, [{ x: s1.px, y: s1.py }])
    .filter((w, i, arr) => i === 0 || hyp(w.x - arr[i - 1].x, w.y - arr[i - 1].y) > 4);
}

export function stepMove(g: Game, u: Unit, tx: number, ty: number, dt: number): boolean | 'stalled' {
  if (u.bogT && u.bogT > 0) return false; // bogged down in the mud
  const goal = u.path && u.path.length ? u.path[0] : { x: tx, y: ty };
  const key = goal.x + ',' + goal.y;
  if (u.goalKey !== key) {
    u.goalKey = key;
    u.bestD = Infinity;
    u.stallT = 0;
  }
  if (u.path && u.path.length) {
    moveToward(g, u, goal.x, goal.y, dt);
    const d = hyp(goal.x - u.x, goal.y - u.y);
    if (d < u.bestD! - 1) {
      u.bestD = d;
      u.stallT = 0;
    } else u.stallT = (u.stallT || 0) + dt;
    if (d < 22 || u.stallT! > 1.5) {
      u.path.shift();
      u.goalKey = null;
    }
    return false;
  }
  moveToward(g, u, tx, ty, dt);
  const d = hyp(tx - u.x, ty - u.y);
  if (d < u.bestD! - 1) {
    u.bestD = d;
    u.stallT = 0;
  } else u.stallT = (u.stallT || 0) + dt;
  if (u.stallT! > 3) {
    u.stallT = 0;
    u.detour = null;
    u.goalKey = null;
    return 'stalled';
  }
  return true;
}

/** climbing: a ground unit off the road with a hill one square ahead slows down */
export function climbMul(g: Game, u: Unit, ux: number, uy: number): number {
  if (u.def.air || u.onRoad || !g.terrain.hasHills) return 1;
  const here = g.terrain.levelAt(u.x, u.y),
    ahead = g.terrain.levelAt(u.x + ux * HEIGHT.cell, u.y + uy * HEIGHT.cell);
  return ahead === 2 && here < 2 ? HEIGHT.climb : 1;
}

export function moveToward(g: Game, u: Unit, tx: number, ty: number, dt: number) {
  if (u.bogT && u.bogT > 0) return; // bogged down in the mud
  if (!u.def.air && u.detour) {
    if (hyp(u.detour.x - u.x, u.detour.y - u.y) < 26) u.detour = null;
    else {
      tx = u.detour.x;
      ty = u.detour.y;
    }
  }
  let dx = tx - u.x,
    dy = ty - u.y;
  const dd = hyp(dx, dy);
  if (dd < 0.5) return;
  // a building in the way, or a wood in a vehicle's way: go round it along its edge, on the side that turns least
  // from the goal
  if (!u.def.air) {
    const s =
      blockingStruct(g, u, dx / dd, dy / dd, Math.min(dd, 60), tx, ty) ||
      (woodsStop(g, u) && !u.onRoad ? blockingWood(g, u, dx / dd, dy / dd, Math.min(dd, WOODS.look), tx, ty) : null);
    if (s) {
      const ox = u.x - s.x,
        oy = u.y - s.y,
        ol = hyp(ox, oy) || 1;
      // the two ways round: perpendicular to the line from the building to the unit
      let px = -oy / ol,
        py = ox / ol;
      if (px * dx + py * dy < 0) {
        px = -px;
        py = -py;
      }
      dx = px * dd;
      dy = py * dd;
    }
  }
  const mode = g.modeOf(u),
    postureMul = mode === 'creep' ? 0.55 : g.piloted(u) ? PILOT.speed : 1;
  const step = Math.min(
    dd,
    u.def.speed *
      (u.onRoad ? u.def.roadMul || 1.4 : 1) *
      (u.def.morale ? 0.7 + 0.3 * g.moraleMul(u) : 1) *
      g.fuelMul(u) *
      g.moveMul(u) *
      (u.def.troop && (u.rations ?? 1) <= 0 ? FOOD.hungrySpeed : 1) *
      postureMul *
      climbMul(g, u, dx / dd, dy / dd) *
      dt
  );
  // a vehicle burns its supplies as it drives
  if (u.team >= 0 && step > 0 && !u.def.troop && FUEL_USERS.has(u.type))
    u.rations = Math.max(0, (u.rations ?? SUPPLY.vehicleMax) - SUPPLY.driveUse * dt);
  // a vehicle caught among standing trees (built beside a wood, or its plough lifted off the lane) drives straight
  // out to the nearest edge, whatever its goal; then it goes round like any other
  if (woodsStop(g, u) && g.thickWood(u.x, u.y)) {
    const f = nearestEdgeWood(g, u.x, u.y);
    if (f) {
      let ex = (u.x - f.x) / 1.69,
        ey = u.y - f.y;
      const el = hyp(ex, ey);
      if (el < 0.01) {
        ex = 1;
        ey = 0;
      } else {
        ex /= el;
        ey /= el;
      }
      const px = u.x + ex * step,
        py = u.y + ey * step;
      if (u.def.air || !g.terrain.waterBlock(u.x, u.y, px, py, g.bridgeState)) {
        u.x = px;
        u.y = py;
        u.angle = datan2(ey, ex);
      }
      // not stalled: it is getting out
      u.stallT = 0;
      return;
    }
  }
  const nx = u.x + (dx / dd) * step,
    ny = u.y + (dy / dd) * step;
  // woods stop a vehicle: it slides along the edge instead of driving in. The road through a wood and a lane a tank
  // has ploughed are open
  if (woodsStop(g, u) && g.thickWood(nx, ny)) {
    const f = g.terrain.forestAt(nx, ny)!;
    {
      const ox = u.x - f.x,
        oy = u.y - f.y,
        ol = hyp(ox, oy) || 1;
      let sx = -oy / ol,
        sy = ox / ol;
      if (sx * dx + sy * dy < 0) {
        sx = -sx;
        sy = -sy;
      }
      const px = u.x + sx * step,
        py = u.y + sy * step;
      if (!g.thickWood(px, py)) {
        u.x = px;
        u.y = py;
        u.angle = datan2(sy, sx);
      }
      return;
    }
  }
  if (!u.def.air) {
    const blk = g.terrain.waterBlock(u.x, u.y, nx, ny, g.bridgeState);
    if (blk) {
      if (blk !== 'poly') {
        const tx_ = blk[1].x - blk[0].x,
          ty_ = blk[1].y - blk[0].y,
          L = hyp(tx_, ty_) || 1,
          ux = tx_ / L,
          uy = ty_ / L;
        const proj = (dx / dd) * step * ux + (dy / dd) * step * uy;
        const sx = u.x + ux * proj,
          sy = u.y + uy * proj;
        if (Math.abs(proj) > 0.05 && !g.terrain.waterBlock(u.x, u.y, sx, sy, g.bridgeState)) {
          u.x = sx;
          u.y = sy;
          u.angle = datan2(uy * Math.sign(proj), ux * Math.sign(proj));
          return;
        }
      }
      if (!u.detour) {
        const b = g.terrain.nearestBridge(u, 900, g.bridgeState);
        if (b) u.detour = b;
      }
      return;
    }
  }
  u.x = nx;
  u.y = ny;
  u.angle = datan2(dy, dx);
  // a tank ploughing through flattens the trees into a lane that stays
  if (!u.def.air && !u.def.troop && g.modeOf(u) === 'plow' && g.terrain.forestAt(u.x, u.y)) g.fell(u.x, u.y, u.def.r, u.angle);
}

/**
 * the nearest building that stands across the next `ahead` of a ground unit's way (unit vector ux, uy), unless the
 * goal is the building itself; trenches, minefields and bridges are not in anyone's way
 */
function blockingStruct(g: Game, u: Unit, ux: number, uy: number, ahead: number, tx: number, ty: number) {
  let best = null as null | { x: number; y: number; r: number },
    bt = Infinity;
  for (const s of g.structs) {
    if (s.dead || s.def.trench || s.def.mine || s.def.bridge) continue;
    // going to the building itself
    if (hyp(tx - s.x, ty - s.y) < s.r + u.def.r + 12) continue;
    const rx = s.x - u.x,
      ry = s.y - u.y,
      t = rx * ux + ry * uy;
    if (t <= 0 || t > ahead + s.r) continue;
    const side = Math.abs(rx * uy - ry * ux);
    if (side < s.r + u.def.r + 4 && t < bt) {
      bt = t;
      best = s;
    }
  }
  return best;
}

/** woods stop this unit: every ground vehicle, unless it is a tank ploughing through. Squads walk through */
export function woodsStop(g: Game, u: Unit): boolean {
  return !u.def.air && !u.def.troop && g.modeOf(u) !== 'plow';
}

/** of the woods a point is in, the one whose edge is nearest (woods are ellipses half again as wide as tall) */
function nearestEdgeWood(g: Game, x: number, y: number) {
  let best: { x: number; y: number; r: number } | null = null,
    bn = -1;
  for (const f of g.terrain.forestPx) {
    const n = hyp((x - f.x) / (f.r * 1.3), (y - f.y) / f.r);
    if (n <= 1 && n > bn) {
      bn = n;
      best = f;
    }
  }
  return best;
}

/** the nearest wood across the next `ahead` of a vehicle's way, unless it is inside one already or going into one */
function blockingWood(g: Game, u: Unit, ux: number, uy: number, ahead: number, tx: number, ty: number) {
  if (g.terrain.forestAt(u.x, u.y) || g.terrain.forestAt(tx, ty)) return null;
  // a straight way through on a ploughed lane or the road: no need to go round
  if (g.felled.size) {
    let open = true;
    for (let d = 6; d <= ahead + 40 && open; d += 6) if (g.thickWood(u.x + ux * d, u.y + uy * d)) open = false;
    if (open) return null;
  }
  let best = null as null | { x: number; y: number; r: number },
    bt = Infinity;
  for (const f of g.terrain.forestPx) {
    const rr = f.r * 1.3,
      rx = f.x - u.x,
      ry = f.y - u.y,
      t = rx * ux + ry * uy;
    if (t <= 0 || t > ahead + rr) continue;
    const side = Math.abs(rx * uy - ry * ux);
    if (side < rr + u.def.r + 4 && t < bt) {
      bt = t;
      best = { x: f.x, y: f.y, r: rr };
    }
  }
  return best;
}

export function moveAway(u: Unit, t: Pt, dt: number) {
  const dx = u.x - t.x,
    dy = u.y - t.y,
    dd = hyp(dx, dy) || 1;
  const step = u.def.speed * dt;
  u.x += (dx / dd) * step;
  u.y += (dy / dd) * step;
}

export function separate(g: Game) {
  // only ground units push each other and buildings apart: aircraft (flying, landed, or grounded) pass over everything and nothing pushes them
  const ground: Unit[] = [];
  for (const u of g.units) if (!u.dead && !u.def.air && !u.aboard && !u.inside) ground.push(u);
  for (let i = 0; i < ground.length; i++) {
    const a = ground[i];
    for (let j = i + 1; j < ground.length; j++) {
      const b = ground[j];
      const dx = b.x - a.x,
        dy = b.y - a.y,
        min = a.def.r + b.def.r + 2;
      const d2 = dx * dx + dy * dy;
      if (d2 < min * min && d2 > 0.01) {
        const dd = Math.sqrt(d2),
          push = ((min - dd) / 2) * 0.6,
          nx = dx / dd,
          ny = dy / dd;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      } else if (d2 <= 0.01) {
        a.x += g.rand(-1, 1);
        a.y += g.rand(-1, 1);
      }
    }
    for (const s of g.structs) {
      if (s.dead || s.def.trench || s.def.mine || s.def.bridge) continue;
      const dx = a.x - s.x,
        dy = a.y - s.y,
        min = s.r + a.def.r + 3,
        d2 = dx * dx + dy * dy;
      if (d2 < min * min) {
        const dd = Math.sqrt(d2) || 1;
        a.x = s.x + (dx / dd) * min;
        a.y = s.y + (dy / dd) * min;
      }
    }
  }
  for (const u of g.units) {
    u.x = clamp(u.x, 6, W - 6);
    u.y = clamp(u.y, 6, (u.def.air ? H : H_LAND) - 6);
  }
}
