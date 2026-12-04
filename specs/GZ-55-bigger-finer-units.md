# GZ-55: Bigger troops and vehicles, drawn finer, with more soldier animation

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | `client/src/game/data/units.ts` (`drawR`, `GROUND_SCALE`), `render/soldiers.ts`, `render/vehicles.ts` (`artScale`), `render/aircraft.ts` (the quads), `render/normals.ts` (a dome per soldier); `components/game/ManualPanel.vue` |
| Numbers | `GROUND_SCALE` in `data/units.ts`; `artScale` in `render/vehicles.ts`; `FALLEN_MS` in `render/soldiers.ts` |

## Summary

Troops were small and hard to make out: a soldier was about six pixels across at normal zoom, a helmet, a pack and a
line for a rifle. This change makes them bigger and finer, and gives them more animation:

- **Bigger.** Troops and every ground vehicle are drawn half as large again. All of them grow by the same amount, so
  a tank keeps its size beside a soldier. You click and select them at the new size. Drones and aircraft keep their
  size. The game itself is unchanged: units move, collide and are hit at their simulation radius as before.
- **Finer soldiers.** Each soldier now has:
  - a helmet with its cover, a band, ear protection and a night-vision mount;
  - arms reaching to the weapon, and hands on it;
  - a plate carrier with front pouches;
  - a pack with a rolled mat, and the leader's radio with its whip antenna;
  - a rifle with its magazine and optic, or a launcher with its sight, or a scoped rifle on a folded bipod;
  - a dark edge all round, so he reads against any ground.

  The squad's ring in its side's colour has a dark edge too.
- **More animation.**
  - Walking: legs stride, shoulders swing, the body rises and falls.
  - Crawling: when the squad creeps, the soldiers lie flat with their legs behind them, one knee drawing up as the
    other pushes.
  - Firing: a flash at every rifle's muzzle, and a launcher's back-blast behind it.
  - Breathing at rest, on top of the look about that was there before.
  - Falling: a soldier lost from the squad goes down where he stood and lies there for nine seconds, fading for the
    last two and a half. Nobody falls for losses that happened off screen.
- **Finer everything on High.** Cached unit, vehicle and drone pictures are painted half as fine again as they are
  shown, up to 8 pixels a unit (it was 4) and never past 1024 pixels across, so small parts stay sharp when a picture
  is turned and scaled down.
- **Finer drones.** The quads (FPVs, fiber FPVs, recon quads, interceptors) show the weave down their carbon arms,
  motor windings and shaft caps, the battery on top with its strap, and two video antennas leaning back.
- **Lighting.** In the light pass, each soldier standing is a small dome where he stands; before, one dome covered
  the whole squad.

## User story

As a player, I want to see my soldiers and vehicles clearly, in proportion to each other, and to watch them walk,
crawl, fire and fall, so the battle reads at a glance and looks like the real thing.

## Requirements (EARS)

- **GZ-55-R1** (Ubiquitous) The page shall draw and select troops and ground vehicles at one and a half times the size it drew them before, and drones and aircraft at the same size as before.
- **GZ-55-R2** (Ubiquitous) The page shall keep the size of each ground vehicle to the size of a squad as it was before.
- **GZ-55-R3** (State-driven) While the graphics are on High or Ultra, the page shall paint each cached unit picture at one and a half times the pixels it is shown at, at most 8 pixels a unit and 1024 pixels across.
- **GZ-55-R4** (Ubiquitous) The page shall draw a squad as the soldiers left standing for its health, and a soldier lost from it lying where he stood for nine seconds.
- **GZ-55-R5** (State-driven) While a squad moves, creeps or fires, the page shall draw its soldiers walking, crawling, or with a flash at the muzzle.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- An infantry squad, a sniper, a North Korean squad, a tank, an IFV, a truck and a howitzer are drawn at 1.5 times
  their old radius. An FPV, a recon quad, a Lancet, a Geran and an F-16 are drawn at their old radius. A tank is the
  same number of times a squad's size as before (GZ-55-R1, R2).
- At zoom 2 a picture is painted at 3 pixels a unit on High and 2 on Low. At zoom 2.5 on a screen of pixel ratio 3
  it stops at 8. A 400-pixel hull stays under 1024 pixels (GZ-55-R3).
- A full squad shows four soldiers, at 30% health two, and near death one, each at its place in the wedge. Laying out
  a squad does not change the game (GZ-55-R4).

Seen in the browser (GZ-55-R4, R5):

- Squads standing, walking, crawling, firing (rifles, and a launcher's back-blast), a sniper in a ghillie suit, and
  soldiers falling.
- Drones and vehicles painted finer, at the new size.
- Drawing a busy scene with 30 more squads and tanks took about 2.5 ms of the processor's time a frame (median).
