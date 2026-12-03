// The coach: short hints in context the first few times something comes up (selecting, giving orders, drones, cover,
// spotting for the guns) and a field note the first time the player meets a unit or a mechanic. What has been shown is
// remembered in localStorage, so a returning player is not told again. Client-only: it reads the game and the
// controller, never writes to them.
import { FIELD_NOTES, UNITS } from './data';
import type { FieldNote } from './data';
import type { Game } from './sim';
import type { Entity, Unit } from './types';

const HINTS_KEY = 'greyzone.hints';
const NOTES_KEY = 'greyzone.notes';

/** what the coach is shown each check: the player's side and selection, how long the battle has run */
export interface CoachView {
  team: number;
  selection: Entity[];
}

export interface Hint {
  id: string;
  title: string;
  text: string;
  /** shown in at most this many battles */
  max: number;
}

/** the hints, in the order a new player usually needs them */
export const HINTS: Hint[] = [
  {
    id: 'select',
    title: 'Selecting',
    text: 'Left-drag a box around your units to select them, or click one. Double-click a unit to take every one of that type on screen; ` takes your whole army.',
    max: 3,
  },
  {
    id: 'order',
    title: 'Giving orders',
    text: 'Right-click the ground to move there, or an enemy to attack it. Shift+right-click adds waypoints; Q then a click moves while fighting whatever is met.',
    max: 3,
  },
  {
    id: 'drones',
    title: 'Drones',
    text: "Drones are flown by your squads and must stay within a squad's control range. They run on batteries, and kamikaze drones are spent on their target. Guns and drones only hit what your side has spotted.",
    max: 3,
  },
  {
    id: 'cover',
    title: 'Cover',
    text: 'A squad in the open is taking fire. Squads in woods, trenches and buildings take far less harm, above all from drones: right-click a building to go inside, or press E to dig in.',
    max: 3,
  },
  {
    id: 'spotting',
    title: 'Spotting for the guns',
    text: 'Artillery fires only at what your side can see. Keep a recon drone or a squad watching the target, or use B and a click to fire on a map point blind.',
    max: 2,
  },
];

export interface CoachCard {
  kind: 'hint' | 'note';
  id: string;
  title: string;
  text: string;
}

function readCounts(key: string): Record<string, number> {
  try {
    const j = JSON.parse(localStorage.getItem(key) || '{}');
    return j && typeof j === 'object' ? j : {};
  } catch {
    return {};
  }
}
function writeCounts(key: string, v: Record<string, number>) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    // private browsing: the hints come back next visit
  }
}

/** forget every hint and field note shown, so they all come again */
export function resetCoach() {
  writeCounts(HINTS_KEY, {});
  writeCounts(NOTES_KEY, {});
}

/** field notes already shown to this player */
export function seenNotes(): string[] {
  return Object.keys(readCounts(NOTES_KEY));
}

const own = (u: Unit, team: number) => !u.dead && u.team === team;

/** which field note's subject is in front of the player right now */
export function noteDue(g: Game, team: number, n: FieldNote): boolean {
  if (n.side !== undefined && n.side !== team) return false;
  if (n.units) {
    const set = n.units;
    for (const u of g.units)
      if (!u.dead && set.includes(u.type) && (u.team === team || (u.team >= 0 && g.inVision(team, u.x, u.y))))
        return true;
  }
  if (n.structs) {
    const set = n.structs;
    for (const s of g.structs)
      if (!s.dead && set.includes(s.type) && (s.team === team || g.inVision(team, s.x, s.y))) return true;
  }
  switch (n.id) {
    case 'glide':
      return g.stats.kabs[0] + g.stats.kabs[1] > 0;
    case 'civilians':
      return g.civ.lost[0] + g.civ.harmedByUA + g.civ.carsKilled[0] + g.civ.carsKilled[1] > 0;
    case 'ruLosses':
    case 'uaLosses':
      // units the enemy destroyed, not drones spent on their own strikes
      return Object.values(g.stats.lostTo[team]).reduce((a, b) => a + b, 0) >= 3;
  }
  return false;
}

/** whether a hint's situation has come up */
export function hintDue(g: Game, v: CoachView, id: string, idleSelect: number): boolean {
  const sel = v.selection.filter((e): e is Unit => !!e.isUnit && own(e as Unit, v.team));
  switch (id) {
    case 'select':
      return idleSelect >= 10;
    case 'order':
      return sel.length > 0 && sel.some(u => !u.def.auto);
    case 'drones':
      return sel.some(u => !!u.def.air && !!u.def.operated);
    case 'cover':
      return g.units.some(
        u => own(u, v.team) && u.def.troop && !u.inside && (u.cover || 'open') === 'open' && u.hp < u.def.hp * 0.8
      );
    case 'spotting':
      return sel.some(u => !!u.def.indirect);
  }
  return false;
}

/**
 * one coach per battle. `check` is called a couple of times a second while the battle runs and returns a card to show
 * or null; the page shows one card at a time and calls `dismiss` when the player closes it (or it times out).
 */
export class Coach {
  private hints = readCounts(HINTS_KEY);
  private notes = readCounts(NOTES_KEY);
  /** hints already shown in this battle */
  private shownHere = new Set<string>();
  private idleSelect = 0;
  /** seconds until the next card may appear, so they do not crowd the player */
  private gap = 4;
  current: CoachCard | null = null;

  constructor(
    /** hints on or off (field notes come with them) */
    public enabled: () => boolean
  ) {}

  check(g: Game, v: CoachView, dt: number): CoachCard | null {
    if (!this.enabled()) return null;
    this.idleSelect = v.selection.length ? 0 : this.idleSelect + dt;
    if (this.current) return null;
    this.gap -= dt;
    if (this.gap > 0) return null;
    for (const h of HINTS) {
      if (this.shownHere.has(h.id) || (this.hints[h.id] || 0) >= h.max) continue;
      if (!hintDue(g, v, h.id, this.idleSelect)) continue;
      this.shownHere.add(h.id);
      this.hints[h.id] = (this.hints[h.id] || 0) + 1;
      writeCounts(HINTS_KEY, this.hints);
      return (this.current = { kind: 'hint', id: h.id, title: h.title, text: h.text });
    }
    for (const n of FIELD_NOTES) {
      if (this.notes[n.id] || !noteDue(g, v.team, n)) continue;
      this.notes[n.id] = 1;
      writeCounts(NOTES_KEY, this.notes);
      return (this.current = { kind: 'note', id: n.id, title: n.title, text: n.text });
    }
    return null;
  }

  dismiss() {
    this.current = null;
    this.gap = 12;
  }
}

/** unit types the field notes name that do not exist (for the checks) */
export function unknownNoteUnits(): string[] {
  return FIELD_NOTES.flatMap(n => n.units || []).filter(k => !UNITS[k]);
}
