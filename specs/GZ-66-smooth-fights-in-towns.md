# GZ-66: Smooth through a fight in a town

| Field | Value |
|---|---|
| Type | Bug |
| Status | Done |
| Component | `render/gpu/frame.ts` (the crater stamp) |
| Numbers | `FAR_GROUND` in `render/quality.ts` |

## Summary

Holding still over a town at war, the battle drew in 12 to 16 ms a frame on a laptop's built-in graphics. It caught
every time a shell landed: each frame with a new crater took 80 to 135 ms. Under a barrage that was every few frames,
so the fight stuttered at any zoom.

The cause was not the crater. GZ-63 keeps a copy of the map at a third of its size for far views. Each crater:

1. was painted into the full map, a 7,560 by 4,431 canvas of 130 MB;
2. was shrunk from that canvas onto the small copy, with fine smoothing;
3. was then read back from the small copy to send to the card.

Fine smoothing from the full map made the browser rebuild its smaller copies of the whole 130 MB canvas, every time.
That cost 75 to 120 ms on the card, against 2 ms for the rest of the stamp.

The fix:

- **Shrink the patch, not the map.** The stamp copies out the one patch the crater touched, sends it up, then shrinks
  that small patch for the far copy. The far copy gets the same ground at the same smoothing, in 2 to 3 ms.
- **Whole texels.** The patch is widened to whole texels of the far copy, so the shrunk patch lands exactly on them.
- **No small copy kept.** The small canvas is no longer kept after the ground is built, which frees 15 MB.

Ploughed lanes through the woods (GZ-58) use the same stamp and are fixed with it.

## User story

As a player on an ordinary laptop, I want a fight in a town to stay smooth while the shells land, so the game never
catches at the moment that matters.

## Requirements (EARS)

- **GZ-66-R1** (Event-driven) When a crater or a ploughed lane is stamped into the ground, the page shall make the far copy's patch by shrinking the patch it copied out, never by shrinking from the whole map.
- **GZ-66-R2** (Ubiquitous) The page shall take the stamped patch on whole texels of the far copy, and send the shrunk patch up to those same texels.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- The stamp draws from the full map only once, copying the patch at its own size. The far copy's patch is drawn from
  that patch, and no small copy of the map is kept to draw from (GZ-66-R1).
- The patch's corners are rounded out to multiples of `FAR_GROUND`. The shrunk patch is sent to the far texture at
  the patch's corner divided by `FAR_GROUND` (GZ-66-R2).

Seen in the browser, the far texture at a crater matches the full map shrunk the same way: the mean difference is 0.2
of 255.

Measured on Intel UHD graphics in the browser:
- window 1600 by 900, pixel ratio 1.5, drawn at 1.0;
- 10 minutes into a battle;
- a dozen units a side fighting in Belgorod (69 houses), smoke laid;
- a shell every sixth frame;
- 90 frames at each zoom, each drawn and waited for on the card.

| Zoom | Before: mean, 90th percentile | After |
|---|---|---|
| 1.5 | 31.2, 116.8 ms | 15.8, 18.2 ms |
| 2.5 | 32.8, 120.7 ms | 15.3, 16.5 ms |
| 3.75 | 38.4, 129.9 ms | 15.3 to 22.0, 15.6 to 23.3 ms |

Before, every frame with a new crater took 80 to 140 ms. After, none of them stands out. Killing a tank, destroying a
building or killing four squads at once costs no more than an ordinary frame.
