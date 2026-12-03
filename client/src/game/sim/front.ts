// The Front mode (data/front.ts): a lean start, doctrine cards drafted over the battle, and the supply line. All of
// it runs only when `g.front` is set, so a classic game, a level or an online match plays exactly as before.
//
// The draft draws its offers from its own dice (seeded from the game's seed), so a card offer never shifts a
// combat roll. Nothing pauses: an open draft picks its best card itself after DRAFT.window seconds.
import type { Game } from './game';
import { Rng } from '../rng';
import { CARDS, BASE_ALLOW, DRAFT, SUPPLY_LINE, cardsFor, UA, RU, TEAMS, UPGRADES } from '../data';
import type { Card } from '../data';
import { setKit } from './kits';
import { updateSupplyLine } from './supplyline';

export interface FrontState {
  /** the cards each side has drafted, in order */
  cards: [string[], string[]];
  /** each side's cards that the other side has found out */
  revealed: [string[], string[]];
  /** the cards on offer to each side now (empty when no draft is open), and the seconds left to pick */
  offer: [string[], string[]];
  offerLeft: [number, number];
  /** drafts each side has made, when the last one was, and when the next opens */
  drafts: [number, number];
  lastAt: [number, number];
  nextAt: [number, number];
  /** for each side, the towns it has ever held (by depot index): a new one pulls its next draft forward */
  everHeld: [boolean[], boolean[]];
  /** who held each depot at the last look */
  owners: number[];
  /** what each side may build, research and call: BASE_ALLOW plus its cards, as `unit:`, `struct:`, `upg:`, `act:` */
  allow: [Set<string>, Set<string>];
  rng: Rng;
  /** seconds to the next look at the supply line and at what the enemy has seen; a bridge count to notice changes */
  lookT: number;
  bridgesDown: number;
}

/** a pull-forward never opens a draft sooner than this many seconds after the last one */
const MIN_GAP = 120;

const keysOf = (c: { units: string[]; structs: string[]; upgs: string[]; acts: string[] }) => [
  ...c.units.map(k => 'unit:' + k),
  ...c.structs.map(k => 'struct:' + k),
  ...c.upgs.map(k => 'upg:' + k),
  ...c.acts.map(k => 'act:' + k),
];

/** the lean opening and the first draft; called by the Game constructor for the 'front' start */
export function initFront(g: Game) {
  const base = new Set(keysOf(BASE_ALLOW));
  g.front = {
    cards: [[], []],
    revealed: [[], []],
    offer: [[], []],
    offerLeft: [0, 0],
    drafts: [0, 0],
    lastAt: [-1e9, -1e9],
    nextAt: [DRAFT.at[0], DRAFT.at[0]],
    everHeld: [g.depots.map(d => d.owner === UA), g.depots.map(d => d.owner === RU)],
    owners: g.depots.map(d => d.owner),
    allow: [new Set(base), new Set(base)],
    rng: new Rng((g.seed ^ 0x5d2af7) >>> 0),
    lookT: 0,
    bridgesDown: 0,
  };
  // the lean start: no artillery depot and no air defence; anti-air squads carry rifles
  g.structs = g.structs.filter(s => !(s.type === 'artyDepot' && (s.team === UA || s.team === RU)));
  g.units = g.units.filter(u => u.type !== 'aa');
  for (const u of g.units) if (u.kit === 'aa') setKit(u, 'rifle');
  updateSupplyLine(g, true);
}

/** may `team` build, research or call this (`unit:tank`, `upg:cages`, `struct:artyDepot`, `act:kab`)? */
export function frontAllows(g: Game, team: number, key: string): boolean {
  const f = g.front;
  if (!f || (team !== UA && team !== RU)) return true;
  return f.allow[team].has(key);
}

/** the card that unlocks this key for this side, for the "Unlocked by" notice */
export function cardFor(team: number, key: string): Card | undefined {
  return cardsFor(team).find(c => keysOf(c).includes(key));
}

/** the notice when a locked thing is asked for */
export function lockedNotice(team: number, key: string): string {
  const c = cardFor(team, key);
  return c ? 'Not drafted: unlocked by the ' + c.name + ' card' : 'Not available in the Front mode';
}

/** the cards still to draft for a side */
const pool = (g: Game, T: number) => cardsFor(T).filter(c => !g.front!.cards[T].includes(c.key));

function openDraft(g: Game, T: number) {
  const f = g.front!;
  const left = pool(g, T).map(c => c.key);
  const offer: string[] = [];
  while (offer.length < DRAFT.offer && left.length) offer.push(left.splice(Math.floor(f.rng.next() * left.length), 1)[0]);
  f.offer[T] = offer;
  f.offerLeft[T] = DRAFT.window;
  if (offer.length) g.notify(T, 'Doctrine draft: pick one of ' + offer.map(k => CARDS[k].name).join(', '));
}

/** take a card from the open offer */
export function draftCard(g: Game, T: number, key: string) {
  const f = g.front;
  if (!f || !f.offer[T].includes(key)) return;
  const c = CARDS[key];
  f.cards[T].push(key);
  f.offer[T] = [];
  f.drafts[T]++;
  f.lastAt[T] = g.gameTime;
  f.nextAt[T] = f.drafts[T] < DRAFT.at.length ? Math.max(DRAFT.at[f.drafts[T]], g.gameTime + 1) : Infinity;
  for (const k of keysOf(c)) f.allow[T].add(k);
  if (c.grant) grant(g, T, c.grant);
  g.notify(T, c.name + ' drafted: ' + c.blurb.charAt(0).toLowerCase() + c.blurb.slice(1));
  g.addLog(T, 'research', TEAMS[T].name + ' drafted ' + c.name);
}

/** a building a card brings: placed by the headquarters, where the classic start has it */
function grant(g: Game, T: number, type: string) {
  const hq = g.hq(T);
  if (!hq || g.structs.some(s => s.team === T && s.type === type && !s.dead)) return;
  const dx = T === UA ? 200 : -110,
    dy = T === UA ? 30 : -46;
  g.structs.push(g.makeStruct(type, T, hq.x + dx, hq.y + dy, true));
}

/**
 * how much a side wants a card now: what it beats among the enemy's known cards, what beats it, and what the side
 * has seen of the enemy's army. The bot drafts by it, and an open draft nobody picks takes its best.
 */
export function scoreCard(g: Game, T: number, key: string): number {
  const f = g.front!,
    c = CARDS[key],
    E = 1 - T;
  const known = f.revealed[E];
  let s = 1;
  for (const k of known) {
    if (c.beats.includes(k)) s += 2;
    if (CARDS[k].beats.includes(key)) s -= 1.5;
  }
  let air = 0,
    armour = 0,
    troops = 0,
    guns = 0;
  for (const u of g.units)
    if (u.team === E && !u.dead && u.seenBy[T]) {
      if (u.def.air) air++;
      else if (u.def.troop) troops++;
      else if (u.def.indirect) guns++;
      else if (u.type === 'tank' || u.type === 'ifv' || u.type === 'ugv') armour++;
    }
  if (air >= 4 && (key === 'airdef' || key === 'ew')) s += 1.5;
  if (armour >= 2 && (key === 'engineers' || key === 'fiber' || key === 'heavy')) s += 1;
  if (troops >= 8 && (key === 'guns' || key === 'armour')) s += 1;
  if (guns >= 1 && (key === 'raiders' || key === 'heavy')) s += 1;
  // an army with no way to break a line drafts one early
  if (f.cards[T].length === 0 && (key === 'guns' || key === 'armour' || key === 'heavy')) s += 0.5;
  return s;
}

/** the bot's pick: the best score, with a little of the draft's own dice so two games do not draft alike */
export function botDraft(g: Game, T: number): string | undefined {
  const f = g.front!;
  let best: string | undefined,
    bs = -1e9;
  for (const k of f.offer[T]) {
    const s = scoreCard(g, T, k) + f.rng.next() * 0.8;
    if (s > bs) {
      bs = s;
      best = k;
    }
  }
  return best;
}

function autoPick(g: Game, T: number): string | undefined {
  const f = g.front!;
  let best: string | undefined,
    bs = -1e9;
  for (const k of f.offer[T]) {
    const s = scoreCard(g, T, k);
    if (s > bs) {
      bs = s;
      best = k;
    }
  }
  return best;
}

/** a card is found out: the side that learned it is told */
export function revealCard(g: Game, T: number, key: string) {
  const f = g.front;
  if (!f || f.revealed[T].includes(key) || !f.cards[T].includes(key)) return;
  f.revealed[T].push(key);
  g.notify(1 - T, 'Scouted: the enemy has drafted ' + CARDS[key].name);
  g.addLog(1 - T, 'info', 'Scouted the enemy doctrine ' + CARDS[key].name);
}

/** a strike or call was made: the card that allowed it is now known to the enemy */
export function revealAct(g: Game, T: number, act: string) {
  const f = g.front;
  if (!f) return;
  for (const k of f.cards[T]) if (CARDS[k].acts.includes(act)) revealCard(g, T, k);
}

/** what the enemy has seen gives a card away: a unit only a card gives, or a building it has found */
function lookForReveals(g: Game) {
  const f = g.front!;
  for (const T of [UA, RU]) {
    const E = 1 - T;
    for (const k of f.cards[T]) {
      if (f.revealed[T].includes(k)) continue;
      const c = CARDS[k];
      const shown =
        g.units.some(u => u.team === T && !u.dead && u.seenBy[E] && c.units.includes(u.type)) ||
        g.structs.some(s => s.team === T && !s.dead && s.known[E] && c.structs.includes(s.type));
      if (shown) revealCard(g, T, k);
    }
  }
}

/** one tick of the Front rules */
export function updateFront(g: Game, dt: number) {
  const f = g.front;
  if (!f) return;
  // towns changing hands: a town a side never held pulls its next draft forward, and it starts linked
  let changed = false;
  for (let i = 0; i < g.depots.length; i++) {
    const d = g.depots[i];
    if (d.owner === f.owners[i]) continue;
    f.owners[i] = d.owner;
    d.cut = false;
    changed = true;
    const T = d.owner;
    if (T !== UA && T !== RU || d.isRes || f.everHeld[T][i]) continue;
    f.everHeld[T][i] = true;
    if (f.drafts[T] < DRAFT.at.length && !f.offer[T].length && f.nextAt[T] > g.gameTime) {
      const at = Math.max(g.gameTime, f.lastAt[T] + MIN_GAP);
      if (at < f.nextAt[T]) {
        f.nextAt[T] = at;
        if (at > g.gameTime + 1) g.notify(T, d.name + ' taken: your next draft opens sooner');
      }
    }
  }
  const down = g.bridges.reduce((n, b) => n + (b.down ? 1 : 0), 0);
  if (down !== f.bridgesDown) {
    f.bridgesDown = down;
    changed = true;
  }
  f.lookT -= dt;
  if (changed || f.lookT <= 0) {
    f.lookT = SUPPLY_LINE.every;
    updateSupplyLine(g);
    lookForReveals(g);
  }
  // the drafts
  for (const T of [UA, RU]) {
    if (f.offer[T].length) {
      f.offerLeft[T] -= dt;
      const pick =
        g.isBot[T] && f.offerLeft[T] <= DRAFT.window - 2
          ? botDraft(g, T)
          : f.offerLeft[T] <= 0
            ? autoPick(g, T)
            : undefined;
      if (pick) {
        if (!g.isBot[T]) g.notify(T, 'Time up: the staff picked ' + CARDS[pick].name);
        draftCard(g, T, pick);
      }
    } else if (g.gameTime >= f.nextAt[T] && f.drafts[T] < DRAFT.at.length) openDraft(g, T);
  }
}

/** Front state in the game's hash, so two lockstep clients that drafted differently are caught */
export function hashFront(g: Game, mix: (v: number) => void) {
  const f = g.front;
  if (!f) return;
  for (const T of [UA, RU]) {
    mix(f.drafts[T]);
    for (const k of f.cards[T]) mix(k.length * 31 + k.charCodeAt(0));
    mix(f.revealed[T].length);
    mix(f.offer[T].length);
  }
  for (const d of g.depots) mix(d.cut ? 1 : 0);
}

/** the research list in the Front mode: what the side's cards allow */
export const upgAllowed = (g: Game, T: number, key: string) => !g.front || frontAllows(g, T, 'upg:' + key) || !UPGRADES[key];
