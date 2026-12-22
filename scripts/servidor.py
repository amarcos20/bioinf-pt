#!/usr/bin/env python3
"""Servidor local que, como o Cloudflare Pages, serve /eventos a partir de eventos.html.

Uso: python3 scripts/servidor.py [porta]
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class Handler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        p = Path(super().translate_path(path))
        html = p.with_name(p.name + ".html")
        return str(html if p != ROOT and not p.is_file() and html.is_file() else p)


if __name__ == "__main__":
    porta = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    print(f"http://localhost:{porta}")
    ThreadingHTTPServer(("127.0.0.1", porta), partial(Handler, directory=str(ROOT))).serve_forever()
