import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as A from "../src/lib/analytics.ts";
import * as P from "../src/lib/plan.ts";
import type { Dataset } from "../src/lib/types.ts";

const ds: Dataset = JSON.parse(readFileSync(new URL("../public/data/draftlab.json", import.meta.url), "utf8"));
const ctxFor = (us: string, them: string): P.PlanContext => {
  const opp = A.teamGames(ds, them);
  return {
    pools: A.playerPools(A.teamGames(ds, us)),
    oppBans: P.countBans(opp),
    oppPicksByStage: [[1], [2], [3, 4, 5]].map((n) => P.countPicks(A.teamGames(ds, them, { gameN: n }))),
  };
};
const starters = (ctx: P.PlanContext) => {
  const seen = new Set<string>();
  return ctx.pools.filter((p) => (seen.has(p.role) ? false : (seen.add(p.role), true))).map((p) => p.player);
};

test("plan: ban and pick counts match the analytics module", () => {
  const tg = A.teamGames(ds, "Cloud9");
  const bans = P.countBans(tg);
  for (const row of A.banProfile(tg).slice(0, 10)) assert.equal(bans.get(row.champion)!.k, row.n);
  const picks = P.countPicks(tg);
  for (const row of A.pickProfile(tg).slice(0, 10)) assert.equal(picks.get(row.champion)!.k, row.n);
});

test("plan: reusing a champion is a conflict on both cells", () => {
  const ctx = ctxFor("Cloud9", "Team Liquid");
  const [a, b] = starters(ctx);
  const plan = P.emptyPlan([a, b], 3);
  plan[a][0] = "Ahri"; plan[b][2] = "Ahri";
  const rep = P.checkPlan(plan, "hard", ctx);
  assert.equal(rep.conflicts, 2);
  assert.ok(rep.issues.get(`${a}:0`)!.some((i) => i.kind === "reused"));
  assert.ok(rep.issues.get(`${b}:2`)!.some((i) => i.kind === "reused"));
});

test("plan: opponent-burn warnings only under hard Fearless and only after game 1", () => {
  const ctx = ctxFor("Cloud9", "Team Liquid");
  const [top1] = [...ctx.oppPicksByStage[0].entries()].sort((x, y) => y[1].k - x[1].k);
  const [p] = starters(ctx);
  const plan = P.emptyPlan([p], 3);
  plan[p][0] = top1[0];
  assert.ok(!(P.checkPlan(plan, "hard", ctx).issues.get(`${p}:0`) ?? []).some((i) => i.kind === "oppBurn"));
  plan[p] = [null, top1[0], null];
  if (top1[1].k / top1[1].n >= P.OPP_BURN) assert.ok(P.checkPlan(plan, "hard", ctx).issues.get(`${p}:1`)!.some((i) => i.kind === "oppBurn"));
  assert.ok(!(P.checkPlan(plan, "soft", ctx).issues.get(`${p}:1`) ?? []).some((i) => i.kind === "oppBurn"));
});

test("plan: auto-plan never reuses a champion, avoids high-ban champions, and stays in each player's pool", () => {
  for (const [us, them] of [["Cloud9", "Team Liquid"], ["Team Liquid", "Cloud9"], ["FlyQuest", "Cloud9"]]) {
    const ctx = ctxFor(us, them);
    const players = starters(ctx);
    for (const strat of ["comfort-first", "save-comfort"] as const) {
      const plan = P.autoPlan(players, 5, strat, ctx);
      const rep = P.checkPlan(plan, "hard", ctx);
      assert.equal(rep.conflicts, 0, `${us} ${strat}`);
      for (const list of rep.issues.values()) for (const i of list) { assert.notEqual(i.kind, "banRisk"); assert.notEqual(i.kind, "offPool"); }
    }
    const a = P.autoPlan(players, 5, "comfort-first", ctx), b = P.autoPlan(players, 5, "save-comfort", ctx);
    for (const p of players) assert.deepEqual(new Set(a[p].filter(Boolean)), new Set(b[p].filter(Boolean)));
  }
});
