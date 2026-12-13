// Pictures painted once and drawn many times: building bodies, vehicle and soldier sprites, the houses of the towns.
// Each is painted at the zoom it is seen at, in steps. Zooming in crosses steps, and every building, vehicle, soldier
// and town block in view wanted a new picture on the same frame: on a laptop's built-in graphics the first zoom into
// a place stalled for 20 to 50 ms (GZ-64). Now painting has a budget each frame. A picture that does not fit waits,
// and the nearest one already painted at another step stands in for it, a frame or two softer or finer, until its
// turn comes.

/**
 * what new pictures may take each frame, and what they have taken; the render pixels a canvas pixel holds. The
 * script's time is only part of a picture's cost: the card rasterizes it and takes it up as a texture later in the
 * frame, at a cost that grows with its pixels and with each new picture (GZ-65). So the pixels and the number of new
 * pictures have budgets too.
 */
export const PAINT = {
  /** ms a frame for painting new pictures; past it a picture waits if another step of it can stand in */
  budget: 3,
  spent: 0,
  /** pixels of new pictures a frame (about 30 sprites close up, or one block of houses) */
  maxPixels: 400e3,
  /** pixels of new pictures painted this frame */
  painted: 0,
  /** new pictures a frame */
  maxNew: 12,
  made: 0,
  /** render pixels per CSS pixel the battlefield is drawn at (GZ-62's resolution), which pictures are painted for */
  ratio: 1,
};

/** a new frame: the budget is full again, and pictures are painted for `ratio` render pixels a CSS pixel */
export function paintFrame(ratio: number) {
  PAINT.spent = 0;
  PAINT.painted = 0;
  PAINT.made = 0;
  PAINT.ratio = ratio;
}

/** is there time left this frame to paint a picture? */
export function paintRoom(): boolean {
  return PAINT.spent < PAINT.budget && PAINT.painted < PAINT.maxPixels && PAINT.made < PAINT.maxNew;
}

/**
 * a cache of pictures by name and step, least recently drawn first, holding at most `limit` pixels. A picture not yet
 * painted at the step asked for is painted while the frame's budget lasts; past it the nearest step already held
 * stands in, and only a picture with no step at all is painted regardless.
 */
export class Pictures {
  private m = new Map<string, HTMLCanvasElement | null>();
  /** the steps held of each name */
  private steps = new Map<string, Set<number>>();
  private px = 0;
  constructor(private limit: number) {}

  /** pixels held */
  get pixels(): number {
    return this.px;
  }
  get size(): number {
    return this.m.size;
  }

  /**
   * the picture of `name` at `step`. `paint` makes it (null for nothing to draw); `wait` says what to do when the
   * budget is spent and no other step is held: 'paint' paints anyway, 'skip' returns undefined so the caller draws
   * without it
   */
  get(
    name: string,
    step: number,
    paint: () => HTMLCanvasElement | null,
    wait: 'paint' | 'skip' = 'paint'
  ): { cv: HTMLCanvasElement | null; step: number } | undefined {
    const k = name + '@' + step;
    if (this.m.has(k)) return { cv: this.touch(k), step };
    if (!paintRoom()) {
      const near = this.nearest(name, step);
      if (near !== undefined) return { cv: this.touch(name + '@' + near), step: near };
      if (wait === 'skip') return undefined;
    }
    const t = now();
    const cv = paint();
    PAINT.spent += now() - t;
    if (cv) {
      PAINT.painted += cv.width * cv.height;
      PAINT.made++;
    }
    this.m.set(k, cv);
    let held = this.steps.get(name);
    if (!held) this.steps.set(name, (held = new Set()));
    held.add(step);
    this.px += cv ? cv.width * cv.height : 0;
    for (const [old, ocv] of this.m) {
      if (this.px <= this.limit || old === k) break;
      this.drop(old, ocv);
    }
    return { cv, step };
  }

  /** the step of `name` held nearest to `step` (by ratio, the finer on a tie), or undefined */
  nearest(name: string, step: number): number | undefined {
    const held = this.steps.get(name);
    if (!held) return undefined;
    let best: number | undefined,
      bd = Infinity;
    for (const s of held) {
      const d = Math.abs(Math.log(s / step));
      if (d < bd - 1e-9 || (Math.abs(d - bd) <= 1e-9 && best !== undefined && s > best)) {
        bd = d;
        best = s;
      }
    }
    return best;
  }

  clear() {
    this.m.clear();
    this.steps.clear();
    this.px = 0;
  }

  private touch(k: string): HTMLCanvasElement | null {
    const cv = this.m.get(k)!;
    this.m.delete(k);
    this.m.set(k, cv);
    return cv;
  }

  private drop(k: string, cv: HTMLCanvasElement | null) {
    this.m.delete(k);
    this.px -= cv ? cv.width * cv.height : 0;
    const at = k.lastIndexOf('@'),
      held = this.steps.get(k.slice(0, at));
    if (held) {
      held.delete(Number(k.slice(at + 1)));
      if (!held.size) this.steps.delete(k.slice(0, at));
    }
  }
}

/**
 * painting ahead (GZ-65): while the camera rests, what a zoom in about the pointer would show (buildings, ground
 * units, the houses of a town) is painted at the zooms on the way, one at a time, with the frame's spare budget;
 * zooming in then finds the pictures waiting. `rest` frames of a still camera first, then `steps` zooms each `step`
 * times the last (a quarter octave, so the half steps of sprites and houses are met too): eight of them reach four
 * times in
 */
export const AHEAD = { on: true, rest: 20, step: Math.pow(2, 0.25), steps: 8 };

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
