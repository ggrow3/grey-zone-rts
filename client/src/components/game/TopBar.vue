<script setup lang="ts">
import { DESKTOP } from '../../target';
import { settingsOpen, fullscreen, canFullscreen, toggleFullscreen } from '../../game/settings';
import { computed, ref } from 'vue';
import { fmtTime } from '../../game/summary';
import type { Game } from '../../game/sim';
import { UA, RU, UNITS, FOOD, SUPPLY, POWER, WEATHER_TEXT, MISSIONS } from '../../game/data';

const props = defineProps<{
  game: Game;
  team: number;
  tick: number;
  paused: boolean;
  canPause: boolean;
  speed: number;
  basemap: string;
  gfx?: string;
  audio: string;
  advisor: boolean;
  cinema?: boolean;
  opponent?: string;
  /** show the "All troops" button (not when watching the bots or a replay) */
  troops?: boolean;
}>();
const emit = defineEmits<{
  (
    e: 'toggle',
    panel: 'manual' | 'legend' | 'pause' | 'audio' | 'log' | 'speed' | 'advisor' | 'cinema' | 'troops'
  ): void;
  (e: 'basemap'): void;
  (e: 'gfx'): void;
  (e: 'leave'): void;
}>();
const menuOpen = ref(false);
function pick(panel: 'manual' | 'legend' | 'log' | 'audio' | 'advisor' | 'cinema') {
  menuOpen.value = false;
  emit('toggle', panel);
}
const sky = computed(() => {
  void props.tick;
  const w = g().weather;
  const left = Math.max(0, Math.ceil(w.until - g().gameTime));
  return {
    label:
      WEATHER_TEXT[w.kind].label +
      (g().isNight() ? ', night' : ', day') +
      (g().snow >= 1 ? ' · snow ' + Math.round(g().snow) + ' cm' : '') +
      (g().mud >= 0.3 ? ' · mud' : ''),
    sub:
      (g().fixedWeather
        ? 'all battle'
        : w.warned
          ? WEATHER_TEXT[w.next].label + ' in ' + left + ' s'
          : 'for ' + fmtTime(left)) +
      ' · ' +
      (g().isNight() ? 'dawn' : 'dusk') +
      ' in ' +
      fmtTime(g().phaseLeft()),
    short: w.warned
      ? WEATHER_TEXT[w.next].label + ' ' + left + ' s'
      : (g().isNight() ? 'dawn ' : 'dusk ') + fmtTime(g().phaseLeft()),
    title:
      WEATHER_TEXT[w.kind].effect +
      (g().snow >= 1
        ? '. Snow lies ' +
          Math.round(g().snow) +
          ' cm deep: off the roads squads and wheels move at ' +
          Math.round((1 - 0.4 * (g().snow / 30)) * 100) +
          '%, and vehicles leave tracks'
        : ''),
    bad: w.kind !== 'clear' || g().isNight(),
  };
});
const mission = computed(() => {
  void props.tick;
  const m = g().missions[PL()];
  if (!m || m.done) return null;
  const d = MISSIONS[m.key];
  return {
    text: d.text,
    prog: d.timed ? fmtTime(Math.max(0, d.goal - m.progress)) + ' to go' : m.progress + ' / ' + d.goal,
    reward: d.reward,
  };
});
const hold = computed(() => {
  void props.tick;
  for (const T of [0, 1])
    if (g().holdT[T] > 0) return { team: T, left: Math.max(0, Math.ceil(g().holdToWin - g().holdT[T])) };
  return null;
});

const g = () => props.game;
const PL = () => props.team;
const forces = computed(() => {
  void props.tick;
  let n = 0;
  for (const u of g().units) if (u.team === PL() && !u.def.auto) n++;
  return n;
});
const slots = computed(() => {
  void props.tick;
  if (!g().needsOperator(UNITS.fpv, PL())) return { text: 'autonomous', color: '' };
  const fs = g().freeSlots(PL()),
    gr = g().units.filter(u => u.team === PL() && !u.dead && u.grounded).length;
  return {
    text: '· ' + fs + ' ops' + (gr ? ', ' + gr + ' grounded' : ''),
    color: gr ? 'var(--ru)' : fs < 3 ? 'var(--warn)' : '',
  };
});
const people = computed(() => {
  void props.tick;
  const fp = g().freePeople(PL());
  return {
    text: Math.floor(fp) + '/' + Math.floor(g().people[PL()].total) + ' free',
    color: fp < 3 ? 'var(--ru)' : fp < 10 ? 'var(--warn)' : '',
  };
});
const civTotal = props.game.map.civSites.filter(c => c[1] === 0).length;
const supply = computed(() => {
  void props.tick;
  const sp = g().supply[PL()];
  const short = [sp.hungry ? sp.hungry + ' squads' : '', sp.dry ? sp.dry + ' vehicles' : ''].filter(Boolean).join(', ');
  return {
    stock: Math.floor(sp.foodStock),
    rate: (sp.foodRate >= 0 ? '+' : '') + sp.foodRate.toFixed(1) + '/s' + (short ? ' · ' + short + ' empty' : ''),
    color: sp.hungry > 0 || sp.dry > 0 ? 'var(--ru)' : sp.foodStock < FOOD.rations ? 'var(--warn)' : '',
  };
});
const power = computed(() => {
  void props.tick;
  const sp = g().supply[PL()];
  return {
    text: sp.powerUsed + '/' + sp.powerCap,
    color: sp.power < 1 ? 'var(--ru)' : sp.powerUsed >= sp.powerCap - 2 ? 'var(--warn)' : '',
  };
});
const supplyTitle = computed(
  () =>
    'Supplies: one stock at the headquarters runs the whole front. Wheat fields and gas sites each send a truck of ' +
    FOOD.grainLoad +
    ' every ' +
    FOOD.grainPeriod +
    ' s, and the kitchens add ' +
    FOOD.kitchens[PL()] +
    ' a second' +
    (PL() === 1 ? ' (Russia is fed by rail from its interior: more than Ukraine)' : '') +
    '. A new squad takes ' +
    FOOD.rations +
    ' and a new vehicle ' +
    SUPPLY.vehicleMax +
    '; every shell costs ' +
    SUPPLY.perShell +
    ' and every bomb ' +
    SUPPLY.perBomb +
    '. Squads eat and vehicles burn supplies as they drive; both refill within ' +
    FOOD.hqRange +
    ' of the headquarters or within ' +
    FOOD.townRange +
    ' of a town your supply trucks have stocked. Out of supplies, a squad fights at ' +
    Math.round(FOOD.hungryFire * 100) +
    '% and a vehicle crawls at ' +
    Math.round(SUPPLY.emptySpeed * 100) +
    '%. Cut the enemy trucks and a whole front starves.'
);
const powerTitle =
  'Power: battery drones in the air or charging, of the spare power your grids have after the buildings draw theirs (headquarters ' +
  POWER.hq +
  ', substation ' +
  POWER.substation +
  ', generator ' +
  POWER.generator +
  ', upgraded to a power plant ' +
  POWER.plant +
  '). Past it, drones charge three times slower and no more battery drones are built; a building on a grid with no source stops.';
function gasClass(r: { owner: number }) {
  const intact = g().pipelineIntact(PL());
  return r.owner === UA
    ? intact || PL() !== UA
      ? 'ua'
      : 'cut'
    : r.owner === RU
      ? intact || PL() !== RU
        ? 'ru'
        : 'cut'
      : '';
}
</script>

<template>
  <div id="top" :key="tick">
    <div
      class="stat"
      :title="
        'Funds and income a second; trade convoys have brought ' +
        game.tradeTotal[team] +
        (game.captured[team] ? ' (' + game.captured[team] + ' enemy trucks taken)' : '')
      "
    >
      <span class="lbl">Funds</span><span class="val">{{ Math.floor(game.funds[team]) }}</span
      ><span class="val small dim">+{{ game.expectedIncome(team).toFixed(0) }}/s</span>
    </div>
    <div class="stat">
      <span class="lbl">Towns</span
      ><span class="sq"
        ><i
          v-for="d in game.depots"
          :key="d.name"
          :title="
            d.name +
            (d.owner >= 0
              ? ': ' +
                Math.floor(d.stock) +
                ' in the warehouse, filling at ' +
                game.townRate(d).toFixed(1) +
                ' a second'
              : ': unheld') +
            (d.cut ? '. Cut off: no road to its headquarters, so it pays nothing and gets no trucks' : '')
          "
          :class="[d.owner === UA ? 'ua' : d.owner === RU ? 'ru' : '', { cut: d.cut }]"
      /></span>
      <span v-if="game.depots.some(d => d.owner === team && d.cut)" class="val small warn"
        >({{ game.depots.filter(d => d.owner === team && d.cut).length }} cut off)</span
      >
    </div>
    <div class="stat">
      <span class="lbl">Gas</span
      ><span class="sq"
        ><i
          v-for="(r, i) in game.resources.filter(x => x.kind === 'gas')"
          :key="i"
          :title="r.name"
          :class="gasClass(r)"
      /></span>
      <span class="val small" :style="{ color: game.pipelineIntact(team) ? '' : 'var(--ru)' }">{{
        game.pipelineIntact(team) ? '+' + game.gasIncome(team).toFixed(0) + '/s' : 'pipeline cut'
      }}</span>
    </div>
    <div class="stat">
      <span class="lbl">Wheat</span
      ><span class="sq"
        ><i
          v-for="(r, i) in game.resources.filter(x => x.kind === 'wheat')"
          :key="i"
          :title="r.name"
          :class="r.burnT > 0 ? 'fire' : r.owner === UA ? 'ua' : r.owner === RU ? 'ru' : ''"
      /></span>
    </div>
    <div
      class="stat"
      :title="
        'Points for what you destroy and capture, scaled by what it cost (a tank is worth five squads, a headquarters 250); civilian harm takes points away. Enemy: ' +
        Math.round(game.stats.score[1 - team])
      "
    >
      <span class="lbl">Score</span><span class="val">{{ Math.round(game.stats.score[team]) }}</span
      ><span class="val small dim">{{ game.stats.kills[team] }}k · {{ game.stats.lost[team] }}l</span>
    </div>
    <div
      class="stat"
      :title="
        'People: units in the field, personnel free of the total (every crew, operator and squad draws on it; towns, wheat fields and Medevac and training bring more), and free drone operator slots (' +
        game.opCap(team) +
        ' drones per operator)'
      "
    >
      <span class="lbl">People</span><span class="val">{{ forces }}</span
      ><span class="val small" :style="{ color: people.color }">{{ people.text }}</span
      ><span class="val small" :style="{ color: slots.color }">{{ slots.text }}</span>
    </div>
    <div class="stat" v-if="team === UA" title="Public support (income and aid), and the civilian sites still standing">
      <span class="lbl">Support</span
      ><span class="val" :style="{ color: game.support < 50 ? 'var(--ru)' : game.support < 75 ? 'var(--warn)' : '' }"
        >{{ Math.round(game.support) }}%</span
      ><span class="val small dim">· {{ civTotal - game.civ.lost[0] }}/{{ civTotal }}</span>
    </div>
    <div class="stat" :title="powerTitle">
      <span class="lbl">Power</span><span class="val" :style="{ color: power.color }">{{ power.text }}</span>
    </div>
    <div class="stat" :title="supplyTitle">
      <span class="lbl">Supplies</span><span class="val" :style="{ color: supply.color }">{{ supply.stock }}</span
      ><span class="val small dim">{{ supply.rate }}</span>
    </div>
    <div class="spacer" />
    <div class="stat" :title="sky.title + '. ' + sky.sub">
      <span class="lbl">Sky</span><span class="val small" :class="{ warn: sky.bad }">{{ sky.label }}</span
      ><span class="dim" style="font-size: 10px">{{ sky.short }}</span>
    </div>
    <div
      class="stat"
      v-if="mission"
      :title="
        mission.text +
        '. Optional goal: ' +
        mission.reward +
        ' funds and 20 score when met. ' +
        game.missionsDone[team] +
        ' met so far.'
      "
    >
      <span class="lbl">Goal</span><span class="val small clip">{{ mission.text }}</span
      ><span class="dim" style="font-size: 10px">{{ mission.prog }}</span>
    </div>
    <div class="stat" v-if="hold">
      <span class="lbl">{{ hold.team === team ? 'All towns held' : 'Enemy holds all towns' }}</span
      ><span class="val small" :class="hold.team === team ? 'ok' : 'ru'">victory in {{ hold.left }} s</span>
    </div>
    <div class="stat" v-if="opponent">
      <span class="lbl">vs</span><span class="val small">{{ opponent }}</span>
    </div>
    <div class="stat">
      <span class="val">{{ fmtTime(game.gameTime) }}</span>
    </div>
    <button
      type="button"
      v-if="troops"
      class="troops"
      title="Select every soldier and vehicle you have on the ground, wherever it is. Drones stay out (the ` key takes them too), and so do squads in buildings"
      @click="emit('toggle', 'troops')"
    >
      All troops
    </button>
    <button type="button" v-if="canPause" @click="emit('toggle', 'pause')">{{ paused ? 'Resume' : 'Pause' }}</button>
    <button type="button" v-if="canPause" title="Simulation speed for solo games (])" @click="emit('toggle', 'speed')">
      {{ speed }}x
    </button>
    <div class="menu">
      <button
        type="button"
        :class="{ on: menuOpen }"
        @click="menuOpen = !menuOpen"
        title="Manual, legend, log, sound, map, leave"
      >
        Menu
      </button>
      <div class="dd" v-if="menuOpen">
        <button type="button" @click="pick('manual')" title="Every unit, building, and the strategy behind them">
          Manual (M)
        </button>
        <button type="button" @click="pick('legend')" title="Unit shapes">Legend (L)</button>
        <button type="button" @click="pick('log')" title="Battle log">Log (K)</button>
        <button
          type="button"
          @click="pick('advisor')"
          title="A suggestion every 45 seconds about the most pressing gap: no spotter for your guns, no air defense under enemy drones, an empty supply stock"
        >
          Advisor: {{ advisor ? 'on' : 'off' }}
        </button>
        <button
          v-if="cinema !== undefined"
          type="button"
          @click="pick('cinema')"
          title="A few seconds of cinema when something big happens: the first town taken, an F-16 arriving, a Geran wave in sight, your headquarters under fire"
        >
          Battle cutscenes: {{ cinema ? 'on' : 'off' }}
        </button>
        <button type="button" @click="pick('audio')" title="Sound effects and unit voices">
          Sound: {{ audio === 'on' ? 'on' : audio === 'sfx' ? 'no voice' : 'off' }} (N)
        </button>
        <button
          v-if="!DESKTOP"
          type="button"
          @click="
            menuOpen = false;
            emit('basemap');
          "
          title="Cycle the background: drawn terrain, street map tiles, satellite imagery"
        >
          Map: {{ basemap }}
        </button>
        <button
          type="button"
          @click="emit('gfx')"
          title="Low, High, Ultra. High draws smoke, fire and sparks, sunlight and shadows, lights at night, wet ground, snow, fog banks and cloud shadows. Ultra adds bloom, heat haze, shock waves and denser fire, on the graphics card. Low leaves the extras out for slower machines."
        >
          Graphics: {{ gfx }}
        </button>
        <button
          type="button"
          @click="
            menuOpen = false;
            settingsOpen = true;
          "
          title="Volume of effects, voice and ambience; graphics; colourblind-safe colours; hints; the keys"
        >
          Settings
        </button>
        <button v-if="canFullscreen" type="button" @click="toggleFullscreen">
          {{ fullscreen ? 'Leave full screen' : 'Full screen' }}
        </button>
        <button type="button" class="danger" @click="emit('leave')">Leave the game</button>
      </div>
    </div>
  </div>
</template>
