// Achievements. Each is earned once and kept in localStorage; in the desktop (Steam) app, `window.steam` (desktop/
// preload.js) passes it on to Steam as well, under its Steam API name. They reward playing well and learning the
// war, never harm to civilians. Client-only: they read the finished or running game, never write to it.
import type { Game } from './sim';

const KEY = 'greyzone.achievements';
const SIDES_KEY = 'greyzone.sidesPlayed';

export interface AchievementDef {
  id: string;
  /** the name in the Steamworks back end (Stats & Achievements); keep these when renaming the titles */
  steam: string;
  title: string;
  text: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'firstWin', steam: 'ACH_FIRST_WIN', title: 'First victory', text: 'Win a battle or finish a level.' },
  {
    id: 'firstLevel',
    steam: 'ACH_FIRST_LEVEL',
    title: 'Boots on the ground',
    text: 'Finish the first campaign level.',
  },
  { id: 'f16', steam: 'ACH_F16', title: 'Air bridge', text: 'Receive an F-16 from NATO.' },
  {
    id: 'grenadeTank',
    steam: 'ACH_GRENADE_TANK',
    title: 'Close quarters',
    text: 'Destroy an enemy tank with a hand grenade.',
  },
  {
    id: 'buildingHeld',
    steam: 'ACH_BUILDING_HELD',
    title: 'Hold the building',
    text: 'Squads inside buildings destroy five enemy units in one battle.',
  },
  {
    id: 'bothSides',
    steam: 'ACH_BOTH_SIDES',
    title: 'Both sides of the line',
    text: 'Finish a battle as Ukraine and a battle as Russia.',
  },
];

/** squads in buildings must destroy this many enemy units in one battle for Hold the building */
export const BUILDING_HELD_KILLS = 5;

/** the desktop app's bridge to Steam (desktop/preload.js); absent on the web */
interface SteamBridge {
  isRunning?: () => boolean;
  activate?: (name: string) => boolean;
}
function steam(): SteamBridge | null {
  const w = typeof window !== 'undefined' ? (window as unknown as { steam?: SteamBridge }) : null;
  return w?.steam ?? null;
}

function read(key: string): Record<string, number> {
  try {
    const j = JSON.parse(localStorage.getItem(key) || '{}');
    return j && typeof j === 'object' ? j : {};
  } catch {
    return {};
  }
}
function write(key: string, v: Record<string, number>) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    // private browsing: kept for this visit only
  }
}

/** the achievements earned so far: id to the time it was earned */
export function earned(): Record<string, number> {
  return read(KEY);
}

/** earn one; true if it is new. Steam is told too when the desktop app runs under Steam */
export function unlock(id: string): boolean {
  const def = ACHIEVEMENTS.find(a => a.id === id);
  if (!def) return false;
  const have = read(KEY);
  if (have[id]) return false;
  have[id] = Date.now();
  write(KEY, have);
  try {
    steam()?.activate?.(def.steam);
  } catch {
    // Steam not running: the achievement is kept here and passed on next time (syncSteam)
  }
  return true;
}

/** pass on to Steam what was earned while it was not running; called once when the app starts */
export function syncSteam() {
  const s = steam();
  if (!s?.activate || (s.isRunning && !s.isRunning())) return;
  const have = read(KEY);
  for (const a of ACHIEVEMENTS)
    if (have[a.id])
      try {
        s.activate(a.steam);
      } catch {
        return;
      }
}

/** what can be earned while the battle runs; returns the ids earned now */
export function checkDuring(g: Game, team: number): string[] {
  const got: string[] = [];
  const t = (id: string, ok: boolean) => ok && unlock(id) && got.push(id);
  t('f16', g.stats.f16s[team] > 0);
  t('grenadeTank', g.stats.grenadeTanks[team] > 0);
  t('buildingHeld', g.stats.garrisonKills[team] >= BUILDING_HELD_KILLS);
  return got;
}

/** what is earned when a battle ends: a win, a level, having played both sides */
export function checkEnd(g: Game, team: number, won: boolean, levelId?: string): string[] {
  const got = checkDuring(g, team);
  const t = (id: string, ok: boolean) => ok && unlock(id) && got.push(id);
  t('firstWin', won);
  t('firstLevel', won && levelId === LEVEL_ONE);
  const sides = read(SIDES_KEY);
  sides[team] = 1;
  write(SIDES_KEY, sides);
  t('bothSides', !!sides[0] && !!sides[1]);
  return got;
}

/** the first campaign level: new players are sent here */
export const LEVEL_ONE = 'boots';

export function titleOf(id: string): string {
  return ACHIEVEMENTS.find(a => a.id === id)?.title || id;
}
