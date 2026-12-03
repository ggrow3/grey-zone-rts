// Moments in battle: a few seconds of cinema when something big happens. The first town taken, an F-16 arriving,
// a Geran wave coming into sight, the headquarters under fire, a side holding every town. Each is found by
// watching the game's state (nothing in the simulation is changed), and each shows only what the player's side
// already knows: an enemy jet or a wave only once it has been seen.
import { TEAMS } from '../data';
import type { Game } from '../sim';
import type { Pt, Unit } from '../types';
import type { Shot } from './director';

export interface Moment {
  key: string;
  shots: Shot[];
}

export const clock = (t: number) => {
  const s = Math.max(0, Math.floor(t));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};

/** a swoop in, a slow-motion hold with the caption, then the camera goes home */
function swoop(at: Shot['at'], caption: string, sub: string, o: Partial<Shot> = {}): Shot[] {
  return [
    { at, z: o.z ?? 1.6, dur: 1.0, move: 1, slow: 0.5, focus: 0.5, grade: o.grade ?? 1, gradeAmt: o.gradeAmt ?? 0.8, caption, sub },
    { at, z: o.z ?? 1.6, dur: o.dur ?? 2.6, move: 0, dolly: 0.05, slow: o.slow ?? 0.3, focus: 0.75, grade: o.grade ?? 1, gradeAmt: o.gradeAmt ?? 0.8 },
  ];
}

const isGeran = (u: Unit) => u.type === 'geran' || u.type === 'geran3' || u.type === 'geran5';

export class Moments {
  /** one-off moments already shown */
  private done = new Set<string>();
  private owners = new Map<object, number>();
  private holding = [false, false];
  private ready = false;
  private seenLog = new WeakSet<object>();
  private waveN = 0;

  /** the first big thing that just happened for `team`'s player, or null */
  scan(g: Game, team: number): Moment | null {
    const towns = g.depots.filter(d => !d.isRes);
    // the first look only records who holds what
    if (!this.ready) {
      for (const d of towns) this.owners.set(d, d.owner);
      this.ready = true;
      return null;
    }
    let found: Moment | null = null;
    // a town changes hands: the first of the game gets its moment
    for (const d of towns) {
      const was = this.owners.get(d) ?? -1;
      if (d.owner !== was) {
        this.owners.set(d, d.owner);
        if (d.owner >= 0 && !this.done.has('town') && !found) {
          this.done.add('town');
          found = {
            key: 'town',
            shots: swoop({ x: d.x, y: d.y }, d.name + ' taken', TEAMS[d.owner].name + ' · ' + clock(g.gameTime)),
          };
        }
      }
    }
    if (found) return found;
    // a side starts holding every town: a quick tour of them, and the clock it puts on the game
    for (const T of [0, 1]) {
      const all = g.holdT[T] > 0;
      if (all && !this.holding[T]) {
        this.holding[T] = true;
        const shots: Shot[] = towns.slice(0, 6).map((d, i) => ({
          at: { x: d.x, y: d.y },
          z: 1.1,
          dur: i ? 0.9 : 1.2,
          move: 0.7,
          slow: 0.6,
          focus: 0.6,
          grade: (T === team ? 1 : 2) as Shot['grade'],
          gradeAmt: 0.7,
          ...(i === 0
            ? {
                caption: TEAMS[T].name + ' holds every town',
                sub: 'victory in 3:00 unless one is taken back',
              }
            : {}),
        }));
        return { key: 'hold', shots };
      }
      if (!all) this.holding[T] = false;
    }
    // the headquarters badly hit, the first time
    const hq = g.hq(team);
    if (hq && !this.done.has('hq') && hq.hp < hq.def.hp * 0.6) {
      this.done.add('hq');
      return {
        key: 'hq',
        shots: swoop({ x: hq.x, y: hq.y }, 'Headquarters under fire', clock(g.gameTime), { grade: 2, z: 1.4 }),
      };
    }
    // an F-16, ours or one the enemy has been seen flying
    if (!this.done.has('f16')) {
      const jet = g.units.find(u => !u.dead && u.type === 'f16' && (u.team === team || u.seenBy[team]));
      if (jet) {
        this.done.add('f16');
        const at = () => (jet.dead ? null : { x: jet.x, y: jet.y });
        return {
          key: 'f16',
          shots: swoop(
            at,
            jet.team === team ? 'F-16 on station' : 'Enemy F-16 sighted',
            'NATO aid · ' + clock(g.gameTime),
            { z: 1.3, dur: 3.2 }
          ),
        };
      }
    }
    // a Geran wave: once its first drone is seen, follow the middle of the ones in sight
    // the log keeps only its latest lines, so count the waves as they come
    for (const e of g.log)
      if (!this.seenLog.has(e)) {
        this.seenLog.add(e);
        if (e.kind === 'wave') this.waveN++;
      }
    const pack = g.units.filter(u => !u.dead && isGeran(u) && u.seenBy[team]);
    if (pack.length >= 3 && !this.done.has('wave@' + this.waveN)) {
      this.done.add('wave@' + this.waveN);
      const at = (): Pt | null => {
        let x = 0,
          y = 0,
          n = 0;
        for (const u of g.units)
          if (!u.dead && isGeran(u) && u.seenBy[team]) {
            x += u.x;
            y += u.y;
            n++;
          }
        return n ? { x: x / n, y: y / n } : null;
      };
      const ours = pack[0].team === team;
      return {
        key: 'wave',
        shots: swoop(at, ours ? 'Geran wave on its way' : 'Geran wave inbound', pack.length + ' in sight · ' + clock(g.gameTime), {
          grade: 3,
          z: 1.1,
          dur: 3,
        }),
      };
    }
    return null;
  }

  /** a moment on demand, for trying the cinema from the console: gz.moment('town' | 'hold' | 'hq' | 'f16' | 'wave') */
  demo(g: Game, team: number, key: string): Moment | null {
    const towns = g.depots.filter(d => !d.isRes),
      hq = g.hq(team),
      d = towns.find(t => t.owner === team) || towns[0];
    const t = clock(g.gameTime);
    if (key === 'town' && d) return { key, shots: swoop({ x: d.x, y: d.y }, d.name + ' taken', TEAMS[team].name + ' · ' + t) };
    if (key === 'hq' && hq) return { key, shots: swoop({ x: hq.x, y: hq.y }, 'Headquarters under fire', t, { grade: 2, z: 1.4 }) };
    if (key === 'hold') {
      this.holding[team] = false;
      return {
        key,
        shots: towns.slice(0, 6).map((d, i) => ({
          at: { x: d.x, y: d.y },
          z: 1.1,
          dur: i ? 0.9 : 1.2,
          move: 0.7,
          slow: 0.6,
          focus: 0.6,
          grade: 1 as const,
          gradeAmt: 0.7,
          ...(i === 0 ? { caption: TEAMS[team].name + ' holds every town', sub: 'victory in 3:00 unless one is taken back' } : {}),
        })),
      };
    }
    const flier = g.units.find(u => !u.dead && (key === 'f16' ? u.type === 'f16' : isGeran(u))) || g.units.find(u => !u.dead && u.def.air);
    if (!flier) return null;
    const at = () => (flier.dead ? null : { x: flier.x, y: flier.y });
    return key === 'wave'
      ? { key, shots: swoop(at, 'Geran wave inbound', t, { grade: 3, z: 1.1, dur: 3 }) }
      : { key, shots: swoop(at, 'F-16 on station', 'NATO aid · ' + t, { z: 1.3, dur: 3.2 }) };
  }
}
