// Drones and Gerans drawn as the airframes they are, from above: quadcopters with spinning props, the recon quad's grey
// folding arms, the interceptor's bullet body, the heavy bomber's six rotors and its bomb, the Liutyi's straight
// wings, the Lancet's two crosses of wings, and the Gerans' deltas. The airframe is painted once into a cached
// image, and so are its rotors and propellers, at a few turns of the blades (GZ-67): a sky full of drones is one
// picture each, not a dozen shapes each. The fiber line, the bomb and the jets' exhaust are drawn live.
import { addModels, fillPart, marking } from './vehicles';
import type { Art, ArtCtx, Model } from './vehicles';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

const DARK = '#34373a',
  FRAME = '#26282a',
  GREY = '#8c9094';

/** a spinning rotor: a faint disc and a blade line at `a` */
function rotor(c: Ctx, x: number, y: number, rad: number, a: number) {
  c.fillStyle = 'rgba(200,204,206,0.22)';
  c.beginPath();
  c.arc(x, y, rad, 0, TAU);
  c.fill();
  c.strokeStyle = 'rgba(30,32,34,0.75)';
  c.lineWidth = Math.max(0.7, rad * 0.14);
  c.beginPath();
  c.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  c.lineTo(x - Math.cos(a) * rad, y - Math.sin(a) * rad);
  c.stroke();
}

/** the side's marking on an airframe, a small one */
function tag(c: Ctx, a: ArtCtx, x: number, y: number) {
  marking(c, a.team, x, y, Math.max(2.5, a.r * 0.3), Math.max(2, a.r * 0.22));
}

// ---------------------------------------------------------------- multirotors
/** an X-frame quad: arms to four rotors, a body, a camera, and a warhead on the nose for the strike drones */
function quad(opts: { body?: string; warhead?: boolean; arm?: number; prop?: number; fiber?: boolean }): Model {
  const arm = opts.arm ?? 0.78,
    prop = opts.prop ?? 0.42;
  const tips = (r: number): [number, number][] => [
    [r * arm * 0.7071, -r * arm * 0.7071],
    [r * arm * 0.7071, r * arm * 0.7071],
    [-r * arm * 0.7071, -r * arm * 0.7071],
    [-r * arm * 0.7071, r * arm * 0.7071],
  ];
  return {
    hull: (c, a) => {
      const r = a.r;
      c.strokeStyle = FRAME;
      c.lineWidth = Math.max(1.2, r * 0.16);
      c.lineCap = 'round';
      c.beginPath();
      for (const [x, y] of tips(r)) {
        c.moveTo(0, 0);
        c.lineTo(x, y);
      }
      c.stroke();
      // carbon arms: a lighter weave line down each one
      c.strokeStyle = 'rgba(120,124,126,0.35)';
      c.lineWidth = Math.max(0.4, r * 0.04);
      c.beginPath();
      for (const [x, y] of tips(r)) {
        c.moveTo(x * 0.25, y * 0.25);
        c.lineTo(x * 0.9, y * 0.9);
      }
      c.stroke();
      for (const [x, y] of tips(r)) {
        // a motor: its bell, the windings showing through, a bright shaft cap
        c.fillStyle = FRAME;
        c.beginPath();
        c.arc(x, y, r * 0.13, 0, TAU);
        c.fill();
        c.strokeStyle = 'rgba(150,120,70,0.7)';
        c.lineWidth = Math.max(0.3, r * 0.03);
        c.beginPath();
        c.arc(x, y, r * 0.085, 0, TAU);
        c.stroke();
        c.fillStyle = 'rgba(220,224,228,0.85)';
        c.beginPath();
        c.arc(x - r * 0.02, y - r * 0.02, r * 0.035, 0, TAU);
        c.fill();
      }
      const body = new Path2D();
      body.roundRect(-r * 0.32, -r * 0.22, r * 0.64, r * 0.44, r * 0.08);
      fillPart(c, body, opts.body || DARK, null);
      // the battery strapped on top, its strap, and the two video antennas leaning back
      c.fillStyle = '#2c3036';
      c.beginPath();
      c.roundRect(-r * 0.22, -r * 0.15, r * 0.36, r * 0.3, r * 0.04);
      c.fill();
      c.fillStyle = '#a03a2a';
      c.fillRect(-r * 0.06, -r * 0.17, r * 0.06, r * 0.34);
      c.strokeStyle = '#151618';
      c.lineWidth = Math.max(0.35, r * 0.035);
      c.beginPath();
      c.moveTo(-r * 0.3, -r * 0.1);
      c.lineTo(-r * 0.58, -r * 0.24);
      c.moveTo(-r * 0.3, r * 0.1);
      c.lineTo(-r * 0.58, r * 0.24);
      c.stroke();
      c.fillStyle = '#2a2c30';
      for (const sy of [-1, 1]) {
        c.beginPath();
        c.arc(-r * 0.6, sy * r * 0.25, r * 0.045, 0, TAU);
        c.fill();
      }
      if (opts.warhead) {
        // the warhead strapped to the nose
        c.fillStyle = '#4f5a32';
        c.beginPath();
        c.ellipse(r * 0.46, 0, r * 0.22, r * 0.12, 0, 0, TAU);
        c.fill();
        c.fillStyle = '#c8b46a';
        c.beginPath();
        c.arc(r * 0.66, 0, r * 0.07, 0, TAU);
        c.fill();
      } else {
        c.fillStyle = '#111';
        c.beginPath();
        c.arc(r * 0.34, 0, r * 0.08, 0, TAU);
        c.fill();
      }
      if (opts.fiber) {
        // the spool of fiber at the back
        c.fillStyle = '#d8d2c0';
        c.beginPath();
        c.arc(-r * 0.36, 0, r * 0.13, 0, TAU);
        c.fill();
      }
      tag(c, a, -r * 0.05, 0);
    },
    live: opts.fiber
      ? (c, a) => {
          if (a.far) return;
          // the fiber line trailing back to the pilot
          c.strokeStyle = 'rgba(230,226,210,0.55)';
          c.lineWidth = 0.6;
          c.beginPath();
          c.moveTo(-a.r * 0.4, 0);
          c.quadraticCurveTo(-a.r * 2, a.r * 0.6 * Math.sin(a.now / 700), -a.r * 4, 0);
          c.stroke();
        }
      : undefined,
    spin: (c, a, ang) => tips(a.r).forEach(([x, y], i) => rotor(c, x, y, a.r * prop, ang + i * 1.7)),
  };
}

/** the recon quad: grey, arms folded out forward and back, a camera on a gimbal at the nose */
const mavic: Model = {
  hull: (c, a) => {
    const r = a.r;
    c.strokeStyle = '#5e6266';
    c.lineWidth = Math.max(1.1, r * 0.14);
    c.lineCap = 'round';
    c.beginPath();
    for (const [x, y] of [
      [r * 0.62, -r * 0.62],
      [r * 0.62, r * 0.62],
      [-r * 0.55, -r * 0.7],
      [-r * 0.55, r * 0.7],
    ]) {
      c.moveTo(x > 0 ? r * 0.2 : -r * 0.2, 0);
      c.lineTo(x, y);
    }
    c.stroke();
    const body = new Path2D();
    body.ellipse(0, 0, r * 0.45, r * 0.24, 0, 0, TAU);
    fillPart(c, body, GREY, null);
    c.fillStyle = '#1b1c1e';
    c.beginPath();
    c.arc(r * 0.45, 0, r * 0.1, 0, TAU);
    c.fill();
    tag(c, a, -r * 0.1, 0);
  },
  spin: (c, a, ang) => {
    const r = a.r;
    (
      [
        [r * 0.62, -r * 0.62],
        [r * 0.62, r * 0.62],
        [-r * 0.55, -r * 0.7],
        [-r * 0.55, r * 0.7],
      ] as [number, number][]
    ).forEach(([x, y], i) => rotor(c, x, y, r * 0.38, ang + i));
  },
};

/** the interceptor: a bullet-shaped body on four small rotors */
const interceptor: Model = {
  hull: (c, a) => {
    const r = a.r;
    c.strokeStyle = FRAME;
    c.lineWidth = Math.max(1, r * 0.12);
    c.beginPath();
    c.moveTo(-r * 0.5, -r * 0.6);
    c.lineTo(-r * 0.5, r * 0.6);
    c.moveTo(r * 0.3, -r * 0.6);
    c.lineTo(r * 0.3, r * 0.6);
    c.stroke();
    const body = new Path2D();
    body.ellipse(0, 0, r * 0.75, r * 0.2, 0, 0, TAU);
    fillPart(c, body, '#4a4d50', null);
    c.fillStyle = '#c84a30';
    c.beginPath();
    c.arc(r * 0.72, 0, r * 0.1, 0, TAU);
    c.fill();
    tag(c, a, -r * 0.15, 0);
  },
  spin: (c, a, ang) => {
    const r = a.r;
    (
      [
        [-r * 0.5, -r * 0.6],
        [-r * 0.5, r * 0.6],
        [r * 0.3, -r * 0.6],
        [r * 0.3, r * 0.6],
      ] as [number, number][]
    ).forEach(([x, y], i) => rotor(c, x, y, r * 0.3, ang + i));
  },
};

/** the heavy bomber: six arms, big rotors, and a bomb slung under it while it has one */
const bomber: Model = {
  hull: (c, a) => {
    const r = a.r;
    c.strokeStyle = FRAME;
    c.lineWidth = Math.max(1.4, r * 0.12);
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * TAU + Math.PI / 6;
      c.moveTo(0, 0);
      c.lineTo(Math.cos(t) * r * 0.82, Math.sin(t) * r * 0.82);
    }
    c.stroke();
    const body = new Path2D();
    body.arc(0, 0, r * 0.32, 0, TAU);
    fillPart(c, body, DARK, null);
    tag(c, a, 0, 0);
  },
  live: (c, a) => {
    const r = a.r,
      bombs = a.u.bombs ?? a.u.def.bombs ?? 0;
    if (bombs > 0) {
      c.fillStyle = '#4f5a32';
      c.beginPath();
      c.ellipse(r * 0.05, 0, r * 0.3, r * 0.11, 0, 0, TAU);
      c.fill();
      c.fillStyle = '#2b2e1c';
      c.fillRect(-r * 0.3, -r * 0.14, r * 0.08, r * 0.28);
    }
  },
  // six rotors around the body, clear of the bomb under it
  spin: (c, a, ang) => {
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * TAU + Math.PI / 6;
      rotor(c, Math.cos(t) * a.r * 0.82, Math.sin(t) * a.r * 0.82, a.r * 0.36, ang + i);
    }
  },
};

// ---------------------------------------------------------------- fixed wings
/** a propeller spinning at x, its blade at `a` */
function prop(c: Ctx, x: number, rad: number, a: number) {
  c.fillStyle = 'rgba(200,204,206,0.25)';
  c.beginPath();
  c.ellipse(x, 0, rad * 0.25, rad, 0, 0, TAU);
  c.fill();
  const s = Math.sin(a);
  c.strokeStyle = 'rgba(30,32,34,0.7)';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(x, -rad * s);
  c.lineTo(x, rad * s);
  c.stroke();
}

/** the Liutyi: a high-wing plane with a tail and a propeller at the nose */
const liutyi: Model = {
  hull: (c, a) => {
    const r = a.r;
    const wing = new Path2D();
    wing.rect(-r * 0.05, -r * 1.05, r * 0.32, r * 2.1);
    fillPart(c, wing, '#5d6550', null);
    const tail = new Path2D();
    tail.rect(-r * 0.92, -r * 0.42, r * 0.18, r * 0.84);
    fillPart(c, tail, '#5d6550', null);
    const body = new Path2D();
    body.ellipse(0, 0, r * 0.95, r * 0.13, 0, 0, TAU);
    fillPart(c, body, '#6a7258', null);
    tag(c, a, r * 0.1, r * 0.6);
  },
  spin: (c, a, ang) => prop(c, a.r * 0.98, a.r * 0.32, ang),
};

/** the Lancet: a slim body with two crosses of wings, fore and aft */
const lancet: Model = {
  hull: (c, a) => {
    const r = a.r;
    c.strokeStyle = '#4c5148';
    c.lineWidth = Math.max(1.2, r * 0.14);
    c.beginPath();
    for (const x of [r * 0.35, -r * 0.55]) {
      c.moveTo(x - r * 0.3, -r * 0.55);
      c.lineTo(x + r * 0.3, r * 0.55);
      c.moveTo(x - r * 0.3, r * 0.55);
      c.lineTo(x + r * 0.3, -r * 0.55);
    }
    c.stroke();
    const body = new Path2D();
    body.ellipse(0, 0, r * 0.95, r * 0.13, 0, 0, TAU);
    fillPart(c, body, '#5a5f55', null);
    c.fillStyle = '#c84a30';
    c.beginPath();
    c.arc(r * 0.92, 0, r * 0.08, 0, TAU);
    c.fill();
    tag(c, a, -r * 0.1, 0);
  },
  spin: (c, a, ang) => prop(c, -a.r * 0.98, a.r * 0.22, ang),
};

/** a Geran: a delta wing with fins at the tips; a pusher propeller, or an engine pod on the jets */
function delta(colour: string, jet: boolean, scale = 1): Model {
  return {
    hull: (c, a) => {
      const r = a.r * scale;
      const w = new Path2D();
      w.moveTo(r * 0.95, 0);
      w.lineTo(-r * 0.7, -r * 0.95);
      w.lineTo(-r * 0.55, 0);
      w.lineTo(-r * 0.7, r * 0.95);
      w.closePath();
      fillPart(c, w, colour, null);
      // wingtip fins and the fuselage line
      c.strokeStyle = 'rgba(10,10,10,0.7)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(-r * 0.7, -r * 0.95);
      c.lineTo(-r * 0.45, -r * 0.95);
      c.moveTo(-r * 0.7, r * 0.95);
      c.lineTo(-r * 0.45, r * 0.95);
      c.moveTo(r * 0.9, 0);
      c.lineTo(-r * 0.6, 0);
      c.stroke();
      if (jet) {
        c.fillStyle = '#18191b';
        c.beginPath();
        c.ellipse(-r * 0.35, 0, r * 0.32, r * 0.13, 0, 0, TAU);
        c.fill();
      }
      tag(c, a, r * 0.1, 0);
    },
    live: jet
      ? (c, a) => {
          // the hot exhaust
          c.fillStyle = 'rgba(255,170,80,0.55)';
          c.beginPath();
          c.arc(-a.r * scale * 0.68, 0, a.r * scale * 0.09 * (1 + 0.3 * Math.sin(a.now / 40)), 0, TAU);
          c.fill();
        }
      : undefined,
    spin: jet ? undefined : (c, a, ang) => prop(c, -a.r * scale * 0.6, a.r * scale * 0.28, ang),
  };
}

/** the F-16 from above: a pointed nose, cropped delta wings with missiles at the tips, the tailplanes, one fin, and
 * the afterburner glowing at the tail */
const f16: Model = {
  hull: (c, a) => {
    const r = a.r;
    const wing = new Path2D();
    wing.moveTo(r * 0.35, -r * 0.12);
    wing.lineTo(-r * 0.25, -r * 0.86);
    wing.lineTo(-r * 0.42, -r * 0.86);
    wing.lineTo(-r * 0.4, -r * 0.12);
    wing.lineTo(-r * 0.4, r * 0.12);
    wing.lineTo(-r * 0.42, r * 0.86);
    wing.lineTo(-r * 0.25, r * 0.86);
    wing.lineTo(r * 0.35, r * 0.12);
    wing.closePath();
    fillPart(c, wing, '#7d858c', null);
    const tail = new Path2D();
    tail.moveTo(-r * 0.62, -r * 0.1);
    tail.lineTo(-r * 0.86, -r * 0.42);
    tail.lineTo(-r * 0.95, -r * 0.42);
    tail.lineTo(-r * 0.92, r * 0.42);
    tail.lineTo(-r * 0.86, r * 0.42);
    tail.lineTo(-r * 0.62, r * 0.1);
    tail.closePath();
    fillPart(c, tail, '#737b82', null);
    const body = new Path2D();
    body.moveTo(r * 1.05, 0);
    body.quadraticCurveTo(r * 0.7, -r * 0.13, r * 0.2, -r * 0.13);
    body.lineTo(-r * 0.95, -r * 0.09);
    body.lineTo(-r * 0.95, r * 0.09);
    body.lineTo(r * 0.2, r * 0.13);
    body.quadraticCurveTo(r * 0.7, r * 0.13, r * 1.05, 0);
    fillPart(c, body, '#8b939a', null);
    // the canopy, and missiles on the wingtips
    c.fillStyle = 'rgba(60,90,120,0.9)';
    c.beginPath();
    c.ellipse(r * 0.55, 0, r * 0.16, r * 0.06, 0, 0, TAU);
    c.fill();
    c.strokeStyle = '#e8e8e2';
    c.lineWidth = Math.max(0.8, r * 0.05);
    c.beginPath();
    c.moveTo(-r * 0.1, -r * 0.88);
    c.lineTo(-r * 0.5, -r * 0.88);
    c.moveTo(-r * 0.1, r * 0.88);
    c.lineTo(-r * 0.5, r * 0.88);
    c.stroke();
    tag(c, a, -r * 0.3, -r * 0.5);
  },
  live: (c, a) => {
    const r = a.r,
      f = 1 + 0.25 * Math.sin(a.now / 30);
    const gr = c.createRadialGradient(-r * 1.0, 0, 0, -r * 1.0, 0, r * 0.35 * f);
    gr.addColorStop(0, 'rgba(255,240,200,0.95)');
    gr.addColorStop(0.4, 'rgba(255,150,60,0.7)');
    gr.addColorStop(1, 'rgba(255,90,30,0)');
    c.fillStyle = gr;
    c.beginPath();
    c.arc(-r * 1.0, 0, r * 0.35 * f, 0, TAU);
    c.fill();
  },
};

addModels({
  f16,
  fpv: quad({ warhead: true }),
  fiberFpv: quad({ warhead: true, fiber: true }),
  mavic,
  interceptor,
  bomber,
  liutyi,
  lancet,
  geran: delta('#2e3133', false),
  geran3: delta('#25282a', true),
  geran5: delta('#1f2224', true),
  gerbera: delta('#cbc2aa', false, 0.92),
});

export type { Art };
