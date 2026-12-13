// The frame: draws a Game onto the main canvas and the minimap from one player's point of view.
// `render()` is the list of passes in the order they are painted; each pass is a method below.
// Everything here is visual only: it reads the game and never changes it (except handing scorch
// marks to the terrain painter).
import { PAINT, paintFrame, paintRoom, AHEAD } from './pictures';
import { drawLowGround, drawHills, HillShadows } from './relief';

import { fineGrain, noiseBlots } from './ground';
import { GFX, GPU, GLARE, WEATHER_SHOW, FAR_ZOOM } from './quality';
import { SUN, sunAt } from './sun';
import { lightningAt } from './lightning';
import { CINEMA } from '../cinema/director';
import { pickCamera, videoNoise } from './gpu/camera';
import type { CamMode, CamShown } from './gpu/camera';
import { GpuFrame, PART_STRIDE, DISC_STRIDE } from './gpu/frame';
import type { GpuInput } from './gpu/frame';
import type { Terrain } from '../terrain';
import { DAY_CYCLE, NIGHT_FROM } from '../sim/constants';
import { Particles } from './particles';
import { drawOccupants } from './occupants';
import { drawBirds, drawDrift, birdCycle } from './ambient';
import { heatSources, HEAT } from './heat';
import { wreckBurning, buildingFlames, wet, WET } from '../sim/wet';
import { Calm } from './calm';
import { drawUnitNormal, drawStructNormal } from './normals';
import { drawHouses, HOUSE_ZOOM } from './houses';
import { Life, drawLife, villages, villageQuiet, windowLit, birdsMayCross } from './life';
import { Flares, FLARE, drawFlares, cloudCover } from './sky';
import type { FlareNow } from './sky';
import { VEH, artScale } from './vehicles';
import { Rng } from '../rng';
import { mark, end, count, PERF } from '../perf';
import {
  UA,
  RU,
  TEAMS,
  UNITS,
  STRUCTS,
  BUILD_RADIUS,
  TOWN_BUILD_RADIUS,
  drawR,
  PILOT,
  POWER,
  SNOW,
  MUD,
  MATE_COLOR,
  SALVAGE,
  SMOKE,
  BRIDGE,
} from '../data';
import type { Game } from '../sim';
import { W, H, H_LAND, MM_W, MM_H } from '../map';
import { ZOOM } from '../zoom';
import { clamp } from '../dmath';
import type { Effect, Unit } from '../types';
import { TerrainCanvas, poly, drawPipelines } from '../terrainCanvas';
import { altOf, parallaxOf, toWorld } from './view';
import type { Cam, View } from './view';
import { hpBar } from './shapes';
import { drawUnit, drawModeTag } from './units';
import { drawStruct, drawDepot, drawResource, drawWreck, drawGhost, drawBridgeDown } from './structures';
import { drawEffects, drawProjectiles } from './effects';
import { drawIncoming, drawPilotHud, drawHover } from './hud';
import { drawRoute, drawStanding, OWN_ROUTE, drawMates, drawPois, drawPoisMinimap } from './sharing';
import { Resolution } from './resolution';

type Ctx = CanvasRenderingContext2D;

/** a dashed circle in the current style */
function dashedCircle(ctx: Ctx, x: number, y: number, r: number, dash: number[], stroke: string, width = 1.5) {
  ctx.strokeStyle = stroke;
  ctx.setLineDash(dash);
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

export class Renderer {
  private fog: HTMLCanvasElement;
  private fctx: Ctx;
  /** the ground hills hide from the player's side, laid over the fog */
  private shadows = new HillShadows();
  /** flashes, fire, sparks, debris and smoke from the fighting: drawing only */
  fx = new Particles();
  private mmFog: HTMLCanvasElement;
  private mmFogCtx: Ctx;
  /** visual-only effects (burning fields) kept apart from the simulation's list */
  private localFx: Effect[] = [];
  private rainSeed = 0;
  /** the drawing's own random source for the screen shake */
  private shakeRng = new Rng(0x5a4e);
  /** the night: darkness with holes cut where the lights are */
  private dark: HTMLCanvasElement;
  private dctx: Ctx;
  private blots: { fog: CanvasPattern; cloud: CanvasPattern } | null = null;
  /** the graphics card path (render/gpu/frame.ts), when the browser has WebGL2 and the player has not turned it off */
  gpu: GpuFrame | null = null;
  /** how sharply the graphics card path draws, kept to what the card manages (render/resolution.ts) */
  readonly res = new Resolution();
  private resAt = 0;
  /** painting ahead while the camera rests (GZ-65): where it rests, for how many frames, the step it is on */
  private restAt = '';
  private rest = 0;
  private aheadK = 1;
  private aheadCtx: CanvasRenderingContext2D | null = null;
  /** the drone camera picture while piloting: auto picks thermal or night vision by the hour and the optics */
  camMode: CamMode = 'auto';
  /** what the camera shows this frame, for the pilot's HUD */
  camShown: CamShown = 'plain';
  private partBuf = new Float32Array(9000 * PART_STRIDE);
  private lightBuf = new Float32Array(400 * DISC_STRIDE);
  private heatBuf = new Float32Array(300 * DISC_STRIDE);
  private shockBuf = new Float32Array(16 * 4);
  private hazeBuf = new Float32Array(HEAT.cap * 4);
  /** ruts the vehicles leave in mud, drawing only: x0, y0, x1, y1, gauge, time; a ring of the newest */
  private ruts = new Float32Array(2400 * 6);
  private rutN = 0;
  private rutAt = 0;
  private rutLast = new Map<number, { x: number; y: number }>();
  private rutT = 0;
  /** the frame clock the ruts were stamped with: they age by it too, never by performance.now() (GZ-67) */
  private rutClock = 0;
  /** the memory of the fighting, and the life on quiet ground that keeps away from it: drawing only, one per game */
  calm = new Calm();
  life: Life | null = null;
  private lifeFor: Game | null = null;
  private birdAt = -1;
  private birdOk = false;
  private chimPts: { x: number; y: number }[] = [];
  /** illumination flares over the night's fighting, and this frame's look at them */
  flares = new Flares();
  private flareNow: FlareNow[] = [];

  constructor(public tc: TerrainCanvas) {
    this.fog = document.createElement('canvas');
    this.fctx = this.fog.getContext('2d')!;
    this.dark = document.createElement('canvas');
    this.dctx = this.dark.getContext('2d')!;
    this.mmFog = document.createElement('canvas');
    this.mmFog.width = MM_W;
    this.mmFog.height = MM_H;
    this.mmFogCtx = this.mmFog.getContext('2d')!;
  }

  /** put the graphics card's canvas under the 2D one; without WebGL2 nothing changes */
  attachGpu(under: HTMLCanvasElement, T: Terrain) {
    if (this.gpu || !GPU.want) return;
    this.gpu = GpuFrame.create(under, this.tc, T);
  }

  /** the next drone camera: auto, plain, thermal, night vision; returns its name for the message */
  cycleCam(): string {
    const order = ['auto', 'plain', 'thermal', 'night'] as const;
    this.camMode = order[(order.indexOf(this.camMode) + 1) % order.length];
    const names = {
      auto: 'auto (thermal or night vision after dark)',
      plain: 'daylight',
      thermal: 'thermal',
      night: 'night vision',
    };
    return names[this.camMode] + (this.gpu ? '' : ' (needs the graphics card)');
  }

  /** the graphics card path for this frame, or null to draw on the 2D canvas alone */
  private gpuFrame(): GpuFrame | null {
    const gp = this.gpu;
    if (!gp) return null;
    if (gp.lost) {
      // the browser took the context away (a driver reset, too many tabs): carry on on the 2D canvas
      gp.remove();
      this.gpu = null;
      return null;
    }
    gp.canvas.style.display = GPU.want ? '' : 'none';
    return GPU.want ? gp : null;
  }

  // ================================================================== the main canvas
  render(ctx: Ctx, g: Game, v: View, now: number, shake = 0) {
    const { vw, vh, dpr } = v;
    // a hidden or collapsed stage has no size: drawing into a zero-sized canvas throws
    if (ctx.canvas.width <= 0 || ctx.canvas.height <= 0) return;
    // a new frame's time for painting pictures; on the card the resolution below sets what they are painted for
    paintFrame(dpr);
    let cam: Cam = v.cam;
    // shaking a far view would shake the whole front: less of it the farther out
    shake *= Math.min(1, v.cam.z);
    if (shake > 0) {
      cam = {
        x: cam.x + ((this.shakeRng.next() * 2 - 1) * shake) / cam.z,
        y: cam.y + ((this.shakeRng.next() * 2 - 1) * shake) / cam.z,
        z: cam.z,
      };
    }
    const gpu = this.gpuFrame();
    GPU.on = !!gpu;
    for (const s of g.scorches) {
      this.tc.scorch(s.x, s.y, s.r);
      gpu?.scorch(s.x, s.y, s.r);
    }
    g.scorches = [];
    for (const f of g.fells) {
      this.tc.fell(f.x, f.y, f.r, f.a);
      gpu?.fell(f.x, f.y, f.r, f.a);
    }
    g.fells = [];
    sunAt(g.gameTime + g.dayOffset);
    this.storm(g, now);
    if (this.fog.width !== ctx.canvas.width || this.fog.height !== ctx.canvas.height) {
      this.fog.width = this.dark.width = ctx.canvas.width;
      this.fog.height = this.dark.height = ctx.canvas.height;
    }
    // what the camera sees, with a margin for big things half in view: anything outside it is not drawn
    const m = 80 / cam.z + 60;
    this.vx0 = cam.x - m;
    this.vy0 = cam.y - m;
    this.vx1 = cam.x + vw / cam.z + m;
    this.vy1 = cam.y + vh / cam.z + m;
    if (this.lifeFor !== g) {
      this.lifeFor = g;
      this.calm = new Calm();
      this.life = new Life(g);
      this.flares = new Flares();
    }
    this.calm.ingest(g);
    this.flares.update(this.calm, g.gameTime, SUN.night);
    this.flareNow = this.flares.shown(g.gameTime);
    if (GFX.high) this.life?.update(g, this.calm, g.gameTime);
    this.fx.enabled = GFX.high;
    this.fx.budget = PERF.budget;
    // the graphics card draws thousands of particles in one call: let the blasts throw more
    this.fx.cap = gpu ? (GFX.ultra ? 6000 : 3000) : 700;
    this.fx.more = gpu ? (GFX.ultra ? 6 : 3) : 1;
    if (PERF.on) {
      PERF.info.renderer = gpu ? 'WebGL2 · ' + gpu.name : 'Canvas';
      count('particle cap', this.fx.cap);
    }
    VEH.cages = [!!g.upgrades[0].cages, !!g.upgrades[1].cages];
    let keep = 0;
    for (const e of this.localFx) if ((e.t += 1 / 60) < e.dur) this.localFx[keep++] = e;
    this.localFx.length = keep;
    this.recordRuts(g, now);
    if (gpu) {
      this.renderGpu(ctx, gpu, g, v, now, cam, shake);
      return;
    }

    ctx.imageSmoothingQuality = 'low';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#1e2419';
    ctx.fillRect(0, 0, vw, vh);

    // world space, under the fog
    ctx.save();
    ctx.scale(cam.z, cam.z);
    ctx.translate(-cam.x, -cam.y);
    mark('ground');
    this.drawGround(ctx, g, v);
    end('ground');
    mark('buildings');
    this.drawBuildings(ctx, g, v, now);
    end('buildings');
    this.drawUnitsAndEffects(ctx, g, v, now);
    this.drawSmoke(ctx, g, now);
    ctx.restore();

    mark('fog');
    this.drawFog(ctx, g, v);
    end('fog');
    mark('weather');
    this.drawWeather(ctx, g, v, now);
    if (this.flash > 0) {
      // the 2D canvas has no light buffer: a lightning flash is a pale wash over everything
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = 'rgba(205,215,255,' + (this.flash * 0.4).toFixed(3) + ')';
      ctx.fillRect(0, 0, vw, vh);
    }
    end('weather');
    mark('over');
    this.drawOver(ctx, g, v, now, cam);
    end('over');
  }

  /** over the fog: selection, orders, rings and ghosts in the world, then the screen's own marks */
  private drawOver(ctx: Ctx, g: Game, v: View, now: number, cam: Cam) {
    // world space, over the fog: selection, orders, rings, ghosts
    ctx.save();
    ctx.scale(cam.z, cam.z);
    ctx.translate(-cam.x, -cam.y);
    drawMates(ctx, g, v);
    this.drawSelection(ctx, g, v, now);
    drawPois(ctx, g, v);
    this.drawCursorModes(ctx, v, now);
    this.drawUnitMarks(ctx, g, v);
    this.drawRadii(ctx, g, v);
    if (v.placing && v.mouse.inside) this.drawPlacementGhost(ctx, g, v);
    ctx.restore();

    // screen space
    drawIncoming(ctx, g, v, now);
    if (v.pilot)
      drawPilotHud(
        ctx,
        g,
        v,
        now,
        GPU.on ? { plain: 'daylight', thermal: 'thermal', night: 'night vision' }[this.camShown] : null
      );
    else drawHover(ctx, g, v);
    this.drawScaleBar(ctx, g, v, cam);
    if (v.drag) this.drawDragBox(ctx, v, cam);
  }

  // ================================================================== the graphics card path
  /**
   * The 2D art of the world (what lies on the map, buildings, units, shots) goes to the graphics card's off-screen
   * canvas; the card lays it over the lit map with the particles, lights, fog, weather and lens; then the 2D canvas
   * on top, cleared, takes the selection, orders and HUD.
   */
  private renderGpu(ctx: Ctx, gpu: GpuFrame, g: Game, v: View, now: number, cam: Cam, shake: number) {
    const { dpr } = v;
    // the battlefield at the resolution the card keeps up with (GZ-62); the HUD on top stays at the screen's own
    const t = performance.now(),
      gap = this.resAt ? t - this.resAt : 0;
    this.resAt = t;
    if (gap > 0) this.res.update(gap / 1000, gap, gpu.gpuMs, dpr);
    const rp = Math.min(this.res.rp, dpr);
    PAINT.ratio = rp;
    gpu.resize(Math.max(1, Math.round(v.vw * rp)), Math.max(1, Math.round(v.vh * rp)));
    count('resolution %', Math.round((rp / dpr) * 100));
    const w = gpu.wctx;
    w.imageSmoothingQuality = 'low';
    w.setTransform(1, 0, 0, 1, 0, 0);
    w.clearRect(0, 0, gpu.world.width, gpu.world.height);
    w.setTransform(rp, 0, 0, rp, 0, 0);
    w.save();
    w.scale(cam.z, cam.z);
    w.translate(-cam.x, -cam.y);
    mark('ground');
    this.drawGround(w, g, v);
    end('ground');
    mark('buildings');
    this.drawBuildings(w, g, v, now);
    end('buildings');
    this.drawUnitsAndEffects(w, g, v, now);
    w.restore();
    mark('normals');
    this.normalsDrawn = GFX.high ? this.drawNormals(gpu, g, v, cam, rp) : false;
    end('normals');
    mark('gpu');
    gpu.render(this.gpuInput(g, v, now, cam, shake));
    end('gpu');
    mark('over');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawOver(ctx, g, v, now, cam);
    end('over');
    mark('ahead');
    this.paintAhead(g, v, now, rp);
    end('ahead');
  }

  /**
   * while the camera rests, paint the buildings and houses in view at the next zoom steps in, with what is left of
   * the frame's painting budget (GZ-65): zooming in on a town then finds them painted, not waiting their turn
   */
  private paintAhead(g: Game, v: View, now: number, rp: number) {
    const z = v.cam.z,
      at = z + ',' + Math.round(v.cam.x) + ',' + Math.round(v.cam.y);
    if (at !== this.restAt) {
      this.restAt = at;
      this.rest = 0;
      this.aheadK = 1;
      return;
    }
    if (!AHEAD.on || ++this.rest < AHEAD.rest || this.aheadK > AHEAD.steps || PAINT.made > 0 || !paintRoom()) return;
    const zn = Math.min(ZOOM.max, z * Math.pow(AHEAD.step, this.aheadK));
    if (zn <= z * 1.001) {
      this.aheadK = AHEAD.steps + 1;
      return;
    }
    // the view at that zoom: the wheel zooms about the pointer, so what stays under it stays in view
    const mx = v.mouse.inside ? v.mouse.x : v.vw / 2,
      my = v.mouse.inside ? v.mouse.y : v.vh / 2,
      x0 = v.cam.x + mx / z - mx / zn,
      y0 = v.cam.y + my / z - my / zn,
      x1 = x0 + v.vw / zn,
      y1 = y0 + v.vh / zn,
      inView = (x: number, y: number, r: number) => x + r > x0 && x - r < x1 && y + r > y0 && y - r < y1;
    // a canvas of one pixel: the pictures are painted on the way, what is drawn onto it is thrown away
    const c = (this.aheadCtx ||= document.createElement('canvas').getContext('2d')!);
    c.setTransform(rp * zn, 0, 0, rp * zn, 0, 0);
    const PL = v.team,
      seen = { ...v, cam: { ...v.cam, z: zn } };
    for (const s of g.structs) {
      if (!paintRoom()) break;
      if (s.dead || !inView(s.x, s.y, (s.def.netR || s.r) + 30)) continue;
      if (s.team >= 0 && s.team !== PL && !s.known[PL]) continue;
      drawStruct(c, s, now);
    }
    for (const u of g.units) {
      if (!paintRoom()) break;
      if (u.dead || u.def.air || !inView(u.x, u.y, 40)) continue;
      if (u.team !== PL && !g.inVision(PL, u.x, u.y)) continue;
      drawUnit(c, u, now, seen);
    }
    if (zn >= HOUSE_ZOOM && paintRoom()) drawHouses(c, g.map, [x0, y0, x1, y1], zn, rp);
    // with room still left, everything at this step is painted: on to the next
    if (paintRoom()) this.aheadK++;
  }

  /** everything the graphics card needs this frame, written into reused buffers */
  private gpuInput(g: Game, v: View, now: number, cam: Cam, shake: number): GpuInput {
    const PL = v.team,
      z = cam.z,
      high = GFX.high,
      night = SUN.night,
      x0 = this.vx0,
      y0 = this.vy0,
      x1 = this.vx1,
      y1 = this.vy1;
    // ---- lights: fire, blasts, shots, and by night the buildings and headlights
    let nL = 0;
    const light = (x: number, y: number, r: number, a: number, cr: number, cg: number, cb: number) => {
      if (a <= 0.01 || !this.seen(x, y, r)) return;
      if ((nL + 1) * DISC_STRIDE > this.lightBuf.length) {
        const nb = new Float32Array(this.lightBuf.length * 2);
        nb.set(this.lightBuf);
        this.lightBuf = nb;
      }
      const o = nL++ * DISC_STRIDE,
        L = this.lightBuf;
      L[o] = x;
      L[o + 1] = y;
      L[o + 2] = r;
      L[o + 3] = Math.min(1.5, a);
      L[o + 4] = cr;
      L[o + 5] = cg;
      L[o + 6] = cb;
    };
    this.fx.forLights((x, y, r, a) => light(x, y, r, a, 1, 0.62, 0.3));
    for (const e of g.effects) {
      const k = e.t / e.dur;
      if (e.kind === 'boom' && e.r) light(e.x, e.y, e.r * 3.5, 1.2 * (1 - k), 1, 0.72, 0.42);
      else if (e.kind === 'tracer') light(e.x, e.y, 28, 0.8 * (1 - k), 1, 0.85, 0.6);
      else if (e.kind === 'flash') light(e.x, e.y, 24, 0.9 * (1 - k), 1, 0.9, 0.66);
    }
    for (const wr of g.wrecks)
      if (wreckBurning(g, wr)) light(wr.x, wr.y, 46 + Math.sin(now / 120 + wr.x) * 4, 0.7, 1, 0.5, 0.22);
    // illumination flares: a wide cold-white circle on the ground below each, and the hot point itself
    for (const f of this.flareNow)
      if (f.bright > 0) {
        light(f.x, f.y, FLARE.radius, 1.1 * f.bright, 0.95, 0.97, 1);
        light(f.x, f.y, FLARE.radius * 0.55, 1.2 * f.bright, 0.95, 0.97, 1);
        light(f.x, f.y - f.alt, 34, f.bright, 1, 0.95, 0.85);
      }
    if (night > 0.05) {
      for (const s of g.structs)
        if (!s.dead && s.build >= 1 && !s.def.trench && !s.def.mine && (s.team === PL || s.civ || s.known[PL]))
          light(s.x, s.y, s.r + 22, 0.45 * night, 1, 0.8, 0.55);
      for (const u of g.units)
        if (
          !u.dead &&
          !u.def.air &&
          !u.def.troop &&
          !u.aboard &&
          (u.team === PL || u.seenBy[PL]) &&
          u.order.kind === 'move'
        )
          light(u.x + Math.cos(u.angle) * 16, u.y + Math.sin(u.angle) * 16, 30, 0.55 * night, 1, 0.95, 0.82);
      this.windows(g, (x, y) => light(x, y, 13, 0.5 * night, 1, 0.78, 0.45));
    }
    // ---- particles: the smoke and debris laid over, then what glows added on
    // the soft puffs first (smoke, spray and smoke screens: drawn at half size, GZ-68), then the hard bits laid over
    const P = this.partBuf;
    let nN = this.fx.enabled ? this.fx.pack(P, 0, 'smoke', x0, y0, x1, y1) : 0;
    const put = (x: number, y: number, s: number, a: number, k: number, age: number) => {
      const o = (nN + nA) * PART_STRIDE;
      if (o + PART_STRIDE > P.length || a <= 0) return;
      P[o] = x;
      P[o + 1] = y;
      P[o + 2] = s;
      P[o + 3] = a;
      P[o + 4] = k;
      P[o + 5] = 0;
      P[o + 6] = 0;
      P[o + 7] = age;
      if (adding) nA++;
      else nN++;
    };
    let nA = 0,
      adding = false;
    // smoke screens: nine soft puffs on a ring, each breathing on its own beat (as drawSmoke)
    for (const sm of g.smokes) {
      if (!this.seen(sm.x, sm.y, sm.r * 1.5)) continue;
      const kk = Math.min(1, (g.gameTime - sm.at) / 1.5) * Math.min(1, (sm.until - g.gameTime) / 5);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + sm.x * 0.01,
          wob = Math.sin(now / 1400 + i * 1.7),
          rr = i === 0 ? 0 : sm.r * 0.52;
        put(
          sm.x + Math.cos(a) * rr + wob * 5,
          sm.y + Math.sin(a) * rr * 0.85 + Math.cos(now / 1700 + i) * 4,
          sm.r * (i === 0 ? 0.7 : 0.5) * (1 + 0.05 * wob),
          kk,
          10,
          0
        );
      }
    }
    const nSmoke = nN;
    if (this.fx.enabled) nN += this.fx.pack(P, nN, 'solid', x0, y0, x1, y1);
    // the blasts' shock rings
    for (const list of [g.effects, this.localFx])
      for (const e of list)
        if (e.kind === 'boom' && e.r && this.seen(e.x, e.y, e.r * 2)) {
          const k = e.t / e.dur;
          put(e.x, e.y, e.r * (0.5 + k), (1 - k) * 1.2, 7, k);
        }
    adding = true;
    nA = this.fx.enabled ? this.fx.pack(P, nN, 'glow', x0, y0, x1, y1) : 0;
    // fireballs, in place of the 2D gradient (effects.ts skips them on this path)
    for (const list of [g.effects, this.localFx])
      for (const e of list)
        if (e.kind === 'boom' && e.r && this.seen(e.x, e.y, e.r)) {
          const k = e.t / e.dur;
          put(e.x, e.y, e.r * (0.3 + 0.7 * Math.min(1, k * 1.6)), 1 - k, 9, k);
        }
    // ---- the shock waves of big blasts, and hot air over fires (screen pixels)
    let nS = 0,
      nH = 0;
    const S = this.shockBuf,
      Hz = this.hazeBuf;
    if (high)
      for (const e of g.effects) {
        if (e.kind !== 'boom' || !e.r || e.r < 22 || nS >= 16 || !this.seen(e.x, e.y, e.r * 5)) continue;
        const k = e.t / e.dur;
        S[nS * 4] = (e.x - cam.x) * z;
        S[nS * 4 + 1] = (e.y - cam.y) * z;
        S[nS * 4 + 2] = (e.r * 0.6 + k * e.r * 4.5) * z;
        S[nS * 4 + 3] = Math.pow(1 - k, 1.5) * Math.min(1, e.r / 40) * Math.min(1.5, z);
        nS++;
      }
    // hot air over blasts, fires, burning wrecks and the engines of vehicles on the move (render/heat.ts); zoomed far
    // out its shimmer is under a pixel, and every pixel of the screen would still loop over it (GZ-63)
    if (high && z >= FAR_ZOOM)
      for (const h of heatSources(g, PL, (x, y, r) => this.seen(x, y, r))) {
        Hz[nH * 4] = (h.x - cam.x) * z;
        Hz[nH * 4 + 1] = (h.y - cam.y) * z;
        Hz[nH * 4 + 2] = h.r * z;
        Hz[nH * 4 + 3] = h.k * Math.min(1.5, z);
        nH++;
      }
    // ---- the drone camera
    const pu = v.pilot && !v.pilot.dead ? v.pilot : null;
    let mode = 0,
      noise = 0,
      nHeat = 0;
    this.camShown = 'plain';
    if (pu) {
      this.camShown = pickCamera(this.camMode, !!g.upgrades[pu.team].thermal, night > 0.5);
      mode = this.camShown === 'thermal' ? 1 : this.camShown === 'night' ? 2 : 0;
      noise = videoNoise(g, pu);
      if (mode === 1) nHeat = this.heatInput(g, PL);
    }
    const t = (now / 1000) % 3600;
    const k = g.weather.kind;
    return {
      cam,
      vw: v.vw,
      vh: v.vh,
      time: t,
      sun: SUN,
      wet: clamp(g.mud, 0, 1),
      rain: k === 'rain',
      snow: clamp(g.snow / 18, 0, 1),
      weather: k === 'rain' ? 1 : k === 'snow' ? 2 : k === 'fog' ? 3 : 0,
      high,
      ultra: GFX.ultra,
      fogOn: true,
      vision: this.visionFor(g, PL),
      hills: (() => {
        this.shadows.update(g, PL, performance.now());
        return { cv: this.shadows.cv, any: this.shadows.any, version: this.shadows.version, size: this.shadows.size };
      })(),
      lights: this.lightBuf,
      nLights: nL,
      heat: this.heatBuf,
      nHeat,
      parts: P,
      nSmoke,
      nNormal: nN,
      nAdd: nA,
      shocks: S,
      nShock: nS,
      hazes: Hz,
      nHaze: nH,
      far: z < FAR_ZOOM,
      shake: shake,
      mode,
      noise,
      dive: v.pilotDive ? 1 : 0,
      pilot: !!pu,
      wind: [7, -3],
      drift: [t * 0.011, -t * 0.005],
      cine: CINEMA,
      // light shafts through smoke: strongest with the sun low, none at night or in fog, weak in rain and snow
      rays:
        high && k !== 'fog'
          ? (1 - SUN.night) *
            (0.3 + 0.7 * (1 - clamp((SUN.elev - 0.12) / 0.33, 0, 1))) *
            (k === 'rain' ? 0.35 : k === 'snow' ? 0.5 : 1)
          : 0,
      flash: this.flash,
      flashDir: this.flashDir,
      flare: this.brightestFlare(),
      cloudCover: cloudCover(g.gameTime),
      normals: this.normalsDrawn,
      ...this.territory(g, v),
    };
  }

  // ---- the storm: lightning in night rain (render/lightning.ts), and the thunder it owes
  /** how bright the lightning is this frame, 0 to 1, and where it comes from */
  flash = 0;
  flashDir: [number, number] = [1, 0];
  /** a strike's thunder to play: seconds until it is heard and its pan, taken (and cleared) by the page's sound */
  thunder: { delay: number; pan: number } | null = null;
  private lastStrike = -1;
  /** the strategy view (Tab): each held town's supply link to its headquarters, solid when open, dashed when cut */
  private drawLinks(ctx: Ctx, g: Game, v: View) {
    const me = v.team;
    const hq = g.hq(me);
    if (!hq) return;
    ctx.save();
    ctx.lineWidth = 3 / Math.max(0.4, v.cam.z);
    for (const d of g.depots) {
      if (d.isRes || d.owner !== me) continue;
      ctx.strokeStyle = d.cut ? 'rgba(224,160,48,0.85)' : me === UA ? 'rgba(58,134,255,0.75)' : 'rgba(193,18,31,0.75)';
      ctx.setLineDash(d.cut ? [14, 10] : []);
      ctx.beginPath();
      ctx.moveTo(hq.x, hq.y);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.font = '700 ' + Math.round(16 / Math.max(0.4, v.cam.z)) + 'px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    for (const d of g.depots) {
      if (d.isRes) continue;
      ctx.fillStyle = d.owner === UA ? '#8fb8ff' : d.owner === RU ? '#ff7a7a' : '#d8d4c0';
      ctx.fillText(d.name + (d.cut ? ' (cut off)' : ''), d.x, d.y - d.r - 10);
    }
    ctx.restore();
  }

  /** the strategy view (Tab, Front mode): the territory and front line at full strength */
  strategy = false;
  private terr = new Float32Array(64);
  /** the held towns and both headquarters for the graphics card's territory pass (Front mode only) */
  private territory(g: Game, v: View): { terr: Float32Array; nTerr: number; front: number } {
    if (!g.front) return { terr: this.terr, nTerr: 0, front: 0 };
    let n = 0;
    const put = (x: number, y: number, side: number, w: number) => {
      if (n >= 16) return;
      this.terr.set([x, y, side, w], n * 4);
      n++;
    };
    for (const T of [UA, RU]) {
      const hq = g.hq(T);
      if (hq) put(hq.x, hq.y, T, 2.2);
    }
    for (const d of g.depots)
      if (!d.isRes && (d.owner === UA || d.owner === RU)) put(d.x, d.y, d.owner, d.cut ? 0.5 : 1);
    // faint at the normal zoom, clearer zoomed out, full in the strategy view
    const front = this.strategy ? 1 : 0.12 + 0.45 * clamp((1 - v.cam.z) / 0.6, 0, 1);
    return { terr: this.terr, nTerr: n, front };
  }

  /** the brightest flare in view, for its shadows on the graphics card: the ground under it and how bright */
  private brightestFlare(): [number, number, number] {
    let best: FlareNow | null = null;
    for (const f of this.flareNow) if (f.bright > (best?.bright ?? 0) && this.seen(f.x, f.y, FLARE.radius)) best = f;
    return best ? [best.x, best.y, best.bright * SUN.night] : [0, 0, 0];
  }

  private storm(g: Game, now: number) {
    this.flash = 0;
    if (g.weather.kind !== 'rain' || SUN.night < 0.5) return;
    const s = lightningAt(now / 1000);
    this.flash = s.flash * SUN.night;
    this.flashDir = [s.dx, s.dy];
    if (s.id >= 0 && s.id !== this.lastStrike) {
      this.lastStrike = s.id;
      this.thunder = { delay: s.thunderIn, pan: -s.dx * 0.7 };
    }
  }

  /** the side's vision circles in view */
  private visionOut: { x: number; y: number; r: number }[] = [];
  private visionFor(g: Game, team: number) {
    const out = this.visionOut;
    out.length = 0;
    for (const c of g.vision[team] || []) if (this.seen(c.x, c.y, c.r)) out.push(c);
    return out;
  }

  /** what a thermal camera sees glowing: engines, men, fires and fresh blasts */
  private heatInput(g: Game, PL: number): number {
    let n = 0;
    const put = (x: number, y: number, r: number, a: number) => {
      if (!this.seen(x, y, r) || (n + 1) * DISC_STRIDE > this.heatBuf.length) return;
      const o = n++ * DISC_STRIDE,
        H2 = this.heatBuf;
      H2[o] = x;
      H2[o + 1] = y;
      H2[o + 2] = r;
      H2[o + 3] = a;
      H2[o + 4] = H2[o + 5] = H2[o + 6] = 1;
    };
    for (const u of g.units) {
      if (u.dead || u.aboard || !(u.team === PL || u.seenBy[PL])) continue;
      const r = drawR(u.def);
      if (u.def.troop) put(u.x, u.y, 10, u.inside ? 0.25 : 0.6);
      else if (u.def.air) put(u.x, u.y, r * 1.2, 0.8);
      else put(u.x, u.y, r * 1.5, u.order.kind === 'move' ? 1 : 0.65);
    }
    for (const w of g.wrecks) if (w.t < 40) put(w.x, w.y, 30, 1 - w.t / 40);
    for (const e of g.effects) if (e.kind === 'boom' && e.r) put(e.x, e.y, e.r * 1.6, 1 - e.t / e.dur);
    this.fx.forLights((x, y, r, a) => put(x, y, r * 0.6, a * 0.8));
    return n;
  }

  // ================================================================== ruts in the mud (drawing only)
  /** every half second, a short rut behind each ground vehicle on the move, while the ground is soft */
  private recordRuts(g: Game, now: number) {
    this.rutClock = now;
    if (now - this.rutT < 500) return;
    this.rutT = now;
    if (g.mud < MUD.soft * 0.6) {
      this.rutLast.clear();
      return;
    }
    for (const u of g.units) {
      if (u.dead || u.def.air || u.def.troop || u.aboard || u.onRoad) {
        this.rutLast.delete(u.id);
        continue;
      }
      const last = this.rutLast.get(u.id);
      if (last && (last.x - u.x) ** 2 + (last.y - u.y) ** 2 > 16 && (last.x - u.x) ** 2 + (last.y - u.y) ** 2 < 4000) {
        const o = this.rutAt * 6;
        this.ruts[o] = last.x;
        this.ruts[o + 1] = last.y;
        this.ruts[o + 2] = u.x;
        this.ruts[o + 3] = u.y;
        this.ruts[o + 4] = Math.max(2, drawR(u.def) * 0.45);
        this.ruts[o + 5] = now;
        this.rutAt = (this.rutAt + 1) % (this.ruts.length / 6);
        this.rutN = Math.min(this.rutN + 1, this.ruts.length / 6);
      }
      if (!last || (last.x - u.x) ** 2 + (last.y - u.y) ** 2 > 16) this.rutLast.set(u.id, { x: u.x, y: u.y });
    }
  }

  /** the ruts, dark and wet, fading over three minutes and as the ground dries */
  private drawRuts(ctx: Ctx, g: Game) {
    if (!this.rutN || g.mud < 0.05) return;
    const now = this.rutClock,
      R = this.ruts,
      paths = [new Path2D(), new Path2D(), new Path2D()];
    for (let i = 0; i < this.rutN; i++) {
      const o = i * 6,
        age = (now - R[o + 5]) / 180000;
      if (age >= 1 || age < 0) continue;
      const ax = R[o],
        ay = R[o + 1],
        bx = R[o + 2],
        by = R[o + 3];
      if (
        Math.max(ax, bx) < this.vx0 ||
        Math.min(ax, bx) > this.vx1 ||
        Math.max(ay, by) < this.vy0 ||
        Math.min(ay, by) > this.vy1
      )
        continue;
      const len = Math.hypot(bx - ax, by - ay) || 1,
        nx = (-(by - ay) / len) * R[o + 4],
        ny = ((bx - ax) / len) * R[o + 4],
        p = paths[Math.min(2, Math.floor(age * 3))];
      p.moveTo(ax + nx, ay + ny);
      p.lineTo(bx + nx, by + ny);
      p.moveTo(ax - nx, ay - ny);
      p.lineTo(bx - nx, by - ny);
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.8;
    paths.forEach((p, i) => {
      ctx.strokeStyle = 'rgba(52,40,26,' + ((0.42 - i * 0.12) * Math.min(1, g.mud * 1.5)).toFixed(3) + ')';
      ctx.stroke(p);
    });
  }

  /** the view rectangle in world units, with a margin, set at the start of each frame */
  private vx0 = 0;
  private vy0 = 0;
  private vx1 = 0;
  private vy1 = 0;
  private seen(x: number, y: number, r = 0): boolean {
    return x + r >= this.vx0 && x - r <= this.vx1 && y + r >= this.vy0 && y - r <= this.vy1;
  }

  /** the painted terrain, the optional map tiles, the towns, and the gas and wheat sites */
  private drawGround(ctx: Ctx, g: Game, v: View) {
    // on the graphics card the map itself is a texture (gpu/frame.ts): only what lies on it is drawn here
    if (!GPU.on) {
      // only the part in view: the whole map is five thousand pixels across
      const x0 = clamp(Math.floor(this.vx0), 0, W),
        y0 = clamp(Math.floor(this.vy0), 0, H),
        x1 = clamp(Math.ceil(this.vx1), 0, W),
        y1 = clamp(Math.ceil(this.vy1), 0, H);
      const k = this.tc.res;
      if (x1 > x0 && y1 > y0)
        ctx.drawImage(this.tc.terrain, x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k, x0, y0, x1 - x0, y1 - y0);
      this.drawCloseGrain(ctx, v);
      const tiles = !!this.tc.basemap && this.tc.basemapTiles > 0;
      if (tiles) {
        ctx.drawImage(this.tc.basemap!, 0, 0);
        // the tiles cover the painted low ground: draw it again on top
        drawLowGround(ctx, g.terrain);
      }
      // the hills, drawn every frame so they stay sharp at any zoom
      drawHills(ctx, g.terrain, v.cam.z, [this.vx0, this.vy0, this.vx1, this.vy1]);
      if (tiles) {
        poly(ctx, g.map, g.map.border, false);
        ctx.strokeStyle = 'rgba(193,18,31,0.85)';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 8]);
        ctx.stroke();
        ctx.setLineDash([]);
        drawPipelines(ctx, g.map);
      }
    }
    // the towns' houses, drawn again sharp over the baked ground when the camera is close
    count('house tiles', drawHouses(ctx, g.map, [this.vx0, this.vy0, this.vx1, this.vy1], v.cam.z, PAINT.ratio));
    this.drawMud(ctx, g);
    this.drawSnow(ctx, g, v);
    this.drawRuts(ctx, g);
    for (const rs of g.resources) drawResource(ctx, rs, this.localFx);
    for (const b of g.bridges) if (b.down) drawBridgeDown(ctx, b, BRIDGE.repair);
    for (const d of g.depots) drawDepot(ctx, d);
    if (g.front && this.strategy) this.drawLinks(ctx, g, v);
    const wreckScale = artScale(v.cam.z, PAINT.ratio, 36);
    for (const w of g.wrecks) if (g.inVision(v.team, w.x, w.y)) drawWreck(ctx, w, SALVAGE.ttl, wreckScale);
    // the grids: own lines in yellow, the enemy's in red, drawn under the buildings
    const PL = v.team;
    for (const T of [PL, 1 - PL]) {
      const ed = g.powerEdges[T];
      if (!ed.length) continue;
      ctx.strokeStyle = T === PL ? 'rgba(255,214,10,0.32)' : 'rgba(255,107,107,0.22)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (const e of ed) {
        ctx.moveTo(e[0], e[1]);
        ctx.lineTo(e[2], e[3]);
      }
      ctx.stroke();
    }
  }

  /** buildings, the power warning over the ones short of it, and the rally line of a selected factory */
  private drawBuildings(ctx: Ctx, g: Game, v: View, now: number) {
    const PL = v.team;
    let drawn = 0;
    for (const s of g.structs) {
      if (!this.seen(s.x, s.y, (s.def.netR || s.r) + 30)) continue;
      drawn++;
      // an enemy building is drawn once it is known, and faded while nobody is looking at it
      if (s.team >= 0 && s.team !== PL) {
        if (!s.known[PL]) continue;
        if (!g.allKnown && !g.inVision(PL, s.x, s.y)) {
          ctx.globalAlpha = 0.5;
          drawStruct(ctx, s, now);
          ctx.globalAlpha = 1;
          continue;
        }
      }
      drawStruct(ctx, s, now);
    }
    count('structs drawn', drawn);
    count('structs', g.structs.length);
    for (const gh of g.ghosts[PL]) drawGhost(ctx, gh);
    for (const s of g.structs)
      if (!s.dead && s.team === PL && s.build >= 1 && s.def.demand && (s.pow ?? 1) < 1) {
        const p = s.pow ?? 1,
          pulse = 0.5 + 0.5 * Math.sin(now / 250);
        ctx.save();
        ctx.translate(s.x, s.y - s.r - 22);
        ctx.globalAlpha = p === 0 ? 0.6 + 0.4 * pulse : 0.9;
        ctx.strokeStyle = p === 0 ? '#ff6b6b' : '#e0a030';
        ctx.lineWidth = 2.5;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(3, -9);
        ctx.lineTo(-3, 0);
        ctx.lineTo(2, 0);
        ctx.lineTo(-3, 9);
        ctx.stroke();
        ctx.font = '600 10px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(12,14,10,0.9)';
        const t = p === 0 ? 'NO POWER' : 'POWER ' + Math.round(p * 100) + '%';
        ctx.strokeText(t, 8, 0);
        ctx.fillStyle = p === 0 ? '#ff8a80' : '#ffd08a';
        ctx.fillText(t, 8, 0);
        ctx.restore();
      }
    for (const s of v.selection)
      if (s.isStruct && s.def.produces && !s.dead) {
        ctx.strokeStyle = 'rgba(255,214,10,0.7)';
        ctx.setLineDash([5, 6]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.rally.x, s.rally.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(s.rally.x, s.rally.y, 5, 0, Math.PI * 2);
        ctx.stroke();
      }
  }

  /** smoke clouds: soft grey puffs that drift a little, thin out in their last seconds, and lie over the ground units */
  private drawSmoke(ctx: Ctx, g: Game, now: number) {
    const puff = this.puff();
    for (const s of g.smokes) {
      if (!this.seen(s.x, s.y, s.r * 1.5)) continue;
      const age = g.gameTime - s.at,
        left = s.until - g.gameTime,
        k = Math.min(1, age / 1.5) * Math.min(1, left / 5);
      if (k <= 0) continue;
      for (let i = 0; i < 9; i++) {
        // nine puffs on a ring, each breathing on its own beat
        const a = (i / 9) * Math.PI * 2 + s.x * 0.01,
          wob = Math.sin(now / 1400 + i * 1.7),
          rr = i === 0 ? 0 : s.r * 0.52,
          px = s.x + Math.cos(a) * rr + wob * 5,
          py = s.y + Math.sin(a) * rr * 0.85 + Math.cos(now / 1700 + i) * 4,
          pr = s.r * (i === 0 ? 0.7 : 0.5) * (1 + 0.05 * wob);
        ctx.globalAlpha = k;
        ctx.drawImage(puff, px - pr, py - pr, pr * 2, pr * 2);
      }
    }
    ctx.globalAlpha = 1;
  }
  /** one soft grey puff, painted once and stamped for every puff of every smoke screen */
  private puffCv: HTMLCanvasElement | null = null;
  private puff(): HTMLCanvasElement {
    if (this.puffCv) return this.puffCv;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const c = cv.getContext('2d')!;
    const grad = c.createRadialGradient(32, 32, 6.4, 32, 32, 32);
    // a mid grey veil, thin enough that nine overlapping puffs still let the field show through (GZ-61)
    grad.addColorStop(0, 'rgba(168,171,168,' + GLARE.smokeAlpha + ')');
    grad.addColorStop(1, 'rgba(168,171,168,0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, 64, 64);
    return (this.puffCv = cv);
  }

  /** the chimneys of the quiet villages in view */
  private chimneys(g: Game) {
    const out = this.chimPts;
    out.length = 0;
    for (const vl of villages(g))
      if (this.seen(vl.x, vl.y, vl.r) && villageQuiet(this.calm, vl, g.gameTime))
        for (const p of vl.chimneys) out.push(p);
    return out;
  }

  /** the lit windows of the quiet villages in view, by night */
  private windows(g: Game, fn: (x: number, y: number) => void) {
    if (!GFX.high) return;
    const t = g.gameTime;
    villages(g).forEach((vl, i) => {
      if (!this.seen(vl.x, vl.y, vl.r) || !villageQuiet(this.calm, vl, t)) return;
      vl.windows.forEach((w, j) => {
        if (windowLit(i, j, t)) fn(w.x, w.y);
      });
    });
  }

  private normalsDrawn = false;
  /**
   * the shape of the buildings and ground units in view, beside the art, for the graphics card to light them by
   * (render/normals.ts): half the screen's size on High, full on Ultra. The same ones the art shows.
   */
  private drawNormals(gpu: GpuFrame, g: Game, v: View, cam: Cam, rp: number): boolean {
    gpu.setNormalScale(GFX.ultra ? 1 : 0.5);
    const n = gpu.nctx,
      k = gpu.nScale * rp,
      PL = v.team;
    n.setTransform(1, 0, 0, 1, 0, 0);
    n.clearRect(0, 0, gpu.normal.width, gpu.normal.height);
    n.setTransform(k * cam.z, 0, 0, k * cam.z, -cam.x * k * cam.z, -cam.y * k * cam.z);
    drawHouses(n, g.map, [this.vx0, this.vy0, this.vx1, this.vy1], cam.z, PAINT.ratio, true);
    for (const s of g.structs) {
      if (s.team >= 0 && s.team !== PL && !s.known[PL]) continue;
      if (this.seen(s.x, s.y, s.r + 30)) drawStructNormal(n, s);
    }
    for (const u of g.units) {
      if (u.dead || u.def.air || u.aboard || u.inside || !this.seen(u.x, u.y, 60)) continue;
      if (u.seenBy[PL] || u.team === PL) drawUnitNormal(n, u);
    }
    return true;
  }

  /** ground units, shells in flight, then the aircraft in altitude order, then the effects */
  private drawUnitsAndEffects(ctx: Ctx, g: Game, v: View, now: number) {
    const PL = v.team;
    mark('units');
    // deer, hares and cattle on quiet ground, under everything that fights
    if (GFX.high && this.life) drawLife(ctx, this.life.shown(), g.gameTime, v.cam.z, (x, y, r) => this.seen(x, y, r));
    let drawn = 0;
    const low: Unit[] = [],
      high: Unit[] = [];
    for (const u of g.units) {
      if (!this.seen(u.x, u.y, 60)) continue;
      if (u.def.air) {
        if (u.seenBy[PL] && !u.carriedBy && !u.away) (altOf(u) < 2 ? low : high).push(u);
      } else if (!u.aboard && !u.inside && (u.seenBy[PL] || u.team === PL)) {
        drawUnit(ctx, u, now, v);
        drawn++;
      }
    }
    drawOccupants(ctx, g, PL);
    drawProjectiles(ctx, g.projectiles);
    // low aircraft first, then the high ones on top: a layered sky
    for (const u of low) drawUnit(ctx, u, now, v);
    for (const u of high) drawUnit(ctx, u, now, v);
    if (this.flareNow.length) drawFlares(ctx, this.flareNow, (x, y, r) => this.seen(x, y, r));
    count('units drawn', drawn + low.length + high.length);
    drawEffects(ctx, g.effects, PL, g);
    drawEffects(ctx, this.localFx, PL);
    end('units');
    mark('particles');
    this.fx.ingest(g.effects);
    const dt = this.fx.update(now);
    this.fx.wrecks(g.wrecks, dt, wet(g) ? WET.wreckBurn : WET.wreckBurnDry);
    this.fx.trails(g.projectiles, g.units, PL, dt);
    this.fx.buildings(g.structs, PL, dt, buildingFlames(g));
    // water thrown up by vehicles on soaked ground, on wet roads, or along a river bank (not on its bridges)
    if (GFX.high) {
      const T = g.terrain,
        soaked = g.mud > 0.3,
        raining = g.weather.kind === 'rain';
      this.fx.spray(g.units, PL, dt, u =>
        (u.onRoad ? raining : soaked) || (T.lowGround(u.x, u.y, 24) && !T.nearBridge(u.x, u.y, 70, g.bridgeState))
      );
    }
    if (GFX.high)
      this.fx.chimneys(this.chimneys(g), dt, (g.weather.kind === 'snow' ? 1.6 : 1) * (SUN.elev < 0.2 ? 1.3 : 1));
    // on the graphics card the particles go up in one buffer (gpuInput)
    if (!GPU.on) this.fx.draw(ctx);
    // birds over the field on a fair day, crossing only a view that has been quiet for a while
    if (GFX.high && !g.isNight() && (g.weather.kind === 'clear' || g.weather.kind === 'fog')) {
      const cyc = birdCycle(now);
      if (cyc !== this.birdAt) {
        this.birdAt = cyc;
        this.birdOk = birdsMayCross(this.calm, this.vx0, this.vy0, this.vx1, this.vy1, g.gameTime);
      }
      if (this.birdOk) drawBirds(ctx, this.vx0, this.vy0, this.vx1 - this.vx0, this.vy1 - this.vy0, now, g.effects);
    }
    count('particles', this.fx.size);
    end('particles');
  }

  /** the selected entities: ring, health, shells, ranges, routes, waypoints, links, postures, fire missions */
  private drawSelection(ctx: Ctx, g: Game, v: View, now: number) {
    const PL = v.team;
    for (const e of v.selection) {
      if (e.dead) continue;
      const r = (e.isUnit ? drawR(e.def) : e.r) + 5;
      const sp = e.isUnit ? parallaxOf(e, v) : { x: e.x, y: e.y };
      // a faint ring and four brackets in the side's colour, turning slowly
      const accent = e.team >= 0 ? TEAMS[e.team].stroke : '#ffffff';
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
      ctx.stroke();
      const spin = now / 1800;
      for (const [w, col] of [
        [4.5, 'rgba(8,10,6,0.75)'],
        [2.2, accent],
      ] as [number, string][]) {
        ctx.lineWidth = w;
        ctx.strokeStyle = col;
        ctx.beginPath();
        for (let q = 0; q < 4; q++) {
          const a0 = spin + (q * Math.PI) / 2 - 0.3;
          ctx.moveTo(sp.x + Math.cos(a0) * (r + 2), sp.y + Math.sin(a0) * (r + 2));
          ctx.arc(sp.x, sp.y, r + 2, a0, a0 + 0.6);
        }
        ctx.stroke();
      }
      if (e.isUnit) hpBar(ctx, sp.x - 12, sp.y - r - 8, 24, e.hp / e.def.hp);
      if (e.isUnit && (e.def.ammo || e.def.bombs)) {
        const max = e.def.ammo || e.def.bombs!,
          n = e.def.bombs ? (e.bombs ?? e.def.bombs) : e.ammo || 0;
        for (let i = 0; i < max; i++) {
          ctx.fillStyle = i < n ? '#f5e9c8' : 'rgba(0,0,0,0.5)';
          ctx.fillRect(e.x - max * 1.5 + i * 3, e.y + r + 3, 2, 3);
        }
      }
      const rng = e.isUnit ? g.rangeOf(e) : e.def.range || 0;
      const jam = e.def.jam || 0;
      if (rng > 100 || jam) {
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.setLineDash([4, 6]);
        if (rng > 100) {
          ctx.beginPath();
          ctx.arc(e.x, e.y, rng, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (e.isUnit && e.def.minRange) {
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.def.minRange, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (jam) {
          ctx.strokeStyle = 'rgba(196,139,224,0.6)';
          ctx.beginPath();
          ctx.arc(e.x, e.y, jam, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }
    }
    for (const e of v.selection) {
      if (!e.isUnit || e.dead) continue;
      drawRoute(ctx, e, OWN_ROUTE);
      drawStanding(ctx, e);
      if (e.def.operated && e.operator && !e.operator.dead) {
        ctx.strokeStyle = 'rgba(159,214,232,0.5)';
        ctx.setLineDash([3, 6]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.operator.x, e.operator.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // postures with a radius: an FPV in ambush, an interceptor guarding its post
      if (e.ambushed) {
        const pulse = 0.5 + 0.5 * Math.sin(now / 500);
        dashedCircle(ctx, e.x, e.y, PILOT.ambushReach, [5, 7], 'rgba(198,228,139,' + (0.3 + 0.3 * pulse) + ')');
      }
      if (e.mode === 'guard' && e.post) {
        dashedCircle(ctx, e.post.x, e.post.y, PILOT.guardReach, [5, 7], 'rgba(159,214,232,0.45)');
      }
      if (e.scoot) {
        ctx.strokeStyle = 'rgba(240,138,93,0.7)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.scoot.x, e.scoot.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // a squad's control range and the drones it is flying
      if (e.def.operator && g.needsOperator(UNITS.fpv, PL)) {
        ctx.strokeStyle = 'rgba(159,214,232,0.35)';
        ctx.setLineDash([4, 8]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(e.x, e.y, 650 + (g.upgrades[PL].relay ? 400 : 0), 0, Math.PI * 2);
        ctx.stroke();
        for (const dr of e.drones || [])
          if (!dr.dead) {
            ctx.setLineDash([3, 6]);
            ctx.beginPath();
            ctx.moveTo(e.x, e.y);
            ctx.lineTo(dr.x, dr.y);
            ctx.stroke();
          }
        ctx.setLineDash([]);
      }
    }
    // a gun's fire mission: the beaten zone, wider when nobody is watching it
    for (const e of v.selection)
      if (e.isUnit && !e.dead && e.order.kind === 'bombard') {
        ctx.strokeStyle = 'rgba(255,107,107,0.8)';
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(
          e.order.x,
          e.order.y,
          (e.def.splash || 30) * (g.inVision(PL, e.order.x, e.order.y) ? 1 : 2.4),
          0,
          Math.PI * 2
        );
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(e.order.x - 10, e.order.y);
        ctx.lineTo(e.order.x + 10, e.order.y);
        ctx.moveTo(e.order.x, e.order.y - 10);
        ctx.lineTo(e.order.x, e.order.y + 10);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.order.x, e.order.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
  }

  /** the cursor while an attack-move or a fire mission is being placed, and a level's objective marker */
  private drawCursorModes(ctx: Ctx, v: View, now: number) {
    if (v.amoveMode && v.mouse.inside) {
      const w = toWorld(v, v.mouse.x, v.mouse.y);
      ctx.strokeStyle = '#ff9a80';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(w.x, w.y, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w.x - 20, w.y);
      ctx.lineTo(w.x + 20, w.y);
      ctx.moveTo(w.x, w.y - 20);
      ctx.lineTo(w.x, w.y + 20);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (v.mineMode && v.mouse.inside) {
      const w = toWorld(v, v.mouse.x, v.mouse.y);
      dashedCircle(ctx, w.x, w.y, STRUCTS.minefield.r, [3, 4], 'rgba(255,170,90,0.9)');
    }
    if (v.smokeMode && v.mouse.inside) {
      const w = toWorld(v, v.mouse.x, v.mouse.y);
      dashedCircle(ctx, w.x, w.y, SMOKE.r, [6, 6], 'rgba(220,220,220,0.8)');
    }
    if (v.bombardMode && v.mouse.inside) {
      const w = toWorld(v, v.mouse.x, v.mouse.y);
      ctx.strokeStyle = '#ff6b6b';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(w.x, w.y, 40, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (v.marker) {
      const m = v.marker,
        pulse = 0.5 + 0.5 * Math.sin(now / 300);
      dashedCircle(ctx, m.x, m.y, m.r + pulse * 10, [10, 8], 'rgba(255,214,10,' + (0.4 + 0.5 * pulse) + ')', 3);
    }
  }

  /** marks over units: swarm rings, posture tags, batteries, enemy pilots, morale, health */
  private drawUnitMarks(ctx: Ctx, g: Game, v: View) {
    const PL = v.team,
      EN = 1 - PL;
    for (const sw of g.swarms) {
      if (sw.team !== PL) continue;
      const ms = sw.members.filter(m => !m.dead);
      if (ms.length < 2) continue;
      const cx = ms.reduce((a, u) => a + u.x, 0) / ms.length,
        cy = ms.reduce((a, u) => a + u.y, 0) / ms.length;
      const rr = Math.max(...ms.map(m => Math.hypot(m.x - cx, m.y - cy))) + 16;
      dashedCircle(ctx, cx, cy, rr, [4, 6], 'rgba(58,134,255,0.55)');
      ctx.fillStyle = 'rgba(232,228,212,0.85)';
      ctx.font = '11px Barlow, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('swarm ' + ms.length, cx, cy - rr - 4);
    }
    for (const u of g.units) if (u.team === PL && !u.dead && u.mode) drawModeTag(ctx, u, v);
    // battery on every own drone in the air: green, amber under 40%, red under 15%
    for (const u of g.units)
      if (
        u.team === PL &&
        !u.dead &&
        u.def.endurance &&
        !u.landed &&
        !u.grounded &&
        !u.ambushed &&
        u.batt !== undefined
      ) {
        const k = clamp(u.batt / u.def.endurance, 0, 1),
          sp = parallaxOf(u, v);
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(sp.x - 8, sp.y + drawR(u.def) + 4, 16, 3);
        ctx.fillStyle = k < 0.15 ? '#e04040' : k < 0.4 ? '#e0a030' : '#7fd1b9';
        ctx.fillRect(sp.x - 8, sp.y + drawR(u.def) + 4, 16 * k, 3);
      }
    // spotted enemy squads that are flying drones wear a link mark: kill the pilots, ground the drones
    for (const u of g.units)
      if (u.team === EN && !u.dead && u.seenBy[PL] && u.def.operator && g.droneCount(u) > 0) {
        const r = drawR(u.def);
        ctx.save();
        ctx.translate(u.x, u.y - r - 12);
        ctx.strokeStyle = '#ff8a80';
        ctx.fillStyle = '#ff8a80';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, 6);
        ctx.lineTo(0, -2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -2, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, -2, 5, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -2, 8, Math.PI * 1.2, Math.PI * 1.8);
        ctx.stroke();
        ctx.font = '600 9px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('x' + g.droneCount(u), 10, 0);
        ctx.restore();
      }
    for (const u of g.units)
      if (u.team === PL && u.def.morale && u.morale !== undefined) {
        ctx.fillStyle = '#000';
        ctx.fillRect(u.x - 10, u.y - drawR(u.def) - 4, 20, 3);
        ctx.fillStyle = u.morale < 30 ? '#e04040' : '#ffd60a';
        ctx.fillRect(u.x - 10, u.y - u.def.r - 4, (20 * u.morale) / 100, 3);
      }
    for (const u of g.units)
      if (u.team === PL && u.hp < u.def.hp && !v.selection.includes(u)) {
        const sp = parallaxOf(u, v);
        hpBar(ctx, sp.x - 10, sp.y - drawR(u.def) - 9, 20, u.hp / u.def.hp);
      }
    for (const u of g.units)
      if (u.team === EN && u.seenBy[PL] && u.hp < u.def.hp) {
        const sp = parallaxOf(u, v);
        hpBar(ctx, sp.x - 10, sp.y - drawR(u.def) - 9, 20, u.hp / u.def.hp);
      }
  }

  /** standing rings: own jammers and hospitals, relay bubbles, and the kill zone under enemy drones */
  private drawRadii(ctx: Ctx, g: Game, v: View) {
    const PL = v.team,
      EN = 1 - PL;
    for (const s of g.structs)
      if (s.team === PL && s.def.jam && s.build >= 1) {
        ctx.strokeStyle = 'rgba(196,139,224,0.35)';
        ctx.setLineDash([3, 7]);
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.def.jam, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    for (const st of g.structs)
      if (!st.dead && st.def.heal && st.build >= 1 && (st.civ ? st.nation === PL : st.team === PL)) {
        ctx.strokeStyle = 'rgba(139,195,74,0.35)';
        ctx.setLineDash([3, 7]);
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.def.heal, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    for (const u of g.units)
      if (u.team === PL && u.def.jam) {
        ctx.strokeStyle = 'rgba(196,139,224,0.3)';
        ctx.setLineDash([3, 7]);
        ctx.beginPath();
        ctx.arc(u.x, u.y, u.def.jam, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    // relay carriers: the control bubble they project for the squads' drones
    for (const u of g.units)
      if (u.team === PL && !u.dead && u.def.relay)
        dashedCircle(
          ctx,
          u.x,
          u.y,
          u.def.relay,
          [4, 8],
          v.selection.includes(u) ? 'rgba(159,214,232,0.6)' : 'rgba(159,214,232,0.28)'
        );
    // the kill zone: a red ring under every armed enemy drone you can see, as far as it can see
    for (const u of g.units)
      if (u.team === EN && !u.dead && u.seenBy[PL] && g.isKillZoneDrone(u)) {
        const rr = g.visionR(u);
        ctx.strokeStyle = 'rgba(255,90,90,0.28)';
        ctx.fillStyle = 'rgba(255,90,90,0.05)';
        ctx.setLineDash([6, 8]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(u.x, u.y, rr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
      }
  }

  /** the building under the cursor while placing: where building is allowed, its radii, and why it cannot go here */
  private drawPlacementGhost(ctx: Ctx, g: Game, v: View) {
    const PL = v.team;
    const w = toWorld(v, v.mouse.x, v.mouse.y),
      resolved = g.resolveBuild(v.placing!, w.x, w.y),
      // site works away from any site: show it as a derrick to place
      def = STRUCTS[resolved === 'siteWorks' ? 'derrick' : resolved];
    const hq = g.hq(PL);
    if (hq) dashedCircle(ctx, hq.x, hq.y, BUILD_RADIUS, [6, 8], 'rgba(255,214,10,0.35)', 1);
    for (const d of g.depots)
      if (d.owner === PL) dashedCircle(ctx, d.x, d.y, TOWN_BUILD_RADIUS, [6, 8], 'rgba(255,214,10,0.35)', 1);
    if (def.netR) dashedCircle(ctx, w.x, w.y, def.netR, [4, 6], '#e6e2cd', 1);
    if (def.heal) dashedCircle(ctx, w.x, w.y, def.heal, [4, 6], '#8bc34a', 1);
    if (def.pylon || def.power)
      dashedCircle(ctx, w.x, w.y, (def.pylon ? POWER.pylonR : POWER.linkR) + def.r, [4, 6], 'rgba(255,214,10,0.6)', 1);
    const err = g.placementError(PL, v.placing!, w.x, w.y);
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = err ? '#c1121f' : '#3a86ff';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w.x, w.y, def.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (def.jam) dashedCircle(ctx, w.x, w.y, def.jam, [4, 6], '#c48be0', 2);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff';
    ctx.font = '12px Barlow, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(err || def.label, w.x, w.y + def.r + 16);
  }

  /** north arrow, ten-kilometre bar, zoom, and the map tiles' attribution */
  private drawScaleBar(ctx: Ctx, g: Game, v: View, cam: Cam) {
    ctx.save();
    ctx.font = '600 13px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(232,228,212,0.9)';
    ctx.strokeStyle = 'rgba(232,228,212,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(26, 46);
    ctx.lineTo(26, 22);
    ctx.moveTo(19, 30);
    ctx.lineTo(26, 22);
    ctx.lineTo(33, 30);
    ctx.stroke();
    ctx.fillText('N', 26, 56);
    const bar = 10 * g.map.pxPerKm * cam.z;
    ctx.beginPath();
    ctx.moveTo(52, 44);
    ctx.lineTo(52 + bar, 44);
    ctx.moveTo(52, 39);
    ctx.lineTo(52, 49);
    ctx.moveTo(52 + bar, 39);
    ctx.lineTo(52 + bar, 49);
    ctx.stroke();
    ctx.fillText('10 km', 52 + bar / 2, 56);
    ctx.textAlign = 'left';
    ctx.fillText('zoom ' + (cam.z / ZOOM.base).toFixed(1) + 'x', 52 + bar + 14, 44);
    if (this.tc.basemap) {
      ctx.font = '11px Barlow, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(232,228,212,0.85)';
      ctx.fillText(
        this.tc.attrib() +
          (this.tc.basemapTiles < this.tc.basemapTotal
            ? ' (' + this.tc.basemapTiles + '/' + this.tc.basemapTotal + ' tiles)'
            : ''),
        10,
        v.vh - 8
      );
    }
    ctx.restore();
  }

  /** the box being dragged to select */
  private drawDragBox(ctx: Ctx, v: View, cam: Cam) {
    const d = v.drag!;
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    const x = (Math.min(d.x0, d.x1) - cam.x) * cam.z,
      y = (Math.min(d.y0, d.y1) - cam.y) * cam.z;
    ctx.fillRect(x, y, Math.abs(d.x1 - d.x0) * cam.z, Math.abs(d.y1 - d.y0) * cam.z);
    ctx.strokeRect(x, y, Math.abs(d.x1 - d.x0) * cam.z, Math.abs(d.y1 - d.y0) * cam.z);
  }

  /** client-only weather and night overlays in screen space */
  private drawWeather(ctx: Ctx, g: Game, v: View, now: number) {
    const { vw, vh, dpr } = v,
      k = g.weather.kind,
      high = GFX.high;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const p = (g.gameTime + g.dayOffset) % DAY_CYCLE;
    if (g.isNight()) this.drawNight(ctx, g, v, now);
    else {
      // dusk warms the light in the last minute before night; dawn is cool for the first forty seconds
      const dusk = p > NIGHT_FROM - 60 ? (p - (NIGHT_FROM - 60)) / 60 : 0,
        dawn = p < 40 ? 1 - p / 40 : 0;
      if (dusk > 0 || dawn > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'soft-light';
        ctx.fillStyle =
          dusk > 0
            ? 'rgba(255,128,48,' + (0.55 * dusk).toFixed(3) + ')'
            : 'rgba(130,160,255,' + (0.5 * dawn).toFixed(3) + ')';
        ctx.fillRect(0, 0, vw, vh);
        ctx.restore();
      }
      // cloud shadows sliding over the ground on a clear day, and dust drifting in the wind
      if (k === 'clear' && high) {
        this.drawBlots(ctx, v, now, 'cloud', 0.1 + 0.16 * cloudCover(g.gameTime), 0.006);
        drawDrift(ctx, vw, vh, now);
      }
    }
    // the weather in the air, as strongly as the player wants it drawn (GZ-61)
    const show = WEATHER_SHOW.amount;
    ctx.globalAlpha = show;
    if (show <= 0.01) {
      // drawn off: the field as on a clear day
    } else if (k === 'fog') {
      ctx.fillStyle = 'rgba(214,218,205,0.34)';
      ctx.fillRect(0, 0, vw, vh);
      if (high) this.drawBlots(ctx, v, now, 'fog', 0.45 * show, 0.01);
      else {
        ctx.fillStyle = 'rgba(214,218,205,0.1)';
        ctx.fillRect(0, 0, vw, vh);
      }
    } else if (k === 'rain') {
      ctx.fillStyle = 'rgba(40,52,64,0.18)';
      ctx.fillRect(0, 0, vw, vh);
      // three layers of rain: faint and short far away, long and bright close up
      const layers = high
        ? [
            [80, 9, 0.5, 0.18, 1],
            [55, 15, 0.75, 0.28, 1],
            [30, 24, 1.1, 0.42, 1.4],
          ]
        : [[90, 14, 0.75, 0.32, 1]];
      for (const [n, len, speed, alpha, width] of layers) {
        ctx.strokeStyle = 'rgba(200,220,240,' + alpha + ')';
        ctx.lineWidth = width;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const x = ((i * 97 + this.rainSeed + len * 13) % (vw + 40)) - 20,
            y = ((i * 53 + (now * speed) / 2 + len * 31 * (i % 3)) % (vh + 40)) - 20;
          ctx.moveTo(x, y);
          ctx.lineTo(x - len * 0.22, y + len);
        }
        ctx.stroke();
      }
      if (high) {
        // drops landing
        ctx.strokeStyle = 'rgba(210,226,240,0.3)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 16; i++) {
          const ph = (now / 600 + i * 0.37) % 1,
            x = (i * 211 + 37) % vw,
            y = (i * 137 + 91) % vh;
          ctx.globalAlpha = (1 - ph) * show;
          ctx.beginPath();
          ctx.ellipse(x, y, 2 + ph * 7, 1 + ph * 3, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    } else if (k === 'snow') {
      ctx.fillStyle = 'rgba(230,236,240,0.2)';
      ctx.fillRect(0, 0, vw, vh);
      const layers = high
        ? [
            [80, 0.8, 0.018, 0.55, 10],
            [50, 1.4, 0.028, 0.75, 18],
            [25, 2.3, 0.045, 0.9, 28],
          ]
        : [[70, 1.3, 0.025, 0.8, 20]];
      for (const [n, size, speed, alpha, sway] of layers) {
        ctx.fillStyle = 'rgba(255,255,255,' + alpha + ')';
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const x = (((i * 131 + size * 97 + Math.sin(now / 1100 + i) * sway + now * speed * 0.35) % vw) + vw) % vw,
            y = (i * 71 + size * 53 + now * speed) % vh;
          ctx.moveTo(x + size, y);
          ctx.arc(x, y, size, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** soft blots of noise laid over the view, fixed to the map and drifting slowly: fog banks or cloud shadows */
  private drawBlots(ctx: Ctx, v: View, now: number, kind: 'fog' | 'cloud', alpha: number, drift: number) {
    this.blots ||= {
      fog: ctx.createPattern(noiseBlots(160, 4, 71, [226, 230, 222], 0.3), 'repeat')!,
      cloud: ctx.createPattern(noiseBlots(160, 3, 83, [12, 16, 24], 0.5), 'repeat')!,
    };
    const pat = this.blots[kind],
      z = v.cam.z,
      scale = (kind === 'fog' ? 5 : 9) * z;
    pat.setTransform(
      new DOMMatrix().translate(-v.cam.x * z + now * drift * z * 10, -v.cam.y * z + now * drift * z * 4).scale(scale)
    );
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, v.vw, v.vh);
    ctx.restore();
  }

  /** night: darkness over the view, with light where fires burn, guns fire, buildings stand and vehicles drive */
  private drawNight(ctx: Ctx, g: Game, v: View, now: number) {
    const { vw, vh, dpr, cam } = v;
    if (!GFX.high) {
      ctx.fillStyle = 'rgba(8,12,34,0.34)';
      ctx.fillRect(0, 0, vw, vh);
      return;
    }
    const d = this.dctx,
      z = cam.z,
      PL = v.team;
    d.setTransform(dpr, 0, 0, dpr, 0, 0);
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, vw, vh);
    d.fillStyle = 'rgba(4,8,26,0.6)';
    d.fillRect(0, 0, vw, vh);
    const lights: { x: number; y: number; r: number; a: number }[] = [];
    this.fx.lights(lights);
    for (const e of g.effects) {
      if (e.kind === 'boom' && e.r !== 0) lights.push({ x: e.x, y: e.y, r: (e.r || 20) * 3.5, a: 1 - e.t / e.dur });
      else if (e.kind === 'tracer') lights.push({ x: e.x, y: e.y, r: 28, a: 0.8 * (1 - e.t / e.dur) });
    }
    for (const w of g.wrecks)
      if (wreckBurning(g, w)) lights.push({ x: w.x, y: w.y, r: 46 + Math.sin(now / 120 + w.x) * 4, a: 0.7 });
    for (const s of g.structs)
      if (!s.dead && s.build >= 1 && !s.def.trench && !s.def.mine && (s.team === PL || s.civ || s.known[PL]))
        lights.push({ x: s.x, y: s.y, r: s.r + 22, a: 0.45 });
    for (const u of g.units)
      if (
        !u.dead &&
        !u.def.air &&
        !u.def.troop &&
        !u.aboard &&
        (u.team === PL || u.seenBy[PL]) &&
        u.order.kind === 'move'
      )
        lights.push({ x: u.x + Math.cos(u.angle) * 16, y: u.y + Math.sin(u.angle) * 16, r: 30, a: 0.55 });
    this.windows(g, (x, y) => lights.push({ x, y, r: 13, a: 0.5 }));
    for (const f of this.flareNow) if (f.bright > 0) lights.push({ x: f.x, y: f.y, r: FLARE.radius, a: f.bright });
    d.globalCompositeOperation = 'destination-out';
    let n = 0;
    for (const L of lights) {
      if (n++ > 160) break;
      const x = (L.x - cam.x) * z,
        y = (L.y - cam.y) * z,
        r = L.r * z;
      if (x + r < 0 || y + r < 0 || x - r > vw || y - r > vh || L.a <= 0) continue;
      const gr = d.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(0,0,0,' + Math.min(1, L.a).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = gr;
      d.beginPath();
      d.arc(x, y, r, 0, Math.PI * 2);
      d.fill();
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.dark, 0, 0);
    ctx.restore();
    // a vignette closes in the edges of the view
    const vg = ctx.createRadialGradient(
      vw / 2,
      vh / 2,
      Math.min(vw, vh) * 0.35,
      vw / 2,
      vh / 2,
      Math.max(vw, vh) * 0.75
    );
    vg.addColorStop(0, 'rgba(0,0,12,0)');
    vg.addColorStop(1, 'rgba(0,0,12,0.45)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, vw, vh);
  }

  /** wet low ground: a brown band along the rivers and shores while rain has turned it to mud */
  private drawMud(ctx: Ctx, g: Game) {
    if (g.mud < MUD.soft) return;
    const t = g.terrain;
    ctx.save();
    ctx.strokeStyle = 'rgba(92,70,44,' + (0.3 * g.mud).toFixed(3) + ')';
    ctx.lineWidth = MUD.lowR * 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const [a, b] of t.waterSegs) {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    for (const poly of t.waterPolys) {
      ctx.moveTo(poly[0].x, poly[0].y);
      for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
      ctx.closePath();
    }
    ctx.stroke();
    ctx.restore();
  }

  /** snow lying on the ground, whiter the deeper it is, and the vehicle tracks in it that the player's side has seen */
  private drawSnow(ctx: Ctx, g: Game, v: View) {
    if (g.snow <= 0.2) return;
    // on the graphics card the snow lies in drifts in the ground shader; here a white veil over the view
    if (!GPU.on) {
      ctx.fillStyle = 'rgba(236,241,246,' + (0.66 * Math.min(1, g.snow / 18)).toFixed(3) + ')';
      ctx.fillRect(this.vx0, this.vy0, this.vx1 - this.vx0, this.vy1 - this.vy0);
    }
    if (!g.tracks.length) return;
    const { cam, vw, vh } = v,
      PL = v.team;
    const x0 = cam.x - 20,
      y0 = cam.y - 20,
      x1 = cam.x + vw / cam.z + 20,
      y1 = cam.y + vh / cam.z + 20;
    // four strengths of line, so that a thousand ruts are four strokes: a track fades as fresh snow fills it
    const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    for (const t of g.tracks) {
      if (!t.seen[PL]) continue;
      if (
        Math.max(t.x0, t.x1) < x0 ||
        Math.min(t.x0, t.x1) > x1 ||
        Math.max(t.y0, t.y1) < y0 ||
        Math.min(t.y0, t.y1) > y1
      )
        continue;
      const fresh = 1 - (g.snowFallen - t.at) / SNOW.cover;
      const p = paths[Math.max(0, Math.min(3, Math.floor(fresh * 4)))];
      const dx = t.x1 - t.x0,
        dy = t.y1 - t.y0,
        len = Math.hypot(dx, dy) || 1,
        nx = (-dy / len) * t.gauge,
        ny = (dx / len) * t.gauge;
      p.moveTo(t.x0 + nx, t.y0 + ny);
      p.lineTo(t.x1 + nx, t.y1 + ny);
      p.moveTo(t.x0 - nx, t.y0 - ny);
      p.lineTo(t.x1 - nx, t.y1 - ny);
    }
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    paths.forEach((p, i) => {
      ctx.strokeStyle = 'rgba(74,72,64,' + (0.2 + 0.18 * i).toFixed(2) + ')';
      ctx.stroke(p);
    });
  }

  /** close in, the baked ground is stretched: lay a sharp grain over it, in screen space, moving with the map */
  private grain: CanvasPattern | null = null;
  private drawCloseGrain(ctx: Ctx, v: View) {
    const z = v.cam.z;
    if (z <= 1.3 || !GFX.high) return;
    ctx.save();
    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    this.grain ||= ctx.createPattern(fineGrain(), 'repeat');
    if (this.grain) {
      this.grain.setTransform(new DOMMatrix().translate(-v.cam.x * z, -v.cam.y * z));
      ctx.globalCompositeOperation = 'soft-light';
      ctx.globalAlpha = 0.38 * Math.min(1, (z - 1.3) / 0.8);
      ctx.fillStyle = this.grain;
      ctx.fillRect(0, 0, v.vw, v.vh);
    }
    ctx.restore();
  }

  /** fog of war: the land goes dark except inside the player's vision circles */
  private drawFog(ctx: Ctx, g: Game, v: View) {
    const { cam, vw, vh, dpr } = v,
      fctx = this.fctx;
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fctx.globalCompositeOperation = 'source-over';
    fctx.clearRect(0, 0, vw, vh);
    // unseen ground goes cool and grey, not only dark
    fctx.fillStyle = 'rgba(16,22,30,0.6)';
    fctx.fillRect(0, 0, vw, Math.min(vh, (H_LAND - cam.y) * cam.z));
    fctx.globalCompositeOperation = 'destination-out';
    const z = cam.z;
    for (const vs of g.vision[v.team]) {
      const x = (vs.x - cam.x) * z,
        y = (vs.y - cam.y) * z,
        r = vs.r * z;
      if (x + r < 0 || y + r < 0 || x - r > vw || y - r > vh) continue;
      const gr = fctx.createRadialGradient(x, y, r * 0.72, x, y, r);
      gr.addColorStop(0, 'rgba(0,0,0,1)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      fctx.fillStyle = gr;
      fctx.beginPath();
      fctx.arc(x, y, r, 0, Math.PI * 2);
      fctx.fill();
    }
    // inside the circles, the ground a hill hides from every eye stays dark
    this.shadows.update(g, v.team, performance.now());
    this.shadows.draw(fctx, -cam.x * z, -cam.y * z, z, z);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.fog, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ================================================================== the minimap
  renderMinimap(mmctx: Ctx, g: Game, v: View) {
    const PL = v.team;
    mmctx.setTransform(1, 0, 0, 1, 0, 0);
    mmctx.drawImage(this.tc.mm, 0, 0);
    const sx = MM_W / W,
      sy = MM_H / H;
    mmctx.fillStyle = 'rgba(0,0,0,0.3)';
    mmctx.fillRect(0, 0, MM_W, MM_H);
    for (const d of g.depots) {
      mmctx.fillStyle = d.owner === UA ? TEAMS[UA].color : d.owner === RU ? TEAMS[RU].color : '#c8c4b0';
      mmctx.fillRect(d.x * sx - 3, d.y * sy - 3, 6, 6);
      // Front mode: a town cut off from its headquarters gets an amber ring
      if (d.cut) {
        mmctx.strokeStyle = '#e0a030';
        mmctx.lineWidth = 1.5;
        mmctx.strokeRect(d.x * sx - 5, d.y * sy - 5, 10, 10);
      }
    }
    for (const rs of g.resources) {
      mmctx.fillStyle =
        rs.burnT > 0 ? '#e0552b' : rs.owner === UA ? TEAMS[UA].color : rs.owner === RU ? TEAMS[RU].color : '#c8c4b0';
      mmctx.beginPath();
      mmctx.arc(rs.x * sx, rs.y * sy, 3, 0, Math.PI * 2);
      mmctx.fill();
    }
    for (const s of g.structs) {
      if (s.team >= 0 && s.team !== PL && !s.known[PL]) continue;
      if (s.def.mine) {
        // a minefield: a small hollow mark, not a building block
        mmctx.strokeStyle = '#ffaa5a';
        mmctx.lineWidth = 1;
        mmctx.strokeRect(s.x * sx - 1.5, s.y * sy - 1.5, 3, 3);
        continue;
      }
      mmctx.fillStyle = s.civ ? '#e8e2cc' : TEAMS[s.team].color;
      mmctx.fillRect(s.x * sx - 2, s.y * sy - 2, s.civ ? 3 : 5, s.civ ? 3 : 5);
    }
    for (const gh of g.ghosts[PL]) {
      mmctx.strokeStyle = TEAMS[gh.team].color;
      mmctx.lineWidth = 1;
      mmctx.strokeRect(gh.x * sx - 2, gh.y * sy - 2, 4, 4);
    }
    for (const u of g.units)
      if ((u.seenBy[PL] || u.team === PL) && !u.aboard && !u.away && !u.inside) {
        // what the teammate has selected shows in their colour
        const mates = v.seat >= 0 && u.team === PL && u.heldBy !== undefined && u.heldBy !== v.seat;
        mmctx.fillStyle = mates ? MATE_COLOR : u.team === UA ? '#9cc4ff' : u.team < 0 ? '#e8e2cc' : '#ff7a7a';
        mmctx.fillRect(u.x * sx - 1, u.y * sy - 1, 2, 2);
      }
    const f = this.mmFogCtx;
    f.globalCompositeOperation = 'source-over';
    f.clearRect(0, 0, MM_W, MM_H);
    f.fillStyle = 'rgba(4,6,3,0.62)';
    f.fillRect(0, 0, MM_W, H_LAND * sy);
    f.globalCompositeOperation = 'destination-out';
    for (const vs of g.vision[PL]) {
      f.beginPath();
      f.arc(vs.x * sx, vs.y * sy, Math.max(2, vs.r * sx), 0, Math.PI * 2);
      f.fill();
    }
    this.shadows.update(g, PL, performance.now());
    this.shadows.draw(f, 0, 0, sx, sy);
    mmctx.drawImage(this.mmFog, 0, 0);
    // enemy columns announced to you: an arrow from where they set out to where they are going
    for (const inc of g.incoming) {
      if (inc.team !== PL) continue;
      const age = g.gameTime - inc.at;
      if (age > 25) continue;
      const k = Math.min(1, age / 4),
        x0 = inc.fx * sx,
        y0 = inc.fy * sy,
        x1 = inc.x * sx,
        y1 = inc.y * sy,
        hx = x0 + (x1 - x0) * k,
        hy = y0 + (y1 - y0) * k;
      mmctx.strokeStyle = 'rgba(255,107,107,0.85)';
      mmctx.fillStyle = 'rgba(255,107,107,0.85)';
      mmctx.lineWidth = 2;
      mmctx.setLineDash([3, 3]);
      mmctx.beginPath();
      mmctx.moveTo(x0, y0);
      mmctx.lineTo(hx, hy);
      mmctx.stroke();
      mmctx.setLineDash([]);
      const ang = Math.atan2(y1 - y0, x1 - x0);
      mmctx.save();
      mmctx.translate(hx, hy);
      mmctx.rotate(ang);
      mmctx.beginPath();
      mmctx.moveTo(6, 0);
      mmctx.lineTo(-4, -4);
      mmctx.lineTo(-4, 4);
      mmctx.closePath();
      mmctx.fill();
      mmctx.restore();
    }
    // pings: things that just happened to your side, fading over twelve seconds
    for (const a of g.alerts) {
      if (a.team !== PL) continue;
      const age = g.gameTime - a.at;
      if (age > 12) continue;
      const k = age / 12,
        pulse = 0.5 + 0.5 * Math.sin(age * 9);
      mmctx.strokeStyle = 'rgba(255,90,90,' + (0.9 - 0.7 * k) + ')';
      mmctx.lineWidth = 1.5;
      mmctx.beginPath();
      mmctx.arc(a.x * sx, a.y * sy, 4 + pulse * 3 + k * 4, 0, Math.PI * 2);
      mmctx.stroke();
    }
    for (const b of g.bridges)
      if (b.down) {
        mmctx.strokeStyle = '#ff6b6b';
        mmctx.lineWidth = 1.5;
        mmctx.beginPath();
        mmctx.moveTo(b.x * sx - 3, b.y * sy - 3);
        mmctx.lineTo(b.x * sx + 3, b.y * sy + 3);
        mmctx.moveTo(b.x * sx + 3, b.y * sy - 3);
        mmctx.lineTo(b.x * sx - 3, b.y * sy + 3);
        mmctx.stroke();
      }
    for (const s of g.smokes) {
      mmctx.fillStyle = 'rgba(214,214,206,0.45)';
      mmctx.beginPath();
      mmctx.arc(s.x * sx, s.y * sy, Math.max(2.5, s.r * sx), 0, Math.PI * 2);
      mmctx.fill();
    }
    drawPoisMinimap(mmctx, g, v, sx, sy);
    mmctx.strokeStyle = '#fff';
    mmctx.lineWidth = 1;
    mmctx.strokeRect(v.cam.x * sx + 0.5, v.cam.y * sy + 0.5, (v.vw / v.cam.z) * sx, (v.vh / v.cam.z) * sy);
  }
}
