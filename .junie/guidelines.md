# Junie guidelines for DraftLab

Project: a Fearless draft room and opponent-scouting tool for League of Legends coaches (Vite + React + TypeScript).

## Hard rules
- Data comes only from `public/data/draftlab.json` (Leaguepedia, CC BY-SA 3.0). Never add GRID data or any data
  whose licence has not been accepted. Never invent statistics: every number in the UI must be computed from the
  dataset and shown with its sample size (`k/n`); use `wilson()` from `src/lib/stats.ts` for intervals.
- The Fearless rules live in `src/engine/fearless.js` and must stay pure and deterministic.
- Keep the UI restrained: neutral greys, one accent (`#2563eb`), no gradients except the logo.

## Before you finish a task
1. `npm test` (node --test) must pass.
2. `npm run validate` must report 909/909 legal games.
3. `npm run build` must succeed (tsc + vite).
4. Run WebStorm inspections (`scripts/jetbrains-inspect.sh`) and do not add new findings.

## Layout
- `src/lib/analytics.ts` — all scouting maths (pure functions over the dataset)
- `src/pages/*` — Scouting, Draft room, Series replay, Data & method
- `scripts/` — fetch/build/validate the dataset
- `test/` — engine and analytics tests
