#!/usr/bin/env python3
"""Gera as páginas de secção do Bioinf.pt a partir de scripts/base.html.

Uso: python3 scripts/gerar_paginas.py
Cada página partilha cabeçalho, menu, rodapé e modais; muda o masthead,
o título da lista e a vista (data-view) que o app.js usa para filtrar.
"""
import json
import re
from datetime import date
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import seo

ROOT = Path(__file__).resolve().parent.parent
BASE_URL = seo.BASE_URL  # domínio público (igual a ALLOWED_ORIGINS em worker/wrangler.toml)
base = (ROOT / "scripts" / "base.html").read_text(encoding="utf-8")

# rodapé: o da página inicial é o único original, para todas as páginas ficarem iguais
RODAPE_MARCA = "<!-- rodapé: copiado de index.html por gerar_paginas.py -->"
_rodape = re.search(r"<footer>.*?</footer>", (ROOT / "index.html").read_text(encoding="utf-8"), re.S)
if not _rodape or RODAPE_MARCA not in base:
    sys.exit("ERRO: falta o <footer> em index.html ou a marca do rodapé em scripts/base.html")
base = base.replace(RODAPE_MARCA, _rodape.group(0).replace("<footer>", '<footer class="footer">', 1), 1)

PAGES = {
    "eventos.html": ("eventos", "Eventos", "Conferências, encontros e competições da comunidade em Portugal."),
    "formacoes.html": ("formacoes", "Formações", "Licenciaturas e mestrados em bioinformática em Portugal, e workshops e escolas para aprender na prática."),
    "noticias.html": ("novidades", "Notícias", "Novidades de ciência e tecnologia relevantes para a área."),
    "bolsas.html": ("bolsas", "Bolsas", "Bolsas de investigação e respetivos prazos de candidatura."),
    "carreiras.html": ("carreiras", "Carreiras em Portugal", "Vagas e oportunidades de investigação em bioinformática e biologia computacional."),
    "blog.html": ("blog", "Blog", "Artigos da comunidade sobre temas atuais em bioinformática."),
    "artigo.html": ("blog", "Artigo", ""),
    "privacidade.html": ("privacidade", "Privacidade", "Que dados o site trata, para quê e como pedir a remoção."),
}

MASTHEAD = """    <section class="masthead wrap">
      <div class="mh-bg" aria-hidden="true"><canvas data-helix="banner"></canvas></div>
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

PRIVACIDADE = """    <article class="wrap artigo" id="privacidade">
      <div class="artigo-body">
        <h2>Quem somos</h2>
        <p>O Bioinf.pt é um projeto comunitário independente. Para qualquer questão sobre dados pessoais, escreve para <a href="mailto:ola@bioinf.pt">ola@bioinf.pt</a>.</p>
        <h2>O que o site trata</h2>
        <ul>
          <li><strong>Navegação.</strong> O site não usa cookies, não tem contas de utilizador nem publicidade. O alojamento é feito pela Cloudflare, que trata dados técnicos de ligação (como o endereço IP) para entregar as páginas e proteger o serviço. As fontes e as imagens são servidas pelo próprio site.</li>
          <li><strong>Estatísticas de visitas.</strong> Usamos o Cloudflare Web Analytics para saber que páginas são lidas, de que países e por que ligações chegam as pessoas. Não usa cookies nem guarda nada no teu aparelho, não cria perfis nem segue pessoas entre sites, e só vemos números agregados. Por isso não pedimos consentimento de cookies.</li>
          <li><strong>Adicionar momento.</strong> Se usares o formulário, tratamos os campos que preencheres (título, organização, datas, local, link, resumo e detalhes) para os rever e, se forem aprovados, publicá-los na agenda, que é pública. O email e a mensagem para a equipa são opcionais, só servem para te responder e <em>nunca</em> são publicados nem gravados no repositório. Um rascunho ainda por aprovar fica guardado, sem email nem mensagem, no repositório público do projeto no GitHub; é apagado se for rejeitado.</li>
          <li><strong>Proteção contra spam.</strong> O formulário pode usar o Cloudflare Turnstile para distinguir pessoas de robôs; nesse caso a Cloudflare recebe os dados técnicos necessários a essa verificação.</li>
          <li><strong>Revisão dos pedidos.</strong> Os pedidos são revistos num painel privado, a que só as duas pessoas da equipa acedem, com início de sessão Google protegido pela Cloudflare Access. Tratamos aí o email Google dessas pessoas, apenas para autenticação.</li>
          <li><strong>Vagas e oportunidades recolhidas.</strong> Algumas vagas, bolsas e eventos são encontrados automaticamente em páginas públicas de instituições e portais, com uma verificação semanal. Guardamos apenas dados públicos sobre a oportunidade (título, entidade, local, datas e ligação para o original), nunca dados pessoais de candidatos, e cada entrada é revista antes de ser publicada. Se quiseres que uma entrada seja removida ou corrigida, escreve-nos.</li>
          <li><strong>Email.</strong> Os pedidos do formulário chegam-nos por um serviço de envio de email (Resend). Se escreveres diretamente para ola@bioinf.pt, o teu email e o conteúdo da mensagem ficam na nossa caixa de correio.</li>
        </ul>
        <h2>Por quanto tempo</h2>
        <p>O email e a mensagem do formulário, ou de um email que nos envies, ficam na nossa caixa de correio o tempo necessário para te responder e tratar a proposta, e apagamo-los quando pedires. O que for publicado na agenda mantém-se até expirar ou até pedires a remoção.</p>
        <h2>Os teus direitos</h2>
        <p>Podes pedir acesso, retificação ou apagamento dos teus dados, e a remoção de uma entrada que tenhas submetido, escrevendo para <a href="mailto:ola@bioinf.pt">ola@bioinf.pt</a>. Também podes apresentar reclamação à Comissão Nacional de Proteção de Dados (<a href="https://www.cnpd.pt" target="_blank" rel="noopener">cnpd.pt</a>).</p>
        <p class="entry-meta">Última atualização: 22 de dezembro de 2026.</p>
      </div>
    </article>

"""

ARTIGO = """    <article class="wrap artigo" id="artigo" aria-live="polite">
      <p class="empty">A carregar o artigo…</p>
    </article>

"""

def strip_section(html, start_marker, end_marker):
    i = html.index(start_marker)
    j = html.index(end_marker, i) + len(end_marker)
    return html[:i] + html[j:]

CATEGORIAS = {"eventos": ["eventos"], "formacoes": ["formacoes"], "novidades": ["novidades"], "bolsas": ["bolsas"], "carreiras": ["carreiras"]}
EVENTOS_LD = {"eventos", "formacoes"}
hoje = seo.today()
def vigente(x):
    """Mesma regra de validade do app.js e de limpar_expirados.py."""
    if x.get("published") is False:
        return False
    if x.get("evergreen"):
        return True
    fim = x.get("endDate")
    if not fim and x["category"] == "novidades":
        return (date.fromisoformat(hoje) - date.fromisoformat(x["date"][:10])).days <= 60
    return (fim or x["date"])[:10] >= hoje


itens = [x for x in json.loads((ROOT / "data" / "items.json").read_text(encoding="utf-8")) if vigente(x)]
itens.sort(key=lambda x: x["date"])
cursos = json.loads((ROOT / "data" / "cursos.json").read_text(encoding="utf-8"))["cursos"]
posts = seo.load_posts(ROOT)

# Cloudflare Web Analytics (sem cookies): o Pages injeta o script quando ativas "Web Analytics" no projeto.
# Se preferires o snippet manual, põe o token aqui e ele entra em todas as páginas.
CF_BEACON_TOKEN = ""


def head_seo(html, path, title, desc, blocks, og_type="website", noindex=False, extra=""):
    """Título, descrição, Open Graph, canonical, feed e JSON-LD de cada página."""
    url = f"{BASE_URL}/{path}"
    t = seo.esc(title, quote=True)
    d = seo.esc(desc, quote=True)
    html = re.sub(r"<title>.*?</title>", lambda m: f"<title>{t}</title>", html, count=1)
    html = re.sub(r'<meta name="description" content="[^"]*" />', lambda m: f'<meta name="description" content="{d}" />', html, count=1)
    html = re.sub(r'<meta property="og:title" content="[^"]*" />', lambda m: f'<meta property="og:title" content="{t}" />', html, count=1)
    html = re.sub(r'<meta property="og:description" content="[^"]*" />', lambda m: f'<meta property="og:description" content="{d}" />', html, count=1)
    html = html.replace('<meta property="og:type" content="website" />', f'<meta property="og:type" content="{og_type}" />', 1)
    html = html.replace('<meta property="og:image" content="https://www.bioinf.pt/assets/logo-wordmark.png" />',
                        f'<meta property="og:image" content="{seo.OG_IMAGE}" />\n  <meta property="og:image:width" content="1200" />\n  <meta property="og:image:height" content="630" />', 1)
    html = html.replace('<meta name="twitter:card" content="summary" />', '<meta name="twitter:card" content="summary_large_image" />', 1)
    html = re.sub(r'  <link rel="canonical"[^\n]*\n  <meta property="og:url"[^\n]*\n', "", html, count=1)
    add = ""
    if noindex:
        add += '  <meta name="robots" content="noindex, follow" />\n'
    else:
        add += f'  <link rel="canonical" href="{url}" />\n  <meta property="og:url" content="{url}" />\n'
    add += f'  <link rel="alternate" type="application/rss+xml" title="Bioinf.pt · Blog" href="{BASE_URL}/feed.xml" />\n'
    add += extra
    if blocks:
        add += "  " + seo.ld({"@context": "https://schema.org", "@graph": blocks}) + "\n"
    if CF_BEACON_TOKEN:
        add += f'  <script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon=\'{{"token": "{CF_BEACON_TOKEN}"}}\'></script>\n'
    return html.replace('  <link rel="icon"', add + '  <link rel="icon"', 1)


def links_limpos(html):
    """Ligações internas sem .html: o Cloudflare Pages redireciona /x.html para /x, o que custa uma ida ao servidor por clique."""
    html = html.replace('href="index.html"', 'href="/"')
    return re.sub(r'href="((?:blog/)?[a-z0-9_-]+)\.html(#[^"]*)?"', lambda m: f'href="{m[1]}{m[2] or ""}"', html)


def render(filename, view, title, intro, post=None):
    html = base
    html = html.replace('<body data-view="inicio">', f'<body data-view="{view}">')
    html = html.replace(
        "<title>Bioinf.pt | Conectar a bioinformática em Portugal</title>",
        f"<title>{title} | Bioinf.pt</title>")
    # menu e barra de navegação: marcar a secção atual
    alvo = "blog.html" if filename == "artigo.html" or post else filename
    for cls in ("nav-link",):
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
    if view == "privacidade":
        html = strip_section(html, '    <section class="wrap agenda" id="agenda">', '    </section>\n')
        html = html.replace('    <section class="reveal wrap contact"', PRIVACIDADE + '    <section class="reveal wrap contact"', 1)
    elif view == "blog":
        html = strip_section(html, '    <section class="wrap agenda" id="agenda">', '    </section>\n')
        if filename == "artigo.html":
            # endereço antigo (?p=): o app.js reencaminha para /blog/<id>.html
            html = re.sub(r'    <section class="masthead wrap">.*?</section>\n', "", html, count=1, flags=re.S)
            html = html.replace("<title>Artigo | Bioinf.pt</title>", "<title>Blog | Bioinf.pt</title>")
            html = html.replace("    <section class=\"reveal wrap contact\"", ARTIGO + "    <section class=\"reveal wrap contact\"", 1)
        elif post:
            html = re.sub(r'    <section class="masthead wrap">.*?</section>\n', "", html, count=1, flags=re.S)
            outros = [o for o in posts if o["id"] != post["id"]]
            html = html.replace("    <section class=\"reveal wrap contact\"", seo.article_html(post, outros) + "    <section class=\"reveal wrap contact\"", 1)
            html = html.replace("<head>\n", '<head>\n  <base href="/" />\n', 1)
        else:
            html = html.replace("    <section class=\"reveal wrap contact\"", BLOG + "    <section class=\"reveal wrap contact\"", 1)
            html = html.replace('<p class="empty">A carregar os artigos…</p>', seo.blog_list_html(posts), 1)
    else:
        html = html.replace('<h2 id="sectionTitle">Agenda</h2>', f'<h2 id="sectionTitle">{title}</h2>')
        html = html.replace('<p class="section-intro" id="sectionIntro">O que está a acabar ou a começar primeiro, de eventos, formações, notícias, bolsas e carreiras.</p>',
                            f'<p class="section-intro" id="sectionIntro">{intro}</p>')
        lista = [x for x in itens if x["category"] in CATEGORIAS.get(view, [])]
        html = html.replace('<p class="empty">A carregar a agenda…</p></div>', '<p class="empty">A carregar a agenda…</p>' + seo.noscript_list(lista) + "</div>", 1)
    if view == "formacoes":
        # cursos de bioinformática (renderizados por app.js a partir de data/cursos.json)
        html = html.replace('    <section class="wrap agenda" id="agenda">', CURSOS + '    <section class="wrap agenda" id="agenda">', 1)
        html = html.replace('<h2 id="sectionTitle">Formações</h2>', '<h2 id="sectionTitle">Workshops e escolas</h2>')
        html = html.replace(f'<p class="section-intro" id="sectionIntro">{intro}</p>', '<p class="section-intro" id="sectionIntro">Formações curtas sobre métodos e ferramentas da área.</p>')
        html = html.replace('<div class="cursos-grid" id="cursosGrid"><p class="empty">A carregar os cursos…</p></div>',
                            '<div class="cursos-grid" id="cursosGrid"><p class="empty">A carregar os cursos…</p>' + seo.noscript_list_cursos(cursos) + "</div>", 1)
    # pré-carrega os dados que o app.js vai pedir, em paralelo com o resto da página
    dados = {"blog": ["blog"], "formacoes": ["items", "cursos"], "privacidade": []}.get(view, ["items"])
    if filename == "artigo.html":
        dados = ["blog"]
    elif post:
        dados = []
    pre = "".join(f'  <link rel="preload" href="data/{d}.json" as="fetch" crossorigin />\n' for d in dados)
    html = html.replace('  <link rel="stylesheet" href="assets/fonts/fonts.css', pre + '  <link rel="stylesheet" href="assets/fonts/fonts.css', 1)

    # ---- SEO e GEO
    org = [seo.organization(), seo.website()]
    if post:
        path = f"blog/{post['id']}.html"
        trail = [("Início", BASE_URL + "/"), ("Blog", BASE_URL + "/blog.html"), (post["title"], f"{BASE_URL}/{path}")]
        html = head_seo(html, path, f"{post['title']} | Bioinf.pt", post["summary"], org + [seo.article_ld(post), seo.breadcrumbs(trail)],
                        og_type="article", extra=f'  <meta property="article:published_time" content="{post["date"]}" />\n  <meta name="author" content="{seo.esc(post["author"], quote=True)}" />\n')
    elif filename == "artigo.html":
        html = head_seo(html, filename, "Blog | Bioinf.pt", "Artigos da comunidade sobre bioinformática em Portugal.", org, noindex=True)
    else:
        path = filename
        desc = f"{intro} Bioinf.pt: bioinformática e biologia computacional em Portugal." if intro else seo.SITE_DESC
        blocks = org + [seo.breadcrumbs([("Início", BASE_URL + "/"), (title, f"{BASE_URL}/{path}")])]
        if view in CATEGORIAS:
            lista = [x for x in itens if x["category"] in CATEGORIAS[view]]
            blocks.append({"@type": "CollectionPage", "name": title, "url": f"{BASE_URL}/{path}", "description": desc, "inLanguage": "pt-PT"})
            if lista:
                blocks.append(seo.item_list(title, lista))
                if view in EVENTOS_LD:
                    blocks += [seo.event_ld(x) for x in lista]
        elif view == "blog":
            blocks.append({"@type": "Blog", "name": "Bioinf.pt · Blog", "url": f"{BASE_URL}/blog.html", "inLanguage": "pt-PT", "publisher": {"@id": f"{BASE_URL}/#org"},
                           "blogPost": [{"@type": "BlogPosting", "headline": p["title"], "url": seo.post_url(p), "datePublished": p["date"]} for p in posts]})
        html = head_seo(html, path, f"{title} | Bioinf.pt", desc, blocks)
    return links_limpos(html)


PAGINAS = []
for filename, (view, title, intro) in PAGES.items():
    (ROOT / filename).write_text(render(filename, view, title, intro), encoding="utf-8")
    print("gerada", filename)
    if filename != "artigo.html":
        PAGINAS.append((filename, title, intro))

# artigos do blog: uma página estática por artigo, para motores de busca e assistentes de IA
(ROOT / "blog").mkdir(exist_ok=True)
for antigo in (ROOT / "blog").glob("*.html"):
    if antigo.stem not in {p["id"] for p in posts}:
        antigo.unlink()
for p in posts:
    (ROOT / "blog" / f"{p['id']}.html").write_text(render(f"blog/{p['id']}.html", "blog", p["title"], p["summary"], post=p), encoding="utf-8")
    print("gerada", f"blog/{p['id']}.html")

# sitemap, feed RSS e llms.txt
nomes = [""] + [n for n, _, _ in PAGINAS]
(ROOT / "sitemap.xml").write_text(seo.sitemap(nomes, posts), encoding="utf-8")
(ROOT / "feed.xml").write_text(seo.feed(posts), encoding="utf-8")
(ROOT / "llms.txt").write_text(seo.llms([("", "Início", seo.SITE_DESC)] + PAGINAS, posts, itens, cursos), encoding="utf-8")
print("sitemap.xml, feed.xml, llms.txt")
