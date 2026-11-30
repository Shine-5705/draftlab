// DraftLab Fearless Draft engine. Pure, dependency-free, deterministic.
// Standard tournament draft order (20 actions per game):
//   Ban phase 1:  B R B R B R
//   Pick phase 1: B R R B B R
//   Ban phase 2:  R B R B
//   Pick phase 2: R B B R
export const DRAFT_ORDER = [
  ["blue", "ban"], ["red", "ban"], ["blue", "ban"], ["red", "ban"], ["blue", "ban"], ["red", "ban"],
  ["blue", "pick"], ["red", "pick"], ["red", "pick"], ["blue", "pick"], ["blue", "pick"], ["red", "pick"],
  ["red", "ban"], ["blue", "ban"], ["red", "ban"], ["blue", "ban"],
  ["red", "pick"], ["blue", "pick"], ["blue", "pick"], ["red", "pick"],
];

/**
 * @typedef {"blue"|"red"} Side
 * @typedef {{ side: Side, type: "ban"|"pick", team: string, champion: string|null }} Action
 * @typedef {{ number: number, blue: string, red: string, decider: boolean, actions: Action[], winner: string|null }} Game
 * @typedef {{ teamA: string, teamB: string, bestOf: 1|3|5, mode: "hard"|"soft"|"none", resetFinalGame: boolean, games: Game[], current: Game|null }} Series
 */

/** Rule variants.
 *  hard: a champion picked by either team in an earlier game is unavailable to both teams.
 *  soft: a champion is unavailable only to the team that picked it earlier.
 *  none: classic per-game draft.
 *  resetFinalGame: if true, the deciding game of the series (e.g. game 5 of a Bo5) ignores burned champions. */
export function newSeries({ teamA, teamB, bestOf = 3, mode = "hard", resetFinalGame = false }) {
  if (!teamA || !teamB || teamA === teamB) throw new Error("two distinct team names required");
  if (![1, 3, 5].includes(bestOf)) throw new Error("bestOf must be 1, 3 or 5");
  if (!["hard", "soft", "none"].includes(mode)) throw new Error("mode must be hard, soft or none");
  return { teamA, teamB, bestOf, mode, resetFinalGame, games: [], current: null };
}

export function winsNeeded(s) { return Math.floor(s.bestOf / 2) + 1; }

export function score(s) {
  const w = { [s.teamA]: 0, [s.teamB]: 0 };
  for (const g of s.games) if (g.winner) w[g.winner]++;
  return w;
}

export function seriesOver(s) {
  const w = score(s);
  return w[s.teamA] >= winsNeeded(s) || w[s.teamB] >= winsNeeded(s);
}

function isDecider(s) {
  const w = score(s), need = winsNeeded(s) - 1;
  return s.bestOf > 1 && w[s.teamA] === need && w[s.teamB] === need;
}

export function startGame(s, { blue }) {
  if (s.current) throw new Error("finish the current game first");
  if (seriesOver(s)) throw new Error("series is over");
  if (blue !== s.teamA && blue !== s.teamB) throw new Error("blue side must be one of the series teams");
  const red = blue === s.teamA ? s.teamB : s.teamA;
  return { ...s, current: { number: s.games.length + 1, blue, red, actions: [], decider: isDecider(s) } };
}

/** Champions a team may not pick in the current game because of earlier games.
 * @param {Series} s
 * @param {string} team
 * @returns {Set<string>}
 */
export function burnedFor(s, team) {
  const out = new Set();
  if (s.mode === "none" || (s.resetFinalGame && s.current && s.current.decider)) return out;
  for (const g of s.games) for (const a of g.actions) {
    if (a.type !== "pick") continue;
    if (s.mode === "hard" || a.team === team) out.add(a.champion);
  }
  return out;
}

export function nextAction(s) {
  const g = s.current;
  if (!g || g.actions.length >= DRAFT_ORDER.length) return null;
  const [side, type] = DRAFT_ORDER[g.actions.length];
  return { side, type, team: g[side], index: g.actions.length };
}

/** Why `champion` can't be used for the next action, or null if it is legal. */
export function illegalReason(s, champion) {
  const n = nextAction(s);
  if (!n) return "no action pending";
  if (!champion) return n.type === "ban" ? null : "a pick needs a champion"; // empty ban = skipped ban
  const used = s.current.actions.find((a) => a.champion === champion);
  if (used) return `${champion} was already ${used.type === "ban" ? "banned" : "picked"} this game`;
  if (n.type === "pick" && burnedFor(s, n.team).has(champion)) return `${champion} is burned for ${n.team} (Fearless)`;
  return null;
}

export function act(s, champion) {
  const why = illegalReason(s, champion);
  if (why) throw new Error(why);
  const n = nextAction(s);
  const current = { ...s.current, actions: [...s.current.actions, { team: n.team, side: n.side, type: n.type, champion: champion || null }] };
  return { ...s, current };
}

export function undo(s) {
  if (!s.current || !s.current.actions.length) throw new Error("nothing to undo");
  return { ...s, current: { ...s.current, actions: s.current.actions.slice(0, -1) } };
}

export function finishGame(s, { winner }) {
  const g = s.current;
  if (!g) throw new Error("no game in progress");
  if (g.actions.length !== DRAFT_ORDER.length) throw new Error("draft is not complete");
  if (winner !== s.teamA && winner !== s.teamB) throw new Error("winner must be a series team");
  return { ...s, games: [...s.games, { ...g, winner }], current: null };
}

/** Remaining options for a team from a champion pool (e.g. a player's comfort pool). */
export function available(s, team, pool) {
  const burned = burnedFor(s, team);
  const taken = new Set((s.current?.actions || []).map((a) => a.champion));
  return pool.filter((c) => !burned.has(c) && !taken.has(c));
}
