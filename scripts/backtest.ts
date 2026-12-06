// Walk-forward backtest of the DraftLab next-action predictor against honest baselines.
// usage: node scripts/backtest.ts [--no-extra] [--out public/data/backtest.json]
//
// Protocol (no leakage):
//  * Games are processed in time order. Features for a draft use only games that started strictly earlier, plus earlier
//    actions of the same game and earlier games of the same series (exactly what a coach knows at that moment).
//  * Rolling-origin folds over time. For fold k, weights are fitted only on actions from series that START before
//    cutoff k, and accuracy is measured on series that start in [cutoff k, cutoff k+1). A series is never split.
//  * Baselines rank the same legal candidates (no reuse within a game, no Fearless-burned champions).
//  * Evaluation and training use the app's own dataset (Leaguepedia, CC BY-SA 3.0). With extra data on, other public
//    Leaguepedia leagues only feed the features (global meta, team and player habits); they are never scored.
import { readFileSync, writeFileSync } from "node:fs";
import * as P from "../src/lib/predict.ts";
import { loadExtra } from "./extra-recs.mjs";

const args = process.argv.slice(2);
const useExtra = !args.includes("--no-extra");
const out = args.includes("--out") ? args[args.indexOf("--out") + 1] : null;
const ds = JSON.parse(readFileSync("public/data/draftlab.json", "utf8"));
const main: (P.DraftRec & { extra?: boolean; seriesT?: number })[] = ds.games.map((g: any) => P.fromGame(g));
const ex = useExtra ? loadExtra() : { recs: [], files: [] };
const mainIds = new Set(main.map((g) => g.id));
const recs = [...main, ...ex.recs.filter((r: any) => !mainIds.has(r.id))].sort((a, b) => a.t - b.t || a.n - b.n);
const champs: string[] = ds.champions.map((c: any) => c.name);

// series start time (by match id)
const seriesStart = new Map<string, number>();
for (const g of recs) seriesStart.set(g.match, Math.min(seriesStart.get(g.match) ?? Infinity, g.t));

export const CUTOFFS = ["2026-01-01", "2026-04-01", "2026-05-15", "2026-07-01", "2026-09-01", "2026-12-01"];
const cut = CUTOFFS.map((d) => Date.parse(d + "T00:00:00Z") / 864e5);
const foldOf = (t: number) => { for (let k = 0; k < cut.length - 1; k++) if (t >= cut[k] && t < cut[k + 1]) return k; return -1; };

interface Sample { X: Float32Array; n: number; y: number; kind: P.Kind; sT: number; fold: number; match: string; gameN: number;
  rPop: number; rRole: number; rRecent: number; rRecentRole: number; }
const samples: Sample[] = [];
const st = new P.State();
const pop = new Map<string, number>();
const byMatch = new Map<string, P.DraftRec[]>();
const f = new Float64Array(P.NF);
let i0 = 0;
while (i0 < recs.length) {
  // games with the identical start time are added to the state together, after all of them are featurised
  let i1 = i0; while (i1 < recs.length && recs[i1].t === recs[i0].t) i1++;
  for (let gi = i0; gi < i1; gi++) {
    const g = recs[gi];
    if ((g as any).extra) continue;
    const earlier = (byMatch.get(g.match) ?? []).filter((e) => e.n < g.n).sort((a, b) => a.n - b.n);
    const burned = P.burnedBy(earlier);
    const sT = seriesStart.get(g.match)!;
    for (let i = 0; i < 20; i++) {
      const y = g.actions[i]; if (!y) continue;
      const x = P.ctxFor(g, i, earlier);
      const cands = P.legal(champs, g.actions.slice(0, i).filter(Boolean) as string[], burned);
      const yi = cands.indexOf(y); if (yi < 0) continue; // champion missing from the list (never happens in this data)
      const X = new Float32Array(cands.length * P.NF);
      cands.forEach((c, k) => { st.features(x, c, f); for (let j = 0; j < P.NF; j++) X[k * P.NF + j] = f[j]; });
      const rp = P.rankPopular(pop, x.type, cands).indexOf(y), rr = P.rankRoleAware(st, pop, x, cands).indexOf(y);
      const recent = P.recentPopularity(st, x.type, x.t);
      const rRecent = P.rankPopular(recent, x.type, cands).indexOf(y), rRecentRole = P.rankRoleAware(st, recent, x, cands).indexOf(y);
      samples.push({ X, n: cands.length, y: yi, kind: x.kind, sT, fold: foldOf(sT), match: g.match, gameN: g.n, rPop: rp, rRole: rr, rRecent, rRecentRole });
    }
  }
  for (let gi = i0; gi < i1; gi++) {
    const g = recs[gi]; st.add(g);
    g.actions.forEach((c, i) => { if (c) { const ty = P.kindOf(i).startsWith("ban") ? "ban" : "pick"; pop.set(`${ty}|${c}`, (pop.get(`${ty}|${c}`) ?? 0) + 1); } });
    if (!byMatch.has(g.match)) byMatch.set(g.match, []); byMatch.get(g.match)!.push(g);
  }
  i0 = i1;
}

function rankOfY(s: Sample, w: number[]) {
  let zy = 0; for (let j = 0; j < P.NF; j++) zy += w[j] * s.X[s.y * P.NF + j];
  let r = 0;
  for (let k = 0; k < s.n; k++) { if (k === s.y) continue; let z = 0; for (let j = 0; j < P.NF; j++) z += w[j] * s.X[k * P.NF + j]; if (z > zy || (z === zy && k < s.y)) r++; }
  return r;
}
const asF64 = (s: Sample) => ({ X: Float64Array.from(s.X), n: s.n, y: s.y });
function fitAll(train: Sample[]): P.Weights {
  const w = {} as P.Weights;
  for (const k of P.KINDS) w[k] = P.fit(train.filter((s) => s.kind === k).map(asF64), { iters: 250 });
  return w;
}

type Row = { model: number; pop: number; role: number; recent: number; recentRole: number };
const BASE: [keyof Row, string][] = [["pop", "mostPopular"], ["recent", "recentPopular"], ["role", "roleAwarePopular"], ["recentRole", "recentRoleAware"]];
const hits = (ranks: Row[], K: number) => Object.fromEntries((["model", "pop", "role", "recent", "recentRole"] as (keyof Row)[]).map((k) => [k, ranks.filter((r) => r[k] < K).length])) as Record<keyof Row, number>;
const accs = (h: Record<keyof Row, number>, n: number) => Object.fromEntries([["model", pct(h.model, n)], ...BASE.map(([k, name]) => [name, pct(h[k], n)])]);
const pct = (a: number, n: number) => Math.round((1000 * a) / n) / 10;

// series-level bootstrap CI for pooled accuracy
function bootstrap(rows: (Row & { match: string })[], K: number, key: keyof Row, B = 1000) {
  const by = new Map<string, number[]>();
  for (const r of rows) { if (!by.has(r.match)) by.set(r.match, [0, 0]); const v = by.get(r.match)!; v[0] += r[key] < K ? 1 : 0; v[1]++; }
  const groups = [...by.values()]; let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const acc: number[] = [];
  for (let b = 0; b < B; b++) { let h = 0, n = 0; for (let i = 0; i < groups.length; i++) { const gq = groups[Math.floor(rnd() * groups.length)]; h += gq[0]; n += gq[1]; } acc.push(h / n); }
  acc.sort((a, b) => a - b);
  return [pct(acc[Math.floor(0.025 * B)], 1), pct(acc[Math.floor(0.975 * B)], 1)];
}

const folds: any[] = [], pooled: (Row & { match: string; kind: P.Kind; gameN: number })[] = [];
for (let k = 0; k < cut.length - 1; k++) {
  const train = samples.filter((s) => s.sT < cut[k]);
  const test = samples.filter((s) => s.fold === k);
  if (!test.length) continue;
  const w = fitAll(train);
  const rows = test.map((s) => ({ model: rankOfY(s, w[s.kind]), pop: s.rPop, role: s.rRole, recent: s.rRecent, recentRole: s.rRecentRole, match: s.match, kind: s.kind, gameN: s.gameN }));
  pooled.push(...rows);
  const fr: any = { fold: k + 1, train: `series before ${CUTOFFS[k]}`, test: `${CUTOFFS[k]} to ${CUTOFFS[k + 1]}`, trainActions: train.length,
    testActions: test.length, testSeries: new Set(test.map((s) => s.match)).size, testGames: new Set(test.map((s) => s.match + "#" + s.gameN)).size,
    trainLastSeriesStart: new Date(Math.max(...train.map((s) => s.sT)) * 864e5).toISOString().slice(0, 16),
    testFirstSeriesStart: new Date(Math.min(...test.map((s) => s.sT)) * 864e5).toISOString().slice(0, 16) };
  for (const K of [1, 3, 5]) fr[`top${K}`] = accs(hits(rows, K), rows.length);
  folds.push(fr); console.log(JSON.stringify(fr));
}
const summary: any = { N: pooled.length, series: new Set(pooled.map((r) => r.match)).size };
for (const K of [1, 3, 5]) {
  const h = hits(pooled, K);
  const mean = (a: number[]) => Math.round(10 * a.reduce((s, v) => s + v, 0) / a.length) / 10;
  const sd = (a: number[]) => { const m = a.reduce((s, v) => s + v, 0) / a.length; return Math.round(10 * Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1))) / 10; };
  const one = (key: keyof Row, name: string) => { const per = folds.map((x) => x[`top${K}`][name]); return { pooled: pct(h[key], pooled.length), ci95: bootstrap(pooled, K, key), foldMean: mean(per), foldSd: sd(per), foldMin: Math.min(...per), foldMax: Math.max(...per) }; };
  summary[`top${K}`] = Object.fromEntries([["model", one("model", "model")], ...BASE.map(([k, name]) => [name, one(k, name)])]);
}
const slice = (name: string, rows: typeof pooled) => {
  const o: any = { slice: name, N: rows.length };
  for (const K of [1, 3, 5]) o[`top${K}`] = accs(hits(rows, K), rows.length);
  return o;
};
const slices = [
  slice("Bans", pooled.filter((r) => r.kind.startsWith("ban"))), slice("Picks", pooled.filter((r) => r.kind.startsWith("pick"))),
  slice("Game 1 of series", pooled.filter((r) => r.gameN === 1)), slice("Game 2", pooled.filter((r) => r.gameN === 2)), slice("Game 3+", pooled.filter((r) => r.gameN >= 3)),
];
console.log(JSON.stringify(summary, null, 1)); slices.forEach((s) => console.log(JSON.stringify(s)));

// Final weights for the app: fitted on every action in the dataset.
const finalW = fitAll(samples);
const result = {
  generatedAt: new Date().toISOString(), extraContext: useExtra, extraFiles: ex.files.map((x: any) => x.file), extraDrafts: ex.recs.length,
  evalDataset: `${ds.meta.games} games (${ds.meta.source})`, candidates: "all legal champions (not used earlier in the game, not Fearless-burned)",
  protocol: "rolling-origin walk-forward; weights fitted only on series that start before the cutoff; tested on series starting in the next window; features use strictly earlier games only",
  baselines: { mostPopular: "rank by how often the champion was picked (for picks) or banned (for bans) in all earlier games",
    recentPopular: "rank by recency-weighted pick (or ban) count, 60-day half-life",
    roleAwarePopular: "most popular x probability the champion fits a role still open for the team that would play it (picks: acting team; bans: opponent)",
    recentRoleAware: "recent popularity x the same role fit" },
  folds, summary, slices, features: P.FEATURES, weights: finalW,
};
if (out) { writeFileSync(out, JSON.stringify(result, null, 1)); console.log("wrote", out); }
