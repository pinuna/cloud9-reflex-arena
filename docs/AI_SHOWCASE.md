# Best AI-Powered Workflow Story — Cloud9 Reflex Arena

*Optional bonus entry. Honest account of how AI and JetBrains tooling were used to build this project.*

## TL;DR

A single AI coding session took Cloud9 Reflex Arena from an empty folder to a deployed, tested booth mini-game — then a v1.1 session added the Daily Seed + Ghost Duel, the QR take-home share card, the attract auto-play demo and the arcade initials keypad. A short v1.2 session then added the **2P Hotseat duel** and the **16:9 TV booth layout**, again written, tested in a real browser (1920×1080 context) and deployed in one pass. A v1.3 session added **in-run booth telemetry** (frame pacing, event→engine input latency, pointer tap hit rate) and a **built-in 500-run replay-verified soak test**, with a per-form-factor bench (`tests/bench.py`). The loop that made it fast was: **AI writes → real browser tests run → PyCharm Community 2025.3 inspects → fix what the report proves is wrong → re-run everything.**

## What was built with AI

- **One session, full stack of the game**: deterministic engine (`js/engine.js`), canvas renderer with particles/shake/floats (`js/renderer.js`), WebAudio sound design (`js/audio.js`), local-first leaderboard + cross-tab booth display (`js/leaderboard.js`, `js/app.js`), share-card generator (`js/sharecard.js`), service worker + PWA manifest, responsive CSS, 30 unit tests, scripted bot calibration harness, and a 56-check Playwright end-to-end suite (all grown since: 42 unit / 99 e2e in v1.2) — roughly 5,700 lines of hand-checked code and docs in the first session, no framework and no build step.
- **Design & scoring by simulation, not guesswork**: the AI wrote scripted players with different skill levels, ran 24 seeded runs per profile through the real engine, and re-balanced FLICK scoring after the data showed it dominating 57% of a pro-level run. Tier thresholds were anchored to the resulting distributions.
- **Assets generated in the workflow**: OG image, PWA icons, share card and the game's own artwork/copy were produced from code/SVG/canvas — no stock art, no copyrighted audio.
- **v1.1 built in the same AI-assisted loop**: a dependency-free **QR Code generator** (`js/qr.js`, ISO/IEC 18004 byte mode, Reed–Solomon, mask scoring) verified by decoding the rendered card with OpenCV; the **Daily Seed + Ghost Duel** runtime (`js/daily.js`, `js/ghost.js`) that replays today's #1 run through the same deterministic engine; an **AI auto-play bot** for the attract screen (`js/demo.js`); the on-screen 3-letter initials keypad; and nine new unit tests plus twenty new end-to-end checks (39 unit / 76 e2e in total).
- **v1.2 built the same way**: **2P Hotseat** (`js/hotseat.js` verdict/tag rules + the hand-off state in the result screen, reusing the `GhostRunner` so player 1's run *is* player 2's ghost on the same seed) and **16:9 TV mode** (`?tv=1` / settings toggle, `body.tv-mode` CSS for a 1920×1080 booth monitor); three new unit tests and a 23-check e2e flow at 1920×1080 (42 unit / 99 e2e in total, all passing against the live site).
- **v1.3 built the same way**: `js/telemetry.js` (pure frame/latency/hit-rate summaries + the soak runner reusing the real engine and `LiveBot`), the result-screen telemetry line, the operator-panel soak button with a persisted report, five new unit tests, a 10-check v1.3 e2e flow and four live telemetry checks (47 unit / 113 e2e in total), plus the `tests/bench.py` measurement script that produced [`FIELD_TEST.md`](FIELD_TEST.md).

## Where the JetBrains IDE came in

The **JetBrains tool used was PyCharm Community 2025.3** (free, Apache-2.0; the hackathon's paid codes were out of supply). Its role was the **static-analysis gate**:

1. The repo carries the PyCharm project model in `.idea/` (module, VCS mapping, inspection profile) and the CLI form of the profile in `tools/pycharm/audit-profile.xml`.
2. PyCharm's headless inspection (`bin/pycharm.sh inspect …`) ran over HTML, CSS, ES-module JavaScript and the Python test tooling. Pass 1 returned **979 findings** across 24 inspections.
3. The AI read the XML reports, fixed the real problems — unused symbols and imports, redundant assignments, trailing returns, CSS unit/font-size hygiene, a missing `img src`, three Python lint issues in the e2e script, duplicated PRNG and duplicated bot code — and re-ran the audit until only explained non-issues remained (**289** findings in the final fresh-index run; 843 → 200 on the audit-profile inspections).

PyCharm's report caught things the tests could not (they don't fail on dead code or messy CSS) and turned "it works" into "it's clean". Evidence: [`docs/JETBRAINS_EVIDENCE.md`](JETBRAINS_EVIDENCE.md), [`docs/evidence/pycharm/summary.json`](evidence/pycharm/summary.json), [`docs/screenshots/16-pycharm-inspection-report.png`](screenshots/16-pycharm-inspection-report.png).

## What a human/agent team can copy

- **Make the engine deterministic first.** Seeded PRNG + quantised input log gave instant replays, a board-integrity check, and tests that can simulate whole runs in milliseconds without a browser.
- **Automate real input, not mocked clicks.** The e2e suite reads the live engine state and plays with real `page.mouse.click`, `keyboard.press('Space')` and `touchscreen.tap` — it caught layout overlaps (result score vs. cards) and overlay-timing issues that unit tests never would.
- **Screenshot every state.** The same Playwright run produces the README gallery, the share card PNG, and regression checks (no horizontal overflow on 390 px and 1440 px).
- **Close the loop with the IDE's own analysis.** Treating PyCharm's inspection export as another test suite (expected: zero actionable findings) keeps the codebase tight while keeping the pace of an AI-driven build.

## What we did **not** use (so we don't overclaim)

- No **Junie**, no **JetBrains Air**, no WebStorm/Rider and no paid JetBrains license were used in this build, so they are not claimed. That is not a cost statement: **Junie Lite is free for every JetBrains account** and **WebStorm/Rider are free for non-commercial use** — this build ran in an offline headless container that already had PyCharm Community installed, so it stayed with PyCharm Community (the JetBrains IDE) plus the AI coding assistant. The bonus story relies on that.
- No AI-generated video/audio assets were needed for the game (share card and sound are generated by code). The demo video is a real Playwright screen recording of the live v1.1 app, with an original TTS voice-over and an original synthesized music bed.

## Numbers

| Metric | Value |
|---|---:|
| Source code + tests + docs | ~7,700 lines across 26 source/test files (no dependencies, no build) |
| Unit tests | 47 / 47 pass |
| End-to-end booth checks | 113 / 113 pass, 0 console errors |
| Booth bench (v1.3, live site) | 60.0 fps avg / 59.5 fps p1 / 0 % jank on desktop, TV and mobile · soak 500/500 replay-verified · 0 errors |
| PyCharm findings: first pass → v1.0.1 final → v1.1 final | 979 → 289 → 381 (all remaining explained; v1.1 added 0 actionable; v1.3: 0 findings in `js/telemetry.js`) |
| Real-actionable PyCharm findings fixed | 10 inspection categories (see TOOLING.md) |
| Playtested run length | 51.6 s desktop, 53.6 s mobile, TV 1920×1080 arena 908 px (v1.2 live e2e) |
