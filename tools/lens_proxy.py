#!/usr/bin/env python3
"""RUSKO Lens helper for your Mac.

Lets the Lens app on your phone use the free vision model in Ollama on this Mac.
Ollama refuses requests from web pages on other sites, so this small program sits in front of it:
it only passes on the two requests Lens makes (/api/tags and /api/chat), only from the
allowed web pages, and adds the headers the phone's browser needs.

Run:   python3 tools/lens_proxy.py            (listens on 127.0.0.1:11500)
Then:  tailscale serve --bg 11500             (gives it a private https address on your devices)

Allowed pages: any *.vercel.app site and localhost. To change, set LENS_ORIGINS, e.g.
  LENS_ORIGINS="https://rusko.vercel.app,http://localhost:8000" python3 tools/lens_proxy.py
"""
import fnmatch
import os
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get('LENS_PORT', '11500'))
OLLAMA = os.environ.get('OLLAMA_URL', 'http://127.0.0.1:11434')
ORIGINS = [o.strip() for o in os.environ.get('LENS_ORIGINS', 'https://*.vercel.app,http://localhost:*').split(',') if o.strip()]
PATHS = {'/api/tags': 'GET', '/api/chat': 'POST'}
MAX_BODY = 8 * 1024 * 1024


def allowed(origin):
    return bool(origin) and any(fnmatch.fnmatch(origin, pat) for pat in ORIGINS)


class Handler(BaseHTTPRequestHandler):
    def cors(self):
        origin = self.headers.get('Origin', '')
        if allowed(origin):
            self.send_header('Access-Control-Allow-Origin', origin)
            self.send_header('Vary', 'Origin')
            self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
            self.send_header('Access-Control-Allow-Headers', 'Content-Type')
            self.send_header('Access-Control-Max-Age', '600')

    def reply(self, code, body=b'', ctype='application/json'):
        self.send_response(code)
        self.cors()
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.reply(204 if allowed(self.headers.get('Origin')) else 403)

    def forward(self, method):
        path = self.path.split('?')[0]
        if PATHS.get(path) != method:
            return self.reply(404, b'{"error":"not found"}')
        if not allowed(self.headers.get('Origin')):
            return self.reply(403, b'{"error":"origin not allowed"}')
        data = None
        if method == 'POST':
            n = int(self.headers.get('Content-Length') or 0)
            if n > MAX_BODY:
                return self.reply(413, b'{"error":"too large"}')
            data = self.rfile.read(n)
        req = urllib.request.Request(OLLAMA + path, data=data, method=method,
                                     headers={'Content-Type': 'application/json'})
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                self.reply(r.status, r.read())
        except urllib.error.HTTPError as e:
            self.reply(e.code, e.read())
        except Exception:
            self.reply(502, b'{"error":"ollama not running"}')

    def do_GET(self):
        self.forward('GET')

    def do_POST(self):
        self.forward('POST')

    def log_message(self, fmt, *args):
        print('%s %s' % (self.address_string(), fmt % args))


if __name__ == '__main__':
    print(f'RUSKO Lens helper on http://127.0.0.1:{PORT} -> {OLLAMA}; allowed pages: {", ".join(ORIGINS)}')
    ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
