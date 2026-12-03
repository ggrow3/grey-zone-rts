// The opening of a battle: the camera starts above the clouds, sinks through them toward the front, then follows the
// briefing from point to point with a slow dolly and a shallow focus, and settles on the headquarters.
import type { Pt } from '../types';
import type { Shot } from './director';

/** above the clouds, then down through them to the first briefing point */
export function descent(first: Pt, title: string, sub: string): Shot[] {
  return [
    { at: first, how: 'cut', fromZ: 0.25, z: 0.25, dur: 1.4, clouds: [1, 1], grade: 1, gradeAmt: 0.7, caption: title, sub },
    { at: first, z: 0.95, dur: 4.4, move: 1, clouds: [1, 0], grade: 1, gradeAmt: 0.6, focus: 0.25 },
  ];
}

/** one briefing line: ease to its point, then a slow push in while it is read */
export function briefingShot(at: Pt): Shot {
  return { at, z: 1.05, dur: 120, move: 0.02, dolly: 0.012, focus: 0.6, grade: 1, gradeAmt: 0.55, caption: '', sub: '' };
}

/** the end of the briefing: down to the headquarters at the normal zoom, the bars and the look going away */
export function settle(at: Pt): Shot {
  return { at, z: 1, dur: 1.1, move: 1, bars: 0, focus: 0, grade: 0 };
}
