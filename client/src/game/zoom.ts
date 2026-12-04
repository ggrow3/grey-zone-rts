/**
 * the camera's zoom: screen pixels to a map unit (GZ-57). The battle opens at `base`, half as close again as it was,
 * so every unit, building, town and house is drawn half as large again, in proportion. The mouse wheel goes from
 * `min` (the whole front) to `max`. Cutscene shots are written at the old scale and multiplied by `base`
 */
export const ZOOM = { base: 1.5, min: 0.25, max: 3.75 };

/** a cutscene shot's zoom at the present scale: a whole-front overview (at `min`) stays as it is */
export function shotZoom(z: number): number {
  return z <= ZOOM.min ? z : z * ZOOM.base;
}
