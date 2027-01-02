# FIELD_TEST — measured booth telemetry (v1.3, 2027-01-01)

**What this is.** Objective, on-device measurements of Cloud9 Reflex Arena v1.3
taken while the game runs: frame pacing, input latency, pointer tap hit rate,
and a 500-run replay-verified soak test. Everything below was measured in the
browser by the app's own telemetry module (`js/telemetry.js`) and collected by
`tests/bench.py` against the live site.

**What this is not — honest scope.** The player is the **scripted "skilled
visitor"** from `tests/e2e.py` driving real browser input events (mouse /
keyboard / synthetic touch) in **headless Chromium 161** on a 4-core Linux
container (4 GB device memory, software rendering). These are **automated
bench numbers, not data from human booth visitors**. A live booth pilot with
real people is still the next step; this bench is the repeatable evidence that
the game itself holds its frame rate, responds immediately, and never
produces a wrong or unreplayable score.

- Target: `https://pinuna.github.io/cloud9-reflex-arena` · version **1.3.0**
- When: 2027-01-01 13:54–13:56 KST
- Raw data: [`docs/evidence/bench-telemetry.json`](evidence/bench-telemetry.json)

## How each number is measured

| Metric | Definition (in `js/telemetry.js`, sampled on every real run) |
|---|---|
| **FPS AVG** | `1000 / mean(Δ requestAnimationFrame)` over the live game loop (intervals ≥ 1000 ms — background tab / pause — are excluded). |
| **FPS P1** | Worst 1 % of frames: `1000 / p99(Δ)` — the frame rate a player would feel in the slowest moments. |
| **worst / jank** | Longest single frame (ms) and the share of frames slower than 25 ms (a missed 60 fps frame plus margin). |
| **INPUT p95** | Browser input event `timeStamp` → the moment `ArenaEngine.input()` has processed it (`performance.now()`), p50 / p95 / max. This is event-to-engine latency inside the page, not display scan-out. |
| **TAP HIT** | Pointer taps on FLICK targets and STEAL strikes that scored vs missed (empty click / missed window). Keyboard (SPACE) inputs are not counted as taps. |
| **SOAK** | Settings → *Booth soak test* → `RUN SOAK TEST`: 500 consecutive full bot runs through the real `ArenaEngine`, rotating 4 skill profiles (clean, casual with empty clicks, regular, elite). Every run is replayed from its recorded input log on a fresh engine and the final score must match. |

## 1) Live run per booth form factor (one instrumented run each)

| Bench | Viewport | Input | Score (tier) | Run | Frames | FPS avg | FPS p1 | Worst frame | Jank >25 ms | Input samples | Input p50 / p95 / max | Tap hit |
|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|---|
| **Desktop** | 1440×900 · DSF 1 | mouse + keyboard | 12,769 (ELITE) | 51.4 s | 3,134 | **60.0** | **59.5** | 16.8 ms | 0 % | 66 | 0.4 / **0.6** / 1.0 ms | **93.4 %** (57/61)* |
| **16:9 TV** | 1920×1080 · DSF 1 (`?tv=1`) | mouse + keyboard | 13,510 (ELITE) | 51.4 s | 3,133 | **60.0** | **59.5** | 33.3 ms | 0 % | 62 | 0.4 / **0.5** / 7.0 ms | **100 %** (57/57) |
| **Phone (touch)** | 390×844 · DSF 2 | touch taps | 11,704 (ELITE) | 52.2 s | 3,184 | **60.0** | **59.5** | 33.3 ms | 0 % | 58 | 32.2 / **33.1** / 36.2 ms | **100 %** (53/53) |

\* The desktop bench deliberately adds **4 empty clicks** during FLICK (away
from the target). The engine recorded `flickMissClicks: 4` and the telemetry
line dropped from 100 % to **57 hits / 61 taps = 93.4 %** — the hit-rate metric
really counts misses rather than reporting a fixed number.

**What the numbers show**

- **Frame pacing holds at a locked 60 fps in all three booth layouts.** Average
  60.0 fps, worst-1 % 59.5 fps, and **zero frames over 25 ms** in every run —
  including the 1920×1080 TV layout (908 px arena).
- **Mouse/keyboard input is processed in well under a millisecond** from the
  browser's event timestamp to the engine (p95 0.5–0.6 ms, max 1–7 ms).
- **Synthetic touch taps read ~33 ms event→engine in headless Chromium.** The
  timestamp precedes Chromium's touch-tap disambiguation of the synthetic CDP
  touch sequence; it is reported as measured, and real tablet/phone hardware
  will differ. It does not change gameplay (the game reads `pointerdown`, not
  `click`, so scoring is immediate).
- **Tap hit accounting is verified end-to-end**: 57/61 with 4 deliberate
  misses on desktop, 57/57 and 53/53 for clean scripted runs.

## 2) Built-in 500-run soak test (identical on every viewport)

| Metric | Value |
|---|---:|
| Runs requested / completed | **500 / 500** |
| Replays matching the live run's score | **500 / 500** (0 mismatches) |
| Errors (exceptions, non-completing runs) | **0** |
| Engine steps simulated | 1,651,936 (≈ 3,304 frames of 16 ms per run) |
| Recorded inputs replayed | 24,844 |
| Wall time · per run | **65–73 ms** · 0.13–0.15 ms/run |
| Score range · average | 6,078 – 14,476 · mean **10,778** |
| Tier spread | B 124 · A 113 · S 184 · S+ 79 |
| Result on screen | `SOAK PASS · 500/500 RUNS COMPLETED · 500/500 REPLAYS MATCH · 0 ERRORS · 0.14 ms/RUN · SCORE 6078–14476 (AVG 10778)` |

The soak is headless (engine only, no rendering), so 500 runs finish in a
fraction of a second — staff can run it between visitors from the Settings
panel, and the last report is kept in `localStorage` (`cra.soak.v1`).

## 3) End-to-end booth test on the same live build (for reference)

| Flow | Result |
|---|---|
| `tests/e2e.py --url https://pinuna.github.io/cloud9-reflex-arena/` (v1.3) | **113 / 113 checks, 0 page/console errors** (`tests/e2e-report.json`) |
| Desktop run (real mouse + keyboard) | 13,521 (ELITE) · 51.6 s · 60 inputs · telemetry `60 FPS AVG · 59.5 FPS P1 · INPUT 0.6 ms p95 · TAP HIT 100% (55/55)` |
| Mobile run (real touch taps) | 10,946 (ELITE) · 53.2 s · 50 inputs |
| v1.2 flows (TV mode, 2P Hotseat) + v1.1 flows (daily seed, ghost, QR, auto-demo) + v1.3 flow (soak) | all pass |

## 4) Reproduce

```bash
# per-viewport instrumented bench (writes docs/evidence/bench-telemetry.json)
python3 tests/bench.py --url https://pinuna.github.io/cloud9-reflex-arena/

# full e2e suite incl. the v1.3 telemetry + soak checks
python3 tests/e2e.py --url https://pinuna.github.io/cloud9-reflex-arena/ --flows desktop,mobile,v11,v12,v13

# in the app: Settings → Booth soak test → RUN SOAK TEST
# or from the console: window.__CRA__.runSoak({ runs: 500 })
```

## 5) Limits

- Scripted player, not people: no human reaction-time distribution, retry rate
  or queue throughput is claimed here.
- Headless Chromium on a desktop-class container; no physical booth monitor,
  tablet, or GPU variety was tested — those are the next field measurements.
- Input latency stops at the engine (event timestamp → processed input); it
  does not include display scan-out / photon latency.
- The 500-run soak exercises the engine and replay verification headlessly,
  not the renderer; the three rendered runs above are the rendering evidence.

## 6) v1.4 add-on — verified board, booth stats and offline boot (2027-01-02)

Measured live on the v1.4.0 build (`https://pinuna.github.io/cloud9-reflex-arena`,
2027-01-02 13:52–13:59 KST, `tests/e2e-report.json` merged from
`docs/evidence/e2e-live-v14-part{1..4}.json`):

| Check | Live result |
|---|---|
| Board integrity (load-time re-simulation of saved runs) | `BOARD VERIFIED · 1/1 REPLAYS MATCH · 0 TAMPERED` · 1 run re-simulated in **0.5 ms** (v1.4 flow) |
| Tamper detection | stored score edited +5,000 in `localStorage` → reload → `tampered 1` · replay **13,406** vs stored **18,406** → hidden from the board (`BOARD CHECK · 0/1 REPLAYS MATCH · 1 TAMPERED HIDDEN`), display `0/1 VERIFIED` |
| Colour-blind palette | `?cb=1` / Settings toggle → renderer palette `cb` (Okabe–Ito: `#56B4E9` / `#E69F00` / `#D55E00`, cues on); one full run in it: **13,406** (S), 62 inputs |
| Booth stats (operator panel) | `TODAY · 1 RUN · 1 PLAYER · AVG 13,406 · BEST 13,406 (S) · 1 RUNS/PLAYER · ~4/HR` |
| Offline boot | service worker active + controlling → `set_offline(True)` → reload → **v1.4.0 attract screen from cache** (`navigator.onLine === false`) |
| Full live e2e (v1.4) | **132/132 checks, 0 page errors** — desktop ACE 13,529 (ELITE) 51.6 s · mobile MOB1 10,476 (PRO) 53.6 s · P1 13,434 vs P2 13,329 · soak 500/500 |

Limits unchanged: these are automated checks in headless Chromium (plus synthetic
touch for mobile), not human booth visitors. The offline check covers the app
shell booting from the cache in one Chromium session; physical tablets and
guest Wi-Fi remain the next field measurement.
