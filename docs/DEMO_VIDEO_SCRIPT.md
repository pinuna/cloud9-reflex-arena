# Demo video — Cloud9 Reflex Arena v1.1 (2:38, 1080p30)

**Public YouTube URL (unlisted? no — Public):** https://youtu.be/FoC09jvZ1dA
**Title:** Cloud9 Reflex Arena — 60-Second Booth Mini-Game Demo (v1.1) | Daily Seed + Ghost Duel
**Channel:** pinuna (`@파이누나`) · published 2026-12-30 · 2:38 · Category: Gaming
**Files (in `work/cloud9-skys-the-limit/video/`):**

| File | What | Spec |
|---|---|---|
| `cloud9-reflex-arena-demo-master.mp4` | original master | 1920×1080 · 30 fps · H.264 High / AAC 192k 48 kHz stereo · 157.57 s · 19.4 MB · CRF 17 |
| `cloud9-reflex-arena-demo-youtube.mp4` | YouTube upload copy | 1920×1080 · 30 fps · 2-pass H.264 1060 kbps / AAC 96k · 157.57 s · **23.5 MB** (≤ 24 MB) |
| `thumbnail.png` | 1280×720 thumbnail artwork (not applied: custom thumbnails need phone verification on this channel; YouTube auto-picked the REACT “GO!” frame) | 1280×720 |
| `raw/desktop.webm`, `raw/display.webm`, `raw/mobile.webm` (+ `.json` event marks) | live-site Playwright recordings | 25 fps VP9 source, 1920×1080 / 390×844 |
| `record_demo.py`, `vo_lines.py`, `make_slides.py`, `build_video.py` | full reproducible build pipeline | Python 3 + Playwright + ffmpeg + PIL |
| `audio/` | 15 TTS voice-over cues (Charon) + original instrumental BGM (`bgm.mp3`, 161.8 s) | mp3 |
| `slides/` | title / end / PyCharm evidence / card stage / mobile stage (HTML→PNG with the game's fonts) | 1920×1080 |
| `audio_report.json` | measured loudness, cue timeline | — |

**Audio:** original English voice-over (TTS, single voice) + original instrumental BGM (generated for this video, no third-party audio).
Final mix measured **−14.07 LUFS integrated, −1.49 dBTP true peak, LRA 5.8** (BGM bed ≈ −21.9 dB under the voice's active RMS).
**Subtitles:** every narration line is burned in at the bottom (34 px, max 2–3 lines, box wider than text by 52 px); all 15 subtitle boxes and 6 chapter chips were checked programmatically to sit fully inside the 1920×1080 frame (0 clipped).

## What the video shows (all footage is the live v1.1 site, https://pinuna.github.io/cloud9-reflex-arena/)

| Time | Picture (live recording / slide) | Voice-over (English, also on-screen subtitle) |
|---|---|---|
| 0:00–0:05 | **Title card** — REFLEX ARENA · AIM. REACT. STEAL. · v1.1 | “Every esports booth has a line. This is what people play while they wait.” |
| 0:05–0:14 | **Attract screen** (daily row: `TODAY'S COURSE #2147487360 · GHOST NOVA · 8,652 TO BEAT`, top scores) — chapter chip `01 · DAILY SEED + GHOST DUEL` | “Every day deals one shared course: today's seed. Today's best run becomes your ghost — same targets, live score, live cursor.” |
| 0:14–0:19 | **Arcade initials keypad** — tap A, C, E → OK → tag field `ACE` · chip `02 · ARCADE INITIALS · TOUCH KEYPAD` | “Pick your initials on the touch keypad — no keyboard needed.” |
| 0:19–0:34 | **Auto-play attract demo** — after 5 s idle the AI bot plays today's course full-screen (`AUTO DEMO · AI BOT`) · chip `03 · AUTO-PLAY ATTRACT DEMO` | “Leave it idle, and an AI bot plays today's course live, so the booth never looks empty.” |
| 0:34–1:28 | **Live daily run — real-time, real mouse input** (ACE, seed 2147487360, ghost NOVA 8,652 in the HUD lane): FLICK 20 s → REACT 5 trials → STEAL 6 reps · chip `04 · LIVE RUN · FLICK → REACT → STEAL` | “Round one: FLICK. Snap to the targets. Fast hits and clean streaks stack up to a double multiplier — and the ghost is right there on your lane.” / “Round two: REACT. Hold, then strike the instant it flashes GO. Your score is literally eleven hundred minus your reaction time.” / “Round three: STEAL. Six reps, each faster and tighter. Strike inside the golden window — perfect timing is worth six hundred.” |
| 1:28–1:36 | **Result screen** — score **12,762 · ELITE**, `★ NEW BOOTH RECORD ★`, `VS GHOST NOVA 8,652 → GHOST BEATEN · +4,110 ★`, TODAY'S COURSE · chip `05 · RESULT · VS THE GHOST` | “Run complete. Twelve thousand seven hundred sixty-two — ELITE tier — and the ghost is beaten by over four thousand.” |
| 1:36–1:44 | **WATCH REPLAY** → ghost cursor replays FLICK → **SKIP TO END** → `REPLAY VERIFIED ✓ · 12,762` · chip `06 · INSTANT REPLAY · VERIFIED` | “Every run is an instant replay: one seed and a tiny input log, re-run by the same engine and verified. No video needed.” |
| 1:44–1:52 | **SHARE CARD modal** (the real card of the 12,762 run: QR, seed, TODAY'S COURSE) → cut to the card close-up stage | “Players leave with a QR skill card. Scan it, and the link carries the seed, the tag and the score — same course, same ghost.” |
| 1:52–2:02 | **Booth Display** (second monitor, 1920×1080): TOP CHALLENGERS · SCORE TO BEAT ACE 12,762 → live `NEW ENTRY · BOLT · 14,042` toast appears from another tab with zero network | “On the second monitor, a live local leaderboard over BroadcastChannel. No Wi-Fi, no server — and new scores pop in instantly.” |
| 2:02–2:17 | **Mobile 390×844** inside a phone frame: touch FLICK (ghost HUD `GHOST ACE` racing), STEAL with the thumb-zone STRIKE button, result **10,505 ELITE · 2,257 BEHIND THE GHOST** | “Same game on a phone: touch targets, a thumb-zone strike button, and full offline play as a PWA.” / “MOB posts ten thousand five hundred five — still chasing ACE's ghost.” |
| 2:17–2:29 | **JetBrains tooling slides** — PyCharm Community 2025.3 inspection report (979 → 289 → 381, 0 new actionable) and the three `.idea/runConfigurations` + 39/39 unit · 76/76 e2e · 0 console errors · 52.0 s run | “Built and inspected with PyCharm Community. Run configurations launch the booth server and both test suites: thirty-nine unit tests, seventy-six end-to-end checks, zero console errors.” |
| 2:29–2:38 | **End card** — logo, URL, source (MIT), category line | “Cloud9 Reflex Arena. Free, offline, no Wi-Fi needed. See if you can reach Sky's The Limit.” |

## YouTube description (as published)

> Cloud9 Reflex Arena — AIM. REACT. STEAL. A ~60-second booth mini-game for the Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 (Category 3: Event Mini Game).
>
> v1.1 adds:
> - Daily Seed + Ghost Duel: every day deals one shared course; today's #1 run becomes your ghost — same targets, same deterministic engine, live score, live cursor and a live delta meter.
> - QR take-home skill card: the 1080x1350 share card embeds a QR code of the play/verify link (?seed=...&tag=...&score=...), drawn on-device by a dependency-free QR encoder.
> - Auto-play attract demo: after 5 seconds idle an AI bot plays today's course full-screen, so the booth never looks empty.
> - Arcade 3-letter initials keypad: a touch-only player tag picker for kiosk tablets.
> - Built and inspected with PyCharm Community 2025.3: .idea run configurations, headless inspection audit (979 → 289 → 381 findings, 0 new actionable), 39 unit tests + 76 end-to-end checks, 0 console errors.
>
> Play free (no login, works offline as a PWA): https://pinuna.github.io/cloud9-reflex-arena/
> Source (MIT): https://github.com/pinuna/cloud9-reflex-arena
>
> Chapters: 0:00 Intro · 0:05 Daily Seed + Ghost Duel · 0:14 Arcade initials (touch keypad) · 0:19 Auto-play attract demo · 0:34 Live run: FLICK → REACT → STEAL (Ghost Duel) · 1:28 Result · VS the ghost · 1:36 Instant replay · REPLAY VERIFIED · 1:44 QR take-home skill card · 1:52 Booth Display · live local sync (no Wi-Fi) · 2:03 Mobile 390x844 · touch · offline · 2:17 JetBrains tooling · PyCharm Community · tests · 2:29 End card
>
> #Cloud9 #JetBrains #GameDev #Hackathon #WebGame #SkyTheLimit

*(Note: YouTube Studio shows a “one-time verification” hint because the channel has not done phone verification; the links are still in the description, and custom thumbnails are locked behind that verification.)*

## How it was produced (reproducible)

```bash
cd work/cloud9-skys-the-limit/video
python3 record_demo.py      # Playwright records the live v1.1 site: desktop 1920×1080, display 1920×1080, mobile 390×844
python3 vo_lines.py         # 15 English TTS voice-over cues (speech --voice Charon) + durations
music "...instrumental synthwave..." --out audio/bgm.mp3   # original instrumental bed (161.8 s)
python3 make_slides.py      # 1920×1080 title / end / PyCharm evidence / card / mobile stage slides (HTML→PNG)
python3 build_video.py      # trims + slow-mo (none needed except 0.85–1.4× holds), chapter chips, subtitles,
                            # VO placement, BGM bed, −14 LUFS loudness, master + 2-pass YouTube copy
```

- Recording calibration: each Playwright recording starts with a 0.24 s magenta flash; `build_video.py` reads the recorded `raw/*.json` wall-clock marks and aligns every cut to the flash’s exact frame.
- The run in the video is a **real-time, real-input playthrough** of the live site by the Playwright “skilled visitor” (51 s incl. the two round banners; 12,762 ELITE, 60 mouse/keyboard inputs). Its ghost (NOVA, 8,652) was produced by the script’s real bot playing the same daily seed and stored as a normal leaderboard entry with replay inputs.
- Quality checks run on the output: duration 157.57 s (≤ 180), 1920×1080 @ 30 fps H.264/AAC, YouTube copy 23.5 MB (≤ 24 MB), −14.07 LUFS / −1.49 dBTP audio, every subtitle/chip box inside the frame (0 clipped), brightness scan over all 158 seconds shows no black/blank frames except the intended 0.7 s fade-out, and frames across every section were reviewed at full resolution.
