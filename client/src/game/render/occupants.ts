// Squads inside buildings are not drawn as figures: the building carries a badge over its roof instead, one small
// helmet per squad in the side's colour, each with its health below, so the player sees who holds which building.
import { TEAMS } from '../data';
import type { Game } from '../sim';
import type { Struct, Unit } from '../types';

type Ctx = CanvasRenderingContext2D;

/** the badges over every building with squads inside that this player can see */
export function drawOccupants(ctx: Ctx, g: Game, PL: number) {
  const by = new Map<Struct, Unit[]>();
  for (const u of g.units) {
    const s = u.inside;
    if (!s || u.dead || !(u.team === PL || u.seenBy[PL])) continue;
    const list = by.get(s);
    if (list) list.push(u);
    else by.set(s, [u]);
  }
  for (const [s, list] of by) badge(ctx, s, list, PL);
}

function badge(ctx: Ctx, s: Struct, list: Unit[], PL: number) {
  const n = list.length,
    w = 13,
    bw = n * w + 6,
    bh = 19,
    x0 = s.x - bw / 2,
    y0 = s.y - s.r - bh - 4;
  ctx.save();
  // the plate
  ctx.fillStyle = 'rgba(12,14,16,0.78)';
  ctx.strokeStyle = list[0].team === PL ? 'rgba(255,255,255,0.55)' : 'rgba(255,120,100,0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x0, y0, bw, bh, 4);
  ctx.fill();
  ctx.stroke();
  // a little pointer down to the roof
  ctx.fillStyle = 'rgba(12,14,16,0.78)';
  ctx.beginPath();
  ctx.moveTo(s.x - 4, y0 + bh);
  ctx.lineTo(s.x + 4, y0 + bh);
  ctx.lineTo(s.x, y0 + bh + 4);
  ctx.closePath();
  ctx.fill();
  list.forEach((u, i) => {
    const cx = x0 + 3 + w * i + w / 2,
      cy = y0 + 8;
    const col = TEAMS[u.team].color;
    // a helmet: the dome over a brim, the side's colour, a sniper's in a darker shade
    ctx.fillStyle = u.type === 'sniper' ? TEAMS[u.team].dark : col;
    ctx.beginPath();
    ctx.arc(cx, cy + 1.5, 4.5, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(cx - 5.5, cy + 1.5, 11, 1.6);
    // health
    const f = Math.max(0, Math.min(1, u.hp / u.def.hp));
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(cx - 5, cy + 5, 10, 2.5);
    ctx.fillStyle = f > 0.6 ? '#7bd35a' : f > 0.3 ? '#e8c341' : '#e0552b';
    ctx.fillRect(cx - 5, cy + 5, 10 * f, 2.5);
  });
  ctx.restore();
}
