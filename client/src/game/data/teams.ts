// The two sides. Team numbers index every per-side array in the game: [Ukraine, Russia].
export const UA = 0;
export const RU = 1;
export type Team = 0 | 1;

export interface TeamLook {
  name: string;
  /** units, rings, minimap marks */
  color: string;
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
      stroke: '#ffd60a',
      dark: '#1f3d78',
      hud: '#3a86ff',
      roof: ['#2f5aa8', '#152d5a'],
    },
    {
      name: 'Russia',
      color: '#c1121f',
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
      stroke: '#ffffff',
      dark: '#1d4f73',
      hud: '#56b4e9',
      roof: ['#3d86b8', '#1a3f5c'],
    },
    {
      name: 'Russia',
      color: '#e69f00',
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
