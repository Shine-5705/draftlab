// Turn raw-cache/extra/*.json (Leaguepedia, CC BY-SA 3.0) into DraftRec-like objects for the predictor.
import { readdirSync, readFileSync, existsSync } from "node:fs";
const ORDER = [["blue","ban",0],["red","ban",0],["blue","ban",1],["red","ban",1],["blue","ban",2],["red","ban",2],
  ["blue","pick",0],["red","pick",0],["red","pick",1],["blue","pick",1],["blue","pick",2],["red","pick",2],
  ["red","ban",3],["blue","ban",3],["red","ban",4],["blue","ban",4],["red","pick",3],["blue","pick",3],["blue","pick",4],["red","pick",4]];
const ROLES = ["Top", "Jungle", "Mid", "Bot", "Support"];
const clean = (t) => (t || "").replace(/\s*\([^)]*\)\s*$/, "").trim();
const champ = (c) => { c = (c || "").trim(); return !c || c === "None" || c === "Loss of Ban" ? null : c; };
const list = (s) => (s || "").split(",").map((x) => x.trim());
export function loadExtra(dir = "raw-cache/extra") {
  if (!existsSync(dir)) return { recs: [], files: [] };
  const recs = [], files = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
    const { a, b, fetchedAt } = JSON.parse(readFileSync(`${dir}/${f}`, "utf8"));
    files.push({ file: f, drafts: a.length, fetchedAt });
    const sgById = new Map(b.map((r) => [r.GameId, r]));
    for (const r of a) {
      const sg = sgById.get(r.GameId); const dt = sg?.["DateTime UTC"] ?? sg?.DateTime_UTC; if (!sg || !dt) continue;
      let bi, ri;
      if (clean(sg.Team1) === clean(r.Team1) && clean(sg.Team2) === clean(r.Team2)) [bi, ri] = [1, 2];
      else if (clean(sg.Team1) === clean(r.Team2) && clean(sg.Team2) === clean(r.Team1)) [bi, ri] = [2, 1]; else continue;
      const T = { blue: bi, red: ri };
      const picks = { blue: [1,2,3,4,5].map((i) => champ(r[`Team${bi}Pick${i}`])), red: [1,2,3,4,5].map((i) => champ(r[`Team${ri}Pick${i}`])) };
      if ([...picks.blue, ...picks.red].some((c) => !c)) continue;
      const bans = { blue: [1,2,3,4,5].map((i) => champ(r[`Team${bi}Ban${i}`])), red: [1,2,3,4,5].map((i) => champ(r[`Team${ri}Ban${i}`])) };
      const sb = { blue: { p: list(sg.Team1Picks), pl: list(sg.Team1Players) }, red: { p: list(sg.Team2Picks), pl: list(sg.Team2Players) } };
      const roster = {};
      for (const s of ["blue", "red"]) roster[s] = picks[s].map((c, i) => {
        const k = sb[s].p.indexOf(c); const rr = r[`Team${T[s]}Role${i + 1}`];
        return { champion: c, role: ROLES.includes(rr) ? rr : ROLES[k] ?? null, player: k >= 0 ? clean(sb[s].pl[k]) || null : null };
      });
      recs.push({ id: r.GameId, match: r.MatchId, n: Number(r["N GameInMatch"] ?? r.N_GameInMatch) || 1, t: Date.parse(dt.replace(" ", "T") + "Z") / 864e5,
        blue: clean(sg.Team1), red: clean(sg.Team2), actions: ORDER.map(([s, ty, i]) => (ty === "ban" ? bans : picks)[s][i]), roster, extra: true });
    }
  }
  return { recs, files };
}
