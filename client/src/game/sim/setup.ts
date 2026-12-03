// The opening position on the game's map: towns, gas and wheat sites, pipelines with their pumps, both
// headquarters with their factories and starting forces, the civilian sites, and the first civilian cars.
// Ukraine is always the southern side and Russia the northern one; the bases face each other across the border.
import { UA, RU, GAS_YIELD, TOWN } from '../data';
import { makeBot } from '../bot';
import type { Game } from './game';
import { computeVision } from './vision';
import { updateSupply } from './economy';
import { spawnCivCar } from './civilians';
import { setKit } from './kits';
import { enter } from './garrison';
import type { Kit } from '../data';
import type { Unit } from '../types';

/** a squad with a kit other than rifles, for the starting forces */
function withKit(u: Unit, kit: Kit): Unit {
  setKit(u, kit);
  return u;
}

/** how wide a wheat field and a gas site are */
export const SITE_R = { wheat: 58, gas: 40 };

export function setup(g: Game) {
  const { map } = g;
  g.depots = map.towns.map(([name, lat, lon]) => {
    const p = map.geo(lat, lon);
    return {
      name,
      x: p.x,
      y: p.y,
      r: 45,
      owner: -1,
      capTeam: -1,
      cap: 0,
      supplyT: g.rand(8, 20),
      burnT: 0,
      stock: 0,
      heldT: 0,
      cashT: TOWN.firstTruck,
    };
  });
  g.resources = map.resources.map(([kind, name, lat, lon, owner]) => {
    const p = map.geo(lat, lon);
    return {
      kind,
      name,
      x: p.x,
      y: p.y,
      r: kind === 'wheat' ? SITE_R.wheat : SITE_R.gas,
      owner,
      capTeam: -1,
      cap: 0,
      burnT: 0,
      stock: 0,
      heldT: 0,
      cashT: 0,
      supplyT: g.rand(10, 40),
      // a fuel depot or metering station pays more than a well field
      yieldRate: name.includes('depot') || name.includes('station') ? GAS_YIELD * 2.4 : GAS_YIELD,
      isRes: true,
    };
  });
  for (const pl of map.pipelines)
    for (const idx of pl.pumps) {
      const p = map.geo(pl.pts[idx][0], pl.pts[idx][1]);
      g.pumpSites.push({ team: pl.team, x: p.x, y: p.y, struct: null, rebuildT: 0 });
    }
  for (const ps of g.pumpSites) {
    ps.struct = g.makeStruct('pump', ps.team, ps.x, ps.y, true);
    g.structs.push(ps.struct);
  }

  const ua = map.hq[UA],
    ru = map.hq[RU];
  for (const T of [UA, RU])
    if (g.isBot[T]) {
      // the computer gathers its columns in front of its headquarters, on a hill if one is near
      const st = T === RU ? { x: ru.x, y: ru.y + 230 } : { x: ua.x, y: ua.y - 230 };
      g.bots[T] = makeBot(T, g.terrain.nearestHigh(st, 250) || st);
    }
  const S = (type: string, team: number, x: number, y: number) => g.structs.push(g.makeStruct(type, team, x, y, true));

  // the Ukrainian base, its front facing north
  S('hq', UA, ua.x, ua.y);
  S('barracks', UA, ua.x - 100, ua.y - 96);
  S('droneWorks', UA, ua.x + 110, ua.y - 104);
  S('armorPlant', UA, ua.x - 230, ua.y + 40);
  S('artyDepot', UA, ua.x + 200, ua.y + 30);
  S('radar', UA, ua.x - 200, ua.y - 40);
  S('radar', UA, ua.x + 205, ua.y - 60);
  g.units.push(g.makeUnit('aa', UA, ua.x - 60, ua.y - 260));
  for (let i = 0; i < 2; i++) g.units.push(withKit(g.makeUnit('infantry', UA, ua.x + 40 + i * 40, ua.y - 260), 'aa'));
  for (let i = 0; i < 5; i++) g.units.push(g.makeUnit('infantry', UA, ua.x - 68 + i * 34, ua.y - 200));
  g.units.push(g.makeUnit('ifv', UA, ua.x, ua.y - 240));

  // the Russian base, its front facing south
  S('hq', RU, ru.x, ru.y);
  S('droneWorks', RU, ru.x - 140, ru.y + 94);
  S('armorPlant', RU, ru.x + 140, ru.y + 84);
  S('artyDepot', RU, ru.x - 110, ru.y - 46);
  S('barracks', RU, ru.x + 110, ru.y - 46);
  S('radar', RU, ru.x - 200, ru.y + 40);
  S('radar', RU, ru.x + 205, ru.y + 60);
  for (let i = 0; i < 2; i++) g.units.push(withKit(g.makeUnit('infantry', RU, ru.x - 40 + i * 40, ru.y + 300), 'aa'));
  for (const T of [UA, RU]) {
    const b = g.bots[T];
    if (b)
      for (const s of g.structs)
        if (s.team === T) s.rally = { x: b.staging.x + g.rand(-80, 80), y: b.staging.y + g.rand(-50, 50) };
  }
  for (const [type, nation, place, dx, dy] of map.civSites) {
    const c = map.placePos(place);
    g.structs.push(g.makeCiv(type, nation, c.x + dx, c.y + dy));
  }
  for (let i = 0; i < 3; i++) {
    spawnCivCar(g, 0);
    spawnCivCar(g, 1);
  }
  for (let i = 0; i < 5; i++)
    g.units.push(g.makeUnit('infantry', RU, ru.x - 80 + i * 40, ru.y + 224 + g.rand(-30, 30)));
  g.units.push(g.makeUnit('ifv', RU, ru.x, ru.y + 264));
  g.units.push(g.makeUnit('aa', RU, ru.x, ru.y + 184));
  computeVision(g);
  updateSupply(g);
}

/**
 * the bigger opening of every skirmish, online games and the Front start included (the teaching levels set their own
 * forces and keep the plain opening): two squads already inside the headquarters and one in the barracks, two more
 * squads out front with the others, a second infantry fighting vehicle, and a rocket launcher parked by the
 * headquarters, where it rearms. No drones. Each side's people grow by the crews it is given, so it has as many free
 * hands to recruit with as before.
 */
export const BIG_START = { garrisonHq: 2, garrisonBarracks: 1, squads: 2, ifvs: 1, mlrs: 1 };

export function reinforceStart(g: Game) {
  for (const T of [UA, RU]) {
    const hq = g.hq(T);
    if (!hq) continue;
    const ua = T === UA;
    const add = (type: string, x: number, y: number) => {
      const u = g.makeUnit(type, T, x, y);
      g.units.push(u);
      g.people[T].total += g.crewOf(u.def, T);
      return u;
    };
    const barracks = g.structs.find(s => s.team === T && s.type === 'barracks' && !s.dead);
    for (let i = 0; i < BIG_START.garrisonHq; i++) enter(add('infantry', hq.x, hq.y), hq);
    if (barracks) for (let i = 0; i < BIG_START.garrisonBarracks; i++) enter(add('infantry', barracks.x, barracks.y), barracks);
    // out front, on the flanks of the squads already there
    for (let i = 0; i < BIG_START.squads; i++) add('infantry', hq.x + (i ? 1 : -1) * (ua ? 110 : 130), ua ? hq.y - 200 : hq.y + 224);
    for (let i = 0; i < BIG_START.ifvs; i++) add('ifv', hq.x + 60 + i * 50, ua ? hq.y - 240 : hq.y + 264);
    // behind the headquarters, within reach of its shells
    for (let i = 0; i < BIG_START.mlrs; i++) add('mlrs', hq.x + (ua ? 90 : 10) + i * 40, ua ? hq.y + 70 : hq.y - 100);
  }
  computeVision(g);
}
