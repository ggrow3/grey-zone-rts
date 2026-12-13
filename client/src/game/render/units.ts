// Drawing one unit: shadow, body, details, veterancy chevrons, digging animation, posture tag.
import { PAINT, Pictures } from './pictures';
import { TEAMS, DIG_TIME, drawR, modesOf } from '../data';
import { rankOf } from '../sim';
import { clamp } from '../dmath';
import type { Unit } from '../types';
import { altOf, parallaxOf } from './view';
import type { View } from './view';
import { shapePath, shapeDetail } from './shapes';
import { GFX } from './quality';
import { hasArt, drawVehicle, artScale } from './vehicles';
import { drawSquad } from './soldiers';
import { SUN } from './sun';
// the drones and Gerans register their airframes
import './aircraft';

let shadowSprite: HTMLCanvasElement | null = null;
/** a soft round shadow, made once and stretched under each unit */
export function softShadow(): HTMLCanvasElement {
  if (shadowSprite) return shadowSprite;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const c = cv.getContext('2d')!;
  const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.6)');
  gr.addColorStop(0.55, 'rgba(0,0,0,0.38)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = gr;
  c.fillRect(0, 0, 64, 64);
  return (shadowSprite = cv);
}

/**
 * an aircraft's shadow: the soft blot and its own outline under it, painted once for each shape, size and height and
 * drawn as one picture. Filled live, a drone's outline (a body and a disc for every rotor) was the dearest thing in
 * a sky full of drones on a laptop's graphics (GZ-67)
 */
const airShadows = new Pictures(4e6);
function airShadow(shape: string, r: number, alt: number, scale: number) {
  const half = r * 1.5;
  const got = airShadows.get(shape + '|' + alt + '|' + r.toFixed(2), scale, () => {
    const px = Math.ceil(half * 2 * scale) + 2,
      cv = document.createElement('canvas');
    cv.width = cv.height = px;
    const c = cv.getContext('2d')!;
    c.translate(px / 2, px / 2);
    c.scale(scale, scale);
    c.globalAlpha = alt === 2 ? 0.35 : 0.5;
    c.drawImage(softShadow(), -r * 1.3, -r * 1.3, r * 2.6, r * 2.6);
    c.globalAlpha = alt === 2 ? 0.12 : 0.2;
    c.fillStyle = '#000';
    shapePath(c, shape, r * (alt === 2 ? 0.85 : 1));
    c.fill();
    return cv;
  })!;
  return { cv: got.cv!, half, scale: got.step };
}

export const SHADOW_OFF = [
  [2, 3],
  [10, 14],
  [24, 34],
];

/** shovel, flying dirt, and a trench line growing under a squad that is digging in */
export function drawDigging(c: CanvasRenderingContext2D, u: Unit, now: number) {
  const r = drawR(u.def),
    k = clamp(1 - (u.digT ?? DIG_TIME) / DIG_TIME, 0, 1),
    TAU = Math.PI * 2;
  c.save();
  c.translate(u.x, u.y);
  // the trench taking shape
  c.globalAlpha = 0.25 + 0.75 * k;
  c.strokeStyle = '#3a2f1e';
  c.lineWidth = 5;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const w = 4 + 16 * k;
  c.beginPath();
  c.moveTo(-w, r + 2);
  c.lineTo(-w / 2, r + 8);
  c.lineTo(0, r + 2);
  c.lineTo(w / 2, r + 8);
  c.lineTo(w, r + 2);
  c.stroke();
  c.strokeStyle = '#8a7a58';
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(-w, r - 2);
  c.lineTo(-w / 2, r + 4);
  c.lineTo(0, r - 2);
  c.lineTo(w / 2, r + 4);
  c.lineTo(w, r - 2);
  c.stroke();
  // dirt clods thrown up in rhythm
  for (let i = 0; i < 6; i++) {
    const ph = (now / 900 + i * 0.37) % 1,
      ang = i * 1.05 + now / 1400,
      dist = 6 + ph * 16;
    c.globalAlpha = (1 - ph) * 0.9;
    c.fillStyle = i % 2 ? '#6b5a3e' : '#4e4030';
    c.beginPath();
    c.arc(Math.cos(ang) * dist, 2 - ph * 18 + ph * ph * 22, 1.6 + (1 - ph), 0, TAU);
    c.fill();
  }
  // shovel swinging
  const swing = Math.sin(now / 110);
  c.globalAlpha = 1;
  c.strokeStyle = '#d8d4c4';
  c.lineWidth = 2;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(r + 1, -1);
  c.lineTo(r + 9, -3 - swing * 6);
  c.stroke();
  c.fillStyle = '#9a978c';
  c.beginPath();
  c.arc(r + 10, -3 - swing * 6, 2.2, 0, TAU);
  c.fill();
  // progress ring and countdown
  c.strokeStyle = '#e0a030';
  c.lineWidth = 2;
  c.beginPath();
  c.arc(0, 0, r + 6, -Math.PI / 2, -Math.PI / 2 + TAU * k);
  c.stroke();
  c.font = '600 10px "Barlow Condensed", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = 3;
  c.strokeStyle = 'rgba(12,14,10,0.9)';
  const label = 'digging in ' + Math.ceil(u.digT ?? DIG_TIME) + 's';
  c.strokeText(label, 0, r + 18);
  c.fillStyle = '#ffd60a';
  c.fillText(label, 0, r + 18);
  c.restore();
}

/** each unit's health when last drawn and when it last dropped: 1 just hit, fading to 0 over 180 ms */
const lastHp = new Map<number, { hp: number; at: number }>();
function hitOf(u: Unit, now: number): number {
  const k = lastHp.get(u.id);
  if (!k) {
    if (lastHp.size > 3000) lastHp.clear();
    lastHp.set(u.id, { hp: u.hp, at: -1e9 });
    return 0;
  }
  if (u.hp < k.hp - 0.5) k.at = now;
  k.hp = u.hp;
  const f = 1 - (now - k.at) / 180;
  return f > 0 ? f : 0;
}

export function drawUnit(c: CanvasRenderingContext2D, u: Unit, now = 0, v?: View) {
  const d = u.def,
    alt = altOf(u),
    r = drawR(d) * (alt === 2 ? 1.15 : 1);
  if (u.order.kind === 'dig') drawDigging(c, u, now);
  const team = u.team < 0 ? { color: '#efeadf', stroke: '#5d584c' } : TEAMS[u.team];
  // shadow on the ground at the true position, thrown away from the sun (render/sun.ts); aircraft cast it farther
  // away the higher they fly
  const so = SHADOW_OFF[alt],
    sk = SUN.alpha / 0.58;
  c.save();
  if (alt) c.translate(u.x + SUN.dx * Math.hypot(so[0], so[1]), u.y + SUN.dy * Math.hypot(so[0], so[1]));
  else {
    const lift = (d.troop ? 2.5 : r * 0.5) * SUN.len;
    c.translate(u.x + SUN.dx * lift * 0.6, u.y + SUN.dy * lift * 0.6);
  }
  if (alt) {
    // a blurred blot under the drone's own outline: the higher it flies, the softer and fainter (the blot is round,
    // so it turns with the outline in one picture)
    const sh = airShadow(d.shape, r, alt, artScale(v ? v.cam.z : 1, v ? PAINT.ratio : 1, r * 1.5));
    c.rotate(u.angle);
    c.globalAlpha = sk;
    c.drawImage(sh.cv, -sh.half - 1 / sh.scale, -sh.half - 1 / sh.scale, sh.half * 2 + 2 / sh.scale, sh.half * 2 + 2 / sh.scale);
  } else {
    // stretched along the sun's line: long at dawn and dusk, short at noon
    c.rotate(Math.atan2(SUN.dy, SUN.dx));
    c.globalAlpha = Math.min(1, 0.95 * sk);
    const len = (d.troop ? 2 : r * 0.6) * SUN.len;
    c.drawImage(softShadow(), -r * 1.45, -r * 1.05, r * 2.9 + len, r * 2.1);
  }
  c.restore();
  // a vehicle driving off the road kicks up dust behind it
  if (GFX.high && !alt && !d.troop && u.team >= 0 && u.order.kind === 'move' && !u.onRoad) {
    const bx = -Math.cos(u.angle),
      by = -Math.sin(u.angle);
    c.save();
    for (let i = 0; i < 4; i++) {
      const ph = (now / 650 + i / 4 + u.id * 0.13) % 1,
        dd = r + 2 + ph * 16;
      c.globalAlpha = (1 - ph) * 0.32;
      c.fillStyle = i % 2 ? '#8b7b5c' : '#9c8c6a';
      c.beginPath();
      c.arc(
        u.x + bx * dd + Math.sin(ph * 6 + i) * 2,
        u.y + by * dd + Math.cos(ph * 5 + i) * 2,
        2 + ph * 5,
        0,
        Math.PI * 2
      );
      c.fill();
    }
    c.restore();
  }
  const p = v ? parallaxOf(u, v) : { x: u.x, y: u.y };
  const bob = alt === 1 ? Math.sin(now / 420 + u.id) * 1.2 : alt === 2 ? Math.sin(now / 900 + u.id) * 2 : 0;
  // hit: a jolt and a pale flash for a moment after it loses health (spotted by the drawing, not the game)
  const hitK = hitOf(u, now);
  c.save();
  c.translate(p.x + (hitK ? Math.sin(now / 18 + u.id) * hitK * 1.6 : 0), p.y + bob);
  if (u.landed || u.ambushed) {
    c.scale(0.7, 0.7);
    c.globalAlpha = 0.6;
  }
  if (u.grounded) {
    c.scale(0.7, 0.7);
    c.globalAlpha = 0.5;
  }
  if (hasArt(u.type)) {
    // a real vehicle or aircraft: it turns its own hull and turret
    // painted for the pixels the battlefield is drawn at, not the screen's own (GZ-64)
    drawVehicle(c, u, r, now, v ? v.cam.z : 1, !!d.air, v ? PAINT.ratio : 1);
  } else if (d.troop && drawSquad(c, u, r, now, v ? v.cam.z : 1, v ? PAINT.ratio : 1)) {
    // a squad drawn as its soldiers
  } else {
    c.rotate(u.angle);
    const body =
      u.jamT > 0 && Math.floor(u.jamT * 40) % 2 === 0 ? '#ffffff' : d.hollow ? 'rgba(90,20,24,0.5)' : team.color;
    if (!alt) {
      // extruded side: the same shape a little lower in a darker tone
      c.save();
      c.rotate(-u.angle);
      c.translate(0, 2.5);
      c.rotate(u.angle);
      shapePath(c, d.shape, r);
      c.fillStyle = 'rgba(0,0,0,0.45)';
      c.fill();
      c.restore();
    }
    shapePath(c, d.shape, r);
    c.fillStyle = body;
    c.fill();
    // light from the north-west whichever way the unit faces: lit on that side, shaded on the other
    c.save();
    c.clip();
    const ca = Math.cos(-u.angle),
      sa = Math.sin(-u.angle),
      lx = (ca * -1 - sa * -1) * 0.7071,
      ly = (sa * -1 + ca * -1) * 0.7071;
    const lit = c.createLinearGradient(lx * r, ly * r, -lx * r, -ly * r);
    lit.addColorStop(0, 'rgba(255,255,255,0.3)');
    lit.addColorStop(0.5, 'rgba(255,255,255,0)');
    lit.addColorStop(1, 'rgba(0,0,0,0.3)');
    c.fillStyle = lit;
    c.fillRect(-r * 1.7, -r * 1.7, r * 3.4, r * 3.4);
    c.restore();
    // a dark rim under the team's edge, so a unit reads on any ground
    shapePath(c, d.shape, r);
    c.lineWidth = 3.4;
    c.strokeStyle = 'rgba(8,10,6,0.7)';
    c.stroke();
    c.lineWidth = 1.5;
    c.strokeStyle = team.stroke;
    c.stroke();
    shapeDetail(c, d.shape, r, team.stroke, u.cargo);
    if (d.shape === 'band') {
      c.strokeStyle = '#ffffff';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      c.stroke();
    }
    if (d.kamikaze && d.dmg > 0) {
      c.fillStyle = '#ff5a5a';
      c.beginPath();
      c.arc(r * 0.45, 0, Math.max(1.6, r * 0.22), 0, Math.PI * 2);
      c.fill();
    }
  }
  if (hitK > 0) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = hitK * 0.35;
    c.fillStyle = '#ffe0b0';
    c.beginPath();
    c.arc(0, 0, r * 0.95, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  if (u.grounded) {
    c.globalAlpha = 1;
    c.strokeStyle = '#ff6b6b';
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(0, 0, r + 4, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(-r - 3, r + 3);
    c.lineTo(r + 3, -r - 3);
    c.stroke();
  }
  c.restore();
  // extra drone operators in a squad
  if (u.def.operator && (u.ops || 1) > 1) {
    c.save();
    c.font = '600 9px "Barlow Condensed", sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.lineWidth = 2;
    c.strokeStyle = 'rgba(12,14,10,0.9)';
    c.strokeText('x' + u.ops, u.x + r + 2, u.y - r);
    c.fillStyle = '#9fd6e8';
    c.fillText('x' + u.ops, u.x + r + 2, u.y - r);
    c.restore();
  }
  // drones riding on a squad: a small count at its shoulder
  if (u.def.troop) {
    const carried = u.carrying || 0;
    if (carried) {
      c.save();
      c.font = '600 8px "Barlow Condensed", sans-serif';
      c.textAlign = 'right';
      c.textBaseline = 'bottom';
      c.lineWidth = 2.5;
      c.lineJoin = 'round';
      c.strokeStyle = 'rgba(12,14,10,0.9)';
      c.strokeText(carried + '\u25b4', u.x - r - 2, u.y - r + 2);
      c.fillStyle = '#9fd6e8';
      c.fillText(carried + '\u25b4', u.x - r - 2, u.y - r + 2);
      c.restore();
    }
  }
  // a squad's kit, when it is not rifles: AT or AA under it
  if (u.kit && u.kit !== 'rifle') {
    c.save();
    c.font = '600 8px "Barlow Condensed", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'top';
    c.lineWidth = 2.5;
    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(12,14,10,0.9)';
    const tag = u.kit === 'at' ? 'AT' : 'AA';
    c.strokeText(tag, u.x, u.y + r + 1);
    c.fillStyle = u.kit === 'at' ? '#f0a070' : '#9fd6e8';
    c.fillText(tag, u.x, u.y + r + 1);
    c.restore();
  }
  // a squad riding inside: a solid block at the other shoulder
  if (u.def.seats && u.riders) {
    c.save();
    c.font = '600 8px "Barlow Condensed", sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'bottom';
    c.lineWidth = 2.5;
    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(12,14,10,0.9)';
    c.strokeText(u.riders + '\u25a0', u.x + r + 2, u.y - r + 2);
    c.fillStyle = '#ffd60a';
    c.fillText(u.riders + '\u25a0', u.x + r + 2, u.y - r + 2);
    c.restore();
  }
  // veterancy chevrons
  const rank = rankOf(u);
  if (rank > 0) {
    c.save();
    c.translate(u.x, u.y + r + 4);
    c.strokeStyle = '#ffd60a';
    c.lineWidth = 1.5;
    c.lineCap = 'round';
    for (let i = 0; i < rank; i++) {
      c.beginPath();
      c.moveTo(-4, i * 3);
      c.lineTo(0, i * 3 + 2.5);
      c.lineTo(4, i * 3);
      c.stroke();
    }
    c.restore();
  }
  // confirmed kills, tallied beside the unit
  if (u.kills && !u.def.kamikaze) {
    c.save();
    c.font = '600 8px "Barlow Condensed", sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'bottom';
    c.lineWidth = 2.5;
    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(12,14,10,0.9)';
    c.strokeText(u.kills + '†', u.x + r + 2, u.y + r + 3);
    c.fillStyle = '#ffd60a';
    c.fillText(u.kills + '†', u.x + r + 2, u.y + r + 3);
    c.restore();
  }
  // a gun caught firing by enemy radar
  if (u.revealT && u.revealT > 0 && u.def.indirect) {
    c.save();
    c.strokeStyle = 'rgba(255,107,107,' + (0.3 + 0.5 * (u.revealT / 3)) + ')';
    c.lineWidth = 1.5;
    c.setLineDash([3, 3]);
    c.beginPath();
    c.arc(u.x, u.y, r + 9, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }
  // a vehicle hull down behind a berm
  if (u.mode === 'hullDown' && !u.def.air) {
    c.save();
    c.translate(u.x, u.y);
    c.rotate(u.angle);
    c.strokeStyle = '#6b5a3e';
    c.lineWidth = 4;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(0, 0, r + 5, -0.9, 0.9);
    c.stroke();
    c.strokeStyle = '#9a8660';
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(0, 0, r + 7, -0.8, 0.8);
    c.stroke();
    c.restore();
  }
  // a piloted drone: pulsing ring
  if (u.pilotT && u.pilotT > 0) {
    const pulse = 0.5 + 0.5 * Math.sin(now / 160);
    c.save();
    c.strokeStyle = 'rgba(255,214,10,' + (0.5 + 0.4 * pulse) + ')';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(p.x, p.y + bob, r + 7 + pulse * 3, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }
}

/** a short tag under a unit that is in a posture other than its default */
export function drawModeTag(c: CanvasRenderingContext2D, u: Unit, v: View) {
  const m = modesOf(u.type);
  if (!m || !u.mode || u.mode === m[0].key) return;
  const md = m.find(x => x.key === u.mode);
  if (!md || !md.short) return;
  const r = drawR(u.def),
    sp = parallaxOf(u, v);
  c.save();
  c.font = '600 9px "Barlow Condensed", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'top';
  c.lineWidth = 3;
  c.lineJoin = 'round';
  c.strokeStyle = 'rgba(12,14,10,0.9)';
  const y = sp.y + r + (u.def.air ? 8 : 6) + (rankOf(u) > 0 ? rankOf(u) * 3 + 4 : 0);
  c.strokeText(md.short, sp.x, y);
  c.fillStyle = md.key === 'ambush' || md.key === 'silent' || md.key === 'passive' ? '#c6e48b' : '#9fd6e8';
  c.fillText(md.short, sp.x, y);
  c.restore();
}
