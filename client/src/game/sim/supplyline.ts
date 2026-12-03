// The supply line (Front mode): a town pays and is resupplied only while a road joins it to its side's headquarters.
// The road may not pass through a town the enemy holds, the enemy headquarters or a bridge that is down. Neutral
// towns and the gas and wheat sites do not cut a road. Worked out once a second, and at once when a town changes
// hands or a bridge falls or stands again; never in a classic game.
import type { Game } from './game';
import { distToSeg } from '../terrain';
import type { Terrain } from '../terrain';
import { SUPPLY_LINE } from '../data';
import { UA, RU } from '../data';

interface Graph {
  /** each depot's nearest road edge as its two end nodes (null when no road is in reach), and the edges it closes */
  snap: ([number, number] | null)[];
  block: number[][];
  /** each side's headquarters: its nearest road edge and the edges round it */
  hqSnap: [[number, number] | null, [number, number] | null];
  hqBlock: [number[], number[]];
  /** scratch for the search, kept between calls: nodes seen, the queue, and closed edges (a * N + b) */
  seen: Uint32Array;
  queue: Int32Array;
  closed: Uint32Array;
  stamp: number;
}

const graphs = new WeakMap<Terrain, Graph>();

function nearestEdge(t: Terrain, x: number, y: number, reach: number): [number, number] | null {
  let best: [number, number] | null = null,
    bd = reach;
  const p = { x, y };
  for (const e of t.roadEdges) {
    const d = distToSeg(p, t.roadNodes[e.a], t.roadNodes[e.b]);
    if (d < bd) {
      bd = d;
      best = [e.a, e.b];
    }
  }
  return best;
}

/** the road edges passing within `r` of a point, as keys a * N + b in both directions */
function edgesWithin(t: Terrain, x: number, y: number, r: number): number[] {
  const out: number[] = [],
    N = t.roadNodes.length,
    p = { x, y };
  for (const e of t.roadEdges)
    if (distToSeg(p, t.roadNodes[e.a], t.roadNodes[e.b]) <= r) out.push(e.a * N + e.b, e.b * N + e.a);
  return out;
}

/** the road graph of this map with every town and both headquarters snapped onto it, made once per map */
export function supplyGraph(g: Game): Graph {
  const t = g.terrain;
  let gr = graphs.get(t);
  if (gr) return gr;
  const N = t.roadNodes.length;
  const hqs = [g.hq(UA), g.hq(RU)];
  gr = {
    snap: g.depots.map(d => nearestEdge(t, d.x, d.y, SUPPLY_LINE.snap)),
    block: g.depots.map(d => (d.isRes ? [] : edgesWithin(t, d.x, d.y, d.r + 40))),
    hqSnap: [0, 1].map(T => (hqs[T] ? nearestEdge(t, hqs[T]!.x, hqs[T]!.y, SUPPLY_LINE.snap) : null)) as Graph['hqSnap'],
    hqBlock: [0, 1].map(T => (hqs[T] ? edgesWithin(t, hqs[T]!.x, hqs[T]!.y, 200) : [])) as [number[], number[]],
    seen: new Uint32Array(N),
    queue: new Int32Array(N),
    closed: new Uint32Array(N * N),
    stamp: 0,
  };
  graphs.set(t, gr);
  return gr;
}

/** which road nodes `team`'s trucks can reach from its headquarters; fills `gr.seen` with the stamp it returns */
function reach(g: Game, gr: Graph, team: number): number {
  const t = g.terrain,
    N = t.roadNodes.length,
    E = 1 - team;
  const stamp = ++gr.stamp;
  // the enemy's towns and headquarters close the roads through them, and so does a bridge that is down
  for (let i = 0; i < g.depots.length; i++) if (g.depots[i].owner === E) for (const k of gr.block[i]) gr.closed[k] = stamp;
  for (const k of gr.hqBlock[E]) gr.closed[k] = stamp;
  for (const k of g.bridgeState.blocked) if (k < N * N) gr.closed[k] = stamp;
  const start = gr.hqSnap[team];
  if (!start) return stamp;
  let head = 0,
    tail = 0;
  for (const s of start)
    if (gr.seen[s] !== stamp) {
      gr.seen[s] = stamp;
      gr.queue[tail++] = s;
    }
  while (head < tail) {
    const a = gr.queue[head++];
    for (const e of t.roadNodes[a].adj) {
      const b = e.to;
      if (gr.seen[b] === stamp || gr.closed[a * N + b] === stamp) continue;
      gr.seen[b] = stamp;
      gr.queue[tail++] = b;
    }
  }
  return stamp;
}

/** mark every held town as linked to its headquarters or cut off; tells both sides what changed */
export function updateSupplyLine(g: Game, quiet = false) {
  const gr = supplyGraph(g);
  for (const T of [UA, RU]) {
    const stamp = reach(g, gr, T);
    for (let i = 0; i < g.depots.length; i++) {
      const d = g.depots[i];
      if (d.isRes || d.owner !== T) continue;
      // a town with no road in reach, or a side with no headquarters road, is never cut off
      const s = gr.snap[i],
        linked = !s || !gr.hqSnap[T] || gr.seen[s[0]] === stamp || gr.seen[s[1]] === stamp;
      const was = !!d.cut;
      d.cut = !linked;
      if (quiet || was === d.cut) continue;
      if (d.cut) {
        g.notify(T, d.name + ' is cut off: no road to the headquarters. It pays and is resupplied again once the road is open');
        g.notify(1 - T, 'The enemy in ' + d.name + ' is cut off from its headquarters');
        g.addLog(T, 'info', d.name + ' cut off');
      } else {
        g.notify(T, d.name + ' is linked to the headquarters again');
        g.addLog(T, 'info', d.name + ' reconnected');
      }
    }
  }
  // a neutral town or a gas or wheat site is never cut off
  for (const d of g.depots) if (d.isRes || d.owner < 0) d.cut = false;
}

/** how many of the enemy's towns would be cut off if `team` took this town now (the bot's chokepoints) */
export function cutsIfTaken(g: Game, team: number, d: Game['depots'][number]): number {
  const i = g.depots.indexOf(d);
  if (i < 0 || d.isRes || d.owner === team) return 0;
  const gr = supplyGraph(g),
    E = 1 - team,
    was = d.owner;
  d.owner = team;
  const stamp = reach(g, gr, E);
  d.owner = was;
  let n = 0;
  for (let j = 0; j < g.depots.length; j++) {
    const o = g.depots[j],
      s = gr.snap[j];
    if (j === i || o.isRes || o.owner !== E || o.cut || !s || !gr.hqSnap[E]) continue;
    if (gr.seen[s[0]] !== stamp && gr.seen[s[1]] !== stamp) n++;
  }
  return n;
}
