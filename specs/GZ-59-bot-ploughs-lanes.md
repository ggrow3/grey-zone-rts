# GZ-59: The computer ploughs lanes through the woods with its tanks

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | `client/src/game/bot.ts` (`botPlow`, `woodAhead`), `types.ts` (`Bot.plowT`) |
| Numbers | `BOT_PLOW` in `client/src/game/bot.ts` |

## Summary

Since GZ-58 no vehicle drives into standing trees, and only a tank on Plow flattens a lane through them. The
computer never used Plow, so its armour always went round the woods or kept to the roads. Now it ploughs:

- **Blade on.** Once a second the computer looks at each of its tanks on the move. A tank that is going across
  country (not following a road), with at least 40 of standing trees on its straight way within the next 260, is
  switched to Plow.
- **Through, then blade off.** The tank stays on Plow until no standing tree is left on its way within that
  stretch, then goes back to Mobile and its full speed. The lane it leaves stays for the rest of the battle, for the
  computer's other vehicles and for yours.
- **Only tanks.** IFVs, trucks and guns still go round. A tank in Hull down, and a tank following a road, is left as
  it is.

## User story

As a player, I want the computer to cut lanes through the woods with its tanks the way I can, so that a wood is no
safe wall against its armour and a fresh lane is a warning of where it is coming.

## Requirements (EARS)

- **GZ-59-R1** (Event-driven) When a computer tank moving across country has at least 40 of standing trees on its straight way within the next 260, the computer shall switch it to Plow.
- **GZ-59-R2** (Event-driven) When a computer tank on Plow has no standing tree left on its way within the next 260, the computer shall switch it back to Mobile.
- **GZ-59-R3** (Ubiquitous) The computer shall leave on Mobile its tanks with open ground ahead or a road to follow, and shall put no vehicle but a tank on Plow.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- A computer tank sent across a wood with no road through it goes on Plow, crosses the wood, flattens a lane, and is
  on Mobile again past it. An IFV sent the same way is not put on Plow (GZ-59-R1, R2, R3).
- A computer tank sent over open ground, and one following a road, stay on Mobile (GZ-59-R3).
