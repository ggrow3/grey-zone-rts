// Player commands: everything a player (or the bot, or a replay) can ask the simulation to do.
//
// `applyCommand` is the single entry point; each command kind has one handler below. Commands arrive
// through Game.apply, in the same order on every client, so a handler may use the RNG freely.
// To add a command: add its shape to the `Command` union in types.ts, a handler here, and a case in
// the switch in applyCommand.
import { draftCard, frontAllows, lockedNotice, revealAct } from './front';
import { sendDrones, suppliesToNato, getFighter } from './nato';
import { canHold, canEnter, capacity, occupants, leaveBuilding } from './garrison';
import {
  UA,
  RU,
  UNITS,
  STRUCTS,
  UPGRADES,
  upgLabel,
  WAVE_COST,
  WAVE_COOLDOWN,
  TEAMS,
  OPS_MAX,
  DIG_TIME,
  STRIKES,
  modesOf,
  PILOT,
  NET_LINE,
  MINE,
  BRIDGE,
  BUILDABLE,
  UPGRADES_TO,
  KITS,
  KIT_TYPES,
  KIT_NEAR,
} from '../data';
import { W, H, H_LAND } from '../map';
import { hyp, dist, clamp, datan2 } from '../dmath';
import type { Unit, Struct, Entity, Swarm, Command, Pt } from '../types';
import { heldByOther, releaseSeat, claim, poiTarget, setPoi, clearPoi } from './sharing';
import { endStanding, nextPatrol } from './standing';
import { canBoard, freeSeats, ridersOf, disembark } from './transport';
import { layError } from './mines';
import { supplyPack } from './food';
import { sellSupplies, buySupplies, sellLicence, buyTech } from './trade';
import { canRearmAt, kitLocked, kitOf } from './kits';
import type { Game } from './game';
import { IDLE, MOVE, ATTACK } from './orders';
import { scheduleStrike, spawnShaheds } from './strikes';
import { planRoute } from './movement';
import { acquireFor, acquirePreferred, killUnit } from './combat';
import { formationOffsets, rotOff, leashPoint, formationMove, formSwarm, swarmStrike } from './swarms';

/** the command of one kind, for the handlers' signatures */
type Cmd<K extends Command['kind']> = Extract<Command, { kind: K }>;

/** what a command asks the Front mode's cards for (sim/front.ts), or null when it needs no card */
function gateKey(cmd: Command): string | null {
  switch (cmd.kind) {
    case 'enqueue':
      return 'unit:' + cmd.type;
    case 'place':
      return 'struct:' + cmd.type;
    case 'upgrade':
    case 'buyTech':
      return 'upg:' + cmd.key;
    case 'kab':
    case 'deep':
    case 'iskander':
    case 'wave':
      return 'act:' + cmd.kind;
    case 'nato':
      return 'act:nato';
  }
  return null;
}

export function applyCommand(g: Game, team: number, cmd: Command) {
  if (g.gameOver) return;
  if (!g.front) return runCommand(g, team, cmd);
  if (cmd.kind === 'draft') return draftCard(g, team, cmd.card);
  const key = gateKey(cmd);
  if (key && !frontAllows(g, team, key)) return g.notify(team, lockedNotice(team, key));
  const before = g.funds[team];
  runCommand(g, team, cmd);
  // a strike or call that went out gives away the card behind it
  if (key && key.startsWith('act:') && g.funds[team] < before) revealAct(g, team, key.slice(4));
}

function runCommand(g: Game, team: number, cmd: Command) {
  switch (cmd.kind) {
    case 'move':
      return moveUnits(g, team, cmd);
    case 'attack':
      return attackTarget(g, team, cmd);
    case 'bombard':
      return bombardArea(g, team, cmd);
    case 'dig':
      return digIn(g, team, cmd);
    case 'strike':
      return strikeNearest(g, team, cmd);
    case 'swarm':
      return formSwarm(g, team, ownUnits(g, team, cmd.ids), cmd.formation);
    case 'swarmFormation':
      return setSwarmFormation(g, team, cmd);
    case 'rally':
      return setRally(g, team, cmd);
    case 'place':
      return placeBuilding(g, team, cmd);
    case 'enqueue':
      return enqueueAt(g, team, cmd);
    case 'cancel':
      return cancelQueued(g, team, cmd);
    case 'upgrade':
      return buyUpgrade(g, team, cmd.key);
    case 'trade':
      return cmd.act === 'sell' ? sellSupplies(g, team) : buySupplies(g, team);
    case 'licence':
      return sellLicence(g, team, cmd.key);
    case 'buyTech':
      return buyTech(g, team, cmd.key);
    case 'ops':
      return changeOperators(g, team, cmd);
    case 'kab':
      return callGlideBomb(g, team, cmd);
    case 'deep':
      return launchDeepStrike(g, team);
    case 'iskander':
      return launchMissile(g, team, cmd);
    case 'recall':
      return recallDrones(g, team);
    case 'stow':
      return stowDrones(g, team, cmd);
    case 'launch':
      return launchDrones(g, team, cmd);
    case 'mode':
      return setMode(g, team, cmd);
    case 'steer':
      return steerDrone(g, team, cmd);
    case 'wave':
      return launchWave(g, team);
    case 'mine':
      return layMines(g, team, cmd);
    case 'pontoon':
      return buildPontoon(g, team, cmd);
    case 'kit':
      return changeKit(g, team, cmd);
    case 'improve':
      return improveBuilding(g, team, cmd);
    case 'smoke':
      return smokeArea(g, team, cmd);
    case 'board':
      return boardVehicle(g, team, cmd);
    case 'unload':
      return unloadVehicles(g, team, cmd);
    case 'garrison':
      return garrisonBuilding(g, team, cmd);
    case 'nato':
      return cmd.act === 'drones'
        ? sendDrones(g, team, cmd.ids || [])
        : cmd.act === 'supplies'
          ? suppliesToNato(g, team)
          : getFighter(g, team);
    case 'leave':
      return leaveBuildings(g, team, cmd);
    case 'patrol':
      return patrolUnits(g, team, cmd);
    case 'follow':
      return followEntity(g, team, cmd);
    case 'claim':
      return claim(g, team, cmd.ids);
    case 'release':
      return releaseSeat(g, g.seat);
    case 'poi':
      return setPoi(g, team, cmd.what, cmd.x, cmd.y, cmd.targetId);
    case 'poiClear':
      return clearPoi(g, team, cmd.id);
    case 'poiTake':
      return takePoi(g, team, cmd);
    case 'draft':
      return;
  }
}

// ---------------------------------------------------------------- shared helpers

/**
 * the caller's own controllable units among these ids (never trucks or civilian cars), less any that the other
 * player of the side holds
 */
export function ownUnits(g: Game, team: number, ids: number[]): Unit[] {
  const out: Unit[] = [];
  for (const id of ids) {
    const e = g.find(id);
    if (e && e.isUnit && e.team === team && !e.def.auto && !e.aboard && !heldByOther(g, e)) out.push(e);
  }
  return out;
}

/** remember which player of the side gave these units the order they now carry, so the teammate can be shown it */
function stamp(g: Game, list: Unit[]) {
  if (g.seat < 0) return;
  for (const u of list) u.by = g.seat;
}

/** an enemy the caller can currently see, else null */
export function findEnemy(g: Game, team: number, id: number): Entity | null {
  const e = g.find(id);
  if (!e || e.team === team || e.team < 0) return null;
  if (e.isUnit && (!e.seenBy[team] || e.aboard)) return null;
  if (e.isStruct && !e.known[team]) return null;
  return e;
}

/** a hull-down vehicle that is told to move leaves its scrape */
export function leaveHullDown(g: Game, team: number, list: Unit[]) {
  let n = 0;
  for (const u of list)
    if (g.modeOf(u) === 'hullDown') {
      u.mode = 'mobile';
      n++;
    }
  if (n) g.notify(team, n + ' vehicle' + (n > 1 ? 's' : '') + ' left hull-down to move');
}

const plural = (n: number, word: string) => n + ' ' + word + (n === 1 ? '' : 's');

// ---------------------------------------------------------------- movement and formations

/** right-click on the ground: move in formation; Shift queues a waypoint; Q makes it an attack-move */
function moveUnits(g: Game, team: number, cmd: Cmd<'move'>) {
  const sel = ownUnits(g, team, cmd.ids);
  const shakenN = sel.filter(e => e.shaken).length;
  if (shakenN) g.notify(team, plural(shakenN, 'shaken squad') + ' ignored the order');
  const groundedN = sel.filter(e => e.grounded).length;
  if (groundedN)
    g.notify(
      team,
      groundedN + ' grounded drone' + (groundedN > 1 ? 's have' : ' has') + ' no operator and cannot take orders'
    );
  const selUnits = sel.filter(e => !e.shaken && !e.grounded);
  if (!selUnits.length) return;
  stamp(g, selUnits);
  endStanding(selUnits);
  if (cmd.queue) return queueWaypoint(g, team, selUnits, cmd);

  for (const u of selUnits) u.waypoints = undefined;
  leaveHullDown(g, team, selUnits);
  const airSel = selUnits.filter(u => u.def.air),
    groundSel = selUnits.filter(u => !u.def.air);
  const talker = groundSel.find(u => u.def.troop) || groundSel[0];
  if (talker) g.bark('ack', talker);

  if (airSel.length) {
    // swarms move as a body; loose drones take the chosen formation
    const seen = new Set<Swarm>();
    for (const u of airSel) {
      const sw = g.swarmOf(u);
      if (sw && !seen.has(sw)) {
        seen.add(sw);
        formationMove(g, sw.members, cmd.x, cmd.y, sw.formation);
      }
    }
    formationMove(
      g,
      airSel.filter(u => !g.swarmOf(u)),
      cmd.x,
      cmd.y,
      cmd.formation
    );
    if (cmd.attackMove)
      for (const u of airSel) if (u.order.kind === 'move' && (u.def.dmg > 0 || u.def.kamikaze)) u.order.amove = true;
    // a guarding interceptor's post moves with it
    for (const u of airSel)
      if (g.modeOf(u) === 'guard' && u.order.kind === 'move') u.post = { x: u.order.x, y: u.order.y };
  }

  // ground formations: wedge, line, or column face the way they are going; ring is the old square block
  const n = groundSel.length,
    cols = Math.ceil(Math.sqrt(Math.max(1, n))),
    sp = 28,
    rows = Math.ceil(n / cols);
  const gcx = n ? groundSel.reduce((a, u) => a + u.x, 0) / n : cmd.x,
    gcy = n ? groundSel.reduce((a, u) => a + u.y, 0) / n : cmd.y;
  const gh = hyp(cmd.x - gcx, cmd.y - gcy) > 10 ? datan2(cmd.y - gcy, cmd.x - gcx) : n ? groundSel[0].angle : 0;
  const goffs =
    cmd.formation !== 'ring' && n > 1 ? formationOffsets(n, cmd.formation, 30).map(o => rotOff(o, gh)) : null;
  groundSel.forEach((u, i) => {
    const c = i % cols,
      r = Math.floor(i / cols);
    const ox = goffs ? goffs[i].x : (c - (cols - 1) / 2) * sp,
      oy = goffs ? goffs[i].y : (r - (rows - 1) / 2) * sp;
    u.order = MOVE(clamp(cmd.x + ox, 6, W - 6), clamp(cmd.y + oy, 6, H_LAND - 6));
    if (cmd.attackMove && (u.def.dmg > 0 || u.def.kamikaze)) u.order.amove = true;
    u.target = null;
    planRoute(g, u, u.order.x, u.order.y);
  });
  g.effects.push({ kind: 'mark', x: cmd.x, y: cmd.y, t: 0, dur: 0.5, team });
}

/** Shift+right-click: append a waypoint; units with nothing to do start on it at once */
function queueWaypoint(g: Game, team: number, selUnits: Unit[], cmd: Cmd<'move'>) {
  const n0 = selUnits.length,
    cols0 = Math.ceil(Math.sqrt(Math.max(1, n0))),
    rows0 = Math.ceil(n0 / cols0);
  selUnits.forEach((u, i) => {
    const c = i % cols0,
      r = Math.floor(i / cols0);
    const wp = {
      x: clamp(cmd.x + (c - (cols0 - 1) / 2) * 28, 6, W - 6),
      y: clamp(cmd.y + (r - (rows0 - 1) / 2) * 28, 6, (u.def.air ? H : H_LAND) - 6),
    };
    if (u.order.kind === 'move') {
      (u.waypoints ||= []).push(wp);
    } else {
      u.waypoints = [];
      u.order = MOVE(wp.x, wp.y);
      u.target = null;
      planRoute(g, u, wp.x, wp.y);
    }
  });
  g.effects.push({ kind: 'mark', x: cmd.x, y: cmd.y, t: 0, dur: 0.5, team });
}

/** right-click on an enemy: shooters attack, drones out of link range close up, the rest walk over */
function attackTarget(g: Game, team: number, cmd: Cmd<'attack'>) {
  const enemy = findEnemy(g, team, cmd.targetId);
  if (!enemy) return;
  const selUnits = ownUnits(g, team, cmd.ids).filter(e => !e.shaken && !e.grounded);
  stamp(g, selUnits);
  endStanding(selUnits);
  for (const u of selUnits) u.waypoints = undefined;
  leaveHullDown(
    g,
    team,
    selUnits.filter(u => !g.canHitTarget(u, enemy) || dist(u, enemy) > g.rangeOf(u))
  );
  const shouter = selUnits.find(u => u.def.troop);
  if (shouter) g.bark('attack', shouter);
  const guns = selUnits.filter(u => u.def.indirect);
  if (guns.length) {
    const close = g.dangerClose(team, enemy.x, enemy.y, Math.max(...guns.map(a => a.def.splash || 0)) + 14);
    if (close)
      g.notify(
        team,
        'DANGER CLOSE: ' +
          close +
          ' of your own unit' +
          (close > 1 ? 's are' : ' is') +
          ' next to that target. Shells splash friend and foe alike'
      );
  }
  let warned = false;
  for (const u of selUnits) {
    if (u.landed) continue;
    if (g.needsOperator(u.def, u.team) && !g.inLink(u, enemy)) {
      const lp = leashPoint(g, u, enemy.x, enemy.y);
      u.order = MOVE(lp.x, lp.y);
      u.target = null;
      if (!warned) {
        warned = true;
        g.notify(team, "Target is beyond that drone's control range: move its squad closer");
      }
    } else if (g.canHitTarget(u, enemy)) {
      u.order = ATTACK(enemy);
      u.target = enemy;
    } else {
      u.order = MOVE(enemy.x + g.rand(-30, 30), enemy.y + g.rand(-30, 30));
      planRoute(g, u, u.order.x, u.order.y);
    }
  }
  g.effects.push({ kind: 'mark', x: enemy.x, y: enemy.y, t: 0, dur: 0.5, red: true, team });
}

/**
 * a player sends units to a point of interest: an attack on a target in sight is an attack order, an attack on
 * ground is an attack-move, anything else is a move. The point is then marked as taken by that player.
 */
function takePoi(g: Game, team: number, cmd: Cmd<'poiTake'>) {
  const p = g.pois.find(q => q.id === cmd.id && q.team === team);
  if (!p || p.takenBy !== undefined) return;
  if (!ownUnits(g, team, cmd.ids).length) return;
  const on = poiTarget(g, team, p.targetId);
  if (p.what === 'attack' && on && on.team !== team)
    attackTarget(g, team, { kind: 'attack', ids: cmd.ids, targetId: on.id });
  else
    moveUnits(g, team, {
      kind: 'move',
      ids: cmd.ids,
      x: p.x,
      y: p.y,
      formation: cmd.formation,
      attackMove: p.what === 'attack',
    });
  if (g.seat >= 0) p.takenBy = g.seat;
  p.takenAt = g.gameTime;
}

// ---------------------------------------------------------------- squads riding in vehicles

/** right-click a vehicle with seats: the squads walk over and get in, as many as it has room for */
function boardVehicle(g: Game, team: number, cmd: Cmd<'board'>) {
  const v = g.find(cmd.targetId);
  if (!v || !v.isUnit || v.dead || v.team !== team || !v.def.seats || heldByOther(g, v)) return;
  const squads = ownUnits(g, team, cmd.ids).filter(u => canBoard(u, v) && !u.shaken);
  let n = 0;
  for (const u of squads) {
    if (u.boarding === v) continue;
    if (freeSeats(g, v, u) <= 0) break;
    endStanding([u]);
    u.waypoints = undefined;
    u.order = IDLE();
    u.path = null;
    u.target = null;
    u.boarding = v;
    if (g.seat >= 0) u.by = g.seat;
    n++;
  }
  if (n) g.effects.push({ kind: 'mark', x: v.x, y: v.y, t: 0, dur: 0.5, team });
  else if (squads.length) g.notify(team, 'That ' + v.def.label[team] + ' is full');
}

/** U: the squads riding in these vehicles get out beside them */
/** squads go into a building: their own side's, or a civilian one nobody of the other side holds */
function garrisonBuilding(g: Game, team: number, cmd: Cmd<'garrison'>) {
  const s = g.find(cmd.targetId);
  if (!s || !s.isStruct || !canHold(s)) return;
  const squads = ownUnits(g, team, cmd.ids).filter(u => u.def.troop && !u.shaken && canEnter(g, u, s));
  if (!squads.length) return g.notify(team, 'Squads cannot go into that building');
  let room = capacity(s) - occupants(g, s, true).length,
    n = 0;
  for (const u of squads) {
    if (u.inside === s || u.entering === s) continue;
    if (room <= 0) break;
    endStanding([u]);
    if (u.inside) leaveBuilding(u);
    u.waypoints = undefined;
    u.order = IDLE();
    u.path = null;
    u.target = null;
    u.entering = s;
    if (g.seat >= 0) u.by = g.seat;
    room--;
    n++;
  }
  if (n) g.effects.push({ kind: 'mark', x: s.x, y: s.y, t: 0, dur: 0.5, team });
  else g.notify(team, 'That building is full');
}
/** the squads in these buildings come out */
function leaveBuildings(g: Game, team: number, cmd: Cmd<'leave'>) {
  let n = 0;
  for (const id of cmd.ids) {
    const s = g.find(id);
    if (!s || !s.isStruct) continue;
    for (const u of occupants(g, s)) if (u.team === team && !heldByOther(g, u)) (leaveBuilding(u), n++);
  }
  g.notify(team, n ? plural(n, 'squad') + ' left the building' : 'Nobody of yours is inside');
}
function unloadVehicles(g: Game, team: number, cmd: Cmd<'unload'>) {
  let n = 0;
  for (const id of cmd.ids) {
    const v = g.find(id);
    if (!v || !v.isUnit || v.dead || v.team !== team || !v.def.seats || heldByOther(g, v)) continue;
    for (const u of ridersOf(g, v)) {
      disembark(u);
      n++;
    }
  }
  g.notify(team, n ? plural(n, 'squad') + ' dismounted' : 'Nobody aboard to dismount');
}

// ---------------------------------------------------------------- standing orders

/** X then click: walk between here and there, fighting what is met; Shift adds a point to the round */
function patrolUnits(g: Game, team: number, cmd: Cmd<'patrol'>) {
  const sel = ownUnits(g, team, cmd.ids).filter(e => !e.shaken && !e.grounded && !e.landed);
  if (!sel.length) return;
  if (!Number.isFinite(cmd.x) || !Number.isFinite(cmd.y)) return;
  stamp(g, sel);
  leaveHullDown(g, team, sel);
  const n = sel.length,
    cols = Math.ceil(Math.sqrt(n)),
    rows = Math.ceil(n / cols);
  sel.forEach((u, i) => {
    // each keeps its own place in the block at every point of the round
    const p = {
      x: clamp(cmd.x + ((i % cols) - (cols - 1) / 2) * 28, 6, W - 6),
      y: clamp(cmd.y + (Math.floor(i / cols) - (rows - 1) / 2) * 28, 6, (u.def.air ? H : H_LAND) - 6),
    };
    u.escort = null;
    u.boarding = null;
    u.waypoints = undefined;
    if (cmd.queue && u.patrol && u.patrol.length >= 2) {
      if (u.patrol.length < 8) u.patrol.push(p);
      return;
    }
    u.patrol = [{ x: u.x, y: u.y }, p];
    u.patrolI = 0;
    nextPatrol(g, u);
  });
  g.effects.push({ kind: 'mark', x: cmd.x, y: cmd.y, t: 0, dur: 0.5, team });
}

/** right-click one of your own: stay with it, fight what comes near, and stop if it is lost */
function followEntity(g: Game, team: number, cmd: Cmd<'follow'>) {
  const t = g.find(cmd.targetId);
  if (!t || t.dead || t.team !== team) return;
  const sel = ownUnits(g, team, cmd.ids).filter(e => e !== t && !e.shaken && !e.grounded && !e.landed);
  if (!sel.length) return;
  stamp(g, sel);
  leaveHullDown(g, team, sel);
  for (const u of sel) {
    u.patrol = undefined;
    u.patrolI = undefined;
    u.waypoints = undefined;
    u.boarding = null;
    u.escort = t;
    u.order = IDLE();
    u.path = null;
    u.target = null;
  }
  g.effects.push({ kind: 'mark', x: t.x, y: t.y, t: 0, dur: 0.5, team });
}

// ---------------------------------------------------------------- fire missions, trenches, drone strikes

/** artillery fires on a map point, seen or unseen */
function bombardArea(g: Game, team: number, cmd: Cmd<'bombard'>) {
  const arty = ownUnits(g, team, cmd.ids).filter(e => e.def.indirect);
  if (!arty.length) return g.notify(team, 'Select artillery first');
  const close = g.dangerClose(
    team,
    cmd.x,
    cmd.y,
    Math.max(...arty.map(a => a.def.splash || 0)) * (g.inVision(team, cmd.x, cmd.y) ? 1 : 2.4)
  );
  if (close)
    g.notify(
      team,
      'DANGER CLOSE: ' +
        close +
        ' of your own unit' +
        (close > 1 ? 's are' : ' is') +
        ' inside the beaten zone. Shells do not know whose troops are under them'
    );
  stamp(g, arty);
  endStanding(arty);
  for (const u of arty) {
    u.order = { kind: 'bombard', x: cmd.x, y: cmd.y, target: null };
    u.target = null;
    u.path = null;
  }
  g.bark('bombard', arty[0]);
  g.effects.push({ kind: 'mark', x: cmd.x, y: cmd.y, t: 0, dur: 0.8, red: true, team });
  g.notify(
    team,
    plural(arty.length, 'gun') +
      ' firing on the area' +
      (g.inVision(team, cmd.x, cmd.y) ? '' : ', unobserved: wider scatter')
  );
}

/**
 * H: squads lay a minefield where they stand, which takes them a few seconds; a bomber drone flies to the point
 * given and lays one there. The field is paid for when it goes down.
 */
function layMines(g: Game, team: number, cmd: Cmd<'mine'>) {
  if (!g.upgrades[team].engineers) return g.notify(team, 'Minefields need Combat engineers: research it (T)');
  const sel = ownUnits(g, team, cmd.ids);
  const squads = sel.filter(u => u.def.troop && !u.shaken);
  const hasPoint = Number.isFinite(cmd.x) && Number.isFinite(cmd.y);
  const bombers = hasPoint ? sel.filter(u => u.def.minelayer && !u.landed && !u.grounded) : [];
  if (!squads.length && !bombers.length)
    return g.notify(team, 'Minefields are laid by infantry squads where they stand, or by a heavy bomber at a point');
  let n = 0,
    why = '';
  for (const u of squads) {
    const err = layError(g, team, u.x, u.y);
    if (err) {
      why = err;
      continue;
    }
    endStanding([u]);
    u.waypoints = undefined;
    u.order = { kind: 'dig', x: u.x, y: u.y, target: null, mine: true };
    u.target = null;
    u.path = null;
    u.digT = MINE.layTime;
    if (g.seat >= 0) u.by = g.seat;
    n++;
  }
  for (const u of bombers) {
    if ((u.layT || 0) > 0) {
      why = 'That bomber is reloading: ' + Math.ceil(u.layT!) + ' s';
      continue;
    }
    const p = leashPoint(g, u, clamp(cmd.x!, 6, W - 6), clamp(cmd.y!, 6, H_LAND - 6));
    const err = layError(g, team, p.x, p.y);
    if (err) {
      why = err;
      continue;
    }
    endStanding([u]);
    u.waypoints = undefined;
    u.order = MOVE(p.x, p.y);
    u.target = null;
    u.layAt = p;
    if (g.seat >= 0) u.by = g.seat;
    n++;
  }
  g.notify(team, n ? plural(n, 'minefield') + ' being laid' : why);
}

/** squads near their headquarters or a barracks change kit: a short wait, paid for when it is done */
function changeKit(g: Game, team: number, cmd: Cmd<'kit'>) {
  const kit = cmd.kit;
  if (!KITS[kit]) return;
  const locked = kitLocked(g, team, kit);
  if (locked) return g.notify(team, locked);
  const squads = ownUnits(g, team, cmd.ids).filter(u => KIT_TYPES.has(u.type) && !u.shaken && kitOf(u) !== kit);
  if (!squads.length) return g.notify(team, 'No squad to change: select squads that do not carry that kit');
  let n = 0;
  for (const u of squads) {
    if (!canRearmAt(g, u)) continue;
    endStanding([u]);
    u.waypoints = undefined;
    u.order = { kind: 'dig', x: u.x, y: u.y, target: null, kit };
    u.target = null;
    u.path = null;
    u.digT = KITS[kit].time;
    if (g.seat >= 0) u.by = g.seat;
    n++;
  }
  g.notify(
    team,
    n
      ? plural(n, 'squad') + ' changing to ' + KITS[kit].label.toLowerCase() + ': ' + KITS[kit].time + ' seconds'
      : 'A squad changes kit within ' + KIT_NEAR + ' of the headquarters or a barracks'
  );
}

/** V: a squad on a river bank puts a pontoon bridge across; it is paid for when the work is done */
function buildPontoon(g: Game, team: number, cmd: Cmd<'pontoon'>) {
  if (!g.upgrades[team].engineers) return g.notify(team, 'Pontoon bridges need Combat engineers: research it (T)');
  const squads = ownUnits(g, team, cmd.ids).filter(u => u.def.troop && !u.shaken);
  if (!squads.length) return g.notify(team, 'Select a squad on a river bank first');
  let why = 'No river within ' + BRIDGE.squadReach + ' of the squad';
  for (const u of squads) {
    const p = g.terrain.nearestRiverPoint(u.x, u.y);
    if (!p || p.d > BRIDGE.squadReach) continue;
    const err = g.placementError(team, 'pontoon', p.x, p.y);
    if (err) {
      why = err;
      continue;
    }
    endStanding([u]);
    u.waypoints = undefined;
    u.order = { kind: 'dig', x: u.x, y: u.y, target: null, bridge: { x: p.x, y: p.y } };
    u.target = null;
    u.path = null;
    u.digT = BRIDGE.squadTime;
    if (g.seat >= 0) u.by = g.seat;
    return g.notify(team, 'The squad is putting a pontoon across: ' + BRIDGE.squadTime + ' seconds');
  }
  g.notify(team, why);
}

/** the squad's work on the bank is done: the pontoon goes in, to be built over its own time */
export function finishPontoon(g: Game, u: Unit, at: Pt) {
  const err = g.placementError(u.team, 'pontoon', at.x, at.y);
  if (err) return g.notify(u.team, err);
  g.funds[u.team] -= STRUCTS.pontoon.cost;
  g.structs.push(g.makeStruct('pontoon', u.team, at.x, at.y, false));
}

/** a generator is upgraded in place to a power plant, for the difference in cost; it is out while the work goes on */
function improveBuilding(g: Game, team: number, cmd: Cmd<'improve'>) {
  const s = g.find(cmd.id);
  if (!s || !s.isStruct || s.dead || s.team !== team || heldByOther(g, s)) return;
  const to = UPGRADES_TO[s.type];
  if (!to) return;
  if (s.build < 1) return g.notify(team, 'Finish building it first');
  const cost = STRUCTS[to].cost - s.def.cost;
  if (g.funds[team] < cost) return g.notify(team, 'The upgrade costs ' + cost + ' funds');
  g.funds[team] -= cost;
  s.type = to;
  s.def = STRUCTS[to];
  s.r = s.def.r;
  s.build = 0;
  s.hp = s.def.hp * 0.1;
  g.notify(team, 'Upgrading to a ' + s.def.label.toLowerCase() + ': ' + s.def.time + ' seconds without its power');
}

/** J: each howitzer fires one smoke round at the point; rocket launchers carry none */
function smokeArea(g: Game, team: number, cmd: Cmd<'smoke'>) {
  if (!Number.isFinite(cmd.x) || !Number.isFinite(cmd.y)) return;
  if (!g.upgrades[team].smoke) return g.notify(team, 'Smoke needs Smoke rounds: research it (T)');
  const guns = ownUnits(g, team, cmd.ids).filter(e => e.def.indirect && !e.def.salvo);
  if (!guns.length) return g.notify(team, 'Select howitzers first: only they carry smoke');
  const ready = guns.filter(u => !u.def.ammo || (u.ammo || 0) > 0);
  if (!ready.length) return g.notify(team, 'No shells left for smoke');
  stamp(g, ready);
  endStanding(ready);
  for (const u of ready) {
    u.order = { kind: 'bombard', x: cmd.x, y: cmd.y, target: null, smoke: true };
    u.target = null;
    u.path = null;
    u.waypoints = undefined;
  }
  g.effects.push({ kind: 'mark', x: cmd.x, y: cmd.y, t: 0, dur: 0.8, team });
  g.notify(team, plural(ready.length, 'gun') + ' laying smoke');
}

/** E: troops dig a trench where they stand */
function digIn(g: Game, team: number, cmd: Cmd<'dig'>) {
  const troops = ownUnits(g, team, cmd.ids).filter(e => e.def.troop && !e.shaken);
  if (!troops.length) return g.notify(team, 'Select troops first');
  let n = 0;
  endStanding(troops);
  for (const u of troops) {
    if (g.trenchAt(u.x, u.y)) continue;
    u.order = { kind: 'dig', x: u.x, y: u.y, target: null };
    u.target = null;
    u.path = null;
    u.digT = DIG_TIME;
    n++;
  }
  g.notify(team, n ? plural(n, 'squad') + ' digging in: ' + DIG_TIME + ' seconds' : 'Already in a trench');
}

/** F: kamikaze drones dive at the nearest target in sight; a swarm spreads its dives */
function strikeNearest(g: Game, team: number, cmd: Cmd<'strike'>) {
  const sel = ownUnits(g, team, cmd.ids).filter(e => e.def.kamikaze && !e.grounded);
  if (!sel.length) return g.notify(team, 'Select airborne kamikaze drones first');
  stamp(g, sel);
  endStanding(sel);
  let n = 0;
  const done = new Set<Swarm>();
  for (const u of sel) {
    const sw = g.swarmOf(u);
    if (sw) {
      if (!done.has(sw)) {
        done.add(sw);
        n += swarmStrike(g, sw);
      }
      continue;
    }
    const t = (u.def.prefer && acquirePreferred(g, u, 1400)) || acquireFor(g, u, 1400, 0);
    if (t && g.inLink(u, t)) {
      u.order = ATTACK(t);
      u.target = t;
      n++;
    }
  }
  g.notify(team, n ? plural(n, 'drone') + ' diving' + (done.size ? ' as a swarm' : '') : 'No target in sight for them');
  if (n) {
    const op =
      sel[0].operator && !sel[0].operator.dead ? sel[0].operator : g.nearestTroop(team, sel[0].x, sel[0].y, 900);
    if (op) g.bark('strike', op);
  }
}

function setSwarmFormation(g: Game, team: number, cmd: Cmd<'swarmFormation'>) {
  const sw = g.swarms.find(s => s.id === cmd.swarmId && s.team === team && !s.dead);
  if (sw && !sw.members.some(m => heldByOther(g, m))) sw.formation = cmd.formation;
}

/** Stow: the drones fly to their squads and ride along, batteries full and not draining */
function stowDrones(g: Game, team: number, cmd: Cmd<'stow'>) {
  let n = 0;
  for (const id of cmd.ids) {
    const u = g.find(id);
    if (!u || !u.isUnit || u.team !== team || u.dead || !u.def.air || !u.def.endurance || u.landed) continue;
    if (heldByOther(g, u)) continue;
    if (!g.landingSpot(u)) continue;
    u.stowing = true;
    u.ambushed = false;
    u.target = null;
    if (u.order.kind === 'attack') u.order = IDLE();
    n++;
  }
  g.notify(team, n ? plural(n, 'drone') + ' flying to the squads to be carried' : 'No airborne battery drone selected');
}

/** Launch: carried drones take off where their squads stand */
function launchDrones(g: Game, team: number, cmd: Cmd<'launch'>) {
  let n = 0;
  const ids = new Set(cmd.ids);
  for (const u of g.units) {
    // only a drone aboard a squad launches: one landed at the works finishes its swap there
    if (u.dead || u.team !== team || !u.landed || !u.carriedBy) continue;
    if (!ids.has(u.id) && !ids.has(u.carriedBy.id)) continue;
    if (heldByOther(g, u) || (!ids.has(u.id) && heldByOther(g, u.carriedBy))) continue;
    const d = u.def;
    // launch with what has been charged so far, a quarter at the least
    const charged = d.recharge ? 1 - Math.max(0, u.rechargeT || 0) / d.recharge : 1;
    u.batt = d.endurance! * Math.max(0.25, charged);
    u.landed = false;
    u.stowed = false;
    u.stowing = false;
    u.carriedBy = null;
    u.grace = 0;
    n++;
  }
  g.notify(team, n ? plural(n, 'drone') + ' launched' : 'No carried drone to launch');
}

/** Home: every airborne battery drone flies home for fresh batteries */
function recallDrones(g: Game, team: number) {
  let n = 0;
  for (const u of g.units) {
    if (
      u.dead ||
      u.team !== team ||
      !u.def.air ||
      !u.def.endurance ||
      u.landed ||
      u.grounded ||
      (u.def.kamikaze && u.target) ||
      heldByOther(g, u)
    )
      continue;
    u.batt = Math.min(u.batt === undefined ? u.def.endurance : u.batt, u.def.endurance * 0.24);
    u.ambushed = false;
    u.target = null;
    if (u.order.kind === 'attack') u.order = IDLE();
    n++;
  }
  g.notify(team, n ? plural(n, 'drone') + ' recalled for fresh batteries' : 'No drones in the air');
}

/** R or the panel buttons: switch the posture of every selected unit whose type has that posture */
function setMode(g: Game, team: number, cmd: Cmd<'mode'>) {
  const sel = ownUnits(g, team, cmd.ids).filter(u => {
    const m = modesOf(u.type);
    return !!m && m.some(x => x.key === cmd.mode);
  });
  if (!sel.length) return;
  let n = 0,
    label = '';
  for (const u of sel) {
    if (g.modeOf(u) === cmd.mode) continue;
    u.mode = cmd.mode;
    n++;
    label = modesOf(u.type)!.find(x => x.key === cmd.mode)!.label;
    if (cmd.mode === 'hullDown') {
      endStanding([u]);
      u.order = IDLE();
      u.path = null;
      u.waypoints = undefined;
    }
    if (cmd.mode === 'guard') u.post = { x: u.x, y: u.y };
    if (cmd.mode === 'hunt' || cmd.mode === 'hold') u.ambushed = false;
    if (cmd.mode !== 'scoot') {
      u.scoot = null;
      u.scootPending = false;
    }
  }
  if (n) g.notify(team, plural(n, 'unit') + ' switched to ' + label);
}

/** a human pilot's stick input for one drone: fly toward a point, attack a target, or dive into the ground */
function steerDrone(g: Game, team: number, cmd: Cmd<'steer'>) {
  const u = g.find(cmd.id);
  if (!u || !u.isUnit || u.team !== team || !u.def.air || u.def.auto || u.grounded || u.landed) return;
  if (heldByOther(g, u)) return;
  if (g.seat >= 0) u.by = g.seat;
  endStanding([u]);
  u.pilotT = PILOT.hold;
  u.ambushed = false;
  u.waypoints = undefined;
  const enemy = cmd.targetId !== undefined ? findEnemy(g, team, cmd.targetId) : null;
  if (enemy && g.canHitTarget(u, enemy) && g.inLink(u, enemy)) {
    u.order = ATTACK(enemy);
    u.target = enemy;
    u.diveAt = null;
    return;
  }
  const lp = leashPoint(g, u, clamp(cmd.x, 6, W - 6), clamp(cmd.y, 6, H - 6));
  u.order = MOVE(lp.x, lp.y);
  u.target = null;
  u.diveAt = cmd.dive && u.def.kamikaze ? { x: lp.x, y: lp.y } : null;
}

// ---------------------------------------------------------------- squads

/** O / Shift+O: a person from the pool joins the squad as a drone operator, or goes back */
function changeOperators(g: Game, team: number, cmd: Cmd<'ops'>) {
  const squads = ownUnits(g, team, cmd.ids).filter(u => u.def.operator);
  if (!squads.length) return g.notify(team, 'Select an infantry squad first');
  let n = 0;
  for (const u of squads) {
    if (cmd.delta > 0) {
      if ((u.ops || 1) >= OPS_MAX) continue;
      if (g.freePeople(team) < 1) {
        g.notify(team, 'No free personnel to add');
        break;
      }
      u.ops = (u.ops || 1) + 1;
      n++;
    } else if ((u.ops || 1) > 1) {
      u.ops = (u.ops || 1) - 1;
      n++;
    }
  }
  if (n) {
    g.notify(
      team,
      cmd.delta > 0
        ? plural(n, 'operator') + ' joined: each flies ' + g.opCap(team) + ' drones'
        : plural(n, 'operator') + ' returned to the pool'
    );
    if (cmd.delta > 0) g.bark('ops', squads[0]);
  } else if (cmd.delta > 0) g.notify(team, 'A squad holds at most ' + OPS_MAX + ' operators');
}

// ---------------------------------------------------------------- building and production

function setRally(g: Game, team: number, cmd: Cmd<'rally'>) {
  let n = 0;
  for (const id of cmd.ids) {
    const e = g.find(id);
    if (e && e.isStruct && e.team === team && e.def.produces && !heldByOther(g, e)) {
      e.rally = { x: cmd.x, y: cmd.y };
      n++;
    }
  }
  if (n) g.notify(team, 'Rally point set');
}

function placeBuilding(g: Game, team: number, cmd: Cmd<'place'>) {
  // only what the Build tab offers (and the road net tunnel, a net placed with Ctrl)
  if (!BUILDABLE.includes(cmd.type) && cmd.type !== 'netLine') return;
  const err = g.placementError(team, cmd.type, cmd.x, cmd.y);
  if (err) return g.notify(team, err);
  cmd = { ...cmd, type: g.resolveBuild(cmd.type, cmd.x, cmd.y) };
  g.funds[team] -= STRUCTS[cmd.type].cost;
  if (STRUCTS[cmd.type].tunnel) {
    const n = layNetLine(g, team, cmd.x, cmd.y);
    g.notify(team, plural(n, 'net') + ' strung along the road');
    return;
  }
  g.structs.push(g.makeStruct(cmd.type, team, cmd.x, cmd.y, false));
}

/** a Road net tunnel order: nets spaced along the nearest road on both sides of the click, skipping spots already taken */
export function layNetLine(g: Game, team: number, x: number, y: number): number {
  const rh = g.terrain.nearestRoad(x, y);
  if (!rh) return 0;
  const A = g.terrain.roadNodes[rh.e.a],
    B = g.terrain.roadNodes[rh.e.b],
    L = hyp(B.x - A.x, B.y - A.y) || 1,
    ux = (B.x - A.x) / L,
    uy = (B.y - A.y) / L;
  const s0 = (rh.px - A.x) * ux + (rh.py - A.y) * uy;
  let n = 0;
  for (let k = -Math.floor(NET_LINE.count / 2); k <= Math.floor(NET_LINE.count / 2); k++) {
    const s = clamp(s0 + k * NET_LINE.spacing, 0, L),
      px = A.x + ux * s,
      py = A.y + uy * s;
    if (px < 24 || py < 24 || px > W - 24 || py > H_LAND - 24) continue;
    if (
      g.structs.some(
        st => !st.dead && !st.def.trench && !st.def.mine && dist(st, { x: px, y: py }) < st.r + STRUCTS.net.r + 6
      )
    )
      continue;
    g.structs.push(g.makeStruct('net', team, px, py, false));
    n++;
  }
  return n;
}

function enqueueAt(g: Game, team: number, cmd: Cmd<'enqueue'>) {
  const fac = g.find(cmd.facId);
  if (!fac || !fac.isStruct || fac.team !== team || !fac.def.produces || !fac.def.produces.includes(cmd.type)) return;
  if (heldByOther(g, fac)) return;
  return enqueue(g, team, fac, cmd.type);
}

/** queue a unit at a factory: every reason it cannot be built is a toast */
export function enqueue(g: Game, team: number, fac: Struct, type: string) {
  const def = UNITS[type];
  if (!fac || fac.dead || !def) return;
  if (fac.build < 1) return g.notify(team, 'Still under construction');
  if (fac.queue.length >= 5) return g.notify(team, 'Production queue is full');
  if (g.funds[team] < def.cost) return g.notify(team, 'Not enough funds');
  if (g.freePeople(team) < g.crewOf(def, team))
    return g.notify(
      team,
      'Not enough personnel: needs ' + g.crewLabel(def, team) + ', ' + Math.floor(g.freePeople(team)) + ' free'
    );
  if (g.needsOperator(def, team) && g.freeSlots(team) < 1)
    g.notify(team, 'No free operator: this drone will sit grounded at the works until a squad has a free slot');
  if (def.side !== undefined && def.side !== team) return g.notify(team, 'Not available to your side');
  if (def.fixedWing && !g.upgrades[team].launchRail)
    return g.notify(team, 'Fixed-wing aircraft need Launch rails: research it (T)');
  if (def.electric && g.supply[team].powerUsed + 1 > g.supply[team].powerCap)
    return g.notify(
      team,
      'No charging capacity for another battery drone: ' +
        g.supply[team].powerUsed +
        ' of ' +
        g.supply[team].powerCap +
        '. Keep the substation standing or build generator sets.'
    );
  const pack = supplyPack(type);
  if (pack && g.food[team] < pack)
    return g.notify(
      team,
      'Not enough supplies: the stock holds ' +
        Math.floor(g.food[team]) +
        ' of the ' +
        pack +
        (def.troop ? ' a squad marches with' : ' a vehicle leaves with') +
        '. Hold wheat fields and gas sites and keep their trucks alive.'
    );
  if (def.cap && g.typeCount(team, type) >= def.cap)
    return g.notify(team, 'No more ' + def.label[team] + 's available: at most ' + def.cap + ' squads');
  g.funds[team] -= def.cost;
  // a squad marches out with a full pack, a vehicle with a full tank, drawn from the stock
  g.food[team] -= pack;
  fac.queue.push(type);
}

function cancelQueued(g: Game, team: number, cmd: Cmd<'cancel'>) {
  const fac = g.find(cmd.facId);
  if (!fac || !fac.isStruct || fac.team !== team || heldByOther(g, fac)) return;
  const type = fac.queue[cmd.index];
  if (!type) return;
  fac.queue.splice(cmd.index, 1);
  g.funds[team] += UNITS[type].cost;
  g.food[team] += supplyPack(type);
  if (cmd.index === 0) fac.progress = 0;
}

export function buyUpgrade(g: Game, team: number, key: string) {
  const u = UPGRADES[key];
  if (!u || g.upgrades[team][key]) return;
  if (key === 'aid' && team === UA && g.support < 60) return g.notify(team, 'Aid needs support of at least 60%');
  if (u.requires && !g.upgrades[team][u.requires])
    return g.notify(team, 'Needs ' + upgLabel(team, u.requires) + ' first');
  if (g.funds[team] < u.cost) return g.notify(team, 'Not enough funds');
  g.funds[team] -= u.cost;
  g.upgrades[team][key] = true;
  g.notify(team, upgLabel(team, key) + ' acquired');
  g.addLog(team, 'research', TEAMS[team].name + ' researched ' + upgLabel(team, key));
  acquireEffects(g, team, key);
}

/** what happens the moment an item is acquired, researched or bought */
export function acquireEffects(g: Game, team: number, key: string) {
  if (key === 'mobilization') g.people[team].total = Math.min(240, g.people[team].total + 40);
  // Full autonomy: every radio drone lets go of its squad
  if (key === 'auto3')
    for (const d of g.units)
      if (d.team === team && d.operator && !d.def.tether) {
        if (d.operator.drones) d.operator.drones = d.operator.drones.filter(x => x !== d);
        d.operator = null;
      }
}

// ---------------------------------------------------------------- strikes from beyond the map

function callGlideBomb(g: Game, team: number, cmd: Cmd<'kab'>) {
  const cost = STRIKES.kab.cost[team];
  if (g.kabT[team] > 0) return g.notify(team, 'Aviation reloading: ' + Math.ceil(g.kabT[team]) + ' s');
  if (g.funds[team] < cost) return g.notify(team, 'A glide bomb strike costs ' + cost + ' funds');
  g.funds[team] -= cost;
  g.kabT[team] = g.kabCooldown(team);
  g.stats.kabs[team]++;
  scheduleStrike(g, team, 'kab', clamp(cmd.x, 20, W - 20), clamp(cmd.y, 20, H_LAND - 20));
  g.notify(team, 'Glide bomb on the way: ' + STRIKES.kab.warn + ' seconds to impact');
}

/** Ukraine sends an idle Liutyi at a refinery inside Russia */
function launchDeepStrike(g: Game, team: number) {
  if (team !== UA) return g.notify(team, 'Only Ukraine flies deep strikes');
  if (g.deepT > 0) return g.notify(team, 'Deep strike crews preparing: ' + Math.ceil(g.deepT) + ' s');
  if (g.deepPending) return g.notify(team, 'A deep strike is already in the air');
  const li = g.units.find(u => !u.dead && u.team === UA && u.type === 'liutyi' && u.order.kind !== 'attack');
  if (!li) return g.notify(team, 'Needs an idle Liutyi: build one at the drone works (Launch rails)');
  if (g.funds[UA] < STRIKES.deep.cost) return g.notify(team, 'A deep strike costs ' + STRIKES.deep.cost + ' funds');
  g.funds[UA] -= STRIKES.deep.cost;
  g.deepT = STRIKES.deep.cooldown;
  killUnit(g, li, true);
  g.deepPending = { at: g.gameTime + STRIKES.deep.delay, hit: g.rng.next() < STRIKES.deep.chance };
  g.notify(UA, 'Liutyi away toward a refinery inside Russia: ' + STRIKES.deep.delay + ' seconds of flight');
  g.addLog(UA, 'info', 'A Liutyi left for the Russian interior');
}

/** Russia fires an Iskander at a chosen enemy building */
function launchMissile(g: Game, team: number, cmd: Cmd<'iskander'>) {
  if (team !== RU) return g.notify(team, 'Only Russia has Iskanders here');
  if (g.missileT > 0) return g.notify(team, 'Missile brigade reloading: ' + Math.ceil(g.missileT) + ' s');
  if (g.funds[RU] < STRIKES.missile.cost)
    return g.notify(team, 'A missile strike costs ' + STRIKES.missile.cost + ' funds');
  const t = g.find(cmd.targetId);
  if (!t || !t.isStruct || t.team === RU || !t.known[RU]) return g.notify(team, 'Pick an enemy building you have seen');
  g.funds[RU] -= STRIKES.missile.cost;
  g.missileT = STRIKES.missile.cooldown;
  g.stats.missiles++;
  scheduleStrike(g, RU, 'missile', t.x, t.y, t.id);
  g.notify(RU, 'Iskander launched: ' + STRIKES.missile.warn + ' seconds to impact');
}

/** Russia launches a Geran wave by hand (the bot gets them free on a timer) */
function launchWave(g: Game, team: number) {
  if (team !== RU) return g.notify(team, 'Only Russia launches Geran waves');
  if (g.waveT > 0) return g.notify(team, 'Launch crews reloading: ' + Math.ceil(g.waveT) + ' s');
  if (g.funds[RU] < WAVE_COST) return g.notify(team, 'A Geran wave costs ' + WAVE_COST + ' funds');
  g.funds[RU] -= WAVE_COST;
  g.waveT = WAVE_COOLDOWN;
  g.stats.waves[RU]++;
  spawnShaheds(g, 3, true);
  g.notify(RU, 'Geran wave launched: three drones and four decoys are on their way, the first two at the substation');
}
