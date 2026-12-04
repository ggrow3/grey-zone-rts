# GZ-60: Craters of every size and shape

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | `client/src/game/terrainCanvas.ts` (`scorch`, `scorchShape`, `ragged`), `render/gpu/frame.ts` (the patch sent to the graphics card) |
| Numbers | `SCORCH_REACH` and the ranges in `scorchShape`, in `client/src/game/terrainCanvas.ts` |

## Summary

Every blast left the same mark at the same size for its weapon: round burns, a near-perfect elliptical pit, and two
arcs for a rim. Now no two are alike:

- **Sizes vary.** Each mark is 0.7 to 1.35 times its blast's nominal size, so a barrage leaves big and small holes.
- **Not round.** Each mark is stretched (to between 0.68 and 1 of its length across) and turned its own way. The
  burn, the pit, its shadowed bottom and the rim all have ragged, lumpy edges. A pit sits a little off the burn's
  centre, as when a shell comes in at an angle.
- **Thrown earth.** A real blast (14 and up) has a low bank of earth round the pit, built of lumps; those on the
  north-west side catch the light and those on the far side are in shade. Smears of spoil, three to seven, are thrown
  out unevenly. The clods round it are lumps of different sizes, not dots.
- **The same on both copies.** The shape comes from where the blast landed and its size, so the map picture on the
  graphics card and the one kept to rebuild it show the same crater. Before, the two drew from one random source
  in turn and could differ.

The game is unchanged: this is drawing only.

## User story

As a player, I want shell holes to look like real ground torn up by different blasts, so a shelled field looks
shelled rather than stamped.

## Requirements (EARS)

- **GZ-60-R1** (Ubiquitous) The page shall paint each blast's mark at its own size, from 0.7 to 1.35 times the blast's nominal size, stretched and turned its own way, with ragged edges.
- **GZ-60-R2** (Ubiquitous) The page shall paint the same mark for the same blast on every copy of the map.
- **GZ-60-R3** (Ubiquitous) The page shall paint a real blast's crater with a lumpy rim lit from the north-west, smears of spoil and clods of different sizes.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- Over 400 blasts the sizes run from 0.70 to 1.35 times the blast, fewer than one in ten is nearly round, they are
  turned in at least twelve different ways, and the same blast always gets the same shape (GZ-60-R1, R2).
- The patch of the map sent to the graphics card is large enough for the largest crater (GZ-60-R1).

Seen in the browser (GZ-60-R1, R3): a sheet of twelve blasts from 11 to 27, each a different size and shape.
