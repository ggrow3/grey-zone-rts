// The Front mode: each side starts lean and drafts doctrine cards over the battle. A card unlocks units, buildings,
// research and strikes; what a side has not drafted it cannot build or call. Every card is strong against some
// cards and weak against others, so the draft is a game of reading the enemy's hand. The numbers here are rules
// data; the sim code that reads them is sim/front.ts and sim/supplyline.ts.

export interface Card {
  key: string;
  name: string;
  /** only this side may draft it (0 Ukraine, 1 Russia); both when left out */
  side?: number;
  /** one line: what it gives */
  blurb: string;
  units: string[];
  structs: string[];
  upgs: string[];
  /** strikes and calls: kab, deep, iskander, wave, nato */
  acts: string[];
  /** the cards it is strong against */
  beats: string[];
  /** a building it brings with it, placed by the headquarters */
  grant?: string;
}

const card = (c: Partial<Card> & Pick<Card, 'key' | 'name' | 'blurb' | 'beats'>): Card => ({
  units: [],
  structs: [],
  upgs: [],
  acts: [],
  ...c,
});

export const CARDS: Record<string, Card> = {
  fiber: card({
    key: 'fiber',
    name: 'Fiber optics',
    blurb: 'Fiber-optic FPVs that no jammer can touch, and the autonomy research',
    units: ['fiberFpv'],
    upgs: ['relay', 'auto2', 'auto3'],
    beats: ['armour', 'ew', 'robots'],
  }),
  armour: card({
    key: 'armour',
    name: 'Armour fist',
    blurb: 'Tanks, and cages against drones',
    units: ['tank'],
    upgs: ['cages'],
    beats: ['raiders', 'storm', 'airdef', 'guns'],
  }),
  guns: card({
    key: 'guns',
    name: 'Guns',
    blurb: 'An artillery depot by your headquarters, howitzers, rocket launchers and smoke',
    units: ['howitzer', 'mlrs'],
    structs: ['artyDepot'],
    upgs: ['smoke'],
    grant: 'artyDepot',
    beats: ['engineers', 'airdef', 'ew', 'storm'],
  }),
  ew: card({
    key: 'ew',
    name: 'Electronic warfare',
    blurb: 'Jammers, and frequency hopping for your own drones',
    units: ['jammer'],
    upgs: ['freqHop'],
    beats: ['heavy', 'robots'],
  }),
  airdef: card({
    key: 'airdef',
    name: 'Air defence',
    blurb: 'Air defence vehicles, interceptor drones, anti-air kits and the SAM net',
    units: ['aa', 'interceptor'],
    upgs: ['aaKits', 'aaRange', 'samNet'],
    beats: ['heavy', 'fiber', 'strikes', 'nato'],
  }),
  raiders: card({
    key: 'raiders',
    name: 'Night raiders',
    blurb: 'Snipers, motorbike raiders and thermal cameras',
    units: ['sniper', 'moto'],
    upgs: ['thermal'],
    beats: ['guns', 'fiber', 'airdef'],
  }),
  engineers: card({
    key: 'engineers',
    name: 'Engineers',
    blurb: 'Minefields, pontoon bridges and anti-tank kits',
    upgs: ['engineers', 'atKits'],
    beats: ['armour', 'raiders'],
  }),
  heavy: card({
    key: 'heavy',
    name: 'Heavy drones',
    blurb: 'Heavy bombers, long-range strike drones and launch rails',
    units: ['bomber', 'liutyi', 'lancet'],
    upgs: ['launchRail'],
    acts: ['deep'],
    beats: ['guns', 'engineers', 'armour'],
  }),
  nato: card({
    key: 'nato',
    name: 'NATO aid',
    side: 0,
    blurb: 'An F-16 and NATO trade, glide bombs, and the Legion',
    units: ['merc'],
    acts: ['nato', 'kab'],
    beats: ['strikes', 'heavy'],
  }),
  robots: card({
    key: 'robots',
    name: 'Robot line',
    side: 0,
    blurb: 'Ground robots and relay carriers',
    units: ['ugv', 'relay'],
    beats: ['engineers', 'storm'],
  }),
  strikes: card({
    key: 'strikes',
    name: 'Strike campaign',
    side: 1,
    blurb: 'Geran waves, Iskander missiles and glide bombs',
    acts: ['wave', 'iskander', 'kab'],
    beats: ['guns', 'engineers'],
  }),
  storm: card({
    key: 'storm',
    name: 'Storm assault',
    side: 1,
    blurb: 'North Korean battalions and mercenaries',
    units: ['dprk', 'merc'],
    beats: ['fiber', 'ew', 'nato'],
  }),
};

/** what each side has from the start, before any card */
export const BASE_ALLOW = {
  units: ['infantry', 'fpv', 'mavic', 'ifv'],
  structs: ['generator', 'pylon', 'net', 'netLine', 'siteWorks', 'aidPost', 'radar', 'barracks', 'droneWorks', 'armorPlant'],
  upgs: ['logistics', 'medevac', 'mobilization', 'aid'],
  acts: [] as string[],
};

/**
 * drafts open at these game times (seconds); each offers `offer` cards and picks the best one itself after `window`
 * seconds. The first time a side takes a town it has never held, its next draft is pulled forward to that moment.
 */
export const DRAFT = { at: [0, 240, 540, 900], window: 30, offer: 3 };

/** the supply line: how often it is worked out, and how far a town or headquarters may be from its road */
export const SUPPLY_LINE = { every: 1, snap: 220 };

/** the cards a side may draft */
export const cardsFor = (team: number) => Object.values(CARDS).filter(c => c.side === undefined || c.side === team);
