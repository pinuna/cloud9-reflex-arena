#!/usr/bin/env python3
"""Capture before/after UX screenshots for the two booth-feedback fixes:

  1. FLICK — a streak (combo chip) is live while a target sits in the top-right corner.
  2. STEAL — mobile 390px layout: where the HP gauge sits relative to the thumb zone.

Usage:
    python3 tools/ux_shots.py --variant before
    python3 tools/ux_shots.py --variant after

Screenshots land in docs/screenshots/ux-fix/. Playwright + Chromium required
(the same dependency as tests/e2e.py).
"""
import argparse
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tests"))
import e2e  # noqa: E402  (reuse the static server + screen helpers)

OUT = ROOT / "docs" / "screenshots" / "ux-fix"
OUT.mkdir(parents=True, exist_ok=True)

# Logical 1000x1000 boxes where the old in-arena combo chip used to sit
# (desktop 700px arena vs mobile 366px arena scale the same 14px/86px CSS chip
# to very different logical sizes), plus a disc margin of r + ring.
BEFORE_REGIONS = {
    "mobile": {"x_min": 700, "y_max": 220},
    "desktop": {"x_min": 760, "y_max": 165},
}

FIND_SEED_JS = """async ({ xMin, yMax, hitDelay }) => {
  const { ArenaEngine } = await import('./js/engine.js');
  const scan = (seed) => {
    const e = new ArenaEngine(seed);
    const spawns = [];
    let t = 0;
    while (e.phase === 'flick' && t <= 20000) {
      const evs = e.step(t);
      for (const ev of evs) {
        if (ev.type === 'target_spawn') {
          spawns.push({ id: ev.id, x: ev.x, y: ev.y, spawnT: ev.t, streak: e.flick.streak });
        }
      }
      const tg = e.flick.active;
      if (tg && t >= tg.spawnT + hitDelay) e.input(t, { kind: 'pointer', x: tg.x, y: tg.y });
      t += 10;
    }
    return spawns;
  };
  for (let seed = 1000; seed < 6000; seed++) {
    const spawns = scan(seed);
    const hit = spawns.find(s => s.streak >= 2 && s.x > xMin && s.y < yMax && s.spawnT < 18000);
    if (hit) return { seed, id: hit.id, x: hit.x, y: hit.y, spawnT: hit.spawnT, streak: hit.streak };
  }
  return null;
}"""

STATE_JS = """() => {
  const C = window.__CRA__;
  if (!C) return null;
  const e = C.getEngine();
  const out = { screen: C.getScreen(), hasEngine: !!e };
  if (e) {
    out.phase = e.phase; out.t = e.now; out.completed = e.completed;
    out.streak = e.flick ? e.flick.streak : 0;
    if (e.phase === 'flick' && e.flick.active) {
      const tg = e.flick.active;
      const p = C.logicalToClient(tg.x, tg.y);
      out.target = { id: tg.id, x: p.x, y: p.y, lx: tg.x, ly: tg.y, spawnT: tg.spawnT };
    }
    if (e.phase === 'react') {
      out.react = { status: e.react.status, trial: e.react.trial, goT: e.react.goT };
    }
    if (e.phase === 'steal') {
      const s = e.steal;
      out.steal = { status: s.status, rep: s.rep, armT: s.armT, drainMs: s.drainMs,
                    center: s.center, half: s.half, hp: e.stealHp(e.now) };
    }
  }
  const cv = document.getElementById('arena-canvas');
  const r = cv.getBoundingClientRect();
  out.arenaCenter = [r.left + r.width / 2, r.top + r.height / 2];
  out.arenaRect = { x: r.x, y: r.y, w: r.width, h: r.height };
  const combo = document.getElementById('combo-chip');
  if (combo && !combo.hidden) {
    const cr = combo.getBoundingClientRect();
    out.combo = { x: cr.x, y: cr.y, w: cr.width, h: cr.height };
  }
  const btn = document.getElementById('btn-strike');
  if (btn && !btn.hidden) {
    const br = btn.getBoundingClientRect();
    out.strikeBtn = { x: br.x, y: br.y, w: br.width, h: br.height };
  }
  return out;
}"""


def read_state(page):
    return page.evaluate(STATE_JS)


def find_seed(page, base, region):
    page.goto(f"{base}/", wait_until="networkidle")
    page.wait_for_function("window.__CRA__", timeout=15000)
    return page.evaluate(FIND_SEED_JS, {"xMin": region["x_min"], "yMax": region["y_max"], "hitDelay": 120})


def play_until_steal(page, base, seed, focus_target_id, mobile, shot_flick_path, shot_steal_path):
    """Start a run, hit FLICK targets fast (streak), screenshot the FLICK focus
    target while it is live, then breeze through REACT and stop in STEAL."""
    page.goto(f"{base}/?seed={seed}", wait_until="networkidle")
    page.wait_for_function("window.__CRA__ && document.fonts.status === 'loaded'", timeout=15000)
    page.wait_for_timeout(300)
    page.fill("#tag-input", "ACE")
    if mobile:
        page.locator("#btn-start").tap()
    else:
        page.click("#btn-start")
    e2e.wait_for_screen(page, "game")
    page.wait_for_timeout(250)

    clicked = set()
    react_done = set()
    flick_shot_done = False
    flick_shot_info = None
    t0 = time.time()
    while time.time() - t0 < 100:
        st = read_state(page)
        if not st:
            page.wait_for_timeout(10)
            continue
        phase = st.get("phase")
        if phase == "flick" and st.get("target"):
            tg = st["target"]
            if tg["id"] == focus_target_id and not flick_shot_done and st["t"] >= tg["spawnT"] + 180:
                page.screenshot(path=str(shot_flick_path))
                flick_shot_done = True
                flick_shot_info = st
                print(f"    · flick shot: target logical=({tg['lx']:.0f},{tg['ly']:.0f}) streak={st['streak']} "
                      f"combo={st.get('combo')} arena={st['arenaRect']}")
            focus_waiting = tg["id"] == focus_target_id and not flick_shot_done
            if tg["id"] not in clicked and st["t"] >= tg["spawnT"] + 150 and not focus_waiting:
                if mobile:
                    page.touchscreen.tap(tg["x"], tg["y"])
                else:
                    page.mouse.click(tg["x"], tg["y"])
                clicked.add(tg["id"])
        elif phase == "react":
            r = st.get("react") or {}
            if r.get("status") == "go" and r["trial"] not in react_done:
                if st["t"] >= r["goT"] + 130:
                    cx, cy = st["arenaCenter"]
                    if mobile:
                        page.touchscreen.tap(cx, cy)
                    else:
                        page.mouse.click(cx, cy)
                    react_done.add(r["trial"])
            elif r.get("status") == "feedback" and r["trial"] not in react_done:
                react_done.add(r["trial"])
        elif phase == "steal":
            s = st.get("steal") or {}
            if s.get("status") == "active":
                t_center = s["armT"] + s["drainMs"] * (1 - s["center"] / 100)
                if st["t"] >= t_center - s["drainMs"] * (s["half"] * 0.35 / 100):
                    page.wait_for_timeout(30)
                    st2 = read_state(page)
                    page.screenshot(path=str(shot_steal_path))
                    print(f"    · steal shot: rep={s['rep']} hp={st2['steal']['hp']:.1f} "
                          f"center={s['center']:.1f}±{s['half']} arena={st2['arenaRect']} "
                          f"strikeBtn={st2.get('strikeBtn')}")
                    return flick_shot_info, st2
        page.wait_for_timeout(4)
    raise RuntimeError("steal phase not reached in time")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--variant", choices=["before", "after"], required=True)
    ap.add_argument("--only", choices=["mobile", "desktop"], default=None)
    args = ap.parse_args()

    srv, base = e2e.start_server()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            for kind, vp, mobile in (
                ("mobile", {"width": 390, "height": 844}, True),
                ("desktop", {"width": 1440, "height": 900}, False),
            ):
                if args.only and args.only != kind:
                    continue
                print(f"== {args.variant} · {kind} {vp['width']}x{vp['height']} ==")
                shot_flick_path = OUT / f"{args.variant}-flick-{kind}.png"
                shot_steal_path = OUT / f"{args.variant}-steal-{kind}.png"
                ctx = browser.new_context(
                    viewport=vp, device_scale_factor=2 if mobile else 1,
                    is_mobile=mobile, has_touch=mobile,
                )
                page = ctx.new_page()
                page.set_default_timeout(15000)

                if args.variant == "before":
                    region = BEFORE_REGIONS[kind]
                    info = find_seed(page, base, region)
                    if not info:
                        raise RuntimeError("no seed found for the before region")
                    print(f"    · seed {info['seed']} target#{info['id']} at logical "
                          f"({info['x']:.0f},{info['y']:.0f}) streak={info['streak']}")
                    seed, focus_id = info["seed"], info["id"]
                else:
                    info = find_seed(page, base, {"x_min": 0, "y_max": 1000})
                    print(f"    · seed {info['seed']} (streak shot on target #{info['id']})")
                    seed, focus_id = info["seed"], info["id"]

                play_until_steal(page, base, seed, focus_id, mobile, shot_flick_path, shot_steal_path)
                ctx.close()
            browser.close()
    finally:
        srv.shutdown()
    print("done ->", OUT)


if __name__ == "__main__":
    main()
