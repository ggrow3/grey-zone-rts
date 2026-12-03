// The piloted drone's camera picture: which look it shows, and how much the analogue video breaks up. Drawing
// only: nothing here changes what the drone can see or do. Kept free of the page so the checks can run it.
import type { Game } from '../../sim';
import type { Unit } from '../../types';

export type CamMode = 'auto' | 'plain' | 'thermal' | 'night';
export type CamShown = 'plain' | 'thermal' | 'night';

/**
 * The look the camera shows. Auto is daylight by day and, after dark, thermal when the side has the thermal
 * upgrade, night vision when it does not. Thermal asked for without the upgrade falls back the same way.
 */
export function pickCamera(want: CamMode, thermal: boolean, dark: boolean): CamShown {
  const w = want === 'auto' ? (dark ? (thermal ? 'thermal' : 'night') : 'plain') : want;
  return w === 'thermal' && !thermal ? (dark ? 'night' : 'plain') : w;
}

/**
 * How much the analogue video breaks up, 0 to 1: near an enemy jammer (from 1.6 times its jamming radius in), and
 * past 72% of the operator's reach. An FPV's analogue picture always has a little snow in it.
 */
export function videoNoise(g: Game, pu: Unit): number {
  let noise = 0;
  for (const e of g.units) {
    if (e.dead || e.team === pu.team || !e.def.jam) continue;
    const d = Math.hypot(e.x - pu.x, e.y - pu.y),
      far = e.def.jam * 1.6;
    if (d < far) noise = Math.max(noise, 1 - d / far);
  }
  if (pu.operator && !pu.operator.dead && g.needsOperator(pu.def, pu.team)) {
    const k = Math.hypot(pu.x - pu.operator.x, pu.y - pu.operator.y) / g.linkRange(pu);
    noise = Math.max(noise, Math.min(1, Math.max(0, (k - 0.72) / 0.28)));
  }
  if (pu.def.kamikaze) noise = Math.max(noise, 0.05);
  return noise;
}
