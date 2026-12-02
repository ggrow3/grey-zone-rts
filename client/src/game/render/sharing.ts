// Two players on one side: what the teammate has selected, the orders they gave, and the points of interest
// the two leave for each other. Drawn in world space over the fog, for the local side only.
import { drawR, POI_KINDS } from '../data';
import type { Game } from '../sim';
import type { Unit, Entity, Poi, PoiKind } from '../types';
import { parallaxOf } from './view';
import type { View, Mate } from './view';

type Ctx = CanvasRenderingContext2D;

/** a '#rrggbb' colour with an alpha */
export function withAlpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

export interface RouteStyle {
  /** the way it is going now */
  path: string;
  /** the line through the queued waypoints, and their squares and numbers */
  queue: string;
  mark: string;
}
/** the local player's own selection */
export const OWN_ROUTE: RouteStyle = {
  path: 'rgba(232,228,212,0.45)',
  queue: 'rgba(255,214,10,0.55)',
  mark: 'rgba(255,214,10,0.8)',
};

/** a unit's current move and the waypoints queued after it */
export function drawRoute(ctx: Ctx, e: Unit, st: RouteStyle, direct = false) {
  if (e.order.kind === 'move' && ((e.path && e.path.length) || direct)) {
    ctx.strokeStyle = st.path;
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    if (e.path) for (const w of e.path) ctx.lineTo(w.x, w.y);
    ctx.lineTo(e.order.x, e.order.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (e.waypoints && e.waypoints.length) {
    ctx.strokeStyle = st.queue;
    ctx.setLineDash([4, 6]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const start = e.order.kind === 'move' ? e.order : e;
    ctx.moveTo(start.x, start.y);
    for (const w of e.waypoints) ctx.lineTo(w.x, w.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = st.mark;
    e.waypoints.forEach((w, i) => {
      ctx.fillRect(w.x - 3, w.y - 3, 6, 6);
      ctx.font = '600 9px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), w.x, w.y - 6);
    });
  }
}

/** a unit's standing order: the round it patrols, or a line to what it follows */
export function drawStanding(ctx: Ctx, e: Unit) {
  if (e.patrol && e.patrol.length >= 2) {
    ctx.strokeStyle = 'rgba(126,214,160,0.6)';
    ctx.setLineDash([2, 6]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(e.patrol[0].x, e.patrol[0].y);
    for (const p of e.patrol) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(126,214,160,0.85)';
    for (const p of e.patrol) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const t = e.escort;
  if (t && !t.dead) {
    ctx.strokeStyle = 'rgba(126,214,160,0.6)';
    ctx.setLineDash([2, 6]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    ctx.lineTo(t.x, t.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(t.x, t.y, (t.isUnit ? drawR(t.def) : t.r) + 8, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function nameTag(ctx: Ctx, text: string, x: number, y: number, color: string) {
  ctx.font = '600 11px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(12,14,10,0.9)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** a name over a world point, the same size on the screen at every zoom, `up` screen pixels above it */
function nameOver(ctx: Ctx, v: View, text: string, x: number, y: number, up: number, color: string) {
  const k = 1 / v.cam.z;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  nameTag(ctx, text, 0, -up, color);
  ctx.restore();
}

/** the teammate's orders for one unit: where it is going, what is queued after, and what it is attacking */
function mateOrders(ctx: Ctx, v: View, u: Unit, m: Mate, a: number) {
  drawRoute(
    ctx,
    u,
    { path: withAlpha(m.color, a * 0.7), queue: withAlpha(m.color, a * 0.8), mark: withAlpha(m.color, a) },
    true
  );
  const o = u.order;
  if (o.kind === 'move') {
    // where the move ends
    ctx.strokeStyle = withAlpha(m.color, a);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(o.x, o.y, 3, 0, Math.PI * 2);
    ctx.stroke();
  } else if (
    o.kind === 'attack' &&
    o.target &&
    !o.target.dead &&
    (o.target.team === v.team || o.target.seenBy[v.team])
  ) {
    ctx.strokeStyle = withAlpha(m.color, a * 0.8);
    ctx.setLineDash([2, 5]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(u.x, u.y);
    ctx.lineTo(o.target.x, o.target.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(o.target.x, o.target.y, (o.target.isUnit ? drawR(o.target.def) : o.target.r) + 4, 0, Math.PI * 2);
    ctx.stroke();
  } else if (o.kind === 'bombard') {
    ctx.strokeStyle = withAlpha(m.color, a * 0.8);
    ctx.setLineDash([2, 5]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(u.x, u.y);
    ctx.lineTo(o.x, o.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(o.x, o.y, u.def.splash || 20, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/**
 * each teammate: a ring in their colour on what they have selected, their name on each group and building, the
 * routes of their selection at full strength and of everything else they have ordered fainter
 */
export function drawMates(ctx: Ctx, g: Game, v: View) {
  if (!v.mates.length) return;
  const PL = v.team;
  for (const m of v.mates) {
    const held: { e: Entity; x: number; y: number; r: number }[] = [];
    for (const u of g.units) {
      if (u.team !== PL || u.dead || u.carriedBy) continue;
      const isHeld = u.heldBy === m.seat;
      if (!isHeld && u.by !== m.seat) continue;
      mateOrders(ctx, v, u, m, isHeld ? 0.9 : 0.4);
      if (!isHeld) continue;
      const sp = parallaxOf(u, v),
        r = drawR(u.def) + 5;
      ctx.strokeStyle = m.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
      ctx.stroke();
      held.push({ e: u, x: sp.x, y: sp.y, r });
    }
    // one name for the group, over the unit nearest its middle
    if (held.length) {
      const cx = held.reduce((a, h) => a + h.x, 0) / held.length,
        cy = held.reduce((a, h) => a + h.y, 0) / held.length;
      let best = held[0],
        bd = Infinity;
      for (const h of held) {
        const d = Math.hypot(h.x - cx, h.y - cy);
        if (d < bd) {
          bd = d;
          best = h;
        }
      }
      nameOver(ctx, v, m.name, best.x, best.y - best.r - 8, 5, m.color);
    }
    for (const s of g.structs) {
      if (s.team !== PL || s.dead || s.heldBy !== m.seat) continue;
      ctx.strokeStyle = m.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r + 5, 0, Math.PI * 2);
      ctx.stroke();
      nameOver(ctx, v, m.name, s.x, s.y - s.r - 5, 5, m.color);
      if (s.def.produces) {
        ctx.strokeStyle = withAlpha(m.color, 0.6);
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.rally.x, s.rally.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(s.rally.x, s.rally.y, 5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
}

/** the little picture for each kind of point of interest, drawn around (0, 0) in the current stroke */
function poiGlyph(ctx: Ctx, what: PoiKind) {
  ctx.beginPath();
  if (what === 'attack') {
    ctx.moveTo(-5, -5);
    ctx.lineTo(5, 5);
    ctx.moveTo(5, -5);
    ctx.lineTo(-5, 5);
  } else if (what === 'defend') {
    ctx.moveTo(-5, -5);
    ctx.lineTo(5, -5);
    ctx.lineTo(5, 1);
    ctx.lineTo(0, 6);
    ctx.lineTo(-5, 1);
    ctx.closePath();
  } else if (what === 'go') {
    ctx.moveTo(0, -6);
    ctx.lineTo(0, 5);
    ctx.moveTo(-4, 1);
    ctx.lineTo(0, 5);
    ctx.lineTo(4, 1);
  } else if (what === 'build') {
    ctx.rect(-5, -5, 10, 10);
    ctx.moveTo(0, -3);
    ctx.lineTo(0, 3);
    ctx.moveTo(-3, 0);
    ctx.lineTo(3, 0);
  } else {
    ctx.moveTo(-6, 0);
    ctx.quadraticCurveTo(0, -6, 6, 0);
    ctx.quadraticCurveTo(0, 6, -6, 0);
    ctx.moveTo(1.5, 0);
    ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
  }
  ctx.stroke();
}

/** who placed a point of interest, or took it, as the local player reads it */
export function seatName(v: View, seat: number | undefined): string {
  if (seat === undefined) return '';
  if (seat === v.seat) return 'You';
  return v.mates.find(m => m.seat === seat)?.name || 'Teammate';
}
export function poiColor(v: View, p: Poi): string {
  return p.seat === v.seat ? '#ffffff' : v.mates.find(m => m.seat === p.seat)?.color || '#ffffff';
}

/** points of interest of the local side: a disc with the order's picture, the order, and who asked or who took it */
export function drawPois(ctx: Ctx, g: Game, v: View) {
  const PL = v.team;
  for (const p of g.pois) {
    if (p.team !== PL) continue;
    const age = g.gameTime - p.at,
      taken = p.takenBy !== undefined,
      color = poiColor(v, p),
      k = 1 / v.cam.z;
    ctx.save();
    ctx.translate(p.x, p.y);
    // the same size on the screen at every zoom
    ctx.scale(k, k);
    if (age < 8 && !taken) {
      const t = (age * 1.2) % 1;
      ctx.strokeStyle = withAlpha(color, 0.7 * (1 - t));
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 13 + t * 22, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(12,14,10,0.72)';
    ctx.strokeStyle = taken ? '#8bc34a' : color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    poiGlyph(ctx, p.what);
    const label = POI_KINDS.find(q => q.key === p.what)!.label;
    nameTag(ctx, label + ' · ' + seatName(v, p.seat), 0, -18, color);
    if (taken)
      nameTag(
        ctx,
        '✓ ' + seatName(v, p.takenBy) + (p.takenBy === v.seat ? ' are' : ' is') + ' on it',
        0,
        26,
        '#8bc34a'
      );
    ctx.restore();
  }
}

/** the minimap: points of interest as squares that pulse while they are new */
export function drawPoisMinimap(mmctx: Ctx, g: Game, v: View, sx: number, sy: number) {
  for (const p of g.pois) {
    if (p.team !== v.team) continue;
    const age = g.gameTime - p.at,
      pulse = age < 8 ? 0.5 + 0.5 * Math.sin(age * 9) : 0,
      s = 3.5 + pulse * 2;
    mmctx.strokeStyle = p.takenBy !== undefined ? '#8bc34a' : poiColor(v, p);
    mmctx.lineWidth = 1.5;
    mmctx.strokeRect(p.x * sx - s, p.y * sy - s, s * 2, s * 2);
  }
}
