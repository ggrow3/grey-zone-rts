<script setup lang="ts">
// Developer mode's overlay: frames a second, the worst recent frame, a graph of frame times, where the time goes,
// and how much is being drawn. F9 shows and hides it; it reads the numbers in game/perf.ts four times a second.
import { ref, onMounted, onUnmounted } from 'vue';
import { PERF, PERF_N, summary } from '../../game/perf';

const graph = ref<HTMLCanvasElement | null>(null);
const fps = ref(0),
  avg = ref(0),
  worst = ref(0),
  budget = ref(1);
const parts = ref<[string, number][]>([]);
const counts = ref<[string, number][]>([]);
const info = ref<[string, string][]>([]);
const ORDER = ['work', 'sim', 'audio', 'render', 'ground', 'buildings', 'units', 'particles', 'gpu', 'fog', 'weather', 'over', 'minimap'];
let timer = 0;

function refresh() {
  const s = summary();
  fps.value = Math.round(s.fps);
  avg.value = s.avg;
  worst.value = s.worst;
  budget.value = PERF.budget;
  parts.value = ORDER.filter(k => PERF.avg[k] !== undefined).map(k => [k, PERF.avg[k]] as [string, number]);
  counts.value = Object.entries(PERF.counts);
  info.value = Object.entries(PERF.info);
  const cv = graph.value;
  if (!cv) return;
  const c = cv.getContext('2d')!,
    w = cv.width,
    h = cv.height,
    scale = h / 50;
  c.clearRect(0, 0, w, h);
  // lines at 60 and 30 frames a second
  c.strokeStyle = 'rgba(120,200,120,0.5)';
  c.beginPath();
  c.moveTo(0, h - 16.7 * scale);
  c.lineTo(w, h - 16.7 * scale);
  c.stroke();
  c.strokeStyle = 'rgba(230,160,60,0.5)';
  c.beginPath();
  c.moveTo(0, h - 33.3 * scale);
  c.lineTo(w, h - 33.3 * scale);
  c.stroke();
  const bw = w / PERF_N;
  for (let i = 0; i < PERF.count; i++) {
    const v = PERF.frames[(PERF.head - PERF.count + i + PERF_N) % PERF_N];
    c.fillStyle = v > 33.3 ? '#ff6b6b' : v > 17.5 ? '#e0a030' : '#7fd17f';
    const bh = Math.min(h, v * scale);
    c.fillRect(i * bw, h - bh, Math.max(1, bw - 0.5), bh);
  }
}

onMounted(() => {
  refresh();
  timer = window.setInterval(refresh, 250);
});
onUnmounted(() => clearInterval(timer));
</script>

<template>
  <div id="devOverlay">
    <div class="head">
      <b :class="{ bad: fps < 30, warn: fps >= 30 && fps < 55 }">{{ fps }} FPS</b>
      <span>{{ avg.toFixed(1) }} ms avg · worst {{ worst.toFixed(0) }} ms</span>
    </div>
    <div v-for="[k, v] in info" :key="'i' + k" class="info">{{ k }}: {{ v }}</div>
    <canvas ref="graph" width="240" height="50" />
    <table>
      <tr v-for="[k, v] in parts" :key="k">
        <td>{{ k }}</td>
        <td class="n">{{ v.toFixed(2) }} ms</td>
      </tr>
      <tr v-for="[k, v] in counts" :key="'c' + k">
        <td>{{ k }}</td>
        <td class="n">{{ v }}</td>
      </tr>
      <tr>
        <td>particle budget</td>
        <td class="n">{{ Math.round(budget * 100) }}%</td>
      </tr>
    </table>
    <div class="foot">F9 to hide</div>
  </div>
</template>
