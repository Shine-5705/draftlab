import { useMemo, useState } from "react";
import * as F from "../engine/fearless.js";
import { useData } from "../ui/data.tsx";
import { Card, Champ, short } from "../ui/bits.tsx";
import * as A from "../lib/analytics.ts";
import type { Game, Side } from "../lib/types.ts";

function legalUnderHard(games: Game[]): boolean[] {
  const wins: Record<string, number> = {};
  for (const g of games) { const w = g.winner === "blue" ? g.blue : g.red; wins[w] = (wins[w] ?? 0) + 1; }
  const need = Math.max(...Object.values(wins));
  let s = F.newSeries({ teamA: games[0].blue, teamB: games[0].red, bestOf: need <= 1 ? 1 : need === 2 ? 3 : 5, mode: "hard" });
  return games.map((g) => {
    s = F.startGame(s, { blue: g.blue });
    let ok = true;
    for (const [, , c] of g.actions) { if (F.illegalReason(s, c)) { ok = false; break; } s = F.act(s, c); }
    if (!ok) return false;
    s = F.finishGame(s, { winner: g.winner === "blue" ? g.blue : g.red });
    return true;
  });
}

export default function Series({ team, setTeam, match, setMatch }: { team: string; setTeam: (t: string) => void; match: string | null; setMatch: (m: string) => void }) {
  const { ds } = useData();
  const teams = useMemo(() => A.teamsByGames(ds).map(([t]) => t), [ds]);
  const list = useMemo(() => A.seriesOf(ds, team).filter((s) => s.games.length > 1), [ds, team]);
  const sel = list.find((s) => s.match === match) ?? list[0];
  const [gi, setGi] = useState(0);
  const [step, setStep] = useState(20);
  const legal = useMemo(() => (sel ? legalUnderHard(sel.games) : []), [sel]);
  const g = sel?.games[Math.min(gi, (sel?.games.length ?? 1) - 1)];
  const burned = g ? A.burnedBefore(ds, g) : new Set<string>();
  const shown = g ? g.actions.slice(0, step) : [];
  const col = (side: Side) => {
    const bans = shown.filter(([s, t]) => s === side && t === "ban").map(([, , c]) => c);
    const picks = shown.filter(([s, t]) => s === side && t === "pick").map(([, , c]) => c);
    return <div className={`side ${side}`}><h2><span>{short(g![side])}</span><span className={`pill ${side}`}>{side}{g!.winner === side ? " · won" : ""}</span></h2>
      <div className="small muted">Bans</div><div style={{ display: "flex", flexWrap: "wrap", gap: 6, margin: "6px 0 10px" }}>{bans.map((c, i) => <Champ key={i} name={c} />)}</div>
      {picks.map((c, i) => { const r = g!.roster[side].find((x) => x.champion === c); return <div className="slot" key={i}><Champ name={c} size="lg" sub={`${r?.role ?? ""} · ${r?.player ?? ""}`} /></div>; })}
    </div>;
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Series replay</h1><p>Step through real Fearless series. Each game is replayed through the DraftLab rules engine.</p></div></div>
      <div className="controls">
        <select value={team} onChange={(e) => { setTeam(e.target.value); setGi(0); }}>{teams.map((t) => <option key={t}>{t}</option>)}</select>
        <select value={sel?.match ?? ""} onChange={(e) => { setMatch(e.target.value); setGi(0); setStep(20); }} style={{ maxWidth: 520 }}>
          {list.map((s) => <option key={s.match} value={s.match}>{s.date.slice(0, 10)} · {s.teams.map(short).join(" vs ")} · {s.event} ({s.games.length} games)</option>)}
        </select>
      </div>
      {!sel || !g ? <div className="card empty">No multi-game series for this team.</div> : <>
        <div className="seriesbar">
          {sel.games.map((x, i) => <button key={x.id} className={`gchip ${i === gi ? "on" : ""}`} onClick={() => { setGi(i); setStep(20); }}>
            G{x.n} · {short(x.winner === "blue" ? x.blue : x.red)} {legal[i] ? "✓" : "✗"}</button>)}
          <span className="spacer" />
          <span className={`pill ${legal.every(Boolean) ? "good" : "warn"}`}>{legal.every(Boolean) ? "All games legal under hard Fearless" : "Rule violation found"}</span>
        </div>
        <div className="draft">
          {col("blue")}
          <div>
            <div className="status"><b>Game {g.n}</b><span className="muted small">{g.date} UTC · patch {g.patch ?? "?"} · {g.minutes ? `${Math.round(g.minutes)} min` : ""}</span>
              <span className="spacer" /><span className="small">step {step}/20</span></div>
            <input type="range" min={0} max={20} value={step} onChange={(e) => setStep(Number(e.target.value))} style={{ width: "100%" }} aria-label="Draft step" />
            <Card title={`Burned before game ${g.n}`} note={`${burned.size} champions unavailable to both teams`}>
              {burned.size === 0 ? <div className="small muted">Game 1: full pool.</div> :
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{[...burned].map((c) => <Champ key={c} name={c} />)}</div>}
            </Card>
            <div style={{ height: 12 }} />
            <Card title="Objectives" note="from the official scoreboard">
              <table><thead><tr><th></th><th className="num">{short(g.blue)}</th><th className="num">{short(g.red)}</th></tr></thead><tbody>
                {(["kills", "towers", "dragons", "grubs", "heralds", "barons", "gold"] as const).map((k) => <tr key={k}><td className="muted">{k}</td>
                  <td className="num">{g.obj.blue[k] ?? "–"}</td><td className="num">{g.obj.red[k] ?? "–"}</td></tr>)}
              </tbody></table>
            </Card>
          </div>
          {col("red")}
        </div>
      </>}
    </div>
  );
}
