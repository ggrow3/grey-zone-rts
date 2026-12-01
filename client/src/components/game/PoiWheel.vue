<script setup lang="ts">
// The marker wheel: opened by Alt+click, it asks which order to leave for the teammate at that spot.
// On a marker that is already there it offers to take it off the map instead.
import { computed, ref, onMounted, watch, nextTick } from 'vue';
import { POI_KINDS } from '../../game/data';
import type { PoiPick } from '../../game/controller';
import type { PoiKind } from '../../game/types';

const props = defineProps<{
  pick: PoiPick;
  /** the teammate the marker is for */
  mate: string;
  /** the size of the stage, to keep the wheel inside it */
  width: number;
  height: number;
}>();
const emit = defineEmits<{
  (e: 'choose', what: PoiKind): void;
  (e: 'clear'): void;
  (e: 'close'): void;
}>();
/** half the wheel's own width once it is on the page, so it can be kept clear of the stage's edges */
const box = ref<HTMLElement | null>(null);
const half = ref(230);
const measure = () => {
  if (box.value) half.value = box.value.offsetWidth / 2 + 6;
};
onMounted(measure);
watch(
  () => props.pick,
  () => nextTick(measure)
);
const style = computed(() => ({
  left: Math.max(half.value, Math.min(props.width - half.value, props.pick.sx)) + 'px',
  top: Math.max(8, Math.min(props.height - 76, props.pick.sy - 86)) + 'px',
}));
</script>

<template>
  <div id="poiwheel" ref="box" class="panel" :style="style" @mousedown.stop @contextmenu.prevent="emit('close')">
    <template v-if="pick.poi">
      <div class="dim">Marker on the map</div>
      <div class="row">
        <button type="button" class="danger" @click="emit('clear')">Clear it</button>
        <button type="button" @click="emit('close')">Keep it</button>
      </div>
    </template>
    <template v-else>
      <div class="dim">Ask {{ mate }} to…</div>
      <div class="row">
        <button
          v-for="(k, i) in POI_KINDS"
          :key="k.key"
          type="button"
          :class="{ primary: k.key === pick.suggest }"
          :title="'Press ' + (i + 1)"
          @click="emit('choose', k.key)"
        >
          <kbd>{{ i + 1 }}</kbd> {{ k.label }}
        </button>
      </div>
    </template>
  </div>
</template>

<style scoped>
#poiwheel {
  transform: translateX(-50%);
  padding: 6px 8px;
  /* over the other panels: it is opened on purpose and closes on the next click or key */
  z-index: 12;
  width: max-content;
  white-space: nowrap;
}
#poiwheel .row {
  display: flex;
  gap: 4px;
  margin-top: 4px;
}
#poiwheel button {
  padding: 4px 8px;
}
#poiwheel button.primary {
  padding: 4px 8px;
}
#poiwheel kbd {
  font-size: 11px;
  opacity: 0.8;
}
</style>
