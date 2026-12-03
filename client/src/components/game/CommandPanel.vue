<script setup lang="ts">
import { computed } from 'vue';
import type { Controller } from '../../game/controller';
import {
  strengths,
  UNITS,
  STRUCTS,
  BUILDABLE,
  buildMeta,
  UPGRADES,
  HOTKEYS,
  POWER,
  WAVE_COST,
  STRIKES,
  upgLabel,
  RU,
  UA,
  TRADE,
  NATO,
} from '../../game/data';
import { clamp } from '../../game/dmath';
import { sellPrice, buyPrice, offersOf, techPrice, licenceValue } from '../../game/sim/trade';
import { fighterBlock, fighterOf, sendable, droneCredit } from '../../game/sim/nato';

const props = defineProps<{ ctl: Controller; tick: number }>();
const emit = defineEmits<{ (e: 'tech'): void }>();
const g = () => props.ctl.game;
const fac = computed(() => {
  void props.tick;
  const f = props.ctl.selFactories();
  return f.length === 1 ? f[0] : null;
});
/** may the side build or call this? In the Front mode only what its drafted cards unlock is shown */
const ok = (key: string) => {
  void props.tick;
  return g().allowed(props.ctl.team, key);
};
const produces = computed(() =>
  fac.value
    ? fac.value.def.produces!.filter(
        k => (UNITS[k].side === undefined || UNITS[k].side === props.ctl.team) && ok('unit:' + k)
      )
    : []
);
const builds = computed(() => BUILDABLE.filter(k => ok('struct:' + k)));
const compact = computed(() => produces.value.length > 6);
const locked = (type: string) => {
  void props.tick;
  return !!UNITS[type].fixedWing && !g().upgrades[props.ctl.team].launchRail;
};
const owned = computed(() => {
  void props.tick;
  return Object.keys(UPGRADES).filter(k => g().upgrades[props.ctl.team][k]).length;
});
const avail = computed(() => {
  void props.tick;
  return Object.entries(UPGRADES)
    .filter(([k]) => g().upgAvailable(props.ctl.team, k))
    .slice(0, 4);
});
function crewText(type: string) {
  const d = UNITS[type];
  return g().needsOperator(d, props.ctl.team)
    ? 'needs a squad'
    : d.operated
      ? 'autonomous'
      : g().crewLabel(d, props.ctl.team);
}
function buildTitle(type: string) {
  if (type === 'siteWorks')
    return 'Beside a gas site you hold it is a derrick (the site pays half as much again); beside a wheat field it is a silo (grain trucks carry twice the supplies).';
  const d = STRUCTS[type];
  return d.bridge
    ? 'On a river, near your base, a town you hold, or one of your squads: ground units cross there. So do the enemy.'
    : d.site === 'gas'
      ? 'Beside a gas site you hold: it pays half as much again, and the extra gas fuels more vehicles.'
      : d.site === 'wheat'
        ? 'Beside a wheat field you hold: its grain trucks carry twice the supplies.'
        : d.pylon
          ? 'Carries the grid ' +
            POWER.pylonR +
            ' farther. Chain them from a building or generator to a forward base; each breaks to two FPVs, and a broken line stalls everything past it.'
          : type === 'powerPlant'
            ? d.power +
              ' power for the grid it stands on: enough for a second base and forty drones. Gerans and missiles will come for it.'
            : d.tunnel
              ? 'Five nets strung along the nearest road around the point you click: a safe corridor for trucks. Click within ' +
                70 +
                ' of a road.'
              : d.produces
                ? 'Produces: ' +
                  d.produces.map(k => UNITS[k].label[props.ctl.team]).join(', ') +
                  '. Draws ' +
                  d.demand +
                  ' power; stops without it.'
                : d.power
                  ? 'Diesel generators: ' +
                    d.power +
                    ' power for the grid it stands on. Beside a lone forward building it needs no line at all.'
                  : d.heal
                    ? 'Heals troops within ' +
                      d.heal +
                      ' at ' +
                      Math.round((d.healRate || 0) * 100) +
                      '% a second. Put it in a wood behind the line.'
                    : type === 'radar'
                      ? 'Sees ' +
                        d.vision +
                        ' out. Buildings do not shoot; put air-defence squads and mobile air defense under its coverage.'
                      : d.netR
                        ? 'Catches most FPVs that fly into its ' +
                          d.netR +
                          ' radius. Place over towns and truck routes.'
                        : 'Jams enemy drones within ' + d.jam;
}
const market = computed(() => {
  void props.tick;
  const T = props.ctl.team;
  const partner = T === UA ? 'NATO' : 'Partners';
  return {
    partner,
    sell: sellPrice(g(), T),
    buy: buyPrice(g(), T),
    stock: Math.floor(g().food[T]),
    next: Math.ceil(g().offerT[T]),
    offers: offersOf(g(), T).filter(k => ok('upg:' + k)).map(k => ({
      key: k,
      label: upgLabel(T, k),
      desc: UPGRADES[k].desc,
      price: techPrice(k),
      owned: !!g().upgrades[T][k],
      needs: UPGRADES[k].requires && !g().upgrades[T][UPGRADES[k].requires!] ? upgLabel(T, UPGRADES[k].requires!) : '',
    })),
    licences: Object.keys(UPGRADES)
      .filter(k => g().upgrades[T][k] && !g().licences[T][k])
      .map(k => ({ key: k, label: upgLabel(T, k), pay: licenceValue(k) })),
    blocked: T === UA && g().support < TRADE.supportMin,
  };
});
/** Ukraine's NATO deal: credit, what stands in the way of the F-16, and the drones selected that could be sent */
const nato = computed(() => {
  void props.tick;
  const T = props.ctl.team;
  if (T !== UA || !ok('act:nato')) return null;
  const drones = props.ctl.selUnits().filter(u => sendable(u));
  return {
    credit: Math.floor(g().natoCredit),
    block: fighterBlock(g(), T),
    flying: !!fighterOf(g(), T),
    drones: drones.length,
    droneCredit: drones.reduce((a, u) => a + droneCredit(u), 0),
  };
});
function setTab(t: 'build' | 'procure' | 'trade') {
  props.ctl.cmdTab = t;
  props.ctl.onSelectionChange();
}
</script>

<template>
  <div id="cmdpanel">
    <template v-if="fac">
      <div id="tabs">
        <h3>{{ fac.def.label }}{{ fac.build < 1 ? ' (under construction)' : '' }}</h3>
      </div>
      <div id="cmdbody">
        <div id="queue">
          <div
            v-for="(type, i) in fac.queue"
            :key="i"
            class="q"
            :title="UNITS[type].label[ctl.team] + '. Click to cancel and refund.'"
            @click="ctl.cancelQueued(fac!, i)"
          >
            {{ UNITS[type].label[ctl.team][0]
            }}<i
              v-if="i === 0"
              :style="{ width: clamp((fac.progress / UNITS[type].time) * 100, 0, 100).toFixed(0) + '%' }"
            />
          </div>
          <span class="hint"
            >{{ fac.queue.length ? fac.queue.length + ' in queue' : 'Queue empty' }} · Shift-click for 5</span
          >
        </div>
        <button
          v-for="(type, i) in produces"
          :key="type"
          type="button"
          class="cmd"
          :class="[fac.type, { compact, locked: locked(type) }]"
          :title="
            (locked(type) ? 'Needs Launch rails (research, T). ' : '') +
            UNITS[type].blurb +
            ' Good against: ' +
            strengths(UNITS[type]).good +
            '. Bad against: ' +
            strengths(UNITS[type]).bad +
            '.'
          "
          @click="ctl.enqueue(fac!, type, $event.shiftKey ? 5 : 1)"
        >
          <div class="name">{{ UNITS[type].label[ctl.team] }}</div>
          <div class="meta">
            <span>{{ UNITS[type].cost }} funds</span><span>{{ crewText(type) }}</span
            ><span v-if="UNITS[type].kamikaze" class="tag">one-way</span
            ><span v-else-if="UNITS[type].bombs" class="tag">{{ UNITS[type].bombs }} bombs</span
            ><span>{{ UNITS[type].time }}s</span>
          </div>
          <span class="key">{{ HOTKEYS[i] }}</span>
        </button>
      </div>
    </template>
    <template v-else>
      <div id="tabs">
        <button type="button" :class="{ on: ctl.cmdTab === 'build' }" @click="setTab('build')">Build</button>
        <button type="button" :class="{ on: ctl.cmdTab === 'procure' }" @click="setTab('procure')">Procurement</button>
        <button type="button" :class="{ on: ctl.cmdTab === 'trade' }" @click="setTab('trade')">Trade</button>
      </div>
      <div id="cmdbody" v-if="ctl.cmdTab === 'build'">
        <button
          v-for="type in builds"
          :key="type"
          type="button"
          class="cmd"
          :class="[type, { owned: ctl.view.placing === type }]"
          :title="buildTitle(type)"
          @click="ctl.startPlacing(type)"
        >
          <div class="name">{{ buildMeta(type).label }}</div>
          <div class="meta">
            <span>{{ buildMeta(type).cost }} funds</span><span>{{ buildMeta(type).time }}s</span>
          </div>
        </button>
        <button
          v-if="ctl.team === RU && ok('act:wave')"
          type="button"
          class="cmd wave"
          :disabled="g().waveT > 0"
          title="Three Geran-2 drones and four Gerbera decoys from the north, east, and south, aimed at Ukrainian buildings, the substation first"
          @click="ctl.geranWave()"
        >
          <div class="name">Geran wave</div>
          <div class="meta">
            <span>{{ WAVE_COST }} funds</span
            ><span>{{ g().waveT > 0 ? 'reload ' + Math.ceil(g().waveT) + 's' : 'ready' }}</span>
          </div>
        </button>
        <button
          v-if="ok('act:kab')"
          type="button"
          class="cmd strike"
          :class="{ owned: ctl.strikeMode === 'kab' }"
          :disabled="g().kabT[ctl.team] > 0"
          :title="
            'A ' +
            STRIKES.kab.dmg +
            '-damage glide bomb on a map point after a ' +
            STRIKES.kab.warn +
            ' second warning: flattens trenches and buildings, trench cover does not help. Enemy mobile air defense within 260 of the point can shoot it down.'
          "
          @click="ctl.startStrike('kab')"
        >
          <div class="name">{{ STRIKES.kab.label[ctl.team] }}</div>
          <div class="meta">
            <span>{{ STRIKES.kab.cost[ctl.team] }} funds</span
            ><span>{{
              g().kabT[ctl.team] > 0 ? 'reload ' + Math.ceil(g().kabT[ctl.team]) + 's' : 'click a point'
            }}</span>
          </div>
        </button>
        <button
          v-if="ctl.team === RU && ok('act:iskander')"
          type="button"
          class="cmd strike"
          :class="{ owned: ctl.strikeMode === 'iskander' }"
          :disabled="g().missileT > 0"
          :title="
            'An Iskander ballistic missile on an enemy building: ' +
            STRIKES.missile.dmg +
            ' damage after an ' +
            STRIKES.missile.warn +
            ' second warning. Air defense near the target intercepts some.'
          "
          @click="ctl.startStrike('iskander')"
        >
          <div class="name">Iskander strike</div>
          <div class="meta">
            <span>{{ STRIKES.missile.cost }} funds</span
            ><span>{{ g().missileT > 0 ? 'reload ' + Math.ceil(g().missileT) + 's' : 'click a building' }}</span>
          </div>
        </button>
        <button
          v-if="ctl.team === UA && ok('act:deep')"
          type="button"
          class="cmd strike"
          :disabled="g().deepT > 0 || !!g().deepPending"
          :title="
            'Send an idle Liutyi at a refinery inside Russia: ' +
            Math.round(STRIKES.deep.chance * 100) +
            '% get through, and each burning refinery cuts Russian income 15% for four minutes and slows their glide bombs.'
          "
          @click="ctl.deepStrike()"
        >
          <div class="name">Deep strike (Liutyi)</div>
          <div class="meta">
            <span>{{ STRIKES.deep.cost }} funds + 1 Liutyi</span
            ><span>{{
              g().deepPending
                ? 'in the air'
                : g().deepT > 0
                  ? 'ready in ' + Math.ceil(g().deepT) + 's'
                  : g().refineriesBurning()
                    ? g().refineriesBurning() + ' burning'
                    : 'ready'
            }}</span>
          </div>
        </button>
      </div>
      <div id="cmdbody" v-else-if="ctl.cmdTab === 'trade'">
        <template v-if="nato">
          <div class="natoBar">
            NATO credit <b>{{ nato.credit }}</b> / {{ NATO.f16Credit }} for an F-16
          </div>
          <button
            type="button"
            class="cmd trade"
            :disabled="!!nato.block"
            :title="
              'NATO sends an F-16 fighter for ' +
              NATO.f16Credit +
              ' credit. It patrols where you send it and hunts drones, rearms over the border, and can be shot down by air defence (losing it costs support). ' +
              (nato.block || '')
            "
            @click="ctl.nato('f16')"
          >
            <div class="name">NATO: F-16 fighter</div>
            <div class="meta">
              <span>{{ nato.flying ? 'flying' : NATO.f16Credit + ' credit' }}</span><span>anti-drone</span>
            </div>
          </button>
          <button
            type="button"
            class="cmd trade"
            :disabled="!nato.drones"
            title="The selected drones fly to the western border and are handed to NATO; each earns credit towards an F-16 when it gets there. Select drones from the drone works first."
            @click="ctl.nato('drones')"
          >
            <div class="name">Send selected drones to NATO</div>
            <div class="meta">
              <span>{{ nato.drones ? '+' + nato.droneCredit + ' credit' : 'select drones' }}</span
              ><span>{{ nato.drones }} drones</span>
            </div>
          </button>
          <button
            type="button"
            class="cmd trade"
            :disabled="market.stock < TRADE.lot"
            :title="
              'A truck takes ' +
              TRADE.lot +
              ' supplies to NATO: credit towards an F-16 when it arrives, no funds.'
            "
            @click="ctl.nato('supplies')"
          >
            <div class="name">{{ TRADE.lot }} supplies to NATO</div>
            <div class="meta">
              <span>+{{ NATO.supplyCredit }} credit</span><span>by truck</span>
            </div>
          </button>
        </template>
        <button
          type="button"
          class="cmd trade"
          :disabled="market.stock < TRADE.lot"
          :title="
            'Sell ' +
            TRADE.lot +
            ' supplies from the stock. A truck takes them to ' +
            (ctl.team === UA ? 'the NATO border' : 'the Russian interior') +
            ' and the funds are paid when it arrives; lose the truck and the sale is lost. Each sale lowers the next price; prices drift back over a few minutes.'
          "
          @click="ctl.trade('sell')"
        >
          <div class="name">Sell {{ TRADE.lot }} supplies</div>
          <div class="meta">
            <span>+{{ market.sell }} funds</span><span>stock {{ market.stock }}</span>
          </div>
        </button>
        <button
          type="button"
          class="cmd trade"
          :disabled="g().funds[ctl.team] < market.buy"
          :title="
            'Buy ' +
            TRADE.lot +
            ' supplies now; a truck brings them from the border to the headquarters. Each purchase raises the next price.'
          "
          @click="ctl.trade('buy')"
        >
          <div class="name">Buy {{ TRADE.lot }} supplies</div>
          <div class="meta">
            <span>{{ market.buy }} funds</span><span>by truck</span>
          </div>
        </button>
        <button
          v-for="o in market.offers"
          :key="o.key"
          type="button"
          class="cmd trade"
          :class="{ owned: o.owned }"
          :disabled="o.owned || !!o.needs || market.blocked || g().funds[ctl.team] < o.price"
          :title="
            o.desc +
            '. Bought outright from ' +
            (ctl.team === UA ? 'NATO' : 'partners') +
            (o.needs ? '. Needs ' + o.needs + ' first' : '') +
            (market.blocked ? '. NATO sells only while support is ' + TRADE.supportMin + '% or more' : '') +
            '. The offer list changes in ' +
            market.next +
            ' s.'
          "
          @click="ctl.buyTech(o.key)"
        >
          <div class="name">{{ market.partner }}: {{ o.label }}</div>
          <div class="meta">
            <span>{{ o.owned ? 'owned' : o.price + ' funds' }}</span
            ><span>{{ market.next }}s</span>
          </div>
        </button>
        <button
          v-for="l in market.licences"
          :key="l.key"
          type="button"
          class="cmd trade"
          :title="
            'Sell a licence for ' +
            l.label +
            ': paid once, and you keep it' +
            (ctl.team === UA ? '. Partners see the war paying back: +' + TRADE.licenceSupport + ' support' : '')
          "
          @click="ctl.sellLicence(l.key)"
        >
          <div class="name">Licence: {{ l.label }}</div>
          <div class="meta">
            <span>+{{ l.pay }} funds{{ nato && NATO.droneTech.includes(l.key) ? ', +' + l.pay + ' NATO credit' : '' }}</span
            ><span>once</span>
          </div>
        </button>
      </div>
      <div id="cmdbody" v-else>
        <button type="button" class="cmd" @click="emit('tech')">
          <div class="name">Open the research tree (T)</div>
          <div class="meta">{{ owned }} of {{ Object.keys(UPGRADES).length }} researched</div>
        </button>
        <button
          v-for="[key, u] in avail"
          :key="key"
          type="button"
          class="cmd"
          :title="u.desc"
          @click="ctl.buyUpgrade(key)"
        >
          <div class="name">{{ upgLabel(ctl.team, key) }}</div>
          <div class="meta">
            <span>{{ u.cost }} funds</span><span>{{ u.branch }}</span>
          </div>
        </button>
      </div>
    </template>
  </div>
</template>
