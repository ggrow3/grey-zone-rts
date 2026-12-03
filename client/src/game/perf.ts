// Developer mode: frame timing for the on-screen overlay. F9 or ?dev=1 turns it on, and it stays on between games.
// While it is off, every helper here returns at once, so the timing costs nothing in normal play.
const KEY = 'greyzone.dev';
const N = 120;

function startOn(): boolean {
  try {
    const q = new URLSearchParams(location.search).get('dev');
    if (q === '1') localStorage.setItem(KEY, '1');
    if (q === '0') localStorage.removeItem(KEY);
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export const PERF = {
  on: typeof window !== 'undefined' && startOn(),
  /** the last N frame times, in ms, oldest first once full */
  frames: new Float32Array(N),
  head: 0,
  count: 0,
  /** this frame's time in each part, and their averages (smoothed) */
  part: {} as Record<string, number>,
  avg: {} as Record<string, number>,
  /** what was drawn this frame out of what there is */
  counts: {} as Record<string, number>,
  /** words about this frame: which renderer drew it, and on what graphics card */
  info: {} as Record<string, string>,
  /** on High, how much of the extra particle work to do: 1 is all of it, less when frames run long */
  budget: 1,
  toggle() {
    this.on = !this.on;
    try {
      if (this.on) localStorage.setItem(KEY, '1');
      else localStorage.removeItem(KEY);
    } catch {
      /* storage blocked: on for this page only */
    }
  },
};

const started: Record<string, number> = {};
export function mark(name: string) {
  if (PERF.on) started[name] = performance.now();
}
export function end(name: string) {
  if (!PERF.on) return;
  const ms = performance.now() - (started[name] ?? performance.now());
  PERF.part[name] = (PERF.part[name] || 0) + ms;
}
export function count(name: string, n: number) {
  if (PERF.on) PERF.counts[name] = n;
}

/** a whole frame took `ms`: store it, smooth the parts, and steer the particle budget */
export function frameDone(ms: number) {
  // the budget follows the frame time whether or not the overlay shows; a long gap is a hidden tab or a one-off
  // hitch, not a slow machine, and is left out
  if (ms > 100) {
    /* not counted */
  } else if (ms > 22) PERF.budget = Math.max(0.3, PERF.budget - 0.05);
  else if (ms < 14) PERF.budget = Math.min(1, PERF.budget + 0.01);
  if (!PERF.on) return;
  PERF.frames[PERF.head] = ms;
  PERF.head = (PERF.head + 1) % N;
  PERF.count = Math.min(N, PERF.count + 1);
  for (const k in PERF.part) {
    PERF.avg[k] = (PERF.avg[k] ?? PERF.part[k]) * 0.9 + PERF.part[k] * 0.1;
    PERF.part[k] = 0;
  }
}

/** frames a second over the last second or so, and the worst frame in the buffer */
export function summary(): { fps: number; avg: number; worst: number } {
  const n = PERF.count;
  if (!n) return { fps: 0, avg: 0, worst: 0 };
  let sum = 0,
    worst = 0,
    taken = 0;
  for (let i = 0; i < n; i++) {
    const v = PERF.frames[(PERF.head - 1 - i + N) % N];
    worst = Math.max(worst, v);
    if (sum < 1000) {
      sum += v;
      taken++;
    }
  }
  const avg = sum / taken;
  return { fps: avg > 0 ? 1000 / avg : 0, avg, worst };
}
export const PERF_N = N;
