import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as A from "../src/lib/analytics.ts";
import { wilson } from "../src/lib/stats.ts";
import type { Dataset } from "../src/lib/types.ts";

const ds: Dataset = JSON.parse(readFileSync(new URL("../public/data/draftlab.json", import.meta.url), "utf8"));

test("dataset: every game has 20 actions, 10 picks, 5 roster slots per side", () => {
  for (const g of ds.games) {
    assert.equal(g.actions.length, 20, g.id);
    assert.equal(g.actions.filter(([, t]) => t === "pick").length, 10);
    assert.equal(g.roster.blue.length, 5); assert.equal(g.roster.red.length, 5);
    const picks = new Set(g.actions.filter(([, t]) => t === "pick").map(([, , c]) => c));
    for (const s of ["blue", "red"] as const) for (const r of g.roster[s]) assert.ok(picks.has(r.champion));
  }
});

test("dataset: no champion is used twice within one game", () => {
  for (const g of ds.games) {
    const used = g.actions.map(([, , c]) => c).filter(Boolean);
    assert.equal(new Set(used).size, used.length, g.id);
  }
});

test("teamGames respects side and game-number filters", () => {
  const all = A.teamGames(ds, "Cloud9");
  const blue = A.teamGames(ds, "Cloud9", { side: "blue" });
  const g1 = A.teamGames(ds, "Cloud9", { gameN: [1] });
  assert.ok(all.length > 50);
  assert.ok(blue.every((t) => t.g.blue === "Cloud9"));
  assert.ok(g1.every((t) => t.g.n === 1));
  assert.equal(A.teamGames(ds, "Cloud9", { side: "red" }).length + blue.length, all.length);
});

test("pick profile counts each team pick once per game", () => {
  const tg = A.teamGames(ds, "Cloud9");
  const total = A.pickProfile(tg).reduce((s, p) => s + p.n, 0);
  assert.equal(total, tg.length * 5);
});

test("burnedBefore: game 1 burns nothing, later games burn earlier picks", () => {
  const s = A.seriesOf(ds).find((x) => x.games.length >= 3)!;
  assert.equal(A.burnedBefore(ds, s.games[0]).size, 0);
  assert.equal(A.burnedBefore(ds, s.games[1]).size, 10);
  assert.equal(A.burnedBefore(ds, s.games[2]).size, 20);
});

test("predictOpponent never suggests an unavailable champion", () => {
  const tg = A.teamGames(ds, "Team Liquid");
  const roles = A.championRoles(ds);
  const top = A.predictOpponent(tg, "ban", "ban1", new Set(), new Set(), roles);
  const blocked = new Set(top.slice(0, 2).map((c) => c.champion));
  const again = A.predictOpponent(tg, "ban", "ban1", blocked, new Set(), roles);
  assert.ok(again.every((c) => !blocked.has(c.champion)));
  assert.ok(again.every((c) => c.count <= tg.length));
});

test("wilson interval contains the point estimate", () => {
  const [lo, hi] = wilson(7, 10);
  assert.ok(lo < 0.7 && hi > 0.7 && lo > 0 && hi < 1);
});

test("denialCheck splits every game into picked / banned-against / neither", () => {
  const tg = A.teamGames(ds, "Cloud9", {});
  for (const d of A.denialCheck(tg)) {
    assert.equal(d.picked.n + d.banned.n + d.open.n, tg.length);
    assert.ok(d.picked.w <= d.picked.n && d.banned.w <= d.banned.n);
  }
});
