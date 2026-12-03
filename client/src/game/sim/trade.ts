// Trade. Supplies are worth money: a side sells a lot of them at the border for funds, or buys a lot that a truck
// brings home, at prices that move with every deal and drift back over a few minutes. Buying always costs more than
// selling pays. The goods travel by truck, so a raided truck loses the deal.
// The technology exchange: Ukraine deals with NATO, Russia with its partners. A side sells a licence for an item it
// has researched (paid once, and it keeps the item), or buys an item outright from a short list that changes every
// few minutes, at a premium. Ukraine's purchases need public support.
import { UA, UNITS, UPGRADES, TRADE, TEAMS, NATO, upgLabel } from '../data';
import type { Game } from './game';
import { MOVE } from './orders';
import { planRoute } from './movement';
import { tradeEdge } from './logistics';
import { acquireEffects } from './commands';

/** funds the next lot of supplies sells for, and what the next one costs to buy */
export function sellPrice(g: Game, team: number): number {
  return Math.round(g.price[team]);
}
export function buyPrice(g: Game, team: number): number {
  return Math.round(g.price[team] * TRADE.spread);
}

/** what a licence for this item pays, and what buying it outright costs */
export function licenceValue(key: string): number {
  return Math.round(UPGRADES[key].cost * TRADE.licence);
}
export function techPrice(key: string): number {
  return Math.round(UPGRADES[key].cost * TRADE.premium);
}

/** the items on a side's offer list right now: a window that moves along the side's pool every offer period */
export function offersOf(g: Game, team: number): string[] {
  const pool = TRADE.pools[team],
    k = g.offerRound[team];
  const out: string[] = [];
  for (let i = 0; i < TRADE.offers; i++) out.push(pool[(k * TRADE.offers + i) % pool.length]);
  return out;
}

/** prices drift back toward the resting price; the offer lists turn over */
export function updatePrices(g: Game, dt: number) {
  for (const T of [0, 1]) {
    g.price[T] += (TRADE.base - g.price[T]) * Math.min(1, dt / TRADE.recover);
    g.offerT[T] -= dt;
    if (g.offerT[T] <= 0) {
      g.offerT[T] = TRADE.offerPeriod;
      g.offerRound[T]++;
      const fresh = offersOf(g, T).filter(k => !g.upgrades[T][k]);
      if (fresh.length)
        g.notify(
          T,
          (T === UA ? 'NATO' : 'Our partners') +
            ' now offer ' +
            fresh.map(k => upgLabel(T, k)).join(', ') +
            ' (Trade tab)'
        );
    }
  }
}

function canSendTruck(g: Game, team: number): boolean {
  return !!g.hq(team) && g.freePeople(team) >= g.crewOf(UNITS.truck, team);
}

/** a lot of supplies leaves the stock now and is paid for when its truck reaches the border */
export function sellSupplies(g: Game, team: number) {
  if (g.food[team] < TRADE.lot) return g.notify(team, 'Not enough supplies to sell: a lot is ' + TRADE.lot);
  if (!canSendTruck(g, team)) return g.notify(team, 'No crew free for the trade truck');
  const hq = g.hq(team)!;
  const price = sellPrice(g, team);
  g.food[team] -= TRADE.lot;
  g.price[team] = Math.max(TRADE.min, g.price[team] * (1 - TRADE.step));
  const u = g.makeUnit('truck', team, hq.x + g.rand(-20, 20), hq.y + (team === UA ? -(hq.r + 22) : hq.r + 22));
  u.cargo = 'sale';
  u.value = price;
  const edge = tradeEdge(g, team);
  u.dest = edge;
  u.order = MOVE(edge.x, edge.y);
  planRoute(g, u, edge.x, edge.y);
  g.units.push(u);
  g.notify(
    team,
    TRADE.lot +
      ' supplies on the way to ' +
      (team === UA ? 'the NATO border' : 'the Russian interior') +
      ': ' +
      price +
      ' funds when the truck arrives'
  );
}

/** a lot of supplies is paid for now and a truck brings it from the border */
export function buySupplies(g: Game, team: number) {
  const price = buyPrice(g, team);
  if (g.funds[team] < price) return g.notify(team, 'Not enough funds: a lot of supplies costs ' + price);
  if (!g.hq(team)) return;
  g.funds[team] -= price;
  g.price[team] = Math.min(TRADE.max, g.price[team] * (1 + TRADE.step));
  const edge = tradeEdge(g, team),
    hq = g.hq(team)!;
  const u = g.makeUnit('truck', team, edge.x, edge.y);
  u.cargo = 'purchase';
  u.food = TRADE.lot;
  u.value = price;
  u.dest = hq;
  u.order = MOVE(hq.x + g.rand(-30, 30), hq.y + (team === UA ? -(hq.r + 24) : hq.r + 24));
  planRoute(g, u, u.order.x, u.order.y);
  g.units.push(u);
  g.notify(team, 'Bought ' + TRADE.lot + ' supplies for ' + price + ': a truck is bringing them from the border');
}

/** a licence for an item the side has researched: paid once, the side keeps the item */
export function sellLicence(g: Game, team: number, key: string) {
  const u = UPGRADES[key];
  if (!u || !g.upgrades[team][key]) return g.notify(team, 'Only what you have researched can be licensed');
  if (g.licences[team][key]) return g.notify(team, upgLabel(team, key) + ' is already licensed');
  const pay = licenceValue(key);
  g.licences[team][key] = true;
  g.funds[team] += pay;
  if (team === UA) g.support = Math.min(100, g.support + TRADE.licenceSupport);
  // drone technology is what NATO wants most: it counts towards a fighter as well
  if (team === UA && NATO.droneTech.includes(key)) {
    g.natoCredit += pay;
    g.notify(team, 'NATO credits the drone licence: +' + pay + ' towards an F-16');
  }
  g.notify(team, 'Licence for ' + upgLabel(team, key) + ' sold: +' + pay + ' funds');
  g.addLog(team, 'research', TEAMS[team].name + ' licensed ' + upgLabel(team, key));
}

/** buy an item on the offer list outright */
export function buyTech(g: Game, team: number, key: string) {
  const u = UPGRADES[key];
  if (!u || g.upgrades[team][key]) return;
  if (!offersOf(g, team).includes(key)) return g.notify(team, upgLabel(team, key) + ' is not on offer now');
  if (team === UA && g.support < TRADE.supportMin)
    return g.notify(team, 'NATO sells only while public support is ' + TRADE.supportMin + '% or more');
  if (u.requires && !g.upgrades[team][u.requires])
    return g.notify(team, 'Needs ' + upgLabel(team, u.requires) + ' first');
  const price = techPrice(key);
  if (g.funds[team] < price) return g.notify(team, 'Not enough funds: ' + upgLabel(team, key) + ' costs ' + price);
  g.funds[team] -= price;
  g.upgrades[team][key] = true;
  g.notify(team, upgLabel(team, key) + ' bought from ' + (team === UA ? 'NATO' : 'our partners'));
  g.addLog(team, 'research', TEAMS[team].name + ' bought ' + upgLabel(team, key));
  acquireEffects(g, team, key);
}
