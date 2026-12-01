import { useEffect, useMemo, useState } from "react";
import { useData } from "../ui/data.tsx";
import { Card, Champ, Seg, short } from "../ui/bits.tsx";
import { SCOPES, eventsFor } from "../ui/filters.ts";
import * as A from "../lib/analytics.ts";
import * as P from "../lib/plan.ts";

const KEY = "draftlab.plan.v1";
const STAGES = ["game 1", "game 2", "game 3+"];

export default function Plan({ defaultTeam }: { defaultTeam: string }) {
  const { ds } = useData();
  const saved = useMemo(() => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } }, []);
  const [scope, setScope] = useState<string>(saved?.scope ?? "2026");
  const events = useMemo(() => eventsFor(ds, scope), [ds, scope]);
  const teams = useMemo(() => A.teamsByGames(ds).filter(([t]) => A.teamGames(ds, t, { events }).length >= 5).map(([t]) => t), [ds, events]);
  const [us, setUs] = useState<string>(saved?.us ?? defaultTeam);
  const [them, setThem] = useState<string>(saved?.them ?? (teams.find((t) => t !== defaultTeam) ?? ""));
  const [bestOf, setBestOf] = useState<number>(saved?.bestOf ?? 5);
  const [mode, setMode] = useState<P.PlanMode>(saved?.mode ?? "hard");
  const [plan, setPlan] = useState<P.Plan>(saved?.plan ?? {});
  const [copied, setCopied] = useState(false);

  const ourTg = useMemo(() => A.teamGames(ds, us, { events }), [ds, us, events]);
  const oppTg = useMemo(() => A.teamGames(ds, them, { events }), [ds, them, events]);
  const ctx: P.PlanContext = useMemo(() => ({
    pools: A.playerPools(ourTg),
    oppBans: P.countBans(oppTg),
    oppPicksByStage: [[1], [2], [3, 4, 5]].map((n) => P.countPicks(A.teamGames(ds, them, { events, gameN: n }))),
  }), [ds, ourTg, oppTg, them, events]);
  // one starter per role: the player with the most games in that role in scope
  const players = useMemo(() => {
    const byRole = new Map<string, A.PlayerPool>();
    for (const p of ctx.pools) if (!byRole.has(p.role)) byRole.set(p.role, p);
    return [...byRole.values()];
  }, [ctx]);
  const names = players.map((p) => p.player);

  // keep the plan shaped like (players x bestOf)
  const shaped: P.Plan = useMemo(() => Object.fromEntries(names.map((n) => [n, Array.from({ length: bestOf }, (_, i) => plan[n]?.[i] ?? null)])), [names.join("|"), bestOf, plan]);
  const rep = useMemo(() => P.checkPlan(shaped, mode, ctx), [shaped, mode, ctx]);
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify({ scope, us, them, bestOf, mode, plan: shaped })); }, [scope, us, them, bestOf, mode, shaped]);

  const set = (p: string, g: number, c: string | null) => setPlan({ ...shaped, [p]: shaped[p].map((x, i) => (i === g ? c : x)) });
  const auto = (s: P.Strategy) => setPlan(P.autoPlan(names, bestOf, s, ctx));
  const champs = ds.champions.map((c) => c.name).sort();
  const topBans = [...ctx.oppBans.entries()].sort((a, b) => b[1].k - a[1].k).slice(0, 8);
  const copy = async () => { await navigator.clipboard?.writeText(P.planText(shaped, bestOf, us, them, mode, rep)); setCopied(true); setTimeout(() => setCopied(false), 1500); };

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Series plan</h1><p>Budget each player's champion pool across a Fearless series before the match. Every warning is a count from public drafts.</p></div>
      </div>
      <div className="controls noprint">
        <select value={us} onChange={(e) => { setUs(e.target.value); setPlan({}); }} aria-label="Our team">{teams.map((t) => <option key={t} value={t}>{t}</option>)}</select>
        <span className="muted">vs</span>
        <select value={them} onChange={(e) => setThem(e.target.value)} aria-label="Opponent">{teams.filter((t) => t !== us).map((t) => <option key={t} value={t}>{t}</option>)}</select>
        <select value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Events">{SCOPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <Seg value={bestOf} options={[[3, "Bo3"], [5, "Bo5"]]} onChange={setBestOf} />
        <Seg value={mode} options={[["hard", "Hard Fearless"], ["soft", "Soft Fearless"]]} onChange={setMode} />
        <span className="spacer" />
        <button className="btn" onClick={() => auto("comfort-first")} title="Most-played champions first">Auto-fill: comfort first</button>
        <button className="btn" onClick={() => auto("save-comfort")} title="Most-played champion saved for the last game">Auto-fill: save comfort</button>
        <button className="btn" onClick={() => setPlan({})}>Clear</button>
        <button className="btn" onClick={copy}>{copied ? "Copied" : "Copy as text"}</button>
        <button className="btn primary" onClick={() => window.print()}>Print</button>
      </div>

      <div className="grid g4" style={{ marginBottom: 16 }}>
        <div className="card"><div className="muted small">Champions planned</div><div className="kpi">{rep.used}<span className="muted small"> / {names.length * bestOf} slots</span></div></div>
        <div className="card"><div className="muted small">Fearless conflicts</div><div className="kpi" style={{ color: rep.conflicts ? "var(--red)" : undefined }}>{rep.conflicts}</div></div>
        <div className="card"><div className="muted small">Warnings (ban risk, may be burned, off-pool)</div><div className="kpi" style={{ color: rep.warnings ? "var(--warn)" : undefined }}>{rep.warnings}</div></div>
        <div className="card"><div className="muted small">Sample</div><div className="kpi">{ourTg.length}<span className="muted small"> {short(us)} games · {oppTg.length} {short(them)} games</span></div></div>
      </div>

      <Card title="Plan by game" note="pick from the player's pool (games played) or any champion; warnings appear under the cell">
        <div style={{ overflowX: "auto" }}>
          <table className="plan">
            <thead><tr><th>Player</th>{Array.from({ length: bestOf }, (_, g) => <th key={g}>Game {g + 1}</th>)}<th>Still in reserve (2+ games)</th></tr></thead>
            <tbody>{players.map((p) => (
              <tr key={p.player}>
                <td><b>{p.player}</b><div className="muted small">{p.role} · {p.games} games</div></td>
                {shaped[p.player]?.map((c, g) => {
                  const iss = rep.issues.get(`${p.player}:${g}`) ?? [];
                  return (
                    <td key={g} className={iss.some((i) => i.kind === "reused") ? "cell bad" : iss.length ? "cell warn" : "cell"}>
                      {c && <Champ name={c} />}
                      <select className="noprint" value={c ?? ""} onChange={(e) => set(p.player, g, e.target.value || null)} aria-label={`${p.player} game ${g + 1}`}>
                        <option value="">—</option>
                        <optgroup label={`${p.player}'s pool`}>{p.champs.slice(0, 20).map((x) => <option key={x.champion} value={x.champion}>{x.champion} · {x.games}g {x.wins}w</option>)}</optgroup>
                        <optgroup label="Any champion">{champs.map((x) => <option key={x} value={x}>{x}</option>)}</optgroup>
                      </select>
                      {iss.map((i, k) => <div key={k} className={`issue ${i.kind}`}>{i.text}</div>)}
                    </td>
                  );
                })}
                <td className="small">{(rep.reserve.get(p.player) ?? []).slice(0, 6).join(", ") || <span className="faint">none</span>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Card>

      <div className="grid g2" style={{ marginTop: 16 }}>
        <Card title={`${short(them)} bans most`} note={`share of their ${oppTg.length} games; ≥ ${Math.round(P.BAN_RISK * 100)}% is flagged as ban risk`}>
          <table><tbody>{topBans.map(([c, x]) => <tr key={c}><td><Champ name={c} /></td><td className="num">{x.k}/{x.n}</td></tr>)}</tbody></table>
        </Card>
        <Card title={`${short(them)} picks by series stage`} note={`under hard Fearless their picks burn champions for both teams; ≥ ${Math.round(P.OPP_BURN * 100)}% is flagged`}>
          <table><thead><tr>{STAGES.map((s, i) => <th key={s}>{s} <span className="faint">n={[...ctx.oppPicksByStage[i].values()][0]?.n ?? 0}</span></th>)}</tr></thead>
            <tbody>{Array.from({ length: 6 }, (_, r) => <tr key={r}>{ctx.oppPicksByStage.map((m, i) => {
              const row = [...m.entries()].sort((a, b) => b[1].k - a[1].k)[r];
              return <td key={i}>{row ? <span className="champ"><Champ name={row[0]} /><span className="muted small">{row[1].k}/{row[1].n}</span></span> : null}</td>;
            })}</tr>)}</tbody></table>
        </Card>
      </div>
      <p className="muted small" style={{ marginTop: 12 }}>Auto-fill is a starting point, not a recommendation: it spreads each player's most-played champions (2+ games, banned by the opponent in under {Math.round(P.BAN_RISK * 100)}% of games) across the series without reusing any champion. Whether to spend comfort picks early or save them is the coach's call; DraftLab shows the trade-off, it doesn't predict a result.</p>
    </div>
  );
}
