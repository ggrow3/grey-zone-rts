// Buildings: the ones a side builds or starts with, and the civilian sites of the two nations.

export interface StructDef {
  label: string;
  hp: number;
  /** footprint radius in pixels */
  r: number;
  cost: number;
  /** seconds to build; 0 = placed at the start */
  time: number;
  vision: number;
  /** unit keys this factory can build, in the order of the hotkeys Z X C V B H J U I (at most nine) */
  produces?: string[];
  /** power drawn from the grid it stands on; a building with demand runs at the grid's supply-to-demand ratio */
  demand?: number;
  /** power fed into the grid it stands on */
  power?: number;
  /** a pylon: conducts farther than a building and needs no headquarters or town nearby */
  pylon?: boolean;
  /** jamming radius */
  jam?: number;
  /** anti-drone net radius */
  netR?: number;
  /** placed as a chain of nets along the nearest road */
  tunnel?: boolean;
  /** heals troops within this radius, at healRate of their hp per second */
  heal?: number;
  healRate?: number;
  /** built beside a resource site you hold: a derrick on gas, a silo on wheat */
  site?: 'gas' | 'wheat';
  /** a trench: dug by troops, never bought */
  trench?: boolean;
  /** a minefield: laid by squads and bomber drones, hidden from the other side until found */
  mine?: boolean;
  /** a pontoon bridge: built on a river, it lets ground units of both sides cross there */
  bridge?: boolean;
  range?: number;
}

export const STRUCTS: Record<string, StructDef> = {
  hq: {
    label: 'Headquarters',
    hp: 2000,
    r: 38,
    cost: 0,
    time: 0,
    vision: 260,
    power: 30,
  },
  barracks: {
    label: 'Barracks',
    hp: 480,
    r: 26,
    cost: 500,
    time: 12,
    vision: 180,
    produces: ['infantry', 'moto', 'merc', 'dprk', 'sniper'],
    demand: 5,
  },
  droneWorks: {
    label: 'Drone works',
    hp: 520,
    r: 28,
    cost: 700,
    time: 14,
    vision: 180,
    produces: ['fpv', 'fiberFpv', 'mavic', 'interceptor', 'bomber', 'liutyi', 'lancet'],
    demand: 10,
  },
  armorPlant: {
    label: 'Armor plant',
    hp: 700,
    r: 32,
    cost: 1000,
    time: 18,
    vision: 180,
    produces: ['tank', 'ifv', 'aa', 'jammer', 'ugv', 'relay'],
    demand: 8,
  },
  artyDepot: {
    label: 'Artillery depot',
    hp: 520,
    r: 28,
    cost: 900,
    time: 16,
    vision: 180,
    produces: ['howitzer', 'mlrs'],
    demand: 6,
  },
  radar: {
    label: 'Radar post',
    hp: 340,
    r: 18,
    cost: 300,
    time: 8,
    vision: 380,
    demand: 4,
  },
  net: {
    label: 'Anti-drone net',
    hp: 220,
    r: 14,
    cost: 250,
    time: 8,
    vision: 80,
    netR: 95,
  },
  netLine: {
    label: 'Road net tunnel',
    hp: 220,
    r: 14,
    cost: 600,
    time: 8,
    vision: 80,
    netR: 95,
    tunnel: true,
  },
  pump: {
    label: 'Pumping station',
    hp: 260,
    r: 14,
    cost: 400,
    time: 10,
    vision: 120,
  },
  aidPost: {
    label: 'Field hospital',
    hp: 210,
    r: 14,
    cost: 350,
    time: 8,
    vision: 100,
    demand: 3,
    heal: 110,
    healRate: 0.04,
  },
  generator: {
    label: 'Generator set',
    hp: 170,
    r: 12,
    cost: 300,
    time: 8,
    vision: 60,
    power: 20,
  },
  powerPlant: {
    label: 'Power plant',
    hp: 450,
    r: 26,
    cost: 900,
    time: 20,
    vision: 120,
    power: 90,
  },
  pylon: {
    label: 'Pylon',
    hp: 120,
    r: 6,
    cost: 40,
    time: 3,
    vision: 40,
    pylon: true,
  },
  derrick: {
    label: 'Gas derrick',
    hp: 200,
    r: 12,
    cost: 350,
    time: 12,
    vision: 60,
    site: 'gas',
  },
  silo: {
    label: 'Grain silo',
    hp: 175,
    r: 12,
    cost: 350,
    time: 12,
    vision: 60,
    site: 'wheat',
  },
  pontoon: {
    label: 'Pontoon bridge',
    hp: 150,
    r: 14,
    cost: 300,
    time: 20,
    vision: 40,
    bridge: true,
  },
  minefield: {
    label: 'Minefield',
    hp: 60,
    r: 26,
    cost: 150,
    time: 0,
    vision: 0,
    mine: true,
  },
  trench: {
    label: 'Trench',
    hp: 170,
    r: 10,
    cost: 0,
    time: 0,
    vision: 0,
    trench: true,
  },
};

/** the Build tab, in order */
/**
 * the Build tab: ten entries. `siteWorks` is not a building of its own: it becomes a derrick beside a gas site and a
 * silo beside a wheat field. A net placed with Ctrl held is the road net tunnel; a generator is upgraded in place to
 * a power plant; pontoons are built by squads.
 */
export const BUILDABLE = [
  'generator',
  'pylon',
  'net',
  'siteWorks',
  'aidPost',
  'radar',
  'barracks',
  'droneWorks',
  'armorPlant',
  'artyDepot',
];
/** Build-tab entries that stand for another building, with what the button shows */
export const BUILD_PSEUDO: Record<string, { label: string; cost: number; time: number; r: number }> = {
  siteWorks: { label: 'Site works', cost: 350, time: 12, r: 12 },
};
/** what a Build-tab button shows: a building's own entry, or a stand-in's */
export function buildMeta(type: string): { label: string; cost: number; time: number; r: number } {
  return STRUCTS[type] || BUILD_PSEUDO[type];
}
/** a generator can be upgraded in place to this, paying the difference */
export const UPGRADES_TO: Record<string, string> = { generator: 'powerPlant' };

/** civilian sites: belong to a nation (0 Ukrainian, 1 Russian), never to a side */
export const CIV_TYPES: Record<string, StructDef> = {
  apartments: {
    label: 'Apartments',
    hp: 320,
    r: 18,
    cost: 0,
    time: 0,
    vision: 0,
  },
  hospital: {
    label: 'Hospital',
    hp: 270,
    r: 16,
    cost: 0,
    time: 0,
    vision: 0,
    heal: 140,
    healRate: 0.06,
  },
  school: {
    label: 'School',
    hp: 230,
    r: 14,
    cost: 0,
    time: 0,
    vision: 0,
  },
  power: {
    label: 'Substation',
    hp: 240,
    r: 14,
    cost: 0,
    time: 0,
    vision: 0,
    power: 60,
  },
  market: {
    label: 'Market',
    hp: 200,
    r: 12,
    cost: 0,
    time: 0,
    vision: 0,
  },
};

/** score: what destroying a building is worth */
export function structPoints(d: StructDef): number {
  return d.trench ? 0 : d.cost ? Math.round(d.cost / 20) : 250;
}

/** one paragraph per building for the manual */
export const BUILDING_NOTES: Record<string, string> = {
  hq: 'Lose it and the game ends. Rally point for trucks and convoys. Squads recover morale near it.',
  barracks:
    'Troops: infantry, motorcycle groups, foreign fighters, and for Russia North Koreans. A squad standing near a barracks or the headquarters can change its kit to anti-tank or air defence.',
  droneWorks:
    'Quadcopters in a fraction of a second each, as many as you can pay for and fly. With Launch rails researched it also builds the fixed-wing strike drones: the Liutyi for Ukraine, the Lancet for Russia.',
  armorPlant:
    'Tanks, IFVs, mobile air defense, jammers, and for Ukraine assault robots and relay carriers. Each vehicle leaves with 100 supplies from the stock and burns them as it drives.',
  artyDepot: 'Howitzers and rocket launchers; guns within 140 rearm here, each shell paid from the supply stock.',
  radar: 'Sees far and shoots nothing. Put your shooters under it.',
  net: 'Catches 95% of the FPVs and 60% of the Lancets that fly into it, and one that gets through goes off on the cable at half strength against whatever stands under the net. Bombers, Gerans and recon quads go over. Steel cable on poles: drone warheads and dropped bombs do a quarter damage to it; a howitzer, rockets, a tank, or a glide bomb bring it down. The cable works both ways: a gun parked under a net cannot fire. A damaged net is mended only by a repair crew from the headquarters.',
  netLine:
    'Five nets strung along the nearest road in one order: a safe corridor for trucks through the kill zone, as both armies now build by the kilometer.',
  aidPost: 'Heals troops within its radius. Place it in a wood behind the line.',
  generator:
    'A diesel source of 20 power. Put it beside a forward barracks or radar and that building runs with no line to the grid at all; at home it is insurance against losing the substation.',
  powerPlant:
    'A generator upgraded in place (select it): a 90-power thermal plant: the biggest source you can build, and the biggest target after the headquarters. Gerans and missiles come for it.',
  pontoon:
    'A floating bridge on a river: ground units cross there, yours and the enemy alike. Build it by a river near your base, a town you hold, or a squad of yours. It is easily destroyed. Road and rail bridges themselves can be brought down by a glide bomb, a missile or sustained shelling, and engineers rebuild one near ground you hold in about a minute.',
  minefield:
    'Four charges under the ground, laid by an infantry squad where it stands (H) or by a heavy bomber drone at a point. The enemy does not see it: a ground unit that enters sets off a charge. Found by a squad that comes close, a robot, or a recon drone flying low; cleared by a robot driving in, or by shellfire.',
  derrick:
    'Built beside a gas site you hold: the site pays half as much again, which also fuels more vehicles. It stops paying if you lose the site, and it is a target like any building.',
  silo: 'Built beside a wheat field you hold: its grain trucks carry twice the supplies to the stock.',
  pylon:
    'Forty funds of steel that carries the grid 190 farther. A line of them powers a forward base; two FPVs or one shell break one, and a broken line stalls everything past it. A repair crew drives out from the headquarters to mend a damaged pylon; kill the truck and the line stays broken.',
  pump: 'Part of the pipeline: while any pump is down, gas income and the oil trucks stop. Repair crews rebuild it after the area is quiet.',
  trench:
    'Dug by troops (E). Troops in it take 45% less damage and 75% less from drones (85% less when dug inside a wood), and are seen only within 110. Anyone can use it.',
};
