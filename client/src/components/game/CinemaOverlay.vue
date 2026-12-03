<script setup lang="ts">
// The cinema's frame: letterbox bars that slide in and out, a caption that types itself out in the top corner, and
// a skip hint during a moment in battle. It follows the CINEMA look (game/cinema/director.ts) on its own animation
// frames and writes the page directly, so nothing here makes the game page re-render.
import { ref, onMounted, onUnmounted } from 'vue';
import { CINEMA } from '../../game/cinema/director';

defineProps<{ hint: boolean }>();

const top = ref<HTMLElement | null>(null),
  bottom = ref<HTMLElement | null>(null),
  cap = ref<HTMLElement | null>(null),
  title = ref<HTMLElement | null>(null),
  sub = ref<HTMLElement | null>(null);
let raf = 0,
  key = -1,
  typed = 0,
  last = 0,
  shownBars = -1;

function frame(now: number) {
  raf = requestAnimationFrame(frame);
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
  last = now;
  const b = Math.round(CINEMA.bars * 1000) / 1000;
  if (b !== shownBars && top.value && bottom.value) {
    shownBars = b;
    const h = (b * 9).toFixed(2) + '%';
    top.value.style.height = h;
    bottom.value.style.height = h;
  }
  if (!cap.value || !title.value || !sub.value) return;
  if (CINEMA.captionKey !== key) {
    key = CINEMA.captionKey;
    typed = 0;
    sub.value.textContent = CINEMA.sub;
    sub.value.style.opacity = '0';
  }
  const text = CINEMA.caption;
  cap.value.style.opacity = text && CINEMA.bars > 0.05 ? '1' : '0';
  if (typed < text.length) {
    typed = Math.min(text.length, typed + dt * 38);
    title.value.textContent = text.slice(0, Math.ceil(typed));
    if (typed >= text.length) sub.value.style.opacity = '1';
  } else if (title.value.textContent !== text) title.value.textContent = text;
}

onMounted(() => (raf = requestAnimationFrame(frame)));
onUnmounted(() => cancelAnimationFrame(raf));
</script>

<template>
  <div id="cinema">
    <div ref="top" class="bar top" />
    <div ref="bottom" class="bar bottom" />
    <div ref="cap" class="caption">
      <div ref="title" class="title" />
      <div ref="sub" class="sub" />
    </div>
    <div v-if="hint" class="hint">Click or any key: back to the battle</div>
  </div>
</template>
