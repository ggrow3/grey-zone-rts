// Research. Each item hangs on a branch at a tier; `requires` is the item below it on the branch.
// The effect of an item is wherever the sim checks `g.upgrades[team].<key>`.
import { RU } from './teams';

export interface UpgradeDef {
  label: string;
  /** Russia's name for it, when the sides call it something different */
  labelRU?: string;
  desc: string;
  cost: number;
  requires?: string;
  branch: string;
  tier: number;
}

export const UPGRADES: Record<string, UpgradeDef> = {
  // ---- Drones
  relay: {
    label: 'Signal relay',
    desc: 'Squads control their drones 400 farther, drones that hunt look 120 farther for targets, and a drone that loses its squad keeps flying for 10 seconds to find another',
    cost: 1100,
    branch: 'Drones',
    tier: 1,
  },
  auto2: {
    label: 'Drone swarm control',
    desc: 'Every operator flies 6 drones instead of 3',
    cost: 1400,
    requires: 'relay',
    branch: 'Drones',
    tier: 2,
  },
  auto3: {
    label: 'Full autonomy',
    desc: 'Drones need no operator and no control range (fiber FPVs still need their squad)',
    cost: 2200,
    requires: 'auto2',
    branch: 'Drones',
    tier: 3,
  },
  freqHop: {
    label: 'Frequency hopping',
    desc: 'Enemy jamming does half the damage to your drones',
    cost: 1200,
    branch: 'Drones',
    tier: 1,
  },
  launchRail: {
    label: 'Launch rails',
    desc: 'The drone works builds fixed-wing strike drones (the Liutyi for Ukraine, the Lancet for Russia), and recon drones fly long range: they see 450 and fly 1100 from their squad',
    cost: 600,
    branch: 'Drones',
    tier: 1,
  },
  // ---- Infantry
  atKits: {
    label: 'Anti-tank kits',
    desc: 'Squads near a barracks or the headquarters can take guided anti-tank missiles (120 a squad): they kill vehicles and crack buildings, and do little to troops',
    cost: 700,
    branch: 'Infantry',
    tier: 1,
  },
  aaKits: {
    label: 'Air-defence kits',
    desc: 'Squads near a barracks or the headquarters can take machine guns and shoulder-fired missiles (100 a squad): they shoot down low drones',
    cost: 600,
    branch: 'Infantry',
    tier: 1,
  },
  engineers: {
    label: 'Combat engineers',
    desc: 'Squads lay minefields where they stand (H) and put pontoon bridges across rivers (V); heavy bomber drones lay minefields too',
    cost: 700,
    branch: 'Infantry',
    tier: 1,
  },
  medevac: {
    label: 'Medevac and training',
    desc: 'Hospitals heal twice as fast, people join twice as fast, and a lost squad or crew loses a quarter of its people instead of half',
    cost: 1100,
    branch: 'Infantry',
    tier: 2,
  },
  // ---- Guns and armour
  smoke: {
    label: 'Smoke rounds',
    desc: 'Howitzers can fire smoke (J): a cloud that hides everything on the ground inside it for half a minute',
    cost: 600,
    branch: 'Guns and armour',
    tier: 1,
  },
  cages: {
    label: 'Anti-drone cages',
    desc: 'Welded cages and netting on every vehicle: drones do 35% less damage to them',
    cost: 900,
    branch: 'Guns and armour',
    tier: 1,
  },
  // ---- Air defence
  aaRange: {
    label: 'Integrated air defence',
    desc: 'Ground anti-air reaches 40 farther against drones, drones dodge your guns 15% less, and your jammers reach 60 farther',
    cost: 1400,
    branch: 'Air defence',
    tier: 1,
  },
  samNet: {
    label: 'Patriot coverage',
    labelRU: 'S-400 coverage',
    desc: 'Your mobile air defense intercepts glide bombs at 65% and ballistic missiles at 60% instead of 35% and 30%',
    cost: 1500,
    requires: 'aaRange',
    branch: 'Air defence',
    tier: 2,
  },
  // ---- Economy
  logistics: {
    label: 'Logistics reform',
    desc: 'Trucks deliver half as much again, and they drive themselves: no crew from your pool, and a lost truck loses nobody',
    cost: 1100,
    branch: 'Economy',
    tier: 1,
  },
  thermal: {
    label: 'Thermal cameras',
    desc: 'Every unit and building sees 25% farther; drones see 30% farther again and lose nothing at night',
    cost: 1100,
    branch: 'Economy',
    tier: 1,
  },
  mobilization: {
    label: 'Mobilization wave',
    desc: 'Forty more people join the pool at once (to 240 at most)',
    cost: 1200,
    branch: 'Economy',
    tier: 1,
  },
  aid: {
    label: 'Aid package',
    labelRU: 'War economy',
    desc: '+8 funds a second (Ukraine needs public support of 60 or more)',
    cost: 1500,
    requires: 'logistics',
    branch: 'Economy',
    tier: 2,
  },
};

/** research keys from before the tree was rebuilt, and what each became (absent: it was cut) */
export const OLD_RESEARCH: Record<string, string> = {
  auto1: 'relay',
  repeaters: 'relay',
  training: 'medevac',
  gunnery: 'aaRange',
  ewPlus: 'aaRange',
  ugvLogistics: 'logistics',
  nightOps: 'thermal',
};

export const TECH_BRANCHES = ['Drones', 'Infantry', 'Guns and armour', 'Air defence', 'Economy'];

export function upgLabel(team: number, k: string): string {
  const u = UPGRADES[k];
  return team === RU && u.labelRU ? u.labelRU : u.label;
}
