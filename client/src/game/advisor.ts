// The commander's advisor: one sentence about the most pressing gap, built from the same situation read the
// bot uses. Nothing here touches the simulation; it only looks.
import type { Game } from './sim';
import { dist, hyp } from './dmath';

/** the advice for this moment, or null when nothing needs saying */
export function advise(g: Game, T: number): string | null {
  const E = 1 - T;
  const mine = g.units.filter(u => u.team === T && !u.dead);
  const seen = g.units.filter(u => u.team === E && !u.dead && u.seenBy[T]);
  const n = (f: (u: (typeof mine)[number]) => boolean) => mine.filter(f).length;
  const guns = n(u => !!u.def.indirect),
    recon = n(u => !!u.def.recon),
    airDefense = n(u => u.type === 'aa' || u.kit === 'aa' || u.type === 'interceptor'),
    squads = n(u => !!u.def.troop),
    fibers = n(u => u.type === 'fiberFpv' || u.type === 'tank');
  const eAir = seen.filter(u => u.def.air).length,
    eArmor = seen.filter(u => u.type === 'tank' || u.type === 'ifv').length,
    eJam = seen.filter(u => !!u.def.jam).length;
  const sp = g.supply[T];
  const towns = g.depots.filter(d => d.owner === T).length;
  const dark = g.structs.some(s => s.team === T && !s.dead && s.build >= 1 && s.def.demand && s.pow === 0);
  const idleFactory = g.structs.some(
    s => s.team === T && !s.dead && s.build >= 1 && s.def.produces && s.queue.length === 0
  );
  // the urgent warnings, said before anything else
  const aaNear = (u: (typeof mine)[number]) =>
    mine.some(a => (a.type === 'aa' || a.kit === 'aa' || a.type === 'interceptor') && dist(a, u) < 220);
  const hunters = seen.filter(e => e.def.air && (e.def.kamikaze || e.def.bombs));
  const exposed = mine.filter(
    u => !u.def.air && !u.aboard && u.cover === 'open' && hunters.some(d => dist(d, u) < 260) && !aaNear(u)
  );
  const goal = (u: (typeof mine)[number]) =>
    u.order.kind === 'attack' && u.order.target ? u.order.target : u.order.kind === 'move' ? u.order : null;
  const blind = mine.filter(u => {
    const p = goal(u);
    return !u.def.air && !!p && hyp(p.x - u.x, p.y - u.y) > 300 && !g.inVision(T, p.x, p.y);
  });
  const dugIn = seen
    .filter(e => !e.def.air && e.def.troop && e.cover && e.cover !== 'open')
    .map(e => ({ x: e.x, y: e.y }))
    .concat(
      g.structs.filter(s => s.team === E && !s.dead && s.def.trench && s.known[T]).map(s => ({ x: s.x, y: s.y }))
    );
  const headOn = mine.filter(u => {
    const p = goal(u);
    return !u.def.air && !!p && dugIn.filter(d => dist(d, p) < 260).length >= 2;
  });
  const urgent: [boolean, string][] = [
    [
      exposed.length >= 2,
      'Enemy drones are hunting ' +
        exposed.length +
        ' of your units in the open with no air defence over them. Get them into woods, a town or a trench, under a net, or bring an air-defence squad or a Stingray.',
    ],
    [
      headOn.length >= 4,
      'You are sending ' +
        headOn.length +
        ' units straight at a dug-in position. Shell it first, lay smoke with a howitzer (J), or come in from the side: a frontal rush into trenches is how a column dies.',
    ],
    [
      blind.length >= 3,
      blind.length +
        ' units are heading into ground nobody of yours can see. Send a recon quad ahead first: a column that walks in blind walks into the ambush.',
    ],
  ];
  const now = urgent.filter(t => t[0]).map(t => t[1]);
  if (now.length) return now[Math.floor(g.gameTime / 15) % now.length];
  const tips: [boolean, string][] = [
    [
      sp.hungry > 0,
      'Squads are out of supplies. Stock the nearest town with a supply truck, or pull them back toward the headquarters.',
    ],
    [
      g.food[T] < 100 && squads > 0,
      'The supply stock is nearly empty: no new squads or vehicles, no shells, no bombs. Take a wheat field or a gas site and keep its trucks alive.',
    ],
    [
      guns >= 1 && recon === 0,
      'You have ' +
        guns +
        (guns > 1 ? ' guns' : ' gun') +
        ' and no spotter. Queue a recon quad: artillery only shells what your side can see.',
    ],
    [
      eAir >= 4 && airDefense === 0,
      'Enemy drones are over you and you have no air defense. Give squads air-defence kits at the barracks for the low ones; a Stingray hunts the rest.',
    ],
    [
      sp.power < 1,
      'Power is short: more battery drones than spare power to charge them. A generator, or upgrade one to a power plant.',
    ],
    [sp.dry > 0, 'Vehicles are out of supplies and crawl. Bring them back toward the headquarters or a stocked town.'],
    [dark, 'A building of yours has no power. Run pylons to it from the grid, or park a generator set beside it.'],
    [
      eArmor >= 2 && fibers === 0,
      'Enemy armor is in view and nothing of yours answers it. Fiber-optic FPVs or a tank of your own.',
    ],
    [eJam >= 1 && fibers === 0, 'An enemy jammer is up: your radio drones fall near it. Fiber-optic FPVs fly through.'],
    [
      g.funds[T] > 1500,
      'Funds are piling up: ' + Math.floor(g.funds[T]) + ' unspent. Queue units, or research something (T).',
    ],
    [idleFactory && g.funds[T] > 300, 'A factory stands idle with funds in hand. Queue something.'],
    [
      towns === 0 && g.gameTime > 120,
      'You hold no town. Towns pay by truck and feed the squads at the front: march on the nearest one.',
    ],
    [
      squads > 0 && recon === 0 && g.gameTime > 90,
      'Nothing of yours is watching the front. A recon quad high over the woods is the cheapest insurance there is.',
    ],
  ];
  const hits = tips.filter(t => t[0]).map(t => t[1]);
  if (!hits.length) return null;
  // rotate through what applies so the same line is not repeated every time
  return hits[Math.floor(g.gameTime / 45) % hits.length];
}
