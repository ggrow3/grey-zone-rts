// Every unit in the game. To add one, copy the closest entry, give it a new key, and read docs/MODDING.md
// for the other places a unit shows up (its factory's `produces` list, a shape, the bot's shopping list).
// Numbers are game units: pixels for distances, seconds for times, hit points for damage.
import type { Team } from './teams';

/** what a weapon may be pointed at: troops, vehicles, buildings, aircraft */
export type TargetClass = 'inf' | 'veh' | 'struct' | 'air';

export interface UnitDef {
  // ---- identity
  /** name shown to each side: [as Ukraine sees it, as Russia sees it] */
  label: [string, string];
  /** only this side can build it (see `side` on the factory buttons); absent = both */
  side?: Team;
  /** the silhouette drawn on the map; the list of shapes is in render/shapes.ts */
  shape: string;
  /** collision radius in pixels; the drawn and clicked size is r x UNIT_SCALE x sizeMul (x GROUND_SCALE on the ground) */
  r: number;
  /** drawn this much larger again (visual only): the big vehicles read as big */
  sizeMul?: number;
  /** drawn as an outline: decoys */
  hollow?: boolean;

  // ---- production
  /** the building that makes it (a key of STRUCTS, and that building's `produces` list must include this unit); null = never built */
  factory: string | null;
  cost: number;
  /** people it takes from the pool; for aircraft this is divided by the automation tier (AUTO_SMALL / AUTO_LARGE) */
  crew: number;
  /** seconds to build */
  time: number;
  /** at most this many alive or queued per side */
  cap?: number;

  // ---- toughness and movement
  hp: number;
  /** pixels per second */
  speed: number;
  /** speed multiplier on a road */
  roadMul?: number;
  /** runs on tracks: deep snow slows it half as much as wheels and boots */
  tracked?: boolean;
  /** chance (0 to 1) that a shot at this aircraft misses */
  evade?: number;
  /** flies: passes over everything, only anti-air weapons reach it */
  air?: boolean;
  /** flies above machine guns unless switched to Low; lowAlt shooters cannot reach it */
  highAlt?: boolean;
  /** a shooter that only reaches low aircraft (machine guns) */
  lowAlt?: boolean;
  /** a big aircraft: hit by vsAirLarge, needs more operators per automation tier */
  large?: boolean;
  /** an unmanned ground vehicle: nobody inside, drones hit it 40% less */
  robot?: boolean;
  /** squads it can carry inside (the IFV: one) */
  seats?: number;
  /** an aircraft that can lay a minefield at a point (the heavy bomber) */
  minelayer?: boolean;
  /** bombs carried: each attack drops one; with none left it flies home, rearms during its battery swap, and comes back */
  bombs?: number;

  // ---- senses
  /** sight radius */
  vision: number;
  /** a spotter: the bot keeps it over the artillery */
  recon?: boolean;

  // ---- weapon
  range?: number;
  /** artillery cannot fire closer than this */
  minRange?: number;
  /** points added to (or taken from) the chance this weapon's direct fire hits: a stabilised tank gun aims better than a
   * rifle fired from a motorbike */
  aim?: number;
  /** its blast hurts its own side's troops and vehicles too (artillery always does) */
  friendlyFire?: boolean;
  /** a fighter jet from NATO (sim/nato.ts): seconds of fuel a sortie, missiles a sortie, seconds rearming */
  fighter?: boolean;
  sortie?: number;
  missiles?: number;
  rearm?: number;
  /** hand grenades the squad carries (GRENADE in rules.ts) */
  grenades?: number;
  /** hard to spot: seen only within this distance, unless from a low-flying drone */
  stealth?: number;
  /** damage per shot, or the warhead of a kamikaze drone; 0 = unarmed */
  dmg: number;
  /** seconds between shots */
  rof?: number;
  /** splash radius: everything inside takes damage, fading with distance */
  splash?: number;
  /** rockets per salvo (rocket artillery) */
  salvo?: number;
  /** shell flight speed for indirect fire */
  shellSpeed?: number;
  /** indirect fire: shoots at map points it cannot see, needs a spotter for accuracy */
  indirect?: boolean;
  /** rounds carried; refilled by ammunition trucks and near the artillery depot */
  ammo?: number;
  /** dives into its target and dies */
  kamikaze?: boolean;
  /** a kamikaze that only goes for buildings (Gerans, Liutyi) */
  structuresOnly?: boolean;
  /** hunting radius: how far it looks for targets on its own */
  acquire?: number;
  /** what it can shoot; absent = nothing */
  targets?: TargetClass[];
  /** unit types it goes for first when hunting (Lancets and guns) */
  prefer?: string[];
  /** damage multipliers by what it hits: troops, vehicles, buildings, small drones, large aircraft (1 when absent) */
  vsInf?: number;
  vsVehicle?: number;
  vsStruct?: number;
  vsAirSmall?: number;
  vsAirLarge?: number;
  /** built to catch drones (a seeker camera and a fast airframe): its shots skip the extra dodge drones have against other drones */
  seeker?: boolean;

  // ---- drone control and power
  /** flown by a squad (Ukraine) until Full autonomy is researched */
  operated?: boolean;
  /** fiber-optic: always tethered to its squad, cannot be jammed */
  tether?: boolean;
  /** control range from its squad (650 by default) */
  link?: number;
  /** seconds of flight before it must land to recharge or refuel */
  endurance?: number;
  /** seconds on the ground recharging */
  recharge?: number;
  /** battery powered: counts against the grid's charging capacity, grounded in snow if small */
  electric?: boolean;
  /** gasoline engine rather than a battery: needs no charging */
  fuelDrone?: boolean;
  jet?: boolean;
  /** needs the Launch rails research to be built */
  fixedWing?: boolean;
  /** radio controlled: jammers drop it */
  jammable?: boolean;
  /** anti-drone nets catch it */
  netted?: boolean;
  /** how often a net catches it, when not NET.catch */
  netCatch?: number;

  // ---- roles
  /** infantry: eats, uses cover, can dig in, walks into towns */
  troop?: boolean;
  /** captures towns and sites by standing in them */
  canCapture?: boolean;
  /** a squad that flies drones (O adds operators) */
  operator?: boolean;
  /** has a morale bar; moraleLoss is the drain per second while its side holds fewer towns */
  morale?: boolean;
  moraleLoss?: number;
  /** funds per second in wages */
  upkeep?: number;
  /** jamming radius */
  jam?: number;
  /** relay carrier: drones count as in control range within this radius of it */
  relay?: number;
  /** drives itself and takes no orders: trucks and civilian cars */
  auto?: boolean;
  /** a civilian: belongs to a nation, not a side */
  civ?: boolean;

  /** the sentence in the manual and on the factory button */
  blurb?: string;
}

export const UNITS: Record<string, UnitDef> = {
  // ------------------------------------------------------------ Troops: built at the barracks, capture towns, and (Ukraine) fly the drones
  sniper: {
    label: ['Sniper', 'Sniper'],
    shape: 'circle',
    r: 5,
    factory: 'barracks',
    cost: 150,
    crew: 1,
    time: 10,
    hp: 22,
    speed: 40,
    roadMul: 1.3,
    vision: 230,
    range: 190,
    minRange: 0,
    dmg: 26,
    rof: 2,
    aim: 0.15,
    targets: ['inf', 'veh', 'struct'],
    vsInf: 1,
    vsVehicle: 0.05,
    vsStruct: 0.05,
    troop: true,
    stealth: 90,
    blurb:
      'One marksman with a long rifle: picks soldiers off from far away and is hard to spot (seen only within 90). Alone and lightly protected: anything that reaches it kills it.',
  },
  infantry: {
    grenades: 2,
    label: ['Infantry squad', 'Infantry squad'],
    shape: 'circle',
    r: 7,
    factory: 'barracks',
    cost: 180,
    crew: 6,
    time: 12,
    hp: 70,
    speed: 42,
    roadMul: 1.3,
    vision: 170,
    range: 95,
    dmg: 7,
    rof: 0.55,
    targets: ['inf', 'veh', 'struct'],
    vsInf: 1.1,
    vsVehicle: 0.25,
    vsStruct: 0.3,
    troop: true,
    canCapture: true,
    operator: true,
    blurb: 'Holds ground and captures towns. Rifles barely scratch armor or buildings, and FPVs eat squads alive.',
  },
  dprk: {
    grenades: 2,
    aim: -0.05,
    label: ['North Korean infantry', 'North Korean infantry'],
    side: 1,
    shape: 'dprk',
    r: 7,
    factory: 'barracks',
    cost: 100,
    crew: 0,
    time: 12,
    cap: 10,
    hp: 90,
    speed: 42,
    roadMul: 1.3,
    vision: 160,
    range: 95,
    dmg: 9,
    rof: 0.5,
    targets: ['inf', 'veh', 'struct'],
    vsInf: 1.2,
    vsVehicle: 0.25,
    vsStruct: 0.3,
    troop: true,
    canCapture: true,
    morale: true,
    moraleLoss: 0.8,
    blurb:
      "Korean People's Army infantry, as sent to Kursk in 2024: fit, disciplined, hard-hitting, and new to drones. They come from Pyongyang, not your pool, at most ten squads. Morale falls when their side is losing, when they take fire, and when friends die nearby; below 30% they fall back, at 0% the squad is gone.",
  },
  merc: {
    grenades: 2,
    aim: 0.05,
    label: ['International Legion squad', 'Mercenary assault squad'],
    shape: 'merc',
    r: 7,
    factory: 'barracks',
    cost: 260,
    crew: 0,
    operator: true,
    time: 10,
    cap: 6,
    hp: 100,
    speed: 60,
    roadMul: 1.4,
    vision: 190,
    range: 100,
    dmg: 11,
    rof: 0.5,
    targets: ['inf', 'veh', 'struct'],
    vsInf: 1.25,
    vsVehicle: 0.3,
    vsStruct: 0.3,
    troop: true,
    canCapture: true,
    morale: true,
    moraleLoss: 0.6,
    upkeep: 2,
    blurb:
      'Foreign fighters: experienced, fast, and well armed, but they fight for pay and for a winning side. Each squad costs 2 funds a second in wages; miss the pay or start losing towns and morale drops, below 30% they stop taking orders and fall back, at 0% they leave.',
  },
  moto: {
    aim: -0.1, // fired from the saddle
    label: ['Motorcycle assault group', 'Motorcycle assault group'],
    shape: 'moto',
    r: 7,
    factory: 'barracks',
    cost: 130,
    crew: 3,
    time: 8,
    hp: 40,
    speed: 105,
    roadMul: 1.8,
    vision: 160,
    range: 70,
    dmg: 6,
    rof: 0.4,
    targets: ['inf', 'veh', 'struct'],
    vsVehicle: 0.2,
    vsInf: 1.2,
    vsStruct: 0.2,
    troop: true,
    canCapture: true,
    blurb: 'Fast and fragile. Rushes through the kill zone to grab a town before the drones react.',
  },
  defector: {
    grenades: 2,
    label: ['Russian volunteer squad', 'Russian volunteer squad'],
    shape: 'band',
    r: 7,
    factory: null,
    cost: 150,
    crew: 6,
    time: 0,
    hp: 80,
    speed: 42,
    roadMul: 1.3,
    vision: 170,
    range: 95,
    dmg: 8,
    rof: 0.55,
    targets: ['inf', 'veh', 'struct'],
    vsVehicle: 0.25,
    vsStruct: 0.3,
    troop: true,
    canCapture: true,
    operator: true,
    blurb:
      'Russians fighting for Ukraine. They arrive when your conduct toward civilians is clean and you hold ground on their side of the border.',
  },

  // ------------------------------------------------------------ Quadcopters: built at the drone works in a fraction of a second
  fpv: {
    label: ['FPV quadcopter', 'FPV quadcopter'],
    shape: 'quad',
    r: 6,
    factory: 'droneWorks',
    cost: 25,
    crew: 0,
    time: 0.2,
    hp: 30,
    speed: 190,
    evade: 0.35,
    air: true,
    vision: 170,
    dmg: 165,
    splash: 28,
    kamikaze: true,
    acquire: 340,
    targets: ['inf', 'veh', 'struct'],
    vsVehicle: 1.25,
    vsStruct: 0.7,
    operated: true,
    link: 650,
    endurance: 70,
    recharge: 25,
    electric: true,
    jammable: true,
    netted: true,
    blurb:
      'Seven to ten inch racing-style quads built by the hundred thousand a month. One to two kilo warhead, radio link, ten or so kilometers of reach. Jammers drop it and nets catch it.',
  },
  fiberFpv: {
    label: ['Fiber-optic FPV', 'Knyaz Vandor fiber FPV'],
    shape: 'quadtail',
    r: 6,
    factory: 'droneWorks',
    cost: 45,
    crew: 0,
    time: 0.25,
    hp: 30,
    speed: 140,
    evade: 0.35,
    air: true,
    vision: 170,
    dmg: 165,
    splash: 28,
    kamikaze: true,
    acquire: 340,
    targets: ['inf', 'veh', 'struct'],
    vsVehicle: 1.25,
    vsStruct: 0.7,
    operated: true,
    tether: true,
    link: 500,
    endurance: 60,
    recharge: 25,
    electric: true,
    jammable: false,
    netted: true,
    blurb: 'A spool of fiber instead of a radio link. Nothing to jam; the spool limits speed. Nets still catch it.',
  },
  mavic: {
    label: ['Recon quadcopter', 'Recon quadcopter'],
    shape: 'mavic',
    r: 6,
    factory: 'droneWorks',
    cost: 40,
    crew: 0,
    time: 0.25,
    hp: 110,
    speed: 175,
    evade: 0.85,
    air: true,
    highAlt: true,
    vision: 360,
    recon: true,
    dmg: 0,
    operated: true,
    link: 650,
    endurance: 120,
    recharge: 20,
    electric: true,
    jammable: true,
    blurb:
      'A small commercial quadcopter with a thermal camera: the standard tactical eye on both sides. Fast, and it watches from high up: machine guns cannot reach it, only air defense and interceptors can, and it dodges 85% of what they send. Jamming still drops it. Artillery can only fire at what your side can see.',
  },
  interceptor: {
    label: ['Stingray interceptor', 'Yelka interceptor'],
    shape: 'quadnose',
    r: 7,
    factory: 'droneWorks',
    cost: 35,
    crew: 0,
    time: 0.2,
    hp: 35,
    speed: 260,
    evade: 0.4,
    air: true,
    vision: 260,
    range: 70,
    dmg: 22,
    rof: 0.5,
    acquire: 330,
    targets: ['air'],
    vsAirSmall: 0.8,
    vsAirLarge: 1.5,
    seeker: true,
    operated: true,
    link: 650,
    endurance: 80,
    recharge: 25,
    electric: true,
    jammable: true,
    blurb:
      'Purpose-built high-speed quad that rams or shoots drones. Patrols on its own. Its seeker camera locks on, so drones dodge it no better than they dodge guns, and it is fast enough to run down a Geran-3. Easy prey for air defense.',
  },
  bomber: {
    friendlyFire: true,
    label: ['Vampyr heavy bomber (Baba Yaga)', 'Heavy bomber hexacopter'],
    minelayer: true,
    bombs: 2,
    shape: 'hexa',
    r: 9,
    factory: 'droneWorks',
    cost: 120,
    crew: 0,
    time: 0.6,
    hp: 140,
    speed: 130,
    evade: 0.15,
    air: true,
    large: true,
    vision: 190,
    range: 80,
    dmg: 65,
    rof: 2,
    splash: 40,
    targets: ['inf', 'veh', 'struct'],
    vsInf: 1.4,
    vsVehicle: 0.8,
    vsStruct: 0.8,
    operated: true,
    link: 650,
    endurance: 160,
    recharge: 45,
    electric: true,
    jammable: true,
    blurb:
      'Carries two mortar bombs, drops them, flies home to rearm and comes back. Slow, reusable, brutal against infantry clusters and nets.',
  },

  // ------------------------------------------------------------ Fixed-wing aircraft: the drone works builds them once Launch rails are researched
  liutyi: {
    label: ['Liutyi strike drone (An-196)', 'Liutyi strike drone'],
    side: 0,
    shape: 'plane',
    r: 9,
    factory: 'droneWorks',
    cost: 300,
    crew: 2,
    time: 2,
    hp: 120,
    speed: 150,
    evade: 0.2,
    air: true,
    large: true,
    vision: 120,
    dmg: 350,
    splash: 45,
    kamikaze: true,
    structuresOnly: true,
    acquire: 700,
    targets: ['struct'],
    vsStruct: 1.3,
    fuelDrone: true,
    fixedWing: true,
    jammable: true,
    blurb:
      "Ukraine's workhorse deep-strike drone with a 50 kg warhead. Here it flies at enemy buildings. Only air defense and interceptors stop it.",
  },
  lancet: {
    label: ['Lancet loitering munition', 'Lancet loitering munition'],
    side: 1,
    shape: 'plane',
    r: 7,
    factory: 'droneWorks',
    cost: 120,
    crew: 0,
    time: 0.6,
    hp: 60,
    speed: 165,
    evade: 0.3,
    air: true,
    vision: 200,
    dmg: 240,
    splash: 34,
    kamikaze: true,
    acquire: 420,
    targets: ['veh', 'struct', 'inf'],
    prefer: ['howitzer', 'mlrs', 'aa', 'jammer', 'tank'],
    vsInf: 0.8,
    vsVehicle: 1.4,
    operated: true,
    link: 1400,
    endurance: 240,
    recharge: 60,
    electric: true,
    fixedWing: true,
    jammable: true,
    netted: true,
    netCatch: 0.6,
    blurb:
      "Russia's counter-battery and air-defense killer: it loiters until a howitzer, jammer, or launcher shows itself, then dives. A net catches it six times in ten, and one that gets through hits what is under the net at half strength.",
  },

  // ------------------------------------------------------------ Vehicles: built at the armor plant, run on supplies
  tank: {
    aim: 0.1, // stabilised gun
    friendlyFire: true,
    label: ['Main battle tank', 'Main battle tank'],
    shape: 'rect',
    r: 13,
    sizeMul: 1.45,
    factory: 'armorPlant',
    cost: 900,
    crew: 3,
    time: 30,
    hp: 420,
    speed: 52,
    tracked: true,
    roadMul: 1.25,
    vision: 190,
    range: 160,
    dmg: 60,
    rof: 2.4,
    splash: 44,
    // high-explosive rounds and the coaxial machine gun: it can take on troops too
    targets: ['inf', 'veh', 'struct'],
    vsInf: 1,
    vsVehicle: 1.4,
    vsStruct: 1.2,
    blurb:
      'Main gun aims at vehicles and buildings only, but every round splashes, so troops near the target get hit. Cannot engage drones. Seven FPVs kill it. Buy cages first.',
  },
  ifv: {
    aim: 0.05,
    label: ['IFV', 'IFV'],
    shape: 'rrect',
    r: 11,
    sizeMul: 1.15,
    factory: 'armorPlant',
    cost: 550,
    crew: 3,
    time: 22,
    hp: 230,
    speed: 78,
    tracked: true,
    roadMul: 1.5,
    vision: 200,
    range: 140,
    dmg: 12,
    rof: 0.45,
    targets: ['inf', 'veh', 'air', 'struct'],
    vsInf: 1.5,
    vsVehicle: 0.5,
    vsStruct: 0.4,
    vsAirSmall: 1,
    vsAirLarge: 0.7,
    seats: 1,
    blurb:
      'Fast autocannon carrier. The vehicle that shoots at troops, and it can reach low-flying drones. Carries one squad inside: right-click it with infantry selected to board, U to dismount.',
  },
  aa: {
    aim: -0.05, // an anti-aircraft gun laid on the ground
    label: ['Mobile air defense', 'Mobile air defense'],
    shape: 'cross',
    r: 11,
    sizeMul: 1.15,
    factory: 'armorPlant',
    cost: 450,
    crew: 2,
    time: 18,
    hp: 190,
    speed: 58,
    roadMul: 1.5,
    vision: 260,
    range: 240,
    dmg: 28,
    rof: 0.6,
    // the guns can be laid on the ground, weakly
    targets: ['air', 'inf', 'veh', 'struct'],
    vsInf: 0.4,
    vsVehicle: 0.2,
    vsStruct: 0.2,
    vsAirSmall: 0.9,
    vsAirLarge: 1.6,
    blurb: 'Shoots down drones at range. Its guns can be turned on the ground, but weakly.',
  },
  jammer: {
    label: ['EW jammer', 'EW jammer'],
    shape: 'ring',
    r: 10,
    factory: 'armorPlant',
    cost: 400,
    crew: 2,
    time: 18,
    hp: 130,
    speed: 48,
    roadMul: 1.5,
    vision: 180,
    dmg: 0,
    jam: 190,
    blurb:
      'Drowns the radio links of enemy drones inside its radius: they lose 50 hp a second, drift at 60% speed, and one that dives strikes blind at half strength. Cannot stop fiber-optic FPVs.',
  },
  ugv: {
    aim: -0.05, // aimed over a video link
    label: ['Assault robot (Ratler)', 'Assault robot'],
    side: 0,
    shape: 'ugv',
    r: 8,
    factory: 'armorPlant',
    cost: 220,
    crew: 0,
    time: 14,
    hp: 130,
    speed: 30,
    tracked: true,
    roadMul: 1.5,
    robot: true,
    vision: 140,
    range: 90,
    dmg: 8,
    rof: 0.5,
    targets: ['inf', 'veh', 'struct'],
    vsInf: 1,
    vsVehicle: 0.3,
    vsStruct: 0.3,
    canCapture: true,
    blurb:
      'A tracked ground robot with a machine gun, driven from the rear. Nobody dies when it is lost, it captures towns, and drones hit it 40% less; but it is slow, cannot dig in, and flies no drones. In April 2026 a Russian position fell to robots and drones alone.',
  },
  relay: {
    label: ['Relay carrier (Gnome-D)', 'Relay carrier'],
    side: 0,
    shape: 'relay',
    r: 9,
    factory: 'armorPlant',
    cost: 380,
    crew: 1,
    time: 16,
    hp: 110,
    speed: 55,
    roadMul: 1.5,
    robot: true,
    vision: 200,
    dmg: 0,
    relay: 520,
    blurb:
      "A ground drone carrier with a repeater mast: your squads' drones count as in control range anywhere within 520 of it, so the squads can stay in cover while the strikes go forward. Drones love it as much as trucks.",
  },

  // ------------------------------------------------------------ Artillery: built at the artillery depot, needs a spotter and shells
  howitzer: {
    friendlyFire: true,
    label: ['Howitzer', 'Howitzer'],
    shape: 'pent',
    r: 11,
    sizeMul: 1.4,
    factory: 'artyDepot',
    cost: 700,
    crew: 4,
    time: 28,
    hp: 160,
    speed: 34,
    roadMul: 1.4,
    vision: 130,
    range: 430,
    minRange: 110,
    dmg: 95,
    rof: 5.5,
    splash: 42,
    shellSpeed: 260,
    indirect: true,
    ammo: 12,
    targets: ['inf', 'veh', 'struct'],
    vsInf: 1.2,
    vsStruct: 1.3,
    blurb:
      'Long range, slow reload, splash damage. Needs a recon drone to see its targets. Carries 12 shells: ammunition trucks and the artillery depot refill it. Park it in a wood: in the open a gun is seen from far off, every shot shows it to radar for six seconds, and drones hit it 45% harder. Shells splash friend and foe alike: keep your own troops out of the beaten zone. It cannot fire from under an anti-drone net; park it beside one, not inside.',
  },
  mlrs: {
    friendlyFire: true,
    label: ['Rocket artillery', 'Rocket artillery'],
    shape: 'wedge',
    r: 12,
    sizeMul: 1.45,
    factory: 'artyDepot',
    cost: 1200,
    crew: 3,
    time: 36,
    hp: 170,
    speed: 50,
    roadMul: 1.4,
    vision: 130,
    range: 620,
    minRange: 220,
    dmg: 55,
    rof: 14,
    splash: 38,
    salvo: 6,
    shellSpeed: 340,
    indirect: true,
    ammo: 18,
    targets: ['inf', 'veh', 'struct'],
    vsInf: 1.3,
    vsStruct: 1.1,
    blurb:
      'Six-rocket salvos across most of the map. Long reload. Carries three salvos; trucks bring more. Fire from a wood and move after every mission. Six rockets with wide scatter: your own troops near the target die with the enemy. It cannot fire from under an anti-drone net; park it beside one, not inside.',
  },

  // ------------------------------------------------------------ Logistics and civilians: never built by the player
  truck: {
    label: ['Supply truck', 'Supply truck'],
    shape: 'truck',
    r: 9,
    factory: null,
    cost: 0,
    crew: 1,
    time: 0,
    hp: 80,
    speed: 70,
    roadMul: 1.8,
    vision: 120,
    dmg: 0,
    auto: true,
    blurb: 'Carries funds from headquarters to each town you hold. Drones love them.',
  },
  repairTruck: {
    label: ['Repair crew', 'Repair crew'],
    shape: 'truck',
    r: 9,
    factory: null,
    cost: 0,
    crew: 1,
    time: 0,
    hp: 70,
    speed: 70,
    roadMul: 1.8,
    vision: 120,
    dmg: 0,
    auto: true,
    blurb:
      'A truck with a crew and a spool of cable. Leaves the headquarters when a net or a pylon is damaged, parks at the break and mends it. Nothing else repairs nets or pylons, so the enemy hunts it.',
  },
  civcar: {
    label: ['Civilian vehicle', 'Civilian vehicle'],
    shape: 'car',
    r: 7,
    factory: null,
    cost: 0,
    crew: 0,
    time: 0,
    hp: 40,
    speed: 60,
    roadMul: 1.8,
    vision: 0,
    dmg: 0,
    auto: true,
    civ: true,
    blurb: 'Evacuation buses and family cars moving between towns. Nobody should be shooting at these.',
  },

  // ------------------------------------------------------------ Geran waves: spawned by the wave, never built
  geran: {
    label: ['Geran-2 (Shahed-136)', 'Geran-2 (Shahed-136)'],
    side: 1,
    shape: 'dart',
    r: 8,
    factory: null,
    cost: 300,
    crew: 0,
    time: 0,
    hp: 80,
    speed: 135,
    evade: 0.15,
    air: true,
    vision: 100,
    dmg: 220,
    splash: 40,
    kamikaze: true,
    structuresOnly: true,
    acquire: 900,
    targets: ['struct'],
    vsStruct: 1.2,
    jammable: true,
    blurb:
      'Slow and loud with a 50 kg warhead, aimed at power, housing, and factories. Machine guns, interceptors, and air defense all get it.',
  },
  geran3: {
    label: ['Geran-3 jet drone', 'Geran-3 jet drone'],
    side: 1,
    shape: 'dart',
    r: 9,
    factory: null,
    cost: 900,
    crew: 0,
    time: 0,
    hp: 100,
    speed: 240,
    evade: 0.25,
    air: true,
    vision: 100,
    dmg: 260,
    splash: 44,
    kamikaze: true,
    structuresOnly: true,
    acquire: 900,
    targets: ['struct'],
    jet: true,
    jammable: true,
    blurb:
      'The turbojet Geran: twice the speed of the piston version, harder to catch, same job. Appears in the later waves.',
  },
  f16: {
    label: ['F-16 fighter', 'F-16 fighter'],
    side: 0,
    shape: 'dart',
    r: 12,
    factory: null,
    cost: 0,
    crew: 0,
    time: 0,
    hp: 300,
    speed: 400,
    evade: 0.45,
    air: true,
    large: true,
    vision: 330,
    range: 230,
    dmg: 60,
    rof: 1.1,
    acquire: 460,
    targets: ['air'],
    vsAirSmall: 0.75,
    vsAirLarge: 2.2,
    fighter: true,
    sortie: 150,
    missiles: 8,
    rearm: 50,
    blurb:
      'A fighter from NATO, paid for with drones, drone licences and supplies. Patrols where you send it and hunts drones with missiles: deadly to Gerans, Lancets and bombers, less so to small quads. Rearms over the border. Air defence can shoot it down.',
  },
  geran5: {
    label: ['Geran-5 jet drone', 'Geran-5 jet drone'],
    side: 1,
    shape: 'dart',
    r: 9,
    factory: null,
    cost: 1200,
    crew: 0,
    time: 0,
    hp: 110,
    speed: 300,
    evade: 0.35,
    air: true,
    vision: 100,
    dmg: 280,
    splash: 46,
    kamikaze: true,
    structuresOnly: true,
    acquire: 900,
    targets: ['struct'],
    vsStruct: 1.2,
    jet: true,
    jammable: true,
    blurb:
      'The 2026 jet Geran: faster again than the Geran-3, harder to catch, better shielded against jamming. Leads the late waves.',
  },
  gerbera: {
    label: ['Gerbera decoy', 'Gerbera decoy'],
    shape: 'dart',
    r: 8,
    hollow: true,
    factory: null,
    cost: 60,
    crew: 0,
    time: 0,
    hp: 35,
    speed: 135,
    evade: 0.2,
    air: true,
    vision: 60,
    dmg: 0,
    splash: 0,
    kamikaze: true,
    structuresOnly: true,
    acquire: 900,
    targets: ['struct'],
    jammable: true,
    blurb: 'Foam-and-plywood decoy flown with the Gerans to soak up air defense fire.',
  },
};

/** vehicles that run on supplies: their meter drains as they drive and refills near the headquarters or a stocked town */
export const FUEL_USERS = new Set(['tank', 'ifv', 'aa', 'jammer', 'howitzer', 'mlrs']);

// ---- weapon kits for squads
/** what a squad carries: rifles, anti-tank missiles, or air defence (machine guns and shoulder-fired missiles) */
export type Kit = 'rifle' | 'at' | 'aa';
/** the squad types that can change kit */
export const KIT_TYPES = new Set(['infantry', 'merc', 'dprk', 'defector']);
/** how near its headquarters or a barracks a squad must stand to change kit */
export const KIT_NEAR = 300;
export const KITS: Record<
  Kit,
  { label: string; cost: number; time: number; research?: string; blurb: string; weapon: Partial<UnitDef> }
> = {
  rifle: {
    label: 'Rifles',
    cost: 0,
    time: 6,
    blurb: 'Holds ground and kills infantry. Barely scratches armor or buildings.',
    weapon: {},
  },
  at: {
    label: 'Anti-tank',
    cost: 120,
    time: 10,
    research: 'atKits',
    blurb: 'Guided missiles: kills vehicles and cracks buildings from 160, slowly. Weak against troops.',
    weapon: {
      range: 160,
      // a guided missile: accurate, but it needs room to arm
      minRange: 50,
      aim: 0.05,
      dmg: 34,
      rof: 3,
      targets: ['inf', 'veh', 'struct'],
      vsInf: 0.3,
      vsVehicle: 2.4,
      vsStruct: 1.2,
    },
  },
  aa: {
    label: 'Air defence',
    cost: 100,
    time: 10,
    research: 'aaKits',
    blurb:
      'Machine guns and shoulder-fired missiles: shoots down low drones within 130. Little use against troops, less against armor.',
    weapon: {
      lowAlt: true,
      range: 130,
      dmg: 16,
      rof: 0.35,
      targets: ['inf', 'veh', 'struct', 'air'],
      vsInf: 0.25,
      vsVehicle: 0.2,
      vsStruct: 0.2,
      vsAirSmall: 1.35,
      vsAirLarge: 0.5,
    },
  },
};
/** what a ground weapon not made for a kind of ground target does to it */
export const GROUND_FLOOR = 0.2;
/** every armed ground unit can fire at every kind of ground target: troops, vehicles and buildings */
function reachGround(d: UnitDef): UnitDef {
  if (d.air || !(d.dmg > 0) || !d.targets) return d;
  const t = d.targets;
  if (!t.includes('inf')) (t.push('inf'), (d.vsInf ??= GROUND_FLOOR));
  if (!t.includes('veh')) (t.push('veh'), (d.vsVehicle ??= GROUND_FLOOR));
  if (!t.includes('struct')) (t.push('struct'), (d.vsStruct ??= GROUND_FLOOR));
  return d;
}
for (const d of Object.values(UNITS)) reachGround(d);
const kitCache: Record<string, UnitDef> = {};
/** a squad type's unit definition with a kit's weapons in place of its rifles */
export function kitDef(type: string, kit: Kit): UnitDef {
  const base = UNITS[type];
  if (kit === 'rifle' || !KIT_TYPES.has(type)) return base;
  const key = type + ':' + kit;
  return (kitCache[key] ||= reachGround({
    ...base,
    ...KITS[kit].weapon,
    label: [
      base.label[0] + ' (' + KITS[kit].label.toLowerCase() + ')',
      base.label[1] + ' (' + KITS[kit].label.toLowerCase() + ')',
    ],
  }));
}

/**
 * what a unit is good and bad against, in plain words, from the same numbers the fighting uses: a target kind it hits
 * at x1.2 or more is good, x0.8 or less is bad, and kinds it cannot hit at all are bad too
 */
export function strengths(d: UnitDef): { good: string; bad: string } {
  const t = d.targets || [];
  if (!t.length || (!d.dmg && !d.kamikaze))
    return {
      good: d.jam
        ? 'enemy drones: it jams them within ' + d.jam
        : d.recon
          ? 'spotting: your guns and drones hit what it sees'
          : 'nothing: it does not fight',
      bad: 'anything armed: it has no weapon, keep it out of fire',
    };
  const kinds: [string, TargetClass, number][] = [
    ['troops', 'inf', d.vsInf || 1],
    ['vehicles', 'veh', d.vsVehicle || 1],
    ['buildings', 'struct', d.vsStruct || 1],
    ['small drones', 'air', d.vsAirSmall || 1],
    ['large aircraft', 'air', d.vsAirLarge || 1],
  ];
  const can = kinds.filter(k => t.includes(k[1]));
  // the kinds it hits at full strength or better, the best first
  const good = can
    .filter(k => k[2] > 0.8)
    .sort((a, b) => b[2] - a[2])
    .map(k => k[0] + (k[2] !== 1 ? ' x' + k[2] : ''));
  const bad = can.filter(k => k[2] <= 0.8).map(k => k[0] + ' x' + k[2]);
  const cannot = kinds.filter(k => !t.includes(k[1])).map(k => k[0]);
  if (t.includes('air') && d.lowAlt) bad.push('drones flying high (out of reach)');
  if (d.minRange) bad.push('anything within ' + d.minRange);
  if (cannot.length) bad.push('cannot hit ' + cannot.join(', '));
  return { good: good.join(', ') || 'nothing in particular', bad: bad.join('; ') || 'nothing in particular' };
}

/** units are drawn this much larger than their simulation radius (visual only) */
const UNIT_SCALE = 1.3;
/** troops and ground vehicles are drawn this much larger again, all by the same amount so a tank keeps its size
 * beside a soldier (visual only: the game still moves and hits them at their simulation radius) */
export const GROUND_SCALE = 1.5;
/** the radius a unit is drawn and clicked at */
export function drawR(d: UnitDef): number {
  return d.r * UNIT_SCALE * (d.sizeMul || 1) * (d.air ? 1 : GROUND_SCALE);
}

/** score: what destroying a unit is worth, scaled by what it cost (a tank is worth five squads); trucks and free units by their toughness */
export function unitPoints(d: UnitDef): number {
  return Math.max(1, Math.round((d.cost || d.hp * 2.5) / 20));
}
