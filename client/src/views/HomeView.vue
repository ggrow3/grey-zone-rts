<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useAuth } from '../stores/auth';
import { LEVELS } from '../game/levels';
import { factionFacts } from '../game/factions';
import { MAPS, DEFAULT_MAP } from '../game/maps';
import { STARTS, WEATHER_CHOICES } from '../game/data';
import { hasReplay as replaySaved } from '../game/replay';
import { loadCampaign, clearCampaign, describeCampaign } from '../game/campaign';
import { DIFFICULTY } from '../game/difficulty';
import { isNewPlayer } from '../game/settings';
import { LEVEL_ONE, ACHIEVEMENTS, earned } from '../game/achievements';

const auth = useAuth();
const side = ref(0),
  diff = ref<number>(DIFFICULTY.normal),
  start = ref('front');
const hasReplay = ref(replaySaved());
const campaignTick = ref(0);
const campaigns = computed(() => {
  void campaignTick.value;
  return [0, 1]
    .map(side => ({ side, c: loadCampaign(side) }))
    .filter(x => x.c)
    .map(x => ({ side: x.side, text: describeCampaign(x.c!) }));
});
function resetCampaign(side: number) {
  clearCampaign(side);
  campaignTick.value++;
}
const groups = computed(() => [
  { side: 0, name: 'As Ukraine', levels: LEVELS.filter(l => l.side === 0) },
  { side: 1, name: 'As Russia', levels: LEVELS.filter(l => l.side === 1) },
]);
const map = ref(DEFAULT_MAP);
/** the skirmish's weather (GZ-61) */
const weather = ref('changing');
/** a first-time visitor is pointed to the first level */
const firstLevel = LEVELS.find(l => l.id === LEVEL_ONE) || LEVELS[0];
const newPlayer = computed(() => isNewPlayer() && auth.completedLevels.length === 0);
/** Quick battle: a short skirmish as Ukraine on Normal, at once */
const QUICK_BATTLE = { side: 0, diff: 0.7, start: 'quick', map: DEFAULT_MAP };
const got = earned();
const facts = computed(() => factionFacts(MAPS[map.value]).slice(0, 8));
onMounted(() => auth.refresh());
</script>

<template>
  <div class="page">
    <div class="grid cols2" style="max-width: 1200px; margin: 0 auto">
      <div class="card" style="grid-column: 1/-1">
        <h1>Grey <span>Zone</span></h1>
        <div class="subtitle">Drone war in Ukraine</div>
        <p class="dim">
          Drones, jammers, trucks, and trenches on Ukraine's northern border, from Kharkiv to Sumy. Build factories,
          take the towns, keep the supplies moving, and destroy the enemy headquarters, or hold every town until the
          other side gives way. Play Ukraine or Russia.
        </p>
        <div v-if="newPlayer" class="starthere">
          <b>New here? Start with the first level.</b>
          <span class="dim">{{ firstLevel.title }}: {{ firstLevel.blurb }}</span>
          <div class="row">
            <router-link :to="{ name: 'level', params: { id: firstLevel.id } }"
              ><button type="button" class="primary">Play the first level</button></router-link
            >
            <router-link :to="{ name: 'skirmish', query: QUICK_BATTLE }"
              ><button type="button" title="A short battle as Ukraine against the computer on Normal">
                Or jump into a quick battle
              </button></router-link
            >
          </div>
        </div>
        <div v-else class="row" style="margin: 10px 0 4px">
          <router-link :to="{ name: 'skirmish', query: QUICK_BATTLE }"
            ><button
              type="button"
              class="primary big"
              title="A short battle as Ukraine against the computer on Normal: extra funds for both sides, and holding every town wins in 90 seconds"
            >
              Quick battle
            </button></router-link
          >
          <span class="dim">A short skirmish as Ukraine on Normal, straight away.</span>
        </div>
        <details class="about">
          <summary>What this game is about</summary>
          <p class="dim">
            Since 2022 the war in Ukraine has become the first war decided by small drones: a quadcopter costing a few
            hundred dollars finds a tank, a truck, or a squad, and a second one kills it. Both armies have rebuilt
            themselves around that: infantry squads that are really drone crews, jammers that cut a drone's radio,
            fiber-optic drones no jammer can touch, nets over the roads, Geran waves against the power grid, Lancets
            hunting artillery, interceptors hunting drones, and the trucks, wheat, gas, and power that keep it all
            flying.
          </p>
          <p class="dim">
            This game is a real-time strategy game about that front, on the Kharkiv and Sumy borders, meant to teach by
            playing why the decisions are hard. Seeing is everything: guns and kamikaze drones only hit what your side
            has spotted. Drones are cheap but pilots, batteries, and grid power are not. Logistics is the front line:
            squads eat what trucks bring, guns fire what trucks bring, and every truck is prey. And the sides are not
            mirrors: Ukraine has people, public support, and civilians to protect; Russia has Geran waves, glide bombs,
            North Korean infantry, and defections. The numbers are simplified for play, but every mechanic stands for
            something really being used on that front. <router-link to="/about">About the war</router-link> has the
            sources, the field notes, and what the war has cost civilians.
          </p>
        </details>
      </div>

      <div class="card">
        <h2>Learn: {{ LEVELS.length }} levels on two fronts</h2>
        <p class="dim">
          Each teaches a handful of ideas in ten to fifteen minutes, on both sides of the border and on both maps.
          Progress is saved to your account. The levels are a campaign: veteran squads, research, and support carry from
          one level to the next, and a lost level makes the next one harder instead of blocking it.
        </p>
        <div v-for="c in campaigns" :key="c.side" class="dim campaign">
          <b :class="c.side === 0 ? 'ua' : 'ru'">Campaign as {{ c.side === 0 ? 'Ukraine' : 'Russia' }}:</b>
          {{ c.text }}
          <button type="button" @click="resetCampaign(c.side)" title="Start the campaign over with fresh squads">
            Reset
          </button>
        </div>
        <div v-for="grp in groups" :key="grp.side" class="levelgroup">
          <h3 :class="grp.side === 0 ? 'ua' : 'ru'">{{ grp.name }}</h3>
          <div
            v-for="l in grp.levels"
            :key="l.id"
            class="row"
            style="justify-content: space-between; border-top: 1px solid var(--hud-edge); padding: 8px 0"
          >
            <div style="flex: 1; min-width: 220px">
              <div style="font-weight: 500">
                {{ l.title }} <span v-if="auth.completedLevels.includes(l.id)" class="tag won">completed</span>
              </div>
              <div class="dim" style="font-size: 13px; margin: 2px 0">{{ l.blurb }}</div>
              <div class="dim" style="font-size: 12px">{{ l.concepts.join(' · ') }}</div>
            </div>
            <router-link :to="{ name: 'level', params: { id: l.id } }"
              ><button type="button" class="primary">Play</button></router-link
            >
          </div>
        </div>
      </div>

      <div style="display: flex; flex-direction: column; gap: 16px">
        <div class="card">
          <h2>Play against the computer</h2>
          <p class="dim">The full war against the built-in opponent. Either side is playable.</p>
          <div class="row" style="margin: 10px 0">
            <span class="dim" style="width: 110px">Play as</span>
            <span class="seg row"
              ><button type="button" :class="{ on: side === 0 }" @click="side = 0">Ukraine</button
              ><button type="button" :class="{ on: side === 1 }" @click="side = 1">Russia</button></span
            >
          </div>
          <div class="row" style="margin: 10px 0">
            <span class="dim" style="width: 110px">Enemy strength</span>
            <span class="seg row"
              ><button type="button" :class="{ on: diff === DIFFICULTY.easy }" @click="diff = DIFFICULTY.easy">
                Easy</button
              ><button type="button" :class="{ on: diff === DIFFICULTY.normal }" @click="diff = DIFFICULTY.normal">
                Normal</button
              ><button type="button" :class="{ on: diff === DIFFICULTY.hard }" @click="diff = DIFFICULTY.hard">
                Hard</button
              ></span
            >
          </div>
          <div class="row" style="margin: 10px 0">
            <span class="dim" style="width: 110px">Start</span>
            <span class="seg row"
              ><button
                v-for="(s, k) in STARTS"
                :key="k"
                type="button"
                :class="{ on: start === k }"
                :title="s.desc"
                @click="start = String(k)"
              >
                {{ s.label }}
              </button></span
            >
          </div>
          <div class="dim" style="font-size: 13px; margin: -4px 0 10px 110px">{{ STARTS[start].desc }}</div>
          <div class="row" style="margin: 10px 0">
            <span class="dim" style="width: 110px">Map</span>
            <span class="seg row"
              ><button
                v-for="(m, k) in MAPS"
                :key="k"
                type="button"
                :class="{ on: map === k }"
                :title="m.blurb"
                @click="map = String(k)"
              >
                {{ m.name }}
              </button></span
            >
          </div>
          <div class="dim" style="font-size: 13px; margin: -4px 0 10px 110px">{{ MAPS[map].blurb }}</div>
          <div class="row" style="margin: 10px 0">
            <span class="dim" style="width: 110px">Weather</span>
            <span class="seg row"
              ><button
                v-for="(w, k) in WEATHER_CHOICES"
                :key="k"
                type="button"
                :class="{ on: weather === k }"
                :title="w.desc"
                @click="weather = String(k)"
              >
                {{ w.label }}
              </button></span
            >
          </div>
          <div class="dim" style="font-size: 13px; margin: -4px 0 10px 110px">{{ WEATHER_CHOICES[weather].desc }}</div>
          <div class="row">
            <router-link :to="{ name: 'skirmish', query: { side, diff, start, map, weather } }"
              ><button type="button" class="primary">Start skirmish</button></router-link
            >
            <router-link :to="{ name: 'skirmish', query: { side, diff, start, map, weather, watch: 1 } }"
              ><button
                type="button"
                title="Both sides played by the computer; you watch from the chosen side's chair, free to look around and select, and no order of yours is obeyed"
              >
                Watch the bots play
              </button></router-link
            >
            <router-link v-if="hasReplay" :to="{ name: 'skirmish', query: { replay: 1 } }"
              ><button type="button" title="Watch your last solo game again, every order replayed">
                Watch last replay
              </button></router-link
            >
          </div>
        </div>
        <div class="card">
          <h2>Play against another commander</h2>
          <p class="dim">
            Match with another player in the lobby. You each take a side and can talk to each other in chat while you
            play. Wins and losses go on the leaderboard.
          </p>
          <router-link v-if="!auth.offline" to="/lobby"
            ><button type="button" class="primary">Go to the lobby</button></router-link
          >
          <p v-else class="dim">
            You are playing offline. Online matches need an account and the game server: use Sign in at the top and
            create one.
          </p>
        </div>
        <div class="card">
          <h2>Two armies</h2>
          <p class="dim">
            The sides are not mirror images. The full table, with the troops' shouts and their meanings, is in the
            in-game manual (M).
          </p>
          <table class="armies">
            <thead>
              <tr>
                <th></th>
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
        </div>
        <div class="card">
          <h2>Achievements: {{ ACHIEVEMENTS.filter(a => got[a.id]).length }} of {{ ACHIEVEMENTS.length }}</h2>
          <ul class="achievements">
            <li v-for="a in ACHIEVEMENTS" :key="a.id" :class="{ got: got[a.id] }">
              <b>{{ a.title }}</b> <span class="dim">{{ a.text }}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>
