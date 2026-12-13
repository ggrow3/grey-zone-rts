# GZ-68: Smooth through explosions and fires, and troops in vivid colours

| Field | Value |
|---|---|
| Type | Bug and improvement |
| Status | Done |
| Component | `render/gpu/frame.ts`, `render/particles.ts`, `render/renderer.ts` (smoke); `render/structures.ts` (wrecks); `data/teams.ts`, `render/soldiers.ts`, `render/vehicles.ts` (colours) |
| Numbers | `TROOP_LOOK` and each side's `bright` colour in `data/teams.ts` |

## Summary

**Explosions and fires.** A barrage cost frames in two places.

- **Smoke.** Every blast leaves a dozen soft puffs that climb for several seconds, and every burning wreck adds four
  more a second. Under a barrage of 15 blasts a second with 40 wrecks burning, about 1,600 puffs are in view. Each
  was drawn over every screen pixel it covers, often hundreds deep, at the screen's full size. Smoke took 3.4 ms of
  the 4.9 ms the particles cost. Zoomed in, each puff covers four times the pixels, and the cost grew with it.
- **Wrecks.** Each wreck's cross and "salvage" label were drawn live every frame. The label is outlined text, which is
  among the dearest things the 2D canvas draws.

The fix:

- **Smoke at half size.** The soft puffs (smoke, spray and smoke screens) are drawn into a layer half the screen's
  width and height, a quarter of the pixels. That layer is laid over the scene in one pass. Smoke has no sharp
  edges, so it looks the same. Debris, dirt and shock rings stay sharp, at full size, drawn over it. Fire, flashes and
  sparks are drawn as before. On Ultra the smoke stays at full size.
- **A wreck is one picture.** Its cross and label are painted once for each salvage value and zoom step, then drawn
  as one picture, fading as the wreck ages.

**Troop colours.** Soldiers and vehicles were olive and grey on dark ground. The side's ring under them was thin and
faint: three quarters strong under a squad, half under a vehicle, in a dark red that sank into the ground. Now:

- **A brighter side colour.** Each side has a `bright` colour for the ring under its soldiers, vehicles and drones:
  a lighter blue and a stronger red, or a lighter sky blue and orange in the colourblind palette. The rings are wider
  and nearly solid. A faint tint of the side's colour fills the ground inside them.
- **Richer paint.** Camouflage, helmets, plate carriers, packs, trousers and gloves are painted from the same colours
  as before, with more saturation (×1.45) and lightness (×1.1) (`vivid`).
- **Brighter arm tape.** The tape on each soldier's arm is a brighter yellow for Ukraine and a brighter red for
  Russia.

The map, the buildings, the panels and the minimap keep their colours.

## User story

As a player, I want a barrage with fires burning everywhere to run as smoothly as a quiet field, and I want to tell
my troops from the enemy's at a glance, so the big fights are the ones I can follow best.

## Requirements (EARS)

- **GZ-68-R1** (Ubiquitous) The page shall draw the soft puffs of smoke, spray and smoke screens into a layer half the screen's size and lay it over the scene in one pass, except on Ultra, and draw debris, dirt and rings over it at full size.
- **GZ-68-R2** (Ubiquitous) The page shall draw a wreck's cross and salvage label as one cached picture.
- **GZ-68-R3** (Ubiquitous) The page shall draw the ring under a soldier, vehicle or drone in its side's `bright` colour, lighter than the side's colour, nearly solid, with a tint of it inside for soldiers and vehicles.
- **GZ-68-R4** (Ubiquitous) The page shall paint the troops' camouflage, helmets and kit richer than their base colours, by `TROOP_LOOK.saturate` and `TROOP_LOOK.lighten`.
- **GZ-68-R5** (Ubiquitous) The page shall paint the tape on a soldier's arm in `TROOP_LOOK.tape`: yellow for Ukraine, red for Russia.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- The particles of a blast fall into three groups. Only smoke and spray are soft puffs. Debris, dirt and rings are
  hard bits. Fire, flashes, sparks and embers glow. The smoke layer is half the screen's width and height. The soft
  puffs are drawn into it, unless the setting is Ultra, and the hard bits after it (GZ-68-R1).
- Drawing a wreck is one `drawImage` of the cached `wreckMark`, with no text drawn for it each frame (GZ-68-R2).
- In both palettes, each side's `bright` colour is lighter than its colour. The rings under squads and vehicles use
  it, at least 0.8 strong, with a tint fill inside (GZ-68-R3).
- `vivid` raises an olive's saturation and lightness. The camouflage and the soldiers' helmets, carriers, trousers
  and kit are painted through it (GZ-68-R4).
- The arm tape is drawn in `TROOP_LOOK.tape`, a yellow for Ukraine and a red for Russia (GZ-68-R5).

### Measured

On Intel UHD graphics in the browser:

- window 1600 by 900, pixel ratio 1.5, drawn at 1.0;
- 5 minutes into a battle, at noon in clear weather;
- a barrage of 15 blasts a second, some of them deaths that burn, cook off or throw rockets, over the ground between
  the two headquarters, with 40 wrecks kept burning;
- about 2,300 to 2,800 particles live;
- each frame a tick of the game and a frame drawn and waited for on the card.

The old and new smoke were measured in turns, 8 times each, 20 frames a time; the table gives the medians. A quiet
view took 12.2 ms.

| Zoom | Smoke at full size | Smoke at half size | Saved (median of the pairs) |
|---|---|---|---|
| 1 | 17.0 ms | 15.6 ms | 1.5 ms |
| 2 | 17.2 ms | 14.2 ms | 2.6 ms |

Earlier the same day, with the laptop hot and frames twice as long, the same comparison saved 3.6 ms at zoom 1 and
12.7 ms at zoom 2.

**Wrecks.** 40 wreck marks drawn on the game's own canvas at zoom 3, then sent to the card and waited for, as each
frame does. Median of 5 runs of 20:

| | Old: drawn live | New: one picture each |
|---|---|---|
| 40 wrecks, over an empty canvas | 2.9 ms | 1.0 ms |
