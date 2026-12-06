import { useEffect, useMemo, useState } from "react";
import * as F from "../engine/fearless.js";
import { useData } from "../ui/data.tsx";
import { Card, Champ, Seg, short } from "../ui/bits.tsx";
import { SCOPES, eventsFor } from "../ui/filters.ts";
import * as A from "../lib/analytics.ts";
import * as P from "../lib/predict.ts";
import { ROLES, type Role, type Side } from "../lib/types.ts";

type Series = ReturnType<typeof F.newSeries> & { games: any[]; current: any };
const KEY = "draftlab.series.v1";

function openRolesFor(picks: string[], roles: Map<string, Map<Role, number>>): Set<Role> {
  // Greedy role assignment: most constrained champion first, each takes its most frequent free role.
  const free = new Set<Role>(ROLES);
  const opts = picks.map((c) => [...(roles.get(c) ?? new Map<Role, number>()).entries()].sort((a, b) => b[1] - a[1]).map(([r]) => r));
  opts.sort((a, b) => a.length - b.length);
  for (const o of opts) { const r = o.find((x) => free.has(x)); if (r) free.delete(r); else free.delete([...free][0]); }
  return free;
}

export default function Draft({ defaultTeam }: { defaultTeam: string }) {
  const { ds, roles, predictor, backtest } = useData();
  const [scope, setScope] = useState("2026");
  const events = useMemo(() => eventsFor(ds, scope), [ds, scope]);
  const teams = useMemo(() => A.teamsByGames(ds).filter(([t]) => A.teamGames(ds, t, { events }).length >= 5).map(([t]) => t), [ds, events]);
  const saved = useMemo(() => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } }, []);
  const [us, setUs] = useState<string>(saved?.teamA ?? defaultTeam);
  const [them, setThem] = useState<string>(saved?.teamB ?? (teams.find((t) => t !== defaultTeam) ?? ""));
  const [bestOf, setBestOf] = useState<number>(saved?.bestOf ?? 5);
  const [mode, setMode] = useState<"hard" | "soft" | "none">(saved?.mode ?? "hard");
  const [s, setS] = useState<Series | null>(saved);
  const [q, setQ] = useState("");
  const [roleF, setRoleF] = useState<Role | "All">("All");
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (s) localStorage.setItem(KEY, JSON.stringify(s)); }, [s]);

  const ourTg = useMemo(() => A.teamGames(ds, us, { events }), [ds, us, events]);
  const oppTg = useMemo(() => A.teamGames(ds, them, { events }), [ds, them, events]);

  const start = () => { setErr(null); try { setS(F.newSeries({ teamA: us, teamB: them, bestOf, mode }) as Series); } catch (e) { setErr(String((e as Error).message)); } };
  const g = s?.current;
  const next = s ? F.nextAction(s) : null;
  const score = s ? F.score(s) : {};
  const champs = ds.champions.map((c) => c.name);

  const taken = new Set<string>((g?.actions ?? []).map((a: any) => a.champion).filter(Boolean));
  const burnedNext = s && next ? F.burnedFor(s, next.team) : new Set<string>();
  const burnedAll = s ? new Set<string>([...F.burnedFor(s, s.teamA), ...F.burnedFor(s, s.teamB)]) : new Set<string>();
  const picksOf = (side: Side) => (g?.actions ?? []).filter((a: any) => a.side === side && a.type === "pick").map((a: any) => a.champion);
  const bansOf = (side: Side) => (g?.actions ?? []).filter((a: any) => a.side === side && a.type === "ban").map((a: any) => a.champion);

  const act = (c: string | null) => { setErr(null); try { setS(F.act(s, c) as Series); setQ(""); } catch (e) { setErr((e as Error).message); } };
  const undo = () => { try { setS(F.undo(s) as Series); } catch (e) { setErr((e as Error).message); } };

  // Assistant
  const assist = useMemo(() => {
    if (!s || !next) return null;
    const phase = A.phaseOf(next.index);
    const nextSide = next.side as Side;
    const unavailable = new Set<string>([...taken, ...(next.type === "pick" ? burnedNext : [])]);
    const theirSide: Side = g.blue === them ? "blue" : "red";
    const ourSide: Side = A.other(theirSide);
    const theirOpen = openRolesFor(picksOf(theirSide), roles), ourOpen = openRolesFor(picksOf(ourSide), roles);
    const theirBurn = F.burnedFor(s, them), ourBurn = F.burnedFor(s, us);
    const isThem = next.team === them;
    // Fearless-aware sample: in game 2 or game 3+ use the opponent's drafts from that point of a series when there
    // are enough of them, because their priorities shift as champions burn.
    const bucket = g.number >= 3 ? 3 : g.number;
    const inBucket = oppTg.filter(({ g: x }) => (x.n >= 3 ? 3 : x.n) === bucket);
    const useBucket = bucket > 1 && inBucket.length >= 8;
    const opp = useBucket ? inBucket : oppTg;
    const sampleNote = `${opp.length} ${short(them)} games${useBucket ? ` · game ${bucket === 3 ? "3+" : "2"} only` : ""}`;
    return {
      sampleNote,
      isThem, phase, type: next.type, nextSide,
      // bans: skip champions we can't pick anyway; picks: skip champions burned for them
      predicted: A.predictOpponent(opp, next.type as "ban" | "pick", phase, new Set([...taken, ...(next.type === "pick" ? theirBurn : ourBurn)]), next.type === "pick" ? theirOpen : new Set(), roles),
      bans: A.suggestBans(opp, new Set([...taken, ...theirBurn]), theirOpen, roles),
      ours: A.ourOptions(ourTg, new Set([...taken, ...ourBurn]), ourOpen),
      unavailable,
    };
  }, [s, next?.index, oppTg, ourTg]); // eslint-disable-line

  // Backtested model: ranks every legal champion for whoever acts next (see Data & method > For judges).
  const model = useMemo(() => {
    if (!s || !next || !predictor || !g) return null;
    const toRec = (x: any) => ({ blue: x.blue, red: x.red, actions: x.actions.map((a: any) => a.champion ?? null) });
    const earlier = s.games.map(toRec);
    const cur = { t: predictor.tNow, ...toRec(g) };
    const x = P.ctxFor(cur, next.index, earlier);
    const burnA = F.burnedFor(s, s.teamA), burnB = F.burnedFor(s, s.teamB);
    // picks: not burned for the acting team; bans: drop champions neither team can pick any more
    const burned = next.type === "pick" ? F.burnedFor(s, next.team) : new Set([...burnA].filter((c) => burnB.has(c)));
    const cands = P.legal(champs, taken, burned);
    return { team: next.team as string, type: next.type as string, list: P.suggest(predictor.st, predictor.w, x, cands, 5), n: cands.length };
  }, [s, next?.index, predictor]); // eslint-disable-line
  const top5 = backtest?.summary?.top5;
  const bestBase = top5 ? Math.max(top5.mostPopular.pooled, top5.recentPopular.pooled, top5.roleAwarePopular.pooled, top5.recentRoleAware.pooled) : null;

  const pool = champs.filter((c) => c.toLowerCase().includes(q.toLowerCase()) && (roleF === "All" || A.mainRole(roles, c) === roleF));

  const Side = ({ side }: { side: Side }) => {
    const team = g?.[side];
    const bans = bansOf(side), picks = picksOf(side);
    const nextBan = next?.side === side && next.type === "ban", nextPick = next?.side === side && next.type === "pick";
    return <div className={`side ${side}`}>
      <h2><span>{team ? short(team) : side}</span><span className={`pill ${side}`}>{side}</span></h2>
      <div className="small muted" style={{ marginBottom: 6 }}>Bans</div>
      <div className="bans">{[0, 1, 2, 3, 4].map((i) => <div key={i} className={`ban ${nextBan && i === bans.length ? "active" : ""}`} title={bans[i] ?? ""}>
        {bans[i] && <img src={`https://ddragon.leagueoflegends.com/cdn/${ds.meta.ddragon}/img/champion/${ds.champions.find((c) => c.name === bans[i])?.id}.png`} alt={bans[i]} />}</div>)}</div>
      {[0, 1, 2, 3, 4].map((i) => <div key={i} className={`slot ${nextPick && i === picks.length ? "active" : ""}`}>
        {picks[i] ? <Champ name={picks[i]} size="lg" sub={A.mainRole(roles, picks[i]) ?? ""} /> : <span className="faint small">Pick {i + 1}</span>}</div>)}
    </div>;
  };

  return (
    <div className="page">
      <div className="page-head"><div><h1>Fearless draft room</h1><p>Run a Bo3/Bo5 under Fearless rules. Burned champions are tracked across games; suggestions come from each team's real drafts.</p></div></div>
      <div className="controls">
        <label className="small muted">Us</label>
        <select value={us} onChange={(e) => setUs(e.target.value)}>{teams.map((t) => <option key={t}>{t}</option>)}</select>
        <label className="small muted">Opponent</label>
        <select value={them} onChange={(e) => setThem(e.target.value)}>{teams.filter((t) => t !== us).map((t) => <option key={t}>{t}</option>)}</select>
        <Seg value={bestOf} onChange={setBestOf} options={[[1, "Bo1"], [3, "Bo3"], [5, "Bo5"]]} />
        <Seg value={mode} onChange={setMode} options={[["hard", "Hard Fearless"], ["soft", "Soft"], ["none", "Classic"]]} />
        <select value={scope} onChange={(e) => setScope(e.target.value)} title="Data used for suggestions">{SCOPES.map(([k, l]) => <option key={k} value={k}>Data: {l}</option>)}</select>
        <button className="btn primary" onClick={start}>{s ? "Restart series" : "Start series"}</button>
      </div>
      {err && <div className="status" style={{ background: "#fff7ed", color: "#9a3412" }}>{err}</div>}
      {!s ? <div className="card empty">Choose two teams and start a series. Hard Fearless: a champion picked in any earlier game is unavailable to both teams.</div> : <>
        <div className="seriesbar">
          <b>{short(s.teamA)} {score[s.teamA] ?? 0} – {score[s.teamB] ?? 0} {short(s.teamB)}</b>
          <span className="pill">Bo{s.bestOf} · {s.mode === "hard" ? "Hard Fearless" : s.mode === "soft" ? "Soft Fearless" : "Classic"}</span>
          {s.games.map((x: any) => <span key={x.number} className="gchip">G{x.number}: {short(x.winner)}</span>)}
          {g && <span className="gchip on">G{g.number} drafting</span>}
          <span className="spacer" />
          <span className="small muted">{burnedAll.size} champions burned</span>
        </div>
        {!g && !F.seriesOver(s) && <div className="card" style={{ marginBottom: 16, display: "flex", gap: 12, alignItems: "center" }}>
          <b>Game {s.games.length + 1}</b><span className="muted">Who is on blue side?</span>
          <button className="btn" onClick={() => setS(F.startGame(s, { blue: s.teamA }) as Series)}>{short(s.teamA)} blue</button>
          <button className="btn" onClick={() => setS(F.startGame(s, { blue: s.teamB }) as Series)}>{short(s.teamB)} blue</button>
        </div>}
        {!g && F.seriesOver(s) && <div className="card" style={{ marginBottom: 16 }}>Series over. Restart to draft again.</div>}
        {g && <div className="draft">
          <Side side="blue" />
          <div>
            <div className="status">
              {next ? <><span className={`pill ${next.side}`}>{next.side}</span><b>{short(next.team)}</b><span>{next.type === "ban" ? "bans" : "picks"}</span>
                <span className="muted small">step {next.index + 1}/20 · {A.phaseOf(next.index).replace("ban", "ban phase ").replace("pick", "pick phase ")}</span>
                <span className="spacer" />{next.type === "ban" && <button className="btn" onClick={() => act(null)}>Skip ban</button>}
                <button className="btn" onClick={undo} disabled={!g.actions.length}>Undo</button></>
                : <><b>Draft complete.</b><span className="muted">Winner:</span>
                  <button className="btn" onClick={() => setS(F.finishGame(s, { winner: s.teamA }) as Series)}>{short(s.teamA)}</button>
                  <button className="btn" onClick={() => setS(F.finishGame(s, { winner: s.teamB }) as Series)}>{short(s.teamB)}</button>
                  <span className="spacer" /><button className="btn" onClick={undo}>Undo</button></>}
            </div>
            <div className="steps">{F.DRAFT_ORDER.map((_: any, i: number) => <i key={i} className={i < g.actions.length ? "done" : i === g.actions.length ? "now" : ""} />)}</div>
            <div className="controls" style={{ marginBottom: 10 }}>
              <input type="search" placeholder="Search champion" value={q} onChange={(e) => setQ(e.target.value)} autoFocus
                onKeyDown={(e) => { if (e.key === "Enter" && pool.length) { const c = pool.find((x) => !taken.has(x) && !(next?.type === "pick" && burnedNext.has(x))); if (c) act(c); } }} />
              <Seg value={roleF} onChange={setRoleF} options={[["All", "All"], ...ROLES.map((r) => [r, r] as [Role, string])]} />
            </div>
            <div className="pool">{pool.map((c) => {
              const burned = burnedNext.has(c), used = taken.has(c);
              const disabled = !next || used || (next.type === "pick" && burned);
              return <button key={c} className={`pc ${burned && next?.type === "ban" ? "burned" : ""}`} disabled={disabled} onClick={() => act(c)}
                title={used ? `${c}: already used this game` : burned ? `${c}: burned (Fearless)` : c}>
                <img src={`https://ddragon.leagueoflegends.com/cdn/${ds.meta.ddragon}/img/champion/${ds.champions.find((x) => x.name === c)?.id}.png`} alt="" loading="lazy" /><span>{c}</span></button>;
            })}</div>
          </div>
          <Side side="red" />
        </div>}
        {g && model && <div style={{ marginTop: 16 }}><Card title={`Model: likely next ${model.type} by ${short(model.team)}`}
          note={top5 ? <>backtested top-5 {top5.model.pooled}% vs {bestBase}% best baseline · N={backtest!.summary.N.toLocaleString()} held-out actions · <a href="#method" onClick={() => { location.hash = "method"; }}>method</a></> : null}>
          <div className="model-row">{model.list.map((c, i) => <button key={c.champion} className="cand model-cand" onClick={() => act(c.champion)} title={`Enter ${c.champion}`}>
            <span className="rank">{i + 1}</span><Champ name={c.champion} sub={<span className="why">{c.reasons.join(" · ") || "similar to the other top options"}</span>} />
            <span className="spacer" /><b className="num">{Math.round(c.p * 100)}%</b></button>)}</div>
          <div className="small faint">Probabilities are the model's share among {model.n} legal champions. Click to enter that {model.type}. Signals use only drafts before this one; Fearless-burned champions are excluded.</div>
        </Card></div>}
        {g && assist && <div className="grid g3" style={{ marginTop: 16 }}>
          <Card title={`${short(them)} — likely ${assist.type === "ban" ? "bans" : "picks"} now`} note={assist.sampleNote}>
            <div className="assist">{assist.predicted.length === 0 ? <div className="empty small">No history for this phase.</div> :
              assist.predicted.map((c) => <button key={c.champion} className="cand" onClick={() => !assist.isThem ? null : act(c.champion)} disabled={!assist.isThem}>
                <Champ name={c.champion} /><span className="spacer" /><span className="why">{c.count}/{c.of}</span></button>)}
              <div className="small faint">{assist.isThem ? "Click to enter their choice." : "What they usually do at this step; for planning."}</div></div>
          </Card>
          <Card title="Ban targets vs them" note="their picks still available to them">
            <div className="assist">{assist.bans.map((c) => <button key={c.champion} className="cand" disabled={!(next?.team === us && next?.type === "ban")} onClick={() => act(c.champion)}>
              <Champ name={c.champion} sub={<span className="why">{c.why}</span>} /></button>)}</div>
          </Card>
          <Card title={`${short(us)} — remaining pools`} note="open roles, not burned/taken">
            <div className="assist">{assist.ours.map((p) => <div key={p.player} style={{ marginBottom: 8 }}>
              <h3>{p.player} <span className="pill">{p.role}</span>{p.lost.length > 0 && <span className="small muted"> · lost {p.lost.join(", ")}</span>}</h3>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>{p.champs.map((c) => <button key={c.champion} className="cand" style={{ width: "auto" }}
                disabled={!(next?.team === us && next?.type === "pick")} onClick={() => act(c.champion)} title={`${c.games} games, ${c.wins} wins`}><Champ name={c.champion} sub={<span className="why">{c.wins}-{c.games - c.wins}</span>} /></button>)}</div>
            </div>)}</div>
          </Card>
        </div>}
        {burnedAll.size > 0 && <Card title="Burned this series" note={s.mode === "soft" ? "soft: only for the team that picked" : ""}>
          <div className="burnlist">{[...burnedAll].map((c) => <img key={c} title={c} alt={c} src={`https://ddragon.leagueoflegends.com/cdn/${ds.meta.ddragon}/img/champion/${ds.champions.find((x) => x.name === c)?.id}.png`} />)}</div>
        </Card>}
      </>}
    </div>
  );
}
