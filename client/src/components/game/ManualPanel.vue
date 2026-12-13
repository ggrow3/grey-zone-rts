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
import { BARK_GLOSS, COUNTERS, CONTROLS, FIELD_NOTES } from '../../game/data';
import { factionFacts } from '../../game/factions';
import type { WorldMap } from '../../game/map';

const props = defineProps<{ map: WorldMap }>();
defineEmits<{ (e: 'close'): void }>();
const facts = factionFacts(props.map);
const tab = ref<'units' | 'buildings' | 'armies' | 'strategy' | 'notes' | 'controls'>('units');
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
            ['notes', 'Field notes'],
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
          hard for other drones to hit: a Stingray or Yelka misses a quarter more of its shots than a gun on the ground,
          so interceptors need numbers and machine guns and air defense do the real shooting. Move squads from cover to
          cover and dig in the moment they stop. A trench in a wood is a bunker: drones do almost nothing to it (97%
          less), but a tank round or a grenade hits it in full. Artillery follows the same rule: a gun in a wood is
          hidden beyond 140, shows on radar for only two seconds after a shot, and takes 65% less from drones; in the
          open it is exposed for six seconds a shot and drones hit it 45% harder. Recon drones fly high: the recon quad
          is out of reach of machine guns, only air defense and interceptors touch them, and they dodge 65% to 80% of
          that, so expect them to keep watching. On the map, the higher a drone flies the farther its shadow falls from
          it, and high drones drift across the ground as the camera moves.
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
          it. An anti-drone net catches 95% of the FPVs and 60% of the Lancets that fly into it, and one that gets
          through goes off on the cable at half strength against whatever stands under it; bombers, Gerans and recon
          quads fly over. A Road net tunnel strings five nets along the nearest road in one order. An emitting jammer
          drowns the radio links of every enemy drone inside its bubble: each loses 50 health a second (25 against
          Frequency hopping), drifts at 60% of its speed, and a kamikaze that goes off jammed strikes blind at half
          strength; fiber-optic FPVs fly through untouched. Ukraine's armor
          plant builds assault robots (capture towns, nobody aboard, drones hit them 40% less, cannot dig in) and relay carriers
          (your squads' drones are in control range anywhere within 520 of one). Logistics reform research makes every
          truck unmanned. Launch rails research lets the drone works build the fixed-wing aircraft. Interceptors carry a
          seeker camera, so drones dodge them no better than they dodge guns, and at 260 they run down a Geran-3. From fifteen minutes in, a jet Geran-5 leads
          each wave.
        </p>
        <h4>The opening</h4>
        <p>
          Every skirmish and online match opens with an army on the ground and no drones: rifle squads out front, two
          squads already inside the headquarters and one in the barracks (select a building and empty it to bring them
          out), two IFVs, and a rocket launcher parked by the headquarters, where it rearms. Drones come from the drone
          works. The teaching levels set their own forces.
        </p>
        <h4>Scouting, smoke and what you remember</h4>
        <p>
          In a skirmish or an online match you know where the enemy headquarters is and nothing else: an enemy building
          is not on your map until one of your units or buildings has seen it. Send a recon quad. Once seen it stays on
          your map, faded while nobody is looking, and your guns, drones and missiles can be sent at it. If it is
          destroyed while you are not looking, a dashed outline marked "last seen" stays until you look again. The
          teaching levels show every building from the start. Minefields are hidden even from eyes that see the ground
          they lie in: a squad that walks within 40, an assault robot within 90, or a recon quad flying low finds them,
          and a robot that drives in lifts the charges one by one without setting them off. Shellfire clears a field
          too. A howitzer can lay smoke (J): for half a minute whatever is on the ground inside the cloud is seen only
          from very close, and sees little itself.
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
          Only squads walk through woods, and they are hard to see and hit in them. No vehicle drives into the trees:
          a truck, IFV, tank, gun or robot steers round a wood, and one on the road through a wood keeps to the road.
          A tank can be switched to Plow (R): a dozer blade goes on, it drives straight through the trees, and it moves
          at 55% speed everywhere until it is switched back to Mobile. The trees it flattens stay down for the rest of
          the battle, a lane of torn earth and snapped trunks that any vehicle can then drive.
        </p>
        <h4>Grenades, snipers and buildings</h4>
        <p>
          Rifle, mercenary, North Korean and defector squads carry two hand grenades. A squad throws one on its own at
          an enemy vehicle, a dug-in or sheltered squad, or a building within 55, at most one every 4 seconds. A grenade
          ignores cover and is hard on armour and walls. Squads get them back one at a time, every 20 seconds, for 5
          supplies, near the headquarters or a town of yours with supplies.
        </p>
        <p>
          The barracks trains a sniper (150 funds): one marksman with a long rifle that reaches 190 and kills a squad in
          a few shots. The enemy sees it only within 90, or from a drone overhead. It is alone and lightly protected: a
          squad that gets within reach kills it in seconds.
        </p>
        <p>
          Squads can go into buildings. Select them and right-click a civilian building or one of your own: they walk
          over and go in. A small building holds 2 squads and a big one 3, and a building the enemy holds is closed to
          you. Inside, a squad stays put, shoots 15% farther from the windows, and takes 35% of the harm it would take
          outside: 10% from drones, 60% from a tank's gun or a blast. A badge over the roof shows who is inside, with
          each squad's health. Select the building to see the list. Give a squad inside a move order, or select the
          building and press U (or Leave in the panel), to bring them out. A building destroyed with squads inside comes
          down on them.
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
          Fronts roll across the whole map every few minutes, announced 30 seconds ahead in the top bar. Before a
          skirmish you can instead fix the weather for the whole battle (Clear, Rain, Fog or Snow) on the home page, and
          in Settings, "Weather on screen" turns the falling rain and snow and the fog haze down to Light or Off
          without changing what the weather does to the battle. Rain cuts down
          the drones by how they are built: small radio quads (FPVs, Stingrays, recon quads) suffer most, with water on
          the camera, a soaked radio link and wind: they see about half as far, hunt 60% as far, fly 85% as fast, drain
          1.6 times as fast and dodge 12% less. A fiber-optic FPV has no radio to soak, and a heavy bomber is sealed and
          flies by thermal sight, so both lose much less; a Lancet's seeker blurs. The Liutyi, the Gerans, the Gerbera
          and the F-16 fly to their targets by satellite navigation and do not care. On the ground everything sees 85%
          as far, and anything off the roads slows to 80%. Rain and snow put fires out: a burning field or depot goes
          out in ten seconds instead of a minute, a wet field does not catch, wrecks burn six seconds instead of twenty,
          and a building hit hard only smoulders. Rain also soaks the ground: after about 20 seconds the low ground
          within 90 of a river or a reservoir (shown as a brown band) is mud. A wheeled vehicle that leaves the road
          there loses up to half its speed, and every second it drives through it has up to a 4% chance of bogging down
          for 8 to 20 seconds; trucks are the usual victims. Tracked vehicles, squads, anything on a road and anything
          inside a town are spared, and the ground takes two and a half minutes to dry. Fog: everything sees less than
          half as far, drones hunt half as far, and the computer never launches Gerans into it. Snow: quadcopters are
          grounded until it stops, fixed wings drain twice as fast, and it settles. Snow on the ground builds at 12 cm a
          minute up to 30 cm and melts slowly afterwards (not at all at night, fast in rain). At full depth a squad or a
          wheeled vehicle off the roads loses 40% of its speed, on a road 14%, and tracked vehicles half of that.
          Vehicles leave tracks in snow 2 cm deep or more; you see a track once one of your units has had eyes on it, so
          a recon quad over a snowfield reads where the enemy drove, until 5 cm of fresh snow fills it in. Night comes
          three minutes of every eight: ground units see 60%, drones 85% (Thermal cameras remove that), radar posts see
          farther, and the Russian side moves. Bad weather and darkness are when the enemy attacks; keep the infantry
          dug in and the air-defence squads awake.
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
          <li>
            on High or Ultra, heat haze: the air shimmers and rises over blasts, fires, burning wrecks and the engines
            of vehicles on the move;
          </li>
          <li>
            troops and vehicles drawn half as large again, all alike so a tank keeps its size beside a soldier. Each
            soldier has a helmet with its cover and night-vision mount, arms on the weapon, a plate carrier and a pack
            (the leader's with a radio), and a dark edge so he reads on any ground. Soldiers stride and sway as they
            walk, crawl when the squad creeps, flash at the muzzle when they fire (a launcher throws back-blast), and
            one who falls lies where he stood for a few seconds. On High every unit and drone is painted finer than
            it is shown, so small parts stay sharp;
          </li>
          <li>smoke lit from below: a column over a fire glows orange on its underside, brightest at night;</li>
          <li>on Ultra, denser sparks;</li>
          <li>at dawn and dusk on High or Ultra, shafts of sunlight through the gaps in the smoke;</li>
          <li>in rain at night, lightning that lights the whole field and throws hard shadows, then thunder;</li>
          <li>rivers and puddles that mirror fires, lights and lightning;</li>
          <li>
            on a fair day, the shadows of clouds drifting over the ground with the wind, more of them as the sky clouds
            over;
          </li>
          <li>
            at night, illumination flares over the fighting: each hangs under its parachute for about half a minute,
            drifting and sinking, lights a wide circle white and throws shadows that swing as it sways. You can see them
            from far off, so a flare over the dark is a sign of a fight there.
          </li>
          <li>
            on High or Ultra, units and buildings lit by their shape: the sun rounds hulls and helmets and catches roof
            edges, and a fire beside a tank lights the side that faces it, most of all at night;
          </li>
          <li>smoke that casts a drifting shadow on the ground away from the sun, each puff darker on its far side;</li>
          <li>
            a filmic finish: fires and flares roll off softly instead of burning out to white, ground beside buildings
            and woods is shaded, and edges are smoothed;
          </li>
          <li>
            rivers that ripple in the wind, glint in the sun, foam at the banks and break up the reflections of fires
            across their waves; gusts running across the wheat and the grass; and spray thrown up by vehicles driving through soaked ground or along a river bank.
          </li>
        </ul>
        <p>
          Low draws none of the particles or effects. Without the graphics card, the game draws exactly as before (a
          lightning flash still shows). Adding <code>?gpu=0</code> to the address turns the card off. F9 shows which one
          is drawing and how long each frame takes.
        </p>
        <p>
          The game keeps itself smooth: where the graphics card cannot draw the whole battlefield 60 times a second (a
          laptop's built-in graphics on a sharp screen, a busy wide view), it draws the battlefield with fewer pixels
          until it can, and sharpens it again when there is room. The top bar, the panels, the selection and the orders
          stay sharp whatever it does. F9 shows the share of the screen's pixels it draws now. Zoomed far out, it
          leaves out what is smaller than a pixel there (the shimmer of hot air, the flicker on the wheat) and reads the
          ground from a smaller copy of the map, so the wide view runs as smoothly as the close one. Zooming in, the
          buildings, vehicles, soldiers and houses are painted again for the new size a few at a time: for a moment one
          may look a touch soft before its sharper picture arrives. While the view rests, the game paints ahead what a
          zoom in under the pointer would show, so the first zoom into a town you have not looked at yet is as smooth
          as the second.
        </p>
        <p>
          <b>Life on quiet ground</b> (High and Ultra). Where nobody has fought for a while, deer graze at the edges of
          the woods, hares sit in the fields, cattle stand by the farms, and the villages send up chimney smoke and
          light their windows at night. Flocks of birds cross only a quiet sky. When war comes the animals run and the
          village goes dark and still. Deer bolt from any troops close by, even ones you cannot see: a herd breaking
          from a quiet wood means someone is moving there.
        </p>
        <h4>The Front mode</h4>
        <p>
          The Front start (the default on the home page) begins lean: a headquarters, barracks, drone works, armour
          plant, two radars, twelve rifle squads (three of them inside the headquarters and barracks), two IFVs and a
          rocket launcher. You can build rifles, FPVs, Mavics and IFVs and the core buildings, and nothing else, until
          you draft.
        </p>
        <p>
          <b>Doctrine draft.</b> At 0:00, 4:00, 9:00 and 15:00 a strip of three cards opens at the top. Pick one; the
          battle never pauses, and after 30 seconds your staff picks the best for you. Each card unlocks units,
          buildings, research or strikes (Armour fist: tanks and cages; Guns: an artillery depot, howitzers, rocket
          launchers and smoke; Air defence; Electronic warfare; Fiber optics; Night raiders; Engineers; Heavy drones;
          NATO aid and the Robot line for Ukraine; the Strike campaign and Storm assault for Russia). Every card is
          strong against some cards and weak against others: the card says which. The enemy's cards stay face down until
          you see what they give (a tank, a depot, a Geran wave), and a card that counters one you know is marked green.
          Taking a town you have never held opens your next draft at once, though never sooner than two minutes after
          the last.
        </p>
        <p>
          <b>Supply chain.</b> A town pays and is resupplied only while a road joins it to your headquarters without
          passing a town the enemy holds, the enemy headquarters or a bridge that is down. A town cut off is greyed with
          CUT OFF under its name: its warehouse stops filling, no trucks go to it, squads cannot eat from its stores,
          and it adds nothing to your people. It still counts toward holding every town. Hold Tab for the strategy view:
          each side's ground, the glowing front line, and your supply links, dashed where they are cut.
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
        <p>Ukraine can earn NATO credit towards an F-16 fighter, shown at the top of the Trade tab, in three ways:</p>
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
          front of your headquarters; right-click to send it where it should hunt. It fires missiles at drones, deadly
          to Gerans, Lancets and heavy bombers and less so to small quads. Its panel shows fuel and missiles left. When
          either runs out it flies back over the border, out of sight and reach, rearms for 50 seconds, and returns to
          the same spot. Russian air defence can shoot it down, which costs 8 support, and you can then earn another.
          Russia has no such deal.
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
      <template v-else-if="tab === 'notes'">
        <p class="dim">
          The real war behind the game, a sentence or two at a time. Each note also appears the first time you meet what
          it describes. Sources are on the About the war page.
        </p>
        <template v-for="n in FIELD_NOTES" :key="n.id"
          ><h4>{{ n.title }}</h4>
          <p>{{ n.text }}</p></template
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
