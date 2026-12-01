# Devpost submission draft: DraftLab (submitted 1 Dec 2026; this file now tracks proposed edits)

Hackathon: Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 — https://cloud9.devpost.com/
Deadline: **12 Jan 2027, 11:00 AM PST = 13 Jan 2027, 12:30 AM IST**
Submit via "Enter a Submission" on the hackathon site (needs Shine's Devpost account, joined via "Join Hackathon").

| Field | Value |
|---|---|
| Project name | DraftLab |
| Tagline | Fearless draft room and opponent scouting for LoL coaches, built on 909 real pro games. |
| Category | **Category 2 (LoL): Macro Scouting & Draft Management System** |
| Code repository | https://github.com/Shine-5705/draftlab (public, MIT licence at the root) |
| Working demo | https://shine-5705.github.io/draftlab/ |
| Demo video (YouTube, under 3 min) | Currently linked: the earlier 2:35 video (Unlisted). **Updated cut: `media/DraftLab_demo.mp4` (2:50, adds Series plan)**. To use it, upload it as a new Unlisted video and swap the link on Devpost, or keep the old one. |
| JetBrains tool(s) used | WebStorm 2026.3 (code inspections, project config). Add Junie/Air only if actually used. |
| Methodology write-up | Paste the section below; full version at https://github.com/Shine-5705/draftlab/blob/master/docs/METHODOLOGY.md |
| Bonus: Best AI-Powered Workflow Story (optional) | https://github.com/Shine-5705/draftlab/blob/master/docs/AI_WORKFLOW.md |
| Built with (tags) | typescript, react, vite, node.js, github-pages, github-actions, webstorm, leaguepedia, riot-data-dragon |
| Try-it-out links | live demo + repo (above) |

---

## Text description (paste into "About the project")

### Inspiration
Before a series, coaches piece together pick/ban history from spreadsheets and VODs. Fearless Draft makes this
harder, because the champion pool shrinks every game, and in game 3, 4 or 5 a team's comfort picks are already gone.
We wanted one screen that answers the category's two coaching questions using real data:
**What pick/ban tendencies repeat most often for this opponent?** and **How does their draft shift in Fearless
games 3–5?**

### What it does
- **Scouting.** Choose an opponent, events, side and game number. You get:
  - key findings in plain English;
  - pick priority, their bans, bans against them, B1 and R1/R2 first picks, flex picks and player pools;
  - a **Fearless shift table**: comfort-pick share, how many of each player's top-3 champions are already burned,
    distinct champions and most-picked champions, for game 1, game 2 and game 3+;
  - **comfort fallbacks**: what each player played when a top-3 champion was burned;
  - a **denial check**: their record when they picked a key champion vs when it was banned against them;
  - macro averages in wins vs losses, and a printable prep sheet.

  Example: Cloud9's comfort picks fall from 44% of picks in game 1 to 34% in game 3+. By game 3+, 1.5 of each
  player's top 3 are already burned on average. (Leaguepedia, 2026 games.)
- **Series plan (new).** Budget each player's champion pool across a Bo3 or Bo5 before the match.
  - Pick one champion per player per game from their real pool, which shows games and wins.
  - The planner flags Fearless conflicts and ban risk (the opponent bans it in k/n games).
  - Under hard Fearless it also flags champions the opponent often picks in earlier games and may burn first.
  - It lists what's still in reserve for each player.
  - Two auto-fill starting points (comfort first / save comfort) never reuse a champion.
  - Export the plan as text or print it.
- **Draft room.** Run a live Bo1, Bo3 or Bo5 under hard Fearless, soft Fearless or classic rules.
  - A deterministic rules engine tracks burned champions across games and blocks illegal picks.
  - The assistant shows what the opponent usually does at this exact step. In game 2 and game 3+ it switches to
    their drafts from that point of a series.
  - It also suggests ban targets (weighted by one-player dependency) and shows your players' remaining pools,
    listing the champions each has lost.
- **Series replay.** Step through any real pro series action by action, with burned-before lists, scoreboard
  objectives, and a legality check against the engine.
- **Data & method.** Shows the source, licence, validation and limits on the page.

Every number is a count from real drafts, shown with its sample size. Win-loss records carry 95% Wilson intervals.
There is deliberately **no invented win-probability model**.

### How we built it
- **Data:** the Leaguepedia Cargo API (`PicksAndBansS7` + `ScoreboardGames`, **CC BY-SA 3.0**), plus Riot Data
  Dragon for champion data. That gives 909 games across 21 events (LTA 2025, LCS 2026, Americas Cup, MSI, EWC,
  Worlds 2026) and 56 teams. **No GRID data is used.**
- **Stack:** TypeScript, React and Vite, as a static site on GitHub Pages. GitHub Actions runs the tests, replays
  all 909 games through the Fearless engine (deploy fails unless 909/909 are legal), builds and deploys.
- **JetBrains WebStorm:**
  - We ran WebStorm 2026.3's inspections on the codebase with a committed `.idea` inspection profile
    (`scripts/jetbrains-inspect.sh`).
  - The first pass found 9 issues, including unused exports, CSS problems and an untyped JS rules engine. We fixed
    them and added JSDoc types for the engine, and the TypeScript build then caught a real type mismatch.
  - After the Series plan page was added, a later run flagged a comma expression, which we fixed. 4 known false positives remain (dynamic class names). The reports are committed in `docs/jetbrains/`, alongside the shared `.idea`
    run configurations (dev, test, Fearless validation) and `.junie/guidelines.md`.

### Challenges
- Leaguepedia's pick/ban table lists teams in match order, not by side. Our first build silently dropped 391
  games. We fixed it by mapping sides through the scoreboard and adding a pick-set cross-check (0 mismatches).
- A field name containing a space made every game look like "game 1". The Fearless shift table looked
  implausible, which is how we found it.
- To prove the legality check can fail, we ran a negative control: 521 of 682 game-1 drafts reuse a champion from
  the team's previous series.

### Accomplishments
- 909/909 real pro games replay as legal under our hard Fearless engine.
- Answers to both coaching questions in the brief, using only licensed public data.
- 18 automated tests, CI-gated deploys and zero invented statistics.

### What we learned
Fearless changes what scouting means: the useful question isn't just "what do they pick" but "what do they pick
once their comfort picks are gone", and the data can answer it.

### What's next
- Patch-aware weighting.
- Side-specific draft trees.
- Optional GRID ingestion once its licence is accepted, for jungle pathing and objective setups.
- A shared draft board for coaching staff.

---

## Methodology write-up (short, paste into the methodology field)

DraftLab answers two coaching questions with counts from 909 public pro games (Leaguepedia, CC BY-SA 3.0).

1. **Repeating tendencies.** For a chosen opponent and filter (events, side, game number), we count pick and ban
   presence, first picks, player pools and flex picks. Every figure is shown as k/n, and win-loss records get Wilson
   95% intervals.
2. **Fearless shift.** Games are bucketed by game number in the series. For each bucket we measure:
   - the share of picks that are a player's top-3 comfort champions;
   - how many of those were already burned earlier in the series;
   - champion diversity;
   - what players fall back to.

   The draft room uses the same buckets, so its predictions in game 3+ come from the opponent's own game-3+ drafts.

A pure Fearless rules engine replays all 909 games (909/909 legal). A negative control (521/682 cross-series
repeats) shows the check can fail. Tests and the replay gate every deploy. We chose not to build a win-probability
model: with tens of games per team, it would look precise without being reliable.
