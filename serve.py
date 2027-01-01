#!/usr/bin/env python3
"""Serve the annulus page and pass a short list of /api requests to open_health.

open_health does not allow other origins to call it, so the page cannot fetch it
directly. This server answers on 127.0.0.1 only, serves ./web, and forwards exactly
the requests the page needs. Nothing else is forwarded: in particular the endpoint
that discloses the ring key is never reachable through here.
"""

import argparse
import http.client
import mimetypes
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")
ALLOWED = {
    ("GET", "/api/summary"),
    ("GET", "/api/hourly-hr"),
    ("POST", "/api/sync"),
    ("POST", "/api/sync-stream"),
    ("POST", "/api/live-hr"),
}
# Requests that are answered line by line while the ring is connected.
STREAMED = {"/api/live-hr", "/api/sync-stream"}


class Handler(BaseHTTPRequestHandler):
    upstream = ("127.0.0.1", 8090)
    protocol_version = "HTTP/1.0"  # one request per connection; the body ends at close

    def log_message(self, fmt, *args):
        pass

    def plain(self, status, text):
        body = text.encode()
        self.send_response(status)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path.startswith("/api/"):
            return self.forward("GET", url)
        name = "index.html" if url.path == "/" else url.path.lstrip("/")
        path = os.path.realpath(os.path.join(WEB, name))
        if not path.startswith(os.path.realpath(WEB) + os.sep) or not os.path.isfile(path):
            return self.plain(404, "not found")
        with open(path, "rb") as f:
            body = f.read()
        self.send_response(200)
        self.send_header("Content-Type", mimetypes.guess_type(path)[0] or "application/octet-stream")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        url = urlsplit(self.path)
        # A page on another site cannot set this header without a preflight that is
        # never approved here, so only the annulus page itself can start a sync or a
        # live reading. open_health guards its own endpoints the same way.
        if self.headers.get("X-Annulus") is None:
            return self.plain(403, "forbidden")
        self.forward("POST", url)

    def forward(self, method, url):
        if (method, url.path) not in ALLOWED:
            return self.plain(404, "not found")
        target = url.path + ("?" + url.query if url.query else "")
        headers = {"x-oura-dash": "1"} if method == "POST" else {}
        conn = http.client.HTTPConnection(*self.upstream, timeout=600)
        try:
            conn.request(method, target, headers=headers)
            resp = conn.getresponse()
        except OSError:
            conn.close()
            return self.plain(502, "open_health is not answering")
        try:
            self.send_response(resp.status)
            self.send_header("Content-Type", resp.getheader("Content-Type", "application/json"))
            self.send_header("Cache-Control", "no-store")
            if url.path in STREAMED:
                self.end_headers()
                while True:
                    line = resp.readline()
                    if not line:
                        break
                    self.wfile.write(line)
                    self.wfile.flush()
            else:
                body = resp.read()
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass  # the page stopped listening; closing upstream ends the reading
        finally:
            conn.close()


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--port", type=int, default=8091)
    ap.add_argument("--open-health", default="127.0.0.1:8090", help="host:port of the open_health dashboard")
    args = ap.parse_args()
    host, _, port = args.open_health.partition(":")
    Handler.upstream = (host, int(port or 8090))
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"annulus: http://127.0.0.1:{args.port}  (reading open_health at {host}:{port or 8090})")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
