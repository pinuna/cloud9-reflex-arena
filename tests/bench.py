#!/usr/bin/env python3
"""Objective booth bench for Cloud9 Reflex Arena (v1.3).

Plays one full instrumented run per booth form factor in a real Chromium
browser with real input events — desktop 1440x900 (mouse + keyboard), 16:9 TV
1920x1080 (?tv=1), phone 390x844 (touch, DSF 2) — and records the in-app booth
telemetry from the result screen:

  * frame pacing   — average fps, worst-1% fps, longest frame, jank share
  * input latency  — browser event timestamp -> engine processed the input
  * pointer hit %  — FLICK + STEAL pointer taps that scored vs missed
                     (the desktop run also makes 4 deliberate empty clicks so
                     the hit-rate metric demonstrably counts misses)

It then runs the built-in 500-run soak test (500 consecutive bot runs through
the real deterministic engine, every run replay-verified) and writes
docs/evidence/bench-telemetry.json.

Honest scope: the player is the scripted "skilled visitor" from tests/e2e.py
(real browser input events, not a human). This is an automated bench, not a
human field study — see docs/FIELD_TEST.md.

Usage:
    python3 tests/bench.py                       # local server
    python3 tests/bench.py --url https://pinuna.github.io/cloud9-reflex-arena/
Requires the same Playwright + Chromium setup as tests/e2e.py.
"""
import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e  # noqa: E402  (reuses the local server and the scripted player)
from playwright.sync_api import sync_playwright  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "evidence" / "bench-telemetry.json"

CONFIGS = [
    {"name": "desktop-1440x900", "viewport": {"width": 1440, "height": 900}, "dsf": 1, "mobile": False,
     "query": "?seed=424242", "flick_delay": 255, "react_delay": 170, "empty_clicks": 4, "tag": "BENCH"},
    {"name": "tv-1920x1080", "viewport": {"width": 1920, "height": 1080}, "dsf": 1, "mobile": False,
     "query": "?tv=1&seed=424242", "flick_delay": 255, "react_delay": 170, "empty_clicks": 0, "tag": "TVB"},
    {"name": "mobile-390x844-touch", "viewport": {"width": 390, "height": 844}, "dsf": 2, "mobile": True,
     "query": "?seed=777001", "flick_delay": 260, "react_delay": 170, "empty_clicks": 0, "tag": "MOBB"},
]

RUN_JS = """() => {
  const C = window.__CRA__;
  const r = C.getRun();
  const el = document.getElementById('res-telemetry');
  return {
    telemetry: C.getTelemetry().last,
    line: el ? el.textContent : null,
    lineVisible: !!(el && !el.hidden),
    score: r ? r.entry.score : null,
    tier: r ? r.summary.tier.name : null,
    durationMs: r ? Math.round(r.summary.duration) : null,
    inputs: r ? r.entry.inputs.length : null,
    breakdown: r ? {
      flickHits: r.entry.breakdown.flick.hits, flickMissClicks: r.entry.breakdown.flick.missClicks,
      reactHits: r.entry.breakdown.react.hits, stealHits: r.entry.breakdown.steal.hits,
      stealMisses: r.entry.breakdown.steal.misses,
    } : null,
  };
}"""

ENV_JS = """() => ({
  userAgent: navigator.userAgent,
  platform: navigator.platform || null,
  cores: navigator.hardwareConcurrency || null,
  deviceMemoryGb: navigator.deviceMemory || null,
  dpr: window.devicePixelRatio,
  viewport: [window.innerWidth, window.innerHeight],
  touch: ('ontouchstart' in window),
  tvMode: window.__CRA__.getSettings().tvMode,
  version: window.__CRA__.version,
  language: navigator.language,
})"""


def bench_one(browser, base, cfg):
    print(f"\n== bench: {cfg['name']} ==")
    ctx = browser.new_context(viewport=cfg["viewport"], device_scale_factor=cfg["dsf"],
                              is_mobile=cfg["mobile"], has_touch=cfg["mobile"])
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(f"pageerror: {e}"))
    page.on("console", lambda m: errs.append(f"console.error: {m.text}") if m.type == "error" else None)

    page.goto(f"{base}/{cfg['query']}", wait_until="networkidle")
    page.wait_for_function("window.__CRA__ && document.fonts.status === 'loaded'", timeout=15000)
    page.wait_for_timeout(400)
    env = page.evaluate(ENV_JS)

    page.fill("#tag-input", cfg["tag"])
    if cfg["mobile"]:
        page.locator("#btn-start").tap()
    else:
        page.click("#btn-start")
    e2e.wait_for_screen(page, "game")
    page.wait_for_timeout(500)

    t0 = time.time()
    stats = e2e.play_full_run(page, mobile=cfg["mobile"], flick_delay=cfg["flick_delay"],
                              react_delay=cfg["react_delay"], empty_clicks=cfg["empty_clicks"])
    wall_s = round(time.time() - t0, 1)
    e2e.wait_for_screen(page, "result")
    page.wait_for_timeout(1300)
    run = page.evaluate(RUN_JS)

    soak = page.evaluate("(() => { const r = window.__CRA__.runSoak({ runs: 500 }); "
                         "return { runs: r.runs, completed: r.completed, deterministic: r.deterministic, "
                         "errors: r.errors, avgMsPerRun: r.avgMsPerRun, totalMs: r.totalMs, "
                         "scoreMin: r.scoreMin, scoreMax: r.scoreMax, scoreAvg: r.scoreAvg, "
                         "tiers: r.tiers, pass: r.pass, inputs: r.inputs, steps: r.steps }; })()")

    ctx.close()
    tel = run.get("telemetry") or {}
    print(f"  score {run['score']} ({run['tier']}) · wall {wall_s}s · {run['line']}")
    print(f"  telemetry: {json.dumps(tel)}")
    print(f"  soak: {soak['completed']}/{soak['runs']} completed · {soak['deterministic']} replay-verified · "
          f"{soak['errors']} errors · {soak['avgMsPerRun']} ms/run")
    return {
        "name": cfg["name"], "env": env, "query": cfg["query"], "tag": cfg["tag"],
        "playedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
        "wallSeconds": wall_s, "scriptedPlayer": {"flickDelayMs": cfg["flick_delay"], "reactDelayMs": cfg["react_delay"],
                                                   "deliberateEmptyClicks": cfg["empty_clicks"]},
        "result": run, "playStats": {k: stats.get(k) for k in ("flick", "react", "steal", "misses", "empty_clicks")},
        "soak": soak, "pageErrors": errs,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default=None, help="bench a deployed URL instead of the local files")
    ap.add_argument("--out", default=str(OUT))
    ap.add_argument("--only", default=None, help="comma-separated bench config names to run (merges into --out)")
    args = ap.parse_args()
    only = [x.strip() for x in args.only.split(",") if x.strip()] if args.only else None

    srv = None
    if args.url:
        base = args.url.rstrip("/")
        if base.endswith("/index.html"):
            base = base[: -len("/index.html")]
    else:
        srv, base = e2e.start_server()
    print(f"Cloud9 Reflex Arena bench — target: {base}")
    report = {"base": base, "when": time.strftime("%Y-%m-%d %H:%M:%S"), "runs": []}
    prior = {}
    if only and Path(args.out).exists():
        try:
            prev = json.loads(Path(args.out).read_text())
            if prev.get("base") == base:
                prior = {r["name"]: r for r in prev.get("runs", [])}
        except Exception:
            prior = {}
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            try:
                for cfg in CONFIGS:
                    if only and cfg["name"] not in only:
                        continue
                    report["runs"].append(bench_one(browser, base, cfg))
            finally:
                browser.close()
    finally:
        if srv:
            srv.shutdown()
    if prior:
        merged = dict(prior)
        for r in report["runs"]:
            merged[r["name"]] = r
        report["runs"] = [merged[c["name"]] for c in CONFIGS if c["name"] in merged]
    Path(args.out).write_text(json.dumps(report, indent=2, ensure_ascii=False))
    print(f"\nwrote {args.out}")
    ok = all(r["result"]["telemetry"] and not r["pageErrors"] and r["soak"]["pass"] for r in report["runs"])
    print("BENCH OK" if ok else "BENCH HAS ISSUES")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
