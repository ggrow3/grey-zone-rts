// The graphics setting, kept in the browser between games:
//   Low draws no particles and no lighting extras, for slower machines;
//   High draws the particles, the lights at night, the weather layers, cloud shadows, close-up grain and dust, and on
//     the graphics card bloom, heat haze, shock waves, lit units and buildings, smoke shadows, the filmic finish
//     (highlight shoulder, ambient occlusion, FXAA), moving water and wind in the fields;
//   Ultra adds a full-size shape layer, more ambient-occlusion taps, dense smoke cores and denser fire and sparks.
// On machines with WebGL2 the graphics card composes the frame (render/gpu/); GPU.on says it is doing so this frame.
const KEY = 'greyzone.gfx';
const GPU_KEY = 'greyzone.gpu';

export type Quality = 'high' | 'low' | 'ultra';

export const GFX = {
  /** High or Ultra */
  high: true,
  ultra: false,
};

/** the graphics card path: `want` is the player's choice (off in the browser's storage, or ?gpu=0), `on` that it runs */
export const GPU = {
  want: true,
  on: false,
};

export function loadQuality(): Quality {
  try {
    GPU.want = localStorage.getItem(GPU_KEY) !== 'off' && !/[?&]gpu=0/.test(location.search);
    const q = localStorage.getItem(KEY);
    return q === 'low' || q === 'ultra' ? q : 'high';
  } catch {
    return 'high';
  }
}

export function saveQuality(q: Quality) {
  GFX.high = q !== 'low';
  GFX.ultra = q === 'ultra';
  try {
    localStorage.setItem(KEY, q);
  } catch {
    // private browsing: the setting lasts for this game only
  }
}

/** turn the graphics card path on or off, and remember it */
export function saveGpu(want: boolean) {
  GPU.want = want;
  try {
    localStorage.setItem(GPU_KEY, want ? 'on' : 'off');
  } catch {
    // private browsing: the setting lasts for this game only
  }
}
