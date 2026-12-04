import type { UnitDef, StructDef, FormationType, Kit } from './data';

export interface Pt {
  x: number;
  y: number;
}

export type OrderKind = 'idle' | 'move' | 'attack' | 'bombard' | 'dig';
export interface Order {
  kind: OrderKind;
  x: number;
  y: number;
  target: Entity | null;
  /** attack-move: stop and fight anything met on the way, then carry on */
  amove?: boolean;
  /** a fire mission of one smoke round */
  smoke?: boolean;
  /** digging in to lay a minefield, not a trench */
  mine?: boolean;
  /** working on the bank to put a pontoon bridge across the river here */
  bridge?: Pt;
  /** changing to this kit */
  kit?: Kit;
}

export interface Unit {
  id: number;
  isUnit: true;
  isStruct?: false;
  type: string;
  def: UnitDef;
  team: number;
  x: number;
  y: number;
  hp: number;
  order: Order;
  target: Entity | null;
  cool: number;
  dead: boolean;
  seenBy: [boolean, boolean];
  angle: number;
  netsSeen: number[];
  dest: Struct | Site | Pt | null;
  jamT: number;
  salvoLeft: number;
  salvoT: number;
  salvoAt?: { x: number; y: number; spread: number } | null;
  path?: Pt[] | null;
  goalKey?: string | null;
  bestD?: number;
  stallT?: number;
  detour?: Pt | null;
  cover?: string;
  onRoad?: boolean;
  operator?: Unit | null;
  drones?: Unit[];
  grounded?: boolean;
  lostT?: number;
  batt?: number;
  landed?: boolean;
  rechargeT?: number;
  grace?: number;
  digT?: number;
  morale?: number;
  /** supplies carried by a squad or a vehicle (0 to 100); supplies carried by a supply truck */
  rations?: number;
  food?: number;
  shaken?: boolean;
  swarm?: Swarm | null;
  cargo?: string;
  src?: Site | null;
  value?: number;
  stuck?: number;
  nation?: number;
  waitT?: number;
  /** a civilian car: how many times in a row it has stalled on the way to where it is going */
  stuckN?: number;
  idleT?: number;
  lastHitBy?: number;
  /** confirmed kills (veterancy) */
  kills?: number;
  /** a gun that cannot fire because a net hangs over it (warned once until it moves out) */
  netBlocked?: boolean;
  /** the unit's record: towns taken, notable kills, carried between levels of a campaign */
  history?: string[];
  /** levels this squad has fought before this one (campaign) */
  tours?: number;
  /** drone operators in a squad (1 to OPS_MAX); each extra one is a person from the pool */
  ops?: number;
  /** rounds left for artillery; ammoTruckId tracks the truck already on its way */
  ammo?: number;
  ammoTruckId?: number;
  ammoWarned?: boolean;
  /** seconds a firing gun stays exposed to enemy radar */
  revealT?: number;
  /** queued move destinations (Shift+right-click) taken in order after the current move */
  waypoints?: Pt[];
  /** posture chosen by the player (see MODE_SETS); undefined means the type's default */
  mode?: string;
  /** seconds a human pilot's last steer input stays in force */
  pilotT?: number;
  /** a piloted kamikaze drone flying into this point explodes there */
  diveAt?: Pt | null;
  /** an FPV sitting on the ground in ambush, motors off */
  ambushed?: boolean;
  /** this wheeled vehicle is off the road on low ground that rain has turned to mud */
  inMud?: boolean;
  /** seconds it stays bogged down, and seconds until it can bog again */
  bogT?: number;
  bogSafeT?: number;
  /** where this vehicle last left a track point in the snow */
  trackX?: number;
  trackY?: number;
  /** a landed drone riding on this squad: it moves with it and its battery does not drain */
  carriedBy?: Unit | null;
  /** told to stow: flies to its squad and stays aboard after the battery swap until launched */
  stowing?: boolean;
  stowed?: boolean;
  /** drones riding on this squad right now (counted each tick) */
  carrying?: number;
  /** the spot a guarding interceptor returns to */
  post?: Pt | null;
  /** shoot-and-scoot: a fire mission was just completed; the point the gun is moving to before it fires again */
  scootPending?: boolean;
  scoot?: Pt | null;
  /** a squad's name, for the log and the panel */
  callsign?: string;
  /** seconds of shaken fire (80%) after a veteran squad died nearby */
  grief?: number;
  /** a bomber's bombs left, and where it was working when it went home to rearm */
  bombs?: number;
  rearmFrom?: Pt | null;
  /** seconds this unit is safe from a second charge after one went off under it */
  mineT?: number;
  /** a bomber drone: the point it is flying to lay a minefield at, and seconds until it can lay another */
  layAt?: Pt | null;
  layT?: number;
  /** a squad's weapons; rifles when absent */
  kit?: Kit;
  /** the vehicle this squad rides in, or is walking over to board */
  aboard?: Unit | null;
  /** inside a building, taking cover (garrison.ts), or walking over to go in */
  inside?: Struct | null;
  entering?: Struct | null;
  /** on the way to NATO (sim/nato.ts) */
  toNato?: boolean;
  /** an F-16's fuel and missiles left, seconds left rearming over the border, its patrol spot and circling angle */
  jetFuel?: number;
  missiles?: number;
  away?: number;
  homing?: boolean;
  station?: Pt | null;
  orbitA?: number;
  /** hand grenades left, the wait before the next throw, and time towards the next one coming back */
  grenades?: number;
  grenadeCool?: number;
  grenadeT?: number;
  boarding?: Unit | null;
  /** squads riding in this vehicle right now (counted each tick) */
  riders?: number;
  /** a standing patrol: the points it walks between, fighting what it meets, and the one it is heading for */
  patrol?: Pt[];
  patrolI?: number;
  /** a standing order to stay with one of its own side's units or buildings and fight what comes near */
  escort?: Entity | null;
  /** the seat of the player who has this unit selected: that player's teammate cannot select or order it */
  heldBy?: number;
  /** the seat of the player who gave the order it is carrying out (set only in matches with seats) */
  by?: number;
}

export interface Struct {
  id: number;
  isStruct: true;
  isUnit?: false;
  type: string;
  def: StructDef;
  team: number;
  x: number;
  y: number;
  r: number;
  hp: number;
  build: number;
  queue: string[];
  progress: number;
  rally: Pt;
  cool: number;
  dead: boolean;
  seenBy: [boolean, boolean];
  /** each side knows of this building: it has had eyes on it at some time (its own, the headquarters and civilian sites always) */
  known: [boolean, boolean];
  /** a minefield: charges left, and how long a robot has been at work lifting the next */
  charges?: number;
  clearT?: number;
  civ?: boolean;
  nation?: number;
  lastHitBy?: number;
  /** grid supply-to-demand ratio this building runs at (0 with no source), and which grid it is on */
  pow?: number;
  grid?: number;
  unpoweredWarned?: boolean;
  /** the seat of the player who has this building selected: that player's teammate cannot build from it */
  heldBy?: number;
}

export type Entity = Unit | Struct;

/** a town, gas site, or wheat field that troops capture */
export interface Site {
  name: string;
  x: number;
  y: number;
  r: number;
  owner: number;
  capTeam: number;
  cap: number;
  supplyT: number;
  kind?: 'gas' | 'wheat';
  burnT: number;
  yieldRate?: number;
  isRes?: boolean;
  /** rations stocked in a town by the supply trucks; squads nearby eat from them */
  food?: number;
  /** a town's warehouse: funds waiting for the cash truck, half of which a captor loots */
  stock: number;
  /** seconds the present owner has held it unbroken, and seconds until its next cash truck */
  heldT: number;
  cashT: number;
  /** Front mode: a held town with no road to its headquarters (sim/supplyline.ts); never set in a classic game */
  cut?: boolean;
}

/** one of the map's road or rail bridges, as it stands in this game */
export interface Bridge {
  id: number;
  x: number;
  y: number;
  hp: number;
  down: boolean;
  /** seconds of engineers' work left before a fallen bridge stands again */
  repairT: number;
  /** its index in the terrain's list of crossings */
  cross: number;
}

/** a building a side saw and that was destroyed out of its sight: it stays on that side's map until someone looks */
export interface Ghost {
  type: string;
  x: number;
  y: number;
  r: number;
  /** the side that owned it */
  team: number;
}

/** a smoke cloud: it hides ground units inside it and blinds them, for both sides alike */
export interface Smoke {
  x: number;
  y: number;
  r: number;
  /** the game time it was laid and the game time it clears */
  at: number;
  until: number;
}

/** what a destroyed vehicle leaves behind: funds for whoever reaches it first */
export interface Wreck {
  x: number;
  y: number;
  value: number;
  /** seconds it has lain there */
  t: number;
  label: string;
  team: number;
}

export interface PumpSite {
  team: number;
  x: number;
  y: number;
  struct: Struct | null;
  rebuildT: number;
}

export interface Projectile {
  x: number;
  y: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
  dmg: number;
  splash: number;
  team: number;
  arc: number;
  rocket: boolean;
  dead: boolean;
  srcId?: number;
  srcType?: string;
  /** a glide bomb or ballistic missile: heavier, ignores trench cover, drawn differently */
  strike?: 'kab' | 'missile';
  /** a smoke round: no damage, a cloud where it lands */
  smoke?: boolean;
  /** a hand grenade: a blast that ignores cover */
  grenade?: boolean;
}
/** a strike announced ahead of impact; interception is rolled when it arrives */
export interface PendingStrike {
  team: number;
  kind: 'kab' | 'missile';
  x: number;
  y: number;
  at: number;
  targetId?: number;
}

export interface Effect {
  kind: 'boom' | 'tracer' | 'hit' | 'flash' | 'mark' | 'heal' | 'caught' | 'text' | 'bark' | 'alert';
  x: number;
  y: number;
  t: number;
  dur: number;
  r?: number;
  tx?: number;
  ty?: number;
  team?: number;
  red?: boolean;
  green?: boolean;
  text?: string;
  delay?: number;
  /** bark kind, for the voice queue's priorities */
  sub?: string;
  /** the unit type that fired a tracer or a muzzle flash: for drawing and sound only */
  src?: string;
  /** a unit's death: what follows the fireball (cook-off, burning fuel, a thrown turret...), for drawing and sound */
  death?: 'dust' | 'pop' | 'fuel' | 'cookoff' | 'missiles' | 'shells' | 'tank' | 'rockets' | 'air' | 'plain';
  /** the heading of whatever died, for debris carried along it */
  ang?: number;
}

export type LogKind =
  'kill' | 'loss' | 'capture' | 'struct' | 'truck' | 'research' | 'wave' | 'defect' | 'info' | 'weather';
export type WeatherKind = 'clear' | 'rain' | 'fog' | 'snow';
export interface Weather {
  kind: WeatherKind;
  until: number;
  next: WeatherKind;
  warned: boolean;
}
/** battle log entry; team is the side the event is about (-1 = both) */
export interface LogEntry {
  at: number;
  team: number;
  kind: LogKind;
  text: string;
}
/** something that happened to a side somewhere on the map: pinged on the minimap, Backspace jumps to the latest */
export interface Alert {
  team: number;
  x: number;
  y: number;
  at: number;
  text: string;
}
/** what a player asks their teammate to do at a point of interest */
export type PoiKind = 'attack' | 'defend' | 'go' | 'build' | 'watch';
/** a point of interest one player of a side has put on the map for the other */
export interface Poi {
  id: number;
  team: number;
  /** the seat of the player who placed it */
  seat: number;
  what: PoiKind;
  x: number;
  y: number;
  /** the unit or building it is fixed to, if it was placed on one */
  targetId?: number;
  at: number;
  /** the seat of the player who sent units to it, and when */
  takenBy?: number;
  takenAt?: number;
}
/** an enemy column on its way: the warned side sees an arrow from where it set out toward where it is going */
export interface Incoming {
  team: number;
  fx: number;
  fy: number;
  x: number;
  y: number;
  at: number;
  name: string;
}
/** an optional skirmish goal in progress for one side */
export interface Mission {
  key: string;
  progress: number;
  base: number;
  startedAt: number;
  done: boolean;
}

export interface Swarm {
  id: number;
  team: number;
  members: Unit[];
  leader: Unit;
  formation: FormationType;
  dead: boolean;
  t: number;
}

export interface Supply {
  /** the share of squads that still have supplies (0 to 1) */
  food: number;
  power: number;
  /** the headquarters stock, its change per second, the squads and the vehicles out of supplies */
  foodStock: number;
  foodRate: number;
  hungry: number;
  dry: number;
  powerUsed: number;
  powerCap: number;
}

export interface Bot {
  team: number;
  staging: Pt;
  spendT: number;
  attackT: number;
  shahedT: number;
  warnT: number;
  warnName: string;
  defendT: number;
  artyT: number;
  pending: string | null;
  raidT?: number;
  resT?: number;
  opsT?: number;
  coverT?: number;
  strikeT?: number;
  /** squads into the houses of a town under threat */
  garrisonT?: number;
  /** ambush FPVs on the roads, road nets by held towns */
  ambushT?: number;
  netT?: number;
  netted?: string[];
  /** where the announced column is going */
  warnAt?: Pt;
  /** putting the dozer blade on tanks whose way runs into a wood, and taking it off once through */
  plowT?: number;
  /** purchases paused while it saves for a road net */
  saving?: boolean;
  /** the personality rolled for this game (see rollTraits in bot.ts) */
  traits?: BotTraits;
  /** stowing idle attack drones on the squads and launching them at the front */
  carryT?: number;
  /** derricks and silos beside the sites it holds */
  siteT?: number;
  /** minefields on the roads by its towns */
  mineT?: number;
  /** anti-tank and air-defence kits for its squads */
  kitT?: number;
  /** seconds to the next look at the market */
  tradeT?: number;
}

/** what makes one game's bot differ from the next: rolled from the seeded generator on its first turn */
export interface BotTraits {
  /** multiplies the force it wants before a sortie: under 1 attacks early and often, over 1 masses up */
  patience: number;
  /** chance it goes for the nearest objective rather than one of the next two */
  focus: number;
  /** per-unit multipliers on the shopping list: a drone-heavy, armor-heavy, or infantry-heavy commander */
  taste: Record<string, number>;
  /** multiplies the pauses between raids, strikes, and research: under 1 is a busier commander */
  tempo: number;
  /** how far from the exact spot its columns stop */
  scatter: number;
  /** the arm it leans on this game: guns, air, armor, infantry, or electronic warfare */
  doctrine: 'guns' | 'air' | 'armor' | 'infantry' | 'ew';
}

export interface Notice {
  team: number;
  text: string;
  at: number;
  /** the seat whose order caused it, when it answers one player's order: the teammate is not shown it */
  seat?: number;
}
export interface Scorch {
  x: number;
  y: number;
  r: number;
  /** for a ploughed lane: the way the tank was heading, so its tracks run along it */
  a?: number;
}

/** one stretch of a vehicle's track in the snow */
export interface Track {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** the total snowfall when it was made: fresh snow since then fills it in */
  at: number;
  /** half the distance between the two ruts */
  gauge: number;
  /** which sides have had eyes on it */
  seen: [boolean, boolean];
}

/** everything a player can ask the simulation to do; ids refer to units/structs owned by the issuing team */
export type Command =
  | {
      kind: 'move';
      ids: number[];
      x: number;
      y: number;
      formation: FormationType;
      queue?: boolean;
      attackMove?: boolean;
    }
  | { kind: 'attack'; ids: number[]; targetId: number }
  | { kind: 'bombard'; ids: number[]; x: number; y: number }
  | { kind: 'dig'; ids: number[] }
  | { kind: 'strike'; ids: number[] }
  | { kind: 'swarm'; ids: number[]; formation: FormationType }
  | { kind: 'swarmFormation'; swarmId: number; formation: FormationType }
  | { kind: 'rally'; ids: number[]; x: number; y: number }
  | { kind: 'place'; type: string; x: number; y: number }
  | { kind: 'enqueue'; facId: number; type: string }
  | { kind: 'cancel'; facId: number; index: number }
  | { kind: 'upgrade'; key: string }
  | { kind: 'trade'; act: 'sell' | 'buy' }
  | { kind: 'licence'; key: string }
  | { kind: 'buyTech'; key: string }
  | { kind: 'wave' }
  | { kind: 'draft'; card: string }
  | { kind: 'ops'; ids: number[]; delta: 1 | -1 }
  | { kind: 'kab'; x: number; y: number }
  | { kind: 'deep' }
  | { kind: 'iskander'; targetId: number }
  /** every airborne battery drone flies home for fresh batteries (Home) */
  | { kind: 'recall' }
  /** battery drones fly to their squads and ride along until launched */
  | { kind: 'stow'; ids: number[] }
  /** carried drones take off: the ids are drones, or the squads carrying them */
  | { kind: 'launch'; ids: number[] }
  /** switch the posture of units that have that mode */
  | { kind: 'mode'; ids: number[]; mode: string }
  /** a human pilot's stick input for one drone: fly toward (x, y), attack targetId, or (kamikaze) dive into the point */
  | { kind: 'steer'; id: number; x: number; y: number; targetId?: number; dive?: boolean }
  /** squads near their headquarters or a barracks change to a kit */
  | { kind: 'kit'; ids: number[]; kit: Kit }
  /** a squad puts a pontoon bridge across the river beside it */
  | { kind: 'pontoon'; ids: number[] }
  /** a building is upgraded in place: a generator becomes a power plant */
  | { kind: 'improve'; id: number }
  /** squads lay a minefield where they stand; bomber drones fly to the point and lay one there */
  | { kind: 'mine'; ids: number[]; x?: number; y?: number }
  /** howitzers each fire one smoke round at the point */
  | { kind: 'smoke'; ids: number[]; x: number; y: number }
  /** squads walk to one of their side's vehicles that has seats and get in */
  | { kind: 'board'; ids: number[]; targetId: number }
  /** the squads riding in these vehicles get out beside them */
  | { kind: 'unload'; ids: number[] }
  /** squads go into a building; a building's squads come out */
  | { kind: 'garrison'; ids: number[]; targetId: number }
  /** Ukraine's deal with NATO: send the selected drones, send a lot of supplies, or take the F-16 */
  | { kind: 'nato'; act: 'drones' | 'supplies' | 'f16'; ids?: number[] }
  | { kind: 'leave'; ids: number[] }
  /** walk between where they stand and this point until told otherwise; with queue, add a point to the round */
  | { kind: 'patrol'; ids: number[]; x: number; y: number; queue?: boolean }
  /** stay with one of your own units or buildings and fight what comes near it */
  | { kind: 'follow'; ids: number[]; targetId: number }
  /** what this player has selected: these are held for them, everything else they held is freed */
  | { kind: 'claim'; ids: number[] }
  /** frees everything this player holds (the server sends it for a player who has left) */
  | { kind: 'release' }
  /** put a point of interest on the map for the teammate, on the ground or on a unit or building */
  | { kind: 'poi'; what: PoiKind; x: number; y: number; targetId?: number }
  | { kind: 'poiClear'; id: number }
  /** send these units to carry out a point of interest */
  | { kind: 'poiTake'; id: number; ids: number[]; formation: FormationType };
