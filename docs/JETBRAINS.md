# How JetBrains tools were used

The hackathon requires at least one JetBrains tool. This file describes exactly what was done and what was not.

## Done: WebStorm 2026.3.0.1 code inspections

- Installed WebStorm 2026.3.0.1 (build 263.7307.348) on the Linux build machine and ran its command-line inspector
  (`bin/inspect.sh`) over `src/`, using the inspection profile committed in `.idea/inspectionProfiles/Project_Default.xml`.
  The wrapper is `scripts/jetbrains-inspect.sh`:
  `WEBSTORM_HOME=/path/to/WebStorm scripts/jetbrains-inspect.sh`
- **First run (30 Nov 2026):** 9 findings. Full list: [`jetbrains/inspection-baseline-2026-11-30.txt`](jetbrains/inspection-baseline-2026-11-30.txt).
  - Unused exports `pct` (stats.ts) and `LiveState` (analytics.ts): removed.
  - Unused CSS selector `.mono` and three fractional-pixel font sizes: fixed.
  - A spelling-style note in a comment: fixed.
  - Selectors `.lg` and `.wrap` reported as unused: these are false positives. The class names are built
    dynamically (`ico ${size}`), so they were kept.
- **WebStorm's type inference then found a real gap.** `src/engine/fearless.js` is plain JS, so the IDE couldn't
  resolve `a.type`, `a.team` and `a.champion`. JSDoc `@typedef`s were added for `Action`, `Game` and `Series`. The
  TypeScript build then checked the app's use of the engine against those types; that caught a mismatch, which was
  fixed (commit `ea07f78`).
- **1 Dec 2026, after adding the Series plan page:** the inspector flagged a comma expression in `Plan.tsx`. It
  was rewritten as a plain loop. It also flagged `.reused` and `.offPool` as unused, but those are false positives,
  because the class is built from the issue kind (`issue ${i.kind}`).
- **Latest run:** 4 findings, all documented false positives (`.lg`, `.wrap`, `.reused`, `.offPool`, all dynamic
  class names). See [`jetbrains/inspection-latest/`](jetbrains/inspection-latest/). On a cold index the headless
  inspector over-reports unused selectors, so we record a warm-index run.
- `.idea/` also holds shared run configurations: `dev (vite)`, `test`, and `validate Fearless (909 games)`.

## Prepared but not yet done: Junie / JetBrains Air

`.junie/guidelines.md` contains the project rules for agent work (data licence, no invented stats, and checks to
pass before finishing). **No Junie or Air session has been run yet**, because both need a JetBrains account sign-in.
If the team runs one, commit its output and update this section. Don't claim it before then.

## Who did what

- Most of the code was written with an AI coding agent (Grok Bot) working in a terminal for the project owner.
- WebStorm supplied static analysis and project configuration: the inspection runs and fixes above, plus the
  committed `.idea` setup.
