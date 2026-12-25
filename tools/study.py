# Copyright 2026 Jielin Xu
# SPDX-License-Identifier: Apache-2.0
"""Optional loopback study server. No credentials in config files or logs."""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import build_opener, HTTPRedirectHandler, ProxyHandler, Request

ROOT = Path(__file__).resolve().parents[1]
STATIC = {"index.html", "assets/app.js", "assets/style.css", "assets/tutor.js",
          "data/course.js", "data/scripts.js"}
TYPES = {".html": "text/html", ".js": "text/javascript", ".css": "text/css"}
ENDPOINTS = {
    "/tutor/deepseek": "https://api.deepseek.com/chat/completions",
    "/tutor/openai": "https://api.openai.com/v1/chat/completions",
    "/tutor/ollama": "http://127.0.0.1:11434/v1/chat/completions",
}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def upstream(url, body, auth):
    headers = {"Content-Type": "application/json"}
    if auth:
        headers["Authorization"] = auth
    opener = build_opener(ProxyHandler({}), NoRedirect())
    req = Request(url, body, headers=headers, method="POST")
    with opener.open(req, timeout=85) as response:
        return response.read(2_000_000)


class Study(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def respond(self, code, body=b"{}", kind="application/json"):
        self.send_response(code)
        self.send_header("Content-Type", kind + "; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def allowed(self):
        return self.headers.get("Host") == f"127.0.0.1:{self.server.server_port}"

    def do_GET(self):
        path = self.path.split("?", 1)[0][1:] or "index.html"
        if not self.allowed() or path not in STATIC:
            return self.respond(404)
        file = ROOT / path
        body = file.read_bytes()
        if path == "index.html":
            body = body.replace(b"</head>", b'<meta name="local-tutor" content="enabled"></head>')
        self.respond(200, body, TYPES[file.suffix])

    def do_POST(self):
        if not self.allowed() or self.headers.get("Origin") != f"http://127.0.0.1:{self.server.server_port}":
            return self.respond(403)
        if self.path not in ENDPOINTS or self.headers.get_content_type() != "application/json":
            return self.respond(400)
        size = self.headers.get("Content-Length", "")
        if not size.isdecimal() or len(size) > 6 or not 0 < int(size) <= 65536:
            return self.respond(413)
        raw = self.rfile.read(int(size))
        auth = self.headers.get("Authorization", "")
        if auth and (not auth.startswith("Bearer ") or not auth.isascii() or not auth.isprintable()):
            return self.respond(400)
        try:
            data = json.loads(raw)
            if not isinstance(data, dict) or set(data) != {"model", "messages", "stream"}:
                return self.respond(400)
            if data["stream"] is not False or not isinstance(data["model"], str):
                return self.respond(400)
            if not isinstance(data["messages"], list) or not 1 <= len(data["messages"]) <= 2:
                return self.respond(400)
        except ValueError:
            return self.respond(400)
        try:
            result = upstream(ENDPOINTS[self.path], raw, auth)
        except HTTPError as err:
            return self.respond(err.code if 400 <= err.code < 600 else 502)
        except (OSError, ValueError):
            return self.respond(502)
        self.respond(200, result)


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 8765), Study) as server:
        print("AILearnPath  http://127.0.0.1:8765/   Ctrl+C to stop", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
