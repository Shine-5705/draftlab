# Data licences

**Code** in this repository is MIT licensed (see `LICENSE`).

**`public/data/draftlab.json`** is derived from [Leaguepedia](https://lol.fandom.com) (Cargo tables
`PicksAndBansS7` and `ScoreboardGames`), whose content is licensed under
[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Attribution: Leaguepedia contributors.
The derived dataset is shared under the same licence (CC BY-SA 3.0). It contains, per professional game: event,
date, patch, teams and sides, the 20 draft actions in order, the five champions/roles/players per side and
scoreboard objectives. Regenerate it with `npm run data:fetch && npm run data:build`.

**Champion names, ids and icons** come from Riot Games' Data Dragon. Icons are loaded from Riot's CDN at runtime and
are not stored in this repository. DraftLab isn't endorsed by Riot Games and doesn't reflect the views or opinions of
Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all
associated properties are trademarks or registered trademarks of Riot Games, Inc.

**GRID data is not used.** DraftLab does not download, read or contain any GRID esports data. The `.gitignore`
blocks GRID starter-kit paths as a safeguard.

DraftLab is an independent project and is not affiliated with Cloud9.
