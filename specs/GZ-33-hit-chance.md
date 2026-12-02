# GZ-33: Direct fire hits by chance; weapons that aim better, cannot fire close, or hurt their own side

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/game.ts` `hitChance`, `slopeAim`, `hurtsFriends`; `combat.ts` `directHit`, `acquireFor`, `damageArea`), unit table (`aim`, `minRange`, `friendlyFire`), selection panel, manual |
| Numbers | `ACCURACY` in `client/src/game/data/rules.ts`; `aim`, `minRange`, `friendlyFire` in `client/src/game/data/units.ts` |

## Summary

Until now, every direct-fire shot at something on the ground hit; only drones had a roll to dodge. Now a shot at a
unit on the ground hits by chance:

- The chance is best close in and falls toward the weapon's full range.
- Firing from a hill aims better, and firing up at one aims worse. This replaces the damage change GZ-32 first made for
  firing up and down hill.
- A moving target is harder to hit, and veterans aim better.
- A building is almost always hit.
- A blast round that misses still lands near the target and can hurt what is there.

Damage per hit is unchanged.

Weapons differ:
- Some aim better than others: a tank's stabilised gun better than a rifle fired from a motorbike.
- Some cannot fire close in: artillery, rocket launchers, and anti-tank missiles that need room to arm.
- The blast of shells, rockets, bombs and tank rounds hurts whatever is under it, the firing side's own troops
  included. On their own, these weapons hold fire at a target with friends beside it; ordered, they fire.

## User story

As a commander, I want a shot to be able to miss, and to see what makes it more likely to hit, so that range, ground,
movement and experience are choices I make and not numbers that only add up.

## Requirements (EARS)

- **GZ-33-R1** (Event-driven) When a unit fires directly at a unit on the ground, the game shall hit it with a chance of 85% within half the weapon's range, falling evenly to 60% at its full range.
- **GZ-33-R2** (Ubiquitous) The game shall add 3 points to the chance to hit for each veteran rank of the shooter.
- **GZ-33-R3** (Ubiquitous) The game shall hit a building with direct fire 95% of the time.
- **GZ-33-R4** (State-driven) While a target unit is moving, the game shall take 10 points from the chance to hit it.
- **GZ-33-R5** (Ubiquitous) The game shall keep the chance to hit between 10% and 97%.
- **GZ-33-R6** (Unwanted behaviour) If a direct shot misses, then the game shall do the target no harm, except that a blast round shall land within 57 of the target and hurt what is there.
- **GZ-33-R7** (Ubiquitous) The page shall show a selected unit's chance to hit its current target on the ground.

### Weapons that differ

- **GZ-33-R8** (Ubiquitous) The game shall add each weapon's own aim to its chance to hit: 10 points for a tank; 5 for an IFV, a mercenary squad and an anti-tank kit; minus 5 for a North Korean squad, an assault robot and an anti-aircraft gun; minus 10 for a motorcycle squad.
- **GZ-33-R9** (Unwanted behaviour) If a target is closer than a weapon's minimum range (110 for a howitzer, 220 for a rocket launcher, 50 for an anti-tank kit), then the game shall not fire that weapon at it.
- **GZ-33-R10** (Event-driven) When a shell, a rocket, a bomb or a tank round explodes, the game shall hurt the firing side's own ground units in the blast as it hurts the enemy's.
- **GZ-33-R11** (Unwanted behaviour) If a weapon whose blast hurts its own side picks a target by itself, and its own ground units stand within the blast and 20 of that target, then the game shall not pick that target.
- **GZ-33-R12** (Event-driven) When a side's own fire hurts its own units, the game shall warn that side, at most once every 12 seconds.
- **GZ-33-R13** (Ubiquitous) The page shall show a selected weapon's aim, its minimum range, and whether its blast hurts its own side.
- **GZ-33-R15** (Ubiquitous) The game shall let every armed ground unit fire at troops, vehicles and buildings, at 0.2 of its damage against a kind its weapon was not made for unless the unit's own number says otherwise.
- **GZ-33-R16** (Ubiquitous) The game shall let a tank fire at troops at its full damage.
- **GZ-33-R14** (Ubiquitous) The page shall say what each unit and kit is good against and bad against, on the selection panel, on the build and kit buttons and in the manual, from the same numbers the fighting uses.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- On level ground, a squad's chance to hit a squad 30 away is 85%. At three quarters of its range it's 72.5%, and at
  its full range 60%. A veteran's is higher, and a moving target's is 10 points lower (GZ-33-R1, GZ-33-R2, GZ-33-R4).
- A building's chance is 95% (GZ-33-R3).
- Of 2,000 shots at a close squad, the share that hit is within 4 points of the chance, and a shot that misses does no
  harm (GZ-33-R1, GZ-33-R6).
- Of 400 tank rounds, the ones that miss explode within 57 of the target (GZ-33-R6).
- At 30 away, a tank's chance is 10 points above a rifle squad's, and a motorcycle squad's 10 below (GZ-33-R8).
- An anti-tank squad with an enemy vehicle 30 away does not fire at it (GZ-33-R9).
- A tank round's blast hurts a friendly squad beside the target, and the side is warned (GZ-33-R10, GZ-33-R12).
- An idle tank does not pick an enemy vehicle with a friendly squad beside it, and does once the squad has gone
  (GZ-33-R11).
- A tank is good against vehicles and can hit troops; an anti-tank squad is good against vehicles and bad within 50;
  a jammer is good against enemy drones (GZ-33-R14).
- Every armed ground unit and kit can fire at troops, vehicles and buildings; the air-defence gun at 0.4 against
  troops and 0.2 against vehicles and buildings; a tank at troops at full damage (GZ-33-R15, GZ-33-R16).

Seen in the browser: the Aim line, and the aim, minimum range and friendly-fire notes on the selection panel (GZ-33-R7,
GZ-33-R13).

## Notes

- Drones still dodge on their own roll (`evade`), as before. Shells from howitzers and rocket launchers scatter as
  before. Neither uses this chance.
- GZ-32-R8 now changes the aim: 15 points better firing from a hill and 15 points worse firing up at one.
- Artillery already hurt its own side's troops under its shells; R10 extends that to rockets, bombs and tank rounds.
- Tanks could not fire at troops before (x0.6 written but unused); the air-defence gun could fire only at drones, and
  the motorcycle squad not at vehicles.
- Cover is unchanged: it still cuts the damage a hit does, and how far away troops can be seen.
