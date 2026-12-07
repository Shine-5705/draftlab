import { useMemo, useState } from "react";
import { useData } from "../ui/data.tsx";
import { Bar, Card, Champ, Seg, WL, short } from "../ui/bits.tsx";
import { SCOPES, eventsFor } from "../ui/filters.ts";
import * as A from "../lib/analytics.ts";
import type { Side } from "../lib/types.ts";
import { StageShiftCard } from "../ui/StageShift.tsx";

export default function Scout({ team, setTeam, openSeries }: { team: string; setTeam: (t: string) => void; openSeries: (m: string) => void }) {
  const { ds } = useData();
  const [scope, setScope] = useState("2026");
  const [side, setSide] = useState<Side | "any">("any");
  const [gn, setGn] = useState<"all" | "1" | "2" | "3">("all");
  const events = useMemo(() => eventsFor(ds, scope), [ds, scope]);
  const teams = useMemo(() => A.teamsByGames(ds).filter(([t]) => A.teamGames(ds, t, { events }).length > 0), [ds, events]);
  const tg = useMemo(() => A.teamGames(ds, team, { events, side, gameN: gn === "all" ? undefined : gn === "3" ? [3, 4, 5] : [Number(gn)] }), [ds, team, events, side, gn]);
  const all = useMemo(() => A.teamGames(ds, team, { events }), [ds, team, events]);
  const picks = useMemo(() => A.pickProfile(tg), [tg]);
  const bans = useMemo(() => A.banProfile(tg), [tg]);
  const bansVs = useMemo(() => A.banProfile(tg, true), [tg]);
  const denial = useMemo(() => A.denialCheck(tg), [tg]);
  const fp = useMemo(() => A.firstPicks(tg), [tg]);
  const pools = useMemo(() => A.playerPools(tg), [tg]);
  const shift = useMemo(() => A.fearlessShift(ds, all), [ds, all]);
  const stage = useMemo(() => A.stageShift(all), [all]);
  const fallbacks = useMemo(() => A.comfortFallbacks(ds, all), [ds, all]);
  const find = useMemo(() => A.findings(ds, team, tg), [ds, team, tg]);
  const mw = useMemo(() => A.macro(tg, true), [tg]), ml = useMemo(() => A.macro(tg, false), [tg]);
  const series = useMemo(() => A.seriesOf(ds, team).filter((s) => events.includes(s.event)), [ds, team, events]);
  const wins = tg.filter((t) => t.won).length;
  const f1 = (x: number) => (Number.isNaN(x) ? "–" : x.toFixed(1));

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Opponent scouting</h1><p>Pick/ban tendencies, player pools and Fearless behaviour from public pro drafts. Every share shows its sample.</p></div>
      </div>
      <div className="controls noprint">
        <select value={team} onChange={(e) => setTeam(e.target.value)} aria-label="Team">
          {teams.map(([t, n]) => <option key={t} value={t}>{t} · {A.teamGames(ds, t, { events }).length} games{n ? "" : ""}</option>)}
        </select>
        <select value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Events">{SCOPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <Seg value={side} onChange={setSide} options={[["any", "Both sides"], ["blue", "Blue"], ["red", "Red"]]} />
        <Seg value={gn} onChange={setGn} options={[["all", "All games"], ["1", "Game 1"], ["2", "Game 2"], ["3", "Game 3+"]]} />
        <span className="spacer" />
        <button className="btn" onClick={() => window.print()}>Print prep sheet</button>
      </div>

      <div className="grid g4" style={{ marginBottom: 16 }}>
        <div className="card"><div className="muted small">Games in sample</div><div className="kpi">{tg.length}</div><div className="small muted">{events.length} events</div></div>
        <div className="card"><div className="muted small">Record</div><div className="kpi"><WL w={wins} n={tg.length} /></div><div className="small muted">{tg.length ? Math.round((wins / tg.length) * 100) : 0}% of games won</div></div>
        <div className="card"><div className="muted small">Distinct champions picked</div><div className="kpi">{picks.length}</div><div className="small muted">{pools.length} players</div></div>
        <div className="card"><div className="muted small">Series (2+ games)</div><div className="kpi">{series.filter((s) => s.games.length > 1).length}</div><div className="small muted">Fearless series in scope</div></div>
      </div>

      {tg.length === 0 ? <div className="card empty">No games for this filter.</div> : <>
      <div className="grid g2" style={{ marginBottom: 16 }}>
        <Card title="Key findings" note={`${team}, ${tg.length} games`}>
          <ul className="findings">{find.map((f, i) => <li key={i}>{f}</li>)}</ul>
        </Card>
        <Card title="Fearless: how the draft shifts across a series" note="all games in scope">
          <table className="shift"><thead><tr><th></th>{shift.map((s) => <th key={s.n} className="num">{s.n}</th>)}</tr></thead><tbody>
            <tr><td className="muted">Games</td>{shift.map((s) => <td key={s.n} className="num">{s.games}</td>)}</tr>
            <tr><td className="muted">Record</td>{shift.map((s) => <td key={s.n} className="num"><WL w={s.wins} n={s.games} /></td>)}</tr>
            <tr><td className="muted" title="Share of picks that are in the player's personal top 3">Comfort picks</td>{shift.map((s) => <td key={s.n} className="num">{s.games ? `${Math.round(s.comfort * 100)}%` : "–"}</td>)}</tr>
            <tr><td className="muted" title="Average number of each player's top 3 already picked earlier in the series">Top-3 already burned</td>{shift.map((s) => <td key={s.n} className="num">{s.games ? s.burnedComfort.toFixed(2) : "–"}</td>)}</tr>
            <tr><td className="muted">Distinct champions</td>{shift.map((s) => <td key={s.n} className="num">{s.uniqueChamps}</td>)}</tr>
            <tr><td className="muted">Most picked</td>{shift.map((s) => <td key={s.n} className="small wrap">{s.topPicks.slice(0, 3).map(([c, k]) => `${c} ${k}`).join(", ") || "–"}</td>)}</tr>
          </tbody></table>
        </Card>
      </div>

      <div style={{ marginBottom: 16 }}><StageShiftCard data={stage} team={team} /></div>

      <div className="grid g2" style={{ marginBottom: 16 }}>
        <Card title="Pick priority" note="share of games · early = in their first 3 picks">
          <table><thead><tr><th>Champion</th><th>Games</th><th className="num">Early</th><th className="num">W-L</th><th>Role · player</th></tr></thead><tbody>
            {picks.slice(0, 14).map((p) => <tr key={p.champion}>
              <td><Champ name={p.champion} /></td>
              <td><div style={{ display: "flex", gap: 8, alignItems: "center" }}><Bar v={p.share} /><span className="num small">{p.n}/{tg.length}</span></div></td>
              <td className="num">{p.early}</td><td className="num"><WL w={p.wins} n={p.n} /></td>
              <td className="small muted">{p.roles.map(([r]) => r).join("/")} · {p.players.map(([pl]) => pl).join(", ")}</td></tr>)}
          </tbody></table>
        </Card>
        <div className="grid">
          <Card title="Their bans" note="phase 1 / phase 2">
            <table><tbody>{bans.slice(0, 7).map((b) => <tr key={b.champion}><td><Champ name={b.champion} /></td>
              <td><Bar v={b.share} /></td><td className="num small">{b.n}/{tg.length}</td><td className="num small muted">{b.detail.phase1} / {b.detail.phase2}</td></tr>)}</tbody></table>
          </Card>
          <Card title="Banned against them" note="what opponents take away">
            <table><tbody>{bansVs.slice(0, 6).map((b) => <tr key={b.champion}><td><Champ name={b.champion} /></td>
              <td><Bar v={b.share} /></td><td className="num small">{b.n}/{tg.length}</td></tr>)}</tbody></table>
          </Card>
        </div>
      </div>

      <div style={{ marginBottom: 16 }}>
        <Card title="Denial check" note="their record when they picked a key champion, when it was banned against them, and otherwise · descriptive, not causal">
          {denial.length === 0 ? <div className="empty small">Not enough games in this filter.</div> :
          <table className="denial"><thead><tr><th>Champion</th><th className="num">Picked it</th><th className="num">Banned vs them</th><th className="num">Neither</th><th>Read</th></tr></thead>
            <tbody>{denial.map((d) => { const r = (x: { w: number; n: number }) => x.n ? x.w / x.n : NaN;
              const gap = r(d.picked) - r(d.banned);
              const read = d.banned.n < 5 ? "too few bans to compare" : gap >= 0.15 ? "worse when denied — ban candidate" : gap <= -0.15 ? "no worse when denied" : "little difference";
              const caveat = d.banned.n >= 5 && d.banned.n < 10 ? " (small sample)" : "";
              return <tr key={d.champion}><td><Champ name={d.champion} /></td>
                <td className="num"><WL w={d.picked.w} n={d.picked.n} /></td><td className="num"><WL w={d.banned.w} n={d.banned.n} /></td>
                <td className="num"><WL w={d.open.w} n={d.open.n} /></td><td className="small muted">{read}{caveat}</td></tr>; })}</tbody></table>}
        </Card>
      </div>

      <div className="grid g3" style={{ marginBottom: 16 }}>
        <Card title="First picks" note={`B1 on blue (${fp.blueGames} games)`}>
          <table><tbody>{fp.b1.slice(0, 6).map(([c, n]) => <tr key={c}><td><Champ name={c} /></td><td className="num small">{n}/{fp.blueGames}</td></tr>)}</tbody></table>
        </Card>
        <Card title="Red-side first rotation" note={`R1 + R2 (${fp.redGames} games)`}>
          <table><tbody>{fp.r12.slice(0, 6).map(([c, n]) => <tr key={c}><td><Champ name={c} /></td><td className="num small">{n}/{fp.redGames}</td></tr>)}</tbody></table>
        </Card>
        <Card title="Macro context" note="team averages per game, wins vs losses">
          <table><thead><tr><th></th><th className="num">Wins ({mw.games})</th><th className="num">Losses ({ml.games})</th></tr></thead><tbody>
            {([["Game length (min)", "minutes"], ["Dragons", "dragons"], ["Void grubs", "grubs"], ["Heralds", "heralds"], ["Barons", "barons"], ["Towers", "towers"], ["Kills", "kills"]] as const)
              .map(([l, k]) => <tr key={k}><td className="muted">{l}</td><td className="num">{f1(mw[k])}</td><td className="num">{f1(ml[k])}</td></tr>)}
          </tbody></table>
        </Card>
      </div>

      <Card title="Player pools" note="most-played champions per player in this sample">
        <div className="grid g5">{pools.filter((p) => p.games >= 2).slice(0, 10).map((p) => <div key={p.player}>
          <div style={{ marginBottom: 6 }}><b>{p.player}</b> <span className="pill">{p.role}</span> <span className="small muted">{p.games} g · {p.champs.length} champs</span></div>
          <table><tbody>{p.champs.slice(0, 6).map((c) => <tr key={c.champion}><td><Champ name={c.champion} /></td><td className="num small"><WL w={c.wins} n={c.games} /></td></tr>)}</tbody></table>
        </div>)}</div>
      </Card>

      <div className="grid g2" style={{ marginTop: 16 }}>
        <Card title="When a comfort pick was already burned" note={`${fallbacks.length} cases in game 2+`}>
          {fallbacks.length === 0 ? <div className="empty">No cases in scope.</div> :
          <table><thead><tr><th>Player</th><th>Burned top-3</th><th>Played instead</th></tr></thead><tbody>
            {fallbacks.slice(-12).reverse().map((f, i) => <tr key={i} title={f.game}><td>{f.player} <span className="small muted">{f.role}</span></td>
              <td className="small">{f.burned.join(", ")}</td><td><Champ name={f.picked} /></td></tr>)}</tbody></table>}
        </Card>
        <Card title="Series in scope" note="open to replay the draft">
          <table><tbody>{series.slice(0, 12).map((s) => {
            const w = s.games.filter((g) => (g.winner === "blue" ? g.blue : g.red) === team).length;
            return <tr key={s.match}><td className="small muted">{s.date.slice(0, 10)}</td><td>vs {short(s.teams[0] === team ? s.teams[1] : s.teams[0])}</td>
              <td className="num">{w}-{s.games.length - w}</td><td className="small muted">{s.event}</td><td className="num"><button className="btn" onClick={() => openSeries(s.match)}>Replay</button></td></tr>;
          })}</tbody></table>
        </Card>
      </div>
      </>}
    </div>
  );
}
