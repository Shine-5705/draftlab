// Descriptive draft analytics over public pro-match data. Every number is a count from the dataset;
// nothing is modeled or invented. Shares are always shown with their sample size.
import type { ActionType, Dataset, Game, Role, Side } from "./types.ts";
import { ROLES } from "./types.ts";
import { inc, top } from "./stats.ts";

export interface Filter { events?: string[]; side?: Side | "any"; gameN?: number[]; since?: string }
export interface TeamGame { g: Game; side: Side; opp: string; won: boolean }

export const PHASES = ["ban1", "pick1", "ban2", "pick2"] as const;
export type Phase = (typeof PHASES)[number];
export const phaseOf = (i: number): Phase => (i < 6 ? "ban1" : i < 12 ? "pick1" : i < 16 ? "ban2" : "pick2");
export const other = (s: Side): Side => (s === "blue" ? "red" : "blue");

export function teamGames(ds: Dataset, team: string, f: Filter = {}): TeamGame[] {
  const out: TeamGame[] = [];
  for (const g of ds.games) {
    const side: Side | null = g.blue === team ? "blue" : g.red === team ? "red" : null;
    if (!side) continue;
    if (f.events?.length && !f.events.includes(g.event)) continue;
    if (f.side && f.side !== "any" && f.side !== side) continue;
    if (f.gameN?.length && !f.gameN.includes(Math.min(g.n, 5))) continue;
    if (f.since && g.date < f.since) continue;
    out.push({ g, side, opp: side === "blue" ? g.red : g.blue, won: g.winner === side });
  }
  return out;
}

export function teamsByGames(ds: Dataset, since = ""): [string, number][] {
  const m = new Map<string, number>();
  for (const g of ds.games) if (g.date >= since) { inc(m, g.blue); inc(m, g.red); }
  return top(m, 999);
}

/** Global role of each champion (most frequent role in the whole dataset). */
export function championRoles(ds: Dataset): Map<string, Map<Role, number>> {
  const m = new Map<string, Map<Role, number>>();
  for (const g of ds.games) for (const s of ["blue", "red"] as Side[]) for (const r of g.roster[s]) {
    if (!r.role) continue;
    if (!m.has(r.champion)) m.set(r.champion, new Map());
    inc(m.get(r.champion)!, r.role);
  }
  return m;
}
export function mainRole(roles: Map<string, Map<Role, number>>, c: string): Role | null {
  const r = roles.get(c);
  return r ? top(r, 1)[0][0] : null;
}

export interface ChampRow { champion: string; n: number; share: number; detail: Record<string, number> }

export function banProfile(tg: TeamGame[], against = false): ChampRow[] {
  const total = new Map<string, number>(), p1 = new Map<string, number>(), p2 = new Map<string, number>();
  for (const { g, side } of tg) {
    const who = against ? other(side) : side;
    g.actions.forEach(([s, t, c], i) => {
      if (s !== who || t !== "ban" || !c) return;
      inc(total, c); inc(i < 6 ? p1 : p2, c);
    });
  }
  return top(total, 999).map(([champion, n]) => ({ champion, n, share: n / tg.length,
    detail: { phase1: p1.get(champion) ?? 0, phase2: p2.get(champion) ?? 0 } }));
}

export interface PickRow extends ChampRow { wins: number; roles: [string, number][]; players: [string, number][]; early: number }
export function pickProfile(tg: TeamGame[]): PickRow[] {
  const n = new Map<string, number>(), w = new Map<string, number>(), early = new Map<string, number>();
  const roles = new Map<string, Map<string, number>>(), players = new Map<string, Map<string, number>>();
  for (const { g, side, won } of tg) {
    let k = 0;
    g.actions.forEach(([s, t, c]) => { if (s === side && t === "pick" && c) { if (k < 3) inc(early, c); k++; } });
    for (const r of g.roster[side]) {
      inc(n, r.champion); if (won) inc(w, r.champion);
      if (!roles.has(r.champion)) roles.set(r.champion, new Map());
      if (!players.has(r.champion)) players.set(r.champion, new Map());
      if (r.role) inc(roles.get(r.champion)!, r.role);
      if (r.player) inc(players.get(r.champion)!, r.player);
    }
  }
  return top(n, 999).map(([champion, k]) => ({ champion, n: k, share: k / tg.length, wins: w.get(champion) ?? 0,
    roles: top(roles.get(champion)!, 3), players: top(players.get(champion)!, 3), early: early.get(champion) ?? 0, detail: {} }));
}

/** Blue-side first pick (B1) and red-side first two picks (R1/R2). */
export function firstPicks(tg: TeamGame[]) {
  const b1 = new Map<string, number>(), r12 = new Map<string, number>();
  let nb = 0, nr = 0;
  for (const { g, side } of tg) {
    if (side === "blue") { nb++; inc(b1, g.actions[6][2]!); }
    else { nr++; inc(r12, g.actions[7][2]!); inc(r12, g.actions[8][2]!); }
  }
  return { blueGames: nb, redGames: nr, b1: top(b1, 8), r12: top(r12, 8) };
}

export interface PoolChamp { champion: string; games: number; wins: number; last: string }
export interface PlayerPool { player: string; role: string; games: number; champs: PoolChamp[] }
export function playerPools(tg: TeamGame[]): PlayerPool[] {
  const m = new Map<string, { roles: Map<string, number>; games: number; champs: Map<string, PoolChamp> }>();
  for (const { g, side, won } of tg) for (const r of g.roster[side]) {
    if (!r.player) continue;
    if (!m.has(r.player)) m.set(r.player, { roles: new Map(), games: 0, champs: new Map() });
    const p = m.get(r.player)!;
    p.games++; if (r.role) inc(p.roles, r.role);
    const c = p.champs.get(r.champion) ?? { champion: r.champion, games: 0, wins: 0, last: "" };
    c.games++; if (won) c.wins++; if (g.date > c.last) c.last = g.date;
    p.champs.set(r.champion, c);
  }
  const order = (r: string) => ROLES.indexOf(r as Role);
  return [...m.entries()].map(([player, p]) => ({ player, role: top(p.roles, 1)[0]?.[0] ?? "?", games: p.games,
    champs: [...p.champs.values()].sort((a, b) => b.games - a.games || b.wins - a.wins || a.champion.localeCompare(b.champion)) }))
    .sort((a, b) => order(a.role) - order(b.role) || b.games - a.games);
}

/** Champions picked by either team earlier in the same series (what hard Fearless burns before game g). */
export function burnedBefore(ds: Dataset, g: Game): Set<string> {
  const out = new Set<string>();
  for (const h of ds.games) if (h.match === g.match && h.n < g.n) for (const s of ["blue", "red"] as Side[]) for (const r of h.roster[s]) out.add(r.champion);
  return out;
}

export interface ShiftRow { n: string; games: number; wins: number; comfort: number; burnedComfort: number; uniqueChamps: number; topPicks: [string, number][]; topBans: [string, number][] }
/** How a team's draft changes from game 1 to game 3+ of a series under Fearless. "Comfort" = a champion in that
 *  player's personal top 3 across the whole filtered sample. */
export function fearlessShift(ds: Dataset, tg: TeamGame[]): ShiftRow[] {
  const pools = new Map(playerPools(tg).map((p) => [p.player, new Set(p.champs.slice(0, 3).map((c) => c.champion))]));
  const buckets: [string, (n: number) => boolean][] = [["Game 1", (n) => n === 1], ["Game 2", (n) => n === 2], ["Game 3+", (n) => n >= 3]];
  return buckets.map(([label, ok]) => {
    const rows = tg.filter((t) => ok(t.g.n));
    let comfort = 0, slots = 0, burnedComfort = 0, players = 0;
    const picks = new Map<string, number>(), bans = new Map<string, number>(), uniq = new Set<string>();
    for (const { g, side } of rows) {
      const burned = burnedBefore(ds, g);
      for (const r of g.roster[side]) {
        slots++; uniq.add(r.champion); inc(picks, r.champion);
        const pool = r.player ? pools.get(r.player) : undefined;
        if (pool?.has(r.champion)) comfort++;
        if (pool) { players++; burnedComfort += [...pool].filter((c) => burned.has(c)).length; }
      }
      g.actions.forEach(([s, t, c]) => { if (s === side && t === "ban" && c) inc(bans, c); });
    }
    return { n: label, games: rows.length, wins: rows.filter((r) => r.won).length, comfort: slots ? comfort / slots : 0,
      burnedComfort: players ? burnedComfort / players : 0, uniqueChamps: uniq.size, topPicks: top(picks, 5), topBans: top(bans, 5) };
  });
}

export interface Fallback { player: string; role: string; burned: string[]; picked: string; game: string }
/** Series games where a player's comfort champion(s) were already burned by Fearless: what did they play instead? */
export function comfortFallbacks(ds: Dataset, tg: TeamGame[]): Fallback[] {
  const pools = new Map(playerPools(tg).map((p) => [p.player, p.champs.slice(0, 3).map((c) => c.champion)]));
  const out: Fallback[] = [];
  for (const { g, side } of tg) {
    if (g.n < 2) continue;
    const burned = burnedBefore(ds, g);
    for (const r of g.roster[side]) {
      const pool = r.player ? pools.get(r.player) : undefined;
      if (!pool) continue;
      const b = pool.filter((c) => burned.has(c));
      if (b.length) out.push({ player: r.player!, role: r.role ?? "?", burned: b, picked: r.champion, game: `${g.event} · ${g.blue} vs ${g.red} · G${g.n}` });
    }
  }
  return out;
}

export interface Macro { games: number; minutes: number; dragons: number; grubs: number; heralds: number; barons: number; towers: number; kills: number }
export function macro(tg: TeamGame[], won?: boolean): Macro {
  const rows = tg.filter((t) => won === undefined || t.won === won);
  const avg = (f: (t: TeamGame) => number | null) => {
    const v = rows.map(f).filter((x): x is number => x != null && !Number.isNaN(x));
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
  };
  return { games: rows.length, minutes: avg((t) => t.g.minutes), dragons: avg((t) => t.g.obj[t.side].dragons),
    grubs: avg((t) => t.g.obj[t.side].grubs), heralds: avg((t) => t.g.obj[t.side].heralds), barons: avg((t) => t.g.obj[t.side].barons),
    towers: avg((t) => t.g.obj[t.side].towers), kills: avg((t) => t.g.obj[t.side].kills) };
}

export interface SeriesView { match: string; event: string; date: string; teams: [string, string]; games: Game[] }
export function seriesOf(ds: Dataset, team?: string): SeriesView[] {
  const m = new Map<string, Game[]>();
  for (const g of ds.games) if (!team || g.blue === team || g.red === team) { if (!m.has(g.match)) m.set(g.match, []); m.get(g.match)!.push(g); }
  return [...m.entries()].map(([match, gs]) => { gs.sort((a, b) => a.n - b.n); return { match, event: gs[0].event, date: gs[0].date,
    teams: [gs[0].blue, gs[0].red].sort() as [string, string], games: gs }; }).sort((a, b) => b.date.localeCompare(a.date));
}

// ---------- live draft support ----------
export interface Candidate { champion: string; count: number; of: number; why: string }

/** Opponent's most frequent choices for the given action type in the given draft phase (empirical, filtered by availability
 *  and, for picks, by roles the opponent still has open). */
export function predictOpponent(tg: TeamGame[], type: ActionType, phase: Phase, unavailable: Set<string>, openRoles: Set<Role>,
  roles: Map<string, Map<Role, number>>, k = 6): Candidate[] {
  const m = new Map<string, number>();
  for (const { g, side } of tg) g.actions.forEach(([s, t, c], i) => { if (s === side && t === type && c && phaseOf(i) === phase) inc(m, c); });
  return top(m, 999).filter(([c]) => !unavailable.has(c) && (type === "ban" || !openRoles.size || openRoles.has(mainRole(roles, c) ?? "Top")))
    .slice(0, k).map(([champion, count]) => ({ champion, count, of: tg.length, why: `${type === "ban" ? "banned" : "picked"} in ${phase === "ban1" || phase === "pick1" ? "phase 1" : "phase 2"} in ${count}/${tg.length} games` }));
}

/** Ban suggestions against an opponent: their most-picked champions still available to them, weighted by how central
 *  the champion is to one player's pool. Score = pick share × (1 + share of that player's games on it). */
export function suggestBans(opp: TeamGame[], unavailable: Set<string>, openRoles: Set<Role>, roles: Map<string, Map<Role, number>>, k = 6): Candidate[] {
  const picks = pickProfile(opp), pools = playerPools(opp);
  return picks.filter((p) => !unavailable.has(p.champion) && (!openRoles.size || openRoles.has(mainRole(roles, p.champion) ?? "Top")))
    .map((p) => {
      const pl = p.players[0]?.[0], pool = pools.find((x) => x.player === pl);
      const dep = pool ? (pool.champs.find((c) => c.champion === p.champion)?.games ?? 0) / pool.games : 0;
      return { p, pl, dep, score: p.share * (1 + dep) };
    })
    .sort((a, b) => b.score - a.score).slice(0, k)
    .map(({ p, pl, dep }) => ({ champion: p.champion, count: p.n, of: opp.length,
      why: `picked in ${p.n}/${opp.length} games${pl ? ` · ${Math.round(dep * 100)}% of ${pl}'s games` : ""}` }));
}

/** Our players' remaining pools for the roles we still need. */
export function ourOptions(ours: TeamGame[], unavailable: Set<string>, openRoles: Set<Role>) {
  return playerPools(ours).filter((p) => openRoles.has(p.role as Role) && p.games >= 3)
    .map((p) => ({ ...p, champs: p.champs.filter((c) => !unavailable.has(c.champion)).slice(0, 5),
      lost: p.champs.slice(0, 5).filter((c) => unavailable.has(c.champion)).map((c) => c.champion) }));
}

/** Plain-language findings computed from the filtered sample (descriptive, with counts). */
export function findings(ds: Dataset, team: string, tg: TeamGame[]): string[] {
  if (tg.length < 3) return [];
  const out: string[] = [];
  const bans = banProfile(tg), picks = pickProfile(tg), fp = firstPicks(tg), shift = fearlessShift(ds, tg);
  const presence = new Map<string, number>();
  for (const { g, side } of tg) {
    const seen = new Set<string>();
    g.actions.forEach(([s, , c]) => { if (s === side && c) seen.add(c); });
    seen.forEach((c) => inc(presence, c));
  }
  const [pc, pn] = top(presence, 1)[0];
  out.push(`${team} picked or banned ${pc} in ${pn}/${tg.length} games (${Math.round((pn / tg.length) * 100)}%) — their highest-presence champion.`);
  if (bans[0]) out.push(`Most frequent ban: ${bans[0].champion}, ${bans[0].n}/${tg.length} games (${bans[0].detail.phase1} in phase 1).`);
  if (fp.blueGames >= 3 && fp.b1[0]) out.push(`On blue side their first pick was ${fp.b1[0][0]} in ${fp.b1[0][1]}/${fp.blueGames} games.`);
  const g1 = shift[0], g3 = shift[2];
  if (g1.games >= 3 && g3.games >= 3)
    out.push(`Comfort picks (each player's top 3) make up ${Math.round(g1.comfort * 100)}% of picks in game 1 vs ${Math.round(g3.comfort * 100)}% in game 3+ (${g1.games} vs ${g3.games} games); by game 3+ an average of ${g3.burnedComfort.toFixed(1)} of each player's top 3 are already burned.`);
  const flex = picks.filter((p) => p.roles.length > 1 && p.roles[1][1] >= 2);
  if (flex.length) out.push(`Flex picks (played in 2+ roles): ${flex.slice(0, 4).map((p) => `${p.champion} (${p.roles.map(([r, k]) => `${r} ${k}`).join(", ")})`).join("; ")}.`);
  const best = picks.filter((p) => p.n >= 4).sort((a, b) => b.wins / b.n - a.wins / a.n)[0];
  if (best) out.push(`Best record on a champion picked 4+ times: ${best.champion} ${best.wins}-${best.n - best.wins}.`);
  return out;
}

export interface DenialRow { champion: string; picked: { w: number; n: number }; banned: { w: number; n: number }; open: { w: number; n: number } }
/** For a team's most-picked champions: their record when they picked it, when the opponent banned it, and when it was
 *  neither picked by them nor banned against them. Descriptive only: bans are not random, so this is not causal. */
export function denialCheck(tg: TeamGame[], k = 8, minPicks = 5): DenialRow[] {
  return pickProfile(tg).filter((p) => p.n >= minPicks).slice(0, k).map(({ champion }) => {
    const row: DenialRow = { champion, picked: { w: 0, n: 0 }, banned: { w: 0, n: 0 }, open: { w: 0, n: 0 } };
    for (const { g, side, won } of tg) {
      const picked = g.roster[side].some((r) => r.champion === champion);
      const banned = g.actions.some(([s, t, c]) => s !== side && t === "ban" && c === champion);
      const b = picked ? row.picked : banned ? row.banned : row.open;
      b.n++; if (won) b.w++;
    }
    return row;
  });
}

// ---------- games 3, 4, 5: champion-level pick/ban shift ----------
export interface StageCol { key: "1" | "2" | "3" | "4" | "5" | "3-5"; label: string; games: number }
export interface StageCell { k: number; n: number; small: boolean }
export interface StageShiftRow { champion: string; cells: StageCell[] }
export interface StageShift { columns: StageCol[]; picks: StageShiftRow[]; bans: StageShiftRow[]; bansAgainst: StageShiftRow[] }
export const SMALL_N = 5;

/** Champion-by-champion view of how a team picks and bans in games 1, 2, 3, 4 and 5 of Fearless series, plus a
 *  combined "3–5" column. Every cell is k/n (games with the action / games of that stage); cells with n < SMALL_N
 *  are flagged as small samples. Rows are the champions most often picked (or banned) in games 3–5. Descriptive only. */
export function stageShift(tg: TeamGame[], rows = 10): StageShift {
  const defs: [StageCol["key"], string, (n: number) => boolean][] = [
    ["1", "Game 1", (n) => n === 1], ["2", "Game 2", (n) => n === 2], ["3", "Game 3", (n) => n === 3],
    ["4", "Game 4", (n) => n === 4], ["5", "Game 5", (n) => n === 5], ["3-5", "Games 3–5", (n) => n >= 3],
  ];
  const buckets = defs.map(([key, label, ok]) => ({ col: { key, label, games: 0 } as StageCol,
    picks: new Map<string, number>(), bans: new Map<string, number>(), against: new Map<string, number>(), rows: tg.filter((t) => ok(t.g.n)) }));
  for (const b of buckets) {
    b.col.games = b.rows.length;
    for (const { g, side } of b.rows) {
      for (const r of g.roster[side]) inc(b.picks, r.champion);
      g.actions.forEach(([s, t, c]) => { if (t !== "ban" || !c) return; inc(s === side ? b.bans : b.against, c); });
    }
  }
  const deep = buckets[5];
  const rank = (get: (b: (typeof buckets)[number]) => Map<string, number>): StageShiftRow[] =>
    top(get(deep), rows).map(([champion]) => ({ champion, cells: buckets.map((b) => ({ k: get(b).get(champion) ?? 0, n: b.col.games, small: b.col.games < SMALL_N })) }));
  return { columns: buckets.map((b) => b.col), picks: rank((b) => b.picks), bans: rank((b) => b.bans), bansAgainst: rank((b) => b.against) };
}
