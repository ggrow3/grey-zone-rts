// Passable terrain derived from a map: rivers and reservoirs (crossed only at bridges), the road graph
// ground units route along, and forest/urban cover. Pure and deterministic, built once per map and shared.
import { px, W, H } from './map';
import type { Pt, WorldMap } from './map';
import { HEIGHT } from './data/rules';
import { hyp, clamp } from './dmath';

export type Seg = [Pt, Pt];
interface RoadNode {
  x: number;
  y: number;
  adj: { to: number; len: number }[];
}
export interface RoadEdge {
  a: number;
  b: number;
  len: number;
}
export interface RoadHit {
  e: RoadEdge;
  px: number;
  py: number;
  d: number;
}

export const ROAD_CELL = 120;
function cellKey(cx: number, cy: number): number {
  return cx * 4096 + cy;
}

export function segHit(a: Pt, b: Pt, c: Pt, d: Pt): Pt | null {
  const den = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / den,
    u = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) } : null;
}
export function distToSeg(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    l2 = dx * dx + dy * dy || 1;
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / l2, 0, 1);
  return hyp(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
export function pointInPoly(x: number, y: number, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x,
      yi = poly[i].y,
      xj = poly[j].x,
      yj = poly[j].y;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** one place where ground units cross a river: a road or rail bridge, or the centre of a town on the water */
export interface Crossing {
  x: number;
  y: number;
  /** the entries of `bridges` that are this crossing (a road through a bend meets the river twice) */
  pts: Pt[];
  /** part of a town: it cannot be destroyed */
  town: boolean;
  /** the road edges that run over it */
  edges: RoadEdge[];
}

/** what a game has changed about the map's crossings: bridges that are down, road edges cut, pontoons laid */
export interface BridgeState {
  closed: Set<Pt>;
  /** cut road edges, as `a * nodeCount + b` for both directions */
  blocked: Set<number>;
  extra: Pt[];
}

export class Terrain {
  waterSegs: Seg[] = [];
  waterPolys: Pt[][] = [];
  bridges: Pt[] = [];
  /** `bridges` grouped by place; the first `roadBridgeN` entries of `bridges` are road and rail bridges */
  crossings: Crossing[] = [];
  private roadBridgeN = 0;
  forestPx: { x: number; y: number; r: number }[] = [];
  urbanPx: { x: number; y: number; r: number }[] = [];
  roadNodes: RoadNode[] = [];
  roadEdges: RoadEdge[] = [];
  private roadGrid = new Map<number, RoadEdge[]>();
  private waterGrid = new Map<number, Seg[]>();
  private bridgeGrid = new Map<number, Pt[]>();
  /** the level of every square: 0 low ground, 1 ground, 2 high ground */
  levels: Uint8Array;
  readonly cols = Math.ceil(W / HEIGHT.cell);
  readonly rows = Math.ceil(H / HEIGHT.cell);
  /** the hills and ridges in pixels, for drawing: a ridge is a segment with a half-width, a hill a segment of length 0 */
  hillPx: { a: Pt; b: Pt; r: number }[] = [];
  /** the map has high ground at all */
  hasHills = false;

  constructor(readonly map: WorldMap) {
    this.buildWater();
    this.buildRoads();
    this.buildGrids();
    this.buildCrossings();
    this.levels = this.buildLevels();
  }

  /** high ground inside the hills and ridges, low ground near the water, ground everywhere else */
  private buildLevels(): Uint8Array {
    const { map } = this,
      c = HEIGHT.cell;
    for (const h of map.hills) {
      if (typeof h[0] === 'number') {
        const p = map.geo(h[0], h[1] as number);
        this.hillPx.push({ a: p, b: p, r: px(h[2]) });
      } else {
        const [a, b] = [h[0], h[1] as [number, number]].map(([la, lo]) => map.geo(la, lo));
        this.hillPx.push({ a, b, r: px(h[2]) });
      }
    }
    const out = new Uint8Array(this.cols * this.rows);
    for (let cy = 0; cy < this.rows; cy++)
      for (let cx = 0; cx < this.cols; cx++) {
        const p = { x: cx * c + c / 2, y: cy * c + c / 2 };
        let lv = 1;
        if (this.hillPx.some(hl => distToSeg(p, hl.a, hl.b) <= hl.r)) lv = 2;
        else if (this.lowGround(p.x, p.y, HEIGHT.lowR) || this.inWater(p.x, p.y)) lv = 0;
        out[cy * this.cols + cx] = lv;
        if (lv === 2) this.hasHills = true;
      }
    return out;
  }
  /** the centre of the nearest high-ground square within `maxD` of a point, or null */
  nearestHigh(p: Pt, maxD: number): Pt | null {
    const c = HEIGHT.cell,
      k = Math.ceil(maxD / c),
      px0 = Math.floor(p.x / c),
      py0 = Math.floor(p.y / c);
    let best: Pt | null = null,
      bd = maxD;
    for (let cy = py0 - k; cy <= py0 + k; cy++)
      for (let cx = px0 - k; cx <= px0 + k; cx++) {
        if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows || this.levels[cy * this.cols + cx] !== 2) continue;
        const q = { x: cx * c + c / 2, y: cy * c + c / 2 },
          d = hyp(q.x - p.x, q.y - p.y);
        if (d < bd) {
          bd = d;
          best = q;
        }
      }
    return best;
  }
  /** the level of the square under a point: 0 low ground, 1 ground, 2 high ground */
  levelAt(x: number, y: number): number {
    const cx = clamp(Math.floor(x / HEIGHT.cell), 0, this.cols - 1),
      cy = clamp(Math.floor(y / HEIGHT.cell), 0, this.rows - 1);
    return this.levels[cy * this.cols + cx];
  }
  /**
   * can an eye at level `l0` on (x0, y0) see a point at level `l1` on (x1, y1)? Not if a hill stands in between and
   * neither end is on high ground (or in the air). Stepped in half squares, so the same on every machine
   */
  lineClear(x0: number, y0: number, l0: number, x1: number, y1: number, l1: number): boolean {
    if (l0 >= 2 || l1 >= 2 || !this.hasHills) return true;
    const c = HEIGHT.cell,
      sx = Math.floor(x0 / c),
      sy = Math.floor(y0 / c),
      ex = Math.floor(x1 / c),
      ey = Math.floor(y1 / c);
    const dx = x1 - x0,
      dy = y1 - y0,
      n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / (c / 2));
    for (let i = 1; i < n; i++) {
      const t = i / n,
        cx = Math.floor((x0 + dx * t) / c),
        cy = Math.floor((y0 + dy * t) / c);
      if ((cx === sx && cy === sy) || (cx === ex && cy === ey)) continue;
      if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows) continue;
      if (this.levels[cy * this.cols + cx] === 2) return false;
    }
    return true;
  }

  /** group the bridge points that lie within 12 of each other, and find the road edges over each group */
  private buildCrossings() {
    this.bridges.forEach((p, i) => {
      const town = i >= this.roadBridgeN;
      let c = this.crossings.find(q => q.town === town && hyp(q.x - p.x, q.y - p.y) < 12);
      if (!c) {
        c = { x: p.x, y: p.y, pts: [], town, edges: [] };
        this.crossings.push(c);
      }
      c.pts.push(p);
    });
    for (const c of this.crossings) {
      if (c.town) continue;
      for (const e of this.roadEdges)
        if (c.pts.some(p => distToSeg(p, this.roadNodes[e.a], this.roadNodes[e.b]) < 4)) c.edges.push(e);
    }
  }

  private buildWater() {
    const { map } = this;
    for (const [, pts] of map.rivers) {
      const P = pts.map(([la, lo]) => map.geo(la, lo));
      for (let i = 0; i < P.length - 1; i++) this.waterSegs.push([P[i], P[i + 1]]);
    }
    for (const [, pts] of map.reservoirs) this.waterPolys.push(pts.map(([la, lo]) => map.geo(la, lo)));
    for (const pts of map.roads.map(r => r.pts).concat(map.railways)) {
      const P = pts.map(([la, lo]) => map.geo(la, lo));
      for (let i = 0; i < P.length - 1; i++)
        for (const [a, b] of this.waterSegs) {
          const h = segHit(P[i], P[i + 1], a, b);
          if (h) this.bridges.push(h);
        }
    }
    this.roadBridgeN = this.bridges.length;
    for (const [, la, lo] of map.places) {
      const c = map.geo(la, lo);
      if (this.waterSegs.some(([a, b]) => distToSeg(c, a, b) < px(60))) this.bridges.push({ x: c.x, y: c.y });
    }
    for (const [la, lo, rad] of map.forests) {
      const c = map.geo(la, lo);
      this.forestPx.push({ x: c.x, y: c.y, r: px(rad) });
    }
    for (const [, la, lo, size] of map.places)
      if (size >= 8) {
        const c = map.geo(la, lo);
        this.urbanPx.push({ x: c.x, y: c.y, r: px(size) * 1.15 + 10 });
      }
  }

  private buildRoads() {
    const { map } = this;
    const segs: { a: Pt; b: Pt; ids: number[] }[] = [];
    for (const r of map.roads) {
      const P = r.pts.map(([la, lo]) => map.geo(la, lo));
      for (let i = 0; i < P.length - 1; i++) segs.push({ a: P[i], b: P[i + 1], ids: [] });
    }
    const nodeAt = (x: number, y: number) => {
      for (let i = 0; i < this.roadNodes.length; i++)
        if (hyp(this.roadNodes[i].x - x, this.roadNodes[i].y - y) < 6) return i;
      this.roadNodes.push({ x, y, adj: [] });
      return this.roadNodes.length - 1;
    };
    for (const sg of segs) sg.ids.push(nodeAt(sg.a.x, sg.a.y), nodeAt(sg.b.x, sg.b.y));
    for (let i = 0; i < segs.length; i++)
      for (let j = i + 1; j < segs.length; j++) {
        const h = segHit(segs[i].a, segs[i].b, segs[j].a, segs[j].b);
        if (h) {
          const n = nodeAt(h.x, h.y);
          segs[i].ids.push(n);
          segs[j].ids.push(n);
        }
      }
    for (const sg of segs) {
      const ids = [...new Set(sg.ids)].sort(
        (p, q) =>
          hyp(this.roadNodes[p].x - sg.a.x, this.roadNodes[p].y - sg.a.y) -
          hyp(this.roadNodes[q].x - sg.a.x, this.roadNodes[q].y - sg.a.y)
      );
      for (let k = 0; k < ids.length - 1; k++) {
        const A = ids[k],
          B = ids[k + 1],
          len = hyp(this.roadNodes[A].x - this.roadNodes[B].x, this.roadNodes[A].y - this.roadNodes[B].y);
        if (len < 1) continue;
        this.roadNodes[A].adj.push({ to: B, len });
        this.roadNodes[B].adj.push({ to: A, len });
        this.roadEdges.push({ a: A, b: B, len });
      }
    }
  }

  private buildGrids() {
    for (const e of this.roadEdges) {
      const A = this.roadNodes[e.a],
        B = this.roadNodes[e.b];
      const x0 = Math.floor((Math.min(A.x, B.x) - 20) / ROAD_CELL),
        x1 = Math.floor((Math.max(A.x, B.x) + 20) / ROAD_CELL);
      const y0 = Math.floor((Math.min(A.y, B.y) - 20) / ROAD_CELL),
        y1 = Math.floor((Math.max(A.y, B.y) + 20) / ROAD_CELL);
      for (let cx = x0; cx <= x1; cx++)
        for (let cy = y0; cy <= y1; cy++) {
          const k = cellKey(cx, cy);
          if (!this.roadGrid.has(k)) this.roadGrid.set(k, []);
          this.roadGrid.get(k)!.push(e);
        }
    }
    for (const [a, b] of this.waterSegs) {
      const x0 = Math.floor((Math.min(a.x, b.x) - 30) / ROAD_CELL),
        x1 = Math.floor((Math.max(a.x, b.x) + 30) / ROAD_CELL);
      const y0 = Math.floor((Math.min(a.y, b.y) - 30) / ROAD_CELL),
        y1 = Math.floor((Math.max(a.y, b.y) + 30) / ROAD_CELL);
      for (let cx = x0; cx <= x1; cx++)
        for (let cy = y0; cy <= y1; cy++) {
          const k = cellKey(cx, cy);
          if (!this.waterGrid.has(k)) this.waterGrid.set(k, []);
          this.waterGrid.get(k)!.push([a, b]);
        }
    }
    for (const br of this.bridges) {
      const x0 = Math.floor((br.x - 80) / ROAD_CELL),
        x1 = Math.floor((br.x + 80) / ROAD_CELL),
        y0 = Math.floor((br.y - 80) / ROAD_CELL),
        y1 = Math.floor((br.y + 80) / ROAD_CELL);
      for (let cx = x0; cx <= x1; cx++)
        for (let cy = y0; cy <= y1; cy++) {
          const k = cellKey(cx, cy);
          if (!this.bridgeGrid.has(k)) this.bridgeGrid.set(k, []);
          this.bridgeGrid.get(k)!.push(br);
        }
    }
  }

  /** on a road: within `w` of its middle (at most 20, the margin the road grid keeps) */
  onRoadAt(x: number, y: number, w = 12): boolean {
    const list = this.roadGrid.get(cellKey(Math.floor(x / ROAD_CELL), Math.floor(y / ROAD_CELL)));
    if (!list) return false;
    for (const e of list) {
      const A = this.roadNodes[e.a],
        B = this.roadNodes[e.b];
      if (distToSeg({ x, y }, A, B) < w) return true;
    }
    return false;
  }
  nearestRoad(x: number, y: number): RoadHit | null {
    let best: RoadHit | null = null;
    for (const e of this.roadEdges) {
      const A = this.roadNodes[e.a],
        B = this.roadNodes[e.b],
        dx = B.x - A.x,
        dy = B.y - A.y,
        l2 = dx * dx + dy * dy || 1;
      const t = clamp(((x - A.x) * dx + (y - A.y) * dy) / l2, 0, 1),
        px = A.x + t * dx,
        py = A.y + t * dy,
        d = hyp(x - px, y - py);
      if (!best || d < best.d) best = { e, px, py, d };
    }
    return best;
  }
  /** `blocked`: road edges a game has cut (a bridge down), as `a * nodeCount + b` */
  roadPath(s0: RoadHit, s1: RoadHit, blocked?: Set<number>): { path: Pt[]; len: number } | null {
    const N = this.roadNodes.length,
      distA = new Float64Array(N).fill(Infinity),
      prev = new Int32Array(N).fill(-1),
      done = new Uint8Array(N);
    const A = this.roadNodes[s0.e.a],
      B = this.roadNodes[s0.e.b];
    distA[s0.e.a] = hyp(s0.px - A.x, s0.py - A.y);
    distA[s0.e.b] = hyp(s0.px - B.x, s0.py - B.y);
    for (let it = 0; it < N; it++) {
      let u = -1,
        bd = Infinity;
      for (let i = 0; i < N; i++)
        if (!done[i] && distA[i] < bd) {
          bd = distA[i];
          u = i;
        }
      if (u < 0) break;
      done[u] = 1;
      for (const ad of this.roadNodes[u].adj) {
        if (blocked && blocked.size && blocked.has(u * N + ad.to)) continue;
        const nd = bd + ad.len;
        if (nd < distA[ad.to]) {
          distA[ad.to] = nd;
          prev[ad.to] = u;
        }
      }
    }
    const ea = this.roadNodes[s1.e.a],
      eb = this.roadNodes[s1.e.b];
    const ca = distA[s1.e.a] + hyp(s1.px - ea.x, s1.py - ea.y),
      cb = distA[s1.e.b] + hyp(s1.px - eb.x, s1.py - eb.y);
    const endNode = ca <= cb ? s1.e.a : s1.e.b,
      total = Math.min(ca, cb);
    if (!isFinite(total)) return null;
    const path: Pt[] = [];
    for (let n = endNode; n >= 0; n = prev[n]) path.push({ x: this.roadNodes[n].x, y: this.roadNodes[n].y });
    path.reverse();
    return { path, len: total };
  }
  /** low ground: within `r` of a river or of the shore of a reservoir, where rain turns the soil to mud */
  lowGround(x: number, y: number, r: number): boolean {
    const p = { x, y };
    const cx = Math.floor(x / ROAD_CELL),
      cy = Math.floor(y / ROAD_CELL);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const list = this.waterGrid.get(cellKey(cx + dx, cy + dy));
        if (list) for (const seg of list) if (distToSeg(p, seg[0], seg[1]) <= r) return true;
      }
    for (const poly of this.waterPolys)
      for (let i = 0; i < poly.length; i++) if (distToSeg(p, poly[i], poly[(i + 1) % poly.length]) <= r) return true;
    return false;
  }
  inWater(x: number, y: number): boolean {
    return this.waterPolys.some(pg => pointInPoly(x, y, pg));
  }
  /** `st`: a game's bridges that are down do not count, and its pontoons do */
  nearBridge(x: number, y: number, r: number, st?: BridgeState): boolean {
    const list = this.bridgeGrid.get(cellKey(Math.floor(x / ROAD_CELL), Math.floor(y / ROAD_CELL)));
    if (list && list.some(b => hyp(b.x - x, b.y - y) <= r && !(st && st.closed.has(b)))) return true;
    return !!st && st.extra.some(b => hyp(b.x - x, b.y - y) <= r);
  }
  /** null if the step is clear, 'poly' if it ends in a reservoir, or the river segment it crosses */
  waterBlock(x0: number, y0: number, x1: number, y1: number, st?: BridgeState): Seg | 'poly' | null {
    const mx = (x0 + x1) / 2,
      my = (y0 + y1) / 2;
    const list = this.waterGrid.get(cellKey(Math.floor(mx / ROAD_CELL), Math.floor(my / ROAD_CELL)));
    if (!list) return this.waterPolys.length && this.inWater(x1, y1) ? 'poly' : null;
    if (this.nearBridge(mx, my, 70, st)) return null;
    if (this.inWater(x1, y1)) return 'poly';
    const a = { x: x0, y: y0 },
      b = { x: x1, y: y1 };
    for (const seg of list) if (segHit(a, b, seg[0], seg[1])) return seg;
    return null;
  }
  nearestBridge(p: Pt, maxD: number, st?: BridgeState): Pt | null {
    let best: Pt | null = null,
      bd = maxD;
    for (const b of this.bridges) {
      if (st && st.closed.has(b)) continue;
      const dd = hyp(b.x - p.x, b.y - p.y);
      if (dd < bd) {
        bd = dd;
        best = b;
      }
    }
    if (st)
      for (const b of st.extra) {
        const dd = hyp(b.x - p.x, b.y - p.y);
        if (dd < bd) {
          bd = dd;
          best = b;
        }
      }
    return best;
  }
  /** the nearest point on a river (not a reservoir) */
  nearestRiverPoint(x: number, y: number): { x: number; y: number; d: number } | null {
    let best: { x: number; y: number; d: number } | null = null;
    for (const [a, b] of this.waterSegs) {
      const dx = b.x - a.x,
        dy = b.y - a.y,
        l2 = dx * dx + dy * dy || 1,
        t = clamp(((x - a.x) * dx + (y - a.y) * dy) / l2, 0, 1),
        px = a.x + t * dx,
        py = a.y + t * dy,
        d = hyp(x - px, y - py);
      if (!best || d < best.d) best = { x: px, y: py, d };
    }
    return best;
  }
  /** distance from a point to the nearest river (not a reservoir), for placing a pontoon bridge */
  riverDist(x: number, y: number): number {
    let bd = Infinity;
    for (const [a, b] of this.waterSegs) bd = Math.min(bd, distToSeg({ x, y }, a, b));
    return bd;
  }
  /** the wood a point is in, or null (woods are ellipses half again as wide as they are tall) */
  forestAt(x: number, y: number): { x: number; y: number; r: number } | null {
    for (const f of this.forestPx) {
      const dx = (x - f.x) / (f.r * 1.3),
        dy = (y - f.y) / f.r;
      if (dx * dx + dy * dy <= 1) return f;
    }
    return null;
  }
  coverOf(x: number, y: number): 'forest' | 'urban' | 'open' {
    for (const f of this.forestPx) {
      const dx = (x - f.x) / (f.r * 1.3),
        dy = (y - f.y) / f.r;
      if (dx * dx + dy * dy <= 1) return 'forest';
    }
    for (const c of this.urbanPx) if (hyp(x - c.x, y - c.y) <= c.r) return 'urban';
    return 'open';
  }
}

const shared = new Map<string, Terrain>();
/** the terrain of a map, built on first use and shared by every game on that map */
export function getTerrain(map: WorldMap): Terrain {
  let t = shared.get(map.id);
  if (!t) {
    t = new Terrain(map);
    shared.set(map.id, t);
  }
  return t;
}
