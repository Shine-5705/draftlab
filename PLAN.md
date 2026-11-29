# DraftLab: Cloud9 × JetBrains, Category 2 (LoL draft management). Plan (30 Nov 2026)

**Product:** a coach's draft room for series play under **Fearless Draft**. It tracks the champions each team has burned across a Bo3/Bo5, shows the remaining pools per player, and preps opponent tendencies: first picks, flex picks, ban patterns by side and patch, comfort picks, and what they do when their comfort pick is gone. It replaces the scouting spreadsheet.

**Modules**
1. `fearless/`: a rules engine with configurable variants (hard fearless: picks burned for both teams; soft: own team only; last-game reset option). Draft-order state machine (ban 1–6, pick 1–6, ban 7–10, pick 7–10), legality checks, undo, series state. Fully tested. Needs no data.
2. `ingest/`: GRID series files → local DuckDB, kept **outside the repo**, in a gitignored data dir, only after Shine accepts the GRID licence.
3. `scout/`: opponent tendencies (priority picks by side and patch, ban targets, role-flex frequency, champion pool depth per player, and how pools shrink under fearless in games 3–5).
4. `prep/`: a "what if" planner. Simulate their likely next bans and picks given burned champions, with empirical frequencies only and no invented win rates.
5. Web UI: restrained SaaS styling, a draft board, series tracker, and opponent report. Deploy on GitHub Pages as a static build with a demo series loaded from a **synthetic, clearly labelled** sample. GRID-derived data cannot be published, so the live demo explains this, and judges run it locally with their own GRID copy.

**Compliance**
- Build in a JetBrains IDE (PyCharm/WebStorm) with Junie, and commit `.idea`/`.junie` as encouraged. This needs Shine's JetBrains codes from Devpost registration.
- MIT LICENSE at the root. The .gitignore blocks GRID data patterns (`stl-hackathon-2026-grid-starter/`, `*.zst`, `*.jsonl`, `*.parquet`, `*.duckdb`, `*.sqlite`, `data/`).
- Riot developer policies: no Riot-owned art in the repo; champion names as text only, unless Data Dragon usage terms allow.
- Deliverables: repo, demo URL, YouTube video of at most 3 minutes, methodology and tooling write-up, optional AI-workflow story.

**Sequence:** after the RepoMint submission is ready (by about 4 Dec): week of 7 Dec, fearless engine + UI; after registration and GRID acceptance, ingest + scouting; early Jan, polish, video and write-up; submit by 11 Jan (deadline 13 Jan, 12:30 AM IST).
