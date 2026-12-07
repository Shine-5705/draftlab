# Methodology

## 1. Data collection (`scripts/fetch-leaguepedia.mjs`)
- The script queries the Leaguepedia Cargo API for `PicksAndBansS7` (the 20 draft actions in order) and
  `ScoreboardGames` (teams, sides, winner, length, patch, objectives, and per-player champion and role) for 21
  events, joined on `GameId`.
- Requests are paged 500 rows at a time with a 6 s pause between them and exponential back-off, to respect
  Leaguepedia's rate limits. Results are cached per event.

## 2. Dataset build (`scripts/build-dataset.mjs`)
- `PicksAndBansS7.Team1/Team2` follow the match listing, not the side. The blue side is taken from
  `ScoreboardGames.Team1`, and the actions are swapped when needed. A sanity check confirms that the five picks per
  side match the scoreboard champions: 0 mismatches and 0 dropped games.
- Champion names are normalised to Data Dragon names (0 unknown). Player names are cleaned of disambiguation
  suffixes.
- The output, `public/data/draftlab.json`, has 909 games. Each game records the 20 actions, rosters and objectives.

## 3. Fearless rules engine (`src/engine/fearless.js`)
- The engine is pure and deterministic. It uses the standard 20-step tournament order and supports three modes:
  hard Fearless (picked in any earlier game means unavailable to both teams), soft (unavailable to the picking
  team) and classic. A final-game reset option is also available.
- **Validation (`scripts/validate-fearless.mjs`):** every real series is replayed through the engine, with the
  best-of inferred from the winner's game count. Result: 909/909 games legal.
- **Negative control:** 521/682 game-1 drafts reuse a champion from the team's previous series, so the check would
  catch real violations.

## 4. Scouting analytics (`src/lib/analytics.ts`)
- **Presence, pick and ban shares:** counts over the team's games in scope, always shown with `k/n`.
- **Win-loss:** raw records, with a 95% Wilson score interval in the tooltip. Samples under 5 are flagged.
- **First picks:** blue B1 and red R1/R2 counts.
- **Player pools:** each player's champions in the scope, keyed by scoreboard role.
- **Fearless shift:** games are bucketed by game number in the series (1, 2, 3+). For each bucket the table shows:
  - games and record;
  - comfort share: picks that fall in that player's top-3 most-played champions in the scope;
  - top-3 already burned: how many of each player's top 3 were picked earlier in the same series, averaged over
    players and games;
  - distinct champions;
  - most-picked champions.
- **Denial check:** for the team's most-picked champions (5+ picks), each game falls into one of three groups:
  they picked it, the opponent banned it, or neither. The table shows the record in each group, with Wilson
  intervals and a small-sample note. It is descriptive, not causal, because bans aren't random. A gap of 15+
  points with at least 5 bans is labelled a ban candidate.
- **Comfort fallbacks:** when a player's top-3 champion was burned before a game, what they played instead.
- **Draft assistant:**
  - *Opponent's likely action:* their historical choices at the same phase and action type. Unavailable champions
    and roles they have already filled are excluded. In game 2 and game 3+, only their drafts from that game number
    are used when n ≥ 8.
  - *Ban targets:* their most-picked champions still available to them. Score = pick share × (1 + that champion's
    share of its main player's games), which pushes one-trick dependencies up.
  - *Our pools:* our players' champions for roles we still need, excluding burned and taken champions.

## 4b. Series plan (`src/lib/plan.ts`)
- A plan is one champion per starter per game. Starters are the player with the most games in each role in scope.
- **Fearless conflict:** our team can play a champion once per series under both hard and soft Fearless, so a
  champion planned in two cells flags both cells.
- **Ban risk:** the opponent banned the champion in k/n of their games in scope. A share of 25% or more is flagged.
- **May be burned first (hard Fearless only):** for a cell in game g ≥ 2, we look at the opponent's picks in the
  earlier stages (their game-1 drafts, and for game 3+ also their game-2 drafts). A champion they picked in 15% or
  more of those drafts is flagged, because their pick would burn it for both teams.
- **Off-pool:** the player has no games on that champion in the sample. This is informational.
- **Auto-fill** is a starting point, not a recommendation. Each player gets their most-played champions (2+ games)
  that the opponent bans in under 25% of games, one per game, with no champion reused team-wide. Players with the
  smallest pools choose first. *Comfort first* puts the most-played champion in game 1, and *save comfort* puts it
  in the last game. Which of the two is right is a coaching decision, and DraftLab doesn't score it.
- Tests (`test/plan.test.ts`) check that:
  - the ban and pick counts equal the analytics module's;
  - conflicts flag both cells;
  - opponent-burn warnings only appear under hard Fearless after game 1;
  - auto-fill never reuses a champion, never picks a ban-risk champion and stays inside each pool, for three team
    pairings and both strategies.

## 4c. Next-action predictor (`src/lib/predict.ts`, `scripts/backtest.ts`)

- **Task:** for each real ban/pick, rank all legal champions (not used earlier in the game; not burned by an earlier game
  of the series under hard Fearless; in the data no team ever bans a burned champion, so they are excluded from bans too).
- **Signals (12):** global pick/ban rate (60-day half-life), the same at this draft phase, 14-day trend, the acting team's
  rate for this action (90-day half-life), the acting team's latest lineup's player pools in its open roles (120-day
  half-life), role fit to the acting team's open roles, the opponent's pools and role fit, banned-against-opponent rate,
  bans by either team earlier in the series, and how widely the champion is played. Open roles are inferred greedily from
  historic role frequencies, never from the game's own roster (which would leak flex information).
- **Model:** softmax regression, one weight vector per phase (ban 1, pick 1, ban 2, pick 2), L2, Adam, 250 iterations.
- **Backtest:** games processed in time order; features use strictly earlier games plus earlier actions/games of the same
  series. 5 rolling-origin folds (cutoffs 2026-01-01, 04-01, 05-15, 07-01, 09-01; last window to 12-01). Weights are fitted on
  series starting before the cutoff only. Baselines: most popular (all earlier games), recency-weighted popularity, and
  both multiplied by role fit. 95% intervals from 1,000 bootstrap resamples of whole series.
- **Result:** top-5 51.6% vs 41.3% for the strongest baseline
  (role-aware, recency-weighted), N = 13,597 actions / 270 series. Top-1 17.1%, top-3 38%.
- **Ablation:** adding 4,522 public Leaguepedia drafts from other leagues (`scripts/fetch-extra.mjs`, feature context
  only, never scored) gives top-5 52.2%, within the interval; the app keeps the simpler model.
- **Tests:** legal-candidate fairness on every real action, a leak check, context construction, fitting, and backtest
  file integrity (no fold trains on a series from its test window; N adds up) in `test/predict.test.ts`.

## 4d. Games 3–5 pick shift (`stageShift` in `src/lib/analytics.ts`, `src/ui/StageShift.tsx`)

- Columns: game 1, game 2, game 3, game 4, game 5 (by game number within the series) and a combined games 3–5.
- Rows: the champions the team most often picked (or banned, or had banned against it) in games 3–5.
- Cells: k/n, where n is the team's games at that stage and k is how many of them include the action. Columns with
  n < 5 are flagged “small n”. Descriptive counts only; a count can drop in game 3+ because Fearless already burned it.
- Tests (`test/stage.test.ts`): column sizes match the team's games per game number, k ≤ n, games 3–5 = game 3 + 4 + 5,
  agreement with the existing Fearless shift counts, and small-n flagging.

## 5. What we deliberately don't do
- No win-probability or "draft score" model. With only tens of games per team in a scope, such a model would look
  precise without being reliable. Coaches get the counts and decide.
- No GRID data, scraped video or private data.

## 6. Tests and CI
- `node --test` (18 tests) covers three areas (the third is the series planner, see 4b):
  - Engine: draft order, hard and soft burning, legality within a game, series end and final-game reset, undo.
  - Analytics on the real dataset: 20 actions and 10 picks per game, no duplicate champion within a game,
    side/game-number filters, pick counting, burned-before, predictions that never suggest an unavailable champion,
    and Wilson intervals.
- CI runs the tests and the 909-game replay, builds the site and deploys it to GitHub Pages.
