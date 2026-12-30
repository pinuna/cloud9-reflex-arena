# Tooling Explanation — JetBrains tools used in Cloud9 Reflex Arena

**Project:** Cloud9 Reflex Arena — Category 3 (Event Mini Game)
**JetBrains tool used:** **PyCharm Community 2025.3** (Build #PY-253.28294.336, JetBrains Runtime 21.0.8, Linux x64)
**License:** free and open-source JetBrains Community edition (Apache 2.0) — downloaded from the official JetBrains release archive; **no paid license, no trial code, no payment**. (The hackathon's All Products Pack / AI Ultimate codes were out of supply as of 2026-12-29 per the Official Rules, so the Community IDE was the no-cost JetBrains tool.)

The rule asks for at least one JetBrains tool — a JetBrains IDE (IntelliJ IDEA, PyCharm, WebStorm, Rider, DataGrip), JetBrains Air, or AI Coding Agent Junie. We used **PyCharm Community** as the project's IDE configuration and as the **static code-analysis gate** for the whole repository (HTML, CSS, ES-module JavaScript, and the Python test/tooling scripts), and committed the project's run configurations under [`.idea/runConfigurations/`](../.idea/runConfigurations) so the local server and both e2e suites launch from the IDE with one click.

### Free JetBrains options — accurate facts (v1.1 correction)

An earlier version of this file said that Junie, JetBrains Air and other JetBrains IDEs were "not available without cost". That was inaccurate and is corrected here:

- **Junie Lite is free for every JetBrains account** (no card required) and works in JetBrains Air and the Junie CLI — JetBrains' product page listed the Junie Lite offer as valid until 31 Dec 2026, and the Junie docs describe the free Lite tier as the entry tier (`junie.jetbrains.com/docs/junie-lite.html`).
- **WebStorm and Rider are free for non-commercial use** (`jetbrains.com/non-commercial/`) — Rider is the IDE Category 3 "highly recommends" for game development.
- **PyCharm Community** (the tool actually used here) is free and open source (Apache 2.0) with no account at all.

This build ran in an offline headless container that already had PyCharm Community 2025.3 installed and could run its CLI inspection end-to-end, so it stayed with that tool and does not claim Junie / Air / WebStorm / Rider usage. The free options above are recorded so judges and readers have the correct cost picture.

## What PyCharm did, step by step

| Step | How it was done | What it produced |
|---|---|---|
| 1. Project opened in the JetBrains model | Project structure, module root, VCS mapping and inspection profile defined in [`.idea/`](../.idea) (`modules.xml`, `misc.xml`, `vcs.xml`, `inspectionProfiles/Project_Default.xml`, `cloud9-reflex-arena.iml`) — committed as supporting evidence, as the rules encourage | PyCharm project model for the repo; the same inspection profile is kept in CLI form at [`tools/pycharm/audit-profile.xml`](../tools/pycharm/audit-profile.xml) |
| 2. Headless code inspection (run 1, built-in default profile) | `bin/pycharm.sh inspect <project> <nonexistent> <out>` (PyCharm logs `Using default project profile`) — scans every HTML/CSS/JS/Python file with the IDE's bundled JavaScript, CSS/HTML and Python inspections | 24 report files, **979 findings** across 24 inspections (XML output) |
| 3. Triage & fixes driven by the report | The findings were read and the real ones fixed in the source: see the table below | Code changes in `js/app.js`, `js/engine.js`, `js/renderer.js`, `js/rng.js`, `js/audio.js`, `js/leaderboard.js`, `css/main.css`, `index.html`, `tests/unit.js`, `tests/e2e.py`, `tools/serve.py`, plus new shared modules `tests/bot.js` |
| 4. Headless inspection (run 2, project audit profile) | `bin/pycharm.sh inspect <project> tools/pycharm/audit-profile.xml <out>` — profile lists the 18 code-quality inspections relevant to this repo (JS unused symbols/imports/assignments, Css redundant unit / non-integer px / unused selector, RequiredAttributes, HtmlUnknownAttribute, JSCheckFunctionSignatures, UnnecessaryLocalVariableJS, UnnecessaryReturnJS, Py unused imports/local/unbound-local/unresolved references) and switches spell/style-checking off | 12 report files; unused-local-symbols 4→0, unused imports 11→5, unused assignments 4→1, CSS unit/length warnings 5→0, Python lint warnings 3→0, RequiredAttributes 1→0, redundant returns 2→0 |
| 5. Final audit (after the last cleanup, fresh index) | Same command after clearing PyCharm's index cache (`system/`) so every edited file was re-analysed from disk | **289 findings total**, none of them actionable defects — details in [`JETBRAINS_EVIDENCE.md`](JETBRAINS_EVIDENCE.md) and [`docs/evidence/pycharm/summary.json`](evidence/pycharm/summary.json) |
| 6. **v1.1 re-audit** (after Daily Seed + Ghost Duel, QR share card, auto-play demo, initials keypad and the run configurations) | Same `inspect` command on the v1.1 tree (`docs/evidence/pycharm/final-v11/`) | **381 findings, 0 new actionable** — the growth is two false-positive classes: `CssNoGenericFontName` 83→166 (new CSS rules use the same `var(--font-*)` custom properties, which the analyser cannot follow) and `JSUnresolvedReference` 131→141 (new runtime-built `els.*` fields). Unused symbols/imports/assignments stay at 0 |
| 7. IDE run configurations | [`.idea/runConfigurations/`](../.idea/runConfigurations): `Serve booth (localhost:8000)` → `tools/serve.py 8000`; `E2E booth test (local server)` → `tests/e2e.py`; `E2E booth test (live GitHub Pages)` → `tests/e2e.py --url https://pinuna.github.io/cloud9-reflex-arena/` | Three shared Python run configurations committed with the project model, so the booth server and both test suites run from the IDE Run gutter |

### Findings PyCharm caught → fixes applied

| PyCharm inspection | Example finding | Fix made in the repo |
|---|---|---|
| `JSUnusedLocalSymbols` | `Unused constant PALETTE` in `js/renderer.js`; `Unused function tierColor` in `js/app.js`; unused `summary` destructure in `showResult()` | Deleted dead constant/helper; removed the unused destructure |
| `ES6UnusedImports` | `Unused import specifier STEAL` / `TRANSITION` / `TIERS` after refactors | Trimmed imports in `js/app.js` and `js/renderer.js` |
| `JSUnusedAssignment` | `Variable initializer is redundant` (`let stored = null`, `let p = 0`, `let w = null`, `let s = 0`) | Removed redundant initialisers |
| `UnnecessaryReturnJS` / `UnnecessaryLocalVariableJS` | trailing `return;` in `engine.js`; one-use `const a` in the star twinkle loop | Removed the returns; inlined the alpha expression |
| `CssRedundantUnit` / `CssNonIntegerLengthInPixels` | `width: 0%`; `13.5px`, `12.5px`, `9.5px` | `width: 0`; integer font sizes (`14px`, `13px`, `10px`) |
| `RequiredAttributes` | `<img id="share-preview">` without `src` | Added a 1×1 transparent placeholder `src` (replaced at runtime by the generated card blob) |
| `DuplicatedCode` | renderer carried a private copy of the mulberry32 PRNG; `unit.js` and `simulate.js` duplicated the scripted-bot code | `js/renderer.js` now imports `mulberry32` from `js/rng.js`; bots live in `tests/bot.js` and are imported by both test pages |
| `PyUnusedImportsInspection`, `PyUnusedLocalInspection`, `PyUnboundLocalVariableInspection` | `import os` unused; `ok` value never used; `st` possibly referenced before assignment in `tests/e2e.py` | Removed the import; renamed to `success` and returned it; initialised `st = None` before the loop |
| `JSValidateTypes` | `osc.type = type` (string vs `OscillatorType`) | Documented the `OscillatorType` option in the JSDoc of `_tone()` |
| `PyTypeCheckerInspection` | `with Server(...) as httpd` flagged on `tools/serve.py` | Rewritten with explicit `try / finally: httpd.server_close()` |

### What remains in the final run (all analysed, none actionable)

| Finding | Count | Why it is not a defect |
|---|---|---|
| `JSUnresolvedReference` | 141 (v1.1) | PyCharm cannot statically see the property names of the runtime-built `els` lookup table (`els = {}` filled from an id list, e.g. `els.arena_overlay`, `els.demo_canvas`) or the prefixed `webkitAudioContext`; behaviour is covered by 39 unit tests and 76 e2e checks |
| `CssNoGenericFontName` | 166 (v1.1) | The generic family is inside the CSS custom properties (`--font-display: … sans-serif`); the static analyser cannot follow `var()` |
| `CssUnusedSymbol` | 36 | Selectors applied from JavaScript template strings (board rows, replay buttons, callout variants) are invisible to the CSS analyser |
| `CssInvalidPropertyValue` 2 + `HtmlUnknownAttribute` 1 | 3 | False positives from an inline `style="background:${tier.color}"` inside a JS template literal, reported as `EXTERNAL_FRAGMENT` |
| `JSUnusedGlobalSymbols` | 19 | The `window.__CRA__` automation surface and the in-memory `localStorage` test double are consumed by `tests/e2e.py` / `tests/unit.js`, not by app code |
| `JSCheckFunctionSignatures` | 13 | Tests pass a lightweight in-memory storage double where the DOM `Storage` type is declared; harmless |
| `PyInterpreterInspection` | 3 | No Python SDK is registered in this headless PyCharm configuration; the scripts were executed with the system Python 3.12 instead |

### Environment note (reproducibility)

The build ran in a headless Linux container, so PyCharm was started with a reduced-heap `bin/pycharm64.vmoptions` (container `RLIMIT_DATA` is 2 GB) and `-Djava.awt.headless=true`. The exact options are saved in [`docs/evidence/pycharm/headless-vmoptions.txt`](evidence/pycharm/headless-vmoptions.txt). A normal desktop PyCharm installation does not need them.

```bash
# reproduce the final audit (PyCharm Community 2025.3 installed at $PYCHARM_HOME)
$PYCHARM_HOME/bin/pycharm.sh inspect \
    /path/to/cloud9-reflex-arena \
    /path/to/cloud9-reflex-arena/tools/pycharm/audit-profile.xml \
    /tmp/pycharm-out
```

Raw inspection XML of the v1.0.1 final run is committed under [`docs/evidence/pycharm/final/`](evidence/pycharm/final) and of the v1.1 re-audit under [`docs/evidence/pycharm/final-v11/`](evidence/pycharm/final-v11), with the before/after summary in [`docs/evidence/pycharm/summary.json`](evidence/pycharm/summary.json) and a rendered report screenshot in [`docs/screenshots/16-pycharm-inspection-report.png`](screenshots/16-pycharm-inspection-report.png).

## Honest note on how the code was written

The game code was authored in this build by an AI coding assistant writing the files directly (see [`AI_SHOWCASE.md`](AI_SHOWCASE.md)); **PyCharm Community was the JetBrains IDE that defined the project model and performed the static-analysis review loop** that found and drove the cleanup of real defects (unused symbols, redundant code, CSS/Python lint, duplicated PRNG/bot logic), and `.idea/runConfigurations/` now carries the project's run configurations. **No Junie, JetBrains Air, WebStorm, Rider or paid JetBrains licenses were used in this build** — we do not claim them. They were not used because this build ran in an offline headless container that already had PyCharm Community installed (see the free-options note above for the accurate cost facts). Other free, non-JetBrains tools used alongside PyCharm: Python 3.12, Playwright + Chromium for the end-to-end booth test, ffmpeg/Python-PIL for the demo video, Git and the GitHub CLI for publishing the repository and GitHub Pages.
