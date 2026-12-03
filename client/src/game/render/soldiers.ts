// Squads drawn as the soldiers in them, from above: helmets, shoulders in camouflage, packs, rifles, and the
// launcher or missile tube a kit adds, with the side's tape on the shoulder. Fewer soldiers are left standing as the
// squad loses health. Each soldier is a small cached image; the squad's formation and step are drawn live.
import { TEAMS } from '../data';
import type { Unit } from '../types';
import { camo } from './vehicles';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** how many soldiers a full squad shows */
const MEN: Record<string, number> = { infantry: 4, merc: 4, dprk: 5, defector: 3, sniper: 1 };
/** helmet colours: mercenaries in tan, North Koreans in a darker green, everyone else olive */
const HELMET: Record<string, string> = { merc: '#9a8a62', dprk: '#3f4a30', infantry: '#56603a', defector: '#5a6040' };
/** where each soldier stands in the squad, in units of the squad's radius, facing +x: a wedge */
const SPOTS: [number, number][] = [
  [0.7, 0],
  [0.05, -0.68],
  [0.05, 0.68],
  [-0.65, -0.3],
  [-0.65, 0.38],
];

export function hasSquadArt(type: string): boolean {
  return !!MEN[type];
}

type Weapon = 'rifle' | 'at' | 'aa' | 'long';
/** one soldier, painted once per type, side, weapon and size */
const sprites = new Map<string, HTMLCanvasElement>();
function soldier(type: string, team: number, weapon: Weapon, size: number, scale: number) {
  const key = type + '|' + team + '|' + weapon + '|' + Math.round(size * 10) + '|' + scale;
  let cv = sprites.get(key);
  if (cv) return cv;
  if (sprites.size > 300) sprites.clear();
  const half = size * 2.2,
    px = Math.ceil(half * 2 * scale) + 2;
  cv = document.createElement('canvas');
  cv.width = cv.height = px;
  const c = cv.getContext('2d')!;
  c.translate(px / 2, px / 2);
  c.scale(scale, scale);
  const s = size;
  // the weapon, under the arms
  c.lineCap = 'round';
  if (weapon === 'at') {
    c.strokeStyle = '#4a5530';
    c.lineWidth = s * 0.55;
    c.beginPath();
    c.moveTo(-s * 1.4, s * 0.35);
    c.lineTo(s * 1.9, s * 0.35);
    c.stroke();
    c.fillStyle = '#2c3320';
    c.beginPath();
    c.arc(s * 1.9, s * 0.35, s * 0.36, 0, TAU);
    c.fill();
  } else if (weapon === 'aa') {
    c.strokeStyle = '#3e4a2c';
    c.lineWidth = s * 0.5;
    c.beginPath();
    c.moveTo(-s * 1.3, -s * 0.4);
    c.lineTo(s * 1.7, -s * 0.4);
    c.stroke();
    c.fillStyle = '#1e2216';
    c.fillRect(s * 0.1, -s * 0.85, s * 0.45, s * 0.4);
  } else if (weapon === 'long') {
    // a long rifle with a scope, its barrel reaching well past the head
    c.strokeStyle = '#2a2a22';
    c.lineWidth = s * 0.3;
    c.beginPath();
    c.moveTo(-s * 0.2, s * 0.35);
    c.lineTo(s * 2.9, s * 0.2);
    c.stroke();
    c.fillStyle = '#111210';
    c.fillRect(s * 0.6, s * 0.02, s * 0.9, s * 0.3);
  } else {
    c.strokeStyle = '#1c1d18';
    c.lineWidth = s * 0.28;
    c.beginPath();
    c.moveTo(s * 0.2, s * 0.45);
    c.lineTo(s * 1.75, s * 0.25);
    c.stroke();
  }
  // the pack, then the shoulders in camouflage
  c.fillStyle = '#3a3a2c';
  c.fillRect(-s * 1.05, -s * 0.6, s * 0.65, s * 1.2);
  c.beginPath();
  c.ellipse(0, 0, s * 0.75, s * 1.1, 0, 0, TAU);
  c.fillStyle = type === 'merc' ? '#8a7d58' : camo(c, team === 1 && type !== 'defector' ? 1 : 0);
  c.fill();
  c.lineWidth = 0.6;
  c.strokeStyle = 'rgba(12,14,8,0.85)';
  c.stroke();
  // a sniper's ghillie suit: ragged tufts of grass round the body
  if (type === 'sniper') {
    c.strokeStyle = 'rgba(92,98,58,0.95)';
    c.lineWidth = s * 0.18;
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * TAU,
        r0 = s * 0.7,
        r1 = s * (1.15 + 0.25 * ((k * 7) % 3));
      c.beginPath();
      c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * 1.3);
      c.lineTo(Math.cos(a + 0.2) * r1, Math.sin(a + 0.2) * r1 * 1.3);
      c.stroke();
    }
  }
  // the side's tape on the shoulder: yellow for Ukraine, red for Russia
  c.fillStyle = team === 0 ? '#ffd60a' : team === 1 ? '#d0202c' : '#ddd';
  c.fillRect(-s * 0.3, -s * 1.08, s * 0.6, s * 0.34);
  // the helmet, lit from the north-west
  c.fillStyle = HELMET[type] || HELMET.infantry;
  c.beginPath();
  c.arc(s * 0.1, 0, s * 0.62, 0, TAU);
  c.fill();
  c.strokeStyle = 'rgba(10,12,8,0.9)';
  c.stroke();
  c.fillStyle = 'rgba(255,250,220,0.3)';
  c.beginPath();
  c.arc(-s * 0.05, -s * 0.18, s * 0.26, 0, TAU);
  c.fill();
  sprites.set(key, cv);
  return cv;
}

/**
 * draw a squad as its soldiers at the current origin (the caller has translated to the squad), facing the squad's
 * angle, stepping while it moves; returns false when zoomed too far out for figures to read
 */
export function drawSquad(c: Ctx, u: Unit, r: number, now: number, zoom: number, dpr = 1): boolean {
  if (zoom < 0.6) return false;
  const full = MEN[u.type];
  if (!full) return false;
  const team = u.team,
    alive = Math.max(1, Math.ceil(full * Math.min(1, u.hp / u.def.hp))),
    weapon: Weapon = u.type === 'sniper' ? 'long' : u.kit === 'at' ? 'at' : u.kit === 'aa' ? 'aa' : 'rifle',
    crouch = u.cover === 'trench' ? 0.8 : u.cover === 'forest' ? 0.9 : 1,
    size = r * 0.3 * crouch,
    scale = Math.min(4, Math.max(0.5, Math.round(zoom * dpr * 2) / 2)),
    moving = u.order.kind === 'move';
  // the side's ring under the squad
  if (team >= 0) {
    c.save();
    c.globalAlpha = 0.5;
    c.strokeStyle = TEAMS[team].color;
    c.lineWidth = 1.6;
    c.beginPath();
    c.arc(0, 0, r * 1.05, 0, TAU);
    c.stroke();
    c.restore();
  }
  c.save();
  c.rotate(u.angle);
  const half = size * 2.2;
  // firing: the squad's rifles kick back for a moment after each shot
  const since = (u.def.rof || 1) - (u.cool || 0),
    kick = u.target && since >= 0 && since < 0.14 ? (1 - since / 0.14) * size * 0.3 : 0,
    // a grenade just thrown: the thrower's arm comes over
    throwK = u.grenadeCool && u.grenadeCool > 3.6 ? (u.grenadeCool - 3.6) / 0.4 : 0;
  for (let i = 0; i < alive; i++) {
    const [sx, sy] = SPOTS[i],
      step = moving ? Math.sin(now / 110 + i * 1.7) * size * 0.35 : 0,
      x = sx * r + step - (i % 2 ? kick : kick * 0.6),
      y = sy * r;
    // at rest, each soldier now and then turns to look about: a slow wave, cubed so most of the time he faces front
    const wave = Math.sin(now / 1900 + i * 2.3 + u.id * 0.7),
      look = moving || u.target ? 0 : wave * wave * wave * 0.7 + (i === 0 ? throwK * 0.9 : 0),
      sway = !moving && !u.target ? Math.sin(now / 700 + i * 1.3 + u.id) * size * 0.06 : 0;
    // the soldier's own shadow
    c.fillStyle = 'rgba(0,0,0,0.3)';
    c.beginPath();
    c.ellipse(x + size * 0.4, y + size * 0.5, size * 0.9, size * 1.1, 0, 0, TAU);
    c.fill();
    // two soldiers in a kit squad carry the kit's weapon; the rest carry rifles
    const w = i < 2 || weapon === 'long' ? weapon : 'rifle';
    const img = soldier(u.type, team, w, size, scale);
    if (look) {
      c.save();
      c.translate(x, y + sway);
      c.rotate(look);
      c.drawImage(img, -half - 1 / scale, -half - 1 / scale, half * 2 + 2 / scale, half * 2 + 2 / scale);
      c.restore();
    } else
      c.drawImage(img, x - half - 1 / scale, y + sway - half - 1 / scale, half * 2 + 2 / scale, half * 2 + 2 / scale);
    // the spent case flicked out to the right of a rifle that just fired
    if (kick && i % 2 === 0) {
      c.fillStyle = 'rgba(214,180,90,0.9)';
      c.fillRect(x - size * 0.2, y + size * (0.6 + (1 - kick / (size * 0.3)) * 1.2), size * 0.18, size * 0.1);
    }
  }
  c.restore();
  return true;
}
