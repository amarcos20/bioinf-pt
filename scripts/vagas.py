#!/usr/bin/env python3
"""Recolhe vagas e oportunidades de feeds RSS públicos e cria RASCUNHOS em data/items.json.

- Nada é publicado: cada entrada fica com published:false e origin:"scraper" até alguém a aprovar no painel /admin.
- Só se guardam dados factuais (título, entidade, local, data e ligação para o original).
- Antes de cada fonte confirma-se o robots.txt. As fontes estão em data/fontes.json.
- data/vistos.json guarda os links já considerados, para não voltar a propor o que foi rejeitado.

Uso: python3 scripts/vagas.py [--dry-run]
"""
import html, json, re, sys, urllib.request, urllib.robotparser
from datetime import date, datetime, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import urlparse
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
UA = "Bioinf.pt-bot (+https://www.bioinf.pt)"
MAX_POR_FONTE = 10     # rascunhos novos por fonte e por execução
MAX_PENDENTES = 40     # com tantos rascunhos à espera, não se acrescenta mais
MAX_VISTOS = 3000


def get(url, codificacao="utf-8", accept="*/*"):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": accept})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode(codificacao, errors="replace")


def permitido(url):
    p = urlparse(url)
    rp = urllib.robotparser.RobotFileParser()
    rp.set_url(f"{p.scheme}://{p.netloc}/robots.txt")
    try:
        rp.parse(get(rp.url).splitlines())
    except Exception:
        return False  # sem robots.txt legível, não se recolhe
    return rp.can_fetch(UA, url)


def limpar(txt):
    txt = html.unescape(html.unescape(txt or ""))
    txt = re.sub(r"<[^>]+>", " ", txt)
    return re.sub(r"\s+", " ", txt).strip()


def campo(desc, nome):
    m = re.search(rf"{nome}:\s*(.*?)\s*(?:<br|\n|$)", html.unescape(desc or ""), re.I)
    return limpar(m.group(1)) if m else ""


def slug(s):
    s = re.sub(r"[^a-z0-9]+", "-", re.sub(r"[\u0300-\u036f]", "", __import__("unicodedata").normalize("NFD", s.lower())))
    return s.strip("-")[:50] or "vaga"


def ler_rss(fonte, texto):
    raiz = ET.fromstring(texto.encode("utf-8") if not texto.lstrip().startswith("<?xml") else re.sub(r"^\s*<\?xml[^>]*\?>", "", texto, count=1).encode("utf-8"))
    for it in raiz.iter("item"):
        g = lambda t: (it.findtext(t) or "").strip()
        yield {"titulo": limpar(g("title")), "link": g("link"), "desc": g("description"), "data": g("pubDate"), "entidade": limpar(g("{https://purl.org/dc/elements/1.1/}creator") or g("{http://purl.org/dc/elements/1.1/}creator"))}


def para_item(fonte, e, hoje):
    try:
        pub = parsedate_to_datetime(e["data"]).date()
    except Exception:
        pub = hoje
    entidade = e["entidade"] or campo(e["desc"], "Empresa") or fonte["nome"]
    zona = campo(e["desc"], "Zona")
    categoria = campo(e["desc"], "Categoria")
    validade = pub + timedelta(days=int(fonte.get("validade_dias", 45)))
    resumo = f"Oferta publicada em {fonte['nome']} por {entidade}" + (f", em {zona}" if zona else "") + (f" (área: {categoria})" if categoria else "") + ". Consulta a ligação para os requisitos e o contacto."
    return {
        "id": f"{slug(e['titulo'])}-{slug(entidade)[:12]}-{pub.strftime('%y%m%d')}",
        "category": fonte["categoria"], "kind": fonte.get("kind", "Emprego"),
        "title": e["titulo"][:140], "date": validade.isoformat(),
        "dateLabel": f"Publicada a {pub.strftime('%d-%m-%Y')}", "location": zona or "Portugal",
        "summary": resumo[:300], "details": resumo + f" Fonte: {fonte['nome']} ({fonte['site']}). Recolhida automaticamente: confirma sempre no anúncio original.",
        "source": entidade, "url": e["link"], "published": False, "origin": "scraper",
        "addedAt": datetime.now().isoformat(timespec="seconds"),
    }


def main(dry=False):
    itens_p, vistos_p = ROOT / "data" / "items.json", ROOT / "data" / "vistos.json"
    itens = json.loads(itens_p.read_text(encoding="utf-8"))
    vistos = json.loads(vistos_p.read_text(encoding="utf-8")) if vistos_p.exists() else []
    conhecidos = set(vistos) | {x.get("url") for x in itens}
    pendentes = sum(1 for x in itens if x.get("published") is False)
    hoje = date.today()
    novos = []
    for f in json.loads((ROOT / "data" / "fontes.json").read_text(encoding="utf-8")):
        if not f.get("ativa"):
            continue
        if not permitido(f["url"]):
            print(f"[{f['id']}] robots.txt não permite ou não se conseguiu ler: ignorada")
            continue
        try:
            entradas = list(ler_rss(f, get(f["url"], f.get("codificacao", "utf-8"))))
        except Exception as err:
            print(f"[{f['id']}] erro: {err}")
            continue
        pal = [p.lower() for p in f.get("palavras", [])]
        n = 0
        for e in entradas:
            if not e["link"].startswith("https://") or e["link"] in conhecidos:
                continue
            if pal and not any(p in f"{e['titulo']} {limpar(e['desc'])}".lower() for p in pal):
                continue
            if pendentes + len(novos) >= MAX_PENDENTES or n >= MAX_POR_FONTE:
                break
            item = para_item(f, e, hoje)
            if any(x["id"] == item["id"] for x in itens + novos):
                continue
            novos.append(item); conhecidos.add(e["link"]); n += 1
        print(f"[{f['id']}] {len(entradas)} entradas lidas, {n} novas")
    if not novos:
        print("Sem novidades.")
        return
    for i in novos:
        print(" +", i["title"], "·", i["source"])
    if dry:
        return
    itens_p.write_text(json.dumps(itens + novos, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    vistos_p.write_text(json.dumps((vistos + [i["url"] for i in novos])[-MAX_VISTOS:], ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main("--dry-run" in sys.argv)
