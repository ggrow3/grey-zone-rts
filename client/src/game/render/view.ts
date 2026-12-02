// The camera and everything the renderer needs to know about the player's view, plus screen/world conversions.
import { MATE_COLOR } from '../data';
import type { Unit, Entity } from '../types';
import type { Marker } from '../levels';

export interface Cam {
  x: number;
  y: number;
  z: number;
}

/** the other player of the local side: who they are and the colour their things are drawn in */
export interface Mate {
  seat: number;
  name: string;
  color: string;
}

export interface View {
  team: number;
  /** the local player's seat in an online match (-1 otherwise), and the other players of the same side */
  seat: number;
  mates: Mate[];
  cam: Cam;
  vw: number;
  vh: number;
  dpr: number;
  selection: Entity[];
  placing: string | null;
  mouse: { x: number; y: number; inside: boolean };
  bombardMode: boolean;
  /** the next click is where the howitzers lay smoke */
  smokeMode: boolean;
  /** the next click is where the selected bomber drones lay a minefield */
  mineMode: boolean;
  drag: { x0: number; y0: number; x1: number; y1: number } | null;
  marker: Marker | null;
  /** the drone whose sticks the player holds, and what the pilot has clicked */
  pilot: Unit | null;
  pilotTarget: Entity | null;
  pilotDive: { x: number; y: number } | null;
  /** the next click is an attack-move destination */
  amoveMode: boolean;
}

/** 0 ground, 1 low aircraft, 2 high-altitude aircraft (a recon quad switched to Low flies at 1) */
export function altOf(u: Unit): number {
  return !u.def.air || u.landed || u.grounded || u.ambushed ? 0 : u.def.highAlt && u.mode !== 'low' ? 2 : 1;
}

/** where an aircraft is drawn: it slides away from the screen centre with altitude, so panning the camera gives depth */
export function parallaxOf(u: Unit, v: View): { x: number; y: number } {
  const alt = altOf(u);
  if (!alt) return { x: u.x, y: u.y };
  const k = alt === 2 ? 0.09 : 0.045,
    cx = v.cam.x + v.vw / (2 * v.cam.z),
    cy = v.cam.y + v.vh / (2 * v.cam.z);
  return { x: u.x + (u.x - cx) * k, y: u.y + (u.y - cy) * k };
}

/** the teammate who holds this unit or building, so the local player cannot select it; null when it is free */
export function holderOf(v: View, e: Entity): Mate | null {
  if (v.seat < 0 || e.heldBy === undefined || e.heldBy === v.seat) return null;
  return v.mates.find(m => m.seat === e.heldBy) || { seat: e.heldBy, name: 'Your teammate', color: MATE_COLOR };
}

export function toWorld(v: View, mx: number, my: number) {
  return { x: mx / v.cam.z + v.cam.x, y: my / v.cam.z + v.cam.y };
}
