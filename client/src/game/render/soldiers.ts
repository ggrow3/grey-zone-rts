// Squads drawn as the soldiers in them, from above: helmets with covers and night-vision mounts, arms reaching to
// the weapon, plate carriers with pouches, packs with a rolled mat (and the leader's radio and whip antenna), the
// launcher or missile tube a kit adds, and the side's tape on the shoulder, all with a dark edge so a figure reads
// against any ground. Fewer soldiers are left standing as the squad loses health, and the one who falls lies where
// he stood for a few seconds. Each soldier's body is a small cached image painted finer than it is shown; his legs,
// his walk (stride, sway and bob), crawling when the squad creeps, the muzzle flash and back-blast, and the look
// about at rest are drawn live. Drawing only: nothing here touches the game.
import { Pictures } from './pictures';
import { TEAMS, TROOP_LOOK, vivid } from '../data';
import type { Unit } from '../types';
import { camo } from './vehicles';
import { GFX } from './quality';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** how many soldiers a full squad shows */
const MEN: Record<string, number> = { infantry: 4, merc: 4, dprk: 5, defector: 3, sniper: 1 };
/** each of a record's colours made richer by TROOP_LOOK (GZ-68) */
const rich = <T extends Record<string, string>>(o: T): T =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, vivid(v)])) as T;
/** helmet colours: mercenaries in tan, North Koreans in a darker green, everyone else olive */
const HELMET: Record<string, string> = rich({ merc: '#9a8a62', dprk: '#3f4a30', infantry: '#56603a', defector: '#5a6040' });
/** plate carriers and webbing */
const CARRIER: Record<string, string> = rich({ merc: '#6c6246', dprk: '#384030', infantry: '#474d34', defector: '#4b5036' });
/** trousers, by side: Ukraine's greener, Russia's greyer; mercenaries in tan */
const LEGS = ['#545c3c', '#4d5340', '#5a5a4a'].map(x => vivid(x));
/** the pack, the rolled mat and the hands (gloves), by kind */
const KIT = rich({ pack: '#3b3d2c', packMerc: '#5e5640', mat: '#56523e', matDprk: '#4a4c3a', hands: '#3c3a2c', handsMerc: '#6a5a40', mercCloth: '#8a7d58', sniperHelmet: '#5d6240' });
/** where each soldier stands in the squad, in units of the squad's radius, facing +x: a wedge */
const SPOTS: [number, number][] = [
  [0.7, 0],
  [0.05, -0.68],
  [0.05, 0.68],
  [-0.65, -0.3],
  [-0.65, 0.38],
];
/** how long a fallen soldier lies where he fell, and the last part of it in which he fades, in ms */
const FALLEN_MS = 9000,
  FADE_MS = 2500;

export function hasSquadArt(type: string): boolean {
  return !!MEN[type];
}

/** how many of a squad's soldiers are standing, how big each is drawn, and where they stand (squad frame, facing +x) */
export function squadLayout(u: Unit, r: number): { n: number; size: number; spots: [number, number][] } {
  const full = MEN[u.type] || 0,
    n = full ? Math.max(1, Math.ceil(full * Math.min(1, u.hp / u.def.hp))) : 0,
    crouch = u.cover === 'trench' ? 0.8 : u.cover === 'forest' ? 0.9 : 1;
  return { n, size: r * 0.3 * crouch, spots: SPOTS.slice(0, n).map(([x, y]) => [x * r, y * r] as [number, number]) };
}

type Weapon = 'rifle' | 'at' | 'aa' | 'long';
/** where a weapon's muzzle is, and where the two hands hold it, in units of the soldier's size */
const HOLD: Record<Weapon, { muzzle: [number, number]; grip: [number, number]; fore: [number, number] }> = {
  rifle: { muzzle: [2.05, 0.24], grip: [0.55, 0.46], fore: [1.25, 0.32] },
  at: { muzzle: [2.15, 0.35], grip: [0.6, 0.38], fore: [1.15, 0.34] },
  aa: { muzzle: [1.95, -0.4], grip: [0.5, -0.32], fore: [1.05, -0.38] },
  long: { muzzle: [3.0, 0.2], grip: [0.5, 0.34], fore: [1.45, 0.26] },
};

/** a rounded rectangle path */
function rrect(c: Ctx, x: number, y: number, w: number, h: number, rad: number) {
  const k = Math.min(rad, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k);
  c.arcTo(x + w, y + h, x, y + h, k);
  c.arcTo(x, y + h, x, y, k);
  c.arcTo(x, y, x + w, y, k);
  c.closePath();
}

/** a line drawn twice: a dark edge, then the colour inside it */
function limb(c: Ctx, x0: number, y0: number, x1: number, y1: number, w: number, colour: string | CanvasPattern) {
  c.strokeStyle = 'rgba(12,14,8,0.92)';
  c.lineWidth = w * 1.35;
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.stroke();
  c.strokeStyle = colour;
  c.lineWidth = w;
  c.stroke();
}

function paintWeapon(c: Ctx, weapon: Weapon, s: number) {
  c.lineCap = 'round';
  if (weapon === 'at') {
    // a launcher tube on the right shoulder: end caps, the grip and the sight box
    limb(c, -s * 1.45, s * 0.35, s * 2.0, s * 0.35, s * 0.55, '#4a5530');
    c.fillStyle = '#2c3320';
    c.beginPath();
    c.arc(s * 2.0, s * 0.35, s * 0.36, 0, TAU);
    c.fill();
    c.fillStyle = '#1e2216';
    c.fillRect(-s * 1.5, s * 0.08, s * 0.16, s * 0.54);
    c.fillRect(s * 0.75, s * 0.05, s * 0.32, s * 0.16);
  } else if (weapon === 'aa') {
    // a missile tube on the left shoulder, its gripstock and the battery unit hanging under it
    limb(c, -s * 1.35, -s * 0.4, s * 1.8, -s * 0.4, s * 0.5, '#3e4a2c');
    c.fillStyle = '#1e2216';
    c.fillRect(s * 0.1, -s * 0.88, s * 0.45, s * 0.38);
    c.fillStyle = '#2b2f22';
    c.fillRect(s * 0.25, -s * 0.2, s * 0.3, s * 0.22);
  } else if (weapon === 'long') {
    // a long rifle: stock, the scope on top, a folded bipod at the front
    limb(c, -s * 0.2, s * 0.35, s * 2.95, s * 0.2, s * 0.28, '#2a2a22');
    c.fillStyle = '#111210';
    rrect(c, s * 0.55, s * 0.08, s * 1.0, s * 0.26, s * 0.1);
    c.fill();
    c.strokeStyle = '#1a1a14';
    c.lineWidth = s * 0.08;
    c.beginPath();
    c.moveTo(s * 2.2, s * 0.24);
    c.lineTo(s * 1.7, s * 0.44);
    c.moveTo(s * 2.2, s * 0.18);
    c.lineTo(s * 1.7, s * 0.02);
    c.stroke();
  } else {
    // an assault rifle: stock, receiver, the curved magazine, an optic, the barrel
    limb(c, s * 0.15, s * 0.5, s * 1.2, s * 0.33, s * 0.26, '#3a3b31');
    c.strokeStyle = '#2c2d25';
    c.lineWidth = s * 0.12;
    c.beginPath();
    c.moveTo(s * 1.2, s * 0.33);
    c.lineTo(s * 2.05, s * 0.24);
    c.stroke();
    c.strokeStyle = '#2b2a20';
    c.lineWidth = s * 0.17;
    c.beginPath();
    c.moveTo(s * 0.85, s * 0.42);
    c.quadraticCurveTo(s * 0.95, s * 0.66, s * 1.1, s * 0.76);
    c.stroke();
    c.fillStyle = '#0c0d0a';
    rrect(c, s * 0.62, s * 0.24, s * 0.34, s * 0.16, s * 0.05);
    c.fill();
  }
}

/** one soldier's body, painted once per type, side, weapon, look and size */
function paintSoldier(c: Ctx, type: string, team: number, weapon: Weapon, s: number, variant: number) {
  const edge = 'rgba(12,14,8,0.9)',
    cloth = type === 'merc' ? KIT.mercCloth : camo(c, team === 1 && type !== 'defector' ? 1 : 0);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  paintWeapon(c, weapon, s);
  // the pack and the mat rolled across its top; the leader carries the radio, its whip antenna leaning back
  c.lineWidth = s * 0.08;
  c.strokeStyle = edge;
  c.fillStyle = type === 'merc' ? KIT.packMerc : KIT.pack;
  rrect(c, -s * 1.12, -s * 0.62, s * 0.72, s * 1.24, s * 0.22);
  c.fill();
  c.stroke();
  c.fillStyle = type === 'dprk' ? KIT.matDprk : KIT.mat;
  rrect(c, -s * 1.36, -s * 0.72, s * 0.3, s * 1.44, s * 0.14);
  c.fill();
  c.stroke();
  if (variant === 0 && type !== 'sniper') {
    c.fillStyle = '#23261c';
    rrect(c, -s * 1.02, -s * 0.4, s * 0.46, s * 0.5, s * 0.06);
    c.fill();
    c.strokeStyle = '#121310';
    c.lineWidth = s * 0.06;
    c.beginPath();
    c.moveTo(-s * 0.92, -s * 0.34);
    c.lineTo(-s * 2.2, -s * 0.95);
    c.stroke();
  }
  // the arms, from each shoulder to the hands on the weapon, under the shoulders
  const h = HOLD[weapon];
  limb(c, s * 0.05, s * 0.78, h.grip[0] * s, h.grip[1] * s, s * 0.36, cloth);
  limb(c, s * 0.05, -s * 0.78, h.fore[0] * s, h.fore[1] * s, s * 0.36, cloth);
  c.fillStyle = type === 'merc' ? KIT.handsMerc : KIT.hands;
  for (const p of [h.grip, h.fore]) {
    c.beginPath();
    c.arc(p[0] * s, p[1] * s, s * 0.17, 0, TAU);
    c.fill();
  }
  // the shoulders in camouflage, the plate carrier over them with its front pouches and shoulder straps
  c.beginPath();
  c.ellipse(0, 0, s * 0.75, s * 1.1, 0, 0, TAU);
  c.fillStyle = cloth;
  c.fill();
  c.lineWidth = s * 0.1;
  c.strokeStyle = edge;
  c.stroke();
  if (type !== 'sniper') {
    c.fillStyle = CARRIER[type] || CARRIER.infantry;
    rrect(c, -s * 0.5, -s * 0.66, s * 1.05, s * 1.32, s * 0.26);
    c.fill();
    c.lineWidth = s * 0.06;
    c.stroke();
    c.fillStyle = 'rgba(20,22,14,0.55)';
    for (let k = -1; k <= 1; k++) {
      rrect(c, s * 0.34, s * (k * 0.4 - 0.15), s * 0.24, s * 0.3, s * 0.05);
      c.fill();
    }
    c.strokeStyle = 'rgba(20,22,14,0.6)';
    c.lineWidth = s * 0.1;
    c.beginPath();
    c.moveTo(-s * 0.45, -s * 0.42);
    c.lineTo(s * 0.4, -s * 0.42);
    c.moveTo(-s * 0.45, s * 0.42);
    c.lineTo(s * 0.4, s * 0.42);
    c.stroke();
  }
  // a sniper's ghillie suit: ragged tufts of grass round the body
  if (type === 'sniper') {
    c.lineWidth = s * 0.16;
    for (let k = 0; k < 22; k++) {
      const a = (k / 22) * TAU,
        r0 = s * 0.65,
        r1 = s * (1.1 + 0.28 * ((k * 7) % 3));
      c.strokeStyle = k % 3 ? 'rgba(92,98,58,0.95)' : 'rgba(120,112,70,0.95)';
      c.beginPath();
      c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * 1.3);
      c.lineTo(Math.cos(a + 0.25) * r1, Math.sin(a + 0.25) * r1 * 1.3);
      c.stroke();
    }
  }
  // the side's tape round the upper arm: yellow for Ukraine, red for Russia
  c.fillStyle = team === 0 || team === 1 ? TROOP_LOOK.tape[team] : '#ddd';
  c.save();
  c.translate(s * 0.15, -s * 0.92);
  c.rotate(-0.35);
  c.fillRect(-s * 0.3, -s * 0.16, s * 0.6, s * 0.32);
  c.restore();
  // the helmet, lit from the north-west: ear protection either side, the cover's blotches, a band, the NVG mount
  const hc = type === 'sniper' ? KIT.sniperHelmet : HELMET[type] || HELMET.infantry,
    hr = s * 0.64;
  c.fillStyle = '#1c1d16';
  for (const side of [-1, 1]) {
    c.beginPath();
    c.ellipse(s * 0.12, side * s * 0.56, s * 0.2, s * 0.14, 0, 0, TAU);
    c.fill();
  }
  const g = c.createRadialGradient(-s * 0.12, -s * 0.22, s * 0.05, s * 0.1, 0, hr);
  g.addColorStop(0, 'rgba(255,250,225,0.55)');
  g.addColorStop(0.25, hc);
  g.addColorStop(1, 'rgba(20,22,14,1)');
  c.fillStyle = hc;
  c.beginPath();
  c.arc(s * 0.1, 0, hr, 0, TAU);
  c.fill();
  c.fillStyle = 'rgba(20,24,12,0.35)';
  for (let k = 0; k < 5; k++) {
    const a = k * 2.4 + variant,
      d = hr * (0.35 + 0.12 * (k % 3));
    c.beginPath();
    c.ellipse(s * 0.1 + Math.cos(a) * d, Math.sin(a) * d, hr * 0.2, hr * 0.13, a, 0, TAU);
    c.fill();
  }
  c.globalAlpha = 0.75;
  c.fillStyle = g;
  c.beginPath();
  c.arc(s * 0.1, 0, hr, 0, TAU);
  c.fill();
  c.globalAlpha = 1;
  c.lineWidth = s * 0.1;
  c.strokeStyle = edge;
  c.stroke();
  if (type === 'sniper') {
    // a boonie hat's brim instead of a helmet
    c.strokeStyle = 'rgba(70,74,46,0.95)';
    c.lineWidth = s * 0.16;
    c.beginPath();
    c.arc(s * 0.1, 0, hr * 1.28, 0, TAU);
    c.stroke();
  } else {
    c.strokeStyle = 'rgba(22,24,16,0.7)';
    c.lineWidth = s * 0.07;
    c.beginPath();
    c.arc(s * 0.1, 0, hr * 0.72, 0, TAU);
    c.stroke();
    c.fillStyle = '#151610';
    rrect(c, s * 0.56, -s * 0.13, s * 0.2, s * 0.26, s * 0.05);
    c.fill();
  }
}

/** one soldier, painted once per type, side, weapon, look and size, with a dark edge all round */
const sprites = new Pictures(16e6);
/**
 * the soldier's picture at `scale`, and the step it has: while it waits its turn within the frame's painting budget,
 * the nearest step painted stands in (GZ-64)
 */
function soldier(type: string, team: number, weapon: Weapon, size: number, scale: number, variant: number) {
  const key = type + '|' + team + '|' + weapon + '|' + variant + '|' + Math.round(size * 10);
  const got = sprites.get(key, scale, () => paintFigure(type, team, weapon, size, scale, variant))!;
  return { cv: got.cv!, scale: got.step };
}
function paintFigure(type: string, team: number, weapon: Weapon, size: number, scale: number, variant: number) {
  const half = size * 2.2,
    px = Math.ceil(half * 2 * scale) + 2,
    body = document.createElement('canvas');
  body.width = body.height = px;
  const b = body.getContext('2d')!;
  b.translate(px / 2, px / 2);
  b.scale(scale, scale);
  paintSoldier(b, type, team, weapon, size, variant);
  // the edge: the figure's outline grown by a pixel or so in a dark tone, the figure on top
  const cv = document.createElement('canvas');
  cv.width = cv.height = px;
  const c = cv.getContext('2d')!,
    o = Math.max(1, scale * 0.45);
  for (let k = 0; k < 8; k++) c.drawImage(body, Math.cos((k / 8) * TAU) * o, Math.sin((k / 8) * TAU) * o);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = 'rgba(10,12,6,0.85)';
  c.fillRect(0, 0, px, px);
  c.globalCompositeOperation = 'source-over';
  c.drawImage(body, 0, 0);
  return cv;
}

/** legs and boots, drawn live: a stride while walking, stretched out behind and working while crawling */
function legs(c: Ctx, s: number, colour: string, phase: number, walking: boolean, prone: boolean) {
  c.lineCap = 'round';
  for (const side of [-1, 1]) {
    let hx: number, fx: number, fy: number;
    if (prone) {
      // flat on the ground, legs behind; one knee draws up as the other pushes
      const k = walking ? Math.sin(phase + (side > 0 ? Math.PI : 0)) : 0;
      hx = -s * 0.55;
      fx = -s * (2.15 - 0.45 * Math.max(0, k));
      fy = side * s * (0.45 + 0.25 * Math.max(0, k));
    } else {
      const k = walking ? Math.sin(phase) * side : 0;
      hx = -s * 0.15;
      fx = -s * 0.15 + k * s * 0.85;
      fy = side * s * 0.34;
    }
    limb(c, hx, side * s * 0.28, fx, fy, s * 0.34, colour);
    c.fillStyle = '#17170f';
    c.beginPath();
    c.ellipse(fx + (prone ? -s * 0.1 : s * 0.12), fy, s * 0.26, s * 0.17, 0, 0, TAU);
    c.fill();
  }
}

/** a flash at the muzzle, and for a launcher the back-blast behind it; k runs 1 at the shot to 0 */
function flash(c: Ctx, weapon: Weapon, s: number, k: number, now: number) {
  const m = HOLD[weapon].muzzle,
    big = weapon === 'at' || weapon === 'aa' ? 1.8 : weapon === 'long' ? 1.3 : 1;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.translate(m[0] * s, m[1] * s);
  const L = s * (0.9 + 0.5 * Math.sin(now / 7)) * big * k;
  c.fillStyle = 'rgba(255,214,120,' + (0.9 * k).toFixed(3) + ')';
  c.beginPath();
  c.moveTo(0, -L * 0.22);
  c.lineTo(L * 1.3, 0);
  c.lineTo(0, L * 0.22);
  c.lineTo(L * 0.35, L * 0.7);
  c.lineTo(-L * 0.1, 0);
  c.lineTo(L * 0.35, -L * 0.7);
  c.closePath();
  c.fill();
  c.fillStyle = 'rgba(255,250,220,' + k.toFixed(3) + ')';
  c.beginPath();
  c.arc(0, 0, L * 0.28, 0, TAU);
  c.fill();
  c.restore();
  if (weapon === 'at' || weapon === 'aa') {
    // the back-blast: a grey plume out of the tube's rear end
    c.save();
    c.fillStyle = 'rgba(170,164,150,' + (0.55 * k).toFixed(3) + ')';
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.arc(-s * (1.8 + i * 0.8 * (1.4 - k)), m[1] * s + (i - 1) * s * 0.4 * (1.4 - k), s * (0.5 + i * 0.25), 0, TAU);
      c.fill();
    }
    c.restore();
  }
}

/** a soldier who has fallen: where, which way, when, and what he looked like */
interface Fallen {
  x: number;
  y: number;
  a: number;
  at: number;
  weapon: Weapon;
  variant: number;
}
/** each squad's standing count when last drawn, and its fallen; drawing only */
const squads = new Map<number, { n: number; seen: number; fallen: Fallen[] }>();
/** the time of the frame being drawn and of the one before it: a squad not drawn in the frame before (off screen,
 * zoomed out) starts again from what it shows now, so nobody falls for losses that happened out of sight */
let frameAt = 0,
  prevFrameAt = 0;

/** the weapon soldier i of a squad carries: two in a kit squad carry the kit's weapon, the rest rifles */
function weaponOf(u: Unit, i: number): Weapon {
  const kit: Weapon = u.type === 'sniper' ? 'long' : u.kit === 'at' ? 'at' : u.kit === 'aa' ? 'aa' : 'rifle';
  return i < 2 || kit === 'long' ? kit : 'rifle';
}

/**
 * draw a squad as its soldiers at the current origin (the caller has translated to the squad), facing the squad's
 * angle, walking while it moves; returns false when zoomed too far out for figures to read
 */
export function drawSquad(c: Ctx, u: Unit, r: number, now: number, zoom: number, dpr = 1): boolean {
  if (zoom < 0.45) return false;
  const full = MEN[u.type];
  if (!full) return false;
  const team = u.team,
    lay = squadLayout(u, r),
    alive = lay.n,
    size = lay.size,
    scale = Math.min(8, Math.max(1, Math.ceil(zoom * dpr * (GFX.high ? 1.5 : 1) * 2) / 2)),
    moving = u.order.kind === 'move',
    prone = u.mode === 'creep',
    legColour = u.type === 'merc' ? LEGS[2] : LEGS[team === 1 && u.type !== 'defector' ? 1 : 0],
    half = size * 2.2,
    stepRate = prone ? 260 : 120;
  // the fallen: a soldier no longer standing lies where he stood for a few seconds
  if (now !== frameAt) {
    prevFrameAt = frameAt;
    frameAt = now;
  }
  let st = squads.get(u.id);
  if (!st || st.seen < prevFrameAt) {
    if (squads.size > 2000) squads.clear();
    st = { n: alive, seen: now, fallen: st ? st.fallen : [] };
    squads.set(u.id, st);
  }
  if (alive < st.n) {
    const ca = Math.cos(u.angle),
      sa = Math.sin(u.angle);
    for (let i = alive; i < st.n; i++) {
      const [sx, sy] = SPOTS[i];
      st.fallen.push({
        x: u.x + (sx * r * ca - sy * r * sa),
        y: u.y + (sx * r * sa + sy * r * ca),
        a: u.angle + 1.2 + ((u.id * 7 + i * 3) % 5) * 0.35,
        at: now,
        weapon: weaponOf(u, i),
        variant: i % 3,
      });
    }
  }
  st.n = alive;
  st.seen = now;
  st.fallen = st.fallen.filter(f => now - f.at < FALLEN_MS);
  for (const f of st.fallen) {
    const age = now - f.at;
    c.save();
    c.globalAlpha = Math.min(1, (FALLEN_MS - age) / FADE_MS) * 0.92;
    c.translate(f.x - u.x, f.y - u.y);
    c.rotate(f.a);
    // he goes down over the first third of a second
    const down = Math.min(1, age / 320);
    c.scale(1, 0.75 + 0.25 * down);
    legs(c, size, legColour, 0, false, true);
    const fig = soldier(u.type, team, f.weapon, size, scale, f.variant);
    c.drawImage(fig.cv, -half - 1 / fig.scale, -half - 1 / fig.scale, half * 2 + 2 / fig.scale, half * 2 + 2 / fig.scale);
    c.restore();
  }
  // the side's ring under the squad: a dark edge with the side's bright colour on it and a tint of it inside, so the
  // squad reads on any ground (GZ-68)
  if (team >= 0) {
    const L = TROOP_LOOK.ring;
    c.save();
    c.beginPath();
    c.arc(0, 0, r * 1.05, 0, TAU);
    c.globalAlpha = TROOP_LOOK.tint;
    c.fillStyle = TEAMS[team].bright;
    c.fill();
    c.globalAlpha = 0.4;
    c.strokeStyle = '#000';
    c.lineWidth = L.width + 1.8;
    c.stroke();
    c.globalAlpha = L.alpha;
    c.strokeStyle = TEAMS[team].bright;
    c.lineWidth = L.width;
    c.stroke();
    c.restore();
  }
  c.save();
  c.rotate(u.angle);
  // firing: the squad's rifles kick back for a moment after each shot, with a flash at the muzzle
  const since = (u.def.rof || 1) - (u.cool || 0),
    fireK = u.target && since >= 0 && since < 0.14 ? 1 - since / 0.14 : 0,
    kick = fireK * size * 0.3,
    // a grenade just thrown: the thrower's arm comes over
    throwK = u.grenadeCool && u.grenadeCool > 3.6 ? (u.grenadeCool - 3.6) / 0.4 : 0;
  for (let i = 0; i < alive; i++) {
    const [x0, y] = lay.spots[i],
      phase = now / stepRate + i * 1.7 + u.id,
      step = moving && !prone ? Math.sin(phase) * size * 0.25 : 0,
      x = x0 + step - (i % 2 ? kick : kick * 0.6) + (prone ? size * 0.3 : 0);
    // at rest, each soldier now and then turns to look about: a slow wave, cubed so most of the time he faces front
    const wave = Math.sin(now / 1900 + i * 2.3 + u.id * 0.7),
      look = moving || u.target ? 0 : wave * wave * wave * 0.7 + (i === 0 ? throwK * 0.9 : 0),
      breathe = !moving && !u.target ? 1 + Math.sin(now / 900 + i * 1.3 + u.id) * 0.02 : 1,
      // walking: the shoulders swing with each step and the body rises and falls
      swing = moving && !prone ? Math.sin(phase) * 0.1 : 0,
      bob = moving && !prone ? 1 + Math.abs(Math.cos(phase)) * 0.04 : 1;
    // the soldier's own shadow
    c.fillStyle = 'rgba(0,0,0,0.3)';
    c.beginPath();
    c.ellipse(x + size * 0.4, y + size * 0.5, size * (prone ? 1.6 : 0.95), size * 1.1, 0, 0, TAU);
    c.fill();
    const w = weaponOf(u, i);
    const img = soldier(u.type, team, w, size, scale, i % 3);
    c.save();
    c.translate(x, y);
    if (look + swing) c.rotate(look + swing);
    if (moving || prone) legs(c, size, legColour, phase, moving, prone);
    if (bob * breathe !== 1) c.scale(bob * breathe, bob * breathe);
    c.drawImage(img.cv, -half - 1 / img.scale, -half - 1 / img.scale, half * 2 + 2 / img.scale, half * 2 + 2 / img.scale);
    // shooting: every rifle flashes, the kit weapons on their own slower beat
    if (fireK > 0 && (w === 'rifle' || w === 'long' || i === 0)) flash(c, w, size, fireK, now);
    c.restore();
    // the spent case flicked out to the right of a rifle that just fired
    if (kick && i % 2 === 0 && w === 'rifle') {
      c.fillStyle = 'rgba(214,180,90,0.9)';
      c.fillRect(x - size * 0.2, y + size * (0.6 + (1 - fireK) * 1.2), size * 0.18, size * 0.1);
    }
  }
  c.restore();
  return true;
}
