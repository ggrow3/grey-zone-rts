// The graphics setting: High draws the particles, the lights at night, the weather layers, cloud shadows, close-up
// grain and dust; Low leaves them out for slower machines. Kept in the browser between games.
const KEY = 'greyzone.gfx';

export type Quality = 'high' | 'low';

export const GFX = {
  high: true,
};

export function loadQuality(): Quality {
  try {
    return localStorage.getItem(KEY) === 'low' ? 'low' : 'high';
  } catch {
    return 'high';
  }
}

export function saveQuality(q: Quality) {
  GFX.high = q === 'high';
  try {
    localStorage.setItem(KEY, q);
  } catch {
    // private browsing: the setting lasts for this game only
  }
}
