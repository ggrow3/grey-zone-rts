// Supplies: one stock at each headquarters feeds the whole front. Wheat fields and gas sites send their trucks to it,
// the kitchens add a little, supply trucks carry it to the held towns, and every squad and vehicle refills its meter
// from what is near it: the stock within reach of the headquarters, a town's stores at the front, nothing in between.
// A squad eats; a vehicle burns its supplies as it drives. A squad out of supplies fights and walks worse, a vehicle
// out of them crawls. Shells and bombs are paid from the stock too (logistics.ts, units.ts).
import { UA, RU, FOOD, SUPPLY, SITE_BOOST, FUEL_USERS, UNITS, GRENADE } from '../data';
import { dist } from '../dmath';
import type { Game } from './game';

/** what a new unit of this type takes from the stock when queued: a squad's pack or a vehicle's tank */
export function supplyPack(type: string): number {
  const d = UNITS[type];
  return d && d.troop ? FOOD.rations : FUEL_USERS.has(type) ? SUPPLY.vehicleMax : 0;
}

export function updateFood(g: Game, dt: number) {
  const hqs = [g.hq(UA), g.hq(RU)];
  const hungry = [0, 0],
    dry = [0, 0];
  let firstHungry: [{ x: number; y: number } | null, { x: number; y: number } | null] = [null, null];
  const firstDry: [{ x: number; y: number } | null, { x: number; y: number } | null] = [null, null];
  // the headquarters' own kitchens
  for (const T of [UA, RU]) g.food[T] += FOOD.kitchens[T] * dt;
  for (const u of g.units) {
    if (u.dead || u.team < 0) continue;
    const troop = !!u.def.troop;
    if (!troop && !FUEL_USERS.has(u.type)) continue;
    const max = troop ? FOOD.rations : SUPPLY.vehicleMax;
    if (u.rations === undefined) u.rations = max;
    // squads eat; vehicles burn a little standing still (driving burns more, in movement.ts)
    u.rations = Math.max(0, u.rations - (troop ? FOOD.eat : SUPPLY.idleUse) * dt);
    let need = Math.min(max - u.rations, FOOD.resupply * dt);
    // grenades come back, one at a time, near the headquarters or a stocked town
    const hq = hqs[u.team];
    const gmax = u.def.grenades || 0;
    if (troop && gmax && (u.grenades ?? gmax) < gmax) {
      const home = hq && dist(u, hq) <= FOOD.hqRange;
      const town = !home && g.depots.some(d0 => d0.owner === u.team && (d0.food || 0) > 0 && dist(u, d0) <= FOOD.townRange + d0.r);
      if ((home || town) && g.food[u.team] >= GRENADE.cost) {
        u.grenadeT = (u.grenadeT || 0) + dt;
        if (u.grenadeT >= GRENADE.refill) {
          u.grenadeT = 0;
          u.grenades = (u.grenades ?? gmax) + 1;
          g.food[u.team] -= GRENADE.cost;
        }
      }
    }
    // draw on the stock when close to the headquarters
    if (need > 0 && hq && dist(u, hq) <= FOOD.hqRange) {
      const take = Math.min(need, g.food[u.team]);
      g.food[u.team] -= take;
      u.rations += take;
      need -= take;
    }
    // else on the stores of a held town the trucks have stocked
    if (need > 0)
      for (const d of g.depots) {
        if (d.owner !== u.team || !d.food || d.cut || dist(u, d) > d.r + FOOD.townRange) continue;
        const take = Math.min(need, d.food);
        d.food -= take;
        u.rations += take;
        break;
      }
    if (u.rations <= 0) {
      if (troop) {
        hungry[u.team]++;
        if (!firstHungry[u.team]) firstHungry[u.team] = u;
      } else {
        dry[u.team]++;
        if (!firstDry[u.team]) firstDry[u.team] = u;
      }
    }
  }
  for (const T of [UA, RU]) {
    g.supply[T].hungry = hungry[T];
    g.supply[T].dry = dry[T];
    g.foodWarnT[T] -= dt;
    g.dryWarnT[T] -= dt;
    if (dry[T] > 0 && g.dryWarnT[T] <= 0) {
      g.dryWarnT[T] = 30;
      const p = firstDry[T]!;
      g.notify(
        T,
        dry[T] +
          ' vehicle' +
          (dry[T] > 1 ? 's are' : ' is') +
          ' out of supplies near ' +
          g.map.nearestPlace(p.x, p.y) +
          ': speed ' +
          Math.round(SUPPLY.emptySpeed * 100) +
          '%. Bring them back toward the headquarters or a stocked town'
      );
    }
    if (hungry[T] > 0) {
      if (g.foodWarnT[T] <= 0) {
        g.foodWarnT[T] = 25;
        const p = firstHungry[T]!;
        g.notify(
          T,
          hungry[T] +
            ' squad' +
            (hungry[T] > 1 ? 's are' : ' is') +
            ' out of supplies near ' +
            g.map.nearestPlace(p.x, p.y) +
            ': fire at ' +
            Math.round(FOOD.hungryFire * 100) +
            '%, speed ' +
            Math.round(FOOD.hungrySpeed * 100) +
            '%. Stock the nearest town with a supply truck or pull them back'
        );
        if (!g.foodWasHungry[T]) g.alert(T, p.x, p.y, 'Squad out of supplies');
      }
      g.foodWasHungry[T] = true;
    } else if (g.foodWasHungry[T]) {
      g.foodWasHungry[T] = false;
      g.notify(T, 'Every squad has supplies again');
    }
  }
}

/** supplies a side's stock gains a second from its kitchens, wheat fields and gas sites, minus what its squads eat and
 * its vehicles burn standing still */
export function foodRate(g: Game, team: number): number {
  // a field with a silo counts double
  let fields = 0;
  for (const r of g.resources)
    if (r.kind === 'wheat' && r.owner === team && r.burnT <= 0) fields += g.siteBoost(r, team) ? SITE_BOOST.grain : 1;
  // gas sites send oil trucks of supplies on the same round
  let wells = 0;
  for (const r of g.resources) if (r.kind === 'gas' && r.owner === team) wells++;
  let squads = 0,
    vehicles = 0;
  for (const u of g.units)
    if (u.team === team && !u.dead) {
      if (u.def.troop) squads++;
      else if (FUEL_USERS.has(u.type)) vehicles++;
    }
  return (
    FOOD.kitchens[team] +
    ((fields + wells) * FOOD.grainLoad * g.logiMul(team)) / FOOD.grainPeriod -
    squads * FOOD.eat -
    vehicles * SUPPLY.idleUse
  );
}
