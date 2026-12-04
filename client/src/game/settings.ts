// The player's settings, in one place and kept in the browser: the volume of each sound channel, graphics quality,
// the side colours, in-game hints and full screen. The Settings panel edits `settings`; the audio, the renderer and the
// page read it. None of it reaches the simulation.
import { reactive, ref, watch } from 'vue';
import { setPalette, TEAMS } from './data';
import type { PaletteName } from './data';
import { loadQuality, saveQuality, WEATHER_SHOW } from './render/quality';
import type { Quality } from './render/quality';

const KEY = 'greyzone.settings';

export interface Settings {
  /** 0 to 1 for each channel */
  volume: { effects: number; voice: number; ambience: number };
  gfx: Quality;
  palette: PaletteName;
  /** short hints the first few times something comes up, and field notes the first time a unit is met */
  hints: boolean;
  /** how strongly rain, snow and fog are drawn over the field: 1 full, 0.5 light, 0 off (GZ-61) */
  weatherShow: number;
}

function clamp01(v: unknown, dflt: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : dflt;
}

function load(): Settings {
  const s: Settings = {
    volume: { effects: 1, voice: 1, ambience: 1 },
    gfx: loadQuality(),
    palette: 'standard',
    hints: true,
    weatherShow: 1,
  };
  try {
    const j = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (j.volume) {
      s.volume.effects = clamp01(j.volume.effects, s.volume.effects);
      s.volume.voice = clamp01(j.volume.voice, s.volume.voice);
      s.volume.ambience = clamp01(j.volume.ambience, s.volume.ambience);
    }
    if (j.palette === 'colourblind') s.palette = 'colourblind';
    if (j.hints === false) s.hints = false;
    if (j.weatherShow === 0 || j.weatherShow === 0.5) s.weatherShow = j.weatherShow;
  } catch {
    // no storage, or a broken entry: the defaults
  }
  return s;
}

export const settings = reactive(load());

/** put the side colours into the drawing tables and the page's CSS */
export function applyPalette() {
  setPalette(settings.palette);
  if (typeof document === 'undefined') return;
  const st = document.documentElement.style;
  st.setProperty('--ua', TEAMS[0].color);
  st.setProperty('--ru', TEAMS[1].color);
}
applyPalette();
saveQuality(settings.gfx);
WEATHER_SHOW.amount = settings.weatherShow;

watch(
  settings,
  s => {
    applyPalette();
    saveQuality(s.gfx);
    WEATHER_SHOW.amount = s.weatherShow;
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({ volume: s.volume, palette: s.palette, hints: s.hints, weatherShow: s.weatherShow })
      );
    } catch {
      // private browsing: the settings last for this visit
    }
  },
  { deep: true }
);

// ---------------------------------------------------------------- full screen
export const fullscreen = ref(typeof document !== 'undefined' && !!document.fullscreenElement);
if (typeof document !== 'undefined')
  document.addEventListener('fullscreenchange', () => {
    fullscreen.value = !!document.fullscreenElement;
  });

/** full screen on or off (the desktop app's F11 does the same for its window) */
export async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    // refused (an iframe without permission, an old browser): nothing to do
  }
}

/** whether this browser allows the page to go full screen at all */
export const canFullscreen = typeof document !== 'undefined' && !!document.fullscreenEnabled;

/** the Settings panel is open (App.vue shows it over any page, the game included) */
export const settingsOpen = ref(false);

// ---------------------------------------------------------------- first visit
const VISITED = 'greyzone.visited';
/** nobody has started a battle in this browser yet: the home page points them to the first level */
export function isNewPlayer(): boolean {
  try {
    return !localStorage.getItem(VISITED);
  } catch {
    return false;
  }
}
/** a battle has been started: the player is no longer new */
export function markVisited() {
  try {
    localStorage.setItem(VISITED, String(Date.now()));
  } catch {
    // private browsing
  }
}
