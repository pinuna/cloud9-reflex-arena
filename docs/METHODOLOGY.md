# Methodology Write-up — Cloud9 Reflex Arena

**Category 3: Event Mini Game** — a ~60-second booth mini-game for Cloud9 event booths (v1.4), built with PyCharm Community 2025.3 as the JetBrains tool.

## 1. The category problem

The Submission Specifics for Category 3 ask for a mini-game that helps Cloud9 and JetBrains entertain fans at event booths, and say judges look for:

1. **A complete playable loop** — start → play → clear ending / score screen.
2. **Suitability for repeated booth use** — resetting cleanly between players and staying responsive during sustained use.
3. **Fast & engaging** — a single session ideally under 3 minutes, high replayability to keep the line moving.
4. **Intuitive & accessible** — simple controls anyone understands with no tutorial (aim-trainer / reaction game territory).
5. **Booth-ready** — repeated sessions, reliable operation, clean resets.
6. **"Take it to the next level"** — showcase a useful gamer skill; a **local live leaderboard** that can be shown on a separate monitor and updated **without Wi-Fi**.

The game was designed directly against that list. Every design decision below maps to one of those goals.

## 2. Concept: three micro-skills, one run, zero tutorial

**Cloud9 Reflex Arena** packs three short drills that competitive gamers recognise instantly into one gauntlet (~55 s measured):

| # | Mode | Gamer skill | Session | Input | Scoring |
|---|---|---|---|---|---|
| 01 | **FLICK** | Flick-shot aim — acquire a target and snap to it | 20 s | Click / tap the target | `raw = 30 + 45 × (1 − dt / 1300 ms)` × streak multiplier. Streak multiplier: ×1.0 (0–4), ×1.25 (5–9), ×1.5 (10–14), ×1.75 (15–19), ×2.0 (20+). Empty click: −30 and streak reset. Target expires after 1.3 s (streak reset). |
| 02 | **REACT** | Reaction time with a go / no-go rule | 5 trials (~13 s) | Click / tap anywhere or SPACE when **GO!** flashes | `score = clamp(1100 − reactionMs, 0, 1000)`. Clicking during `HOLD…` is a false start → 0 pts. No input within 2 s of GO → timeout, 0 pts. |
| 03 | **STEAL** | Timing precision under pressure (last-hit / objective-steal timing) | 6 reps (~16 s) | Click / tap anywhere or SPACE | Strike when the core's HP gauge is inside the golden **STRIKE WINDOW**: `p = 1 − |hp − center| / half`, `points = 200 + 300·p` (edge 200, dead centre 500) + 100 **PERFECT** bonus when `p ≥ 0.85` → max 600. Outside the window: 0. |

Why three skills instead of one? The judging criteria reward **Quality of the Idea** and **Design** (a complete product experience). One aim trainer is a demo; a three-round gauntlet with a single combined "Reflex Rating", a per-mode breakdown and a rating tier gives players a story ("I'm fast on REACT but choke on STEAL"), gives spectators something to compare, and gives the run a natural three-act pacing (burst → tension → precision) of about 55 seconds — long enough to feel like a run, short enough that a queue keeps moving.

**Originality & IP:** every mode name, callout, visual and sound is original. No Riot Games champions, ability names, maps or artwork are used; "STEAL" deliberately avoids Riot-specific terms. GRID data was optional for Category 3 and not needed for skill drills; nothing from GRID is committed to this repository.

### Round flow

`FLICK (20 s)` → **1.7 s transition banner** announcing the next round and its one-line rule → `REACT (5 trials)` → **1.7 s banner** → `STEAL (6 reps)` → **result screen** (score count-up, tier, breakdown, rank, share card / replay / board). In the automated test runs the complete run lasted **51–54 s** — comfortably under the 3-minute limit.

### v1.1 — Daily Seed + Ghost Duel, take-home QR card, auto-play booth mode

- **Daily Seed**: every calendar day hashes to one 32-bit course seed (`dailySeed('YYYY-MM-DD')`, FNV-1a over the day key). By default every player at the booth plays the same target order, REACT delays and STEAL windows that day (the attract screen shows `TODAY'S COURSE #…`; a toggle switches to a random seed). Ties on the daily course are genuinely comparable, and the booth can announce "today's course" over the PA.
- **Ghost Duel**: the highest-scoring run recorded today on the daily course becomes "today's ghost". During a daily run the app runs a second, shadow `ArenaEngine(seed)` that consumes the ghost's recorded input log in lockstep (`js/ghost.js`); the HUD lane shows the ghost's live score on the left, your streak in the centre and your live delta (with a lead meter) on the right, while the canvas draws the ghost's violet cursor + trail and faint rings for its hits. At the finish the ghost is fast-forwarded to the end of its run and the result screen shows `VS GHOST · TAG score → GHOST BEATEN / N BEHIND`. No new engine code is needed: the ghost is exactly the deterministic replay player, running beside the live run.
- **QR take-home skill card**: the 1080×1350 share card now embeds a QR code of the play/verify link `https://pinuna.github.io/cloud9-reflex-arena/?seed=<seed>&tag=<tag>&score=<score>`. The QR is generated on-device by a small dependency-free encoder (`js/qr.js`, byte mode, level M, versions 1–10, Reed–Solomon over GF(256), 8-mask penalty selection) so the booth stays offline. Scanning the card opens the site with a `CHALLENGE LINK · TAG SCORED n ON THIS COURSE — BEAT IT` banner and starts the same course (and its ghost) — the e2e suite decodes the card's QR pixels with OpenCV and asserts the URL matches.
- **Attract auto-play + initials keypad**: after 5 s with no input on the attract screen, an AI bot (`js/demo.js`, a scripted "Pro" profile) plays today's course live behind an `AUTO DEMO · AI BOT` overlay with the real renderer and score readout; any touch returns to the menu. A touch-only 3-letter initials keypad (`A–Z`, DEL, CLEAR, OK) lets visitors set an arcade tag on a kiosk tablet without the OS keyboard, before or after a run.

### v1.2 — 2P Hotseat duel, 16:9 TV booth layout

- **2P Hotseat**: two people, one screen, one course. The attract-screen `2P HOTSEAT` toggle makes player 1 play a clean run (no ghost; the typed tag defaults to `P1`). When it ends, the result screen locks the run (`2P HOTSEAT · PLAYER 1 LOCKED`, `P1 ACE 13,282`) and **holds the 25 s auto-reset** (`2P HOTSEAT · P1 LOCKED — PASS THE DEVICE TO PLAYER 2`) until someone presses **PLAYER 2 ▸ SAME COURSE**. Player 2 then plays the same seed, and player 1's stored run is replayed in lockstep as the ghost — the same `GhostRunner` as the Daily Seed duel, with the HUD chip relabelled `PLAYER 1` and the result line `VS PLAYER 1`. The final banner compares both scores (`P1 ACE 13,282 VS P2 13,399 → PLAYER 2 WINS · +117`, `duelVerdict` in `js/hotseat.js`); an interrupted player-2 run can be resumed from the attract screen, and the attract screen keeps a `LAST DUEL` line. Both runs are ordinary leaderboard entries with replays; turning the toggle off restores the normal daily Ghost Duel.
- **v1.3 — booth telemetry & built-in soak test**:
  - **Telemetry measured on every real run** (`js/telemetry.js`): while the arena is live the app samples `requestAnimationFrame` intervals (frame pacing: average fps, worst-1% fps, longest frame, jank share > 25 ms), the time from each browser input event's `timeStamp` to the moment the engine has processed it (input latency p50/p95/max), and whether each FLICK/STEAL pointer tap scored or missed (pointer hit rate). The result screen prints the summary under the result actions, e.g. `BOOTH TELEMETRY · 60 FPS AVG · 59.5 FPS P1 · INPUT 0.8 ms p95 · TAP HIT 100% (54/54)`.
  - **Built-in soak test** (Settings → *Booth soak test* → `RUN SOAK TEST`): runs **500 consecutive full bot runs** through the real deterministic `ArenaEngine`, rotating four skill profiles (clean → casual with empty clicks) so miss and expiry paths are exercised; every run is then **replayed from its recorded input log** on a fresh engine and the score must match. The one-line report is stored in `localStorage` (`cra.soak.v1`) and stays visible in the operator panel: `SOAK PASS · 500/500 RUNS COMPLETED · 500/500 REPLAYS MATCH · 0 ERRORS · 0.2 ms/RUN · SCORE 6078–14476 (AVG 10778)`.
  - **Automated bench** (`tests/bench.py`): one instrumented run per booth form factor — desktop 1440×900 (mouse + keyboard, incl. 4 deliberate empty clicks so the hit-rate metric counts misses), 16:9 TV 1920×1080 (`?tv=1`) and phone 390×844 (touch, DSF 2) — plus the 500-run soak. Numbers and method: [`docs/FIELD_TEST.md`](FIELD_TEST.md), raw [`docs/evidence/bench-telemetry.json`](evidence/bench-telemetry.json).
- **v1.4 — colour-blind safe palette, replay-verified board, booth stats**:
  - **Colour-blind safe palette + shape cues** (`js/a11y.js`): the operator toggle (or `?cb=1`) enables the Okabe–Ito triad (sky blue go / orange gold / vermillion danger / reddish-purple ghost) instead of the default blue–gold–red and turns on non-colour cues: a white diamond inside every FLICK target, a dashed outer ring on an expiring target and a diagonal hatch on the live STEAL window. Independently of the palette, the STEAL gauge always prints a text state (`WAIT` → `NOW!` → `TOO LATE`) so a state is never signalled by colour alone. Palette tokens are threaded through the renderer (`palette.setPalette('cb' | 'default')`) for live play, replay, auto-demo and the Java-side checks in the unit tests.
  - **Replay-verified booth board** (`js/integrity.js`): on boot, after each run and on every board sync the app re-simulates **every stored entry** on a fresh deterministic engine from its `seed + inputs` (16 ms frames, same path as the soak and the replay player) and compares the replayed final score with the stored score. A mismatch marks the entry `tampered` (in memory only — the stored evidence is never rewritten) and keeps it out of rankings, ghosts, the booth display and the CSV export; the board banner reads `BOARD VERIFIED · N/N REPLAYS MATCH · 0 TAMPERED` or `BOARD CHECK · N/N REPLAYS MATCH · K TAMPERED HIDDEN`, and Settings has a `RE-VERIFY BOARD` button plus the measured re-simulation time. Entries with no input log (older slimmed entries) are counted as `noLog`, not flagged.
  - **Booth stats** (`js/stats.js`): today's board summarised in the operator panel — runs, unique tags (players), retries per player, average and best score, tier spread, active-window throughput (`~N/HR`, minimum 15-minute window) — local data only.
  - **Offline verified in e2e**: a separate browser context waits for the service worker to control the page, calls Playwright `set_offline(True)`, reloads and asserts the app shell boots v1.4.0 to the attract screen from the cache.
- **16:9 TV mode**: for a 1920×1080 landscape booth monitor — enabled by `?tv=1`, the footer `TV MODE` button or the settings toggle (persisted). `body.tv-mode` widens the attract into two columns, scales the headline (~219 px at 1920) and HUD, grows the arena to ~908 px (vs 650 px at 1440×900) and keeps the attract, game, board and result screens inside 1080 px with no scroll or horizontal overflow (asserted by the e2e suite at 1920×1080).

## 3. Scoring & tier calibration (data-driven)

We wrote scripted players with different skill parameters (flick reaction delay, mis-click rate, reaction time, timing bias/miss rate) and ran **24 seeded runs per profile** through the real engine (`tests/simulate.html`, results in [`docs/evidence/simulation-results.json`](evidence/simulation-results.json)).

| Scripted profile | Mean total | Range | FLICK mean | REACT mean | STEAL mean | Tier spread (24 runs) |
|---|---:|---:|---:|---:|---:|---|
| Rookie — casual booth visitor | 5,553 | 4,532–6,553 | 873 | 3,395 | 1,284 | C ×19, B ×5 |
| Starter — plays games sometimes | 7,124 | 5,973–8,560 | 1,485 | 3,775 | 1,864 | B ×20, A ×3, C ×1 |
| Contender — regular gamer | 8,591 | 6,784–10,256 | 2,404 | 4,065 | 2,121 | A ×19, B ×5 |
| Pro — high-ranked gamer | 11,081 | 9,823–12,425 | 4,052 | 4,356 | 2,673 | S ×19, A ×5 |
| Elite — tournament player | 14,420 | 14,072–14,744 | 6,547 | 4,574 | 3,299 | S+ ×24 |
| Robot — near-human limit | 17,560 | 17,350–17,718 | 9,208 | 4,799 | 3,552 | S+ ×24 |

The tier thresholds were set on those distributions:

| Tier | Score | Anchored to |
|---|---|---|
| D · ROOKIE | 0 – 3,999 | below the casual booth visitor range — a first-timer who misses many targets |
| C · STARTER | 4,000 – 5,999 | casual booth visitor (mean 5,553) |
| B · CONTENDER | 6,000 – 7,999 | plays games sometimes (mean 7,124) |
| A · PRO | 8,000 – 10,499 | regular gamer (mean 8,591) |
| S · ELITE | 10,500 – 13,999 | high-ranked gamer (mean 11,081) |
| S+ · SKY'S THE LIMIT | 14,000+ | tournament-level (mean 14,420) |

The first calibration pass showed FLICK dominating the total (a high-skill bot earned 57% of its score in FLICK). Its base/speed values were re-balanced (50/70 → 30/45 per hit) so the three modes contribute comparably for a strong player (≈ 6.5k / 4.6k / 3.3k for the Elite profile) and the tiers form a clean ladder. In the e2e test a scripted "skilled visitor" (255 ms flick delay, 170 ms reaction, strikes within ±10% of the window centre) scored **12,500 — ELITE** on desktop and **9,953 — PRO** on mobile via touch (live-site run, 2026-12-30).

### Fairness & determinism

- Reaction time is measured from the render-loop timestamp of the GO event to the pointer/space event (`performance.now()`), so it includes the player's own reaction only — no animation-frame quantisation beyond one frame.
- Every run uses a fresh 32-bit seed (`crypto.getRandomValues`) or today's daily seed; target positions, REACT delays and STEAL window centres are drawn from a seeded `mulberry32` PRNG inside the engine. `?seed=…` reproduces any run (used by the e2e tests and by the QR challenge links).
- Input times and coordinates are quantised to 2 decimals before they are both **applied** and **stored**, so a live run and its replay are bit-for-bit identical (asserted in the unit tests).

## 4. Booth-readiness

| Requirement | Implementation |
|---|---|
| Idle attraction (v1.1) | After 5 s idle on the attract screen the **AI auto-play demo** takes over the full screen: the bot plays today's course in real time with the live renderer, score and callouts. Any touch returns to the attract menu. |
| Zero-keyboard kiosks (v1.1) | The 3-letter **initials keypad** sets a player tag with big touch keys (`A–Z`, DEL, CLEAR, OK) — no OS keyboard needed on a tablet booth. |
| Take-home result (v1.1) | The share card carries a **QR code** of the `?seed=…&tag=…&score=…` link, so a visitor's phone opens the same course as a challenge (`CHALLENGE LINK … BEAT IT`). |
| Reset cleanly between players | Result screen has a 25-second **auto-reset countdown** back to the attract screen; the countdown is held while a modal (replay / share / settings) is open or the tab is hidden, and restarted when the player interacts. Starting a new run clears the canvas effects, HUD cache and tag field. |
| Stay responsive during sustained use | No counts are unbounded: top 50 entries in `localStorage`, particles/floaters are culled by age every frame, canvas is a single DPR-capped square (max 860 CSS px), all module code is loaded once. e2e measured 51–52 s runs with zero console errors. |
| No Wi-Fi / unreliable event network | Everything is local: fonts, icons, audio (WebAudio synthesis), artwork (SVG/canvas) and data (`localStorage`). A service worker caches the app shell after the first visit (network-first with a 1.5 s timeout, then cache) and the manifest makes it installable. The leaderboard works from `localStorage`; the second-monitor display syncs via `BroadcastChannel` + `storage` events — no server, no network. |
| Second-monitor **local live leaderboard** | `?display=1` opens Booth Display mode: 1920×1080-friendly top-10 board + "SCORE TO BEAT" hero panel. When another tab saves a run, the display re-renders instantly and shows a "NEW ENTRY · TAG · SCORE" toast. Verified cross-tab in the e2e suite. |
| Operator controls | Settings modal: sound, reduced motion, **colour-blind safe palette (v1.4)**, fullscreen, open booth display, 16:9 TV mode, **booth soak test (v1.3)**, **board integrity re-verify + today's booth stats (v1.4)**, export all runs as CSV, reset leaderboard behind a custom confirm dialog. `ESC` backs out of modals/screens (useful when a visitor wanders off mid-run). |
| Accessibility | Mouse, touch and keyboard parity (SPACE = strike/react, Enter = start/save, Esc, M mute, F fullscreen); colour-blind safe palette + shape and text cues (v1.4); 44 px+ buttons; focus-visible rings; `prefers-reduced-motion` respected (and togglable) by cutting particles and shake; contrast-checked palette; no zoom lock. |
| Mobile / tablet | Portrait-first responsive layout tested at 390×844 with touch taps; arena 367×367 px; no horizontal overflow on any screen (asserted). Landscape / desktop layout tested at 1440×900 and 1920×1080. |

## 5. Deterministic replay & integrity ("Instant Replay")

Every saved run stores `{ seed, inputs: [[t, kind, x, y], …] }`. The replay player builds a fresh `ArenaEngine(seed)`, advances it on a virtual clock, feeds each recorded input at its original timestamp, draws the ghost cursor and click ripples over the same canvas renderer, and compares the recomputed final score with the leaderboard entry: only then does it display **REPLAY VERIFIED ✓**. This is the booth's "how did they do that?" moment and a small integrity check that leaderboard scores really came from a legal input timeline. The **Ghost Duel** (v1.1) is the same mechanism used live: a second engine replays today's best run beside the player's run, which is why the ghost can never "cheat" — it is a verified input log on the same seed.

- Unit test: *"replay from seed + recorded inputs reproduces the run exactly"* compares the total, FLICK breakdown, and every REACT and STEAL result.
- e2e test: opens the replay from the result screen, fast-forwards to the end and asserts the overlay text contains `REPLAY VERIFIED` and the original score.

**Load-time board verification (v1.4).** The same deterministic replay is applied to the whole board without a click: `verifyBoard()` in `js/integrity.js` re-simulates every stored entry when the app boots (and after each run / board sync) — 1 run ≈ 0.5–0.7 ms in the live e2e — and flags any entry whose replayed score differs from the stored score. Flagged entries (`tampered`) are excluded from `topEntries`, `rankInBoard`, ghost selection, the booth display and `exportCsv`. Unit tests cover an honest run passing, an edited score being flagged with the true replay score, no-log entries, and CSV/ranking exclusion; the v1.4 e2e flow edits `cra.leaderboard.v1` in `localStorage`, reloads, and asserts the entry is flagged (`tampered 1`, replay 13,406 vs stored 18,406) and hidden from the board (`BOARD CHECK · 0/1 REPLAYS MATCH · 1 TAMPERED HIDDEN`).

## 6. Look, sound, feel

- **Own look**: night-sky navy → electric sky blue → championship gold, drifting cloud silhouettes, perspective floor grid, a cloud-reticle mark drawn as original SVG. Typography: *Barlow Condensed* (display) + *JetBrains Mono* (numerals/labels; the project's nod to the sponsor's open-source font, OFL). All fonts are bundled locally so the booth works offline.
- **Game feel**: target pop-in with back-ease, shrinking timer arcs, particle bursts, shockwave rings, floating score/streak text, multiplier chip, screen shake at streak milestones, gold "PERFECT" chimes, GO flash, scan rings during HOLD, instant colour feedback for misses. Reduced-motion mode tones all of this down.
- **Sound**: synthesised live with the Web Audio API (oscillators + filtered noise). No sample files, no copyrighted music, no third-party audio.

## 7. Testing methodology

1. **53 in-browser unit tests** (`tests/unit.html`) — PRNG determinism, scoring helpers, tier thresholds, each engine rule (first spawn, hit scoring, miss click, streak multiplier, round end, early click, timeout, STEAL expiry/centre strike, idle run duration), scripted-bot full run, **exact replay reproduction**, same-seed byte-equality, skill ordering, input-code round-trip, tag sanitising, leaderboard sort/ties/top-50/today filter/tag edit/CSV/clear — plus the v1.1 set: daily seed stability, ghost selection on the daily course, verdict copy, challenge-link round-trip, `GhostRunner` replaying a recorded run to the same score (and its FLICK checkpoint), the `LiveBot` auto-play bot completing a real run, QR matrix shape/finder patterns/determinism and QR version selection — and the v1.2 set: `duelVerdict` (P1 win / P2 win / tie with margin), hotseat tag defaults (`P1`/`P2`), `ghostVerdict` with a `PLAYER 1` rival — and the v1.3 set: frame-pacing summary (avg / worst-1 % fps / jank / long-pause exclusion), input-latency percentiles, pointer hit rate, soak seed determinism, a 12-run mixed-skill soak whose every replay must reproduce its score, and the v1.4 set: palette tokens/cues, replay-verified board (honest pass · edited score flagged · no-log entries), tampered entries excluded from rankings/CSV, and booth stats (runs, players, retries, avg/best, throughput, tier spread).
2. **Calibration harness** (`tests/simulate.html`) — 6 profiles × 24 runs for tier tuning (saved JSON).
3. **132-check end-to-end booth test** (`tests/e2e.py`, Playwright + Chromium; `--flows desktop,mobile,v11,v12,v13,v14` to run a subset) — real mouse, keyboard and touch input across desktop (1440×900) and mobile (390×844): full run → result → tag edit → replay + verification → share card PNG + download → board tabs → attract preview → settings (reduced motion, CSV export) → booth display on 1920×1080 → live cross-tab update → persistence after reload → no overflow → zero console/page errors; the v1.1 flow: daily-seed row + toggle, initials keypad → tag, ghost injection via the real bot, ghost duel HUD + live delta, idle auto-play demo (starts after ~5 s, covers the viewport, touch exits), QR decoded from the rendered card with OpenCV, challenge link banner + same-course start; and the v1.2 flow at 1920×1080: `?tv=1` attract/game/board fit with no scroll, 908 px TV arena, TV toggle in settings + footer, 2P Hotseat P1 clean run → `PLAYER 1 LOCKED` hand-off (auto-reset held) → PLAYER 2 same seed vs `PLAYER 1` ghost → final verdict matching both scores → `LAST DUEL` line → toggle off restores the daily Ghost Duel. and the v1.3 checks: the live `BOOTH TELEMETRY` result line (frame samples, avg fps, input p95, tap hit rate) a v1.3 flow that opens Settings → RUN SOAK TEST and asserts `SOAK PASS` (500/500 runs, 500/500 replay-verified, 0 errors), the `localStorage` report and its return after reload; and the v1.4 flow: colour-blind palette toggle (`cb`, Okabe–Ito colours + cues, persists), one full run in the palette, `BOARD VERIFIED · 1/1 REPLAYS MATCH` banner, operator integrity report and booth stats, a tampered score flagged and hidden after reload, the display verification count, and an offline reload from the service-worker cache. Screenshots in `docs/screenshots/`, report in `tests/e2e-report.json` (132/132 on the live site).
4. **Instrumented booth bench** (`tests/bench.py`) — one full run per booth form factor (desktop 1440×900 mouse, TV 1920×1080, phone 390×844 touch) recording the app's own telemetry, plus the 500-run soak: 60.0 fps avg / 59.5 fps worst-1 % / 0 % jank in all three, mouse-keyboard input p95 0.5–0.6 ms, tap hit 57/61 with 4 deliberate misses on desktop — see [`FIELD_TEST.md`](FIELD_TEST.md).
5. **PyCharm Community 2025.3 static inspection** — headless CLI with the project audit profile; 979 → 289 findings after fixing the real ones (v1.0.1) and a v1.1 re-audit at 381 findings with 0 new actionable items (two false-positive classes grew with the new CSS/els fields); the v1.2/v1.3 modules (`js/hotseat.js`, `js/telemetry.js`, the soak panel) follow the same patterns and and the v1.4 modules (`js/a11y.js`, `js/integrity.js`, `js/stats.js`) follow the same patterns and are covered by the 53 unit tests, 132 e2e checks and the bench; details in [`JETBRAINS_EVIDENCE.md`](JETBRAINS_EVIDENCE.md).

## 8. What we would do next

- **Optional online layer**: the game is intentionally local-first; a Cloud9-hosted relay could merge booth boards across venues into a global daily board without changing gameplay (the entry format is already portable JSON, and the daily seed + ghost already define a shared course).
- **More drills**: e.g. a tracking/trace mode or a two-target "double-tap" FLICK variant; the engine already supports adding a mode as a phase.
- **2P hot-seat**: the same daily seed already makes two runs directly comparable — a two-player pass-the-tablet mode is a small UI layer on top.
- **Real field data**: a booth pilot with anonymous run counts / retry rates on top of the on-device CSV export.
- **Sound/voice**: short original announcer lines, or an operator-configurable tournament timer ("beat the pro" challenge).
- **AI workflow**: JetBrains Air + Junie Lite (free) or a non-commercial WebStorm/Rider license could run the same inspection loop continuously inside the editor; see [`AI_SHOWCASE.md`](AI_SHOWCASE.md).

## 9. Limitations (honest list)

- Leaderboards and replays are per-device (localStorage). Two booth devices don't share a board without an added relay (deliberate trade-off for offline reliability). The daily seed and ghost are therefore per-device as well: "today's ghost" is today's best run on that device, and a QR challenge link works on any device because it carries the seed.
- The ghost Duel needs at least one completed run on today's daily course; until then the attract screen shows `NO GHOST YET — SET THE PACE`.
- The display mode requires a second window/tab on the same browser profile (same origin) to sync; a separate machine won't see it.
- Touch latency varies by device; the game uses `pointerdown` (not `click`) to keep response immediate.
- The headless PyCharm audit run could not attach a Python SDK, so three `PyInterpreterInspection` notes remain (environmental, not code).
- **Field data is an automated bench, not a human study (v1.3):** the numbers in [`FIELD_TEST.md`](FIELD_TEST.md) come from a scripted player driving real browser input events in headless Chromium on a container, plus the 500-run headless engine soak. They measure the app (frame pacing, event→engine latency, tap hit accounting, reliability/determinism) — they are **not** data from human booth visitors, which still needs a live booth pilot.
