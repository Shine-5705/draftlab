// Fearless series planner: pure functions. A plan assigns one champion per player per game.
// All warnings are counts from the dataset (k/n); nothing here predicts a result.
import type { PlayerPool, TeamGame } from "./analytics.ts";

export type PlanMode = "hard" | "soft";
/** player -> champion per game (index 0 = game 1); null = not planned */
export type Plan = Record<string, (string | null)[]>;
export interface KN { k: number; n: number }
export interface PlanContext {
  pools: PlayerPool[];
  /** how often the opponent banned each champion, over their games in scope */
  oppBans: Map<string, KN>;
  /** opponent's picks by series stage: [game 1, game 2, game 3+] */
  oppPicksByStage: Map<string, KN>[];
}
export type IssueKind = "reused" | "oppBurn" | "banRisk" | "offPool";
export interface Issue { kind: IssueKind; text: string }

export const BAN_RISK = 0.25;
export const OPP_BURN = 0.15;
const pct = (x: KN) => `${x.k}/${x.n}`;
export const stageOf = (game: number) => Math.min(game, 3) - 1; // 1 -> 0, 2 -> 1, 3+ -> 2

/** Counts per champion over a set of team-games: bans made by the team, or picks by the team. */
export function countBans(tg: TeamGame[]): Map<string, KN> {
  const m = new Map<string, KN>();
  for (const { g, side } of tg) for (const c of new Set(g.actions.filter(([s, t, ch]) => s === side && t === "ban" && ch).map(([, , ch]) => ch as string))) { const r = m.get(c) ?? { k: 0, n: tg.length }; r.k++; m.set(c, r); }
  return m;
}
export function countPicks(tg: TeamGame[]): Map<string, KN> {
  const m = new Map<string, KN>();
  for (const { g, side } of tg) for (const s of g.roster[side]) { const r = m.get(s.champion) ?? { k: 0, n: tg.length }; r.k++; m.set(s.champion, r); }
  return m;
}

export function emptyPlan(players: string[], bestOf: number): Plan {
  return Object.fromEntries(players.map((p) => [p, Array.from({ length: bestOf }, () => null)]));
}

export interface PlanReport {
  issues: Map<string, Issue[]>; // key `${player}:${gameIndex}`
  used: number;
  conflicts: number;
  warnings: number;
  /** pool champions (>= 2 games) each player has not been planned on */
  reserve: Map<string, string[]>;
}

export function checkPlan(plan: Plan, mode: PlanMode, ctx: PlanContext): PlanReport {
  const issues = new Map<string, Issue[]>();
  const add = (key: string, i: Issue) => issues.set(key, [...(issues.get(key) ?? []), i]);
  const where = new Map<string, string[]>();
  for (const [player, cells] of Object.entries(plan)) cells.forEach((c, gi) => { if (c) where.set(c, [...(where.get(c) ?? []), `${player}:${gi}`]); });
  // our team can play a champion once per series under both hard and soft Fearless
  for (const [c, keys] of where) if (keys.length > 1) for (const k of keys) {
    const others = keys.filter((x) => x !== k).map((x) => `G${Number(x.split(":")[1]) + 1}`).join(", ");
    add(k, { kind: "reused", text: `${c} is also planned in ${others}: Fearless allows it once per series` });
  }
  const pool = new Map(ctx.pools.map((p) => [p.player, p]));
  for (const [player, cells] of Object.entries(plan)) cells.forEach((c, gi) => {
    if (!c) return;
    const key = `${player}:${gi}`;
    const ban = ctx.oppBans.get(c);
    if (ban && ban.n && ban.k / ban.n >= BAN_RISK) add(key, { kind: "banRisk", text: `Opponent bans ${c} in ${pct(ban)} games` });
    if (mode === "hard" && gi > 0) {
      // under hard Fearless the opponent's own earlier picks burn it for us too
      const hits = ctx.oppPicksByStage.slice(0, stageOf(gi + 1)).map((m, s) => [s, m.get(c)] as const).filter(([, x]) => x && x.n && x.k / x.n >= OPP_BURN);
      for (const [s, x] of hits) add(key, { kind: "oppBurn", text: `They pick ${c} in ${pct(x!)} of their ${s === 0 ? "game-1" : "game-2"} drafts; it may be burned before G${gi + 1}` });
    }
    const pc = pool.get(player)?.champs.find((x) => x.champion === c);
    if (!pc) add(key, { kind: "offPool", text: `${player} has no games on ${c} in this sample` });
  });
  const planned = new Set(where.keys());
  const reserve = new Map(ctx.pools.map((p) => [p.player, p.champs.filter((c) => c.games >= 2 && !planned.has(c.champion)).map((c) => c.champion)]));
  let conflicts = 0, warnings = 0;
  for (const list of issues.values()) for (const i of list) i.kind === "reused" ? conflicts++ : warnings++;
  return { issues, used: planned.size, conflicts, warnings, reserve };
}

export type Strategy = "comfort-first" | "save-comfort";
/**
 * A starting point, not a recommendation: gives each player their most-played champions (>= 2 games) that the
 * opponent bans in under 25% of games, one per game, never reusing a champion team-wide. "save-comfort" puts each
 * player's most-played champion in the last game instead of the first.
 */
export function autoPlan(players: string[], bestOf: number, strategy: Strategy, ctx: PlanContext): Plan {
  const plan = emptyPlan(players, bestOf);
  const taken = new Set<string>();
  const pools = new Map(ctx.pools.map((p) => [p.player, p]));
  // players with the fewest options pick first so flex champions go where they are needed most
  const order = [...players].sort((a, b) => (pools.get(a)?.champs.length ?? 0) - (pools.get(b)?.champs.length ?? 0));
  for (const p of order) {
    const cands = (pools.get(p)?.champs ?? []).filter((c) => c.games >= 2).filter((c) => {
      const b = ctx.oppBans.get(c.champion);
      return !(b && b.n && b.k / b.n >= BAN_RISK);
    });
    const picks: string[] = [];
    for (const c of cands) { if (picks.length >= bestOf) break; if (!taken.has(c.champion)) { picks.push(c.champion); taken.add(c.champion); } }
    const seq = strategy === "save-comfort" ? [...picks].reverse() : picks;
    seq.forEach((c, i) => { plan[p][i] = c; });
  }
  return plan;
}

/** Plain-text export for a coaching doc or chat. */
export function planText(plan: Plan, bestOf: number, us: string, them: string, mode: PlanMode, rep: PlanReport): string {
  const lines = [`${us} vs ${them} · Bo${bestOf} · ${mode} Fearless`, ""];
  for (let g = 0; g < bestOf; g++) {
    lines.push(`Game ${g + 1}: ` + Object.entries(plan).map(([p, cells]) => `${p} ${cells[g] ?? "—"}`).join(" · "));
  }
  lines.push("", `Champions used: ${rep.used} · conflicts: ${rep.conflicts} · warnings: ${rep.warnings}`);
  for (const [k, list] of rep.issues) for (const i of list) lines.push(`  [G${Number(k.split(":")[1]) + 1} ${k.split(":")[0]}] ${i.text}`);
  return lines.join("\n");
}
