// Runs the game against its requirements. Each check below builds a small situation in the real simulation
// and tests what the tickets in specs/ say must happen. A check names the requirement ids it covers.
//
//   npm run spec:check            every check; exit code 1 if any fails
//   npm run spec:check -- GZ-4    only the checks that name an id starting with GZ-4
//
// The tickets themselves (sentence shapes, contradictions) are checked by verification/validate.ps1.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Game, DT, PACE, MOVE, IDLE } from '../src/game/sim';
import type { GameOptions } from '../src/game/sim';
import {
  WOODS,
  ACCURACY,
  HEIGHT,
  UA,
  RU,
  UNITS,
  AIR_VS_AIR_EVADE,
  STRUCTS,
  CIV_TYPES,
  FOOD,
  SUPPLY,
  TRADE,
  FUEL_USERS,
  SNOW,
  MUD,
  GARRISON,
  GRENADE,
  TRENCH_IN_FOREST,
  NATO,
} from '../src/game/data';
import type { WeatherKind } from '../src/game/types';
import type { Struct, Unit } from '../src/game/types';
import { applyDamage, killUnit, damageArea, destroyStruct, fireAt, acquireFor, directHit } from '../src/game/sim/combat';
import { updateNets, updateJamming } from '../src/game/sim/structures';
import { detonate } from '../src/game/sim/units';
import { climbMul } from '../src/game/sim/movement';
import { canHold, capacity } from '../src/game/sim/garrison';
import { powerLinked } from '../src/game/sim/economy';
import { layField, layError } from '../src/game/sim/mines';
import { hitBridges, setBridge } from '../src/game/sim/bridges';
import { BRIDGE, BUILDABLE, kitDef, UPGRADES, TECH_BRANCHES, strengths, drawR, GROUND_SCALE } from '../src/game/data';
import { squadLayout } from '../src/game/render/soldiers';
import { artScale, SPIN } from '../src/game/render/vehicles';
import { ZOOM, shotZoom } from '../src/game/zoom';
import { scorchShape, SCORCH_REACH } from '../src/game/terrainCanvas';
import { botPlow, makeBot, woodAhead, BOT_PLOW } from '../src/game/bot';
import { houseScale, HOUSE_ZOOM, recordHouses, houses } from '../src/game/render/houses';
import type { House } from '../src/game/render/houses';
import { GFX, GLARE, glareGlsl, FAR_ZOOM, FAR_GROUND, FAR_GROUND_ZOOM } from '../src/game/render/quality';
import { AIR_FS } from '../src/game/render/gpu/shaders';
import { Pictures, PAINT, paintFrame, paintRoom, AHEAD } from '../src/game/render/pictures';
import { Resolution, RES_TUNE } from '../src/game/render/resolution';
import { bodyScale, bodyHalf } from '../src/game/render/structures';
import { WEATHER_CHOICES, SEEK } from '../src/game/data/rules';
import type { Kit } from '../src/game/data';
import { setKit } from '../src/game/sim/kits';
import { spawnAmmoTruck, spawnTruck, tradeEdge } from '../src/game/sim/logistics';
import { offersOf, sellPrice, buyPrice, licenceValue } from '../src/game/sim/trade';
import { LEVELS } from '../src/game/levels';
import { H_LAND } from '../src/game/map';
import { sunAt } from '../src/game/render/sun';
import type { Sun } from '../src/game/render/sun';
import { pickCamera, videoNoise } from '../src/game/render/gpu/camera';
import { Particles } from '../src/game/render/particles';
import { GpuFrame, PART_STRIDE } from '../src/game/render/gpu/frame';
import { DAY_CYCLE, NIGHT_FROM } from '../src/game/sim/constants';
import { lightningAt } from '../src/game/render/lightning';
import type { View } from '../src/game/render/view';
import { Director, CINEMA } from '../src/game/cinema/director';
import { descent, settle } from '../src/game/cinema/intros';
import { Moments } from '../src/game/cinema/moments';
import { CARDS, DRAFT, cardsFor } from '../src/game/data';
import { scoreCard, lockedNotice } from '../src/game/sim/front';
import { Calm } from '../src/game/render/calm';
import { heatSources, HEAT } from '../src/game/render/heat';
import { PART_FS, PART_VS, WORLD_FS, GROUND_FS, FINAL_FS, FXAA_FS, WAVES } from '../src/game/render/gpu/shaders';
import { bodyNormals, decodeNormal, NORMAL_HEIGHT } from '../src/game/render/normals';
import { fieldMask, FIELD_SCALE } from '../src/game/render/gpu/masks';
import { fieldTroops } from '../src/game/troops';
import { RAIN_AIR, rainOn, WET, wreckBurning, buildingFlames } from '../src/game/sim/wet';
import { Life, LIFE, villages, villageQuiet, windowLit, birdsMayCross } from '../src/game/render/life';
import type { Herd } from '../src/game/render/life';
import { Flares, FLARE, flareNow, cloudCover } from '../src/game/render/sky';
import { cutsIfTaken } from '../src/game/sim/supplyline';
import { updateHold } from '../src/game/sim/goals';
import { TICKS_PER_TURN, LocalSession } from '../src/game/session';
import { endReport, endScreenStats } from '../src/game/summary';
import { parseDifficulty, parseSide, DIFFICULTY } from '../src/game/difficulty';
import { advise } from '../src/game/advisor';
import { recordCampaign, loadCampaign, applyCampaign, LOSS_PENALTY } from '../src/game/campaign';
import { STARTS, QUICK, FIELD_NOTES, ABOUT_SOURCES, TEAMS, setPalette, TROOP_LOOK, vivid } from '../src/game/data';
import { throwGrenade } from '../src/game/sim/combat';
import { Coach, HINTS, unknownNoteUnits } from '../src/game/coach';
import type { CoachCard, CoachView } from '../src/game/coach';
import { ACHIEVEMENTS, BUILDING_HELD_KILLS, LEVEL_ONE, checkDuring, checkEnd, earned } from '../src/game/achievements';
import { highlights } from '../src/game/summary';

// ---------------------------------------------------------------- the harness
const only = process.argv[2];
let passed = 0;
const failures: string[] = [];
const covered = new Set<string>();

function check(ids: string, what: string, run: () => string | void) {
  if (only && !ids.split(/,\s*/).some(id => id.startsWith(only))) return;
  for (const id of ids.split(/,\s*/)) covered.add(id);
  try {
    const note = run();
    passed++;
    console.log('  pass  ' + ids + ': ' + what + (note ? ' (' + note + ')' : ''));
  } catch (e) {
    failures.push(ids);
    console.log('  FAIL  ' + ids + ': ' + what + '\n        ' + (e as Error).message);
  }
}
function expect(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
const near = (a: number, b: number, tolerance: number) => Math.abs(a - b) <= tolerance;
/** equality the compiler does not narrow, for values an order has just changed */
const is = (a: number, b: number) => a === b;

/** a quiet game: no computer opponent, no Geran waves */
const quiet = (opts: Partial<GameOptions> = {}) =>
  new Game({ seed: 1, bots: [false, false], difficulty: 1, passive: true, noGerans: true, map: 'kharkiv', ...opts });
/** advance the game, calling `each` after every tick */
function run(g: Game, seconds: number, each?: () => void) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    g.tick(DT);
    each?.();
  }
}
const hqOf = (g: Game, team: number) => g.hq(team)!;
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** take a side's squads and supplied vehicles off the map, so that nothing eats, flies or captures by accident */
function clearSquads(g: Game, team: number) {
  for (const u of g.units) if (u.team === team && (u.def.troop || FUEL_USERS.has(u.type))) killUnit(g, u, true);
  g.tick(DT);
}

// ================================================================== GZ-1 rations
console.log('GZ-1 rations and the food supply line');

check('GZ-1-R16, GZ-31-R1', "a new game puts 300 supplies in Ukraine's stock and 450 in Russia's", () => {
  const g = quiet();
  expect(g.food[UA] === 300 && g.food[RU] === 450, 'stocks are ' + g.food.join(', '));
});

check(
  'GZ-1-R2, GZ-1-R3, GZ-1-R21',
  'recruiting takes 100 rations, is refused below 100, and a cancel returns them',
  () => {
    const g = quiet();
    const barracks = g.structs.find(s => s.team === UA && s.type === 'barracks')!;
    g.funds[UA] = 5000;
    g.apply(UA, { kind: 'enqueue', facId: barracks.id, type: 'infantry' });
    expect(
      is(barracks.queue.length, 1) && is(g.food[UA], 200),
      'after one squad: queue ' + barracks.queue.length + ', larder ' + g.food[UA]
    );
    g.apply(UA, { kind: 'cancel', facId: barracks.id, index: 0 });
    expect(is(barracks.queue.length, 0) && is(g.food[UA], 300), 'after the cancel: larder ' + g.food[UA]);
    g.food[UA] = 50;
    g.apply(UA, { kind: 'enqueue', facId: barracks.id, type: 'infantry' });
    expect(
      is(barracks.queue.length, 0) && is(g.food[UA], 50),
      'with 50 rations: queue ' + barracks.queue.length + ', larder ' + g.food[UA]
    );
  }
);

check('GZ-1-R5, GZ-1-R6', 'a squad with no rations fires at 60 percent and moves at 80 percent', () => {
  const walked = (rations: number) => {
    const g = quiet();
    clearSquads(g, UA);
    const hq = hqOf(g, UA);
    const u = g.spawn('infantry', UA, hq.x - 100, hq.y - 700);
    u.rations = rations;
    const fire = g.rationMul(u);
    const x0 = u.x;
    u.order = MOVE(u.x + 600, u.y);
    run(g, 1); // one second: farther on the ground turns both squads aside
    return { fire, gone: u.x - x0 };
  };
  const fed = walked(100),
    hungry = walked(0);
  expect(
    fed.fire === 1 && hungry.fire === FOOD.hungryFire && hungry.fire === 0.6,
    'fire factors ' + fed.fire + ' and ' + hungry.fire
  );
  const ratio = hungry.gone / fed.gone;
  expect(near(ratio, 0.8, 0.005), 'the hungry squad covered ' + ratio.toFixed(3) + ' of the ground');
  return 'speed ratio ' + ratio.toFixed(3);
});

check('GZ-1-R7, GZ-1-R10', 'a squad out of reach of food loses one ration every three seconds and never gains', () => {
  const g = quiet();
  clearSquads(g, UA);
  const hq = hqOf(g, UA);
  const u = g.spawn('infantry', UA, hq.x - 100, hq.y - 700);
  let rose = false,
    last = u.rations!;
  run(g, 30, () => {
    if (u.rations! > last + 1e-9) rose = true;
    last = u.rations!;
  });
  expect(!rose, 'its rations rose');
  expect(near(u.rations!, 90, 0.1), 'after 30 s it carries ' + u.rations!.toFixed(2));
});

check('GZ-1-R1, GZ-1-R8', 'a squad beside its headquarters refills from the larder, to 100 at most', () => {
  const g = quiet();
  clearSquads(g, UA);
  const hq = hqOf(g, UA);
  const u = g.spawn('infantry', UA, hq.x, hq.y - 150);
  u.rations = 50;
  const larder = g.food[UA];
  let max = 0;
  run(g, 5, () => (max = Math.max(max, u.rations!)));
  expect(u.rations! > 99, 'after 5 s it carries ' + u.rations!.toFixed(1));
  run(g, 20, () => (max = Math.max(max, u.rations!)));
  expect(max <= 100 + 1e-9, 'it carried ' + max);
  expect(g.food[UA] < larder + 25 * 1.8, 'the larder did not pay for it');
});

check('GZ-1-R9', 'a squad beside a held town with stores refills from them', () => {
  const g = quiet();
  clearSquads(g, UA);
  g.capture('Lyptsi', UA);
  const town = g.site('Lyptsi');
  town.food = 200;
  const u = g.spawn('infantry', UA, town.x, town.y);
  u.rations = 50;
  run(g, 5);
  expect(u.rations! > 99, 'after 5 s it carries ' + u.rations!.toFixed(1));
  expect(town.food! < 200 - 45, 'the stores hold ' + town.food!.toFixed(1));
});

check('GZ-1-R20, GZ-31-R2', 'the kitchens add 1.8 supplies a second for Ukraine and 2.5 for Russia', () => {
  const g = quiet();
  clearSquads(g, UA);
  clearSquads(g, RU);
  const before = [g.food[UA], g.food[RU]];
  run(g, 10);
  expect(near(g.food[UA] - before[0], 18, 0.05), "Ukraine's stock grew by " + (g.food[UA] - before[0]).toFixed(3));
  expect(near(g.food[RU] - before[1], 25, 0.05), "Russia's stock grew by " + (g.food[RU] - before[1]).toFixed(3));
});

check('GZ-1-R11', 'a grain truck adds 100 rations, and 150 with Logistics', () => {
  const g = quiet();
  clearSquads(g, UA);
  const field = g.resources.find(r => r.kind === 'wheat')!;
  field.owner = UA;
  field.supplyT = 0.5;
  const jumps: number[] = [];
  let last = g.food[UA];
  const watch = () => {
    const d = g.food[UA] - last;
    if (d > 50) jumps.push(Math.round(d));
    last = g.food[UA];
  };
  for (let t = 0; t < 400 && jumps.length < 1; t++) run(g, 1, watch);
  expect(jumps[0] === 100, 'the first grain truck added ' + jumps[0]);
  g.upgrades[UA].logistics = true;
  for (let t = 0; t < 400 && jumps.length < 2; t++) run(g, 1, watch);
  expect(jumps[1] === 150, 'with Logistics a grain truck added ' + jumps[1]);
});

check(
  'GZ-1-R13, GZ-1-R14, GZ-1-R15',
  "a supply truck carries at most 100 rations and a town's stores never pass 300",
  () => {
    const g = quiet();
    clearSquads(g, UA);
    g.upgrades[UA].logistics = true;
    g.capture('Lyptsi', UA);
    const town = g.site('Lyptsi');
    town.food = 290;
    let biggestLoad = 0,
      most = 0,
      deliveries = 0;
    const start = g.stats.deliveries[UA];
    run(g, 240, () => {
      for (const u of g.units)
        if (u.team === UA && u.cargo === 'supply') biggestLoad = Math.max(biggestLoad, u.food || 0);
      most = Math.max(most, town.food || 0);
      deliveries = g.stats.deliveries[UA] - start;
    });
    expect(deliveries >= 2, 'only ' + deliveries + ' trucks arrived');
    expect(biggestLoad <= 100, 'a truck carried ' + biggestLoad);
    expect(most <= 300, 'the stores reached ' + most);
    return deliveries + ' trucks, stores at most ' + most;
  }
);

// ================================================================== GZ-2 power
console.log('GZ-2 the power grid');

check('GZ-2-R1, GZ-2-R9', 'the power table, and no demand for nets, trenches, pylons and pumps', () => {
  const sources: Record<string, number> = { hq: 30, powerPlant: 90, generator: 20 };
  for (const [k, def] of Object.entries(STRUCTS))
    expect((def.power || 0) === (sources[k] || 0), k + ' feeds ' + def.power);
  for (const [k, def] of Object.entries(CIV_TYPES))
    expect((def.power || 0) === (k === 'power' ? 60 : 0), 'the civilian ' + k + ' feeds ' + def.power);
  for (const k of ['net', 'netLine', 'trench', 'pylon', 'pump'])
    expect(!STRUCTS[k].demand, k + ' draws ' + STRUCTS[k].demand);
});

check('GZ-2-R2', 'buildings link at an edge gap of 150, pylons at 190', () => {
  const at = (type: string, x: number) => ({ x, y: 0, r: 10, def: STRUCTS[type] }) as Struct;
  expect(powerLinked(at('barracks', 0), at('radar', 170)), 'a gap of 150 did not link');
  expect(!powerLinked(at('barracks', 0), at('radar', 171)), 'a gap of 151 linked');
  expect(powerLinked(at('barracks', 0), at('pylon', 210)), 'a gap of 190 to a pylon did not link');
  expect(!powerLinked(at('barracks', 0), at('pylon', 211)), 'a gap of 191 to a pylon linked');
});

check('GZ-2-R3, GZ-2-R4, GZ-2-R7', 'a field hospital heals only with power', () => {
  const g = quiet();
  clearSquads(g, UA);
  const hq = hqOf(g, UA);
  const lyptsi = g.site('Lyptsi');
  const dark = g.build('aidPost', UA, lyptsi.x, lyptsi.y + 90);
  const lit = g.build('aidPost', UA, hq.x + 110, hq.y - 110);
  const a = g.spawn('infantry', UA, dark.x + 20, dark.y);
  const b = g.spawn('infantry', UA, lit.x + 20, lit.y);
  a.hp = b.hp = 30;
  run(g, 10);
  expect(dark.pow === 0, 'the far hospital runs at ' + dark.pow);
  expect(lit.pow === 1, 'the hospital beside the headquarters runs at ' + lit.pow);
  expect(a.hp === 30, 'the squad at the dark hospital healed to ' + a.hp.toFixed(1));
  expect(b.hp > 40, 'the squad at the lit hospital is at ' + b.hp.toFixed(1));
});

check('GZ-2-R6', 'a factory with no power builds nothing', () => {
  const g = quiet();
  clearSquads(g, UA);
  const lyptsi = g.site('Lyptsi');
  const far = g.build('barracks', UA, lyptsi.x + 40, lyptsi.y + 120);
  const home = g.structs.find(s => s.team === UA && s.type === 'barracks' && s !== far)!;
  far.queue.push('infantry');
  home.queue.push('infantry');
  const before = g.units.length;
  run(g, 40);
  expect(far.queue.length === 1 && far.progress === 0, 'the dark barracks got to ' + far.progress);
  expect(home.queue.length === 0 && g.units.length > before, 'the powered barracks built nothing');
});

// ================================================================== GZ-3 batteries
console.log('GZ-3 drone batteries and charging');

check('GZ-3-R1', 'the battery table', () => {
  const table: Record<string, [number, number]> = {
    fpv: [70, 25],
    fiberFpv: [60, 25],
    mavic: [120, 20],
    interceptor: [80, 25],
    bomber: [160, 45],
  };
  for (const [k, [fly, swap]] of Object.entries(table))
    expect(
      UNITS[k].endurance === fly && UNITS[k].recharge === swap,
      k + ' has ' + UNITS[k].endurance + ' and ' + UNITS[k].recharge
    );
});

/** a squad well north of the headquarters with one FPV over it */
function squadAndDrone() {
  const g = quiet();
  clearSquads(g, UA);
  const hq = hqOf(g, UA);
  const squad = g.spawn('infantry', UA, hq.x, hq.y - 600);
  const drone = g.spawn('fpv', UA, hq.x + 60, hq.y - 640);
  run(g, 1);
  return { g, squad, drone };
}

check('GZ-3-R3', 'an airborne drone drains one second of battery a second', () => {
  const { g, drone } = squadAndDrone();
  const before = drone.batt!;
  run(g, 10);
  expect(near(before - drone.batt!, 10, 0.05), 'it lost ' + (before - drone.batt!).toFixed(2));
});

check(
  'GZ-3-R2, GZ-3-R4, GZ-3-R5, GZ-3-R8, GZ-3-R9, GZ-4-R3, GZ-4-R6',
  'a drone low on battery lands on its squad, swaps in half the time, and flies again full',
  () => {
    const { g, squad, drone } = squadAndDrone();
    drone.batt = 10;
    let landedAt = -1,
      swap = 0,
      fell = false,
      last = 0,
      aboard = false,
      backAt = -1;
    for (let i = 0; i < 40 / DT && backAt < 0; i++) {
      g.tick(DT);
      if (landedAt < 0 && drone.landed) {
        landedAt = g.gameTime;
        swap = drone.rechargeT!;
        last = drone.batt!;
        aboard = drone.carriedBy === squad && !drone.stowed;
      } else if (landedAt >= 0 && drone.landed) {
        if (drone.batt! < last - 1e-9) fell = true;
        last = drone.batt!;
      } else if (landedAt >= 0) backAt = g.gameTime;
    }
    expect(landedAt >= 0, 'it never landed');
    expect(near(swap, 12.5, 0.05), 'the swap beside a squad started at ' + swap.toFixed(2) + ' s');
    expect(aboard, 'it was not aboard its squad, unstowed');
    expect(!fell, 'its battery fell on the ground');
    expect(
      backAt >= 0 && near(backAt - landedAt, 12.5, 0.2),
      'it was down for ' + (backAt - landedAt).toFixed(2) + ' s'
    );
    expect(near(drone.batt!, 70, 0.05), 'it took off with ' + drone.batt!.toFixed(2));
    return 'down ' + (backAt - landedAt).toFixed(1) + ' s';
  }
);

/** a side with Full autonomy, no squads, and one FPV landed at its headquarters */
function droneAtWorks() {
  const g = quiet();
  clearSquads(g, UA);
  g.upgrades[UA].auto3 = true;
  const hq = hqOf(g, UA);
  const drone = g.spawn('fpv', UA, hq.x, hq.y + 30);
  run(g, 0.5);
  drone.batt = 10;
  let swap = -1;
  for (let i = 0; i < 20 / DT && swap < 0; i++) {
    g.tick(DT);
    if (drone.landed) swap = drone.rechargeT!;
  }
  return { g, drone, swap };
}

check('GZ-3-R6, GZ-3-R7', 'with no squad it lands at the headquarters and swaps in the full time', () => {
  const { drone, swap } = droneAtWorks();
  expect(drone.landed && !drone.carriedBy, 'it did not land at the headquarters');
  expect(near(swap, 25, 0.05), 'the swap at the headquarters started at ' + swap.toFixed(2) + ' s');
});

// ================================================================== GZ-4 carrying
console.log('GZ-4 squads carry drones');

check(
  'GZ-4-R1, GZ-4-R2, GZ-4-R3, GZ-4-R4, GZ-4-R5, GZ-4-R7, GZ-3-R4',
  'stow, ride along without draining, launch',
  () => {
    const { g, squad, drone } = squadAndDrone();
    g.apply(UA, { kind: 'stow', ids: [drone.id] });
    expect(drone.stowing, 'the stow order was not taken');
    run(g, 15);
    expect(drone.landed && drone.carriedBy === squad && drone.stowed && !drone.stowing, 'it is not aboard and stowed');
    g.apply(UA, { kind: 'stow', ids: [drone.id] });
    expect(
      drone.landed && drone.carriedBy === squad && drone.stowed && !drone.stowing,
      'a second stow order changed a landed drone'
    );
    squad.order = MOVE(squad.x + 200, squad.y);
    let fell = false,
      last = drone.batt!;
    run(g, 60, () => {
      if (drone.batt! < last - 1e-9) fell = true;
      last = drone.batt!;
    });
    expect(drone.landed && drone.carriedBy === squad, 'it left the squad by itself');
    expect(dist(drone, squad) < 12, 'it is ' + dist(drone, squad).toFixed(0) + ' from its squad');
    expect(!fell && drone.batt === 70, 'its battery is ' + drone.batt);
    expect(squad.carrying === 1, 'the squad counts ' + squad.carrying + ' aboard');
    g.apply(UA, { kind: 'launch', ids: [squad.id] });
    expect(!drone.landed && !drone.carriedBy && !drone.stowed, 'it did not launch');
    expect(drone.batt! >= 70 / 4, 'it launched with ' + drone.batt);
  }
);

check('GZ-4-R7', 'a drone launched in the middle of its swap has at least a quarter of its flight time', () => {
  const { g, squad, drone } = squadAndDrone();
  drone.batt = 20;
  g.apply(UA, { kind: 'stow', ids: [drone.id] });
  for (let i = 0; i < 20 / DT && !drone.landed; i++) g.tick(DT);
  expect(drone.landed && drone.rechargeT! > 10, 'it is not at the start of a swap');
  g.apply(UA, { kind: 'launch', ids: [squad.id] });
  expect(!drone.landed && drone.batt! >= 70 / 4 && drone.batt! <= 70, 'it launched with ' + drone.batt);
});

check('GZ-4-R8', 'a launch order leaves a drone that is not aboard a squad where it is', () => {
  const { g, drone } = droneAtWorks();
  expect(drone.landed, 'the drone is not landed at the headquarters');
  g.apply(UA, { kind: 'launch', ids: [drone.id] });
  expect(drone.landed, 'a drone landed at the headquarters was launched');
});

check('GZ-4-R10', 'a drone whose squad is destroyed is put off it, no longer stowed', () => {
  const { g, squad, drone } = squadAndDrone();
  g.apply(UA, { kind: 'stow', ids: [drone.id] });
  run(g, 15);
  expect(drone.carriedBy === squad && drone.stowed, 'it is not aboard and stowed');
  killUnit(g, squad, true);
  run(g, 0.5);
  expect(!drone.dead && !drone.carriedBy && !drone.stowed, 'it is still aboard a dead squad');
});

// ================================================================== GZ-5 operators
console.log('GZ-5 drone operators on both sides');

check('GZ-5-R1, GZ-5-R2', 'operators fly 3 or 6 drones, and both sides need them until Full autonomy', () => {
  const g = quiet();
  for (const T of [UA, RU]) {
    expect(g.opCap(T) === 3, 'an operator flies ' + g.opCap(T));
    expect(g.needsOperator(UNITS.fpv, T) && g.needsOperator(UNITS.mavic, T), 'side ' + T + ' flies without operators');
    g.upgrades[T].auto2 = true;
    expect(g.opCap(T) === 6, 'with swarm control an operator flies ' + g.opCap(T));
    g.upgrades[T].auto3 = true;
    expect(!g.needsOperator(UNITS.fpv, T), 'an FPV still needs an operator under Full autonomy');
    expect(g.needsOperator(UNITS.fiberFpv, T), 'a fiber-optic FPV needs no operator under Full autonomy');
  }
});

check('GZ-5-R3, GZ-5-R4', 'a new drone links to a squad with a free slot, and is grounded without one', () => {
  const g = quiet();
  clearSquads(g, UA);
  const hq = hqOf(g, UA);
  const alone = g.spawn('fpv', UA, hq.x, hq.y - 500);
  expect(alone.grounded && !alone.operator, 'with no squad it is not grounded');
  const squad = g.spawn('infantry', UA, hq.x + 40, hq.y - 500);
  const free = g.freeSlots(UA);
  const linked = g.spawn('fpv', UA, hq.x + 60, hq.y - 520);
  expect(!linked.grounded && linked.operator === squad, 'with a free slot it did not link');
  run(g, 1);
  expect(g.freeSlots(UA) < free, 'no slot was taken up');
});

check('GZ-5-R5', 'the operator table', () => {
  const flies = Object.keys(UNITS)
    .filter(k => UNITS[k].operator)
    .sort()
    .join(', ');
  expect(flies === 'defector, infantry, merc', 'squads with operators: ' + flies);
});

// ================================================================== GZ-6 nets
console.log('GZ-6 anti-drone nets');

check('GZ-6-R2, GZ-6-R3', 'a net takes a quarter of damage from the air and all of it from the ground', () => {
  const g = quiet();
  const hq = hqOf(g, UA);
  for (const type of ['net', 'netLine']) {
    const net = g.build(type, UA, hq.x - 300, hq.y - 300);
    applyDamage(g, net, 100, RU, true);
    expect(is(net.hp, 195), 'after 100 from the air a ' + type + ' has ' + net.hp);
    applyDamage(g, net, 100, RU, false);
    expect(is(net.hp, 95), 'after 100 from the ground a ' + type + ' has ' + net.hp);
  }
});

check('GZ-6-R4, GZ-6-R5', 'a gun fires in the open and holds its fire under a net', () => {
  const shells = (netted: boolean) => {
    const g = quiet();
    clearSquads(g, UA);
    const hq = hqOf(g, UA);
    const gun = g.spawn('howitzer', UA, hq.x, hq.y - 200);
    gun.ammo = 12;
    if (netted) g.build('net', RU, gun.x, gun.y);
    const target = g.build('radar', RU, gun.x, gun.y - 380);
    g.spawn('infantry', UA, gun.x, gun.y - 250);
    gun.order = { kind: 'bombard', x: target.x, y: target.y, target: null };
    run(g, 15);
    return 12 - gun.ammo;
  };
  const open = shells(false),
    under = shells(true);
  expect(open >= 1, 'in the open it fired ' + open);
  expect(under === 0, 'under an enemy net it fired ' + under);
  return open + ' shells in the open, none under a net';
});

check('GZ-6-R1, GZ-6-R8', 'a net catches about 95 FPVs in 100 and 60 Lancets in 100, and no heavy bomber', () => {
  const g = quiet();
  const hq = hqOf(g, UA);
  const net = g.build('net', RU, hq.x - 300, hq.y - 300);
  const lancetNet = g.build('net', UA, hq.x + 600, hq.y - 600);
  const caught = (type: string, team: number, at: { x: number; y: number }) => {
    let n = 0;
    for (let i = 0; i < 400; i++) {
      const d = g.spawn(type, team, at.x + 20, at.y + 20);
      updateNets(g, DT);
      if (d.dead) n++;
      else d.dead = true;
    }
    g.units = g.units.filter(u => !u.dead);
    return n / 400;
  };
  const fpv = caught('fpv', UA, net),
    fiber = caught('fiberFpv', UA, net),
    lancet = caught('lancet', RU, lancetNet),
    bomber = caught('bomber', UA, net);
  expect(fpv > 0.91 && fpv < 0.99, 'FPVs caught ' + fpv);
  expect(fiber > 0.91 && fiber < 0.99, 'fiber FPVs caught ' + fiber);
  expect(lancet > 0.5 && lancet < 0.7, 'Lancets caught ' + lancet);
  expect(bomber === 0, 'heavy bombers caught ' + bomber);
  return 'FPV ' + fpv + ', fiber ' + fiber + ', Lancet ' + lancet + ', bomber ' + bomber;
});

check('GZ-6-R9', "a warhead that gets through hits at half strength under its target's own net, full under an enemy net", () => {
  const hit = (net: number) => {
    const g = quiet();
    clearSquads(g, UA);
    const hq = hqOf(g, UA);
    const sq = g.spawn('infantry', UA, hq.x - 400, hq.y - 400);
    if (net >= 0) g.build('net', net, sq.x + 10, sq.y);
    const fpv = g.spawn('fpv', RU, sq.x, sq.y - 30);
    const before = sq.hp;
    applyDamage(g, sq, 40, RU, true, fpv);
    return before - sq.hp;
  };
  const open = hit(-1),
    own = hit(UA),
    enemy = hit(RU);
  expect(open > 0 && Math.abs(own - open * 0.5) < 1e-6, 'under its own net ' + own + ' of ' + open);
  expect(Math.abs(enemy - open) < 1e-6, 'under an enemy net ' + enemy + ' of ' + open);
  return open.toFixed(1) + ' in the open, ' + own.toFixed(1) + ' under its own net';
});

// ================================================================== GZ-7 repair crews
console.log('GZ-7 repair crews');

check('GZ-7-R1, GZ-7-R2, GZ-7-R4', 'a crew drives out, mends a pylon at 30 a second, and drives home', () => {
  const g = quiet();
  clearSquads(g, UA);
  const hq = hqOf(g, UA);
  const pylon = g.build('pylon', UA, hq.x + 160, hq.y - 160);
  pylon.hp = 30;
  let sentAt = -1,
    firstRise = -1,
    wholeAt = -1,
    homeAt = -1,
    last = pylon.hp;
  for (let i = 0; i < 120 / DT && homeAt < 0; i++) {
    g.tick(DT);
    const crew = g.units.some(u => u.type === 'repairTruck' && !u.dead);
    if (sentAt < 0 && crew) sentAt = g.gameTime;
    if (firstRise < 0 && pylon.hp > last) firstRise = g.gameTime;
    if (wholeAt < 0 && pylon.hp >= pylon.def.hp) wholeAt = g.gameTime;
    if (wholeAt >= 0 && !crew) homeAt = g.gameTime;
    last = pylon.hp;
  }
  expect(sentAt >= 0 && sentAt <= 25, 'a crew left at ' + sentAt.toFixed(1) + ' s');
  expect(wholeAt >= 0, 'the pylon was never mended');
  const rate = (pylon.def.hp - 30) / (wholeAt - firstRise);
  expect(near(rate, 30, 1.5), 'it was mended at ' + rate.toFixed(1) + ' a second');
  expect(homeAt >= 0, 'the crew never went home');
  return 'sent at ' + sentAt.toFixed(0) + ' s, ' + rate.toFixed(1) + ' hit points a second';
});

check('GZ-7-R3, GZ-7-R6, GZ-7-R7', 'with no crew a net stays damaged, while a barracks mends itself', () => {
  const g = quiet();
  clearSquads(g, UA);
  const hq = hqOf(g, UA);
  g.repairT = [1e9, 1e9];
  const net = g.build('net', UA, hq.x - 300, hq.y - 300);
  const pylon = g.build('pylon', UA, hq.x + 160, hq.y - 160);
  const barracks = g.structs.find(s => s.team === UA && s.type === 'barracks')!;
  net.hp = 100;
  pylon.hp = 30;
  barracks.hp = 200;
  run(g, 60);
  expect(net.hp === 100 && pylon.hp === 30, 'the net has ' + net.hp + ' and the pylon ' + pylon.hp);
  expect(barracks.hp > 200, 'the barracks has ' + barracks.hp);
});

check('GZ-7-R5', 'a repair crew has no weapon', () => {
  expect(UNITS.repairTruck.dmg === 0 && !UNITS.repairTruck.targets, 'it does ' + UNITS.repairTruck.dmg + ' damage');
});

// ================================================================== GZ-8 durability
console.log('GZ-8 how much a building can take');

check('GZ-8-R1', 'the durability table', () => {
  const built: Record<string, number> = {
    hq: 2000,
    barracks: 480,
    droneWorks: 520,
    armorPlant: 700,
    artyDepot: 520,
    radar: 340,
    net: 220,
    netLine: 220,
    pump: 260,
    aidPost: 210,
    generator: 170,
    powerPlant: 450,
    pylon: 120,
    derrick: 200,
    silo: 175,
    pontoon: 150,
    minefield: 60,
    trench: 170,
  };
  const civilian: Record<string, number> = { apartments: 320, hospital: 270, school: 230, power: 240, market: 200 };
  for (const [k, hp] of Object.entries(built)) expect(STRUCTS[k]?.hp === hp, k + ' has ' + STRUCTS[k]?.hp);
  for (const [k, hp] of Object.entries(civilian))
    expect(CIV_TYPES[k]?.hp === hp, 'the civilian ' + k + ' has ' + CIV_TYPES[k]?.hp);
  const extra = Object.keys(STRUCTS).filter(k => !(k in built));
  expect(extra.length === 0, 'buildings missing from the table: ' + extra.join(', '));
});

// ================================================================== GZ-9 winning
console.log('GZ-9 winning');

check('GZ-8-R2, GZ-8-R3, GZ-9-R1, GZ-9-R5', 'a destroyed headquarters ends the game for the other side', () => {
  const g = quiet();
  const hq = hqOf(g, RU);
  expect(hq.hp === 2000, 'the headquarters starts at ' + hq.hp);
  applyDamage(g, hq, 1999, UA, false);
  expect(!g.gameOver, 'it fell with a hit point left');
  applyDamage(g, hq, 1, UA, false);
  expect(g.gameOver && g.winner === UA, 'game over: ' + g.gameOver + ', winner ' + g.winner);
  const t = g.gameTime;
  run(g, 1);
  expect(g.gameTime === t, 'the clock moved after the game was over');
});

check(
  'GZ-9-R2, GZ-9-R3, GZ-9-R4',
  'holding every town for 180 seconds wins, and losing one starts the count again',
  () => {
    const g = quiet();
    clearSquads(g, UA);
    clearSquads(g, RU);
    const hold = (team: number) => {
      for (const d of g.depots) {
        d.owner = team;
        d.cap = 0;
        d.capTeam = -1;
      }
    };
    hold(UA);
    run(g, 100);
    expect(near(g.holdT[UA], 100, 0.1), 'after 100 s the count is ' + g.holdT[UA].toFixed(1));
    g.depots[0].owner = RU;
    run(g, 1);
    expect(g.holdT[UA] === 0, 'with a town lost the count is ' + g.holdT[UA]);
    hold(UA);
    run(g, 179);
    expect(!g.gameOver, 'the game ended before 180 s');
    run(g, 1.5);
    expect(g.gameOver && g.winner === UA, 'game over: ' + g.gameOver + ', winner ' + g.winner);
  }
);

// ================================================================== GZ-10 and GZ-11: a game between two computer opponents
console.log('GZ-10 the computer opponent, GZ-11 what the page tells the player');

{
  let g: Game | null = null;
  const unpaid: string[] = [];
  const stows = [0, 0],
    launches = [0, 0];
  let bought = 0;
  const play = () => {
    if (g) return g;
    g = new Game({ seed: 4, bots: [true, true], difficulty: 1, map: 'kharkiv' });
    const squadsQueued = (team: number) =>
      g!.structs.reduce((n, s) => n + (s.team === team && !s.dead ? s.queue.filter(t => UNITS[t].troop).length : 0), 0);
    const aboard = new Map<number, boolean>();
    let queued = [squadsQueued(UA), squadsQueued(RU)];
    let larder = [g.food[UA], g.food[RU]];
    let delivered = [g.stats.deliveries[UA], g.stats.deliveries[RU]];
    for (let i = 0; i < 480 / DT && !g.gameOver; i++) {
      g.tick(DT);
      for (const T of [UA, RU]) {
        const now = squadsQueued(T);
        // a grain or oil truck arriving on the same tick hides the payment: skip that tick
        if (now > queued[T] && g.stats.deliveries[T] === delivered[T]) {
          bought += now - queued[T];
          const paid = larder[T] - g.food[T];
          if (paid < 100 * (now - queued[T]) - 2)
            unpaid.push(
              (T === UA ? 'Ukraine' : 'Russia') + ' at ' + g.gameTime.toFixed(0) + ' s paid ' + paid.toFixed(1)
            );
        }
        queued[T] = now;
        larder[T] = g.food[T];
        delivered[T] = g.stats.deliveries[T];
      }
      for (const u of g.units) {
        if (u.dead || !u.def.air) continue;
        const was = aboard.get(u.id),
          is = !!(u.landed && u.carriedBy);
        if (was === false && is && u.stowed) stows[u.team]++;
        if (was === true && !is && !u.landed) launches[u.team]++;
        aboard.set(u.id, is);
      }
    }
    return g;
  };

  check('GZ-1-R4, GZ-10-R11', 'the computer opponent pays 100 rations for every squad it queues', () => {
    play();
    expect(bought >= 5, 'it queued only ' + bought + ' squads');
    expect(unpaid.length === 0, unpaid.length + ' of ' + bought + ' squads were not paid for, the first: ' + unpaid[0]);
    return bought + ' squads';
  });

  check('GZ-10-R13, GZ-10-R14', 'both computer opponents stow drones on squads and launch them', () => {
    play();
    expect(stows[UA] > 0 && stows[RU] > 0, 'stowed: ' + stows.join(' and '));
    expect(launches[UA] > 0 && launches[RU] > 0, 'launched: ' + launches.join(' and '));
    return 'stowed ' + stows.join(' and ') + ', launched ' + launches.join(' and ');
  });

  check('GZ-11-R12', 'the report names what hurt most and the best unit', () => {
    const report = endReport(play(), UA);
    expect(
      report.some(l => l.startsWith('What hurt you most')),
      'no line for what hurt most'
    );
    expect(
      report.some(l => l.startsWith('Your best unit')),
      'no line for the best unit'
    );
    return report.length + ' lines';
  });
}

check('GZ-11-R7', 'a squad that takes a town has it on its record', () => {
  const g = quiet();
  clearSquads(g, UA);
  const town = g.site('Lyptsi');
  const squad = g.spawn('infantry', UA, town.x, town.y);
  run(g, 10);
  expect(town.owner === UA, 'the town was not taken');
  expect((squad.history || []).includes('took Lyptsi'), 'its record is ' + JSON.stringify(squad.history));
});

// ================================================================== GZ-12 campaign
console.log('GZ-12 the campaign thread');

check('GZ-12-R1, GZ-12-R2, GZ-12-R3, GZ-12-R5', 'veterans, research and a harder enemy carry to the next level', () => {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  const first = quiet();
  const vet = first.units.find(u => u.team === UA && u.type === 'infantry')!;
  vet.kills = 5;
  vet.history = ['took Lyptsi'];
  first.upgrades[UA].relay = true;
  recordCampaign(first, UA, 'boots', false);
  const saved = loadCampaign(UA);
  expect(saved && saved.vets.length === 1 && saved.lastLost, 'nothing was saved');
  const next = quiet({ difficulty: 0.5 });
  applyCampaign(next, UA, saved);
  const carried = next.units.find(u => u.team === UA && u.type === 'infantry' && u.kills === 5);
  expect(
    carried && carried.callsign === vet.callsign && carried.tours === 1,
    'no squad carries the kills, callsign and tour'
  );
  expect(carried.history![0] === 'took Lyptsi', 'its record was not carried');
  expect(next.upgrades[UA].relay, 'the research was not carried');
  expect(
    near(next.difficulty, 0.5 + LOSS_PENALTY, 1e-9) && LOSS_PENALTY === 0.15,
    'the opponent is at ' + next.difficulty
  );
});

// ================================================================== GZ-15 snow and mud
console.log('GZ-15 snow that settles, and mud');

/** hold one kind of weather for the rest of the game */
const weather = (g: Game, kind: WeatherKind) => {
  g.weather = { kind, until: 1e9, next: kind, warned: true };
};

check('GZ-15-R1, GZ-15-R2', 'snow builds at 0.2 cm a second and stops at 30 cm', () => {
  const g = quiet();
  weather(g, 'snow');
  run(g, 60);
  expect(near(g.snow, 12, 0.05), 'after a minute ' + g.snow.toFixed(2) + ' cm lies');
  run(g, 120);
  expect(g.snow === 30 && SNOW.max === 30, 'after three minutes ' + g.snow + ' cm lies');
});

check('GZ-15-R3, GZ-15-R4, GZ-15-R5', 'snow melts by day and in rain, and not at night', () => {
  const lies = (kind: WeatherKind, night: boolean, winter = false) => {
    const g = quiet();
    weather(g, kind);
    if (night) g.dayOffset = 300;
    g.winter = winter;
    g.snow = 10;
    let rose = false,
      last = g.snow;
    run(g, 50, () => {
      if (g.snow > last) rose = true;
      last = g.snow;
    });
    expect(!rose, 'snow was added without snowfall');
    expect(g.isNight() === night, 'the test meant ' + (night ? 'night' : 'day'));
    return g.snow;
  };
  expect(near(lies('clear', false), 8, 0.02), 'a clear day left ' + lies('clear', false).toFixed(2));
  expect(near(lies('fog', false), 9, 0.02), 'fog by day left ' + lies('fog', false).toFixed(2));
  expect(near(lies('rain', false), 2.5, 0.02), 'rain left ' + lies('rain', false).toFixed(2));
  expect(lies('clear', true) === 10 && lies('fog', true) === 10, 'snow melted at night');
  expect(near(lies('clear', false, true), 9, 0.02), 'a clear winter day left ' + lies('clear', false, true).toFixed(2));
});

check('GZ-15-R6', 'a winter game starts with 12 cm of snow', () => {
  const g = quiet({ start: 'winter' });
  expect(g.snow === 12, g.snow + ' cm lies');
});

check(
  'GZ-15-R7, GZ-15-R8, GZ-15-R9, GZ-15-R10',
  'deep snow slows boots and wheels most, roads and tracks less, aircraft not at all',
  () => {
    const g = quiet();
    clearSquads(g, UA);
    const hq = hqOf(g, UA);
    g.snow = 30;
    const squad = g.spawn('infantry', UA, hq.x - 100, hq.y - 700);
    const tank = g.spawn('tank', UA, hq.x - 140, hq.y - 700);
    const drone = g.spawn('bomber', UA, hq.x - 120, hq.y - 720);
    squad.onRoad = tank.onRoad = false;
    expect(near(g.snowMul(squad), 0.6, 1e-9), 'a squad off the road keeps ' + g.snowMul(squad));
    expect(near(g.snowMul(tank), 0.8, 1e-9), 'a tank off the road keeps ' + g.snowMul(tank));
    expect(g.snowMul(drone) === 1 && g.moveMul(drone) === 1, 'an aircraft keeps ' + g.snowMul(drone));
    squad.onRoad = tank.onRoad = true;
    expect(near(g.snowMul(squad), 0.86, 1e-9), 'a squad on a road keeps ' + g.snowMul(squad));
    expect(near(g.snowMul(tank), 0.93, 1e-9), 'a tank on a road keeps ' + g.snowMul(tank));
    g.snow = 15;
    squad.onRoad = false;
    expect(near(g.snowMul(squad), 0.8, 1e-9), 'at half depth a squad keeps ' + g.snowMul(squad));
    // and the ground it really covers: one second in the open, with and without snow
    const walked = (snow: number) => {
      const h = quiet();
      clearSquads(h, UA);
      h.snow = snow;
      const u = h.spawn('infantry', UA, hq.x - 100, hq.y - 700);
      const x0 = u.x;
      u.order = MOVE(u.x + 600, u.y);
      run(h, 1);
      return u.x - x0;
    };
    const ratio = walked(30) / walked(0);
    expect(near(ratio, 0.6, 0.02), 'in 30 cm a squad covered ' + ratio.toFixed(3) + ' of the ground');
    return 'squad covers ' + ratio.toFixed(2) + ' of the ground';
  }
);

check(
  'GZ-15-R11, GZ-15-R12, GZ-15-R13, GZ-15-R15, GZ-15-R16',
  'vehicles leave tracks in snow, a side knows the ones it has seen, and they fill in or melt away',
  () => {
    const g = quiet();
    clearSquads(g, UA);
    clearSquads(g, RU);
    const open = dryGround(g);
    g.snow = 10;
    const tank = g.spawn('tank', UA, open.x, open.y);
    const squad = g.spawn('infantry', UA, open.x, open.y - 60);
    // other vehicles on the map leave tracks too: a track belongs to a unit if it ends where that unit has been
    const been = new Map<Unit, { x: number; y: number }[]>([
      [tank, []],
      [squad, []],
    ]);
    const walk = (seconds: number) =>
      run(g, seconds, () => {
        for (const [u, pts] of been) pts.push({ x: u.x, y: u.y });
      });
    const of = (u: Unit) => g.tracks.filter(t => been.get(u)!.some(q => Math.hypot(q.x - t.x1, q.y - t.y1) < 1));
    const along = (_y: number) => of(tank);
    tank.order = MOVE(tank.x + 300, tank.y);
    squad.order = MOVE(squad.x + 300, squad.y);
    walk(12);
    const made = of(tank).length;
    expect(made >= 8, 'only ' + made + ' stretches of track behind the tank');
    expect(of(squad).length === 0, 'a squad left ' + of(squad).length + ' stretches of track');
    expect(
      along(tank.y).every(t => t.seen[UA]),
      'its own side does not know a track'
    );
    expect(
      along(tank.y).every(t => !t.seen[RU]),
      'the other side knows a track it never saw'
    );
    const scout = g.spawn('infantry', RU, tank.x - 150, tank.y + 40);
    // the tank can shoot troops now: the scout must live long enough to look
    scout.hp = 1e6;
    walk(2);
    expect(
      along(tank.y).some(t => t.seen[RU]),
      'a unit beside the tracks did not make them known to its side'
    );
    killUnit(g, scout, true);
    tank.order = IDLE();
    weather(g, 'snow');
    run(g, SNOW.cover / SNOW.fall + 2);
    expect(along(tank.y).length === 0, along(tank.y).length + ' stretches survived 5 cm of fresh snow');
    // and melting
    weather(g, 'clear');
    tank.order = MOVE(tank.x - 200, tank.y);
    walk(8);
    expect(along(tank.y).length > 0, 'no new tracks');
    g.snow = 1.9;
    run(g, 0.1);
    expect(g.tracks.length === 0, 'tracks stayed after the snow had gone');
    return made + ' stretches';
  }
);

check('GZ-15-R18, GZ-15-R19', 'rain soaks the ground in a minute and it dries in two and a half', () => {
  const g = quiet();
  weather(g, 'rain');
  run(g, 30);
  expect(near(g.mud, 0.5, 0.01), 'after 30 s of rain the ground is ' + g.mud.toFixed(3) + ' wet');
  run(g, 40);
  expect(is(g.mud, 1), 'after 70 s of rain the ground is ' + g.mud + ' wet');
  weather(g, 'clear');
  run(g, 75);
  expect(near(g.mud, 0.5, 0.01), 'after 75 dry seconds the ground is ' + g.mud.toFixed(3) + ' wet');
  run(g, 80);
  expect(is(g.mud, 0), 'after 155 dry seconds the ground is ' + g.mud + ' wet');
});

/**
 * A point 40 from the middle of a river stretch, and the direction the river runs. It is off the roads, in the
 * open, and far from every building: guns parked beside a base would shell it and end the game.
 */
function riverside(g: Game) {
  for (const [a, b] of g.terrain.waterSegs) {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 60) continue;
    const dx = (b.x - a.x) / len,
      dy = (b.y - a.y) / len;
    const p = { x: (a.x + b.x) / 2 - dy * 40, y: (a.y + b.y) / 2 + dx * 40 };
    if (
      !g.terrain.onRoadAt(p.x, p.y) &&
      !g.terrain.inWater(p.x, p.y) &&
      !g.terrain.nearBridge(p.x, p.y, 200) &&
      g.terrain.coverOf(p.x, p.y) === 'open' &&
      g.structs.every(st => Math.hypot(st.x - p.x, st.y - p.y) > 700)
    )
      return { ...p, dx, dy };
  }
  throw new Error('the map has no river bank away from a road');
}

/** a point in the open with no water within 300 */
function dryGround(g: Game) {
  for (let x = 300; x < 3000; x += 150)
    for (let y = 300; y < 2400; y += 150)
      if (!g.terrain.lowGround(x, y, 300) && !g.terrain.inWater(x, y) && g.terrain.coverOf(x, y) === 'open')
        return { x, y };
  throw new Error('the map has no ground far from water');
}
/** a point in a town that is within reach of a river, off the roads; null if the map has none */
function townByRiver(g: Game) {
  for (const t of g.terrain.urbanPx)
    for (let a = 0; a < 16; a++) {
      const x = t.x + Math.cos(a) * t.r * 0.5,
        y = t.y + Math.sin(a) * t.r * 0.5;
      if (
        g.terrain.lowGround(x, y, MUD.lowR) &&
        g.terrain.coverOf(x, y) === 'urban' &&
        !g.terrain.onRoadAt(x, y) &&
        !g.terrain.inWater(x, y)
      )
        return { x, y };
    }
  return null;
}

check(
  'GZ-15-R20, GZ-15-R21, GZ-15-R22, GZ-15-R23',
  'on soaked low ground wheels are in mud at half speed; tracks, boots and dry ground are not',
  () => {
    const g = quiet();
    clearSquads(g, UA);
    const bank = riverside(g);
    const far = dryGround(g);
    const street = townByRiver(g);
    expect(g.terrain.lowGround(bank.x, bank.y, MUD.lowR), 'the river bank is not low ground');
    expect(!g.terrain.lowGround(far.x, far.y, MUD.lowR), 'ground far from water is low ground');
    const gun = g.spawn('howitzer', UA, bank.x, bank.y);
    const tank = g.spawn('tank', UA, bank.x + 10, bank.y + 10);
    const squad = g.spawn('infantry', UA, bank.x - 10, bank.y - 10);
    const dry = g.spawn('howitzer', UA, far.x, far.y);
    const inTown = street ? g.spawn('howitzer', UA, street.x, street.y) : null;
    run(g, 1);
    expect(!gun.inMud && g.mudMul(gun) === 1, 'a gun is in mud on dry ground');
    weather(g, 'rain');
    g.mud = 1;
    run(g, 1);
    expect(
      gun.inMud && near(g.mudMul(gun), 0.5, 1e-9),
      'the gun on the bank: in mud ' + gun.inMud + ', keeps ' + g.mudMul(gun)
    );
    expect(!tank.inMud && !squad.inMud, 'a tank or a squad is in mud');
    expect(!dry.inMud && g.mudMul(dry) === 1, 'a gun far from water is in mud');
    expect(!inTown || !inTown.inMud, 'a gun in a town by a river is in mud');
    g.mud = 0.6;
    expect(near(g.mudMul(gun), 0.7, 1e-9), 'at 60 percent wet the gun keeps ' + g.mudMul(gun));
  }
);

check(
  'GZ-15-R24, GZ-15-R25, GZ-15-R26, GZ-15-R27',
  'wheels driving through mud bog down by chance, sit still, and drive on',
  () => {
    const g = quiet();
    clearSquads(g, UA);
    const bank = riverside(g);
    weather(g, 'rain');
    g.mud = 1;
    const guns: Unit[] = [];
    for (let i = 0; i < 20; i++)
      guns.push(g.spawn('howitzer', UA, bank.x + bank.dx * (i - 10) * 3, bank.y + bank.dy * (i - 10) * 3));
    let bogs = 0,
      longest = 0,
      shortest = 99,
      exposed = 0,
      movedWhileBogged = false,
      reboggedTooSoon = false,
      droveOn = false;
    const was = new Map(guns.map(u => [u.id, { bog: 0, x: u.x, y: u.y, freeAt: -99, leg: 1 }]));
    run(g, 90, () => {
      for (const u of guns) {
        const w = was.get(u.id)!;
        // drive up and down a short stretch of the bank, so that each gun stays on the low ground
        if (u.order.kind === 'idle') {
          w.leg = -w.leg;
          u.order = MOVE(bank.x + bank.dx * 50 * w.leg, bank.y + bank.dy * 50 * w.leg);
        }
        const bog = u.bogT && u.bogT > 0 ? u.bogT : 0;
        if (bog > 0 && w.bog === 0) {
          bogs++;
          longest = Math.max(longest, bog);
          shortest = Math.min(shortest, bog);
          if (g.gameTime - w.freeAt < MUD.safe - 1) reboggedTooSoon = true;
        } else if (bog > 0 && w.bog > 0 && Math.hypot(u.x - w.x, u.y - w.y) > 0.5) movedWhileBogged = true;
        if (bog === 0 && w.bog > 0) w.freeAt = g.gameTime;
        if (bog === 0 && w.freeAt > 0 && Math.hypot(u.x - w.x, u.y - w.y) > 0.01) droveOn = true;
        // seconds in which this gun could have bogged
        if (u.inMud && bog === 0 && !(u.bogSafeT && u.bogSafeT > 0)) exposed += DT;
        w.bog = bog;
        w.x = u.x;
        w.y = u.y;
      }
    });
    const expected = exposed * MUD.bogChance;
    expect(!g.gameOver, 'the game ended during the test');
    expect(expected >= 8, 'the guns spent only ' + exposed.toFixed(0) + ' s where they could bog');
    expect(
      bogs >= expected * 0.5 && bogs <= expected * 1.6,
      bogs + ' bogs where about ' + expected.toFixed(1) + ' were expected'
    );
    expect(
      shortest >= MUD.bogMin - 0.5 && longest <= MUD.bogMax,
      'a bog lasted ' + shortest.toFixed(1) + ' to ' + longest.toFixed(1) + ' s'
    );
    expect(!movedWhileBogged, 'a bogged gun moved');
    expect(!reboggedTooSoon, 'a gun bogged again within 12 s of getting out');
    expect(droveOn, 'no gun drove on after it was dug out');
    return bogs + ' bogs in ' + exposed.toFixed(0) + ' s of driving in mud, about ' + expected.toFixed(0) + ' expected';
  }
);

check('GZ-15-R28', 'a bogged supply truck is not removed for standing still', () => {
  const g = quiet();
  clearSquads(g, UA);
  g.capture('Lyptsi', UA);
  let truck = null;
  for (let i = 0; i < 20 / DT && !truck; i++) {
    g.tick(DT);
    truck = g.units.find(u => u.team === UA && u.cargo === 'supply' && !u.dead) || null;
  }
  expect(truck, 'no supply truck left for the town');
  run(g, 3);
  truck.bogT = 15;
  const at = { x: truck.x, y: truck.y };
  run(g, 14);
  expect(!truck.dead, 'the bogged truck was removed');
  expect(dist(truck, at) < 0.5, 'the bogged truck moved ' + dist(truck, at).toFixed(1));
  run(g, 6);
  expect(!truck.dead && dist(truck, at) > 20, 'the truck did not drive on after it was dug out');
});

// ================================================================== GZ-13 pace
console.log('GZ-13 pace, watching, and playing without a server');

check('GZ-13-R1, GZ-13-R2', 'five sixths of a second a second, five ticks a turn', () => {
  expect(PACE === 5 / 6, 'the pace is ' + PACE);
  expect(TICKS_PER_TURN === 5, 'a turn is ' + TICKS_PER_TURN + ' ticks');
  const session = new LocalSession(quiet(), UA);
  session.advance(0.24);
  expect(
    near(session.game.gameTime, 0.2, DT),
    '0.24 s of real time gave ' + session.game.gameTime.toFixed(3) + ' s of game time'
  );
});

check(
  'GZ-13-R4, GZ-13-R12, GZ-13-R13',
  'a watched skirmish keeps real funds and people whatever difficulty its address names',
  () => {
    const read: [unknown, number][] = [
      ['normal', DIFFICULTY.normal],
      ['Hard', DIFFICULTY.hard],
      ['easy', DIFFICULTY.easy],
      ['0.5', 0.5],
      ['0.95', 0.95],
      ['junk', DIFFICULTY.normal],
      [undefined, DIFFICULTY.normal],
      ['', DIFFICULTY.normal],
      ['-1', DIFFICULTY.normal],
      ['Infinity', DIFFICULTY.normal],
    ];
    for (const [raw, want] of read)
      expect(parseDifficulty(raw) === want, 'diff=' + String(raw) + ' read as ' + parseDifficulty(raw));
    expect(parseSide('1') === 1 && parseSide('0') === 0 && parseSide('x') === 0, 'a side other than 1 is Ukraine');
    // the address diff=normal used to reach the game as Number('normal'), which is NaN
    const g = new Game({ seed: 3, bots: [true, true], difficulty: NaN, start: 'standard', map: 'kharkiv' });
    expect(g.difficulty === DIFFICULTY.normal, 'a NaN difficulty became ' + g.difficulty);
    run(g, 90);
    for (const T of [UA, RU]) {
      expect(Number.isFinite(g.funds[T]), 'side ' + T + ' has ' + g.funds[T] + ' funds');
      expect(Number.isFinite(g.people[T].total), 'side ' + T + ' has ' + g.people[T].total + ' people');
    }
    const row = endScreenStats(g, UA).find(r => r[1] === 'Resources at the end');
    expect(row && !row[0].includes('NaN'), 'the end screen reads ' + (row ? row[0] : 'no resources row'));
    return row![0];
  }
);

// ================================================================== GZ-16 two players sharing one army
console.log('GZ-16 two players sharing one army');

/** two squads north of the headquarters, with nothing else of that side's infantry on the map */
function twoSquads() {
  const g = quiet();
  clearSquads(g, UA);
  const hq = hqOf(g, UA);
  const a = g.spawn('infantry', UA, hq.x - 60, hq.y - 500);
  const b = g.spawn('infantry', UA, hq.x + 60, hq.y - 500);
  run(g, 0.5);
  return { g, a, b, hq };
}
/** what a unit is doing, as a plain string: the compiler does not know an order has just changed it */
const doing = (u: Unit): string => u.order.kind;
const moveTo = (ids: number[], x: number, y: number) => ({ kind: 'move', ids, x, y, formation: 'ring' }) as const;

check('GZ-16-R3, GZ-16-R4', 'a selection is held for its player and freed when the selection changes', () => {
  const { g, a, b } = twoSquads();
  g.apply(UA, { kind: 'claim', ids: [a.id] }, 0);
  expect(a.heldBy === 0 && b.heldBy === undefined, 'after selecting the first: ' + a.heldBy + ', ' + b.heldBy);
  g.apply(UA, { kind: 'claim', ids: [b.id] }, 0);
  expect(a.heldBy === undefined && is(b.heldBy!, 0), 'after selecting the second: ' + a.heldBy + ', ' + b.heldBy);
  g.apply(UA, { kind: 'claim', ids: [] }, 0);
  expect(b.heldBy === undefined, 'an empty selection left the squad held');
});

check(
  'GZ-16-R2, GZ-16-R5, GZ-16-R6',
  'a held squad cannot be taken or ordered by the other player, and an order with no seat goes through',
  () => {
    const { g, a } = twoSquads();
    g.apply(UA, { kind: 'claim', ids: [a.id] }, 0);
    g.apply(UA, { kind: 'claim', ids: [a.id] }, 1);
    expect(a.heldBy === 0, 'the second player took a held squad: ' + a.heldBy);
    g.apply(UA, moveTo([a.id], a.x, a.y - 300), 1);
    expect(doing(a) === 'idle', 'the other player moved a held squad');
    g.apply(UA, { kind: 'dig', ids: [a.id] }, 1);
    expect(doing(a) === 'idle', 'the other player dug in a held squad');
    g.apply(UA, moveTo([a.id], a.x, a.y - 300));
    expect(doing(a) === 'move', 'an order with no seat was held back');
    g.apply(UA, moveTo([a.id], a.x + 200, a.y), 0);
    expect(doing(a) === 'move' && near(a.order.x, a.x + 200, 1), 'the holder could not order the squad');
  }
);

check('GZ-16-R8', 'of two selections of one free squad in one turn, the first is the one that holds', () => {
  const { g, a, b } = twoSquads();
  g.apply(UA, { kind: 'claim', ids: [a.id, b.id] }, 1);
  g.apply(UA, { kind: 'claim', ids: [a.id] }, 0);
  expect(a.heldBy === 1 && b.heldBy === 1, 'the later selection won: ' + a.heldBy);
});

check('GZ-16-R7', 'a held factory takes no production, cancellation or rally point from the other player', () => {
  const g = quiet();
  const barracks = g.structs.find(s => s.team === UA && s.type === 'barracks')!;
  g.funds[UA] = 5000;
  const rally = { x: barracks.rally.x, y: barracks.rally.y };
  g.apply(UA, { kind: 'claim', ids: [barracks.id] }, 0);
  expect(barracks.heldBy === 0, 'the barracks is not held');
  g.apply(UA, { kind: 'enqueue', facId: barracks.id, type: 'infantry' }, 1);
  expect(is(barracks.queue.length, 0), 'the other player queued a squad');
  g.apply(UA, { kind: 'enqueue', facId: barracks.id, type: 'infantry' }, 0);
  expect(is(barracks.queue.length, 1), 'the holder could not queue a squad');
  g.apply(UA, { kind: 'cancel', facId: barracks.id, index: 0 }, 1);
  expect(is(barracks.queue.length, 1), 'the other player cancelled it');
  g.apply(UA, { kind: 'rally', ids: [barracks.id], x: rally.x + 200, y: rally.y }, 1);
  expect(barracks.rally.x === rally.x, 'the other player moved the rally point');
  g.apply(UA, { kind: 'rally', ids: [barracks.id], x: rally.x + 200, y: rally.y }, 0);
  expect(is(barracks.rally.x, rally.x + 200), 'the holder could not move the rally point');
});

check('GZ-16-R9', 'the order that frees a seat frees all it held', () => {
  const { g, a, b } = twoSquads();
  const barracks = g.structs.find(s => s.team === UA && s.type === 'barracks')!;
  g.apply(UA, { kind: 'claim', ids: [a.id, barracks.id] }, 0);
  g.apply(UA, { kind: 'claim', ids: [b.id] }, 1);
  g.apply(UA, JSON.parse('{"kind":"release"}'), 0);
  expect(a.heldBy === undefined && barracks.heldBy === undefined, 'something is still held for the seat that left');
  expect(b.heldBy === 1, "the teammate's hold was freed too");
  g.apply(UA, { kind: 'claim', ids: [a.id] }, 1);
  expect(is(a.heldBy!, 1), 'the teammate cannot take what was freed');
});

check(
  'GZ-16-R13, GZ-16-R15',
  "an order marks its units with the player's seat, and its message is theirs alone",
  () => {
    const { g, a, b } = twoSquads();
    g.apply(UA, moveTo([a.id], a.x, a.y - 300), 1);
    g.apply(UA, moveTo([b.id], b.x, b.y - 300));
    expect(a.by === 1 && b.by === undefined, 'seats on the two squads: ' + a.by + ', ' + b.by);
    g.apply(UA, { kind: 'dig', ids: [] }, 1);
    expect(!g.drainNotices(UA, 0).includes('Select troops first'), 'the teammate was shown the message');
    g.apply(UA, { kind: 'dig', ids: [] }, 1);
    expect(g.drainNotices(UA, 1).includes('Select troops first'), 'the player was not shown the message');
    g.apply(UA, { kind: 'dig', ids: [] }, 1);
    expect(g.drainNotices(UA).includes('Select troops first'), 'a page with no seat was not shown the message');
  }
);

check('GZ-16-R17, GZ-16-R19', 'a player has six points of interest at most: a seventh removes the oldest', () => {
  const { g, hq } = twoSquads();
  for (let i = 0; i < 7; i++) g.apply(UA, { kind: 'poi', what: 'go', x: hq.x + i * 10, y: hq.y - 400 }, 0);
  g.apply(UA, { kind: 'poi', what: 'watch', x: hq.x, y: hq.y - 600 }, 1);
  const mine = g.pois.filter(p => p.seat === 0);
  expect(is(mine.length, 6), mine.length + ' points for one player');
  expect(mine[0].x === hq.x + 10, 'the oldest was not the one removed');
  expect(
    g.pois.some(p => p.seat === 1 && p.what === 'watch' && p.team === UA),
    "the teammate's point is missing"
  );
  g.apply(UA, { kind: 'poi', what: 'go', x: hq.x, y: hq.y }, -1);
  expect(is(g.pois.length, 7), 'an order with no seat placed a point');
});

check('GZ-16-R18, GZ-16-R21', 'a point on a squad moves with it and goes when it is destroyed', () => {
  const { g, a } = twoSquads();
  g.apply(UA, { kind: 'poi', what: 'defend', x: 0, y: 0, targetId: a.id }, 0);
  const p = g.pois[0];
  expect(p.targetId === a.id && p.x === a.x && p.y === a.y, 'the point is not on the squad');
  g.apply(UA, moveTo([a.id], a.x, a.y - 300));
  run(g, 4);
  expect(dist(p, a) < 0.01 && p.y < hqOf(g, UA).y - 510, 'the point did not follow the squad');
  killUnit(g, a, true);
  run(g, 0.1);
  expect(is(g.pois.length, 0), 'the point outlived the squad');
});

check('GZ-16-R20, GZ-16-R24', 'a point lasts 120 seconds, and 15 once it is taken', () => {
  const { g, a, hq } = twoSquads();
  g.apply(UA, { kind: 'poi', what: 'go', x: hq.x, y: hq.y - 700 }, 0);
  g.apply(UA, { kind: 'poi', what: 'go', x: hq.x + 300, y: hq.y - 700 }, 0);
  run(g, 100);
  expect(is(g.pois.length, 2), 'a point went early');
  g.apply(UA, { kind: 'poiTake', id: g.pois[0].id, ids: [a.id], formation: 'ring' }, 1);
  run(g, 14);
  expect(is(g.pois.length, 2), 'the taken point went early');
  run(g, 1.5);
  expect(is(g.pois.length, 1), 'the taken point stayed past 15 seconds');
  run(g, 5);
  expect(is(g.pois.length, 0), 'a point stayed past 120 seconds');
});

check('GZ-16-R22, GZ-16-R23', 'a point is carried out as an attack, an attack-move or a move, once', () => {
  const { g, a, b } = twoSquads();
  const enemy = g.spawn('infantry', RU, a.x, a.y - 120);
  run(g, 0.3);
  expect(enemy.seenBy[UA], 'the enemy squad is not in sight');
  g.apply(UA, { kind: 'poi', what: 'attack', x: 0, y: 0, targetId: enemy.id }, 0);
  g.apply(UA, { kind: 'poi', what: 'attack', x: a.x - 400, y: a.y }, 0);
  g.apply(UA, { kind: 'poi', what: 'go', x: a.x + 400, y: a.y }, 0);
  const [onEnemy, onGround, goHere] = g.pois;
  g.apply(UA, { kind: 'poiTake', id: onEnemy.id, ids: [a.id], formation: 'ring' }, 1);
  expect(doing(a) === 'attack' && a.order.target === enemy, 'the squad was not ordered to attack the enemy');
  expect(onEnemy.takenBy === 1 && a.by === 1, 'the point is not marked as taken by the second player');
  g.apply(UA, { kind: 'poiTake', id: onEnemy.id, ids: [b.id], formation: 'ring' }, 0);
  expect(doing(b) === 'idle' && onEnemy.takenBy === 1, 'a taken point was taken again');
  g.apply(UA, { kind: 'poiTake', id: onGround.id, ids: [b.id], formation: 'ring' }, 0);
  expect(doing(b) === 'move' && b.order.amove === true, 'an attack on ground was not an attack-move');
  expect(near(b.order.x, a.x - 400, 1), 'it is not going to the point');
  g.apply(UA, { kind: 'poiTake', id: goHere.id, ids: [b.id], formation: 'ring' }, 0);
  expect(doing(b) === 'move' && !b.order.amove && near(b.order.x, a.x + 400, 1), 'go here was not a plain move');
  g.apply(UA, { kind: 'claim', ids: [a.id] }, 1);
  g.apply(UA, { kind: 'poi', what: 'go', x: a.x, y: a.y - 400 }, 1);
  const last = g.pois[g.pois.length - 1];
  g.apply(UA, { kind: 'poiTake', id: last.id, ids: [a.id], formation: 'ring' }, 0);
  expect(last.takenBy === undefined, 'a point was taken with a squad the other player holds');
});

check('GZ-16-R25', 'either player of the side clears a point, and the other side cannot', () => {
  const { g, hq } = twoSquads();
  g.apply(UA, { kind: 'poi', what: 'build', x: hq.x, y: hq.y - 300 }, 0);
  const id = g.pois[0].id;
  g.apply(RU, { kind: 'poiClear', id }, 2);
  expect(is(g.pois.length, 1), 'the other side cleared it');
  g.apply(UA, { kind: 'poiClear', id }, 1);
  expect(is(g.pois.length, 0), 'the teammate could not clear it');
});

// ================================================================== GZ-18 patrol, follow and guard
console.log('GZ-18 patrol, follow and guard');

/** what a unit follows, as the compiler cannot narrow it: an order has just changed it */
const following = (u: Unit): unknown => u.escort;
/** one squad alone on open ground north of the headquarters */
function oneSquad() {
  const g = quiet();
  clearSquads(g, UA);
  const hq = hqOf(g, UA);
  const a = g.spawn('infantry', UA, hq.x, hq.y - 500);
  run(g, 0.5);
  return { g, a, hq };
}

check('GZ-18-R1, GZ-18-R2, GZ-18-R3', 'a patrol goes out as an attack-move, comes back, and goes out again', () => {
  const { g, a } = oneSquad();
  const home = { x: a.x, y: a.y },
    far = { x: a.x + 200, y: a.y };
  g.apply(UA, { kind: 'patrol', ids: [a.id], x: far.x, y: far.y });
  expect(doing(a) === 'move' && a.order.amove === true, 'it is not attack-moving: ' + doing(a));
  expect(near(a.order.x, far.x, 1) && is(a.patrol!.length, 2), 'it is not heading for the far point');
  let turned = 0,
    heading = a.order.x;
  run(g, 30, () => {
    if (doing(a) === 'move' && a.order.x !== heading) {
      heading = a.order.x;
      turned++;
    }
  });
  expect(turned >= 2, 'it turned round ' + turned + ' times in 30 seconds');
  expect(dist(a, home) < 215 && doing(a) === 'move', 'it left its round');
});

check('GZ-18-R4', 'a point added to a round goes on the end, up to eight', () => {
  const { g, a } = oneSquad();
  g.apply(UA, { kind: 'patrol', ids: [a.id], x: a.x + 200, y: a.y });
  g.apply(UA, { kind: 'patrol', ids: [a.id], x: a.x + 200, y: a.y - 200, queue: true });
  expect(is(a.patrol!.length, 3) && near(a.patrol![2].y, a.y - 200, 1), 'the round has ' + a.patrol!.length);
  for (let i = 0; i < 9; i++) g.apply(UA, { kind: 'patrol', ids: [a.id], x: a.x + i * 20, y: a.y - 300, queue: true });
  expect(is(a.patrol!.length, 8), 'the round grew to ' + a.patrol!.length);
});

check('GZ-18-R5, GZ-18-R7', 'a follower keeps within 60, and stops where it is when what it follows is lost', () => {
  const { g, a } = oneSquad();
  const tank = g.spawn('tank', UA, a.x + 40, a.y);
  g.apply(UA, { kind: 'follow', ids: [a.id], targetId: tank.id });
  expect(following(a) === tank, 'it follows nothing');
  const from = { x: tank.x, y: tank.y };
  g.apply(UA, moveTo([tank.id], tank.x, tank.y - 400));
  run(g, 25);
  expect(dist(tank, from) > 200, 'the tank did not drive off');
  expect(dist(a, tank) <= 62, 'the squad is ' + dist(a, tank).toFixed(0) + ' from the tank');
  killUnit(g, tank, true);
  const at = { x: a.x, y: a.y };
  run(g, 3);
  expect(!a.escort && dist(a, at) < 1 && doing(a) === 'idle', 'it did not stop when the tank was lost');
});

check('GZ-18-R5', 'a unit told to guard a building goes and stands by it', () => {
  const { g, a } = oneSquad();
  const barracks = g.structs.find(s => s.team === UA && s.type === 'barracks')!;
  expect(dist(a, barracks) > 200, 'the squad starts beside the barracks');
  g.apply(UA, { kind: 'follow', ids: [a.id], targetId: barracks.id });
  run(g, 30);
  expect(dist(a, barracks) <= 62 + barracks.r, 'it stands ' + dist(a, barracks).toFixed(0) + ' from the barracks');
});

check('GZ-18-R8', 'a follow order naming an enemy, nothing, or the unit itself is ignored', () => {
  const { g, a } = oneSquad();
  const enemy = g.spawn('infantry', RU, a.x, a.y - 600);
  for (const targetId of [enemy.id, 999999, a.id]) {
    g.apply(UA, { kind: 'follow', ids: [a.id], targetId });
    expect(!a.escort, 'it follows ' + targetId);
  }
});

check('GZ-18-R9', 'a direct order ends a patrol and a follow', () => {
  const { g, a } = oneSquad();
  const tank = g.spawn('tank', UA, a.x + 40, a.y);
  g.apply(UA, { kind: 'patrol', ids: [a.id], x: a.x + 200, y: a.y });
  g.apply(UA, moveTo([a.id], a.x, a.y - 100));
  expect(!a.patrol, 'a move left the patrol standing');
  g.apply(UA, { kind: 'follow', ids: [a.id], targetId: tank.id });
  g.apply(UA, { kind: 'dig', ids: [a.id] });
  expect(!a.escort && doing(a) === 'dig', 'digging in left the follow standing');
  g.apply(UA, { kind: 'follow', ids: [a.id], targetId: tank.id });
  expect(following(a) === tank && !a.patrol, 'the follow order did not take');
  g.apply(UA, { kind: 'patrol', ids: [a.id], x: a.x + 200, y: a.y });
  expect(!a.escort && !!a.patrol, 'a patrol left the follow standing');
});

check('GZ-18-R10', "a teammate's held unit takes no patrol or follow order from the other player", () => {
  const { g, a } = oneSquad();
  const tank = g.spawn('tank', UA, a.x + 40, a.y);
  g.apply(UA, { kind: 'claim', ids: [a.id] }, 0);
  g.apply(UA, { kind: 'patrol', ids: [a.id], x: a.x + 200, y: a.y }, 1);
  g.apply(UA, { kind: 'follow', ids: [a.id], targetId: tank.id }, 1);
  expect(!a.patrol && !a.escort && doing(a) === 'idle', 'the other player gave it a standing order');
  g.apply(UA, { kind: 'follow', ids: [a.id], targetId: tank.id }, 0);
  expect(following(a) === tank && a.by === 0, 'the holder could not order it to follow');
});

// ================================================================== GZ-19 warehouses, salvage, derricks, silos
console.log('GZ-19 warehouses, salvage, derricks and silos');

/** a quiet game with Lyptsi in Ukrainian hands and no trucks on the road */
function heldTown() {
  const g = quiet();
  g.capture('Lyptsi', UA);
  const town = g.site('Lyptsi');
  return { g, town };
}
const trucksWith = (g: Game, cargo: string) => g.units.filter(u => !u.dead && u.cargo === cargo);
/** run until the unit is gone and return how much the side's funds rose on that very tick */
function paidWhenGone(g: Game, u: Unit, team: number, seconds: number): number {
  let prev = g.funds[team],
    paid = NaN;
  run(g, seconds, () => {
    if (Number.isNaN(paid) && u.dead) paid = g.funds[team] - prev;
    prev = g.funds[team];
  });
  return paid;
}

check('GZ-19-R1', 'a warehouse fills at 2 a second rising to 3.5 over three minutes, to 400 at most', () => {
  const { g, town } = heldTown();
  g.people[UA].total = 0; // nobody to drive, so nothing leaves
  expect(near(g.townRate(town), 2, 0.01), 'a town just taken pays ' + g.townRate(town));
  run(g, 90);
  expect(near(g.townRate(town), 2.75, 0.02), 'after 90 seconds it pays ' + g.townRate(town).toFixed(2));
  expect(near(town.stock, 2 * 90 + (0.75 * 90) / 2, 2), 'after 90 seconds it holds ' + town.stock.toFixed(1));
  run(g, 200);
  expect(near(g.townRate(town), 3.5, 0.001) && is(town.stock, 400), 'it holds ' + town.stock + ' at the end');
});

check('GZ-19-R2', 'taking a town loots half its warehouse and empties it', () => {
  const { g, town } = heldTown();
  g.people[UA].total = 0;
  town.stock = 301;
  town.heldT = 100;
  clearSquads(g, UA);
  g.spawn('infantry', RU, town.x, town.y);
  let held = town.stock;
  run(g, 6, () => {
    if (town.owner === UA) held = town.stock;
  });
  expect(town.owner === RU, 'the town was not taken: owner ' + town.owner);
  expect(is(g.stats.looted[RU], Math.floor(held * 0.5)), 'looted ' + g.stats.looted[RU] + ' of ' + held.toFixed(1));
  expect(g.stats.looted[RU] >= 150 && town.stock < 5 && town.heldT < 2, 'the warehouse holds ' + town.stock.toFixed(1));
});

check(
  'GZ-19-R3, GZ-19-R4, GZ-19-R5',
  'a cash truck carries the warehouse home, and a destroyed one pays nobody',
  () => {
    const { g, town } = heldTown();
    const send = () => {
      for (const t of trucksWith(g, 'cash')) killUnit(g, t, true);
      town.stock = 100;
      town.cashT = 0.05;
      run(g, 0.2);
      return trucksWith(g, 'cash')[0];
    };
    const truck = send();
    expect(truck && is(truck.value!, 100), 'no cash truck with 100 aboard');
    expect(town.stock < 2 && truck.dest === hqOf(g, UA), 'the warehouse was not emptied onto the truck');
    const paid = paidWhenGone(g, truck, UA, 120);
    const due = 100 * g.teamMul(UA) * g.logiMul(UA);
    expect(truck.dead && near(paid, due, 2), 'on arrival it paid ' + paid.toFixed(1) + ', not ' + due);
    const second = send();
    expect(second && second !== truck, 'no second cash truck');
    const before = g.funds[UA];
    killUnit(g, second);
    g.tick(DT);
    expect(g.funds[UA] - before < 2, 'a destroyed truck paid ' + (g.funds[UA] - before).toFixed(0));
  }
);

check('GZ-19-R6, GZ-19-R7', 'a supply truck brings rations and no funds, and stays home with nothing to carry', () => {
  const { g, town } = heldTown();
  town.cashT = 1e9; // no cash truck in this check
  run(g, 7);
  const [truck] = trucksWith(g, 'supply');
  expect(truck && truck.food! > 0, 'no supply truck left with rations');
  const paid = paidWhenGone(g, truck, UA, 100);
  expect(truck.dead && (town.food || 0) > 0, 'the truck did not deliver its rations');
  expect(paid < 2, 'its arrival paid ' + paid.toFixed(1));
  // full stores: nothing to carry
  for (const t of trucksWith(g, 'supply')) killUnit(g, t, true);
  town.food = FOOD.townCap;
  town.supplyT = 0.1;
  run(g, 0.5);
  expect(is(trucksWith(g, 'supply').length, 0), 'a truck left for a town whose stores are full');
});

check(
  'GZ-19-R9, GZ-19-R10',
  'a destroyed tank leaves a wreck worth a quarter of its cost; squads, trucks, robots and drones none',
  () => {
    const g = quiet();
    const hq = hqOf(g, UA);
    const killer = g.spawn('infantry', RU, hq.x, hq.y - 900);
    const kill = (type: string) => {
      const u = g.spawn(type, UA, hq.x + 300, hq.y - 700);
      killUnit(g, u, false, RU, killer);
      return u;
    };
    kill('tank');
    expect(is(g.wrecks.length, 1) && is(g.wrecks[0].value, 225), 'a tank left ' + JSON.stringify(g.wrecks));
    for (const type of ['infantry', 'truck', 'ugv', 'fpv', 'liutyi']) {
      kill(type);
      expect(is(g.wrecks.length, 1), 'a ' + type + ' left a wreck');
    }
    kill('howitzer');
    expect(is(g.wrecks.length, 2) && is(g.wrecks[1].value, 175), 'a howitzer left ' + g.wrecks[1]?.value);
  }
);

check(
  'GZ-19-R11, GZ-19-R12',
  'the first squad to reach a wreck is paid for it, and a wreck rusts away in two minutes',
  () => {
    const g = quiet();
    clearSquads(g, UA);
    const hq = hqOf(g, UA);
    g.wrecks.push({ x: hq.x, y: hq.y - 600, value: 225, t: 0, label: 'Main battle tank', team: UA });
    g.wrecks.push({ x: hq.x + 900, y: hq.y - 600, value: 100, t: 0, label: 'EW jammer', team: RU });
    run(g, 5);
    expect(is(g.wrecks.length, 2), 'a wreck went with nobody near');
    const funds = g.funds[RU];
    g.spawn('infantry', RU, hq.x + 10, hq.y - 600);
    run(g, 1);
    expect(is(g.wrecks.length, 1) && is(g.stats.salvage[RU], 1), 'the wreck was not collected');
    expect(g.funds[RU] - funds >= 225, 'the collector was paid ' + (g.funds[RU] - funds).toFixed(0));
    run(g, 112);
    expect(is(g.wrecks.length, 1), 'the other wreck went early');
    run(g, 4);
    expect(is(g.wrecks.length, 0), 'the other wreck outlived two minutes');
  }
);

check(
  'GZ-19-R14, GZ-19-R15, GZ-19-R17',
  'a derrick goes only beside a held gas site, one to a site, and raises its pay by half',
  () => {
    const g = quiet();
    g.funds[UA] = 5000;
    const gas = g.resources.find(r => r.kind === 'gas' && r.owner !== UA)!;
    const wheat = g.resources.find(r => r.kind === 'wheat')!;
    // nobody contesting the site: the Russian squads at the start stand near it and would take it back
    for (const u of g.units) if (u.team === RU && !u.def.air && dist(u, gas) < 500) u.dead = true;
    const why = (type: string, x: number, y: number) => g.placementError(UA, type, x, y) || 'allowed';
    const spot = [0, 1, 2, 3].map(i => ({
      x: gas.x + [0, 1, -1, 0][i] * (gas.r + 20),
      y: gas.y + [1, 0, 0, -1][i] * (gas.r + 20),
    }));
    expect(
      /do not hold/.test(why('derrick', spot[0].x, spot[0].y)),
      'on a site not held: ' + why('derrick', spot[0].x, spot[0].y)
    );
    g.capture(gas.name, UA);
    expect(/beside a gas site/.test(why('derrick', wheat.x, wheat.y + wheat.r + 20)), 'a derrick could go on wheat');
    expect(/beside a wheat field/.test(why('silo', spot[0].x, spot[0].y)), 'a silo could go on gas');
    const at = spot.find(p => why('derrick', p.x, p.y) === 'allowed')!;
    expect(at, 'no place for a derrick: ' + why('derrick', spot[0].x, spot[0].y));
    const before = g.gasIncome(UA);
    expect(before > 0, 'the site pays nothing: is the pipeline whole?');
    g.apply(UA, { kind: 'place', type: 'siteWorks', x: at.x, y: at.y });
    const other = spot.find(p => p !== at)!;
    expect(
      /already has one/.test(why('derrick', other.x, other.y)),
      'a second derrick: ' + why('derrick', other.x, other.y)
    );
    expect(is(g.gasIncome(UA), before), 'an unfinished derrick already pays');
    run(g, 13);
    expect(
      near(g.gasIncome(UA), before + gas.yieldRate! * 0.5, 0.001),
      'with the derrick: ' + g.gasIncome(UA) + ' from ' + before
    );
    g.capture(gas.name, RU);
    expect(near(g.gasIncome(UA), before - gas.yieldRate!, 0.001), 'the lost site still pays: ' + g.gasIncome(UA));
  }
);

check('GZ-19-R16', 'a grain truck from a field with a silo brings 200 rations', () => {
  const g = quiet();
  g.funds[UA] = 5000;
  const field = g.resources.find(r => r.kind === 'wheat')!;
  g.capture(field.name, UA);
  const spot = [0, 1, 2, 3]
    .map(i => ({ x: field.x + [0, 1, -1, 0][i] * (field.r + 20), y: field.y + [1, 0, 0, -1][i] * (field.r + 20) }))
    .find(p => !g.placementError(UA, 'silo', p.x, p.y))!;
  expect(spot, 'no place for a silo beside ' + field.name);
  g.apply(UA, { kind: 'place', type: 'siteWorks', x: spot.x, y: spot.y });
  run(g, 13);
  expect(g.siteBoost(field, UA), 'the silo is not finished');
  const hq = hqOf(g, UA);
  const truck = g.spawn('truck', UA, hq.x + 60, hq.y - hq.r - 60, MOVE(hq.x, hq.y - hq.r - 24));
  truck.cargo = 'grain';
  truck.src = field;
  truck.dest = hq;
  const larder = g.food[UA];
  let gain = 0;
  run(g, 10, () => {
    if (truck.dead && !gain) gain = g.food[UA] - larder;
  });
  expect(truck.dead && near(gain, 200, 8), 'the larder gained ' + gain.toFixed(0));
});

// ================================================================== GZ-20 squads ride IFVs
console.log('GZ-20 squads ride IFVs');

/** a squad and an IFV on open ground north of the headquarters, the squad `gap` to the north of the vehicle (no river between) */
function squadAndIfv(gap = 120) {
  const g = quiet();
  clearSquads(g, UA);
  const hq = hqOf(g, UA);
  const ifv = g.spawn('ifv', UA, hq.x, hq.y - 600);
  const a = g.spawn('infantry', UA, hq.x, hq.y - 600 - gap);
  run(g, 0.2);
  return { g, a, ifv, hq };
}
/** the same, with the squad already inside */
function mounted() {
  const s = squadAndIfv(30);
  s.g.apply(UA, { kind: 'board', ids: [s.a.id], targetId: s.ifv.id });
  run(s.g, 3);
  return s;
}
/** what a unit rides in, as the compiler cannot narrow it */
const ridingIn = (u: Unit): unknown => u.aboard;

check('GZ-20-R1, GZ-20-R2', 'a squad ordered to board walks to the IFV and gets in', () => {
  const { g, a, ifv } = squadAndIfv();
  expect(is(UNITS.ifv.seats!, 1), 'an IFV has ' + UNITS.ifv.seats + ' seats');
  g.apply(UA, { kind: 'board', ids: [a.id], targetId: ifv.id });
  expect(a.boarding === ifv && !a.aboard, 'it is not walking to the vehicle');
  run(g, 6);
  expect(ridingIn(a) === ifv && is(ifv.riders!, 1), 'it is not aboard: ' + dist(a, ifv).toFixed(0) + ' away');
});

check('GZ-20-R3', 'a full vehicle, a vehicle with no seats and an enemy vehicle take nobody', () => {
  const { g, a, ifv, hq } = mounted();
  expect(ridingIn(a) === ifv, 'the first squad is not aboard');
  const b = g.spawn('infantry', UA, ifv.x + 30, ifv.y);
  const tank = g.spawn('tank', UA, ifv.x + 60, ifv.y + 40);
  const theirs = g.spawn('ifv', RU, hq.x, hq.y - 1400);
  for (const v of [ifv, tank, theirs]) {
    g.apply(UA, { kind: 'board', ids: [b.id], targetId: v.id });
    run(g, 2);
    expect(!b.aboard && !b.boarding, 'the second squad boarded the ' + v.type + ' of side ' + v.team);
  }
});

check('GZ-20-R4', 'a squad aboard goes where the vehicle goes', () => {
  const { g, a, ifv } = mounted();
  const from = { x: ifv.x, y: ifv.y };
  g.apply(UA, moveTo([ifv.id], ifv.x, ifv.y - 300));
  run(g, 8);
  expect(dist(ifv, from) > 250, 'the IFV drove ' + dist(ifv, from).toFixed(0));
  expect(dist(a, ifv) < 2, 'the squad is ' + dist(a, ifv).toFixed(0) + ' from its vehicle');
});

check('GZ-20-R5', 'a squad aboard is not seen and not hurt by blast', () => {
  const { g, a, ifv } = mounted();
  const enemy = g.spawn('infantry', RU, ifv.x, ifv.y - 120);
  run(g, 0.2);
  expect(ifv.seenBy[RU], 'the enemy does not see the IFV');
  expect(!a.seenBy[RU], 'the enemy sees the squad inside');
  const hp = a.hp,
    hull = ifv.hp;
  damageArea(g, ifv.x, ifv.y, 40, 80, RU, null);
  expect(ifv.hp < hull, 'the blast did not touch the IFV');
  expect(is(a.hp, hp), 'the squad inside lost ' + (hp - a.hp));
  expect(!enemy.dead, 'the enemy squad died');
});

check('GZ-20-R6', 'a squad aboard takes no orders and captures nothing', () => {
  const { g, a, ifv } = mounted();
  const town = g.site('Lyptsi');
  ifv.x = a.x = town.x;
  ifv.y = a.y = town.y;
  run(g, 10);
  expect(town.owner < 0, 'the squad inside took the town');
  g.apply(UA, moveTo([a.id], a.x + 200, a.y));
  expect(ridingIn(a) === ifv && doing(a) === 'idle', 'the squad inside took a move order');
});

check('GZ-20-R7', 'unloading puts the squad beside the vehicle, able to take orders', () => {
  const { g, a, ifv } = mounted();
  g.apply(UA, { kind: 'unload', ids: [ifv.id] });
  expect(!a.aboard && dist(a, ifv) > 5 && dist(a, ifv) < 40, 'it is ' + dist(a, ifv).toFixed(0) + ' from the IFV');
  run(g, 0.2);
  expect(is(ifv.riders!, 0), 'the IFV still counts a rider');
  g.apply(UA, moveTo([a.id], a.x + 200, a.y));
  expect(doing(a) === 'move', 'it takes no orders');
});

check('GZ-20-R8, GZ-20-R9', 'a destroyed IFV puts its squad out with 40 percent of its health gone, or dead', () => {
  const s = mounted();
  const killer = s.g.spawn('tank', RU, s.ifv.x, s.ifv.y - 900);
  killUnit(s.g, s.ifv, false, RU, killer);
  expect(!s.a.dead && !s.a.aboard, 'the squad did not get out');
  expect(near(s.a.hp, UNITS.infantry.hp * 0.6, 0.01), 'it has ' + s.a.hp + ' of ' + UNITS.infantry.hp);
  expect(dist(s.a, s.ifv) < 40, 'it is not beside the wreck');
  const t = mounted();
  t.a.hp = UNITS.infantry.hp / 3;
  killUnit(t.g, t.ifv, false, RU, t.g.spawn('tank', RU, t.ifv.x, t.ifv.y - 900));
  expect(t.a.dead, 'a squad with a third of its health survived');
});

check('GZ-20-R10', 'another order ends the walk to the vehicle', () => {
  const { g, a, ifv } = squadAndIfv(300);
  g.apply(UA, { kind: 'board', ids: [a.id], targetId: ifv.id });
  g.apply(UA, moveTo([a.id], a.x, a.y - 200));
  expect(!a.boarding, 'it is still set to board');
  run(g, 12);
  expect(!a.aboard, 'it boarded after being sent elsewhere');
});

check('GZ-20-R11', "a teammate's held squad or vehicle takes no board or unload order from the other player", () => {
  const { g, a, ifv } = squadAndIfv(30);
  g.apply(UA, { kind: 'claim', ids: [a.id] }, 0);
  g.apply(UA, { kind: 'board', ids: [a.id], targetId: ifv.id }, 1);
  expect(!a.boarding, 'the other player sent a held squad to board');
  g.apply(UA, { kind: 'board', ids: [a.id], targetId: ifv.id }, 0);
  run(g, 3);
  expect(ridingIn(a) === ifv, 'the holder could not board it');
  g.apply(UA, { kind: 'claim', ids: [ifv.id] }, 0);
  g.apply(UA, { kind: 'unload', ids: [ifv.id] }, 1);
  expect(ridingIn(a) === ifv, 'the other player unloaded a held vehicle');
});

// ================================================================== GZ-21 smoke screens
console.log('GZ-21 smoke screens');

/** a howitzer north of the headquarters and a point 300 further north, with nothing of Ukraine's infantry about */
function gunAndPoint() {
  const g = quiet();
  clearSquads(g, UA);
  const hq = hqOf(g, UA);
  const gun = g.spawn('howitzer', UA, hq.x, hq.y - 500);
  g.grant(UA, 'smoke');
  const at = { x: hq.x, y: hq.y - 800 };
  run(g, 0.2);
  return { g, gun, at, hq };
}

check(
  'GZ-21-R1, GZ-21-R2, GZ-21-R3',
  'a howitzer lays one smoke round: a cloud for 30 seconds that hurts nobody',
  () => {
    const { g, gun, at } = gunAndPoint();
    const squad = g.spawn('infantry', UA, at.x, at.y);
    g.apply(UA, { kind: 'smoke', ids: [gun.id], x: at.x, y: at.y });
    run(g, 4);
    expect(is(gun.ammo!, UNITS.howitzer.ammo! - 1), 'the gun has ' + gun.ammo + ' shells');
    expect(is(g.smokes.length, 1), g.smokes.length + ' clouds');
    const cloud = g.smokes[0];
    expect(is(cloud.r, 110) && dist(cloud, at) <= 20, 'the cloud is ' + dist(cloud, at).toFixed(0) + ' from the point');
    expect(is(squad.hp, UNITS.infantry.hp), 'the squad under it lost ' + (UNITS.infantry.hp - squad.hp));
    expect(doing(gun) === 'idle', 'the gun is still on a fire mission');
    run(g, 6);
    expect(is(gun.ammo!, UNITS.howitzer.ammo! - 1) && is(g.smokes.length, 1), 'it fired a second round');
    const laid = cloud.at;
    while (g.gameTime < laid + 29) g.tick(DT);
    expect(is(g.smokes.length, 1), 'the cloud cleared before 29 seconds');
    while (g.gameTime < laid + 31) g.tick(DT);
    expect(is(g.smokes.length, 0), 'the cloud outlived 31 seconds');
  }
);

check('GZ-21-R4, GZ-21-R5', 'a squad in smoke is seen only from within 60, and sees 40 percent as far', () => {
  const { g, at } = gunAndPoint();
  const squad = g.spawn('infantry', UA, at.x, at.y);
  const far = g.spawn('infantry', RU, at.x, at.y - 100);
  run(g, 0.1);
  expect(squad.seenBy[RU], 'the squad in the open is not seen from 100');
  const sight = () => g.vision[UA].find(c => near(c.x, squad.x, 0.5) && near(c.y, squad.y, 0.5))!.r;
  const before = sight();
  g.addSmoke(squad.x, squad.y);
  far.x = squad.x;
  far.y = squad.y - 100;
  g.tick(DT);
  expect(!squad.seenBy[RU], 'the squad in smoke is seen from ' + dist(far, squad).toFixed(0));
  expect(near(sight(), before * 0.4, 0.01), 'it sees ' + sight().toFixed(0) + ', was ' + before.toFixed(0));
  far.x = squad.x;
  far.y = squad.y - 50;
  g.tick(DT);
  expect(squad.seenBy[RU], 'the squad in smoke is not seen from 50');
});

check('GZ-21-R6', 'smoke does not hide an aircraft above it', () => {
  const { g, at } = gunAndPoint();
  const squad = g.spawn('infantry', UA, at.x + 30, at.y);
  const drone = g.spawn('mavic', UA, at.x, at.y);
  g.spawn('infantry', RU, at.x, at.y - 120);
  g.addSmoke(at.x, at.y);
  run(g, 0.1);
  expect(drone.seenBy[RU], 'the drone over the smoke is hidden');
  expect(!squad.seenBy[RU], 'the squad in the smoke is seen');
});

check('GZ-21-R7', 'artillery fires on a point in smoke with the unobserved scatter', () => {
  const { g, at, hq } = gunAndPoint();
  const rockets = g.spawn('mlrs', UA, hq.x + 40, hq.y - 400);
  g.spawn('infantry', UA, at.x, at.y + 60);
  run(g, 0.2);
  expect(g.inVision(UA, at.x, at.y), 'the point is not in sight');
  g.addSmoke(at.x, at.y);
  g.apply(UA, { kind: 'bombard', ids: [rockets.id], x: at.x, y: at.y });
  let spread = 0;
  run(g, 3, () => {
    if (rockets.salvoAt) spread = rockets.salvoAt.spread;
  });
  expect(near(spread, 2.4, 0.001), 'the salvo was laid with scatter ' + spread);
});

check('GZ-21-R8, GZ-21-R9', 'no smoke from rockets, from an empty gun, or from a gun the other player holds', () => {
  const { g, gun, at, hq } = gunAndPoint();
  const rockets = g.spawn('mlrs', UA, hq.x + 40, hq.y - 500);
  g.apply(UA, { kind: 'smoke', ids: [rockets.id], x: at.x, y: at.y });
  expect(doing(rockets) === 'idle', 'rocket artillery took a smoke mission');
  gun.ammo = 0;
  g.apply(UA, { kind: 'smoke', ids: [gun.id], x: at.x, y: at.y });
  expect(doing(gun) === 'idle', 'an empty gun took a smoke mission');
  gun.ammo = 5;
  g.apply(UA, { kind: 'claim', ids: [gun.id] }, 0);
  g.apply(UA, { kind: 'smoke', ids: [gun.id], x: at.x, y: at.y }, 1);
  expect(doing(gun) === 'idle', 'the other player ordered smoke from a held gun');
  run(g, 5);
  expect(is(g.smokes.length, 0) && is(gun.ammo, 5), 'a round was fired');
  g.apply(UA, { kind: 'smoke', ids: [gun.id], x: at.x, y: at.y }, 0);
  run(g, 4);
  expect(is(g.smokes.length, 1), 'the holder could not lay smoke');
});

// ================================================================== GZ-22 scouted buildings and ghosts
console.log('GZ-22 scouted buildings and last-seen ghosts');

/** a Russian net out in the open, far from anything Ukrainian */
function hiddenNet() {
  const g = quiet();
  clearSquads(g, UA);
  const hq = hqOf(g, UA);
  const net = g.makeStruct('net', RU, hq.x + 200, hq.y - 1100, true);
  g.structs.push(net);
  run(g, 0.2);
  return { g, net, hq };
}

check(
  'GZ-22-R1, GZ-22-R7',
  'a side starts knowing its own buildings, both headquarters and the civilian sites; a level knows all',
  () => {
    const g = quiet();
    const of = (team: number, type: string) => g.structs.find(s => s.team === team && s.type === type)!;
    expect(
      of(UA, 'barracks').known[UA] && of(RU, 'hq').known[UA] && of(UA, 'hq').known[RU],
      'something of its own or a headquarters is unknown'
    );
    expect(!of(RU, 'barracks').known[UA] && !of(UA, 'barracks').known[RU], 'an enemy barracks is known from the start');
    expect(
      g.structs.filter(s => s.civ).every(s => s.known[UA] && s.known[RU]),
      'a civilian site is unknown'
    );
    const level = quiet({ scouted: true });
    expect(
      level.structs.every(s => s.known[UA] && s.known[RU]),
      'a teaching level hides a building'
    );
  }
);

check('GZ-22-R2', 'a building seen once is known from then on', () => {
  const { g, net } = hiddenNet();
  expect(!net.known[UA], 'the net is known before anyone has seen it');
  const drone = g.spawn('mavic', UA, net.x, net.y + 60);
  run(g, 0.2);
  expect(net.known[UA], 'the drone over it did not make it known');
  killUnit(g, drone, true);
  run(g, 1);
  expect(!g.inVision(UA, net.x, net.y) && net.known[UA], 'it was forgotten once out of sight');
});

check(
  'GZ-22-R3, GZ-22-R4',
  'units neither pick nor take an order against a building their side does not know of',
  () => {
    const { g, net } = hiddenNet();
    // a howitzer reaches 430 and sees 130: the net is in range and out of its sight
    const gun = g.spawn('howitzer', UA, net.x, net.y + 300);
    const hp = net.hp,
      shells = gun.ammo!;
    run(g, 8);
    expect(!net.known[UA], 'the net became known with nobody looking');
    expect(is(net.hp, hp) && is(gun.ammo!, shells), 'the gun fired on a building it does not know of');
    g.apply(UA, { kind: 'attack', ids: [gun.id], targetId: net.id });
    expect(doing(gun) === 'idle', 'an attack order on an unknown building was taken');
    g.spawn('mavic', UA, net.x, net.y + 40);
    run(g, 8);
    expect(net.known[UA], 'the drone over it did not make it known');
    expect(gun.ammo! < shells, 'the gun did not fire once the building was known');
  }
);

check('GZ-22-R5, GZ-22-R6', 'a known building destroyed unseen is remembered until its place is looked at', () => {
  const { g, net } = hiddenNet();
  net.known[UA] = true;
  destroyStruct(g, net, RU);
  expect(is(g.ghosts[UA].length, 1) && is(g.ghosts[UA][0].x, net.x), 'no memory of it: ' + g.ghosts[UA].length);
  expect(is(g.ghosts[RU].length, 0), 'its own side remembers it too');
  run(g, 2);
  expect(is(g.ghosts[UA].length, 1), 'the memory went with nobody looking');
  g.spawn('mavic', UA, net.x, net.y + 60);
  run(g, 0.2);
  expect(is(g.ghosts[UA].length, 0), 'the memory stayed after a drone looked');
  const seen = hiddenNet();
  seen.g.spawn('mavic', UA, seen.net.x, seen.net.y + 60);
  run(seen.g, 0.2);
  destroyStruct(seen.g, seen.net, RU);
  expect(is(seen.g.ghosts[UA].length, 0), 'a building destroyed in plain sight left a memory');
});

// ================================================================== GZ-23 minefields
console.log('GZ-23 minefields');

/** a Ukrainian minefield on open ground north of the headquarters, with no Ukrainian squads about */
function fieldLaid() {
  const g = quiet();
  clearSquads(g, UA);
  g.funds[UA] = 1000;
  const hq = hqOf(g, UA);
  const field = layField(g, UA, hq.x, hq.y - 700);
  run(g, 0.1);
  return { g, field, hq };
}
const fieldsOf = (g: Game, team: number) => g.structs.filter(s => !s.dead && s.def.mine && s.team === team);

check('GZ-23-R1', 'a squad lays a minefield of four charges in 8 seconds, for 150 funds', () => {
  const { g, a } = oneSquad();
  g.grant(UA, 'engineers');
  g.funds[UA] = 1000;
  g.apply(UA, { kind: 'mine', ids: [a.id] });
  expect(doing(a) === 'dig', 'the squad is not at work');
  const drift = () => g.income(UA) * DT;
  let earned = 0;
  run(g, 7, () => (earned += drift()));
  expect(is(fieldsOf(g, UA).length, 0), 'the field was down before 8 seconds');
  run(g, 2, () => (earned += drift()));
  const [field] = fieldsOf(g, UA);
  expect(field && is(field.charges!, 4) && dist(field, a) < 1, 'no field of four charges under the squad');
  expect(near(g.funds[UA], 850 + earned, 3), 'the side has ' + g.funds[UA].toFixed(0));
  expect(
    field.known[UA] && !field.known[RU] && doing(a) === 'idle',
    'it is known to the enemy, or the squad is still busy'
  );
});

check('GZ-23-R2', 'a bomber drone lays a minefield at a point and cannot lay another for 30 seconds', () => {
  const { g, a } = oneSquad();
  g.grant(UA, 'engineers');
  g.funds[UA] = 1000;
  const drone = g.spawn('bomber', UA, a.x + 20, a.y - 20);
  run(g, 0.5);
  const at = { x: a.x + 20, y: a.y - 220 };
  g.apply(UA, { kind: 'mine', ids: [drone.id], x: at.x, y: at.y });
  expect(drone.layAt, 'the drone took no order: ' + g.drainNotices(UA).join('; '));
  run(g, 6);
  const [field] = fieldsOf(g, UA);
  expect(field && dist(field, at) < 30, 'no field at the point');
  g.apply(UA, { kind: 'mine', ids: [drone.id], x: at.x + 150, y: at.y });
  expect(!drone.layAt, 'it took a second order inside 30 seconds');
  run(g, 31);
  g.apply(UA, { kind: 'mine', ids: [drone.id], x: at.x + 150, y: at.y });
  expect(!!drone.layAt, 'it took no order after 30 seconds');
});

check('GZ-23-R3', 'no minefield beyond twelve, within 70 of another, or without the funds', () => {
  const { g, field, hq } = fieldLaid();
  expect(/already/.test(layError(g, UA, field.x + 50, field.y) || ''), 'one could go 50 from another');
  expect(layError(g, UA, field.x + 80, field.y) === null, 'refused 80 from another');
  g.funds[UA] = 100;
  expect(/costs/.test(layError(g, UA, hq.x + 500, hq.y - 700) || ''), 'one could be laid with 100 funds');
  g.funds[UA] = 9000;
  for (let i = 1; i < 12; i++) layField(g, UA, hq.x - 600 + i * 90, hq.y - 900);
  expect(is(fieldsOf(g, UA).length, 12), fieldsOf(g, UA).length + ' fields');
  expect(/at most/.test(layError(g, UA, hq.x + 700, hq.y - 500) || ''), 'a thirteenth could be laid');
});

check('GZ-23-R4, GZ-23-R5', 'a minefield is not seen from afar: a squad, a robot or a low recon drone finds it', () => {
  const far = fieldLaid();
  const tank = far.g.spawn('tank', RU, far.field.x, far.field.y - 150);
  run(far.g, 1);
  expect(far.g.inVision(RU, far.field.x, far.field.y), 'the tank does not see the ground');
  expect(!far.field.known[RU], 'a tank 150 away knows of the field');
  expect(!tank.dead, 'the tank died');
  const found = (type: string, d: number, mode?: string) => {
    const s = fieldLaid();
    const u = s.g.spawn(type, RU, s.field.x, s.field.y - d);
    if (mode) u.mode = mode;
    run(s.g, 0.3);
    return s.field.known[RU];
  };
  expect(!found('infantry', 60) && found('infantry', 35), 'a squad: not at 60, or not found at 35');
  expect(found('ugv', 80), 'a robot 80 away did not find it');
  expect(found('mavic', 120, 'low'), 'a Mavic flying low did not find it');
  expect(!found('mavic', 120), 'a Mavic flying high found it');
});

check('GZ-23-R6, GZ-23-R7, GZ-23-R9', 'a vehicle that drives in loses 140 health to one charge and is halted', () => {
  const { g, field } = fieldLaid();
  const tank = g.spawn('tank', RU, field.x, field.y - 10);
  run(g, 0.1);
  expect(is(tank.hp, UNITS.tank.hp - 140), 'the tank has ' + tank.hp + ' of ' + UNITS.tank.hp);
  expect(is(field.charges!, 3) && field.known[RU], 'charges ' + field.charges + ', known ' + field.known[RU]);
  expect((tank.bogT || 0) > 3, 'the tank is not halted');
  run(g, 1);
  expect(is(tank.hp, UNITS.tank.hp - 140) && is(field.charges!, 3), 'a second charge went off within 2 seconds');
  run(g, 1.5);
  expect(is(field.charges!, 2), 'no second charge after 2 seconds for a vehicle still inside');
});

check('GZ-23-R8', 'a squad that walks in loses 45 health to one charge', () => {
  const { g, field } = fieldLaid();
  const squad = g.spawn('infantry', RU, field.x, field.y - 10);
  run(g, 0.1);
  expect(squad.cover === 'open', 'the squad is in cover: ' + squad.cover);
  expect(is(squad.hp, UNITS.infantry.hp - 45) && is(field.charges!, 3), 'the squad has ' + squad.hp);
});

check('GZ-23-R10', 'its own side, aircraft and squads riding in a vehicle set nothing off', () => {
  const { g, field } = fieldLaid();
  g.spawn('tank', UA, field.x, field.y);
  // an unarmed drone: a kamikaze one would dive on the tank and its blast would clear the field
  g.spawn('mavic', RU, field.x + 5, field.y);
  run(g, 0.5);
  expect(is(field.charges!, 4), 'a friendly tank or a drone set off a charge');
  const ifv = g.spawn('ifv', RU, field.x + 400, field.y);
  const squad = g.spawn('infantry', RU, field.x + 400, field.y + 30);
  g.apply(RU, { kind: 'board', ids: [squad.id], targetId: ifv.id });
  run(g, 3);
  expect(squad.aboard === ifv, 'the squad did not board');
  ifv.x = field.x;
  ifv.y = field.y + 5;
  const hp = squad.hp;
  run(g, 0.1);
  expect(
    is(field.charges!, 3) && ifv.hp < UNITS.ifv.hp,
    'the IFV set off nothing: charges ' +
      field.charges +
      ', hull ' +
      ifv.hp +
      ', dead ' +
      ifv.dead +
      ', mineT ' +
      ifv.mineT +
      ', at ' +
      dist(ifv, field).toFixed(0)
  );
  expect(is(squad.hp, hp), 'the squad inside was hurt');
});

check('GZ-23-R11, GZ-23-R13', 'a field is gone when its last charge is, or when blast takes its health', () => {
  const { g, field } = fieldLaid();
  for (let i = 0; i < 4; i++) {
    g.spawn('tank', RU, field.x + i * 3, field.y - 6);
    run(g, 0.1);
  }
  run(g, 0.1);
  expect(field.dead && is(fieldsOf(g, UA).length, 0), 'the field is still there with ' + field.charges + ' charges');
  const b = fieldLaid();
  damageArea(b.g, b.field.x, b.field.y, 40, 80, RU, null);
  b.g.tick(DT);
  expect(b.field.dead, 'a blast of 80 left it with ' + b.field.hp + ' health');
});

check('GZ-23-R12', 'a robot in the field sets nothing off and lifts a charge every 2 seconds', () => {
  const { g, field } = fieldLaid();
  const robot = g.spawn('ugv', UA, field.x + 600, field.y);
  robot.team = RU; // an assault robot on the other side for the check
  robot.seenBy = [false, true];
  robot.x = field.x;
  robot.y = field.y;
  run(g, 2.5);
  expect(
    is(robot.hp, UNITS.ugv.hp) && is(field.charges!, 3),
    'after 2.5 s: health ' + robot.hp + ', charges ' + field.charges
  );
  run(g, 6.5);
  expect(field.dead, 'after 9 s the field still has ' + field.charges + ' charges');
});

// ================================================================== GZ-24 bridges
console.log('GZ-24 bridges cut and rebuilt');

/**
 * a quiet game and one of its bridges that stands alone: no other crossing within 220, so that with it down the
 * river there is closed. `near` and `far` are points 55 either side of it along the road.
 */
function loneBridge(pick?: (g: Game, b: { x: number; y: number }) => boolean) {
  const g = quiet();
  clearSquads(g, UA);
  const T = g.terrain;
  const b = g.bridges.find(br => {
    const c = T.crossings[br.cross];
    if (!c.edges.length) return false;
    if (T.crossings.some(o => o !== c && Math.hypot(o.x - c.x, o.y - c.y) < 220)) return false;
    return !pick || pick(g, br);
  })!;
  expect(b, 'no bridge on the map stands alone');
  const e = T.crossings[b.cross].edges[0],
    A = T.roadNodes[e.a],
    B = T.roadNodes[e.b],
    L = Math.hypot(B.x - A.x, B.y - A.y),
    ux = (B.x - A.x) / L,
    uy = (B.y - A.y) / L;
  const near = { x: b.x - ux * 55, y: b.y - uy * 55 },
    far = { x: b.x + ux * 55, y: b.y + uy * 55 };
  return { g, b, near, far, ux, uy };
}
/** is a straight walk from one point to the other stopped by water, as the game now stands */
function blocked(g: Game, a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  const n = 22;
  for (let i = 0; i < n; i++) {
    const x0 = a.x + ((b.x - a.x) * i) / n,
      y0 = a.y + ((b.y - a.y) * i) / n,
      x1 = a.x + ((b.x - a.x) * (i + 1)) / n,
      y1 = a.y + ((b.y - a.y) * (i + 1)) / n;
    if (g.terrain.waterBlock(x0, y0, x1, y1, g.bridgeState)) return true;
  }
  return false;
}

check(
  'GZ-24-R1, GZ-24-R2',
  'every road bridge starts standing with 600 health; a town crossing cannot be closed',
  () => {
    const g = quiet();
    expect(g.bridges.length > 5, 'the map has ' + g.bridges.length + ' bridges');
    expect(
      g.bridges.every(b => !b.down && is(b.hp, 600)),
      'a bridge does not start whole'
    );
    expect(
      g.bridges.every(b => !g.terrain.crossings[b.cross].town),
      'a town crossing is among the bridges'
    );
    const town = g.terrain.crossings.find(c => c.town)!;
    hitBridges(g, town.x, town.y, 900, true, RU);
    expect(g.terrain.nearBridge(town.x, town.y, 70, g.bridgeState), 'a strike closed the crossing in a town');
  }
);

check('GZ-24-R3', 'a glide bomb on a bridge brings it down', () => {
  const { g, b } = loneBridge();
  g.funds[RU] = 5000;
  g.apply(RU, { kind: 'kab', x: b.x, y: b.y });
  let fell = -1;
  const t0 = g.gameTime;
  run(g, 20, () => {
    if (fell < 0 && b.down) fell = g.gameTime - t0;
  });
  expect(b.down, 'the bridge still stands after the bomb');
  expect(fell > 2, 'it fell before the bomb could have arrived: ' + fell.toFixed(1));
});

check('GZ-24-R4', 'seven howitzer shells bring a bridge down; small or wide ones do nothing', () => {
  const { g, b } = loneBridge();
  hitBridges(g, b.x, b.y, 40, false, RU);
  hitBridges(g, b.x + 50, b.y, 95, false, RU);
  expect(is(b.hp, 600), 'a small shell or a wide one hurt it: ' + b.hp);
  for (let i = 0; i < 6; i++) hitBridges(g, b.x + 10, b.y - 10, 95, false, RU);
  expect(!b.down && is(b.hp, 30), 'after six shells: health ' + b.hp + ', down ' + b.down);
  hitBridges(g, b.x, b.y, 95, false, RU);
  expect(b.down, 'the seventh shell did not bring it down');
});

check('GZ-24-R5', 'with its bridge down a river is closed to ground units there', () => {
  const { g, b, near, far } = loneBridge();
  expect(
    blocked(g, near, { x: near.x + (near.x - b.x) * 3, y: near.y + (near.y - b.y) * 3 }) === false,
    'the near bank is cut off from itself'
  );
  expect(!blocked(g, near, far), 'the standing bridge cannot be crossed');
  const over = g.spawn('tank', UA, near.x, near.y);
  g.apply(UA, moveTo([over.id], far.x, far.y));
  run(g, 6);
  expect(dist(over, far) < 20, 'a tank did not cross the standing bridge: ' + dist(over, far).toFixed(0) + ' short');
  setBridge(g, b, true);
  expect(blocked(g, near, far), 'the fallen bridge can still be crossed');
  const stuck = g.spawn('tank', UA, near.x, near.y);
  g.apply(UA, moveTo([stuck.id], far.x, far.y));
  run(g, 6);
  expect(dist(stuck, far) > 40, 'a tank crossed a fallen bridge');
});

check(
  'GZ-24-R6, GZ-24-R7',
  'no road route is planned over a fallen bridge, and routes are planned again when it falls',
  () => {
    const { g, b, ux, uy } = loneBridge();
    const from = { x: b.x - ux * 260, y: b.y - uy * 260 },
      to = { x: b.x + ux * 260, y: b.y + uy * 260 };
    const overBridge = (u: Unit) => {
      const pts = [{ x: u.x, y: u.y }, ...(u.path || []), { x: u.order.x, y: u.order.y }];
      for (let i = 0; i < pts.length - 1; i++) {
        const p = pts[i],
          q = pts[i + 1],
          l2 = (q.x - p.x) ** 2 + (q.y - p.y) ** 2 || 1,
          t = Math.max(0, Math.min(1, ((b.x - p.x) * (q.x - p.x) + (b.y - p.y) * (q.y - p.y)) / l2));
        if (Math.hypot(p.x + t * (q.x - p.x) - b.x, p.y + t * (q.y - p.y) - b.y) < 6) return true;
      }
      return false;
    };
    const truck = g.spawn('tank', UA, from.x, from.y);
    g.apply(UA, moveTo([truck.id], to.x, to.y));
    expect(truck.path && truck.path.length > 0 && overBridge(truck), 'the route does not use the standing bridge');
    setBridge(g, b, true);
    expect(!(truck.path && truck.path.length && overBridge(truck)), 'the route still runs over the fallen bridge');
    const second = g.spawn('tank', UA, from.x + 10, from.y);
    g.apply(UA, moveTo([second.id], to.x, to.y));
    expect(
      !(second.path && second.path.length && overBridge(second)),
      'a new route was planned over the fallen bridge'
    );
  }
);

check(
  'GZ-24-R8, GZ-24-R9',
  'engineers rebuild a fallen bridge near their ground in 60 seconds, unless the enemy is beside it',
  () => {
    /** a game with a fallen bridge that lies within 500 of a town Ukraine has just been given, far from the Russian base */
    const fallen = () => {
      const g = quiet();
      clearSquads(g, UA);
      const ru = hqOf(g, RU);
      const b = g.bridges.find(br => dist(br, ru) > 800 && g.depots.some(d => dist(d, br) < 500))!;
      expect(b, 'no bridge near a town');
      const town = g.depots.filter(d => dist(d, b) < 500).sort((p, q) => dist(p, b) - dist(q, b))[0];
      g.capture(town.name, UA);
      setBridge(g, b, true);
      return { g, b };
    };
    const s = fallen();
    run(s.g, 59);
    expect(s.b.down, 'it was rebuilt in under 60 seconds');
    run(s.g, 2);
    expect(!s.b.down && is(s.b.hp, 600), 'it was not rebuilt after 61 seconds');
    const t = fallen();
    const tank = t.g.spawn('tank', RU, t.b.x + 60, t.b.y + 60);
    run(t.g, 70, () => {
      tank.hp = tank.def.hp;
    });
    expect(!tank.dead && dist(tank, t.b) < 250, 'the tank did not stay beside the bridge');
    expect(t.b.down, 'it was rebuilt with an enemy tank beside it');
  }
);

check(
  'GZ-24-R10, GZ-24-R11, GZ-24-R12',
  'a pontoon bridge goes on a river beside a squad and makes a crossing while it stands',
  () => {
    const g = quiet();
    clearSquads(g, UA);
    g.funds[UA] = 5000;
    g.grant(UA, 'engineers');
    const T = g.terrain;
    // the middle of a stretch of river with no crossing for 260 around and no reservoir
    const seg = T.waterSegs
      .map(([a, b]) => ({ a, b, m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }))
      .find(
        s =>
          !T.crossings.some(c => Math.hypot(c.x - s.m.x, c.y - s.m.y) < 260) &&
          !T.inWater(s.m.x, s.m.y) &&
          Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) > 60 &&
          s.m.y < H_LAND - 200 &&
          s.m.y > 200
      )!;
    expect(seg, 'no open stretch of river on the map');
    const L = Math.hypot(seg.b.x - seg.a.x, seg.b.y - seg.a.y),
      nx = -(seg.b.y - seg.a.y) / L,
      ny = (seg.b.x - seg.a.x) / L;
    const here = { x: seg.m.x + nx * 45, y: seg.m.y + ny * 45 },
      there = { x: seg.m.x - nx * 45, y: seg.m.y - ny * 45 };
    expect(blocked(g, here, there), 'the river can be crossed there with no bridge');
    // a squad far from the river cannot; a squad on the bank can, and the pontoon goes in where it works
    // a spot well away from every river: step outward from the bank until nothing is within 130
    let away = { x: here.x, y: here.y };
    for (let k = 1; k < 40; k++) {
      const p = { x: here.x + nx * 20 * k, y: here.y + ny * 20 * k };
      const r = T.nearestRiverPoint(p.x, p.y);
      if (r && r.d > 130 && !T.inWater(p.x, p.y)) {
        away = p;
        break;
      }
    }
    const far = g.spawn('infantry', UA, away.x, away.y);
    g.apply(UA, { kind: 'pontoon', ids: [far.id] });
    expect(doing(far) === 'idle', 'a squad more than 130 from any river started a pontoon');
    const squad = g.spawn('infantry', UA, here.x + nx * 30, here.y + ny * 30);
    g.apply(UA, { kind: 'pontoon', ids: [squad.id] });
    expect(doing(squad) === 'dig', 'a squad on the bank did not start work: ' + g.drainNotices(UA).join('; '));
    run(g, BRIDGE.squadTime + 0.5);
    const pontoon = g.structs.find(s => s.type === 'pontoon')!;
    expect(pontoon, 'no pontoon was placed');
    run(g, 1);
    expect(blocked(g, here, there), 'an unfinished pontoon can be crossed');
    run(g, 21);
    expect(pontoon.build >= 1 && !blocked(g, here, there), 'the finished pontoon cannot be crossed');
    destroyStruct(g, pontoon, RU);
    run(g, 0.1);
    expect(blocked(g, here, there), 'the crossing outlived the pontoon');
  }
);

// ================================================================== GZ-25 ten buildings
console.log('GZ-25 ten buildings');

check('GZ-25-R1, GZ-25-R2', 'the Build tab has ten entries, and nothing off it can be ordered', () => {
  expect(
    BUILDABLE.join() === 'generator,pylon,net,siteWorks,aidPost,radar,barracks,droneWorks,armorPlant,artyDepot',
    'the Build tab is ' + BUILDABLE.join(', ')
  );
  const g = quiet();
  g.funds[UA] = 9000;
  const hq = hqOf(g, UA);
  const n = g.structs.length;
  for (const type of ['powerPlant', 'derrick', 'pontoon', 'hq', 'ewStation'])
    g.apply(UA, { kind: 'place', type, x: hq.x + 160, y: hq.y - 160 });
  expect(is(g.structs.length, n) && is(g.funds[UA], 9000), 'a building off the Build tab was placed');
  g.apply(UA, { kind: 'place', type: 'generator', x: hq.x + 160, y: hq.y - 160 });
  expect(is(g.structs.length, n + 1), 'a generator from the Build tab was not placed');
});

check(
  'GZ-25-R3, GZ-25-R4',
  'site works become a derrick by gas and a silo by wheat, and nothing in an open field',
  () => {
    const g = quiet();
    g.funds[UA] = 9000;
    const beside = (kind: 'gas' | 'wheat') => {
      const rs = g.resources.find(r => r.kind === kind)!;
      g.capture(rs.name, UA);
      return [0, 1, 2, 3]
        .map(i => ({ x: rs.x + [0, 1, -1, 0][i] * (rs.r + 20), y: rs.y + [1, 0, 0, -1][i] * (rs.r + 20) }))
        .find(p => !g.placementError(UA, 'siteWorks', p.x, p.y))!;
    };
    for (const [kind, type] of [
      ['gas', 'derrick'],
      ['wheat', 'silo'],
    ] as const) {
      const p = beside(kind);
      expect(p, 'no place beside ' + kind);
      g.apply(UA, { kind: 'place', type: 'siteWorks', x: p.x, y: p.y });
      expect(
        g.structs.some(s => s.type === type && dist(s, p) < 1),
        'site works by ' + kind + ' did not become a ' + type
      );
    }
    const hq = hqOf(g, UA);
    const err = g.placementError(UA, 'siteWorks', hq.x + 150, hq.y - 150) || '';
    expect(/gas site or a wheat field/.test(err), 'in an open field: ' + err);
  }
);

/** a building's type as a plain string: an order has just changed it */
const typeOf = (s: Struct): string => s.type;
check(
  'GZ-25-R6, GZ-25-R7, GZ-25-R8',
  'a generator upgrades in place to a power plant, dark while the work goes on',
  () => {
    const g = quiet();
    const hq = hqOf(g, UA);
    const gen = g.makeStruct('generator', UA, hq.x + 200, hq.y - 120, false);
    g.structs.push(gen);
    g.funds[UA] = 1000;
    g.apply(UA, { kind: 'improve', id: gen.id });
    expect(typeOf(gen) === 'generator' && is(g.funds[UA], 1000), 'an unfinished generator was upgraded');
    run(g, 9);
    g.funds[UA] = 100;
    g.apply(UA, { kind: 'improve', id: gen.id });
    expect(typeOf(gen) === 'generator', 'it was upgraded with 100 funds');
    g.funds[UA] = 1000;
    g.apply(UA, { kind: 'claim', ids: [gen.id] }, 0);
    g.apply(UA, { kind: 'improve', id: gen.id }, 1);
    expect(typeOf(gen) === 'generator', 'the other player upgraded a held generator');
    const supply = () =>
      g.structs.filter(s => s.team === UA && !s.dead && s.build >= 1).reduce((a, s) => a + (s.def.power || 0), 0);
    const before = supply();
    g.apply(UA, { kind: 'improve', id: gen.id }, 0);
    expect(
      typeOf(gen) === 'powerPlant' && is(g.funds[UA], 400) && gen.build < 1,
      'not a power plant under construction for 600'
    );
    expect(is(supply(), before - 20), 'it still gives power while the work goes on');
    run(g, 21);
    expect(gen.build >= 1 && is(supply(), before - 20 + 90), 'the finished plant gives ' + (supply() - before + 20));
  }
);

check('GZ-25-R9', 'there is no EW station', () => {
  expect(!STRUCTS.ewStation, 'the tables still hold an EW station');
  for (const map of ['kharkiv', 'sumy'])
    expect(!quiet({ map }).structs.some(s => s.type === 'ewStation'), 'a new game on ' + map + ' starts with one');
});

// ================================================================== GZ-26 infantry kits
console.log('GZ-26 infantry kits');

/** a squad standing by the headquarters, with funds to spare */
function squadAtHome() {
  const g = quiet();
  clearSquads(g, UA);
  const hq = hqOf(g, UA);
  const a = g.spawn('infantry', UA, hq.x + 60, hq.y - hq.r - 60);
  g.funds[UA] = 1000;
  run(g, 0.2);
  return { g, a, hq };
}
const kitIs = (u: Unit): string => u.kit || 'rifle';

check('GZ-26-R1, GZ-26-R2, GZ-26-R3', 'the three kits: rifles unchanged, anti-tank and air defence weapons', () => {
  const rifle = kitDef('infantry', 'rifle'),
    at = kitDef('infantry', 'at'),
    aa = kitDef('infantry', 'aa');
  expect(rifle === UNITS.infantry, 'rifles are not the squad as it was');
  expect(
    at.range === 160 && at.dmg === 34 && at.rof === 3,
    'anti-tank weapon: ' + at.range + '/' + at.dmg + '/' + at.rof
  );
  expect(at.vsVehicle === 2.4 && at.vsStruct === 1.2 && at.vsInf === 0.3, 'anti-tank multipliers are wrong');
  expect(aa.range === 130 && aa.dmg === 16 && aa.rof === 0.35 && aa.lowAlt === true, 'air-defence weapon is wrong');
  expect(
    aa.targets!.join() === 'inf,veh,struct,air' && aa.vsAirSmall === 1.35 && aa.vsInf === 0.25,
    'air-defence targets are wrong'
  );
  expect(
    at.hp === UNITS.infantry.hp && aa.speed === UNITS.infantry.speed && at.troop && aa.operator,
    'a kit changed the squad itself'
  );
  expect(
    kitDef('merc', 'at').hp === UNITS.merc.hp && kitDef('moto', 'at') === UNITS.moto,
    'kits apply to the wrong squads'
  );
});

check(
  'GZ-26-R4, GZ-26-R6',
  'a kit is researched first, then put on near the headquarters after its time, and paid then',
  () => {
    const { g, a } = squadAtHome();
    g.apply(UA, { kind: 'kit', ids: [a.id], kit: 'at' });
    expect(doing(a) === 'idle' && kitIs(a) === 'rifle', 'a kit was started without research');
    g.grant(UA, 'atKits');
    g.apply(UA, { kind: 'kit', ids: [a.id], kit: 'at' });
    expect(doing(a) === 'dig', 'the squad did not start changing kit');
    const t0 = g.funds[UA];
    let earned = 0;
    run(g, 9, () => (earned += g.income(UA) * DT));
    expect(kitIs(a) === 'rifle', 'the kit was on before 10 seconds');
    run(g, 2, () => (earned += g.income(UA) * DT));
    expect(kitIs(a) === 'at' && a.def.range === 160, 'the squad does not carry anti-tank after 11 seconds');
    expect(near(g.funds[UA], t0 + earned - 120, 2), 'it cost ' + (t0 + earned - g.funds[UA]).toFixed(0));
  }
);

check(
  'GZ-26-R5, GZ-26-R7, GZ-26-R8',
  'no kit far from home, without the funds, or for a squad the other player holds',
  () => {
    const { g, a, hq } = squadAtHome();
    g.grant(UA, 'aaKits');
    const far = g.spawn('infantry', UA, hq.x, hq.y - 700);
    g.apply(UA, { kind: 'kit', ids: [far.id], kit: 'aa' });
    expect(doing(far) === 'idle', 'a squad 700 from home started changing kit');
    g.apply(UA, { kind: 'kit', ids: [a.id], kit: 'aa' });
    g.funds[UA] = 50;
    run(g, 0.5);
    const hold = () => (g.funds[UA] = 50);
    run(g, 11, hold);
    expect(kitIs(a) === 'rifle', 'a kit was put on with 50 funds');
    g.funds[UA] = 1000;
    g.apply(UA, { kind: 'claim', ids: [a.id] }, 0);
    g.apply(UA, { kind: 'kit', ids: [a.id], kit: 'aa' }, 1);
    expect(doing(a) === 'idle', 'the other player changed a held squad');
  }
);

check(
  'GZ-26-R2, GZ-26-R3',
  'anti-tank squads kill tanks faster; air-defence squads hit low drones, not high ones',
  () => {
    const duel = (kit: Kit) => {
      const g = quiet();
      clearSquads(g, UA);
      const hq = hqOf(g, UA);
      const s = g.spawn('infantry', UA, hq.x, hq.y - 600);
      setKit(s, kit);
      const tank = g.spawn('tank', RU, hq.x, hq.y - 740);
      tank.order = { kind: 'idle', x: 0, y: 0, target: null };
      run(g, 20, () => {
        tank.cool = 99; // the tank does not fire back
        tank.x = hq.x;
        tank.y = hq.y - 740;
      });
      return UNITS.tank.hp - tank.hp;
    };
    const rifleHurt = duel('rifle'),
      atHurt = duel('at');
    expect(atHurt > rifleHurt * 4, 'anti-tank did ' + atHurt.toFixed(0) + ' to a tank, rifles ' + rifleHurt.toFixed(0));
    const g = quiet();
    clearSquads(g, UA);
    const hq = hqOf(g, UA);
    const s = g.spawn('infantry', UA, hq.x, hq.y - 600);
    setKit(s, 'aa');
    const high = g.spawn('mavic', RU, hq.x + 40, hq.y - 640);
    run(g, 3);
    expect(is(high.hp, UNITS.mavic.hp), 'the air-defence squad hit a Mavic flying high');
    const low = g.spawn('fpv', RU, hq.x - 40, hq.y - 660);
    low.order = { kind: 'idle', x: 0, y: 0, target: null };
    low.mode = 'hold';
    run(g, 6, () => {
      low.x = hq.x - 40;
      low.y = hq.y - 660;
    });
    expect(low.dead || low.hp < UNITS.fpv.hp, 'the air-defence squad did not hit a low FPV');
  }
);

check(
  'GZ-26-R9, GZ-26-R10',
  'three units gone, two air-defence squads to start, and long-range recon with Launch rails',
  () => {
    for (const k of ['fireGroup', 'fwRecon', 'molniya']) expect(!UNITS[k], 'the unit table still has ' + k);
    const g = quiet();
    for (const T of [UA, RU])
      expect(
        is(g.units.filter(u => u.team === T && u.kit === 'aa').length, 2),
        'side ' + T + ' does not start with two'
      );
    const hq = hqOf(g, UA);
    const m = g.spawn('mavic', UA, hq.x, hq.y - 300);
    const sight = g.visionR(m),
      link = g.linkRange(m);
    g.grant(UA, 'launchRail');
    expect(
      g.visionR(m) >= 450 * (sight / UNITS.mavic.vision) - 0.01,
      'a Mavic with Launch rails sees ' + g.visionR(m).toFixed(0)
    );
    expect(is(g.linkRange(m), link + 450), 'its link is ' + g.linkRange(m) + ', was ' + link);
  }
);

// ================================================================== GZ-27 research that grants abilities
console.log('GZ-27 research that grants abilities');

check('GZ-27-R1', 'seventeen items in five branches, each requirement naming a real item', () => {
  expect(
    TECH_BRANCHES.join() === 'Drones,Infantry,Guns and armour,Air defence,Economy',
    'branches: ' + TECH_BRANCHES.join(', ')
  );
  const keys = Object.keys(UPGRADES);
  expect(is(keys.length, 17), keys.length + ' items: ' + keys.join(', '));
  for (const [k, u] of Object.entries(UPGRADES)) {
    expect(TECH_BRANCHES.includes(u.branch), k + ' is on no branch');
    expect(!u.requires || !!UPGRADES[u.requires], k + ' requires an unknown item');
  }
});

check('GZ-27-R2', 'Signal relay: 400 more control range, 120 more hunting reach, 10 seconds without a squad', () => {
  const g = quiet();
  const hq = hqOf(g, UA);
  const fpv = g.spawn('fpv', UA, hq.x, hq.y - 300);
  const link = g.linkRange(fpv);
  g.grant(UA, 'relay');
  expect(is(g.linkRange(fpv), link + 400), 'control range ' + g.linkRange(fpv) + ', was ' + link);
  // a drone whose only squad is lost: grounded after 4 seconds without the research, after 10 with it
  const lost = (withRelay: boolean) => {
    const h = quiet();
    clearSquads(h, UA);
    if (withRelay) h.grant(UA, 'relay');
    const p = hqOf(h, UA);
    const squad = h.spawn('infantry', UA, p.x + 200, p.y - 560);
    const d = h.spawn('fpv', UA, p.x + 200, p.y - 600);
    d.mode = 'hold';
    run(h, 1);
    expect(!d.grounded && d.operator === squad, 'the drone did not link to its squad');
    killUnit(h, squad, true);
    let t = 0;
    while (!d.grounded && t < 20) {
      h.tick(DT);
      t += DT;
    }
    return t;
  };
  const without = lost(false),
    withIt = lost(true);
  expect(
    without < 6 && withIt > 9,
    'grounded after ' + without.toFixed(1) + ' s, and ' + withIt.toFixed(1) + ' s with Signal relay'
  );
});

check('GZ-27-R3', 'Integrated air defence: anti-air 40 farther against drones, jammers 60 farther', () => {
  const g = quiet();
  const hq = hqOf(g, UA);
  const aa = g.spawn('aa', UA, hq.x, hq.y - 300);
  const range = g.rangeOf(aa);
  g.grant(UA, 'aaRange');
  expect(is(g.rangeOf(aa), range + 40), 'air defense reaches ' + g.rangeOf(aa) + ', was ' + range);
  const jam = g.spawn('jammer', UA, hq.x + 100, hq.y - 600);
  const drone = g.spawn('fpv', RU, jam.x, jam.y - UNITS.jammer.jam! - 40);
  drone.mode = 'hold';
  const hp = drone.hp;
  run(g, 1, () => {
    drone.x = jam.x;
    drone.y = jam.y - UNITS.jammer.jam! - 40;
  });
  expect(drone.hp < hp, 'a drone 40 beyond the jammer was not jammed with the research');
});

check(
  'GZ-27-R4, GZ-27-R5',
  'Logistics reform: trucks need no crew; Thermal cameras: drones see farther and the same at night',
  () => {
    const g = quiet();
    expect(g.crewOf(UNITS.truck, UA) > 0, 'a truck needs no crew before the research');
    g.grant(UA, 'logistics');
    expect(is(g.crewOf(UNITS.truck, UA), 0), 'a truck needs crew with Logistics reform');
    const hq = hqOf(g, UA);
    const m = g.spawn('mavic', UA, hq.x, hq.y - 300);
    const day = g.visionR(m);
    g.grant(UA, 'thermal');
    expect(
      near(g.visionR(m), day * 1.25 * 1.3, 0.01),
      'a drone sees ' + g.visionR(m).toFixed(0) + ', was ' + day.toFixed(0)
    );
    const night = quiet({ start: 'night' });
    night.grant(UA, 'thermal');
    const m2 = night.spawn('mavic', UA, hq.x, hq.y - 300);
    expect(night.isNight() && near(night.visionR(m2), g.visionR(m), 0.01), 'a drone with thermal sees less at night');
  }
);

check('GZ-27-R7, GZ-27-R8', 'no minefield or pontoon without Combat engineers, no smoke without Smoke rounds', () => {
  const g = quiet();
  clearSquads(g, UA);
  g.funds[UA] = 5000;
  const hq = hqOf(g, UA);
  const a = g.spawn('infantry', UA, hq.x, hq.y - 500);
  const gun = g.spawn('howitzer', UA, hq.x + 60, hq.y - 400);
  g.apply(UA, { kind: 'mine', ids: [a.id] });
  g.apply(UA, { kind: 'pontoon', ids: [a.id] });
  g.apply(UA, { kind: 'smoke', ids: [gun.id], x: hq.x, y: hq.y - 800 });
  const told = g.drainNotices(UA).join(' | ');
  expect(doing(a) === 'idle' && doing(gun) === 'idle', 'an order went through without its research');
  expect(/Combat engineers/.test(told) && /Smoke rounds/.test(told), 'the messages were: ' + told);
});

check('GZ-27-R9', 'research carried under old names becomes what it merged into; what was cut is dropped', () => {
  const g = quiet();
  const camp = {
    side: UA,
    vets: [],
    support: 70,
    lastLost: false,
    levels: [],
    upgrades: ['auto1', 'training', 'armorDrone'],
  };
  applyCampaign(g, 0, camp);
  expect(!!g.upgrades[UA].relay && !!g.upgrades[UA].medevac, 'the merged items were not granted');
  expect(!g.upgrades[UA].armorDrone && !g.upgrades[UA].auto1, 'an old or cut name was granted');
});

// ================================================================== GZ-28 one-way and reusable drones
console.log('GZ-28 one-way and reusable drones');

/** a bomber over a squad of its own, a Russian tank 60 ahead of it that does not move or fire */
function bomberAndTank() {
  const g = quiet();
  clearSquads(g, UA);
  const hq = hqOf(g, UA);
  const squad = g.spawn('infantry', UA, hq.x, hq.y - 560);
  const b = g.spawn('bomber', UA, hq.x, hq.y - 600);
  const tank = g.spawn('tank', RU, hq.x, hq.y - 660);
  const pin = () => {
    tank.cool = 99;
    tank.x = hq.x;
    tank.y = hq.y - 660;
    tank.order = { kind: 'idle', x: 0, y: 0, target: null };
  };
  pin();
  return { g, b, tank, squad, pin };
}

check('GZ-28-R2, GZ-28-R3', 'a bomber carries two bombs and drops one per attack, hurting on landing', () => {
  const { g, b, tank, pin } = bomberAndTank();
  expect(is(b.bombs!, 2), 'a new bomber has ' + b.bombs + ' bombs');
  g.apply(UA, { kind: 'attack', ids: [b.id], targetId: tank.id });
  let dropped = -1;
  const hp = tank.hp;
  run(g, 4, () => {
    pin();
    if (dropped < 0 && b.bombs === 1) dropped = g.gameTime;
  });
  expect(dropped > 0, 'no bomb was dropped');
  const p = g.projectiles.find(q => q.srcId === b.id);
  expect(tank.hp < hp || p, 'the bomb neither landed nor is falling');
  // run a bomber again, watching the tank for the moment it is hurt
  const t = bomberAndTank();
  t.g.apply(UA, { kind: 'attack', ids: [t.b.id], targetId: t.tank.id });
  let drop = -1,
    hurt = -1;
  const hp0 = t.tank.hp;
  run(t.g, 5, () => {
    t.pin();
    if (drop < 0 && t.b.bombs === 1) drop = t.g.gameTime;
    if (hurt < 0 && t.tank.hp < hp0) hurt = t.g.gameTime;
  });
  expect(drop > 0 && hurt > 0, 'the bomb did not hurt the tank');
  expect(near(hurt - drop, 0.8, 0.05), 'the tank was hurt ' + (hurt - drop).toFixed(2) + ' s after the drop');
});

check('GZ-28-R4, GZ-28-R5, GZ-28-R6, GZ-28-R7', 'an empty bomber goes home, lands, rearms, and goes back', () => {
  const { g, b, tank, squad, pin } = bomberAndTank();
  b.bombs = 0;
  const hp = tank.hp;
  g.apply(UA, { kind: 'attack', ids: [b.id], targetId: tank.id });
  const at = { x: b.x, y: b.y };
  let landed = false,
    rearmed = false;
  run(g, 4, () => {
    pin();
    if (b.landed) landed = true;
    if (landed && b.bombs === 2) rearmed = true;
  });
  expect(is(tank.hp, hp), 'a bomber with no bombs hurt the tank');
  expect(landed && b.carriedBy === squad, 'the empty bomber did not land on its squad');
  expect(rearmed, 'it did not have two bombs after landing');
  expect(!!b.rearmFrom && dist(b.rearmFrom, at) < 30, 'it does not remember where it was');
  // the swap on a squad: half the recharge, then off again, back to where it was
  type TakeOff = { kind: string; amove: boolean; x: number; y: number };
  const seen: TakeOff[] = [];
  run(g, UNITS.bomber.recharge! * 0.5 + 2, () => {
    pin();
    if (!seen.length && !b.landed) seen.push({ kind: doing(b), amove: !!b.order.amove, x: b.order.x, y: b.order.y });
  });
  const off = seen[0];
  expect(off && off.kind === 'move' && off.amove, 'it did not take off on an attack-move: ' + JSON.stringify(off));
  expect(near(off.x, at.x, 1) && near(off.y, at.y, 1), 'it is not heading back to where it was');
});

check('GZ-28-R1', 'a one-way drone is gone when it strikes', () => {
  const g = quiet();
  const hq = hqOf(g, UA);
  const tank = g.spawn('tank', RU, hq.x, hq.y - 700);
  const fpv = g.spawn('fpv', UA, hq.x, hq.y - 640);
  g.spawn('infantry', UA, hq.x, hq.y - 600);
  g.apply(UA, { kind: 'attack', ids: [fpv.id], targetId: tank.id });
  run(g, 4, () => {
    tank.cool = 99;
  });
  expect(
    fpv.dead && tank.hp < UNITS.tank.hp,
    'the FPV is ' + (fpv.dead ? 'gone' : 'still flying') + ', tank at ' + tank.hp
  );
});

// ================================================================== GZ-29: four resources, one supply line
console.log('GZ-29 four resources, one supply line');

check(
  'GZ-29-R2, GZ-29-R3, GZ-29-R4',
  'a vehicle burns supplies standing and more driving, crawls when empty, refills at home',
  () => {
    const g = quiet();
    clearSquads(g, UA);
    for (const d of g.depots) d.food = 0;
    const hq = hqOf(g, UA);
    const tank = g.spawn('tank', UA, hq.x - 300, hq.y - 700);
    tank.rations = 100;
    run(g, 10);
    expect(near(tank.rations!, 100 - SUPPLY.idleUse * 10, 0.01), 'standing 10 s it has ' + tank.rations!.toFixed(2));
    const before = tank.rations!;
    g.apply(UA, { kind: 'move', ids: [tank.id], x: tank.x - 400, y: tank.y, formation: 'line' });
    run(g, 5);
    const used = before - tank.rations!;
    expect(near(used, (SUPPLY.idleUse + SUPPLY.driveUse) * 5, 0.25), 'driving 5 s it burned ' + used.toFixed(2));
    tank.rations = 0;
    expect(is(g.fuelMul(tank), SUPPLY.emptySpeed), 'an empty tank moves at ' + g.fuelMul(tank));
    run(g, 1);
    expect(tank.rations === 0, 'the meter went below zero or refilled far from home: ' + tank.rations);
    tank.x = hq.x + 150;
    tank.y = hq.y;
    tank.order = IDLE();
    const stock = g.food[UA];
    run(g, 5);
    expect(tank.rations! > 99, 'beside the headquarters after 5 s it has ' + tank.rations!.toFixed(1));
    expect(g.food[UA] < stock - 90, 'the stock went from ' + stock.toFixed(0) + ' to ' + g.food[UA].toFixed(0));
    expect(is(g.fuelMul(tank), 1), 'a refilled tank still crawls');
  }
);

check(
  'GZ-29-R5, GZ-29-R6, GZ-29-R7',
  'no vehicle cap from gas; a vehicle is paid from the stock, given back on cancel, refused when short',
  () => {
    const g = quiet();
    clearSquads(g, UA);
    const hq = hqOf(g, UA);
    for (let i = 0; i < 20; i++) g.spawn('tank', UA, hq.x - 200 + i * 20, hq.y + 200);
    const plant = g.structs.find(s => s.team === UA && s.type === 'armorPlant' && !s.dead)!;
    g.funds[UA] = 5000;
    g.people[UA].total = 400;
    const stock = g.food[UA];
    g.apply(UA, { kind: 'enqueue', facId: plant.id, type: 'tank' });
    expect(plant.queue.length === 1, 'with twenty tanks out, the plant would not queue another');
    expect(near(stock - g.food[UA], 100, 0.01), 'queueing a tank took ' + (stock - g.food[UA]) + ' from the stock');
    g.apply(UA, { kind: 'cancel', facId: plant.id, index: 0 });
    expect(near(g.food[UA], stock, 0.01), 'cancelling left the stock at ' + g.food[UA]);
    g.food[UA] = 50;
    g.apply(UA, { kind: 'enqueue', facId: plant.id, type: 'tank' });
    expect(plant.queue.length < 1, 'a tank was queued with 50 in the stock');
    const barracks = g.structs.find(s => s.team === UA && s.type === 'barracks' && !s.dead)!;
    g.apply(UA, { kind: 'enqueue', facId: barracks.id, type: 'infantry' });
    expect(barracks.queue.length === 0, 'a squad was queued with 50 in the stock');
  }
);

check(
  'GZ-29-R8',
  'every shell costs 3 supplies, at the depot or from a truck, and only what the stock pays for',
  () => {
    const g = quiet();
    clearSquads(g, UA);
    const hq = hqOf(g, UA);
    const gun = g.spawn('howitzer', UA, hq.x + 80, hq.y);
    gun.ammo = 2;
    g.food[UA] = 50;
    g.ammoT = 0;
    g.tick(DT);
    expect(gun.ammo === 3, 'beside the headquarters the gun has ' + gun.ammo + ' shells');
    expect(near(g.food[UA], 50 - SUPPLY.perShell, 0.1), 'the stock is ' + g.food[UA].toFixed(2));
    run(g, 9, () => {
      g.food[UA] = 0;
    });
    expect(gun.ammo === 3, 'with an empty stock the gun went to ' + gun.ammo + ' shells');
    // a truck reaches a gun far away with supplies in the stock for three shells
    const far = g.spawn('howitzer', UA, hq.x - 300, hq.y - 600);
    far.ammo = 0;
    g.food[UA] = 50;
    spawnAmmoTruck(g, UA, far);
    const truck = g.units.find(u => u.team === UA && u.cargo === 'ammo' && !u.dead);
    expect(!!truck, 'no ammunition truck left');
    truck!.x = far.x + 20;
    truck!.y = far.y;
    g.food[UA] = 3 * SUPPLY.perShell;
    g.tick(DT);
    expect(far.ammo === 3, 'with 9 in the stock the truck handed over ' + far.ammo + ' shells');
    expect(g.food[UA] < 1, 'the stock is ' + g.food[UA].toFixed(2));
  }
);

check('GZ-29-R9, GZ-29-R10', 'a bomber pays 10 a bomb, and waits on the ground when the stock cannot pay', () => {
  const { g, b, tank, squad, pin } = bomberAndTank();
  b.bombs = 0;
  g.apply(UA, { kind: 'attack', ids: [b.id], targetId: tank.id });
  run(g, 4 + UNITS.bomber.recharge! * 0.5 + 12, () => {
    pin();
    g.food[UA] = 5;
  });
  expect(!!b.landed && b.carriedBy === squad, 'the bomber is not on the ground with its squad');
  expect((b.bombs ?? 0) === 0, 'with 5 in the stock it has ' + b.bombs + ' bombs');
  g.food[UA] = 100;
  // what the stock lost on the tick the bombs went on (a truck arriving at another moment does not count)
  let took = 0,
    prev = g.food[UA],
    had = b.bombs ?? 0;
  run(g, 11, () => {
    pin();
    if (had === 0 && b.bombs === 2) took = prev - g.food[UA];
    prev = g.food[UA];
    had = b.bombs ?? 0;
  });
  expect(took > 0, 'with 100 in the stock it did not rearm: ' + b.bombs + ' bombs');
  expect(near(took, 2 * SUPPLY.perBomb, 0.5), 'two bombs took ' + took.toFixed(2) + ' from the stock');
});

check(
  'GZ-29-R11, GZ-29-R12',
  'an oil truck brings 100 supplies and no funds; none leaves with the pipeline cut',
  () => {
    const g = quiet();
    clearSquads(g, UA);
    for (const r of g.resources) if (r.kind === 'wheat') r.owner = -1;
    for (const d of g.depots) if (d.owner === UA) d.owner = -1;
    const well = g.resources.find(r => r.kind === 'gas' && r.owner === UA)!;
    for (const r of g.resources) if (r.kind === 'gas' && r !== well) r.owner = -1;
    well.supplyT = 0.5;
    let jump = 0,
      cash = 0,
      last = g.food[UA],
      lastFunds = g.funds[UA];
    for (let t = 0; t < 300 && !jump; t++)
      run(g, 1, () => {
        const d = g.food[UA] - last;
        if (!jump && d > 50) {
          jump = Math.round(d);
          cash = g.funds[UA] - lastFunds;
        }
        last = g.food[UA];
        lastFunds = g.funds[UA];
      });
    expect(jump === 100, 'the oil truck added ' + jump + ' supplies');
    expect(cash < 30, 'the oil truck also paid ' + cash.toFixed(0) + ' funds');
    for (const ps of g.pumpSites) if (ps.team === UA && ps.struct) destroyStruct(g, ps.struct, RU);
    expect(!g.pipelineIntact(UA), 'the pipeline still stands');
    const trucks = g.units.filter(u => u.cargo === 'oil').length;
    spawnTruck(g, UA, well);
    expect(g.units.filter(u => u.cargo === 'oil').length === trucks, 'an oil truck left with the pipeline cut');
  }
);

check(
  'GZ-29-R13',
  'the first level teaches the four resources and a wheat field; the second names the Power meter',
  () => {
    const l1 = LEVELS.find(l => l.id === 'boots')!,
      l2 = LEVELS.find(l => l.id === 'eyes')!;
    const four = l1.objectives.find(o => o.title === 'Four resources');
    expect(
      !!four && ['Funds', 'People', 'Power', 'Supplies'].every(w => four.text.includes(w)),
      'no Four resources objective naming all four'
    );
    expect(
      l1.objectives.some(o => o.title === 'Take the wheat'),
      'no Take the wheat objective'
    );
    expect(
      l2.objectives.some(o => o.title === 'Charging' && o.text.includes('Read Power in the top bar')),
      'level 2 does not name the Power meter'
    );
  }
);

// ================================================================== GZ-30: trade and the technology exchange
console.log('GZ-30 trade and the technology exchange');

/** a quiet game where nothing else moves the stock or the funds much: no squads, no towns, no fields */
function market() {
  const g = quiet();
  clearSquads(g, UA);
  for (const r of g.resources) r.owner = -1;
  for (const d of g.depots) d.owner = -1;
  return g;
}
const tradeTruck = (g: Game, cargo: string) => g.units.find(u => !u.dead && u.team === UA && u.cargo === cargo);

check(
  'GZ-30-R1, GZ-30-R2, GZ-30-R3, GZ-30-R5, GZ-30-R6',
  'a lot sold leaves the stock, is paid at the border, moves the price, and a lost truck pays nothing',
  () => {
    const g = market();
    g.food[UA] = 200;
    expect(
      is(sellPrice(g, UA), TRADE.base) && is(buyPrice(g, UA), TRADE.base * TRADE.spread),
      'prices at rest: ' + sellPrice(g, UA) + ' and ' + buyPrice(g, UA)
    );
    g.apply(UA, { kind: 'trade', act: 'sell' });
    expect(near(g.food[UA], 150, 0.01), 'after the sale the stock is ' + g.food[UA]);
    const truck = tradeTruck(g, 'sale');
    expect(!!truck && truck.value === TRADE.base, 'the sale truck carries ' + truck?.value);
    expect(
      is(sellPrice(g, UA), 54) && is(buyPrice(g, UA), 81),
      'next prices ' + sellPrice(g, UA) + ' and ' + buyPrice(g, UA)
    );
    const edge = tradeEdge(g, UA);
    truck!.x = edge.x + 10;
    truck!.y = edge.y;
    const funds = g.funds[UA];
    g.tick(DT);
    expect(truck!.dead, 'the truck did not arrive');
    const paid = g.funds[UA] - funds;
    expect(paid > TRADE.base - 1 && paid < TRADE.base + 1, 'at the border it paid ' + paid.toFixed(2));
    // a second sale whose truck is lost
    g.apply(UA, { kind: 'trade', act: 'sell' });
    const lost = tradeTruck(g, 'sale')!;
    killUnit(g, lost);
    const before = g.funds[UA];
    g.tick(DT);
    expect(!tradeTruck(g, 'sale'), 'the sale truck is still driving');
    expect(g.funds[UA] - before < 1, 'a destroyed sale truck paid ' + (g.funds[UA] - before).toFixed(2));
  }
);

check('GZ-30-R4', 'a lot bought is paid at once and reaches the stock with its truck', () => {
  const g = market();
  g.funds[UA] = 1000;
  g.food[UA] = 0;
  const price = buyPrice(g, UA);
  g.apply(UA, { kind: 'trade', act: 'buy' });
  expect(near(g.funds[UA], 1000 - price, 0.01), 'funds after buying: ' + g.funds[UA]);
  const truck = tradeTruck(g, 'purchase');
  expect(!!truck, 'no truck brings the supplies');
  const hq = hqOf(g, UA);
  truck!.x = hq.x;
  truck!.y = hq.y - hq.r - 30;
  const stock = g.food[UA];
  g.tick(DT);
  expect(g.food[UA] - stock > TRADE.lot - 1, 'the truck added ' + (g.food[UA] - stock).toFixed(1));
});

check('GZ-30-R7', 'the price drifts back to rest', () => {
  const g = market();
  g.food[UA] = 500;
  for (let i = 0; i < 3; i++) g.apply(UA, { kind: 'trade', act: 'sell' });
  expect(sellPrice(g, UA) < 50, 'three sales left the price at ' + sellPrice(g, UA));
  run(g, 480);
  expect(near(g.price[UA], TRADE.base, 1), 'eight minutes later the price is ' + g.price[UA].toFixed(2));
});

check('GZ-30-R8', 'nothing is sold without 50 in the stock, nothing bought without the funds', () => {
  const g = market();
  g.food[UA] = 40;
  g.apply(UA, { kind: 'trade', act: 'sell' });
  expect(!tradeTruck(g, 'sale') && near(g.food[UA], 40, 0.01), 'a lot was sold from 40');
  g.funds[UA] = 10;
  g.apply(UA, { kind: 'trade', act: 'buy' });
  expect(!tradeTruck(g, 'purchase') && near(g.funds[UA], 10, 0.01), 'a lot was bought with 10 funds');
});

check(
  'GZ-30-R9, GZ-30-R10, GZ-30-R11',
  'a licence pays half the cost once, the item is kept, Ukraine gains support',
  () => {
    const g = market();
    g.grant(UA, 'thermal');
    g.support = 80;
    const funds = g.funds[UA];
    g.apply(UA, { kind: 'licence', key: 'thermal' });
    expect(near(g.funds[UA] - funds, UPGRADES.thermal.cost / 2, 0.01), 'the licence paid ' + (g.funds[UA] - funds));
    expect(!!g.upgrades[UA].thermal, 'selling the licence lost the item');
    expect(near(g.support, 83, 0.01), 'support is ' + g.support);
    const again = g.funds[UA];
    g.apply(UA, { kind: 'licence', key: 'thermal' });
    g.apply(UA, { kind: 'licence', key: 'smoke' });
    expect(near(g.funds[UA], again, 0.01), 'a second licence or an unresearched one paid ' + (g.funds[UA] - again));
  }
);

check('GZ-30-R12', 'three items on offer for each side, different lists, moving on every 180 seconds', () => {
  const g = market();
  const ua = offersOf(g, UA),
    ru = offersOf(g, RU);
  expect(ua.length === TRADE.offers && ru.length === TRADE.offers, 'offers: ' + ua + ' and ' + ru);
  expect(ua.join() !== ru.join(), 'both sides are offered the same');
  expect(ua.every(k => !!UPGRADES[k]) && ru.every(k => !!UPGRADES[k]), 'an offer names no research item');
  run(g, TRADE.offerPeriod + 1);
  expect(offersOf(g, UA).join() !== ua.join(), 'after 180 s Ukraine is offered the same: ' + offersOf(g, UA));
});

check(
  'GZ-30-R13, GZ-30-R14',
  'an offered item is bought at half again its cost; not off the list, not with low support',
  () => {
    const g = market();
    g.funds[UA] = 5000;
    const key = offersOf(g, UA).find(k => !UPGRADES[k].requires)!;
    const off = Object.keys(UPGRADES).find(k => !offersOf(g, UA).includes(k) && !UPGRADES[k].requires)!;
    g.support = 40;
    g.apply(UA, { kind: 'buyTech', key });
    expect(!g.upgrades[UA][key] && near(g.funds[UA], 5000, 0.01), 'bought with support at 40');
    g.support = 80;
    g.apply(UA, { kind: 'buyTech', key: off });
    expect(!g.upgrades[UA][off], 'bought ' + off + ', which is not on offer');
    g.apply(UA, { kind: 'buyTech', key });
    expect(!!g.upgrades[UA][key], 'did not get ' + key);
    expect(near(5000 - g.funds[UA], UPGRADES[key].cost * 1.5, 0.5), 'it cost ' + (5000 - g.funds[UA]));
  }
);

check('GZ-30-R15', 'a computer opponent with a big stock sells some', () => {
  const g = new Game({ seed: 2, bots: [false, true], difficulty: 1, map: 'kharkiv', passive: true, noGerans: true });
  g.food[RU] = 1000;
  let sold = false;
  run(g, 120, () => {
    if (g.units.some(u => u.team === RU && u.cargo === 'sale')) sold = true;
    // hold the surplus: the computer would otherwise spend it on troops before its first trade turn
    if (!sold) g.food[RU] = Math.max(g.food[RU], 1000);
  });
  expect(sold, 'no sale truck left in two minutes; stock ' + Math.round(g.food[RU]));
});

// ================================================================== GZ-31: Russia's supply line and the computer's buying
console.log("GZ-31 Russia's supply line and the computer's buying");

check('GZ-31-R3', 'a computer opponent with no supplies and money buys two lots on one trade turn', () => {
  const g = new Game({ seed: 2, bots: [false, true], difficulty: 1, map: 'kharkiv', passive: true, noGerans: true });
  const turns: number[] = [];
  const apply = g.apply.bind(g);
  g.apply = ((team: number, cmd: any, seat?: number) => {
    if (team === RU && cmd.kind === 'trade' && cmd.act === 'buy') turns.push(g.gameTime);
    return apply(team, cmd, seat);
  }) as typeof g.apply;
  run(g, 100, () => {
    g.food[RU] = 0;
    g.funds[RU] = 3000;
  });
  expect(turns.length >= 2, 'it bought ' + turns.length + ' lots');
  expect(
    turns.some((t, i) => i > 0 && t === turns[i - 1]),
    'never two lots on one turn: ' + turns.map(t => t.toFixed(1))
  );
});

check('GZ-31-R4', 'no heavy bomber with an empty stock, and none past six', () => {
  const queued = (g: Game) =>
    g.structs.filter(s => s.team === RU && !s.dead && s.queue.includes('bomber')).length + g.typeCount(RU, 'bomber');
  const g = new Game({ seed: 3, bots: [false, true], difficulty: 1, map: 'kharkiv', passive: true, noGerans: true });
  run(g, 420, () => {
    g.food[RU] = 0;
    g.funds[RU] = 3000;
  });
  expect(queued(g) === 0, 'with an empty stock it has ' + queued(g) + ' bombers built or queued');
  const h = new Game({ seed: 3, bots: [false, true], difficulty: 1, map: 'kharkiv', passive: true, noGerans: true });
  const hq = hqOf(h, RU);
  for (let i = 0; i < 6; i++) h.spawn('bomber', RU, hq.x + 40 * i - 100, hq.y + 80);
  run(h, 420, () => {
    h.food[RU] = 2000;
    h.funds[RU] = 3000;
  });
  expect(queued(h) <= 6, 'with six it has ' + queued(h) + ' built or queued');
});

// ================================================================== GZ-32: high and low ground
console.log('GZ-32 high and low ground');

/** a quiet kharkiv game with no squads, the Lyptsi ridge, the hill behind the Ukrainian front, and a point on a river */
function hills() {
  const g = quiet();
  clearSquads(g, UA);
  clearSquads(g, RU);
  const T = g.terrain;
  const ridge = T.hillPx.find(h => h.a.x !== h.b.x)!;
  const mid = { x: ridge.a.x + (ridge.b.x - ridge.a.x) * 0.1, y: ridge.a.y + (ridge.b.y - ridge.a.y) * 0.1 };
  const hq = hqOf(g, UA);
  const hill = T.hillPx.filter(h => h.a.x === h.b.x).sort((p, q) => dist(p.a, hq) - dist(q.a, hq))[0];
  const [ra, rb] = T.waterSegs[0];
  const river = { x: (ra.x + rb.x) / 2, y: (ra.y + rb.y) / 2 };
  return { g, T, ridge, mid, hill, river };
}
const circleAt = (g: Game, u: Unit) => g.vision[u.team].find(c => near(c.x, u.x, 0.01) && near(c.y, u.y, 0.01))!;

check('GZ-32-R1', 'a hill is high ground, a river low ground, open country ground', () => {
  const { T, hill, river } = hills();
  const plain = { x: hill.a.x, y: hill.a.y - hill.r - 80 };
  expect(T.levelAt(hill.a.x, hill.a.y) === 2, 'the hill is level ' + T.levelAt(hill.a.x, hill.a.y));
  expect(T.levelAt(river.x, river.y) === 0, 'the river is level ' + T.levelAt(river.x, river.y));
  expect(T.levelAt(plain.x, plain.y) === 1, 'open ground is level ' + T.levelAt(plain.x, plain.y));
});

check('GZ-32-R2', 'a squad sees 1.3 times as far from a hill, 0.85 times from the river', () => {
  const { g, hill, river } = hills();
  const top = g.spawn('infantry', UA, hill.a.x, hill.a.y);
  const flat = g.spawn('infantry', UA, hill.a.x, hill.a.y - hill.r - 80);
  const low = g.spawn('infantry', UA, river.x, river.y);
  run(g, 0.1);
  const base = circleAt(g, flat).r;
  expect(
    near(circleAt(g, top).r / base, HEIGHT.sightHigh, 0.001),
    'from the hill ' + (circleAt(g, top).r / base).toFixed(3)
  );
  expect(
    near(circleAt(g, low).r / base, HEIGHT.sightLow, 0.001),
    'from the river ' + (circleAt(g, low).r / base).toFixed(3)
  );
});

/** two air-defence squads 240 apart across the ridge, each on level ground */
function acrossRidge() {
  const h = hills();
  const off = h.ridge.r + 56;
  const a = h.g.spawn('aa', UA, h.mid.x, h.mid.y + off);
  const b = h.g.spawn('aa', RU, h.mid.x, h.mid.y - off);
  // radar off: a squad whose radar is on gives itself away to enemy radar posts, hill or no hill
  a.mode = b.mode = 'passive';
  return { ...h, a, b };
}

check(
  'GZ-32-R3, GZ-32-R4',
  'a ridge hides two squads from each other; one on the ridge, or a drone above, sees over it',
  () => {
    const { g, T, mid, a, b } = acrossRidge();
    run(g, 0.2);
    expect(T.levelAt(a.x, a.y) === 1 && T.levelAt(b.x, b.y) === 1, 'the two squads are not on level ground');
    expect(
      g.visionR(a) > dist(a, b),
      'out of range anyway: sight ' + g.visionR(a).toFixed(0) + ', apart ' + dist(a, b).toFixed(0)
    );
    expect(!b.seenBy[UA] && !a.seenBy[RU], 'they see each other across the ridge');
    const watch = g.spawn('infantry', UA, mid.x, mid.y);
    run(g, 0.2);
    expect(b.seenBy[UA], 'the squad on the ridge does not see over it');
    killUnit(g, watch, true);
    run(g, 0.2);
    expect(!b.seenBy[UA], 'still seen with the ridge squad gone');
    // a Russian squad behind the ridge to fly the Mavic, where it cannot see over the ridge itself
    g.spawn('infantry', RU, b.x, b.y - 100);
    const drone = g.spawn('mavic', RU, mid.x, mid.y);
    run(g, 0.2);
    expect(!drone.landed && !drone.grounded, 'the Mavic is not flying');
    expect(a.seenBy[RU], 'a Mavic above the ridge does not see the far squad');
    expect(drone.seenBy[UA], 'the squad behind the ridge does not see the Mavic above it');
  }
);

check('GZ-32-R5', 'a building behind the ridge stays unfound', () => {
  const { g, b } = acrossRidge();
  const s = g.makeStruct('generator', RU, b.x, b.y, true);
  g.structs.push(s);
  killUnit(g, b, true);
  run(g, 1);
  expect(!s.known[UA], 'the building was found through the ridge');
});

check(
  'GZ-32-R7, GZ-32-R8',
  'a squad on a hill reaches 15% farther and aims better down from it, worse up at it; a valley changes no aim',
  () => {
    const { g, hill } = hills();
    const top = g.spawn('infantry', UA, hill.a.x, hill.a.y);
    const flat = g.spawn('infantry', UA, hill.a.x + 40, hill.a.y - hill.r - 80);
    const target = g.spawn('infantry', RU, hill.a.x, hill.a.y - hill.r - 80);
    run(g, 0.1);
    expect(
      near(g.rangeOf(top) / g.rangeOf(flat), HEIGHT.rangeHigh, 0.001),
      'reach ' + (g.rangeOf(top) / g.rangeOf(flat)).toFixed(3)
    );
    expect(near(g.slopeAim(top, target), ACCURACY.slope, 1e-9), 'downhill aim ' + g.slopeAim(top, target));
    expect(near(g.slopeAim(target, top), -ACCURACY.slope, 1e-9), 'uphill aim ' + g.slopeAim(target, top));
    expect(g.slopeAim(flat, target) === 0, 'level aim ' + g.slopeAim(flat, target));
    const { river } = hills();
    const low = g.spawn('infantry', RU, river.x, river.y);
    expect(g.terrain.levelAt(low.x, low.y) === 0, 'the river squad is not on low ground');
    expect(g.slopeAim(flat, low) === 0 && g.slopeAim(low, flat) === 0, 'aim into the valley ' + g.slopeAim(flat, low));
  }
);

// ================================================================== GZ-33: direct fire hits by chance
console.log('GZ-33 direct fire hits by chance');

/** a squad and an enemy squad `d` apart on open, level ground, standing still */
function range(d: number) {
  const g = quiet();
  clearSquads(g, UA);
  clearSquads(g, RU);
  const hq = hqOf(g, UA);
  const a = g.spawn('infantry', UA, hq.x + 300, hq.y - 420);
  const t = g.spawn('infantry', RU, a.x, a.y - d);
  run(g, 0.1);
  return { g, a, t };
}

check(
  'GZ-33-R1, GZ-33-R2, GZ-33-R4',
  'the chance to hit falls with range, rises with rank, and drops for a moving target',
  () => {
    const close = range(30);
    const reach = close.g.rangeOf(close.a);
    expect(
      close.g.terrain.levelAt(close.a.x, close.a.y) === close.g.terrain.levelAt(close.t.x, close.t.y),
      'not on one level'
    );
    expect(
      near(close.g.hitChance(close.a, close.t), ACCURACY.near, 1e-9),
      'close ' + close.g.hitChance(close.a, close.t)
    );
    const far = range(reach * 0.999);
    expect(near(far.g.hitChance(far.a, far.t), ACCURACY.far, 0.002), 'at full range ' + far.g.hitChance(far.a, far.t));
    const mid = range(reach * 0.75);
    const pm = mid.g.hitChance(mid.a, mid.t);
    expect(near(pm, (ACCURACY.near + ACCURACY.far) / 2, 0.01), 'at three quarters ' + pm);
    mid.a.kills = 6;
    expect(mid.g.hitChance(mid.a, mid.t) > pm, 'a veteran aims no better');
    mid.a.kills = 0;
    mid.t.order = MOVE(mid.t.x + 300, mid.t.y);
    expect(near(mid.g.hitChance(mid.a, mid.t), pm - ACCURACY.moving, 1e-9), 'moving ' + mid.g.hitChance(mid.a, mid.t));
  }
);

check('GZ-33-R3', 'a building is hit 95% of the time', () => {
  const { g, a } = range(60);
  const s = g.structs.find(x => x.team === RU && !x.dead)!;
  expect(g.hitChance(a, s) === ACCURACY.struct, 'chance ' + g.hitChance(a, s));
});

check(
  'GZ-33-R1, GZ-33-R6',
  'over many shots the share that hits matches the chance, and a miss does no harm to a squad',
  () => {
    const { g, a, t } = range(30);
    const p = g.hitChance(a, t);
    let hits = 0;
    const N = 2000;
    for (let i = 0; i < N; i++) {
      t.hp = 1e6;
      a.cover = 'open';
      fireAt(g, a, t);
      if (t.hp < 1e6) hits++;
    }
    expect(Math.abs(hits / N - p) < 0.04, 'hit ' + hits + ' of ' + N + ' at a chance of ' + p.toFixed(2));
    expect(hits < N, 'every shot hit');
  }
);

check('GZ-33-R6', 'a blast round that misses lands near the target and can still hurt it', () => {
  const { g, a, t } = range(60);
  const tank = g.spawn('tank', UA, a.x + 20, a.y);
  run(g, 0.1);
  let near_ = 0,
    misses = 0;
  const N = 400;
  for (let i = 0; i < N; i++) {
    t.hp = 1e6;
    const fx = g.effects.length;
    fireAt(g, tank, t);
    const boom = g.effects.slice(fx).find(e => e.kind === 'boom');
    if (boom && Math.hypot(boom.x - t.x, boom.y - t.y) > 1) {
      misses++;
      if (Math.hypot(boom.x - t.x, boom.y - t.y) <= 12 + ACCURACY.scatter + 0.01) near_++;
    }
  }
  expect(misses > 0, 'no tank round missed in ' + N);
  expect(near_ === misses, misses - near_ + ' misses landed farther than ' + (12 + ACCURACY.scatter));
});

check('GZ-33-R8', 'a tank aims 10 points better than a rifle squad, a motorcycle squad 10 worse', () => {
  const { g, a, t } = range(30);
  const tank = g.spawn('tank', UA, a.x + 1, a.y);
  const moto = g.spawn('moto', UA, a.x - 1, a.y);
  run(g, 0.05);
  const p = g.hitChance(a, t);
  expect(near(g.hitChance(tank, t) - p, 0.1, 1e-9), 'tank ' + g.hitChance(tank, t) + ' against ' + p);
  expect(near(g.hitChance(moto, t) - p, -0.1, 1e-9), 'motorcycle ' + g.hitChance(moto, t) + ' against ' + p);
});

check('GZ-33-R9', 'an anti-tank squad does not fire at a vehicle inside 50', () => {
  const { g, a, t } = range(150);
  killUnit(g, t, true);
  setKit(a, 'at');
  // the launcher alone: up close a squad throws grenades instead, which GZ-39 covers
  a.grenades = 0;
  const ifv = g.spawn('ifv', RU, a.x, a.y - 30);
  ifv.mode = 'passive';
  ifv.hp = 1e6;
  let fired = false;
  run(g, 3, () => {
    if (ifv.hp < 1e6 && dist(a, ifv) < 50) fired = true;
    // hold both in place: the squad would back off to get room
    a.x = ifv.x;
    a.y = ifv.y + 30;
  });
  expect(!fired, 'it fired at a vehicle 30 away');
  expect(a.def.minRange === 50, 'the kit has no minimum range: ' + a.def.minRange);
});

check('GZ-33-R10, GZ-33-R12', 'a tank round hurts a friendly squad beside its target, and the side is warned', () => {
  const { g, a, t } = range(120);
  killUnit(g, t, true);
  const tank = g.spawn('tank', UA, a.x - 200, a.y);
  const enemy = g.spawn('ifv', RU, a.x, a.y - 100);
  const friend = g.spawn('infantry', UA, enemy.x + 8, enemy.y);
  run(g, 0.05);
  const hp = friend.hp;
  enemy.hp = 1e6;
  for (let i = 0; i < 30 && friend.hp >= hp; i++) fireAt(g, tank, enemy);
  expect(friend.hp < hp, 'the friendly squad beside the target was not hurt');
  expect(g.gameTime - g.ffWarnAt[UA] < 1, 'no friendly-fire warning');
});

check('GZ-33-R11', 'an idle tank does not pick a target with friends beside it, and does once they are gone', () => {
  const { g, a, t } = range(120);
  killUnit(g, t, true);
  const tank = g.spawn('tank', UA, a.x - 100, a.y);
  const enemy = g.spawn('ifv', RU, tank.x, tank.y - 120);
  const friend = g.spawn('infantry', UA, enemy.x + 10, enemy.y);
  run(g, 0.1);
  expect(enemy.seenBy[UA], 'the enemy vehicle is not seen');
  expect(acquireFor(g, tank, g.rangeOf(tank), 0) === null, 'it picked the target with a friendly squad beside it');
  killUnit(g, friend, true);
  run(g, 0.05);
  expect(acquireFor(g, tank, g.rangeOf(tank), 0) === enemy, 'it does not pick the target once the squad is gone');
});

check('GZ-33-R14', 'each unit says what it is good and bad against, from the fighting numbers', () => {
  const tank = strengths(UNITS.tank),
    at = strengths(kitDef('infantry', 'at')),
    jam = strengths(UNITS.jammer);
  expect(tank.good.includes('vehicles') && tank.good.includes('troops'), 'tank: ' + JSON.stringify(tank));
  expect(at.good.startsWith('vehicles') && at.bad.includes('within 50'), 'anti-tank: ' + JSON.stringify(at));
  expect(jam.good.includes('drones'), 'jammer: ' + JSON.stringify(jam));
  for (const [k, d] of Object.entries(UNITS))
    if (!d.civ) expect(!!strengths(d).good && !!strengths(d).bad, k + ' has no good or bad against');
});

check(
  'GZ-33-R15, GZ-33-R16',
  'every armed ground unit can fire at troops, vehicles and buildings; a tank at troops in full',
  () => {
    for (const [k, d] of Object.entries(UNITS))
      if (!d.air && d.dmg > 0 && !d.civ)
        expect(
          ['inf', 'veh', 'struct'].every(c => d.targets!.includes(c as 'inf')),
          k + ' cannot hit ' + d.targets
        );
    for (const kit of ['at', 'aa'] as Kit[]) {
      const d = kitDef('infantry', kit);
      expect(
        ['inf', 'veh', 'struct'].every(c => d.targets!.includes(c as 'inf')),
        kit + ' kit cannot hit ' + d.targets
      );
    }
    expect(
      UNITS.aa.vsInf === 0.4 && UNITS.aa.vsVehicle === 0.2,
      'the air-defence gun: ' + UNITS.aa.vsInf + ', ' + UNITS.aa.vsVehicle
    );
    expect(UNITS.tank.vsInf === 1, 'a tank against troops: ' + UNITS.tank.vsInf);
    // and it does: an idle tank picks an enemy squad in range
    const { g, a, t } = range(120);
    killUnit(g, a, true);
    const tank = g.spawn('tank', UA, t.x, t.y + 120);
    run(g, 0.1);
    expect(acquireFor(g, tank, g.rangeOf(tank), 0) === t, 'the tank does not pick the enemy squad');
  }
);

check('GZ-32-R9', 'climbing a hill off the road is slow; going away or on a road is not', () => {
  const { g, T, hill } = hills();
  // the last stretch of open ground below the hill: high ground one square to the south
  let y = hill.a.y - hill.r - 60;
  while (T.levelAt(hill.a.x, y + HEIGHT.cell) !== 2) y += 5;
  expect(T.levelAt(hill.a.x, y) !== 2, 'the start is already on the hill');
  const u = g.spawn('infantry', UA, hill.a.x, y);
  u.onRoad = false;
  expect(near(climbMul(g, u, 0, 1), HEIGHT.climb, 0.001), 'heading up at ' + climbMul(g, u, 0, 1));
  expect(climbMul(g, u, 0, -1) === 1, 'heading away at ' + climbMul(g, u, 0, -1));
  u.onRoad = true;
  expect(climbMul(g, u, 0, 1) === 1, 'on a road at ' + climbMul(g, u, 0, 1));
});

check('GZ-32-R12', 'the second level asks for a squad on the hill, and is done once one stands there', () => {
  const lv = LEVELS.find(l => l.id === 'eyes')!;
  const obj = lv.objectives.find(o => o.title === 'High ground')!;
  expect(!!obj, 'no high-ground objective');
  const { g, hill } = hills();
  const ctx = { camMoved: false, selection: [], formation: 'line' as const, groups: 0 };
  expect(!obj.done(g, ctx), 'done with no squad on the hill');
  g.spawn('infantry', UA, hill.a.x, hill.a.y);
  expect(obj.done(g, ctx), 'not done with a squad on the hill');
});

// ================================================================== GZ-35: cars that get there, units round buildings
console.log('GZ-35 cars that get there, units round buildings');

check('GZ-35-R1', 'a car drives to a spot outside its site, not into the building', () => {
  const g = quiet();
  for (let i = 0; i < 20; i++) {
    const s = g.structs.find(x => x.civ && !x.dead)!;
    const car = g.makeUnit('civcar', -1, s.x + 300, s.y);
    car.nation = s.nation;
    car.waitT = 0;
    car.seenBy = [false, false];
    g.units.push(car);
    run(g, DT);
    const d = car.dest as Struct;
    expect(!!d, 'the car picked no site');
    expect(
      dist(car.order, d) >= d.r + 12 - 0.01,
      'the car is going ' + dist(car.order, d).toFixed(1) + ' from the middle of a building ' + d.r + ' wide'
    );
    killUnit(g, car, true);
  }
});

check('GZ-35-R5', 'a squad sent to a point straight behind a building goes round it and gets there', () => {
  const g = quiet();
  clearSquads(g, UA);
  const s = g.structs.find(x => x.team === UA && x.type === 'barracks' && !x.dead)!;
  const u = g.spawn('infantry', UA, s.x, s.y + s.r + 60);
  const goal = { x: s.x, y: s.y - s.r - 60 };
  g.apply(UA, { kind: 'move', ids: [u.id], x: goal.x, y: goal.y, formation: 'line' });
  let stalled = false;
  run(g, 30, () => {
    if ((u.stallT || 0) > 2.5) stalled = true;
  });
  expect(dist(u, goal) < 30, 'it ended ' + dist(u, goal).toFixed(0) + ' from the point behind the building');
  expect(!stalled, 'it stalled against the building');
});

// ================================================================== GZ-37: woods stop vehicles; tanks can plough through
console.log('GZ-37 woods and the plow');

/** a wood with open, dry, roadless ground straight across it, and points either side */
function acrossWood() {
  const g = quiet();
  clearSquads(g, UA);
  clearSquads(g, RU);
  const T = g.terrain;
  for (const f of T.forestPx) {
    const a = { x: f.x - f.r * 1.3 - 70, y: f.y },
      b = { x: f.x + f.r * 1.3 + 70, y: f.y };
    let clear = true;
    for (let k = 0; k <= 40 && clear; k++) {
      const x = a.x + ((b.x - a.x) * k) / 40;
      if (T.onRoadAt(x, f.y) || T.inWater(x, f.y) || T.lowGround(x, f.y, 30) || T.levelAt(x, f.y) === 2) clear = false;
      if (g.structs.some(s => !s.dead && Math.hypot(s.x - x, s.y - f.y) < s.r + 30)) clear = false;
    }
    if (clear) return { g, T, f, a, b };
  }
  throw new Error('no wood with clear ground across it');
}

check('GZ-37-R1', 'an IFV sent across a wood goes round it and gets there', () => {
  const { g, T, a, b } = acrossWood();
  const u = g.spawn('ifv', UA, a.x, a.y);
  g.apply(UA, { kind: 'move', ids: [u.id], x: b.x, y: b.y, formation: 'line' });
  let inside = false;
  run(g, 90, () => {
    if (T.forestAt(u.x, u.y) && !T.onRoadAt(u.x, u.y)) inside = true;
  });
  expect(!inside, 'the IFV drove into the wood');
  expect(dist(u, b) < 40, 'the IFV ended ' + dist(u, b).toFixed(0) + ' from the far side');
});

check('GZ-37-R2', 'a squad walks straight through a wood', () => {
  const { g, T, a, b } = acrossWood();
  const u = g.spawn('infantry', UA, a.x, a.y);
  g.apply(UA, { kind: 'move', ids: [u.id], x: b.x, y: b.y, formation: 'line' });
  let inside = false;
  run(g, 90, () => {
    if (T.forestAt(u.x, u.y)) inside = true;
  });
  expect(inside, 'the squad never entered the wood');
});

check('GZ-37-R3', 'a tank in Plow goes through a wood, at 0.55 of its speed', () => {
  const { g, T, a, b } = acrossWood();
  const u = g.spawn('tank', UA, a.x, a.y);
  g.apply(UA, { kind: 'mode', ids: [u.id], mode: 'plow' });
  expect(g.modeOf(u) === 'plow', 'the tank is in ' + g.modeOf(u));
  g.apply(UA, { kind: 'move', ids: [u.id], x: b.x, y: b.y, formation: 'line' });
  let inside = false;
  run(g, 120, () => {
    if (T.forestAt(u.x, u.y)) inside = true;
  });
  expect(inside, 'the ploughing tank did not go through the wood');
  expect(dist(u, b) < 40, 'it ended ' + dist(u, b).toFixed(0) + ' from the far side');
  // speed on open ground, Plow against Mobile
  const pace = (mode: string) => {
    const h = quiet();
    clearSquads(h, UA);
    const t = h.spawn('tank', UA, a.x - 400, a.y);
    if (mode === 'plow') h.apply(UA, { kind: 'mode', ids: [t.id], mode: 'plow' });
    t.onRoad = false;
    const x0 = t.x;
    h.apply(UA, { kind: 'move', ids: [t.id], x: t.x - 300, y: t.y, formation: 'line' });
    run(h, 3);
    return Math.abs(t.x - x0);
  };
  const ratio = pace('plow') / pace('mobile');
  expect(Math.abs(ratio - WOODS.plowSpeed) < 0.05, 'Plow covered ' + ratio.toFixed(2) + ' of the Mobile distance');
});

// ================================================================== GZ-38: the advisor's warnings
console.log('GZ-38 the advisor warnings');

check('GZ-38-R5', 'squads in the open under an enemy FPV, with no air defence, get the drone warning', () => {
  const g = quiet();
  clearSquads(g, UA);
  clearSquads(g, RU);
  const hq = hqOf(g, UA);
  const p = { x: hq.x + 300, y: hq.y - 420 };
  g.spawn('infantry', UA, p.x, p.y);
  g.spawn('infantry', UA, p.x + 30, p.y);
  const fpv = g.spawn('fpv', RU, p.x, p.y - 80);
  run(g, 0.2);
  fpv.seenBy[UA] = true;
  for (const u of g.units) if (u.team === UA && u.def.troop) u.cover = 'open';
  const tip = advise(g, UA) || '';
  expect(tip.startsWith('Enemy drones are hunting'), 'the advisor said: ' + tip);
  const aa = g.spawn('infantry', UA, p.x + 15, p.y + 20);
  aa.kit = 'aa';
  const tip2 = advise(g, UA) || '';
  expect(!tip2.startsWith('Enemy drones are hunting'), 'still warned with air defence beside them: ' + tip2);
});

check('GZ-38-R7', 'squads sent far into unseen ground get told to scout ahead', () => {
  const g = quiet();
  clearSquads(g, UA);
  clearSquads(g, RU);
  const hq = hqOf(g, UA);
  const ids = [0, 1, 2].map(i => g.spawn('infantry', UA, hq.x + i * 20, hq.y - 200).id);
  const far = hqOf(g, RU);
  g.apply(UA, { kind: 'move', ids, x: far.x, y: far.y + 400, formation: 'line' });
  run(g, 0.2);
  const tip = advise(g, UA) || '';
  expect(tip.includes('nobody of yours can see'), 'the advisor said: ' + tip);
});

// ================================================================== GZ-39: bunkers, grenades, snipers, buildings
console.log('GZ-39 bunkers in the woods, grenades, snipers, squads in buildings');

check(
  'GZ-39-R1, GZ-39-R2',
  'a drone hit on a trench in a wood does 0.12 of one in the open; a tank round the same',
  () => {
    const { g, f, a } = acrossWood();
    expect(g.terrain.coverOf(f.x, f.y) === 'forest', 'the middle of the wood is ' + g.terrain.coverOf(f.x, f.y));
    expect(g.terrain.coverOf(a.x, a.y) !== 'forest', 'the open spot is in a wood');
    const woods = g.spawn('infantry', UA, f.x, f.y),
      open = g.spawn('infantry', UA, a.x, a.y);
    const tank = g.spawn('tank', RU, a.x, a.y - 300);
    woods.cover = open.cover = 'trench';
    const hit = (u: Unit, drone: boolean, heavy: boolean) => {
      const hp = u.hp;
      applyDamage(g, u, 10, RU, drone, drone ? undefined : tank, heavy);
      const lost = hp - u.hp;
      u.hp = hp;
      return lost;
    };
    const dw = hit(woods, true, false),
      dop = hit(open, true, false);
    expect(near(dw / dop, TRENCH_IN_FOREST, 1e-9), 'woods ' + dw + ' against open ' + dop);
    expect(TRENCH_IN_FOREST <= 0.15, 'TRENCH_IN_FOREST is ' + TRENCH_IN_FOREST);
    const tw = hit(woods, false, true),
      to = hit(open, false, true);
    expect(near(tw, to, 1e-9) && tw === 10, 'a tank round did ' + tw + ' in the wood and ' + to + ' in the open');
    return 'drone ' + dw.toFixed(2) + ' against ' + dop.toFixed(2);
  }
);

check('GZ-39-R3, GZ-39-R4', 'squads carry 2 grenades; one 40 from an enemy IFV throws one', () => {
  for (const k of ['infantry', 'merc', 'dprk', 'defector'])
    expect(UNITS[k].grenades === 2, k + ' carries ' + UNITS[k].grenades);
  const { g, a, t } = range(150);
  killUnit(g, t, true);
  const ifv = g.spawn('ifv', RU, a.x, a.y - 40);
  ifv.mode = 'passive';
  ifv.hp = 1e6;
  let thrown = false;
  run(g, 1.5, () => {
    if (g.projectiles.some(p => p.grenade && p.team === UA)) thrown = true;
    a.x = ifv.x;
    a.y = ifv.y + 40;
  });
  expect(thrown, 'no grenade was thrown');
  expect(a.grenades === 1, 'grenades left: ' + a.grenades);
  expect((a.grenadeCool || 0) > 0 && GRENADE.cool === 4, 'no wait before the next: ' + a.grenadeCool);
});

check('GZ-39-R5', 'a grenade burst takes more off an IFV than a rifle volley', () => {
  const { g, a, t } = range(150);
  killUnit(g, t, true);
  const ifv = g.spawn('ifv', RU, a.x, a.y - 40);
  ifv.hp = 1e6;
  damageArea(
    g,
    ifv.x,
    ifv.y,
    GRENADE.splash,
    GRENADE.dmg,
    UA,
    null,
    GRENADE.vsStruct,
    GRENADE.vsVehicle,
    false,
    a,
    undefined,
    true,
    true
  );
  const grenade = 1e6 - ifv.hp;
  const volley = UNITS.infantry.dmg * UNITS.infantry.vsVehicle!;
  expect(grenade > volley * 3, 'grenade ' + grenade + ', volley ' + volley);
  return 'grenade ' + Math.round(grenade) + ' against ' + volley.toFixed(1);
});

check('GZ-39-R6', 'a squad by the headquarters gets a grenade back after 20 s for supplies; none with no stock', () => {
  const make = (stock: number, grenades = 0) => {
    const g = quiet();
    clearSquads(g, UA);
    const hq = hqOf(g, UA);
    const u = g.spawn('infantry', UA, hq.x + 40, hq.y - hq.r - 30);
    u.grenades = grenades;
    g.food[UA] = stock;
    return { g, u };
  };
  const full = make(300),
    same = make(300, 2);
  run(full.g, GRENADE.refill - 1);
  run(same.g, GRENADE.refill - 1);
  expect(full.u.grenades === 0, 'back too soon');
  run(full.g, 2);
  run(same.g, 2);
  expect(is(full.u.grenades ?? -1, 1), 'after ' + (GRENADE.refill + 1) + ' s: ' + full.u.grenades);
  const paid = same.g.food[UA] - full.g.food[UA];
  expect(near(paid, GRENADE.cost, 0.01), 'the stock paid ' + paid);
  const none = make(0);
  run(none.g, GRENADE.refill + 2);
  expect(none.u.grenades === 0, 'with no stock it got ' + none.u.grenades);
});

/** a spot near Ukraine's headquarters with open, level ground for 200 to the north, clear of buildings */
function openSpot(g: Game): { x: number; y: number } {
  const hq = hqOf(g, UA),
    T = g.terrain;
  for (let dy = 300; dy < 900; dy += 40)
    for (let dx = -600; dx <= 600; dx += 60) {
      const x = hq.x + dx,
        y = hq.y - dy;
      let ok = true;
      for (let k = 0; k <= 10 && ok; k++) {
        const yy = y - k * 20;
        if (T.coverOf(x, yy) !== 'open' || T.inWater(x, yy) || T.levelAt(x, yy) !== T.levelAt(x, y)) ok = false;
        if (g.structs.some(st => !st.dead && Math.hypot(st.x - x, st.y - yy) < st.r + 30)) ok = false;
      }
      if (ok) return { x, y };
    }
  throw new Error('no open ground near the headquarters');
}

/** a squad of `who` against a still enemy rifle squad `d` away, both held in place; seconds until the enemy dies */
function killTime(who: string, d: number, limit = 40): number {
  const g = quiet();
  clearSquads(g, UA);
  clearSquads(g, RU);
  const at = openSpot(g);
  const a = g.spawn(who, UA, at.x, at.y);
  const t = g.spawn('infantry', RU, a.x, a.y - d);
  t.mode = 'passive';
  const ax = a.x,
    ay = a.y;
  let s = 0;
  while (!t.dead && s < limit) {
    run(g, 0.1, () => {
      a.x = ax;
      a.y = ay;
      t.x = ax;
      t.y = ay - d;
    });
    s += 0.1;
  }
  return s;
}

check('GZ-39-R7', 'a sniper kills a squad 150 away within 15 s; a squad 60 away kills a sniper within 8 s', () => {
  expect(STRUCTS.barracks.produces!.includes('sniper'), 'the barracks does not train snipers');
  expect(UNITS.infantry.range! < 150, 'a rifle squad reaches 150');
  const sniper = killTime('sniper', 150);
  expect(sniper <= 15, 'the sniper took ' + sniper.toFixed(1) + ' s');
  const g = quiet();
  clearSquads(g, UA);
  clearSquads(g, RU);
  const at = openSpot(g);
  const sq = g.spawn('infantry', UA, at.x, at.y);
  const sn = g.spawn('sniper', RU, sq.x, sq.y - 60);
  sq.hp = 1e6;
  let s = 0;
  while (!sn.dead && s < 8) {
    run(g, 0.1, () => {
      sn.x = sq.x;
      sn.y = sq.y - 60;
    });
    s += 0.1;
  }
  expect(sn.dead, 'the sniper still lives after 8 s with ' + Math.round(sn.hp) + ' hp');
  return 'it killed the squad in ' + sniper.toFixed(1) + ' s and died in ' + s.toFixed(1) + ' s';
});

check('GZ-39-R8', 'an enemy squad does not see a sniper 120 away, and does at 70', () => {
  const seen = (d: number) => {
    const g = quiet();
    clearSquads(g, UA);
    clearSquads(g, RU);
    const at = openSpot(g);
    const sq = g.spawn('infantry', UA, at.x, at.y);
    const sn = g.spawn('sniper', RU, sq.x, sq.y - d);
    sq.mode = sn.mode = 'passive';
    sq.hp = 1e6;
    run(g, 0.5, () => {
      sn.x = sq.x;
      sn.y = sq.y - d;
    });
    expect(g.terrain.coverOf(sn.x, sn.y) !== 'forest', 'the test ground is wooded');
    return sn.seenBy[UA];
  };
  expect(!seen(120), 'seen at 120');
  expect(seen(70), 'not seen at 70');
  expect(UNITS.sniper.stealth === 90, 'stealth is ' + UNITS.sniper.stealth);
});

/** a small civilian building squads may enter, standing clear of the others, and UA squads south of it */
function shelter(n: number) {
  const g = quiet();
  clearSquads(g, UA);
  clearSquads(g, RU);
  const s = g.structs.find(
    st =>
      st.civ &&
      canHold(st) &&
      capacity(st) === GARRISON.small &&
      !g.structs.some(o => o !== st && !o.dead && dist(o, st) < st.r + o.r + 60)
  );
  if (!s) throw new Error('no free-standing small civilian building');
  const squads: Unit[] = [];
  for (let i = 0; i < n; i++) squads.push(g.spawn('infantry', UA, s.x - 30 + i * 30, s.y + s.r + 60));
  return { g, s, squads };
}

check(
  'GZ-39-R9, GZ-39-R11',
  'squads go into a small building; the third waits, an enemy is refused, those inside stay put',
  () => {
    const { g, s, squads } = shelter(3);
    g.apply(UA, { kind: 'garrison', ids: squads.map(u => u.id), targetId: s.id });
    run(g, 6);
    const inside = squads.filter(u => u.inside === s);
    expect(inside.length === GARRISON.small, inside.length + ' squads inside');
    expect(
      inside.every(u => u.cover === 'urban'),
      'cover inside is ' + inside.map(u => u.cover).join(', ')
    );
    const out = squads.find(u => !u.inside)!;
    expect(!out.entering, 'the third squad still tries to get in');
    const foe = g.spawn('infantry', RU, s.x, s.y - s.r - 140);
    foe.mode = 'passive';
    g.apply(RU, { kind: 'garrison', ids: [foe.id], targetId: s.id });
    const at = inside.map(u => [u.x, u.y]);
    run(g, 3, () => {
      foe.x = s.x;
      foe.y = s.y - s.r - 140;
    });
    expect(!foe.inside && !foe.entering, 'the enemy squad got in');
    expect(
      inside.every((u, i) => u.inside === s && u.x === at[i][0] && u.y === at[i][1]),
      'a squad inside moved when the enemy came'
    );
  }
);

check('GZ-39-R10', 'a hit on a squad inside does 0.35 of the hit, a drone hit 0.1', () => {
  const { g, s, squads } = shelter(1);
  const u = squads[0];
  g.apply(UA, { kind: 'garrison', ids: [u.id], targetId: s.id });
  run(g, 5);
  expect(u.inside === s, 'not inside');
  const hp = u.hp;
  applyDamage(g, u, 10, RU);
  const plain = hp - u.hp;
  u.hp = hp;
  applyDamage(g, u, 10, RU, true);
  const drone = hp - u.hp;
  expect(near(plain, 10 * GARRISON.take, 1e-9) && GARRISON.take === 0.35, 'a hit of 10 did ' + plain);
  expect(near(drone, 10 * GARRISON.drone, 1e-9) && GARRISON.drone === 0.1, 'a drone hit of 10 did ' + drone);
});

check(
  'GZ-39-R12, GZ-39-R13',
  'a move order and the leave command bring squads out; a building destroyed hurts them',
  () => {
    const { g, s, squads } = shelter(2);
    g.apply(UA, { kind: 'garrison', ids: squads.map(u => u.id), targetId: s.id });
    run(g, 6);
    expect(
      squads.every(u => u.inside === s),
      'not both inside'
    );
    g.apply(UA, { kind: 'move', ids: [squads[0].id], x: s.x, y: s.y + 300, formation: 'line' });
    run(g, 0.3);
    expect(!squads[0].inside, 'a move order left it inside');
    g.apply(UA, { kind: 'garrison', ids: [squads[0].id], targetId: s.id });
    run(g, 8);
    expect((squads[0].inside as Struct | null | undefined) === s, 'it did not go back in');
    g.apply(UA, { kind: 'leave', ids: [s.id] });
    expect(
      squads.every(u => !u.inside),
      'the leave command left squads inside'
    );
    g.apply(UA, { kind: 'garrison', ids: squads.map(u => u.id), targetId: s.id });
    run(g, 6);
    const hp = squads.map(u => u.hp);
    destroyStruct(g, s, RU);
    run(g, 0.2);
    expect(
      squads.every(u => !u.inside),
      'still inside a destroyed building'
    );
    expect(
      squads.every((u, i) => u.dead || u.hp < hp[i] - GARRISON.collapse * 0.5),
      'the collapse did not hurt them'
    );
  }
);

// ================================================================== GZ-40: drones for NATO, an F-16 for Ukraine
console.log('GZ-40 drones for NATO, an F-16 for Ukraine');

check('GZ-40-R1', 'an interceptor sent to NATO earns nothing on the way and 1.5 times its cost at the border', () => {
  const g = quiet();
  const edge = tradeEdge(g, UA);
  const u = g.spawn('interceptor', UA, edge.x + 300, edge.y);
  g.apply(UA, { kind: 'nato', act: 'drones', ids: [u.id] });
  run(g, 0.5);
  expect(g.natoCredit === 0 && !u.dead, 'credit ' + g.natoCredit + ' before it got there');
  let s = 0;
  while (!u.dead && s < 20) {
    run(g, 0.5);
    s += 0.5;
  }
  expect(u.dead, 'it never got to the border');
  expect(g.natoCredit === Math.round(UNITS.interceptor.cost * NATO.droneRate), 'credit ' + g.natoCredit);
  return 'arrived in ' + s + ' s';
});

check('GZ-40-R2', 'a drone technology licence adds its pay to NATO credit; another licence does not', () => {
  const g = quiet();
  g.upgrades[UA].relay = true;
  g.upgrades[UA].atKits = true;
  const funds = g.funds[UA];
  g.apply(UA, { kind: 'licence', key: 'relay' });
  expect(g.natoCredit === licenceValue('relay'), 'credit ' + g.natoCredit + ' after the relay licence');
  expect(g.funds[UA] >= funds + licenceValue('relay'), 'the licence paid no funds');
  g.apply(UA, { kind: 'licence', key: 'atKits' });
  expect(g.natoCredit === licenceValue('relay'), 'credit ' + g.natoCredit + ' after the kits licence');
});

check('GZ-40-R3', 'a lot of supplies sent to NATO leaves the stock and earns 90 credit when the truck arrives', () => {
  const g = quiet();
  g.food[UA] = 300;
  g.apply(UA, { kind: 'nato', act: 'supplies' });
  expect(is(g.food[UA], 300 - TRADE.lot), 'stock ' + g.food[UA]);
  const truck = g.units.find(u => u.cargo === 'nato');
  expect(truck, 'no truck left');
  expect(g.natoCredit === 0, 'credit before the truck arrived');
  let s = 0;
  while (!truck.dead && s < 400) {
    run(g, 1);
    s++;
  }
  expect(g.natoCredit === NATO.supplyCredit, 'credit ' + g.natoCredit + ' after ' + s + ' s');
  expect(g.tradeTotal[UA] === 0, 'it was paid as a sale');
});

check('GZ-40-R4, GZ-40-R5', 'an F-16 needs 450 credit and 50% support, one at a time, and only for Ukraine', () => {
  const g = quiet();
  const f16s = () => g.units.filter(u => !u.dead && u.type === 'f16').length;
  g.natoCredit = NATO.f16Credit - 1;
  g.apply(UA, { kind: 'nato', act: 'f16' });
  expect(f16s() === 0, 'sent with 599 credit');
  g.natoCredit = NATO.f16Credit;
  g.support = 40;
  g.apply(UA, { kind: 'nato', act: 'f16' });
  expect(f16s() === 0, 'sent with support at 40');
  g.apply(RU, { kind: 'nato', act: 'f16' });
  expect(f16s() === 0, 'sent to Russia');
  g.support = 80;
  g.apply(UA, { kind: 'nato', act: 'f16' });
  expect(f16s() === 1 && g.natoCredit === 0, f16s() + ' jets, credit ' + g.natoCredit);
  const jet = g.units.find(u => u.type === 'f16')!;
  expect(dist(jet, tradeEdge(g, UA)) < 5, 'it did not come from the western border');
  g.natoCredit = NATO.f16Credit;
  g.apply(UA, { kind: 'nato', act: 'f16' });
  expect(f16s() === 1, 'a second one came');
});

/** seconds `who` of Ukraine takes to bring down a Geran held 150 away */
function geranDown(who: string): number {
  const g = quiet();
  clearSquads(g, UA);
  const at = openSpot(g);
  if (who === 'interceptor') g.spawn('infantry', UA, at.x, at.y + 40);
  const u = g.spawn(who, UA, at.x, at.y);
  const ger = g.spawn('geran', RU, at.x, at.y - 150);
  let s = 0;
  while (!ger.dead && s < 60) {
    run(g, 0.1, () => {
      ger.x = at.x;
      ger.y = at.y - 150;
      ger.target = null;
      u.x = at.x;
      u.y = at.y;
    });
    s += 0.1;
  }
  return s;
}

check('GZ-40-R6', 'an F-16 brings down a Geran sooner than an interceptor', () => {
  const jet = geranDown('f16'),
    quad = geranDown('interceptor');
  expect(jet < 60, 'the F-16 never brought it down');
  expect(jet < quad, 'F-16 ' + jet.toFixed(1) + ' s, interceptor ' + quad.toFixed(1) + ' s');
  return 'F-16 ' + jet.toFixed(1) + ' s, interceptor ' + (quad >= 60 ? 'never' : quad.toFixed(1) + ' s');
});

check('GZ-40-R7', 'an F-16 with no missiles flies home, rearms out of sight, and comes back to its patrol', () => {
  const g = quiet();
  g.natoCredit = NATO.f16Credit;
  g.apply(UA, { kind: 'nato', act: 'f16' });
  const jet = g.units.find(u => u.type === 'f16')!;
  run(g, 4);
  const station = { ...jet.station! };
  jet.missiles = 0;
  let s = 0;
  while (!jet.away && s < 30) {
    run(g, 0.5);
    s += 0.5;
  }
  expect(jet.away, 'it never got home');
  run(g, 1);
  const hp = jet.hp;
  applyDamage(g, jet, 50, RU);
  expect(
    !jet.seenBy[RU] && jet.hp === hp,
    'rearming it is seen (' + jet.seenBy[RU] + ') or hurt (' + (hp - jet.hp) + ')'
  );
  run(g, UNITS.f16.rearm!);
  expect(
    !jet.away && jet.missiles === UNITS.f16.missiles,
    'after rearming: away ' + jet.away + ', missiles ' + jet.missiles
  );
  expect(
    jet.order.kind === 'move' && near(jet.order.x, station.x, 1) && near(jet.order.y, station.y, 1),
    'it is not heading back to its patrol'
  );
});

check('GZ-40-R8', 'an F-16 shot down costs 8 support', () => {
  const g = quiet();
  g.natoCredit = NATO.f16Credit;
  g.apply(UA, { kind: 'nato', act: 'f16' });
  const jet = g.units.find(u => u.type === 'f16')!;
  const before = g.support;
  killUnit(g, jet, false, RU);
  expect(near(g.support, before - NATO.lossSupport, 1e-9), 'support ' + before + ' became ' + g.support);
});

// ================================================================== GZ-41: battle graphics and sound
console.log('GZ-41 battle graphics and sound');

check('GZ-41-R1', "a rifle squad's and a tank's shots leave tracers labelled with their type", () => {
  const { g, a, t } = range(60);
  t.hp = 1e6;
  // the tank well away from the squad, with its own target, so it does not hold fire for fear of hitting friends
  const tank = g.spawn('tank', UA, a.x + 400, a.y);
  const foe = g.spawn('ifv', RU, tank.x, tank.y - 150);
  foe.hp = 1e6;
  foe.mode = 'passive';
  const seen = new Set<string>();
  run(g, 4, () => {
    for (const e of g.effects) if (e.kind === 'tracer' && e.src) seen.add(e.src);
  });
  expect(seen.has('infantry') && seen.has('tank'), 'tracers came from ' + [...seen].join(', '));
  void tank;
});

check(
  'GZ-41-R9',
  'a tank dies in a bigger blast than an IFV, a truck, an FPV and a squad, and a squad leaves no crater',
  () => {
    const { g, a } = range(60);
    const sizes: Record<string, number> = {};
    let craters = 0;
    ['tank', 'ifv', 'truck', 'fpv', 'infantry'].forEach((type, i) => {
      const u = g.spawn(type, RU, a.x + 200 + i * 120, a.y + 300);
      g.effects = [];
      g.scorches = [];
      killUnit(g, u, false, UA);
      const b = g.effects.find(e => e.kind === 'boom' && e.src === type && e.death);
      sizes[type] = b ? (b.r ?? -1) : -1;
      if (type === 'infantry') craters = g.scorches.length;
    });
    const order =
      sizes.tank > sizes.ifv && sizes.ifv > sizes.truck && sizes.truck > sizes.fpv && sizes.fpv > sizes.infantry;
    expect(
      order && sizes.infantry === 0 && craters === 0,
      'death blasts ' + JSON.stringify(sizes) + ', squad craters ' + craters
    );
  }
);

// ================================================================== GZ-46: Grey Zone for the public
console.log('GZ-46 Grey Zone for the public');

const clientDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = (rel: string) => readFileSync(join(clientDir, rel), 'utf8');

/** a stand-in for the browser's localStorage, so the coach and the achievements can keep their counts here */
const memStore = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  writable: true,
  value: {
    getItem: (k: string) => (memStore.has(k) ? memStore.get(k)! : null),
    setItem: (k: string, v: string) => void memStore.set(k, String(v)),
    removeItem: (k: string) => void memStore.delete(k),
    clear: () => memStore.clear(),
  },
});

check(
  'GZ-46-R1',
  'the pages, the tab and the desktop app say Grey Zone, Drone war in Ukraine; the old name is gone',
  () => {
    const pages = ['index.html', 'src/App.vue', 'src/views/HomeView.vue', 'src/views/LoginView.vue'];
    for (const p of pages) {
      const s = source(p);
      expect(/Grey (<span>)?Zone/.test(s), p + ' does not say Grey Zone');
      expect(/Drone war in Ukraine/.test(s), p + ' does not say Drone war in Ukraine');
      expect(!/Slava <span>Ukraine|Drone Wars|Slava Ukraine:/.test(s), p + ' still has the old name');
    }
    const desk = JSON.parse(source('../desktop/package.json'));
    expect(desk.productName === 'Grey Zone' && desk.build.productName === 'Grey Zone', 'desktop: ' + desk.productName);
  }
);

check('GZ-46-R2', 'Quick battle asks for Ukraine, Normal and the short battle start', () => {
  const s = source('src/views/HomeView.vue');
  expect(
    /QUICK_BATTLE = \{ side: 0, diff: 0\.7, start: 'quick'/.test(s),
    'the Quick battle query is not Ukraine, Normal, short'
  );
  expect(/query: QUICK_BATTLE[\s\S]{0,400}Quick battle/.test(s), 'no Quick battle button uses it');
  expect(!!STARTS.quick, 'no short battle start');
});

check(
  'GZ-46-R3',
  'a short battle gives 500 more funds and ends after 90 s of every town held; a standard one does not',
  () => {
    const std = quiet(),
      q = quiet({ start: 'quick' });
    expect(QUICK.funds === 500 && QUICK.holdToWin === 90, 'QUICK is ' + JSON.stringify(QUICK));
    for (const T of [UA, RU])
      expect(near(q.funds[T] - std.funds[T], 500, 1e-9), 'side ' + T + ' got ' + (q.funds[T] - std.funds[T]) + ' more');
    for (const g of [std, q]) {
      clearSquads(g, UA);
      clearSquads(g, RU);
      for (const d of g.depots) {
        d.owner = UA;
        d.cap = 0;
        d.capTeam = -1;
      }
    }
    run(q, 89);
    expect(!q.gameOver, 'the short battle ended before 90 s');
    run(q, 1.5);
    expect(q.gameOver && q.winner === UA, 'short battle over: ' + q.gameOver + ', winner ' + q.winner);
    run(std, 91);
    expect(!std.gameOver, 'a standard game ended after 91 s');
  }
);

check('GZ-46-R4', 'a new player is sent to the first level, a Ukrainian level, from both pages', () => {
  expect(LEVEL_ONE === LEVELS[0].id && LEVELS[0].side === UA, 'the first level is ' + LEVEL_ONE);
  expect(/isNewPlayer\(\)/.test(source('src/views/HomeView.vue')), 'the home page does not ask');
  expect(/LEVEL_ONE/.test(source('src/views/LoginView.vue')), 'the sign-in page does not send them there');
});

const allNotesSeen = () =>
  localStorage.setItem('greyzone.notes', JSON.stringify(Object.fromEntries(FIELD_NOTES.map(n => [n.id, 1]))));
/** call the coach every half second up to `seconds`, returning the first card */
function coachRun(c: Coach, g: Game, v: CoachView, seconds: number): CoachCard | null {
  for (let t = 0; t < seconds; t += 0.5) {
    const card = c.check(g, v, 0.5);
    if (card) return card;
  }
  return null;
}

check(
  'GZ-46-R5',
  'the selecting hint after 10 s with nothing selected, then orders; selecting in 3 battles only',
  () => {
    memStore.clear();
    allNotesSeen();
    const g = quiet();
    const v: CoachView = { team: UA, selection: [] };
    const c = new Coach(() => true);
    const first = coachRun(c, g, v, 9.5);
    expect(!first, 'a card before 10 s: ' + first?.id);
    const sel = coachRun(c, g, v, 2);
    expect(sel?.id === 'select', 'after 10 s: ' + sel?.id);
    expect(!c.check(g, v, 0.5), 'a second card while one is shown');
    c.dismiss();
    v.selection = [g.units.find(u => u.team === UA && u.def.troop)!];
    const order = coachRun(c, g, v, 20);
    expect(order?.id === 'order', 'with a squad selected: ' + order?.id);
    for (let battle = 2; battle <= 4; battle++) {
      const cc = new Coach(() => true);
      const card = coachRun(cc, quiet(), { team: UA, selection: [] }, 15);
      if (battle <= 3) expect(card?.id === 'select', 'battle ' + battle + ': ' + card?.id);
      else expect(!card, 'battle 4 still showed ' + card?.id);
    }
    expect(
      JSON.parse(localStorage.getItem('greyzone.hints')!).select === 3,
      'count ' + localStorage.getItem('greyzone.hints')
    );
    expect(HINTS.find(h => h.id === 'spotting')!.max === 2, 'spotting is not limited to 2');
    expect(!coachRun(new Coach(() => false), quiet(), { team: UA, selection: [] }, 15), 'a card with hints off');
  }
);

check('GZ-46-R6', 'a field note for a fielded FPV comes once and never again', () => {
  memStore.clear();
  localStorage.setItem('greyzone.hints', JSON.stringify(Object.fromEntries(HINTS.map(h => [h.id, h.max]))));
  const g = quiet();
  const hq = hqOf(g, UA);
  g.spawn('fpv', UA, hq.x, hq.y - 120);
  const card = coachRun(new Coach(() => true), g, { team: UA, selection: [] }, 6);
  expect(card?.kind === 'note' && card.id === 'fpv', 'the first card was ' + card?.kind + ' ' + card?.id);
  const again = new Coach(() => true);
  let fpv = false;
  for (let t = 0; t < 120; t += 0.5) {
    const cd = again.check(g, { team: UA, selection: [] }, 0.5);
    if (cd?.id === 'fpv') fpv = true;
    if (cd) again.dismiss();
  }
  expect(!fpv, 'the FPV note came again in the next battle');
});

check(
  'GZ-46-R7, GZ-46-R8',
  'the manual and About list every note, About its sources and civilians; notes are short and real',
  () => {
    expect(/FIELD_NOTES/.test(source('src/components/game/ManualPanel.vue')), 'the manual does not list the notes');
    const about = source('src/views/AboutView.vue');
    expect(/FIELD_NOTES/.test(about) && /ABOUT_SOURCES/.test(about), 'About does not list the notes and sources');
    expect(/<h2>Civilians<\/h2>/.test(about), 'About has no note on civilians');
    expect(ABOUT_SOURCES.length >= 5 && ABOUT_SOURCES.every(s => s.url.startsWith('https://')), 'sources');
    for (const n of FIELD_NOTES) {
      const sentences = (n.text.match(/[.!?]["”]?(\s|$)/g) || []).length;
      expect(sentences >= 1 && sentences <= 2, n.id + ' has ' + sentences + ' sentences');
      for (const s of n.structs || []) expect(!!STRUCTS[s], n.id + ' names a building that does not exist: ' + s);
    }
    expect(unknownNoteUnits().length === 0, 'unknown units: ' + unknownNoteUnits().join(', '));
    return FIELD_NOTES.length + ' notes, ' + ABOUT_SOURCES.length + ' sources';
  }
);

check('GZ-46-R9', 'a tank killed by a grenade counts for the thrower; one killed by rifle fire does not', () => {
  const { g, a, t } = range(150);
  killUnit(g, t, true);
  const tank = g.spawn('tank', RU, a.x, a.y - 40);
  tank.mode = 'passive';
  tank.hp = GRENADE.dmg * GRENADE.vsVehicle * 0.6;
  throwGrenade(g, a, tank);
  // the squad steps out of rifle range while the grenade flies, so only the grenade can kill the tank
  a.y += 600;
  run(g, 2);
  expect(tank.dead, 'the tank survived the grenade');
  expect(g.stats.grenadeTanks[UA] === 1 && !g.grenadeBlast, 'counted ' + g.stats.grenadeTanks[UA]);
  const other = g.spawn('tank', RU, a.x + 60, a.y - 60);
  other.hp = 1;
  applyDamage(g, other, 50, UA, false, a);
  expect(other.dead && g.stats.grenadeTanks[UA] === 1, 'rifle fire counted: ' + g.stats.grenadeTanks[UA]);
});

check('GZ-46-R10', 'a kill by a squad inside a building counts for its side; one outside does not', () => {
  const { g, a, t } = range(150);
  a.inside = g.structs.find(s => s.team === UA && canHold(s))!;
  killUnit(g, t, false, UA, a);
  expect(g.stats.garrisonKills[UA] === 1, 'counted ' + g.stats.garrisonKills[UA]);
  a.inside = null;
  killUnit(g, g.spawn('infantry', RU, a.x, a.y - 200), false, UA, a);
  expect(is(g.stats.garrisonKills[UA], 1), 'a kill from outside counted: ' + g.stats.garrisonKills[UA]);
});

check('GZ-46-R11', 'an F-16 sent by NATO is counted', () => {
  const g = quiet();
  g.natoCredit = NATO.f16Credit;
  g.support = 80;
  expect(g.stats.f16s[UA] === 0, 'counted before');
  g.apply(UA, { kind: 'nato', act: 'f16' });
  expect(is(g.stats.f16s[UA], 1), 'counted ' + g.stats.f16s[UA]);
});

check(
  'GZ-46-R12, GZ-46-R13, GZ-46-R15',
  'achievements are stored once and passed to Steam by name; none is about civilians',
  () => {
    memStore.clear();
    const told: string[] = [];
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: { steam: { isRunning: () => true, activate: (n: string) => told.push(n) > 0 } },
    });
    try {
      expect(
        ACHIEVEMENTS.map(x => x.id).join() === 'firstWin,firstLevel,f16,grenadeTank,buildingHeld,bothSides',
        'achievements: ' + ACHIEVEMENTS.map(x => x.id).join()
      );
      expect(
        ACHIEVEMENTS.every(x => !/civil/i.test(x.title + x.text)),
        'an achievement is about civilians'
      );
      const g = quiet();
      g.stats.f16s[UA] = 1;
      g.stats.garrisonKills[UA] = BUILDING_HELD_KILLS - 1;
      expect(checkDuring(g, UA).join() === 'f16', 'first look');
      expect(told.join() === 'ACH_F16', 'Steam was told ' + told.join());
      expect(checkDuring(g, UA).length === 0 && told.length === 1, 'earned twice');
      g.stats.garrisonKills[UA] = BUILDING_HELD_KILLS;
      expect(checkDuring(g, UA).join() === 'buildingHeld', 'five kills from buildings');
      const end = checkEnd(g, UA, true, LEVEL_ONE);
      expect(end.includes('firstWin') && end.includes('firstLevel') && !end.includes('bothSides'), 'won: ' + end);
      expect(checkEnd(quiet(), RU, false).join() === 'bothSides', 'both sides');
      expect(Object.keys(earned()).length === 5, 'stored ' + Object.keys(earned()).join());
    } finally {
      delete (globalThis as { window?: unknown }).window;
    }
  }
);

check(
  'GZ-46-R14, GZ-46-R15',
  'the highlights end with the cost for either side, and only the cost names civilians',
  () => {
    const g = quiet();
    g.stats.f16s[UA] = 1;
    g.stats.grenadeTanks[UA] = 2;
    g.civ.lost[0] = 3;
    for (const T of [UA, RU]) {
      const h = highlights(g, T);
      expect(h.length >= 1 && h[h.length - 1].startsWith('The cost: '), 'side ' + T + ' ends with ' + h[h.length - 1]);
      expect(/3 Ukrainian civilian sites/.test(h[h.length - 1]), 'the cost line: ' + h[h.length - 1]);
      expect(
        h.slice(0, -1).every(l => !/civil/i.test(l)),
        'a highlight about civilians'
      );
    }
    const ua = highlights(g, UA);
    expect(
      ua.some(l => /F-16/.test(l)) && ua.some(l => /2 enemy tanks stopped by hand grenades/.test(l)),
      ua.join(' | ')
    );
  }
);

check('GZ-46-R17', 'the colourblind colours are sky blue and orange, and the same game plays out the same', () => {
  const play = () => {
    const g = new Game({ seed: 4242, bots: [true, true], difficulty: 0.7, map: 'kharkiv' });
    run(g, 60);
    return JSON.stringify([g.stats, g.funds, g.units.map(u => [u.type, Math.round(u.x), Math.round(u.y), u.hp])]);
  };
  const before = play();
  setPalette('colourblind');
  try {
    expect(
      TEAMS[UA].color === '#56b4e9' && TEAMS[RU].color === '#e69f00',
      'colours ' + TEAMS[UA].color + ' ' + TEAMS[RU].color
    );
    expect(play() === before, 'the game played out differently with the colourblind colours');
  } finally {
    setPalette('standard');
  }
  const back: string[] = [TEAMS[UA].color, TEAMS[RU].color];
  expect(back.join() === '#3a86ff,#c1121f', 'the standard colours did not come back: ' + back.join());
});

// ================================================================== GZ-42: graphics on the graphics card
console.log('GZ-42 graphics on the graphics card');

check('GZ-42-R2', 'with no WebGL2 the page draws on the 2D canvas alone', () => {
  const was = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = { createElement: () => ({ getContext: () => null }) };
  try {
    const f = GpuFrame.create({} as HTMLCanvasElement, {} as never, {} as never);
    expect(f === null, 'a graphics card frame was made without WebGL2');
  } finally {
    (globalThis as { document?: unknown }).document = was;
  }
});

check(
  'GZ-42-R3',
  'the sun rises in the east, stands south at noon and sets in the west; shadows are long low and short high',
  () => {
    const at = (p: number): Sun => ({ ...sunAt(p, { ...sunAt(0) }) });
    const dawn = at(NIGHT_FROM * 0.05),
      noon = at(NIGHT_FROM * 0.5),
      dusk = at(NIGHT_FROM * 0.95),
      night = at(NIGHT_FROM + 60);
    // shadows fall away from the sun: west (dx < 0) in the morning, north (dy < 0) at noon, east in the evening
    expect(dawn.dx < -0.5 && dusk.dx > 0.5, 'dawn shadow ' + dawn.dx.toFixed(2) + ', dusk ' + dusk.dx.toFixed(2));
    expect(noon.dy < -0.9 && Math.abs(noon.dx) < 0.05, 'noon shadow ' + noon.dx.toFixed(2) + ', ' + noon.dy.toFixed(2));
    expect(
      dawn.len > noon.len * 2 && dusk.len > noon.len * 2,
      'lengths ' + [dawn.len, noon.len, dusk.len].map(x => x.toFixed(2))
    );
    // warm gold low in the sky, white at noon, a cool moon at night
    expect(
      dawn.b < 0.7 && noon.b > 0.9 && noon.g > 0.95,
      'colours dawn ' + dawn.b.toFixed(2) + ', noon ' + noon.b.toFixed(2)
    );
    expect(
      night.night > 0.95 && night.b > night.r && noon.night === 0,
      'night ' + night.night + ', noon ' + noon.night
    );
    // the whole cycle repeats
    const again = at(NIGHT_FROM * 0.5 + DAY_CYCLE);
    expect(near(again.dx, noon.dx, 1e-9) && near(again.len, noon.len, 1e-9), 'the next day differs');
    return 'shadow length ' + dawn.len.toFixed(2) + ' at dawn, ' + noon.len.toFixed(2) + ' at noon';
  }
);

check(
  'GZ-42-R7',
  'the drone camera: thermal or night vision after dark by the thermal upgrade, daylight by day',
  () => {
    expect(pickCamera('auto', true, false) === 'plain' && pickCamera('auto', false, false) === 'plain', 'auto by day');
    expect(pickCamera('auto', true, true) === 'thermal', 'auto at night with thermal');
    expect(pickCamera('auto', false, true) === 'night', 'auto at night without thermal');
    expect(
      pickCamera('thermal', false, true) === 'night' && pickCamera('thermal', false, false) === 'plain',
      'thermal without the upgrade'
    );
    expect(
      pickCamera('night', false, false) === 'night' && pickCamera('plain', true, true) === 'plain',
      'a chosen look'
    );
  }
);

check('GZ-42-R8', "the drone's video breaks up near an enemy jammer and at the edge of the operator's reach", () => {
  const g = quiet();
  clearSquads(g, UA);
  clearSquads(g, RU);
  const hq = hqOf(g, UA);
  const op = g.spawn('infantry', UA, hq.x + 200, hq.y - 300);
  const d = g.spawn('mavic', UA, op.x, op.y - 40);
  g.linkDrone(d, op);
  const clear = videoNoise(g, d);
  d.y = op.y - g.linkRange(d) * 0.95;
  const edge = videoNoise(g, d);
  d.y = op.y - 40;
  const jam = g.spawn('jammer', RU, d.x + UNITS.jammer.jam! * 0.5, d.y);
  const jammed = videoNoise(g, d);
  jam.dead = true;
  expect(clear === 0, 'noise close to the operator ' + clear);
  expect(edge > 0.6, 'noise at 95% of the reach ' + edge.toFixed(2));
  expect(jammed > 0.5, 'noise at half the jamming radius ' + jammed.toFixed(2));
  const fpv = g.spawn('fpv', UA, op.x, op.y - 40);
  g.linkDrone(fpv, op);
  expect(videoNoise(g, fpv) >= 0.05, 'an FPV picture has no snow');
  return 'edge ' + edge.toFixed(2) + ', jammer ' + jammed.toFixed(2);
});

check(
  'GZ-42-R9',
  'particles stay under the cap, the graphics card gets more sparks, and pack writes them for it',
  () => {
    const few = new Particles(),
      many = new Particles();
    few.cap = many.cap = 100000;
    many.more = 3;
    for (let i = 0; i < 20; i++) {
      few.boom(1000 + i, 1000, 30);
      many.boom(1000 + i, 1000, 30);
    }
    expect(many.size > few.size * 1.5, 'sparks ' + few.size + ' and ' + many.size);
    const capped = new Particles();
    capped.cap = 200;
    for (let i = 0; i < 100; i++) capped.boom(1000, 1000 + i, 40);
    expect(capped.size <= 200, capped.size + ' particles over a cap of 200');
    const buf = new Float32Array(many.size * PART_STRIDE);
    many.update(16);
    const soft = many.pack(buf, 0, 'smoke', 0, 0, 5000, 5000),
      a = soft + many.pack(buf, soft, 'solid', 0, 0, 5000, 5000),
      b = many.pack(buf, a, 'glow', 0, 0, 5000, 5000);
    expect(a > 0 && b > 0 && a + b <= many.size, 'packed ' + a + ' laid over and ' + b + ' glowing of ' + many.size);
    expect(buf[0] > 900 && buf[3] >= 0 && buf[3] <= 1, 'first particle ' + Array.from(buf.slice(0, 8)).join(','));
    const none = many.pack(buf, 0, 'smoke', -900, -900, -800, -800) + many.pack(buf, 0, 'solid', -900, -900, -800, -800);
    expect(none === 0, none + ' particles packed outside the view');
    return few.size + ' particles on the 2D canvas, ' + many.size + ' on the graphics card';
  }
);

check(
  'GZ-42-R11',
  'the drawing code, the graphics card folder included, uses no Math.random and not the game dice',
  () => {
    const root = join(dirname(fileURLToPath(import.meta.url)), '../src/game/render');
    const walk = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap(e =>
        e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]
      );
    const files = walk(root);
    expect(
      files.some(f => /gpu[\\/]frame\.ts$/.test(f)),
      'render/gpu/ was not walked'
    );
    const bad = files.filter(f => /Math\.random\(|\bg\.rng\b/.test(readFileSync(f, 'utf8')));
    expect(!bad.length, 'random in ' + bad.join(', '));
    return files.length + ' files';
  }
);

// ================================================================== GZ-45: cutscenes, god rays and lightning
console.log('GZ-45 cutscenes, god rays and lightning');

/** a bare camera for the director, 1600 by 900 pixels */
function cineView() {
  return { cam: { x: 0, y: 0, z: ZOOM.base }, vw: 1600, vh: 900 } as unknown as View;
}
const camCentre = (v: View) => ({ x: v.cam.x + v.vw / (2 * v.cam.z), y: v.cam.y + v.vh / (2 * v.cam.z), z: v.cam.z });

check(
  'GZ-45-R1',
  'the opening starts above the clouds and the director brings the camera down to the first briefing point',
  () => {
    const first = { x: 2400, y: 1800 };
    const shots = descent(first, 'Kharkiv', 'Ukraine · briefing');
    expect(
      shots[0].how === 'cut' && shots[0].fromZ === 0.25 && shots[0].clouds?.[0] === 1,
      'the first shot is not above the clouds'
    );
    expect(shots[shots.length - 1].clouds?.[1] === 0, 'the clouds do not clear by the end of the descent');
    const v = cineView(),
      d = new Director(v, () => {});
    d.play(shots);
    d.step(0);
    expect(near(v.cam.z, 0.25, 1e-6), 'the descent starts at zoom ' + v.cam.z.toFixed(2));
    for (let t = 0; t < 7; t += 1 / 60) d.step(1 / 60);
    const c = camCentre(v);
    expect(
      near(c.x, first.x, 1) && near(c.y, first.y, 1) && near(c.z, 0.95 * ZOOM.base, 0.01),
      'the descent ends at ' + JSON.stringify(c)
    );
    // the briefing's last word: settle on the headquarters at zoom 1, then nothing shows
    const home = { x: 3000, y: 2500 };
    d.play([settle(home)]);
    for (let t = 0; t < 4; t += 1 / 60) d.step(1 / 60);
    const h = camCentre(v);
    expect(
      near(h.x, home.x, 1) && near(h.y, home.y, 1) && near(h.z, ZOOM.base, 1e-6),
      'the settle ends at ' + JSON.stringify(h)
    );
    expect(d.idle && !d.busy && CINEMA.bars < 0.02 && CINEMA.timeScale > 0.99, 'the look stays on after the settle');
    return 'zoom 0.25 to ' + c.z.toFixed(2) + ' over the descent, then 1 on the headquarters';
  }
);

check(
  'GZ-45-R2, GZ-45-R3',
  'moments: the first town once, an enemy jet only once seen, the headquarters badly hit',
  () => {
    const g = quiet();
    const m = new Moments();
    expect(m.scan(g, UA) === null, 'the first look played a moment');
    const towns = g.depots.filter(d => !d.isRes);
    const a = towns.find(d => d.owner !== UA)!,
      b = towns.find(d => d !== a && d.owner !== UA)!;
    a.owner = UA;
    const first = m.scan(g, UA);
    expect(
      first?.key === 'town' && first.shots.some(s => s.caption === a.name + ' taken'),
      'the first town: ' + JSON.stringify(first?.key)
    );
    b.owner = UA;
    expect(m.scan(g, UA) === null, 'a second town played a moment too');
    // an enemy F-16 that nobody has seen plays nothing; once seen, it does
    const jet = g.spawn('f16', RU, 3000, 3000);
    jet.seenBy[UA] = false;
    expect(m.scan(g, UA)?.key !== 'f16', 'an unseen enemy jet played a moment');
    jet.seenBy[UA] = true;
    const seen = m.scan(g, UA);
    expect(
      seen?.key === 'f16' && seen.shots[0].caption === 'Enemy F-16 sighted',
      'the seen jet: ' + JSON.stringify(seen?.key)
    );
    jet.dead = true;
    const hq = g.hq(UA)!;
    hq.hp = hq.def.hp * 0.55;
    const hit = m.scan(g, UA);
    expect(hit?.key === 'hq' && hit.shots[0].grade === 2, 'the headquarters: ' + JSON.stringify(hit?.key));
    expect(m.scan(g, UA) === null, 'the headquarters played twice');
    return 'town, F-16 and headquarters moments, each once';
  }
);

check('GZ-45-R4, GZ-45-R10', 'slow motion runs fewer steps, each unchanged: the same state step for step', () => {
  const opts: Partial<GameOptions> = { bots: [true, true], passive: false, noGerans: false, seed: 7 };
  const full = new LocalSession(quiet(opts), UA),
    slow = new LocalSession(quiet(opts), UA);
  const frame = 1 / 60;
  const N = 600;
  let frames = 0;
  while (full.tickN < N) full.advance(frame);
  while (slow.tickN < N) {
    // a moment every few seconds: the speed eases down to 0.3 and back, as the director does
    slow.speed = Math.floor(frames / 90) % 2 ? 0.3 : 1;
    slow.advance(frame);
    frames++;
    if (slow.tickN > N) break;
  }
  expect(slow.tickN === N && full.tickN === N, 'ticks ' + full.tickN + ' and ' + slow.tickN);
  expect(full.game.hash() === slow.game.hash(), 'the slowed battle differs after ' + N + ' steps');
  return N + ' steps alike, the slowed one over ' + frames + ' frames';
});

check('GZ-45-R5', 'after a moment the camera eases back to where the player had it and the look goes away', () => {
  const v = cineView(),
    d = new Director(v, () => {});
  v.cam.x = 500;
  v.cam.y = 700;
  const before = camCentre(v);
  let ended = false;
  d.play([{ at: { x: 4000, y: 4000 }, z: 1.6, dur: 3, slow: 0.3, focus: 0.7, grade: 1, caption: 'Test', sub: '' }], {
    returnHome: true,
    onEnd: () => (ended = true),
  });
  for (let t = 0; t < 1; t += 1 / 60) d.step(1 / 60);
  expect(
    CINEMA.timeScale < 0.5 && CINEMA.bars > 0.8,
    'the moment is not slowed or framed: ' + CINEMA.timeScale.toFixed(2)
  );
  d.stop();
  expect(ended, 'stopping did not end the moment');
  for (let t = 0; t < 3; t += 1 / 60) d.step(1 / 60);
  const after = camCentre(v);
  expect(
    near(after.x, before.x, 1) && near(after.y, before.y, 1) && near(after.z, ZOOM.base, 0.01),
    'the camera ended at ' + JSON.stringify(after)
  );
  expect(d.idle && CINEMA.timeScale > 0.99 && CINEMA.focus < 0.02, 'the look is still on');
});

check('GZ-45-R8', 'lightning: the same for the same clock, a few strikes a minute, each short, thunder after', () => {
  const strikes = new Map<number, { start: number; end: number; thunder: number }>();
  let peak = 0;
  for (let t = 0; t < 600; t += 1 / 60) {
    const s = lightningAt(t);
    peak = Math.max(peak, s.flash);
    if (s.id < 0) continue;
    const k = strikes.get(s.id);
    if (k) k.end = t;
    else strikes.set(s.id, { start: t, end: t, thunder: s.thunderIn });
  }
  const perMin = strikes.size / 10;
  expect(perMin >= 3 && perMin <= 9, perMin.toFixed(1) + ' strikes a minute');
  expect(peak <= 1 && peak > 0.5, 'brightest flash ' + peak.toFixed(2));
  for (const k of strikes.values()) {
    expect(k.end - k.start < 1, 'a strike lasted ' + (k.end - k.start).toFixed(2) + ' s');
    expect(k.thunder >= 0.6 && k.thunder <= 3.2, 'thunder after ' + k.thunder.toFixed(2) + ' s');
  }
  const t0 = [...strikes.values()][0].start + 0.2;
  const a = { ...lightningAt(t0) },
    b = { ...lightningAt(t0) };
  expect(JSON.stringify(a) === JSON.stringify(b), 'the same clock gave two flashes');
  return strikes.size + ' strikes in 10 minutes';
});

// ================================================================== GZ-43: the Front mode's doctrine draft
console.log('GZ-43 the Front mode: doctrine draft');

/** a Front game with nobody at the controls */
const frontGame = (opts: Partial<GameOptions> = {}) => quiet({ start: 'front', ...opts });
const lastNotice = (g: Game, team: number) => [...g.notices].reverse().find(n => n.team === team)?.text || '';

check('GZ-43-R1', 'the Front start is lean: no artillery depot, no air defence, rifles only', () => {
  const g = frontGame();
  for (const T of [UA, RU]) {
    const has = (type: string) => g.structs.filter(s => s.team === T && s.type === type && !s.dead).length;
    expect(!has('artyDepot'), 'an artillery depot at the start');
    expect(
      has('hq') === 1 && has('barracks') === 1 && has('droneWorks') === 1 && has('armorPlant') === 1,
      'a factory is missing'
    );
    expect(has('radar') === 2, has('radar') + ' radars');
    expect(!g.units.some(u => u.team === T && (u.type === 'aa' || u.kit === 'aa')), 'air defence at the start');
    expect(
      g.units.some(u => u.team === T && u.type === 'ifv'),
      'no IFV'
    );
  }
  return g.units.filter(u => u.team === UA && u.def.troop).length + ' Ukrainian squads';
});

check('GZ-43-R2', 'a locked unit, building or strike is refused and the notice names its card', () => {
  const g = frontGame();
  const plant = g.structs.find(s => s.team === UA && s.type === 'armorPlant')!,
    barracks = g.structs.find(s => s.team === UA && s.type === 'barracks')!;
  g.funds[UA] = 5000;
  g.apply(UA, { kind: 'enqueue', facId: plant.id, type: 'tank' });
  expect(!plant.queue.includes('tank'), 'a tank was queued without Armour fist');
  expect(lastNotice(g, UA).includes('Armour fist'), 'the notice: ' + lastNotice(g, UA));
  const hq = hqOf(g, UA);
  g.apply(UA, { kind: 'place', type: 'artyDepot', x: hq.x + 150, y: hq.y + 150 });
  expect(!g.structs.some(s => s.team === UA && s.type === 'artyDepot'), 'an artillery depot was placed without Guns');
  expect(lastNotice(g, UA).includes('Guns'), 'the notice: ' + lastNotice(g, UA));
  g.apply(UA, { kind: 'kab', x: 2000, y: 1000 });
  expect(lastNotice(g, UA).includes('NATO aid'), 'the glide bomb notice: ' + lastNotice(g, UA));
  expect(!g.upgAvailable(UA, 'cages') && g.upgAvailable(UA, 'logistics'), 'the research list ignores the cards');
  g.apply(UA, { kind: 'enqueue', facId: barracks.id, type: 'infantry' });
  expect(barracks.queue.includes('infantry'), 'a rifle squad was refused');
});

check(
  'GZ-43-R3, GZ-43-R4',
  'the first draft offers three different cards; a pick unlocks its things, Guns brings a depot',
  () => {
    const g = frontGame();
    g.tick(DT);
    const f = g.front!;
    for (const T of [UA, RU]) {
      const o = f.offer[T];
      expect(o.length === 3 && new Set(o).size === 3, 'offer ' + o.join(','));
      expect(
        o.every(k => CARDS[k].side === undefined || CARDS[k].side === T),
        'a card of the other side was offered'
      );
    }
    const pick = f.offer[UA][0];
    g.apply(UA, { kind: 'draft', card: pick });
    expect(f.cards[UA][0] === pick && !f.offer[UA].length, 'the pick did not take');
    for (const u of CARDS[pick].units)
      if (UNITS[u].side === undefined || UNITS[u].side === UA) expect(g.allowed(UA, 'unit:' + u), u + ' still locked');
    // a card not on offer cannot be taken
    const other = Object.keys(CARDS).find(k => !f.cards[UA].includes(k) && (CARDS[k].side ?? UA) === UA)!;
    g.apply(UA, { kind: 'draft', card: other });
    expect(!f.cards[UA].includes(other), 'a card off the offer was drafted');
    f.offer[RU] = ['guns'];
    g.apply(RU, { kind: 'draft', card: 'guns' });
    expect(
      g.structs.some(s => s.team === RU && s.type === 'artyDepot' && !s.dead && s.build >= 1),
      'Guns brought no depot'
    );
    expect(g.allowed(RU, 'unit:howitzer') && g.allowed(RU, 'upg:smoke'), 'Guns unlocked no howitzer');
    return 'offered ' + f.offer[RU].length + ' left; Ukraine took ' + CARDS[pick].name;
  }
);

check('GZ-43-R5', 'a side that never picks gets the best card after 30 seconds', () => {
  const g = frontGame();
  run(g, 29);
  expect(!g.front!.cards[UA].length, 'picked before the time was up');
  run(g, 2);
  expect(g.front!.cards[UA].length === 1 && g.front!.cards[RU].length === 1, 'cards ' + JSON.stringify(g.front!.cards));
  return 'picked ' + g.front!.cards.map(c => CARDS[c[0]].name).join(' and ');
});

check(
  'GZ-43-R6, GZ-43-R7',
  'drafts at 0:00, 4:00, 9:00 and 15:00; a new town pulls the next one forward, two minutes after the last',
  () => {
    expect(JSON.stringify(DRAFT.at) === '[0,240,540,900]', 'schedule ' + DRAFT.at);
    const g = frontGame();
    g.tick(DT);
    const f = g.front!;
    g.apply(UA, { kind: 'draft', card: f.offer[UA][0] });
    expect(f.nextAt[UA] === 240, 'next draft at ' + f.nextAt[UA]);
    run(g, 40);
    const town = g.depots.find(d => !d.isRes && d.owner < 0)!;
    town.owner = UA;
    g.tick(DT);
    expect(
      near(f.nextAt[UA], f.lastAt[UA] + 120, 0.01),
      'after a new town the next draft is at ' + f.nextAt[UA].toFixed(1)
    );
    // taking it again after losing it pulls nothing
    town.owner = RU;
    g.tick(DT);
    town.owner = UA;
    const before = f.nextAt[UA];
    g.tick(DT);
    expect(f.nextAt[UA] === before, 'a retaken town pulled the draft again');
    return 'pulled from 240 to ' + f.nextAt[UA].toFixed(0);
  }
);

check('GZ-43-R8', 'a unit only a card gives, once seen, reveals the card to the enemy', () => {
  const g = frontGame();
  g.tick(DT);
  const f = g.front!;
  f.offer[RU] = ['armour'];
  g.apply(RU, { kind: 'draft', card: 'armour' });
  const hq = hqOf(g, UA);
  const tank = g.spawn('tank', RU, hq.x, hq.y - 200);
  run(g, 1.5);
  expect(tank.seenBy[UA], 'the tank was not seen');
  expect(f.revealed[RU].includes('armour'), 'Armour fist was not revealed');
  expect(
    g.notices.some(n => n.team === UA && n.text.includes('Armour fist')),
    'Ukraine was not told'
  );
});

check('GZ-43-R9', 'computer sides draft within two seconds, by what beats the cards they know', () => {
  const g = frontGame({ bots: [true, true], passive: true });
  run(g, 2.5);
  expect(g.front!.cards[UA].length === 1 && g.front!.cards[RU].length === 1, 'cards ' + JSON.stringify(g.front!.cards));
  const h = frontGame();
  h.front!.cards[RU] = ['armour'];
  h.front!.revealed[RU] = ['armour'];
  expect(scoreCard(h, UA, 'engineers') > scoreCard(h, UA, 'raiders'), 'Engineers does not score above Night raiders');
  return g.front!.cards.map(c => CARDS[c[0]].name).join(' and ');
});

check('GZ-43-R10', 'the cards form a counter web', () => {
  const keys = Object.keys(CARDS);
  const known = (k: string) => !!UNITS[k];
  for (const k of keys) {
    const c = CARDS[k];
    const beatenBy = keys.filter(o => CARDS[o].beats.includes(k));
    expect(
      c.beats.length >= 2 && beatenBy.length >= 2,
      k + ' beats ' + c.beats.length + ', beaten by ' + beatenBy.length
    );
    for (const b of c.beats) {
      expect(!!CARDS[b], k + ' beats an unknown card ' + b);
      expect(!CARDS[b].beats.includes(k), k + ' and ' + b + ' beat each other');
    }
    for (const u of c.units) expect(known(u), k + ': no unit ' + u);
    for (const st of c.structs) expect(!!STRUCTS[st], k + ': no building ' + st);
    for (const up of c.upgs) expect(!!UPGRADES[up], k + ': no research ' + up);
  }
  for (const T of [UA, RU]) expect(cardsFor(T).length === 10, cardsFor(T).length + ' cards for side ' + T);
  return keys.length + ' cards';
});

check('GZ-43-R11', 'a classic game has no Front state and allows everything', () => {
  const g = quiet();
  expect(g.front === null, 'a classic game has Front state');
  for (const k of ['unit:tank', 'struct:artyDepot', 'upg:cages', 'act:kab', 'act:wave'])
    expect(g.allowed(UA, k) && g.allowed(RU, k), k + ' refused in a classic game');
  expect(
    g.structs.some(s => s.type === 'artyDepot'),
    'the classic start lost its depot'
  );
});

// ================================================================== GZ-44: the Front mode's supply chain
console.log('GZ-44 the Front mode: supply chain');

/** Ukraine holds the named towns, Russia every other one, and the supply line is worked out */
function hold(g: Game, ua: string[]) {
  for (const d of g.depots) if (!d.isRes) d.owner = ua.includes(d.name) ? UA : RU;
  g.tick(DT);
  return (name: string) => g.depots.find(d => d.name === name)!;
}

check('GZ-44-R1, GZ-44-R7, GZ-44-R8', 'a town behind enemy towns is cut off, one step after they change hands', () => {
  const g = frontGame();
  g.tick(DT);
  expect(!g.depots.some(d => d.cut), 'a town is cut off at the start');
  const town = hold(g, ['Shebekino']);
  expect(town('Shebekino').cut === true, 'Shebekino is not cut off');
  const t2 = hold(g, ['Zolochiv']);
  expect(!t2('Zolochiv').cut, 'Zolochiv is cut off');
  return 'Shebekino cut, Zolochiv linked';
});

check('GZ-44-R2, GZ-44-R4', 'a cut-off town fills no warehouse and adds no income', () => {
  const g = frontGame();
  const town = hold(g, ['Shebekino', 'Zolochiv']);
  const sh = town('Shebekino');
  expect(!!sh.cut, 'Shebekino is not cut off');
  sh.stock = 10;
  const withCut = g.expectedIncome(UA);
  run(g, 10);
  expect(sh.stock <= 10, 'the warehouse filled to ' + sh.stock.toFixed(1));
  sh.cut = false;
  const linked = g.expectedIncome(UA);
  sh.cut = true;
  expect(linked > withCut, 'income ' + withCut.toFixed(1) + ' cut and ' + linked.toFixed(1) + ' linked');
  return 'income ' + withCut.toFixed(1) + ' against ' + linked.toFixed(1);
});

check('GZ-44-R3', "a squad beside a cut-off town's stores takes nothing from them", () => {
  const g = frontGame();
  const town = hold(g, ['Shebekino']);
  const sh = town('Shebekino');
  sh.food = 50;
  const sq = g.spawn('infantry', UA, sh.x, sh.y);
  sq.rations = 0;
  run(g, 1);
  expect(sh.food === 50, 'the stores went down to ' + sh.food);
});

check('GZ-44-R5', 'holding every town counts while one of them is cut off', () => {
  const g = frontGame();
  for (const d of g.depots) if (!d.isRes) d.owner = UA;
  g.depots.find(d => !d.isRes)!.cut = true;
  const before = g.holdT[UA];
  updateHold(g, 1);
  expect(g.holdT[UA] > before, 'the hold clock did not run');
});

check('GZ-44-R6', 'both sides are told when a town is cut off', () => {
  const g = frontGame();
  g.tick(DT);
  hold(g, ['Shebekino']);
  expect(
    g.notices.some(n => n.team === UA && n.text.includes('Shebekino is cut off')),
    'Ukraine was not told'
  );
  expect(
    g.notices.some(n => n.team === RU && n.text.includes('Shebekino is cut off')),
    'Russia was not told'
  );
});

check('GZ-44-R10', 'the computer counts a town whose capture would cut enemy towns off', () => {
  // Ukraine holding two towns, one behind the other: Russia taking the near one cuts the far one off
  const g = frontGame();
  const names = g.depots.filter(d => !d.isRes).map(d => d.name);
  for (const a of names)
    for (const b of names) {
      if (a === b) continue;
      const town = hold(g, [a, b]);
      if (town(a).cut || town(b).cut) continue;
      const n = cutsIfTaken(g, RU, town(a));
      if (n > 0) {
        expect(town(a).owner === UA, 'the look changed who holds ' + a);
        return 'taking ' + a + ' cuts ' + b + ' off';
      }
    }
  expect(false, 'no capture would cut anything off');
});

// ================================================================== GZ-47: life on quiet ground
console.log('GZ-47 life on quiet ground');

/** a quiet game, its memory of the fighting and its herds, looked at once at the start */
function quietLife() {
  const g = quiet(),
    calm = new Calm(),
    life = new Life(g);
  life.update(g, calm, 0);
  return { g, calm, life };
}
const herdsOf = (life: Life, kind: string) => life.shown().filter(h => h.kind === kind);
const keyOf = (h: Herd) => h.kind + h.id;
/** a herd's state now (read fresh, after the checks above narrowed it) */
const stateOf = (h: Herd): string => h.state;
/** how far out a point is from a wood's middle, 1 at its edge (woods are ellipses half again as wide as tall) */
const woodEdge = (g: Game, x: number, y: number) =>
  Math.min(...g.terrain.forestPx.map(f => Math.hypot((x - f.x) / (f.r * 1.3), (y - f.y) / f.r)));

check('GZ-47-R1', 'a flock crosses only a view nobody has fought in for 45 seconds', () => {
  const calm = new Calm();
  expect(birdsMayCross(calm, 1000, 1000, 2000, 1600, 100), 'no flock over ground never fought on');
  calm.stamp(1500, 1300, 80);
  expect(!birdsMayCross(calm, 1000, 1000, 2000, 1600, 100), 'a flock crossed 20 s after a blast in view');
  expect(!birdsMayCross(calm, 1000, 1000, 2000, 1600, 124), 'a flock crossed 44 s after a blast in view');
  expect(birdsMayCross(calm, 1000, 1000, 2000, 1600, 126), 'no flock 46 s after the blast');
  calm.stamp(2250, 1300, 200);
  expect(
    !birdsMayCross(calm, 1000, 1000, 2000, 1600, 210),
    'a blast just outside the view did not keep the flock away'
  );
});

check('GZ-47-R2', 'deer graze at the edges of quiet woods, and not where there was fighting a minute ago', () => {
  const { g, life } = quietLife();
  const deer = herdsOf(life, 'deer');
  expect(deer.length >= 3, 'only ' + deer.length + ' herds of deer');
  for (const h of deer) {
    const e = woodEdge(g, h.x, h.y);
    expect(e > 0.95 && e < 1.6, 'a herd ' + e.toFixed(2) + ' of the way out from its wood');
    expect(h.n >= 2 && h.n <= 4, 'a herd of ' + h.n);
    expect(
      !g.units.some(
        u =>
          !u.dead &&
          !u.def.air &&
          !u.def.civ &&
          !u.aboard &&
          u.team >= 0 &&
          Math.hypot(u.x - h.x, u.y - h.y) < LIFE.deer.troopR
      ),
      'a herd beside troops'
    );
  }
  // the same wood with a blast at the start: thirty seconds on, no deer come
  const h = deer[0],
    calm = new Calm(),
    fresh = new Life(g);
  calm.stamp(h.x, h.y, 0);
  fresh.update(g, calm, 30);
  expect(!fresh.herds.get(keyOf(h)), 'deer came 30 s after a blast at their wood');
  fresh.update(g, calm, 61);
  expect(fresh.herds.get(keyOf(h))?.state === 'arrive', 'no deer a minute after the blast');
  return deer.length + ' herds at the start';
});

check('GZ-47-R3', 'deer bolt into the wood from troops nearby, even an enemy squad nobody has seen', () => {
  const { g, calm, life } = quietLife();
  const h = herdsOf(life, 'deer')[0];
  const sq = g.makeUnit('infantry', RU, h.x + 250, h.y);
  g.units.push(sq);
  expect(!sq.seenBy[UA], 'the squad was seen');
  life.update(g, calm, 0.5);
  const k = life.herds.get(keyOf(h))!;
  expect(k.state === 'flee', 'the herd ' + k.state + ' with a hidden squad 250 away');
  // into the wood: running the way that takes them nearer its middle
  const x = h.x + Math.cos(k.away) * 20,
    y = h.y + Math.sin(k.away) * 20;
  expect(woodEdge(g, x, y) < woodEdge(g, h.x, h.y), 'the herd ran away from its wood');
  life.update(g, calm, 0.5 + LIFE.deer.fleeT + 0.25);
  expect(stateOf(k) === 'gone', 'the herd was still ' + k.state);
  sq.dead = true;
  life.update(g, calm, 60);
  expect(stateOf(k) === 'gone', 'the herd came back in the same window');
  // and a blast nearby sends them off just the same
  const b = quietLife(),
    h2 = herdsOf(b.life, 'deer')[0];
  b.calm.stamp(h2.x + 400, h2.y, 1);
  b.life.update(b.g, b.calm, 1.25);
  expect(b.life.herds.get(keyOf(h2))!.state === 'flee', 'deer stayed through a blast 400 away');
});

check('GZ-47-R4', 'hares sit in the open fields and dart away from troops', () => {
  const { g, calm, life } = quietLife();
  const hares = herdsOf(life, 'hare');
  expect(hares.length >= 2, 'only ' + hares.length + ' hares');
  for (const h of hares) {
    expect(g.terrain.coverOf(h.x, h.y) === 'open' && !g.terrain.inWater(h.x, h.y), 'a hare in cover or water');
    expect(h.n >= 1 && h.n <= 2, h.n + ' hares together');
  }
  const h = hares[0];
  const sq = g.makeUnit('infantry', UA, h.x - 150, h.y);
  g.units.push(sq);
  life.update(g, calm, 0.5);
  const k = life.herds.get(keyOf(h))!;
  expect(k.state === 'flee', 'the hare ' + k.state);
  expect(Math.cos(k.away) > 0.9, 'the hare ran toward the squad');
  return hares.length + ' fields with hares';
});

check('GZ-47-R5', 'cattle graze by the farms, trot off from troops, and stay away three minutes', () => {
  const g = quiet(),
    calm = new Calm(),
    life = new Life(g);
  life.update(g, calm, 590);
  // a farm whose herd would be out in the next window too
  const next = new Life(g);
  next.update(g, new Calm(), 600 + LIFE.cattle.away);
  const h = herdsOf(life, 'cattle').find(c => next.herds.has(keyOf(c)));
  expect(h, 'no farm with cattle in two windows running');
  expect(h.n >= 3 && h.n <= 6, 'a herd of ' + h.n);
  const sq = g.makeUnit('ifv', RU, h.x + 200, h.y);
  g.units.push(sq);
  life.update(g, calm, 590.5);
  expect(h.state === 'flee', 'the cattle ' + h.state);
  life.update(g, calm, 594);
  expect(stateOf(h) === 'gone', 'the cattle still ' + h.state);
  sq.dead = true;
  life.update(g, calm, 700);
  expect(life.herds.get(keyOf(h))!.state === 'gone', 'the cattle came back after 106 s');
  life.update(g, calm, 594 + LIFE.cattle.away + 1);
  expect(life.herds.get(keyOf(h))!.state === 'arrive', 'the cattle did not come back after three minutes');
  return herdsOf(life, 'cattle').length + ' herds';
});

check(
  'GZ-47-R6',
  'villages smoke and light their windows only when nobody has fought near them for three minutes',
  () => {
    const g = quiet(),
      calm = new Calm(),
      vs = villages(g);
    expect(vs.length >= 10, 'only ' + vs.length + ' villages');
    expect(!vs.some(v => v.r > 40), 'a big city counted as a village');
    const v = vs[0];
    expect(
      v.chimneys.length >= 1 && v.chimneys.length <= 3 && v.windows.length >= 3 && v.windows.length <= 6,
      'chimneys or windows out of range'
    );
    expect(villageQuiet(calm, v, 10), 'a village never fought near is not quiet');
    calm.stamp(v.x + 200, v.y, 100);
    expect(!villageQuiet(calm, v, 279), 'a village was quiet 179 s after a blast 200 away');
    expect(villageQuiet(calm, v, 281), 'a village stayed dark more than three minutes');
    let changes = 0,
      lit = 0,
      n = 0;
    for (let j = 0; j < v.windows.length; j++) {
      let was = windowLit(0, j, 0);
      for (let t = 0; t <= 3600; t += 30) {
        const now = windowLit(0, j, t);
        expect(now === windowLit(0, j, t), 'a window flickered for the same time');
        if (now !== was) changes++;
        was = now;
        lit += now ? 1 : 0;
        n++;
      }
    }
    expect(changes > 0, 'no window went on or off in an hour');
    expect(lit / n > 0.4 && lit / n < 0.95, Math.round((lit / n) * 100) + '% of windows lit');
    return Math.round((lit / n) * 100) + '% of windows lit through an hour';
  }
);

check('GZ-47-R7, GZ-47-R8', 'the same game and clock give the same life, and the life never changes the game', () => {
  const g = quiet();
  run(g, 5);
  const before = g.hash();
  const a = { c: new Calm(), l: new Life(g) },
    b = { c: new Calm(), l: new Life(g) };
  for (const s of [a, b])
    for (let t = 0; t < 200; t += 0.25) {
      if (t === 100) s.c.stamp(2000, 1500, t);
      s.l.update(g, s.c, t);
      s.c.ingest(g);
    }
  expect(JSON.stringify(a.l.shown()) === JSON.stringify(b.l.shown()), 'two looks at the same game differ');
  expect(g.hash() === before, 'the life changed the game');
  return a.l.shown().length + ' herds after 200 s';
});

// ================================================================== GZ-48: a bigger opening army
console.log('GZ-48 a bigger opening army');

/** what a side opened with: squads inside its headquarters and barracks, IFVs, rocket launchers, drones */
function opening(g: Game, T: number) {
  const hq = g.hq(T)!,
    barracks = g.structs.find(s => s.team === T && s.type === 'barracks')!,
    mine = g.units.filter(u => u.team === T && !u.dead);
  return {
    inHq: mine.filter(u => u.inside === hq).length,
    inBarracks: mine.filter(u => u.inside === barracks).length,
    ifvs: mine.filter(u => u.type === 'ifv').length,
    mlrs: mine.filter(u => u.type === 'mlrs'),
    drones: mine.filter(u => u.def.air).length,
    squads: mine.filter(u => u.def.troop).length,
    hq,
  };
}

check(
  'GZ-48-R1, GZ-48-R3',
  'a skirmish opens with garrisons, two IFVs and a rocket launcher by the headquarters, and no drones',
  () => {
    const out: string[] = [];
    for (const start of ['standard', 'front']) {
      const g = quiet({ start });
      for (const T of [UA, RU]) {
        const o = opening(g, T);
        expect(
          o.inHq === 2 && o.inBarracks === 1,
          start + ': ' + o.inHq + ' squads in the headquarters, ' + o.inBarracks + ' in the barracks'
        );
        expect(o.ifvs === 2, start + ': ' + o.ifvs + ' IFVs');
        expect(o.mlrs.length === 1, start + ': ' + o.mlrs.length + ' rocket launchers');
        expect(
          dist(o.mlrs[0], o.hq) < 140,
          start + ': the rocket launcher is ' + Math.round(dist(o.mlrs[0], o.hq)) + ' from the headquarters'
        );
        expect(o.drones === 0, start + ': ' + o.drones + ' drones at the start');
      }
      out.push(start + ' ' + opening(g, UA).squads + ' Ukrainian squads');
    }
    return out.join(', ');
  }
);

check('GZ-48-R2, GZ-48-R5', 'free people match the plain opening, and a teaching level keeps the plain opening', () => {
  const big = quiet(),
    plain = quiet({ scenario: () => {} });
  for (const T of [UA, RU]) {
    expect(
      big.freePeople(T) === plain.freePeople(T),
      'free people ' + big.freePeople(T) + ' against ' + plain.freePeople(T)
    );
    const o = opening(plain, T);
    expect(
      o.inHq === 0 && o.inBarracks === 0 && o.mlrs.length === 0 && o.ifvs === 1,
      'a level opened with the bigger army'
    );
  }
  return 'free ' + big.freePeople(UA) + ' and ' + big.freePeople(RU);
});

check('GZ-48-R4', 'the starting garrisons stay inside until they are ordered out', () => {
  const g = quiet();
  run(g, 10);
  for (const T of [UA, RU]) {
    const o = opening(g, T);
    expect(o.inHq === 2 && o.inBarracks === 1, 'after ten seconds ' + o.inHq + ' and ' + o.inBarracks + ' inside');
  }
});

check('GZ-48-R6', 'in the Front mode the starting rocket launcher stands, and more still need the Guns card', () => {
  const g = frontGame();
  expect(opening(g, UA).mlrs.length === 1, 'no rocket launcher at the Front start');
  expect(!g.allowed(UA, 'unit:mlrs'), 'rocket launchers allowed without Guns');
  expect(lockedNotice(UA, 'unit:mlrs').includes('Guns'), 'the notice: ' + lockedNotice(UA, 'unit:mlrs'));
});

// ================================================================== GZ-49: flares at night and cloud shadows
console.log('GZ-49 illumination flares and cloud shadows');

check(
  'GZ-49-R1, GZ-49-R5',
  'the cloud cover changes slowly through the battle, from nearly clear to broken cloud',
  () => {
    let lo = 1,
      hi = 0,
      jump = 0,
      prev = cloudCover(0);
    for (let t = 0; t <= 7200; t += 1) {
      const c = cloudCover(t);
      expect(c >= 0 && c <= 1, 'cover ' + c + ' at ' + t);
      expect(c === cloudCover(t), 'the cover flickered at ' + t);
      lo = Math.min(lo, c);
      hi = Math.max(hi, c);
      jump = Math.max(jump, Math.abs(c - prev));
      prev = c;
    }
    expect(lo < 0.25 && hi > 0.75, 'cover only from ' + lo.toFixed(2) + ' to ' + hi.toFixed(2));
    expect(jump < 0.01, 'the cover jumped ' + jump.toFixed(3) + ' in a second');
    return 'from ' + lo.toFixed(2) + ' to ' + hi.toFixed(2) + ' over two hours';
  }
);

check('GZ-49-R2', 'flares go up over night fighting, never by day, never over quiet ground, at most six', () => {
  const run = (night: number, fight: (c: Calm, t: number) => void, secs: number) => {
    const c = new Calm(),
      f = new Flares();
    let most = 0,
      fired = 0;
    const seen = new Set<number>();
    for (let t = 0; t < secs; t += 0.25) {
      fight(c, t);
      f.update(c, t, night);
      most = Math.max(most, f.list.length);
      for (const x of f.list) if (!seen.has(x.id)) (seen.add(x.id), fired++);
    }
    return { most, fired, f };
  };
  const one = run(1, (c, t) => c.stamp(2000, 1500, t), 60);
  expect(one.fired >= 1, 'no flare in a minute of night fighting');
  expect(run(0, (c, t) => c.stamp(2000, 1500, t), 120).fired === 0, 'a flare went up by day');
  expect(run(1, () => {}, 120).fired === 0, 'a flare went up over quiet ground');
  const everywhere = run(
    1,
    (c, t) => {
      for (let x = 150; x < 6000; x += 300) for (let y = 150; y < 3600; y += 300) c.stamp(x, y, t);
    },
    120
  );
  expect(everywhere.most <= FLARE.cap && everywhere.most > 0, everywhere.most + ' flares at once');
  return one.fired + ' flares in a minute over one fight; at most ' + everywhere.most + ' with fighting everywhere';
});

check('GZ-49-R3', 'a flare climbs dark, burns as it drifts downwind and sinks, then is burnt out and gone', () => {
  const f = { id: 3, x0: 1000, y0: 1000, t0: 100 };
  expect(flareNow(f, 100.5).bright === 0, 'it lit while climbing');
  const early = flareNow(f, 104),
    late = flareNow(f, 120);
  expect(
    early.bright > 0.7 && late.bright > 0.7,
    'not burning: ' + early.bright.toFixed(2) + ', ' + late.bright.toFixed(2)
  );
  expect(
    early.alt > late.alt && early.alt <= FLARE.alt0 && late.alt >= FLARE.alt1,
    'it did not sink: ' + early.alt + ' to ' + late.alt
  );
  expect(late.x > early.x + 50, 'it did not drift with the wind');
  expect(flareNow(f, 100 + FLARE.life).bright === 0, 'still burning at ' + FLARE.life + ' s');
  const fl = new Flares(),
    calm = new Calm();
  fl.list.push(f);
  fl.update(calm, 100 + FLARE.life + 0.5, 1);
  expect(fl.list.length === 0, 'a burnt-out flare stayed');
});

check('GZ-49-R5, GZ-49-R6', 'the same fighting gives the same flares, and the sky never changes the game', () => {
  const g = quiet();
  run(g, 3);
  const before = g.hash();
  const look = () => {
    const c = new Calm(),
      f = new Flares();
    const ids: string[] = [];
    for (let t = 0; t < 90; t += 0.25) {
      if (t < 40) c.stamp(1200 + (Math.floor(t) % 5) * 300, 900, t);
      c.ingest(g);
      f.update(c, t, 1);
      for (const x of f.shown(t)) ids.push(x.id + ':' + Math.round(x.x) + ',' + Math.round(x.y));
    }
    return ids.join(' ');
  };
  expect(look() === look(), 'two looks differ');
  expect(g.hash() === before, 'the sky changed the game');
});

// ================================================================== GZ-50: heat haze, lit smoke, All troops
console.log('GZ-50 heat haze, smoke lit from below, and the All troops button');

check(
  'GZ-50-R1, GZ-50-R2, GZ-50-R5',
  'hot air over fires, wrecks and moving engines the player sees, at most 24',
  () => {
    const g = quiet();
    weather(g, 'clear');
    const hq = hqOf(g, UA),
      all = () => true;
    const near = (list: { x: number; y: number }[], x: number, y: number, r: number) =>
      list.some(h => Math.hypot(h.x - x, h.y - y) < r);
    const barracks = g.structs.find(s => s.team === UA && s.type === 'barracks')!;
    barracks.hp = barracks.def.hp * 0.2;
    const moving = g.spawn('tank', UA, hq.x + 400, hq.y - 300),
      parked = g.spawn('tank', UA, hq.x - 400, hq.y - 300);
    moving.order = MOVE(moving.x + 300, moving.y);
    g.wrecks.push({ x: hq.x, y: hq.y - 600, value: 10, t: 3, label: 'tank', team: RU });
    const hidden = g.spawn('tank', RU, 300, 300);
    hidden.order = MOVE(400, 300);
    hidden.seenBy[UA] = false;
    const before = g.hash();
    const hs = heatSources(g, UA, all);
    expect(g.hash() === before, 'working out the haze changed the game');
    expect(near(hs, barracks.x, barracks.y, barracks.r * 1.5), 'no haze over the burning barracks');
    expect(near(hs, hq.x, hq.y - 610, 30), 'no haze over the burning wreck');
    expect(near(hs, moving.x, moving.y, 40), 'no haze over the moving tank');
    expect(!near(hs, parked.x, parked.y, 40), 'haze over a parked tank');
    expect(!near(hs, hidden.x, hidden.y, 60), 'haze over an enemy tank out of sight');
    for (let i = 0; i < 40; i++) g.wrecks.push({ x: 1000 + i * 30, y: 1000, value: 1, t: 1, label: 'x', team: RU });
    expect(heatSources(g, UA, all).length === HEAT.cap, 'not capped at ' + HEAT.cap);
    return hs.length + ' hot spots';
  }
);

check('GZ-50-R3', "the smoke reads the fire's warm light just below each puff", () => {
  expect(
    /texture\(u_light, gl_FragCoord\.xy \/ u_lightSize - vec2\(0\.0, v_r/.test(PART_FS),
    'the shader does not read below the puff'
  );
  expect(PART_FS.includes('B.r - B.b'), 'the shader does not take only the warm light');
  expect(PART_FS.includes('u_night'), 'the glow does not grow at night');
});

check('GZ-50-R4', 'All troops takes squads and vehicles, not drones or squads in buildings', () => {
  const g = quiet();
  const hq = hqOf(g, UA);
  const fpv = g.spawn('fpv', UA, hq.x, hq.y - 100);
  const ifv = g.spawn('ifv', UA, hq.x + 80, hq.y - 100);
  const { all, housed } = fieldTroops(g.units, UA);
  const inside = g.units.filter(u => u.team === UA && !u.dead && u.inside);
  expect(inside.length > 0 && housed === inside.length, housed + ' left in buildings of ' + inside.length);
  expect(!all.includes(fpv), 'a drone was taken');
  expect(all.includes(ifv), 'a vehicle was left out');
  expect(
    all.every(u => u.team === UA && !u.def.air && !u.inside),
    'took something it should not'
  );
  expect(
    all.some(u => u.def.troop),
    'no squads taken'
  );
  return all.length + ' taken, ' + housed + ' left in buildings';
});

// ================================================================== GZ-51: rain and drones, wet fires
console.log('GZ-51 rain hits drones by how they are built; rain and snow put fires out');

check(
  'GZ-51-R1, GZ-51-R2, GZ-51-R3, GZ-51-R6',
  'rain hurts small radio quads most and leaves the long-range fixed wings alone',
  () => {
    const g = quiet();
    const hq = hqOf(g, UA);
    const make = (type: string) => g.spawn(type, UA, hq.x, hq.y - 200);
    const fpv = make('fpv'),
      fiber = make('fiberFpv'),
      mavic = make('mavic'),
      bomber = make('bomber'),
      tank = make('tank');
    const geran = g.spawn('geran', RU, 3000, 300);
    weather(g, 'clear');
    const dry = { sight: g.visionMul(fpv), hunt: g.huntMul(fpv), speed: g.moveMul(fpv) };
    for (const u of [fpv, fiber, mavic, bomber, geran])
      expect(rainOn(g, u.type, u.def) === null, u.type + ' hurt in fair weather');
    expect(dry.sight === g.visionMul(geran) && dry.hunt === 1 && dry.speed === 1, 'fair weather hurt the drones');
    weather(g, 'rain');
    expect(near(g.visionMul(fpv), dry.sight * RAIN_AIR.fpv.sight, 1e-9), 'FPV sight ' + g.visionMul(fpv));
    expect(g.huntMul(fpv) === RAIN_AIR.fpv.hunt && g.moveMul(fpv) === RAIN_AIR.fpv.speed, 'FPV hunt or speed');
    expect(RAIN_AIR.fpv.drain > 1.5 && RAIN_AIR.fpv.evade > 0.1, 'an FPV hardly hurt');
    expect(near(g.visionMul(mavic), 0.5, 1e-9), 'a recon quad sees ' + g.visionMul(mavic));
    expect(
      g.visionMul(fiber) > g.visionMul(fpv) && g.visionMul(bomber) > g.visionMul(fpv),
      'fiber or bomber sees no better than a radio FPV'
    );
    expect(rainOn(g, 'fiberFpv', fiber.def)!.drain < RAIN_AIR.fpv.drain, 'a fiber FPV drains as fast as a radio one');
    expect(g.visionMul(geran) === 1 && g.huntMul(geran) === 1 && g.moveMul(geran) === 1, 'rain slowed a Geran');
    for (const t of ['liutyi', 'geran', 'geran3', 'geran5', 'gerbera', 'f16']) {
      const e = RAIN_AIR[t];
      expect(e.sight === 1 && e.hunt === 1 && e.speed === 1 && e.drain === 1 && e.evade === 0, t + ' hurt by rain');
    }
    expect(near(g.visionMul(tank), 0.85, 1e-9), 'the ground sees ' + g.visionMul(tank));
    // a radio FPV's battery runs down faster in the rain
    const drain = (kind: 'clear' | 'rain') => {
      const { g: h, drone: q } = squadAndDrone();
      weather(h, kind);
      const b0 = q.batt!;
      run(h, 5);
      return b0 - q.batt!;
    };
    const dr = drain('clear'),
      wr = drain('rain');
    expect(near(wr / dr, RAIN_AIR.fpv.drain, 0.05), 'rain drained ' + (wr / dr).toFixed(2) + ' times as fast');
    return 'FPV sight ' + RAIN_AIR.fpv.sight + ', battery x' + (wr / dr).toFixed(2) + '; Geran unhurt';
  }
);

check('GZ-51-R4', 'rain and snow put a burning field out in about ten seconds, and a wet field does not catch', () => {
  const out = (kind: 'clear' | 'rain' | 'snow') => {
    const g = quiet();
    weather(g, kind);
    const f = g.resources.find(r => r.kind === 'wheat')!;
    f.burnT = 60;
    let t = 0;
    while (f.burnT > 0 && t < 90) {
      run(g, 1);
      t++;
    }
    return t;
  };
  const dry = out('clear'),
    rain = out('rain'),
    snow = out('snow');
  expect(dry >= 59 && dry <= 61, 'a dry field burned ' + dry + ' s');
  expect(rain >= 9 && rain <= 11 && snow >= 9 && snow <= 11, 'rain ' + rain + ' s, snow ' + snow + ' s');
  const g = quiet();
  weather(g, 'rain');
  const f = g.resources.find(r => r.kind === 'wheat')!;
  damageArea(g, f.x, f.y, 40, 80, RU, null);
  expect(f.burnT <= 0, 'a wet field caught fire');
  return 'dry ' + dry + ' s, rain ' + rain + ' s, snow ' + snow + ' s';
});

check('GZ-51-R5', 'a wreck burns six seconds in the wet, twenty dry; buildings only smoulder in the wet', () => {
  const g = quiet();
  const w = { t: 8 };
  weather(g, 'clear');
  expect(wreckBurning(g, w) && buildingFlames(g), 'not burning in fair weather');
  for (const k of ['rain', 'snow'] as const) {
    weather(g, k);
    expect(!wreckBurning(g, w) && wreckBurning(g, { t: WET.wreckBurn - 1 }), 'a wreck in the ' + k + ' burns wrong');
    expect(!buildingFlames(g), 'a building flames in the ' + k);
  }
});

// ================================================================== GZ-52: advanced graphics
console.log('GZ-52 lit units and buildings, smoke shadows, a filmic finish, living water and fields');

check('GZ-52-R1', 'a hull points up in the middle and out at the rim, tallest in the middle; the world pass lights by it', () => {
  const n = 33,
    px = bodyNormals(n, n, 0, 0.3, 12),
    at = (i: number, j: number) => decodeNormal(px, (j * n + i) * 4);
  const mid = at(16, 16),
    east = at(30, 16),
    west = at(2, 16);
  expect(Math.abs(mid.x) < 0.02 && Math.abs(mid.y) < 0.02 && mid.a > 0.9, 'the middle does not face up');
  expect(east.x > 0.5 && west.x < -0.5, 'the rim does not face out: ' + east.x.toFixed(2) + ', ' + west.x.toFixed(2));
  expect(mid.h > east.h && Math.abs(mid.h - 12) < NORMAL_HEIGHT / 255 + 0.01, 'the middle is not tallest');
  expect(at(0, 0).a === 0, 'a corner outside the body is covered');
  // turned a quarter, the long axis runs north-south
  const turned = bodyNormals(n, n, Math.PI / 2, 0.3, 12);
  expect(decodeNormal(turned, (30 * n + 16) * 4).y > 0.5, 'the hull does not turn with its facing');
  expect(WORLD_FS.includes('u_norm') && WORLD_FS.includes('u_hasNorm'), 'the world pass does not read the shapes');
  expect(/Lc \* side/.test(WORLD_FS) && WORLD_FS.includes('u_night'), 'fires do not light the side facing them');
});

check('GZ-52-R2', 'smoke shadows are pushed away from the sun, and each puff is dark on its far side', () => {
  expect(PART_VS.includes('u_sun.xy * a_p.z * 1.6'), 'the shadow is not offset from the sun');
  expect(PART_FS.includes('u_shadow') && PART_FS.includes('-u_sun.xy'), 'puffs are not shaded away from the sun');
  expect(/u_shadeOn > 0\.5\) col \*= 1\.0 - 0\.5 \* texture\(u_shade/.test(FINAL_FS), 'the shadow is not laid on the scene');
  expect(FINAL_FS.includes('(1.0 - u_night)'), 'smoke shadows do not fade at night');
});

check('GZ-52-R3', 'bright light rolls off instead of clipping; ground is shaded beside tall things; edges smoothed', () => {
  expect(FINAL_FS.includes('vec3 shoulder(vec3 x)') && FINAL_FS.includes('col = shoulder('), 'no highlight shoulder');
  // the shoulder in JS: unchanged below the knee, under 1 for any light
  const knee = 0.78,
    sh = (x: number) => (x <= knee ? x : knee + (1 - knee) * (1 - Math.exp(-(x - knee) / (1 - knee))));
  expect(sh(0.5) === 0.5 && sh(4) < 1 && sh(1) > sh(0.9), 'the shoulder curve is wrong');
  expect(/col \*= 1\.0 - 0\.42 \* clamp\(occ/.test(FINAL_FS), 'no ambient occlusion');
  expect(FXAA_FS.includes('u_texel') && FXAA_FS.includes('lMax - lMin') && FXAA_FS.includes('dir'), 'no FXAA pass');
});

check('GZ-52-R4', 'water moves in waves with the wind, glints, foams at the banks, and bends its reflections', () => {
  expect(WAVES.includes('float waveAt(vec2 p)') && WAVES.includes('u_wind'), 'no waves');
  expect(GROUND_FS.includes(WAVES) && FINAL_FS.includes(WAVES), 'the ground and the reflections do not share the waves');
  expect(/vec2 ws = waveSlope\(wp\)/.test(FINAL_FS), 'the reflections do not read the waves');
  expect(/texture\(u_light, uv \+ vec2\(rip, fi \* 0\.011\) \+ bendV \* \(1\.0 \+ 0\.6 \* fi\) \+ smear \* fi\)/.test(FINAL_FS), 'the mirror taps are not bent by the waves');
  expect(/pow\(max\(dot\(wn, Hw\), 0\.0\), 80\.0\)/.test(GROUND_FS), 'no sun glint on the waves');
  expect(GROUND_FS.includes('foam'), 'no foam at the banks');
});

check('GZ-52-R5', 'the field mask marks the wheat and open grass only; gusts run across it', () => {
  const w = 40,
    h = 20,
    wheat = [{ x: 10 * FIELD_SCALE, y: 10 * FIELD_SCALE, r: 4 * FIELD_SCALE }],
    open = (x: number) => x < 25 * FIELD_SCALE;
  const m = fieldMask(w, h, wheat, open),
    at = (i: number, j: number) => [m[(j * w + i) * 4], m[(j * w + i) * 4 + 1]];
  expect(at(10, 10)[0] > 200 && at(10, 10)[1] === 0, 'the middle of the wheat is not wheat');
  expect(at(20, 10)[0] === 0 && at(20, 10)[1] === 200, 'open ground is not grass');
  expect(at(35, 10)[0] === 0 && at(35, 10)[1] === 0, 'closed ground has grass');
  expect(at(0, 0)[0] === 0, 'wheat outside its circle');
  expect(FINAL_FS.includes('u_mask2') && FINAL_FS.includes('gust'), 'no gusts in the final pass');
});

check('GZ-52-R6, GZ-52-R7, GZ-52-R8', 'spray from a wet moving vehicle only; drawing leaves the game alone; Low throws none', () => {
  const g = quiet();
  const hq = hqOf(g, UA);
  const wetTank = g.spawn('tank', UA, hq.x + 300, hq.y - 300),
    dryTank = g.spawn('tank', UA, hq.x - 300, hq.y - 300),
    parked = g.spawn('tank', UA, hq.x, hq.y - 500);
  wetTank.order = MOVE(wetTank.x + 400, wetTank.y);
  dryTank.order = MOVE(dryTank.x + 400, dryTank.y);
  const before = g.hash();
  const throwFrom = (list: Unit[], on = true) => {
    const p = new Particles();
    p.enabled = on;
    p.cap = 10000;
    p.spray(list, UA, 0.2, u => u === wetTank || u === parked);
    return p.size;
  };
  expect(throwFrom([wetTank]) > 0, 'no spray from a wet moving tank');
  expect(throwFrom([dryTank]) === 0, 'spray from a dry tank');
  expect(throwFrom([parked]) === 0, 'spray from a parked tank');
  expect(throwFrom([wetTank], false) === 0, 'spray on Low');
  bodyNormals(24, 24, wetTank.angle, 0.3, 10);
  fieldMask(8, 8, [], () => true);
  expect(g.hash() === before, 'drawing changed the game');
  expect(/if \(u_hdr > 0\.5\) col = shoulder/.test(FINAL_FS), 'the shoulder is not left out without a float scene');
  expect(/if \(u_hasNorm > 0\.5 && c\.a > 0\.02\)/.test(WORLD_FS), 'the world pass lights without the shape layer');
});

// ================================================================== GZ-53: stronger jammers
console.log('GZ-53 stronger jammers');

/** a Russian jammer far from both bases, and a fresh game to put it in */
function jamScene() {
  const g = quiet();
  clearSquads(g, UA);
  const hq = hqOf(g, UA);
  const jam = g.spawn('jammer', RU, hq.x - 420, hq.y - 420);
  return { g, jam };
}

check('GZ-53-R1', 'a radio drone in an enemy bubble loses 50 hp a second, 25 against Frequency hopping', () => {
  const lost = (hop: boolean) => {
    const { g, jam } = jamScene();
    g.upgrades[UA].freqHop = hop;
    const d = g.spawn('mavic', UA, jam.x + 60, jam.y);
    const before = d.hp;
    for (let i = 0; i < Math.round(1 / DT); i++) updateJamming(g, DT);
    return before - d.hp;
  };
  const plain = lost(false),
    hop = lost(true);
  expect(near(plain, 50, 0.5), 'lost ' + plain.toFixed(2) + ' in a second');
  expect(near(hop, 25, 0.5), 'lost ' + hop.toFixed(2) + ' in a second with Frequency hopping');
  return plain.toFixed(1) + ' a second, ' + hop.toFixed(1) + ' with Frequency hopping';
});

check('GZ-53-R2', 'a jammed drone flies at 60% of its speed, and at full speed again once out of the bubble', () => {
  const { g, jam } = jamScene();
  const d = g.spawn('lancet', UA, jam.x + 60, jam.y);
  const free = g.moveMul(d);
  updateJamming(g, DT);
  const jammed = g.moveMul(d);
  expect(d.jamT > 0, 'the drone was not jammed');
  expect(near(jammed / free, 0.6, 1e-6), 'jammed speed share ' + (jammed / free).toFixed(3));
  d.x = jam.x + 600;
  for (let i = 0; i < 20; i++) g.tick(DT);
  expect(d.dead || near(g.moveMul(d), free, 1e-6), 'still slow out of the bubble');
  return 'speed x' + (jammed / free).toFixed(2) + ' while jammed';
});

check('GZ-53-R3', "a kamikaze that goes off jammed hits at half strength", () => {
  const hit = (jammed: boolean) => {
    const { g, jam } = jamScene();
    const sq = g.spawn('infantry', RU, jam.x + 300, jam.y + 300);
    const fpv = g.spawn('fpv', UA, sq.x, sq.y - 4);
    if (jammed) fpv.jamT = 0.2;
    const before = sq.hp;
    detonate(g, fpv, sq);
    return before - sq.hp;
  };
  const clean = hit(false),
    blind = hit(true);
  expect(clean > 0 && Math.abs(blind - clean * 0.5) < 1e-6, 'jammed ' + blind + ' of ' + clean);
  return clean.toFixed(1) + ' clean, ' + blind.toFixed(1) + ' jammed';
});

check('GZ-53-R4, GZ-53-R5', "fiber FPVs, the jammer's own drones, and anything near a silent jammer are not jammed", () => {
  const { g, jam } = jamScene();
  const fiber = g.spawn('fiberFpv', UA, jam.x + 40, jam.y),
    own = g.spawn('lancet', RU, jam.x - 40, jam.y),
    radio = g.spawn('mavic', UA, jam.x, jam.y + 40);
  const hp = [fiber.hp, own.hp, radio.hp];
  jam.mode = 'silent';
  for (let i = 0; i < 10; i++) updateJamming(g, DT);
  expect(radio.hp === hp[2] && radio.jamT <= 0, 'a silent jammer jammed a radio drone');
  jam.mode = 'emit';
  for (let i = 0; i < 10; i++) updateJamming(g, DT);
  expect(fiber.hp === hp[0] && fiber.jamT <= 0, 'a fiber FPV was jammed');
  expect(own.hp === hp[1] && own.jamT <= 0, "the jammer's own Lancet was jammed");
  expect(radio.hp < hp[2], 'the emitting jammer did not jam the radio drone');
  return 'fiber and own untouched; silent jams nothing';
});

// ================================================================== GZ-54: stronger interceptors
console.log('GZ-54 stronger interceptors');

check('GZ-54-R1, GZ-54-R2', "an interceptor's shots skip the drones-dodge-drones bonus; another drone's shots do not", () => {
  const g = quiet();
  clearSquads(g, UA);
  const hq = hqOf(g, UA);
  const hitShare = (srcType: string, tType: string) => {
    const src = g.spawn(srcType, UA, hq.x - 500, hq.y - 500);
    const t = g.spawn(tType, RU, src.x + 40, src.y);
    let hits = 0;
    for (let i = 0; i < 2000; i++) {
      t.hp = 1e6;
      directHit(g, src, t, 1, 0);
      if (t.hp < 1e6) hits++;
    }
    src.dead = t.dead = true;
    g.units = g.units.filter(u => !u.dead);
    return hits / 2000;
  };
  const fpv = hitShare('interceptor', 'fpv'),
    geran = hitShare('interceptor', 'geran'),
    f16 = hitShare('f16', 'fpv');
  expect(near(fpv, 1 - UNITS.fpv.evade!, 0.04), 'an interceptor hit an FPV ' + fpv);
  expect(near(geran, 1 - UNITS.geran.evade!, 0.04), 'an interceptor hit a Geran ' + geran);
  expect(near(f16, 1 - UNITS.fpv.evade! - AIR_VS_AIR_EVADE, 0.04), 'an F-16 hit an FPV ' + f16);
  return 'interceptor on an FPV ' + fpv + ', on a Geran ' + geran + '; F-16 on an FPV ' + f16;
});

check('GZ-54-R3', 'an interceptor outruns a Geran-3, and not a Geran-5', () => {
  expect(UNITS.interceptor.speed === 260, 'interceptor speed ' + UNITS.interceptor.speed);
  expect(UNITS.interceptor.speed > UNITS.geran3.speed, 'slower than a Geran-3');
  expect(UNITS.interceptor.speed < UNITS.geran5.speed, 'faster than a Geran-5');
  return 'interceptor 260, Geran-3 ' + UNITS.geran3.speed + ', Geran-5 ' + UNITS.geran5.speed;
});

// ================================================================== GZ-55: bigger, finer units
console.log('GZ-55 bigger troops and vehicles, drawn finer, with more soldier animation');

check('GZ-55-R1, GZ-55-R2', 'troops and ground vehicles are drawn half as large again, all alike; drones and aircraft are not', () => {
  const base = (k: string) => UNITS[k].r * 1.3 * (UNITS[k].sizeMul || 1);
  for (const k of ['infantry', 'sniper', 'dprk', 'tank', 'ifv', 'truck', 'howitzer'])
    expect(near(drawR(UNITS[k]), base(k) * 1.5, 1e-9), k + ' drawn at ' + drawR(UNITS[k]));
  for (const k of ['fpv', 'mavic', 'lancet', 'geran', 'f16'])
    expect(near(drawR(UNITS[k]), base(k), 1e-9), k + ' drawn at ' + drawR(UNITS[k]));
  const ratio = drawR(UNITS.tank) / drawR(UNITS.infantry);
  expect(near(ratio, base('tank') / base('infantry'), 1e-9), 'a tank beside a squad changed to ' + ratio.toFixed(2));
  return 'ground x' + GROUND_SCALE + ', tank ' + ratio.toFixed(2) + ' times a squad as before';
});

check('GZ-55-R3', 'on High a sprite is painted half as fine again as it is shown, never past 8 a unit or 1024 pixels', () => {
  const was = GFX.high;
  GFX.high = true;
  const hi = artScale(2, 1, 20),
    capped = artScale(2.5, 3, 20),
    big = artScale(2.5, 3, 200);
  GFX.high = false;
  const lo = artScale(2, 1, 20);
  GFX.high = was;
  expect(hi === 3 && lo === 2, 'High ' + hi + ', Low ' + lo + ' at zoom 2');
  expect(capped === 8, 'capped at ' + capped);
  expect(big * 402 <= 1024 + 1e-9, 'a large sprite painted at ' + big);
  return 'zoom 2: High ' + hi + ', Low ' + lo + '; a 400-pixel hull at ' + big;
});

check('GZ-55-R4', 'a squad shows fewer soldiers as it loses health, and each one where it stands', () => {
  const g = quiet();
  const sq = g.spawn('infantry', UA, 500, 500);
  const r = drawR(sq.def);
  const full = squadLayout(sq, r).n;
  sq.hp = sq.def.hp * 0.3;
  const hurt = squadLayout(sq, r);
  sq.hp = 0.01;
  const last = squadLayout(sq, r).n;
  expect(full === 4 && hurt.n === 2 && last === 1, 'standing ' + full + ', ' + hurt.n + ', ' + last);
  expect(hurt.spots.length === 2 && near(hurt.spots[0][0], 0.7 * r, 1e-9), 'spots ' + JSON.stringify(hurt.spots));
  const before = g.hash();
  squadLayout(sq, r);
  expect(g.hash() === before, 'laying out a squad changed the game');
  return 'four, two, one standing';
});

// ================================================================== GZ-56: towns and buildings drawn finer
console.log('GZ-56 towns, houses and buildings drawn finer');

check('GZ-56-R1', 'close up, each house is painted at the pixels of the screen, sharper on High, and from the opening view', () => {
  const was = GFX.high;
  GFX.high = true;
  const hi = houseScale(2, 1),
    far = houseScale(1, 1),
    top = houseScale(ZOOM.max, 2);
  GFX.high = false;
  const lo = houseScale(2, 1);
  GFX.high = was;
  expect(hi === 2.5 && lo === 2, 'at zoom 2: High ' + hi + ', Low ' + lo);
  expect(far >= 1 && top === 4, 'at zoom 1 ' + far + ', at the closest ' + top);
  expect(HOUSE_ZOOM <= ZOOM.base, 'sharp houses start at zoom ' + HOUSE_ZOOM + ', closer than the opening view');
  return 'zoom 2: High ' + hi + ', Low ' + lo + '; at most ' + top;
});

check('GZ-56-R2', 'the houses a town is painted with are kept, one record for each, to be drawn again close up', () => {
  const map = quiet().map;
  const list: House[] = [
    { x: 100, y: 100, w: 12, h: 9, ang: 0.2, col: '#888', park: false, big: false },
    { x: 140, y: 100, w: 30, h: 30, ang: 0, col: '#777', park: true, big: true },
  ];
  const before = houses(map);
  recordHouses(map, list);
  const got = houses(map);
  expect(got.length === 2 && got[1].park, 'kept ' + got.length + ' houses');
  recordHouses(map, before);
  return 'two kept';
});

// ================================================================== GZ-57: a bigger world
console.log('GZ-57 a bigger world: everything drawn half as large again');

check('GZ-57-R1, GZ-57-R2', 'the battle opens half as close again, the wheel goes half as far in again, and as far out', () => {
  expect(ZOOM.base === 1.5, 'opening zoom ' + ZOOM.base);
  expect(ZOOM.max === 2.5 * ZOOM.base && ZOOM.min === 0.25, 'zoom ' + ZOOM.min + ' to ' + ZOOM.max);
  // the cutscenes: a close shot is half as close again, the whole-front overview is not
  expect(shotZoom(1.6) === 1.6 * ZOOM.base && shotZoom(0.25) === 0.25, 'shots at ' + shotZoom(1.6) + ', ' + shotZoom(0.25));
  const v = cineView(),
    d = new Director(v, () => {});
  d.play([{ at: { x: 3000, y: 2000 }, z: 3, dur: 1, move: 1 }]);
  for (let t = 0; t < 1.2; t += 1 / 60) d.step(1 / 60);
  expect(v.cam.z <= ZOOM.max + 1e-9, 'a shot went in to ' + v.cam.z);
  return 'opens at ' + ZOOM.base + ', ' + ZOOM.min + ' to ' + ZOOM.max;
});

check('GZ-57-R3', 'drawing the world bigger does not change the game', () => {
  const a = quiet(),
    b = quiet();
  run(a, 20);
  run(b, 20);
  expect(a.hash() === b.hash(), 'two runs differ');
  return 'the same game';
});

// ================================================================== GZ-58: only troops go through woods, and ploughed lanes
console.log('GZ-58 only troops go through woods, unless a tank has ploughed a lane');

check('GZ-58-R1', 'a vehicle on the road through a wood does not leave it for the trees', () => {
  const g = quiet();
  clearSquads(g, UA);
  clearSquads(g, RU);
  const T = g.terrain;
  // a wood with a road through it, and a point among its trees well off the road
  for (const f of T.forestPx) {
    let p: { x: number; y: number } | null = null;
    for (let k = 0; k < 60 && !p; k++) {
      const x = f.x + (k / 60 - 0.5) * f.r * 2;
      for (const y of [f.y - f.r * 0.4, f.y, f.y + f.r * 0.4])
        if (!p && T.forestAt(x, y) && T.onRoadAt(x, y)) p = { x, y };
    }
    if (!p) continue;
    let q: { x: number; y: number } | null = null;
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]])
      for (const d of [40, 30])
        if (!q && g.thickWood(p.x + dx * d, p.y + dy * d)) q = { x: p.x + dx * d, y: p.y + dy * d };
    if (!q || g.structs.some(s => !s.dead && Math.hypot(s.x - p!.x, s.y - p!.y) < s.r + 30)) continue;
    const u = g.spawn('ifv', UA, p.x, p.y);
    g.apply(UA, { kind: 'move', ids: [u.id], x: q.x, y: q.y, formation: 'line' });
    let among = false;
    run(g, 20, () => {
      if (g.thickWood(u.x, u.y)) among = true;
    });
    expect(!among, 'the IFV drove off the road into the trees');
    const sq = g.spawn('infantry', UA, p.x, p.y);
    g.apply(UA, { kind: 'move', ids: [sq.id], x: q.x, y: q.y, formation: 'line' });
    run(g, 20);
    expect(dist(sq, q) < 20, 'a squad sent the same way ended ' + dist(sq, q).toFixed(0) + ' from the point');
    return 'the IFV stopped ' + dist(u, q).toFixed(0) + ' short, the squad got there';
  }
  throw new Error('no wood with a road through it');
});

check('GZ-58-R2, GZ-58-R3', 'a ploughing tank leaves a lane through the wood that other vehicles drive', () => {
  const { g, T, f, a, b } = acrossWood();
  expect(g.felled.size === 0, 'woods were felled before anyone ploughed');
  const t = g.spawn('tank', UA, a.x, a.y);
  g.apply(UA, { kind: 'mode', ids: [t.id], mode: 'plow' });
  g.apply(UA, { kind: 'move', ids: [t.id], x: b.x, y: b.y, formation: 'line' });
  run(g, 120);
  expect(dist(t, b) < 40, 'the tank ended ' + dist(t, b).toFixed(0) + ' from the far side');
  expect(g.felled.size > 0, 'the tank felled nothing');
  expect(!g.thickWood(f.x, f.y) || Math.abs(t.y - f.y) > 20, 'the middle of the wood on its way still stands');
  // back the other way along the lane: an IFV and a tank not ploughing drive it, through the wood
  for (const type of ['ifv', 'tank']) {
    const u = g.spawn(type, UA, b.x, b.y);
    g.apply(UA, { kind: 'move', ids: [u.id], x: a.x, y: a.y, formation: 'line' });
    let inWood = false,
      among = false;
    run(g, 120, () => {
      if (T.forestAt(u.x, u.y)) inWood = true;
      if (g.thickWood(u.x, u.y)) among = true;
    });
    expect(inWood, 'the ' + type + ' went round the wood, not down the lane');
    expect(!among, 'the ' + type + ' left the lane for the trees');
    expect(dist(u, a) < 40, 'the ' + type + ' ended ' + dist(u, a).toFixed(0) + ' from the far side');
    g.removeUnit(u);
  }
  // the lane is the same in every game that ploughs the same way
  const h = acrossWood().g;
  const t2 = h.spawn('tank', UA, a.x, a.y);
  h.apply(UA, { kind: 'mode', ids: [t2.id], mode: 'plow' });
  h.apply(UA, { kind: 'move', ids: [t2.id], x: b.x, y: b.y, formation: 'line' });
  run(h, 120);
  expect([...h.felled].join() === [...g.felled].join(), 'the lane differs between two runs');
  return g.felled.size + ' squares felled';
});

check('GZ-58-R4', 'a vehicle caught among standing trees drives out to the nearest edge, then on to its goal', () => {
  const { g, T, f, b } = acrossWood();
  // an IFV built in the middle of the wood, a little off its centre, sent to the far side
  const u = g.spawn('ifv', UA, f.x - f.r * 0.3, f.y + f.r * 0.2);
  expect(g.thickWood(u.x, u.y), 'the IFV did not start among the trees');
  g.apply(UA, { kind: 'move', ids: [u.id], x: b.x, y: b.y + f.r * 1.6, formation: 'line' });
  let out = -1;
  for (let s = 0; s < 120 && out < 0; s++) {
    run(g, 0.5);
    if (!T.forestAt(u.x, u.y)) out = s / 2;
  }
  expect(out >= 0, 'the IFV is still in the wood at ' + (u.x | 0) + ', ' + (u.y | 0));
  let back = false;
  run(g, 90, () => {
    if (g.thickWood(u.x, u.y)) back = true;
  });
  expect(!back, 'once out, the IFV drove back into the trees');
  expect(dist(u, { x: b.x, y: b.y + f.r * 1.6 }) < 40, 'the IFV ended ' + dist(u, { x: b.x, y: b.y + f.r * 1.6 }).toFixed(0) + ' from its goal');
  return 'out in ' + out + ' s, then round to its goal';
});

// ================================================================== GZ-59: the computer ploughs lanes
console.log('GZ-59 the computer ploughs lanes through the woods with its tanks');

check('GZ-59-R1, GZ-59-R2', 'a computer tank whose way runs through a wood ploughs across it, then lifts its blade', () => {
  const { g, T, a, b } = acrossWood();
  const bot = makeBot(RU, { x: a.x, y: a.y });
  const t = g.spawn('tank', RU, a.x, a.y);
  t.order = MOVE(b.x, b.y);
  let ploughed = false,
    inWood = false;
  for (let s = 0; s < 120 && dist(t, b) > 30; s++) {
    botPlow(g, bot);
    if (g.modeOf(t) === 'plow') ploughed = true;
    run(g, 1, () => {
      if (T.forestAt(t.x, t.y)) inWood = true;
    });
  }
  expect(ploughed && inWood, 'the tank did not plough through the wood');
  expect(dist(t, b) < 40, 'the tank ended ' + dist(t, b).toFixed(0) + ' from the far side');
  expect(g.felled.size > 0, 'it left no lane');
  botPlow(g, bot);
  expect(g.modeOf(t) === 'mobile', 'past the wood the tank is still in ' + g.modeOf(t));
  // an IFV on the same way is left alone: only tanks plough
  const i = g.spawn('ifv', RU, a.x, a.y + 4);
  i.order = MOVE(b.x, b.y);
  botPlow(g, bot);
  expect(g.modeOf(i) !== 'plow', 'the IFV was put on a plough');
  return g.felled.size + ' squares felled';
});

check('GZ-59-R3', 'a computer tank with open ground ahead, or a road to follow, keeps to Mobile', () => {
  const { g, a } = acrossWood();
  const bot = makeBot(RU, { x: a.x, y: a.y });
  const t = g.spawn('tank', RU, a.x, a.y);
  t.order = MOVE(a.x - 300, a.y);
  expect(woodAhead(g, t, a.x - 300, a.y) < BOT_PLOW.minWood, 'there is wood on the open way');
  for (let s = 0; s < 5; s++) {
    botPlow(g, bot);
    run(g, 1);
    expect(g.modeOf(t) === 'mobile', 'on open ground the tank went to ' + g.modeOf(t));
  }
  const r = g.spawn('tank', RU, a.x, a.y);
  r.order = MOVE(a.x + 600, a.y);
  r.path = [{ x: a.x + 10, y: a.y }];
  botPlow(g, bot);
  expect(g.modeOf(r) === 'mobile', 'a tank following a road went to ' + g.modeOf(r));
  return 'Mobile both times';
});

// ================================================================== GZ-60: craters of every size and shape
console.log('GZ-60 craters of every size and shape');

check('GZ-60-R1, GZ-60-R2', 'each blast leaves its own size of crater, stretched and turned its own way, the same on both copies', () => {
  let lo = Infinity,
    hi = -Infinity,
    round = 0;
  const turns = new Set<number>();
  for (let i = 0; i < 400; i++) {
    const x = 300 + ((i * 137) % 4000) + 0.25 * i,
      y = 200 + ((i * 89) % 2500);
    const a = scorchShape(x, y, 20),
      b = scorchShape(x, y, 20);
    expect(a.k === b.k && a.rot === b.rot && a.str === b.str, 'the same blast painted two ways at ' + x + ', ' + y);
    lo = Math.min(lo, a.k);
    hi = Math.max(hi, a.k);
    if (a.str > 0.97) round++;
    turns.add(Math.floor(a.rot * 4));
  }
  expect(lo >= 0.7 && lo < 0.75 && hi <= 1.35 && hi > 1.3, 'sizes from ' + lo.toFixed(2) + ' to ' + hi.toFixed(2));
  expect(round < 40, round + ' of 400 nearly round');
  expect(turns.size >= 12, 'turned only ' + turns.size + ' ways');
  expect(1.35 * 1.5 < SCORCH_REACH, 'the patch sent to the graphics card is too small for the largest crater');
  return 'sizes ' + lo.toFixed(2) + ' to ' + hi.toFixed(2) + ' times the blast, ' + round + ' of 400 near round';
});

// ================================================================== GZ-61: no white-out, and the weather of your choice
console.log('GZ-61 no white-out, and the weather of your choice');

check('GZ-61-R1', 'a battle started with a fixed weather keeps it to the end, whatever fronts would have come', () => {
  for (const kind of ['clear', 'rain', 'fog', 'snow'] as const) {
    const g = quiet({ seed: 7, weather: kind });
    expect(g.fixedWeather === kind && g.weather.kind === kind, kind + ': started as ' + g.weather.kind);
    for (let i = 0; i < Math.round(900 / DT); i++) {
      g.tick(DT);
      if (g.weather.kind !== kind) throw new Error(kind + ' turned to ' + g.weather.kind + ' at ' + g.gameTime.toFixed(0) + ' s');
    }
    expect(JSON.parse(JSON.stringify(g.weather)).until > 1e8, kind + ': the weather does not survive being saved');
  }
  return 'clear, rain, fog and snow each held for 15 minutes';
});

check('GZ-61-R2', 'a battle started with changing weather still has fronts roll in', () => {
  const g = quiet({ seed: 7, weather: 'changing' });
  expect(g.fixedWeather === null, 'changing weather was fixed');
  const kinds = new Set<string>([g.weather.kind]);
  for (let i = 0; i < Math.round(1800 / DT); i++) {
    g.tick(DT);
    kinds.add(g.weather.kind);
  }
  expect(kinds.size >= 2, 'only ' + [...kinds].join(', ') + ' in half an hour');
  expect(Object.keys(WEATHER_CHOICES).join(',') === 'changing,clear,rain,fog,snow', 'the choices are ' + Object.keys(WEATHER_CHOICES));
  return [...kinds].join(', ') + ' in half an hour';
});

check('GZ-61-R3', 'nine smoke puffs over the same spot never cover it fully, and lit smoke and light stay under white', () => {
  const cover = 1 - Math.pow(1 - GLARE.smokeAlpha, 9);
  expect(cover < 0.96, 'nine puffs cover ' + (cover * 100).toFixed(0) + '%');
  expect(GLARE.smokeMax < 0.9, 'lit smoke reaches ' + GLARE.smokeMax);
  expect(GLARE.bloomMax <= 0.5 && GLARE.adapt > 0 && GLARE.air <= 0.4, 'bloom ' + GLARE.bloomMax + ', air ' + GLARE.air);
  const glsl = glareGlsl();
  for (const name of ['GLARE_SMOKE_ALPHA', 'GLARE_SMOKE_MAX', 'GLARE_BLOOM_MAX', 'GLARE_ADAPT', 'GLARE_AIR'])
    expect(PART_FS.includes(name) || FINAL_FS.includes(name), name + ' is not used by the shaders');
  expect(FINAL_FS.includes(glsl) && PART_FS.includes(glsl), 'the shaders do not carry the glare numbers');
  return 'nine puffs cover ' + (cover * 100).toFixed(0) + '%, lit smoke at most ' + GLARE.smokeMax + ', any glow lifts the scene at most ' + GLARE.air;
});

// ================================================================== GZ-62: snappy on a laptop's built-in graphics
console.log('GZ-62 snappy on a laptop\'s built-in graphics');

/** run the governor for `secs` at 60 frames a second against a card whose cost grows with the pixels */
function govern(res: Resolution, secs: number, costAt1: number, dpr: number, timed = true, unseenAt1 = 0): number {
  let changes = 0;
  for (let t = 0; t < secs; t += 1 / 60) {
    const gpu = costAt1 * res.rp * res.rp,
      // the 2D drawing the card's timer does not see
      work = gpu + unseenAt1 * res.rp * res.rp;
    // a frame waits for the screen: 16.7 ms when the card keeps up, else the work rounded up to the next one
    const frame = Math.ceil(Math.max(work, 1) / 16.67) * 16.67;
    if (res.update(frame / 1000, frame, timed ? gpu : NaN, dpr)) changes++;
  }
  return changes;
}

check('GZ-62-R1', 'a card that cannot keep up gets fewer pixels until it does, and one with room gets them back', () => {
  const slow = new Resolution();
  govern(slow, 20, 31, 1.5);
  expect(slow.rp <= 0.7 && 31 * slow.rp * slow.rp < RES_TUNE.downMs, 'a slow card stays at ' + slow.rp);
  const fast = new Resolution();
  govern(fast, 30, 4, 1.5);
  expect(fast.rp === 1.5, 'a fast card stops at ' + fast.rp + ', not the screen\'s 1.5');
  const one = new Resolution();
  govern(one, 30, 2, 1);
  expect(one.rp === 1, 'never finer than a screen of pixel ratio 1: ' + one.rp);
  // without the card's timer it reads the time between frames, and still settles
  const blind = new Resolution();
  govern(blind, 30, 25, 2, false);
  expect(25 * blind.rp * blind.rp < 17 && blind.rp >= 0.6, 'without a timer it settles at ' + blind.rp);
  // a hidden tab: a second between frames says nothing
  const hid = new Resolution();
  for (let i = 0; i < 30; i++) hid.update(1, 1000, NaN, 1.5);
  expect(hid.rp === RES_TUNE.start, 'a hidden tab moved it to ' + hid.rp);
  return 'slow card ' + slow.rp + ', fast card ' + fast.rp + ', no timer ' + blind.rp;
});

check('GZ-62-R2', 'the resolution does not bounce: a step up that fails is not tried again for a minute', () => {
  // the timer sees 6 ms at 1 and promises room for 1.15, but 9 ms of 2D drawing it cannot see make 1.15 miss frames
  const r = new Resolution();
  const changes = govern(r, 125, 6, 1.5, true, 9);
  expect(changes <= 5, changes + ' changes in two minutes');
  expect(r.rp === 1, 'settled at ' + r.rp);
  const steady = new Resolution();
  const calm = govern(steady, 120, 8, 1.5);
  expect(calm <= 1, 'a card with room changed ' + calm + ' times');
  return changes + ' changes in two minutes at the edge, holding at ' + r.rp;
});

check('GZ-62-R3', 'a building is painted a little finer than shown, in few steps, and never over 1024 pixels', () => {
  const steps = new Set<number>();
  for (let px = 0.2; px <= 6; px += 0.01) {
    const half = 40,
      k = bodyScale(px, half);
    expect(k >= Math.min(px * 1.25, 1024 / (half * 2)) - 1e-9, 'at ' + px.toFixed(2) + ' painted at ' + k);
    expect(k * half * 2 <= 1024 + 1e-6, 'over 1024 pixels at ' + px.toFixed(2));
    steps.add(k);
  }
  expect(steps.size <= 12, steps.size + ' steps from zoomed out to close up');
  const trench = { r: 10, def: {} } as unknown as Struct;
  expect(bodyHalf(trench) >= 24, 'a trench\'s zigzag reaches 20 but its picture only ' + bodyHalf(trench));
  return steps.size + ' steps across the zooms';
});

check('GZ-62-R4', 'the battlefield art is drawn with plain smoothing: no costly filter left on the canvas', () => {
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'game', 'render');
  const hits: string[] = [];
  for (const f of readdirSync(dir))
    if (f.endsWith('.ts') && /imageSmoothingQuality\s*=\s*'(high|medium)'/.test(readFileSync(join(dir, f), 'utf8'))) hits.push(f);
  expect(!hits.length, 'costly smoothing in ' + hits.join(', '));
  return 'none';
});

// ================================================================== GZ-63: smooth when zoomed out
console.log('GZ-63 smooth when zoomed out');
const renderSrc = (f: string) =>
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'game', 'render', f), 'utf8');

check('GZ-63-R1', 'zoomed out, the ground is read from a copy of the map a third as wide, still about a pixel a texel', () => {
  expect(FAR_GROUND >= 3, 'the far copy is ' + FAR_GROUND + ' times smaller, not 3');
  // the map is painted at up to 1.5 pixels a map unit; at the switch the screen shows 1 / (zoom x pixel ratio) units
  const texel = FAR_GROUND / 1.5,
    pixel = 1 / (FAR_GROUND_ZOOM * 1.5),
    span = texel / pixel;
  expect(span <= 1.25, 'a far texel spans ' + span.toFixed(2) + ' screen pixels at the switch');
  expect(/u_cam\.z < FAR_GROUND_ZOOM[\s\S]{0,200}u_groundFar/.test(GROUND_FS), 'the ground shader does not read the far copy when far');
  expect(GROUND_FS.includes('const float FAR_GROUND_ZOOM = ' + FAR_GROUND_ZOOM.toFixed(3)), 'the shader switches at another zoom');
  expect(/stamp\([\s\S]*?farTex[\s\S]*?\n  \}/.test(renderSrc('gpu/frame.ts')), 'craters are not painted into the far copy');
  return 'a third as wide, ' + span.toFixed(2) + ' px a texel at zoom ' + FAR_GROUND_ZOOM;
});

check('GZ-63-R2', 'the slow fields of the air are worked out at a quarter size, not for every pixel', () => {
  let main = FINAL_FS.slice(FINAL_FS.indexOf('void main'));
  // what may keep its own noise: the opening's cloud deck and the puddles of a wet day
  main = main.replace(/if \(u_clouds > 0\.001\) \{[\s\S]*?col = mix\(col, cc, a\);/, '').replace(/if \(u_wet > 0\.01[\s\S]*?\n  \}/, '');
  const left = (main.match(/fbm\(/g) || []).length;
  expect(!left, left + ' noise fields still worked out per pixel in the last pass');
  for (const ch of ['r', 'g', 'b', 'a']) expect(main.includes('air.' + ch), 'the last pass does not read air.' + ch);
  const fields = (AIR_FS.slice(AIR_FS.indexOf('void main')).match(/fbm\(/g) || []).length;
  expect(fields >= 5, 'the air pass works out ' + fields + ' fields');
  expect(/this\.air = target\(gl, quarter\(w\), quarter\(h\)/.test(renderSrc('gpu/frame.ts')), 'the air is not a quarter-size target');
  return fields + ' fields at a quarter size; none per pixel';
});

check('GZ-63-R3', 'zoomed far out, heat haze and the wheat flicker are left out and the shading takes half the samples', () => {
  expect(FAR_ZOOM === 0.5, 'far detail switches at ' + FAR_ZOOM);
  expect(/if \(high && z >= FAR_ZOOM\)\s*\n\s*for \(const h of heatSources/.test(renderSrc('renderer.ts')), 'heat haze is gathered when far');
  expect(/far: z < FAR_ZOOM/.test(renderSrc('renderer.ts')), 'the last pass is not told when it is far');
  expect(/u_far > 0\.5 \? 4 : 8/.test(FINAL_FS), 'the shading does not halve its samples when far');
  expect(/flick = u_far > 0\.5 \? 0\.0/.test(FINAL_FS), 'the wheat still flickers when far');
  return 'below zoom ' + FAR_ZOOM;
});

// ================================================================== GZ-64: smooth when zoomed in close
console.log('GZ-64 smooth when zoomed in close');
/** a stand-in canvas: the caches only read its size */
const fakeCv = (n: number) => ({ width: n, height: n }) as unknown as HTMLCanvasElement;

check('GZ-64-R1', 'pictures are painted for the pixels the battlefield is drawn at, not the screen\'s own', () => {
  const r = renderSrc('renderer.ts'),
    u = renderSrc('units.ts');
  expect(/PAINT\.ratio = rp;/.test(r), 'the renderer does not paint for its resolution');
  expect((r.match(/drawHouses\([^)]*PAINT\.ratio/g) || []).length === 2, 'the houses are painted for the screen');
  expect(!/v\.dpr/.test(u) && (u.match(/PAINT\.ratio/g) || []).length >= 2, 'vehicles or soldiers are painted for the screen');
  const was = GFX.high;
  GFX.high = true;
  const before = artScale(2.5, 1.5, 20),
    after = artScale(2.5, 1, 20);
  GFX.high = was;
  const share = (after * after) / (before * before);
  expect(share < 0.5, 'at zoom 2.5, drawn at 1.0 on a 1.5 screen, a vehicle keeps ' + (share * 100).toFixed(0) + '% of its pixels');
  return 'a vehicle at zoom 2.5: ' + (share * 100).toFixed(0) + '% of the pixels it had';
});

check('GZ-64-R2', 'past the frame\'s painting time a picture waits, the nearest step painted standing in', () => {
  const pics = new Pictures(1e9);
  const tally = { n: 0 },
    painted = () => tally.n;
  const paint = (n: number) => () => {
    tally.n++;
    const t = performance.now();
    while (performance.now() - t < 0.2) {
      /* a picture that takes a moment */
    }
    return fakeCv(n);
  };
  paintFrame(1);
  const a = pics.get('tank', 2, paint(40));
  expect(a?.step === 2 && painted() === 1 && PAINT.spent >= 0.2, 'with time left the step was not painted and counted');
  pics.get('tank', 4, paint(80));
  PAINT.spent = PAINT.budget;
  const b = pics.get('tank', 2.83, paint(56));
  expect(b?.step === 4 && painted() === 2, 'out of time: stood in with ' + b?.step + ', painted ' + painted());
  const c = pics.get('tank', 1.5, paint(30));
  expect(c?.step === 2, 'out of time: the nearer smaller step did not stand in (' + c?.step + ')');
  expect(pics.nearest('tank', Math.sqrt(8)) === 4, 'a tie did not go to the finer step');
  const skip = pics.get('house', 2, paint(40), 'skip');
  expect(skip === undefined && painted() === 2, 'a town block with no step held was painted out of time');
  const must = pics.get('soldier', 2, paint(20));
  expect(must?.step === 2 && painted() === 3, 'a soldier with no step held was not painted');
  paintFrame(1);
  const d = pics.get('tank', 2.83, paint(56));
  expect(d?.step === 2.83 && painted() === 4, 'the next frame did not paint the waiting step');
  return 'a step held stands in; the next frame paints it';
});

check('GZ-64-R3', 'each kind of picture is held to a number of pixels, the least recently drawn dropped first', () => {
  const pics = new Pictures(100 * 100 * 3);
  paintFrame(1);
  for (const k of ['a', 'b', 'c']) pics.get(k, 1, () => fakeCv(100));
  pics.get('a', 1, () => fakeCv(100));
  pics.get('d', 1, () => fakeCv(100));
  expect(pics.size === 3 && pics.pixels === 30000, 'holds ' + pics.size + ' pictures, ' + pics.pixels + ' pixels');
  PAINT.spent = PAINT.budget;
  expect(pics.nearest('b', 1) === undefined, 'the least recently drawn was not the one dropped');
  expect(pics.nearest('a', 1) === 1 && pics.nearest('c', 1) === 1, 'a picture drawn since was dropped');
  paintFrame(1);
  return '3 of 4 kept; the oldest went';
});

// ================================================================== GZ-65: the first zoom into a new town smooth
console.log('GZ-65 the first zoom into a new town as smooth as the second');

check('GZ-65-R1', 'a frame paints at most 400,000 pixels and 12 pictures; past either, a picture waits', () => {
  const pics = new Pictures(1e9),
    made = () => PAINT.made,
    pixels = () => PAINT.painted;
  expect(PAINT.maxPixels === 400e3 && PAINT.maxNew === 12, 'the budgets are ' + PAINT.maxPixels + ' pixels, ' + PAINT.maxNew + ' pictures');
  paintFrame(1);
  for (let i = 0; i < 4; i++) pics.get('block' + i, 2, () => fakeCv(320));
  expect(!paintRoom() && PAINT.painted >= PAINT.maxPixels, 'room left after ' + PAINT.painted + ' pixels');
  let painted = 0;
  const stood = pics.get('block0', 3, () => (painted++, fakeCv(480)));
  expect(stood?.step === 2 && painted === 0, 'past the pixels a missing step was painted, not stood in for');
  paintFrame(1);
  for (let i = 0; i < 12; i++) pics.get('sprite' + i, 2, () => fakeCv(10));
  expect(!paintRoom() && made() === 12, 'room left after ' + made() + ' pictures');
  paintFrame(1);
  for (let i = 0; i < 40; i++) pics.get('blank' + i, 2, () => null);
  expect(paintRoom() && made() === 0 && pixels() === 0, 'blank pictures counted against the budget');
  paintFrame(1);
  return '400k pixels or 12 pictures a frame; blank ones free';
});

check('GZ-65-R2', 'a block of houses at the finest step fits within one frame\'s pixels', () => {
  const src = renderSrc('houses.ts');
  const tile = Number(/const TILE = (\d+)/.exec(src)?.[1]),
    max = Number(/MAX_SCALE = (\d+)/.exec(src)?.[1]);
  expect(tile > 0 && max > 0, 'the tile size or finest step was not found');
  expect(houseScale(50, 3) === max, 'the finest step is ' + houseScale(50, 3) + ', not ' + max);
  const px = Math.ceil(tile * max) ** 2;
  expect(px <= PAINT.maxPixels, 'a block at the finest step is ' + px + ' pixels, over ' + PAINT.maxPixels);
  expect(
    /function tile\([^)]*\)[^{]*\{\s*\/\/[^\n]*\n\s*if \(!gridOf\.get\(map\)\?\.get\(key\(tx, ty\)\)\?\.length\) return null;/.test(src),
    'a block with no houses still goes to the cache'
  );
  return 'tiles of ' + tile + ' units: ' + Math.ceil(tile * max) + '² pixels at the finest';
});

check('GZ-65-R3', 'while the view rests, the spare budget paints ahead what a zoom in would show', () => {
  const r = renderSrc('renderer.ts');
  expect(/this\.drawOver\(ctx, g, v, now, cam\);\s*end\('over'\);\s*mark\('ahead'\);\s*this\.paintAhead\(g, v, now, rp\);/.test(r), 'painting ahead does not follow the frame');
  expect(/\+\+this\.rest < AHEAD\.rest/.test(r) && /PAINT\.made > 0/.test(r) && /!paintRoom\(\)\) return;/.test(r), 'painting ahead does not wait for rest, or runs on a frame that painted');
  expect(/v\.mouse\.inside \? v\.mouse\.x/.test(r) && /x0 = v\.cam\.x \+ mx \/ z - mx \/ zn/.test(r), 'the view ahead is not the one a zoom about the pointer shows');
  expect(/drawStruct\(c, s, now\)/.test(r) && /drawUnit\(c, u, now, seen\)/.test(r) && /drawHouses\(c, g\.map, \[x0, y0, x1, y1\], zn, rp\)/.test(r), 'buildings, units or houses are not painted ahead');
  expect(AHEAD.on && AHEAD.rest === 20, 'off, or rests ' + AHEAD.rest + ' frames');
  expect(AHEAD.step > 1 && AHEAD.step <= Math.pow(2, 0.25) + 1e-9, 'steps of ' + AHEAD.step + ' skip a sprite step');
  expect(Math.pow(AHEAD.step, AHEAD.steps) >= 4 - 1e-9, 'reaches only ' + Math.pow(AHEAD.step, AHEAD.steps).toFixed(2) + ' times in');
  return AHEAD.steps + ' steps of ' + AHEAD.step.toFixed(3) + ', out to ' + Math.pow(AHEAD.step, AHEAD.steps).toFixed(1) + '×';
});

// ================================================================== GZ-66: smooth through a fight in a town
console.log('GZ-66 smooth through a fight in a town');
/** the body of the frame's crater stamp */
const stampSrc = () => {
  const src = renderSrc('gpu/frame.ts'),
    at = src.indexOf('  private stamp(');
  expect(at > 0, 'the stamp was not found');
  return src.slice(at, src.indexOf('\n  }\n', at));
};

check('GZ-66-R1', 'a crater shrinks only its own patch for the far copy, never the whole map', () => {
  const s = stampSrc(),
    src = renderSrc('gpu/frame.ts');
  const fromMap = s.match(/drawImage\(cv,[^)]*\)/g) || [];
  expect(fromMap.length === 1, 'the stamp draws from the whole map ' + fromMap.length + ' times');
  expect(/drawImage\(cv, x0, y0, x1 - x0, y1 - y0, 0, 0, x1 - x0, y1 - y0\)/.test(s), 'the patch is not copied out at its own size');
  expect(/fx\.drawImage\(patch, 0, 0, patch\.width, patch\.height, 0, 0, patch\.width \/ F, patch\.height \/ F\)/.test(s), 'the far patch is not shrunk from the patch');
  expect(!/farCv/.test(src), 'a small copy of the map is still kept to draw from');
  return 'one copy out of the map; the far patch from it';
});

check('GZ-66-R2', 'the patch lies on whole texels of the far copy, and goes up to those texels', () => {
  const s = stampSrc();
  for (const [v, e] of [['x0', 'x - pad'], ['y0', 'y - pad']] as const)
    expect(new RegExp(v + ' = Math\\.max\\(0, Math\\.floor\\(\\(\\(' + e.replace(/[-]/g, '\\-') + '\\) \\* k\\) / F\\) \\* F\\)').test(s), v + ' is not on a whole far texel');
  for (const [v, e] of [['x1', 'x \\+ pad'], ['y1', 'y \\+ pad']] as const)
    expect(new RegExp(v + ' = Math\\.min\\(cv\\.(width|height), Math\\.ceil\\(\\(\\(' + e + '\\) \\* k\\) / F\\) \\* F\\)').test(s), v + ' is not on a whole far texel');
  expect(/const F = FAR_GROUND/.test(s), 'the texel is not FAR_GROUND');
  expect(/texSubImage2D\(gl\.TEXTURE_2D, 0, x0 \/ F, y0 \/ F, gl\.RGBA, gl\.UNSIGNED_BYTE, fp\)/.test(s), 'the far patch does not go up at the patch\'s corner');
  return 'corners on multiples of ' + FAR_GROUND;
});

// ================================================================== GZ-67: smooth through a big drone battle
console.log('GZ-67 smooth through a big drone battle');

/** the ticks until `u` has a target, and the game's tick count then; -1 if none within `max` */
function firstSight(g: Game, u: Unit, max: number): [number, number] {
  for (let i = 1; i <= max; i++) {
    g.tick(DT);
    if (u.target) return [i, g.ticks];
  }
  return [-1, g.ticks];
}

check('GZ-67-R1', 'a hunting drone with nothing to strike looks for a target on its own tick of every few', () => {
  expect(SEEK.every > 1, 'drones still look every tick');
  expect((SEEK.every - 1) * DT <= 0.05 + 1e-9, 'a target can be found ' + ((SEEK.every - 1) * DT * 1000).toFixed(0) + ' ms late, past 50');
  const seen = new Set<number>();
  for (let k = 0; k < SEEK.every; k++) {
    const g = quiet();
    g.grant(UA, 'auto3');
    for (let j = 0; j < k; j++) g.spawn('infantry', RU, 300 + j * 30, 300).dead = true;
    const enemy = g.spawn('infantry', RU, 1500, 1350);
    const fpv = g.spawn('fpv', UA, 1500, 1500);
    fpv.mode = 'hunt';
    const [n, at] = firstSight(g, fpv, 60);
    expect(n > 0, 'the drone never took the squad 150 away');
    expect(n <= SEEK.every + 1, 'the drone took ' + n + ' ticks to find the squad');
    expect(fpv.target === enemy, 'the drone took something else');
    expect((at + fpv.id) % SEEK.every === 0, 'the drone looked on tick ' + at + ', not its own');
    seen.add(at % SEEK.every);
  }
  expect(seen.size > 1, 'every drone looks on the same tick');
  return 'every ' + SEEK.every + ' ticks, staggered by id';
});

check('GZ-67-R2', 'a unit with nothing in its sights looks for a target on its own tick of every few', () => {
  const g = quiet();
  const tank = g.spawn('tank', UA, 1500, 1500);
  run(g, 0.2);
  const enemy = g.spawn('infantry', RU, 1500, 1500 - Math.min(200, g.rangeOf(tank) * 0.8));
  const [n, at] = firstSight(g, tank, 60);
  expect(n > 0, 'the tank never took the squad in its range');
  expect(n <= SEEK.every + 1, 'the tank took ' + n + ' ticks to find the squad');
  expect(tank.target === enemy, 'the tank took something else');
  expect((at + tank.id) % SEEK.every === 0, 'the tank looked on tick ' + at + ', not its own');
  return 'found in ' + n + ' ticks';
});

check('GZ-67-R3', 'an aircraft\'s shadow is one cached picture, not an outline filled every frame', () => {
  const u = renderSrc('units.ts');
  const at = u.indexOf('  if (alt) {'),
    branch = u.slice(at, u.indexOf('} else {', at));
  expect(at > 0, 'the shadow branch for aircraft is gone');
  expect((branch.match(/drawImage\(/g) || []).length === 1, 'the aircraft shadow is not one picture');
  expect(/airShadow\(d\.shape, r, alt,/.test(branch), 'the aircraft shadow is not the cached airShadow');
  expect(!/shapePath|\.fill\(\)/.test(branch), 'the aircraft shadow still fills its outline every frame');
  expect(/function airShadow[\s\S]*?softShadow\(\)[\s\S]*?shapePath\(c, shape,/.test(u), 'the cached shadow does not hold the blot and the outline');
  return 'blot and outline in one picture';
});

check('GZ-67-R4', 'an aircraft\'s rotors or propeller are painted into its picture at a few blade positions', () => {
  const a = renderSrc('aircraft.ts'),
    v = renderSrc('vehicles.ts');
  expect(SPIN.steps >= 4 && SPIN.rate === 22, 'the blades are painted at ' + SPIN.steps + ' positions, turning every ' + SPIN.rate + ' ms');
  expect(!/(rotor|prop)\([^)]*a\.now/.test(a), 'a rotor or propeller is still turned by the clock as it is drawn');
  expect((a.match(/^\s*spin: /gm) || []).length + (a.match(/spin: jet \?/g) || []).length >= 7, 'not every bladed airframe has its blades as spin');
  expect(/whole = spriteIfRoom\(base \+ '\|S' \+ \(rich \? q : '-'\) \+ k,/.test(v), 'the airframe and its blades are not one picture');
  expect(/model\.spin!\(s, a, \(k \* Math\.PI\) \/ SPIN\.steps\)/.test(v), 'the blades are not painted at the step shown');
  expect(/if \(spinLive\) model\.spin!\(c, a, now \/ SPIN\.rate \+ u\.id\)/.test(v), 'while its picture waits, the blades are not drawn live');
  return SPIN.steps + ' blade positions';
});

check('GZ-67-R5', 'ruts in the mud age by the clock they were stamped with', () => {
  const r = renderSrc('renderer.ts');
  expect(/private recordRuts\(g: Game, now: number\) \{\s*this\.rutClock = now;/.test(r), 'the ruts do not keep the frame clock');
  expect(/const now = this\.rutClock,/.test(r), 'the ruts are aged by another clock');
  expect(/if \(age >= 1 \|\| age < 0\) continue;/.test(r), 'a rut from ahead of the clock is still drawn');
  return 'one clock';
});

// ================================================================== GZ-68: explosions, fires and vivid troops
console.log('GZ-68 smooth through explosions and fires, and troops in vivid colours');

check('GZ-68-R1', 'smoke is drawn at half the screen\'s size and laid over in one pass; debris and rings stay sharp', () => {
  const fx = new Particles();
  fx.boom(1000, 1000, 45);
  fx.update(1);
  fx.update(120);
  const buf = new Float32Array(8 * 6000),
    kinds = (group: 'smoke' | 'solid' | 'glow') => {
      const n = fx.pack(buf, 0, group, 0, 0, 4000, 4000),
        out = new Set<number>();
      for (let i = 0; i < n; i++) out.add(buf[i * 8 + 4]);
      return out;
    };
  const soft = kinds('smoke'),
    hard = kinds('solid'),
    glow = kinds('glow');
  expect(soft.size > 0 && hard.size > 0 && glow.size > 0, 'a blast did not give all three groups');
  expect([...soft].every(k => k === 0 || k === 1 || k === 11), 'something other than smoke or spray is a soft puff: ' + [...soft]);
  expect([...hard].every(k => k === 4 || k === 5 || k === 7), 'something other than debris, dirt or a ring is a hard bit: ' + [...hard]);
  expect([...glow].every(k => k === 2 || k === 3 || k === 6 || k === 8), 'something that does not glow is added as light: ' + [...glow]);
  const f = renderSrc('gpu/frame.ts'),
    r = renderSrc('renderer.ts');
  expect(/this\.smoke = target\(gl, half\(w\), half\(h\)\)/.test(f), 'the smoke layer is not half the screen\'s size');
  expect(/const halfSmoke = f\.nSmoke > 0 && !f\.ultra/.test(f), 'the smoke is not drawn at half size, or is on Ultra too');
  expect(/this\.particles\(0, f\.nSmoke, cam, f, this\.smoke!\.w, this\.smoke!\.h\)/.test(f), 'the soft puffs are not drawn into the smoke layer');
  expect(/bindTex\(gl, pc, 'u_tex', 0, this\.smoke!\.tex\);\s*this\.full\(\);\s*if \(f\.nNormal > f\.nSmoke\) this\.particles\(f\.nSmoke, f\.nNormal - f\.nSmoke, cam, f, w, h\)/.test(f), 'the hard bits are not drawn at full size over the laid smoke');
  expect(/pack\(P, 0, 'smoke'[\s\S]*?const nSmoke = nN;\s*if \(this\.fx\.enabled\) nN \+= this\.fx\.pack\(P, nN, 'solid'/.test(r), 'the soft puffs are not packed ahead of the hard bits');
  return soft.size + ' soft, ' + hard.size + ' hard, ' + glow.size + ' glowing kinds';
});

check('GZ-68-R2', 'a wreck\'s cross and label are one cached picture', () => {
  const s = renderSrc('structures.ts');
  const at = s.indexOf('export function drawWreck('),
    body = s.slice(at).split(/\r?\n\}\r?\n/)[0];
  expect(at > 0, 'drawWreck is gone');
  expect((body.match(/drawImage\(/g) || []).length === 1, 'a wreck is not drawn as one picture');
  expect(/wreckMark\(w\.value, scale\)/.test(body), 'a wreck is not drawn from the cached wreckMark');
  expect(!/strokeText|fillText|stroke\(\)/.test(body), 'a wreck still draws its text or cross every frame');
  expect(/const wreckMarks = new Pictures\(/.test(s), 'the wreck marks are not held as pictures');
  return 'one picture';
});

/** the lightness (0 to 1) and saturation of a colour #rrggbb, in HSL */
function hsl(hex: string): { l: number; s: number } {
  const n = parseInt(hex.slice(1), 16),
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(x => x / 255),
    max = Math.max(...c),
    min = Math.min(...c),
    l = (max + min) / 2;
  return { l, s: max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1)) };
}

check('GZ-68-R3', 'the ring under a soldier, vehicle or drone is in its side\'s bright colour, nearly solid, with a tint', () => {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    return 0.3 * ((n >> 16) & 255) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255);
  };
  try {
    for (const p of ['standard', 'colourblind'] as const) {
      setPalette(p);
      for (const t of [UA, RU])
        expect(lum(TEAMS[t].bright) > lum(TEAMS[t].color), p + ': side ' + t + '\'s bright ' + TEAMS[t].bright + ' is not lighter than ' + TEAMS[t].color);
    }
  } finally {
    setPalette('standard');
  }
  expect(TROOP_LOOK.ring.alpha >= 0.8 && TROOP_LOOK.vehicleRing.alpha >= 0.8 && TROOP_LOOK.airRing.alpha >= 0.7, 'the rings are faint');
  expect(TROOP_LOOK.tint > 0 && TROOP_LOOK.tint <= 0.3, 'the tint is ' + TROOP_LOOK.tint);
  const so = renderSrc('soldiers.ts'),
    ve = renderSrc('vehicles.ts');
  expect(/c\.fillStyle = TEAMS\[team\]\.bright;\s*c\.fill\(\);[\s\S]{0,300}c\.strokeStyle = TEAMS\[team\]\.bright;/.test(so), 'the squad\'s ring is not the bright colour with a tint');
  expect(/c\.fillStyle = TEAMS\[team\]\.bright;\s*c\.fill\(\);[\s\S]{0,200}c\.strokeStyle = TEAMS\[team\]\.bright;/.test(ve), 'the vehicle\'s ring is not the bright colour with a tint');
  expect(/globalAlpha = TROOP_LOOK\.airRing\.alpha;\s*c\.strokeStyle = TEAMS\[team\]\.bright;/.test(ve), 'the aircraft\'s ring is not the bright colour');
  return TEAMS[UA].bright + ' and ' + TEAMS[RU].bright;
});

check('GZ-68-R4', 'camouflage, helmets and kit are painted richer than their base colours', () => {
  const base = hsl('#56603a'),
    rich = hsl(vivid('#56603a'));
  expect(TROOP_LOOK.saturate > 1 && TROOP_LOOK.lighten >= 1, 'vivid does not enrich');
  expect(rich.s > base.s + 0.05 && rich.l > base.l, 'vivid did not make an olive richer: ' + vivid('#56603a'));
  expect(vivid('#808080') === '#8d8d8d', 'vivid tinted a grey: ' + vivid('#808080'));
  const so = renderSrc('soldiers.ts'),
    ve = renderSrc('vehicles.ts');
  expect(/const CAMO: \[string, string, string\]\[\] = \[[\s\S]*?\]\.map\(t => t\.map\(x => vivid\(x\)\)/.test(ve), 'the camouflage is not painted through vivid');
  for (const name of ['HELMET', 'CARRIER', 'KIT'])
    expect(new RegExp('const ' + name + '[^=]*= rich\\(').test(so), name + ' is not painted through vivid');
  expect(/const LEGS = \[[^\]]*\]\.map\(x => vivid\(x\)\)/.test(so), 'the trousers are not painted through vivid');
  return vivid('#56603a') + ' from #56603a';
});

check('GZ-68-R5', 'the tape on a soldier\'s arm is yellow for Ukraine and red for Russia', () => {
  const [ua, ru] = TROOP_LOOK.tape.map(x => parseInt(x.slice(1), 16)).map(n => [(n >> 16) & 255, (n >> 8) & 255, n & 255]);
  expect(ua[0] > 200 && ua[1] > 180 && ua[2] < 100, 'Ukraine\'s tape is not yellow: ' + TROOP_LOOK.tape[0]);
  expect(ru[0] > 200 && ru[1] < 90 && ru[2] < 90, 'Russia\'s tape is not red: ' + TROOP_LOOK.tape[1]);
  expect(/TROOP_LOOK\.tape\[team\]/.test(renderSrc('soldiers.ts')), 'the tape is not drawn in TROOP_LOOK.tape');
  return TROOP_LOOK.tape.join(' and ');
});

// ---------------------------------------------------------------- the result
const here = dirname(fileURLToPath(import.meta.url));
const specs = join(here, '..', '..', 'specs');
let total = 0;
for (const f of readdirSync(specs))
  if (/^GZ-\d+-.*\.md$/.test(f))
    total += (readFileSync(join(specs, f), 'utf8').match(/^- \*\*GZ-\d+-R\d+\*\*/gm) || []).length;
console.log();
console.log(
  passed +
    ' checks passed, ' +
    failures.length +
    ' failed; ' +
    covered.size +
    ' of ' +
    total +
    ' requirements have a check.'
);
if (failures.length) {
  console.log('RESULT: FAILED. ' + failures.join('; '));
  process.exit(1);
}
console.log('RESULT: PASSED.');
