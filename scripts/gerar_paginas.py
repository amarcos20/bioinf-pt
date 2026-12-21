#!/usr/bin/env python3
"""Gera as páginas de secção do Bioinf.pt a partir de index.html.

Uso: python3 scripts/gerar_paginas.py
Cada página partilha cabeçalho, menu, rodapé e modais; muda o masthead,
o título da lista e a vista (data-view) que o app.js usa para filtrar.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
base = (ROOT / "index.html").read_text(encoding="utf-8")

PAGES = {
    "eventos.html": ("eventos", "Eventos", "Conferências, encontros e competições da comunidade em Portugal."),
    "formacoes.html": ("formacoes", "Formações", "Licenciaturas e mestrados em bioinformática em Portugal, e workshops e escolas para aprender na prática."),
    "noticias.html": ("novidades", "Notícias", "Novidades de ciência e tecnologia relevantes para a área."),
    "bolsas.html": ("bolsas", "Bolsas", "Bolsas de investigação e respetivos prazos de candidatura."),
    "carreiras.html": ("carreiras", "Carreiras em Portugal", "Vagas e oportunidades de investigação em bioinformática e biologia computacional."),
    "blog.html": ("blog", "Blog", "Artigos da comunidade sobre temas atuais em bioinformática."),
    "artigo.html": ("blog", "Artigo", ""),
}

MASTHEAD = """    <section class="masthead wrap">
      <p class="kicker">Bioinf.pt · {title}</p>
      <h1>{title}</h1>
      <p class="standfirst">{intro}</p>
      <div class="masthead-meta">
        <span>Curadoria independente</span><span class="sep">·</span>
        <span id="resultCount"></span>
      </div>
    </section>
"""

CURSOS = """    <section class="wrap cursos" id="cursos" aria-labelledby="cursosTitle">
      <div class="cursos-head">
        <h2 id="cursosTitle">Cursos de bioinformática</h2>
        <p class="section-intro">Licenciaturas e mestrados em Portugal. Cada curso tem uma secção com respostas de estudantes.</p>
      </div>
      <div class="cursos-filtros" id="cursosFiltros" role="group" aria-label="Filtrar cursos"></div>
      <div class="cursos-grid" id="cursosGrid"><p class="empty">A carregar os cursos…</p></div>
    </section>

"""

BLOG = """    <section class="wrap blog" id="blog" aria-label="Artigos">
      <div class="blog-tools" id="blogTags" role="group" aria-label="Filtrar por tema"></div>
      <div id="blogList"><p class="empty">A carregar os artigos…</p></div>
      <p class="blog-cta">Queres escrever? Envia o teu artigo para <a href="mailto:ola@bioinf.pt?subject=Artigo%20para%20o%20blog">ola@bioinf.pt</a>.</p>
    </section>

"""

ARTIGO = """    <article class="wrap artigo" id="artigo" aria-live="polite">
      <p class="empty">A carregar o artigo…</p>
    </article>

"""

def strip_section(html, start_marker, end_marker):
    i = html.index(start_marker)
    j = html.index(end_marker, i) + len(end_marker)
    return html[:i] + html[j:]

for filename, (view, title, intro) in PAGES.items():
    html = base
    html = html.replace('<body data-view="inicio">', f'<body data-view="{view}">')
    html = html.replace(
        "<title>Bioinf.pt | Conectar a bioinformática em Portugal</title>",
        f"<title>{title} | Bioinf.pt</title>")
    # menu e barra de navegação: marcar a secção atual
    alvo = "blog.html" if filename == "artigo.html" else filename
    for cls in ("menu-item", "nav-link"):
        html = html.replace(f'class="{cls} is-active" href="index.html"', f'class="{cls}" href="index.html"')
        html = html.replace(f'class="{cls}" href="{alvo}"', f'class="{cls} is-active" href="{alvo}"')
    # masthead próprio da secção
    html = re.sub(r'    <section class="masthead wrap">.*?</section>\n',
                  MASTHEAD.format(title=title, intro=intro), html, count=1, flags=re.S)
    # sem destaque fora da página inicial
    html = strip_section(html, '    <section class="wrap" id="featuredSection"',
                         '    </section>\n')
    html = strip_section(html, '    <section class="wrap soon"', '    </section>\n')
    html = strip_section(html, '    <section class="reveal wrap about">', '    </section>\n')
    if view == "blog":
        html = strip_section(html, '    <section class="wrap agenda" id="agenda">', '    </section>\n')
        if filename == "artigo.html":
            html = re.sub(r'    <section class="masthead wrap">.*?</section>\n', "", html, count=1, flags=re.S)
            html = html.replace("<title>Artigo | Bioinf.pt</title>", "<title>Blog | Bioinf.pt</title>")
            html = html.replace("    <section class=\"reveal wrap newsletter\">", ARTIGO + "    <section class=\"reveal wrap newsletter\">", 1)
        else:
            html = html.replace("    <section class=\"reveal wrap newsletter\">", BLOG + "    <section class=\"reveal wrap newsletter\">", 1)
    else:
        html = html.replace('<h2 id="sectionTitle">Agenda</h2>', f'<h2 id="sectionTitle">{title}</h2>')
        html = html.replace('<p class="section-intro" id="sectionIntro">O que está a acabar ou a começar primeiro, de eventos, formações, notícias, bolsas e carreiras.</p>',
                            f'<p class="section-intro" id="sectionIntro">{intro}</p>')
    if view == "formacoes":
        # cursos de bioinformática (renderizados por app.js a partir de data/cursos.json)
        html = html.replace('    <section class="wrap agenda" id="agenda">', CURSOS + '    <section class="wrap agenda" id="agenda">', 1)
        html = html.replace('<h2 id="sectionTitle">Formações</h2>', '<h2 id="sectionTitle">Workshops e escolas</h2>')
        html = html.replace(f'<p class="section-intro" id="sectionIntro">{intro}</p>', '<p class="section-intro" id="sectionIntro">Formações curtas sobre métodos e ferramentas da área.</p>')
    (ROOT / filename).write_text(html, encoding="utf-8")
    print("gerada", filename)
