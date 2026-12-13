// The graphics card path: a WebGL2 canvas under the 2D one composes each frame. The painted map is a texture lit
// by the sun; the 2D art of buildings and units (drawn by the existing code into an off-screen canvas) is laid over
// it; then particles, lights, the fog of war, the weather and the lens. The 2D canvas on top keeps the selection,
// orders and the HUD, and all the input. Drawing only: nothing here touches the simulation.
import { W, H, H_LAND } from '../../map';
import { WEATHER_SHOW, FAR_GROUND } from '../quality';
import type { Terrain } from '../../terrain';
import type { TerrainCanvas } from '../../terrainCanvas';
import { scorch as paintScorch, fell as paintFell, poly, drawPipelines, SCORCH_REACH } from '../../terrainCanvas';
import { drawHills, drawLowGround } from '../relief';
import { bakeMasks, bakeFields } from './masks';
import { program, texture, target, dropTarget, bindTarget, bindTex } from './gl';
import type { GL, Program, Target } from './gl';
import {
  FULL_VS,
  GROUND_FS,
  WORLD_FS,
  DISC_VS,
  LIGHT_FS,
  VISION_FS,
  PART_VS,
  PART_FS,
  BLUR_FS,
  COPY_FS,
  RAYS_FS,
  FINAL_FS,
  AIR_FS,
  FXAA_FS,
} from './shaders';
import type { Sun } from '../sun';
import type { CINEMA } from '../../cinema/director';

/** floats per particle and per disc in the instance buffers */
export const PART_STRIDE = 8;
export const DISC_STRIDE = 7;

/** what the renderer hands the graphics card each frame */
export interface GpuInput {
  cam: { x: number; y: number; z: number };
  vw: number;
  vh: number;
  time: number;
  sun: Sun;
  wet: number;
  rain: boolean;
  snow: number;
  /** 0 clear, 1 rain, 2 snow, 3 fog */
  weather: number;
  high: boolean;
  ultra: boolean;
  fogOn: boolean;
  vision: { x: number; y: number; r: number }[];
  hills: { cv: HTMLCanvasElement; any: boolean; version: number; size: [number, number] };
  lights: Float32Array;
  nLights: number;
  heat: Float32Array;
  nHeat: number;
  parts: Float32Array;
  /**
   * particles [0, nNormal) are laid over the scene, [nNormal, nNormal + nAdd) are added as light. The first nSmoke of
   * those laid over are the soft puffs (smoke, spray, smoke screens), drawn at half the screen's size (GZ-68)
   */
  nSmoke: number;
  nNormal: number;
  nAdd: number;
  shocks: Float32Array;
  nShock: number;
  hazes: Float32Array;
  nHaze: number;
  /** zoomed far out: detail smaller than a pixel is left out of the last pass (GZ-63) */
  far: boolean;
  shake: number;
  /** 0 plain, 1 thermal, 2 night vision */
  mode: number;
  noise: number;
  dive: number;
  pilot: boolean;
  wind: [number, number];
  drift: [number, number];
  /** the cinema's look: tilt-shift focus, grade, the cloud deck */
  cine: typeof CINEMA;
  /** light shafts through smoke, 0 to 1 */
  rays: number;
  /** a lightning flash, 0 to 1, and the way its light falls */
  flash: number;
  flashDir: [number, number];
  /** the brightest illumination flare in view: the ground under it and how bright */
  flare: [number, number, number];
  /** how much of a fair day's sky is cloud, 0 to 1 */
  cloudCover: number;
  /** Front mode: held towns and headquarters (x, y, side, weight per point), how many, and how strongly to show */
  terr: Float32Array;
  nTerr: number;
  front: number;
  /** the shape layer of units and buildings was drawn this frame (render/normals.ts) */
  normals: boolean;
}

export class GpuFrame {
  readonly canvas: HTMLCanvasElement;
  /** the 2D art of the world, laid over the ground each frame */
  readonly world: HTMLCanvasElement;
  readonly wctx: CanvasRenderingContext2D;
  /** the shape of units and buildings beside the art: normals and height, for lighting and shading (render/normals.ts) */
  readonly normal: HTMLCanvasElement;
  readonly nctx: CanvasRenderingContext2D;
  /** the shape layer's size as a share of the screen's: half on High, full on Ultra */
  nScale = 0.5;
  lost = false;
  /** passes to leave out, for measuring from the console: gz.renderer.gpu.skip.add('upload') */
  skip = new Set<string>();
  /** the graphics card's name, when the browser tells it */
  name = 'WebGL2';
  /** how long the card took over a recent frame, in ms, smoothed; NaN where the browser cannot time the card */
  gpuMs = NaN;
  private timer: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null = null;
  private queries: WebGLQuery[] = [];
  private gl: GL;
  private pr: Record<string, Program> = {};
  private vao: WebGLVertexArrayObject;
  private discVao: WebGLVertexArrayObject;
  private discBuf: WebGLBuffer;
  private partVao: WebGLVertexArrayObject;
  private partBuf: WebGLBuffer;
  private groundTex: WebGLTexture | null = null;
  private groundCv: HTMLCanvasElement | null = null;
  private groundScale = 1;
  /**
   * the map again at a third of its size, for far views (GZ-63): zoomed out, every screen pixel of the full map
   * reaches over several of its texels, scattered over a 130 MB picture, and the card spends the frame waiting on its
   * memory. The small copy holds the same ground in a twelfth of the room.
   */
  private farTex: WebGLTexture | null = null;
  private maskTex: WebGLTexture;
  private worldTex: WebGLTexture;
  private worldSize = [0, 0];
  private normTex: WebGLTexture;
  private normSize = [0, 0];
  private fieldTex: WebGLTexture;
  private hdr = false;
  private hillsTex: WebGLTexture;
  private hillsVersion = -1;
  private scene: Target | null = null;
  private light: Target | null = null;
  private fog: Target | null = null;
  private emit: Target | null = null;
  private bloomA: Target | null = null;
  private bloomB: Target | null = null;
  private heat: Target | null = null;
  /** the scene blurred, for the cinema's tilt-shift, and the light shafts */
  private dofA: Target | null = null;
  private dofB: Target | null = null;
  private rays: Target | null = null;
  /** the shadows the smoke throws, and the finished picture before the edges are smoothed */
  private shade: Target | null = null;
  /** the soft puffs of smoke, drawn at half the screen's size and laid over the scene in one pass (GZ-68) */
  private smoke: Target | null = null;
  private ldr: Target | null = null;
  /** the slow fields of the air at a quarter size (AIR_FS) */
  private air: Target | null = null;
  private size = [0, 0];
  private basemapKey = '';

  /** null when the browser has no WebGL2: the renderer then draws on the 2D canvas alone, as before */
  static create(under: HTMLCanvasElement, tc: TerrainCanvas, T: Terrain): GpuFrame | null {
    let cv: HTMLCanvasElement | null = null;
    try {
      cv = document.createElement('canvas');
      const gl = cv.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
      if (!gl) return null;
      return new GpuFrame(cv, gl, under, tc, T);
    } catch (e) {
      console.warn('Graphics card path unavailable, drawing on the 2D canvas', e);
      cv?.remove();
      return null;
    }
  }

  private constructor(
    cv: HTMLCanvasElement,
    gl: GL,
    under: HTMLCanvasElement,
    private tc: TerrainCanvas,
    private T: Terrain
  ) {
    this.canvas = cv;
    this.gl = gl;
    cv.id = 'gl';
    under.parentElement!.insertBefore(cv, under);
    cv.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      this.lost = true;
    });
    this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) this.name = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || 'WebGL2');
    this.world = document.createElement('canvas');
    this.wctx = this.world.getContext('2d', { alpha: true })!;
    this.normal = document.createElement('canvas');
    this.nctx = this.normal.getContext('2d', { alpha: true })!;
    const P = (fs: string, vs = FULL_VS) => program(gl, vs, fs);
    this.pr = {
      ground: P(GROUND_FS),
      world: P(WORLD_FS),
      light: P(LIGHT_FS, DISC_VS),
      vision: P(VISION_FS, DISC_VS),
      part: P(PART_FS, PART_VS),
      blur: P(BLUR_FS),
      copy: P(COPY_FS),
      rays: P(RAYS_FS),
      final: P(FINAL_FS),
      air: P(AIR_FS),
      fxaa: P(FXAA_FS),
    };
    this.vao = gl.createVertexArray()!;
    // instanced discs: x, y, r, a and a colour
    this.discVao = gl.createVertexArray()!;
    this.discBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.discVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.discBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, DISC_STRIDE * 4, 0);
    gl.vertexAttribDivisor(0, 1);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, DISC_STRIDE * 4, 16);
    gl.vertexAttribDivisor(1, 1);
    // instanced particles: x, y, size, alpha, kind, vx, vy, age
    this.partVao = gl.createVertexArray()!;
    this.partBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.partVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribDivisor(0, 1);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribDivisor(1, 1);
    gl.bindVertexArray(null);
    // the masks, as raw bytes (no premultiplying: the alpha is the roads)
    const m = bakeMasks(T);
    this.maskTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.maskTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, m.w, m.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, m.data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.worldTex = texture(gl, null, 1, 1);
    this.normTex = texture(gl, null, 1, 1);
    this.hillsTex = texture(gl, null, 1, 1);
    // the wheat and the grass, for the wind in the fields
    const fm = bakeFields(T, tc.map);
    this.fieldTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.fieldTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fm.w, fm.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, fm.data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.buildGround();
  }

  /** take the graphics card's canvas out of the page (after a lost context, or when the player turns it off) */
  remove() {
    this.canvas.remove();
  }

  // ------------------------------------------------------------------ the ground texture
  /**
   * the painted map with the hills baked in (they are drawn live on the 2D path), and the map tiles when they are
   * on; scaled down if the graphics card cannot hold a texture the map's size
   */
  private buildGround() {
    const gl = this.gl,
      max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
      k = Math.min(this.tc.res, max / W, max / H);
    const cv = (this.groundCv ||= document.createElement('canvas'));
    cv.width = Math.floor(W * k);
    cv.height = Math.floor(H * k);
    const c = cv.getContext('2d')!;
    c.setTransform(k, 0, 0, k, 0, 0);
    c.drawImage(this.tc.terrain, 0, 0, W, H);
    const tc = this.tc;
    if (tc.basemap && tc.basemapTiles > 0) {
      c.drawImage(tc.basemap, 0, 0, W, H_LAND);
      drawLowGround(c, this.T);
      poly(c, tc.map, tc.map.border, false);
      c.strokeStyle = 'rgba(193,18,31,0.85)';
      c.lineWidth = 3;
      c.setLineDash([10, 8]);
      c.stroke();
      c.setLineDash([]);
      drawPipelines(c, tc.map);
    }
    drawHills(c, this.T, 1);
    this.groundScale = k;
    if (this.groundTex) gl.deleteTexture(this.groundTex);
    // no mipmaps: rebuilding them for a 5000-pixel map on every crater stalls the frame; the shader smooths far views
    this.groundTex = texture(gl, cv, 1, 1, false);
    const fc = document.createElement('canvas');
    fc.width = Math.ceil(cv.width / FAR_GROUND);
    fc.height = Math.ceil(cv.height / FAR_GROUND);
    const fx = fc.getContext('2d')!;
    fx.imageSmoothingQuality = 'high';
    fx.drawImage(cv, 0, 0, fc.width * FAR_GROUND, fc.height * FAR_GROUND, 0, 0, fc.width, fc.height);
    if (this.farTex) gl.deleteTexture(this.farTex);
    this.farTex = texture(gl, fc, 1, 1, false);
    this.basemapKey = tc.basemapMode + ':' + tc.basemapTiles;
  }

  /** a crater stamped into the map: paint it into our copy too, and send up only that patch */
  scorch(x: number, y: number, r: number) {
    this.stamp(x, y, r, paintScorch);
  }
  /** a ploughed lane through the woods, the same way */
  fell(x: number, y: number, r: number, a = 0) {
    this.stamp(x, y, r, (c, x, y, r) => paintFell(c, x, y, r, a));
  }
  private stamp(
    x: number,
    y: number,
    r: number,
    paint: (c: CanvasRenderingContext2D, x: number, y: number, r: number) => void
  ) {
    const cv = this.groundCv;
    if (!cv || !this.groundTex) return;
    const k = this.groundScale,
      c = cv.getContext('2d')!;
    c.setTransform(k, 0, 0, k, 0, 0);
    paint(c, x, y, r);
    // the patch it touched, on whole texels of the far copy too
    const F = FAR_GROUND,
      pad = r * SCORCH_REACH + 4,
      x0 = Math.max(0, Math.floor(((x - pad) * k) / F) * F),
      y0 = Math.max(0, Math.floor(((y - pad) * k) / F) * F),
      x1 = Math.min(cv.width, Math.ceil(((x + pad) * k) / F) * F),
      y1 = Math.min(cv.height, Math.ceil(((y + pad) * k) / F) * F);
    if (x1 <= x0 || y1 <= y0) return;
    const patch = document.createElement('canvas');
    patch.width = x1 - x0;
    patch.height = y1 - y0;
    patch.getContext('2d')!.drawImage(cv, x0, y0, x1 - x0, y1 - y0, 0, 0, x1 - x0, y1 - y0);
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.groundTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, gl.RGBA, gl.UNSIGNED_BYTE, patch);
    if (!this.farTex) return;
    // and the far copy: that patch shrunk, never the map itself. Shrinking finely from the whole 130 MB map made the
    // browser build its smaller copies all over again, 80 to 120 ms on built-in graphics for every crater (GZ-66)
    const fp = document.createElement('canvas');
    fp.width = Math.ceil(patch.width / F);
    fp.height = Math.ceil(patch.height / F);
    const fx = fp.getContext('2d')!;
    fx.imageSmoothingQuality = 'high';
    fx.drawImage(patch, 0, 0, patch.width, patch.height, 0, 0, patch.width / F, patch.height / F);
    gl.bindTexture(gl.TEXTURE_2D, this.farTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x0 / F, y0 / F, gl.RGBA, gl.UNSIGNED_BYTE, fp);
  }

  // ------------------------------------------------------------------ sizes
  /** the shape layer's size, as a share of the screen's */
  setNormalScale(k: number) {
    if (k === this.nScale) return;
    this.nScale = k;
    this.normal.width = Math.max(1, Math.ceil(this.size[0] * k));
    this.normal.height = Math.max(1, Math.ceil(this.size[1] * k));
  }

  /** match the backing stores to the 2D canvas, in device pixels */
  resize(w: number, h: number) {
    if (this.size[0] === w && this.size[1] === h) return;
    this.size = [w, h];
    this.canvas.width = this.world.width = w;
    this.canvas.height = this.world.height = h;
    this.normal.width = Math.max(1, Math.ceil(w * this.nScale));
    this.normal.height = Math.max(1, Math.ceil(h * this.nScale));
    const gl = this.gl;
    for (const t of [
      this.scene,
      this.light,
      this.fog,
      this.emit,
      this.bloomA,
      this.bloomB,
      this.heat,
      this.dofA,
      this.dofB,
      this.rays,
      this.shade,
      this.smoke,
      this.ldr,
      this.air,
    ])
      dropTarget(gl, t);
    const half = (n: number) => Math.max(1, Math.ceil(n / 2)),
      quarter = (n: number) => Math.max(1, Math.ceil(n / 4));
    const float = !!gl.getExtension('EXT_color_buffer_float');
    // the scene keeps light brighter than white where the card can, so fire and flares roll off instead of clipping
    this.hdr = float;
    this.scene = target(gl, w, h, float);
    this.shade = target(gl, quarter(w), quarter(h));
    this.smoke = target(gl, half(w), half(h));
    this.ldr = target(gl, w, h);
    this.light = target(gl, half(w), half(h), float);
    this.fog = target(gl, quarter(w), quarter(h));
    this.emit = target(gl, half(w), half(h));
    this.bloomA = target(gl, quarter(w), quarter(h));
    this.bloomB = target(gl, quarter(w), quarter(h));
    this.heat = target(gl, half(w), half(h));
    this.dofA = target(gl, half(w), half(h));
    this.dofB = target(gl, half(w), half(h));
    this.rays = target(gl, quarter(w), quarter(h));
    this.air = target(gl, quarter(w), quarter(h), float);
  }

  // ------------------------------------------------------------------ the frame
  render(f: GpuInput) {
    const gl = this.gl;
    if (this.lost || gl.isContextLost()) {
      this.lost = true;
      return;
    }
    const tq = this.timer;
    if (!tq) return this.passes(f);
    // the card's time for the frame: its answer comes a frame or two later, so a few queries are in flight
    const disjoint = gl.getParameter(tq.GPU_DISJOINT_EXT);
    while (this.queries.length) {
      const q = this.queries[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      if (!disjoint) this.gpuMs = Number.isFinite(this.gpuMs) ? this.gpuMs * 0.8 + ms * 0.2 : ms;
      gl.deleteQuery(q);
      this.queries.shift();
    }
    const q = this.queries.length < 4 ? gl.createQuery() : null;
    if (q) gl.beginQuery(tq.TIME_ELAPSED_EXT, q);
    this.passes(f);
    if (q) {
      gl.endQuery(tq.TIME_ELAPSED_EXT);
      this.queries.push(q);
    }
  }

  private passes(f: GpuInput) {
    const gl = this.gl;
    const tc = this.tc;
    if (tc.basemapMode + ':' + tc.basemapTiles !== this.basemapKey) this.buildGround();
    const [w, h] = this.size,
      cam = [f.cam.x, f.cam.y, f.cam.z] as const;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);

    // the 2D art, sent up as a texture
    gl.bindTexture(gl.TEXTURE_2D, this.worldTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    if (this.skip.has('upload')) {
      // measuring: leave last frame's art in place
    } else if (this.worldSize[0] !== w || this.worldSize[1] !== h) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.world);
      this.worldSize = [w, h];
    } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.world);
    // the shape layer, sent up the same way
    const norms = f.normals && !this.skip.has('normals');
    if (norms) {
      gl.bindTexture(gl.TEXTURE_2D, this.normTex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      const nw = this.normal.width,
        nh = this.normal.height;
      if (this.normSize[0] !== nw || this.normSize[1] !== nh) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.normal);
        this.normSize = [nw, nh];
      } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.normal);
    }
    // the hill shadows of the fog change a few times a second
    if (f.hills.version !== this.hillsVersion) {
      this.hillsVersion = f.hills.version;
      gl.bindTexture(gl.TEXTURE_2D, this.hillsTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, f.hills.cv);
    }

    // ---- the light buffer: every lamp, fire, flash and headlight, added up
    bindTarget(gl, this.light, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (f.nLights) {
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFunc(gl.ONE, gl.ONE);
      this.discs(this.pr.light, f.lights, f.nLights, cam, f);
    }

    // ---- the scene: ground, the 2D art, the particles
    bindTarget(gl, this.scene, w, h);
    gl.disable(gl.BLEND);
    let p = this.pr.ground;
    gl.useProgram(p.p);
    bindTex(gl, p, 'u_ground', 0, this.groundTex);
    bindTex(gl, p, 'u_mask', 1, this.maskTex);
    bindTex(gl, p, 'u_groundFar', 2, this.farTex);
    gl.uniform3f(p.u.u_cam, cam[0], cam[1], cam[2]);
    gl.uniform2f(p.u.u_view, f.vw, f.vh);
    gl.uniform3f(p.u.u_world, W, H, H_LAND);
    gl.uniform1f(p.u.u_time, f.time);
    gl.uniform4f(p.u.u_sun, f.sun.dx, f.sun.dy, f.sun.len, f.sun.alpha);
    gl.uniform3f(p.u.u_sunCol, f.sun.r, f.sun.g, f.sun.b);
    gl.uniform1f(p.u.u_elev, f.sun.elev);
    gl.uniform1f(p.u.u_wet, f.wet);
    gl.uniform1f(p.u.u_rain, f.rain ? 1 : 0);
    gl.uniform1f(p.u.u_snow, f.snow);
    gl.uniform1f(p.u.u_high, f.high ? 1 : 0);
    gl.uniform2f(p.u.u_wind, f.wind[0], f.wind[1]);
    gl.uniform3f(p.u.u_flash, f.flashDir[0], f.flashDir[1], f.flash);
    gl.uniform3f(p.u.u_flare, f.flare[0], f.flare[1], f.flare[2]);
    if (!this.skip.has('ground')) this.full();
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    p = this.pr.world;
    gl.useProgram(p.p);
    bindTex(gl, p, 'u_tex', 0, this.worldTex);
    bindTex(gl, p, 'u_norm', 1, this.normTex);
    bindTex(gl, p, 'u_light', 2, this.light!.tex);
    gl.uniform3f(p.u.u_sunCol, f.sun.r, f.sun.g, f.sun.b);
    gl.uniform4f(p.u.u_sun, f.sun.dx, f.sun.dy, f.sun.len, f.sun.alpha);
    gl.uniform1f(p.u.u_elev, f.sun.elev);
    gl.uniform1f(p.u.u_night, f.sun.night);
    gl.uniform1f(p.u.u_hasNorm, norms ? 1 : 0);
    gl.uniform2f(p.u.u_lightTexel, 1 / this.light!.w, 1 / this.light!.h);
    this.full();
    if (f.nNormal + f.nAdd > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuf);
      gl.bufferData(gl.ARRAY_BUFFER, f.parts.subarray(0, (f.nNormal + f.nAdd) * PART_STRIDE), gl.STREAM_DRAW);
      // smoke is soft and often hundreds of puffs deep in a fight: drawn at a quarter of the pixels, then laid over
      // the scene in one pass; debris and rings stay sharp, at full size, over it. Ultra keeps it all at full size.
      const halfSmoke = f.nSmoke > 0 && !f.ultra && !this.skip.has('halfSmoke');
      if (halfSmoke) {
        bindTarget(gl, this.smoke, w, h);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        this.particles(0, f.nSmoke, cam, f, this.smoke!.w, this.smoke!.h);
        bindTarget(gl, this.scene, w, h);
        const pc = this.pr.copy;
        gl.useProgram(pc.p);
        bindTex(gl, pc, 'u_tex', 0, this.smoke!.tex);
        this.full();
        if (f.nNormal > f.nSmoke) this.particles(f.nSmoke, f.nNormal - f.nSmoke, cam, f, w, h);
      } else if (f.nNormal) this.particles(0, f.nNormal, cam, f, w, h);
      if (f.nAdd) {
        gl.blendFunc(gl.ONE, gl.ONE);
        this.particles(f.nNormal, f.nAdd, cam, f, w, h);
      }
    }

    // ---- the shadows the smoke throws: each puff's density, pushed away from the sun
    const shadeOn = f.high && f.nNormal > 0 && f.sun.alpha > 0.05 && f.sun.night < 0.9 && !this.skip.has('shade');
    if (shadeOn) {
      bindTarget(gl, this.shade, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.particles(0, f.nNormal, cam, f, this.shade!.w, this.shade!.h, true);
    }

    // ---- the glow: what burns and flashes, blurred out into a bloom
    if (f.high && !this.skip.has('bloom')) {
      bindTarget(gl, this.emit, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (f.nAdd) {
        gl.blendFunc(gl.ONE, gl.ONE);
        this.particles(f.nNormal, f.nAdd, cam, f, this.emit!.w, this.emit!.h);
      }
      if (f.nLights) {
        // a little of the light itself, so headlights and lamps glow too
        gl.blendFunc(gl.ONE, gl.ONE);
        this.discs(this.pr.light, f.lights, f.nLights, cam, f, 0.12);
      }
      gl.disable(gl.BLEND);
      this.blur(this.emit!, this.bloomA!, 1, 0);
      this.blur(this.bloomA!, this.bloomB!, 0, 1);
      if (f.ultra) {
        this.blur(this.bloomB!, this.bloomA!, 2.2, 0);
        this.blur(this.bloomA!, this.bloomB!, 0, 2.2);
      }
    }

    // ---- what the player's side sees: each eye a soft disc, the brightest wins
    bindTarget(gl, this.fog, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (f.fogOn && f.vision.length) {
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.MAX);
      gl.blendFunc(gl.ONE, gl.ONE);
      const n = f.vision.length,
        buf = this.visionBuf(n);
      for (let i = 0; i < n; i++) {
        const v = f.vision[i],
          o = i * DISC_STRIDE;
        buf[o] = v.x;
        buf[o + 1] = v.y;
        buf[o + 2] = v.r;
        buf[o + 3] = 1;
      }
      this.discs(this.pr.vision, buf, n, cam, f);
      gl.blendEquation(gl.FUNC_ADD);
    }

    // ---- the heat picture for a thermal camera
    if (f.mode === 1) {
      bindTarget(gl, this.heat, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (f.nHeat) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        this.discs(this.pr.light, f.heat, f.nHeat, cam, f);
      }
    }

    // ---- the cinema's shallow focus: the scene blurred twice, wider the second time
    const focus = f.cine.focus > 0.01;
    if (focus) {
      gl.disable(gl.BLEND);
      this.blur(this.scene!, this.dofA!, 2, 0);
      this.blur(this.dofA!, this.dofB!, 0, 1.5);
      this.blur(this.dofB!, this.dofA!, 3, 0);
      this.blur(this.dofA!, this.dofB!, 0, 3);
    }

    // ---- light shafts: the scene's brightness marched toward the sun; smoke and wrecks leave darker lanes
    const rays = f.rays > 0.01 && !this.skip.has('rays');
    if (rays) {
      gl.disable(gl.BLEND);
      bindTarget(gl, this.rays, w, h);
      const pr = this.pr.rays;
      gl.useProgram(pr.p);
      bindTex(gl, pr, 'u_tex', 0, this.scene!.tex);
      // toward the sun on screen (shadows fall the other way), a little of the screen a tap; y is up in GL
      const reach = f.ultra ? 0.006 : 0.009;
      gl.uniform2f(pr.u.u_dir, (-f.sun.dx * reach * f.vh) / f.vw, f.sun.dy * reach);
      gl.uniform1i(pr.u.u_taps, f.ultra ? 40 : 24);
      this.full();
    }

    // ---- the slow fields of the air (clouds, the fog's edge, gusts), worked out at a quarter size
    if (f.high && !this.skip.has('air')) {
      gl.disable(gl.BLEND);
      bindTarget(gl, this.air, w, h);
      const pa = this.pr.air;
      gl.useProgram(pa.p);
      gl.uniform3f(pa.u.u_cam, cam[0], cam[1], cam[2]);
      gl.uniform2f(pa.u.u_view, f.vw, f.vh);
      gl.uniform1f(pa.u.u_time, f.time);
      gl.uniform2f(pa.u.u_wind, f.wind[0], f.wind[1]);
      gl.uniform2f(pa.u.u_windDrift, f.drift[0], f.drift[1]);
      gl.uniform1i(pa.u.u_weather, f.weather);
      this.full();
    }

    // ---- the last pass, onto the screen (or first into a picture whose edges the FXAA pass then smooths)
    const fxaa = f.high && !this.skip.has('fxaa');
    bindTarget(gl, fxaa ? this.ldr : null, w, h);
    gl.disable(gl.BLEND);
    p = this.pr.final;
    gl.useProgram(p.p);
    bindTex(gl, p, 'u_scene', 0, this.scene!.tex);
    bindTex(gl, p, 'u_light', 1, this.light!.tex);
    bindTex(gl, p, 'u_fog', 2, this.fog!.tex);
    bindTex(gl, p, 'u_bloom', 3, this.bloomB!.tex);
    bindTex(gl, p, 'u_hills', 4, this.hillsTex);
    bindTex(gl, p, 'u_heat', 5, this.heat!.tex);
    bindTex(gl, p, 'u_dof', 6, this.dofB!.tex);
    bindTex(gl, p, 'u_raysTex', 7, this.rays!.tex);
    bindTex(gl, p, 'u_mask', 8, this.maskTex);
    bindTex(gl, p, 'u_norm', 9, this.normTex);
    bindTex(gl, p, 'u_shade', 10, this.shade!.tex);
    bindTex(gl, p, 'u_mask2', 11, this.fieldTex);
    bindTex(gl, p, 'u_air', 12, this.air!.tex);
    gl.uniform1f(p.u.u_hasNorm, norms ? 1 : 0);
    gl.uniform1f(p.u.u_shadeOn, shadeOn ? 1 : 0);
    gl.uniform1f(p.u.u_sunA, f.sun.alpha);
    gl.uniform2f(p.u.u_wind, f.wind[0], f.wind[1]);
    gl.uniform1f(p.u.u_hdr, this.hdr ? 1 : 0);
    gl.uniform1f(p.u.u_focus, focus ? f.cine.focus : 0);
    gl.uniform1f(p.u.u_focusY, f.cine.focusY);
    gl.uniform1i(p.u.u_grade, f.cine.grade);
    gl.uniform1f(p.u.u_gradeAmt, f.cine.gradeAmt);
    gl.uniform1f(p.u.u_clouds, f.cine.clouds);
    gl.uniform1f(p.u.u_cloudCover, f.cloudCover);
    gl.uniform1f(p.u.u_rays, rays ? f.rays : 0);
    gl.uniform1f(p.u.u_flash, f.flash);
    gl.uniform1f(p.u.u_wet, f.wet);
    gl.uniform1f(p.u.u_rainNow, f.rain ? 1 : 0);
    gl.uniform4fv(p.u.u_terr, f.terr);
    gl.uniform1i(p.u.u_nTerr, f.nTerr);
    gl.uniform1f(p.u.u_front, f.front);
    gl.uniform3f(p.u.u_cam, cam[0], cam[1], cam[2]);
    gl.uniform2f(p.u.u_view, f.vw, f.vh);
    gl.uniform3f(p.u.u_world, W, H, H_LAND);
    gl.uniform2f(p.u.u_hillsSize, f.hills.any ? f.hills.size[0] : 1e9, f.hills.any ? f.hills.size[1] : 1e9);
    gl.uniform1f(p.u.u_time, f.time);
    gl.uniform1f(p.u.u_night, f.sun.night);
    gl.uniform3f(p.u.u_sunCol, f.sun.r, f.sun.g, f.sun.b);
    gl.uniform1i(p.u.u_weather, f.weather);
    gl.uniform1f(p.u.u_wxShow, WEATHER_SHOW.amount);
    gl.uniform1f(p.u.u_high, f.high ? 1 : 0);
    gl.uniform1f(p.u.u_ultra, f.ultra ? 1 : 0);
    gl.uniform1f(p.u.u_far, f.far ? 1 : 0);
    gl.uniform1f(p.u.u_fogOn, f.fogOn ? 1 : 0);
    gl.uniform4fv(p.u.u_shock, f.shocks);
    gl.uniform1i(p.u.u_nShock, f.nShock);
    gl.uniform4fv(p.u.u_haze, f.hazes);
    gl.uniform1i(p.u.u_nHaze, f.nHaze);
    gl.uniform1f(p.u.u_shake, f.shake);
    gl.uniform1i(p.u.u_mode, f.mode);
    gl.uniform1f(p.u.u_static, f.noise);
    gl.uniform1f(p.u.u_dive, f.dive);
    gl.uniform1f(p.u.u_pilot, f.pilot ? 1 : 0);
    gl.uniform2f(p.u.u_windDrift, f.drift[0], f.drift[1]);
    if (!this.skip.has('final')) this.full();
    if (fxaa) {
      bindTarget(gl, null, w, h);
      const fx = this.pr.fxaa;
      gl.useProgram(fx.p);
      bindTex(gl, fx, 'u_tex', 0, this.ldr!.tex);
      gl.uniform2f(fx.u.u_texel, 1 / w, 1 / h);
      this.full();
    }
  }

  // ------------------------------------------------------------------ pieces
  private full() {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private visionArr = new Float32Array(0);
  private visionBuf(n: number) {
    if (this.visionArr.length < n * DISC_STRIDE) this.visionArr = new Float32Array(n * DISC_STRIDE * 2);
    return this.visionArr;
  }

  /** instanced discs; `gain` scales their strength (for the bloom's share of the lights) */
  private discs(pr: Program, data: Float32Array, n: number, cam: readonly number[], f: GpuInput, gain = 1) {
    const gl = this.gl;
    gl.useProgram(pr.p);
    gl.uniform3f(pr.u.u_cam, cam[0], cam[1], cam[2]);
    gl.uniform2f(pr.u.u_view, f.vw, f.vh);
    gl.bindVertexArray(this.discVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.discBuf);
    if (gain !== 1) {
      const d = data.slice(0, n * DISC_STRIDE);
      for (let i = 0; i < n; i++) d[i * DISC_STRIDE + 3] *= gain;
      gl.bufferData(gl.ARRAY_BUFFER, d, gl.STREAM_DRAW);
    } else gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * DISC_STRIDE), gl.STREAM_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }

  /** particles [from, from + n) of the uploaded buffer */
  private particles(from: number, n: number, cam: readonly number[], f: GpuInput, tw: number, th: number, shadow = false) {
    const gl = this.gl,
      pr = this.pr.part;
    gl.useProgram(pr.p);
    gl.uniform3f(pr.u.u_cam, cam[0], cam[1], cam[2]);
    gl.uniform2f(pr.u.u_view, f.vw, f.vh);
    gl.uniform1f(pr.u.u_night, f.sun.night);
    gl.uniform1f(pr.u.u_shadow, shadow ? 1 : 0);
    gl.uniform4f(pr.u.u_sun, f.sun.dx, f.sun.dy, f.sun.len, f.sun.alpha);
    gl.uniform1f(pr.u.u_high, f.high ? 1 : 0);
    gl.uniform1f(pr.u.u_ultra, f.ultra ? 1 : 0);
    bindTex(gl, pr, 'u_light', 0, this.light!.tex);
    // gl_FragCoord counts the target's pixels; the light buffer covers the same view, so divide by the target's size
    gl.uniform2f(pr.u.u_lightSize, tw, th);
    gl.bindVertexArray(this.partVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuf);
    const off = from * PART_STRIDE * 4;
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, PART_STRIDE * 4, off);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, PART_STRIDE * 4, off + 16);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }

  private blur(src: Target, dst: Target, dx: number, dy: number) {
    const gl = this.gl,
      pr = this.pr.blur;
    bindTarget(gl, dst, 0, 0);
    gl.useProgram(pr.p);
    bindTex(gl, pr, 'u_tex', 0, src.tex);
    gl.uniform2f(pr.u.u_dir, dx / src.w, dy / src.h);
    this.full();
  }
}
