#!/usr/bin/env python3
"""Regenerate the raster assets from the SVG sources.

    python3 tools/make_assets.py

Writes:
    assets/icon-192.png   (PWA icon)
    assets/icon-512.png   (PWA icon, maskable-friendly)
    assets/og-image.png   (1200x630 social preview, from tools/og.html)

Needs Playwright + Chromium (see tests/e2e.py for the same dependency).
"""
import http.server
import socketserver
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, fmt, *args):
        pass


def main():
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), QuietHandler)
    srv.daemon_threads = True
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{port}"
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page(viewport={"width": 1200, "height": 630})
            page.goto(f"{base}/tools/og.html", wait_until="networkidle")
            page.wait_for_function("document.fonts.status === 'loaded'")
            page.wait_for_timeout(300)
            page.screenshot(path=str(ROOT / "assets" / "og-image.png"), clip={"x": 0, "y": 0, "width": 1200, "height": 630})
            print("wrote assets/og-image.png")

            for size in (192, 512):
                ip = browser.new_page(viewport={"width": size, "height": size})
                ip.goto(f"{base}/tools/icon.html", wait_until="networkidle")
                ip.wait_for_timeout(200)
                ip.screenshot(path=str(ROOT / "assets" / f"icon-{size}.png"), omit_background=True,
                              clip={"x": 0, "y": 0, "width": size, "height": size})
                print(f"wrote assets/icon-{size}.png")
                ip.close()
            browser.close()
    finally:
        srv.shutdown()


if __name__ == "__main__":
    main()
