// The computer opponent. Team-parametric; uses the game's seeded RNG so it is deterministic.
import { fighterBlock, fighterOf } from './sim/nato';
import { canEnter, capacity, occupants } from './sim/garrison';
import { NATO, UA, RU, UNITS, STRUCTS, UPGRADES, DIG_TIME, KITS, KIT_TYPES } from './data';
import type { Kit } from './data';
import { dist, hyp } from './dmath';
import type { Game } from './sim';
import { MOVE, ATTACK } from './sim';
import { planRoute } from './sim/movement';
import { embark, freeSeats } from './sim/transport';
import { canRearmAt } from './sim/kits';
import { supplyPack } from './sim/food';
import { buyPrice, offersOf, techPrice } from './sim/trade';

/** how the computer trades supplies: every `period` seconds it sells above `sellAbove`, buys below `buyBelow` while
 * it keeps `keep` funds after the price (two lots when it has more than `rich`); it builds no bomber with less than
 * `bomberStock` in the stock, and holds at most `bomberCap` of them */
export const BOT_TRADE = {
  period: 12,
  sellAbove: 900,
  buyBelow: 250,
  keep: 150,
  rich: 800,
  bomberStock: 200,
  bomberCap: 6,
  /** Ukraine sends a lot of supplies to NATO each round while its stock is above this and it has no F-16 */
  natoAbove: 650,
};
/** the computer's tanks plough their own way: once every `every` seconds, a tank on the move with at least `minWood`
 * of standing trees on its straight way within the next `look` (and no road to follow) puts its blade on; it takes
 * it off once no standing tree is left in that stretch */
export const BOT_PLOW = { every: 1, look: 260, minWood: 40 };
import { spawnShaheds } from './sim/strikes';
import { cutsIfTaken } from './sim/supplyline';
import type { Bot, BotTraits, Unit, Pt } from './types';

export function makeBot(team: number, staging: Pt): Bot {
  return {
    team,
    staging,
    spendT: 2,
    attackT: 0,
    shahedT: 240,
    warnT: 0,
    warnName: '',
    defendT: 0,
    artyT: 0,
    pending: null,
  };
}

function weightedPick(g: Game, table: [string, number][]): string {
  let sum = 0;
  for (const [, w] of table) sum += w;
  let r = g.rng.next() * sum;
  for (const [k, w] of table) {
    r -= w;
    if (r <= 0) return k;
  }
  return table[table.length - 1][0];
}

/** roll a personality: the same seed gives the same commander, another seed a different one */
function rollTraits(g: Game): BotTraits {
  const taste: Record<string, number> = {};
  for (const k of Object.keys(UNITS)) taste[k] = g.rand(0.55, 1.6);
  return {
    patience: g.rand(0.7, 1.4),
    focus: g.rand(0.45, 0.95),
    taste,
    tempo: g.rand(0.75, 1.3),
    scatter: g.rand(40, 110),
    doctrine: (['guns', 'air', 'armor', 'infantry', 'ew'] as const)[Math.floor(g.rng.next() * 5)],
  };
}

/** what each doctrine buys more of */
const DOCTRINE: Record<BotTraits['doctrine'], Record<string, number>> = {
  guns: { howitzer: 1.8, mlrs: 1.8, mavic: 1.5 },
  air: { fpv: 1.5, fiberFpv: 1.6, bomber: 1.6, interceptor: 1.3, lancet: 1.4, liutyi: 1.4 },
  armor: { tank: 2, ifv: 1.8, ugv: 1.6 },
  infantry: { infantry: 1.5, merc: 1.5, dprk: 1.5, moto: 1.5 },
  ew: { jammer: 1.8, aa: 1.6, interceptor: 1.5, relay: 1.4 },
};

export function updateBot(g: Game, bot: Bot, dt: number) {
  const T = bot.team,
    E = 1 - T,
    t = g.gameTime;
  if (!bot.traits) bot.traits = rollTraits(g);
  const tr = bot.traits;
  bot.spendT -= dt;
  if (bot.spendT <= 0) {
    bot.spendT = 1;
    botSpend(g, bot);
  }
  bot.plowT = (bot.plowT ?? 0) - dt;
  if (bot.plowT <= 0) {
    bot.plowT = BOT_PLOW.every;
    botPlow(g, bot);
  }
  bot.attackT += dt;
  const staging = g.units.filter(
    u =>
      u.team === T &&
      !u.dead &&
      !u.def.structuresOnly &&
      !u.def.auto &&
      !u.def.indirect &&
      !u.def.recon &&
      u.order.kind === 'idle' &&
      u.mode !== 'ambush' &&
      !u.ambushed
  );
  // bad weather and darkness ground the enemy's drones: that is when to move
  const badLight = g.weather.kind === 'fog' || g.weather.kind === 'rain' || g.weather.kind === 'snow' || g.isNight();
  const threshold = Math.min(2600, 700 + t * 2) * tr.patience * (badLight ? 0.5 : 1) * (g.rush && T === RU ? 0.5 : 1);
  if (badLight) bot.attackT += dt;
  const homeHq = g.structs.find(s => s.team === T && s.type === 'hq');
  const guard = homeHq
    ? staging
        .filter(u => !u.def.air)
        .sort((a, b) => dist(a, homeHq) - dist(b, homeHq))
        .slice(0, 4)
    : [];
  const sortie = staging.filter(u => !guard.includes(u));
  const sortieValue = sortie.reduce((a, u) => a + u.def.cost, 0);
  if (
    !g.botPassive &&
    t > 60 &&
    sortie.length >= 3 &&
    (sortieValue >= threshold || (bot.attackT > 45 * tr.patience && sortieValue >= 300))
  ) {
    botLaunch(g, bot, sortie);
    bot.attackT = 0;
  }
  bot.defendT -= dt;
  if (bot.defendT <= 0) {
    const hq = homeHq;
    if (hq) {
      let intruder: Unit | null = null,
        bd = 560;
      for (const u of g.units)
        if (u.team === E && !u.dead && !u.def.air && !u.def.auto && u.seenBy[T]) {
          const dd = dist(u, hq);
          if (dd < bd) {
            bd = dd;
            intruder = u;
          }
        }
      if (intruder) {
        for (const u of staging) {
          u.order = MOVE(intruder.x + g.rand(-50, 50), intruder.y + g.rand(-50, 50));
          u.target = null;
          planRoute(g, u, u.order.x, u.order.y);
        }
        bot.defendT = 12;
      }
    }
  }
  // troops standing still dig in; troops in the open with enemy drones about run for the nearest wood first
  bot.coverT = (bot.coverT === undefined ? 3 : bot.coverT) - dt;
  const droneAlert = bot.coverT <= 0;
  if (droneAlert) bot.coverT = 4;
  for (const u of g.units) {
    if (u.dead || u.team !== T || !u.def.troop || u.order.kind !== 'idle') {
      if (u.team === T) u.idleT = 0;
      continue;
    }
    u.idleT = (u.idleT || 0) + dt;
    if (
      droneAlert &&
      u.cover === 'open' &&
      !u.shaken &&
      g.units.some(e => !e.dead && e.team === E && e.def.air && e.def.dmg > 0 && e.seenBy[T] && dist(e, u) < 320)
    ) {
      let best: Pt | null = null,
        bd = 380;
      for (const f of g.terrain.forestPx) {
        const d = dist(f, u);
        if (d < bd) {
          bd = d;
          best = f;
        }
      }
      if (best) {
        u.order = MOVE(best.x + g.rand(-12, 12), best.y + g.rand(-12, 12));
        u.target = null;
        u.idleT = 0;
        continue;
      }
      if (!g.trenchAt(u.x, u.y)) {
        u.order = { kind: 'dig', x: u.x, y: u.y, target: null };
        u.digT = DIG_TIME;
        u.idleT = 0;
        continue;
      }
    }
    if (u.idleT > (u.cover === 'forest' ? 6 : 12) && !g.trenchAt(u.x, u.y) && !u.shaken) {
      u.order = { kind: 'dig', x: u.x, y: u.y, target: null };
      u.digT = DIG_TIME;
      u.idleT = 0;
    }
  }
  bot.artyT -= dt;
  if (bot.artyT <= 0) {
    bot.artyT = 5;
    const arty = g.units.filter(u => u.team === T && !u.dead && u.def.indirect);
    const recon = g.units.filter(u => u.team === T && !u.dead && u.def.recon);
    if (arty.length || recon.length) {
      const enemyHq = g.structs.find(s => s.team === E && s.type === 'hq');
      const held = g.depots.filter(d => d.owner === T);
      const toward = T === RU ? 1 : -1;
      let fb: Pt = { x: bot.staging.x, y: bot.staging.y };
      if (held.length && enemyHq) {
        held.sort((a, b) => dist(a, enemyHq) - dist(b, enemyHq));
        fb = { x: held[0].x, y: held[0].y - toward * 90 };
      }
      // guns belong on a hill, where they see their own targets, or else in the trees: the firebase snaps to high
      // ground within 250, failing that to the nearest wood within 320
      const hill = g.terrain.nearestHigh(fb, 250);
      if (hill) fb = hill;
      else {
        let best: Pt | null = null,
          bd = 320;
        for (const f of g.terrain.forestPx) {
          const d = dist(f, fb);
          if (d < bd) {
            bd = d;
            best = f;
          }
        }
        if (best) fb = { x: best.x, y: best.y };
      }
      // the computer's guns shoot and scoot once the enemy has radar to catch them
      for (const u of arty)
        if (!u.mode && g.structs.some(s => !s.dead && s.team === E && s.type === 'radar')) u.mode = 'scoot';
      // a gun that ends up under a net cannot fire: walk it out from under the cable
      for (const u of arty)
        if (u.netBlocked && u.order.kind !== 'move') {
          const net = g.structs.filter(n => !n.dead && n.def.netR).sort((a, b) => dist(a, u) - dist(b, u))[0];
          if (net) {
            const dx = u.x - net.x,
              dy = u.y - net.y,
              len = Math.max(1, dist(u, net));
            u.order = MOVE(net.x + (dx / len) * (net.def.netR! + 60), net.y + (dy / len) * (net.def.netR! + 60));
          }
        }
      for (const u of arty)
        if (u.order.kind === 'idle' && dist(u, fb) > 90) {
          u.order = MOVE(fb.x + g.rand(-50, 50), fb.y + g.rand(-30, 30));
          planRoute(g, u, u.order.x, u.order.y);
        }
      for (const u of arty) {
        if (u.order.kind !== 'idle' || u.target) continue;
        const rng = g.rangeOf(u),
          minR = u.def.minRange || 0;
        const known = g.structs
          .filter(st => st.team === E && !st.dead && st.known[T])
          .map(st => ({ x: st.x, y: st.y, w: st.type === 'pump' ? 3 : st.type === 'hq' ? 2 : 1 }))
          .concat(g.depots.filter(dp => dp.owner === E).map(dp => ({ x: dp.x, y: dp.y, w: 2 })))
          // counter-battery: enemy guns caught firing by radar
          .concat(
            g.units
              .filter(e => e.team === E && !e.dead && e.def.indirect && e.seenBy[T])
              .map(e => ({ x: e.x, y: e.y, w: 3 }))
          )
          // trench lines it can see
          .concat(
            g.units
              .filter(e => e.team === E && !e.dead && e.def.troop && e.cover === 'trench' && e.seenBy[T])
              .map(e => ({ x: e.x, y: e.y, w: 2 }))
          )
          .filter(pnt => {
            const dd = dist(u, pnt);
            return dd <= rng && dd >= minR && !g.dangerClose(T, pnt.x, pnt.y, (u.def.splash || 0) * 2.4);
          });
        if (known.length) {
          known.sort((a, b) => b.w - a.w || dist(u, a) - dist(u, b));
          u.order = { kind: 'bombard', x: known[0].x, y: known[0].y, target: null };
        }
      }
      recon.forEach((u, k) => {
        if (u.order.kind === 'idle') {
          const tx = fb.x + (k - 1) * 150,
            ty = fb.y + toward * 230;
          if (dist(u, { x: tx, y: ty }) > 60) u.order = MOVE(tx, ty);
        }
      });
    }
  }
  bot.raidT = (bot.raidT === undefined ? 120 : bot.raidT) - dt;
  if (bot.raidT <= 0 && t > 150 && !g.botPassive) {
    bot.raidT = g.rand(70, 130) * tr.tempo;
    const targets = g.pumpSites.filter(ps => ps.team === E && ps.struct && !ps.struct.dead);
    if (targets.length) {
      targets.sort((a, b) => dist(a, bot.staging) - dist(b, bot.staging));
      const tgt = targets[0].struct!;
      const raiders = g.units
        .filter(u => u.team === T && !u.dead && u.def.kamikaze && !u.def.structuresOnly && u.order.kind === 'idle')
        .slice(0, 4);
      for (const u of raiders) {
        u.order = ATTACK(tgt);
        u.target = tgt;
      }
      if (raiders.length) {
        bot.warnT = 4;
        bot.warnName = 'a pumping station';
      }
    }
  }
  if (T === RU) {
    bot.shahedT -= dt;
    if (bot.shahedT <= 0) {
      bot.shahedT = g.noGerans ? 20 : Math.max(55, 125 - t / 25) * (g.isNight() ? 0.6 : 1);
      // in the Front mode the free waves come only with the Strike campaign card
      if (!g.noGerans && g.weather.kind !== 'fog' && g.allowed(RU, 'act:wave')) spawnShaheds(g);
    }
  }
  if (bot.warnT > 0) {
    bot.warnT -= dt;
    if (bot.warnT <= 0) {
      g.notify(E, 'Enemy column moving toward ' + bot.warnName);
      if (bot.warnAt)
        g.incoming.push({
          team: E,
          fx: bot.staging.x,
          fy: bot.staging.y,
          x: bot.warnAt.x,
          y: bot.warnAt.y,
          at: g.gameTime,
          name: bot.warnName,
        });
    }
  }
  // FPVs lie in ambush on the roads into the towns it holds; a net tunnel goes up on the road behind the front town
  bot.ambushT = (bot.ambushT === undefined ? 90 : bot.ambushT) - dt;
  if (bot.ambushT <= 0) {
    bot.ambushT = 45;
    const enemyHq = g.structs.find(s => s.team === E && s.type === 'hq'),
      held = g.depots.filter(d => d.owner === T);
    if (enemyHq && held.length) {
      held.sort((a, b) => dist(a, enemyHq) - dist(b, enemyHq));
      const town = held[0];
      const dd = dist(town, enemyHq) || 1,
        px = town.x + ((enemyHq.x - town.x) / dd) * 260,
        py = town.y + ((enemyHq.y - town.y) / dd) * 260;
      const rh = g.terrain.nearestRoad(px, py);
      const spot = rh && rh.d < 200 ? { x: rh.px, y: rh.py } : { x: px, y: py };
      const idle = g.units.filter(
        u =>
          u.team === T &&
          !u.dead &&
          u.type === 'fpv' &&
          !u.target &&
          u.order.kind === 'idle' &&
          !u.ambushed &&
          !u.landed &&
          !u.grounded &&
          !g.needsOperator(u.def, T)
      );
      const already = g.units.filter(u => u.team === T && !u.dead && u.ambushed).length;
      if (already < 4)
        for (const u of idle.slice(0, 2)) {
          u.mode = 'ambush';
          u.order = MOVE(spot.x + g.rand(-40, 40), spot.y + g.rand(-40, 40));
          u.target = null;
        }
    }
  }
  bot.netT = (bot.netT === undefined ? 200 : bot.netT) - dt;
  if (bot.netT <= 0) {
    bot.netT = 90;
    bot.netted = bot.netted || [];
    const homeHq2 = g.structs.find(s => s.team === T && s.type === 'hq'),
      enemyHq = g.structs.find(s => s.team === E && s.type === 'hq');
    const held = g.depots.filter(d => d.owner === T && !bot.netted!.includes(d.name));
    bot.saving = false;
    if (homeHq2 && enemyHq && held.length) {
      held.sort((a, b) => dist(a, enemyHq) - dist(b, enemyHq));
      // the first held town, nearest the enemy first, that has a road within reach of its building radius
      let town: (typeof held)[number] | null = null,
        rh: ReturnType<typeof g.terrain.nearestRoad> = null;
      for (const d of held) {
        const h = g.terrain.nearestRoad(d.x, d.y);
        if (h && h.d <= 190) {
          town = d;
          rh = h;
          break;
        } else bot.netted.push(d.name);
      }
      // the purchases pause until the net is affordable, then the net goes up on the next pass
      if (town && rh) {
        if (g.funds[T] >= 620 && !g.placementError(T, 'netLine', rh.px, rh.py)) {
          g.apply(T, { kind: 'place', type: 'netLine', x: rh.px, y: rh.py });
          bot.netted.push(town.name);
        } else if (g.funds[T] < 620) {
          bot.saving = true;
          bot.netT = 8;
        } else bot.netted.push(town.name);
      }
    }
  }
  // attack drones ride with the squads: idle ones stow between sorties, and a squad launches its load
  // when it meets the enemy or comes under fire
  // kits: anti-tank squads against armor, air-defence squads against a drone-heavy enemy
  bot.kitT = (bot.kitT === undefined ? 60 : bot.kitT) - dt;
  if (bot.kitT <= 0) {
    bot.kitT = 20;
    const seenE = g.units.filter(e => e.team === E && !e.dead && e.seenBy[T]);
    const eArmorN = seenE.filter(e => !e.def.air && !e.def.troop && !e.def.auto && e.def.hp >= 200).length,
      eAirN = seenE.filter(e => e.def.air).length;
    const mine = g.units.filter(u => u.team === T && !u.dead && KIT_TYPES.has(u.type) && !u.aboard);
    const nAT = mine.filter(u => u.kit === 'at').length,
      nAA = mine.filter(u => u.kit === 'aa').length;
    const want: [Kit, boolean][] = [
      ['aa', eAirN >= 4 && nAA < 2 + Math.floor(eAirN / 4)],
      ['at', eArmorN >= 2 && nAT < 1 + eArmorN],
    ];
    for (const [kit, needed] of want) {
      if (!needed) continue;
      const research = KITS[kit].research!;
      if (!g.upgrades[T][research]) {
        if (g.funds[T] >= UPGRADES[research].cost + 300) g.apply(T, { kind: 'upgrade', key: research });
        continue;
      }
      if (g.funds[T] < KITS[kit].cost + 200) continue;
      const sq = mine.find(u => (u.kit || 'rifle') === 'rifle' && u.order.kind === 'idle' && canRearmAt(g, u));
      if (sq) {
        g.apply(T, { kind: 'kit', ids: [sq.id], kit });
        break;
      }
    }
  }
  // trade: sell surplus supplies, buy when short, sell licences when broke, and buy an offered item it would want
  bot.tradeT = (bot.tradeT === undefined ? 90 : bot.tradeT) - dt;
  if (bot.tradeT <= 0) {
    bot.tradeT = BOT_TRADE.period;
    const stock = g.food[T];
    // Ukraine: an F-16 once the credit is there; until then spare supplies go to NATO
    if (T === UA && !fighterBlock(g, T)) g.apply(T, { kind: 'nato', act: 'f16' });
    if (T === UA && stock > BOT_TRADE.natoAbove && !fighterOf(g, T)) g.apply(T, { kind: 'nato', act: 'supplies' });
    if (g.food[T] > BOT_TRADE.sellAbove) g.apply(T, { kind: 'trade', act: 'sell' });
    else if (stock < BOT_TRADE.buyBelow) {
      // short of supplies with money in hand: buy a lot, two when rich
      const lots = g.funds[T] > BOT_TRADE.rich ? 2 : 1;
      for (let i = 0; i < lots && g.funds[T] >= buyPrice(g, T) + BOT_TRADE.keep; i++)
        g.apply(T, { kind: 'trade', act: 'buy' });
    }
    // a drone licence earns NATO credit as well as funds: Ukraine sells those first, and sooner
    const droneLic =
      T === UA && !fighterOf(g, T)
        ? NATO.droneTech.find(k => g.upgrades[T][k] && !g.licences[T][k])
        : undefined;
    if (droneLic && g.funds[T] < 600) g.apply(T, { kind: 'licence', key: droneLic });
    else if (g.funds[T] < 150) {
      const lic = Object.keys(g.upgrades[T]).find(k => g.upgrades[T][k] && !g.licences[T][k] && UPGRADES[k]);
      if (lic) g.apply(T, { kind: 'licence', key: lic });
    }
    const seenE = g.units.filter(e => e.team === E && !e.dead && e.seenBy[T]);
    const eAir = seenE.filter(e => e.def.air).length,
      eArmor = seenE.filter(e => !e.def.air && !e.def.troop && !e.def.auto && e.def.hp >= 200).length;
    // what it sees decides what it wants from the list
    const wants = (k: string) =>
      (eAir >= 6 && (k === 'aaRange' || k === 'aaKits' || k === 'samNet' || k === 'freqHop')) ||
      (eArmor >= 3 && (k === 'atKits' || k === 'cages')) ||
      k === 'thermal' ||
      k === 'relay';
    const buy = offersOf(g, T).find(
      k =>
        !g.upgrades[T][k] &&
        wants(k) &&
        (!UPGRADES[k].requires || g.upgrades[T][UPGRADES[k].requires!]) &&
        g.funds[T] >= techPrice(k) + 600
    );
    if (buy) g.apply(T, { kind: 'buyTech', key: buy });
  }
  // a minefield on the road in front of a town it holds, laid by a bomber drone that has nothing else to do
  bot.mineT = (bot.mineT === undefined ? 120 : bot.mineT) - dt;
  if (bot.mineT <= 0 && !g.botPassive) {
    bot.mineT = 75 * (bot.traits?.tempo ?? 1);
    const layer = g.units.find(
      u =>
        !u.dead &&
        u.team === T &&
        u.def.minelayer &&
        !u.landed &&
        !u.grounded &&
        !u.layAt &&
        (u.layT || 0) <= 0 &&
        u.order.kind === 'idle' &&
        !u.target
    );
    const enemyHq = g.hq(E);
    if (layer && enemyHq && g.funds[T] >= 500 && g.upgrades[T].engineers) {
      // the held town nearest the enemy: the road out of it on the enemy's side
      const towns = g.depots.filter(d => d.owner === T).sort((a, b) => dist(a, enemyHq) - dist(b, enemyHq));
      for (const d of towns) {
        const dd = dist(d, enemyHq) || 1,
          px = d.x + ((enemyHq.x - d.x) / dd) * 190,
          py = d.y + ((enemyHq.y - d.y) / dd) * 190;
        const rh = g.terrain.nearestRoad(px, py);
        const at = rh && rh.d < 140 ? { x: rh.px, y: rh.py } : { x: px, y: py };
        if (dist(layer, at) > 700) continue;
        g.apply(T, { kind: 'mine', ids: [layer.id], x: at.x, y: at.y });
        if (layer.layAt) break;
      }
    }
  }
  // a derrick on a gas site it holds, a silo on a wheat field: one at a time, when there is money to spare
  bot.siteT = (bot.siteT === undefined ? 150 : bot.siteT) - dt;
  if (bot.siteT <= 0) {
    bot.siteT = 60;
    for (const rs of g.resources) {
      if (rs.owner !== T || !rs.kind || rs.burnT > 0) continue;
      // site works: a derrick beside gas, a silo beside wheat
      const type = 'siteWorks';
      if (g.funds[T] < STRUCTS[rs.kind === 'gas' ? 'derrick' : 'silo'].cost + 400) continue;
      // beside the site, on the side away from the enemy first
      const away = T === UA ? 1 : -1;
      const spots = [
        { x: rs.x, y: rs.y + away * (rs.r + 20) },
        { x: rs.x + rs.r + 20, y: rs.y },
        { x: rs.x - rs.r - 20, y: rs.y },
        { x: rs.x, y: rs.y - away * (rs.r + 20) },
      ];
      const at = spots.find(p => !g.placementError(T, type, p.x, p.y));
      if (at) {
        g.apply(T, { kind: 'place', type, x: at.x, y: at.y });
        break;
      }
    }
  }
  bot.carryT = (bot.carryT === undefined ? 20 : bot.carryT) - dt;
  if (bot.carryT <= 0) {
    bot.carryT = 4;
    const stow: number[] = [];
    for (const d of g.units) {
      if (d.dead || d.team !== T || !d.def.air || !d.def.endurance || d.landed || d.grounded || d.stowing) continue;
      if (!(d.def.kamikaze || d.type === 'bomber')) continue;
      if (d.target || d.order.kind !== 'idle' || d.ambushed || (d.batt ?? d.def.endurance) < d.def.endurance * 0.3)
        continue;
      const spot = g.landingSpot(d);
      if (spot && spot.isUnit && spot.def.troop && dist(d, spot) < 400) stow.push(d.id);
    }
    if (stow.length) g.apply(T, { kind: 'stow', ids: stow });
    const launch: number[] = [];
    for (const s of g.units) {
      if (s.dead || s.team !== T || !s.def.troop || !s.carrying) continue;
      const contact =
        s.hp < s.def.hp * 0.9 ||
        g.units.some(e => e.team === E && !e.dead && e.seenBy[T] && !e.def.air && dist(e, s) < 450) ||
        g.structs.some(st => st.team === E && !st.dead && st.known[T] && !st.def.mine && dist(st, s) < 450);
      if (contact) launch.push(s.id);
    }
    if (launch.length) g.apply(T, { kind: 'launch', ids: launch });
    // squads get out of their IFVs on contact, when the vehicle is hurt, or when it has arrived
    const unload: number[] = [];
    for (const v of g.units) {
      if (v.dead || v.team !== T || !v.riders) continue;
      const contact =
        v.hp < v.def.hp * 0.75 ||
        v.order.kind === 'idle' ||
        g.units.some(e => e.team === E && !e.dead && e.seenBy[T] && !e.def.air && dist(e, v) < 320) ||
        g.structs.some(
          st => st.team === E && !st.dead && st.known[T] && !st.def.trench && !st.def.mine && dist(st, v) < 320
        );
      if (contact) unload.push(v.id);
    }
    if (unload.length) g.apply(T, { kind: 'unload', ids: unload });
  }
  // squads defending a town it holds go into an empty house there when the enemy comes near
  bot.garrisonT = (bot.garrisonT === undefined ? 20 : bot.garrisonT) - dt;
  if (bot.garrisonT <= 0) {
    bot.garrisonT = 12;
    for (const d of g.depots) {
      if (d.owner !== T) continue;
      const threat = g.units.some(e => e.team === E && !e.dead && e.seenBy[T] && !e.def.air && dist(e, d) < 600);
      if (!threat) continue;
      const sq = g.units.find(
        u =>
          u.team === T &&
          !u.dead &&
          u.def.troop &&
          !u.inside &&
          !u.entering &&
          !u.aboard &&
          u.order.kind === 'idle' &&
          dist(u, d) < d.r + 260
      );
      if (!sq) continue;
      const house = g.structs.find(
        s => s.civ && canEnter(g, sq, s) && occupants(g, s, true).length < capacity(s) && dist(s, sq) < 220
      );
      if (house) {
        g.apply(T, { kind: 'garrison', ids: [sq.id], targetId: house.id });
        break;
      }
    }
  }
  // squads take on extra operators when people are spare, so more drones can fly
  bot.opsT = (bot.opsT === undefined ? 40 : bot.opsT) - dt;
  if (bot.opsT <= 0) {
    bot.opsT = 30;
    if (g.needsOperator(UNITS.fpv, T) && g.freePeople(T) > 12) {
      const sq = g.units
        .filter(u => u.team === T && !u.dead && u.def.operator && (u.ops || 1) < 4)
        .sort((a, b) => (a.ops || 1) - (b.ops || 1))[0];
      if (sq) g.apply(T, { kind: 'ops', ids: [sq.id], delta: 1 });
    }
  }
  // aviation and missiles: glide bombs on the enemy's trench lines, missiles on the grid and the factories, deep strikes on refineries
  bot.strikeT = (bot.strikeT === undefined ? 90 : bot.strikeT) - dt;
  if (bot.strikeT <= 0 && !g.botPassive) {
    bot.strikeT = (T === RU ? g.rand(60, 90) : g.rand(110, 150)) * tr.tempo;
    const enemyStructs = g.structs.filter(s => !s.dead && s.team === E && s.known[T]);
    if (g.funds[T] >= 800 && g.kabT[T] <= 0) {
      const trenches = enemyStructs.filter(s => s.def.trench),
        pool = trenches.length ? trenches : enemyStructs.filter(s => !s.def.trench && !s.def.mine);
      // now and then, and whenever there is nothing better, the bomb goes on a bridge behind the enemy's forward town
      const enemyHq = g.hq(E);
      const span =
        enemyHq && (!pool.length || g.rng.next() < 0.25)
          ? g.bridges
              .filter(b => !b.down && dist(b, enemyHq) < 1100 && dist(b, enemyHq) > 250)
              .sort((a, b) => dist(a, bot.staging) - dist(b, bot.staging))[0]
          : undefined;
      if (span) g.apply(T, { kind: 'kab', x: span.x, y: span.y });
      else if (pool.length) {
        pool.sort((a, b) => dist(a, bot.staging) - dist(b, bot.staging));
        const t = pool[0];
        g.apply(T, { kind: 'kab', x: t.x, y: t.y });
      }
    }
    if (T === RU && g.funds[RU] >= 1600 && g.missileT <= 0) {
      const prio = ['powerPlant', 'power', 'droneWorks', 'artyDepot', 'armorPlant'];
      const targets = g.structs
        .filter(
          s =>
            !s.dead &&
            s.known[T] &&
            (s.team === E || (s.civ && s.nation === E && s.type === 'power')) &&
            prio.includes(s.type)
        )
        .sort((a, b) => prio.indexOf(a.type) - prio.indexOf(b.type));
      if (targets.length) g.apply(RU, { kind: 'iskander', targetId: targets[0].id });
    }
    if (
      T === UA &&
      g.funds[UA] >= 1200 &&
      g.deepT <= 0 &&
      g.units.some(u => !u.dead && u.team === UA && u.type === 'liutyi' && u.order.kind !== 'attack')
    )
      g.apply(UA, { kind: 'deep' });
  }
  bot.resT = (bot.resT === undefined ? 200 : bot.resT) - dt;
  if (bot.resT <= 0) {
    bot.resT = 90 * tr.tempo;
    const prio = [
      'aaKits',
      'relay',
      'cages',
      'atKits',
      'auto2',
      'aaRange',
      'engineers',
      'smoke',
      'logistics',
      'medevac',
      'thermal',
      'freqHop',
      'launchRail',
      'auto3',
      'mobilization',
      'aid',
      'samNet',
    ];
    // short of pilots: the autonomy branch comes first
    const shortOfPilots = g.needsOperator(UNITS.fpv, T) && g.freeSlots(T) < 3;
    const order = shortOfPilots
      ? ['relay', 'auto2', 'auto3', ...prio.filter(k => !['relay', 'auto2', 'auto3'].includes(k))]
      : prio;
    // not always the first thing on the list: one of the next three it can afford
    const ready = order.filter(k => g.upgAvailable(T, k) && g.funds[T] >= UPGRADES[k].cost * 0.6).slice(0, 3);
    const pick = ready.length ? ready[Math.floor(g.rng.next() * ready.length)] : undefined;
    if (pick) {
      g.funds[T] = Math.max(0, g.funds[T] - UPGRADES[pick].cost * 0.6);
      g.upgrades[T][pick] = true;
      if (pick === 'mobilization') g.people[T].total = Math.min(240, g.people[T].total + 40);
    }
  }
}

function botSpend(g: Game, bot: Bot) {
  const T = bot.team,
    E = 1 - T,
    t = g.gameTime;
  if (bot.saving) return;
  const count = g.units.filter(u => u.team === T && !u.dead && !u.def.auto).length;
  if (count > 90) return;
  // what it can see of the enemy, and what it has itself
  const seen = g.units.filter(u => u.team === E && !u.dead && u.seenBy[T]);
  const eAir = seen.filter(u => u.def.air && !u.def.large).length,
    eHeavyAir = seen.filter(u => u.def.air && (u.def.large || u.def.fixedWing)).length,
    eArmor = seen.filter(
      u => !u.def.air && !u.def.troop && (u.type === 'tank' || u.type === 'ifv' || u.type === 'ugv')
    ).length,
    eInf = seen.filter(u => u.def.troop).length,
    eDug = seen.filter(u => u.def.troop && u.cover === 'trench').length,
    eGuns = seen.filter(u => u.def.indirect).length,
    eAA = seen.filter(u => u.def.targets && u.def.targets.includes('air') && !u.def.air).length,
    eJam = seen.filter(u => u.def.jam).length,
    eNets = g.structs.filter(
      st => st.team === E && !st.dead && st.known[T] && (st.type === 'net' || st.type === 'netLine')
    ).length,
    eGrid = g.structs.some(
      st => st.team === E && !st.dead && st.known[T] && (st.type === 'powerPlant' || st.type === 'pump')
    );
  const mine = g.units.filter(u => u.team === T && !u.dead);
  const recon = mine.filter(u => u.def.recon).length,
    myGuns = mine.filter(u => u.def.indirect).length,
    myJam = mine.filter(u => u.def.jam).length,
    myAA = mine.filter(u => u.type === 'aa').length,
    myInt = mine.filter(u => u.type === 'interceptor').length;
  const enemyEW =
    g.structs.some(st => st.team === E && !st.dead && st.known[T] && st.build >= 1 && st.def.jam) ||
    g.units.some(u => u.team === E && !u.dead && u.def.jam);
  const autonomous = !g.needsOperator(UNITS.fpv, T);
  const slots = autonomous ? 99 : g.freeSlots(T),
    hasOp = slots > 0 ? 1 : 0,
    fiberOp = g.freeSlots(T) > 0 ? 1 : 0;
  // guns want eyes: with artillery and little recon, the next drone is a spotter
  const spotter = myGuns >= 1 && recon < 2 ? 1.5 : 0;
  const gunCap = 2 + Math.floor(t / 400);
  const table: [string, number][] = (
    [
      ['fpv', (enemyEW ? 3 : 6) * hasOp],
      // fiber beats jamming and armor
      [
        'fiberFpv',
        ((enemyEW ? (t > 120 ? 4 : 0) : t > 240 ? 2 : 0) + (eArmor >= 2 ? 1.5 : 0) + (eJam >= 1 ? 1 : 0)) * fiberOp,
      ],
      ['moto', t > 45 ? 3 : 0],
      ['infantry', slots < 2 ? 6 : 2],
      // a sniper or two against an enemy that fields a lot of infantry
      ['sniper', t > 120 && eInf >= 5 && g.typeCount(T, 'sniper') < 3 ? 0.9 : 0],
      ['mavic', ((recon < 3 ? 1 : 0) + spotter) * hasOp],
      // interceptors and air defense scale with the enemy's air
      ['interceptor', ((t > 120 ? 1 : 0) + Math.min(3, eAir / 3) - (myInt > eAir ? 1 : 0)) * hasOp],
      [
        'aa',
        (t > 90 ? 1.2 : 0.7) +
          (eAir >= 6 && myAA < 4 ? 1.5 : 0) +
          (eHeavyAir >= 1 ? 1 : 0) +
          (seen.some(u => u.def.fighter) && myAA < 5 ? 1.5 : 0),
      ],
      // bombers and rockets crack dug-in infantry and nets
      // every bomb is paid from the stock: no bombers it cannot arm, and no more than a handful
      [
        'bomber',
        g.food[T] < BOT_TRADE.bomberStock || g.typeCount(T, 'bomber') >= BOT_TRADE.bomberCap
          ? 0
          : ((t > 180 ? 1 : 0) + (eDug >= 3 || eNets >= 2 ? 1.5 : 0)) * hasOp,
      ],
      ['mlrs', (t > 300 ? 0.5 : 0) + (eInf >= 8 || eDug >= 4 ? 1.5 : 0)],
      // howitzers for trench lines and buildings near the front, and to answer enemy guns
      [
        'howitzer',
        myGuns >= gunCap ? 0 : (t > 150 ? (enemyEW ? 2 : 1.2) : 0) + (eDug >= 3 ? 1.5 : 0) + (eGuns > myGuns ? 1.2 : 0),
      ],
      // North Koreans do not fly drones, mercenaries do: when pilots are short, buy the ones that fly
      ['dprk', T === RU && t > 90 && g.typeCount(RU, 'dprk') < UNITS.dprk.cap! ? (slots < 2 ? 0.5 : 1.5) : 0],
      ['merc', t > 150 && g.typeCount(T, 'merc') < UNITS.merc.cap! && g.funds[T] > 400 ? (slots < 2 ? 3 : 1) : 0],
      // Lancets hunt guns, air defense, and jammers; Liutyis go for the grid and the refinery
      ['lancet', ((T === RU && t > 120 ? 1 : 0) + (T === RU && (eGuns >= 1 || eAA >= 2 || eJam >= 1) ? 2 : 0)) * hasOp],
      ['liutyi', (T === UA && t > 300 ? 0.6 : 0) + (T === UA && t > 300 && eGrid ? 1 : 0)],
      // jammers against a drone-heavy enemy
      ['jammer', (t > 120 ? 1 : 0) + (eAir >= 6 && myJam < 2 ? 1.5 : 0)],
      // armor against massed infantry and enemy armor; robots to take dug-in towns
      ['ifv', (t > 150 ? 1 : 0) + (eInf >= 8 ? 0.8 : 0)],
      ['tank', (t > 240 ? 0.6 : 0) + (eInf >= 8 ? 1 : 0) + (eArmor >= 2 ? 0.8 : 0)],
      ['ugv', (T === UA && t > 200 ? 1 : 0) + (T === UA && eDug >= 3 ? 1 : 0)],
      ['relay', T === UA && t > 240 && g.typeCount(UA, 'relay') < 2 && !autonomous ? 0.6 : 0],
    ] as [string, number][]
  )
    .map(([k, w]) => [k, w * (DOCTRINE[bot.traits?.doctrine ?? 'air'][k] ?? 1)] as [string, number])
    .map(([k, w]) => [k, w * (bot.traits?.taste[k] ?? 1)] as [string, number])
    .filter(x => x[1] > 0 && g.allowed(T, 'unit:' + x[0]));
  if (!table.length) return;
  if (!bot.pending) bot.pending = weightedPick(g, table);
  for (let guard = 0; guard < 4 && bot.pending; guard++) {
    const def = UNITS[bot.pending];
    const fac = g.structs.find(
      s => s.team === T && !s.dead && s.build >= 1 && s.type === def.factory && s.queue.length < 4
    );
    if (
      !fac ||
      g.freePeople(T) < g.crewOf(def, T) ||
      (g.needsOperator(def, T) && g.freeSlots(T) < 1) ||
      (def.side !== undefined && def.side !== T) ||
      (def.fixedWing && !g.upgrades[T].launchRail) ||
      (def.cap && g.typeCount(T, bot.pending) >= def.cap) ||
      (def.electric && g.supply[T].powerUsed + 1 > g.supply[T].powerCap) ||
      g.food[T] < supplyPack(bot.pending)
    ) {
      bot.pending = weightedPick(g, table);
      continue;
    }
    if (g.funds[T] < def.cost) break;
    g.funds[T] -= def.cost;
    // the same pack or tank a player's unit draws from the stock
    g.food[T] -= supplyPack(bot.pending);
    fac.queue.push(bot.pending);
    bot.pending = weightedPick(g, table);
  }
}

/** how much standing wood lies on the straight way from a unit toward a point, within `look` of it */
export function woodAhead(g: Game, u: Unit, tx: number, ty: number, look = BOT_PLOW.look): number {
  const dd = hyp(tx - u.x, ty - u.y);
  if (dd < 1) return 0;
  const ux = (tx - u.x) / dd,
    uy = (ty - u.y) / dd;
  let n = 0;
  for (let d = 8; d <= Math.min(dd, look); d += 8) if (g.thickWood(u.x + ux * d, u.y + uy * d)) n += 8;
  return n;
}

/** a tank on the move whose straight way runs into a wood ploughs a lane through it, then goes back to Mobile */
export function botPlow(g: Game, bot: Bot) {
  for (const u of g.units) {
    if (u.team !== bot.team || u.dead || u.type !== 'tank') continue;
    const m = g.modeOf(u);
    if (m === 'hullDown') continue;
    const across = u.order.kind === 'move' && !(u.path && u.path.length);
    const wood = across ? woodAhead(g, u, u.order.x, u.order.y) : 0;
    // the blade goes on for a real stretch of wood, and stays on until no standing tree is left ahead
    const want = wood >= BOT_PLOW.minWood || (m === 'plow' && wood > 0);
    if (want && m !== 'plow') u.mode = 'plow';
    else if (!want && m === 'plow') u.mode = 'mobile';
  }
}

function botLaunch(g: Game, bot: Bot, group: Unit[]) {
  const T = bot.team,
    E = 1 - T;
  let target: Pt | null = null,
    name = '';
  const contested = g.depots.concat(g.resources).filter(d => d.owner !== T);
  if (contested.length) {
    const want = (d: (typeof contested)[number]) =>
      (g.supply[T].foodStock < 150 || g.supply[T].hungry > 0 || g.supply[T].dry > 0) &&
      (d.kind === 'wheat' || d.kind === 'gas')
        ? 0
        : 1;
    // in the Front mode a town whose capture would cut enemy towns off from their headquarters counts as nearer
    const choke = (d: (typeof contested)[number]) => (g.front ? cutsIfTaken(g, T, d) * 500 : 0);
    contested.sort(
      (a, b) => want(a) - want(b) || dist(a, bot.staging) - choke(a) - (dist(b, bot.staging) - choke(b))
    );
    // usually the nearest, sometimes one of the next two: the same commander does not always go the same way
    const tr = bot.traits!;
    const i = g.rng.next() < tr.focus ? 0 : Math.min(contested.length - 1, 1 + Math.floor(g.rng.next() * 2));
    target = contested[i];
    name = contested[i].name;
  } else {
    const es = g.structs.filter(s => s.team === E && !s.dead && s.known[T]);
    if (!es.length) return;
    es.sort((a, b) => dist(a, bot.staging) - dist(b, bot.staging));
    target = es[0];
    name = 'your base';
  }
  // in the dark or in weather the infantry creeps; in daylight it marches
  const badLight = g.weather.kind !== 'clear' || g.isNight();
  for (const u of group) {
    const sc = bot.traits?.scatter ?? 70;
    u.order = MOVE(target.x + g.rand(-sc, sc), target.y + g.rand(-sc, sc));
    if (u.def.dmg > 0 || u.def.kamikaze) u.order.amove = true;
    u.target = null;
    planRoute(g, u, u.order.x, u.order.y);
    if (u.def.troop) u.mode = badLight ? 'creep' : 'march';
  }
  // one howitzer in range lays smoke short of the objective, on the column's side of it
  const gun = g.units.find(
    u =>
      !u.dead &&
      u.team === T &&
      u.def.indirect &&
      !u.def.salvo &&
      (u.ammo || 0) >= 3 &&
      u.order.kind !== 'bombard' &&
      dist(u, target!) <= g.rangeOf(u) - 60 &&
      dist(u, target!) >= (u.def.minRange || 0) + 160
  );
  if (gun && group.some(u => u.def.troop) && g.upgrades[T].smoke) {
    const dd = dist(bot.staging, target) || 1,
      k = Math.min(1, 150 / dd);
    g.apply(T, {
      kind: 'smoke',
      ids: [gun.id],
      x: target.x + (bot.staging.x - target.x) * k,
      y: target.y + (bot.staging.y - target.y) * k,
    });
  }
  // a squad standing beside an IFV of the column rides in it
  for (const v of group) {
    if (!v.def.seats || v.dead) continue;
    for (const s of group) {
      if (freeSeats(g, v) <= 0) break;
      if (s.def.troop && !s.dead && !s.aboard && !s.shaken && dist(s, v) < 160) embark(s, v);
    }
  }
  bot.warnT = 6;
  bot.warnName = name;
  bot.warnAt = { x: target.x, y: target.y };
}
