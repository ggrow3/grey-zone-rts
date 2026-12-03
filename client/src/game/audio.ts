// Client-only sound: synthesized effects (no audio files) and spoken barks via the browser's speech synthesis.
// Reads the game (effects, projectiles, units, weather), never writes to the simulation.
//
// Every sound goes through a stereo panner set by where it is on screen and a low-pass that dulls it with distance,
// then into a compressor, with a share sent to an outdoor reverb (an impulse made in code) for echoes and the long
// tails of big blasts. Far explosions arrive a moment late, as sound travels. Gunfire is voiced by the weapon that
// fired (the effect's `src`); shells whistle as they come down in view; drones, jets and moving armour hum, buzz and
// rumble while they are on screen, pitched up as they come closer and down as they go (Doppler); and under it all
// lies wind, distant artillery, birds by day and crickets at night.
//
// Three channels, each with its own volume in the Settings panel: effects (everything the battle makes, into
// `master`), ambience (wind, rain, far-off guns, birds and crickets, into `amb`) and voice (barks and briefings,
// spoken by the browser). The reverb has its own return, and each sound's send to it is scaled by its channel.
import { BARKS_TTS } from './data';
import type { Game } from './sim';
import type { Effect, Projectile, Unit } from './types';
import type { View } from './render';
import { settings } from './settings';

const KEY = 'gz.audio';
const COOLDOWN_MS: Record<string, number> = {
  tracer: 55,
  hit: 120,
  flash: 90,
  boom: 50,
  caught: 150,
  mark: 200,
  bark: 0,
  text: 300,
  heal: 9999,
  alert: 3000,
};
const PRIORITY: Record<string, number> = {
  win: 7,
  capture: 6,
  lost: 5,
  attack: 4,
  strike: 4,
  bombard: 4,
  kill: 3,
  reply: 3,
  ack: 2,
  ops: 2,
  dig: 1,
};
/** engine sounds playing at once, at most */
const LOOPS = 5;
/** how a weapon's shot sounds */
type GunVoice = 'rifle' | 'mg' | 'cannon' | 'tank' | 'sniper' | 'missile';
const GUN: Record<string, GunVoice> = {
  infantry: 'rifle',
  merc: 'rifle',
  dprk: 'rifle',
  defector: 'rifle',
  moto: 'rifle',
  sniper: 'sniper',
  ifv: 'cannon',
  aa: 'mg',
  ugv: 'mg',
  interceptor: 'mg',
  tank: 'tank',
  f16: 'missile',
};
/** which engine a unit has, for the loops */
type Engine = 'buzz' | 'hum' | 'moped' | 'jet' | 'diesel';
function engineOf(u: Unit): Engine | null {
  const d = u.def;
  if (d.fighter || d.jet) return 'jet';
  if (d.air) {
    if (d.fuelDrone || d.fixedWing || d.shape === 'dart') return 'moped';
    if (d.kamikaze) return 'buzz';
    return 'hum';
  }
  if (!d.troop && !d.auto && !d.civ && u.order.kind === 'move') return 'diesel';
  return null;
}
interface Loop {
  kind: Engine;
  gain: GainNode;
  pan: StereoPannerNode;
  oscs: OscillatorNode[];
  srcs: AudioBufferSourceNode[];
  /** the oscillators' base pitches, Doppler multiplies them */
  base: number[];
  px: number;
  py: number;
  seen: boolean;
}
/** where a sound is: its pan, how loud and how dull with distance, and how late it arrives */
interface Place {
  pan: number;
  gain: number;
  cutoff: number;
  delay: number;
}

export class AudioDirector {
  sfx = true;
  voice = true;
  private ctx: AudioContext | null = null;
  /** the effects channel */
  private master: GainNode | null = null;
  /** the ambience channel */
  private amb: GainNode | null = null;
  private fxVol = -1;
  private ambVol = -1;
  private bus: DynamicsCompressorNode | null = null;
  private verb: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private heard = new WeakSet<Effect>();
  private whistled = new WeakSet<Projectile>();
  private lastKind: Record<string, number> = {};
  private lastSpeech = 0;
  private queued: { text: string; team: number; pri: number } | null = null;
  private loops = new Map<number, Loop>();
  private wind: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private lastGameTime = -1;
  private lastAdvance = 0;
  private nextRumble = 0;
  private nextBird = 0;
  private nextCricket = 0;
  private lastBoomAt = 0;
  played = 0;
  spoken = 0;
  dropped = 0;
  /** camera shake amplitude, consumed by the renderer */
  shake = 0;
  private rain: { src: AudioBufferSourceNode; gain: GainNode } | null = null;

  constructor() {
    try {
      const s = localStorage.getItem(KEY);
      if (s) {
        const j = JSON.parse(s);
        this.sfx = j.sfx !== false;
        this.voice = j.voice !== false;
      }
    } catch {
      /* ignore */
    }
  }
  get mode(): 'on' | 'sfx' | 'off' {
    return this.sfx && this.voice ? 'on' : this.sfx ? 'sfx' : 'off';
  }
  cycle() {
    if (this.sfx && this.voice) this.voice = false;
    else if (this.sfx) this.sfx = false;
    else {
      this.sfx = true;
      this.voice = true;
    }
    if (!this.voice) this.cancelSpeech();
    this.save();
  }
  private save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ sfx: this.sfx, voice: this.voice }));
    } catch {
      /* ignore */
    }
  }

  /** create the AudioContext on the first user gesture (browsers refuse to start audio otherwise) */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const c = (this.ctx = new AC());
      this.bus = c.createDynamicsCompressor();
      this.bus.threshold.value = -18;
      this.bus.knee.value = 12;
      this.bus.ratio.value = 4;
      this.bus.attack.value = 0.004;
      this.bus.release.value = 0.25;
      this.bus.connect(c.destination);
      this.master = c.createGain();
      this.master.gain.value = 0.55 * settings.volume.effects;
      this.master.connect(this.bus);
      this.amb = c.createGain();
      this.amb.gain.value = 0.55 * settings.volume.ambience;
      this.amb.connect(this.bus);
      const verbOut = c.createGain();
      verbOut.gain.value = 0.55;
      verbOut.connect(this.bus);
      // the outdoor reverb: a stereo tail of decaying noise, darker as it fades
      const conv = c.createConvolver();
      const len = Math.floor(c.sampleRate * 2.6),
        ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < len; i++) {
          const k = i / len;
          lp += (Math.random() * 2 - 1 - lp) * (0.5 - 0.42 * k);
          // a first slap echo off a tree line, then the long wash
          const slap = i > c.sampleRate * 0.11 && i < c.sampleRate * 0.13 ? 2.2 : 1;
          d[i] = lp * Math.pow(1 - k, 2.4) * slap;
        }
      }
      conv.buffer = ir;
      this.verb = c.createGain();
      this.verb.gain.value = 0.9;
      this.verb.connect(conv);
      conv.connect(verbOut);
      const nlen = c.sampleRate * 2;
      this.noise = c.createBuffer(1, nlen, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < nlen; i++) d[i] = Math.random() * 2 - 1;
    } catch {
      this.ctx = null;
    }
  }

  /** look at every effect the simulation produced since the last frame, and keep the loops and the air going */
  private viewTeam = 0;
  scan(g: Game, v: View, now: number) {
    this.viewTeam = v.team;
    const cx = v.cam.x + v.vw / (2 * v.cam.z),
      cy = v.cam.y + v.vh / (2 * v.cam.z),
      viewR = Math.max(v.vw, v.vh) / v.cam.z;
    // the game runs in turns, not every frame: it counts as running if its clock moved in the last half second
    if (g.gameTime !== this.lastGameTime) {
      this.lastGameTime = g.gameTime;
      this.lastAdvance = now;
    }
    const running = now - this.lastAdvance < 500;
    this.applyVolumes();
    let budget = 12,
      biggestBoom: Effect | null = null;
    for (const e of g.effects) {
      if (this.heard.has(e)) continue;
      this.heard.add(e);
      if (e.kind === 'bark') {
        this.onBark(e, g, v);
        continue;
      }
      if (e.kind === 'boom') {
        const own = Math.hypot(e.x - cx, e.y - cy) < viewR;
        if (own && (!biggestBoom || (e.r || 0) > (biggestBoom.r || 0))) biggestBoom = e;
      }
      if (!this.sfx || !this.ctx || budget <= 0) {
        this.dropped++;
        continue;
      }
      // a few effects carry their own voice: kill-zone bleeding, friendly fire, a piloted hit, a goal met
      if (e.sub === 'kz' || e.sub === 'ff' || e.sub === 'pilotHit' || e.sub === 'goal') {
        if (e.team !== undefined && e.team !== v.team) continue;
        const cds = e.sub === 'kz' ? 450 : 1500;
        if (now - (this.lastKind[e.sub] || 0) < cds) {
          this.dropped++;
          continue;
        }
        this.lastKind[e.sub] = now;
        budget--;
        this.playSub(e.sub, e.sub === 'kz' ? Math.max(0.06, 1 - Math.hypot(e.x - cx, e.y - cy) / (0.9 * viewR)) : 1);
        continue;
      }
      // each weapon has its own cooldown, so a rifle squad does not drown the tank beside it
      const key = e.kind + (e.src ? ':' + (GUN[e.src] || e.src) : '');
      const cd = COOLDOWN_MS[e.kind] ?? 100;
      if (now - (this.lastKind[key] || 0) < cd) {
        this.dropped++;
        continue;
      }
      const d = Math.hypot(e.x - cx, e.y - cy);
      if (d > viewR * 1.6 && e.kind !== 'alert') continue;
      this.lastKind[key] = now;
      budget--;
      this.play(e, this.place(e.x, e.y, cx, cy, viewR));
    }
    if (biggestBoom) this.lastBoomAt = now;
    if (this.ctx && this.sfx && running) {
      this.whistles(g.projectiles, cx, cy, viewR);
      this.engines(g, v, cx, cy, viewR);
      this.ambience(g, now);
    } else this.silenceLoops();
    this.weatherLoop(
      g.weather.kind === 'rain' || g.weather.kind === 'snow' ? (g.weather.kind === 'rain' ? 0.12 : 0.04) : 0
    );
    if (biggestBoom) this.shake = Math.max(this.shake, Math.min(7, (biggestBoom.r || 0) / 12));
    this.shake *= 0.85;
    if (this.shake < 0.2) this.shake = 0;
    if (this.queued && this.voice && now - this.lastSpeech > 2600 && !window.speechSynthesis?.speaking) {
      const q = this.queued;
      this.queued = null;
      this.say(q.text, q.team, now);
    }
  }

  /** follow the Settings panel's sliders, smoothly */
  private applyVolumes() {
    if (!this.ctx || !this.master || !this.amb) return;
    const fx = settings.volume.effects,
      amb = settings.volume.ambience,
      t = this.ctx.currentTime;
    if (fx !== this.fxVol) this.master.gain.setTargetAtTime(0.55 * fx, t, 0.05);
    if (amb !== this.ambVol) this.amb.gain.setTargetAtTime(0.55 * amb, t, 0.05);
    this.fxVol = fx;
    this.ambVol = amb;
  }

  /** where a sound at (x, y) sits for a listener at the middle of the view */
  private place(x: number, y: number, cx: number, cy: number, viewR: number): Place {
    const d = Math.hypot(x - cx, y - cy),
      k = Math.min(1.6, d / viewR);
    return {
      pan: Math.max(-0.9, Math.min(0.9, (x - cx) / (viewR * 0.55))),
      gain: Math.max(0.06, 1 - k / 1.15),
      cutoff: 16000 * Math.pow(0.08, Math.min(1, k)),
      delay: Math.min(0.45, k * 0.3),
    };
  }

  /** an output for one sound: a distance low-pass, then the panner, to its channel and to the reverb */
  private out(p: Place, wet: number, channel: 'fx' | 'amb' = 'fx'): AudioNode {
    const c = this.ctx!;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = p.cutoff;
    const pan = c.createStereoPanner();
    pan.pan.value = p.pan;
    lp.connect(pan);
    pan.connect(channel === 'amb' ? this.amb! : this.master!);
    const send = c.createGain();
    // farther sounds are more echo than sound
    send.gain.value =
      wet * (0.6 + (1 - p.gain) * 0.8) * (channel === 'amb' ? settings.volume.ambience : settings.volume.effects);
    pan.connect(send);
    send.connect(this.verb!);
    return lp;
  }

  private play(e: Effect, p: Place) {
    const c = this.ctx!,
      t = c.currentTime;
    const gain = p.gain;
    switch (e.kind) {
      case 'tracer': {
        const voice = (e.src && GUN[e.src]) || 'rifle';
        this.gun(voice, p, t);
        break;
      }
      case 'hit':
        this.noiseHit(this.out(p, 0.1), 0.05, 900, 'bandpass', gain * 0.12, t);
        break;
      case 'flash': {
        // a gun or launcher firing: a deep thud, and the rush of a rocket leaving
        const o = this.out(p, 0.5);
        this.noiseHit(o, 0.35, 260, 'lowpass', gain * 0.7, t, 900);
        this.thump(o, 70, 40, 0.3, gain * 0.6, t);
        if (e.src === 'mlrs') this.whoosh(o, gain * 0.25, t + 0.02);
        break;
      }
      case 'boom':
        if (e.death === 'dust' || e.r === 0) break;
        this.explosion(e.r || 20, p, t);
        // what burns on after a vehicle dies: its ammunition going off in a ragged crackle
        if (
          e.death === 'cookoff' ||
          e.death === 'tank' ||
          e.death === 'shells' ||
          e.death === 'missiles' ||
          e.death === 'rockets'
        )
          this.cookoff(p, t, e.death === 'tank' || e.death === 'rockets' ? 9 : 5);
        break;
      case 'caught':
        this.sweep(this.out(p, 0.2), 1200, 300, 0.2, gain * 0.3, t);
        break;
      case 'mark': {
        const o = this.master!;
        if (e.green) {
          this.tone(o, 880, 0.09, gain * 0.2, t, 'square');
          this.tone(o, 1320, 0.09, gain * 0.2, t + 0.09, 'square');
        } else if (e.red) this.tone(o, 330, 0.07, gain * 0.18, t, 'square');
        break;
      }
      case 'text':
        this.tone(this.master!, 660, 0.06, gain * 0.15, t, 'triangle');
        break;
      case 'alert':
        if (e.team === undefined || e.team === this.viewTeam) this.siren(t);
        break;
    }
    this.played++;
  }

  // ---- weapons
  /** one weapon's report: rifle squads fire short bursts, machine guns longer ones, a sniper one crack with a long
   * echo, a tank a blast that shakes the air, an F-16 the hiss of a missile leaving the rail */
  private gun(voice: GunVoice, p: Place, t: number) {
    const g = p.gain;
    if (voice === 'rifle') {
      const o = this.out(p, 0.25),
        n = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < n; i++) this.crack(o, g * 0.32, t + i * (0.07 + Math.random() * 0.05), 2600);
    } else if (voice === 'mg' || voice === 'cannon') {
      const o = this.out(p, 0.3),
        n = voice === 'mg' ? 6 : 3,
        gap = voice === 'mg' ? 0.055 : 0.13;
      for (let i = 0; i < n; i++) {
        this.crack(o, g * (voice === 'mg' ? 0.26 : 0.4), t + i * gap, voice === 'mg' ? 2000 : 1300);
        if (voice === 'cannon') this.thump(o, 120, 60, 0.12, g * 0.4, t + i * gap);
      }
    } else if (voice === 'sniper') {
      const o = this.out(p, 0.9);
      this.crack(o, g * 0.75, t, 3200);
      this.thump(o, 140, 70, 0.1, g * 0.3, t);
    } else if (voice === 'tank') {
      const o = this.out(p, 0.8);
      this.crack(o, g * 0.8, t, 1800);
      this.noiseHit(o, 0.7, 1400, 'lowpass', g * 0.95, t, 140);
      this.thump(o, 62, 32, 0.6, g * 0.9, t);
    } else if (voice === 'missile') {
      const o = this.out(p, 0.4);
      this.whoosh(o, g * 0.35, t);
      this.noiseHit(o, 0.9, 1800, 'bandpass', g * 0.25, t, 600);
    }
  }

  /** an explosion of radius r: a sharp crack, a heavy body that falls away, a sub-bass punch, and the patter of
   * debris coming down; bigger ones last longer, arrive later from far off, and ring out */
  private explosion(r: number, p: Place, t0: number) {
    const t = t0 + p.delay,
      big = Math.min(1, r / 120),
      g = p.gain * Math.min(1, 0.45 + r / 70);
    const o = this.out(p, 0.6 + big * 0.6);
    this.crack(o, g * 0.8, t, 1500);
    this.noiseHit(o, 0.35 + big * 1.1, 2200, 'lowpass', g, t, 70);
    this.thump(o, 55 - big * 15, 28, 0.4 + big * 0.6, g * 0.95, t);
    const debris = 3 + Math.round(big * 6);
    for (let i = 0; i < debris; i++)
      this.noiseHit(o, 0.03, 2500 + Math.random() * 2500, 'bandpass', g * 0.08, t + 0.25 + Math.random() * (0.4 + big));
  }

  /**
   * Thunder after a lightning flash (render/lightning.ts): `delay` seconds later, a crack when it is near, then a
   * long low roll that comes and goes, panned toward the strike.
   */
  thunder(delay: number, pan: number) {
    if (!this.ctx || !this.sfx) return;
    const t = this.ctx.currentTime + delay,
      near = delay < 1.4;
    const o = this.out({ pan: Math.max(-0.8, Math.min(0.8, pan)), gain: 0.9, cutoff: near ? 5000 : 900, delay: 0 }, 1.8);
    if (near) this.crack(o, 0.5, t, 900);
    for (let i = 0; i < 4; i++) this.noiseHit(o, 1.1 + i * 0.5, 240 - i * 30, 'lowpass', 0.32 - i * 0.05, t + 0.05 + i * 0.45, 50);
    this.thump(o, 42, 24, 2.4, 0.3, t + 0.1);
  }

  /** ammunition cooking off: small sharp pops scattered over a couple of seconds */
  private cookoff(p: Place, t0: number, n: number) {
    const o = this.out(p, 0.5);
    for (let i = 0; i < n; i++) {
      const t = t0 + p.delay + 0.35 + Math.random() * 2.4;
      this.crack(o, p.gain * (0.25 + Math.random() * 0.3), t, 1100 + Math.random() * 900);
      if (Math.random() < 0.4) this.thump(o, 90, 50, 0.15, p.gain * 0.3, t);
    }
  }

  /** shells coming down in view whistle for the last second of their flight */
  private whistles(ps: Projectile[], cx: number, cy: number, viewR: number) {
    for (const p of ps) {
      if (this.whistled.has(p) || p.rocket || p.grenade || p.smoke || p.arc < 20) continue;
      const left = p.dur - p.t;
      if (left > 1.1 || left < 0.25) continue;
      if (Math.hypot(p.tx - cx, p.ty - cy) > viewR * 0.9) continue;
      this.whistled.add(p);
      const c = this.ctx!,
        t = c.currentTime,
        pl = this.place(p.tx, p.ty, cx, cy, viewR),
        o = this.out(pl, 0.3);
      const os = c.createOscillator();
      os.type = 'sine';
      os.frequency.setValueAtTime(1700 + Math.random() * 300, t);
      os.frequency.exponentialRampToValueAtTime(620, t + left);
      const gn = c.createGain();
      gn.gain.setValueAtTime(0.0001, t);
      gn.gain.exponentialRampToValueAtTime(pl.gain * 0.09, t + left * 0.8);
      gn.gain.exponentialRampToValueAtTime(0.0001, t + left);
      os.connect(gn);
      gn.connect(o);
      os.start(t);
      os.stop(t + left + 0.05);
    }
  }

  // ---- engines
  /** the nearest few drones, jets and moving armour in view each get an engine voice */
  private engines(g: Game, v: View, cx: number, cy: number, viewR: number) {
    const PL = v.team;
    const near: { u: Unit; d: number; kind: Engine }[] = [];
    for (const u of g.units) {
      if (u.dead || u.aboard || u.away || u.inside || u.landed || !(u.team === PL || u.seenBy[PL])) continue;
      const kind = engineOf(u);
      if (!kind) continue;
      const d = Math.hypot(u.x - cx, u.y - cy);
      if (d < viewR * 0.75) near.push({ u, d, kind });
    }
    near.sort((a, b) => a.d - b.d);
    for (const l of this.loops.values()) l.seen = false;
    const c = this.ctx!,
      t = c.currentTime;
    for (const { u, d, kind } of near.slice(0, LOOPS)) {
      let l = this.loops.get(u.id);
      if (l && l.kind !== kind) {
        this.stopLoop(u.id);
        l = undefined;
      }
      if (!l) {
        l = this.startLoop(kind, u.x, u.y);
        this.loops.set(u.id, l);
      }
      l.seen = true;
      // Doppler: closing on the listener raises the pitch, going away lowers it
      const vx = u.x - l.px,
        vy = u.y - l.py,
        rx = cx - u.x,
        ry = cy - u.y,
        rl = Math.hypot(rx, ry) || 1;
      const closing = ((vx * rx + vy * ry) / rl) * 60;
      const dop = 1 + Math.max(-0.18, Math.min(0.18, closing / 900));
      l.px = u.x;
      l.py = u.y;
      l.oscs.forEach((o, i) => o.frequency.setTargetAtTime(l!.base[i] * dop, t, 0.08));
      const k = d / (viewR * 0.75);
      l.gain.gain.setTargetAtTime(LOOP_GAIN[kind] * Math.pow(1 - k, 1.6), t, 0.12);
      l.pan.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, (u.x - cx) / (viewR * 0.55))), t, 0.1);
    }
    for (const [id, l] of this.loops) if (!l.seen) this.stopLoop(id);
  }
  private startLoop(kind: Engine, x: number, y: number): Loop {
    const c = this.ctx!,
      t = c.currentTime;
    const gain = c.createGain();
    gain.gain.value = 0;
    const pan = c.createStereoPanner();
    gain.connect(pan);
    pan.connect(this.master!);
    const oscs: OscillatorNode[] = [],
      srcs: AudioBufferSourceNode[] = [],
      base: number[] = [];
    const osc = (type: OscillatorType, f: number, to: AudioNode) => {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.connect(to);
      o.start(t);
      oscs.push(o);
      base.push(f);
      return o;
    };
    const filter = (type: BiquadFilterType, f: number, q = 0.8) => {
      const fl = c.createBiquadFilter();
      fl.type = type;
      fl.frequency.value = f;
      fl.Q.value = q;
      fl.connect(gain);
      return fl;
    };
    const noise = (to: AudioNode) => {
      const s = c.createBufferSource();
      s.buffer = this.noise;
      s.loop = true;
      s.loopStart = Math.random();
      s.connect(to);
      s.start(t, Math.random());
      srcs.push(s);
    };
    const lfo = (f: number, depth: number, param: AudioParam) => {
      const o = c.createOscillator();
      o.frequency.value = f;
      const gd = c.createGain();
      gd.gain.value = depth;
      o.connect(gd);
      gd.connect(param);
      o.start(t);
      oscs.push(o);
      base.push(f);
    };
    if (kind === 'buzz') {
      // an FPV: two angry saw tones a little apart, wobbling as the pilot works the throttle
      const f = filter('bandpass', 1400, 0.9);
      const a = osc('sawtooth', 210 + Math.random() * 40, f),
        b = osc('sawtooth', 423 + Math.random() * 40, f);
      lfo(6 + Math.random() * 3, 14, a.frequency);
      lfo(5 + Math.random() * 3, 25, b.frequency);
    } else if (kind === 'hum') {
      // a recon quad or a bomber: a soft, steady hum of the rotors
      const f = filter('lowpass', 900);
      osc('triangle', 150 + Math.random() * 30, f);
      osc('triangle', 302 + Math.random() * 30, f);
    } else if (kind === 'moped') {
      // a Geran or a fixed-wing drone: the two-stroke "moped" drone, a buzzing saw chopped by the engine's firing
      const f = filter('lowpass', 750);
      const am = c.createGain();
      am.gain.value = 0.6;
      am.connect(f);
      osc('sawtooth', 92 + Math.random() * 10, am);
      osc('square', 46 + Math.random() * 5, am);
      lfo(24, 0.4, am.gain);
    } else if (kind === 'jet') {
      // a jet: a roar of air, a hiss on top, a whine of the turbine
      noise(filter('lowpass', 420, 0.5));
      noise(filter('bandpass', 2600, 0.7));
      osc('sine', 1900, filter('bandpass', 1900, 3));
    } else {
      // a tank or an IFV on the move: the diesel's low growl, and the clatter of the tracks
      const f = filter('lowpass', 240);
      osc('sawtooth', 34 + Math.random() * 6, f);
      osc('sawtooth', 51 + Math.random() * 6, f);
      const clank = c.createGain();
      clank.gain.value = 0.3;
      noise(clank);
      const bp = filter('bandpass', 1800, 1.2);
      clank.disconnect();
      clank.connect(bp);
      lfo(9, 0.3, clank.gain);
    }
    return { kind, gain, pan, oscs, srcs, base, px: x, py: y, seen: true };
  }
  private stopLoop(id: number) {
    const l = this.loops.get(id);
    if (!l) return;
    this.loops.delete(id);
    const t = this.ctx!.currentTime;
    l.gain.gain.setTargetAtTime(0, t, 0.15);
    for (const o of l.oscs) o.stop(t + 0.8);
    for (const s of l.srcs) s.stop(t + 0.8);
  }
  private silenceLoops() {
    if (!this.ctx) return;
    for (const id of [...this.loops.keys()]) this.stopLoop(id);
  }

  // ---- the air
  /** wind always; far-off artillery now and then; birds on a quiet clear day; crickets at night */
  private ambience(g: Game, now: number) {
    const c = this.ctx!,
      t = c.currentTime;
    if (!this.wind) {
      const src = c.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 420;
      const gn = c.createGain();
      gn.gain.value = 0;
      src.connect(f);
      f.connect(gn);
      gn.connect(this.amb!);
      src.start();
      // gusts: a slow swell
      const lfo = c.createOscillator();
      lfo.frequency.value = 0.09;
      const depth = c.createGain();
      depth.gain.value = 180;
      lfo.connect(depth);
      depth.connect(f.frequency);
      lfo.start();
      this.wind = { src, gain: gn };
    }
    this.wind.gain.gain.setTargetAtTime(g.weather.kind === 'clear' ? 0.035 : 0.06, t, 1.5);
    const night = g.isNight();
    if (now > this.nextRumble) {
      // the war going on beyond the map: a dull thud with a long echo, from one side or the other
      this.nextRumble = now + 6000 + Math.random() * 12000;
      const p: Place = { pan: Math.random() * 1.6 - 0.8, gain: 0.25, cutoff: 260, delay: 0 };
      const o = this.out(p, 1.6, 'amb');
      this.noiseHit(o, 1.4, 300, 'lowpass', 0.22, t, 60);
      this.thump(o, 45, 26, 1.1, 0.25, t);
    }
    const quiet = now - this.lastBoomAt > 10000;
    // birdsong only once the guns have been still for a while, like the flocks on the map (render/life.ts)
    if (!night && g.weather.kind === 'clear' && now - this.lastBoomAt > 45000 && now > this.nextBird) {
      this.nextBird = now + 4000 + Math.random() * 7000;
      const p: Place = { pan: Math.random() * 1.4 - 0.7, gain: 0.5, cutoff: 12000, delay: 0 };
      const o = this.out(p, 0.3, 'amb'),
        f0 = 2800 + Math.random() * 1400,
        n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) this.chirp(o, f0 * (1 + (Math.random() - 0.5) * 0.15), t + i * 0.13, 0.03);
    }
    if (night && quiet && now > this.nextCricket) {
      this.nextCricket = now + 700 + Math.random() * 500;
      const p: Place = { pan: Math.random() * 1.2 - 0.6, gain: 0.3, cutoff: 9000, delay: 0 };
      const o = this.out(p, 0.2, 'amb');
      for (let i = 0; i < 3; i++) this.tone(o, 4400, 0.025, 0.012, t + i * 0.045, 'sine');
    }
  }

  /** an air-raid siren: a motor-driven wail that winds up, holds, and winds down, twice */
  private siren(t: number) {
    const c = this.ctx!;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1800;
    const gn = c.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(0.16, t + 0.8);
    gn.gain.setValueAtTime(0.16, t + 7);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + 8.5);
    f.connect(gn);
    gn.connect(this.master!);
    const send = c.createGain();
    send.gain.value = 0.7;
    gn.connect(send);
    send.connect(this.verb!);
    for (const mul of [1, 1.5]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      const f0 = 220 * mul;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f0 * 2.6, t + 2.2);
      o.frequency.setValueAtTime(f0 * 2.6, t + 3);
      o.frequency.exponentialRampToValueAtTime(f0 * 1.3, t + 4.4);
      o.frequency.exponentialRampToValueAtTime(f0 * 2.6, t + 5.6);
      o.frequency.setValueAtTime(f0 * 2.6, t + 6.6);
      o.frequency.exponentialRampToValueAtTime(f0 * 0.8, t + 8.5);
      o.connect(f);
      o.start(t);
      o.stop(t + 8.6);
    }
  }

  private playSub(sub: string, gain: number) {
    const c = this.ctx!,
      t = c.currentTime,
      o = this.master!;
    if (sub === 'kz') {
      this.noiseHit(o, 0.14, 520, 'bandpass', gain * 0.22, t);
      this.tone(o, 180, 0.1, gain * 0.12, t, 'sawtooth');
    } else if (sub === 'ff') {
      for (let i = 0; i < 3; i++) {
        this.tone(o, 920, 0.11, 0.3, t + i * 0.16, 'square');
        this.tone(o, 620, 0.11, 0.3, t + i * 0.16 + 0.08, 'square');
      }
    } else if (sub === 'pilotHit') {
      this.noiseHit(o, 0.6, 1000, 'lowpass', 0.9, t, 110);
      this.thump(o, 48, 30, 0.5, 0.6, t);
      this.sweep(o, 1200, 2400, 0.22, 0.28, t + 0.05);
    } else if (sub === 'goal') {
      for (const [i, f] of [523, 659, 784, 1047].entries()) this.tone(o, f, 0.14, 0.22, t + i * 0.09, 'triangle');
    }
    this.played++;
  }
  private weatherLoop(level: number) {
    if (!this.ctx) return;
    if (!this.sfx) level = 0;
    if (level > 0 && !this.rain) {
      const c = this.ctx,
        src = c.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 1400;
      const gn = c.createGain();
      gn.gain.value = 0;
      src.connect(f);
      f.connect(gn);
      gn.connect(this.amb!);
      src.start();
      this.rain = { src, gain: gn };
    }
    if (this.rain) {
      this.rain.gain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.8);
      if (level === 0 && this.rain.gain.gain.value < 0.002) {
        try {
          this.rain.src.stop();
        } catch {
          /* ignore */
        }
        this.rain = null;
      }
    }
  }
  blip() {
    if (!this.sfx || !this.ctx) return;
    this.tone(this.master!, 660, 0.06, 0.2, this.ctx.currentTime, 'triangle');
  }

  // ---- the building blocks
  /** a supersonic crack: a very short, bright burst of noise */
  private crack(to: AudioNode, gain: number, t: number, hp: number) {
    this.noiseHit(to, 0.018, hp, 'highpass', gain, t);
    this.noiseHit(to, 0.07, 700, 'lowpass', gain * 0.5, t + 0.004);
  }
  /** a falling low sine: the punch felt in the chest */
  private thump(to: AudioNode, f0: number, f1: number, dur: number, gain: number, t: number) {
    const c = this.ctx!,
      o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(to);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  /** a rush of air: noise swept up through a band-pass */
  private whoosh(to: AudioNode, gain: number, t: number) {
    const c = this.ctx!,
      src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.4;
    f.frequency.setValueAtTime(500, t);
    f.frequency.exponentialRampToValueAtTime(3200, t + 0.55);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    src.connect(f);
    f.connect(g);
    g.connect(to);
    src.start(t, Math.random());
    src.stop(t + 0.75);
  }
  /** a bird's chirp: a quick rising whistle */
  private chirp(to: AudioNode, f: number, t: number, gain: number) {
    const c = this.ctx!,
      o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 1.35, t + 0.07);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(g);
    g.connect(to);
    o.start(t);
    o.stop(t + 0.1);
  }
  /** a burst of filtered noise; with `f1`, the filter sweeps from f0 down to f1 */
  private noiseHit(
    to: AudioNode,
    dur: number,
    f0: number,
    type: BiquadFilterType,
    gain: number,
    t: number,
    f1?: number
  ) {
    const c = this.ctx!,
      src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    f.Q.value = type === 'bandpass' ? 2 : 0.7;
    const g = c.createGain();
    g.gain.setValueAtTime(Math.max(0.0002, gain), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(to);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.02);
  }
  private tone(to: AudioNode, freq: number, dur: number, gain: number, t: number, type: OscillatorType) {
    const c = this.ctx!,
      o = c.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(Math.max(0.0002, gain), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(to);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  private sweep(to: AudioNode, f0: number, f1: number, dur: number, gain: number, t: number) {
    const c = this.ctx!,
      o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(to);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  /** the click and hiss of a radio keyed on or off, before and after a voice */
  private squelch() {
    if (!this.ctx || !this.sfx) return;
    const t = this.ctx.currentTime,
      v = settings.volume.voice;
    if (v <= 0) return;
    this.noiseHit(this.master!, 0.09, 2600, 'bandpass', 0.07 * v, t);
    this.tone(this.master!, 1150, 0.02, 0.05 * v, t, 'square');
  }

  // ---- speech
  private onBark(e: Effect, g: Game, v: View) {
    if (!this.voice || settings.volume.voice <= 0 || !('speechSynthesis' in window)) return;
    const own = e.team === v.team;
    if (!own && !g.inVision(v.team, e.x, e.y)) return;
    const kind = e.sub || 'ack';
    const pri = (PRIORITY[kind] || 1) - (own ? 0 : 1);
    if (!this.queued || pri >= this.queued.pri) this.queued = { text: e.text || '', team: e.team ?? 0, pri };
  }
  private say(text: string, team: number, now: number) {
    try {
      const synth = window.speechSynthesis;
      if (!synth) return;
      const voices = synth.getVoices();
      const want = team === 0 ? 'uk' : 'ru';
      const voice = voices.find(vc => vc.lang.toLowerCase().startsWith(want)) || null;
      const u = new SpeechSynthesisUtterance(voice ? BARKS_TTS[text] || text : text);
      if (voice) u.voice = voice;
      u.lang = voice ? voice.lang : 'en-US';
      u.rate = 1.05;
      u.pitch = team === 0 ? 1.0 : 0.85;
      u.volume = 0.9 * settings.volume.voice;
      // over the radio: keyed on, and off again when the line ends
      this.squelch();
      u.onend = () => this.squelch();
      synth.speak(u);
      this.lastSpeech = now;
      this.spoken++;
    } catch {
      /* ignore */
    }
  }
  cancelSpeech() {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      /* ignore */
    }
    this.queued = null;
    this.narrating = false;
  }
  /** true while a briefing line is being read aloud */
  narrating = false;
  /** true once the current line actually started being spoken (so a silent engine falls back to reading time) */
  narrateSpoke = false;
  /** briefing narration in the default (English) voice; `narrating` clears when the line ends (or on error/cancel) */
  narrate(text: string) {
    this.narrating = false;
    this.narrateSpoke = false;
    if (!this.voice || settings.volume.voice <= 0 || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.0;
      u.pitch = 0.95;
      u.volume = 0.9 * settings.volume.voice;
      u.onstart = () => {
        this.narrating = true;
        this.narrateSpoke = true;
      };
      u.onend = () => {
        this.narrating = false;
      };
      u.onerror = () => {
        this.narrating = false;
      };
      this.narrating = true;
      synth.speak(u);
      this.lastSpeech = performance.now();
      // if the engine never starts (no voices, blocked audio), do not hold the briefing forever
      setTimeout(() => {
        if (this.narrating && !synth.speaking && !synth.pending) this.narrating = false;
      }, 2500);
    } catch {
      this.narrating = false;
    }
  }
  dispose() {
    this.cancelSpeech();
    this.silenceLoops();
    for (const l of [this.rain, this.wind])
      try {
        l?.src.stop();
      } catch {
        /* ignore */
      }
    this.rain = null;
    this.wind = null;
    try {
      this.ctx?.close();
    } catch {
      /* ignore */
    }
    this.ctx = null;
  }
}

/** how loud each engine is, close up */
const LOOP_GAIN: Record<Engine, number> = { buzz: 0.05, hum: 0.035, moped: 0.07, jet: 0.09, diesel: 0.08 };
