// How sharply the graphics card path draws the battlefield (GZ-62): render pixels per CSS pixel.
//
// On a strong card that is the screen's own pixel ratio. On a laptop's built-in graphics, the full picture at a pixel
// ratio of 1.5 cost 60 to 90 ms a frame on the card, so the game ran at 10 to 20 frames a second and the controls
// felt slow. The governor here watches how long the card takes each frame (or, where the browser cannot time the
// card, how long the frames are) and steps the resolution down until the frame fits, and back up while there is room.
// The HUD, the selection boxes and the orders stay on their own canvas at full sharpness whatever this is.

/** the resolutions it steps between, in render pixels per CSS pixel */
export const RES_STEPS = [0.6, 0.7, 0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2];

export const RES_TUNE = {
  /** where it starts: no finer than this, until the card shows it has room */
  start: 1,
  /** step down when the card (or the frame) takes longer than this, in ms, for `downFor` seconds */
  downMs: 19,
  downFor: 0.5,
  /** step up when the next step's cost, scaled by its pixels, would still be under this, for `upFor` seconds */
  upMs: 11,
  upFor: 2.5,
  /** without the card's own timing: step up after this long at full frame rate */
  probeFor: 6,
  /** seconds between two changes: each one reallocates the pictures the card draws into */
  cool: 1.2,
  /** stepping down within this many seconds of a step up marks that step as too much for this long */
  failWithin: 5,
  ceilFor: 60,
};

export class Resolution {
  /** render pixels per CSS pixel now */
  rp = RES_TUNE.start;
  private over = 0;
  private under = 0;
  private cool = 0;
  private sinceUp = Infinity;
  private ceil = Infinity;
  private ceilT = 0;

  /** the steps this screen can use: none finer than the screen itself, which is always one of them */
  steps(dpr: number): number[] {
    const top = Math.min(2, Math.max(dpr, RES_STEPS[0]));
    const s = RES_STEPS.filter(r => r < top - 0.01);
    s.push(top);
    return s;
  }

  /**
   * after a frame: `dt` seconds since the last, `frameMs` the time between frames, `gpuMs` the card's time for the
   * frame (NaN where it cannot be timed). Returns true when the resolution changed.
   */
  update(dt: number, frameMs: number, gpuMs: number, dpr: number): boolean {
    // a hidden tab or a one-off hitch says nothing about the card
    if (frameMs > 120 || dt <= 0) return false;
    const steps = this.steps(dpr);
    if (this.rp > steps[steps.length - 1]) this.rp = steps[steps.length - 1];
    this.sinceUp += dt;
    this.cool -= dt;
    if (this.ceilT > 0) {
      this.ceilT -= dt;
      if (this.ceilT <= 0) this.ceil = Infinity;
    }
    const timed = Number.isFinite(gpuMs);
    // a frame at 60 a second shows 16.7 ms between frames however little it cost, so the card's own time tells how
    // much room there is; the time between frames still counts, as the card's timer does not see the 2D drawing
    const load = timed ? Math.max(gpuMs, frameMs) : frameMs;
    const i = this.index(steps);
    this.over = load > RES_TUNE.downMs ? this.over + dt : Math.max(0, this.over - dt);
    const next = steps[i + 1];
    const room = next !== undefined && next < this.ceil;
    const fits = room && frameMs < 17.6 && (!timed || gpuMs * (next / this.rp) ** 2 < RES_TUNE.upMs);
    this.under = fits ? this.under + dt : 0;
    if (this.cool > 0) return false;
    if (this.over >= RES_TUNE.downFor && i > 0) {
      // far over: two steps at once
      const to = Math.max(0, i - (load > RES_TUNE.downMs * 2 ? 2 : 1));
      if (this.sinceUp < RES_TUNE.failWithin) {
        // the step it failed at, and anything finer, is out for a while
        this.ceil = this.rp - 0.01;
        this.ceilT = RES_TUNE.ceilFor;
      }
      return this.set(steps[to]);
    }
    if (this.under >= (timed ? RES_TUNE.upFor : RES_TUNE.probeFor)) {
      this.sinceUp = 0;
      return this.set(next);
    }
    return false;
  }

  private index(steps: number[]): number {
    let best = 0;
    for (let i = 0; i < steps.length; i++) if (Math.abs(steps[i] - this.rp) < Math.abs(steps[best] - this.rp)) best = i;
    return best;
  }

  private set(rp: number): boolean {
    this.over = 0;
    this.under = 0;
    this.cool = RES_TUNE.cool;
    if (Math.abs(rp - this.rp) < 1e-6) return false;
    this.rp = rp;
    return true;
  }
}
