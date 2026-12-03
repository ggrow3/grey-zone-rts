# GZ-43: The Front mode's doctrine draft

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | `server/.../Matches` (the start in the queue and the match), `client/src/views/LobbyView.vue`, `client/src/game/data/front.ts` (the cards, the base list, the draft schedule), `sim/front.ts` (the lean start, the gate, the draft, the reveal), `sim/commands.ts` (the gate on every order), `sim/game.ts` (`allowed`, `upgAvailable`), `bot.ts`, `components/game/FrontHud.vue`, `CommandPanel.vue`, `TechPanel.vue` |
| Numbers | `CARDS`, `BASE_ALLOW` and `DRAFT` in `data/front.ts`; `MIN_GAP` (120 s) and `scoreCard` in `sim/front.ts` |

## Summary

The Front start is a new way to play a skirmish. It is simple at the start and deep later.

- **A lean start.** Each side begins with:
  - a headquarters, a barracks, a drone works, an armour plant and two radars;
  - twelve rifle squads (three of them inside the headquarters and barracks), two infantry fighting vehicles and a
    rocket launcher, the bigger opening every skirmish has (GZ-48).

  It can build rifles, FPVs, Mavics and IFVs and the core buildings. That is all a new player has to learn. The
  rocket launcher it starts with is its only one until it drafts Guns.
- **Doctrine cards.** Four times a battle, at 0:00, 4:00, 9:00 and 15:00, a side is offered three cards and picks one.
  - A card unlocks units, buildings, research and strikes, such as "Armour fist: tanks and cages".
  - Each card is strong against some cards and weak against others, like rock, paper and scissors with twelve
    hands.
  - Nothing pauses. After 30 seconds the staff picks the best card for you.
- **Reading the enemy.** The enemy's cards are face down until you see what they give: a tank, an artillery depot,
  or a Geran wave in the sky. Then the card turns over, and your next draft can counter it.
- **Tempo.** Taking a town you have never held pulls your next draft forward, though never sooner than two minutes
  after the last one.

Classic skirmishes and the levels keep today's rules. Online, players choose Front or Classic in the lobby and are
matched with players who chose the same.

## User story

As a player, I want to start a battle with only a few things to learn and grow my army by choices that answer what
the enemy has done, so that the battle is easy to begin and deep to master.

## Requirements (EARS)

- **GZ-43-R1** (Optional feature) Where the battle uses the Front start, the game shall start each side with its headquarters, barracks, drone works, armour plant, two radars, the rifle squads, infantry fighting vehicles and rocket launcher of the skirmish opening (GZ-48), and no artillery depot or air defence.
- **GZ-43-R2** (Optional feature) Where the battle uses the Front start, the game shall let a side build, research and call only what the base list and its drafted cards unlock, and name the card that unlocks anything it refuses.
- **GZ-43-R3** (Event-driven) When a draft opens, the game shall offer the side three cards it has not drafted, drawn from the draft's own dice so that no combat roll changes.
- **GZ-43-R4** (Event-driven) When a side picks a card from its open offer, the game shall unlock everything the card gives and place any building the card brings beside the headquarters.
- **GZ-43-R5** (Unwanted behaviour) If a side has not picked a card 30 seconds after its draft opened, then the game shall pick the card that scores best for it.
- **GZ-43-R6** (Ubiquitous) The game shall open a side's drafts at 0:00, 4:00, 9:00 and 15:00, four in a battle.
- **GZ-43-R7** (Event-driven) When a side takes a town it has never held, the game shall open its next draft at once, but no sooner than two minutes after its last draft.
- **GZ-43-R8** (Event-driven) When the enemy sees a unit or building that only one of a side's cards gives, or the side makes a strike or call that a card gives, the game shall reveal that card to the enemy and tell them.
- **GZ-43-R9** (State-driven) While a computer side has a draft open, it shall pick within two seconds, preferring cards that beat the enemy's revealed cards, avoiding cards they beat, and answering what it has seen of the enemy's army.
- **GZ-43-R10** (Ubiquitous) The cards shall form a counter web: each card strong against at least two cards and weak against at least two, no two cards strong against each other, and every unlock naming a real unit, building, research item or strike.
- **GZ-43-R11** (Ubiquitous) A battle without the Front start shall play exactly as it did before the Front mode.
- **GZ-43-R12** (Optional feature) Where players queue for an online match with the Front start, the server shall match them only with players who chose the same start, and every player's game shall begin in the Front mode.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- A Front game starts without an artillery depot, air defence vehicles or anti-air squads, and with the listed
  buildings (GZ-43-R1).
- A tank ordered without Armour fist is refused with a notice that names Armour fist. A glide bomb and an artillery
  depot are refused the same way, and a rifle squad is not (GZ-43-R2).
- The first draft offers three different cards to each side. Picking one unlocks its units, and Guns places an
  artillery depot (GZ-43-R3, R4).
- A side that never picks has a card 30 seconds later (GZ-43-R5).
- After the first pick the next draft is at 4:00. A new town at 0:40 moves it to two minutes after the first pick
  (GZ-43-R6, R7).
- A Russian tank seen by Ukraine reveals Armour fist (GZ-43-R8).
- Computer sides have drafted two seconds into the game. With the enemy's Armour fist known, Engineers scores above
  Night raiders (GZ-43-R9).
- The counter web holds (GZ-43-R10).
- A classic game has no Front state, and every key is allowed (GZ-43-R11). `npm run sim:check -- --compare` matches
  the digest saved before the Front mode.

Seen in the browser:

- the draft strip, picking a card, the staff picking when time runs out, and the card tray (GZ-43-R3 to R5);
- the build lists and research showing only what is unlocked (GZ-43-R2).
- the lobby's Start choice (Front or Classic); the server pairs only the same start and sends it with the match
  (GZ-43-R12).
