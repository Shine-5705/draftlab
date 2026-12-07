import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as A from "../src/lib/analytics.ts";
import type { Dataset } from "../src/lib/types.ts";

const ds: Dataset = JSON.parse(readFileSync(new URL("../public/data/draftlab.json", import.meta.url), "utf8"));

test("stage shift: column sample sizes equal the team's games at each game number", () => {
  for (const [team] of A.teamsByGames(ds).slice(0, 12)) {
    const tg = A.teamGames(ds, team);
    const st = A.stageShift(tg);
    const count = (ok: (n: number) => boolean) => tg.filter((t) => ok(t.g.n)).length;
    assert.deepEqual(st.columns.map((c) => c.games), [count((n) => n === 1), count((n) => n === 2), count((n) => n === 3),
      count((n) => n === 4), count((n) => n === 5), count((n) => n >= 3)], team);
    for (const r of [...st.picks, ...st.bans, ...st.bansAgainst]) {
      r.cells.forEach((c, i) => { assert.equal(c.n, st.columns[i].games); assert.ok(c.k <= c.n, `${team} ${r.champion}`); assert.equal(c.small, c.n < 5); });
      assert.equal(r.cells[5].k, r.cells[2].k + r.cells[3].k + r.cells[4].k, `${team} ${r.champion}: 3–5 = 3 + 4 + 5`);
    }
  }
});

test("stage shift: pick cells agree with the existing Fearless shift 'most picked' counts", () => {
  const tg = A.teamGames(ds, "Cloud9");
  const st = A.stageShift(tg), shift = A.fearlessShift(ds, tg);
  const deep = shift[2].topPicks[0];
  const row = st.picks.find((r) => r.champion === deep[0]);
  assert.ok(row); assert.equal(row.cells[5].k, deep[1]);
});

test("stage shift: a column with fewer than 5 games is flagged small, empty columns show n = 0", () => {
  const teams = A.teamsByGames(ds).map(([t]) => t);
  let flagged = 0, empty = 0;
  for (const team of teams) {
    const st = A.stageShift(A.teamGames(ds, team));
    for (const i of [2, 3, 4]) {
      const n = st.columns[i].games;
      for (const r of st.picks) { assert.equal(r.cells[i].small, n < 5); if (n > 0 && n < 5) flagged++; if (n === 0) empty++; }
    }
  }
  assert.ok(flagged > 0 && empty > 0);
});
