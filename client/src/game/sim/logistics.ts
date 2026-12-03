// Trucks: supply runs to held towns, grain and oil from the sites to the supply stock, trade convoys to the border and back,
// ammunition trucks for the guns, capture of unescorted trucks, and the pumping stations' repair crews.
import { UA, RU, UNITS, TRUCK_LOAD, TRUCK_PERIOD, TEAMS, SCORE, FOOD, SUPPLY, REPAIR, TOWN, SITE_BOOST } from '../data';
import { W } from '../map';
import { hyp, dist } from '../dmath';
import type { Unit, Struct, Site, Pt } from '../types';
import type { Game } from './game';
import { MOVE } from './orders';
import { planRoute, stepMove } from './movement';
import { killUnit } from './combat';
import { remember } from './entity';
import { wet, WET } from './wet';

/** artillery shells: slow refill beside the depot or headquarters, trucks for guns in the field */
export function updateAmmo(g: Game, dt: number) {
  g.ammoT -= dt;
  if (g.ammoT > 0) return;
  g.ammoT = 4;
  for (const T of [UA, RU]) {
    let needy: Unit | null = null,
      worst = 0.5;
    for (const u of g.units) {
      if (u.dead || u.team !== T || !u.def.ammo) continue;
      const max = u.def.ammo;
      if (
        u.ammo! < max &&
        g.structs.some(
          s =>
            !s.dead && s.team === T && s.build >= 1 && (s.type === 'artyDepot' || s.type === 'hq') && dist(s, u) < 140
        )
      ) {
        // the depot hands out a shell at a time, each paid from the stock
        if (g.food[T] >= SUPPLY.perShell) {
          g.food[T] -= SUPPLY.perShell;
          u.ammo = Math.min(max, u.ammo! + 1);
          u.ammoWarned = false;
        }
        continue;
      }
      if (u.ammoTruckId !== undefined && g.find(u.ammoTruckId)) continue;
      u.ammoTruckId = undefined;
      const frac = u.ammo! / max;
      if (frac < worst) {
        worst = frac;
        needy = u;
      }
    }
    if (needy) spawnAmmoTruck(g, T, needy);
  }
}

export function spawnAmmoTruck(g: Game, team: number, gun: Unit) {
  const hq = g.hq(team);
  if (!hq || g.freePeople(team) < g.crewOf(UNITS.truck, team) || g.food[team] < SUPPLY.perShell * 2) return;
  const u = g.makeUnit('truck', team, hq.x + g.rand(-20, 20), hq.y + (team === UA ? -(hq.r + 22) : hq.r + 22));
  u.cargo = 'ammo';
  u.value = 150;
  u.dest = gun;
  u.order = MOVE(gun.x + g.rand(-20, 20), gun.y + g.rand(-20, 20));
  planRoute(g, u, u.order.x, u.order.y);
  g.units.push(u);
  gun.ammoTruckId = u.id;
  g.notify(team, 'Ammunition truck leaving for the ' + gun.def.label[team].toLowerCase());
}

export function updateDepots(g: Game, dt: number) {
  for (const d of g.depots.concat(g.resources)) {
    // rain and snow put the fire out fast
    if (d.burnT > 0) d.burnT -= dt * (wet(g) ? WET.douse : 1);
    let a = 0,
      b = 0;
    const first: (Unit | null)[] = [null, null];
    for (const u of g.units) {
      if (u.dead || !u.def.canCapture || u.aboard) continue;
      if (dist(u, d) <= d.r) {
        if (u.team === UA) a++;
        else b++;
        if (!first[u.team]) first[u.team] = u;
      }
    }
    let team = -1;
    if (a > 0 && b === 0) team = UA;
    else if (b > 0 && a === 0) team = RU;
    if (team >= 0 && d.owner !== team) {
      if (d.capTeam !== team) {
        d.capTeam = team;
        d.cap = 0;
      }
      d.cap += dt;
      if (d.cap >= 5) {
        const was = d.owner;
        d.owner = team;
        d.cap = 0;
        d.capTeam = -1;
        d.supplyT = 6;
        if (!d.isRes) {
          // the captor takes a share of what the warehouse held; the rest is lost in the fighting
          const loot = Math.floor(d.stock * TOWN.loot);
          d.stock = 0;
          d.heldT = 0;
          d.cashT = TOWN.firstTruck;
          if (loot > 0) {
            g.funds[team] += loot;
            g.stats.looted[team] += loot;
            g.notify(team, 'Looted ' + loot + ' from the ' + d.name + ' warehouse');
            g.effects.push({ kind: 'text', x: d.x, y: d.y - 20, t: 0, dur: 1.5, team, text: 'looted +' + loot });
          }
        }
        g.notify(team, d.name + ' captured');
        if (was >= 0) {
          g.notify(
            was,
            d.name +
              ' lost' +
              (d.kind === 'gas' ? ': gas income and supplies fall' : d.kind === 'wheat' ? ': fewer supplies' : '')
          );
          g.alert(was, d.x, d.y, d.name + ' lost');
        }
        g.addLog(team, 'capture', TEAMS[team].name + ' captured ' + d.name);
        g.stats.score[team] += SCORE.capture;
        g.capturesN[team]++;
        const cap = first[team];
        if (cap) {
          remember(cap, 'took ' + d.name);
          g.bark('capture', cap);
          const friend = g.units.find(
            o => o !== cap && !o.dead && o.team === team && o.def.troop && dist(o, cap) < 220
          );
          if (friend) g.bark('reply', friend, 0.9);
        }
      }
    } else {
      d.cap = Math.max(0, d.cap - dt);
      if (d.cap === 0) d.capTeam = -1;
    }
    // a town cut off from its headquarters (Front mode) fills no warehouse and gets no trucks
    if (d.owner >= 0 && (!d.isRes || d.burnT <= 0) && !d.cut) {
      if (!d.isRes) {
        d.heldT += dt;
        d.stock = Math.min(TOWN.cap, d.stock + g.townRate(d) * dt);
        d.cashT -= dt;
        if (d.cashT <= 0)
          d.cashT = d.stock >= TOWN.minLoad && spawnCashTruck(g, d.owner, d) ? TRUCK_PERIOD : TOWN.retry;
      }
      d.supplyT -= dt;
      if (d.supplyT <= 0) {
        d.supplyT = TRUCK_PERIOD;
        spawnTruck(g, d.owner, d);
      }
    }
  }
  for (const ps of g.pumpSites) {
    if (ps.struct && !ps.struct.dead) continue;
    ps.rebuildT -= dt;
    if (ps.rebuildT > 0) continue;
    const enemyNear = g.units.some(
      u => !u.dead && u.team === 1 - ps.team && !u.def.air && !u.def.auto && dist(u, ps) < 250
    );
    if (enemyNear) continue;
    ps.struct = g.makeStruct('pump', ps.team, ps.x, ps.y, false);
    g.structs.push(ps.struct);
    g.notify(ps.team, 'Repair crews are rebuilding the pumping station');
  }
}

/** a damaged net or pylon of this side that no crew is on its way to */
function needsRepair(g: Game, team: number): Struct | null {
  const taken = new Set<number>();
  for (const u of g.units)
    if (!u.dead && u.type === 'repairTruck' && u.team === team && u.dest) taken.add((u.dest as Struct).id);
  let best: Struct | null = null,
    bd = Infinity;
  const hq = g.hq(team);
  for (const s of g.structs) {
    if (
      s.dead ||
      s.team !== team ||
      s.build < 1 ||
      !(s.def.netR || s.def.pylon) ||
      s.hp >= s.def.hp - 1 ||
      taken.has(s.id)
    )
      continue;
    const dd = hq ? dist(hq, s) : 0;
    if (dd < bd) {
      bd = dd;
      best = s;
    }
  }
  return best;
}

/** repair crews: when a net or pylon is damaged a truck leaves the headquarters for it */
export function updateRepairs(g: Game, dt: number) {
  for (const T of [UA, RU]) {
    g.repairT[T] -= dt;
    if (g.repairT[T] > 0) continue;
    g.repairT[T] = REPAIR.period;
    const hq = g.hq(T);
    if (!hq || g.freePeople(T) < 1) continue;
    const target = needsRepair(g, T);
    if (!target) continue;
    const u = g.makeUnit('repairTruck', T, hq.x + g.rand(-20, 20), hq.y + (T === UA ? -(hq.r + 22) : hq.r + 22));
    u.cargo = 'repair';
    u.dest = target;
    u.order = MOVE(target.x, target.y);
    planRoute(g, u, target.x, target.y);
    g.units.push(u);
    g.notify(
      T,
      'Repair crew leaving for the ' +
        target.def.label.toLowerCase() +
        ' near ' +
        g.map.nearestPlace(target.x, target.y)
    );
  }
}

export function spawnTruck(g: Game, team: number, d: Site) {
  const hq = g.hq(team);
  if (!hq || g.freePeople(team) < g.crewOf(UNITS.truck, team)) return;
  if (d.isRes) {
    // gas flows to the trucks only through a whole pipeline
    if (d.kind === 'gas' && !g.pipelineIntact(team)) return;
    const u = g.makeUnit('truck', team, d.x + g.rand(-20, 20), d.y + g.rand(-20, 20));
    u.cargo = d.kind === 'wheat' ? 'grain' : 'oil';
    u.src = d;
    u.dest = hq;
    u.order = MOVE(hq.x + g.rand(-30, 30), hq.y + (team === UA ? -(hq.r + 24) : hq.r + 24));
    planRoute(g, u, u.order.x, u.order.y);
    g.units.push(u);
    return;
  }
  // the truck takes supplies from the stock for the town's stores; with nothing to carry it stays home
  const load = Math.max(0, Math.min(g.food[team], FOOD.truckLoad, FOOD.townCap - (d.food || 0)));
  if (load <= 0) return;
  const u = g.makeUnit('truck', team, hq.x + g.rand(-20, 20), hq.y + (team === UA ? -(hq.r + 22) : hq.r + 22));
  u.cargo = 'supply';
  u.food = load;
  g.food[team] -= u.food;
  u.dest = d;
  u.order = MOVE(d.x + g.rand(-20, 20), d.y + g.rand(-20, 20));
  planRoute(g, u, u.order.x, u.order.y);
  g.units.push(u);
}

/** the cash truck: it leaves a held town with everything in the warehouse and pays when it reaches the headquarters */
export function spawnCashTruck(g: Game, team: number, d: Site): boolean {
  const hq = g.hq(team);
  if (!hq || g.freePeople(team) < g.crewOf(UNITS.truck, team)) return false;
  const u = g.makeUnit('truck', team, d.x + g.rand(-20, 20), d.y + g.rand(-20, 20));
  u.cargo = 'cash';
  u.value = Math.floor(d.stock);
  d.stock -= u.value;
  u.src = d;
  u.dest = hq;
  u.order = MOVE(hq.x + g.rand(-30, 30), hq.y + (team === UA ? -(hq.r + 24) : hq.r + 24));
  planRoute(g, u, u.order.x, u.order.y);
  g.units.push(u);
  return true;
}

/** where a side's trade convoys leave the map: Ukraine west, Russia east */
export function tradeEdge(g: Game, team: number): Pt {
  const [ua, ru] = g.map.tradeEdges;
  return team === UA ? { x: 12, y: g.map.geo(ua[0], ua[1]).y } : { x: W - 12, y: g.map.geo(ru[0], ru[1]).y };
}

export function truckValue(u: Unit): number {
  return u.value != null
    ? u.value
    : u.cargo === 'oil'
      ? 120
      : u.cargo === 'grain'
        ? 60
        : u.cargo === 'aid'
          ? 100
          : TRUCK_LOAD;
}

export function spawnTradeConvoy(g: Game, team: number) {
  const hq = g.hq(team);
  if (!hq || g.freePeople(team) < g.crewOf(UNITS.truck, team)) return;
  const u = g.makeUnit('truck', team, hq.x + g.rand(-20, 20), hq.y + (team === UA ? -(hq.r + 22) : hq.r + 22));
  u.cargo = 'export';
  u.value = 80 + 40 * g.wheatHeld(team) + 40 * g.resources.filter(r => r.kind === 'gas' && r.owner === team).length;
  const edge = tradeEdge(g, team);
  u.dest = edge;
  u.order = MOVE(edge.x, edge.y);
  planRoute(g, u, edge.x, edge.y);
  g.units.push(u);
  g.notify(
    team,
    'Trade convoy leaving for ' +
      (team === UA ? 'the NATO border' : 'the Russian interior') +
      ' with ' +
      u.value +
      ' worth of grain and gas'
  );
}

export function updateTrade(g: Game, dt: number) {
  for (const T of [UA, RU]) {
    g.tradeT[T] -= dt;
    if (g.tradeT[T] <= 0) {
      g.tradeT[T] = 75;
      spawnTradeConvoy(g, T);
    }
  }
  for (const u of g.units) {
    if (u.dead || u.type !== 'truck') continue;
    const E = 1 - u.team;
    const captor = g.units.find(o => !o.dead && o.team === E && o.def.troop && dist(o, u) < 45);
    if (!captor) continue;
    if (g.units.some(o => !o.dead && o.team === u.team && !o.def.air && !o.def.auto && dist(o, u) < 120)) continue;
    const val = truckValue(u),
      loser = u.team;
    u.team = E;
    u.seenBy = [E === UA, E === RU];
    u.cargo = 'captured';
    u.value = val;
    u.src = null;
    u.detour = null;
    u.path = null;
    const hq = g.hq(E);
    if (!hq) {
      killUnit(g, u, true);
      continue;
    }
    u.dest = hq;
    u.order = MOVE(hq.x + g.rand(-30, 30), hq.y + (E === UA ? -(hq.r + 24) : hq.r + 24));
    planRoute(g, u, u.order.x, u.order.y);
    g.captured[E]++;
    g.addLog(E, 'truck', TEAMS[E].name + ' captured a truck worth ' + val + ' near ' + g.map.nearestPlace(u.x, u.y));
    g.effects.push({ kind: 'mark', x: u.x, y: u.y, t: 0, dur: 0.8, green: true });
    g.notify(E, 'Captured an enemy truck carrying ' + val + ' worth of supplies: it is driving to your headquarters');
    g.notify(loser, 'Your truck was captured');
  }
}

export function updateTruck(g: Game, u: Unit, dt: number) {
  const px = u.x,
    py = u.y;
  const dest = u.dest as ((Struct | Site | Pt) & { dead?: boolean; r?: number; owner?: number }) | null;
  if (
    u.cargo === 'export' ||
    u.cargo === 'aid' ||
    u.cargo === 'captured' ||
    u.cargo === 'cash' ||
    u.cargo === 'sale' ||
    u.cargo === 'nato' ||
    u.cargo === 'purchase'
  ) {
    if (!dest || dest.dead) {
      killUnit(g, u, true);
      return;
    }
    stepMove(g, u, u.order.x, u.order.y, dt);
    if (hyp(u.x - px, u.y - py) < 0.15) {
      u.stuck = (u.stuck || 0) + dt;
      if (u.stuck > 12) {
        killUnit(g, u, true);
        return;
      }
    } else u.stuck = 0;
    const arriveR = u.cargo === 'export' || u.cargo === 'sale' || u.cargo === 'nato' ? 30 : (dest.r || 0) + 40;
    if (dist(u, dest) < arriveR) {
      if (u.cargo === 'nato') {
        // supplies for NATO: credit towards a fighter, no funds
        g.natoCredit += u.value || 0;
        g.notify(u.team, 'Supplies handed to NATO: +' + u.value + ' credit towards an F-16');
      } else if (u.cargo === 'sale') {
        // a lot of supplies sold: paid at the border, nothing comes back
        g.funds[u.team] += u.value || 0;
        g.tradeTotal[u.team] += u.value || 0;
        g.notify(u.team, 'Supplies sold at the border: +' + u.value + ' funds');
      } else if (u.cargo === 'purchase') {
        g.food[u.team] += u.food || 0;
        g.stats.deliveries[u.team]++;
        g.effects.push({
          kind: 'text',
          x: u.x,
          y: u.y - 14,
          t: 0,
          dur: 1.2,
          team: u.team,
          text: 'bought: +' + (u.food || 0) + ' supplies',
        });
      } else if (u.cargo === 'export') {
        g.funds[u.team] += (u.value || 0) * g.teamMul(u.team) * g.logiMul(u.team);
        g.tradeTotal[u.team] += Math.round((u.value || 0) * g.logiMul(u.team));
        g.notify(u.team, 'Trade convoy crossed the border: +' + u.value + ' funds. Supplies are on the way back.');
        const hq = g.hq(u.team);
        if (hq) {
          const back = g.makeUnit('truck', u.team, u.x, u.y);
          back.cargo = 'aid';
          back.value = 100;
          back.dest = hq;
          back.order = MOVE(hq.x + g.rand(-30, 30), hq.y + (u.team === UA ? -(hq.r + 24) : hq.r + 24));
          planRoute(g, back, back.order.x, back.order.y);
          g.units.push(back);
        }
      } else {
        g.funds[u.team] += (u.value || 0) * g.teamMul(u.team) * g.logiMul(u.team);
        g.stats.deliveries[u.team]++;
        g.effects.push({
          kind: 'text',
          x: u.x,
          y: u.y - 14,
          t: 0,
          dur: 1.2,
          team: u.team,
          text:
            u.cargo === 'cash'
              ? 'warehouse: +' + Math.round((u.value || 0) * g.logiMul(u.team))
              : (u.cargo === 'aid' ? 'aid: +' : 'captured: +') + u.value,
        });
      }
      g.effects.push({ kind: 'mark', x: u.x, y: u.y, t: 0, dur: 0.6, green: true });
      killUnit(g, u, true);
    }
    return;
  }
  if (u.cargo === 'repair') {
    // the crew: drive to the break, park, mend it, then the next one, then home
    let target = dest as Struct | null;
    if (!target || target.dead || target.hp >= target.def.hp) {
      target = needsRepair(g, u.team);
      u.dest = target;
      if (!target) {
        const hq = g.hq(u.team);
        if (!hq || dist(u, hq) < hq.r + 90) {
          killUnit(g, u, true);
          return;
        }
        if (u.order.kind !== 'move' || hyp(u.order.x - hq.x, u.order.y - hq.y) > 60) {
          u.order = MOVE(hq.x, hq.y + (u.team === UA ? -(hq.r + 24) : hq.r + 24));
          planRoute(g, u, u.order.x, u.order.y);
        }
        stepMove(g, u, u.order.x, u.order.y, dt);
        return;
      }
      u.order = MOVE(target.x, target.y);
      planRoute(g, u, target.x, target.y);
    }
    // the crew works from the roadside: within cable reach of the break
    if (dist(u, target) > target.r + 64) {
      stepMove(g, u, u.order.x, u.order.y, dt);
      if (hyp(u.x - px, u.y - py) < 0.15) {
        u.stuck = (u.stuck || 0) + dt;
        if (u.stuck > 12) killUnit(g, u, true);
      } else u.stuck = 0;
      return;
    }
    target.hp = Math.min(target.def.hp, target.hp + REPAIR.rate * dt);
    if (g.rng.next() < dt * 1.5)
      g.effects.push({ kind: 'heal', x: target.x + g.rand(-10, 10), y: target.y - 8, t: 0, dur: 0.8 });
    if (target.hp >= target.def.hp) {
      g.effects.push({ kind: 'mark', x: target.x, y: target.y, t: 0, dur: 0.6, green: true });
      g.notify(u.team, target.def.label + ' repaired near ' + g.map.nearestPlace(target.x, target.y));
    }
    return;
  }
  const stuckCheck = () => {
    if (hyp(u.x - px, u.y - py) < 0.15) {
      u.stuck = (u.stuck || 0) + dt;
      if (u.stuck > 10) {
        killUnit(g, u, true);
        return true;
      }
    } else u.stuck = 0;
    return false;
  };
  if (u.cargo === 'ammo') {
    const gun = dest as Unit | null;
    if (!gun || gun.dead) {
      killUnit(g, u, true);
      return;
    }
    if (hyp(gun.x - u.order.x, gun.y - u.order.y) > 60) {
      u.order = MOVE(gun.x, gun.y);
      planRoute(g, u, gun.x, gun.y);
    }
    stepMove(g, u, u.order.x, u.order.y, dt);
    if (stuckCheck()) return;
    if (dist(u, gun) < 80) {
      let n = 0;
      for (const o of g.units)
        if (!o.dead && o.team === u.team && o.def.ammo && dist(o, u) < 120) {
          // the shells are paid from the stock as they are handed over; a short stock fills the guns part way
          const k = Math.max(0, Math.min(o.def.ammo - o.ammo!, Math.floor(g.food[u.team] / SUPPLY.perShell)));
          g.food[u.team] -= k * SUPPLY.perShell;
          o.ammo = o.ammo! + k;
          o.ammoTruckId = undefined;
          if (k > 0) {
            o.ammoWarned = false;
            n++;
          }
        }
      g.effects.push({ kind: 'mark', x: u.x, y: u.y, t: 0, dur: 0.6, green: true });
      g.effects.push({
        kind: 'text',
        x: u.x,
        y: u.y - 14,
        t: 0,
        dur: 1.2,
        team: u.team,
        text: n ? 'shells for ' + n + ' gun' + (n === 1 ? '' : 's') : 'no supplies for shells',
      });
      killUnit(g, u, true);
    }
    return;
  }
  if (u.cargo === 'grain' || u.cargo === 'oil') {
    if (!dest || dest.dead) {
      killUnit(g, u, true);
      return;
    }
    stepMove(g, u, u.order.x, u.order.y, dt);
    if (stuckCheck()) return;
    if (dist(u, dest) < (dest.r || 0) + 40) {
      // a silo beside the field doubles what its trucks carry; grain and oil both go into the supply stock
      const grain =
        FOOD.grainLoad *
        (u.cargo === 'grain' && u.src && g.siteBoost(u.src, u.team) ? SITE_BOOST.grain : 1) *
        g.logiMul(u.team);
      g.food[u.team] += grain;
      if (u.cargo === 'grain' && u.team === UA) g.support = Math.min(100, g.support + 2);
      g.stats.deliveries[u.team]++;
      g.effects.push({ kind: 'mark', x: u.x, y: u.y, t: 0, dur: 0.6, green: true });
      g.effects.push({
        kind: 'text',
        x: u.x,
        y: u.y - 14,
        t: 0,
        dur: 1.2,
        team: u.team,
        text: (u.cargo === 'grain' ? 'grain: +' : 'oil: +') + Math.round(grain) + ' supplies',
      });
      killUnit(g, u, true);
    }
    return;
  }
  if (!dest || dest.owner !== u.team) {
    killUnit(g, u, true);
    return;
  }
  stepMove(g, u, u.order.x, u.order.y, dt);
  if (stuckCheck()) return;
  if (dist(u, dest) < 40) {
    const rations = Math.round((u.food || 0) * g.logiMul(u.team));
    (dest as Site).food = Math.min(FOOD.townCap, ((dest as Site).food || 0) + rations);
    g.stats.deliveries[u.team]++;
    g.effects.push({ kind: 'mark', x: u.x, y: u.y, t: 0, dur: 0.6, green: true });
    g.effects.push({
      kind: 'text',
      x: u.x,
      y: u.y - 14,
      t: 0,
      dur: 1.2,
      team: u.team,
      text: '+' + rations + ' supplies',
    });
    killUnit(g, u, true);
  }
}
