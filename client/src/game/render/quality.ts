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

/**
 * limits that keep the battlefield readable under smoke, glow and weather (GZ-61):
 * - a smoke-screen puff is drawn at `smokeAlpha` and lit smoke never brighter than `smokeMax`;
 * - the glow of a barrage rolls off past `bloomMax` of brightness, and the scene under it is stopped down by
 *   `adapt` for each unit of glow;
 * - weather, haze, light shafts and glow together lift any point of the lit battlefield by at most `air`.
 */
export const GLARE = { smokeAlpha: 0.26, smokeMax: 0.86, bloomMax: 0.5, adapt: 0.5, air: 0.38 };

/** the GLARE limits as GLSL constants, for the shaders that use them */
export function glareGlsl(): string {
  const line = (name: string, v: number) => 'const float ' + name + ' = ' + v.toFixed(4) + ';';
  return [
    line('GLARE_SMOKE_ALPHA', GLARE.smokeAlpha),
    line('GLARE_SMOKE_MAX', GLARE.smokeMax),
    line('GLARE_BLOOM_MAX', GLARE.bloomMax),
    line('GLARE_ADAPT', GLARE.adapt),
    line('GLARE_AIR', GLARE.air),
    '',
  ].join(String.fromCharCode(10));
}

/** how strongly the weather is drawn over the field, 0 to 1, from the Settings panel (the game's weather is the same
 * whatever this is: it only changes what the screen shows) */
export const WEATHER_SHOW = { amount: 1 };

/**
 * below this zoom the battlefield is drawn "far" (GZ-63): detail smaller than a pixel there (heat shimmer, the finest
 * ground shading, the flicker on the wheat) is left out, as it cost frame time and showed nothing
 */
export const FAR_ZOOM = 0.5;

/** the far copy of the map is this many times smaller across (GZ-63) */
export const FAR_GROUND = 3;
/** below this zoom the ground is read from the far copy of the map: a screen pixel there spans its texels (GZ-63) */
export const FAR_GROUND_ZOOM = 0.4;
