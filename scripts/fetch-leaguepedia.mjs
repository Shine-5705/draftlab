// Fetch public pro-match draft data from Leaguepedia's Cargo API (https://lol.fandom.com).
// Leaguepedia content is licensed CC BY-SA 3.0; the derived dataset in public/data keeps that licence
// and attribution (see DATA_LICENSE.md). No GRID data is used anywhere in DraftLab.
//
// usage: node scripts/fetch-leaguepedia.mjs            -> raw-cache/*.json (gitignored)
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";

const API = "https://lol.fandom.com/api.php";
const UA = "DraftLab/0.1 (+https://github.com/Shine-5705/draftlab; open-source coaching tool)";
export const EVENTS = [
  "LCS/2026 Season/%",
  "LTA North/2025 Season/%",
  "LTA/2025 Season/%",
  "2026 Americas Cup%",
  "2026 Mid-Season Invitational%",
  "2026 Season World Championship%",
  "Esports World Cup 2026%",
];
const PB_FIELDS = ["GameId", "MatchId", "OverviewPage", "N_GameInMatch", "Team1", "Team2", "Winner",
  ...[1, 2].flatMap((t) => [1, 2, 3, 4, 5].flatMap((i) => [`Team${t}Ban${i}`, `Team${t}Pick${i}`, `Team${t}Role${i}`]))];
const SG_FIELDS = ["GameId", "MatchId", "OverviewPage", "Tournament", "Team1", "Team2", "WinTeam", "DateTime_UTC", "Patch",
  "Gamelength_Number", "Team1Players", "Team2Players", "Team1Picks", "Team2Picks", "Team1Dragons", "Team2Dragons",
  "Team1Barons", "Team2Barons", "Team1Towers", "Team2Towers", "Team1RiftHeralds", "Team2RiftHeralds",
  "Team1VoidGrubs", "Team2VoidGrubs", "Team1Atakhans", "Team2Atakhans", "Team1Gold", "Team2Gold", "Team1Kills", "Team2Kills"];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function cargo(table, fields, where) {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const u = new URL(API);
    Object.entries({ action: "cargoquery", format: "json", tables: table, fields: fields.join(","), where,
      limit: "500", offset: String(offset), order_by: "GameId" }).forEach(([k, v]) => u.searchParams.set(k, v));
    let data;
    for (let attempt = 0; attempt < 8; attempt++) {
      const res = await fetch(u, { headers: { "User-Agent": UA } });
      data = await res.json().catch(() => null);
      if (data?.cargoquery) break;
      await sleep(15000 * (attempt + 1)); // rate limited: back off
    }
    if (!data?.cargoquery) throw new Error(`cargo failed: ${table} ${where} ${JSON.stringify(data)?.slice(0, 300)}`);
    rows.push(...data.cargoquery.map((r) => r.title));
    await sleep(6000);
    if (data.cargoquery.length < 500) return rows;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await mkdir("raw-cache", { recursive: true });
  const pb = [], sg = [];
  for (const ev of EVENTS) {
    const cache = `raw-cache/${ev.replace(/[^\w]+/g, "_")}.json`;
    let a, b;
    if (existsSync(cache)) ({ a, b } = JSON.parse(await readFile(cache, "utf8")));
    else {
      const where = `OverviewPage LIKE "${ev}"`;
      a = await cargo("PicksAndBansS7", PB_FIELDS, where);
      b = await cargo("ScoreboardGames", SG_FIELDS, where);
      await writeFile(cache, JSON.stringify({ a, b }));
    }
    console.log(`${ev}: ${a.length} drafts, ${b.length} scoreboards`);
    pb.push(...a); sg.push(...b);
  }
  const fetchedAt = new Date().toISOString();
  await writeFile("raw-cache/picksandbans.json", JSON.stringify({ fetchedAt, rows: pb }));
  await writeFile("raw-cache/scoreboardgames.json", JSON.stringify({ fetchedAt, rows: sg }));
  console.log(`total ${pb.length} drafts, ${sg.length} scoreboards, fetched ${fetchedAt}`);
}
