#!/usr/bin/env python3
"""End-to-end booth test for Cloud9 Reflex Arena.

Drives a real Chromium browser through desktop and mobile full playthroughs
using actual mouse / touch / keyboard input, verifies the deterministic
replay, share card, local leaderboard, live booth display sync and the
operator settings, then covers the v1.1 features (daily seed + ghost duel,
3-letter initials keypad, idle auto-play demo, QR take-home link).
and saves screenshots to docs/screenshots/.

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
      out.target = { id: tg.id, x: p.x, y: p.y, lx: tg.x, ly: tg.y, r: tg.r, spawnT: tg.spawnT };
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
  out.arenaRect = { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, right: r.right };
  const combo = document.getElementById('combo-chip');
  out.combo = (combo && !combo.hidden) ? (() => { const b = combo.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, bottom: b.bottom, right: b.right }; })() : null;
  const btn = document.getElementById('btn-strike');
  out.strike = (btn && !btn.hidden) ? (() => { const b = btn.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, bottom: b.bottom, right: b.right }; })() : null;
  out.phaseAttr = document.getElementById('screen-game').dataset.phase;
  out.vw = window.innerWidth; out.vh = window.innerHeight;
  return out;
}"""


# Gold pixels of the STEAL gauge band (STRIKE WINDOW fill / label) sampled
# from the live canvas: tells us where in the arena the gauge is drawn.
GAUGE_JS = """() => {
  const c = document.getElementById('arena-canvas');
  const ctx = c.getContext('2d');
  const W = c.width, H = c.height;
  const img = ctx.getImageData(0, 0, W, H).data;
  let topBand = 0, midBand = 0, bottomBand = 0;
  for (let y = 0; y < H; y += 2) {
    for (let x = 0; x < W; x += 2) {
      const i = (y * W + x) * 4;
      const R = img[i], G = img[i + 1], B = img[i + 2], A = img[i + 3];
      if (A > 150 && R > 90 && G > 70 && B < 130 && (R - B) > 45 && (G - B) > 20) {
        const f = y / H;
        if (f < 0.30) topBand++;
        else if (f < 0.55) midBand++;
        else bottomBand++;
      }
    }
  }
  return { topBand, midBand, bottomBand, W, H };
}"""

SAFE_ZONE_JS = """async () => {
  const { ArenaEngine } = await import('./js/engine.js');
  const { FLICK } = await import('./js/config.js');
  const c = FLICK.safeZone.topRight, m = FLICK.safeZone.ringMargin;
  let total = 0, bad = 0, minDistBad = 0;
  for (let seed = 1; seed <= 120; seed++) {
    const e = new ArenaEngine(seed);
    let t = 0, prev = null;
    while (e.phase === 'flick' && t <= 20000) {
      for (const ev of e.step(t)) {
        if (ev.type === 'target_spawn') {
          total++;
          if (ev.x + ev.r + m > c.x && ev.y - ev.r - m < c.y) bad++;
          if (prev && Math.hypot(ev.x - prev.x, ev.y - prev.y) < FLICK.minDist - 0.01) minDistBad++;
          prev = ev;
        }
      }
      const tg = e.flick.active;
      if (tg && t >= tg.spawnT + 120) e.input(t, { kind: 'pointer', x: tg.x, y: tg.y });
      t += 10;
    }
  }
  return { total, bad, minDistBad, zone: c, margin: m, pad: FLICK.pad };
}"""


def read_state(page):
    return page.evaluate(STATE_JS)


def no_horizontal_overflow(page):
    return page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")


def play_full_run(page, *, mobile=False, flick_delay=260, react_delay=170, shot_prefix="", max_seconds=110, empty_clicks=0):
    """Play a whole run with real input events, like a skilled booth visitor.

    While playing it also records the two booth-feedback UX fixes:
      * FLICK: the streak combo chip lives in its own lane ABOVE the arena and
        no spawned target ever enters the top-right safe zone.
      * STEAL: the STRIKE button sits in the bottom thumb zone BELOW the arena,
        the HP gauge is drawn in the top band of the canvas, and the button
        press itself is the input that scores the rep.
    """
    t_start = time.time()
    clicked_targets = set()
    react_done = set()
    steal_done = set()
    seen_targets = set()
    shots_taken = set()
    stats = {
        "flick": 0, "react": 0, "steal": 0, "misses": 0,
        "combo_seen": False, "combo_over_arena": None, "combo_gap_px": None,
        "safe_zone_violations": [], "safe_zone_targets": 0,
        "strike_seen": False, "strike_below_arena": None, "strike_thumb_zone": None,
        "strike_box": None, "arena_bottom": None, "steal_gauge_top": None,
        "empty_clicks": 0,
    }
    last_empty_t = -1e9
    safe_zone = page.evaluate("async () => { const m = await import('./js/config.js'); return m.FLICK.safeZone; }")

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
            # ---- UX fix 1: no target in the top-right safe zone, combo in its own lane
            if tg["id"] not in seen_targets:
                seen_targets.add(tg["id"])
                stats["safe_zone_targets"] += 1
                c, m = safe_zone["topRight"], safe_zone["ringMargin"]
                if tg["lx"] + tg["r"] + m > c["x"] and tg["ly"] - tg["r"] - m < c["y"]:
                    stats["safe_zone_violations"].append(
                        {"id": tg["id"], "x": tg["lx"], "y": tg["ly"], "r": tg["r"]})
            if st.get("combo") and stats["combo_over_arena"] is None:
                cb, ar = st["combo"], st["arenaRect"]
                stats["combo_seen"] = True
                stats["combo_over_arena"] = cb["bottom"] > ar["y"] + 0.5
                stats["combo_gap_px"] = round(ar["y"] - cb["bottom"], 1)
                if shot_prefix:
                    shot(page, f"{shot_prefix}-flick-streak.png")
                    shots_taken.add("flick-streak")
            if shot_prefix and "flick-live" not in shots_taken and st["t"] >= tg["spawnT"] + 160:
                shot(page, f"{shot_prefix}-flick.png")
                shots_taken.add("flick-live")
            # Optional deliberate empty clicks (bench: proves the pointer hit-rate
            # metric really counts misses). Spaced 900 ms apart, away from the target.
            if empty_clicks and stats["empty_clicks"] < empty_clicks and st["t"] - last_empty_t > 900 and st["t"] > 1600:
                ar = st["arenaRect"]
                ex, ey = ar["x"] + 30, ar["y"] + ar["h"] - 30
                if ((tg["x"] - ex) ** 2 + (tg["y"] - ey) ** 2) ** 0.5 > 140:
                    if mobile:
                        page.touchscreen.tap(ex, ey)
                    else:
                        page.mouse.click(ex, ey)
                    stats["empty_clicks"] += 1
                    last_empty_t = st["t"]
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
                    btn = st.get("strike")
                    ar = st["arenaRect"]
                    # ---- UX fix 2: button in the bottom thumb zone, below the arena,
                    # and the HP gauge drawn in the top band of the canvas.
                    if btn and stats["strike_below_arena"] is None:
                        stats["strike_seen"] = True
                        stats["strike_box"] = {k: round(btn[k], 1) for k in ("x", "y", "w", "h", "bottom")}
                        stats["arena_bottom"] = round(ar["bottom"], 1)
                        stats["strike_below_arena"] = btn["y"] >= ar["bottom"] - 0.5
                        btn_cy = btn["y"] + btn["h"] / 2
                        stats["strike_thumb_zone"] = btn_cy >= st["vh"] * 0.75 and btn["bottom"] <= st["vh"] + 0.5
                    if stats["steal_gauge_top"] is None:
                        bands = page.evaluate(GAUGE_JS)
                        stats["steal_gauge_top"] = bands["topBand"] >= 25
                        stats["gauge_bands"] = bands
                    if btn:
                        bx, by = btn["x"] + btn["w"] / 2, btn["y"] + btn["h"] / 2
                        if mobile:
                            page.touchscreen.tap(bx, by)
                        else:
                            page.mouse.click(bx, by)
                    else:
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

    # ---- v1.3 booth telemetry measured live during this run
    tel = page.evaluate("window.__CRA__.getTelemetry().last")
    tel_txt = page.locator("#res-telemetry").inner_text() if page.locator("#res-telemetry").is_visible() else ""
    check("v1.3: result screen shows the live booth telemetry line", page.locator("#res-telemetry").is_visible() and "BOOTH TELEMETRY" in tel_txt and "FPS AVG" in tel_txt and "TAP HIT" in tel_txt, tel_txt)
    check("v1.3: frame pacing measured across the whole run (avg >= 40 fps)", tel and tel["fps"]["frames"] >= 500 and tel["fps"]["fpsAvg"] >= 40, f"{tel['fps'] if tel else None}")
    check("v1.3: input latency measured for real pointer/key inputs (p95 < 100 ms)", tel and tel["latency"]["n"] >= 15 and tel["latency"]["p95Ms"] < 100, f"{tel['latency'] if tel else None}")
    check("v1.3: pointer tap hit rate measured on FLICK/STEAL (>= 70%)", tel and tel["tap"]["n"] >= 10 and tel["tap"]["ratePct"] >= 70, f"{tel['tap'] if tel else None}")

    # ---- booth-feedback UX fixes (FLICK combo/top-right corner, STEAL thumb zone)
    check("desktop: FLICK streak combo chip rendered in its own lane ABOVE the arena",
          stats["combo_seen"] and stats["combo_over_arena"] is False,
          f"gap {stats['combo_gap_px']}px between chip and arena")
    check("desktop: no FLICK target entered the top-right safe zone during play",
          stats["safe_zone_violations"] == [], f"{stats['safe_zone_targets']} targets observed")
    zone = page.evaluate(SAFE_ZONE_JS)
    check("desktop: FLICK engine keeps 120 seeds out of the top-right safe zone",
          zone["bad"] == 0 and zone["minDistBad"] == 0 and zone["total"] > 800,
          f"{zone['total']} spawns · intruders {zone['bad']} · minDist issues {zone['minDistBad']} · zone x>{zone['zone']['x']}, y<{zone['zone']['y']}, margin {zone['margin']}")
    check("desktop: STEAL STRIKE button sits below the arena in the bottom thumb zone",
          stats["strike_seen"] and stats["strike_below_arena"] and stats["strike_thumb_zone"],
          f"button {stats['strike_box']} vs arena bottom {stats['arena_bottom']}")
    check("desktop: STEAL HP gauge/STRIKE WINDOW drawn in the top band of the arena",
          stats["steal_gauge_top"] is True, f"gold pixel bands {stats.get('gauge_bands')}")
    check("desktop: STEAL reps scored via the STRIKE button input",
          run and run["breakdown"]["steal"]["hits"] >= 4, f"steal hits {run['breakdown']['steal']['hits'] if run else None}")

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

    # live sync: another tab writes a new top entry -> display updates without reload.
    # v1.4: the entry is a genuine bot run (real input log) so the replay-verified
    # board integrity check accepts it — a dummy input log is exactly what the
    # tamper check is meant to reject.
    bolt = page.evaluate("""async () => {
      const eng = await import('./js/engine.js');
      const lb = await import('./js/leaderboard.js');
      const bot = await import('./tests/bot.js');
      const cfg = await import('./js/config.js');
      const cur = lb.loadBoard();
      const top = cur.entries.reduce((m, e) => Math.max(m, e.score), 0);
      let best = null;
      for (let k = 0; k < 6; k++) {
        const seed = 9900 + k;
        const run = bot.runBot(seed, bot.SIM_PROFILES[5]);
        if (!best || run.summary.score > best.run.summary.score) best = { seed, run };
        if (best.run.summary.score > top) break;
      }
      const run = best.run, s = run.summary;
      lb.addEntry({
        id: 'live-bolt-1', tag: 'BOLT', score: s.score, tier: cfg.tierFor(s.score).key, seed: best.seed, ts: Date.now(),
        inputs: run.inputs.map(eng.encodeInput),
        breakdown: {
          flick: { score: s.flick.score, hits: s.flick.hits, missClicks: s.flick.missClicks, expires: s.flick.expires, bestStreak: s.flick.bestStreak, avgMs: s.flick.avgMs, accuracy: Number(s.flick.accuracy.toFixed(3)) },
          react: { score: s.react.score, avgMs: s.react.avgMs, bestMs: s.react.bestMs, hits: s.react.hits, early: s.react.early, timeouts: s.react.timeouts, trials: s.react.trials },
          steal: { score: s.steal.score, perfects: s.steal.perfects, goods: s.steal.goods, misses: s.steal.misses, hits: s.steal.hits, reps: s.steal.reps },
        },
      });
      return { seed: best.seed, score: s.score, inputs: run.inputs.length, prevTop: top };
    }""")
    log_event(f"injected real bot run BOLT {bolt['score']:,} (seed {bolt['seed']}, {bolt['inputs']} inputs) above previous top {bolt['prevTop']:,}")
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

    # ---- booth-feedback UX fixes on the 390px phone layout
    check("mobile: FLICK streak combo chip rendered in its own lane ABOVE the arena",
          stats["combo_seen"] and stats["combo_over_arena"] is False,
          f"gap {stats['combo_gap_px']}px between chip and arena")
    check("mobile: no FLICK target entered the top-right safe zone during play",
          stats["safe_zone_violations"] == [], f"{stats['safe_zone_targets']} targets observed")
    check("mobile: STEAL STRIKE button sits below the arena in the bottom thumb zone",
          stats["strike_seen"] and stats["strike_below_arena"] and stats["strike_thumb_zone"],
          f"button {stats['strike_box']} vs arena bottom {stats['arena_bottom']} (viewport {390}x844)")
    check("mobile: STEAL HP gauge/STRIKE WINDOW drawn in the top band of the arena (clear of the thumb)",
          stats["steal_gauge_top"] is True, f"gold pixel bands {stats.get('gauge_bands')}")
    check("mobile: STEAL reps scored via STRIKE button touch taps",
          run and run["breakdown"]["steal"]["hits"] >= 4, f"steal hits {run['breakdown']['steal']['hits'] if run else None}")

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


# ------------------------------------------------------------ v1.1 flow

def v11_flow(browser, base):
    """v1.1: daily seed + ghost duel, on-screen initials keypad, QR share card
    and the idle auto-play demo."""
    print("\n== v1.1 daily seed · ghost duel · initials · QR · auto demo ==")
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    page = ctx.new_page()
    page.on("pageerror", lambda e: ERRORS.append(f"v11 pageerror: {e}"))
    page.on("console", lambda m: ERRORS.append(f"v11 console.error: {m.text}") if m.type == "error" else None)

    page.goto(f"{base}/", wait_until="networkidle")
    page.wait_for_function("window.__CRA__ && document.fonts.status === 'loaded'", timeout=15000)
    page.wait_for_timeout(300)

    daily = page.evaluate("window.__CRA__.getDaily()")
    check("v1.1: daily seed is shown on the attract screen",
          page.locator("#daily-seed").inner_text().strip() == f"#{daily['seed']}" and daily["dailyMode"],
          f"seed {daily['seed']}")
    check("v1.1: no ghost before anyone plays today's course",
          daily["ghost"] is None and "NO GHOST YET" in page.locator("#daily-ghost").inner_text())

    page.click("#btn-daily")
    check("v1.1: daily seed toggle switches OFF",
          page.locator("#daily-state").inner_text().strip() == "OFF" and page.evaluate("window.__CRA__.getSettings().dailySeed") is False)
    page.click("#btn-daily")
    check("v1.1: daily seed toggle switches back ON", page.locator("#daily-state").inner_text().strip() == "ON")

    # ---- 3-letter initials touch keypad
    page.click("#btn-initials")
    page.wait_for_selector("#modal-initials.open", timeout=3000)
    check("v1.1: on-screen initials keypad has 26 letter keys",
          page.locator("#initials-grid button[data-letter]").count() == 26)
    for ch in "ACE":
        page.click(f"#initials-grid button[data-letter='{ch}']")
    slots = [s.strip() for s in page.locator("#initials-slots .init-slot").all_inner_texts()]
    check("v1.1: initials keypad fills the 3 slots", slots == ["A", "C", "E"], str(slots))
    page.click("#initials-ok")
    page.wait_for_timeout(150)
    check("v1.1: initials OK sets the player tag", page.input_value("#tag-input") == "ACE")
    shot(page, "01b-attract-v11.png")

    # ---- today's ghost: the real bot plays the daily course, stored like any run
    ghost = page.evaluate("""async () => {
      const eng = await import('./js/engine.js');
      const daily = await import('./js/daily.js');
      const lb = await import('./js/leaderboard.js');
      const bot = await import('./tests/bot.js');
      const cfg = await import('./js/config.js');
      const day = lb.dayKey();
      const seed = daily.dailySeed(day);
      const run = bot.runBot(seed, bot.SIM_PROFILES[2]);
      const s = run.summary;
      lb.addEntry({
        id: 'ghost-daily-1', tag: 'RVL', score: s.score, tier: cfg.tierFor(s.score).key, seed,
        inputs: run.inputs.map(eng.encodeInput), ts: Date.now(),
        breakdown: {
          flick: { score: s.flick.score, hits: s.flick.hits, missClicks: s.flick.missClicks, expires: s.flick.expires, bestStreak: s.flick.bestStreak, avgMs: s.flick.avgMs, accuracy: Number(s.flick.accuracy.toFixed(3)) },
          react: { score: s.react.score, avgMs: s.react.avgMs, bestMs: s.react.bestMs, hits: s.react.hits, early: s.react.early, timeouts: s.react.timeouts, trials: s.react.trials },
          steal: { score: s.steal.score, perfects: s.steal.perfects, goods: s.steal.goods, misses: s.steal.misses, hits: s.steal.hits, reps: s.steal.reps },
        },
      });
      return { seed, score: s.score, inputs: run.inputs.length };
    }""")
    page.reload(wait_until="networkidle")
    page.wait_for_function("window.__CRA__ && document.fonts.status === 'loaded'", timeout=15000)
    page.wait_for_timeout(250)
    ghost_line = page.locator("#daily-ghost").inner_text()
    check("v1.1: attract shows today's ghost to beat",
          "RVL" in ghost_line and f"{ghost['score']:,}" in ghost_line, ghost_line)

    # ---- Ghost Duel: default run is the daily course, ghost races in lockstep
    page.fill("#tag-input", "ACE")
    page.click("#btn-start")
    wait_for_screen(page, "game")
    page.wait_for_timeout(800)
    try:
        page.wait_for_function("window.__CRA__.getGhost() && window.__CRA__.getGhost().score > 0", timeout=6000)
    except Exception:
        pass
    run_seed = page.evaluate("window.__CRA__.getEngine().seed")
    gh = page.evaluate("window.__CRA__.getGhost()")
    check("v1.1: default run uses today's daily seed", run_seed == daily["seed"], f"seed {run_seed}")
    check("v1.1: Ghost Duel HUD shows the ghost tag",
          page.locator("#duel-ghost").is_visible() and "RVL" in page.locator("#duel-ghost").inner_text())
    check("v1.1: ghost replay advances alongside the live engine", gh is not None and gh["score"] > 0,
          str(gh))
    check("v1.1: live delta chip shows ahead/behind",
          page.locator("#duel-delta").is_visible() and
          ("+" in page.locator("#duel-delta-text").inner_text() or "-" in page.locator("#duel-delta-text").inner_text() or "±" in page.locator("#duel-delta-text").inner_text()),
          page.locator("#duel-delta").inner_text().replace("\n", " "))

    # hit a few FLICK targets like a player: own score + delta move together
    clicked = set()
    t_end = time.time() + 6
    while len(clicked) < 3 and time.time() < t_end:
        st = read_state(page)
        if st and st.get("phase") == "flick" and st.get("target"):
            tg = st["target"]
            if tg["id"] not in clicked and st["t"] >= tg["spawnT"] + 220:
                page.mouse.click(tg["x"], tg["y"])
                clicked.add(tg["id"])
        page.wait_for_timeout(12)
    page.wait_for_timeout(120)
    me = page.evaluate("window.__CRA__.getEngine().totalScore()")
    gh2 = page.evaluate("window.__CRA__.getGhost()")
    delta_txt = page.locator("#duel-delta-text").inner_text().strip()
    check("v1.1: player hits score while the ghost keeps racing (live delta)",
          len(clicked) >= 2 and me > 0 and gh2["score"] >= gh["score"] and
          (delta_txt.startswith("+") or delta_txt.startswith("-")),
          f"hits {len(clicked)} · you {me} · ghost {gh2['score']} · delta {delta_txt}")
    shot(page, "02b-game-ghost-duel.png")

    page.evaluate("window.__CRA__.goAttract()")
    wait_for_screen(page, "attract")

    # ---- idle auto-play demo (AI bot plays today's course)
    t0 = time.time()
    page.wait_for_function("window.__CRA__.getDemo().running", timeout=9000)
    idle_wait = time.time() - t0
    page.wait_for_timeout(1500)
    demo = page.evaluate("window.__CRA__.getDemo()")
    box = page.locator("#attract-demo").bounding_box()
    check("v1.1: idle attract starts the auto-play demo after ~5 s",
          idle_wait < 7.5 and demo["running"] and demo["t"] > 1200 and demo["score"] > 0,
          f"after {idle_wait:.1f}s · {demo}")
    check("v1.1: auto-play demo overlay covers the viewport",
          box is not None and box["width"] >= 1439 and box["height"] >= 899, str(box))
    shot(page, "04b-attract-demo.png")
    page.mouse.click(720, 450)
    page.wait_for_timeout(250)
    check("v1.1: touching the demo returns to the attract menu",
          page.evaluate("window.__CRA__.getScreen()") == "attract" and
          page.evaluate("window.__CRA__.getDemo().running") is False and page.locator("#attract-demo").is_hidden())

    # ---- QR take-home link on the share card (rendered + decoded)
    card = page.evaluate("""async () => {
      const sc = await import('./js/sharecard.js');
      const daily = await import('./js/daily.js');
      const cfg = await import('./js/config.js');
      const canvas = document.createElement('canvas');
      document.body.appendChild(canvas);
      const entry = { seed: 2819473021, tag: 'ACE', score: 12500 };
      const url = daily.shareUrlFor(entry);
      await sc.drawShareCard(canvas, {
        tag: 'ACE', score: 12500, tier: cfg.tierFor(12500), ts: Date.now(), seed: entry.seed, url, daily: true,
        flick: { score: 5375, hits: 47, accuracy: 0.96, avgMs: 284 },
        react: { score: 4535, avgMs: 193, bestMs: 183 },
        steal: { score: 2590, perfects: 3, goods: 2, misses: 1 },
      });
      const data = canvas.toDataURL('image/png');
      canvas.remove();
      return { url, data };
    }""")
    png = base64.b64decode(card["data"].split(",", 1)[1])
    check("v1.1: share-card URL carries seed + tag + score",
          card["url"].endswith("?seed=2819473021&tag=ACE&score=12500"), card["url"])
    decoded = ""
    try:
        import cv2
        import numpy as np
        img = cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_COLOR)
        decoded, _pts, _ = cv2.QRCodeDetector().detectAndDecode(img)
    except ImportError:
        log_event("cv2 not installed — QR pixels not decoded here (matrix covered by unit tests)")
    if decoded or "cv2" in sys.modules:
        check("v1.1: QR code embedded in the share card decodes to the link",
              decoded == card["url"], decoded[:80])

    # ---- challenge link from the QR boots straight into the same course
    page.goto(f"{base}/?seed={daily['seed']}&tag=ACE&score=12345", wait_until="networkidle")
    page.wait_for_function("window.__CRA__ && document.fonts.status === 'loaded'", timeout=15000)
    page.wait_for_timeout(200)
    banner = page.locator("#challenge-banner")
    check("v1.1: challenge link shows the challenge banner on attract",
          banner.is_visible() and "ACE" in banner.inner_text() and "12,345" in banner.inner_text(),
          banner.inner_text().replace("\n", " "))
    page.click("#btn-start")
    wait_for_screen(page, "game")
    page.wait_for_timeout(300)
    check("v1.1: challenge link starts the challenger's course with its ghost",
          page.evaluate("window.__CRA__.getEngine().seed") == daily["seed"] and
          page.locator("#duel-ghost").is_visible())
    ctx.close()
    return {"ghost": ghost, "idle_wait": round(idle_wait, 2)}


def v12_flow(browser, base):
    """v1.2: the 16:9 TV layout at 1920×1080 and the 2P Hotseat duel.

    One 1920×1080 context: ?tv=1 lays the attract / game / board / display out
    for a 16:9 booth monitor, then 2P Hotseat runs player 1 clean, locks the
    run, hands the device to player 2 on the same seed (player 1's run is the
    ghost) and declares the final verdict.
    """
    print("\n== v1.2 16:9 TV mode · 2P Hotseat duel ==")
    ctx = browser.new_context(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
    page = ctx.new_page()
    page.on("pageerror", lambda e: ERRORS.append(f"v12 pageerror: {e}"))
    page.on("console", lambda m: ERRORS.append(f"v12 console.error: {m.text}") if m.type == "error" else None)

    page.goto(f"{base}/?tv=1", wait_until="networkidle")
    page.wait_for_function("window.__CRA__ && document.fonts.status === 'loaded'", timeout=15000)
    page.wait_for_timeout(300)

    # ---- 16:9 TV mode: layout pass at 1920×1080
    tv = page.evaluate("""() => { const a = document.querySelector('.attract-main'); const t = document.querySelector('.title');
      return { on: document.body.classList.contains('tv-mode'), saved: window.__CRA__.getSettings().tvMode,
        docH: document.documentElement.scrollHeight, inH: innerHeight,
        docW: document.documentElement.scrollWidth, inW: innerWidth,
        mainFits: a.scrollHeight <= a.clientHeight + 1, titlePx: parseFloat(getComputedStyle(t).fontSize) }; }""")
    ver = page.evaluate("window.__CRA__.version")
    check("v1.2: ?tv=1 turns on the 16:9 TV layout", tv["on"] and tv["saved"] is True and tuple(int(x) for x in ver.split(".")) >= (1, 2), f"{ver} {tv}")
    check("v1.2: TV attract fits 1920×1080 with no scroll", tv["docH"] <= tv["inH"] and tv["docW"] <= tv["inW"] and tv["mainFits"], str(tv))
    check("v1.2: TV attract headline is scaled up for the booth monitor", tv["titlePx"] >= 180, f"{tv['titlePx']}px")
    shot(page, "01c-attract-tv-1920x1080.png")

    page.click("#btn-settings")
    page.wait_for_selector("#modal-settings.open", timeout=3000)
    check("v1.2: settings shows the 16:9 TV mode toggle ON", page.locator("#set-tv").inner_text().strip() == "ON")
    page.click("#set-tv")
    check("v1.2: TV mode toggle switches OFF",
          page.evaluate("document.body.classList.contains('tv-mode')") is False and page.locator("#set-tv").inner_text().strip() == "OFF")
    page.click("#set-tv")
    page.click("#modal-settings .modal-x")
    page.wait_for_timeout(150)
    check("v1.2: TV mode toggle switches back ON (footer button agrees)",
          page.evaluate("document.body.classList.contains('tv-mode')") is True and page.locator("#btn-tv-a").inner_text().strip() == "TV MODE: ON")

    page.fill("#tag-input", "TV1")
    page.click("#btn-start")
    wait_for_screen(page, "game")
    page.wait_for_timeout(500)
    tv_game = page.evaluate("""() => { const r = document.querySelector('#arena-wrap').getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom), inH: innerHeight,
        docW: document.documentElement.scrollWidth, inW: innerWidth }; }""")
    check("v1.2: TV game arena is bigger (>= 900 px) and fits the 1080 px screen",
          tv_game["w"] >= 900 and tv_game["bottom"] <= tv_game["inH"] and tv_game["docW"] <= tv_game["inW"], str(tv_game))
    shot(page, "02c-game-tv-1920x1080.png")
    page.evaluate("window.__CRA__.goAttract()")
    wait_for_screen(page, "attract")
    page.wait_for_timeout(200)

    # ---- 2P Hotseat: P1 plays a clean run, then P2 races P1's run
    check("v1.2: 2P Hotseat starts OFF",
          page.locator("#hotseat-state").inner_text().strip() == "OFF" and page.evaluate("window.__CRA__.getHotseat().on") is False)
    page.click("#btn-hotseat")
    hs = page.evaluate("window.__CRA__.getHotseat()")
    check("v1.2: 2P Hotseat toggle turns ON and explains the hand-off",
          hs["on"] and page.locator("#hotseat-info").is_visible() and "P1 PLAYS FIRST" in page.locator("#hotseat-info").inner_text(),
          page.locator("#hotseat-info").inner_text().replace("\n", " "))
    shot(page, "01d-attract-tv-hotseat-1920x1080.png")

    page.fill("#tag-input", "ACE")
    page.click("#btn-start")
    wait_for_screen(page, "game")
    page.wait_for_timeout(400)
    p1_seed = page.evaluate("window.__CRA__.getEngine().seed")
    check("v1.2: hotseat player 1 runs clean — no ghost on the course",
          page.evaluate("window.__CRA__.getHotseat().role") == "p1" and page.evaluate("window.__CRA__.getGhost()") is None
          and not page.locator("#duel-ghost").is_visible())

    log_event("hotseat: player 1 full run with real mouse / keyboard input…")
    play_full_run(page, mobile=False, flick_delay=255, react_delay=170, shot_prefix="")
    wait_for_screen(page, "result")
    page.wait_for_timeout(600)
    hs = page.evaluate("window.__CRA__.getHotseat()")
    banner = page.locator("#res-hotseat").inner_text()
    check("v1.2: P1 result locks player 1 and shows the hand-off banner",
          hs["stage"] == "p2turn" and hs["p1"] and hs["p1"]["tag"] == "ACE" and hs["p1"]["seed"] == p1_seed
          and page.locator("#res-hotseat").is_visible() and "PLAYER 1 LOCKED" in banner and f"{hs['p1']['score']:,}" in banner,
          banner.replace("\n", " ")[:140])
    check("v1.2: P1 result holds the auto-reset and offers PLAYER 2",
          page.locator("#btn-p2-run").is_visible() and page.locator("#res-hotseat-wait").is_visible()
          and page.locator("#res-next-text").is_hidden() and page.locator("#btn-again").inner_text().strip() == "PLAYER 2 ▸ SAME COURSE")
    page.wait_for_timeout(1200)
    check("v1.2: hand-off banner holds (no auto-reset while waiting for player 2)",
          page.evaluate("window.__CRA__.getScreen()") == "result" and page.evaluate("window.__CRA__.getHotseat().stage") == "p2turn")
    shot(page, "03b-result-hotseat-p1-locked.png")

    page.click("#btn-p2-run")
    wait_for_screen(page, "game")
    page.wait_for_timeout(600)
    p2_seed = page.evaluate("window.__CRA__.getEngine().seed")
    gh = page.evaluate("window.__CRA__.getGhost()")
    check("v1.2: PLAYER 2 runs the same seed with P1's run as the ghost",
          p2_seed == p1_seed and gh is not None and gh["tag"] == "ACE" and gh["label"] == "PLAYER 1"
          and page.locator("#duel-ghost").is_visible(),
          f"seed {p2_seed} vs {p1_seed} · ghost {gh}")
    check("v1.2: the ghost chip is relabelled PLAYER 1 for the duel",
          page.locator("#duel-ghost-k").inner_text().strip() == "PLAYER 1" and page.locator("#duel-ghost").is_visible(),
          page.locator("#duel-ghost").inner_text().replace("\n", " "))
    try:
        page.wait_for_function("window.__CRA__.getGhost() && window.__CRA__.getGhost().score > 0", timeout=6000)
    except Exception:
        pass
    gh2 = page.evaluate("window.__CRA__.getGhost()")
    check("v1.2: player 1's ghost replay advances beside player 2",
          gh2 is not None and gh2["score"] > 0 and gh2["entryScore"] == hs["p1"]["score"], str(gh2))
    shot(page, "02d-game-hotseat-p2-vs-player1.png")

    log_event("hotseat: player 2 full run with real mouse / keyboard input…")
    play_full_run(page, mobile=False, flick_delay=255, react_delay=170, shot_prefix="")
    wait_for_screen(page, "result")
    page.wait_for_timeout(700)
    hs = page.evaluate("window.__CRA__.getHotseat()")
    final = page.locator("#res-hotseat").inner_text()
    s1, s2 = hs["p1"]["score"], hs["p2"]["score"]
    expected = "PLAYER 1 WINS" if s1 > s2 else ("PLAYER 2 WINS" if s2 > s1 else "TIED")
    check("v1.2: final banner compares P1 and P2 and names the winner",
          hs["stage"] == "done" and hs["last"] and expected in final and "2P HOTSEAT · FINAL" in final
          and f"{s1:,}" in final and f"{s2:,}" in final,
          final.replace("\n", " ")[:160])
    check("v1.2: verdict matches the two stored scores",
          (hs["last"]["winner"] == "p1" and s1 > s2) or (hs["last"]["winner"] == "p2" and s2 > s1) or (hs["last"]["winner"] == "tie" and s1 == s2),
          f"P1 {s1} vs P2 {s2} → {hs['last']['verdict']}")
    check("v1.2: P2 result shows the VS PLAYER 1 line and restores the auto-reset",
          page.locator("#res-ghost").is_visible() and "PLAYER 1" in page.locator("#res-ghost").inner_text()
          and page.locator("#res-next-text").is_visible() and page.locator("#res-hotseat-wait").is_hidden()
          and page.locator("#btn-again").inner_text().strip() == "PLAY AGAIN",
          page.locator("#res-ghost").inner_text().replace("\n", " "))
    shot(page, "03c-result-hotseat-final.png")

    # TV board: fits 1920×1080
    page.evaluate("window.__CRA__.showScreen('board')")
    page.wait_for_timeout(300)
    board_tv = page.evaluate("""() => ({ docH: document.documentElement.scrollHeight, inH: innerHeight,
      docW: document.documentElement.scrollWidth, inW: innerWidth, rows: document.querySelectorAll('#board-list .board-row').length })""")
    check("v1.2: TV board lists both hotseat runs and fits 1920×1080",
          board_tv["rows"] >= 2 and board_tv["docH"] <= board_tv["inH"] + 1 and board_tv["docW"] <= board_tv["inW"], str(board_tv))
    shot(page, "07b-board-tv-1920x1080.png")

    page.evaluate("window.__CRA__.goAttract()")
    wait_for_screen(page, "attract")
    page.wait_for_timeout(250)
    info = page.locator("#hotseat-info").inner_text()
    check("v1.2: attract keeps the last duel result in the hotseat line", "LAST DUEL" in info and expected in info,
          info.replace("\n", " ")[:140])

    page.click("#btn-hotseat")
    check("v1.2: 2P Hotseat toggles back OFF and hides its line",
          page.evaluate("window.__CRA__.getHotseat().on") is False and page.locator("#hotseat-info").is_hidden())

    # with hotseat OFF the normal daily Ghost Duel is back (today's top run)
    page.click("#btn-start")
    wait_for_screen(page, "game")
    page.wait_for_timeout(400)
    normal = page.evaluate("window.__CRA__.getHotseat()")
    gh3 = page.evaluate("window.__CRA__.getGhost()")
    check("v1.2: hotseat OFF restores the normal daily Ghost Duel",
          normal["role"] is None and gh3 is not None and gh3["label"] == "GHOST" and page.locator("#duel-ghost-k").inner_text().strip() == "GHOST",
          str(gh3))
    page.evaluate("window.__CRA__.goAttract()")
    ctx.close()
    return {"p1": s1, "p2": s2, "verdict": hs["last"]["verdict"], "tv_arena": tv_game["w"], "title_px": tv["titlePx"]}


def v13_flow(browser, base):
    """v1.3: booth telemetry + the built-in soak test in the operator panel.

    Opens Settings, presses RUN SOAK TEST, checks the 500-run report is shown
    as SOAK PASS (500/500 completed, 500/500 replay-verified, 0 errors),
    persisted in localStorage across a reload, and that the automation surface
    exposes the telemetry summary.
    """
    print("\n== v1.3 booth telemetry · built-in soak test ==")
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    page = ctx.new_page()
    page.on("pageerror", lambda e: ERRORS.append(f"v13 pageerror: {e}"))
    page.on("console", lambda m: ERRORS.append(f"v13 console.error: {m.text}") if m.type == "error" else None)

    page.goto(f"{base}/", wait_until="networkidle")
    page.wait_for_function("window.__CRA__ && document.fonts.status === 'loaded'", timeout=15000)
    page.wait_for_timeout(300)
    _v13 = page.evaluate("window.__CRA__.version")
    check("v1.3: app reports version 1.3 or later", tuple(int(x) for x in _v13.split(".")) >= (1, 3), _v13)

    page.click("#btn-settings")
    page.wait_for_selector("#modal-settings.open", timeout=3000)
    check("v1.3: operator settings offers the booth soak test", page.locator("#set-soak").is_visible()
          and page.locator("#set-soak").inner_text().strip() == "RUN SOAK TEST")
    check("v1.3: no soak report is shown before the first run", page.locator("#soak-status").is_hidden())

    t0 = time.time()
    page.click("#set-soak")
    page.wait_for_function("(() => { const el = document.getElementById('soak-status'); return el && !el.hidden && /SOAK (PASS|FAIL)/.test(el.textContent); })()", timeout=60000)
    soak_secs = time.time() - t0
    line = page.locator("#soak-status").inner_text()
    rep = page.evaluate("window.__CRA__.getTelemetry().soak")
    check("v1.3: soak test runs 500 consecutive bot runs through the real engine",
          rep and rep["runs"] == 500 and rep["completed"] == 500 and rep["errors"] == 0,
          f"{rep['completed'] if rep else None}/{rep['runs'] if rep else None} completed, {rep['errors'] if rep else None} errors")
    check("v1.3: every soak run's replay reproduces its score",
          rep and rep["deterministic"] == 500 and rep["mismatch"] == [],
          f"{rep['deterministic'] if rep else None}/500 replay-verified")
    check("v1.3: soak report is shown on screen as SOAK PASS", "SOAK PASS" in line and "500/500" in line and "0 ERRORS" in line, line)
    check("v1.3: soak report includes score range/avg and ms per run",
          rep and rep["scoreMax"] > rep["scoreMin"] > 0 and rep["avgMsPerRun"] >= 0 and f"AVG {rep['scoreAvg']}" in line,
          f"score {rep['scoreMin'] if rep else 0}–{rep['scoreMax'] if rep else 0} avg {rep['scoreAvg'] if rep else 0} · {rep['avgMsPerRun'] if rep else 0} ms/run · {soak_secs:.2f}s wall")
    check("v1.3: soak report is persisted in localStorage", page.evaluate("(() => { try { const r = JSON.parse(localStorage.getItem('cra.soak.v1') || 'null'); return r && r.runs === 500 && r.pass === true; } catch (e) { return false; } })()"))
    shot(page, "17-settings-soak-test.png")

    # reload: the last soak report comes back in the operator panel
    page.reload(wait_until="networkidle")
    page.wait_for_function("window.__CRA__ && document.fonts.status === 'loaded'", timeout=15000)
    page.click("#btn-settings")
    page.wait_for_selector("#modal-settings.open", timeout=3000)
    check("v1.3: the last soak report returns after a reload", page.locator("#soak-status").is_visible()
          and "SOAK PASS" in page.locator("#soak-status").inner_text(),
          page.locator("#soak-status").inner_text()[:120])
    page.click("#modal-settings .modal-x")
    page.wait_for_timeout(150)

    # telemetry surface for the bench script: small soak call returns a report
    small = page.evaluate("window.__CRA__.runSoak({ runs: 6 })")
    check("v1.3: __CRA__.runSoak(opts) returns a verified report", small and small["runs"] == 6 and small["pass"] is True and small["deterministic"] == 6,
          str({k: small[k] for k in ("runs", "completed", "deterministic", "errors", "pass")} if small else None))
    ctx.close()
    return {"soak": {"runs": rep["runs"], "completed": rep["completed"], "deterministic": rep["deterministic"], "errors": rep["errors"],
                     "avgMsPerRun": rep["avgMsPerRun"], "scoreMin": rep["scoreMin"], "scoreMax": rep["scoreMax"], "scoreAvg": rep["scoreAvg"],
                     "tiers": rep["tiers"], "wallSecs": round(soak_secs, 2)}}


def v14_flow(browser, base):
    """v1.4: colour-blind safe palette + shape cues, verified board (tamper
    detection), booth stats and offline play from the service-worker cache.

    Part A (1440×900): toggle the Okabe–Ito palette (?cb=1 too) and check the
    renderer palette swaps and persists; play one full run in that palette;
    the boot-time board integrity pass re-simulates the run and reports
    VERIFIED; a score edited in localStorage is caught on the next load,
    flagged and hidden from the board; the operator panel shows booth stats.
    Part B (separate context): service worker ready → offline → reload boots
    the app shell from cache.
    """
    print("\n== v1.4 colour-blind palette · verified board · booth stats · offline ==")
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    page = ctx.new_page()
    page.on("pageerror", lambda e: ERRORS.append(f"v14 pageerror: {e}"))
    page.on("console", lambda m: ERRORS.append(f"v14 console.error: {m.text}") if m.type == "error" else None)

    page.goto(f"{base}/", wait_until="networkidle")
    page.wait_for_function("window.__CRA__ && document.fonts.status === 'loaded'", timeout=15000)
    page.wait_for_timeout(300)
    ver = page.evaluate("window.__CRA__.version")
    check("v1.4: app reports version 1.4.x", ver.startswith("1.4"), ver)
    check("v1.4: colour-blind palette is OFF by default (standard palette)",
          page.evaluate("window.__CRA__.getSettings().colorBlind") is False
          and page.evaluate("window.__CRA__.getPalette()") == "default")

    # ---- colour-blind safe palette toggle
    page.click("#btn-settings")
    page.wait_for_selector("#modal-settings.open", timeout=3000)
    check("v1.4: operator settings offers the colour-blind safe palette toggle",
          page.locator("#set-cb").is_visible() and page.locator("#set-cb").inner_text().strip() == "OFF")
    page.click("#set-cb")
    cb = page.evaluate("""({ s: window.__CRA__.getSettings().colorBlind, p: window.__CRA__.getPalette(),
        body: document.body.classList.contains('cb-mode'), btn: document.getElementById('set-cb').textContent.trim(),
        pal: window.__CRA__.getRenderer().palette })""")
    check("v1.4: toggle swaps the renderer to the Okabe–Ito palette (body class + persisted setting)",
          cb["s"] is True and cb["p"] == "cb" and cb["body"] and cb["btn"] == "ON", str({k: cb[k] for k in ("s", "p", "body", "btn")}))
    check("v1.4: cb palette enables shape cues and uses Okabe–Ito orange/vermillion/sky blue",
          cb["pal"]["cues"] is True and cb["pal"]["gold"] == "#E69F00" and cb["pal"]["danger"] == "#D55E00" and cb["pal"]["ok"] == "#56B4E9",
          str({k: cb["pal"][k] for k in ("key", "cues", "ok", "gold", "danger")}))
    shot(page, "18-settings-v14-colourblind.png")
    page.click("#modal-settings .modal-x")
    page.wait_for_timeout(150)

    page.reload(wait_until="networkidle")
    page.wait_for_function("window.__CRA__ && document.fonts.status === 'loaded'", timeout=15000)
    check("v1.4: colour-blind palette persists across a reload", page.evaluate("window.__CRA__.getPalette()") == "cb"
          and page.evaluate("window.__CRA__.getSettings().colorBlind") is True)

    # ---- one full run in the colour-blind palette (screenshots show the cues)
    page.fill("#tag-input", "CBP1")
    page.click("#btn-start")
    wait_for_screen(page, "game")
    page.wait_for_timeout(400)
    play_full_run(page, shot_prefix="18-cb")
    wait_for_screen(page, "result")
    page.wait_for_timeout(300)
    run_info = page.evaluate("(() => { const r = window.__CRA__.getRun(); return r ? { tag: r.entry.tag, score: r.entry.score, inputs: r.entry.inputs.length } : null; })()")
    check("v1.4: a full run completes in the colour-blind palette with a recorded input log",
          run_info and run_info["tag"] == "CBP1" and run_info["score"] > 0 and run_info["inputs"] > 10, str(run_info))
    shot(page, "18-cb-result.png")

    # ---- board integrity: the saved run is re-simulated at boot/after the run
    rep = page.evaluate("window.__CRA__.getIntegrity()")
    check("v1.4: board integrity re-simulates the stored run and every replay matches",
          rep and rep["checked"] == 1 and rep["verified"] == 1 and rep["tampered"] == 0 and rep["pass"] is True,
          f"checked {rep['checked'] if rep else None} · verified {rep['verified'] if rep else None} · tampered {rep['tampered'] if rep else None} · {rep['ms'] if rep else None} ms")

    page.click("#btn-board-r")
    wait_for_screen(page, "board")
    page.wait_for_timeout(200)
    board_txt = page.locator("#board-integrity").inner_text()
    check("v1.4: the leaderboard shows the replay-verified board banner",
          "BOARD VERIFIED" in board_txt and "1/1 REPLAYS MATCH" in board_txt and "0 TAMPERED" in board_txt, board_txt)
    check("v1.4: the verified run is listed on the board", page.locator("#board-list li").count() == 1)
    shot(page, "19-board-verified.png")
    page.click("#btn-board-back")
    wait_for_screen(page, "attract")
    page.wait_for_timeout(150)

    # ---- booth stats + integrity status in the operator panel
    page.click("#btn-settings")
    page.wait_for_selector("#modal-settings.open", timeout=3000)
    integ_txt = page.locator("#integrity-status").inner_text()
    stats_txt = page.locator("#booth-stats").inner_text()
    check("v1.4: settings shows the integrity report (re-simulated in ms)",
          "BOARD VERIFIED" in integ_txt and "RE-SIMULATED IN" in integ_txt, integ_txt[:140])
    check("v1.4: settings shows today's booth stats (runs · players · avg · runs/hr)",
          stats_txt.startswith("TODAY · 1 RUN · 1 PLAYER") and "AVG " in stats_txt and "/HR" in stats_txt, stats_txt[:140])
    page.evaluate("document.querySelector('#modal-settings .modal-card').scrollTop = 99999")
    page.wait_for_timeout(150)
    shot(page, "20-settings-v14-integrity-stats.png")
    page.click("#modal-settings .modal-x")
    page.wait_for_timeout(150)
    bs = page.evaluate("window.__CRA__.getBoothStats()")
    check("v1.4: __CRA__.getBoothStats() reports the day's run", bs and bs["runs"] == 1 and bs["players"] == 1 and bs["best"] == run_info["score"], str(bs))

    # ---- tamper test: edit the stored score, reload → flagged and hidden
    orig_score = run_info["score"]
    page.evaluate("""() => { const b = JSON.parse(localStorage.getItem('cra.leaderboard.v1'));
        b.entries[0].score = b.entries[0].score + 5000;
        localStorage.setItem('cra.leaderboard.v1', JSON.stringify(b)); return b.entries[0].score; }""")
    page.reload(wait_until="networkidle")
    page.wait_for_function("window.__CRA__ && document.fonts.status === 'loaded'", timeout=15000)
    rep2 = page.evaluate("window.__CRA__.getIntegrity()")
    check("v1.4: an edited score fails the replay check on the next load (flagged, not verified)",
          rep2 and rep2["tampered"] == 1 and rep2["verified"] == 0 and rep2["pass"] is False
          and rep2["flagged"][0]["replayScore"] == orig_score,
          f"tampered {rep2['tampered'] if rep2 else None} · replay {rep2['flagged'][0]['replayScore'] if rep2 and rep2['flagged'] else None} vs stored {rep2['flagged'][0]['score'] if rep2 and rep2['flagged'] else None}")
    page.evaluate("window.__CRA__.showScreen('board')")
    wait_for_screen(page, "board")
    page.wait_for_timeout(200)
    tamper_txt = page.locator("#board-integrity").inner_text()
    check("v1.4: the tampered entry is hidden from the rankings and the banner says TAMPERED HIDDEN",
          page.locator("#board-list li").count() == 0 and page.locator("#board-empty").is_visible()
          and "1 TAMPERED HIDDEN" in tamper_txt, tamper_txt)
    shot(page, "21-board-tamper-hidden.png")
    page.evaluate("window.__CRA__.showScreen('display')")
    wait_for_screen(page, "display")
    page.wait_for_timeout(300)
    disp_day = page.locator("#display-day").inner_text()
    check("v1.4: the booth display reports the verification state too", "VERIFIED" in disp_day, disp_day)

    # palette toggles back OFF
    page.evaluate("window.__CRA__.showScreen('attract')")
    wait_for_screen(page, "attract")
    page.wait_for_timeout(150)
    page.click("#btn-settings")
    page.wait_for_selector("#modal-settings.open", timeout=3000)
    page.click("#set-cb")
    check("v1.4: palette toggle switches back to the standard palette",
          page.evaluate("window.__CRA__.getPalette()") == "default"
          and page.evaluate("window.__CRA__.getSettings().colorBlind") is False
          and page.evaluate("document.body.classList.contains('cb-mode')") is False)
    ctx.close()

    # ---- Part B: offline boot from the service-worker cache
    ctx2 = browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=1)
    p2 = ctx2.new_page()
    p2.on("pageerror", lambda e: ERRORS.append(f"v14-offline pageerror: {e}"))
    p2.on("console", lambda m: ERRORS.append(f"v14-offline console.error: {m.text}") if m.type == "error" else None)
    p2.goto(f"{base}/", wait_until="networkidle")
    p2.wait_for_function("window.__CRA__ && document.fonts.status === 'loaded'", timeout=15000)
    sw = p2.evaluate("""async () => { if (!('serviceWorker' in navigator)) return { ok: false };
        const reg = await navigator.serviceWorker.ready; return { ok: true, active: !!reg.active,
          controller: !!navigator.serviceWorker.controller }; }""")
    if sw.get("ok") and not sw.get("controller"):
        p2.reload(wait_until="networkidle")
        p2.wait_for_function("window.__CRA__ && document.fonts.status === 'loaded'", timeout=15000)
        sw = p2.evaluate("""async () => { const reg = await navigator.serviceWorker.ready;
            return { ok: true, active: !!reg.active, controller: !!navigator.serviceWorker.controller }; }""")
    check("v1.4: service worker is active and controlling the page", sw.get("ok") and sw.get("active") and sw.get("controller"), str(sw))
    ctx2.set_offline(True)
    try:
        p2.reload(wait_until="domcontentloaded", timeout=20000)
        p2.wait_for_function("window.__CRA__ && window.__CRA__.version", timeout=15000)
        off = p2.evaluate("({ v: window.__CRA__.version, screen: window.__CRA__.getScreen(), title: document.title, online: navigator.onLine })")
        check("v1.4: offline reload boots the app shell from the service-worker cache",
              off["v"].startswith("1.4") and off["screen"] == "attract" and off["online"] is False, str(off))
        p2.wait_for_timeout(300)
        shot(p2, "22-offline-boot.png")
    finally:
        ctx2.set_offline(False)
    ctx2.close()

    return {"integrity": {"checked": rep["checked"], "verified": rep["verified"], "tampered": rep["tampered"], "ms": rep["ms"]},
            "tamperCapture": {"flagged": rep2["tampered"], "replayScore": rep2["flagged"][0]["replayScore"] if rep2["flagged"] else None},
            "offline": off if 'off' in dir() else None}


# ---------------------------------------------------------------------- main

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default=None, help="test a deployed URL instead of the local files")
    ap.add_argument("--headed", action="store_true")
    ap.add_argument("--flows", default="desktop,mobile,v11,v12,v13,v14",
                    help="comma-separated flows to run: desktop,mobile,v11,v12,v13,v14 (default: all)")
    ap.add_argument("--report-out", default=str(ROOT / "tests" / "e2e-report.json"),
                    help="where to write the JSON report (default: tests/e2e-report.json)")
    args = ap.parse_args()
    flows = [f.strip() for f in args.flows.split(",") if f.strip()]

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
                if "desktop" in flows:
                    report["desktop"] = desktop_flow(browser, base)
                if "mobile" in flows:
                    report["mobile"] = mobile_flow(browser, base)
                if "v11" in flows:
                    report["v11"] = v11_flow(browser, base)
                if "v12" in flows:
                    report["v12"] = v12_flow(browser, base)
                if "v13" in flows:
                    report["v13"] = v13_flow(browser, base)
                if "v14" in flows:
                    report["v14"] = v14_flow(browser, base)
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
    Path(args.report_out).write_text(json.dumps(report, indent=2, ensure_ascii=False))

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
