# AI-powered workflow story (optional bonus category)

**Short version:** an AI agent built DraftLab end to end in a terminal, and every claim it made was forced through
checks that can fail: a rules engine replaying 909 real games, a negative control, unit tests, WebStorm inspections
and CI.

1. **Rules first.** The agent read the official hackathon rules and the category brief and turned the two coaching
   questions into the product's two core screens.
2. **Data licence gate.** GRID data was ruled out because its licence hadn't been accepted. The agent chose
   Leaguepedia (CC BY-SA 3.0, verified through the API's `rightsinfo`) and added `.gitignore` guards against GRID
   files.
3. **Verify the data, not just the code.** The first build dropped 391 games. The agent traced this to the
   Leaguepedia team order not being the side order, fixed it, and added a pick-set cross-check (0 mismatches). A
   second bug, where every game was "game 1" because of a field name containing a space, was caught because the
   Fearless shift table looked implausible.
4. **Engine with a negative control.** The Fearless engine replays every real series (909/909 legal). Because a
   check that always passes proves nothing, the agent also ran a control: 521/682 game-1 drafts would be illegal if
   carried over from the previous series.
5. **JetBrains WebStorm inspections.** These ran headlessly on the codebase. They found unused exports, CSS issues
   and an untyped JS engine. The JSDoc types they prompted then exposed a real type mismatch in the app (see
   `docs/JETBRAINS.md`).
6. **No invented numbers.** Every statistic in the UI is a count with its sample size. Intervals are Wilson scores,
   and there is no model. Commit history and `BUILD_NOTES` record each step.
