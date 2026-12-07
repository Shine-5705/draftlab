import { Card, Champ } from "./bits.tsx";
import { SMALL_N, type StageShift as StageShiftData, type StageShiftRow } from "../lib/analytics.ts";

function Section({ title, note, rows, cols }: { title: string; note: string; rows: StageShiftRow[]; cols: StageShiftData["columns"] }) {
  return <>
    <tr className="stage-section"><td colSpan={cols.length + 1}><b>{title}</b> <span className="faint small">{note}</span></td></tr>
    {rows.length === 0 && <tr><td colSpan={cols.length + 1} className="small faint">No games 3–5 in this sample.</td></tr>}
    {rows.map((r) => <tr key={r.champion}><td><Champ name={r.champion} /></td>
      {r.cells.map((c, i) => {
        const deep = cols[i].key === "3" || cols[i].key === "4" || cols[i].key === "5";
        return <td key={cols[i].key} className={`num stage-cell ${deep ? "deep" : ""}`} title={`${r.champion}: ${title.toLowerCase()} in ${c.k} of ${c.n} ${cols[i].label.toLowerCase()}${c.small && c.n > 0 ? ` · small sample (n < ${SMALL_N})` : ""}`}>
          {c.n === 0 ? <span className="faint">–</span> : <>{c.k}/{c.n}{c.small && <span className="smalln"> ·small n</span>}</>}</td>;
      })}</tr>)}
  </>;
}

export function StageShiftCard({ data, team }: { data: StageShiftData; team: string }) {
  const cols = data.columns;
  return <Card title="Games 3–5 pick shift" note={`${team} · each cell is k/n games at that stage of a Fearless series · both sides`}>
    <div style={{ overflowX: "auto" }}><table className="stage">
      <thead><tr><th>Champion</th>{cols.map((c) => <th key={c.key} className={`num ${["3", "4", "5"].includes(c.key) ? "deep" : ""}`}>
        {c.label}<div className="faint small">n = {c.games}{c.games > 0 && c.games < SMALL_N ? " ·small n" : ""}</div></th>)}</tr></thead>
      <tbody>
        <Section title="Their picks" note="games where they picked the champion" rows={data.picks} cols={cols} />
        <Section title="Their bans" note="games where they banned it" rows={data.bans} cols={cols} />
        <Section title="Banned against them" note="games where the opponent banned it" rows={data.bansAgainst} cols={cols} />
      </tbody>
    </table></div>
    <div className="small faint" style={{ marginTop: 8 }}>Rows are the champions they most often picked or banned in games 3–5. “small n” marks a column with fewer than {SMALL_N} games: read those cells as single observations, not rates.
      A champion’s count can drop in game 3+ because it was already burned by Fearless earlier in the series. Counts only, no projection.</div>
  </Card>;
}
