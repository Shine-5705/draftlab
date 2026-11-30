// Replays every real series in public/data/draftlab.json through the DraftLab Fearless engine and reports
// how many drafts are legal under hard Fearless rules. This checks the engine (and the data) against reality.
// usage: node scripts/validate-fearless.mjs [out.json]
import { readFile, writeFile } from "node:fs/promises";
import * as F from "../src/engine/fearless.js";

const ds = JSON.parse(await readFile("public/data/draftlab.json", "utf8"));
const bySeries = new Map();
for (const g of ds.games) { if (!bySeries.has(g.match)) bySeries.set(g.match, []); bySeries.get(g.match).push(g); }
const perEvent = {};
let series = 0, games = 0, legal = 0, multi = 0;
const violations = [];
for (const [match, gs] of bySeries) {
  gs.sort((a, b) => a.n - b.n);
  const ev = gs[0].event;
  const e = (perEvent[ev] ??= { series: 0, games: 0, legalGames: 0, seriesWithRepeat: 0 });
  // Best-of is not in the data; infer it from the winner's game count (2 wins -> Bo3, 3 -> Bo5).
  const wins = {}; for (const g of gs) { const w = g.winner === "blue" ? g.blue : g.red; wins[w] = (wins[w] ?? 0) + 1; }
  const need = Math.max(...Object.values(wins));
  const bestOf = need <= 1 ? 1 : need === 2 ? 3 : 5;
  let s = F.newSeries({ teamA: gs[0].blue, teamB: gs[0].red, bestOf, mode: "hard" });
  let repeat = false;
  series++; e.series++; if (gs.length > 1) multi++;
  for (const g of gs) {
    games++; e.games++;
    if (F.seriesOver(s)) { violations.push({ match, game: g.n, reason: "series already decided" }); break; }
    s = F.startGame(s, { blue: g.blue });
    let ok = true;
    for (const [, , champ] of g.actions) {
      const why = F.illegalReason(s, champ);
      if (why) { ok = false; repeat = true; violations.push({ event: ev, match, game: g.n, champion: champ, reason: why }); s = { ...s, current: { ...s.current, actions: [...s.current.actions, { team: F.nextAction(s).team, side: F.nextAction(s).side, type: F.nextAction(s).type, champion: champ }] } }; }
      else s = F.act(s, champ);
    }
    if (ok) { legal++; e.legalGames++; }
    s = F.finishGame(s, { winner: g.winner === "blue" ? g.blue : g.red });
  }
  if (repeat) e.seriesWithRepeat++;
}
// Negative control: the same check across series boundaries. If repeats are common between consecutive series of a
// team but absent within series, the 0-violation result reflects the Fearless rule, not a check that can never fail.
const lastPicks = new Map(); let ctrlGames = 0, ctrlRepeat = 0;
for (const gs of [...bySeries.values()].sort((a, b) => a[0].date.localeCompare(b[0].date))) {
  const g1 = gs[0];
  for (const side of ["blue", "red"]) {
    const team = g1[side], mine = new Set(g1.roster[side].map((r) => r.champion));
    const prev = lastPicks.get(team);
    if (prev) { ctrlGames++; if ([...mine].some((c) => prev.has(c))) ctrlRepeat++; }
    lastPicks.set(team, new Set(gs.flatMap((g) => g.roster[g.blue === team ? "blue" : "red"].map((r) => r.champion))));
  }
}
const control = { description: "game-1 drafts that reuse a champion the same team picked in its previous series", drafts: ctrlGames, withRepeat: ctrlRepeat };
const report = { control, checkedAt: new Date().toISOString(), dataset: ds.meta.fetchedAt, series, multiGameSeries: multi, games, legalUnderHardFearless: legal, perEvent, violations };
console.log(`control: ${ctrlRepeat}/${ctrlGames} game-1 drafts reuse a champion from the team's previous series`);
console.log(`${legal}/${games} games in ${series} series (${multi} with 2+ games) are legal under hard Fearless`);
for (const [ev, e] of Object.entries(perEvent)) console.log(`  ${ev}: ${e.legalGames}/${e.games} legal, ${e.seriesWithRepeat} series with a repeated champion`);
if (process.argv[2]) await writeFile(process.argv[2], JSON.stringify(report, null, 1));
