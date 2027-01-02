## Inspiration

A booth line moves fast: a fan gets about a minute at the station before the next person steps up. We wanted a mini-game that turns that minute into a run people immediately want to retry — a game every competitive gamer understands in one glance, with a result worth screenshotting and a booth loop staff can run all day on conference Wi-Fi that may not work.

The Category 3 brief asked for something fast and engaging (under 3 minutes), intuitive with no tutorial, booth-ready (clean resets, sustained use), tied to a real gamer skill, with a **local live leaderboard** for a second monitor that works without Wi-Fi. **Cloud9 Reflex Arena** is built directly against that list.

## What it does

**AIM. REACT. STEAL.** — one ~55-second run (measured 51–54 s in automated playtests) of three micro-skills:

| # | Mode | Gamer skill | Length | How it plays | Max per hit / rep |
|---|---|---|---|---|---|
| 01 | **FLICK** | Flick-shot aim | 20 s | Click glowing targets; faster hits score more, consecutive hits build a streak multiplier (×1.25 → ×2.0). An empty click costs 30 points and resets the streak. Targets never spawn in the top-right HUD safe zone. | 120 × mult |
| 02 | **REACT** | Reaction time (go / no-go) | 5 trials (~13 s) | Wait for `HOLD…`, then click or press SPACE the instant the arena flashes **GO**. Early click = false start, 0 points. Score = 1100 − reaction ms. | 1,000 |
| 03 | **STEAL** | Timing precision | 6 reps (~16 s) | Tap the big **STRIKE** button in the bottom thumb zone (or click the core / press SPACE) as the HP gauge's edge moves into the golden **STRIKE WINDOW** at the top. Reps get faster and the window narrows (10% → 5%). Perfect centre 600, edge 200. | 600 |

The run ends on a **result screen**: total score, a Reflex Rating tier (**ROOKIE → STARTER → CONTENDER → PRO → ELITE → SKY'S THE LIMIT**), a per-mode breakdown, board rank and a 1080×1350 **share card**.

**Booth loop and "next level" features** *(the demo video was recorded on v1.1; the v1.2/v1.3/v1.4 additions below — 2P Hotseat, 16:9 TV mode, live booth telemetry, the built-in soak test, a colour-blind safe palette, the replay-verified board and booth stats — are live at the demo URL and covered by the e2e suite and docs/FIELD_TEST.md)*
- **Daily Seed + Ghost Duel** — every day hashes to one shared course (`TODAY'S COURSE #…`). During a daily run the best run recorded today on that device is replayed in lockstep as a ghost: the HUD lane shows the ghost's live score, the canvas draws its violet cursor and trail, and the result declares `VS GHOST · TAG score → GHOST BEATEN / N BEHIND`. A toggle switches between the daily and a random course.
- **QR take-home skill card** — the share card embeds a QR code of `…/?seed=<seed>&tag=<tag>&score=<score>`, drawn on-device by a dependency-free QR encoder (`js/qr.js`). Scanning it opens a `CHALLENGE LINK · TAG SCORED n ON THIS COURSE — BEAT IT` banner and starts the same course with its ghost.
- **AI auto-play attract mode + arcade initials** — after 5 s idle the scripted "Pro" bot plays today's course full-screen (`AUTO DEMO · AI BOT`); any touch returns to the menu. A touch-only 3-letter initials keypad sets the player tag on a kiosk tablet without an OS keyboard.
- **2P Hotseat duel (v1.2)** — flip `2P HOTSEAT` on the attract screen for a two-player duel on one machine and one course: player 1 plays a clean run, the result locks it (`2P HOTSEAT · PLAYER 1 LOCKED`) and **holds the auto-reset** while the device is passed over. Player 2 then plays the same seed with player 1's run replayed live as the ghost (HUD chip relabelled `PLAYER 1`), and the final banner declares the duel — e.g. `P1 ACE 13,282 VS P2 13,399 → PLAYER 2 WINS · +117`. The attract screen keeps a `LAST DUEL` line; both runs stay on the normal board with replays.
- **16:9 TV booth layout (v1.2)** — `?tv=1`, the footer `TV MODE` button or the settings toggle switch on a 1920×1080 landscape monitor layout: wider two-column attract, ~219 px headline, a ~908 px arena (vs 650 px at 1440×900), larger HUD type, and no scroll or overflow at 1080 px (checked by the e2e suite at 1920×1080).
- **Live booth telemetry on every run (v1.3)** — while you play, the app itself measures frame pacing (avg / worst-1 % fps, longest frame, jank share), input latency (browser event timestamp → engine processed input) and pointer tap hit rate (FLICK + STEAL taps that scored vs missed). The result screen prints it under your score: `BOOTH TELEMETRY · 59.9 FPS AVG · 59.5 FPS P1 · INPUT 0.6 ms p95 · TAP HIT 100% (55/55)`.
- **Built-in 500-run soak test (v1.3)** — Settings → *Booth soak test* → **RUN SOAK TEST** plays 500 consecutive full bot runs through the real deterministic engine (four skill profiles, including deliberate empty clicks), **replays every run from its recorded input log** and requires the score to match: `SOAK PASS · 500/500 RUNS COMPLETED · 500/500 REPLAYS MATCH · 0 ERRORS · 0.14 ms/RUN · SCORE 6078–14476 (AVG 10778)`. The last report is stored in `localStorage` and stays in the operator panel, so staff can re-run the reliability check between visitors.
- **Colour-blind safe palette + shape cues (v1.4)** — a settings toggle (or `?cb=1`) swaps the blue/gold/red triad for the Okabe–Ito colour-blind safe set (`js/a11y.js`: sky blue go, orange gold/perfect, vermillion danger, reddish-purple ghost) and turns on non-colour cues: a white diamond inside every FLICK target, a dashed outer ring on an expiring target and a diagonal hatch on the live STEAL window. Regardless of palette the STEAL gauge prints a text state — **`WAIT` → `NOW!` → `TOO LATE`** — so no game state is signalled by colour alone.
- **Replay-verified booth board (v1.4)** — every stored run keeps its seed and input log; on boot, after each run and on every cross-tab sync `js/integrity.js` re-simulates **every entry** on a fresh deterministic engine and requires the replayed score to equal the stored score. A hand-edited `localStorage` score is flagged `tampered` and hidden from rankings, ghosts, the booth display and CSV: the board reads `BOARD VERIFIED · N/N REPLAYS MATCH · 0 TAMPERED` or `BOARD CHECK · … 1 TAMPERED HIDDEN`; Settings has a `RE-VERIFY BOARD` button with the measured re-simulation time (≈0.5 ms for one run).
- **Booth stats + verified offline boot (v1.4)** — the operator panel summarises today's local board (`TODAY · N RUNS · N PLAYERS · AVG … · BEST … · RUNS/PLAYER · ~N/HR`, `js/stats.js`), and the e2e suite now proves the offline claim: service worker controlling → browser offline → reload → the app shell boots v1.4.0 from cache to the attract screen.
- **Local live leaderboard + Booth Display** — top 50 runs in `localStorage` (ALL-TIME / TODAY tabs, per-entry replay, two-step clear). `?display=1` opens a second-monitor Booth Display (top-10 board + "SCORE TO BEAT" hero); new runs from another tab appear live via `BroadcastChannel` + `storage` events with a "NEW ENTRY" toast — **no server, no network**.
- **Instant deterministic replays** — every run stores a 32-bit seed and a compact input log; the replay re-runs the same engine on a virtual clock, draws the ghost cursor and only shows **REPLAY VERIFIED ✓** when the recomputed score equals the stored score.
- **Clean resets, sustained use** — 25-second auto-reset to the attract screen (paused while a modal is open or the tab is hidden); `PLAY AGAIN` in one click; operator settings (sound, reduced motion, colour-blind safe palette, fullscreen, booth display, TV mode, soak test, board integrity re-verify, booth stats, CSV export of all runs, reset board).
- **Offline PWA, zero dependencies, zero tracking** — plain HTML/CSS/ES modules, no build step, no analytics, no cookies, no external requests at runtime. The service worker caches the app shell after the first load.

## How we built it (Methodology Write-up)

**Approach.** The category problem is a complete, replayable booth loop that entertains fans and is reliable in the field. Rather than one aim trainer (a demo), we built a three-act gauntlet — burst (FLICK) → tension (REACT) → precision (STEAL) — with one combined rating and a per-mode breakdown so players get a story ("fast on REACT but choke on STEAL") and spectators get something to compare. Every mode name, callout, visual and sound is original: no Riot Games champions, names, maps or artwork; no GRID data is included.

**Deterministic engine.** `ArenaEngine(seed)` is a pure, seeded state machine (mulberry32 PRNG, FNV-1a hashing). It never reads the wall clock, `Math.random` or the DOM; input times and coordinates are quantised to 2 decimals before being applied *and* stored. That gives exact replays from `{seed, inputs}`, testability (bots simulate whole runs in milliseconds) and board integrity (the replay verifies the stored score).

**Scoring calibrated by simulation, not guesswork.** We wrote scripted players with different skill parameters (flick delay, mis-click rate, reaction time, timing bias/miss rate) and ran **24 seeded runs per profile** through the real engine (`tests/simulate.html`, raw data in `docs/evidence/simulation-results.json`):

| Scripted profile | Mean total | Range | Tier spread (24 runs) |
|---|---:|---:|---|
| Casual booth visitor | 5,553 | 4,532–6,553 | C ×19, B ×5 |
| Plays games sometimes | 7,124 | 5,973–8,560 | B ×20, A ×3 |
| Regular gamer | 8,591 | 6,784–10,256 | A ×19, B ×5 |
| High-ranked gamer | 11,081 | 9,823–12,425 | S ×19, A ×5 |
| Tournament player | 14,420 | 14,072–14,744 | S+ ×24 |

After the first pass showed FLICK dominating (57% of a high-skill run), we re-balanced its base/speed values (50/70 → 30/45 per hit) so the three modes contribute comparably and the tiers (ROOKIE 0, STARTER 4,000, CONTENDER 6,000, PRO 8,000, ELITE 10,500, SKY'S THE LIMIT 14,000+) form a clean ladder.

**Booth-readiness.** Idle attraction, zero-keyboard kiosk input, 25 s auto-reset, bounded data (top 50; particles culled every frame), a single DPR-capped canvas, offline PWA and the local second-monitor display. Accessibility: mouse/touch/keyboard parity (SPACE = strike/react, Enter = start/save, ESC, M, F), 44 px+ targets, focus rings, `prefers-reduced-motion`, no horizontal overflow at 390 px, 1440 px or 1920×1080 (TV mode).

**Testing.** 53 in-browser unit tests (PRNG determinism, scoring, engine rules, FLICK safe zone across 300 seeds, exact replay parity, ghost runner parity, QR matrix tests, hotseat duel verdict/tags, telemetry summaries and a 12-run replay-verified soak, colour-blind palette tokens/cues, replay-verified board (honest run passes · edited score flagged · no-log entries), tampered-entry exclusion from rankings and CSV, booth stats) → **53/53 pass**. A 132-check Playwright end-to-end suite drives a real Chromium browser with real `page.mouse.click`, `keyboard.press('Space')` and `touchscreen.tap` on desktop 1440×900, mobile 390×844 and a 1920×1080 TV context: full run → result → tag edit → replay + `REPLAY VERIFIED` → share card PNG + download → board tabs → settings/CSV → booth display 1920×1080 with a live cross-tab update → reload persistence → daily seed, initials keypad, ghost duel, idle auto-play, QR decoded from the rendered card with OpenCV → v1.2 flow (`?tv=1` layout fits 1920×1080, 2P Hotseat player 1 → locked hand-off → player 2 on the same seed against player 1's ghost → final verdict, `LAST DUEL`, hotseat off restores the daily ghost) → v1.3 flow (live `BOOTH TELEMETRY` line on the result screen; Settings → RUN SOAK TEST → `SOAK PASS` 500/500 replay-verified, persisted across reload) → v1.4 flow (colour-blind toggle → cb palette + shape cues persisted; one full run in the palette; `BOARD VERIFIED · 1/1 REPLAYS MATCH`; operator integrity report + booth stats; stored score edited in localStorage → flagged and hidden; display verification count; offline reload boots from the service-worker cache) → **132/132 checks, 0 console errors** against the live site (`tests/e2e-report.json`). Live scripted skilled runs (v1.4): desktop 13,529 (ELITE) in 51.6 s (60 inputs), mobile 10,476 (PRO) in 53.6 s, 2P Hotseat P1 13,434 vs P2 13,329 (PLAYER 1 WINS · +105), colour-blind run CBP1 13,406, integrity 1/1 in 0.5 ms.

**Measured on the live build — `docs/FIELD_TEST.md` (v1.3 bench + v1.4 add-on, `tests/bench.py`).** One instrumented run per booth form factor with the app's own telemetry, plus the 500-run soak (headless Chromium 161, 4-core container; scripted player, not human visitors):

| Bench | Viewport / input | Score | Frames | FPS avg | FPS p1 | Jank >25 ms | Input p50 / p95 | Tap hit |
|---|---|---|---:|---:|---:|---:|---:|---|---|
| Desktop | 1440×900 mouse + keys | 12,769 (ELITE) | 3,134 | 60.0 | 59.5 | 0 % | 0.4 / 0.6 ms | 93.4 % (57/61, 4 deliberate misses) |
| 16:9 TV | 1920×1080 (`?tv=1`) | 13,510 (ELITE) | 3,133 | 60.0 | 59.5 | 0 % | 0.4 / 0.5 ms | 100 % (57/57) |
| Phone (touch) | 390×844 DSF 2 | 11,704 (ELITE) | 3,184 | 60.0 | 59.5 | 0 % | 32.2 / 33.1 ms* | 100 % (53/53) |

\* synthetic touch taps in headless Chromium include the synthetic tap-dispatch wait (~32 ms); the game still scores on `pointerdown`. **Soak: 500/500 runs completed, 500/500 replays matched, 0 errors, 1,651,936 engine steps, 24,844 inputs replayed, 0.13–0.15 ms/run, scores 6,078–14,476 (avg 10,778), tiers B 124 · A 113 · S 184 · S+ 79.** Limits: automated bench, not a human field study — a live booth pilot with real visitors is the next step.

## JetBrains tooling (Tooling Explanation)

**Tool used: PyCharm Community 2025.3** (Build #PY-253.28294.336, JetBrains Runtime 21.0.8) — the free, open-source (Apache 2.0) JetBrains IDE, installed from the official JetBrains release archive. **No paid license, trial code or payment was used**: the hackathon's All Products Pack / AI Ultimate codes were out of supply as of 2026-12-29, so the Community IDE was the no-cost route. (For accurate cost facts: Junie Lite is free for every JetBrains account and WebStorm/Rider are free for non-commercial use; this offline build did not use them and does not claim them.)

What PyCharm did:

1. **Project model** — `.idea/` (module, VCS mapping, inspection profile) and `tools/pycharm/audit-profile.xml` define the PyCharm project structure and audit profile, committed in the repo.
2. **Headless static inspection as a quality gate** — `bin/pycharm.sh inspect <project> tools/pycharm/audit-profile.xml <out>` ran PyCharm's JavaScript, CSS/HTML and Python inspections over the whole repository. Pass 1 returned **979 findings**; we fixed the real ones (unused symbols/imports/assignments, redundant returns, CSS unit/font-size hygiene, a missing `img src`, Python lint in the e2e script, duplicated PRNG and bot code) and re-ran until only explained non-issues remained: **289 findings (v1.0.1)** and **381 findings (v1.1 re-audit), 0 new actionable** (the growth is two false-positive classes: `CssNoGenericFontName` via CSS `var(--font-*)` and `JSUnresolvedReference` on runtime-built `els.*` fields). The **v1.3 re-audit** over the new `js/telemetry.js` and `tests/bench.py` reports **0 findings in `js/telemetry.js`** and no new actionable items in the committed code (`docs/evidence/pycharm/final-v13/`).
3. **Run configurations** — `.idea/runConfigurations/`: `Serve booth (localhost:8000)`, `E2E booth test (local server)` and `E2E booth test (live GitHub Pages)` launch the booth server and both test suites from the IDE.

Evidence: `docs/TOOLING.md`, `docs/JETBRAINS_EVIDENCE.md`, raw XML in `docs/evidence/pycharm/` (v1.0.1 `final/` + v1.1 `final-v11/` + v1.3 `final-v13/`) and the inspection report screenshot in the gallery.

Other free, non-JetBrains tools used alongside PyCharm: Python 3.12, Playwright + Chromium for the e2e test, ffmpeg/PIL for the demo video, Git and GitHub CLI for publishing, GitHub Pages for hosting.

## Challenges we ran into

- **Making a "juicy" game with a replay you can trust.** Solving determinism first (seeded engine, quantised inputs, virtual clock) made exact replays, the ghost duel and the score verification fall out of one design instead of three separate features.
- **Balancing the three modes.** The simulation data showed FLICK drowning out the other two; re-tuning the scoring by data gave the tiers a clean ladder.
- **A QR code that works offline.** Instead of a library or an external image API, we wrote a dependency-free QR encoder (byte mode, level M, v1–10, Reed–Solomon, 8-mask penalty selection) and verified it by decoding the rendered share card with OpenCV in the e2e suite.
- **A ghost that can't cheat.** The ghost is the same deterministic replay engine running in lockstep beside the live run, so it is always a verified input log on the same daily seed.
- **Mobile thumb ergonomics.** Layout audits in the e2e run moved the combo lane above the arena, kept the STEAL gauge in the top band and the STRIKE button in the bottom thumb zone, and the FLICK targets out of the top-right HUD zone.
- **A two-player duel with no extra game logic.** 2P Hotseat reuses the replay engine: player 1's finished run *is* player 2's ghost on the same seed, so the duel is verified by construction — the only new pieces are a hand-off state that holds the auto-reset and a verdict banner.

## Accomplishments we're proud of

- A complete booth loop from attract screen to a verified replay and a take-home QR card — 51–54 s per run.
- 53/53 unit tests, 132/132 end-to-end checks with 0 console errors against the live site (including an offline reload from the service-worker cache), and a PyCharm audit with 0 new actionable findings.
- A booth that measures itself: every run reports its own 60 fps pacing, sub-millisecond mouse/keyboard input latency and tap hit rate, and a one-button 500-run soak proves 500/500 replay-verified runs with zero errors.
- A replay-verified booth board: every saved score is re-simulated from its input log on load, so a hand-edited leaderboard entry is caught and hidden — and every state cue has a shape or text twin for colour-blind players.
- A genuinely offline, zero-dependency PWA whose second-monitor leaderboard updates with no network at all.

## What we learned

- Make the engine deterministic first: tests, replays, ghosts and board integrity become one feature.
- Automate real input (mouse, keyboard, touch) rather than mocked clicks — it caught layout overlaps and timing issues unit tests never would.
- Treat the IDE's inspection report as another test suite: "it works" becomes "it's clean".

## What's next

- An optional Cloud9-hosted relay to merge booth boards across venues into a global daily board (entries are portable JSON; the daily seed already defines a shared course).
- More drills (e.g. a tracking mode or a double-tap FLICK variant) and a best-of-three 2P Hotseat series (the single duel shipped in v1.2).
- A real booth pilot with human visitors (anonymous run counts, retry rates, reaction-time distribution) on top of the CSV export and the v1.3 telemetry — the current bench numbers are automated, not a human study.
- Continuous JetBrains inspection: JetBrains Air + Junie Lite (free) or a non-commercial WebStorm/Rider license could run the same loop inside the editor.

## Bonus prize — Best AI-Powered Workflow Story

Full case study: [docs/AI_SHOWCASE.md](https://github.com/pinuna/cloud9-reflex-arena/blob/main/docs/AI_SHOWCASE.md) — how one AI coding session built the game, verified it in a real browser, ran PyCharm Community 2025.3 inspection, fixed what the report proved wrong, and re-ran everything (honest about what was and wasn't used).

## Links

- **Live demo (free, no login):** https://pinuna.github.io/cloud9-reflex-arena/
- **Code repository (MIT):** https://github.com/pinuna/cloud9-reflex-arena
- **Demo video (2:38, English narration + subtitles):** https://youtu.be/FoC09jvZ1dA
- **Docs:** `README.md` · `docs/METHODOLOGY.md` · `docs/TOOLING.md` · `docs/JETBRAINS_EVIDENCE.md` · `docs/AI_SHOWCASE.md` · `docs/FIELD_TEST.md` (measured booth telemetry)
