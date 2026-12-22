#!/usr/bin/env python3
"""Verificações de CI: JSON válido, CSP do _headers igual à de scripts/base.html e sitemap com todas as páginas."""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
erros = []

for f in sorted((ROOT / "data").glob("*.json")):
    try:
        json.loads(f.read_text(encoding="utf-8"))
    except ValueError as e:
        erros.append(f"{f.name}: JSON inválido ({e})")

meta = re.search(r'Content-Security-Policy" content="([^"]+)"', (ROOT / "scripts" / "base.html").read_text(encoding="utf-8")).group(1)
hdr = re.search(r"Content-Security-Policy: (.+)", (ROOT / "_headers").read_text(encoding="utf-8")).group(1).strip()
if hdr != f"{meta}; frame-ancestors 'none'":
    erros.append("A CSP do _headers difere da de scripts/base.html (corre python3 scripts/gerar_paginas.py e atualiza o _headers).")

sitemap = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
for p in ROOT.glob("*.html"):
    if p.name in ("404.html", "artigo.html"):
        continue
    nome = "" if p.name == "index.html" else p.name
    if f"/{nome}</loc>" not in sitemap:
        erros.append(f"sitemap.xml não tem {p.name}")

for p in sorted((ROOT / "blog").glob("*.html")):
    if f"/blog/{p.name}</loc>" not in sitemap:
        erros.append(f"sitemap.xml não tem blog/{p.name}")
for nome in ("feed.xml", "llms.txt", "robots.txt"):
    if not (ROOT / nome).exists():
        erros.append(f"falta {nome}")
if "assets/og.png" not in (ROOT / "eventos.html").read_text(encoding="utf-8") or not (ROOT / "assets" / "og.png").exists():
    erros.append("falta a imagem de partilha assets/og.png")

for e in erros:
    print("ERRO:", e)
sys.exit(1 if erros else 0)
