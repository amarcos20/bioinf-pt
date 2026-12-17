#!/usr/bin/env python3
"""Apaga de data/items.json as entradas já terminadas (ver isExpired em app.js).

Eventos, formações e bolsas expiram na data (ou em «endDate», se existir);
notícias e carreiras só expiram se tiverem «endDate».
"""
import json
from datetime import date
from pathlib import Path

PATH = Path(__file__).resolve().parent.parent / "data" / "items.json"
AUTO = {"eventos", "formacoes", "bolsas"}
hoje = date.today().isoformat()

def expirado(it):
    fim = it.get("endDate") or (it.get("date") if it.get("category") in AUTO else "")
    return bool(fim) and str(fim)[:10] < hoje

itens = json.loads(PATH.read_text(encoding="utf-8"))
ficam = [it for it in itens if not expirado(it)]
for it in itens:
    if expirado(it):
        print("removido:", it.get("id"))
if len(ficam) != len(itens):
    PATH.write_text(json.dumps(ficam, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
