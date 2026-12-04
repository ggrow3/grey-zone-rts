// Buildings drawn as what they are, from above: the headquarters bunker in its sandbag ring, barrack huts, the drone
// hangar and its pad, the factory hall with its sawtooth roof, earth revetments full of shells, a radar turning on its
// mast, cooling towers, a diesel generator, a field hospital tent, a pumping station, a gas derrick, grain silos and
// a lattice pylon. Each keeps a thin outline in its side's colour and the side's marking, so ownership still reads.
import { TEAMS } from '../data';
import type { Struct } from '../types';
import { marking } from './vehicles';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

function rect(c: Ctx, x: number, y: number, w: number, h: number, fill: string, edge = 'rgba(16,16,12,0.85)') {
  c.fillStyle = fill;
  c.fillRect(x, y, w, h);
  c.strokeStyle = edge;
  c.lineWidth = 1;
  c.strokeRect(x, y, w, h);
}
function disc(c: Ctx, x: number, y: number, r: number, fill: string, edge = 'rgba(16,16,12,0.85)') {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
  c.strokeStyle = edge;
  c.lineWidth = 1;
  c.stroke();
}
/** a roof lit from the north-west: lighter towards the top left, with the grain of its surface over it */
function lit(c: Ctx, x: number, y: number, w: number, h: number, a = 0.22) {
  const g = c.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, 'rgba(255,248,220,' + a + ')');
  g.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,' + a + ')');
  c.fillStyle = g;
  c.fillRect(x, y, w, h);
  grit(c, x, y, w, h);
}

/** a fine speckle of stains, grit and patching, the same everywhere, painted once */
let gritCv: HTMLCanvasElement | null = null;
const gritPat = new WeakMap<Ctx, CanvasPattern>();
export function grit(c: Ctx, x: number, y: number, w: number, h: number, a = 1) {
  if (typeof document === 'undefined') return;
  if (!gritCv) {
    gritCv = document.createElement('canvas');
    gritCv.width = gritCv.height = 96;
    const g = gritCv.getContext('2d')!;
    for (let i = 0; i < 900; i++) {
      const v = Math.sin(i * 12.9898) * 43758.5453,
        f = v - Math.floor(v),
        u = Math.sin(i * 78.233) * 12345.678,
        e = u - Math.floor(u);
      g.fillStyle = f < 0.5 ? 'rgba(0,0,0,' + (0.05 + e * 0.12) + ')' : 'rgba(255,250,235,' + (0.03 + e * 0.08) + ')';
      const s = 0.6 + e * 1.8;
      g.fillRect(Math.floor(f * 9973) % 96, Math.floor(e * 7919) % 96, s, s);
    }
    // a few longer stains
    for (let i = 0; i < 14; i++) {
      const v = Math.sin(i * 3.1 + 1) * 9999,
        f = v - Math.floor(v);
      g.fillStyle = 'rgba(0,0,0,0.06)';
      g.beginPath();
      g.ellipse((f * 96 * 7) % 96, (f * 96 * 13) % 96, 3 + f * 6, 1.5 + f * 2, f * 3, 0, TAU);
      g.fill();
    }
  }
  let p = gritPat.get(c);
  if (!p) {
    p = c.createPattern(gritCv, 'repeat')!;
    p.setTransform(new DOMMatrix().scale(0.3));
    gritPat.set(c, p);
  }
  c.save();
  c.globalAlpha *= a;
  c.fillStyle = p;
  c.fillRect(x, y, w, h);
  c.restore();
}
/** a ring of sandbags round a square */
function sandbags(c: Ctx, half: number) {
  c.fillStyle = '#a8956a';
  c.strokeStyle = 'rgba(60,50,30,0.8)';
  c.lineWidth = 0.6;
  const step = 5;
  for (let t = -half; t < half; t += step)
    for (const [x, y] of [
      [t, -half],
      [t, half],
      [-half, t],
      [half, t],
    ]) {
      c.beginPath();
      c.ellipse(x, y, 2.8, 1.9, x === -half || x === half ? Math.PI / 2 : 0, 0, TAU);
      c.fill();
      c.stroke();
    }
}

const ART: Record<string, (c: Ctx, s: Struct, r: number, now: number) => void> = {
  hq: (c, s, r) => {
    sandbags(c, r * 0.95);
    rect(c, -r * 0.7, -r * 0.7, r * 1.4, r * 1.4, '#77756b');
    lit(c, -r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
    // roof panels, a camouflage net over half of it, the masts
    c.strokeStyle = 'rgba(30,30,24,0.5)';
    c.lineWidth = 1;
    c.strokeRect(-r * 0.5, -r * 0.5, r, r);
    c.fillStyle = 'rgba(70,90,50,0.55)';
    c.fillRect(-r * 0.7, -r * 0.7, r * 0.7, r * 1.4);
    c.strokeStyle = 'rgba(40,52,28,0.7)';
    c.beginPath();
    for (let k = -r * 0.7; k < 0; k += 4) {
      c.moveTo(k, -r * 0.7);
      c.lineTo(k + r * 0.7, r * 0.7);
    }
    c.stroke();
    for (const [x, y] of [
      [r * 0.4, -r * 0.4],
      [r * 0.5, r * 0.35],
    ]) {
      c.strokeStyle = '#d8d2c0';
      c.beginPath();
      c.arc(x, y, 2.5, 0, TAU);
      c.stroke();
    }
    // the way in: a ramp down to the blast door on the south side; vents along the open roof; the masts' guy wires
    c.fillStyle = '#4c483d';
    c.fillRect(-r * 0.2, r * 0.7, r * 0.4, r * 0.24);
    c.fillStyle = '#1f1d18';
    c.fillRect(-r * 0.13, r * 0.7, r * 0.26, r * 0.08);
    c.strokeStyle = 'rgba(255,245,215,0.3)';
    c.lineWidth = 0.4;
    for (let k = 0; k < 3; k++) {
      c.beginPath();
      c.moveTo(-r * 0.2, r * (0.76 + k * 0.06));
      c.lineTo(r * 0.2, r * (0.76 + k * 0.06));
      c.stroke();
    }
    for (const [x, y] of [
      [r * 0.15, -r * 0.55],
      [r * 0.15, r * 0.5],
      [-r * 0.15, -r * 0.1],
    ])
      disc(c, x, y, r * 0.06, '#8a887e');
    c.strokeStyle = 'rgba(220,214,196,0.45)';
    c.lineWidth = 0.35;
    c.beginPath();
    for (const [x, y] of [
      [r * 0.4, -r * 0.4],
      [r * 0.5, r * 0.35],
    ])
      for (const [dx, dy] of [
        [-1, -1],
        [1, -1],
        [0, 1],
      ]) {
        c.moveTo(x, y);
        c.lineTo(x + dx * r * 0.16, y + dy * r * 0.16);
      }
    c.stroke();
    marking(c, s.team, r * 0.25, 0, r * 0.5, r * 0.35);
  },
  barracks: (c, s, r) => {
    for (const y of [-r * 0.35, r * 0.35]) {
      // a long hut with a pitched metal roof: the lit half and the shaded half
      rect(c, -r * 0.95, y - r * 0.27, r * 1.9, r * 0.54, '#6f7562');
      c.fillStyle = 'rgba(255,250,230,0.18)';
      c.fillRect(-r * 0.95, y - r * 0.27, r * 1.9, r * 0.27);
      c.fillStyle = 'rgba(0,0,0,0.18)';
      c.fillRect(-r * 0.95, y, r * 1.9, r * 0.27);
      c.strokeStyle = 'rgba(20,20,16,0.6)';
      c.beginPath();
      c.moveTo(-r * 0.95, y);
      c.lineTo(r * 0.95, y);
      for (let x = -r * 0.85; x < r * 0.95; x += 6) {
        c.moveTo(x, y - r * 0.27);
        c.lineTo(x, y + r * 0.27);
      }
      c.lineWidth = 0.5;
      c.stroke();
      grit(c, -r * 0.95, y - r * 0.27, r * 1.9, r * 0.54, 0.8);
      // a door at each end and a stove pipe through the roof
      c.fillStyle = '#2a2a22';
      c.fillRect(-r * 0.99, y - r * 0.08, r * 0.05, r * 0.16);
      c.fillRect(r * 0.94, y - r * 0.08, r * 0.05, r * 0.16);
      disc(c, r * 0.55, y - r * 0.12, r * 0.045, '#3a3832');
    }
    marking(c, s.team, -r * 0.6, 0, r * 0.4, r * 0.18);
  },
  droneWorks: (c, s, r, now) => {
    // the hangar with its ribbed arched roof
    rect(c, -r, -r * 0.8, r * 1.1, r * 1.6, '#7a7c72');
    c.strokeStyle = 'rgba(20,20,16,0.45)';
    c.lineWidth = 0.8;
    c.beginPath();
    for (let y = -r * 0.75; y < r * 0.8; y += 4) {
      c.moveTo(-r, y);
      c.lineTo(r * 0.1, y);
    }
    c.stroke();
    lit(c, -r, -r * 0.8, r * 1.1, r * 1.6, 0.3);
    // the launch pad with an H and two drones on it, rotors turning
    disc(c, r * 0.55, 0, r * 0.42, '#5d5f58');
    c.fillStyle = '#e8e2cc';
    c.font = '700 ' + Math.round(r * 0.45) + 'px Barlow, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('H', r * 0.55, 0);
    for (const [x, y] of [
      [r * 0.25, -r * 0.55],
      [r * 0.85, r * 0.55],
    ]) {
      c.strokeStyle = '#1d1e1f';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(x - 4, y - 4);
      c.lineTo(x + 4, y + 4);
      c.moveTo(x - 4, y + 4);
      c.lineTo(x + 4, y - 4);
      c.stroke();
      c.fillStyle = 'rgba(200,204,206,0.3)';
      for (const [dx, dy] of [
        [-4, -4],
        [4, 4],
        [-4, 4],
        [4, -4],
      ]) {
        c.beginPath();
        c.arc(x + dx, y + dy, 2.2 + Math.sin(now / 60) * 0.2, 0, TAU);
        c.fill();
      }
    }
    // the hangar door facing the pad, edged in hazard stripes, and the pad's edge lights blinking in turn
    c.fillStyle = '#3c3e38';
    c.fillRect(r * 0.04, -r * 0.5, r * 0.08, r * 1.0);
    c.fillStyle = '#d4a020';
    for (let k = 0; k < 5; k++) c.fillRect(r * 0.04, -r * 0.5 + k * r * 0.22, r * 0.08, r * 0.08);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU,
        on = Math.floor(now / 250) % 8 === k;
      c.fillStyle = on ? 'rgba(255,240,170,0.95)' : 'rgba(120,150,110,0.7)';
      c.beginPath();
      c.arc(r * 0.55 + Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42, on ? 1.1 : 0.7, 0, TAU);
      c.fill();
    }
    marking(c, s.team, -r * 0.45, r * 0.55, r * 0.4, r * 0.22);
  },
  armorPlant: (c, s, r) => {
    // the factory hall: a sawtooth roof of lit and shaded bands
    rect(c, -r, -r * 0.8, r * 1.4, r * 1.6, '#6c6e66');
    for (let x = -r, i = 0; x < r * 0.4; x += r * 0.2, i++) {
      c.fillStyle = i % 2 ? 'rgba(0,0,0,0.22)' : 'rgba(200,215,225,0.3)';
      c.fillRect(x, -r * 0.8, r * 0.1, r * 1.6);
      // the glazing in each north light, in panes
      if (!(i % 2)) {
        c.strokeStyle = 'rgba(30,40,46,0.45)';
        c.lineWidth = 0.3;
        c.beginPath();
        for (let y = -r * 0.8; y < r * 0.8; y += r * 0.1) {
          c.moveTo(x, y);
          c.lineTo(x + r * 0.1, y);
        }
        c.stroke();
      }
    }
    grit(c, -r, -r * 0.8, r * 1.4, r * 1.6, 0.8);
    // the boiler stack
    disc(c, -r * 0.85, r * 0.62, r * 0.1, '#4a4840');
    disc(c, -r * 0.85, r * 0.62, r * 0.05, '#151410');
    // the yard: crane rails and a tank on the stand
    c.fillStyle = '#5b5a50';
    c.fillRect(r * 0.4, -r * 0.8, r * 0.6, r * 1.6);
    c.strokeStyle = '#2a2a24';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(r * 0.45, -r * 0.8);
    c.lineTo(r * 0.45, r * 0.8);
    c.moveTo(r * 0.95, -r * 0.8);
    c.lineTo(r * 0.95, r * 0.8);
    c.stroke();
    c.fillStyle = '#d4a020';
    c.fillRect(r * 0.42, -r * 0.1, r * 0.56, r * 0.08);
    rect(c, r * 0.52, r * 0.15, r * 0.36, r * 0.48, '#55603a');
    disc(c, r * 0.7, r * 0.39, r * 0.12, '#4a5532');
    marking(c, s.team, -r * 0.3, 0, r * 0.4, r * 0.25);
  },
  artyDepot: (c, s, r) => {
    // three earth revetments, open to the south, with shells stacked in them
    for (const x of [-r * 0.62, 0, r * 0.62]) {
      c.strokeStyle = '#6e5a3a';
      c.lineWidth = r * 0.14;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x - r * 0.25, r * 0.45);
      c.lineTo(x - r * 0.25, -r * 0.45);
      c.lineTo(x + r * 0.25, -r * 0.45);
      c.lineTo(x + r * 0.25, r * 0.45);
      c.stroke();
      for (let k = 0; k < 3; k++) {
        rect(c, x - r * 0.15, -r * 0.3 + k * r * 0.2, r * 0.3, r * 0.14, '#4f5a32');
        // the shells' brass fuzes in a row along the crate
        c.fillStyle = '#c8a44a';
        for (let j = 0; j < 4; j++) c.fillRect(x - r * 0.13 + j * r * 0.075, -r * 0.29 + k * r * 0.2, r * 0.03, r * 0.03);
      }
    }
    // a camouflage net drawn over the middle bay
    c.fillStyle = 'rgba(70,86,48,0.45)';
    c.fillRect(-r * 0.32, -r * 0.55, r * 0.64, r * 0.75);
    c.strokeStyle = 'rgba(40,50,26,0.6)';
    c.lineWidth = 0.4;
    c.beginPath();
    for (let k = -r * 0.32; k < r * 0.32; k += 3) {
      c.moveTo(k, -r * 0.55);
      c.lineTo(k + r * 0.3, r * 0.2);
    }
    c.stroke();
    marking(c, s.team, 0, r * 0.7, r * 0.4, r * 0.2);
  },
  radar: (c, s, r, now) => {
    disc(c, 0, 0, r * 0.85, '#6d6c64');
    lit(c, -r * 0.85, -r * 0.85, r * 1.7, r * 1.7);
    rect(c, -r * 0.7, r * 0.2, r * 0.45, r * 0.35, '#5a5d50');
    // the antenna turning while it has power
    const a = (s.pow ?? 1) > 0 ? now / 900 : 0;
    c.save();
    c.rotate(a);
    c.fillStyle = '#c8c3b0';
    c.fillRect(-r * 0.08, -r * 0.75, r * 0.16, r * 1.5);
    c.strokeStyle = 'rgba(20,20,16,0.8)';
    c.lineWidth = 0.8;
    c.strokeRect(-r * 0.08, -r * 0.75, r * 0.16, r * 1.5);
    c.restore();
    disc(c, 0, 0, r * 0.14, '#2a2a24');
    marking(c, s.team, r * 0.4, r * 0.45, r * 0.35, r * 0.2);
  },
  powerPlant: (c, s, r, now) => {
    rect(c, -r, -r * 0.7, r * 1.1, r * 1.4, '#7b7a70');
    lit(c, -r, -r * 0.7, r * 1.1, r * 1.4);
    // two cooling towers and a chimney, steam rising
    for (const y of [-r * 0.38, r * 0.38]) {
      const gr = c.createRadialGradient(r * 0.55, y, r * 0.08, r * 0.55, y, r * 0.34);
      gr.addColorStop(0, '#3c3c38');
      gr.addColorStop(0.7, '#a8a69c');
      gr.addColorStop(1, '#8a887e');
      c.fillStyle = gr;
      c.beginPath();
      c.arc(r * 0.55, y, r * 0.34, 0, TAU);
      c.fill();
      c.strokeStyle = 'rgba(16,16,12,0.8)';
      c.lineWidth = 1;
      c.stroke();
      const ph = (now / 3000 + (y > 0 ? 0.5 : 0)) % 1;
      c.fillStyle = 'rgba(235,235,230,' + (0.35 * (1 - ph)).toFixed(2) + ')';
      c.beginPath();
      c.arc(r * 0.55 + ph * 8, y - ph * 10, r * (0.2 + ph * 0.25), 0, TAU);
      c.fill();
    }
    disc(c, -r * 0.7, -r * 0.45, r * 0.1, '#3a3834');
    marking(c, s.team, -r * 0.45, r * 0.3, r * 0.45, r * 0.25);
  },
  generator: (c, s, r) => {
    // a diesel generator in its container, radiator at one end, exhaust stack, and a fuel tank beside it
    rect(c, -r * 0.9, -r * 0.45, r * 1.3, r * 0.9, '#55603e');
    lit(c, -r * 0.9, -r * 0.45, r * 1.3, r * 0.9);
    c.strokeStyle = 'rgba(15,15,12,0.7)';
    c.lineWidth = 0.7;
    c.beginPath();
    for (let y = -r * 0.38; y < r * 0.4; y += 3) {
      c.moveTo(r * 0.15, y);
      c.lineTo(r * 0.38, y);
    }
    c.stroke();
    disc(c, -r * 0.6, -r * 0.2, r * 0.09, '#222');
    c.fillStyle = '#8a8476';
    c.beginPath();
    c.ellipse(r * 0.7, r * 0.1, r * 0.25, r * 0.5, 0, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(16,16,12,0.85)';
    c.stroke();
    marking(c, s.team, -r * 0.35, r * 0.15, r * 0.4, r * 0.22);
  },
  aidPost: (c, s, r) => {
    // a field hospital tent: canvas with a ridge, and the red cross on a white square
    rect(c, -r, -r * 0.7, r * 2, r * 1.4, '#6d7150');
    c.fillStyle = 'rgba(255,250,230,0.16)';
    c.fillRect(-r, -r * 0.7, r * 2, r * 0.7);
    c.strokeStyle = 'rgba(20,20,14,0.6)';
    c.beginPath();
    c.moveTo(-r, 0);
    c.lineTo(r, 0);
    c.stroke();
    rect(c, -r * 0.32, -r * 0.32, r * 0.64, r * 0.64, '#f2efe4');
    c.fillStyle = '#c1121f';
    c.fillRect(-r * 0.08, -r * 0.26, r * 0.16, r * 0.52);
    c.fillRect(-r * 0.26, -r * 0.08, r * 0.52, r * 0.16);
    // guy ropes out to their pegs along both long sides
    c.strokeStyle = 'rgba(220,210,180,0.5)';
    c.lineWidth = 0.35;
    c.beginPath();
    for (let x = -r * 0.85; x <= r * 0.86; x += r * 0.34)
      for (const sy of [-1, 1]) {
        c.moveTo(x, sy * r * 0.7);
        c.lineTo(x, sy * r * 0.9);
      }
    c.stroke();
    grit(c, -r, -r * 0.7, r * 2, r * 1.4, 0.6);
    marking(c, s.team, r * 0.65, r * 0.4, r * 0.35, r * 0.2);
  },
  pump: (c, s, r) => {
    // pipes through a pumping station: valves and a shed
    c.strokeStyle = '#8f8c82';
    c.lineWidth = r * 0.24;
    c.lineCap = 'butt';
    c.beginPath();
    c.moveTo(-r, 0);
    c.lineTo(r, 0);
    c.stroke();
    c.strokeStyle = 'rgba(20,20,16,0.6)';
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(-r, -r * 0.12);
    c.lineTo(r, -r * 0.12);
    c.moveTo(-r, r * 0.12);
    c.lineTo(r, r * 0.12);
    c.stroke();
    for (const x of [-r * 0.5, r * 0.5]) disc(c, x, 0, r * 0.2, '#c03a2a');
    rect(c, -r * 0.35, -r * 0.85, r * 0.7, r * 0.55, '#6e6e64');
    marking(c, s.team, 0, r * 0.6, r * 0.4, r * 0.22);
  },
  derrick: (c, s, r) => {
    // a lattice derrick seen from above and two storage tanks
    rect(c, -r * 0.45, -r * 0.45, r * 0.9, r * 0.9, 'rgba(60,60,52,0.4)');
    c.strokeStyle = '#2b2a26';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(-r * 0.45, -r * 0.45);
    c.lineTo(r * 0.45, r * 0.45);
    c.moveTo(-r * 0.45, r * 0.45);
    c.lineTo(r * 0.45, -r * 0.45);
    c.stroke();
    disc(c, 0, 0, r * 0.12, '#2b2a26');
    for (const y of [-r * 0.7, r * 0.7]) disc(c, r * 0.75, y, r * 0.28, '#b4ae9c');
    marking(c, s.team, -r * 0.7, r * 0.7, r * 0.35, r * 0.2);
  },
  silo: (c, s, r) => {
    // three corrugated grain bins with conical roofs
    for (const [x, y] of [
      [-r * 0.45, -r * 0.35],
      [r * 0.45, -r * 0.35],
      [0, r * 0.45],
    ]) {
      const gr = c.createRadialGradient(x - r * 0.12, y - r * 0.12, 0, x, y, r * 0.42);
      gr.addColorStop(0, '#e8e4d8');
      gr.addColorStop(1, '#9a968a');
      c.fillStyle = gr;
      c.beginPath();
      c.arc(x, y, r * 0.42, 0, TAU);
      c.fill();
      c.strokeStyle = 'rgba(20,20,16,0.8)';
      c.lineWidth = 1;
      c.stroke();
      // the conical roof's seams, running to the hatch at the top
      c.strokeStyle = 'rgba(60,58,50,0.4)';
      c.lineWidth = 0.4;
      c.beginPath();
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * TAU;
        c.moveTo(x + Math.cos(a) * r * 0.08, y + Math.sin(a) * r * 0.08);
        c.lineTo(x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4);
      }
      c.stroke();
      disc(c, x, y, r * 0.06, '#5a5850');
    }
    marking(c, s.team, r * 0.6, r * 0.6, r * 0.32, r * 0.18);
  },
  pylon: (c, s) => {
    // a lattice tower from above, with its cross-arms
    c.strokeStyle = '#3a3a36';
    c.lineWidth = 1.4;
    c.strokeRect(-5, -5, 10, 10);
    c.beginPath();
    c.moveTo(-5, -5);
    c.lineTo(5, 5);
    c.moveTo(-5, 5);
    c.lineTo(5, -5);
    c.moveTo(-11, 0);
    c.lineTo(11, 0);
    c.stroke();
    c.fillStyle = TEAMS[s.team].stroke;
    for (const x of [-11, 11]) {
      c.beginPath();
      c.arc(x, 0, 1.8, 0, TAU);
      c.fill();
    }
  },
};

/** draw the building's art at the origin (the caller has translated to it); false if it has none */
export function drawBuildingArt(c: Ctx, s: Struct, now: number): boolean {
  const art = ART[s.type];
  if (!art) return false;
  const r = s.r;
  c.save();
  if (s.build < 1) c.globalAlpha = 0.6;
  art(c, s, r, now);
  c.restore();
  // a thin outline in the side's colour round the footprint
  if (s.type !== 'pylon' && s.team >= 0) {
    c.save();
    c.strokeStyle = TEAMS[s.team].color;
    c.globalAlpha = 0.75;
    c.lineWidth = 1.5;
    if (s.build < 1) c.setLineDash([6, 5]);
    c.strokeRect(-r - 2, -r - 2, r * 2 + 4, r * 2 + 4);
    c.restore();
  }
  return true;
}
