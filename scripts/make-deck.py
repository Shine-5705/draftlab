import asyncio, base64
from playwright.async_api import async_playwright
R="/workspace/draftlab/docs/screenshots/"
def img(n, crop=900): 
    return f"data:image/png;base64,{base64.b64encode(open(R+n,'rb').read()).decode()}"
S = []
def slide(body): S.append(f'<section>{body}<div class="ft">DraftLab · Cloud9 x JetBrains 2026 · Category 2</div></section>')
slide('<div class="logo">D</div><h1 style="font-size:58px;margin-top:28px">DraftLab</h1><p class="lead">Fearless draft room and opponent scouting for League of Legends coaches</p><p class="muted">909 real pro games · Leaguepedia (CC BY-SA 3.0) · no GRID data<br>Live: shine-5705.github.io/draftlab · Code: github.com/Shine-5705/draftlab</p>')
slide('<h2>The problem</h2><ul><li>Pre-match prep means pick/ban spreadsheets, VODs and memory.</li><li>Fearless Draft shrinks the pool every game. By game 3–5 a team\'s comfort picks are gone, and it drafts differently.</li><li>Coaches need two answers fast:<br><b>"What pick/ban tendencies repeat most often for this opponent?"</b><br><b>"How does their draft shift in Fearless games 3, 4 and 5?"</b></li></ul>')
slide(f'<h2>1 · Scouting: what repeats</h2><div class="two"><ul><li>Pick priority, their bans, bans against them, B1 and R1/R2</li><li>Player pools, flex picks, macro in wins vs losses</li><li><b>Denial check</b>: record when they picked a key champion vs when it was banned against them</li><li>Every number shown as k/n, with Wilson intervals on win-loss</li><li>Printable prep sheet</li></ul><div class="shot" style="background-image:url({img("scout.png")})"></div></div>')
slide('<h2>2 · Fearless shift: how they adapt</h2><table><tr><th>Cloud9, 2026</th><th>Game 1</th><th>Game 2</th><th>Game 3+</th></tr><tr><td>Games</td><td>36</td><td>36</td><td>35</td></tr><tr><td>Comfort picks (player top-3)</td><td>44%</td><td>41%</td><td>34%</td></tr><tr><td>Top-3 already burned (avg per player)</td><td>0.00</td><td>0.68</td><td>1.49</td></tr><tr><td>Distinct champions</td><td>61</td><td>67</td><td>70</td></tr></table><p class="muted">Computed in the app from Leaguepedia data. Comfort fallbacks show what each player played instead.</p>')
slide(f'<h2>3 · Draft room (Fearless ready)</h2><div class="two"><ul><li>Bo1/3/5 · hard Fearless, soft Fearless or classic</li><li>The engine burns champions across games and blocks illegal picks</li><li>Opponent\'s likely action at this step; in games 2 and 3+ it uses their drafts from that stage</li><li>Ban targets weighted by one-player dependency</li><li>Our remaining pools, with each player\'s lost champions</li></ul><div class="shot" style="background-image:url({img("draft.png")})"></div></div>')
slide('<h2>Trustworthy by construction</h2><div class="kpis"><div><b>909/909</b><span>pro games legal under hard Fearless (369 series)</span></div><div><b>521/682</b><span>negative control: game-1 drafts that reuse a champion from the previous series</span></div><div><b>0</b><span>dropped games · pick-set mismatches · invented stats</span></div></div><ul><li>The replay runs in CI; a deploy fails unless 909/909 games pass. 14 unit tests.</li><li>No win-probability model: with tens of games per team it would look precise without being reliable.</li></ul>')
slide('<h2>Built with JetBrains WebStorm</h2><ul><li>WebStorm 2026.3 inspections run over the code with the committed <code>.idea</code> profile (<code>scripts/jetbrains-inspect.sh</code>)</li><li>First pass: 9 findings. We fixed unused exports and CSS, and typed the JS rules engine with JSDoc</li><li>The new types let the TypeScript build catch a real mismatch in the app</li><li>Now 2 left, both documented false positives; reports in <code>docs/jetbrains/</code></li><li>Shared run configurations (dev · test · Fearless validation) and <code>.junie/guidelines.md</code></li></ul>')
slide('<h2>What\'s next</h2><ul><li>Patch-aware weighting and side-specific draft trees</li><li>GRID ingestion once its licence is accepted (jungle paths, objective setups)</li><li>A shared draft board for the coaching staff</li></ul><p class="muted" style="margin-top:40px">Data: Leaguepedia contributors, CC BY-SA 3.0 · champion data: Riot Games Data Dragon. DraftLab isn\'t endorsed by Riot Games and doesn\'t reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Not affiliated with Cloud9. Code MIT.</p>')
CSS = """@page{size:1280px 720px;margin:0}body{margin:0;font-family:Inter,system-ui,sans-serif;color:#111}
section{width:1280px;height:720px;box-sizing:border-box;padding:64px 72px;position:relative;page-break-after:always;background:#fafafa;overflow:hidden}
h1{margin:0;letter-spacing:-.02em}h2{font-size:38px;margin:0 0 28px;letter-spacing:-.02em}
.lead{font-size:30px;color:#222;max-width:900px;line-height:1.3}.muted{color:#666;font-size:18px;line-height:1.6}
ul{font-size:23px;line-height:1.55;padding-left:26px;margin:0}li{margin-bottom:10px}
.logo{width:64px;height:64px;border-radius:14px;background:linear-gradient(135deg,#2563eb,#7c3aed);color:#fff;display:grid;place-items:center;font-weight:700;font-size:34px}
.two{display:grid;grid-template-columns:1fr 1.15fr;gap:36px}.two ul{font-size:21px}
.shot{height:500px;border:1px solid #e5e5e5;border-radius:10px;background-size:cover;background-position:top left;box-shadow:0 8px 30px rgba(0,0,0,.08)}
table{border-collapse:collapse;font-size:24px;width:100%;margin-bottom:20px}th,td{padding:12px 16px;border-bottom:1px solid #e5e5e5;text-align:right}th:first-child,td:first-child{text-align:left}th{color:#666;font-weight:500}
.kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-bottom:30px}.kpis div{background:#fff;border:1px solid #e5e5e5;border-radius:12px;padding:22px}.kpis b{display:block;font-size:44px;color:#2563eb}.kpis span{font-size:17px;color:#444}
code{background:#eee;padding:1px 6px;border-radius:4px;font-size:.85em}.ft{position:absolute;bottom:24px;left:72px;font-size:13px;color:#999}"""
html = f"<html><head><style>{CSS}</style></head><body>{''.join(S)}</body></html>"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = await b.new_page(); await pg.set_content(html); await pg.wait_for_timeout(500)
        await pg.pdf(path="/workspace/draftlab/pitch/DraftLab_deck.pdf", width="1280px", height="720px", print_background=True)
        await b.close()
asyncio.run(main())
