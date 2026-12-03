// Minefields: a small hidden fieldwork with a few charges. An infantry squad lays one where it stands and a heavy
// bomber drone lays one at a point. The other side does not know of it until something of theirs finds it or
// runs onto it; a ground unit that enters sets off one charge. Robots clear a field without setting it off.
import { MINE, STRUCTS } from '../data';
import { dist } from '../dmath';
import type { Unit, Struct } from '../types';
import type { Game } from './game';
import { isVehicle } from './entity';
import { applyDamage } from './combat';

/** why a side cannot lay a field at a point, or null when it can */
export function layError(g: Game, team: number, x: number, y: number): string | null {
  if (g.funds[team] < MINE.cost) return 'A minefield costs ' + MINE.cost + ' funds';
  let n = 0;
  for (const s of g.structs) {
    if (s.dead || !s.def.mine || s.team !== team) continue;
    n++;
    if (dist(s, { x, y }) < MINE.apart) return 'There is already a minefield of yours here';
  }
  if (n >= MINE.cap) return 'A side keeps at most ' + MINE.cap + ' minefields';
  return null;
}

/** put a field down and pay for it; the caller has checked `layError` */
export function layField(g: Game, team: number, x: number, y: number): Struct {
  const s = g.makeStruct('minefield', team, x, y, true);
  s.hp = STRUCTS.minefield.hp;
  s.charges = MINE.charges;
  // nobody but the side that laid it knows it is there, even in the teaching levels
  s.known = [team === 0, team === 1];
  g.structs.push(s);
  g.funds[team] -= MINE.cost;
  return s;
}

/** a squad that has finished laying, or a bomber over its point: the field goes down if it still may */
export function finishLaying(g: Game, u: Unit, x: number, y: number) {
  const err = layError(g, u.team, x, y);
  if (err) return g.notify(u.team, err);
  layField(g, u.team, x, y);
  g.effects.push({ kind: 'text', x, y: y - 14, t: 0, dur: 1.4, team: u.team, text: 'minefield laid' });
}

/** can this unit of the other side find a hidden field at this distance */
function finds(g: Game, u: Unit, d: number): boolean {
  if (u.def.robot) return d <= MINE.findRobot;
  if (u.def.troop) return d <= MINE.findSquad;
  // a recon drone flying low looks straight down on it
  return !!u.def.recon && !!u.def.air && !u.landed && !u.grounded && !g.isHigh(u) && d <= MINE.findDrone;
}

/** every tick: fields are found, entered, set off or cleared, and spent ones are removed */
export function updateMines(g: Game, dt: number) {
  let any = false;
  for (const m of g.structs) {
    if (m.dead || !m.def.mine) continue;
    any = true;
    const E = 1 - m.team;
    let robotIn = false;
    for (const u of g.units) {
      if (u.dead || u.team !== E || u.aboard || u.inside) continue;
      const d = dist(u, m);
      if (!m.known[E] && finds(g, u, d)) m.known[E] = true;
      if (u.def.air || d > m.r + u.def.r) continue;
      if (u.def.robot) {
        robotIn = true;
        continue;
      }
      if ((u.mineT || 0) > 0 || (m.charges || 0) <= 0) continue;
      // it goes off under this unit: one charge, and now everyone knows where the field is
      m.charges = (m.charges || 0) - 1;
      m.known[E] = true;
      u.mineT = MINE.again;
      const vehicle = isVehicle(u);
      g.effects.push({ kind: 'boom', x: u.x, y: u.y, r: 26, t: 0, dur: 0.6 });
      g.alert(E, m.x, m.y, 'Minefield');
      g.notify(E, 'A ' + u.def.label[E].toLowerCase() + ' ran onto a minefield near ' + g.map.nearestPlace(m.x, m.y));
      // it comes from below: cover and hull-down are no help
      applyDamage(g, u, vehicle ? MINE.vehicle : MINE.squad, m.team, false, undefined, true);
      if (vehicle && !u.dead) u.bogT = Math.max(u.bogT || 0, MINE.halt);
    }
    // a robot working in the field lifts a charge every so often and sets nothing off
    if (robotIn && (m.charges || 0) > 0) {
      m.clearT = (m.clearT || 0) + dt;
      if (m.clearT >= MINE.clearEvery) {
        m.clearT = 0;
        m.charges = (m.charges || 0) - 1;
        g.effects.push({ kind: 'text', x: m.x, y: m.y - 14, t: 0, dur: 1.2, team: E, text: 'charge lifted' });
      }
    } else m.clearT = 0;
    if ((m.charges || 0) <= 0) m.dead = true;
  }
  if (!any && !g.mineTimers) return;
  // the moment a unit is safe from a second charge, and a bomber's pause between fields
  g.mineTimers = false;
  for (const u of g.units) {
    if (u.mineT && u.mineT > 0) {
      u.mineT -= dt;
      g.mineTimers = true;
    }
    if (u.layT && u.layT > 0) {
      u.layT -= dt;
      g.mineTimers = true;
    }
  }
}
