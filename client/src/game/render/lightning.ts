// Lightning in a night storm: when it flashes and how bright, worked out from the clock alone (no random source),
// so the picture is the same every time the same moment is drawn. Drawing and sound only.

/** a repeatable 0 to 1 from a number */
const h = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** seconds between chances of a strike, and the share of them that strike */
const EVERY = 7;
const CHANCE = 0.75;

export interface Strike {
  /** 0 to 1: how bright the flash is now */
  flash: number;
  /** the strike's number, the same while it lasts (-1 when nothing is flashing); a new number is a new strike */
  id: number;
  /** where the light comes from, a unit vector on the map (x east, y south) */
  dx: number;
  dy: number;
  /** seconds until its thunder is heard, longer for a far strike */
  thunderIn: number;
}

const out: Strike = { flash: 0, id: -1, dx: 1, dy: 0, thunderIn: 1 };

/** the lightning at time `t` (seconds); one object, refreshed in place */
export function lightningAt(t: number): Strike {
  const b = Math.floor(t / EVERY);
  out.flash = 0;
  out.id = -1;
  if (h(b) > CHANCE) return out;
  const local = t - b * EVERY - (1 + h(b + 0.37) * (EVERY - 3));
  if (local < 0 || local > 0.7) return out;
  // a sharp first stroke, a dark gap, then a brighter return stroke that fades
  const first = local < 0.06 ? 0.75 : 0,
    second = local > 0.12 ? Math.max(0, 1 - (local - 0.12) / 0.5) : 0;
  out.flash = Math.max(first, second * second);
  out.id = b;
  const a = h(b + 0.71) * Math.PI * 2;
  out.dx = Math.cos(a);
  out.dy = Math.sin(a);
  out.thunderIn = 0.6 + h(b + 0.9) * 2.6;
  return out;
}
