<script setup lang="ts">
import { ref } from 'vue';
import {
  strengths,
  UNITS,
  STRUCTS,
  CIV_TYPES,
  STRATEGY,
  BUILDING_NOTES,
  UA,
  MODE_SETS,
  MODE_SET_OF,
  unitPoints,
  structPoints,
  SCORE,
} from '../../game/data';
import type { UnitDef } from '../../game/data';
import { BARK_GLOSS, COUNTERS } from '../../game/data';
import { factionFacts } from '../../game/factions';
import type { WorldMap } from '../../game/map';

const props = defineProps<{ map: WorldMap }>();
defineEmits<{ (e: 'close'): void }>();
const facts = factionFacts(props.map);
const tab = ref<'units' | 'buildings' | 'armies' | 'strategy' | 'controls'>('units');
const groups: [string, (k: string) => boolean][] = [
  ['Drones', k => !!UNITS[k].air],
  ['Troops', k => !!UNITS[k].troop],
  ['Vehicles and artillery', k => !UNITS[k].air && !UNITS[k].troop && !UNITS[k].auto],
  ['Logistics and civilians', k => !!UNITS[k].auto],
];
function unitStats(d: UnitDef) {
  const bits: string[] = [];
  bits.push(d.cost ? d.cost + ' funds' : 'not built', d.time ? d.time + ' s' : '');
  if (d.crew) bits.push(d.crew + ' crew');
  if (d.operated) bits.push('flown by a squad (' + (d.link || 650) + ' range)');
  if (d.electric) bits.push('battery ' + d.endurance + ' s');
  if (d.fuelDrone) bits.push('gasoline');
  if (d.jet) bits.push('turbojet');
  bits.push(
    d.hp + ' hp',
    d.speed + ' speed' + (d.roadMul ? ', +' + Math.round((d.roadMul - 1) * 100) + '% on roads' : '')
  );
  if (d.kamikaze) bits.push('warhead ' + d.dmg + (d.splash ? ', splash ' + d.splash : ''));
  else if (d.dmg)
    bits.push(
      'damage ' +
        d.dmg +
        (d.salvo ? ' x' + d.salvo : '') +
        ' every ' +
        d.rof +
        ' s, range ' +
        d.range +
        (d.minRange ? ' (min ' + d.minRange + ')' : '')
    );
  bits.push('good against ' + strengths(d).good, 'bad against ' + strengths(d).bad);
  if (d.evade) bits.push('dodges ' + Math.round(d.evade * 100) + '%');
  if (d.jam) bits.push('jams within ' + d.jam);
  if (d.vision) bits.push('sees ' + d.vision);
  if (d.canCapture) bits.push('captures');
  if (d.operator) bits.push('flies drones');
  if (d.morale) bits.push('has morale');
  if (d.upkeep) bits.push('wages ' + d.upkeep + '/s');
  if (d.cap) bits.push('max ' + d.cap);
  if (d.side !== undefined) bits.push(d.side === UA ? 'Ukraine only' : 'Russia only');
  if (!d.civ) bits.push('worth ' + unitPoints(d) + (unitPoints(d) === 1 ? ' point' : ' points'));
  return bits.filter(Boolean).join(' · ');
}
/** the postures, grouped for the manual: which units, which modes */
const POSTURES = Object.entries(MODE_SETS).map(([set, defs]) => ({
  units: Object.keys(MODE_SET_OF)
    .filter(k => MODE_SET_OF[k] === set)
    .map(k =>
      UNITS[k].label[0] === UNITS[k].label[1] ? UNITS[k].label[0] : UNITS[k].label[0] + ' / ' + UNITS[k].label[1]
    )
    .join(', '),
  defs,
}));
const CONTROLS: [string, string][] = [
  ['Left-drag', 'select units'],
  ['Right-click', 'move, attack, or set a factory rally point'],
  ['Shift+right-click', 'queue a waypoint: units go there after finishing their current move, as many as you like'],
  [
    'Z X C V B H J U I',
    'with one factory selected: produce the first to ninth thing on its list. With units selected the same letters are orders (X patrol, B fire, H mines, J smoke, U dismount, I stow or launch)',
  ],
  [
    'Y',
    'take the sticks of the selected drone: it flies to your cursor, left-click attacks a target (or dives a kamikaze drone onto a point), right-click lets go, Y or Esc hands the drone back',
  ],
  [
    'R',
    'cycle the posture of the selected units: hunt, hold, or ambush for FPVs; patrol or guard for interceptors; high or low for recon quads; shoot and scoot for guns; hull down for armor; creep for infantry; silent jammers, passive air defense',
  ],
  [
    'Q, then click',
    'attack-move: units stop to fight anything they meet on the way, then carry on (Shift-click queues it)',
  ],
  [
    'X, then click',
    'patrol: units walk between where they stand and the point you click, fighting what they meet, round and round until given another order. Shift-click adds points to the round',
  ],
  [
    'H',
    'minefield (needs Combat engineers): a selected infantry squad lays one where it stands in 8 seconds; with a heavy bomber drone selected, the next click is where it flies to lay one. 150 funds, four charges, twelve fields at most. The enemy cannot see it. An enemy vehicle that drives in loses much of its health and is stopped for a few seconds, a squad loses less; your own side crosses freely',
  ],
  [
    'Kit buttons (squads)',
    'a squad within 300 of the headquarters or a barracks changes its weapons: rifles (against troops), anti-tank missiles (against vehicles and buildings) or air defence (against low drones). Anti-tank and air-defence kits are researched first (Infantry branch) and cost 120 and 100 a squad',
  ],
  [
    'V',
    'with a squad on a river bank (needs Combat engineers): it puts a pontoon bridge across in 8 seconds of work (300 funds), which both sides can use',
  ],
  ['Ctrl-click (placing a net)', 'lays the road net tunnel: five nets along the nearest road in one order'],
  [
    'J, then click',
    'smoke (needs Smoke rounds): each selected howitzer puts one smoke round on the point, no damage. The cloud lasts half a minute. Anything on the ground inside it is seen only from 60 away and sees little itself, drones cannot pick targets in it, and artillery fires on it blind. It hides the enemy as well as you',
  ],
  [
    'Right-click an IFV with infantry selected',
    'a squad walks over and gets in. It rides at the speed of the vehicle, unseen and out of reach of fire. U with the vehicle selected puts it out. If the IFV is destroyed the squad gets out with 40% of its health gone',
  ],
  [
    'Right-click one of your own',
    'follow it and fight what comes near: air defence escorting a column, squads guarding a building. If it is lost they stop where they are',
  ],
  ['. and ,', 'cycle through idle squads (.) or idle drones (,), camera and selection jumping to each'],
  [
    'Backspace',
    'jump to the latest thing that happened to your side: a unit lost, a building under attack, a town taken. The minimap pings them in red',
  ],
  [
    'Alt + click',
    'with a teammate on your side: leave them a marker on the map, the minimap, an enemy or a building, and pick the order (Attack, Defend, Go here, Build here, Watch). Alt+click a marker to clear it',
  ],
  [
    '/',
    "jump to your teammate's newest marker; press again for the one before. Right-click a marker with units selected to send them to carry it out",
  ],
  [']', 'solo games: simulation speed 1x, 2x, 3x'],
  ['Home', 'recall every battery drone for fresh batteries: do it before the snow'],
  [
    'I',
    'stow the selected drones on their squads (they ride along, batteries full, out of reach), or launch the drones a selected squad carries',
  ],
  ['Shift-click a product', 'queue five'],
  ['Click a type in a mixed selection', 'keep only that type'],
  ['F', 'selected kamikaze drones dive at the nearest target they can see; a swarm spreads its dives'],
  ['Ctrl+right-click, or B then click', 'artillery fires on a map point, seen or unseen'],
  ['E', 'selected troops dig a trench where they stand'],
  ['O / Shift+O', 'add a person to the selected squad as a drone operator, or send one back'],
  ['M', 'this manual'],
  ['T', 'research tree'],
  ['L', 'unit shape legend'],
  ['K', 'battle log'],
  ['N', 'sound: effects and voice, effects only, off'],
  [
    'Double-click',
    'on a unit: select every unit of that type on screen (tanks, squads, drones alike); on empty ground: every drone on screen. With Ctrl held: every unit of that type on the whole map',
  ],
  ['`', 'select your whole army, wherever it is'],
  ['G', 'form the selected drones into a swarm, or disband one'],
  [
    'Shift+1 to 0',
    'assign the selection to one of ten groups (Ctrl works too where the browser does not take it); the digit recalls the group, and the same digit again at once moves the camera to it',
  ],
  ['F1 to F4', 'go to a saved camera spot; Shift+F1 to F4 saves the view you are looking at'],
  ['W A S D, arrows, screen edge, minimap', 'move the camera'],
  ['Mouse wheel, + and -', 'zoom'],
  ['Space', 'jump to headquarters'],
  ['P', 'pause (solo games)'],
  ['Enter', 'chat (multiplayer)'],
  ['Esc', 'cancel or deselect'],
];
</script>

<template>
  <div id="manual" class="panel">
    <div id="manualHead">
      <h3>Field manual</h3>
      <div id="manualTabs">
        <button
          v-for="[k, l] in [
            ['units', 'Units'],
            ['buildings', 'Buildings'],
            ['armies', 'Two armies'],
            ['strategy', 'Strategy'],
            ['controls', 'Controls'],
          ]"
          :key="k"
          type="button"
          :class="{ on: tab === k }"
          @click="tab = k as typeof tab"
        >
          {{ l }}
        </button>
      </div>
      <button type="button" class="close" @click="$emit('close')">Close (M)</button>
    </div>
    <div id="manualBody">
      <template v-if="tab === 'units'">
        <template v-for="[title, f] in groups" :key="title">
          <h4>{{ title }}</h4>
          <div class="uentry" v-for="k in Object.keys(UNITS).filter(f)" :key="k">
            <div>
              <div class="un">
                {{
                  UNITS[k].label[0] === UNITS[k].label[1]
                    ? UNITS[k].label[0]
                    : UNITS[k].label[0] + ' / ' + UNITS[k].label[1]
                }}
              </div>
              <div class="us">{{ unitStats(UNITS[k]) }}</div>
            </div>
            <div>{{ UNITS[k].blurb }}</div>
          </div>
        </template>
      </template>
      <template v-else-if="tab === 'buildings'">
        <h4>Yours to build or hold</h4>
        <div class="uentry" v-for="(d, k) in STRUCTS" :key="k">
          <div>
            <div class="un">{{ d.label }}</div>
            <div class="us">
              {{
                [
                  d.cost ? d.cost + ' funds, ' + d.time + ' s' : 'placed at start',
                  d.hp + ' hp',
                  d.vision ? 'sees ' + d.vision : '',
                  d.jam ? 'jams ' + d.jam : '',
                  d.netR ? 'net ' + d.netR : '',
                  d.heal ? 'heals ' + d.heal : '',
                  d.power ? 'charges ' + d.power + ' drones' : '',
                ]
                  .filter(Boolean)
                  .join(' · ')
              }}
            </div>
          </div>
          <div>{{ BUILDING_NOTES[k] }}</div>
        </div>
        <h4>Civilian sites</h4>
        <div class="uentry" v-for="(d, k) in CIV_TYPES" :key="k">
          <div>
            <div class="un">{{ d.label }}</div>
            <div class="us">{{ d.hp }} hp{{ d.heal ? ', heals troops within ' + d.heal : '' }}</div>
          </div>
          <div>
            {{
              k === 'power'
                ? 'A substation charges 30 battery drones for its nation. The Gerans go for these first.'
                : k === 'hospital'
                  ? "Heals that nation's troops nearby. Hitting one as Ukraine costs support."
                  : 'Losing it cuts Ukrainian income; hitting a Russian one costs Ukrainian support.'
            }}
          </div>
        </div>
        <h4>Sites on the map</h4>
        <p>
          Towns: captured by troops, fill a warehouse that a cash truck empties, take supply trucks, allow building
          nearby. Wheat fields: send a grain truck with 100 supplies to your headquarters every 40 seconds (and 2
          support for Ukraine), burn under heavy fire. Gas wells and the Belgorod fuel depot: pay 5 funds a second and
          send an oil truck with 100 supplies every 40 seconds, both only while the pipeline is intact.
        </p>
      </template>
      <template v-else-if="tab === 'armies'">
        <h4>How the two armies differ</h4>
        <table class="armies">
          <thead>
            <tr>
              <th>Topic</th>
              <th class="ua">Ukraine</th>
              <th class="ru">Russia</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="f in facts" :key="f.topic">
              <td>{{ f.topic }}</td>
              <td>{{ f.ua }}</td>
              <td>{{ f.ru }}</td>
            </tr>
          </tbody>
        </table>
        <h4>What the troops shout</h4>
        <p>
          <span v-for="(gloss, phrase) in BARK_GLOSS" :key="phrase" style="display: inline-block; margin: 0 14px 4px 0"
            ><b>{{ phrase }}</b> <span class="dim">{{ gloss }}</span></span
          >
        </p>
        <h4>Veterans and shells</h4>
        <p>
          Every two confirmed kills raise a unit one rank (Trained, Veteran, Elite): 6% more damage dealt and 6% less
          taken per rank, and drones dodge a little better. Chevrons under a unit show its rank. Howitzers carry 12
          shells and rocket launchers three salvos; guns beside the artillery depot or headquarters refill slowly, and
          an ammunition truck leaves the headquarters for any gun below half. Trucks are captured and killed like any
          other. A gun that fires is shown to enemy radar for three seconds: expect counter-battery fire. Artillery is
          friendly-fire capable: howitzer and rocket splash hits your own ground units as hard as the enemy's, and a
          friendly-fire loss is named in the battle log.
        </p>
        <h4>Operators</h4>
        <p>
          Drones on both sides are flown by infantry squads (for Russia its regular infantry and mercenaries; North
          Koreans do not fly). A squad starts with one operator and can take up to four (press O with the squad
          selected; each one is a person from your pool). Every operator flies three drones, six after Drone swarm
          control, so a squad of four flies a dozen. Drones link to the nearest squad with a free slot within 900 and
          must stay inside its control range.
        </p>
        <h4>One-way and reusable drones</h4>
        <p>
          FPVs, fiber FPVs, Lancets, Liutyis and Gerans are one-way: they blow up on their target, and each strike costs
          the whole drone. The heavy bomber is reusable: it carries two bombs, drops one on each attack, and with both
          gone it flies to its squad, the drone works or the headquarters, rearms while its battery is swapped, and
          flies back to where it was working. Recon drones and interceptors come home only for batteries.
        </p>
        <h4>Flying a drone yourself</h4>
        <p>
          Select one airborne drone and press Y to take the sticks. The camera rides with it and it flies toward your
          cursor; left-click an enemy to put it on target, or, with a kamikaze drone, left-click the ground to dive onto
          that spot (a treeline, a trench, a road where a truck is about to be). A human on the sticks dodges 15% more
          of what is fired at it, flies 15% faster, and a piloted FPV hits 20% harder. The squad's control range still
          applies: the leash is drawn while you fly. Right-click lets go of a target; Y or Esc hands the drone back to
          its squad.
        </p>
        <p>
          The picture is the drone's own camera. By day it is ordinary video. After dark it switches to thermal, where
          engines, soldiers and fires glow white, if your side has Thermal cameras, and to green night vision if it has
          not. C cycles auto, daylight, thermal and night vision. The analogue video breaks up near an enemy jammer and
          at the edge of the squad's reach: snow and torn lines are the warning that the link is about to drop. The
          camera is the look only. It changes nothing the drone can see or do, and it needs the graphics card (below).
        </p>
        <h4>Postures (R)</h4>
        <p>
          Many units have two or three postures; the selection panel shows the buttons and R steps through them. The
          first is the default.
        </p>
        <div class="uentry" v-for="p in POSTURES" :key="p.units">
          <div class="un">{{ p.units }}</div>
          <div>
            <span v-for="m in p.defs" :key="m.key" style="display: block; margin-bottom: 3px"
              ><b>{{ m.label }}</b> <span class="dim">{{ m.desc }}</span></span
            >
          </div>
        </div>
        <h4>Rock, paper, scissors</h4>
        <p>
          Every weapon has things it is built to kill and things it only scratches. The selection panel shows a unit's
          strong and weak matchups; the short version:
        </p>
        <div class="uentry" v-for="[u, t] in COUNTERS" :key="u">
          <div class="un">{{ u }}</div>
          <div>{{ t }}</div>
        </div>
        <h4>Cover against drones</h4>
        <p>
          A squad in an open field takes 45% extra from every drone strike; in a town 55% less, in a wood 65% less (and
          it cannot be seen beyond 140), in a trench 75% less, and in a trench dug inside a wood 97% less. Drones are
          hard for other drones to hit: a Stingray or Yelka misses a quarter more of its shots than a gun on the ground, so
          interceptors need numbers and machine guns and air defense do the real shooting. Move squads from cover to
          cover and dig in the moment they stop. A trench in a wood is a bunker: drones do almost nothing to it (97%
          less), but a tank round or a grenade hits it in full. Artillery follows the same rule: a gun in a wood is hidden beyond 140,
          shows on radar for only two seconds after a shot, and takes 65% less from drones; in the open it is exposed
          for six seconds a shot and drones hit it 45% harder. Recon drones fly high: the recon quad is out of reach of
          machine guns, only air defense and interceptors touch them, and they dodge 65% to 80% of that, so expect them
          to keep watching. On the map, the higher a drone flies the farther its shadow falls from it, and high drones
          drift across the ground as the camera moves.
        </p>
        <h4>Air power and strikes from beyond the map</h4>
        <p>
          Both sides can call a glide bomb onto any point (Russia's KAB-500 for 350 funds every 40 seconds, Ukraine's
          F-16 bombs for 500 every 90): a 700-damage blast that erases trenches and does not care about cover, announced
          six seconds ahead with a red ring so squads can run. Mobile air defense within 260 of the point shoots down a
          third of them, two thirds with Patriot or S-400 coverage. Russia can also fire an Iskander ballistic missile
          at a chosen building (800 funds, two-minute reload, 900 damage, eight-second warning). Ukraine can send an
          idle Liutyi at a refinery inside Russia (600 funds): 60% get through, each burning refinery cuts Russian
          income 15% for four minutes and slows Russian aviation.
        </p>
        <h4>2026: robots, relays, nets, and the kill zone</h4>
        <p>
          Where an armed enemy drone can see, troops and trucks in the open bleed 1.5 and 2.2 health a second on top of
          any strike; a red ring under every enemy drone you can see marks its zone, and cover or a friendly net stops
          it. A Road net tunnel strings five nets along the nearest road in one order. Ukraine's armor plant builds
          assault robots (capture towns, nobody aboard, drones hit them 40% less, cannot dig in) and relay carriers
          (your squads' drones are in control range anywhere within 520 of one). Logistics reform research makes every
          truck unmanned. Launch rails research lets the drone works build the fixed-wing aircraft, and AI terminal
          guidance lets interceptors hit other drones as well as guns do. From fifteen minutes in, a jet Geran-5 leads
          each wave.
        </p>
        <h4>Scouting, smoke and what you remember</h4>
        <p>
          In a skirmish or an online match you know where the enemy headquarters is and nothing else: an enemy building
          is not on your map until one of your units or buildings has seen it. Send a recon quad. Once seen it stays on your
          map, faded while nobody is looking, and your guns, drones and missiles can be sent at it. If it is destroyed
          while you are not looking, a dashed outline marked "last seen" stays until you look again. The teaching levels
          show every building from the start. Minefields are hidden even from eyes that see the ground they lie in: a
          squad that walks within 40, an assault robot within 90, or a recon quad flying low finds them, and a robot that
          drives in lifts the charges one by one without setting them off. Shellfire clears a field too. A howitzer can
          lay smoke (J): for half a minute whatever is on the ground inside the cloud is seen only from very close, and
          sees little itself.
        </p>
        <h4>Hitting what you shoot at</h4>
        <p>
          A gun, squad or vehicle firing straight at something on the ground hits by chance: 85% within half its range,
          falling to 60% at its full range. Weapons differ: a tank's stabilised gun adds 10 points, an IFV, mercenaries
          and anti-tank missiles 5; North Korean squads, robots and an anti-aircraft gun laid on the ground lose 5, and
          a rifle fired from a motorbike 10. Firing from a hill at anything off it adds 15 points and firing up at a
          hill takes 15 away; a target on the move is 10 points harder to hit, and each veteran rank adds 3. A building
          is hit 95% of the time. A miss with a tank round or any other blast round still lands within about 50 of the
          target and can hurt what is there. Select a unit with a target to see its chance under Aim. Drones dodge on
          their own roll, and shells scatter, as before.
        </p>
        <h4>Too close, and friendly fire</h4>
        <p>
          Some weapons cannot fire at close range: a howitzer within 110, a rocket launcher within 220, an anti-tank
          missile within 50 (it needs room to arm). Close in, they back off to get room. The blast of shells, rockets,
          bombs and tank rounds hurts whatever is under it, your own troops and vehicles included, and a miss lands near
          the target. On their own these weapons hold fire at a target with your troops beside it; order them to fire
          there and they will. A red Friendly fire alert marks where your own fire hit your own side.
        </p>
        <h4>Woods</h4>
        <p>
          Squads walk through woods, and are hard to see and hit in them. Vehicles cannot: off the road a truck, IFV,
          gun or robot steers round a wood, and a road through one stays open. A tank can be switched to Plow (R): a
          dozer blade goes on, it drives straight through the trees, and it moves at 55% speed everywhere until it is
          switched back to Mobile.
        </p>
        <h4>Grenades, snipers and buildings</h4>
        <p>
          Rifle, mercenary, North Korean and defector squads carry two hand grenades. A squad throws one on its own at an
          enemy vehicle, a dug-in or sheltered squad, or a building within 55, at most one every 4 seconds. A grenade
          ignores cover and is hard on armour and walls. Squads get them back one at a time, every 20 seconds, for 5
          supplies, near the headquarters or a town of yours with supplies.
        </p>
        <p>
          The barracks trains a sniper (150 funds): one marksman with a long rifle that reaches 190 and kills a squad
          in a few shots. The enemy sees it only within 90, or from a drone overhead. It is alone and lightly
          protected: a squad that gets within reach kills it in seconds.
        </p>
        <p>
          Squads can go into buildings. Select them and right-click a civilian building or one of your own: they walk
          over and go in. A small building holds 2 squads and a big one 3, and a building the enemy holds is closed to
          you. Inside, a squad stays put, shoots 15% farther from the windows, and takes 35% of the harm it would take
          outside: 10% from drones, 60% from a tank's gun or a blast. A badge over the roof shows who is inside, with
          each squad's health. Select the building to see the list. Give a squad inside a move order, or select the
          building and press U (or Leave in the panel), to bring them out. A building destroyed with squads inside
          comes down on them.
        </p>
        <h4>High and low ground</h4>
        <p>
          Hills are drawn lighter, with a brown contour at their edge and a dashed one at the crest; the ground along
          the rivers is low and drawn darker. On a hill a unit or building sees 30% farther, and a gun or squad there
          fires 15% farther. Firing from a hill at anything off it is 15 points more likely to hit, firing up at a hill
          15 points less. Low ground sees 15% less far. A hill between two units hides each from the other unless one of
          them stands on high ground or flies: the dark wedges inside your sight behind a hill are ground you cannot
          see, and an enemy there is not on your map. A drone in the air sees over every hill. Climbing a hill off the
          road is slow (80%); a road up is not. Shells do not care about hills, but they still need eyes on the target.
        </p>
        <h4>Bridges</h4>
        <p>
          Rivers stop everything on the ground except at bridges. A road or rail bridge can be brought down: a glide
          bomb or a missile does it at once, howitzers and rockets after several hits. Trucks and columns then go round
          by the next crossing, which may be a long way, or do not go at all. Engineers rebuild a fallen bridge in about
          a minute if it lies near a headquarters or a town its side holds and no enemy stands beside it. A crossing in
          the middle of a town cannot be destroyed. A pontoon bridge (Build tab) makes a new crossing on any river near
          your base, a town you hold, or one of your squads, and the enemy can use it too.
        </p>
        <h4>Weather and night</h4>
        <p>
          Fronts roll across the whole map every few minutes, announced 30 seconds ahead in the top bar. Rain: batteries
          drain half again as fast, drones dodge 10% less, and anything off the roads slows to 80%. Rain also soaks the
          ground: after about 20 seconds the low ground within 90 of a river or a reservoir (shown as a brown band) is
          mud. A wheeled vehicle that leaves the road there loses up to half its speed, and every second it drives
          through it has up to a 4% chance of bogging down for 8 to 20 seconds; trucks are the usual victims. Tracked
          vehicles, squads, anything on a road and anything inside a town are spared, and the ground takes two and a
          half minutes to dry. Fog: everything sees less than half as far, drones hunt half as far, and the computer
          never launches Gerans into it. Snow: quadcopters are grounded until it stops, fixed wings drain twice as fast,
          and it settles. Snow on the ground builds at 12 cm a minute up to 30 cm and melts slowly afterwards (not at
          all at night, fast in rain). At full depth a squad or a wheeled vehicle off the roads loses 40% of its speed,
          on a road 14%, and tracked vehicles half of that. Vehicles leave tracks in snow 2 cm deep or more; you see a
          track once one of your units has had eyes on it, so a recon quad over a snowfield reads where the enemy drove,
          until 5 cm of fresh snow fills it in. Night comes three minutes of every eight: ground units see 60%, drones
          85% (Thermal cameras remove that), radar posts see farther, and the Russian side moves. Bad weather and
          darkness are when the enemy attacks; keep the infantry dug in and the air-defence squads awake.
        </p>
        <h4>Score</h4>
        <p>
          Every kill and capture is worth points scaled by what the target cost, so the big things count for more: an
          infantry squad {{ unitPoints(UNITS.infantry) }}, a tank {{ unitPoints(UNITS.tank) }}, a rocket launcher
          {{ unitPoints(UNITS.mlrs) }}, an FPV {{ unitPoints(UNITS.fpv) }}, a Geran {{ unitPoints(UNITS.geran) }}, a
          barracks {{ structPoints(STRUCTS.barracks) }}, the headquarters {{ structPoints(STRUCTS.hq) }}, a town
          captured {{ SCORE.capture }}. Hitting a civilian site costs {{ -SCORE.civSite }} and a civilian vehicle
          {{ -SCORE.civCar }}. The top bar shows your score with units killed and lost; the level panel and the end
          screen show both sides' scores, your kills and losses, and the funds, people, towns, gas, and wheat you hold.
        </p>
        <h4>Goals, replays, and the rest of the front</h4>
        <p>
          In a skirmish each side gets one optional goal at a time (hold a wheat field five minutes, keep the pipeline
          whole ten, shoot down three drones, kill a gun, take a town, bring five loads home) worth funds and score; the
          top bar shows it. Every squad has a callsign, a lost squad is named in the log, and when a veteran squad dies
          the squads within 400 fire at 80% for ten seconds. An announced enemy column shows as a red arrow on the
          minimap and at the screen edge. Spotted enemy squads that are flying drones wear a link mark. Ground units
          move in the chosen formation: wedge, line, column, or a block. Your last solo game is saved: Watch last replay
          on the home page runs it again from the same seed. The end screen graphs both scores over time.
        </p>
        <h4>Graphics</h4>
        <p>
          The Graphics button in the top bar cycles Low, High and Ultra, and the choice is kept. Where the browser can
          use the graphics card (WebGL2: nearly all can), the card draws the frame:
        </p>
        <ul>
          <li>
            a sun that crosses the sky, with shadows that swing and stretch through the day, and hills lit by their
            slope;
          </li>
          <li>wet ground and puddles in rain, snow that covers the open fields before the roads, and ruts in mud;</li>
          <li>blasts that light up the ground, glow, and on High or Ultra send a shock wave through the picture;</li>
          <li>on Ultra, heat shimmer over fires and wrecks and denser sparks;</li>
          <li>at dawn and dusk on High or Ultra, shafts of sunlight through the gaps in the smoke;</li>
          <li>in rain at night, lightning that lights the whole field and throws hard shadows, then thunder;</li>
          <li>rivers and puddles that mirror fires, lights and lightning.</li>
        </ul>
        <p>
          Low draws none of the particles or effects. Without the graphics card, the game draws exactly as before (a
          lightning flash still shows). Adding <code>?gpu=0</code> to the address turns the card off. F9 shows which
          one is drawing and how long each frame takes.
        </p>
        <h4>The Front mode</h4>
        <p>
          The Front start (the default on the home page) begins lean: a headquarters, barracks, drone works, armour
          plant, two radars, seven rifle squads and an IFV. You can build rifles, FPVs, Mavics and IFVs and the core
          buildings, and nothing else, until you draft.
        </p>
        <p>
          <b>Doctrine draft.</b> At 0:00, 4:00, 9:00 and 15:00 a strip of three cards opens at the top. Pick one; the
          battle never pauses, and after 30 seconds your staff picks the best for you. Each card unlocks units,
          buildings, research or strikes (Armour fist: tanks and cages; Guns: an artillery depot, howitzers, rocket
          launchers and smoke; Air defence; Electronic warfare; Fiber optics; Night raiders; Engineers; Heavy drones;
          NATO aid and the Robot line for Ukraine; the Strike campaign and Storm assault for Russia). Every card is
          strong against some cards and weak against others: the card says which. The enemy's cards stay face down
          until you see what they give (a tank, a depot, a Geran wave), and a card that counters one you know is
          marked green. Taking a town you have never held opens your next draft at once, though never sooner than two
          minutes after the last.
        </p>
        <p>
          <b>Supply chain.</b> A town pays and is resupplied only while a road joins it to your headquarters without
          passing a town the enemy holds, the enemy headquarters or a bridge that is down. A town cut off is greyed
          with CUT OFF under its name: its warehouse stops filling, no trucks go to it, squads cannot eat from its
          stores, and it adds nothing to your people. It still counts toward holding every town. Hold Tab for the
          strategy view: each side's ground, the glowing front line, and your supply links, dashed where they are cut.
        </p>
        <h4>Cutscenes</h4>
        <p>
          A battle opens above the clouds: the camera sinks through them to the front, follows the briefing from point
          to point, and settles on your headquarters. Esc or Enter skips it. In a solo battle a few big moments get a
          short cut of their own, in slow motion with a caption: the first town taken, a side holding every town, your
          headquarters badly hit, an F-16 arriving (an enemy one only once seen), and a Geran wave in sight. A click or
          any key hands the battle straight back, and the click does nothing else. At most one plays every 45 seconds.
          "Battle cutscenes" in the menu turns them off. Online games and replays have none, and the battle itself is
          the same with them on or off.
        </p>
        <h4>Four resources</h4>
        <p>
          Funds buy everything; towns, gas and aid bring them. People crew every vehicle, fly every drone and fill every
          squad; they come slowly, faster with towns and wheat held. Power comes from the grid (below) and charges the
          battery drones. Supplies are one stock at the headquarters, filled by the kitchens and by the grain and oil
          trucks from your wheat fields and gas sites. Russia, fed by rail from its interior, starts with 450 to
          Ukraine's 300 and its kitchens add 2.5 a second to Ukraine's 1.8. A new squad or vehicle takes 100 from it, a
          shell 3, a bomb 10. Squads eat and vehicles burn supplies as they drive, and both refill near the headquarters
          or a town your supply trucks have stocked. Out of supplies a squad fights at 60%, a vehicle crawls, a gun
          waits for shells and a bomber for bombs: cut the trucks and a whole front starves.
        </p>
        <h4>Trade</h4>
        <p>
          The Trade tab (beside Procurement) sells 50 supplies for funds or buys 50 for half again the price. A sold lot
          leaves the stock at once and is paid when its truck reaches the border; a bought lot is paid at once and
          arrives by truck. Lose the truck and the deal is lost. Every sale lowers the next price by a tenth and every
          purchase raises it; prices drift back to 60 over a few minutes. Technology is traded too, with NATO for
          Ukraine and with its partners for Russia: sell a licence for anything you have researched (half its cost,
          once, and you keep it; Ukraine gains 3 support), or buy one of three offered items outright for half again its
          cost. The offer list changes every three minutes, and Ukraine buys only while support is 50% or more.
        </p>
        <h4>NATO and the F-16 (Ukraine)</h4>
        <p>
          Ukraine can earn NATO credit towards an F-16 fighter, shown at the top of the Trade tab, in three ways:
        </p>
        <ul>
          <li>
            Select drones from the drone works and press "Send selected drones to NATO". They fly to the western border,
            and each earns 1.5 times its cost when it gets there.
          </li>
          <li>
            Sell a licence for drone technology (Signal relay, Drone swarm control, Full autonomy, Frequency hopping,
            Launch rails or Thermal cameras). It pays funds as usual and the same again in credit.
          </li>
          <li>Send 50 supplies to NATO by truck: 90 credit when the truck arrives, and no funds.</li>
        </ul>
        <p>
          With 450 credit, and support at 50% or more, NATO sends one F-16. It flies in from the west and circles in
          front of your headquarters; right-click to send it where it should hunt. It fires missiles at drones,
          deadly to Gerans, Lancets and heavy bombers and less so to small quads. Its panel shows fuel and missiles
          left. When either runs out it flies back over the border, out of sight and reach, rearms for 50 seconds, and
          returns to the same spot. Russian air defence can shoot it down, which costs 8 support, and you can then earn
          another. Russia has no such deal.
        </p>
        <h4>The grid</h4>
        <p>
          Every building except nets and trenches needs power from the grid it stands on. Sources: the headquarters ({{
            30
          }}), the city substation (60), a generator (20), upgraded in place to a power plant (90). Buildings link to
          neighbours within 150 of each other; a pylon carries the line 190 and costs 40. A grid short of supply runs
          every building on it at the ratio; a grid with no source runs nothing: factories stop, radar sees 30%,
          hospitals slow. What is left after the buildings charges battery drones, one point each. Cut the enemy's
          pylons with two FPVs or a shell and everything past the break stalls; the substation and the plant are what
          the Gerans and missiles want. A generator set beside a lone forward building is the island that needs no line.
        </p>
        <h4>Repair</h4>
        <p>
          A damaged vehicle parked beside the armor plant or the headquarters is patched up at 2% a second. A building
          mends itself at 0.4% a second while no enemy is within 420 of it. Troops still need a hospital or a field
          hospital.
        </p>
        <h4>Winning</h4>
        <p>Destroy the enemy headquarters, or hold all six towns for three minutes.</p>
      </template>
      <template v-else-if="tab === 'strategy'">
        <template v-for="[h, t] in STRATEGY" :key="h"
          ><h4>{{ h }}</h4>
          <p>{{ t }}</p></template
        >
      </template>
      <template v-else>
        <ul style="padding-left: 18px">
          <li v-for="[k, v] in CONTROLS" :key="k" style="margin-bottom: 5px">
            <kbd>{{ k }}</kbd> {{ v }}
          </li>
        </ul>
      </template>
    </div>
  </div>
</template>
