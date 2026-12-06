// Fetch extra public Leaguepedia drafts (CC BY-SA 3.0) from other major leagues. Used ONLY to estimate
// league-wide pick/ban "meta" for the draft predictor (aggregated, time-stamped); not shown as scouting data.
// usage: node scripts/fetch-extra.mjs   -> raw-cache/extra/*.json (gitignored)
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { cargo } from "./fetch-leaguepedia.mjs";

export const EXTRA_EVENTS = [
  "LCK/2025 Season/%", "LCK/2026 Season/%", "LEC/2025 Season/%", "LEC/2026 Season/%",
  "LPL/2025 Season/%", "LPL/2026 Season/%", "LCP/2025 Season/%", "LCP/2026 Season/%",
  "LTA South/2025 Season/%", "CBLOL/2026 Season/%",
  "2025 First Stand%", "2026 First Stand%", "2025 Mid-Season Invitational%", "2025 Season World Championship%", "Esports World Cup 2025%",
];
const PB = ["GameId", "MatchId", "OverviewPage", "N_GameInMatch", "Team1", "Team2", "Winner",
  ...[1, 2].flatMap((t) => [1, 2, 3, 4, 5].flatMap((i) => [`Team${t}Ban${i}`, `Team${t}Pick${i}`, `Team${t}Role${i}`]))];
const SG = ["GameId", "MatchId", "OverviewPage", "Team1", "Team2", "WinTeam", "DateTime_UTC", "Patch", "Team1Picks", "Team2Picks", "Team1Players", "Team2Players"];

await mkdir("raw-cache/extra", { recursive: true });
for (const ev of EXTRA_EVENTS) {
  const f = `raw-cache/extra/${ev.replace(/[^\w]+/g, "_")}.json`;
  if (existsSync(f)) { console.log("cached", ev); continue; }
  const where = `OverviewPage LIKE "${ev}"`;
  const a = await cargo("PicksAndBansS7", PB, where);
  const b = await cargo("ScoreboardGames", SG, where);
  await writeFile(f, JSON.stringify({ fetchedAt: new Date().toISOString(), a, b }));
  console.log(`${ev}: ${a.length} drafts, ${b.length} scoreboards`);
}
