// The top bar's "All troops" button: which of a side's units it picks. Every soldier and vehicle on the ground that
// takes orders, wherever it is; drones and aircraft stay out (the ` key takes them too), and so do squads sheltering
// in buildings, which an order would pull out.
import type { Unit } from './types';

export function fieldTroops(units: readonly Unit[], team: number): { all: Unit[]; housed: number } {
  const mine = units.filter(u => u.team === team && !u.dead && !u.def.auto && !u.def.air && !u.carriedBy && !u.aboard);
  const all = mine.filter(u => !u.inside);
  return { all, housed: mine.length - all.length };
}
