// The cinema director: scripted camera shots for the opening descent, the briefing and short moments in battle.
// Drawing and camera only. It moves the view's camera and sets the CINEMA look (letterbox bars, tilt-shift focus,
// a colour grade, the cloud deck, slow motion) that the renderer and the graphics card read; it never touches the
// simulation, so lockstep games and replays are unaffected.
import type { View } from '../render/view';
import type { Pt } from '../types';
import { ZOOM, shotZoom } from '../zoom';

/** a colour grade for a shot: 0 none, 1 cinematic (warm highlights, cool shadows), 2 alarm (red), 3 cold night-sight */
export type Grade = 0 | 1 | 2 | 3;

/** the look of the current frame, eased toward each shot's values; read by the renderer and the overlay */
export const CINEMA = {
  /** letterbox bars, 0 to 1 */
  bars: 0,
  /** tilt-shift: how much the picture outside the focus band blurs, 0 to 1; and the band's middle, 0 top to 1 bottom */
  focus: 0,
  focusY: 0.5,
  grade: 0 as Grade,
  gradeAmt: 0,
  /** the cloud deck the opening descent falls through, 0 to 1 */
  clouds: 0,
  /** how fast the pictures move: 1 normal, less in slow motion */
  timeScale: 1,
  /** the lower-third caption and its second line; `captionKey` changes when a new one starts typing */
  caption: '',
  sub: '',
  captionKey: 0,
  /** a shot is running (the overlay shows the skip hint) */
  active: false,
};

export interface Shot {
  /** where the camera looks: a point, or a function (a tracked jet) that may return null when it is gone */
  at: Pt | (() => Pt | null);
  /** zoom at the end of the shot */
  z: number;
  /** seconds */
  dur: number;
  /** 'move' eases from where the camera was to the target; 'cut' starts there at once */
  how?: 'move' | 'cut';
  /** zoom change a second while the shot holds after its move (a slow dolly), and the share of dur spent moving */
  dolly?: number;
  move?: number;
  /** the zoom a 'cut' shot starts from */
  fromZ?: number;
  slow?: number;
  focus?: number;
  grade?: Grade;
  gradeAmt?: number;
  bars?: number;
  /** the cloud deck: from and to over the shot */
  clouds?: [number, number];
  caption?: string;
  sub?: string;
}

const ease = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const approach = (a: number, b: number, rate: number, dt: number) => a + (b - a) * Math.min(1, rate * dt);

/** the look's rest values: nothing on screen */
const REST = { bars: 0, focus: 0, gradeAmt: 0, clouds: 0, timeScale: 1 };

export class Director {
  private shots: Shot[] = [];
  private cur: Shot | null = null;
  private t = 0;
  /** the camera's centre and zoom when the current shot began */
  private from = { x: 0, y: 0, z: 1 };
  private last: Pt = { x: 0, y: 0 };
  private onEnd: (() => void) | null = null;
  /** where the camera goes back to when a moment ends, or null to stay */
  private home: { x: number; y: number; z: number } | null = null;
  private homeT = 0;

  constructor(
    private view: View,
    private clamp: () => void
  ) {}

  get busy() {
    return !!this.cur || this.shots.length > 0;
  }

  /** the camera's centre in the world */
  private centre() {
    const { cam, vw, vh } = this.view;
    return { x: cam.x + vw / (2 * cam.z), y: cam.y + vh / (2 * cam.z), z: cam.z };
  }

  private place(x: number, y: number, z: number) {
    const v = this.view;
    v.cam.z = Math.max(ZOOM.min, Math.min(ZOOM.max, z));
    v.cam.x = x - v.vw / (2 * v.cam.z);
    v.cam.y = y - v.vh / (2 * v.cam.z);
    this.clamp();
  }

  /**
   * play a run of shots; with `returnHome` the camera eases back to where the player had it afterwards.
   * Replaces anything already playing.
   */
  play(shots: Shot[], opts: { returnHome?: boolean; onEnd?: () => void } = {}) {
    this.home = opts.returnHome ? this.centre() : null;
    this.homeT = 0;
    this.shots = shots.slice();
    this.onEnd = opts.onEnd || null;
    this.next();
  }

  /** queue one more shot after the current ones (the briefing adds a shot per line) */
  push(shot: Shot) {
    if (!this.cur) {
      this.shots = [shot];
      this.next();
    } else this.shots.push(shot);
  }

  /** end at once; the look eases away and, for a moment, the camera eases home */
  stop() {
    this.shots = [];
    this.cur = null;
    CINEMA.caption = '';
    CINEMA.sub = '';
    const done = this.onEnd;
    this.onEnd = null;
    done?.();
  }

  private next() {
    const s = this.shots.shift() || null;
    this.cur = s;
    this.t = 0;
    if (!s) {
      CINEMA.caption = '';
      CINEMA.sub = '';
      const done = this.onEnd;
      this.onEnd = null;
      done?.();
      return;
    }
    const target = this.target(s) || this.centre();
    if (s.how === 'cut') this.place(target.x, target.y, shotZoom(s.fromZ ?? s.z));
    this.from = this.centre();
    if (s.caption !== undefined) {
      CINEMA.caption = s.caption;
      CINEMA.sub = s.sub || '';
      CINEMA.captionKey++;
    }
  }

  private target(s: Shot): Pt | null {
    const p = typeof s.at === 'function' ? s.at() : s.at;
    if (p) this.last = p;
    return p;
  }

  /** one frame: move the camera along the shot and ease the look toward it */
  step(elapsed: number) {
    const s = this.cur;
    const goal = s
      ? {
          bars: s.bars ?? 1,
          focus: s.focus ?? 0,
          gradeAmt: s.grade ? (s.gradeAmt ?? 1) : 0,
          clouds: s.clouds ? s.clouds[0] + (s.clouds[1] - s.clouds[0]) * ease(this.t / s.dur) : 0,
          timeScale: s.slow ?? 1,
        }
      : REST;
    CINEMA.bars = approach(CINEMA.bars, goal.bars, 3, elapsed);
    CINEMA.focus = approach(CINEMA.focus, goal.focus, 2.5, elapsed);
    CINEMA.gradeAmt = approach(CINEMA.gradeAmt, goal.gradeAmt, 2, elapsed);
    CINEMA.clouds = s?.clouds ? goal.clouds : approach(CINEMA.clouds, 0, 3, elapsed);
    CINEMA.timeScale = approach(CINEMA.timeScale, goal.timeScale, 4, elapsed);
    if (s?.grade) CINEMA.grade = s.grade;
    CINEMA.active = !!s;
    if (!s) {
      // a moment over: ease back to the player's own view
      if (this.home) {
        this.homeT += elapsed;
        const c = this.centre(),
          h = this.home,
          // the last step lands exactly where the player had it (by then less than a pixel or two away)
          k = this.homeT > 1.2 ? 1 : Math.min(1, elapsed * 6);
        this.place(c.x + (h.x - c.x) * k, c.y + (h.y - c.y) * k, c.z + (h.z - c.z) * k);
        if (k === 1) this.home = null;
      }
      return;
    }
    this.t += elapsed;
    const target = this.target(s) || this.last;
    const moveFor = s.dur * (s.move ?? (s.how === 'cut' ? 0 : 0.45));
    const k = moveFor > 0 ? ease(this.t / moveFor) : 1;
    const sz = shotZoom(s.z);
    let z = this.from.z + (sz - this.from.z) * k;
    if (this.t > moveFor && s.dolly) z = sz + s.dolly * ZOOM.base * (this.t - moveFor);
    this.place(this.from.x + (target.x - this.from.x) * k, this.from.y + (target.y - this.from.y) * k, z);
    if (this.t >= s.dur) this.next();
  }

  /** the camera is back with the player and nothing shows */
  get idle() {
    return !this.cur && !this.home && CINEMA.bars < 0.02;
  }
}
