import http.server, os, re, sys

ROOT = sys.argv[1]
HARNESS = sys.argv[2]
RESULT = sys.argv[3]
# Optional fourth argument: a script injected before the first src/ script tag in index.html (the replay's fake clock).
PRE = sys.argv[4] if len(sys.argv) > 4 and sys.argv[4] else None
SRC_TAG = re.compile(r'<script src="src/[^"]*"></script>')
TYPES = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".txt": "text/plain"}


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send_bytes(self, body, ctype):
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path in ("/", "/index.html"):
            html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
            tags = SRC_TAG.findall(html)
            if PRE:
                html = html.replace(tags[0], '<script src="/__pre.js"></script>' + tags[0], 1)
            html = html.replace(tags[-1], tags[-1] + '<script src="/__harness.js"></script>', 1)
            return self.send_bytes(html.encode("utf-8"), "text/html")
        if path == "/__harness.js":
            return self.send_bytes(open(HARNESS, "rb").read(), "text/javascript")
        if path == "/__pre.js" and PRE:
            return self.send_bytes(open(PRE, "rb").read(), "text/javascript")
        target = os.path.normpath(os.path.join(ROOT, path.lstrip("/")))
        if not target.startswith(os.path.normpath(ROOT)) or not os.path.isfile(target):
            self.send_response(404)
            self.end_headers()
            return
        ext = os.path.splitext(target)[1]
        self.send_bytes(open(target, "rb").read(), TYPES.get(ext, "application/octet-stream"))

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        data = self.rfile.read(length)
        with open(RESULT, "wb") as f:
            f.write(data)
        self.send_response(200)
        self.end_headers()


http.server.ThreadingHTTPServer(("127.0.0.1", 8766), Handler).serve_forever()
