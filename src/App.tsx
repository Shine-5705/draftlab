import { useEffect, useState } from "react";
import { DataProvider, useData } from "./ui/data.tsx";
import Scout from "./pages/Scout.tsx";
import Draft from "./pages/Draft.tsx";
import Series from "./pages/Series.tsx";
import Method from "./pages/Method.tsx";
import Plan from "./pages/Plan.tsx";

type Tab = "scout" | "plan" | "draft" | "series" | "method";
const TABS: [Tab, string][] = [["scout", "Scouting"], ["plan", "Series plan"], ["draft", "Draft room"], ["series", "Series replay"], ["method", "Data & method"]];

function Shell() {
  const { ds } = useData();
  const initial = (location.hash.slice(1) as Tab) || "scout";
  const [tab, setTabS] = useState<Tab>(TABS.some(([t]) => t === initial) ? initial : "scout");
  const [team, setTeam] = useState("Cloud9");
  const [match, setMatch] = useState<string | null>(null);
  const setTab = (t: Tab) => { setTabS(t); history.replaceState(null, "", `#${t}`); window.scrollTo(0, 0); };
  useEffect(() => {
    const on = () => { const h = location.hash.slice(1) as Tab; if (TABS.some(([t]) => t === h)) setTabS(h); };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return <>
    <header className="topbar"><div className="topbar-in">
      <div className="brand"><div className="brand-mark">D</div>DraftLab</div>
      <nav className="tabs">{TABS.map(([t, l]) => <button key={t} className={`tab ${tab === t ? "on" : ""}`} onClick={() => setTab(t)}>{l}</button>)}</nav>
      <span className="spacer" />
      <span className="badge"><span className="dot" />{ds.meta.games} pro games · data {ds.meta.fetchedAt.slice(0, 10)}</span>
    </div></header>
    {tab === "scout" && <Scout team={team} setTeam={setTeam} openSeries={(m) => { setMatch(m); setTab("series"); }} />}
    {tab === "plan" && <Plan defaultTeam={team} />}
    {tab === "draft" && <Draft defaultTeam={team} />}
    {tab === "series" && <Series team={team} setTeam={setTeam} match={match} setMatch={setMatch} />}
    {tab === "method" && <Method />}
    <footer className="foot">Data: Leaguepedia contributors, CC BY-SA 3.0 · champion data and icons: Riot Games Data Dragon. DraftLab isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Not affiliated with Cloud9. Code MIT · <a href="https://github.com/Shine-5705/draftlab">github.com/Shine-5705/draftlab</a></footer>
  </>;
}
export default function App() { return <DataProvider><Shell /></DataProvider>; }
