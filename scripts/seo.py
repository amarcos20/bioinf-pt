"""SEO e GEO do Bioinf.pt: dados estruturados, páginas de artigos, sitemap, feed RSS e llms.txt.

Usado por gerar_paginas.py. Tudo é gerado a partir de data/*.json, por isso corre no CI sem dependências.
"""
import html
import json
import re
from datetime import date, datetime, timezone

BASE_URL = "https://www.bioinf.pt"
SITE_NAME = "Bioinf.pt"
SITE_DESC = "Eventos, formações, bolsas, vagas e artigos de bioinformática e biologia computacional em Portugal."
LOGO = f"{BASE_URL}/assets/logo-wordmark.png"
OG_IMAGE = f"{BASE_URL}/assets/og.png"
GITHUB = "https://github.com/amarcos20/bioinf-pt"

esc = html.escape


def today():
    return date.today().isoformat()


def ld(data):
    """Bloco JSON-LD seguro para embutir em HTML."""
    txt = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    return f'<script type="application/ld+json">{txt}</script>'


# ---------- markdown simples (igual ao mdToHtml do app.js) ----------
def inline_md(t):
    t = esc(t, quote=True)
    t = re.sub(r"\[([^\]]+)\]\((https?://[^)\s]+|mailto:[^)\s]+)\)", r'<a href="\2" target="_blank" rel="noopener">\1</a>', t)
    t = re.sub(r"\[([^\]]+)\]\(([a-z0-9][a-z0-9/_-]*\.html)\)", r'<a href="\2">\1</a>', t)
    t = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", t)
    t = re.sub(r"\*([^*]+)\*", r"<em>\1</em>", t)
    return t


def md_to_html(src):
    out = []
    for block in re.split(r"\n{2,}", str(src or "").replace("\r", "")):
        lines = block.split("\n")
        t = block.strip()
        if not t:
            continue
        if all(re.match(r"^[-*] ", l) for l in lines):
            out.append("<ul>" + "".join(f"<li>{inline_md(l[2:])}</li>" for l in lines) + "</ul>")
        elif t.startswith("### "):
            out.append(f"<h3>{inline_md(t[4:])}</h3>")
        elif t.startswith("## "):
            out.append(f"<h2>{inline_md(t[3:])}</h2>")
        elif t.startswith("> "):
            out.append(f"<blockquote>{inline_md(re.sub(r'(?m)^> ?', '', t))}</blockquote>")
        else:
            out.append("<p>" + inline_md(t).replace("\n", "<br>") + "</p>")
    return "\n".join(out)


def plain(src):
    t = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", str(src or ""))
    t = re.sub(r"[*#>_`]", "", t)
    return re.sub(r"\s+", " ", t).strip()


MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"]


def fmt_date(d):
    try:
        y, m, dd = map(int, d.split("-"))
        return f"{dd} de {MESES[m - 1]} de {y}"
    except Exception:
        return d


def read_time(body):
    return max(1, round(len(plain(body).split()) / 200))


# ---------- dados estruturados ----------
def organization():
    return {"@type": "Organization", "@id": f"{BASE_URL}/#org", "name": SITE_NAME, "url": BASE_URL + "/",
            "logo": {"@type": "ImageObject", "url": LOGO}, "description": SITE_DESC,
            "email": "ola@bioinf.pt", "sameAs": [GITHUB], "areaServed": {"@type": "Country", "name": "Portugal"}}


def website():
    return {"@type": "WebSite", "@id": f"{BASE_URL}/#site", "url": BASE_URL + "/", "name": SITE_NAME,
            "description": SITE_DESC, "inLanguage": "pt-PT", "publisher": {"@id": f"{BASE_URL}/#org"}}


def breadcrumbs(trail):
    return {"@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": n, "item": u} for i, (n, u) in enumerate(trail)]}


def event_ld(it):
    loc = it.get("location", "")
    online = bool(re.search(r"online", loc, re.I)) and "·" not in loc.replace("Online + ", "")
    hybrid = bool(re.search(r"híbrido|\+", loc, re.I))
    mode = "https://schema.org/OnlineEventAttendanceMode" if online else "https://schema.org/MixedEventAttendanceMode" if hybrid else "https://schema.org/OfflineEventAttendanceMode"
    cidade = loc.split(" · ")[0].replace("Online + ", "").strip()
    e = {"@type": "Event", "name": it["title"], "startDate": it["date"], "eventAttendanceMode": mode,
         "eventStatus": "https://schema.org/EventScheduled", "description": it.get("summary", ""), "url": it.get("url") or BASE_URL,
         "organizer": {"@type": "Organization", "name": it.get("source", "")}}
    if it.get("endDate"):
        e["endDate"] = it["endDate"]
    places = []
    if not online and cidade:
        places.append({"@type": "Place", "name": cidade, "address": cidade})
    if online or hybrid:
        places.append({"@type": "VirtualLocation", "url": it.get("url") or BASE_URL})
    if places:
        e["location"] = places[0] if len(places) == 1 else places
    return e


def item_list(name, items):
    return {"@type": "ItemList", "name": name, "numberOfItems": len(items),
            "itemListElement": [{"@type": "ListItem", "position": i + 1, "url": it.get("url") or BASE_URL, "name": it["title"]}
                                for i, it in enumerate(items)]}


def noscript_list(items):
    """Lista simples para quem não corre JavaScript (robôs de IA, leitores simples)."""
    if not items:
        return ""
    rows = "".join(
        f'<li><a href="{esc(it.get("url") or "#")}" rel="noopener">{esc(it["title"])}</a>'
        f' · {esc(it.get("dateLabel", it.get("date", "")))} · {esc(it.get("location", ""))} · {esc(it.get("source", ""))}'
        f'<br>{esc(it.get("summary", ""))}</li>' for it in items)
    return f"<noscript><ul>{rows}</ul></noscript>"


# ---------- blog ----------
def load_posts(root):
    posts = json.loads((root / "data" / "blog.json").read_text(encoding="utf-8"))
    return sorted((p for p in posts if p.get("published") is not False), key=lambda p: p["date"], reverse=True)


def post_url(p):
    return f"{BASE_URL}/blog/{p['id']}.html"


def blog_list_html(posts):
    return "".join(
        f'\n    <a class="post" style="--i:{n}" href="blog/{esc(p["id"])}.html">'
        f'<span class="post-date">{esc(fmt_date(p["date"]))}</span><span>'
        f'<span class="entry-kicker"><span class="cat">{esc((p.get("tags") or ["Artigo"])[0])}</span></span>'
        f'<h3>{esc(p["title"])}</h3><p>{esc(p["summary"])}</p><span class="entry-meta">Por {esc(p["author"])}</span></span></a>'
        for n, p in enumerate(posts))


def article_ld(p):
    return {"@type": "BlogPosting", "@id": post_url(p) + "#article", "headline": p["title"], "description": p["summary"],
            "datePublished": p["date"], "dateModified": p.get("updated", p["date"]), "inLanguage": "pt-PT",
            "author": {"@type": "Organization", "name": p["author"], "url": BASE_URL + "/"},
            "publisher": {"@id": f"{BASE_URL}/#org"}, "mainEntityOfPage": post_url(p),
            "image": OG_IMAGE, "keywords": ", ".join(p.get("tags", [])), "articleSection": (p.get("tags") or ["Artigo"])[0],
            "wordCount": len(plain(p["body"]).split())}


def article_html(p, others):
    tags = " · ".join(p.get("tags") or ["Artigo"])
    rel = "".join(f'<li><a href="blog/{esc(o["id"])}.html">{esc(o["title"])}</a></li>' for o in others[:3])
    return f'''    <article class="wrap artigo" id="artigo-estatico">
      <a class="back-blog" href="blog.html">← Blog</a>
      <span class="entry-kicker"><span class="cat">{esc(tags)}</span></span>
      <h1>{esc(p["title"])}</h1>
      <p class="artigo-meta">Por <strong>{esc(p["author"])}</strong> · <time datetime="{esc(p["date"])}">{esc(fmt_date(p["date"]))}</time> · {read_time(p["body"])} min de leitura</p>
      <p class="artigo-resumo">{esc(p["summary"])}</p>
      <div class="artigo-body">{md_to_html(p["body"])}</div>
      <div class="article-actions"><button class="btn-ghost" type="button" id="copyLink">Copiar ligação</button></div>
      {f'<aside class="artigo-mais"><h2>Continua a ler</h2><ul>{rel}</ul></aside>' if rel else ""}
    </article>

'''


# ---------- sitemap, feed, llms ----------
def sitemap(pages, posts):
    rows = [f"  <url><loc>{BASE_URL}/{n}</loc></url>" for n in pages]
    rows += [f'  <url><loc>{post_url(p)}</loc><lastmod>{p.get("updated", p["date"])}</lastmod></url>' for p in posts]
    return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "\n".join(rows) + "\n</urlset>\n"


def rfc822(d):
    return datetime.fromisoformat(d + "T09:00:00").replace(tzinfo=timezone.utc).strftime("%a, %d %b %Y %H:%M:%S +0000")


def feed(posts):
    items = "".join(
        f"<item><title>{esc(p['title'])}</title><link>{post_url(p)}</link><guid isPermaLink=\"true\">{post_url(p)}</guid>"
        f"<pubDate>{rfc822(p['date'])}</pubDate><description>{esc(p['summary'])}</description>"
        f"<content:encoded><![CDATA[{md_to_html(p['body'])}]]></content:encoded>"
        + "".join(f"<category>{esc(t)}</category>" for t in p.get("tags", [])) + "</item>" for p in posts)
    last = rfc822(posts[0]["date"]) if posts else rfc822(today())
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom"><channel>'
            f"<title>{SITE_NAME} · Blog</title><link>{BASE_URL}/blog.html</link><description>{esc(SITE_DESC)}</description><language>pt-PT</language>"
            f'<lastBuildDate>{last}</lastBuildDate><atom:link href="{BASE_URL}/feed.xml" rel="self" type="application/rss+xml"/>{items}</channel></rss>\n')


def llms(pages_info, posts, items, cursos):
    L = [f"# {SITE_NAME}", "", f"> {SITE_DESC} Projeto comunitário independente, feito em Portugal. Língua: português europeu.", "",
         "O Bioinf.pt agrega e organiza informação pública. Cada entrada aponta para a fonte oficial, que deve ser consultada para confirmar datas, requisitos e condições.", "", "## Secções", ""]
    L += [f"- [{t}]({BASE_URL}/{n}): {d}" for n, t, d in pages_info]
    if posts:
        L += ["", "## Artigos", ""] + [f"- [{p['title']}]({post_url(p)}): {p['summary']}" for p in posts]
    L += ["", "## Cursos de bioinformática em Portugal", ""]
    L += [f"- {c['nome']} · {c['instituicao']}{', ' + c['unidade'] if c.get('unidade') else ''} · {c['cidade']}: {c['url']}" for c in cursos]
    L += ["", "## Agenda atual", ""]
    L += [f"- {it['title']} ({it.get('dateLabel', it['date'])}, {it.get('location', '')}): {it.get('url', '')}" for it in items]
    L += ["", "## Contacto e dados", "", "- Email: ola@bioinf.pt", f"- Código aberto: {GITHUB}", f"- Feed RSS do blog: {BASE_URL}/feed.xml", ""]
    return "\n".join(L)


def noscript_list_cursos(cursos):
    rows = "".join(
        f'<li><a href="{esc(c["url"])}" rel="noopener">{esc(c["nome"])}</a> · {esc(c["instituicao"])}'
        f'{", " + esc(c["unidade"]) if c.get("unidade") else ""} · {esc(c["cidade"])} · {esc(c.get("duracao", ""))}<br>{esc(c.get("descricao", ""))}</li>'
        for c in cursos)
    return f"<noscript><ul>{rows}</ul></noscript>"
