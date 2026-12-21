#!/usr/bin/env python3
"""Apaga de data/items.json as entradas já terminadas (ver isExpired em app.js).

Eventos, formações, bolsas e carreiras expiram na data (ou em «endDate», se existir);
notícias expiram NEWS_DAYS dias depois da data (ou em «endDate»).
«evergreen: true» nunca expira. Mesma regra que isExpired em app.js.
"""
import json
from datetime import date, timedelta
from pathlib import Path

PATH = Path(__file__).resolve().parent.parent / "data" / "items.json"
AUTO = {"eventos", "formacoes", "bolsas", "carreiras"}
NEWS_DAYS = 60
hoje = date.today().isoformat()

def expirado(it):
    if it.get("evergreen"):
        return False
    fim = it.get("endDate") or (it.get("date") if it.get("category") in AUTO else "")
    if not fim and it.get("category") == "novidades" and it.get("date"):
        fim = (date.fromisoformat(str(it["date"])[:10]) + timedelta(days=NEWS_DAYS)).isoformat()
    return bool(fim) and str(fim)[:10] < hoje

itens = json.loads(PATH.read_text(encoding="utf-8"))
ficam = [it for it in itens if not expirado(it)]
for it in itens:
    if expirado(it):
        print("removido:", it.get("id"))
if len(ficam) != len(itens):
    PATH.write_text(json.dumps(ficam, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
