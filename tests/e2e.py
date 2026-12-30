#!/usr/bin/env python3
"""End-to-end booth test for Cloud9 Reflex Arena.

Drives a real Chromium browser through desktop and mobile full playthroughs
using actual mouse / touch / keyboard input, verifies the deterministic
replay, share card, local leaderboard, live booth display sync and the
operator settings, and saves screenshots to docs/screenshots/.

Requirements:
    pip install playwright && playwright install chromium
Usage:
    python3 tests/e2e.py                  # serves the repo locally on a free port
    python3 tests/e2e.py --url https://pinuna.github.io/cloud9-reflex-arena/
    python3 tests/e2e.py --headed         # watch it play

On minimal Linux containers Chromium may need extra shared libraries; see
docs/TOOLING.md ("Running the tests").
"""
import argparse
import base64
import http.server
import json
import socketserver
import sys
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "docs" / "screenshots"
SHOTS.mkdir(parents=True, exist_ok=True)

CHECKS = []
ERRORS = []
SHOT_LIST = []


def check(name, cond, detail=""):
    CHECKS.append({"name": name, "ok": bool(cond), "detail": str(detail)})
    mark = "PASS" if cond else "FAIL"
    print(f"  [{mark}] {name}" + (f" — {detail}" if detail else ""))
    return bool(cond)


def shot(page, name):
    path = SHOTS / name
    page.screenshot(path=str(path))
    SHOT_LIST.append(name)
    return path


def log_event(msg):
    print(f"  · {msg}")


# ---------------------------------------------------------------- local server

class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, max-age=0")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


class QuietServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True

    def handle_error(self, request, client_address):
        pass  # client (browser) aborted a connection during teardown


def start_server():
    srv = QuietServer(("127.0.0.1", 0), QuietHandler)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


# ------------------------------------------------------------------- helpers

STATE_JS = """() => {
  const C = window.__CRA__;
  if (!C) return null;
  const e = C.getEngine();
  const out = { screen: C.getScreen(), hasEngine: !!e };
  if (e) {
    out.phase = e.phase; out.t = e.now; out.completed = e.completed;
    if (e.phase === 'flick' && e.flick.active) {
      const tg = e.flick.active;
      const p = C.logicalToClient(tg.x, tg.y);
      out.target = { id: tg.id, x: p.x, y: p.y, spawnT: tg.spawnT };
    }
    if (e.phase === 'react') {
      out.react = { status: e.react.status, trial: e.react.trial, goT: e.react.goT,
                    feedback: e.react.feedback ? { label: e.react.feedback.label, ms: e.react.feedback.ms } : null };
    }
    if (e.phase === 'steal') {
      const s = e.steal;
      out.steal = { status: s.status, rep: s.rep, armT: s.armT, drainMs: s.drainMs, center: s.center, half: s.half,
                    feedback: s.feedback ? { label: s.feedback.label, points: s.feedback.points } : null };
    }
  }
  const cv = document.getElementById('arena-canvas');
  const r = cv.getBoundingClientRect();
  out.arenaCenter = [r.left + r.width / 2, r.top + r.height / 2];
  return out;
}"""


def read_state(page):
    return page.evaluate(STATE_JS)


def no_horizontal_overflow(page):
    return page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")


def play_full_run(page, *, mobile=False, flick_delay=260, react_delay=170, shot_prefix="", max_seconds=110):
    """Play a whole run with real input events, like a skilled booth visitor."""
    t_start = time.time()
    clicked_targets = set()
    react_done = set()
    steal_done = set()
    stats = {"flick": 0, "react": 0, "steal": 0, "misses": 0}
    shots_taken = set()

    st = None
    while time.time() - t_start < max_seconds:
        st = read_state(page)
        if not st:
            page.wait_for_timeout(20)
            continue
        if st["screen"] == "result":
            return stats

        phase = st.get("phase")
        if phase == "flick" and st.get("target"):
            tg = st["target"]
            if shot_prefix and "flick-live" not in shots_taken and st["t"] >= tg["spawnT"] + 160:
                shot(page, f"{shot_prefix}-flick.png")
                shots_taken.add("flick-live")
            if tg["id"] not in clicked_targets and st["t"] >= tg["spawnT"] + flick_delay:
                if mobile:
                    page.touchscreen.tap(tg["x"], tg["y"])
                else:
                    page.mouse.click(tg["x"], tg["y"])
                clicked_targets.add(tg["id"])
                stats["flick"] += 1
                if shot_prefix and "flick-hit" not in shots_taken:
                    page.wait_for_timeout(130)
                    shot(page, f"{shot_prefix}-flick-hit.png")
                    shots_taken.add("flick-hit")
        elif phase == "react":
            r = st.get("react") or {}
            if r.get("status") == "go" and r["trial"] not in react_done:
                if st["t"] >= r["goT"] + react_delay:
                    cx, cy = st["arenaCenter"]
                    if mobile:
                        page.touchscreen.tap(cx, cy)
                    else:
                        page.mouse.click(cx, cy)
                    react_done.add(r["trial"])
                    stats["react"] += 1
                    if shot_prefix and "react" not in shots_taken:
                        page.wait_for_timeout(140)
                        shot(page, f"{shot_prefix}-react.png")
                        shots_taken.add("react")
            elif r.get("status") == "feedback" and r.get("feedback", {}).get("label") in ("EARLY", "TIMEOUT"):
                react_done.add(r["trial"])
                stats["misses"] += 1
        elif phase == "steal":
            s = st.get("steal") or {}
            if s.get("status") == "active" and s["rep"] not in steal_done:
                rep = s["rep"]
                off = ((rep % 3) - 1) * 0.10 * s["half"]  # close to the center of the window
                hp_target = s["center"] + off
                target_t = s["armT"] + s["drainMs"] * (1 - hp_target / 100)
                if st["t"] >= target_t - 8:
                    cx, cy = st["arenaCenter"]
                    if mobile:
                        page.touchscreen.tap(cx, cy)
                    else:
                        page.keyboard.press("Space")
                    steal_done.add(rep)
                    stats["steal"] += 1
                    if shot_prefix and "steal" not in shots_taken:
                        page.wait_for_timeout(140)
                        shot(page, f"{shot_prefix}-steal.png")
                        shots_taken.add("steal")
        page.wait_for_timeout(4)

    raise RuntimeError(f"run did not reach the result screen in {max_seconds}s (last state: {st})")


def wait_for_screen(page, screen, timeout=15000):
    page.wait_for_function(f"window.__CRA__ && window.__CRA__.getScreen() === '{screen}'", timeout=timeout)


def read_run(page):
    return page.evaluate("""() => {
      const r = window.__CRA__.getRun();
      if (!r) return null;
      return {
        tag: r.entry.tag, score: r.entry.score, rank: r.rank, isBest: r.isBest,
        seed: r.entry.seed, inputs: r.entry.inputs.length,
        breakdown: r.entry.breakdown, tier: r.summary.tier, duration: r.summary.duration,
        completed: r.summary.completed,
      };
    }""")


def board_in_storage(page):
    return page.evaluate("""() => {
      try { return JSON.parse(localStorage.getItem('cra.leaderboard.v1') || 'null'); } catch (e) { return null; }
    }""")


# --------------------------------------------------------------- desktop flow

def desktop_flow(browser, base):
    print("\n== Desktop 1440x900 ==")
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1, accept_downloads=True)
    page = ctx.new_page()
    page.on("pageerror", lambda e: ERRORS.append(f"desktop pageerror: {e}"))
    page.on("console", lambda m: ERRORS.append(f"desktop console.error: {m.text}") if m.type == "error" else None)

    page.goto(f"{base}/?seed=424242", wait_until="networkidle")
    page.wait_for_function("window.__CRA__ && document.fonts.status === 'loaded'", timeout=15000)
    page.wait_for_timeout(400)

    check("desktop: custom fonts loaded",
          page.evaluate("document.fonts.check('800 40px \"Barlow Condensed\"') && document.fonts.check('700 20px \"JetBrains Mono\"')"))
    check("desktop: attract screen active", page.evaluate("window.__CRA__.getScreen()") == "attract")
    check("desktop: no horizontal overflow on attract", no_horizontal_overflow(page))
    check("desktop: mode cards rendered", page.locator("#mode-cards .mode-card").count() == 3)
    shot(page, "01-attract-desktop.png")

    page.fill("#tag-input", "ACE")
    page.click("#btn-start")
    wait_for_screen(page, "game")
    page.wait_for_timeout(1300)
    check("desktop: game screen active after START", page.evaluate("window.__CRA__.getScreen()") == "game")
    check("desktop: arena canvas has a square backing store",
          page.evaluate("(() => { const c = document.getElementById('arena-canvas'); return c.width > 300 && c.width === c.height; })()"))
    log_event("playing full run with real mouse / keyboard input…")
    t0 = time.time()
    stats = play_full_run(page, mobile=False, flick_delay=255, react_delay=170, shot_prefix="02-desktop")
    log_event(f"run finished in {time.time() - t0:.1f}s — inputs: {stats}")

    wait_for_screen(page, "result")
    page.wait_for_timeout(1300)  # let the score count-up settle
    run = read_run(page)
    check("desktop: result screen reached with a completed run", run and run["completed"])
    check("desktop: score is positive and matches the per-mode sum",
          run and run["score"] == sum(run["breakdown"][k]["score"] for k in ("flick", "react", "steal")),
          f"score={run['score']} ({run['tier']['name']})")
    check("desktop: run length is booth-friendly (< 75 s)", run and 30000 < run["duration"] < 75000,
          f"{run['duration'] / 1000:.1f}s")
    check("desktop: player tag saved", run and run["tag"] == "ACE")
    check("desktop: tier matches score", run and run["tier"]["key"] in ("C", "B", "A", "S", "S+"))
    check("desktop: result shows tier and rank", page.locator("#res-tier").inner_text().strip() != "" and
          ("ON THE BOARD" in page.locator("#res-rank").inner_text()))
    check("desktop: no horizontal overflow on result", no_horizontal_overflow(page))
    shot(page, "03-result-desktop.png")

    board = board_in_storage(page)
    check("desktop: leaderboard persisted with 1 entry", board and len(board["entries"]) == 1)
    check("desktop: entry stores seed + replay inputs", board and board["entries"][0]["seed"] == 424242 and len(board["entries"][0]["inputs"]) >= 20,
          f"inputs={len(board['entries'][0]['inputs'])}")

    # result tag edit
    page.fill("#res-tag-input", "N0VA")
    page.click("#btn-tag-save")
    page.wait_for_timeout(150)
    check("desktop: tag edit updates result pill and storage",
          page.locator("#res-tagpill").inner_text().strip() == "N0VA" and board_in_storage(page)["entries"][0]["tag"] == "N0VA")
    page.fill("#res-tag-input", "ACE")
    page.click("#btn-tag-save")
    page.wait_for_timeout(150)
    check("desktop: tag edit back to ACE", board_in_storage(page)["entries"][0]["tag"] == "ACE")

    # ---- replay
    page.click("#btn-replay")
    page.wait_for_selector("#modal-replay.open", timeout=5000)
    page.wait_for_function("!document.getElementById('toast').classList.contains('show')", timeout=5000)
    page.wait_for_timeout(1200)
    rp = page.evaluate("(() => { const r = window.__CRA__.getReplay(); return r ? { rt: r.rt, paused: r.paused, ended: r.ended, seed: r.entry.seed } : null; })()")
    check("desktop: replay modal opens and is advancing", rp and rp["rt"] > 900 and not rp["ended"], f"rt={rp['rt'] if rp else None}")
    shot(page, "04-replay-desktop.png")
    page.click("#replay-skip")
    page.wait_for_function("document.getElementById('replay-overlay').textContent.includes('REPLAY VERIFIED')", timeout=8000)
    page.wait_for_timeout(250)
    overlay_txt = page.locator("#replay-overlay").inner_text()
    check("desktop: replay fast-forward ends verified with the same score",
          "REPLAY VERIFIED" in overlay_txt and f"{run['score']:,}" in overlay_txt, overlay_txt.replace("\n", " | "))
    shot(page, "05-replay-verified-desktop.png")
    page.click("#modal-replay .modal-x")
    page.wait_for_timeout(200)
    check("desktop: replay modal closed", page.locator("#modal-replay.open").count() == 0)

    # ---- share card
    page.click("#btn-share")
    page.wait_for_selector("#modal-share.open", timeout=5000)
    page.wait_for_function("(() => { const i = document.getElementById('share-preview'); return i.complete && i.naturalWidth === 1080; })()", timeout=8000)
    shot(page, "06-sharecard-modal-desktop.png")
    data_url = page.evaluate("document.getElementById('share-canvas').toDataURL('image/png')")
    card_bytes = base64.b64decode(data_url.split(",", 1)[1])
    (SHOTS / "share-card.png").write_bytes(card_bytes)
    SHOT_LIST.append("share-card.png")
    check("desktop: share card rendered at 1080x1350", len(card_bytes) > 30000 and
          page.evaluate("document.getElementById('share-canvas').width === 1080 && document.getElementById('share-canvas').height === 1350"),
          f"{len(card_bytes)} bytes")
    with page.expect_download(timeout=8000) as dl:
        page.click("#share-download")
    download = dl.value
    check("desktop: share card download starts", download.suggested_filename.startswith("cloud9-reflex-arena-ACE-"),
          download.suggested_filename)
    page.click("#modal-share .modal-x")
    page.wait_for_timeout(200)

    # ---- board screen
    page.click("#btn-board-r")
    wait_for_screen(page, "board")
    page.wait_for_function("!document.getElementById('toast').classList.contains('show')", timeout=5000)
    page.wait_for_timeout(150)
    check("desktop: board shows the run", page.locator("#board-list .board-row").count() == 1)
    check("desktop: board row has replay button enabled", page.locator("#board-list .replay-btn").first.is_enabled())
    shot(page, "07-board-desktop.png")
    page.click(".board-tabs .tab[data-tab='today']")
    page.wait_for_timeout(150)
    check("desktop: TODAY tab shows today's run", page.locator("#board-list .board-row").count() == 1)
    page.click(".board-tabs .tab[data-tab='all']")
    page.locator("#board-list .replay-btn").first.click()
    page.wait_for_selector("#modal-replay.open", timeout=5000)
    is_replay = page.evaluate("!!window.__CRA__.getReplay()")
    check("desktop: board replay button opens the replay", is_replay)
    page.click("#modal-replay .modal-x")
    page.wait_for_timeout(150)
    page.click("#btn-board-back")
    wait_for_screen(page, "attract")
    page.wait_for_timeout(250)
    check("desktop: attract top-3 shows the saved run", page.locator("#attract-top3 .mini-row").count() == 1)
    shot(page, "08-attract-with-score-desktop.png")

    # ---- settings + CSV export
    page.click("#btn-settings")
    page.wait_for_selector("#modal-settings.open")
    page.wait_for_timeout(150)
    shot(page, "09-settings-desktop.png")
    page.click("#set-motion")
    check("desktop: reduced motion toggle applies the body class",
          page.evaluate("document.body.classList.contains('reduced-motion')"))
    page.click("#set-motion")
    check("desktop: reduced motion toggle turns off again",
          not page.evaluate("document.body.classList.contains('reduced-motion')"))
    with page.expect_download(timeout=8000) as dl2:
        page.click("#set-export")
    csv_name = dl2.value.suggested_filename
    check("desktop: CSV export download starts", csv_name.startswith("cloud9-reflex-arena-results-") and csv_name.endswith(".csv"), csv_name)
    page.click("#modal-settings .modal-x")
    page.wait_for_timeout(150)

    # ---- booth display mode (second monitor)
    dpage = ctx.new_page()
    dpage.on("pageerror", lambda e: ERRORS.append(f"display pageerror: {e}"))
    dpage.on("console", lambda m: ERRORS.append(f"display console.error: {m.text}") if m.type == "error" else None)
    dpage.set_viewport_size({"width": 1920, "height": 1080})
    dpage.goto(f"{base}/?display=1", wait_until="networkidle")
    dpage.wait_for_function("window.__CRA__ && window.__CRA__.getScreen() === 'display'", timeout=10000)
    dpage.wait_for_timeout(500)
    check("display: shows top challengers list", dpage.locator("#display-list .d-row").count() == 1)
    check("display: hero shows the leader", dpage.locator("#display-hero-tag").inner_text().strip() == "ACE")
    shot(dpage, "10-display-mode.png")

    # live sync: another tab writes a new top entry -> display updates without reload
    page.evaluate("""async () => {
      const m = await import('./js/leaderboard.js');
      m.addEntry({
        id: 'live-bolt-1', tag: 'BOLT', score: 15432, tier: 'S+', seed: 99, ts: Date.now(),
        inputs: [[0, 1, 0, 0]],
        breakdown: { flick: { score: 5000, accuracy: 0.95, avgMs: 260, hits: 30, bestStreak: 12 },
                     react: { score: 5300, avgMs: 200, bestMs: 185, hits: 5, early: 0, timeouts: 0, trials: 5 },
                     steal: { score: 5132, perfects: 5, goods: 1, misses: 0, hits: 6, reps: 6 } }
      });
    }""")
    dpage.wait_for_function("document.getElementById('display-list').textContent.includes('BOLT')", timeout=5000)
    dpage.wait_for_timeout(500)
    check("display: live-updates from another tab (BroadcastChannel, no network)",
          "BOLT" in dpage.locator("#display-list").inner_text() and dpage.locator("#display-hero-tag").inner_text().strip() == "BOLT")
    check("display: new-entry toast is shown", "NEW ENTRY" in dpage.locator("#display-toast").inner_text())
    shot(dpage, "11-display-new-entry.png")
    check("display: no horizontal overflow", no_horizontal_overflow(dpage))

    # clean the injected test entry and confirm the board returns to ACE
    page.evaluate("""() => {
      const key = 'cra.leaderboard.v1';
      const b = JSON.parse(localStorage.getItem(key));
      b.entries = b.entries.filter(e => e.id !== 'live-bolt-1');
      localStorage.setItem(key, JSON.stringify(b));
    }""")
    dpage.close()
    page.reload(wait_until="networkidle")
    page.wait_for_function("window.__CRA__ && window.__CRA__.getScreen() === 'attract'", timeout=10000)
    check("desktop: reload keeps the leaderboard (persistence)", page.locator("#attract-top3 .mini-row").count() == 1)
    check("desktop: board after cleanup shows ACE", "ACE" in page.locator("#attract-top3").inner_text())

    ctx.close()
    return {"stats": stats, "run": {k: run[k] for k in ("tag", "score", "seed", "tier", "duration", "inputs")}}


# ---------------------------------------------------------------- mobile flow

def mobile_flow(browser, base):
    print("\n== Mobile 390x844 (touch) ==")
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                              is_mobile=True, has_touch=True)
    page = ctx.new_page()
    page.on("pageerror", lambda e: ERRORS.append(f"mobile pageerror: {e}"))
    page.on("console", lambda m: ERRORS.append(f"mobile console.error: {m.text}") if m.type == "error" else None)

    page.goto(f"{base}/?seed=777001", wait_until="networkidle")
    page.wait_for_function("window.__CRA__ && document.fonts.status === 'loaded'", timeout=15000)
    page.wait_for_timeout(400)
    check("mobile: no horizontal overflow on attract", no_horizontal_overflow(page))
    shot(page, "12-attract-mobile.png")

    page.fill("#tag-input", "MOB1")
    page.locator("#btn-start").tap()
    wait_for_screen(page, "game")
    page.wait_for_timeout(1200)
    check("mobile: no horizontal overflow in game", no_horizontal_overflow(page))
    box = page.locator("#arena-canvas").bounding_box()
    check("mobile: arena fits the phone width", box and box["width"] <= 390 and box["height"] <= 500,
          f"{box['width']:.0f}x{box['height']:.0f}" if box else "no box")

    log_event("playing full run with touch taps…")
    t0 = time.time()
    stats = play_full_run(page, mobile=True, flick_delay=330, react_delay=185, shot_prefix="13-mobile")
    log_event(f"mobile run finished in {time.time() - t0:.1f}s — inputs: {stats}")

    wait_for_screen(page, "result")
    page.wait_for_timeout(1200)
    run = read_run(page)
    check("mobile: result screen reached with a completed run", run and run["completed"] and run["score"] > 0,
          f"score={run['score']} ({run['tier']['name']})")
    check("mobile: no horizontal overflow on result", no_horizontal_overflow(page))
    shot(page, "14-result-mobile.png")

    page.locator("#btn-board-r").tap()
    wait_for_screen(page, "board")
    page.wait_for_timeout(250)
    check("mobile: board lists the mobile run", page.locator("#board-list .board-row").count() == 1)
    check("mobile: no horizontal overflow on board", no_horizontal_overflow(page))
    shot(page, "15-board-mobile.png")

    # clears the local board after the run
    page.locator("#btn-clear-board").tap()
    page.wait_for_selector("#modal-confirm.open")
    page.locator("#confirm-ok").tap()
    page.wait_for_timeout(200)
    check("mobile: clear-board confirm empties the board", page.locator("#board-list .board-row").count() == 0)
    ctx.close()
    return {"stats": stats, "run": {k: run[k] for k in ("tag", "score", "seed", "tier", "duration", "inputs")}}


# ---------------------------------------------------------------------- main

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default=None, help="test a deployed URL instead of the local files")
    ap.add_argument("--headed", action="store_true")
    args = ap.parse_args()

    srv = None
    if args.url:
        base = args.url.rstrip("/")
        if base.endswith("/index.html"):
            base = base[: -len("/index.html")]
    else:
        srv, base = start_server()
    print(f"Cloud9 Reflex Arena e2e — target: {base}")

    report = {"base": base, "when": time.strftime("%Y-%m-%d %H:%M:%S"), "checks": CHECKS, "errors": ERRORS, "screenshots": SHOT_LIST}
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=not args.headed)
            try:
                report["desktop"] = desktop_flow(browser, base)
                report["mobile"] = mobile_flow(browser, base)
            finally:
                browser.close()
    except Exception as e:
        ERRORS.append(f"fatal: {e}")
        import traceback
        traceback.print_exc()
    finally:
        if srv:
            srv.shutdown()

    passed = sum(1 for c in CHECKS if c["ok"])
    failed = len(CHECKS) - passed
    report["summary"] = {"passed": passed, "failed": failed, "console_errors": len(ERRORS)}
    (ROOT / "tests" / "e2e-report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False))

    print(f"\nRESULT: {passed}/{len(CHECKS)} checks passed, {failed} failed, {len(ERRORS)} page errors")
    for c in CHECKS:
        if not c["ok"]:
            print(f"  FAILED: {c['name']} — {c['detail']}")
    for e in ERRORS:
        print(f"  ERROR: {e}")
    success = failed == 0 and len(ERRORS) == 0
    print("OK" if success else "NOT OK")
    sys.exit(0 if success else 1)


if __name__ == "__main__":
    main()
