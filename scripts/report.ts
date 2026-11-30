// Print a plain-text scouting summary for one team (same functions as the web app).
// usage: node scripts/report.ts "Team Liquid" [scope: 2026|all]
import { readFileSync } from "node:fs";
import * as A from "../src/lib/analytics.ts";
import type { Dataset } from "../src/lib/types.ts";
const ds: Dataset = JSON.parse(readFileSync("public/data/draftlab.json", "utf8"));
const team = process.argv[2] ?? "Cloud9";
const since = process.argv[3] === "all" ? "" : "2026";
const tg = A.teamGames(ds, team, { since });
console.log(`${team}: ${tg.length} games since ${since || "start"}`);
for (const f of A.findings(ds, team, tg)) console.log(" -", f);
for (const s of A.fearlessShift(ds, tg)) console.log(`   ${s.n}: ${s.games} games, comfort ${Math.round(s.comfort * 100)}%, top-3 burned ${s.burnedComfort.toFixed(2)}, distinct ${s.uniqueChamps}`);
