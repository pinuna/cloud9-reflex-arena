# Demo video script — 3:00 max (target 2:45)

**Title:** Cloud9 Reflex Arena — the 60-second Cloud9 booth mini-game
**Format:** 1920×1080, screen capture of the live site (https://pinuna.github.io/cloud9-reflex-arena/) + short title cards.
**Audio:** original voice-over (or on-screen captions) + the game's own synthesized SFX. **No copyrighted music, no third-party footage/logos.** All on-screen art is our original artwork.
**Rule fit:** shows the project working end-to-end on the devices it was built for (desktop + phone), within 3 minutes, public on YouTube.

## Pre-record checklist

- [ ] Fresh browser profile / clear `localStorage` so the leaderboard starts clean (or keep 2 old entries for a nicer board — do not fake them; play them).
- [ ] Window at 1440×900, browser zoom 100%. Second monitor window open at `?display=1` (1920×1080) for the booth-display shot.
- [ ] Do one warm-up playthrough so the service worker is installed and fonts are cached.
- [ ] Screen recorder at 60 fps, 1080p; mic check; record game SFX (system audio) at a modest level.
- [ ] Have `docs/screenshots/16-pycharm-inspection-report.png` and the PyCharm inspection output folder ready to show for 5 seconds.

## Shot list & narration

| Time | Picture (what we see) | Voice-over / caption |
|---|---|---|
| 0:00–0:08 | **Title card**: REFLEX ARENA logo mark, "AIM. REACT. STEAL." — then cut to full-screen attract screen (`01-attract-desktop.png` view). | "Every booth has a line. Cloud9 Reflex Arena is what people play while they wait — and what decides who comes back to beat the board." |
| 0:08–0:22 | **Attract screen** slow pan / hover: title, three mode cards (FLICK / REACT / STEAL), player-tag field, top-scores card. Cursor types `ACE`. | "One run takes about 55 seconds and tests three skills every competitive gamer gets: flick aim, reaction speed and timing precision. No tutorial — one hint line and you're playing." |
| 0:22–0:32 | Click **START RUN ▸**; FLICK starts. Cut in real time: first target pops, hit, streak multiplier climbs, fast multi-hit streak, a miss click (red −30), round banner "ROUND 02 / REACT". | "Round one, FLICK. Click the targets — faster hits score more and a clean streak stacks up to a ×2 multiplier. Twenty seconds on the clock." |
| 0:32–0:50 | REACT: "HOLD…" pulsing rings → **GO!** flash → immediate click → "188 ms · +912 PTS". One deliberate false start? optional (cuts time) — show a second trial, then the transition banner to STEAL. | "Round two, REACT. Hold… and strike the instant it flashes GO. Jump the gun and that trial is worth zero. Your score is literally your reaction time — 1100 minus milliseconds." |
| 0:50–1:12 | STEAL: core orb draining, golden window approaching, strike → "GOOD +434" / "PERFECT +582". Show the gauge getting faster and the window narrowing across reps (fast-forward between reps with a 2-second cross-cut if needed to stay honest about timing — caption "6 reps, real time"). | "Round three, STEAL. Strike the core when its gauge hits the golden window. Every rep drains faster and the window gets tighter. Perfect centre timing is worth 600." |
| 1:12–1:25 | **Result screen** (`03-result-desktop.png`): score counts up to 13,406, tier **ELITE**, "NEW BOOTH RECORD", per-mode breakdown cards, rank "#1 ON THE BOARD · #1 TODAY". | "That's a run: 13,406 points, ELITE tier — 400 points short of the Sky's The Limit tier. The breakdown shows exactly where the run was won or lost." |
| 1:25–1:40 | Click **▶ WATCH REPLAY**: replay modal shows the ghost cursor replaying the FLICK hits; hover the controls; click **SKIP TO END ⏭** → overlay **REPLAY VERIFIED ✓ · 13,406**. | "Every run is an instant replay. We only store a seed and a tiny input log — the deterministic engine replays the run exactly and verifies the score on the board, no video needed." |
| 1:40–1:55 | Back on result: click **SHARE CARD** → 1080×1350 card preview (tier, score, stats, tag, URL) → click **DOWNLOAD PNG**. Flip to the downloaded card image. | "Players leave with a share card — generated on the device, no external images, ready for a story or a post." |
| 1:55–2:15 | **Leaderboard** screen (`07-board-desktop.png`): ALL-TIME / TODAY tabs, replay button on a row. Then cut to the **second monitor — Booth Display mode**, showing Top Challengers and the big "SCORE TO BEAT: ACE 13,406". Play a short second run in another window (or show the toast triggering live) → display flashes "NEW ENTRY · …" with the new score moving up the list. | "At the booth, the board is local: it's stored on the device and works with no Wi-Fi. The second monitor runs the booth display, and new scores appear live across windows without a network." |
| 2:15–2:30 | Split screen: **phone** (390×844) playing with touch taps (FLICK hit, REACT, STEAL), then the phone result screen. Back to desktop **SETTINGS** modal: reduced motion toggle, **EXPORT CSV** download, fullscreen, booth display. | "It runs the same on a phone with touch, respects reduced motion, and gives operators a settings panel: fullscreen, sound, export all results as CSV, reset the board behind a confirm." |
| 2:30–2:48 | Cut to **PyCharm Community 2025.3** report screenshot (`16-pycharm-inspection-report.png`): before 979 → after cleanup 289 findings table, then the `.idea/` folder in the repo. Then a fast shot of the repo page: README, 29 unit tests, 45 e2e checks. | "Built and reviewed with PyCharm Community 2025.3 — its inspections flagged unused symbols, CSS hygiene and test-script issues before shipping, and the repo carries that evidence. Twenty-nine unit tests, forty-five end-to-end checks, zero console errors." |
| 2:48–3:00 | **End card**: REFLEX ARENA mark, "AIM. REACT. STEAL.", URL `pinuna.github.io/cloud9-reflex-arena`, "Cloud9 × JetBrains: Sky's The Limit Hackathon 2026 — Category 3: Event Mini Game". | "Cloud9 Reflex Arena. Play it free, no Wi-Fi needed — and see if you can reach Sky's The Limit." |

## Recording tips

- Record the gameplay run in one take (real time). If the run needs trimming, cut between rounds at the transition banners, not inside a round.
- Keep the mouse cursor visible for clicks; the game's ghost cursor only appears in the replay.
- When showing the booth display live update: open the display window first (`BOOTH DISPLAY MODE →` in the attract footer), then play a short second run in the main window. The display shows the "NEW ENTRY · TAG · SCORE" toast for ~3.6 s — time the cut accordingly.
- For the offline point, you can optionally enable airplane mode / DevTools → Network → Offline after the first load and reload the page to show it still works (service worker).
- Upload to YouTube as **Public** (required by the rules) with the title and description containing the live URL.

## Description text for the YouTube page

> Cloud9 Reflex Arena is a ~60-second booth mini-game for the Cloud9 × JetBrains: Sky's The Limit Hackathon 2026 (Category 3: Event Mini Game). AIM. REACT. STEAL. — three pro-gamer micro-skills, instant deterministic replays, a local live leaderboard and booth display (no Wi-Fi needed), a share card, and offline PWA support. Built and inspected with PyCharm Community 2025.3.
> Play free: https://pinuna.github.io/cloud9-reflex-arena/
> Source: https://github.com/pinuna/cloud9-reflex-arena (MIT)
> 0:00 The booth problem · 0:22 FLICK · 0:32 REACT · 0:50 STEAL · 1:12 Result · 1:25 Replay · 1:40 Share card · 1:55 Booth display · 2:15 Mobile + operator settings · 2:30 Built with PyCharm
