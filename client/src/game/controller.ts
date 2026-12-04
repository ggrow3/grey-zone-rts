// Player input: camera, selection, hotkeys, and turning clicks into simulation commands.
import { fieldTroops } from './troops';
import { canHold, occupants } from './sim/garrison';
import { sendable } from './sim/nato';
import {
  UNITS,
  STRUCTS,
  HOTKEYS,
  drawR,
  MODE_SET_OF,
  MODE_SETS,
  POI_KINDS,
  buildMeta,
  UPGRADES_TO,
  KIT_TYPES,
} from './data';
import type { Kit } from './data';
import type { FormationType } from './data';
import { W, H } from './map';
import { clamp, dist } from './dmath';
import type { Game } from './sim';
import type { Entity, Unit, Struct, Command, Poi, PoiKind } from './types';
import type { View, Mate } from './render';
import { parallaxOf, holderOf } from './render';
import type { Session } from './session';
import { ZOOM } from './zoom';

/** what the marker wheel is opened on: a spot, or a thing there, or a marker already on the map */
export interface PoiPick {
  /** where on the stage to show the wheel */
  sx: number;
  sy: number;
  x: number;
  y: number;
  targetId?: number;
  /** the order that fits what was clicked */
  suggest: PoiKind;
  /** an existing marker under the click: the wheel offers to clear it */
  poi?: Poi;
}

export class Controller {
  view: View;
  formationType: FormationType = 'wedge';
  groups: Record<string, Unit[]> = {};
  /** camera spots saved on F1 to F4 */
  camSpots: Record<string, { x: number; y: number; z: number }> = {};
  /** the group last recalled and when, so a second tap can jump the camera to it */
  private lastGroup = '';
  private lastGroupAt = 0;
  keys: Record<string, boolean> = {};
  cmdTab: 'build' | 'procure' | 'trade' = 'build';
  /** next left click on the map picks the strike point (glide bomb) or the enemy building (missile) */
  strikeMode: 'kab' | 'iskander' | null = null;
  /** next left click is the far end of a patrol (X) */
  patrolMode = false;
  /** watching two bots: selection and camera work, orders are dropped */
  spectator = false;
  /** next left click is an attack-move destination (Q) */
  get amoveMode(): boolean {
    return this.view.amoveMode;
  }
  set amoveMode(v: boolean) {
    this.view.amoveMode = v;
  }
  private idleIdx = 0;
  /** the selection last told to the simulation (null: nothing told yet), and when */
  private claimSig: string | null = null;
  private claimAt = 0;
  private poiIdx = 0;
  private pan: { mx: number; my: number; cx: number; cy: number } | null = null;
  /** stick input goes out once a turn while piloting; the zoom to restore when the sticks are handed back */
  private steerT = 0;
  private zoomBefore = 1;
  onMessage: (text: string) => void = () => {};
  onSelectionChange: () => void = () => {};
  onToggle: (panel: 'tech' | 'manual' | 'pause' | 'legend' | 'audio' | 'log' | 'speed') => void = () => {};
  /** Alt+click: the page shows the marker wheel for this pick */
  onPoiWheel: (pick: PoiPick) => void = () => {};

  constructor(
    public session: Session,
    team: number
  ) {
    this.view = {
      team,
      seat: -1,
      mates: [],
      cam: { x: 0, y: 0, z: ZOOM.base },
      vw: 800,
      vh: 600,
      dpr: 1,
      selection: [],
      placing: null,
      mouse: { x: 0, y: 0, inside: false },
      bombardMode: false,
      smokeMode: false,
      mineMode: false,
      drag: null,
      marker: null,
      pilot: null,
      pilotTarget: null,
      pilotDive: null,
      amoveMode: false,
    };
  }
  get pilot(): Unit | null {
    return this.view.pilot;
  }
  get game(): Game {
    return this.session.game;
  }
  get team(): number {
    return this.view.team;
  }
  get selection(): Entity[] {
    return this.view.selection;
  }
  /** what a teammate holds never enters the selection; told only when nothing else was picked */
  set selection(v: Entity[]) {
    v = v.filter(e => !(e.isUnit && (e.aboard || e.inside)));
    const free = v.filter(e => !holderOf(this.view, e));
    if (!free.length && v.length) this.onMessage(this.heldText(v));
    this.view.selection = free;
    this.onSelectionChange();
  }

  // ---- two players on one side
  /** an online match with a teammate: this player's seat and the others of the side */
  setSeats(seat: number, mates: Mate[]) {
    this.view.seat = seat;
    this.view.mates = mates;
  }
  /** there is another player on this side */
  get shared(): boolean {
    return this.view.mates.length > 0;
  }
  private heldText(list: Entity[]): string {
    const held = list.filter(e => holderOf(this.view, e)),
      who = holderOf(this.view, held[0])!.name;
    if (held.length === 1) {
      const e = held[0];
      return who + ' has that ' + (e.isUnit ? e.def.label[e.team] : e.def.label) + ' selected';
    }
    return who + ' has those ' + held.length + ' selected';
  }
  /** tell the simulation what is selected, so it is held for this player; at most once a turn */
  private syncClaim() {
    if (!this.shared || this.spectator) return;
    const sig = this.view.selection.map(e => e.id).join(',');
    if (sig === this.claimSig) return;
    const now = performance.now();
    if (now - this.claimAt < 100) return;
    this.claimSig = sig;
    this.claimAt = now;
    this.submit({ kind: 'claim', ids: this.ids(this.view.selection) });
  }
  /** this side's point of interest under a map point, if any */
  poiAt(x: number, y: number): Poi | null {
    const r = Math.max(16, 16 / this.view.cam.z);
    let best: Poi | null = null,
      bd = r;
    for (const p of this.game.pois)
      if (p.team === this.team) {
        const d = dist(p, { x, y });
        if (d <= bd) {
          bd = d;
          best = p;
        }
      }
    return best;
  }
  /** Alt+click: work out what was clicked and ask the page for the marker wheel */
  openPoiWheel(x: number, y: number, sx: number, sy: number) {
    if (!this.shared) return this.onMessage('Markers are for a teammate: there is no one else on your side');
    if (this.spectator || this.view.pilot) return;
    const poi = this.poiAt(x, y);
    if (poi) return this.onPoiWheel({ sx, sy, x: poi.x, y: poi.y, suggest: poi.what, poi });
    const enemy = this.findEnemyAt(x, y);
    if (enemy) return this.onPoiWheel({ sx, sy, x: enemy.x, y: enemy.y, targetId: enemy.id, suggest: 'attack' });
    const own = this.game.structs.find(s => s.team === this.team && !s.dead && dist(s, { x, y }) <= s.r);
    if (own) return this.onPoiWheel({ sx, sy, x: own.x, y: own.y, targetId: own.id, suggest: 'defend' });
    this.onPoiWheel({ sx, sy, x, y, suggest: 'go' });
  }
  setPoi(what: PoiKind, x: number, y: number, targetId?: number) {
    this.submit({ kind: 'poi', what, x, y, targetId });
  }
  clearPoi(id: number) {
    this.submit({ kind: 'poiClear', id });
  }
  /** /: the camera goes to the teammate's newest marker, then the one before, and round again */
  jumpToPoi() {
    const mine = this.game.pois.filter(p => p.team === this.team);
    const theirs = mine.filter(p => p.seat !== this.view.seat);
    const list = (theirs.length ? theirs : mine).slice().reverse();
    if (!list.length) return this.onMessage('No markers on the map (Alt+click places one for your teammate)');
    const p = list[this.poiIdx++ % list.length];
    this.centerOn(p.x, p.y);
    const who = p.seat === this.view.seat ? 'You' : this.view.mates.find(m => m.seat === p.seat)?.name || 'Teammate';
    this.onMessage(who + ': ' + POI_KINDS.find(k => k.key === p.what)!.label);
  }
  submit(cmd: Command) {
    if (this.spectator) return;
    this.session.submit(cmd);
  }
  ids(list: Entity[]): number[] {
    return list.map(e => e.id);
  }

  // ---- camera
  resize(vw: number, vh: number, dpr: number) {
    this.view.vw = vw;
    this.view.vh = vh;
    this.view.dpr = dpr;
    this.clampCam();
  }
  clampCam() {
    const { cam, vw, vh } = this.view,
      cw = vw / cam.z,
      ch = vh / cam.z;
    cam.x = cw >= W ? (W - cw) / 2 : clamp(cam.x, 0, W - cw);
    cam.y = ch >= H ? (H - ch) / 2 : clamp(cam.y, 0, H - ch);
  }
  toWorld(mx: number, my: number) {
    const { cam } = this.view;
    return { x: mx / cam.z + cam.x, y: my / cam.z + cam.y };
  }
  zoomAt(factor: number, mx: number, my: number) {
    const { cam } = this.view,
      before = this.toWorld(mx, my);
    cam.z = clamp(cam.z * factor, ZOOM.min, ZOOM.max);
    cam.x = before.x - mx / cam.z;
    cam.y = before.y - my / cam.z;
    this.clampCam();
  }
  centerOn(x: number, y: number) {
    const { cam, vw, vh } = this.view;
    cam.x = x - vw / (2 * cam.z);
    cam.y = y - vh / (2 * cam.z);
    this.clampCam();
  }
  goHome() {
    const hq = this.game.hq(this.team);
    if (hq) this.centerOn(hq.x, hq.y);
  }
  handleCamera(dt: number) {
    const { cam, vw, vh, mouse, drag } = this.view,
      k = this.keys;
    if (this.view.pilot) {
      this.flyPilot(dt);
      return;
    }
    const sp = (560 * dt) / cam.z;
    if (k.ArrowLeft || k.KeyA) cam.x -= sp;
    if (k.ArrowRight || k.KeyD) cam.x += sp;
    if (k.ArrowUp || k.KeyW) cam.y -= sp;
    if (k.ArrowDown || k.KeyS) cam.y += sp;
    if (mouse.inside && !drag && !this.pan) {
      const m = 26;
      if (mouse.x < m) cam.x -= sp;
      if (mouse.x > vw - m) cam.x += sp;
      if (mouse.y < m) cam.y -= sp;
      if (mouse.y > vh - m) cam.y += sp;
    }
    this.clampCam();
  }
  /** drop dead entities from the selection and groups; called every frame */
  prune() {
    const before = this.view.selection.length;
    // a teammate who selected the same thing in the same instant and was first keeps it
    const lost = this.view.selection.filter(e => !e.dead && holderOf(this.view, e));
    if (lost.length) this.onMessage(this.heldText(lost));
    this.view.selection = this.view.selection.filter(
      e => !e.dead && !holderOf(this.view, e) && !(e.isUnit && (e.aboard || e.inside))
    );
    if (this.view.selection.length !== before) this.onSelectionChange();
    this.syncClaim();
    for (const k in this.groups) this.groups[k] = this.groups[k].filter(u => !u.dead);
    const v = this.view;
    if (v.pilot && (v.pilot.dead || v.pilot.grounded || v.pilot.landed))
      this.releasePilot(
        v.pilot.dead
          ? v.pilot.def.kamikaze && v.pilot.hp > 0
            ? 'Impact. Sticks handed back.'
            : 'Drone lost. Sticks handed back.'
          : 'The drone is down for charging: sticks handed back'
      );
    if (v.pilotTarget && v.pilotTarget.dead) {
      v.pilotTarget = null;
      if (v.pilot) this.onMessage('Target destroyed');
    }
  }

  // ---- pilot mode: a human on the sticks of one drone
  /** take the sticks of the selected drone, or hand them back */
  togglePilot() {
    if (this.view.pilot) return this.releasePilot('Sticks handed back');
    const g = this.game;
    const u = this.selUnits().find(
      x =>
        x.def.air &&
        !x.def.auto &&
        !x.def.fighter &&
        !x.grounded &&
        !x.landed &&
        !x.dead &&
        !(g.needsOperator(x.def, x.team) && (!x.operator || x.operator.dead))
    );
    if (!u)
      return this.onMessage(
        this.selUnits().some(x => x.def.air)
          ? 'That drone cannot take a pilot right now: it is grounded, charging, or has no squad'
          : 'Select an airborne drone first (Y)'
      );
    const v = this.view;
    v.pilot = u;
    v.pilotTarget = null;
    v.pilotDive = null;
    this.selection = [u];
    this.zoomBefore = v.cam.z;
    if (v.cam.z < 1.4 * ZOOM.base) v.cam.z = 1.4 * ZOOM.base;
    v.placing = null;
    v.bombardMode = false;
    this.strikeMode = null;
    v.drag = null;
    this.steerT = 0.1;
    this.onMessage(
      'You have the sticks of the ' +
        u.def.label[u.team] +
        ': it flies to your cursor. Left-click ' +
        (u.def.kamikaze ? 'a target to attack, or the ground to dive on it' : 'a target to attack') +
        '. Y or Esc hands it back.'
    );
    this.onSelectionChange();
  }
  releasePilot(text?: string) {
    const v = this.view;
    if (!v.pilot) return;
    v.pilot = null;
    v.pilotTarget = null;
    v.pilotDive = null;
    v.cam.z = this.zoomBefore;
    this.clampCam();
    if (text) this.onMessage(text);
    this.onSelectionChange();
  }
  /** camera follows the drone; the stick position goes to the simulation once a turn */
  private flyPilot(dt: number) {
    const v = this.view,
      u = v.pilot!,
      { cam, vw, vh } = v;
    const tx = u.x - vw / (2 * cam.z),
      ty = u.y - vh / (2 * cam.z),
      k = Math.min(1, dt * 7);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
    this.clampCam();
    this.steerT -= dt;
    if (this.steerT > 0) return;
    this.steerT = 0.1;
    if (v.pilotTarget && !v.pilotTarget.dead) {
      this.submit({ kind: 'steer', id: u.id, x: v.pilotTarget.x, y: v.pilotTarget.y, targetId: v.pilotTarget.id });
      return;
    }
    if (v.pilotDive) {
      this.submit({ kind: 'steer', id: u.id, x: v.pilotDive.x, y: v.pilotDive.y, dive: true });
      return;
    }
    if (!v.mouse.inside) {
      this.submit({ kind: 'steer', id: u.id, x: u.x, y: u.y });
      return;
    }
    const w = this.toWorld(v.mouse.x, v.mouse.y);
    this.submit({ kind: 'steer', id: u.id, x: clamp(w.x, 6, W - 6), y: clamp(w.y, 6, H - 6) });
  }
  /** the pilot clicks: an enemy becomes the target, the ground becomes a dive point for a kamikaze drone */
  private pilotClick(x: number, y: number) {
    const v = this.view,
      u = v.pilot!;
    const t = this.findEnemyAt(x, y);
    if (t) {
      if (!this.game.canHitTarget(u, t))
        return this.onMessage('This drone cannot hit that: ' + (t.isUnit ? t.def.label[t.team] : t.def.label));
      if (!this.game.inLink(u, t))
        return this.onMessage("Beyond the squad's control range: move the squad closer or pick a nearer target");
      v.pilotTarget = t;
      v.pilotDive = null;
      this.steerT = 0;
      this.onMessage('Attacking the ' + (t.isUnit ? t.def.label[t.team] : t.def.label));
    } else if (u.def.kamikaze) {
      v.pilotDive = { x, y };
      v.pilotTarget = null;
      this.steerT = 0;
      this.onMessage('Diving on the point: right-click to pull up');
    }
  }

  // ---- postures
  /** switch these units (or the selection) to a mode; only units whose type has it are affected */
  setMode(mode: string, units?: Unit[]) {
    const list = (units || this.selUnits()).filter(u => {
      const s = MODE_SET_OF[u.type];
      return s && MODE_SETS[s].some(m => m.key === mode);
    });
    if (!list.length) return this.onMessage('Nothing selected can switch to that');
    this.submit({ kind: 'mode', ids: this.ids(list), mode });
  }
  /** R: every kind of unit in the selection steps to its next posture */
  cycleMode() {
    const g = this.game,
      sets = new Map<string, Unit[]>();
    for (const u of this.selUnits()) {
      const s = MODE_SET_OF[u.type];
      if (s) (sets.get(s) || sets.set(s, []).get(s)!).push(u);
    }
    if (!sets.size) return this.onMessage('Nothing selected has postures to switch (R)');
    for (const [s, list] of sets) {
      const defs = MODE_SETS[s],
        i = defs.findIndex(m => m.key === g.modeOf(list[0]));
      this.submit({ kind: 'mode', ids: this.ids(list), mode: defs[(i + 1) % defs.length].key });
    }
  }

  // ---- mouse
  mouseDown(px: number, py: number, button: number, shift: boolean, alt = false, ctrl = false) {
    const w = this.toWorld(px, py);
    if (button === 0) {
      if (alt && !this.view.pilot) {
        this.openPoiWheel(w.x, w.y, px, py);
        return;
      }
      if (this.view.pilot) {
        this.pilotClick(w.x, w.y);
        return;
      }
      if (this.strikeMode) {
        const m = this.strikeMode;
        this.strikeMode = null;
        if (m === 'kab') this.submit({ kind: 'kab', x: w.x, y: w.y });
        else {
          const t = this.findEnemyAt(w.x, w.y);
          if (t && t.isStruct) this.submit({ kind: 'iskander', targetId: t.id });
          else this.onMessage('Missiles need an enemy building: click one');
        }
        this.onSelectionChange();
        return;
      }
      if (this.view.bombardMode) {
        this.view.bombardMode = false;
        this.bombardAt(w.x, w.y);
        return;
      }
      if (this.view.smokeMode) {
        this.view.smokeMode = false;
        this.smokeAt(w.x, w.y);
        this.onSelectionChange();
        return;
      }
      if (this.view.mineMode) {
        this.view.mineMode = false;
        const bombers = this.selUnits().filter(u => u.def.minelayer);
        if (bombers.length) this.submit({ kind: 'mine', ids: this.ids(bombers), x: w.x, y: w.y });
        this.onSelectionChange();
        return;
      }
      if (this.amoveMode) {
        this.amoveMode = false;
        this.attackMove(w.x, w.y, shift);
        this.onSelectionChange();
        return;
      }
      if (this.patrolMode) {
        // Shift keeps the mode on, so a round of several points can be clicked out
        this.patrolMode = shift;
        this.patrolTo(w.x, w.y, shift);
        this.onSelectionChange();
        return;
      }
      if (this.view.placing) {
        this.tryPlace(w.x, w.y, shift, ctrl);
        return;
      }
      this.view.drag = { x0: w.x, y0: w.y, x1: w.x, y1: w.y };
      (this.view.drag as { shift?: boolean }).shift = shift;
    } else if (button === 1) {
      this.pan = { mx: px, my: py, cx: this.view.cam.x, cy: this.view.cam.y };
    }
  }
  mouseMove(px: number, py: number) {
    const m = this.view.mouse;
    m.x = px;
    m.y = py;
    m.inside = true;
    if (this.view.drag) {
      const w = this.toWorld(px, py);
      this.view.drag.x1 = w.x;
      this.view.drag.y1 = w.y;
    }
    if (this.pan) {
      this.view.cam.x = this.pan.cx - (px - this.pan.mx) / this.view.cam.z;
      this.view.cam.y = this.pan.cy - (py - this.pan.my) / this.view.cam.z;
      this.clampCam();
    }
  }
  mouseUp(button: number) {
    if (button === 1) this.pan = null;
    if (button === 0 && this.view.drag) {
      const d = this.view.drag as { x0: number; y0: number; x1: number; y1: number; shift?: boolean };
      this.view.drag = null;
      if (Math.abs(d.x1 - d.x0) < 5 && Math.abs(d.y1 - d.y0) < 5) this.clickSelect(d.x1, d.y1, !!d.shift);
      else
        this.boxSelect(
          Math.min(d.x0, d.x1),
          Math.min(d.y0, d.y1),
          Math.max(d.x0, d.x1),
          Math.max(d.y0, d.y1),
          !!d.shift
        );
    }
  }
  mouseLeave() {
    this.view.mouse.inside = false;
  }
  /** `everywhere` (Ctrl held): every unit of the type on the whole map, not only those on screen */
  doubleClick(px: number, py: number, everywhere = false) {
    if (this.view.pilot) return;
    const w = this.toWorld(px, py),
      { cam, vw, vh } = this.view,
      g = this.game,
      PL = this.team;
    const onScreen = (u: Unit) =>
      (u.x - cam.x) * cam.z >= 0 &&
      (u.x - cam.x) * cam.z <= vw &&
      (u.y - cam.y) * cam.z >= 0 &&
      (u.y - cam.y) * cam.z <= vh;
    // the unit under the cursor, ground units first like a single click; every unit of that type on screen joins the selection
    let hit: Unit | null = null,
      bd = Infinity;
    for (const u of g.units)
      if (u.team === PL && !u.dead && !u.aboard && !u.inside && !u.def.auto) {
        const dd = dist(parallaxOf(u, this.view), w) + (u.def.air ? 3 : 0);
        if (dd <= drawR(u.def) + 8 && dd < bd) {
          bd = dd;
          hit = u;
        }
      }
    const picked = g.units.filter(
      u =>
        u.team === PL &&
        !u.dead &&
        !u.def.auto &&
        !u.carriedBy &&
        ((everywhere && !!hit) || onScreen(u)) &&
        (hit ? u.type === hit.type : u.def.air) &&
        !holderOf(this.view, u)
    );
    if (!picked.length && hit) return this.onMessage(this.heldText([hit]));
    if (!picked.length) return this.onMessage('No drones on screen');
    this.selection = g.expandSwarms(picked);
    this.view.drag = null;
    this.onMessage(
      picked.length +
        ' ' +
        (hit ? UNITS[hit.type].label[PL] : 'drone') +
        (picked.length > 1 ? 's' : '') +
        ' selected' +
        (everywhere && hit ? ' across the map' : '')
    );
  }
  /** `: everything of yours that takes orders, wherever it is */
  selectArmy() {
    if (this.view.pilot) return;
    const all = this.game.units.filter(
      u => u.team === this.team && !u.dead && !u.def.auto && !u.carriedBy && !u.aboard && !holderOf(this.view, u)
    );
    if (!all.length) return this.onMessage('Nothing to select');
    this.selection = all;
    this.onMessage('Whole army selected: ' + all.length + ' units');
  }
  /**
   * the top bar's "All troops" button: every soldier and vehicle of yours on the ground, wherever it is. Drones and
   * aircraft stay out (` takes them too), and so do squads sheltering in buildings, which an order would pull out.
   */
  selectTroops() {
    if (this.view.pilot) return;
    const { all: field, housed } = fieldTroops(this.game.units, this.team);
    const all = field.filter(u => !holderOf(this.view, u));
    if (!all.length) return this.onMessage(housed ? 'Every squad is in a building' : 'No troops to select');
    this.selection = all;
    this.view.drag = null;
    this.onMessage('All troops selected: ' + all.length + (housed ? ' (' + housed + ' left in buildings)' : ''));
  }
  /** a digit: recall the group; the same digit again within a moment moves the camera to it */
  private recallGroup(k: string) {
    const list = (this.groups[k] || []).filter(u => !u.dead);
    if (!list.length) return;
    const now = performance.now();
    if (this.lastGroup === k && now - this.lastGroupAt < 400) {
      this.centerOn(list.reduce((a, u) => a + u.x, 0) / list.length, list.reduce((a, u) => a + u.y, 0) / list.length);
    }
    this.lastGroup = k;
    this.lastGroupAt = now;
    this.selection = list;
  }
  /** F1 to F4 go to a saved camera spot; with Shift they save the present one */
  private camSpot(k: string, save: boolean) {
    const { cam, vw, vh } = this.view;
    if (save) {
      this.camSpots[k] = { x: cam.x + vw / (2 * cam.z), y: cam.y + vh / (2 * cam.z), z: cam.z };
      return this.onMessage('Camera spot ' + k + ' saved');
    }
    const s = this.camSpots[k];
    if (!s) return this.onMessage('No camera spot on ' + k + ' yet: Shift+' + k + ' saves this view');
    if (this.view.pilot) return;
    cam.z = s.z;
    this.centerOn(s.x, s.y);
  }
  contextMenu(px: number, py: number, ctrl: boolean, shift = false) {
    if (this.view.pilot) {
      const v = this.view;
      if (v.pilotTarget || v.pilotDive) {
        v.pilotTarget = null;
        v.pilotDive = null;
        this.steerT = 0;
        this.onMessage('Let go: flying to the cursor');
      }
      return;
    }
    if (this.strikeMode) {
      this.strikeMode = null;
      this.onSelectionChange();
      return;
    }
    if (this.amoveMode) {
      this.amoveMode = false;
      this.onSelectionChange();
      return;
    }
    if (this.patrolMode) {
      this.patrolMode = false;
      this.onSelectionChange();
      return;
    }
    if (this.view.placing) {
      this.view.placing = null;
      this.onSelectionChange();
      return;
    }
    if (this.view.smokeMode || this.view.mineMode) {
      this.view.smokeMode = false;
      this.view.mineMode = false;
      this.onSelectionChange();
      return;
    }
    const w = this.toWorld(px, py);
    if (this.view.bombardMode) {
      this.view.bombardMode = false;
      return this.bombardAt(w.x, w.y);
    }
    this.issueCommand(w.x, w.y, ctrl, shift);
  }
  wheel(deltaY: number, px: number, py: number) {
    this.zoomAt(Math.exp(-deltaY * 0.0012), px, py);
  }
  minimapDown(fx: number, fy: number, button: number) {
    const wx = fx * W,
      wy = fy * H;
    if (button === 2) {
      this.issueCommand(wx, wy, false);
      return;
    }
    this.centerOn(wx, wy);
  }

  // ---- selection
  clickSelect(x: number, y: number, shift: boolean) {
    const g = this.game,
      PL = this.team;
    // aircraft hover over squads: prefer the ground unit under the click unless the drone itself was hit dead centre
    let best: Entity | null = null,
      bd = Infinity;
    for (const u of g.units)
      if (u.team === PL && !u.dead && !u.aboard && !u.inside && !u.def.auto) {
        const dd = dist(parallaxOf(u, this.view), { x, y }) + (u.def.air ? 3 : 0);
        if (dd <= drawR(u.def) + 5 && dd < bd) {
          bd = dd;
          best = u;
        }
      }
    // own buildings, and civilian ones with the player's squads inside
    if (!best)
      for (const s of g.structs)
        if (!s.dead && dist(s, { x, y }) <= s.r && (s.team === PL || (s.civ && this.holdsSquads(s)))) best = s;
    if (!best) {
      if (!shift) this.selection = [];
      else this.onSelectionChange();
      return;
    }
    // a click on something the teammate holds says so and leaves the selection as it was
    if (holderOf(this.view, best)) return this.onMessage(this.heldText([best]));
    let sel = this.view.selection;
    if (shift) {
      const i = sel.indexOf(best);
      if (i >= 0) sel = sel.filter(e => e !== best);
      else if (best.isUnit) sel = sel.filter(e => e.isUnit).concat([best]);
      else sel = [best];
    } else sel = [best];
    if (best.isUnit) sel = g.expandSwarms(sel.filter(e => e.isUnit) as Unit[]);
    this.selection = sel;
  }
  boxSelect(x0: number, y0: number, x1: number, y1: number, shift: boolean) {
    const g = this.game,
      PL = this.team;
    const found = g.units.filter(
      u =>
        u.team === PL &&
        !u.dead &&
        !u.aboard &&
        !u.inside &&
        !u.def.auto &&
        u.x >= x0 &&
        u.x <= x1 &&
        u.y >= y0 &&
        u.y <= y1
    );
    let sel: Entity[];
    if (!found.length && !shift) sel = [];
    else if (shift) {
      const base = this.view.selection.filter(e => e.isUnit) as Unit[];
      for (const u of found) if (!base.includes(u)) base.push(u);
      sel = base;
    } else sel = found;
    this.selection = g.expandSwarms(sel as Unit[]);
  }
  findEnemyAt(x: number, y: number): Entity | null {
    const g = this.game,
      PL = this.team,
      EN = 1 - PL;
    let best: Entity | null = null,
      bd = Infinity;
    for (const u of g.units)
      if (u.team === EN && !u.dead && !u.aboard && u.seenBy[PL]) {
        const dd = dist(parallaxOf(u, this.view), { x, y });
        if (dd <= drawR(u.def) + 7 && dd < bd) {
          bd = dd;
          best = u;
        }
      }
    if (!best)
      for (const s of g.structs) if (s.team === EN && !s.dead && s.known[PL] && dist(s, { x, y }) <= s.r + 4) best = s;
    return best;
  }
  selUnits(): Unit[] {
    return this.view.selection.filter(e => e.isUnit && !e.dead) as Unit[];
  }
  /** does this building hold any of the player's squads */
  holdsSquads(s: Struct): boolean {
    return occupants(this.game, s).some(u => u.team === this.team);
  }
  /** the selected buildings that hold the player's squads */
  selShelters(): Struct[] {
    return this.view.selection.filter(e => e.isStruct && this.holdsSquads(e)) as Struct[];
  }
  /** U with a building selected: the player's squads inside come out */
  leaveSelected() {
    const s = this.selShelters();
    if (!s.length) return this.onMessage('Nobody of yours is inside');
    this.submit({ kind: 'leave', ids: this.ids(s) });
  }
  selFactories(): Struct[] {
    return this.view.selection.filter(e => e.isStruct && !e.dead && e.def.produces) as Struct[];
  }

  // ---- commands
  issueCommand(x: number, y: number, ctrl: boolean, shift = false) {
    const units = this.selUnits();
    if (ctrl && units.some(e => e.def.indirect)) return this.bombardAt(x, y);
    // a right-click on a marker nobody has taken sends the selection to carry it out
    const poi = !shift && units.length ? this.poiAt(x, y) : null;
    if (poi && poi.takenBy === undefined) {
      this.submit({ kind: 'poiTake', id: poi.id, ids: this.ids(units), formation: this.formationType });
      return;
    }
    if (shift && units.length) {
      this.submit({ kind: 'move', ids: this.ids(units), x, y, formation: this.formationType, queue: true });
      return;
    }
    if (!units.length) {
      const fac = this.selFactories();
      if (fac.length) this.submit({ kind: 'rally', ids: this.ids(fac), x, y });
      return;
    }
    const enemy = this.findEnemyAt(x, y);
    if (enemy) {
      this.submit({ kind: 'attack', ids: this.ids(units), targetId: enemy.id });
      return;
    }
    // one of your own under the click: stay with it (a column to escort, a building to guard)
    const own = this.findOwnAt(x, y, units);
    // a building squads can shelter in (their own, or a civilian one), and squads selected: they go in
    const shelter = this.findShelterAt(x, y);
    if (shelter && units.some(u => u.def.troop)) {
      const squads = units.filter(u => u.def.troop);
      this.submit({ kind: 'garrison', ids: this.ids(squads), targetId: shelter.id });
      this.onMessage('Into the ' + shelter.def.label + ': select the building and press U to bring them out');
      return;
    }
    // a vehicle with seats, and squads selected: they get in; anything else selected follows it
    if (own && own.isUnit && own.def.seats && units.some(u => u.def.troop)) {
      const squads = units.filter(u => u.def.troop),
        rest = units.filter(u => !u.def.troop);
      this.submit({ kind: 'board', ids: this.ids(squads), targetId: own.id });
      if (rest.length) this.submit({ kind: 'follow', ids: this.ids(rest), targetId: own.id });
      this.onMessage('Boarding the ' + own.def.label[own.team] + ': U with the vehicle selected to dismount');
      return;
    }
    if (own) {
      this.submit({ kind: 'follow', ids: this.ids(units), targetId: own.id });
      this.onMessage(
        (own.isStruct ? 'Guarding the ' : 'Following the ') + (own.isUnit ? own.def.label[own.team] : own.def.label)
      );
      return;
    }
    this.submit({ kind: 'move', ids: this.ids(units), x, y, formation: this.formationType });
  }
  /** a building under a map point that the player's squads may go into */
  findShelterAt(x: number, y: number): Struct | null {
    const g = this.game,
      PL = this.team;
    for (const s of g.structs) if (canHold(s) && (s.civ || s.team === PL) && dist(s, { x, y }) <= s.r) return s;
    return null;
  }
  /** one of the player's own units (trucks too) or buildings under a map point, other than the units given */
  findOwnAt(x: number, y: number, except: Unit[]): Entity | null {
    const g = this.game,
      PL = this.team;
    let best: Entity | null = null,
      bd = Infinity;
    for (const u of g.units)
      if (u.team === PL && !u.dead && !u.carriedBy && !u.aboard && !u.inside && !except.includes(u)) {
        const dd = dist(parallaxOf(u, this.view), { x, y });
        if (dd <= drawR(u.def) + 3 && dd < bd) {
          bd = dd;
          best = u;
        }
      }
    if (!best)
      for (const s of g.structs)
        if (s.team === PL && !s.dead && !s.def.trench && !s.def.mine && dist(s, { x, y }) <= s.r) best = s;
    return best;
  }
  /** the selected squads change kit (near the headquarters or a barracks) */
  rearm(kit: Kit) {
    const squads = this.selUnits().filter(u => KIT_TYPES.has(u.type));
    if (!squads.length) return this.onMessage('Select squads first');
    this.submit({ kind: 'kit', ids: this.ids(squads), kit });
  }
  /** V: a selected squad on a river bank puts a pontoon bridge across */
  buildPontoon() {
    const squads = this.selUnits().filter(u => u.def.troop);
    if (!squads.length) return this.onMessage('Select a squad on a river bank first');
    this.submit({ kind: 'pontoon', ids: this.ids(squads) });
  }
  /** upgrade the selected building in place, when it has an upgrade */
  improve(s: Struct) {
    if (!UPGRADES_TO[s.type]) return;
    this.submit({ kind: 'improve', id: s.id });
  }
  /** U: the squads riding in the selected vehicles get out */
  unloadSelected() {
    const carriers = this.selUnits().filter(u => u.def.seats);
    if (!carriers.length) return this.onMessage('Select a vehicle that carries a squad first');
    if (!carriers.some(u => u.riders)) return this.onMessage('Nobody aboard to dismount');
    this.submit({ kind: 'unload', ids: this.ids(carriers) });
  }
  /** X: the next click is the far end of a patrol */
  startPatrol() {
    if (!this.selUnits().length) return this.onMessage('Select units first');
    this.patrolMode = !this.patrolMode;
    this.amoveMode = false;
    this.view.bombardMode = false;
    this.strikeMode = null;
    if (this.patrolMode)
      this.onMessage('Patrol: click the far point. Shift-click adds more points. Right-click or Esc to cancel.');
    this.onSelectionChange();
  }
  patrolTo(x: number, y: number, queue = false) {
    const units = this.selUnits();
    if (!units.length) return;
    this.submit({ kind: 'patrol', ids: this.ids(units), x, y, queue });
  }
  bombardAt(x: number, y: number) {
    const arty = this.selUnits().filter(e => e.def.indirect);
    if (!arty.length) return this.onMessage('Select artillery first');
    this.submit({ kind: 'bombard', ids: this.ids(arty), x, y });
  }
  digIn() {
    const troops = this.selUnits().filter(e => e.def.troop);
    if (!troops.length) return this.onMessage('Select troops first');
    this.submit({ kind: 'dig', ids: this.ids(troops) });
  }
  strikeNearest() {
    const sel = this.selUnits().filter(e => e.def.kamikaze);
    if (!sel.length) return this.onMessage('Select airborne kamikaze drones first');
    this.submit({ kind: 'strike', ids: this.ids(sel) });
  }
  formSwarm() {
    const sel = this.selUnits().filter(e => e.def.air && !e.def.auto);
    if (!sel.length) return this.onMessage('Select airborne drones first');
    this.submit({ kind: 'swarm', ids: this.ids(sel), formation: this.formationType });
  }
  setFormation(f: FormationType) {
    this.formationType = f;
    const units = this.selUnits();
    const sw =
      units.length && units.every(u => this.game.swarmOf(u) === this.game.swarmOf(units[0]) && this.game.swarmOf(u))
        ? this.game.swarmOf(units[0])
        : null;
    if (sw) this.submit({ kind: 'swarmFormation', swarmId: sw.id, formation: f });
    this.onSelectionChange();
  }
  /** Q: the next click is an attack-move: units fight whatever they meet on the way and then carry on */
  startAttackMove() {
    const units = this.selUnits().filter(u => u.def.dmg > 0 || u.def.kamikaze);
    if (!units.length) return this.onMessage('Select units that can shoot first');
    this.amoveMode = !this.amoveMode;
    this.patrolMode = false;
    this.view.bombardMode = false;
    this.strikeMode = null;
    if (this.amoveMode)
      this.onMessage(
        'Attack-move: click where to go. They will stop for anything they meet. Right-click or Esc to cancel.'
      );
    this.onSelectionChange();
  }
  attackMove(x: number, y: number, queue = false) {
    const units = this.selUnits();
    if (!units.length) return;
    this.submit({ kind: 'move', ids: this.ids(units), x, y, formation: this.formationType, attackMove: true, queue });
  }
  /** cycle through squads (or drones) that have nothing to do, centring the camera on each */
  selectIdle(air: boolean) {
    const g = this.game,
      PL = this.team;
    const idle = g.units.filter(
      u =>
        u.team === PL &&
        !u.dead &&
        !u.def.auto &&
        (air ? u.def.air : u.def.troop) &&
        u.order.kind === 'idle' &&
        !u.target &&
        !u.landed &&
        !u.grounded &&
        !u.ambushed &&
        !u.shaken &&
        !holderOf(this.view, u)
    );
    if (!idle.length) return this.onMessage(air ? 'No idle drones' : 'No idle squads');
    const u = idle[this.idleIdx++ % idle.length];
    this.selection = g.expandSwarms([u]);
    this.centerOn(u.x, u.y);
    this.onMessage(
      (air ? 'Idle drone ' : 'Idle squad ') +
        (((this.idleIdx - 1) % idle.length) + 1) +
        ' of ' +
        idle.length +
        ': ' +
        u.def.label[PL]
    );
  }
  /** Backspace: jump to the latest thing that happened to your side */
  jumpToAlert() {
    const list = this.game.alerts.filter(a => a.team === this.team);
    if (!list.length) return this.onMessage('Nothing to jump to');
    const a = list[list.length - 1];
    this.centerOn(a.x, a.y);
    this.onMessage(a.text);
  }
  /** H: selected squads lay a minefield where they stand; for selected bomber drones the next click is the place */
  layMines() {
    const sel = this.selUnits(),
      squads = sel.filter(u => u.def.troop),
      bombers = sel.filter(u => u.def.minelayer);
    if (!squads.length && !bombers.length)
      return this.onMessage('Select an infantry squad to lay a minefield where it stands, or a heavy bomber drone');
    if (squads.length) this.submit({ kind: 'mine', ids: this.ids(squads) });
    if (bombers.length) {
      this.view.mineMode = !this.view.mineMode;
      this.view.smokeMode = false;
      this.view.bombardMode = false;
      this.amoveMode = false;
      this.patrolMode = false;
      if (this.view.mineMode) this.onMessage('Minefield: click where the bomber should lay it.');
    }
    this.onSelectionChange();
  }
  /** J: the next click is where the selected howitzers each put one smoke round */
  startSmoke() {
    const guns = this.selUnits().filter(u => u.def.indirect && !u.def.salvo);
    if (!guns.length) return this.onMessage('Select howitzers first: only they carry smoke');
    this.view.smokeMode = !this.view.smokeMode;
    this.view.bombardMode = false;
    this.amoveMode = false;
    this.patrolMode = false;
    this.strikeMode = null;
    if (this.view.smokeMode)
      this.onMessage('Smoke: click where the cloud should be. It hides whoever is inside for half a minute.');
    this.onSelectionChange();
  }
  smokeAt(x: number, y: number) {
    const guns = this.selUnits().filter(u => u.def.indirect && !u.def.salvo);
    if (!guns.length) return this.onMessage('Select howitzers first: only they carry smoke');
    this.submit({ kind: 'smoke', ids: this.ids(guns), x, y });
  }
  startBombard() {
    if (this.selUnits().some(u => u.def.indirect)) {
      this.view.smokeMode = false;
      this.view.bombardMode = true;
      this.onMessage('Click where the guns should fire. Right-click or Esc to cancel.');
    }
  }
  startPlacing(type: string | null) {
    if (type && this.game.funds[this.team] < buildMeta(type).cost) return this.onMessage('Not enough funds');
    this.view.placing = this.view.placing === type ? null : type;
    if (this.view.placing)
      this.onMessage(
        type === 'net'
          ? 'Click to place a net. Ctrl-click near a road lays five along it (' +
              STRUCTS.netLine.cost +
              '). Right-click to cancel.'
          : type === 'siteWorks'
            ? 'Click beside a gas site (derrick) or a wheat field (silo) you hold. Right-click to cancel.'
            : 'Click the map to place. Right-click to cancel.'
      );
    this.onSelectionChange();
  }
  tryPlace(x: number, y: number, keep: boolean, ctrl = false) {
    const placing = this.view.placing;
    if (!placing) return;
    const type = placing === 'net' && ctrl ? 'netLine' : placing;
    const err = this.game.placementError(this.team, type, x, y);
    if (err) {
      this.onMessage(err);
      return;
    }
    this.submit({ kind: 'place', type, x, y });
    if (!keep) {
      this.view.placing = null;
      this.onSelectionChange();
    }
  }
  /** Shift-click queues up to five */
  enqueue(fac: Struct, type: string, n = 1) {
    const room = Math.max(1, 5 - fac.queue.length);
    for (let i = 0; i < Math.min(n, room); i++) this.submit({ kind: 'enqueue', facId: fac.id, type });
  }
  cancelQueued(fac: Struct, index: number) {
    this.submit({ kind: 'cancel', facId: fac.id, index });
  }
  buyUpgrade(key: string) {
    this.submit({ kind: 'upgrade', key });
  }
  /** the Trade tab: a lot of supplies sold or bought, a licence sold, an offered item bought */
  trade(act: 'sell' | 'buy') {
    this.submit({ kind: 'trade', act });
  }
  /** Ukraine's NATO deal: send the selected drones, send supplies, or take the F-16 */
  nato(act: 'drones' | 'supplies' | 'f16') {
    if (act === 'drones') {
      const ids = this.ids(this.selUnits().filter(u => sendable(u)));
      if (!ids.length) return this.onMessage('Select drones from the drone works to send to NATO');
      return this.submit({ kind: 'nato', act, ids });
    }
    this.submit({ kind: 'nato', act });
  }
  sellLicence(key: string) {
    this.submit({ kind: 'licence', key });
  }
  buyTech(key: string) {
    this.submit({ kind: 'buyTech', key });
  }
  geranWave() {
    this.submit({ kind: 'wave' });
  }
  startStrike(kind: 'kab' | 'iskander') {
    this.strikeMode = this.strikeMode === kind ? null : kind;
    this.onMessage(
      kind === 'kab'
        ? 'Click where the glide bomb should land. Right-click to cancel.'
        : 'Click the enemy building the missile should hit. Right-click to cancel.'
    );
    this.onSelectionChange();
  }
  deepStrike() {
    this.submit({ kind: 'deep' });
  }
  /** I: carried drones (or the squads carrying them) launch; otherwise the selected battery drones fly to their squads */
  stowOrLaunch() {
    const sel = this.selUnits();
    const g = this.game;
    const carrying = sel
      .filter(u => u.landed && u.carriedBy)
      .concat(sel.filter(s => s.def.troop && g.units.some(o => !o.dead && o.carriedBy === s)));
    if (carrying.length) return this.submit({ kind: 'launch', ids: this.ids(carrying) });
    const drones = sel.filter(u => u.def.air && u.def.endurance && !u.landed);
    if (!drones.length)
      return this.onMessage('Select airborne battery drones to stow, or a squad carrying drones to launch them');
    this.submit({ kind: 'stow', ids: this.ids(drones) });
  }
  setOps(delta: 1 | -1) {
    const squads = this.selUnits().filter(u => u.def.operator);
    if (!squads.length) return this.onMessage('Select an infantry squad first');
    this.submit({ kind: 'ops', ids: this.ids(squads), delta });
  }

  // ---- keys
  keyDown(e: KeyboardEvent): boolean {
    this.keys[e.code] = true;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return false;
    const v = this.view;
    if (e.code === 'Escape') {
      if (v.pilot) this.releasePilot('Sticks handed back');
      else if (this.amoveMode) this.amoveMode = false;
      else if (this.patrolMode) this.patrolMode = false;
      else if (this.strikeMode) this.strikeMode = null;
      else if (v.bombardMode) v.bombardMode = false;
      else if (v.smokeMode) v.smokeMode = false;
      else if (v.mineMode) v.mineMode = false;
      else if (v.placing) v.placing = null;
      else this.view.selection = [];
      this.onSelectionChange();
    } else if (e.code === 'KeyP') this.onToggle('pause');
    else if (e.code === 'KeyQ') this.startAttackMove();
    else if (e.code === 'Period') this.selectIdle(false);
    else if (e.code === 'Comma') this.selectIdle(true);
    else if (e.code === 'Backspace') {
      this.jumpToAlert();
      return true;
    } else if (e.code === 'Slash') {
      this.jumpToPoi();
      return true;
    } else if (e.code === 'BracketRight') this.onToggle('speed');
    else if (e.code === 'Home') {
      this.submit({ kind: 'recall' });
      return true;
    } else if (e.code === 'KeyY') {
      this.togglePilot();
      return true;
    } else if (e.code === 'KeyR') this.cycleMode();
    else if (e.code === 'Space') {
      if (v.pilot) return true;
      this.goHome();
      return true;
    } else if (e.code === 'Equal' || e.code === 'NumpadAdd') this.zoomAt(1.25, v.vw / 2, v.vh / 2);
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract') this.zoomAt(0.8, v.vw / 2, v.vh / 2);
    else if (e.code === 'KeyF') this.strikeNearest();
    else if (e.code === 'KeyG') this.formSwarm();
    else if (e.code === 'KeyT') this.onToggle('tech');
    else if (e.code === 'KeyM') this.onToggle('manual');
    else if (e.code === 'KeyL') this.onToggle('legend');
    else if (e.code === 'KeyN') this.onToggle('audio');
    else if (e.code === 'KeyO') this.setOps(e.shiftKey ? -1 : 1);
    else if (e.code === 'KeyI') this.stowOrLaunch();
    else if (e.code === 'KeyK') this.onToggle('log');
    else if (e.code === 'KeyE' && !this.selFactories().length) {
      if (this.selUnits().some(x => x.def.troop)) this.digIn();
    } else if (e.code === 'KeyB' && !this.selFactories().length) this.startBombard();
    else if (e.code === 'KeyX' && !this.selFactories().length) this.startPatrol();
    else if (e.code === 'KeyU' && this.selShelters().length) this.leaveSelected();
    else if (e.code === 'KeyU' && !this.selFactories().length) this.unloadSelected();
    else if (e.code === 'KeyJ' && !this.selFactories().length) this.startSmoke();
    else if (e.code === 'KeyH' && !this.selFactories().length) this.layMines();
    else if (e.code === 'KeyV' && !this.selFactories().length && this.selUnits().some(u => u.def.troop))
      this.buildPontoon();
    else if (e.code === 'Backquote') {
      this.selectArmy();
      return true;
    } else if (/^F[1-4]$/.test(e.code)) {
      this.camSpot(e.code, e.shiftKey);
      return true;
    } else if (/^Digit[0-9]$/.test(e.code)) {
      const k = e.code.slice(5);
      if (e.ctrlKey || e.shiftKey) {
        this.groups[k] = this.selUnits();
        this.onMessage('Group ' + k + ' set: ' + this.groups[k].length + ' units');
        return true;
      } else this.recallGroup(k);
    } else {
      const idx = HOTKEYS.indexOf(e.key.toUpperCase());
      if (idx >= 0) {
        const fac = this.selFactories();
        if (fac.length === 1) {
          const list = fac[0].def.produces!.filter(k => UNITS[k].side === undefined || UNITS[k].side === this.team);
          if (list[idx]) this.enqueue(fac[0], list[idx]);
        }
      }
    }
    return false;
  }
  keyUp(e: KeyboardEvent) {
    this.keys[e.code] = false;
  }
}
