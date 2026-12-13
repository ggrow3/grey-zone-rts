// Drawing buildings, civilian sites, towns, and gas and wheat sites.
import { Pictures } from './pictures';
import { UA, RU, TEAMS, STRUCTS } from '../data';
import type { Struct, Site, Effect, Wreck, Ghost, Bridge } from '../types';
import { hpBar } from './shapes';
import { softShadow } from './units';
import { drawBuildingArt, grit } from './buildings';
import { Rng } from '../rng';
import { GFX } from './quality';
import { SUN } from './sun';

/** the drawing's own random source: never the simulation's */
const drawRng = new Rng(0xd4a7);

/** the building's shadow, thrown away from the sun (render/sun.ts) and as long as the building is tall */
export function drawFootprintShadow(c: CanvasRenderingContext2D, s: Struct) {
  if (s.def.trench || s.def.netR || s.def.mine) return;
  const tall = (VOLUMES[s.type]?.k ?? 0.18) * s.r * 4,
    len = tall * SUN.len;
  c.save();
  c.translate(s.x + SUN.dx * len * 0.35, s.y + SUN.dy * len * 0.35);
  c.rotate(Math.atan2(SUN.dy, SUN.dx));
  c.globalAlpha = Math.min(1, (0.95 * SUN.alpha) / 0.58);
  c.drawImage(softShadow(), -s.r * 1.5, -s.r * 1.2, s.r * 3 + len, s.r * 2.4);
  c.restore();
}

/**
 * A little height: the camera leans a touch to the north, so a building shows a narrow south wall under its roof.
 * Each volume is a box [x, y, w, h] or a drum [x, y, radius], in units of the building's r, and how tall it stands.
 */
type Volume = [number, number, number, number] | [number, number, number];
export const VOLUMES: Record<string, { k: number; v: Volume[] }> = {
  hq: { k: 0.2, v: [[-0.7, -0.7, 1.4, 1.4]] },
  barracks: {
    k: 0.14,
    v: [
      [-0.95, -0.62, 1.9, 0.54],
      [-0.95, 0.08, 1.9, 0.54],
    ],
  },
  droneWorks: { k: 0.24, v: [[-1, -0.8, 1.1, 1.6]] },
  armorPlant: { k: 0.26, v: [[-1, -0.8, 1.4, 1.6]] },
  radar: { k: 0.12, v: [[0, 0, 0.85]] },
  powerPlant: {
    k: 0.22,
    v: [
      [-1, -0.7, 1.1, 1.4],
      [0.55, -0.38, 0.34],
      [0.55, 0.38, 0.34],
    ],
  },
  generator: { k: 0.14, v: [[-0.9, -0.45, 1.3, 0.9]] },
  aidPost: { k: 0.12, v: [[-1, -0.7, 2, 1.4]] },
  pump: { k: 0.16, v: [[-0.35, -0.85, 0.7, 0.55]] },
  derrick: {
    k: 0.2,
    v: [
      [0.75, -0.7, 0.28],
      [0.75, 0.7, 0.28],
    ],
  },
  silo: {
    k: 0.32,
    v: [
      [-0.45, -0.35, 0.42],
      [0.45, -0.35, 0.42],
      [0, 0.45, 0.42],
    ],
  },
  apartments: { k: 0.32, v: [[-1, -0.7, 2, 1.4]] },
  hospital: { k: 0.24, v: [[-1, -0.8, 2, 1.6]] },
  school: { k: 0.2, v: [[-1, -0.6, 2, 1.2]] },
  power: { k: 0.18, v: [[0, 0, 1]] },
  market: { k: 0.12, v: [[-1, -0.7, 2, 1.4]] },
};
const WALL = '#3b3a33';
/** buildings whose south walls show windows */
const WINDOWED = new Set(['apartments', 'hospital', 'school', 'market', 'barracks', 'powerPlant']);
/** the south walls of a building's volumes, drawn before its roof so the roof covers their tops */
function walls(c: CanvasRenderingContext2D, type: string, r: number, high: boolean) {
  const vol = VOLUMES[type];
  if (!vol) return;
  const h = Math.max(2, Math.min(9, r * vol.k));
  c.save();
  c.fillStyle = WALL;
  c.strokeStyle = 'rgba(14,14,10,0.8)';
  c.lineWidth = 1;
  for (const p of vol.v) {
    c.beginPath();
    if (p.length === 4) {
      const [x, y, w, hh] = p;
      c.rect(x * r, (y + hh) * r - 1, w * r, h + 1);
    } else {
      const [x, y, rr] = p;
      // a drum: its outline dropped by h, joined to the top by its sides
      c.arc(x * r, y * r + h, rr * r, 0, Math.PI);
      c.lineTo(x * r - rr * r, y * r);
      c.arc(x * r, y * r, rr * r, Math.PI, 0, true);
      c.closePath();
    }
    c.fill();
    c.stroke();
  }
  // windows along the south walls of the town's buildings: a row of panes, a few with their curtains drawn
  if (high && WINDOWED.has(type)) {
    for (const p of vol.v) {
      if (p.length !== 4) continue;
      const [x, y, w, hh] = p,
        base = (y + hh) * r;
      for (let wx = x * r + 2; wx < (x + w) * r - 2.5; wx += 3.2) {
        c.fillStyle = (Math.floor(wx * 7.3) & 3) === 0 ? 'rgba(200,190,150,0.6)' : 'rgba(150,175,190,0.55)';
        c.fillRect(wx, base + h * 0.25, 1.6, Math.max(1, h * 0.45));
      }
    }
  }
  if (high) {
    // darker at the foot of the wall, where the ground shades it
    c.globalAlpha = 0.45;
    for (const p of vol.v) {
      const base = (p.length === 4 ? p[1] + p[3] : p[1] + p[2]) * r + h;
      const gr = c.createLinearGradient(0, base - h, 0, base);
      gr.addColorStop(0, 'rgba(0,0,0,0)');
      gr.addColorStop(1, 'rgba(0,0,0,0.9)');
      c.fillStyle = gr;
      if (p.length === 4) c.fillRect(p[0] * r, base - h, p[2] * r, h);
      else {
        c.beginPath();
        c.arc(p[0] * r, p[1] * r + h, p[2] * r, 0, Math.PI);
        c.lineTo(p[0] * r - p[2] * r, p[1] * r);
        c.arc(p[0] * r, p[1] * r, p[2] * r, Math.PI, 0, true);
        c.fill();
      }
    }
  }
  c.restore();
}
/** the roof edges that face the light catch it: a hairline along the north and west of each box */
function rims(c: CanvasRenderingContext2D, type: string, r: number) {
  const vol = VOLUMES[type];
  if (!vol) return;
  c.save();
  c.strokeStyle = 'rgba(255,246,220,0.35)';
  c.lineWidth = 1;
  c.beginPath();
  for (const p of vol.v)
    if (p.length === 4) {
      const [x, y, w, hh] = p;
      c.moveTo(x * r + 1, (y + hh) * r - 1);
      c.lineTo(x * r + 1, y * r + 1);
      c.lineTo((x + w) * r - 1, y * r + 1);
    } else {
      c.moveTo(p[0] * r - p[2] * r * 0.92, p[1] * r);
      c.arc(p[0] * r, p[1] * r, p[2] * r - 1, Math.PI, Math.PI * 1.5);
    }
  c.stroke();
  c.restore();
}

/** the side's flag on a pole at a building's corner, its cloth rippling in the wind */
const FLAGS: Record<number, string[]> = { 0: ['#0057b7', '#ffd700'], 1: ['#ffffff', '#0039a6', '#d52b1e'] };
function flag(c: CanvasRenderingContext2D, team: number, x: number, y: number, now: number, id: number) {
  const bands = FLAGS[team];
  if (!bands) return;
  const w = 9,
    h = 6,
    n = 6;
  c.save();
  c.translate(x, y);
  // the pole's shadow, then the pole
  c.strokeStyle = 'rgba(0,0,0,0.35)';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(4, 7);
  c.stroke();
  c.fillStyle = '#d8d4c4';
  c.beginPath();
  c.arc(0, 0, 1.3, 0, Math.PI * 2);
  c.fill();
  // the cloth, in strips that ripple out from the pole
  const bh = h / bands.length;
  for (let b = 0; b < bands.length; b++) {
    c.fillStyle = bands[b];
    c.beginPath();
    for (let i = 0; i <= n; i++) {
      const fx = (i / n) * w,
        off = Math.sin(now / 160 - i * 0.9 + id) * (i / n) * 1.6;
      if (i === 0) c.moveTo(fx, -h + b * bh + off);
      else c.lineTo(fx, -h + b * bh + off);
    }
    for (let i = n; i >= 0; i--) {
      const fx = (i / n) * w,
        off = Math.sin(now / 160 - i * 0.9 + id) * (i / n) * 1.6;
      c.lineTo(fx, -h + (b + 1) * bh + off);
    }
    c.closePath();
    c.fill();
  }
  c.restore();
}

/** a fixed fraction from a building's id: where its cracks and fires are, the same every frame */
function hash01(n: number): number {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/** roofs lit from the north-west: lighter there, darker to the south-east, cached per colour and size */
const roofCache = new Map<string, CanvasGradient>();
function roof(c: CanvasRenderingContext2D, team: number, r: number): CanvasGradient {
  const tones = TEAMS[team].roof,
    key = tones[0] + ':' + Math.round(r);
  let gr = roofCache.get(key);
  if (!gr) {
    gr = c.createLinearGradient(-r, -r, r, r);
    gr.addColorStop(0, tones[0]);
    gr.addColorStop(1, tones[1]);
    roofCache.set(key, gr);
  }
  return gr;
}

/** scaffolding over a building that is going up */
function scaffold(c: CanvasRenderingContext2D, r: number) {
  c.save();
  c.beginPath();
  c.rect(-r, -r, r * 2, r * 2);
  c.clip();
  c.strokeStyle = 'rgba(214,190,120,0.45)';
  c.lineWidth = 1;
  c.beginPath();
  for (let k = -r * 2; k < r * 2; k += 6) {
    c.moveTo(k, -r);
    c.lineTo(k + r * 2, r);
  }
  c.stroke();
  c.restore();
}

/** a damaged building: cracks and thin smoke below two-thirds, flames and thick smoke below one-third */
function damage(c: CanvasRenderingContext2D, id: number, r: number, k: number, now: number) {
  if (k >= 0.67) return;
  c.save();
  c.strokeStyle = 'rgba(12,10,8,0.8)';
  c.lineWidth = 1.2;
  const cracks = k < 0.33 ? 4 : 2;
  for (let i = 0; i < cracks; i++) {
    let x = (hash01(id * 7 + i) - 0.5) * r * 1.4,
      y = (hash01(id * 13 + i) - 0.5) * r * 1.4;
    c.beginPath();
    c.moveTo(x, y);
    for (let j = 0; j < 4; j++) {
      x += (hash01(id + i * 5 + j) - 0.5) * r * 0.5;
      y += (hash01(id * 3 + i * 7 + j) - 0.2) * r * 0.35;
      c.lineTo(x, y);
    }
    c.stroke();
  }
  const heavy = k < 0.33;
  if (heavy)
    for (let i = 0; i < 2; i++) {
      const fx = (hash01(id * 17 + i) - 0.5) * r,
        fy = (hash01(id * 19 + i) - 0.5) * r,
        fr = r * (0.2 + 0.06 * Math.sin(now / 90 + i * 2 + id));
      const fl = c.createRadialGradient(fx, fy, 0, fx, fy, fr);
      fl.addColorStop(0, 'rgba(255,240,170,0.95)');
      fl.addColorStop(0.45, 'rgba(255,140,40,0.8)');
      fl.addColorStop(1, 'rgba(200,40,10,0)');
      c.fillStyle = fl;
      c.beginPath();
      c.arc(fx, fy, fr, 0, Math.PI * 2);
      c.fill();
    }
  for (let i = 0; i < (heavy ? 5 : 3); i++) {
    const ph = (now / 2400 + i / (heavy ? 5 : 3) + hash01(id)) % 1,
      x = (hash01(id * 23 + i) - 0.5) * r * 0.8 + Math.sin(now / 700 + i) * 3 + ph * 10,
      y = -ph * r * 1.8,
      pr = r * (0.16 + ph * 0.32);
    c.globalAlpha = (1 - ph) * (heavy ? 0.55 : 0.3);
    c.fillStyle = heavy ? '#2a2724' : '#77736a';
    c.beginPath();
    c.arc(x, y, pr, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

export function drawCiv(c: CanvasRenderingContext2D, s: Struct, now = 0) {
  const r = s.r;
  drawFootprintShadow(c, s);
  c.save();
  c.translate(s.x, s.y);
  if (!cachedBody(c, s, civBody)) civBody(c, s);
  damage(c, s.id, r, s.hp / s.def.hp, now);
  c.fillStyle = 'rgba(232,228,212,0.85)';
  c.font = '10px Barlow, sans-serif';
  c.textAlign = 'center';
  c.fillText(s.def.label, 0, r + 12);
  if (s.hp < s.def.hp) hpBar(c, -r, -r - 9, r * 2, s.hp / s.def.hp);
  c.restore();
}

/** a minefield: a dotted ring in its owner's colour with a mark for each charge left */
function drawMinefield(c: CanvasRenderingContext2D, s: Struct) {
  const team = TEAMS[s.team],
    r = s.r,
    n = s.charges || 0;
  c.save();
  c.translate(s.x, s.y);
  c.strokeStyle = team.color;
  c.lineWidth = 1.5;
  c.setLineDash([3, 4]);
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.stroke();
  c.setLineDash([]);
  for (let i = 0; i < n; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4,
      x = Math.cos(a) * r * 0.5,
      y = Math.sin(a) * r * 0.5;
    c.fillStyle = '#ffaa5a';
    c.strokeStyle = '#2a2621';
    c.lineWidth = 1;
    c.beginPath();
    c.arc(x, y, 3, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  c.font = '500 9px "Barlow Condensed", sans-serif';
  c.textAlign = 'center';
  c.fillStyle = 'rgba(232,228,212,0.85)';
  c.fillText('mines', 0, r + 10);
  c.restore();
}

export function drawStruct(c: CanvasRenderingContext2D, s: Struct, now = 0) {
  if (s.civ) return drawCiv(c, s, now);
  if (s.def.mine) return drawMinefield(c, s);
  drawFootprintShadow(c, s);
  const team = TEAMS[s.team],
    r = s.r;
  c.save();
  c.translate(s.x, s.y);
  if (!cachedBody(c, s, structBody, now)) structBody(c, s, now);
  if (s.build >= 1 && (s.type === 'hq' || s.type === 'barracks')) flag(c, s.team, r * 0.78, -r * 0.82, now, s.id);
  if (s.build < 1) scaffold(c, r);
  else if (!s.def.trench && !s.def.pylon) damage(c, s.id, r, s.hp / s.def.hp, now);
  c.fillStyle = 'rgba(232,228,212,0.92)';
  c.font = '11px Barlow, sans-serif';
  c.textAlign = 'center';
  if (!s.def.trench && !s.def.pylon) c.fillText(s.def.label, 0, r + 14);
  if (s.build < 1) {
    c.fillStyle = '#000';
    c.fillRect(-r, -r - 10, r * 2, 5);
    c.fillStyle = team.stroke;
    c.fillRect(-r, -r - 10, r * 2 * s.build, 5);
  } else if (s.hp < s.def.hp) hpBar(c, -r, -r - 10, r * 2, s.hp / s.def.hp);
  c.restore();
}

export function drawDepot(c: CanvasRenderingContext2D, d: Site) {
  c.save();
  c.translate(d.x, d.y);
  // a town cut off from its headquarters (Front mode) is greyed
  c.fillStyle = d.cut
    ? 'rgba(120,120,110,0.22)'
    : d.owner === UA
      ? 'rgba(58,134,255,0.18)'
      : d.owner === RU
        ? 'rgba(193,18,31,0.18)'
        : 'rgba(200,200,180,0.12)';
  c.beginPath();
  c.arc(0, 0, d.r, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = d.cut ? '#8a8676' : d.owner === UA ? TEAMS[UA].color : d.owner === RU ? TEAMS[RU].color : '#b8b4a0';
  c.lineWidth = 2;
  c.setLineDash([8, 6]);
  c.stroke();
  c.setLineDash([]);
  c.fillStyle = '#6a6455';
  c.fillRect(-14, -9, 12, 18);
  c.fillRect(2, -9, 12, 18);
  c.strokeStyle = '#3a3730';
  c.lineWidth = 1;
  c.strokeRect(-14, -9, 12, 18);
  c.strokeRect(2, -9, 12, 18);
  if (d.cap > 0 && d.capTeam >= 0) {
    c.strokeStyle = TEAMS[d.capTeam].color;
    c.lineWidth = 4;
    c.beginPath();
    c.arc(0, 0, d.r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (d.cap / 5));
    c.stroke();
  }
  c.fillStyle = 'rgba(232,228,212,0.9)';
  c.font = '11px Barlow, sans-serif';
  c.textAlign = 'center';
  c.fillText(d.name, 0, d.r + 15);
  if (d.cut) {
    c.font = '700 11px "Barlow Condensed", sans-serif';
    c.fillStyle = '#e0a030';
    c.fillText('CUT OFF', 0, d.r + 28);
  }
  // the warehouse: what the next cash truck will carry, and what a captor loots half of
  else if (d.owner >= 0 && d.stock >= 1) {
    c.font = '600 11px "Barlow Condensed", sans-serif';
    c.fillStyle = '#ffd60a';
    c.fillText('warehouse ' + Math.floor(d.stock), 0, d.r + 28);
  }
  c.restore();
}

export function drawResource(c: CanvasRenderingContext2D, rs: Site, fx: Effect[]) {
  c.save();
  c.translate(rs.x, rs.y);
  const col = rs.owner === UA ? TEAMS[UA].color : rs.owner === RU ? TEAMS[RU].color : '#b8b4a0';
  if (rs.kind === 'wheat') {
    c.fillStyle = rs.burnT > 0 ? 'rgba(120,60,20,0.55)' : 'rgba(214,176,74,0.45)';
    c.beginPath();
    c.arc(0, 0, rs.r, 0, Math.PI * 2);
    c.fill();
    c.save();
    c.clip();
    c.strokeStyle = rs.burnT > 0 ? 'rgba(60,30,10,0.5)' : 'rgba(150,115,40,0.55)';
    c.lineWidth = 1;
    for (let k = -rs.r; k <= rs.r; k += 8) {
      c.beginPath();
      c.moveTo(-rs.r, k);
      c.lineTo(rs.r, k);
      c.stroke();
    }
    c.restore();
    if (rs.burnT > 0 && drawRng.next() < 0.3)
      fx.push({
        kind: 'caught',
        x: rs.x + (drawRng.next() * 2 - 1) * rs.r * 0.7,
        y: rs.y + (drawRng.next() * 2 - 1) * rs.r * 0.7,
        t: 0,
        dur: 0.9,
      });
  } else {
    c.fillStyle = 'rgba(90,84,70,0.5)';
    c.beginPath();
    c.arc(0, 0, rs.r, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#2a2621';
    c.fillStyle = '#6b6555';
    c.lineWidth = 2;
    if (rs.name.includes('depot')) {
      for (const dx of [-14, 14]) {
        c.beginPath();
        c.arc(dx, 0, 11, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
    } else {
      c.beginPath();
      c.moveTo(-10, 14);
      c.lineTo(-3, -14);
      c.lineTo(3, -14);
      c.lineTo(10, 14);
      c.closePath();
      c.fill();
      c.stroke();
      c.beginPath();
      c.moveTo(-14, -8);
      c.lineTo(14, -12);
      c.stroke();
    }
  }
  c.strokeStyle = col;
  c.lineWidth = 2;
  c.setLineDash([8, 6]);
  c.beginPath();
  c.arc(0, 0, rs.r, 0, Math.PI * 2);
  c.stroke();
  c.setLineDash([]);
  if (rs.cap > 0 && rs.capTeam >= 0) {
    c.strokeStyle = TEAMS[rs.capTeam].color;
    c.lineWidth = 4;
    c.beginPath();
    c.arc(0, 0, rs.r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (rs.cap / 5));
    c.stroke();
  }
  c.fillStyle = 'rgba(232,228,212,0.9)';
  c.font = '11px Barlow, sans-serif';
  c.textAlign = 'center';
  c.fillText(rs.name + (rs.burnT > 0 ? ' (burning)' : ''), 0, rs.r + 15);
  c.restore();
}

/** a wreck: a burnt cross that fades as it rusts, with what it is worth */
/**
 * a wreck's mark and salvage label, painted once per value and zoom step and drawn as one picture (GZ-68): in a
 * battle there are dozens, and outlined text is among the dearest things the 2D canvas draws
 */
const wreckMarks = new Pictures(2e6);
const WRECK_BOX = { x0: -36, x1: 36, y0: -9, y1: 23 };
function wreckMark(value: number, scale: number) {
  const B = WRECK_BOX,
    font = '600 10px "Barlow Condensed", sans-serif',
    // painted again once the game's font has loaded, so an early picture in the fallback face does not stay
    ready = typeof document === 'undefined' || !document.fonts || document.fonts.check(font);
  return wreckMarks.get('w' + value + (ready ? '' : '~'), scale, () => {
    const cv = document.createElement('canvas');
    cv.width = Math.ceil((B.x1 - B.x0) * scale);
    cv.height = Math.ceil((B.y1 - B.y0) * scale);
    const c = cv.getContext('2d')!;
    c.scale(scale, scale);
    c.translate(-B.x0, -B.y0);
    c.lineCap = 'round';
    for (const [color, width] of [
      ['#2a2621', 4],
      ['#8a7a58', 1.5],
    ] as const) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(-8, -6);
      c.lineTo(8, 6);
      c.moveTo(-8, 6);
      c.lineTo(8, -6);
      c.stroke();
    }
    c.font = font;
    c.textAlign = 'center';
    c.textBaseline = 'top';
    c.lineWidth = 3;
    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(12,14,10,0.9)';
    c.strokeText('salvage ' + value, 0, 9);
    c.fillStyle = '#e0c9a0';
    c.fillText('salvage ' + value, 0, 9);
    return cv;
  })!;
}

/** a wreck: a cross and what it is worth in salvage, fading as it ages; `scale` is the picture's pixels a unit */
export function drawWreck(c: CanvasRenderingContext2D, w: Wreck, ttl: number, scale = 2) {
  const k = Math.min(1, w.t / ttl),
    B = WRECK_BOX,
    pic = wreckMark(w.value, scale);
  if (!pic.cv) return;
  c.save();
  c.globalAlpha = 0.9 - 0.5 * k;
  c.drawImage(pic.cv, w.x + B.x0, w.y + B.y0, pic.cv.width / pic.step, pic.cv.height / pic.step);
  c.restore();
}

/** a building last seen standing and destroyed out of sight: a dashed outline and its name, until someone looks */
export function drawGhost(c: CanvasRenderingContext2D, gh: Ghost) {
  const team = TEAMS[gh.team],
    r = gh.r;
  c.save();
  c.translate(gh.x, gh.y);
  c.globalAlpha = 0.55;
  c.strokeStyle = team.color;
  c.lineWidth = 1.5;
  c.setLineDash([4, 4]);
  c.strokeRect(-r, -r, r * 2, r * 2);
  c.setLineDash([]);
  c.font = '500 10px "Barlow Condensed", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'top';
  c.fillStyle = '#d8d4c2';
  c.fillText((STRUCTS[gh.type]?.label || 'Building') + ' (last seen)', 0, r + 3);
  c.restore();
}

/** a bridge that is down: the span broken over the painted one, and the engineers' progress when they are at work */
export function drawBridgeDown(c: CanvasRenderingContext2D, b: Bridge, repairOf: number) {
  c.save();
  c.translate(b.x, b.y);
  c.fillStyle = '#3b6f8a';
  c.fillRect(-10, -6, 20, 12);
  c.strokeStyle = '#2a2621';
  c.lineWidth = 2.5;
  c.beginPath();
  c.moveTo(-10, -5);
  c.lineTo(-3, 2);
  c.moveTo(10, 5);
  c.lineTo(3, -2);
  c.stroke();
  c.strokeStyle = '#ff6b6b';
  c.lineWidth = 1.5;
  c.beginPath();
  c.arc(0, 0, 15, 0, Math.PI * 2);
  c.stroke();
  c.font = '600 10px "Barlow Condensed", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'top';
  c.lineWidth = 3;
  c.lineJoin = 'round';
  c.strokeStyle = 'rgba(12,14,10,0.9)';
  c.strokeText('bridge down', 0, 18);
  c.fillStyle = '#ffb0a8';
  c.fillText('bridge down', 0, 18);
  if (b.repairT < repairOf) {
    c.fillStyle = '#000';
    c.fillRect(-12, -22, 24, 4);
    c.fillStyle = '#8bc34a';
    c.fillRect(-12, -22, 24 * (1 - Math.max(0, b.repairT) / repairOf), 4);
  }
  c.restore();
}

/** a town building's walls, roof and rims at the origin: the same every frame, so it is painted once (GZ-62) */
function civBody(c: CanvasRenderingContext2D, s: Struct) {
  const r = s.r;
  walls(c, s.type, r, GFX.high);
  c.lineWidth = 1.5;
  c.strokeStyle = '#5d584c';
  const box = (x: number, y: number, w: number, h: number, fill: string) => {
    c.fillStyle = fill;
    c.fillRect(x, y, w, h);
    c.strokeRect(x, y, w, h);
  };
  switch (s.type) {
    case 'apartments': {
      // a block of flats: flat roof behind a parapet, three stair towers, lift rooms, vents and satellite dishes
      box(-r, -r * 0.7, r * 2, r * 1.4, '#c4bda8');
      c.strokeStyle = 'rgba(255,250,235,0.5)';
      c.lineWidth = 0.8;
      c.strokeRect(-r + 1.2, -r * 0.7 + 1.2, r * 2 - 2.4, r * 1.4 - 2.4);
      c.strokeStyle = '#5d584c';
      c.lineWidth = 1.5;
      grit(c, -r, -r * 0.7, r * 2, r * 1.4);
      for (const x of [-r * 0.62, 0, r * 0.62]) {
        box(x - r * 0.14, -r * 0.22, r * 0.28, r * 0.3, '#9e9786');
        c.fillStyle = 'rgba(255,250,235,0.35)';
        c.fillRect(x - r * 0.14, -r * 0.22, r * 0.28, 1);
        c.fillStyle = '#3e3a33';
        c.fillRect(x - r * 0.05, r * 0.08 - 2, r * 0.1, 2);
      }
      c.fillStyle = '#7d7f7c';
      for (let i = 0; i < 6; i++) c.fillRect(-r * 0.85 + i * r * 0.33, r * 0.35, 2.2, 1.6);
      c.fillStyle = '#e2dfd4';
      for (const [x, y] of [
        [-r * 0.35, -r * 0.45],
        [r * 0.4, -r * 0.5],
        [r * 0.8, r * 0.4],
      ]) {
        c.beginPath();
        c.arc(x, y, 1.3, 0, Math.PI * 2);
        c.fill();
      }
      break;
    }
    case 'hospital': {
      // white roof, the red cross, a helipad and the plant room
      box(-r, -r * 0.8, r * 2, r * 1.6, '#ece7dc');
      grit(c, -r, -r * 0.8, r * 2, r * 1.6, 0.7);
      c.fillStyle = '#c1121f';
      c.fillRect(-r * 0.55, -r * 0.4, r * 0.24, r * 0.8);
      c.fillRect(-r * 0.83, -r * 0.12, r * 0.8, r * 0.24);
      c.fillStyle = '#5b5e5c';
      c.beginPath();
      c.arc(r * 0.5, -r * 0.2, r * 0.36, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#f2efe4';
      c.lineWidth = 1;
      c.beginPath();
      c.arc(r * 0.5, -r * 0.2, r * 0.3, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = '#f2efe4';
      c.font = '700 ' + Math.round(r * 0.36) + 'px Barlow, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('H', r * 0.5, -r * 0.18);
      c.strokeStyle = '#5d584c';
      c.lineWidth = 1.5;
      box(r * 0.25, r * 0.4, r * 0.55, r * 0.28, '#a9a598');
      c.strokeStyle = 'rgba(40,40,36,0.5)';
      c.lineWidth = 0.5;
      c.beginPath();
      for (let x = r * 0.3; x < r * 0.8; x += 2) {
        c.moveTo(x, r * 0.42);
        c.lineTo(x, r * 0.66);
      }
      c.stroke();
      c.strokeStyle = '#5d584c';
      c.lineWidth = 1.5;
      break;
    }
    case 'school': {
      // a pitched roof, lit side and shaded side, with the ridge; the sports ground beside it
      c.fillStyle = '#7a8a4c';
      c.fillRect(-r * 1.05, r * 0.62, r * 2.1, r * 0.35);
      c.strokeStyle = 'rgba(240,236,220,0.6)';
      c.lineWidth = 0.6;
      c.strokeRect(-r * 0.9, r * 0.66, r * 1.8, r * 0.27);
      c.beginPath();
      c.moveTo(0, r * 0.66);
      c.lineTo(0, r * 0.93);
      c.stroke();
      c.strokeStyle = '#5d584c';
      c.lineWidth = 1.5;
      box(-r, -r * 0.6, r * 2, r * 1.2, '#b0543a');
      c.fillStyle = 'rgba(255,240,220,0.2)';
      c.fillRect(-r, -r * 0.6, r * 2, r * 0.6);
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(-r, 0, r * 2, r * 0.6);
      c.strokeStyle = 'rgba(40,20,14,0.3)';
      c.lineWidth = 0.4;
      c.beginPath();
      for (let y = -r * 0.55; y < r * 0.6; y += 1.6) {
        c.moveTo(-r, y);
        c.lineTo(r, y);
      }
      c.stroke();
      c.strokeStyle = 'rgba(255,230,200,0.6)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(-r, 0);
      c.lineTo(r, 0);
      c.stroke();
      c.strokeStyle = '#5d584c';
      c.lineWidth = 1.5;
      break;
    }
    case 'power': {
      // a substation: gravel yard in a fence, three transformers, the busbars, the control hut
      c.fillStyle = '#8f8b80';
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.fill();
      grit(c, -r, -r, r * 2, r * 2);
      c.setLineDash([2, 2]);
      c.strokeStyle = 'rgba(40,40,36,0.8)';
      c.lineWidth = 0.8;
      c.stroke();
      c.setLineDash([]);
      c.strokeStyle = '#2e2e2a';
      c.lineWidth = 0.8;
      c.beginPath();
      for (const y of [-r * 0.55, -r * 0.45, -r * 0.35]) {
        c.moveTo(-r * 0.7, y);
        c.lineTo(r * 0.7, y);
      }
      c.stroke();
      for (const x of [-r * 0.5, 0, r * 0.5]) {
        c.fillStyle = '#5c6058';
        c.fillRect(x - r * 0.15, -r * 0.2, r * 0.3, r * 0.4);
        c.strokeStyle = 'rgba(20,20,16,0.8)';
        c.strokeRect(x - r * 0.15, -r * 0.2, r * 0.3, r * 0.4);
        c.strokeStyle = 'rgba(30,30,26,0.55)';
        c.lineWidth = 0.4;
        c.beginPath();
        for (let k = 0; k < 4; k++) {
          c.moveTo(x - r * 0.15, -r * 0.14 + k * r * 0.1);
          c.lineTo(x + r * 0.15, -r * 0.14 + k * r * 0.1);
        }
        c.stroke();
        c.lineWidth = 0.8;
        c.fillStyle = '#c9c2a8';
        c.beginPath();
        c.arc(x, -r * 0.45, 1.1, 0, Math.PI * 2);
        c.fill();
      }
      c.strokeStyle = '#5d584c';
      c.lineWidth = 1.5;
      box(-r * 0.3, r * 0.35, r * 0.6, r * 0.35, '#a29d8e');
      c.strokeStyle = '#ffd60a';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(r * 0.06, r * 0.38);
      c.lineTo(-r * 0.06, r * 0.52);
      c.lineTo(r * 0.06, r * 0.52);
      c.lineTo(-r * 0.06, r * 0.67);
      c.stroke();
      c.strokeStyle = '#5d584c';
      break;
    }
    case 'market': {
      // a covered market: the hall, and rows of stalls under striped awnings
      box(-r, -r * 0.7, r * 2, r * 1.4, '#d2b689');
      grit(c, -r, -r * 0.7, r * 2, r * 1.4, 0.8);
      const awn = ['#b5563a', '#3a6a9a', '#c8a030', '#4f7a3a'];
      for (let row = 0; row < 2; row++)
        for (let i = 0; i < 5; i++) {
          const x = -r * 0.9 + i * r * 0.37,
            y = -r * 0.6 + row * r * 0.42;
          c.fillStyle = awn[(i + row) % awn.length];
          c.fillRect(x, y, r * 0.3, r * 0.3);
          c.fillStyle = 'rgba(255,255,255,0.5)';
          for (let k = 0; k < 3; k++) c.fillRect(x + k * r * 0.1, y, r * 0.05, r * 0.3);
          c.fillStyle = 'rgba(0,0,0,0.25)';
          c.fillRect(x, y + r * 0.27, r * 0.3, r * 0.04);
        }
      box(-r * 0.9, r * 0.25, r * 1.8, r * 0.35, '#9c8f74');
      break;
    }
  }
  if (GFX.high) rims(c, s.type, r);
}

/** a building's roof, walls, art and rims at the origin */
function structBody(c: CanvasRenderingContext2D, s: Struct, now = 0) {
  const team = TEAMS[s.team],
    r = s.r;
  c.fillStyle = s.team === UA || s.team === RU ? roof(c, s.team, r) : team.dark;
  c.strokeStyle = team.color;
  c.lineWidth = 2;
  if (s.build >= 1) walls(c, s.type, r, GFX.high);
  if (s.build < 1) c.setLineDash([6, 5]);
  // the buildings with real art; the rest (trenches, nets, pontoons) keep their plan symbols
  if (!drawBuildingArt(c, s, now))
    switch (s.type) {
      case 'hq':
        c.fillRect(-r, -r, r * 2, r * 2);
        c.strokeRect(-r, -r, r * 2, r * 2);
        c.strokeRect(-r * 0.55, -r * 0.55, r * 1.1, r * 1.1);
        c.fillStyle = team.stroke;
        c.fillRect(-r * 0.2, -r * 0.2, r * 0.4, r * 0.4);
        break;
      case 'barracks':
        c.fillRect(-r, -r * 0.7, r * 2, r * 1.4);
        c.strokeRect(-r, -r * 0.7, r * 2, r * 1.4);
        c.beginPath();
        c.moveTo(-r, 0);
        c.lineTo(r, 0);
        c.stroke();
        break;
      case 'droneWorks':
        c.fillRect(-r, -r, r * 2, r * 2);
        c.strokeRect(-r, -r, r * 2, r * 2);
        c.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const px = Math.cos(a) * r * 0.55,
            py = Math.sin(a) * r * 0.55;
          if (i) c.lineTo(px, py);
          else c.moveTo(px, py);
        }
        c.closePath();
        c.stroke();
        break;
      case 'armorPlant':
        c.fillRect(-r, -r * 0.8, r * 2, r * 1.6);
        c.strokeRect(-r, -r * 0.8, r * 2, r * 1.6);
        c.strokeRect(-r * 0.7, -r * 0.4, r * 0.6, r * 0.8);
        c.strokeRect(r * 0.1, -r * 0.4, r * 0.6, r * 0.8);
        break;
      case 'artyDepot':
        c.fillRect(-r, -r * 0.8, r * 2, r * 1.6);
        c.strokeRect(-r, -r * 0.8, r * 2, r * 1.6);
        c.fillStyle = team.color;
        for (const x of [-r * 0.5, 0, r * 0.5]) {
          c.beginPath();
          c.arc(x, 0, r * 0.14, 0, Math.PI * 2);
          c.fill();
        }
        break;
      case 'radar':
        c.beginPath();
        c.arc(0, 0, r, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.beginPath();
        c.arc(0, r * 0.2, r * 0.6, Math.PI * 1.15, Math.PI * 1.85);
        c.stroke();
        c.beginPath();
        c.moveTo(0, r * 0.2);
        c.lineTo(0, -r * 0.6);
        c.stroke();
        break;
      case 'ewStation':
        c.beginPath();
        c.arc(0, 0, r, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.beginPath();
        c.arc(0, 0, r * 0.55, 0, Math.PI * 2);
        c.stroke();
        c.beginPath();
        c.arc(0, 0, r * 0.2, 0, Math.PI * 2);
        c.stroke();
        break;
      case 'pontoon':
        // planks on floats
        c.fillStyle = '#8a7a5a';
        c.fillRect(-r, -r * 0.45, r * 2, r * 0.9);
        c.strokeRect(-r, -r * 0.45, r * 2, r * 0.9);
        c.strokeStyle = '#2a2621';
        c.lineWidth = 1;
        c.beginPath();
        for (let i = -2; i <= 2; i++) {
          c.moveTo(i * r * 0.4, -r * 0.45);
          c.lineTo(i * r * 0.4, r * 0.45);
        }
        c.stroke();
        break;
      case 'derrick':
        // a lattice tower on a plinth
        c.strokeStyle = team.color;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(-r * 0.8, r);
        c.lineTo(0, -r * 1.3);
        c.lineTo(r * 0.8, r);
        c.moveTo(-r * 0.5, r * 0.2);
        c.lineTo(r * 0.5, r * 0.2);
        c.moveTo(-r * 0.25, -r * 0.5);
        c.lineTo(r * 0.25, -r * 0.5);
        c.stroke();
        c.fillStyle = team.dark;
        c.fillRect(-r, r * 0.6, r * 2, r * 0.5);
        c.strokeRect(-r, r * 0.6, r * 2, r * 0.5);
        break;
      case 'silo':
        // a grain bin with a cap
        c.fillStyle = '#c9b06a';
        c.beginPath();
        c.ellipse(0, 0, r * 0.7, r, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = '#8a7a58';
        c.beginPath();
        c.ellipse(0, -r * 0.8, r * 0.7, r * 0.3, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        break;
      case 'trench':
        c.strokeStyle = '#3a2f1e';
        c.lineWidth = 5;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(-20, -4);
        c.lineTo(-10, 4);
        c.lineTo(0, -4);
        c.lineTo(10, 4);
        c.lineTo(20, -4);
        c.stroke();
        c.strokeStyle = '#8a7a58';
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(-20, -8);
        c.lineTo(-10, 0);
        c.lineTo(0, -8);
        c.lineTo(10, 0);
        c.lineTo(20, -8);
        c.stroke();
        break;
      case 'pylon':
        c.strokeStyle = team.color;
        c.lineWidth = 2;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(-7, 9);
        c.lineTo(0, -11);
        c.lineTo(7, 9);
        c.moveTo(-8, -4);
        c.lineTo(8, -4);
        c.moveTo(-5, 3);
        c.lineTo(5, 3);
        c.stroke();
        c.fillStyle = team.stroke;
        c.beginPath();
        c.arc(0, -11, 2, 0, Math.PI * 2);
        c.fill();
        break;
      case 'powerPlant':
        c.fillRect(-r, -r * 0.75, r * 2, r * 1.5);
        c.strokeRect(-r, -r * 0.75, r * 2, r * 1.5);
        c.fillStyle = '#8a8a80';
        for (const x of [-r * 0.55, -r * 0.15]) {
          c.beginPath();
          c.arc(x, -r * 0.2, r * 0.2, 0, Math.PI * 2);
          c.fill();
          c.stroke();
        }
        c.strokeStyle = '#ffd60a';
        c.lineWidth = 2.5;
        c.beginPath();
        c.moveTo(r * 0.55, -r * 0.55);
        c.lineTo(r * 0.25, 0);
        c.lineTo(r * 0.55, 0);
        c.lineTo(r * 0.25, r * 0.55);
        c.stroke();
        break;
      case 'generator':
        c.fillStyle = '#5a5a52';
        c.fillRect(-r, -r * 0.7, r * 2, r * 1.4);
        c.strokeRect(-r, -r * 0.7, r * 2, r * 1.4);
        c.strokeStyle = '#ffd60a';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(r * 0.2, -r * 0.6);
        c.lineTo(-r * 0.25, 0);
        c.lineTo(r * 0.2, 0);
        c.lineTo(-r * 0.2, r * 0.6);
        c.stroke();
        break;
      case 'aidPost':
        c.fillStyle = '#efeadf';
        c.fillRect(-r, -r * 0.8, r * 2, r * 1.6);
        c.strokeRect(-r, -r * 0.8, r * 2, r * 1.6);
        c.fillStyle = '#c1121f';
        c.fillRect(-r * 0.15, -r * 0.5, r * 0.3, r);
        c.fillRect(-r * 0.5, -r * 0.15, r, r * 0.3);
        break;
      case 'pump':
        c.fillRect(-r, -r, r * 2, r * 2);
        c.strokeRect(-r, -r, r * 2, r * 2);
        c.beginPath();
        c.arc(0, 0, r * 0.5, 0, Math.PI * 2);
        c.stroke();
        c.beginPath();
        c.moveTo(-r * 0.5, 0);
        c.lineTo(r * 0.5, 0);
        c.stroke();
        break;
      case 'net': {
        const nr = s.def.netR!;
        c.save();
        c.beginPath();
        c.arc(0, 0, nr, 0, Math.PI * 2);
        c.clip();
        c.fillStyle = 'rgba(230,226,205,0.10)';
        c.fillRect(-nr, -nr, nr * 2, nr * 2);
        c.strokeStyle = 'rgba(230,226,205,0.35)';
        c.lineWidth = 1;
        for (let k = -nr; k <= nr; k += 12) {
          c.beginPath();
          c.moveTo(k, -nr);
          c.lineTo(k, nr);
          c.stroke();
          c.beginPath();
          c.moveTo(-nr, k);
          c.lineTo(nr, k);
          c.stroke();
        }
        c.restore();
        c.setLineDash(s.build < 1 ? [6, 5] : [3, 5]);
        c.strokeStyle = 'rgba(230,226,205,0.7)';
        c.lineWidth = 1.5;
        c.beginPath();
        c.arc(0, 0, nr, 0, Math.PI * 2);
        c.stroke();
        c.setLineDash([]);
        c.fillStyle = team.dark;
        c.strokeStyle = team.color;
        c.lineWidth = 2;
        c.fillRect(-r, -r, r * 2, r * 2);
        c.strokeRect(-r, -r, r * 2, r * 2);
        break;
      }
    }
  c.setLineDash([]);
  if (s.build >= 1 && GFX.high) rims(c, s.type, r);
}

// ------------------------------------------------------------------ painted once (GZ-62)
// A building's body (roof, walls, its art, the rims) was drawn stroke by stroke every frame: on a laptop's built-in
// graphics the 75 or so buildings in a wide view cost about 9 ms a frame. A finished building that does not move is
// painted once into a picture, at the zoom it is seen at in steps, and that picture is drawn after. What
// changes stays live: the shadow (it follows the sun), flags, damage and smoke, the label and the health bar.

/** buildings whose art moves (spinning dish, blinking lights, rising steam) and is drawn live */
const ANIMATED = new Set(['droneWorks', 'radar', 'powerPlant']);
/** the most pixels the pictures may hold together (about 100 MB); past it the least recently drawn go */
export const BODY_PIXELS = 24e6;
/** painted bodies, least recently drawn first; painting waits its turn within the frame's budget (GZ-64) */
const bodies = new Pictures(BODY_PIXELS);
/** the pictures in use; off draws every body live, to compare */
export const BODIES = { on: true };

/**
 * how finely a body is painted for `px` canvas pixels a world unit: a quarter finer than shown, in steps of the square
 * root of two (so zooming repaints a building only now and then), at most 1024 pixels across
 */
export function bodyScale(px: number, half: number): number {
  const want = Math.pow(2, Math.ceil(Math.log2(Math.max(0.125, px * 1.25)) * 2) / 2);
  return Math.max(0.125, Math.min(want, 1024 / (half * 2)));
}

/** the half-width of the picture a building's body needs: room for its rims, a trench's zigzag, a net's canopy */
export function bodyHalf(s: Struct): number {
  return (s.def.netR ? s.def.netR + 8 : Math.max(s.r * 1.8, 24)) + 4;
}

/** draw the building's body from its picture (the caller has translated to it); false where it is drawn live */
function cachedBody<T extends unknown[]>(
  c: CanvasRenderingContext2D,
  s: Struct,
  paint: (c: CanvasRenderingContext2D, s: Struct, ...rest: T) => void,
  ...rest: T
): boolean {
  if (!BODIES.on || s.build < 1 || ANIMATED.has(s.type)) return false;
  const m = c.getTransform(),
    half = bodyHalf(s),
    scale = bodyScale(Math.hypot(m.a, m.b), half),
    name = s.type + '|' + s.team + '|' + Math.round(s.r * 4) + '|' + (GFX.high ? 1 : 0) + (s.civ ? 'c' : '');
  // out of this frame's painting time with no other step painted: drawn live this once
  const got = bodies.get(
    name,
    scale,
    () => {
      const cv = document.createElement('canvas');
      const n = Math.ceil(half * 2 * scale);
      cv.width = cv.height = n;
      const b = cv.getContext('2d')!;
      b.translate(n / 2, n / 2);
      b.scale(scale, scale);
      paint(b, s, ...rest);
      return cv;
    },
    'skip'
  );
  if (!got || !got.cv) return false;
  c.drawImage(got.cv, -half, -half, half * 2, half * 2);
  return true;
}
