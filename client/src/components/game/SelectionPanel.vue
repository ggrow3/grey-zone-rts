<script setup lang="ts">
import { computed } from 'vue';
import type { Controller } from '../../game/controller';
import type { Unit, Struct } from '../../game/types';
import {
  strengths,
  kitDef,
  UNITS,
  FORMATIONS,
  FUEL_USERS,
  RANK_NAMES,
  MODE_SET_OF,
  MODE_SETS,
  MINE,
  STRUCTS,
  UPGRADES_TO,
  KITS,
  KIT_TYPES,
  HEIGHT,
  ACCURACY,
} from '../../game/data';
import type { ModeDef } from '../../game/data';
import { rankOf } from '../../game/sim';
import { canHold, capacity, occupants } from '../../game/sim/garrison';
import { dist, clamp } from '../../game/dmath';

const props = defineProps<{ ctl: Controller; tick: number }>();
const g = () => props.ctl.game;
const sel = computed(() => {
  void props.tick;
  return props.ctl.selection.filter(e => !e.dead);
});
const one = computed(() => (sel.value.length === 1 ? sel.value[0] : null));
const unitsSel = computed(() => sel.value.filter(e => e.isUnit) as Unit[]);
/** the squads in the selection that can change kit, and the kit each carries */
const kitSquads = computed(() => unitsSel.value.filter(u => KIT_TYPES.has(u.type)));
const kitKeys = Object.keys(KITS) as (keyof typeof KITS)[];
const kitTitle = (k: keyof typeof KITS) => {
  const need = KITS[k].research;
  const locked = need && !g().upgrades[props.ctl.team][need];
  return (
    KITS[k].blurb +
    ' Good against ' +
    strengths(kitDef('infantry', k)).good +
    '. Bad against ' +
    strengths(kitDef('infantry', k)).bad +
    '.' +
    (KITS[k].cost ? ' ' + KITS[k].cost + ' funds a squad, ' + KITS[k].time + ' s.' : '') +
    ' Within 300 of the headquarters or a barracks.' +
    (locked ? ' Needs research (T).' : '')
  );
};
const kitLocked = (k: keyof typeof KITS) => {
  const need = KITS[k].research;
  return !!need && !g().upgrades[props.ctl.team][need];
};
/** the postures on offer, one row per kind of unit in the selection */
const modeGroups = computed(() => {
  const groups = new Map<string, { defs: ModeDef[]; units: Unit[]; label: string }>();
  for (const u of unitsSel.value) {
    const s = MODE_SET_OF[u.type];
    if (!s) continue;
    const grp = groups.get(s) || groups.set(s, { defs: MODE_SETS[s], units: [], label: '' }).get(s)!;
    grp.units.push(u);
  }
  for (const grp of groups.values()) {
    const types = [...new Set(grp.units.map(u => u.type))];
    grp.label = types.length === 1 ? UNITS[types[0]].label[props.ctl.team] : grp.units.length + ' units';
  }
  return [...groups.values()];
});
const modeOn = (grp: { units: Unit[] }, key: string) => grp.units.every(u => g().modeOf(u) === key);
const modeDesc = (grp: { defs: ModeDef[]; units: Unit[] }) => {
  const k = g().modeOf(grp.units[0]);
  const d = grp.defs.find(m => m.key === k);
  return grp.units.every(u => g().modeOf(u) === k) && d ? d.desc : 'Mixed postures';
};
const canPilot = computed(() => {
  const u = one.value;
  return !!u && u.isUnit && !!u.def.air && !u.def.auto && !u.def.fighter && !u.grounded && !u.landed;
});
const piloting = computed(() => {
  void props.tick;
  return !!props.ctl.view.pilot;
});
const swarmSel = computed(() => {
  const u = unitsSel.value;
  return u.length && u.every(x => g().swarmOf(x) === g().swarmOf(u[0]) && g().swarmOf(x)) ? g().swarmOf(u[0]) : null;
});
/** the selected units by type: how many, and their confirmed kills together */
const counts = computed(() => {
  const c: Record<string, [number, number]> = {};
  for (const u of unitsSel.value) {
    const e = (c[u.type] ||= [0, 0]);
    e[0]++;
    e[1] += u.kills || 0;
  }
  return Object.entries(c)
    .sort((a, b) => b[1][0] - a[1][0])
    .slice(0, 5);
});
/** drones riding on this squad */
const carriedCount = (u: Unit) => u.carrying || 0;
const hpColor = (r: number) => (r > 0.5 ? 'var(--ok)' : r > 0.25 ? 'var(--warn)' : 'var(--ru)');

function unitRows(e: Unit): [string, string][] {
  const d = e.def,
    G = g(),
    PL = props.ctl.team,
    rows: [string, string][] = [];
  // kills first: the tally people look for
  if (!d.kamikaze) rows.push(['Kills', (e.kills || 0) + (d.auto ? '' : ', ' + RANK_NAMES[rankOf(e)])]);
  if (e.tours || (e.history && e.history.length))
    rows.push([
      'Record',
      (e.tours ? e.tours + (e.tours > 1 ? ' tours, ' : ' tour, ') : '') + (e.history || []).slice(-3).join(', '),
    ]);
  // what it is for, before the numbers: the rows past the first few are cut off
  const st = strengths(d);
  rows.push(['Good against', st.good], ['Bad against', st.bad]);
  if (d.kamikaze) {
    rows.push(['Warhead', String(d.dmg)], ['Attack', 'one-way dive, dies on impact']);
  } else if (d.dmg) {
    rows.push(
      [
        'Damage',
        d.dmg +
          (d.salvo ? ' x' + d.salvo : '') +
          (d.aim ? ', aim ' + (d.aim > 0 ? '+' : '') + Math.round(d.aim * 100) : '') +
          (d.splash && G.hurtsFriends(d) ? ', blast hurts our own troops' : ''),
      ],
      ['Range', String(Math.round(G.rangeOf(e))) + (d.minRange ? ', not within ' + d.minRange : '')]
    );
  }
  // the chance the current shot hits, for a gun or squad with a target on the ground
  const tgt = e.target;
  if (d.range && !d.indirect && tgt && !tgt.dead && !(tgt.isUnit && tgt.def.air))
    rows.push([
      'Aim',
      Math.round(G.hitChance(e, tgt) * 100) +
        '% to hit (' +
        Math.round(ACCURACY.near * 100) +
        '% close in, ' +
        Math.round(ACCURACY.far * 100) +
        '% at full range)',
    ]);
  if (d.indirect && e.netBlocked) rows.push(['Under a net', 'cannot fire: move out from under the cable']);
  if (d.ammo)
    rows.push([
      'Shells',
      (e.ammo || 0) +
        ' / ' +
        d.ammo +
        (e.ammo === 0 ? ', waiting for a truck' : e.ammoTruckId ? ', truck on the way' : ''),
    ]);
  if (d.bombs)
    rows.push([
      'Bombs',
      (e.bombs ?? d.bombs) + ' / ' + d.bombs + ((e.bombs ?? d.bombs) <= 0 ? ', going home to rearm' : ''),
    ]);
  if (d.kamikaze) rows.push(['One-way', 'blows up on its target: each strike costs ' + d.cost]);
  if (e.revealT && e.revealT > 0 && d.indirect)
    rows.push(['Exposed', 'firing revealed you to radar for ' + Math.ceil(e.revealT) + ' s']);
  if (d.indirect) {
    const cv = e.cover || 'open';
    rows.push([
      'Position',
      cv === 'forest'
        ? 'in a wood: hidden beyond 140, drones -65%, 2 s radar exposure'
        : cv === 'urban'
          ? 'in a town: hidden beyond 220, drones -55%'
          : 'IN THE OPEN: seen from anywhere, drones +45%, 6 s radar exposure. Move into the trees',
    ]);
  }
  // high and low ground, for anything standing on it
  if (!d.air || e.landed || e.grounded) {
    const lv = G.terrain.levelAt(e.x, e.y),
      pct = (k: number) => Math.round(Math.abs(k - 1) * 100) + '%',
      fires = !!d.range && !d.indirect;
    rows.push([
      'Ground',
      lv === 2
        ? 'high ground: sees ' +
          pct(HEIGHT.sightHigh) +
          ' farther and over hills' +
          (fires
            ? ', fires ' + pct(HEIGHT.rangeHigh) + ' farther, +' + Math.round(ACCURACY.slope * 100) + ' to hit downhill'
            : '')
        : lv === 0
          ? 'low ground by the water: sees ' +
            pct(HEIGHT.sightLow) +
            ' less far' +
            (fires ? ', -' + Math.round(ACCURACY.slope * 100) + ' to hit firing uphill' : '')
          : 'level ground: a hill between hides you and the enemy from each other',
    ]);
  }
  if (e.callsign)
    rows.push(['Callsign', e.callsign + (e.grief && e.grief > 0 ? ', shaken ' + Math.ceil(e.grief) + ' s' : '')]);
  if (d.crew)
    rows.push(['Crew', G.crewLabel(d, e.team) + (d.air ? ', return when it is lost' : ', half are lost with it')]);
  if (!d.air && d.roadMul)
    rows.push([
      'Roads',
      (e.onRoad ? 'on a road, ' : 'off road, ') + Math.round((d.roadMul - 1) * 100) + '% faster on roads',
    ]);
  if (d.troop && e.order.kind === 'dig') rows.push(['Digging', Math.ceil(e.digT || 0) + ' s to go']);
  if (d.indirect && e.order.kind === 'bombard')
    rows.push([
      'Fire mission',
      G.inVision(PL, e.order.x, e.order.y) ? 'area fire, observed' : 'area fire, unobserved: scatter x2.4',
    ]);
  if (d.electric)
    rows.push([
      'Power',
      'battery: lands to swap batteries after ' +
        d.endurance +
        ' s, ' +
        (d.recharge || 30) +
        ' s at the works or half that beside a squad' +
        (G.supply[e.team].power < 1 ? ', charging slowed by the power shortage' : ''),
    ]);
  if (d.fuelDrone) rows.push(['Power', 'gasoline engine: needs no charging']);
  if (d.jet) rows.push(['Power', 'turbojet']);
  if (d.fighter) {
    if (e.away) rows.push(['Rearming', 'over the border, back in ' + Math.ceil(e.away) + ' s']);
    else {
      rows.push(['Fuel', Math.max(0, Math.ceil(e.jetFuel ?? d.sortie!)) + ' s of ' + d.sortie]);
      rows.push(['Missiles', (e.missiles ?? d.missiles!) + ' of ' + d.missiles]);
      rows.push(['Patrol', e.homing ? 'flying home to rearm' : 'right-click to send it where it should hunt']);
    }
  }
  if (d.troop)
    rows.push([
      'Supplies',
      Math.ceil(e.rations ?? 100) +
        ' / 100' +
        ((e.rations ?? 1) <= 0 ? ': out of supplies, fire ' + Math.round(G.rationMul(e) * 100) + '%, speed 80%' : ''),
    ]);
  else if (FUEL_USERS.has(e.type))
    rows.push([
      'Supplies',
      Math.ceil(e.rations ?? 100) +
        ' / 100' +
        ((e.rations ?? 1) <= 0 ? ': empty, speed ' + Math.round(G.fuelMul(e) * 100) + '%' : ', burns as it drives'),
    ]);
  if (d.morale)
    rows.push([
      'Morale',
      Math.round(e.morale === undefined ? 90 : e.morale) +
        '%' +
        (e.shaken ? ', shaken: falling back' : '') +
        (d.upkeep ? ', wages ' + d.upkeep + '/s' : ''),
    ]);
  if (d.troop) {
    const cv = e.cover || 'open',
      wood = cv === 'trench' && G.terrain.coverOf(e.x, e.y) === 'forest';
    rows.push([
      'Cover',
      cv === 'trench'
        ? wood
          ? 'trench in a wood: -45% damage, drones -85%, seen only within 110'
          : 'trench: -45% damage, drones -75%, seen only within 110'
        : cv === 'forest'
          ? 'forest: +50% fire, -40% damage, drones -65%, seen only within 140'
          : cv === 'urban'
            ? 'town: +20% fire, -25% damage, drones -55%, seen within 220'
            : 'OPEN GROUND: +30% damage, drones +45%. Get into a town, a wood, or a trench',
    ]);
  }
  if (e.ambushed) rows.push(['Ambush', 'on the ground, motors off: pounces within 220']);
  if (e.scoot) rows.push(['Scooting', 'displacing before the next shot']);
  if (e.bogT && e.bogT > 0) rows.push(['Mud', 'bogged down: ' + Math.ceil(e.bogT) + ' s to dig out']);
  else if (e.inMud)
    rows.push(['Mud', 'low ground: speed ' + Math.round(G.mudMul(e) * 100) + '%, may bog. Get on a road']);
  if (!d.air && G.snowMul(e) < 0.995)
    rows.push([
      'Snow',
      'speed ' +
        Math.round(G.snowMul(e) * 100) +
        '%' +
        (e.onRoad ? ' on the road' : d.tracked ? ' on tracks' : ' off the road'),
    ]);
  if (G.piloted(e))
    rows.push(['Pilot', 'you: +' + Math.round(15) + '% evasion' + (d.kamikaze ? ', +20% warhead' : '')]);
  if (d.endurance)
    rows.push([
      'Flight time',
      e.landed && e.carriedBy && e.stowed && (e.rechargeT || 0) <= 0
        ? 'carried by ' + UNITS[e.carriedBy.type].label[e.team] + ', full charge, not draining: I launches it'
        : e.landed && e.carriedBy
          ? 'riding on ' + UNITS[e.carriedBy.type].label[e.team] + ', charged in ' + Math.ceil(e.rechargeT || 0) + ' s'
          : e.landed
            ? 'landed, airborne again in ' + Math.ceil(e.rechargeT || 0) + ' s'
            : e.ambushed
              ? Math.ceil(e.batt === undefined ? d.endurance : e.batt) + ' s, not draining'
              : Math.ceil(e.batt === undefined ? d.endurance : e.batt) +
                ' s of ' +
                d.endurance +
                (e.batt !== undefined && e.batt < d.endurance * 0.25 ? ', heading home' : ''),
    ]);
  if (d.operated)
    rows.push([
      'Operator',
      !G.needsOperator(d, e.team)
        ? 'autonomous'
        : e.grounded
          ? 'none: grounded until a squad within 900 has a free slot'
          : e.operator && !e.operator.dead
            ? UNITS[e.operator.type].label[0] +
              ', ' +
              Math.round(dist(e, e.operator)) +
              ' of ' +
              G.linkRange(e) +
              ' range'
            : 'none, searching',
    ]);
  if (d.operator) {
    rows.push(['Operators', (e.ops || 1) + ' of 4, ' + G.opCap(e.team) + ' drones each']);
    rows.push(['Flying', G.droneCount(e) + ' of ' + G.opCapOf(e) + ' drones']);
  }
  if (d.jam) rows.push(['Jam radius', String(d.jam)]);
  rows.push(['Vision', String(Math.round(d.vision * G.visMul(e.team)))]);
  if (d.minRange) rows.push(['Minimum range', String(d.minRange)]);
  return rows;
}
/** the squads this player can see inside a building, and how many it holds; null for buildings nobody can enter */
function shelter(s: Struct): { inside: Unit[]; room: number } | null {
  if (!canHold(s) || !(s.civ || s.team === props.ctl.team)) return null;
  const PL = props.ctl.team;
  return { inside: occupants(g(), s).filter(u => u.team === PL || u.seenBy[PL]), room: capacity(s) };
}
function structRows(e: Struct): [string, string][] {
  const d = e.def,
    rows: [string, string][] = [];
  if (e.build < 1) rows.push(['Construction', Math.floor(e.build * 100) + '%']);
  if (d.produces) rows.push(['Rally', 'right-click on map']);
  if (d.jam) rows.push(['Jam radius', String(d.jam)]);
  if (d.netR) rows.push(['Net radius', String(d.netR)]);
  if (d.power) rows.push(['Power output', d.power + (d.pylon ? '' : ' to the grid it stands on')]);
  if (d.demand) {
    const p = e.pow ?? 1;
    rows.push([
      'Power',
      p === 0
        ? 'NONE: stopped. Run pylons from the grid or add a generator set'
        : p < 1
          ? Math.round(p * 100) + '% of its ' + d.demand + ': the grid is short'
          : 'on the grid, drawing ' + d.demand,
    ]);
  }
  if (d.pylon) rows.push(['Reach', 'carries the grid 190 farther; two FPVs break it']);
  if (d.heal)
    rows.push(['Heals troops', 'within ' + d.heal + ', ' + Math.round((d.healRate || 0) * 100) + '% a second']);
  return rows;
}
</script>

<template>
  <div id="selpanel">
    <template v-if="!sel.length">
      <h3>Nothing selected</h3>
      <div class="row dim">Drag to select units. Right-click to move or attack. Click a building to manage it.</div>
    </template>
    <template v-else-if="one">
      <h3>
        {{ one.isStruct ? one.def.label : one.def.label[one.team]
        }}<span v-if="(one as Unit).callsign" class="dim" style="font-size: 14px; margin-left: 8px">{{
          (one as Unit).callsign
        }}</span>
      </h3>
      <div class="hpbar">
        <i
          :style="{
            width: (clamp(one.hp / one.def.hp, 0, 1) * 100).toFixed(0) + '%',
            background: hpColor(one.hp / one.def.hp),
          }"
        />
      </div>
      <div class="row">
        <span>Health</span><b>{{ Math.ceil(one.hp) }} / {{ one.def.hp }}</b>
      </div>
      <template v-if="one.isStruct"
        ><div class="row" v-for="r in structRows(one as Struct)" :key="r[0]">
          <span>{{ r[0] }}</span
          ><b>{{ r[1] }}</b>
        </div>
        <template v-if="shelter(one as Struct)">
          <div class="row">
            <span>Inside</span><b>{{ shelter(one as Struct)!.inside.length }} / {{ shelter(one as Struct)!.room }} squads</b>
          </div>
          <div class="row dim" v-for="u in shelter(one as Struct)!.inside" :key="u.id">
            <span>{{ u.def.label[u.team] }}{{ u.callsign ? ' ' + u.callsign : '' }}</span
            ><b>{{ Math.ceil(u.hp) }} / {{ u.def.hp }}</b>
          </div>
          <button
            v-if="shelter(one as Struct)!.inside.some(u => u.team === ctl.team)"
            type="button"
            class="strike"
            title="Bring your squads out of this building"
            @click="ctl.leaveSelected()"
          >
            Leave the building (U)
          </button>
          <div v-else-if="!shelter(one as Struct)!.inside.length" class="row dim">
            Right-click it with squads selected to put them inside
          </div>
        </template>
        <button
          v-if="UPGRADES_TO[one.type] && one.team === ctl.team && (one as Struct).build >= 1"
          type="button"
          class="strike"
          style="border-color: #ffd60a"
          :title="
            'Upgrade in place to a ' +
            STRUCTS[UPGRADES_TO[one.type]].label.toLowerCase() +
            ' (' +
            STRUCTS[UPGRADES_TO[one.type]].power +
            ' power). It gives no power while the work goes on.'
          "
          @click="ctl.improve(one as Struct)"
        >
          Upgrade to {{ STRUCTS[UPGRADES_TO[one.type]].label }}:
          {{ STRUCTS[UPGRADES_TO[one.type]].cost - one.def.cost }} funds
        </button></template
      >
      <template v-else>
        <template v-for="grp in modeGroups" :key="grp.label">
          <div class="forms modes">
            <button
              v-for="m in grp.defs"
              :key="m.key"
              type="button"
              :class="{ on: modeOn(grp, m.key) }"
              :title="m.desc + ' (R cycles)'"
              @click="ctl.setMode(m.key, grp.units)"
            >
              {{ m.label }}
            </button>
          </div>
          <div class="modeDesc">{{ modeDesc(grp) }}</div>
        </template>
        <button
          v-if="canPilot"
          type="button"
          class="strike"
          :class="{ on: piloting }"
          style="border-color: #7a6a1a"
          :title="
            'Fly this drone yourself: it follows your cursor, dodges 15% more' +
            ((one as Unit).def.kamikaze ? ', and hits 20% harder when you put it on a target' : '') +
            '. Left-click attacks; Y or Esc hands it back.'
          "
          @click="ctl.togglePilot()"
        >
          {{ piloting ? 'Hand back the sticks (Y)' : 'Take the sticks (Y)' }}
        </button>
        <div class="row" v-for="(r, i) in unitRows(one as Unit).slice(0, modeGroups.length ? 6 : 8)" :key="i">
          <span>{{ r[0] }}</span
          ><b>{{ r[1] }}</b>
        </div>
        <button
          v-if="(one as Unit).def.endurance && !(one as Unit).landed"
          type="button"
          class="strike"
          style="border-color: #3a6a7a"
          title="The drone flies to its squad and rides along: no battery drain, no exposure, launched again with I"
          @click="ctl.stowOrLaunch()"
        >
          Stow on squad (I)
        </button>
        <button
          v-if="((one as Unit).landed && (one as Unit).carriedBy) || carriedCount(one as Unit)"
          type="button"
          class="strike"
          style="border-color: #3a6a7a"
          title="Carried drones take off where the squad stands"
          @click="ctl.stowOrLaunch()"
        >
          Launch
          {{
            carriedCount(one as Unit)
              ? carriedCount(one as Unit) + (carriedCount(one as Unit) > 1 ? ' carried drones' : ' carried drone')
              : ''
          }}
          (I)
        </button>
        <div v-if="(one as Unit).def.operator" class="forms">
          <button type="button" @click="ctl.setOps(1)" title="One person from the pool joins as a drone operator (O)">
            + operator (O)</button
          ><button type="button" @click="ctl.setOps(-1)" title="Send one operator back to the pool (Shift+O)">
            − operator
          </button>
        </div>
        <button
          v-if="(one as Unit).def.dmg > 0 || (one as Unit).def.kamikaze"
          type="button"
          class="strike"
          :class="{ on: ctl.amoveMode }"
          style="border-color: #7a4a3a"
          title="Click a destination: the unit stops to fight anything it meets on the way, then carries on"
          @click="ctl.startAttackMove()"
        >
          Attack-move (Q)
        </button>
        <button
          v-if="(one as Unit).def.seats"
          type="button"
          class="strike"
          style="border-color: #6a6a3a"
          :disabled="!(one as Unit).riders"
          title="Right-click this vehicle with infantry selected and a squad gets in: it rides under armour and cannot be seen or shot at. If the vehicle is destroyed the squad gets out hurt."
          @click="ctl.unloadSelected()"
        >
          {{ (one as Unit).riders ? 'Dismount the squad aboard (U)' : 'No squad aboard: right-click it with infantry' }}
        </button>
        <button
          v-if="!(one as Unit).def.auto"
          type="button"
          class="strike"
          :class="{ on: ctl.patrolMode }"
          style="border-color: #4a6a5a"
          title="Click a far point: the unit walks between here and there, fighting what it meets. Right-click one of your own units or buildings instead to follow or guard it."
          @click="ctl.startPatrol()"
        >
          Patrol (X)
        </button>
        <div v-if="kitSquads.length" class="forms" title="A squad's weapons">
          <button
            v-for="k in kitKeys"
            :key="k"
            type="button"
            :class="{ on: kitSquads.every(u => (u.kit || 'rifle') === k) }"
            :disabled="kitLocked(k)"
            :title="kitTitle(k)"
            @click="ctl.rearm(k)"
          >
            {{ KITS[k].label }}{{ KITS[k].cost ? ' ' + KITS[k].cost : '' }}
          </button>
        </div>
        <button
          v-if="(one as Unit).def.troop"
          type="button"
          class="strike"
          style="border-color: #7a6a3a"
          @click="ctl.digIn()"
        >
          Dig in (E)
        </button>
        <button
          v-if="(one as Unit).def.troop || (one as Unit).def.minelayer"
          type="button"
          class="strike"
          :class="{ on: ctl.view.mineMode }"
          style="border-color: #7a5a3a"
          :title="
            'Four charges the enemy cannot see until it finds them or drives onto them. ' +
            MINE.cost +
            ' funds, ' +
            MINE.cap +
            ' fields at most. Your own side crosses freely.'
          "
          @click="ctl.layMines()"
        >
          {{
            (one as Unit).def.troop
              ? 'Lay a minefield here (H): ' + MINE.layTime + ' s'
              : 'Lay a minefield (H, then click)'
          }}
        </button>
        <button
          v-if="(one as Unit).def.troop"
          type="button"
          class="strike"
          style="border-color: #8a7a5a"
          title="On a river bank: the squad works for a few seconds and a pontoon bridge goes across (300 funds). Both sides can use it."
          @click="ctl.buildPontoon()"
        >
          Pontoon bridge here (V)
        </button>
        <button v-if="(one as Unit).def.indirect" type="button" class="strike" @click="ctl.startBombard()">
          Fire on an area (B)
        </button>
        <button
          v-if="(one as Unit).def.indirect && !(one as Unit).def.salvo"
          type="button"
          class="strike"
          :class="{ on: ctl.view.smokeMode }"
          style="border-color: #8a8a8a"
          title="One shell, no damage: a cloud that hides everything on the ground inside it for half a minute, from both sides"
          @click="ctl.startSmoke()"
        >
          Smoke screen (J)
        </button>
        <button v-if="(one as Unit).def.kamikaze" type="button" class="strike" @click="ctl.strikeNearest()">
          Dive at nearest target (F)
        </button>
      </template>
    </template>
    <template v-else>
      <h3>{{ swarmSel ? 'Swarm of ' + unitsSel.length : unitsSel.length + ' units selected' }}</h3>
      <template v-for="grp in modeGroups" :key="grp.label">
        <div class="modeLabel">{{ grp.label }}</div>
        <div class="forms modes">
          <button
            v-for="m in grp.defs"
            :key="m.key"
            type="button"
            :class="{ on: modeOn(grp, m.key) }"
            :title="m.desc + ' (R cycles)'"
            @click="ctl.setMode(m.key, grp.units)"
          >
            {{ m.label }}
          </button>
        </div>
      </template>
      <button
        v-if="unitsSel.some(u => (u.def.endurance && !u.landed) || (u.landed && u.carriedBy) || carriedCount(u))"
        type="button"
        class="strike"
        style="border-color: #3a6a7a"
        @click="ctl.stowOrLaunch()"
      >
        {{
          unitsSel.some(u => (u.landed && u.carriedBy) || carriedCount(u))
            ? 'Launch carried drones (I)'
            : 'Stow drones on squads (I)'
        }}
      </button>
      <div v-if="unitsSel.some(u => u.def.operator)" class="forms">
        <button type="button" @click="ctl.setOps(1)">+ operator (O)</button
        ><button type="button" @click="ctl.setOps(-1)">− operator</button>
      </div>
      <div v-if="kitSquads.length" class="forms" title="A squad's weapons">
        <button
          v-for="k in kitKeys"
          :key="k"
          type="button"
          :class="{ on: kitSquads.every(u => (u.kit || 'rifle') === k) }"
          :disabled="kitLocked(k)"
          :title="kitTitle(k)"
          @click="ctl.rearm(k)"
        >
          {{ KITS[k].label }}{{ KITS[k].cost ? ' ' + KITS[k].cost : '' }}
        </button>
      </div>
      <button
        v-if="unitsSel.some(u => u.def.troop)"
        type="button"
        class="strike"
        style="border-color: #7a6a3a"
        @click="ctl.digIn()"
      >
        Dig in (E): trench in 5 s
      </button>
      <button
        v-if="unitsSel.some(u => u.def.troop || u.def.minelayer)"
        type="button"
        class="strike"
        :class="{ on: ctl.view.mineMode }"
        style="border-color: #7a5a3a"
        title="Squads lay a minefield where they stand; bomber drones lay one where you click next"
        @click="ctl.layMines()"
      >
        Lay minefields (H)
      </button>
      <button v-if="unitsSel.some(u => u.def.indirect)" type="button" class="strike" @click="ctl.startBombard()">
        Fire on an area (B, or Ctrl+right-click)
      </button>
      <button
        v-if="unitsSel.some(u => u.def.indirect && !u.def.salvo)"
        type="button"
        class="strike"
        :class="{ on: ctl.view.smokeMode }"
        style="border-color: #8a8a8a"
        title="One shell from each howitzer, no damage: a cloud that hides everything on the ground inside it for half a minute, from both sides"
        @click="ctl.startSmoke()"
      >
        Smoke screen (J)
      </button>
      <div
        class="forms"
        title="Formation for the next move order: wedge, line, and column face the way they go; ring is a block for ground units"
      >
        <button
          v-for="f in FORMATIONS"
          :key="f"
          type="button"
          :class="{ on: (swarmSel ? swarmSel.formation : ctl.formationType) === f }"
          @click="ctl.setFormation(f)"
        >
          {{ f === 'ring' && !unitsSel.some(u => u.def.air) ? 'block' : f }}
        </button>
      </div>
      <button
        v-if="unitsSel.some(u => u.def.air)"
        type="button"
        class="strike"
        style="border-color: #3a5a7a"
        @click="ctl.formSwarm()"
      >
        {{ swarmSel ? 'Disband swarm (G)' : 'Form swarm (G)' }}
      </button>
      <button v-if="unitsSel.some(u => u.def.kamikaze)" type="button" class="strike" @click="ctl.strikeNearest()">
        Dive at nearest targets (F)
      </button>
      <button
        v-if="unitsSel.some(u => u.def.dmg > 0 || u.def.kamikaze)"
        type="button"
        class="strike"
        :class="{ on: ctl.amoveMode }"
        style="border-color: #7a4a3a"
        title="Click a destination: units stop to fight anything they meet on the way, then carry on"
        @click="ctl.startAttackMove()"
      >
        Attack-move (Q)
      </button>
      <button
        v-if="unitsSel.some(u => u.riders)"
        type="button"
        class="strike"
        style="border-color: #6a6a3a"
        title="The squads riding in the selected vehicles get out beside them"
        @click="ctl.unloadSelected()"
      >
        Dismount squads (U)
      </button>
      <button
        type="button"
        class="strike"
        :class="{ on: ctl.patrolMode }"
        style="border-color: #4a6a5a"
        title="Click a far point: units walk between here and there, fighting what they meet. Right-click one of your own units or buildings instead to follow or guard it."
        @click="ctl.startPatrol()"
      >
        Patrol (X)
      </button>
      <div
        class="row pick"
        v-for="[k, n] in counts"
        :key="k"
        title="Click to select only these"
        @click="ctl.selection = unitsSel.filter(u => u.type === k)"
      >
        <span>{{ UNITS[k].label[ctl.team] }}</span
        ><b
          >{{ n[0] }} <small v-if="n[1]" class="dim">{{ n[1] }} kills</small></b
        >
      </div>
    </template>
  </div>
</template>
