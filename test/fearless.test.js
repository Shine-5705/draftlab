import test from "node:test";
import assert from "node:assert/strict";
import * as F from "../src/engine/fearless.js";

const champs = Array.from({ length: 200 }, (_, i) => `C${i}`);
function playGame(s, blue, offset, winner) {
  s = F.startGame(s, { blue });
  for (let i = 0; i < 20; i++) s = F.act(s, champs[offset + i]);
  return F.finishGame(s, { winner });
}

test("draft order has 10 bans and 10 picks, 5 picks per side", () => {
  assert.equal(F.DRAFT_ORDER.length, 20);
  const picks = F.DRAFT_ORDER.filter(([, t]) => t === "pick");
  assert.equal(picks.length, 10);
  assert.equal(picks.filter(([s]) => s === "blue").length, 5);
});

test("hard fearless burns earlier picks for both teams, not bans", () => {
  let s = F.newSeries({ teamA: "C9", teamB: "TL", bestOf: 3 });
  s = playGame(s, "C9", 0, "C9");
  const g1 = s.games[0];
  const pick = g1.actions.find((a) => a.type === "pick" && a.team === "C9").champion;
  const ban = g1.actions.find((a) => a.type === "ban").champion;
  s = F.startGame(s, { blue: "TL" });
  for (let i = 0; i < 6; i++) s = F.act(s, champs[100 + i]); // bans
  assert.match(F.illegalReason(s, pick), /burned/);           // TL can't take C9's earlier pick
  assert.equal(F.illegalReason(s, ban), null);                 // earlier bans are free again
});

test("soft fearless only burns a team's own picks", () => {
  let s = F.newSeries({ teamA: "C9", teamB: "TL", bestOf: 3, mode: "soft" });
  s = playGame(s, "C9", 0, "TL");
  const c9pick = s.games[0].actions.find((a) => a.type === "pick" && a.team === "C9").champion;
  assert.ok(F.burnedFor(s, "C9").has(c9pick));
  assert.ok(!F.burnedFor(s, "TL").has(c9pick));
});

test("no champion twice in one game; picks need a champion; empty ban allowed", () => {
  let s = F.startGame(F.newSeries({ teamA: "A", teamB: "B" }), { blue: "A" });
  s = F.act(s, "Azir");
  assert.throws(() => F.act(s, "Azir"), /already banned/);
  s = F.act(s, null);
  for (let i = 0; i < 4; i++) s = F.act(s, `X${i}`);
  assert.throws(() => F.act(s, null), /needs a champion/);
});

test("series ends at the right score and deciding game can reset", () => {
  let s = F.newSeries({ teamA: "A", teamB: "B", bestOf: 5, resetFinalGame: true });
  s = playGame(s, "A", 0, "A");
  s = playGame(s, "B", 20, "B");
  s = playGame(s, "A", 40, "A");
  s = playGame(s, "B", 60, "B");
  s = F.startGame(s, { blue: "A" });
  assert.equal(s.current.decider, true);
  assert.equal(F.burnedFor(s, "A").size, 0);
  for (let i = 0; i < 20; i++) s = F.act(s, champs[i]); // game-1 champions are legal again
  s = F.finishGame(s, { winner: "A" });
  assert.ok(F.seriesOver(s));
  assert.throws(() => F.startGame(s, { blue: "A" }), /over/);
});

test("undo and available()", () => {
  let s = F.newSeries({ teamA: "A", teamB: "B" });
  s = playGame(s, "A", 0, "B");
  s = F.startGame(s, { blue: "B" });
  s = F.act(s, "Orianna");
  s = F.undo(s);
  assert.equal(s.current.actions.length, 0);
  const aPick = s.games[0].actions.find((a) => a.type === "pick").champion;
  assert.deepEqual(F.available(s, "A", [aPick, "Orianna"]), ["Orianna"]);
});
