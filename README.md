# Cloud9 Reflex Arena

**AIM. REACT. STEAL.** — a juicy ~60-second booth mini-game for Cloud9 event booths.
One run, three pro-gamer micro-skills (flick aim, reaction time, timing precision), a **Daily Seed + Ghost Duel** against today's #1 run, a **2P Hotseat duel** on one screen, a **QR take-home skill card**, an **AI auto-play attract mode**, a **16:9 TV booth layout**, a local live leaderboard, instant deterministic replays and a share card, plus **on-device booth telemetry and a built-in 500-run replay-verified soak test**. No Wi-Fi required — **v1.3.0**.

Built for the **Cloud9 × JetBrains: Sky's The Limit Hackathon 2026** — **Category 3: Event Mini Game**.

[![Live demo](https://img.shields.io/badge/live%20demo-pinuna.github.io%2Fcloud9--reflex--arena-35c8ff)](https://pinuna.github.io/cloud9-reflex-arena/)
[![License: MIT](https://img.shields.io/badge/license-MIT-ffd24a)](LICENSE)
[![Tests](https://img.shields.io/badge/tests-47%20unit%20%2B%20113%20e2e%20checks-4dffa6)](tests/e2e-report.json)
[![PyCharm](https://img.shields.io/badge/built%20%26%20inspected%20with-PyCharm%20Community%202025.3-21d789)](docs/JETBRAINS_EVIDENCE.md)

![Cloud9 Reflex Arena — attract screen](docs/screenshots/01-attract-desktop.png)

| Daily Seed + Ghost Duel (v1.1) | QR take-home share card (v1.1) | Attract auto-play demo (v1.1) |
|---|---|---|
| ![Ghost Duel](docs/screenshots/02b-game-ghost-duel.png) | ![QR share card](docs/screenshots/share-card.png) | ![Auto demo](docs/screenshots/04b-attract-demo.png) |

| 2P Hotseat — P1 locked, pass the device (v1.2) | 2P Hotseat — final verdict (v1.2) | 16:9 TV mode at 1920×1080 (v1.2) |
|---|---|---|
| ![Hotseat P1 locked](docs/screenshots/03b-result-hotseat-p1-locked.png) | ![Hotseat final](docs/screenshots/03c-result-hotseat-final.png) | ![TV attract](docs/screenshots/01c-attract-tv-1920x1080.png) |

| Booth soak test — SOAK PASS in Settings (v1.3) | Live telemetry line on the result screen (v1.3) |
|---|---|
| ![Soak test](docs/screenshots/17-settings-soak-test.png) | ![Telemetry](docs/screenshots/03-result-desktop.png) |

## Live demo

**https://pinuna.github.io/cloud9-reflex-arena/** — free, no login, works on desktop and mobile, installable as a PWA, plays offline after the first load.

## Demo video (2:38, English voice-over + subtitles)

**YouTube (Public): https://youtu.be/FoC09jvZ1dA** — “Cloud9 Reflex Arena — 60-Second Booth Mini-Game Demo (v1.1) | Daily Seed + Ghost Duel”

> The video was recorded on v1.1. **v1.2** (2P Hotseat duel + 16:9 TV mode) and **v1.3** (booth telemetry + built-in soak test) are live at the demo URL and covered by the e2e suite, the bench and the screenshots below.

Recorded from the live v1.1 site with Playwright (1920×1080 desktop, 1920×1080 booth display, 390×844 touch phone), with an original English TTS voice-over, burned-in English subtitles and an original instrumental bed (−14.07 LUFS).

| File (in the workspace `video/` folder — media files are not committed to Git) | Spec |
|---|---|
| `video/cloud9-reflex-arena-demo-youtube.mp4` | upload copy — 1920×1080 · 30 fps · 157.6 s · **23.5 MB** (≤ 24 MB) |
| `video/cloud9-reflex-arena-demo-master.mp4` | master — 1920×1080 · 30 fps · H.264 CRF 17 · AAC 192k · 19.4 MB |
| `video/record_demo.py` · `vo_lines.py` · `make_slides.py` · `build_video.py` | reproducible pipeline (record → TTS → slides → compose) |

Full shot list, narration and production notes: [`docs/DEMO_VIDEO_SCRIPT.md`](docs/DEMO_VIDEO_SCRIPT.md).

| FLICK (aim) | REACT (speed) | STEAL (timing) | Result |
|---|---|---|---|
| ![FLICK](docs/screenshots/02-desktop-flick-hit.png) | ![REACT](docs/screenshots/02-desktop-react.png) | ![STEAL](docs/screenshots/02-desktop-steal.png) | ![Result](docs/screenshots/03-result-desktop.png) |

More screenshots: [`docs/screenshots/`](docs/screenshots) — incl. the booth display, share card, mobile play and the PyCharm inspection report.

## The 60-second pitch

Booth lines move fast, and a booth mini-game has to entertain a fan from the first click, hand the station to the next person cleanly, and give staff something reliable to run all day without a network.

**Cloud9 Reflex Arena** packages three short skill drills that every competitive gamer understands instantly into one ~55-second run:

| # | Mode | Skill | Length | How it plays | Max per hit / rep |
|---|---|---|---|---|---|
| 01 | **FLICK** | Flick-shot aim | 20 s | Click the glowing targets. Faster hits score more; consecutive hits build a streak multiplier (×1.25 → ×2.0) shown in the combo lane above the arena. Clicking empty space costs 30 points and resets the streak. Targets never spawn in the top-right safe zone below the HUD buttons. | 120 × mult |
| 02 | **REACT** | Reaction time (go / no-go) | 5 trials (~13 s) | Wait for `HOLD…`, then click or press SPACE the instant the arena flashes **GO**. Early click = false start, 0 points. Score = 1100 − reaction ms. | 1,000 |
| 03 | **STEAL** | Timing precision | 6 reps (~16 s) | Tap the big **STRIKE** button in the bottom thumb zone (or click the core / press SPACE) while the HP gauge at the top of the arena moves its edge into the golden **STRIKE WINDOW** — the gauge is in the top band so a thumb on the button never hides it. Each rep drains faster and the window narrows (10% → 5% of HP). Perfect centre = 600, edge = 200. | 600 |

Total run time measured in the automated playtests: **51–54 seconds** (well under the 3-minute booth target). There is no tutorial: one hint line under the arena and a 1.7-second round banner explain everything.

Your run ends on a **result screen** with a total score, a rating tier (**ROOKIE → STARTER → CONTENDER → PRO → ELITE → SKY'S THE LIMIT**), a per-mode breakdown, your rank on the board, and a **share card**.

### Scoring & rating tiers

| Tier | Score | Calibrated against (scripted players, 24 seeded runs each) |
|---|---|---|
| D · ROOKIE | 0 – 3,999 | first-timer who misses half the targets |
| C · STARTER | 4,000 – 5,999 | **casual booth visitor** — mean 5,553 (4,532–6,553) |
| B · CONTENDER | 6,000 – 7,999 | **plays games sometimes** — mean 7,124 |
| A · PRO | 8,000 – 10,499 | **regular gamer** — mean 8,591 |
| S · ELITE | 10,500 – 13,999 | **high-ranked gamer** — mean 11,081 (9,823–12,425) |
| S+ · SKY'S THE LIMIT | 14,000+ | **tournament player** — mean 14,420 |

The tiers were tuned with [`tests/simulate.html`](tests/simulate.html) (raw data in [`docs/evidence/simulation-results.json`](docs/evidence/simulation-results.json)); see [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md).

## Feature tour

- **Daily Seed + Ghost Duel (v1.1)** — every day hashes to one shared course (`TODAY'S COURSE #…`); the best run on today's course becomes the ghost. During a daily run the ghost's recorded input log is replayed in lockstep on the same deterministic engine: the HUD lane shows the ghost's live score, its violet cursor + trail, and your live delta with a lead meter; the result screen declares `VS GHOST · TAG score → GHOST BEATEN / N BEHIND`. A toggle switches between the daily course and a random one.
- **QR take-home skill card (v1.1)** — the 1080×1350 share card embeds a QR code of `…/?seed=<seed>&tag=<tag>&score=<score>`, drawn on-device with a dependency-free QR encoder (`js/qr.js`). Scanning it opens a `CHALLENGE LINK · TAG SCORED n ON THIS COURSE — BEAT IT` banner and starts the same course (with its ghost).
- **Attract auto-play + arcade initials (v1.1)** — after 5 s idle the AI bot plays today's course full-screen (`AUTO DEMO · AI BOT`); any touch returns to the menu. A touch-only 3-letter initials keypad (`A–Z`, DEL, CLEAR, OK) sets a player tag without an OS keyboard.
- **2P Hotseat (v1.2)** — flip **2P HOTSEAT** on the attract screen: player 1 plays a clean run, the result locks it (`2P HOTSEAT · PLAYER 1 LOCKED`) and holds the auto-reset while the device is passed to player 2. Player 2 then runs the **same seed** with player 1's run replayed live as the ghost (the HUD chip is relabelled `PLAYER 1`), and the result declares the duel: `P1 ACE 13,282 VS P2 13,399 → PLAYER 2 WINS · +117`. The attract screen keeps a `LAST DUEL` line; both runs go to the normal leaderboard and replays.
- **16:9 TV mode (v1.2)** — `?tv=1`, the **TV MODE** button in the attract footer or the settings toggle switch on a 1920×1080 booth-monitor layout: wider two-column attract, a 900+ px arena, larger headline/HUD type, no scroll at 1080 px (checked by the e2e suite at 1920×1080).
- **Booth telemetry (v1.3)** — every real run measures itself (`js/telemetry.js`): frame pacing (average / worst-1 % fps, longest frame, jank share), input latency (browser event timestamp → engine processed, p50/p95/max) and pointer tap hit rate (FLICK + STEAL taps that scored vs missed). The result screen prints it: `BOOTH TELEMETRY · 60 FPS AVG · 59.5 FPS P1 · INPUT 0.6 ms p95 · TAP HIT 93.4% (57/61)`.
- **Built-in soak test (v1.3)** — Settings → *Booth soak test* → **RUN SOAK TEST** runs **500 consecutive full bot runs** through the real deterministic engine (4 skill profiles, incl. deliberate misses), replays every run from its recorded input log and requires the score to match: `SOAK PASS · 500/500 RUNS COMPLETED · 500/500 REPLAYS MATCH · 0 ERRORS · 0.14 ms/RUN · SCORE 6078–14476 (AVG 10778)`. The last report is kept in `localStorage` and stays on screen. Measured bench: [`docs/FIELD_TEST.md`](docs/FIELD_TEST.md).
- **Complete booth loop** — attract screen → tag entry → 3-round run → clear score screen → auto-reset (25 s countdown, paused while any modal is open or the tab is hidden) back to the attract screen for the next player. "PLAY AGAIN" starts a fresh run in one click.
- **Local-first leaderboard** — top 50 runs in `localStorage`, top 10 shown, **ALL-TIME** / **TODAY** tabs, per-entry replay button, `CLEAR BOARD` behind a two-step confirm. No accounts, no server, no network calls.
- **Booth Display mode for a second monitor** — open `?display=1` (or **BOOTH DISPLAY MODE →** in the footer / settings). Shows a big "Top Challengers" board and a "SCORE TO BEAT" hero panel. New runs from another tab appear live via `BroadcastChannel` + `storage` events — still zero network — with a "NEW ENTRY · TAG · SCORE" toast.
- **Instant deterministic replays** — every run stores a 32-bit seed and a compact input log (`[t, kind, x, y]`). The replay re-runs the same engine on a virtual clock, draws the ghost cursor over the canvas and **verifies the recomputed score equals the stored score** (`REPLAY VERIFIED ✓`). Play / pause / restart / skip to end.
- **Share card** — a 1080×1350 PNG generated entirely on a canvas (no external images), with tier, score, breakdown, tag, URL and the **QR take-home link**. Download or native share (`navigator.share` with files) on supported devices.
- **Juicy game feel** — particles, shockwave rings, floating score text, streak multiplier chip, screen shake (with a reduced-motion mode), WebAudio-synthesised hits/beeps/chimes (zero audio assets, no copyrighted music), haptics on supported phones.
- **Accessible & responsive** — mouse, touch and keyboard (SPACE to strike/react, Enter to start/save, ESC to go back, M mute, F fullscreen), 44 px+ targets, focus rings, `prefers-reduced-motion` respected by default, portrait-first mobile layout and a landscape/desktop layout. No horizontal scroll at 390 px or 1440 px (checked in the e2e suite).
- **Booth operator settings** — sound toggle, reduced motion, fullscreen, booth display, export all runs as CSV, reset leaderboard, keyboard reference.
- **Offline PWA** — `manifest.webmanifest`, icons and a service worker (`sw.js`) that serves the cached app shell after a 1.5 s network attempt. A booth tablet can run all day with the Wi-Fi off.
- **Zero build step, zero dependencies, zero tracking** — plain HTML, CSS and ES modules; System fonts fallback; no analytics, no cookies, no external requests at runtime (fonts, icons, audio and artwork all live in the repo).

## How to play

1. Open the demo (or run locally, below) and press **START RUN ▸** (optionally enter an up-to-8-character player tag first).
2. **FLICK** — click/tap the targets for 20 s.
3. **REACT** — the instant the arena flashes **GO!**, click/tap or press **SPACE**. Don't jump the gun.
4. **STEAL** — tap the **STRIKE** button at the bottom (thumb zone) or press **SPACE** when the gauge's moving edge enters the golden **STRIKE WINDOW** at the top of the arena.
5. On the result screen: watch the replay, download the share card, view the leaderboard — or walk away; the booth resets itself for the next challenger in 25 s.

## Running a booth with it

1. Open `https://pinuna.github.io/cloud9-reflex-arena/` on the booth PC/tablet and press **FULLSCREEN** (or **F**). Press **START** once and reload a couple of times so the service worker has cached the app shell.
2. On the second monitor open `…/?display=1` (**BOOTH DISPLAY MODE →** opens it in its own window). Drag it to the second screen and press F11/FULLSCREEN there too.
3. Players tap their tag, play, and walk away; the 25-second auto-reset returns to the attract screen and the display shows the new entry live.
4. Operator stuff lives under **SETTINGS**: sound, reduced motion, fullscreen, 16:9 TV mode, **booth soak test** (500-run reliability check), **EXPORT CSV** (all runs for the event report), **RESET LEADERBOARD**.
5. Wi-Fi is optional. Scores, replays and settings are stored per device in `localStorage`; the two windows sync locally via `BroadcastChannel`.

## Run it locally

The app is static ES modules, so it needs any HTTP server (opening `index.html` via `file://` will not work):

```bash
python3 tools/serve.py 8000     # http://localhost:8000/
# or: python3 -m http.server 8000
```

Regenerate the raster assets from their SVG/HTML sources (needs Playwright): `python3 tools/make_assets.py`.

## Testing

All tests are runnable with Python 3 + Playwright (Chromium) and need no build step.

| Suite | Command | What it covers | Result |
|---|---|---|---|
| Unit tests (in-browser) | open `/tests/unit.html` or run e2e | **47 tests**: PRNG determinism, scoring tables, tier thresholds, FLICK/REACT/STEAL engine rules, **FLICK top-right spawn safe zone across 300 seeds**, full bot run, **replay reproduces the run byte-for-byte**, tag sanitising, leaderboard sort/ties/top-50/today filter/CSV, **daily seed + ghost selection + verdict, GhostRunner replay parity, LiveBot demo bot run, QR matrix/version tests**, **2P Hotseat duel verdict + tags, PLAYER 1 rival verdict (v1.2)**, **telemetry: frame/latency summaries, pointer hit rate, soak seeds, 12-run mixed-skill soak with replay verification (v1.3)** | **47 / 47 pass** |
| Calibration | open `/tests/simulate.html` | 6 scripted skill profiles × 24 seeded runs → tier tuning data | see `docs/evidence/simulation-results.json` |
| End-to-end booth test | `pip install playwright && playwright install chromium && python3 tests/e2e.py [--url https://pinuna.github.io/cloud9-reflex-arena/] [--flows desktop,mobile,v11,v12,v13]` | Drives a real Chromium browser: desktop 1440×900 run with mouse + keyboard, mobile 390×844 run with touch taps, **FLICK combo lane above the arena + zero targets in the top-right safe zone (120 seeds)**, **STEAL STRIKE button below the arena in the bottom thumb zone + gauge drawn in the top band (canvas pixel check) + reps scored through the button**, result/tag edit, replay + verification, share card PNG + download, board tabs, attract preview, settings, CSV export, booth display + live cross-tab sync, persistence after reload, no horizontal overflow, zero console errors — **plus the v1.1 flow**: daily seed row/toggle, initials keypad → tag, ghost-injection via the real bot, Ghost Duel HUD + live delta, idle auto-play demo (~5 s), **QR decoded from the rendered share card with OpenCV**, challenge-link banner + same-course start — **plus the v1.2 flow**: `?tv=1` at 1920×1080 (attract, game, board fit with no scroll; 908 px arena; TV toggle in settings and footer), 2P Hotseat toggle → P1 clean run → `PLAYER 1 LOCKED` hand-off banner with the auto-reset held → PLAYER 2 runs the same seed with P1's run as the ghost (`PLAYER 1` chip) → final verdict banner matching both stored scores → `LAST DUEL` line → hotseat OFF restores the normal Ghost Duel — **plus the v1.3 checks**: the live `BOOTH TELEMETRY` line on the result screen (frame count / avg fps ≥ 40, input p95 < 100 ms, tap hit ≥ 70 %), and the **v1.3 flow**: Settings → RUN SOAK TEST → `SOAK PASS` 500/500 completed + 500/500 replay-verified + 0 errors, report in `localStorage` and restored after reload, `__CRA__.runSoak()` surface | **113 / 113 checks, 0 page errors** (`tests/e2e-report.json`) |
| Booth bench (instrumented) | `python3 tests/bench.py [--url …]` | One full run per booth form factor — desktop 1440×900 (mouse, +4 deliberate empty clicks), 16:9 TV 1920×1080, phone 390×844 touch — recording frame pacing, input latency and tap hit rate from the app's own telemetry, plus the 500-run soak | **60.0 fps avg · 59.5 fps p1 · 0 % jank in all three** · soak 500/500 replay-verified → [`docs/FIELD_TEST.md`](docs/FIELD_TEST.md) |
| PyCharm static inspection | `bin/pycharm.sh inspect . tools/pycharm/audit-profile.xml out` | PyCharm Community 2025.3 headless code inspection (HTML/CSS/JS/Python) → see [`docs/JETBRAINS_EVIDENCE.md`](docs/JETBRAINS_EVIDENCE.md) | 979 → 289 (v1.0.1) → 381 (v1.1, 0 new actionable) → **0 findings in `js/telemetry.js` (v1.3)** |

Run the e2e suite against the deployed site with `python3 tests/e2e.py --url https://pinuna.github.io/cloud9-reflex-arena/`; screenshots land in `docs/screenshots/` and the JSON report in `tests/e2e-report.json`.

### What the e2e test actually does

- Desktop: enters tag `ACE`, starts a run with `?seed=424242`, plays **all three rounds with real `page.mouse.click` input** (FLICK targets, REACT click, and the STEAL STRIKE button — reads engine state to aim like a player would), verifies the combo lane / safe zone / thumb-zone layout checks, waits for the result screen, edits the tag, opens the replay, fast-forwards to **REPLAY VERIFIED**, generates + downloads the share card, opens the board, checks TODAY/ALL-TIME, opens the display page (1920×1080), injects a new run from another tab and verifies the live toast + hero update, then reloads to confirm persistence.
- Mobile: fresh context at 390×844 with touch; plays the whole run with `touchscreen.tap` (FLICK targets, REACT, STEAL STRIKE button), checks the arena fits, checks the combo lane above the arena, no target in the top-right safe zone, the STRIKE button below the arena in the bottom thumb zone, the gauge drawn in the top band of the canvas (gold-pixel check), checks no horizontal overflow on every screen, opens the board and clears it through the custom confirm dialog.
- v1.1: fresh context at 1440×900; checks the daily-seed row + toggle, picks `ACE` on the on-screen initials keypad, injects today's ghost by running the real scripted bot on the daily seed, starts the default (daily) run, verifies the Ghost Duel HUD/ghost score/live delta after real mouse hits, lets the attract screen idle into the auto-play demo and touches it away, renders a share card and **decodes its QR with OpenCV** to assert the exact challenge URL, then opens `?seed=<daily>&tag=ACE&score=12345` and checks the challenge banner + same-course start.
- v1.2 (2026-12-31, 1920×1080 context): `?tv=1` attract `docH = 1080` (no scroll), 218.88 px headline, arena 908 px; 2P Hotseat P1 **13,282** → P2 **13,399** → **PLAYER 2 WINS · +117**; TV board lists both runs inside 1920×1080.
- v1.2: a 1920×1080 context; opens `?tv=1` and checks the TV layout fits (no scroll, 218.88 px headline), toggles TV mode in settings and from the footer, plays a TV-mode game (908 px arena inside 1080 px), turns 2P Hotseat on, plays **player 1 with real mouse input**, checks the `PLAYER 1 LOCKED` banner holds the auto-reset, presses **PLAYER 2 ▸ SAME COURSE**, verifies the same seed + `PLAYER 1` ghost relabel + advancing ghost replay, plays **player 2 with real mouse input**, and checks the final verdict banner, the `VS PLAYER 1` line, the restored countdown, the TV board fit, the `LAST DUEL` line and that hotseat OFF brings the daily ghost back.
- v1.3 (2027-01-01): the desktop result screen must show the live telemetry line with measured frame pacing, input latency and tap hit rate; the v1.3 flow opens Settings, presses RUN SOAK TEST, and asserts `SOAK PASS` (500/500 runs, 500/500 replay-verified, 0 errors), the localStorage report and its return after reload.
- Live-site run results (`tests/e2e-report.json`, base `https://pinuna.github.io/cloud9-reflex-arena`, 2027-01-01 13:48–13:53 KST, v1.3): desktop score **13,521 (ELITE)** in 51.6 s (60 inputs) with telemetry `60 FPS AVG · 59.5 FPS P1 · INPUT 0.6 ms p95 · TAP HIT 100% (55/55)`, mobile score **10,946 (ELITE)** in 53.5 s (50 touch inputs) — **113/113 checks, 0 console errors**. The same suite passed 113/113 on the local server before deployment.

## How it works

```
index.html            Single-page shell: attract, game, result, board, display, modals
css/main.css          Own look (night-sky navy / electric blue / gold), responsive, reduced motion
js/config.js          Tuning constants, scoring functions, tiers, mode copy
js/rng.js             Seeded mulberry32 PRNG + FNV-1a string hash
js/engine.js          Deterministic state machine: FLICK → REACT → STEAL, inputs → events
js/renderer.js        Canvas 2D renderer in a logical 1000×1000 space (live + replay + FX)
js/audio.js           Synthesised WebAudio SFX (zero audio files)
js/leaderboard.js     localStorage board, ranking, today filter, CSV export, tab sync
js/sharecard.js       1080×1350 canvas share card + QR take-home link + PNG blob
js/qr.js              dependency-free QR encoder (byte mode, level M, v1–10, Reed–Solomon)
js/daily.js           daily seed, today's ghost selection, ghost verdict, challenge links
js/ghost.js           Ghost Duel runtime (replays today's #1 run in lockstep)
js/demo.js            attract auto-play bot (scripted "Pro" profile)
js/hotseat.js         2P Hotseat duel verdict + hotseat tag rules (v1.2)
js/telemetry.js       frame pacing, input latency, pointer hit rate + 500-run soak test (v1.3)
js/app.js             Screens, HUD, replay player, modals, settings, keyboard, boot
sw.js                 Service worker (network-first 1.5 s → cached app shell)
manifest.webmanifest  PWA manifest + icons
tests/                unit.html/unit.js, bot.js, simulate.html/js, helpers.js, e2e.py, bench.py
tools/                serve.py, make_assets.py, og.html, icon.html, pycharm/audit-profile.xml
docs/                 METHODOLOGY, TOOLING, JETBRAINS_EVIDENCE, DEMO_VIDEO_SCRIPT, AI_SHOWCASE, FIELD_TEST,
                      evidence/ (PyCharm reports, simulation data, bench telemetry, e2e reports), screenshots/
.idea/                PyCharm project config (module, VCS mapping, inspection profile, run configurations)
```

### The deterministic engine

`ArenaEngine(seed)` is a pure, seeded state machine. Its `step(t)` advances every scheduled deadline up to time `t` (target spawn / expiry, round end, GO flash, timeout, feedback end, core drain) and emits events; `input(t, {kind, x, y})` quantises time and coordinates to 2 decimals and applies a click or SPACE press. Nothing reads the wall clock, `Math.random`, or DOM inside the engine.

That gives three things for free:

1. **Exact replays** from `{ seed, inputs: [[t, kind, x, y], …] }` — the replay player constructs a fresh engine, feeds the recorded inputs at their original timestamps on a virtual clock and renders the result. The same code path as live play.
2. **Testability** — scripted bots (`tests/bot.js`) run thousands of simulated milliseconds in real time, and the unit tests assert a replayed run equals the live run field-by-field.
3. **Board integrity** — the replay screen only shows `REPLAY VERIFIED ✓` when the recomputed score equals the score saved on the leaderboard.

### Rendering & feel

Everything in the arena is drawn in a logical 1000×1000 square scaled to the canvas (DPR-aware), so the same renderer works on a phone (367 px arena) and a 1440 px desktop (700 px arena). Visual effects (particles, shockwaves, floating text, shake, flashes) are pure functions of engine time — replays look identical. The score share card is drawn on an offscreen 1080×1350 canvas with the same embedded fonts.

### Data & privacy

No accounts, no analytics, no cookies, no third-party requests, no network calls at runtime. The leaderboard, settings and replays never leave the device (`localStorage`). Player tags are optional and sanitised to `A–Z 0–9`, max 8 characters (default `GUEST`).

## JetBrains tooling

The project was built and reviewed with **PyCharm Community 2025.3** (Build #PY-253.28294.336, JetBrains Runtime 21.0.8) — the free, open-source (Apache 2.0) JetBrains IDE, installed from the official JetBrains download with no paid license or payment. The hackathon's free All Products Pack / AI Ultimate codes were announced as out of supply on 2026-12-29, so the Community edition was the no-cost route. (For the accurate cost picture: **Junie Lite is free for every JetBrains account** and **WebStorm/Rider are free for non-commercial use** — this offline headless build did not exercise them and does not claim them; see [`docs/TOOLING.md`](docs/TOOLING.md).)

PyCharm's headless inspection engine (`bin/pycharm.sh inspect <project> tools/pycharm/audit-profile.xml <out>`) ran the project's audit profile over the HTML, CSS, ES-module JavaScript and Python tooling, producing per-inspection XML reports. The first pass surfaced 979 findings; fixing the real ones (unused symbols/imports/assignments, redundant returns, CSS length/unit hygiene, a missing `img src`, Python lint in `tests/e2e.py`, duplicated PRNG code, duplicated bot code) brought the v1.0.1 audit to 289 findings; the **v1.1 re-audit** (new QR/daily/ghost/demo modules, auto-play, initials keypad) reports 381 findings and **0 new actionable items** — the delta is two explained false-positive classes (`CssNoGenericFontName` from CSS `var(--font-*)` families, `JSUnresolvedReference` from runtime-built `els.*` fields), detailed in [`docs/JETBRAINS_EVIDENCE.md`](docs/JETBRAINS_EVIDENCE.md); the **v1.3 re-audit** over the new `js/telemetry.js` and `tests/bench.py` reports **0 findings in `js/telemetry.js`** and no new actionable items in the committed code (raw XML in `docs/evidence/pycharm/final-v13/`).

The project model also commits **IDE run configurations** in [`.idea/runConfigurations/`](.idea/runConfigurations): `Serve booth (localhost:8000)`, `E2E booth test (local server)` and `E2E booth test (live GitHub Pages)`.

- [`docs/TOOLING.md`](docs/TOOLING.md) — Tooling Explanation (which JetBrains tool, how, what each part did)
- [`docs/JETBRAINS_EVIDENCE.md`](docs/JETBRAINS_EVIDENCE.md) — commands, before/after reports, screenshots, reproducibility
- [`docs/evidence/pycharm/`](docs/evidence/pycharm) — raw inspection XML (v1.0.1 `final/` + v1.1 `final-v11/`), `summary.json`, HTML report
- [`.idea/`](.idea) — PyCharm project configuration (module, VCS mapping, inspection profile, run configurations)

## Submission documents (English)

- [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md) — approach, category problem, scoring & tier calibration, booth-readiness, limitations
- [`docs/TOOLING.md`](docs/TOOLING.md) — JetBrains Tooling Explanation
- [`docs/JETBRAINS_EVIDENCE.md`](docs/JETBRAINS_EVIDENCE.md) — PyCharm usage evidence
- [`docs/DEMO_VIDEO_SCRIPT.md`](docs/DEMO_VIDEO_SCRIPT.md) — demo video shot list, narration, YouTube URL & production pipeline (`video/`)
- [`docs/AI_SHOWCASE.md`](docs/AI_SHOWCASE.md) — optional *Best AI-Powered Workflow Story* case study (honest account of the AI-assisted build + PyCharm review loop)
- [`docs/FIELD_TEST.md`](docs/FIELD_TEST.md) — measured booth telemetry (frame pacing, input latency, tap hit rate, 500-run soak) and its limits

## Credits & licenses

- **Code, game design, artwork (SVG mark, canvas visuals, share card, OG image) and synthesized audio**: original work for this hackathon, © 2026 pinuna, MIT.
- **Fonts**: *Barlow Condensed* (Jeremy Tribby) and *JetBrains Mono* (JetBrains) — SIL Open Font License 1.1; license texts in `assets/fonts/OFL-*.txt`, bundled locally for offline play.
- **No Riot Games content, data or names** are used: all modes, names, visuals and sounds are original. No GRID data is included in this repository.
- Unofficial fan-made project for the Cloud9 × JetBrains: Sky's The Limit Hackathon 2026 (Category 3 — Event Mini Game). Cloud9, JetBrains and other names are trademarks of their respective owners.

## License

[MIT](LICENSE)
