// Snow on the ground. It builds while it snows and melts afterwards; the deeper it lies, the slower everything
// on the ground moves (see Game.snowMul). Vehicles leave tracks in it, and a side sees a track once any of its
// units has had eyes on it: a recon drone over a snowfield reads where the enemy drove.
import { SNOW } from '../data';
import { hyp } from '../dmath';
import type { Game } from './game';

export function updateSnow(g: Game, dt: number) {
  const before = g.snow;
  const kind = g.weather.kind;
  if (kind === 'snow') {
    const fell = SNOW.fall * dt;
    g.snow = Math.min(SNOW.max, g.snow + fell);
    g.snowFallen += fell;
  } else if (g.snow > 0) {
    // rain washes it away, a clear day melts it, fog melts it slowly, and nothing melts at night
    let melt = kind === 'rain' ? SNOW.meltRain : g.isNight() ? 0 : kind === 'fog' ? SNOW.melt / 2 : SNOW.melt;
    if (g.winter) melt /= 2;
    g.snow = Math.max(0, g.snow - melt * dt);
  }
  if (before < SNOW.deep && g.snow >= SNOW.deep)
    g.notify(
      -1,
      'Snow lies ' +
        SNOW.deep +
        ' cm deep: everything on the ground slows, most of all off the roads, and vehicles leave tracks a drone can read'
    );
  if (before > 0 && g.snow === 0) g.notify(-1, 'The snow has melted');

  // ---- tracks
  if (g.snow < SNOW.trackMin) {
    if (g.tracking) {
      g.tracking = false;
      g.tracks = [];
      for (const u of g.units) u.trackX = undefined;
    }
    return;
  }
  g.tracking = true;
  for (const u of g.units) {
    if (u.dead || u.def.air || u.def.troop) continue;
    if (u.trackX === undefined || u.trackY === undefined) {
      u.trackX = u.x;
      u.trackY = u.y;
      continue;
    }
    const d = hyp(u.x - u.trackX, u.y - u.trackY);
    if (d < SNOW.trackStep) continue;
    // a jump (a captured truck, a unit placed by a script) leaves no line
    if (d < SNOW.trackStep * 4)
      g.tracks.push({
        x0: u.trackX,
        y0: u.trackY,
        x1: u.x,
        y1: u.y,
        at: g.snowFallen,
        gauge: u.def.r * 0.45,
        seen: [u.team === 0, u.team === 1],
      });
    u.trackX = u.x;
    u.trackY = u.y;
  }
  g.trackT -= dt;
  if (g.trackT > 0) return;
  g.trackT = 0.5;
  // fresh snow fills old tracks in; the oldest go first when there are too many
  g.tracks = g.tracks.filter(t => g.snowFallen - t.at < SNOW.cover);
  if (g.tracks.length > SNOW.maxTracks) g.tracks.splice(0, g.tracks.length - SNOW.maxTracks);
  // a side knows a track once it has seen it
  for (const t of g.tracks) {
    if (t.seen[0] && t.seen[1]) continue;
    const mx = (t.x0 + t.x1) / 2,
      my = (t.y0 + t.y1) / 2;
    if (!t.seen[0] && g.inVision(0, mx, my)) t.seen[0] = true;
    if (!t.seen[1] && g.inVision(1, mx, my)) t.seen[1] = true;
  }
}
