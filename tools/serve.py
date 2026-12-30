#!/usr/bin/env python3
"""Tiny static server for local playtesting.

Usage:
    python3 tools/serve.py [port]     # default port 8000
Then open http://localhost:8000/

Sends no-cache headers so edits show up on refresh. (ES modules and the
service worker need http(s); opening index.html via file:// will not work.)
"""
import http.server
import os
import socketserver
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, max-age=0")
        super().end_headers()

    def log_message(self, fmt, *args):  # keep the console quiet
        pass


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    httpd = Server(("0.0.0.0", port), Handler)
    print(f"Cloud9 Reflex Arena dev server -> http://localhost:{port}/")
    print("Press Ctrl+C to stop.")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
