// Words for the HUD and the manual that are not rules.
import type { TargetClass } from './units';
import type { WeatherKind } from '../types';

export const TARGET_WORDS: Record<TargetClass, string> = {
  inf: 'troops',
  veh: 'vehicles',
  struct: 'buildings',
  air: 'drones',
};
export const RANK_NAMES = ['Recruit', 'Trained', 'Veteran', 'Elite'];

/** what each weather front does, for the top bar and the toasts */
export const WEATHER_TEXT: Record<WeatherKind, { label: string; now: string; coming: string; effect: string }> = {
  clear: {
    label: 'Clear',
    now: 'Skies clearing: drones fly and see again',
    coming: 'Clearing in 30 s',
    effect: 'no penalties',
  },
  rain: {
    label: 'Rain',
    now: 'Rain: small quads see and hunt far less and drain fast, fiber FPVs and bombers less so, the long-range fixed wings fly on; fires go out, everything off the roads slows, and the low ground by the rivers turns to mud',
    coming: 'Rain in 30 s: keep the small quads near home',
    effect:
      'ground vision 85%; small radio quads see 55% as far (recon quads 50%), hunt 60% as far, fly 85% as fast, drain x1.6 and dodge 12% less; fiber FPVs, bombers and Lancets lose less; Liutyi, Gerans and jets are unhurt; fires go out 6x as fast and fields do not catch; off-road speed 80%, and after 20 s mud on the low ground by the rivers: wheels off the road there slow and may bog',
  },
  fog: {
    label: 'Fog',
    now: 'Fog: nobody sees far, drones hunt half as far, and the enemy infantry moves',
    coming: 'Fog in 30 s: drones will not see, watch the treelines',
    effect: 'vision 45%, drone hunting radius 50%, no Geran waves from the bot',
  },
  snow: {
    label: 'Snow',
    now: 'Snow: quadcopters are grounded, fixed wings ice up, and it settles: the deeper it lies, the slower the going',
    coming: 'Snow in 30 s: land the quads',
    effect:
      'quads grounded, vision 70%, battery drain x2, fires go out 6x as fast and fields do not catch, and snow builds on the ground at 12 cm a minute',
  },
};

/** the counters, one line each, for the manual */
export const COUNTERS: [string, string][] = [
  [
    'Infantry',
    'beats infantry in the open (cover matters more than numbers); loses to IFVs, bombers, and FPVs; rifles barely scratch armor or buildings',
  ],
  [
    'IFV',
    'beats infantry (autocannon x1.5) and small drones; loses to tanks (its gun does half damage to armor) and to FPVs',
  ],
  [
    'Tank',
    'beats vehicles (x1.4) and buildings (x1.2); cannot shoot drones at all and only splashes infantry (x0.6); seven FPVs kill it',
  ],
  [
    'Air-defence squad',
    'beats small drones (x1.35: FPVs, recon quads, Stingrays); useless against everything else and reaches nothing high',
  ],
  [
    'Mobile air defense',
    'beats large aircraft (x1.6: bombers, Gerans, Liutyi, Lancet); shoots nothing on the ground; a Lancet target',
  ],
  [
    'Stingray / Yelka interceptor',
    'beats drones: its seeker camera takes away the extra dodge drones have against other drones, and it is fast enough to catch a Geran-3; best against large aircraft (x1.5); prey for air defense',
  ],
  [
    'FPV, fiber FPV',
    'beats vehicles (x1.25) and troops in the open; weak against buildings (x0.7); dies to jammers (radio only), nets, air-defence squads',
  ],
  [
    'Heavy bomber',
    'beats infantry clusters and trenches (x1.4); weak against buildings and vehicles (x0.8); air defense and Stingrays kill it',
  ],
  [
    'Howitzer, rockets',
    'beats buildings (x1.3) and dug-in infantry (x1.2, rockets x1.3); needs a spotter; helpless against drones; hunted by Lancets and counter-battery radar',
  ],
  [
    'Lancet',
    'beats vehicles (x1.4: guns, air defense, jammers, tanks); weak against infantry (x0.8); air defense and interceptors stop it',
  ],
  [
    'Liutyi, Geran',
    'beats buildings (x1.3 / x1.2); cannot hit units at all; machine guns, interceptors, and air defense all get them',
  ],
  ['Jammer', 'beats radio drones outright; beaten by fiber FPVs and by anything that shoots the jammer'],
  ['Motorcycles', 'beat empty towns (speed 105); beaten by everything that shoots back'],
  [
    'Assault robot',
    'captures towns and shrugs off 40% of drone damage with nobody aboard; slow, cannot dig in or fly drones; IFVs and tanks kill it like any vehicle',
  ],
  ['Relay carrier', "projects the squads' control range 520 around itself and shoots nothing; hunted like a truck"],
];

/** the strategy tab of the manual */
export const STRATEGY: [string, string][] = [
  [
    'The shape of the war',
    'Everything on this map is either a drone, something that feeds and flies drones, or something drones are hunting. Nothing on the ground survives in the open for long, so the game is about who sees whom first, who has squads to fly, who has power to charge, and who keeps the supply roads and pipelines running. Wins come from grinding the enemy economy down and then walking artillery and fiber FPVs onto the headquarters, not from a single charge.',
  ],
  [
    'Opening',
    'Send your five squads to the nearest town at once, Lyptsi as Ukraine or Zhuravlyovka as Russia: towns pay by truck and let you build forward. Put an air-defence squad and a Stingray over your substation before the first Geran wave (about four minutes). Queue recon quads before FPVs: you can only hit what you see. Take the contested wheat field in the middle early; food is the first supply line you hit.',
  ],
  [
    'Squads and drones',
    "Until Drone swarm control, one squad flies one drone, so your airborne drone force is capped by your infantry count. Build more drones anyway: extras sit grounded and take off the moment a squad is free. Keep squads in woods, trenches, or towns a few hundred pixels behind the point you want to strike; drones cannot go beyond the squad's control range.",
  ],
  [
    'Funds, people, power, supplies',
    'Four things run an army here: funds, people, power and supplies. Funds come from the towns (their warehouses, emptied by cash trucks), gas sites and aid; they buy everything. People come slowly from the headquarters, faster with towns and wheat fields held; every crew, operator and squad needs some. Power comes from the headquarters (30), the city substation (60) and generators (20, upgraded to a power plant 90): every building except nets and trenches draws from the grid it stands on (barracks 5, works 10, armor plant 8, depot 6, radar 4, hospital 3), buildings link within 150, pylons carry the line 190, and a grid with no source runs nothing. What the buildings leave over charges battery drones, one point each. Supplies are one stock at the headquarters: the kitchens add 1.5 a second and every wheat field and gas site you hold sends a truck of 100 every 40 seconds (gas only while its pipeline is whole). A new squad takes 100 and a new vehicle 100; every shell costs 3 and every bomb 10. Squads eat and vehicles burn their supplies as they drive; both refill within 300 of the headquarters or within 120 of a town your supply trucks have stocked. A squad out of supplies fights at 60% and walks at 80%; a vehicle crawls at 35%; a gun with no shells and a bomber with no bombs wait. Cut the enemy trucks and a whole front starves at once.',
  ],
  [
    'The kill zone',
    'Where an armed enemy drone can see, nothing survives in the open: troops and trucks outside cover under its eye bleed 1.5 and 2.2 health a second, on top of the strikes themselves. A red dashed ring under every enemy drone you can see marks its zone. Cover, nets, and road net tunnels are the answer, and the zone is 25 km deep on the real front now.',
  ],
  [
    'Air defense',
    'Drones dodge bullets, so guns need volume and research. Jammers do not miss: radio drones inside the bubble slow, strike blind at half strength, and fall unless they are fiber-optic. Nets catch FPVs and most Lancets over a spot, blunt the few that get through, and drones barely scratch them (a quarter damage): it takes guns, armor, or a glide bomb to clear a net. Stingrays hunt on their own. Layer them.',
  ],
  [
    'Ground and cover',
    'Drones kill troops in the open: a squad in a field takes 45% extra from every drone strike. Get them into a town (55% less from drones), a wood (65% less, and hidden beyond 140), or a trench (75% less), and dig the trench inside a wood for the best of all (85% less). Infantry in forest also hit 50% harder. Tanks only shoot vehicles and buildings, IFVs are what shoot at troops.',
  ],
  [
    'Artillery',
    'Howitzers reach 430, rockets 620; both need a spotter to be accurate but will fire on a map point blind (Ctrl+right-click or B) with wide scatter. Guns belong in the trees: a battery in a wood is unseen beyond 140, shows on enemy radar for only two seconds after a shot, and takes 65% less from drones. In the open it is seen from anywhere, exposed for six seconds a shot, and drones hit it 45% harder. Lancets exist to kill your guns: keep a Stingray and an air-defence squad with the battery. Shells do not know whose troops are under them: your own ground units inside the splash take full damage, and unobserved fire scatters wide, so shift fire or hold it before your infantry goes in. The game warns DANGER CLOSE when an order puts your own units in the beaten zone.',
  ],
  [
    'Logistics and trade',
    'A town you hold fills its warehouse, 2 funds a second rising to 3.5 after three minutes of unbroken holding, up to 400; every 40 seconds a cash truck leaves the town with the lot and pays when it reaches your headquarters. Kill the truck and the money is gone; capture it and it is yours; take the town and you loot half the warehouse on the spot, which is why the number under a town name matters to both sides. A destroyed vehicle or gun leaves a wreck worth a quarter of its cost for two minutes: whichever side walks a squad or a robot over it takes the salvage. A derrick beside a gas site you hold makes it pay half as much again, and a silo beside a wheat field doubles its grain. Supply trucks carry 100 supplies to each town you hold, grain and oil trucks carry supplies from the fields and wells to the stock, and every 75 seconds a trade convoy goes to the border and comes back with aid. The Trade tab sells supplies 50 at a time (paid when the truck reaches the border) or buys them at half again the price, and trades technology: a licence for what you have researched, or an item bought outright from the three NATO or the partners offer. A squad standing over an unescorted truck takes it and its cargo.',
  ],
  [
    'Civilians, morale, defectors',
    'As Ukraine, every Russian civilian site or vehicle you hit costs support, and support scales your income. Keep support above 70 and hold Shebekino or Zhuravlyovka and Russian volunteers join you. Mercenaries fight well while paid and winning; North Koreans break when Russia is losing.',
  ],
  [
    'Playing Russia',
    'Your infantry and mercenaries fly your drones (North Koreans do not) until you buy Full autonomy, your Lancets hunt artillery, and Geran waves cost you nothing. Your weakness is people: defections bleed you, North Koreans break when you lose towns. Take the wheat and gas early, keep the pipeline from Kursk intact.',
  ],
  [
    'How the enemy thinks',
    'The computer commander is not a script. When a game starts it rolls a doctrine (guns, air, armor, infantry, or electronic warfare) and a temperament: how much force it masses before a sortie, whether it goes for the nearest objective or one of the next two, what it likes to buy, how busy its raids and research are. Then it reads the battlefield every second and buys the answer to what it can see: trench lines and massed infantry draw howitzers, rockets, and bombers; a fleet of drones draws Stingrays, air defense, jammers, and air-defence squads; armor and jammers draw fiber FPVs; your guns draw counter-battery and, from Russia, Lancets; a standing plant or pipeline draws Liutyis; dug-in towns draw assault robots; a battery without eyes buys a spotter. Its squads carry their attack drones to the front and launch them on contact, so a quiet column may be carrying a swarm. Its guns shell the buildings it knows, the towns you hold, the trench lines its drones see, and any gun its radar catches. So the game with it is about what you let it see: kill its spotters and it buys blind, show it one thing while you build another, and expect every move to be answered within a minute or two.',
  ],
];
