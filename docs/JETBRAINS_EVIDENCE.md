# JetBrains usage evidence — PyCharm Community 2025.3

This file records exactly how a JetBrains tool was obtained, run and used to review **Cloud9 Reflex Arena**, with raw evidence committed to the repository.

## 1. Tool & license

| Item | Value |
|---|---|
| Product | **PyCharm Community Edition** (`productCode: PY`, name `PyCharm`) |
| Version / build | **2025.3** · Build **#PY-253.28294.336** (release date 2025-12-08) |
| Runtime | JetBrains Runtime **21.0.8+9-1163.69-jcef** (OpenJDK 21) |
| Obtained from | official JetBrains download `https://download.jetbrains.com/python/pycharm-2025.3.tar.gz` (verified `product-info.json` in the install: `version 2025.3`, `buildNumber 253.28294.336`) |
| License / cost | JetBrains **Community edition — free & open source (Apache 2.0)**, no license key, no trial, no payment, no card. The hackathon's All Products Pack / AI Ultimate codes were out of supply as of 2026-12-29 (Official Rules), so the Community IDE was used. |
| Where | Linux x64 headless container, run with `-Djava.awt.headless=true` (reduced-heap vmoptions in [`docs/evidence/pycharm/headless-vmoptions.txt`](evidence/pycharm/headless-vmoptions.txt)) |

## 2. Project configuration committed as supporting evidence

The rules encourage committing `.idea` / `.junie` / `.air` folders. This repository includes:

```
.idea/
  .gitignore                      shelf/ and workspace.xml ignored
  misc.xml                        project root manager
  modules.xml                     module registration
  vcs.xml                         Git mapping for $PROJECT_DIR$
  inspectionProfiles/
    Project_Default.xml           the inspection profile (18 code-quality inspections enabled)
  runConfigurations/              (v1.1) shared Python run configurations
    Serve_booth_localhost_8000.xml        tools/serve.py 8000
    E2E_booth_test_local.xml              tests/e2e.py (local server)
    E2E_booth_test_live_pages.xml         tests/e2e.py --url https://pinuna.github.io/cloud9-reflex-arena/
cloud9-reflex-arena.iml           module root (+ tests as test source, .git excluded)
tools/pycharm/audit-profile.xml   the same profile in CLI `inspect` format
```

Free-option note (v1.1): PyCharm Community was the only JetBrains tool run in this build. **Junie Lite is free for every JetBrains account** (JetBrains Air / Junie CLI) and **WebStorm and Rider are free for non-commercial use** — that was not possible to exercise in the offline headless container, so no Junie/Air/WebStorm/Rider usage is claimed (see [`TOOLING.md`](TOOLING.md)).

## 3. Commands run

```bash
# 1st pass — PyCharm's built-in default profile (all bundled inspections)
$PYCHARM_HOME/bin/pycharm.sh inspect \
    /workspace/work/cloud9-skys-the-limit \
    /workspace/.tools/pycharm/profile.xml \        # (path did not exist → log: "Using default project profile")
    /workspace/tmp/pc_out_before

# 2nd pass — project audit profile, after the first cleanup round
$PYCHARM_HOME/bin/pycharm.sh inspect \
    /workspace/work/cloud9-skys-the-limit \
    /workspace/work/cloud9-skys-the-limit/tools/pycharm/audit-profile.xml \
    /workspace/tmp/pc_out_after

# 3rd pass — final audit after the last fixes, with PyCharm's index cache cleared
rm -rf /workspace/.tools/pycharm/system
$PYCHARM_HOME/bin/pycharm.sh inspect \
    /workspace/work/cloud9-skys-the-limit \
    /workspace/work/cloud9-skys-the-limit/tools/pycharm/audit-profile.xml \
    /workspace/tmp/pc_out_final
```

Each run exited with code **0** after ~95–140 s and wrote one XML report per inspection plus `.descriptions.xml`. The IDE log showed `Using default project profile` / the project profile, `exit dumb mode [cloud9-skys-the-limit]`, and the result writer (`InspectionsResultUtil - PyCharm 2025.3 Build #PY-253.28294.336, JDK: 21.0.8 …`).

## 4. Results

Run 1 used PyCharm's built-in default profile (which also includes spell-check style rules and duplicate-code detection). Runs 2–3 used the project audit profile ([`tools/pycharm/audit-profile.xml`](../tools/pycharm/audit-profile.xml): 18 code-quality inspections; spell-check/style rules disabled), so compare per-row:

| Inspection | Run 1 · before (built-in default profile) | Run 2 · after first cleanup (audit profile) | Run 3 · final (audit profile, fresh index) |
|---|---:|---:|---:|
| `CssInvalidPropertyValue` | 2 | 2 | 2 |
| `CssNoGenericFontName` | 83 | 83 | 83 |
| `CssNonIntegerLengthInPixels` | 4 | 0 | 0 |
| `CssRedundantUnit` | 1 | 0 | 0 |
| `CssUnusedSymbol` | 37 | 36 | 36 |
| `DuplicatedCode` | 6 | 0* | 0* |
| `ES6UnusedImports` | 11 | 5 | 0 |
| `GrazieStyle` | 10 | 0* | 0* |
| `HtmlUnknownAttribute` | 1 | 1 | 1 |
| `JSCheckFunctionSignatures` | 8 | 8 | 13 |
| `JSUnresolvedReference` | 741 | 762 | 131 |
| `JSUnusedAssignment` | 4 | 1 | 0 |
| `JSUnusedGlobalSymbols` | 20 | 19 | 19 |
| `JSUnusedLocalSymbols` | 4 | 0 | 0 |
| `JSValidateTypes` | 0 | 0 | 1 |
| `JSVoidFunctionReturnValueUsed` | 1 | 1 | 0 |
| `PyInterpreterInspection` | 0 | 3 | 3 |
| `PyTypeCheckerInspection` | 0 | 1 | 0 |
| `PyUnboundLocalVariableInspection` | 1 | 0 | 0 |
| `PyUnresolvedReferencesInspection` | 4 | 0 | 0 |
| `PyUnusedImportsInspection` | 1 | 0 | 0 |
| `PyUnusedLocalInspection` | 1 | 0 | 0 |
| `RequiredAttributes` | 1 | 0 | 0 |
| `SpellCheckingInspection` | 35 | 0* | 0* |
| `UnnecessaryLocalVariableJS` | 1 | 0 | 0 |
| `UnnecessaryReturnJS` | 2 | 0 | 0 |
| **Total reported** | **979** | **922** | **289** | **381 (v1.1)** |

\* `DuplicatedCode`, `SpellCheckingInspection` and `GrazieStyle` are not part of the audit profile, so runs 2–3 do not report them. (The real duplicate-code items were still fixed — see below.)

**v1.1 re-audit (run 4, 2026-12-30 21:17 KST):** after adding `js/qr.js`, `js/daily.js`, `js/ghost.js`, `js/demo.js`, the ghost-duel HUD, initials keypad and auto-play demo, the same command reports **381 findings and 0 new actionable items**:

| Inspection | v1.0.1 final | v1.1 final | Why it changed |
|---|---:|---:|---|
| `CssNoGenericFontName` | 83 | 166 | new CSS rules set `font-family` through the existing `var(--font-*)` custom properties; the analyser cannot follow `var()` (same false positive) |
| `JSUnresolvedReference` | 131 | 141 | new runtime-built `els.*` lookup fields (`els.demo_canvas`, `els.initials_grid`, …) and the same `webkitAudioContext` |
| `CssUnusedSymbol` | 36 | 36 | unchanged (JS-template selectors) |
| `JSUnusedGlobalSymbols` / `JSCheckFunctionSignatures` / `PyInterpreterInspection` | 19 / 13 / 3 | 19 / 13 / 3 | unchanged |
| `CssInvalidPropertyValue` / `HtmlUnknownAttribute` | 2 / 1 | 2 / 1 | unchanged false positives |
| `JSUnusedLocalSymbols`, `ES6UnusedImports`, `JSUnusedAssignment`, all Python lint | 0 | **0** | no new dead code |
| **Total** | **289** | **381** | all of the delta is the two false-positive classes above |

Raw XML: [`docs/evidence/pycharm/final-v11/`](evidence/pycharm/final-v11). The rendered report screenshot (`docs/screenshots/16-pycharm-inspection-report.png`) shows all four runs side by side.

**v1.3 re-audit (run 5, 2027-01-01 14:00 KST):** the same `inspect` command was run again on the v1.3 tree (new `js/telemetry.js`, `tests/bench.py`, result telemetry line, soak panel). Raw XML: [`docs/evidence/pycharm/final-v13/`](evidence/pycharm/final-v13).

| File / class | v1.3 result |
|---|---|
| `js/telemetry.js` (new module) | **0 findings** of any kind |
| `tests/bench.py` (new bench script) | 0 code findings — only a Grazie spelling suggestion on "tv" and the environmental `PyInterpreterInspection` (no Python SDK registered in the headless setup) |
| `js/app.js` additions | no new findings beyond the known `JSUnresolvedReference` class for runtime-built `els.*` fields; one `JSObjectNullOrUndefined` note (`ghostEntry is possibly null`) on the pre-existing v1.1 ghost-HUD line 377, which is guarded by `if (state.ghost)` (the ghost object only exists when `ghostEntry` is set) |
| `tests/unit.js` / `tests/e2e.py` additions | the same `JSCheckFunctionSignatures` test-double notes as v1.1, and the pre-existing `cv2`/`np` optional-import note in the OpenCV QR check |

The v1.3 run also scanned the workspace's uncommitted `video/` tooling and Markdown docs (not part of the repository), so its raw total includes those files (Grazie, Markdown, HTML-required-tag and `video/*.py` lint notes) and is **not directly comparable** to the 381-finding v1.1 repository-only count. On the committed game code, the actionable-finding count stays at **0**.

**Like-for-like on the 18 audit-profile inspections:** 843 findings before → 200 after (plus 89 findings from three default-enabled CSS/Python inspections that the profile did not switch off: `CssNoGenericFontName` 83, `CssInvalidPropertyValue` 2, `PyInterpreterInspection` 3, `JSValidateTypes` 1 = 289 total).

> Note: the drop of `JSUnresolvedReference` from 741/762 to 131 happened when the index cache was cleared and PyCharm re-associated its bundled JavaScript libraries on a fresh project scan — the remaining 131 are dynamic `els.*` property names and `webkitAudioContext` that static analysis cannot infer (explained below). The JS/HTML/CSS/Python code was unchanged between run 2 and the fresh-index run except for the final cleanup items listed below.

### Findings that were fixed because of the PyCharm report

| Inspection | Finding (before) | Fix |
|---|---|---|
| `JSUnusedLocalSymbols` (4→0) | unused `near()` in `tests/unit.js`; unused `PALETTE` in `js/renderer.js`; unused `tierColor()` and unused `summary` destructure in `js/app.js` | removed |
| `ES6UnusedImports` (11→0) | `STEAL`, `TRANSITION`, `TIERS` still imported after refactors in `js/app.js`, `js/renderer.js`, `tests/unit.js` | imports trimmed |
| `JSUnusedAssignment` (4→0) | redundant initialisers in `js/rng.js` and `js/app.js` | removed |
| `UnnecessaryLocalVariableJS` (1→0), `UnnecessaryReturnJS` (2→0) | one-use `const a` in star loop (`renderer.js`); trailing `return;` in `engine.js` | inlined / removed |
| `CssRedundantUnit` (1→0), `CssNonIntegerLengthInPixels` (4→0) | `width: 0%`; `13.5px`, `12.5px`, `9.5px` | `width: 0`; `14px`, `13px`, `10px` |
| `RequiredAttributes` (1→0) | `<img id="share-preview">` lacked `src` | transparent placeholder `src` added |
| `PyUnusedImportsInspection`, `PyUnusedLocalInspection`, `PyUnboundLocalVariableInspection` (3→0) | `import os`, unused `ok`, `st` possibly unbound in `tests/e2e.py` | cleaned; `st = None` before the loop |
| `PyTypeCheckerInspection` (1→0) | context-manager warning on `tools/serve.py` | explicit `try/finally` with `server_close()` |
| `JSVoidFunctionReturnValueUsed` (1→0) | flagged on `navigator.serviceWorker.register(...)` | warning disappeared on the fresh-index run (the bundled Service Worker lib types the return value correctly) |
| `DuplicatedCode` (6, run 1) | renderer had its own copy of mulberry32; `unit.js` and `simulate.js` duplicated the scripted bot | `renderer.js` imports `mulberry32` from `rng.js`; bots moved to `tests/bot.js` |
| `JSValidateTypes` (1) | `osc.type = type` (string → `OscillatorType`) | JSDoc typed `type?: OscillatorType` in `js/audio.js` |

### Remaining findings in the final run — all analysed, non-blocking

| Finding | Count | Explanation |
|---|---:|---|
| `JSUnresolvedReference` | 141 | `els.arena_overlay`, `els.replay_pause`, … are properties of a lookup table populated at runtime from an id list; PyCharm's static analyser only knows the empty object literal. Plus `webkitAudioContext` prefix fallback. Covered by tests (`39 unit`, `76 e2e checks`). |
| `CssNoGenericFontName` | 166 | generic family is inside CSS custom properties (`--font-display: … sans-serif`); static analysis cannot follow `var()` |
| `CssUnusedSymbol` | 36 | classes applied from JS template strings (`mini-row`, `board-row`, `d-row`, `callout`, …) |
| `CssInvalidPropertyValue` 2 + `HtmlUnknownAttribute` 1 | 3 | false positive on `style="background:${tier.color}"` inside a JS template literal (reported as `EXTERNAL_FRAGMENT`) |
| `JSUnusedGlobalSymbols` | 19 | `window.__CRA__` test/automation surface and the in-memory `localStorage` double used by the test suites |
| `JSCheckFunctionSignatures` | 13 | tests pass a plain object storage double where DOM `Storage` is declared; two `Blob`/`File` typing notes on `navigator.share` |
| `PyInterpreterInspection` | 3 | no Python SDK configured in this headless PyCharm setup; scripts were run with Python 3.12 |

## 5. Raw evidence files

- [`docs/evidence/pycharm/summary.json`](evidence/pycharm/summary.json) — machine-readable counts for all three runs + fixed/remaining analysis
- [`docs/evidence/pycharm/final-v11/`](evidence/pycharm/final-v11) — PyCharm's raw XML for the v1.1 final run (8 inspection reports)
- [`docs/evidence/pycharm/final/`](evidence/pycharm/final) — PyCharm's raw XML for the v1.0.1 final run (9 inspection reports with findings)
- [`docs/evidence/pycharm/inspection-report.html`](evidence/pycharm/inspection-report.html) — rendered summary table
- [`docs/screenshots/16-pycharm-inspection-report.png`](screenshots/16-pycharm-inspection-report.png) — screenshot of that report
- [`docs/evidence/pycharm/headless-vmoptions.txt`](evidence/pycharm/headless-vmoptions.txt) — exact JVM flags used in the headless container

## 6. Timeline

| Time (KST, 2026-12-30) | Event |
|---|---|
| 19:27 | PyCharm Community 2025.3 downloaded from JetBrains and unpacked (3.3 GB) |
| 19:44–19:46 | headless runner tuned for the container's 2 GB data limit; `product-info.json` verified |
| 19:52–19:53 | **Inspection run 1** (default profile) completed — 979 findings |
| 19:54–19:55 | first cleanup round applied (unused symbols, CSS units, Python lint, `img src`, duplicate PRNG/bot) |
| 19:55–19:57 | **Inspection run 2** (audit profile) completed |
| 19:58–20:00 | final cleanup round (unused imports, redundant assignments, `serve.py`), `.idea/` + audit profile committed, index cache cleared |
| 20:00–20:03 | **Inspection run 3** (final, fresh index) completed — 289 findings, all explained |
| 21:17 (v1.1) | **Inspection run 4** on the v1.1 tree (daily seed + ghost duel, QR share card, auto-play demo, initials keypad, `.idea/runConfigurations`) — 381 findings, 0 new actionable; XML in `final-v11/` |
