// Build public/data/draftlab.json from raw-cache (Leaguepedia, CC BY-SA 3.0) + Data Dragon champion list.
// usage: node scripts/build-dataset.mjs
import { mkdir, readFile, writeFile } from "node:fs/promises";

const pbRaw = JSON.parse(await readFile("raw-cache/picksandbans.json", "utf8"));
const sgRaw = JSON.parse(await readFile("raw-cache/scoreboardgames.json", "utf8"));

// Data Dragon (Riot) champion list: names, ids for icons, class tags.
const ver = (await (await fetch("https://ddragon.leagueoflegends.com/api/versions.json")).json())[0];
const dd = (await (await fetch(`https://ddragon.leagueoflegends.com/cdn/${ver}/data/en_US/champion.json`)).json()).data;
const champions = Object.values(dd).map((c) => ({ id: c.id, name: c.name, tags: c.tags })).sort((a, b) => a.name.localeCompare(b.name));
const known = new Set(champions.map((c) => c.name));

export const ORDER = [ // [side, type, index within that side's bans/picks]
  ["blue", "ban", 0], ["red", "ban", 0], ["blue", "ban", 1], ["red", "ban", 1], ["blue", "ban", 2], ["red", "ban", 2],
  ["blue", "pick", 0], ["red", "pick", 0], ["red", "pick", 1], ["blue", "pick", 1], ["blue", "pick", 2], ["red", "pick", 2],
  ["red", "ban", 3], ["blue", "ban", 3], ["red", "ban", 4], ["blue", "ban", 4],
  ["red", "pick", 3], ["blue", "pick", 3], ["blue", "pick", 4], ["red", "pick", 4],
];
const ROLES = ["Top", "Jungle", "Mid", "Bot", "Support"];
const clean = (t) => (t || "").replace(/\s*\([^)]*\)\s*$/, "").trim();
const champ = (c) => { c = (c || "").trim(); return !c || c === "None" || c === "Loss of Ban" ? null : c; };
const list = (s) => (s || "").split(",").map((x) => x.trim());
const num = (x) => (x === "" || x == null ? null : Number(x));
const eventName = (ov) => ov.replace(/\//g, " · ").replace(" Season", "");

const sgById = new Map(sgRaw.rows.map((r) => [r.GameId, r]));
const unknown = new Set();
const games = [];
let dropped = 0, mismatch = 0;
for (const r of pbRaw.rows) {
  const sg = sgById.get(r.GameId);
  if (!sg || !r.Team1 || !r.Team2 || !sg.WinTeam) { dropped++; continue; }
  // PicksAndBansS7 lists the match's teams in a fixed order; ScoreboardGames.Team1 is the blue side of this game.
  let b, rd;
  if (clean(sg.Team1) === clean(r.Team1) && clean(sg.Team2) === clean(r.Team2)) [b, rd] = [1, 2];
  else if (clean(sg.Team1) === clean(r.Team2) && clean(sg.Team2) === clean(r.Team1)) [b, rd] = [2, 1];
  else { dropped++; continue; }
  const bans = { blue: [1, 2, 3, 4, 5].map((i) => champ(r[`Team${b}Ban${i}`])), red: [1, 2, 3, 4, 5].map((i) => champ(r[`Team${rd}Ban${i}`])) };
  const picks = { blue: [1, 2, 3, 4, 5].map((i) => champ(r[`Team${b}Pick${i}`])), red: [1, 2, 3, 4, 5].map((i) => champ(r[`Team${rd}Pick${i}`])) };
  const pickRole = { blue: [1, 2, 3, 4, 5].map((i) => r[`Team${b}Role${i}`]), red: [1, 2, 3, 4, 5].map((i) => r[`Team${rd}Role${i}`]) };
  if ([...picks.blue, ...picks.red].some((c) => !c)) { dropped++; continue; }
  // Sanity: the scoreboard's role-ordered picks must be the same five champions per side.
  if ([...list(sg.Team1Picks)].sort().join() !== [...picks.blue].sort().join() || [...list(sg.Team2Picks)].sort().join() !== [...picks.red].sort().join()) { mismatch++; dropped++; continue; }
  const sbPicks = { blue: list(sg.Team1Picks), red: list(sg.Team2Picks) };
  const sbPlayers = { blue: list(sg.Team1Players), red: list(sg.Team2Players) };
  const actions = ORDER.map(([side, type, i]) => [side, type, (type === "ban" ? bans : picks)[side][i]]);
  for (const a of actions) if (a[2] && !known.has(a[2])) unknown.add(a[2]);
  const roster = {};
  for (const side of ["blue", "red"]) {
    roster[side] = picks[side].map((c, i) => {
      const k = sbPicks[side].indexOf(c);
      const role = ROLES.includes(pickRole[side][i]) ? pickRole[side][i] : ROLES[k] ?? null;
      return { champion: c, role, player: k >= 0 ? clean(sbPlayers[side][k]) || null : null };
    });
  }
  const side = (t) => ({ dragons: num(sg[`Team${t}Dragons`]), barons: num(sg[`Team${t}Barons`]), towers: num(sg[`Team${t}Towers`]),
    heralds: num(sg[`Team${t}RiftHeralds`]), grubs: num(sg[`Team${t}VoidGrubs`]), atakhans: num(sg[`Team${t}Atakhans`]),
    gold: num(sg[`Team${t}Gold`]), kills: num(sg[`Team${t}Kills`]) });
  games.push({
    id: r.GameId, match: r.MatchId, event: eventName(r.OverviewPage), page: r.OverviewPage, n: Number(r.N_GameInMatch ?? r["N GameInMatch"]) || 1,
    date: (sg.DateTime_UTC || sg["DateTime UTC"] || "").slice(0, 16), patch: sg.Patch || null,
    blue: clean(sg.Team1), red: clean(sg.Team2), winner: clean(sg.WinTeam) === clean(sg.Team1) ? "blue" : "red",
    minutes: num(sg.Gamelength_Number ?? sg["Gamelength Number"]), actions, roster, obj: { blue: side(1), red: side(2) },
  });
}
games.sort((a, b) => (a.date + a.id).localeCompare(b.date + b.id));
const teams = [...new Set(games.flatMap((g) => [g.blue, g.red]))].sort();
const events = [...new Set(games.map((g) => g.event))];
const meta = {
  source: "Leaguepedia (lol.fandom.com) Cargo tables PicksAndBansS7 + ScoreboardGames",
  license: "CC BY-SA 3.0 — https://creativecommons.org/licenses/by-sa/3.0/ ; attribution: Leaguepedia contributors",
  championsSource: `Riot Games Data Dragon ${ver}`, ddragon: ver,
  fetchedAt: pbRaw.fetchedAt, games: games.length, dropped, pickMismatch: mismatch, teams: teams.length, events,
  unknownChampionNames: [...unknown],
};
await mkdir("public/data", { recursive: true });
await writeFile("public/data/draftlab.json", JSON.stringify({ meta, champions, games }));
console.log(JSON.stringify({ ...meta, events: events.length }, null, 1));
