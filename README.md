# DraftLab

**A Fearless draft room and opponent-scouting tool for League of Legends coaches.**
Built for the Cloud9 x JetBrains hackathon, Category 2: Macro Scouting & Draft Management.

**Live:** https://shine-5705.github.io/draftlab/ · **Demo video:** [`media/DraftLab_demo.mp4`](media/DraftLab_demo.mp4) (2:50, captioned)

**Deck:** [`pitch/DraftLab_deck.pdf`](pitch/DraftLab_deck.pdf) · **Submission draft:** [`submission/DEVPOST.md`](submission/DEVPOST.md)

DraftLab answers the two coaching questions in the category brief using 909 real pro games:

1. **What pick/ban tendencies repeat most often for this opponent?** The Scouting page shows pick priority, bans,
   bans against them, first picks by side, player pools, flex picks and macro averages. Every number is a count
   from real drafts with its sample size (`k/n`). Win-loss records have a 95% Wilson interval in the tooltip, and
   small samples are flagged.
2. **How does their draft shift in Fearless games 3, 4 and 5?** The *Fearless shift* table splits a team's games
   by game number in the series. It shows how much they rely on each player's comfort picks, how many of those are
   already burned, how many distinct champions they play and what they pick instead. Example from the data (Cloud9,
   2026): comfort picks are 44% of picks in game 1 and 34% in game 3+. By game 3+, on average 1.5 of each player's
   top-3 champions are already burned.

![Scouting](docs/screenshots/scout.png)

## Features

| Page | What it does |
|---|---|
| **Scouting** | Pick a team, events, side and game number. You get key findings, the Fearless shift table, pick priority, their bans, bans against them, first picks (B1 and R1/R2), a *denial check* (their record when they picked a key champion, when it was banned against them, and otherwise, with sample sizes), macro wins vs losses, player pools, comfort fallbacks (what a player played when a top-3 champion was burned) and a series list. There is also a print-friendly prep sheet. |
| **Series plan** (new, 1 Dec) | Budget each player's champion pool across a Bo3/Bo5 *before* the match, the step Fearless makes hardest. One champion per player per game, picked from their real pool (games and wins shown) or any champion. The planner flags Fearless conflicts (a champion planned twice), ban risk (the opponent bans it in ≥ 25% of their games, shown as k/n) and, under hard Fearless, champions the opponent often picks in earlier games and may burn first (≥ 15% of their game-1 or game-2 drafts). It lists what's still in reserve per player and offers two auto-fill starting points (comfort first / save comfort) that never reuse a champion. Export as text or print. |
| **Draft room** | Run a live Bo1/Bo3/Bo5 under hard Fearless, soft Fearless or classic rules. The rules engine tracks burned champions across games and blocks illegal picks. Assistant cards show what the opponent usually does at this step, ban targets and your players' remaining pools. In game 2 and game 3+, predictions use the opponent's drafts from that point of a series when n ≥ 8. Undo is supported, and the series is saved in your browser. |
| **Series replay** | Step through any real series action by action. It shows what was burned before each game, scoreboard objectives, and whether each game is legal under hard Fearless. |
| **Data & method** | Shows the source, licence, validation results, method and limits. |

![Draft room](docs/screenshots/draft.png)

![Series plan](docs/screenshots/plan.png)

## Data (public, licensed, no GRID)

- [Leaguepedia](https://lol.fandom.com) Cargo tables `PicksAndBansS7` + `ScoreboardGames`, licensed **CC BY-SA 3.0**
  (Leaguepedia contributors). It covers 21 events: LTA North 2025, LTA 2025 playoffs/regionals, LCS 2026 (Lock-In,
  Spring, Summer, playoffs), the 2026 Americas Cup, MSI 2026, EWC 2026 (qualifiers and main event) and Worlds 2026.
  That is 909 games, 56 teams, 0 dropped rows and 0 pick-set mismatches between the two tables.
- Champion names, ids and icons come from Riot Data Dragon 16.23.1. Icons load from Riot's CDN and are not stored here.
- **No GRID data** is used, read or committed. See [`DATA_LICENSE.md`](DATA_LICENSE.md).

## Validation

`npm run validate` replays every series through the Fearless engine (`src/engine/fearless.js`):

- **909 / 909 games in 369 series (306 multi-game) are legal under hard Fearless.** By game number: G1 369, G2 306,
  G3 169, G4 48, G5 17.
- **Negative control:** 521 of 682 game-1 drafts reuse a champion the same team picked in its previous series. This
  shows the check can fail; it is not trivially true.
- CI (`.github/workflows/ci.yml`) runs the unit tests and this replay, and requires 909/909, before every deploy.

Nothing is modelled or predicted beyond counting. DraftLab has no win-probability model, by design.

## Built with JetBrains WebStorm

See [`docs/JETBRAINS.md`](docs/JETBRAINS.md) for the details. In short:

- WebStorm 2026.3 inspections run headlessly over `src/` with the committed `.idea` inspection profile
  (`scripts/jetbrains-inspect.sh`).
- The first run found 9 issues. The real ones were fixed (unused exports, CSS, JSDoc types for the engine). 2 known
  false positives remain. Reports are in [`docs/jetbrains/`](docs/jetbrains/).
- The `.idea` run configurations (dev, test, Fearless validation) and `.junie/guidelines.md` are committed.

## Run it

```bash
npm ci
npm test            # engine + analytics + dataset tests (node --test)
npm run validate    # Fearless replay of all 909 games
npm run dev         # http://localhost:5173/draftlab/
# refresh data (rate-limited, ~10 min):
npm run data:fetch && npm run data:build && npm run validate
# plain-text scouting summary:
node scripts/report.ts "Team Liquid"
```

Stack: Vite + React + TypeScript. There is no backend; the dataset is a static JSON file. The site is deployed to
GitHub Pages by CI.

## Limits

- Coverage is limited to what Leaguepedia records for the listed events. Patches change over the period, so use the
  event filter to focus on recent patches.
- Roles come from the scoreboard. "Comfort pick" means a player's three most-played champions in the selected
  scope.
- The best-of format is inferred from series results, because Leaguepedia doesn't store it on these rows.

## Licence

Code: MIT ([`LICENSE`](LICENSE)). Data: CC BY-SA 3.0 ([`DATA_LICENSE.md`](DATA_LICENSE.md)).
DraftLab isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially
involved in producing or managing Riot Games properties. Not affiliated with Cloud9.
