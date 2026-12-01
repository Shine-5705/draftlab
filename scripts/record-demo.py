# Records the captioned demo: headless Chrome screenshots (~12 fps) + ffmpeg concat (see rec/list.txt).
# usage: npm run build && npx vite preview --port 4173 &  then  python3 scripts/record-demo.py
import asyncio, os, sys
from playwright.async_api import async_playwright
ICON = os.environ.get("ICON_DIR", "media-cache/icons")  # local copy of Data Dragon icons, not committed
BASE = os.environ.get("BASE", "http://localhost:4173/draftlab/")
W, H = 1440, 900
CAP_JS = r"""
window.cap = (t) => {
  let d = document.getElementById('__cap');
  if (!d) { d = document.createElement('div'); d.id='__cap';
    d.style.cssText='position:fixed;left:50%;bottom:28px;transform:translateX(-50%);max-width:1100px;padding:12px 20px;border-radius:10px;background:rgba(17,17,17,.88);color:#fff;font:500 19px/1.4 Inter,system-ui,sans-serif;z-index:99999;text-align:center;box-shadow:0 6px 24px rgba(0,0,0,.25);transition:opacity .25s';
    document.body.appendChild(d); }
  d.style.opacity = t ? 1 : 0; d.textContent = t || '';
};
window.draftStep = () => {
  const before = document.querySelectorAll('.steps i.done').length;
  const cards = [...document.querySelectorAll('.grid.g3 .card')];
  for (const i of [1, 2, 0]) { const b = cards[i]?.querySelector('button.cand:not([disabled])'); if (b) { b.click(); break; } }
  if (document.querySelectorAll('.steps i.done').length === before) { const p = document.querySelector('.pool .pc:not([disabled])'); if (p) p.click(); }
};
"""
CARD = """<html><body style="margin:0;height:100vh;display:grid;place-items:center;background:#fafafa;font-family:Inter,system-ui,sans-serif;color:#111">
<div style="max-width:980px;padding:40px">%s</div></body></html>"""
async def route_icons(route):
    p = f"{ICON}/{route.request.url.rsplit('/', 1)[-1]}"
    if os.path.exists(p): await route.fulfill(path=p, content_type="image/png")
    else: await route.continue_()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--hide-scrollbars"])
        ctx = await b.new_context(viewport={"width": W, "height": H})
        await ctx.add_init_script(CAP_JS)
        pg = await ctx.new_page()
        await pg.route("**/ddragon.leagueoflegends.com/**", route_icons)
        w = pg.wait_for_timeout
        await pg.goto(BASE + "#scout"); await w(2500)
        await pg.goto("about:blank"); await pg.set_content("<html><body style='background:#fafafa'></body></html>"); await w(500)
        import time
        frames = []; running = True
        async def grab():
            i = 0
            while running:
                t = time.monotonic()
                try:
                    await pg.screenshot(path=f"rec/f{i:05d}.jpg", type="jpeg", quality=92)
                    frames.append((f"f{i:05d}.jpg", t)); i += 1
                except Exception: pass
                await asyncio.sleep(max(0, 0.08 - (time.monotonic() - t)))
        gt = asyncio.create_task(grab())
        cap = lambda t: pg.evaluate("t => window.cap(t)", t)
        async def scroll_to(sel, off=80):
            await pg.evaluate("([s,o]) => { const e=document.querySelector(s); if(!e) return; window.scrollTo({top: e.getBoundingClientRect().top + scrollY - o, behavior:'smooth'}); }", [sel, off]); await w(900)
        # 0 title
        await pg.goto("about:blank"); await pg.set_content(CARD % """<div style="display:flex;align-items:center;gap:14px;margin-bottom:22px"><div style="width:44px;height:44px;border-radius:10px;background:linear-gradient(135deg,#2563eb,#7c3aed);color:#fff;display:grid;place-items:center;font-weight:700;font-size:24px">D</div><div style="font-size:30px;font-weight:650">DraftLab</div></div>
<div style="font-size:44px;font-weight:650;letter-spacing:-.02em;line-height:1.15">Fearless draft room and opponent scouting for League of Legends coaches</div>
<div style="margin-top:22px;font-size:21px;color:#555;line-height:1.5">909 pro games (LCS / LTA 2025-26, Americas Cup, MSI, Worlds, EWC 2026) from Leaguepedia, CC BY-SA 3.0.<br>Cloud9 x JetBrains hackathon · Category 2: Macro Scouting &amp; Draft Management</div>""")
        await w(5500)
        # 1 scouting
        await pg.goto(BASE + "#scout"); await pg.wait_for_selector(".findings"); await w(1500)
        await cap("Scouting: pick an opponent. Every number is a count from real drafts, shown with its sample size."); await w(5000)
        await cap("Key findings answer the coach's first question: what repeats most often for this team?"); await scroll_to(".findings", 120); await w(5000)
        await scroll_to(".shift", 150)
        await cap("Fearless shift: how a team's draft changes from game 1 to game 3+. Cloud9's comfort picks drop from 44% to 34%."); await w(6500)
        await cap("By game 3+ an average of 1.5 of each Cloud9 player's top-3 champions are already burned."); await w(5000)
        await pg.evaluate("window.scrollBy({top: 640, behavior:'smooth'})"); await w(1000)
        await cap("Pick priority, their bans, bans against them, first picks — each with k/n and Wilson intervals on win-loss."); await w(4500)
        await scroll_to(".denial", 160)
        await cap("Denial check: Cloud9 went 11-3 on Gnar, 4-4 when it was banned against them. Descriptive, sample sizes shown."); await w(6500)
        await scroll_to(".pools, .card:has(.pool-grid)", 120)
        await pg.evaluate("window.scrollBy({top: 500, behavior:'smooth'})"); await w(1000)
        await cap("Player pools, and what each player falls back to when a comfort pick is already burned."); await w(6000)
        # 1b series plan (Fearless pool budgeting)
        await cap(None); await pg.goto(BASE + "#plan"); await w(600)
        await pg.evaluate("localStorage.removeItem('draftlab.plan.v1')"); await pg.reload(); await w(1500)
        await pg.locator("select[aria-label=Opponent]").select_option(label="Team Liquid"); await w(500)
        await cap("Series plan: budget each Cloud9 player's champion pool across a Bo5 before the match."); await w(4000)
        await pg.get_by_role("button", name="Auto-fill: comfort first").click(); await w(600)
        await cap("Auto-fill spreads each player's most-played champions across the series without reusing one. A starting point, not a prediction."); await w(5500)
        cells = pg.locator("td.cell select")
        await cells.nth(7).select_option(await cells.nth(0).input_value()); await w(600)
        await cap("Plan a champion twice and the Fearless check flags both games. Warnings cite Liquid's real ban and pick counts."); await w(6500)
        await pg.evaluate("window.scrollTo({top: document.body.scrollHeight, behavior:'smooth'})"); await w(900)
        await cap("Under hard Fearless, Liquid's own picks burn champions for both teams, so their picks by series stage matter."); await w(5000)
        # 2 draft room
        await cap(None)
        await pg.goto(BASE + "#draft"); await w(800)
        await pg.evaluate("localStorage.removeItem('draftlab.series.v1')"); await pg.reload(); await w(1500)
        sels = pg.locator("select")
        await sels.nth(1).select_option(label="Team Liquid"); await w(400)
        await cap("Draft room: Cloud9 vs Team Liquid, Bo5, hard Fearless. The engine tracks every burned champion."); await w(3500)
        await pg.get_by_role("button", name="Start series").click(); await w(800)
        await pg.get_by_role("button", name="Cloud9 blue").click(); await w(1200)
        await cap("The assistant shows what Liquid usually does at this exact step, ban targets, and Cloud9's remaining pools."); await w(5000)
        for i in range(20):
            await pg.evaluate("window.draftStep()"); await w(560)
            if i == 6: await cap("Suggestions come only from each team's real drafts — no invented win probabilities.")
        await w(1200)
        await cap("Draft complete. Record the winner and move to game 2."); await w(2500)
        await pg.locator(".status").get_by_role("button", name="Cloud9").click(); await w(1000)
        await pg.get_by_role("button", name="Liquid blue").click(); await w(1200)
        await scroll_to(".pool", 70)
        await cap("Game 2: the 10 champions picked in game 1 are now burned for both teams and greyed out."); await w(6000)
        for i in range(8): await pg.evaluate("window.draftStep()"); await w(500)
        await cap("Predictions now come from Liquid's game-2 drafts only, and each Cloud9 player's lost champions are listed."); await w(3500)
        await pg.evaluate("window.scrollTo({top: document.body.scrollHeight, behavior:'smooth'})"); await w(5000)
        # 3 series replay
        await cap(None); await pg.goto(BASE + "#series"); await w(1500)
        await cap("Series replay: real Fearless series, step by step, with burned-before lists and scoreboard objectives."); await w(4000)
        tabs = pg.locator("button", has_text="G3")
        if await tabs.count(): await tabs.first.click(); await w(800)
        rng = pg.locator("input[type=range]")
        if await rng.count():
            for v in [4, 8, 12, 16, 20]:
                await rng.first.fill(str(v)); await w(700)
        await cap("Game 3: everything picked in games 1-2 is unavailable. Each game is checked against the Fearless engine."); await w(5000)
        # 4 method
        await cap(None); await pg.goto(BASE + "#method"); await w(1500)
        await cap("Validation: all 909 pro games replay as legal under hard Fearless (369 series)."); await w(5000)
        await cap("Negative control: 521 of 682 game-1 drafts reuse a champion from the previous series, so the check can fail."); await w(6000)
        # 5 jetbrains
        await cap(None)
        await pg.goto("about:blank"); await pg.set_content(CARD % """<div style="font-size:34px;font-weight:650;margin-bottom:18px">Built with JetBrains WebStorm</div>
<ul style="font-size:22px;line-height:1.7;color:#333;padding-left:24px">
<li>WebStorm 2026.3 code inspections, run headlessly with the committed <code>.idea</code> profile (<code>scripts/jetbrains-inspect.sh</code>)</li>
<li>First run: 9 findings → fixed unused exports, CSS, JSDoc types → latest run documented in docs/jetbrains</li>
<li>Shared <code>.idea</code> run configurations: dev, test, Fearless validation</li>
<li><code>.junie/guidelines.md</code>: data and no-invented-stats rules for agent work</li></ul>
<div style="margin-top:18px;font-size:19px;color:#666">Details and reports: docs/JETBRAINS.md and docs/jetbrains/ in the repo</div>""")
        await w(8000)
        await pg.goto("about:blank"); await pg.set_content(CARD % """<div style="font-size:40px;font-weight:650;letter-spacing:-.02em">DraftLab</div>
<div style="font-size:24px;color:#333;margin-top:12px;line-height:1.6">Live: shine-5705.github.io/draftlab<br>Code (MIT): github.com/Shine-5705/draftlab</div>
<div style="font-size:16px;color:#777;margin-top:26px;line-height:1.5">Data: Leaguepedia contributors, CC BY-SA 3.0. Champion data and icons: Riot Games Data Dragon.<br>DraftLab isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Not affiliated with Cloud9.</div>""")
        await w(5000)
        running = False; await gt
        with open("rec/list.txt", "w") as f:
            for (a, t0), (_, t1) in zip(frames, frames[1:] + [(None, frames[-1][1] + 0.1)]):
                f.write(f"file '{a}'\nduration {t1 - t0:.3f}\n")
            f.write(f"file '{frames[-1][0]}'\n")
        print(len(frames), "frames", frames[-1][1] - frames[0][1], "s")
        await ctx.close(); await b.close()
asyncio.run(main())
