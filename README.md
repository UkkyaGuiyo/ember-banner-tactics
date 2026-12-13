# Ember Banner Tactics

[![Ember Banner Tactics on make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![Rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/UkkyaGuiyo/ember-banner-tactics/rank.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![Reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/UkkyaGuiyo/ember-banner-tactics/reward.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)

Ember Banner Tactics is a turn-based tactics game that runs in a desktop
browser. Five Dawnwatch units hold a river road on a hand-designed 12×9 grid
against the six-strong Ashen Horde: two hounds, two raiders, a hexer and a
brute. The game is plain static files — one HTML page, a canvas and ES
modules — with no libraries and no network requests, so it plays offline.

On your turn you move and act with each ally in any order; then the Horde
takes its phase. Terrain changes the numbers on every tile, and before any
attack lands, a forecast panel shows exactly what will happen: damage, hit
chance, the terrain effect and the target's remaining HP. Defeat all six
foes to win; lose every ally and the road is lost. Press R after a battle to
play again.

The one combination the squad is built around is Banner Link, described
below: a front-line unit finishes its action beside a foe, and the archer
and the mage then hit that foe harder. This repository is an entry in the
make.fun competition at
https://make.fun/c/best-turn-based-tactics-game-20261213-1600.

## How to play

**Goal.** Defeat all six foes. Keep at least one ally alive.

**A turn.** Choose allies in any order. Each ally moves once, then attacks,
heals or waits. When every ally has acted (or you end the turn), the Horde
acts. The turn order panel lists both sides and who is ready, done or out;
the battle log records every strike, miss and heal.

**Mouse**

- Click a Dawnwatch unit to select it. Its reachable tiles light up blue.
- Click a blue tile to move there.
- Hover over a foe (or an ally, for Pip) to preview the result in the
  combat forecast panel.
- Click a marked target to attack or heal it.
- The Wait, End Turn and Help buttons are at the bottom right.
- Right-click cancels the current selection.

**Keyboard**

| Key | Action |
| --- | --- |
| Arrow keys or WASD | Move the cursor (cursor only — nothing is confirmed) |
| Enter or Space | Confirm the cursor tile |
| Escape | Cancel / undo the selection; closes the help panel |
| Tab | Select the next ready ally |
| Q | Wait with the selected unit |
| E | End the turn |
| H | Open or close the help panel |
| R | Restart after victory or defeat |

Pressing H opens an in-game help panel with the full rules; board input is
paused while it is open. The red-orange wash on the board is the Horde's
danger zone — every tile an enemy could strike next phase. Damage and
healing appear as floating numbers over the unit they hit.

## The Banner Link

Avel and Bram are the squad's **supporters**; Sella and Miren are its
**receivers**. When a supporter finishes an action — an attack or a wait —
standing orthogonally beside an enemy, that enemy is linked for the rest of
the player turn. A receiver who attacks a linked enemy deals **+2 damage**.

- The bonus is a flat +2. It never stacks, even if both Avel and Bram stand
  beside the same target.
- It applies only to Sella's and Miren's attacks, only during your phase,
  and only against the foe the supporter is beside.
- The forecast panel shows the split, so the link is never hidden: in the
  cover screenshot below, Sella's shot at Hound 1 reads
  "7 + 2 Banner · Avel" — 9 damage, lethal on hit.

Damage in full: an attack deals the attacker's ATK, plus 1 if the attacker
stands on a hill, minus the defender's DEF, minus 2 if the defender stands
in forest or on a hill (the terrain shield), with a minimum of 1. The
Banner Link's +2 is added before that minimum is applied. Magic — Miren's
and the Hexer's attacks — ignores the terrain shield and the forest hit
penalty below, but the defender's DEF still counts.

## Terrain

| Terrain | Move cost | Effect |
| --- | --- | --- |
| Plain | 1 | — |
| Road | 1 | — |
| Forest | 2 | Blocks 2 physical damage for a unit standing in it. A physical attack against a unit in forest also loses 5 points of hit chance (90% → 85%). Magic ignores both effects. |
| Hill | 2 | Blocks 2 physical damage for a unit standing in it. A unit attacking from a hill gets +1 ATK. |
| River | Impassable | Blocks movement. |
| Ruins | Impassable | Blocks movement. |

Units also block movement — neither side can pass through a tile another
unit stands on. Attacks are judged by Manhattan distance alone: no terrain
blocks a ranged shot, so only range and the numbers above decide a strike.

## The squads

### The Dawnwatch (yours)

| Unit | Role | HP | Move | ATK | DEF | Range | Hit | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Avel | Blade Captain | 24 | 5 | 9 | 2 | 1 | 95% | Banner Link supporter |
| Bram | Spear Guard | 28 | 4 | 8 | 4 | 1 | 95% | Banner Link supporter |
| Sella | Longbow Archer | 18 | 5 | 8 | 1 | 2–3 | 90% | Banner Link receiver |
| Miren | Ember Mage | 16 | 4 | 11 | 0 | 2 | 90% | Banner Link receiver; magic |
| Pip | Field Healer | 18 | 5 | 4 | 1 | 1–2 | 90% | Heals another ally up to 10 HP at range 1–2 |

### The Ashen Horde (the enemy)

| Unit | Role | HP | Move | ATK | DEF | Range | Hit | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Hound 1 | Ash Hound | 16 | 6 | 7 | 1 | 1 | 90% | Fast — reaches the back line first |
| Hound 2 | Ash Hound | 16 | 6 | 7 | 1 | 1 | 90% | Fast — reaches the back line first |
| Raider 1 | Ash Raider | 22 | 4 | 9 | 2 | 1 | 90% | |
| Raider 2 | Ash Raider | 22 | 4 | 9 | 2 | 1 | 90% | |
| Hexer | Ash Hexer | 15 | 4 | 10 | 0 | 2 | 85% | Magic |
| Brute | Ash Brute | 34 | 3 | 12 | 3 | 1 | 85% | Slow, but the hardest hitter |

The Horde is run by a simple, readable AI: each enemy takes the best strike
it can reach — scored by damage dealt, with a kill counting double and a
preference for the weakest target it can hurt — and otherwise advances
along the cheapest route to an attack tile. It never heals and never
retreats.

## Screenshots

![Forecast: Sella's linked shot at Hound 1](screenshots/01-banner.png)
*Turn 2 — the combat forecast for Sella's shot on Hound 1: 9 damage with the Banner Link shown as "7 + 2 Banner · Avel", lethal on hit.*

![After Pip mends Avel](screenshots/02-mend.png)
*Turn 3 — Pip has just mended Avel for +10 HP (last line of the battle log) after both hounds bit him; the dashed outline is the Horde's danger zone.*

![The in-game help panel](screenshots/03-help.png)
*The in-game help panel (H), with the goal, controls, terrain, Banner Link and healing rules.*

![Mid-battle on turn 3](screenshots/04-battle.png)
*Turn 3 — Hound 1 is out and the fight is under way; the log shows two Horde strikes missing Avel, one of them through the forest's −5 to hit.*

## Project layout

- `main.ts` — the hand-in program (Node 22, standard library only). It
  copies `game/` and `screenshots/` to `/output` and writes
  `/output/dossier.json` with the vendored library.
- `vendor/makefun-game.ts` — the vendored make.fun dossier library that
  `main.ts` builds the dossier with.
- `serve.ts` — a tiny static server for playing the game locally.
- `shots.json` — the list of screenshots handed in with the entry.
- `LICENSE` — the MIT license for this repository.
- `game/` — the game itself, plain static files:
  - `index.html` — the page and its canvas.
  - `src/main.js` — boot: builds the state, wires the input, runs the loop.
  - `src/game.js` — the turn flow: phases, selection, actions, win and lose.
  - `src/render.js` — all drawing: board, terrain, range overlays, HUD,
    the help panel and the end screens.
  - `src/input.js` — mouse and keyboard controls.
  - `src/layout.js` — canvas geometry shared by render and input.
  - `src/terrain.js` — the hand-designed map and the terrain rules.
  - `src/units.js` — the two squads and their stats.
  - `src/pathfinding.js` — movement ranges, paths, attack ranges and the
    enemy danger zone.
  - `src/combat.js` — the one forecast and resolution calculation every
    preview, strike and AI decision reads, Banner Link included.
  - `src/enemy-ai.js` — the Horde's tactics.
  - `src/audio.js` — short WebAudio bleeps generated in code; there are no
    sound files.

## Running locally

You need Node 22. From the repository root:

```
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. Any static file
server pointed at `game/` works just as well. There is no build step and
there are no dependencies to install; the game runs entirely offline.

## License

MIT — see [LICENSE](LICENSE).
