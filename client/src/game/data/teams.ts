// The two sides. Team numbers index every per-side array in the game: [Ukraine, Russia].
export const UA = 0;
export const RU = 1;
export type Team = 0 | 1;

export interface TeamLook {
  name: string;
  /** units, rings, minimap marks */
  color: string;
  /** the ring and tint under a soldier, vehicle or drone in the field: lighter and fuller than `color`, so it reads
   * on dark ground and through smoke (GZ-68) */
  bright: string;
  /** outlines and the accent on a unit */
  stroke: string;
  dark: string;
  hud: string;
  /** a building's roof, lit side and shaded side */
  roof: [string, string];
}

/**
 * the side colours. `standard` is blue against red; `colourblind` is sky blue against orange (from the Okabe-Ito set),
 * which stays apart for red-green and blue-yellow colour blindness alike. Only drawing reads these, never the rules.
 */
export const PALETTES: Record<'standard' | 'colourblind', [TeamLook, TeamLook]> = {
  standard: [
    {
      name: 'Ukraine',
      color: '#3a86ff',
      bright: '#5aa2ff',
      stroke: '#ffd60a',
      dark: '#1f3d78',
      hud: '#3a86ff',
      roof: ['#2f5aa8', '#152d5a'],
    },
    {
      name: 'Russia',
      color: '#c1121f',
      bright: '#ff3644',
      stroke: '#2e2e2e',
      dark: '#5a1418',
      hud: '#c1121f',
      roof: ['#80232a', '#3c0c10'],
    },
  ],
  colourblind: [
    {
      name: 'Ukraine',
      color: '#56b4e9',
      bright: '#7fd0ff',
      stroke: '#ffffff',
      dark: '#1d4f73',
      hud: '#56b4e9',
      roof: ['#3d86b8', '#1a3f5c'],
    },
    {
      name: 'Russia',
      color: '#e69f00',
      bright: '#ffb424',
      stroke: '#1a1a1a',
      dark: '#7a4a00',
      hud: '#e69f00',
      roof: ['#b07a12', '#5a3d05'],
    },
  ],
};
export type PaletteName = keyof typeof PALETTES;

/** the colours in use: the standard palette until the player's setting changes it (setPalette) */
export const TEAMS: [TeamLook, TeamLook] = [{ ...PALETTES.standard[0] }, { ...PALETTES.standard[1] }];

/** switch the side colours in place, so everything holding TEAMS sees the change on its next frame */
export function setPalette(name: PaletteName) {
  const p = PALETTES[name] || PALETTES.standard;
  Object.assign(TEAMS[0], p[0]);
  Object.assign(TEAMS[1], p[1]);
}

/** how the other player of your own side is drawn: their selection ring, name, routes and markers */
export const MATE_COLOR = '#e08bff';

/**
 * how the troops stand out (GZ-68): the side's ring under each soldier, vehicle and drone, the tint of the side's
 * colour on the ground inside it, and how much richer their camouflage, helmets and kit are painted than the drab
 * colours they started from (`saturate` scales the colour's saturation, `lighten` its lightness)
 */
export const TROOP_LOOK = {
  ring: { alpha: 0.95, width: 2.2 },
  vehicleRing: { alpha: 0.9, width: 2.4 },
  airRing: { alpha: 0.8, width: 1.6 },
  tint: 0.16,
  saturate: 1.45,
  lighten: 1.1,
  /** the side's tape on a soldier's arm: Ukraine's yellow, Russia's red */
  tape: ['#ffdc1f', '#ff2f3d'],
};

/** a colour (#rrggbb) richer by TROOP_LOOK: its saturation and lightness scaled in HSL */
export function vivid(hex: string, sat = TROOP_LOOK.saturate, light = TROOP_LOOK.lighten): string {
  const n = parseInt(hex.slice(1), 16),
    r = ((n >> 16) & 255) / 255,
    g = ((n >> 8) & 255) / 255,
    b = (n & 255) / 255,
    max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    l = (max + min) / 2,
    d = max - min;
  let h = 0,
    s = 0;
  if (d > 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  }
  const S = Math.min(1, s * sat),
    L = Math.min(0.92, l * light),
    C = (1 - Math.abs(2 * L - 1)) * S,
    X = C * (1 - Math.abs((h % 2) - 1)),
    m = L - C / 2,
    [R, G, B] = h < 1 ? [C, X, 0] : h < 2 ? [X, C, 0] : h < 3 ? [0, C, X] : h < 4 ? [0, X, C] : h < 5 ? [X, 0, C] : [C, 0, X];
  const to = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return '#' + to(R) + to(G) + to(B);
}
