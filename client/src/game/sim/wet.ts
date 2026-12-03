// Wet weather. Rain hits drones hard, but not all alike: what it does depends on how a drone is built and what it is
// for. Small radio quads suffer most: water beads on the camera, soaks the radio link and drains the battery, and
// the wind pushes them about. A fiber-optic FPV has no radio to soak, so only its camera blurs. A heavy bomber
// hexacopter is sealed and flies by thermal sight. The Lancet's optical seeker blurs. The long-range fixed wings
// (Liutyi, Geran, Gerbera, the jets) fly to fixed coordinates by satellite and inertial navigation, so rain does
// not stop them, and neither does it bother a fighter.
//
// Rain and snow also put fires out: burning wheat fields and depots go out quickly, a wet field does not catch,
// wrecks burn only a short while, and a building hit hard smoulders instead of burning.
import type { Game } from './game';
import type { UnitDef } from '../data';

/** what rain does to one kind of drone: multipliers on sight, hunting radius, speed and battery drain, and evasion lost */
export interface RainEffect {
  sight: number;
  hunt: number;
  speed: number;
  drain: number;
  evade: number;
  /** a few words for the manual */
  why: string;
}

/** small radio quads, and any drone not listed below */
const QUAD: RainEffect = {
  sight: 0.55,
  hunt: 0.6,
  speed: 0.85,
  drain: 1.6,
  evade: 0.12,
  why: 'water on the camera, a soaked radio link, wind and a draining battery',
};
const UNHURT: RainEffect = {
  sight: 1,
  hunt: 1,
  speed: 1,
  drain: 1,
  evade: 0,
  why: 'flies to fixed coordinates by satellite and inertial navigation',
};

/** what rain does to each drone, by type */
export const RAIN_AIR: Record<string, RainEffect> = {
  fpv: QUAD,
  mavic: { ...QUAD, sight: 0.5, evade: 0.15, why: 'its whole job is seeing, and water beads on the camera' },
  interceptor: { ...QUAD, why: 'it must see other drones to catch them, through water on the lens' },
  fiberFpv: {
    sight: 0.75,
    hunt: 0.8,
    speed: 0.9,
    drain: 1.3,
    evade: 0.05,
    why: 'no radio link to soak: only the camera blurs',
  },
  bomber: {
    sight: 0.8,
    hunt: 0.85,
    speed: 0.95,
    drain: 1.25,
    evade: 0.05,
    why: 'a sealed heavy hexacopter that flies by thermal sight',
  },
  lancet: { sight: 0.75, hunt: 0.7, speed: 0.95, drain: 1.2, evade: 0, why: 'its optical seeker blurs in the rain' },
  liutyi: UNHURT,
  geran: UNHURT,
  geran3: UNHURT,
  geran5: UNHURT,
  gerbera: UNHURT,
  f16: { ...UNHURT, why: 'a jet fighter with radar' },
};

/** what rain does to this drone now: nothing outside rain, and nothing to anything on the ground */
export function rainOn(g: Game, type: string, def: UnitDef): RainEffect | null {
  if (g.weather.kind !== 'rain' || !def.air) return null;
  return RAIN_AIR[type] || QUAD;
}

/** fires in the wet */
export const WET = {
  /** a burning field or depot goes out this many times faster in rain or snow (60 s of fire becomes 10) */
  douse: 6,
  /** a wreck burns this many seconds in rain or snow, instead of 20 */
  wreckBurn: 6,
  /** a wreck burns this long in dry weather */
  wreckBurnDry: 20,
};

/** raining or snowing */
export function wet(g: Game): boolean {
  return g.weather.kind === 'rain' || g.weather.kind === 'snow';
}

/** a wreck is still burning: 20 seconds in dry weather, 6 in rain or snow */
export function wreckBurning(g: Game, w: { t: number }): boolean {
  return w.t < (wet(g) ? WET.wreckBurn : WET.wreckBurnDry);
}

/** a building hit hard burns with flames in dry weather; in rain or snow it only smoulders */
export function buildingFlames(g: Game): boolean {
  return !wet(g);
}
