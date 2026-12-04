<script setup lang="ts">
// One Settings panel for the whole game, opened from the top bar of the pages and from the in-game menu: the volume of
// each sound channel, graphics, the side colours, hints, full screen, and the keys (to read; the bindings are fixed).
import { ref } from 'vue';
import { settings, fullscreen, canFullscreen, toggleFullscreen } from '../game/settings';
import { resetCoach } from '../game/coach';
import { CONTROLS, PALETTES } from '../game/data';

defineEmits<{ (e: 'close'): void }>();
const tab = ref<'general' | 'keys'>('general');
const channels: { key: 'effects' | 'voice' | 'ambience'; label: string; title: string }[] = [
  { key: 'effects', label: 'Effects', title: 'Gunfire, explosions, engines, alarms' },
  { key: 'voice', label: 'Voice', title: 'The troops on the radio and the briefings, spoken by your browser' },
  { key: 'ambience', label: 'Ambience', title: 'Wind, rain, far-off guns, birds and crickets' },
];
const hintsReset = ref(false);
function resetHints() {
  resetCoach();
  hintsReset.value = true;
}
</script>

<template>
  <div id="settings" role="dialog" aria-modal="true" aria-label="Settings" @click.self="$emit('close')">
    <div class="card">
      <div class="head">
        <h2>Settings</h2>
        <span class="seg row">
          <button type="button" :class="{ on: tab === 'general' }" @click="tab = 'general'">General</button
          ><button type="button" :class="{ on: tab === 'keys' }" @click="tab = 'keys'">Keys</button>
        </span>
        <button type="button" class="close" @click="$emit('close')">Close</button>
      </div>

      <template v-if="tab === 'general'">
        <h3>Sound</h3>
        <label v-for="c in channels" :key="c.key" class="slider" :title="c.title">
          <span>{{ c.label }}</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            :aria-label="c.label + ' volume'"
            v-model.number="settings.volume[c.key]"
          />
          <span class="val">{{ Math.round(settings.volume[c.key] * 100) }}%</span>
        </label>

        <h3>Graphics</h3>
        <div class="row">
          <span class="lbl">Detail</span>
          <span class="seg row"
            ><button type="button" :class="{ on: settings.gfx === 'high' }" @click="settings.gfx = 'high'">High</button
            ><button type="button" :class="{ on: settings.gfx === 'low' }" @click="settings.gfx = 'low'">
              Low
            </button></span
          >
          <span class="dim note"
            >Low leaves out smoke, sparks, night lights and weather layers for slower machines.</span
          >
        </div>
        <div class="row">
          <span class="lbl">Weather on screen</span>
          <span class="seg row"
            ><button type="button" :class="{ on: settings.weatherShow === 1 }" @click="settings.weatherShow = 1">
              Full</button
            ><button type="button" :class="{ on: settings.weatherShow === 0.5 }" @click="settings.weatherShow = 0.5">
              Light</button
            ><button type="button" :class="{ on: settings.weatherShow === 0 }" @click="settings.weatherShow = 0">
              Off
            </button></span
          >
          <span class="dim note"
            >How thickly rain, snow and fog are drawn over the field. The weather still counts in the game: choose the
            battle's weather on the home page.</span
          >
        </div>
        <div class="row">
          <span class="lbl">Side colours</span>
          <span class="seg row"
            ><button
              type="button"
              :class="{ on: settings.palette === 'standard' }"
              @click="settings.palette = 'standard'"
            >
              Standard</button
            ><button
              type="button"
              :class="{ on: settings.palette === 'colourblind' }"
              @click="settings.palette = 'colourblind'"
            >
              Colourblind-safe
            </button></span
          >
          <span class="swatch" :style="{ background: PALETTES[settings.palette][0].color }" title="Ukraine" /><span
            class="swatch"
            :style="{ background: PALETTES[settings.palette][1].color }"
            title="Russia"
          />
        </div>
        <div class="row">
          <span class="lbl">Display</span>
          <button type="button" :disabled="!canFullscreen" @click="toggleFullscreen">
            {{ fullscreen ? 'Leave full screen' : 'Full screen' }}
          </button>
          <span class="dim note" v-if="!canFullscreen">This browser does not allow full screen here.</span>
        </div>

        <h3>Help while playing</h3>
        <div class="row">
          <label class="check"
            ><input type="checkbox" v-model="settings.hints" /> Hints the first few times, and field notes about the
            real war the first time you meet a unit</label
          >
        </div>
        <div class="row">
          <button type="button" @click="resetHints">Show all hints and field notes again</button>
          <span class="dim note" v-if="hintsReset">Done: they will come up again as you play.</span>
        </div>
      </template>

      <template v-else>
        <p class="dim">The keys cannot be changed yet. The same list is in the in-game manual (M).</p>
        <table class="keys">
          <tbody>
            <tr v-for="[k, v] in CONTROLS" :key="k">
              <td>
                <kbd>{{ k }}</kbd>
              </td>
              <td>{{ v }}</td>
            </tr>
          </tbody>
        </table>
      </template>
    </div>
  </div>
</template>

<style scoped>
#settings {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: rgba(14, 17, 11, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
}
.card {
  width: min(680px, 94vw);
  max-height: 88vh;
  overflow: auto;
}
.head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 6px;
}
.head h2 {
  margin: 0;
  flex: 1;
}
h3 {
  margin: 16px 0 6px;
  font-size: 15px;
  color: var(--ink-dim);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.slider {
  display: grid;
  grid-template-columns: 110px 1fr 52px;
  align-items: center;
  gap: 10px;
  margin: 4px 0;
}
.slider input {
  width: 100%;
}
.val {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.row {
  margin: 6px 0;
}
.lbl {
  width: 110px;
}
.note {
  font-size: 12px;
}
.swatch {
  display: inline-block;
  width: 18px;
  height: 18px;
  border: 1px solid #000;
}
.check {
  display: flex;
  gap: 8px;
  align-items: center;
}
table.keys {
  border-collapse: collapse;
  width: 100%;
}
table.keys td {
  padding: 4px 8px;
  border-bottom: 1px solid var(--hud-edge);
  vertical-align: top;
}
table.keys td:first-child {
  white-space: nowrap;
}
</style>
