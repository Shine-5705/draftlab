import { useData } from "../ui/data.tsx";

export default function Method() {
  const { ds, validation: v } = useData();
  const m = ds.meta;
  return (
    <div className="page method">
      <div className="page-head"><div><h1>Data and method</h1><p>Where the numbers come from, how they are computed, and what DraftLab does not claim.</p></div></div>
      <div className="grid g3" style={{ marginBottom: 16 }}>
        <div className="card"><div className="muted small">Pro games</div><div className="kpi">{m.games}</div><div className="small muted">{m.events.length} events · {m.teams} teams</div></div>
        <div className="card"><div className="muted small">Fearless rules check</div><div className="kpi">{v ? `${v.legalUnderHardFearless}/${v.games}` : "–"}</div><div className="small muted">real games legal when replayed under hard Fearless ({v?.multiGameSeries} multi-game series). Control: {v ? `${v.control.withRepeat}/${v.control.drafts}` : "–"} game-1 drafts reuse a champion from the team's previous series, so the check can fail.</div></div>
        <div className="card"><div className="muted small">Data snapshot</div><div className="kpi">{m.fetchedAt.slice(0, 10)}</div><div className="small muted">{m.dropped} rows dropped · {m.unknownChampionNames.length} unknown champions</div></div>
      </div>
      <div className="card">
        <h2>Data</h2>
        <p>Draft actions (bans and picks in order), sides, players, roles and objectives for {m.games} professional games from Leaguepedia's public Cargo tables (<code>PicksAndBansS7</code> joined to <code>ScoreboardGames</code> by game id). Leaguepedia content is licensed <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>; the derived dataset in this repository keeps that licence and credits Leaguepedia contributors. Champion names and icons come from Riot Games' Data Dragon ({m.ddragon}). No GRID data is used.</p>
        <p>Events: {m.events.join(" · ")}.</p>
        <h2>Method</h2>
        <ul>
          <li><b>Every number is a count.</b> Shares are shown as <i>k/n</i>; records show a 95% Wilson interval on hover and are flagged when n &lt; 5. There is no win-rate model and no predicted win percentage.</li>
          <li><b>Fearless engine.</b> The 20-step tournament order (B R B R B R · B R R B B R · R B R B · R B B R) and three rule variants: hard (a champion picked earlier is unavailable to both teams), soft (only to the team that picked it), classic. Optional final-game reset. Unit-tested, and checked against reality: every real series in the dataset is replayed through it.</li>
          <li><b>Comfort picks</b> are each player's top 3 champions by games in the sample. "Top-3 already burned" counts how many of them were picked earlier in the same series.</li>
          <li><b>Likely next action</b> ranks the opponent's champions by how often they took that action (ban or pick) in the same draft phase, removing champions that are unavailable and, for picks, champions whose usual role they have already filled.</li>
          <li><b>Ban targets</b> rank the opponent's picks by pick share × (1 + the share of the main player's games on that champion), so champions central to one player's pool rise.</li>
          <li><b>Game-stage predictions.</b> In game 2 and game 3+ of a draft-room series, likely actions and ban targets use only the opponent's drafts from that game number when there are at least 8 of them; otherwise all games.</li>
          <li><b>Denial check</b> splits a team's games by whether they picked a key champion, it was banned against them, or neither, and shows the record in each. Bans are not random, so this is descriptive, not causal.</li>
        </ul>
        <h2>Limits</h2>
        <ul>
          <li>Public data has no jungle paths, wards or timings, so macro context is limited to scoreboard objectives.</li>
          <li>Samples per team are small (tens of games); treat shares as tendencies, not forecasts.</li>
          <li>Best-of length is inferred from series results; side selection is taken from the scoreboard.</li>
        </ul>
        <p className="small muted">DraftLab isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc. DraftLab is not affiliated with Cloud9.</p>
      </div>
    </div>
  );
}
