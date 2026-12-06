// DraftLab next-action predictor: ranks every legal champion for the next pick or ban.
// Pure and deterministic. Features use only games that happened strictly before the draft being predicted
// (plus earlier actions of the same game and earlier games of the same series), so the same code is used for the
// walk-forward backtest (scripts/backtest.ts) and in the app. Weights are fitted by softmax regression.
import type { Role, Side } from "./types.ts";
import { ROLES } from "./types.ts";

export type Kind = "ban1" | "pick1" | "ban2" | "pick2";
export const KINDS: Kind[] = ["ban1", "pick1", "ban2", "pick2"];
export const kindOf = (i: number): Kind => (i < 6 ? "ban1" : i < 12 ? "pick1" : i < 16 ? "ban2" : "pick2");
export const DRAFT_SIDES: Side[] = ["blue", "red", "blue", "red", "blue", "red", "blue", "red", "red", "blue", "blue", "red",
  "red", "blue", "red", "blue", "red", "blue", "blue", "red"];

/** One draft in the form the predictor needs (works for the app dataset and the extra-league file). */
export interface DraftRec {
  id: string; match: string; n: number; t: number; // t = days since 1970 (UTC)
  blue: string; red: string;
  actions: (string | null)[]; // 20 champions in tournament order (null = skipped ban)
  roster: Record<Side, { champion: string; role: Role | null; player: string | null }[]>;
}

export const FEATURES = [
  "log global rate (this action type, 60d)", "log global rate (this phase, 60d)", "log global rate (14d)",
  "log team rate (this action type)", "log roster pool, open roles", "log role fit (acting team's open roles)",
  "log opponent roster pool, open roles", "log role fit (opponent's open roles)", "log banned-against-opponent rate",
  "banned by acting team earlier in series", "banned by opponent earlier in series", "log games seen (any role)",
] as const;
export const NF = FEATURES.length;

const LN2 = Math.log(2);
/** Exponentially decayed counter keyed by string. value(t) = sum of w * 2^-((t - t_i)/halfLife). */
class Decay {
  v = new Map<string, number>(); last = new Map<string, number>(); h: number;
  constructor(h: number) { this.h = h; }
  add(k: string, t: number, w = 1) {
    const lt = this.last.get(k);
    const cur = lt === undefined ? 0 : this.v.get(k)! * Math.exp(-LN2 * (t - lt) / this.h);
    this.v.set(k, cur + w); this.last.set(k, t);
  }
  get(k: string, t: number) {
    const lt = this.last.get(k);
    return lt === undefined ? 0 : this.v.get(k)! * Math.exp(-LN2 * Math.max(0, t - lt) / this.h);
  }
}

export interface Ctx {
  t: number; team: string; opp: string; kind: Kind; type: "ban" | "pick";
  teamPicks: string[]; oppPicks: string[]; // earlier picks in this game
  seriesBans: { team: string; champion: string }[]; // bans in earlier games of this series
}

export class State {
  g60 = new Decay(60); g14 = new Decay(14); // global, keys `${type}|c`, `${kind}|c`, `games`
  team = new Decay(90); // `${team}|${type}|c`, `${team}|games`, `${team}|against|c` (banned against team)
  player = new Decay(120); // `${player}|c`
  roles = new Map<string, Map<Role, number>>(); // champion -> role counts (cumulative)
  seen = new Map<string, number>(); // champion -> games picked
  roster = new Map<string, { player: string; role: Role }[]>(); // team -> latest lineup

  add(g: DraftRec) {
    const t = g.t;
    this.g60.add("games", t); this.g14.add("games", t);
    for (const tm of [g.blue, g.red]) this.team.add(`${tm}|games`, t);
    g.actions.forEach((c, i) => {
      if (!c) return;
      const kind = kindOf(i), type = kind.startsWith("ban") ? "ban" : "pick";
      const side = DRAFT_SIDES[i], tm = side === "blue" ? g.blue : g.red, op = side === "blue" ? g.red : g.blue;
      this.g60.add(`${type}|${c}`, t); this.g60.add(`${kind}|${c}`, t); this.g14.add(`${type}|${c}`, t);
      this.team.add(`${tm}|${type}|${c}`, t);
      if (type === "ban") this.team.add(`${op}|against|${c}`, t);
    });
    for (const side of ["blue", "red"] as Side[]) {
      const lineup: { player: string; role: Role }[] = [];
      for (const r of g.roster[side]) {
        this.seen.set(r.champion, (this.seen.get(r.champion) ?? 0) + 1);
        if (r.role) { if (!this.roles.has(r.champion)) this.roles.set(r.champion, new Map()); const m = this.roles.get(r.champion)!; m.set(r.role, (m.get(r.role) ?? 0) + 1); }
        if (r.player) { this.player.add(`${r.player}|${r.champion}`, t); if (r.role) lineup.push({ player: r.player, role: r.role }); }
      }
      if (lineup.length >= 4) this.roster.set(side === "blue" ? g.blue : g.red, lineup);
    }
  }

  /** P(champion plays role r), smoothed toward uniform. */
  roleP(c: string, r: Role) {
    const m = this.roles.get(c); let tot = 0; if (m) for (const v of m.values()) tot += v;
    return ((m?.get(r) ?? 0) + 0.2) / (tot + 1);
  }
  /** Roles still open for a team after these picks (greedy: most certain champion first takes its likeliest free role). */
  openRoles(picks: string[]): Set<Role> {
    const free = new Set<Role>(ROLES);
    const ranked = picks.map((c) => ROLES.map((r) => [r, this.roleP(c, r)] as [Role, number]).sort((a, b) => b[1] - a[1]))
      .sort((a, b) => b[0][1] - a[0][1]);
    for (const opts of ranked) { const r = opts.find(([x]) => free.has(x)); if (r) free.delete(r[0]); }
    return free;
  }

  features(x: Ctx, c: string, out: Float64Array | number[], o = 0) {
    const L = (v: number) => Math.log(v + 1e-3);
    const gG = this.g60.get("games", x.t) + 1, gG14 = this.g14.get("games", x.t) + 1;
    const tg = this.team.get(`${x.team}|games`, x.t) + 1, og = this.team.get(`${x.opp}|games`, x.t) + 1;
    const open = this.openRoles(x.teamPicks), oOpen = this.openRoles(x.oppPicks);
    const pool = (team: string, roles: Set<Role>) => {
      let s = 0; for (const p of this.roster.get(team) ?? []) if (roles.has(p.role)) s += this.player.get(`${p.player}|${c}`, x.t);
      return s;
    };
    let fit = 0; for (const r of open) fit += this.roleP(c, r);
    let ofit = 0; for (const r of oOpen) ofit += this.roleP(c, r);
    let byTeam = 0, byOpp = 0;
    for (const b of x.seriesBans) if (b.champion === c) { if (b.team === x.team) byTeam++; else byOpp++; }
    out[o + 0] = L(this.g60.get(`${x.type}|${c}`, x.t) / gG);
    out[o + 1] = L(this.g60.get(`${x.kind}|${c}`, x.t) / gG);
    out[o + 2] = L(this.g14.get(`${x.type}|${c}`, x.t) / gG14);
    out[o + 3] = L(this.team.get(`${x.team}|${x.type}|${c}`, x.t) / tg);
    out[o + 4] = Math.log1p(pool(x.team, open));
    out[o + 5] = L(fit);
    out[o + 6] = Math.log1p(pool(x.opp, oOpen));
    out[o + 7] = L(ofit);
    out[o + 8] = L(this.team.get(`${x.opp}|against|${c}`, x.t) / og);
    out[o + 9] = Math.min(byTeam, 2);
    out[o + 10] = Math.min(byOpp, 2);
    out[o + 11] = Math.log1p(this.seen.get(c) ?? 0);
  }
}

export type Weights = Record<Kind, number[]>;

/** Score and rank candidates. Returns [champion, probability] sorted descending. */
export function rank(st: State, w: Weights, x: Ctx, candidates: string[]): [string, number][] {
  const f = new Float64Array(NF), wk = w[x.kind];
  const s = candidates.map((c) => { st.features(x, c, f); let z = 0; for (let j = 0; j < NF; j++) z += wk[j] * f[j]; return z; });
  const m = Math.max(...s); const e = s.map((z) => Math.exp(z - m)); const tot = e.reduce((a, b) => a + b, 0);
  return candidates.map((c, i) => [c, e[i] / tot] as [string, number]).sort((a, b) => b[1] - a[1]);
}

/** Baseline 1: most popular for this action type (all earlier games, no decay). */
export function rankPopular(pop: Map<string, number>, type: "ban" | "pick", candidates: string[]): string[] {
  return [...candidates].sort((a, b) => (pop.get(`${type}|${b}`) ?? 0) - (pop.get(`${type}|${a}`) ?? 0) || a.localeCompare(b));
}
/** Baseline 2: role-aware popularity: popularity x P(champion fits one of the open roles of the team that will play it). */
export function rankRoleAware(st: State, pop: Map<string, number>, x: Ctx, candidates: string[]): string[] {
  const open = st.openRoles(x.type === "pick" ? x.teamPicks : x.oppPicks);
  const sc = (c: string) => { let fit = 0; for (const r of open) fit += st.roleP(c, r); return (pop.get(`${x.type}|${c}`) ?? 0) * fit; };
  return [...candidates].sort((a, b) => sc(b) - sc(a) || a.localeCompare(b));
}

/** Fit softmax regression weights (L2) by gradient descent with Adam. X: per-action candidate feature blocks. */
export function fit(samples: { X: Float64Array; n: number; y: number }[], { iters = 300, lr = 0.05, l2 = 1e-3 } = {}): number[] {
  const w = new Array(NF).fill(0), m = new Array(NF).fill(0), v = new Array(NF).fill(0);
  for (let it = 1; it <= iters; it++) {
    const g = new Array(NF).fill(0);
    for (const s of samples) {
      const z = new Float64Array(s.n); let mx = -Infinity;
      for (let i = 0; i < s.n; i++) { let a = 0; for (let j = 0; j < NF; j++) a += w[j] * s.X[i * NF + j]; z[i] = a; if (a > mx) mx = a; }
      let tot = 0; for (let i = 0; i < s.n; i++) { z[i] = Math.exp(z[i] - mx); tot += z[i]; }
      for (let i = 0; i < s.n; i++) { const p = z[i] / tot - (i === s.y ? 1 : 0); if (p !== 0) for (let j = 0; j < NF; j++) g[j] += p * s.X[i * NF + j]; }
    }
    for (let j = 0; j < NF; j++) {
      const gj = g[j] / samples.length + l2 * w[j];
      m[j] = 0.9 * m[j] + 0.1 * gj; v[j] = 0.999 * v[j] + 0.001 * gj * gj;
      w[j] -= lr * (m[j] / (1 - 0.9 ** it)) / (Math.sqrt(v[j] / (1 - 0.999 ** it)) + 1e-8);
    }
  }
  return w.map((x) => Math.round(x * 1e4) / 1e4);
}

export const dayOf = (iso: string) => Date.parse(iso.replace(" ", "T") + (iso.length <= 16 ? ":00Z" : "Z")) / 864e5;

/** Convert an app-dataset game (src/lib/types.ts Game) to a DraftRec. */
export function fromGame(g: { id: string; match: string; n: number; date: string; blue: string; red: string;
  actions: [Side, string, string | null][]; roster: DraftRec["roster"] }): DraftRec {
  return { id: g.id, match: g.match, n: g.n, t: dayOf(g.date), blue: g.blue, red: g.red, actions: g.actions.map((a) => a[2]), roster: g.roster };
}

/** Legal candidates for action `i` of a game: not used earlier in this game, not burned by an earlier game of the
 *  series (hard Fearless; in the data, no team ever bans a burned champion, so they are excluded from bans too). */
export function legal(all: string[], used: Iterable<string>, burned: Iterable<string>): string[] {
  const no = new Set<string>([...used, ...burned]);
  return all.filter((c) => !no.has(c));
}

/** Build the context for action index i of draft g, given the earlier games of the same series. */
export function ctxFor(g: { t: number; blue: string; red: string; actions: (string | null)[] }, i: number,
  earlier: { blue: string; red: string; actions: (string | null)[] }[]): Ctx {
  const kind = kindOf(i), type = kind.startsWith("ban") ? "ban" : "pick";
  const side = DRAFT_SIDES[i], team = side === "blue" ? g.blue : g.red, opp = side === "blue" ? g.red : g.blue;
  const picksOf = (s: Side) => g.actions.slice(0, i).filter((c, j) => c && DRAFT_SIDES[j] === s && !kindOf(j).startsWith("ban")) as string[];
  const seriesBans: { team: string; champion: string }[] = [];
  for (const e of earlier) e.actions.forEach((c, j) => { if (c && kindOf(j).startsWith("ban")) seriesBans.push({ team: DRAFT_SIDES[j] === "blue" ? e.blue : e.red, champion: c }); });
  return { t: g.t, team, opp, kind, type, teamPicks: picksOf(side), oppPicks: picksOf(side === "blue" ? "red" : "blue"), seriesBans };
}
export function burnedBy(earlier: { actions: (string | null)[] }[]): Set<string> {
  const b = new Set<string>();
  for (const e of earlier) e.actions.forEach((c, j) => { if (c && !kindOf(j).startsWith("ban")) b.add(c); });
  return b;
}

/** Recency-weighted popularity (60-day half-life) as a Map usable by the baseline rankers. */
export function recentPopularity(st: State, type: "ban" | "pick", t: number): Map<string, number> {
  const m = new Map<string, number>();
  for (const k of st.g60.v.keys()) if (k.startsWith(type + "|")) m.set(k, st.g60.get(k, t));
  return m;
}

/** Short coach-facing label for each feature (same order as FEATURES). */
export const REASONS = [
  "popular in recent pro drafts", "popular at this draft phase", "trending in the last 2 weeks",
  "this team's habit", "in this team's open-role player pools", "fits a role this team still needs",
  "in the opponent's open-role player pools", "fits a role the opponent still needs", "often banned against the opponent",
  "this team banned it earlier in the series", "opponent banned it earlier in the series", "widely played",
] as const;

/** Labels for when a signal helps because it is LOW (negative weight, below the other strong options). */
export const REASONS_LOW = [
  // Only "not in this team's own pools" is shown from this list; the other negative weights mostly correct overlap between signals.
  "", "", "",
  "not this team's usual choice", "not in this team's own pools (safe to ban)", "doesn't fit this team's open roles",
  "not in the opponent's pools", "doesn't fit the opponent's open roles", "rarely banned against the opponent",
  "not banned by this team earlier in the series", "not banned by the opponent earlier in the series", "",
] as const;

export interface Suggestion { champion: string; p: number; reasons: string[] }
/** Rank with explanations: the two signals that lift a candidate most above the other strong candidates. */
export function suggest(st: State, w: Weights, x: Ctx, candidates: string[], k = 5): Suggestion[] {
  if (!candidates.length) return [];
  const wk = w[x.kind];
  const F = candidates.map((c) => { const f = new Float64Array(NF); st.features(x, c, f); return f; });
  const z = F.map((f) => { let s = 0; for (let j = 0; j < NF; j++) s += wk[j] * f[j]; return s; });
  // Reasons are measured against the average of the 15 strongest candidates, so they say what sets a champion apart
  // from the other realistic options (not from champions nobody plays).
  const ref = z.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 15).map(([, i]) => F[i]);
  const mean = new Float64Array(NF); for (const f of ref) for (let j = 0; j < NF; j++) mean[j] += f[j] / ref.length;
  const mx = Math.max(...z); const e = z.map((v) => Math.exp(v - mx)); const tot = e.reduce((a, b) => a + b, 0);
  return candidates.map((c, i) => ({ c, i, p: e[i] / tot })).sort((a, b) => b.p - a.p).slice(0, k).map(({ c, i, p }) => {
    const contrib = REASONS.map((r, j) => [wk[j] >= 0 ? r : REASONS_LOW[j], wk[j] * (F[i][j] - mean[j])] as [string, number]).filter(([, v], j) => v > 0.02 && (wk[j] >= 0 || j === 4)).sort((a, b) => b[1] - a[1]);
    return { champion: c, p, reasons: contrib.slice(0, 2).map(([r]) => r) };
  });
}

/** Build a state from a list of drafts in time order. */
export function stateFrom(recs: DraftRec[]): State {
  const st = new State();
  for (const g of [...recs].sort((a, b) => a.t - b.t || a.n - b.n)) st.add(g);
  return st;
}
