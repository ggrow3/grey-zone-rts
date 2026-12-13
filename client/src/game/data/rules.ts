// The tuning numbers of the simulation, grouped by what they govern.

// ---- people and drone operators
/** drones per person by automation tier (0 to 3) for small and large aircraft */
export const AUTO_SMALL = [1, 2, 4, 8];
export const AUTO_LARGE = [1, 1, 2, 4];
/** drone operators a squad can hold, and drones each operator flies (doubled by Drone swarm control) */
export const OPS_MAX = 4;
export const DRONES_PER_OP = 3;
/** a battery drone that lands beside an infantry squad swaps its battery in this fraction of the time the works takes */
export const SQUAD_SWAP = 0.5;
/** squad callsigns, handed out in order per side; a lost squad is named in the log */
export const CALLSIGNS: [string[], string[]] = [
  [
    'Sokil',
    'Vovk',
    'Berkut',
    'Bober',
    'Kit',
    'Lys',
    'Kazhan',
    'Yastrub',
    'Ryś',
    'Tur',
    'Zubr',
    'Orel',
    'Kruk',
    'Sova',
    'Vedmid',
    'Kabán',
  ],
  [
    'Volk',
    'Medved',
    'Sokol',
    'Bars',
    'Tigr',
    'Orel',
    'Yastreb',
    'Ryś',
    'Zubr',
    'Voron',
    'Filin',
    'Lis',
    'Kaban',
    'Lebed',
    'Beluga',
    'Kit',
  ],
];

// ---- swarms and formations
export const FORMATIONS = ['wedge', 'line', 'column', 'ring'] as const;
export type FormationType = (typeof FORMATIONS)[number];
/** largest swarm by automation tier */
export const SWARM_CAP = [6, 12, 24, 48];

// ---- economy
/** what a captured ration truck is worth, and seconds between trucks from a town or a site */
export const TRUCK_LOAD = 40;
export const TRUCK_PERIOD = 40;
/**
 * a held town fills its warehouse at `rate` funds a second, rising by `bonus` over `ripen` seconds of unbroken
 * holding, up to `cap`; a cash truck leaves for the headquarters with the lot every TRUCK_PERIOD once `minLoad`
 * is in (the first `firstTruck` seconds after the town is taken, a short `retry` when there is too little);
 * whoever takes the town loots the `loot` share on the spot
 */
export const TOWN = { rate: 2, bonus: 1.5, ripen: 180, cap: 400, minLoad: 40, loot: 0.5, firstTruck: 20, retry: 5 };
/**
 * a destroyed ground vehicle or gun that cost `minCost` or more leaves a wreck worth the `frac` share of its
 * cost; a squad or robot within `reach` collects it; it rusts away after `ttl` seconds
 */
export const SALVAGE = { frac: 0.25, minCost: 300, reach: 34, ttl: 120 };
/** a derrick beside a held gas site multiplies its pay; a silo beside a held wheat field multiplies its grain */
export const SITE_BOOST = { gasYield: 1.5, grain: 2 };
/** funds per second from a gas site (the Belgorod depot pays 2.4 times this) */
export const GAS_YIELD = 5;
/** supplies: what squads eat and vehicles burn, where it comes from, and how it gets to them */
export const FOOD = {
  /** supplies a squad carries; it eats `eat` a second, so a full squad lasts five minutes in the field */
  rations: 100,
  eat: 1 / 3,
  /** the headquarters stock at the start, and what its kitchens add a second, for Ukraine and for Russia: Russia's
   * army is fed by rail from its own interior, so its stock starts bigger and fills faster */
  start: [300, 450] as [number, number],
  kitchens: [1.8, 2.5] as [number, number],
  /** supplies a grain or oil truck brings from a wheat field or gas site (one every grainPeriod seconds), and a supply truck carries to a town */
  grainLoad: 100,
  grainPeriod: 40,
  truckLoad: 100,
  /** the most supplies a town's stores hold; trucks only bring what fits */
  townCap: 300,
  /** how fast a squad restocks, and how close it must be to the headquarters, or to a town's ring, to eat */
  resupply: 25,
  hqRange: 300,
  townRange: 120,
  /** fire and speed of a squad whose supplies have run out */
  hungryFire: 0.6,
  hungrySpeed: 0.8,
};
/** supplies also run the vehicles and the guns: a vehicle's meter drains as it drives (a little standing still) and
 * refills where a squad's does; an empty vehicle crawls; every shell and bomb is paid from the headquarters stock */
/** trade: supplies sold and bought in lots for funds, and the technology exchange (Ukraine with NATO, Russia with
 * its partners) */
export const TRADE = {
  /** supplies in a lot, and the funds a lot fetches at rest */
  lot: 50,
  base: 60,
  /** buying a lot costs this many times what selling one pays */
  spread: 1.5,
  /** each sale lowers the next price by this share, each purchase raises it; prices stay within min and max */
  step: 0.1,
  min: 20,
  max: 200,
  /** seconds over which prices drift back toward the resting price */
  recover: 120,
  /** a licence pays this share of an item's cost; buying an item outright costs this many times its cost */
  licence: 0.5,
  premium: 1.5,
  /** support a licence sold adds for Ukraine, and the support Ukraine needs to buy */
  licenceSupport: 3,
  supportMin: 50,
  /** items on offer at a time, and seconds before the list turns over */
  offers: 3,
  offerPeriod: 180,
  /** what each side's partners sell, in the order the offer list walks through them */
  pools: [
    ['aaRange', 'thermal', 'atKits', 'samNet', 'cages', 'freqHop', 'smoke', 'launchRail', 'medevac'],
    ['relay', 'aaKits', 'freqHop', 'auto2', 'cages', 'launchRail', 'engineers', 'thermal', 'logistics'],
  ] as string[][],
};

/** high and low ground: the map is three levels (0 low ground by the water, 1 ground, 2 high ground on the hills),
 * held on a grid of `cell`-wide squares. A hill between two points blocks the line of sight unless one of them is on
 * high ground or in the air. High ground sees and shoots farther and aims better downhill; climbing off the road onto
 * a hill is slow; low ground sees less far */
export const HEIGHT = {
  cell: 40,
  /** how close to a river or a reservoir shore the ground is low */
  lowR: 90,
  /** sight from high ground and from low ground, as a share of the usual */
  sightHigh: 1.3,
  sightLow: 0.85,
  /** direct fire from high ground reaches this much farther (the aim up and down hill is in ACCURACY) */
  rangeHigh: 1.15,
  /** a ground unit off the road with higher ground one square ahead moves at this share of its speed */
  climb: 0.8,
  /** the level an airborne drone counts as: above every hill */
  air: 3,
};

/** direct fire at something on the ground hits by chance: the chance to hit a unit falls from `near` within half the
 * weapon's reach to `far` at its full reach, plus the weapon's own `aim` (units.ts); firing from a hill at something
 * off it adds `slope`, firing up at a hill takes it away; a target on the move takes `moving` off; each veteran rank
 * adds `rank`. A building is hit `struct` of the time.
 * The chance stays between `min` and `max`. A miss with a blast round lands up to `scatter` off the target */
export const ACCURACY = {
  near: 0.85,
  far: 0.6,
  slope: 0.15,
  moving: 0.1,
  rank: 0.03,
  struct: 0.95,
  min: 0.1,
  max: 0.97,
  scatter: 45,
  /** a gun that can hurt its own side holds fire on a target with its own troops this close to it, unless ordered */
  checkFire: 20,
  /** seconds between friendly-fire warnings */
  warnEvery: 12,
};

/** woods stop every vehicle: only squads walk through them. A vehicle may drive the road through a wood (`roadW` either
 * side of its middle) and any lane a tank has ploughed. A tank in Plow posture goes through at `plowSpeed` of its speed
 * (everywhere, not only in the woods), flattening the trees `fellPad` beyond its sides into a lane that stays for the
 * rest of the game, in squares of `fellCell` */
export const WOODS = {
  plowSpeed: 0.55,
  roadW: 28,
  fellCell: 10,
  fellPad: 4,
  /** how far ahead a vehicle looks for woods to steer round */
  look: 70,
};

export const SUPPLY = {
  vehicleMax: 100,
  driveUse: 0.4,
  idleUse: 0.04,
  emptySpeed: 0.35,
  perShell: 3,
  perBomb: 10,
};
/** the grid: sources and consumers link when their edges are within linkR (a pylon reaches pylonR); one point of spare supply charges one battery drone */
export const POWER = {
  linkR: 150,
  pylonR: 190,
  hq: 30,
  substation: 60,
  plant: 90,
  generator: 20,
};

// ---- building
/** how far from the headquarters, and from a held town, a side may build */
export const BUILD_RADIUS = 500;
export const TOWN_BUILD_RADIUS = 200;
/** nets laid along a road by one Road net tunnel order: how many, how far apart, how close to a road the click must be */
export const NET_LINE = {
  count: 5,
  spacing: 150,
  snap: 70,
  /** the share of a drone's damage a net or net tunnel takes: steel cable shrugs off warheads, shells and tank rounds bring it down */
  droneDamage: 0.25,
};
/** what an anti-drone net does to the drones it can catch (`netted`): how often it catches one that flies into it (a
 * unit's own `netCatch` overrides: the Lancet, bigger and faster, tears through more often), and how hard the warhead
 * of one that gets through hits what stands under the net (the cable sets it off early, above its target) */
export const NET = {
  catch: 0.95,
  warheadUnder: 0.5,
};
/** what an emitting jammer does to the enemy radio drones (`jammable`) inside its bubble: the hp a second they lose
 * (halved by Frequency hopping), the share of their speed they keep while jammed (the pilot's video breaks up and the
 * drone drifts), and how hard a jammed kamikaze's warhead hits (it strikes blind, off its aim) */
export const JAM = {
  dps: 50,
  slow: 0.6,
  blind: 0.5,
};
/** snow on the ground, in centimetres: how it builds, melts, slows what moves, and holds tracks */
export const SNOW = {
  /** the deepest it lies, and how much falls a second while it snows (so two and a half minutes to the limit) */
  max: 30,
  fall: 0.2,
  /** what melts a second on a clear day, and in rain; fog melts half the clear rate, night nothing, winter halves all */
  melt: 0.04,
  meltRain: 0.15,
  /** what lies on the ground when a winter game starts */
  winterStart: 12,
  /** the depth at which both sides are told it lies deep */
  deep: 10,
  /** the share of its speed a unit loses off the roads at full depth */
  slow: 0.4,
  /** how much of that loss applies on a road, and to a tracked vehicle */
  roadShare: 0.35,
  trackedShare: 0.5,
  /** the depth that holds a vehicle's track, the distance between track points, and the fresh snow that fills one in */
  trackMin: 2,
  trackStep: 16,
  cover: 5,
  maxTracks: 2500,
};
/** mud: rain soaks the low ground by the rivers, and wheels that leave the road there slow down and may bog */
export const MUD = {
  /** seconds of rain that soak the ground through, and seconds without rain that dry it out */
  soak: 60,
  dry: 150,
  /** how wet (0 to 1) the ground must be before it is mud */
  soft: 0.3,
  /** how near a river or a reservoir counts as low ground */
  lowR: 90,
  /** the share of its speed a wheeled vehicle loses in mud when the ground is soaked through */
  slow: 0.5,
  /** the chance each second, on soaked ground, that a wheeled vehicle driving through mud bogs down */
  bogChance: 0.04,
  /** how long a bogged vehicle sits, and how long after that it cannot bog again */
  bogMin: 8,
  bogMax: 20,
  safe: 12,
  /** seconds between checks of where each vehicle stands */
  every: 0.5,
};
/** repair crews: a truck from the headquarters mends damaged nets and pylons; nothing else does */
export const REPAIR = {
  /** seconds between crews leaving, and how much a crew mends a second while parked at the break */
  period: 25,
  rate: 30,
};
/** factory hotkeys, in the order of the building's `produces` list */
export const HOTKEYS = ['Z', 'X', 'C', 'V', 'B', 'H', 'J', 'U', 'I'];

// ---- combat
/** cover: fire bonus given, damage taken, damage taken from drones, and how close an enemy must be to spot a unit in it (0 = seen from anywhere) */
export const COVER: Record<string, { give: number; take: number; drone: number; spot: number }> = {
  trench: {
    give: 1.1,
    take: 0.55,
    drone: 0.25,
    spot: 110,
  },
  forest: {
    give: 1.5,
    take: 0.6,
    drone: 0.35,
    spot: 140,
  },
  urban: {
    give: 1.2,
    take: 0.75,
    drone: 0.45,
    spot: 220,
  },
  open: {
    give: 1,
    take: 1.3,
    drone: 1.45,
    spot: 0,
  },
};
/** extra protection from drones for a trench dug inside a wood (multiplies the trench figure): a bunker under the
 * trees is all but proof against drones; tank rounds and grenades still reach it */
export const TRENCH_IN_FOREST = 0.12;

/** squads inside buildings: the share of harm they take (from drones, from a tank's gun, from blasts and grenades,
 * and from anything else), how much farther they shoot from the windows, how many squads a small and a big
 * building hold, how close a squad must come to get in, and what a building coming down does to those inside */
export const GARRISON = {
  drone: 0.1,
  tank: 0.6,
  heavy: 0.6,
  take: 0.35,
  range: 1.15,
  small: 2,
  big: 3,
  reach: 24,
  collapse: 30,
};

/** Ukraine's fighter deal with NATO: credit a drone earns per point of its cost, credit a lot of supplies earns,
 * the drone technology whose licence also earns credit (as much as it pays), the credit an F-16 takes, how far in front
 * of the headquarters it first patrols, the radius it circles at, and the support lost when one is shot down */
export const NATO = {
  droneRate: 1.5,
  supplyCredit: 90,
  droneTech: ['relay', 'auto2', 'auto3', 'freqHop', 'launchRail', 'thermal'],
  f16Credit: 450,
  stationAhead: 300,
  orbitR: 140,
  lossSupport: 8,
};

/** what a unit's death leaves: a fireball of this radius, and what follows it. Drawing and sound only */
export type BlastExtra =
  'dust' | 'pop' | 'fuel' | 'cookoff' | 'missiles' | 'shells' | 'tank' | 'rockets' | 'air' | 'plain';
export const BLAST: Record<string, { r: number; extra: BlastExtra }> = {
  infantry: { r: 0, extra: 'dust' },
  sniper: { r: 0, extra: 'dust' },
  dprk: { r: 0, extra: 'dust' },
  merc: { r: 0, extra: 'dust' },
  defector: { r: 0, extra: 'dust' },
  moto: { r: 10, extra: 'fuel' },
  mavic: { r: 5, extra: 'pop' },
  interceptor: { r: 6, extra: 'pop' },
  gerbera: { r: 8, extra: 'pop' },
  fpv: { r: 8, extra: 'pop' },
  fiberFpv: { r: 8, extra: 'pop' },
  relay: { r: 8, extra: 'pop' },
  ugv: { r: 12, extra: 'plain' },
  civcar: { r: 12, extra: 'fuel' },
  jammer: { r: 14, extra: 'plain' },
  truck: { r: 16, extra: 'fuel' },
  repairTruck: { r: 16, extra: 'fuel' },
  lancet: { r: 16, extra: 'air' },
  bomber: { r: 20, extra: 'air' },
  ifv: { r: 24, extra: 'cookoff' },
  aa: { r: 26, extra: 'missiles' },
  liutyi: { r: 26, extra: 'air' },
  geran: { r: 28, extra: 'air' },
  geran3: { r: 30, extra: 'air' },
  geran5: { r: 32, extra: 'air' },
  howitzer: { r: 30, extra: 'shells' },
  tank: { r: 34, extra: 'tank' },
  mlrs: { r: 36, extra: 'rockets' },
  f16: { r: 44, extra: 'air' },
};
/** the blast a unit of this type makes when destroyed; types not in the table go by their size */
export function blastOf(type: string, r: number, air: boolean): { r: number; extra: BlastExtra } {
  return BLAST[type] || (air ? { r: 10, extra: 'pop' } : { r: r + 8, extra: 'plain' });
}

/** hand grenades: two a squad, thrown at a vehicle, a dug-in or sheltered enemy squad, or a building within `range`;
 * a blast that ignores cover and does well against armour and walls; one comes back every `refill` seconds near the
 * headquarters or a stocked town, for `cost` supplies */
export const GRENADE = {
  carry: 2,
  range: 55,
  dmg: 48,
  splash: 22,
  vsVehicle: 1.9,
  vsStruct: 1.7,
  cool: 4,
  refill: 20,
  cost: 5,
  speed: 110,
};
/** drones are small and agile: extra evasion against fire from other drones */
export const AIR_VS_AIR_EVADE = 0.25;
/** seconds a squad stands still to dig a trench */
export const DIG_TIME = 5;
/**
 * a hunting drone with nothing to strike looks for a target every `every` ticks, not every tick: 15 times a second,
 * each drone on its own tick by its id. Looking means weighing every unit on the map, and with hundreds of drones in
 * the sky it was half the simulation's time (GZ-67); a target is found at most 50 ms later than before
 */
export const SEEK = { every: 4 };
/** the kill zone: troops and trucks in the open under the eye of an armed enemy drone bleed this many hp a second */
export const KILLZONE = {
  troop: 1.5,
  truck: 2.2,
  tick: 0.5,
};
/** a human on the sticks (Y): the drone flies toward the cursor; it dodges more, hits harder, and flies faster while piloted */
export const PILOT = {
  evade: 0.15,
  dmg: 1.2,
  speed: 1.15,
  hold: 0.45,
  ambushReach: 220,
  guardReach: 170,
};

// ---- strikes from beyond the map
/** glide bombs for both sides, ballistic missiles for Russia, deep strikes for Ukraine */
export const STRIKES = {
  kab: {
    cost: [500, 350],
    cooldown: [90, 40],
    warn: 6,
    dmg: 700,
    splash: 80,
    intercept: 0.35,
    interceptUp: 0.65,
    label: ['Glide bomb strike (F-16)', 'Glide bomb strike (KAB-500)'],
  },
  missile: {
    cost: 800,
    cooldown: 120,
    warn: 8,
    dmg: 900,
    splash: 60,
    intercept: 0.3,
    interceptUp: 0.6,
  },
  deep: {
    cost: 600,
    cooldown: 60,
    delay: 20,
    chance: 0.6,
    burn: 240,
    incomeMul: 0.85,
  },
};
/** the Russian Geran wave command */
export const WAVE_COST = 600;
export const WAVE_COOLDOWN = 90;

// ---- score and goals
/** points for a capture, and taken away for civilian harm */
export const SCORE = {
  capture: 25,
  civSite: -30,
  civCar: -10,
};
/** optional skirmish goals, one at a time per side, drawn from this pool; timed goals count seconds */
export interface MissionDef {
  text: string;
  goal: number;
  reward: number;
  timed?: boolean;
}
export const MISSIONS: Record<string, MissionDef> = {
  holdWheat: {
    text: 'Hold a wheat field for five minutes',
    goal: 300,
    reward: 300,
    timed: true,
  },
  pipeline: {
    text: 'Keep your pipeline whole for ten minutes',
    goal: 600,
    reward: 400,
    timed: true,
  },
  shootDown: {
    text: 'Shoot down three enemy drones',
    goal: 3,
    reward: 200,
  },
  killGun: {
    text: 'Destroy an enemy gun or air defense vehicle',
    goal: 1,
    reward: 250,
  },
  capture: {
    text: 'Capture a town',
    goal: 1,
    reward: 200,
  },
  trucks: {
    text: 'Bring five truck loads home',
    goal: 5,
    reward: 150,
  },
  salvage: {
    text: 'Collect three wrecks',
    goal: 3,
    reward: 200,
  },
};
export const MISSION_SCORE = 20;

// ---- skirmish starting conditions (the `start` option of a Game)
export const STARTS: Record<string, { label: string; desc: string }> = {
  front: {
    label: 'Front',
    desc: 'Start lean, draft doctrines, keep your roads open',
  },
  standard: {
    label: 'Standard',
    desc: 'Clear morning, both sides building up',
  },
  night: {
    label: 'Night start',
    desc: 'Darkness for the first three minutes: ground units see 60%, the enemy moves',
  },
  winter: {
    label: 'Winter start',
    desc: 'Snow from the first second and 12 cm already lying: quadcopters grounded, slow going off the roads, tracks in the snow, and more to come',
  },
  rush: {
    label: 'Russia attacks first',
    desc: 'The Belgorod group is already moving: an assault in the first minute and a fatter Russian purse',
  },
  quick: {
    label: 'Short battle',
    desc: 'Both sides start with 500 more funds, and holding every town wins after 90 seconds instead of three minutes',
  },
};

/** the skirmish's weather (the `weather` option of a Game): fronts that come and go, or one kind all battle (GZ-61) */
export const WEATHER_CHOICES: Record<string, { label: string; desc: string }> = {
  changing: { label: 'Changing', desc: 'Fronts roll in and clear, announced 30 seconds ahead' },
  clear: { label: 'Clear', desc: 'Clear skies all battle: drones fly and see their best' },
  rain: { label: 'Rain', desc: 'Rain all battle: small quads half blind, mud on the low ground' },
  fog: { label: 'Fog', desc: 'Fog all battle: everyone sees less, drones far less' },
  snow: { label: 'Snow', desc: 'Snow all battle: quadcopters grounded, snow piling up' },
};

/** the short battle start (Quick battle on the home page): extra funds for both sides and a shorter hold to win */
export const QUICK = {
  funds: 500,
  holdToWin: 90,
};

// ---- bridges
/**
 * a road or rail bridge has `hp`; a shell of `minShell` damage or more landing within `hitR` takes its damage off,
 * a glide bomb or missile within `strikeR` brings it down outright. A fallen bridge within `reach` of a
 * headquarters or a held town, with no enemy ground unit within `enemyNear`, is rebuilt after `repair` seconds.
 * A pontoon bridge goes within `pontoonRiver` of a river, near a base, a town or a squad within `pontoonTroop`.
 */
export const BRIDGE = {
  hp: 600,
  hitR: 30,
  strikeR: 60,
  minShell: 50,
  repair: 60,
  reach: 600,
  enemyNear: 250,
  pontoonRiver: 40,
  pontoonTroop: 250,
  /** a squad builds a pontoon on a river within `squadReach` of it, working `squadTime` seconds before it goes in */
  squadReach: 90,
  squadTime: 8,
};

// ---- minefields
/**
 * a field costs `cost` and holds `charges`; a squad lays one in `layTime` seconds, a bomber drone one every
 * `bomberCooldown`; a side keeps `cap` at most, `apart` from each other. A ground unit of the other side that
 * enters loses `vehicle` or `squad` health to one charge (a vehicle is also halted for `halt` seconds) and is
 * safe from the next for `again` seconds. It is found by a squad within `findSquad`, a robot within `findRobot`
 * or a recon drone flying low within `findDrone`; a robot inside lifts a charge every `clearEvery` seconds.
 */
export const MINE = {
  cost: 150,
  charges: 4,
  layTime: 8,
  bomberCooldown: 30,
  cap: 12,
  apart: 70,
  vehicle: 140,
  squad: 45,
  halt: 4,
  again: 2,
  findSquad: 40,
  findRobot: 90,
  findDrone: 150,
  clearEvery: 2,
};

// ---- smoke
/**
 * a howitzer's smoke round makes a cloud of radius `r` for `life` seconds. A ground unit inside is seen only
 * from within `seenWithin` and sees `sightMul` of its usual distance; a point inside counts as unobserved.
 */
export const SMOKE = { r: 110, life: 30, seenWithin: 60, sightMul: 0.4 };

// ---- squads riding in vehicles
/** how near a squad must come to board, and the share of its full health it loses when its vehicle is destroyed */
export const TRANSPORT = { reach: 16, spillLoss: 0.4 };

// ---- recon
/** a recon drone of a side with Launch rails flies long range: it sees this far, and this much farther from its squad */
export const LONG_RECON = { vision: 450, link: 450 };

// ---- standing orders
/** follow and guard: how close a unit keeps to what it follows, and how far it may go after an enemy before turning back */
export const ESCORT = { keep: 60, leash: 220 };

// ---- two players sharing one side
/** points of interest: how many each player may have out, and how long one stays (seconds), untaken and taken */
export const POI = {
  perSeat: 6,
  life: 120,
  takenLife: 15,
  /** the most ids one selection may hold */
  claimMax: 400,
};
export const POI_KINDS: { key: 'attack' | 'defend' | 'go' | 'build' | 'watch'; label: string }[] = [
  { key: 'attack', label: 'Attack' },
  { key: 'defend', label: 'Defend' },
  { key: 'go', label: 'Go here' },
  { key: 'build', label: 'Build here' },
  { key: 'watch', label: 'Watch' },
];
