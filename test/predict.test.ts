import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as P from "../src/lib/predict.ts";
import type { Dataset } from "../src/lib/types.ts";

const ds: Dataset = JSON.parse(readFileSync(new URL("../public/data/draftlab.json", import.meta.url), "utf8"));
const bt = JSON.parse(readFileSync(new URL("../public/data/backtest.json", import.meta.url), "utf8"));
const champs = ds.champions.map((c) => c.name);
const recs = ds.games.map((g) => P.fromGame(g));

test("draft order: 20 sides and phases match the tournament order", () => {
  assert.equal(P.DRAFT_SIDES.length, 20);
  ds.games.slice(0, 50).forEach((g) => g.actions.forEach(([side], i) => assert.equal(side, P.DRAFT_SIDES[i])));
  assert.deepEqual([0, 6, 12, 16].map(P.kindOf), ["ban1", "pick1", "ban2", "pick2"]);
});

test("legal candidates exclude champions used this game and Fearless-burned ones", () => {
  const c = P.legal(["A", "B", "C", "D"], ["A"], new Set(["C"]));
  assert.deepEqual(c, ["B", "D"]);
});

test("context: acting team, earlier picks and series bans are taken from the right places", () => {
  const g = { t: 1, blue: "X", red: "Y", actions: ["a", "b", "c", "d", "e", "f", "P1", "P2", "P3", null, null, null, null, null, null, null, null, null, null, null] };
  const prev = [{ blue: "Y", red: "X", actions: ["q", "r", ...new Array(18).fill(null)] }];
  const x = P.ctxFor(g, 9, prev);
  assert.equal(x.team, "X"); assert.equal(x.opp, "Y"); assert.equal(x.kind, "pick1"); assert.equal(x.type, "pick");
  assert.deepEqual(x.teamPicks, ["P1"]); assert.deepEqual(x.oppPicks, ["P2", "P3"]);
  assert.deepEqual(x.seriesBans, [{ team: "Y", champion: "q" }, { team: "X", champion: "r" }]);
  assert.deepEqual([...P.burnedBy([{ actions: g.actions }])].sort(), ["P1", "P2", "P3"]);
});

test("real data: the actual champion is always among the legal candidates (filter is fair to every ranker)", () => {
  const byMatch = new Map<string, P.DraftRec[]>();
  for (const g of [...recs].sort((a, b) => a.n - b.n)) {
    const earlier = byMatch.get(g.match) ?? [];
    const burned = P.burnedBy(earlier);
    g.actions.forEach((y, i) => { if (y) assert.ok(P.legal(champs, g.actions.slice(0, i).filter(Boolean) as string[], burned).includes(y), `${g.id} #${i} ${y}`); });
    byMatch.set(g.match, [...earlier, g]);
  }
});

test("leak check: features for a draft come only from earlier games (adding the draft itself would change them)", () => {
  const sorted = [...recs].sort((a, b) => a.t - b.t);
  const target = sorted[400];
  const before = sorted.filter((g) => g.t < target.t);
  const x = P.ctxFor(target, 7, []);
  const a = new Float64Array(P.NF), b = new Float64Array(P.NF), c = new Float64Array(P.NF);
  P.stateFrom(before).features(x, target.actions[7]!, a);
  P.stateFrom([...before].reverse()).features(x, target.actions[7]!, b); // order of input does not matter
  P.stateFrom([...before, target]).features(x, target.actions[7]!, c);  // what a leak would look like
  assert.deepEqual([...a].map((v) => v.toFixed(9)), [...b].map((v) => v.toFixed(9)));
  assert.notDeepEqual([...a], [...c]);
});

test("rank and suggest: probabilities sum to 1 and only candidates are returned", () => {
  const st = P.stateFrom(recs.slice(0, 600));
  const g = recs[700];
  const x = P.ctxFor(g, 6, []);
  const cands = P.legal(champs, g.actions.slice(0, 6).filter(Boolean) as string[], []);
  const r = P.rank(st, bt.weights, x, cands);
  assert.equal(r.length, cands.length);
  assert.ok(Math.abs(r.reduce((s, [, p]) => s + p, 0) - 1) < 1e-9);
  const s = P.suggest(st, bt.weights, x, cands, 5);
  assert.equal(s.length, 5); for (const c of s) assert.ok(cands.includes(c.champion));
  assert.ok(s[0].p >= s[4].p);
});

test("fit: learns to prefer the feature that marks the right answer", () => {
  const samples = Array.from({ length: 40 }, () => {
    const n = 5, X = new Float64Array(n * P.NF); const y = 2;
    for (let i = 0; i < n; i++) X[i * P.NF] = i === y ? 1 : 0;
    return { X, n, y };
  });
  const w = P.fit(samples, { iters: 200 });
  assert.ok(w[0] > 1);
});

test("backtest file: time folds never train on a series from the test window, and N adds up", () => {
  let N = 0;
  for (const f of bt.folds) {
    assert.ok(f.trainLastSeriesStart < f.testFirstSeriesStart, `fold ${f.fold}`);
    N += f.testActions;
    for (const K of [1, 3, 5]) for (const k of ["model", "mostPopular", "recentPopular", "roleAwarePopular", "recentRoleAware"]) {
      const v = f[`top${K}`][k]; assert.ok(v >= 0 && v <= 100);
    }
  }
  assert.equal(N, bt.summary.N);
  assert.ok(bt.summary.top1.model.pooled <= bt.summary.top3.model.pooled && bt.summary.top3.model.pooled <= bt.summary.top5.model.pooled);
  for (const k of P.KINDS) assert.equal(bt.weights[k].length, P.NF);
});
