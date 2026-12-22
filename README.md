# Bioinf.pt

Portal em português de Portugal que junta **eventos, formações, bolsas, carreiras, notícias e um blog** de bioinformática e biologia computacional em Portugal. É um site estático (HTML, CSS e JavaScript, sem framework nem passo de build), publicado no Cloudflare Pages, com um pequeno serviço (Cloudflare Worker) que recebe propostas da comunidade.

![Bioinf.pt](assets/logo-wordmark.png)

## O que inclui

- Agenda com pesquisa por cidade, tema ou instituição, páginas por secção e modal de detalhes com «Copiar resumo».
- Ordenação por datas mais próximas, avisos automáticos do que está a acabar e expiração automática (ver abaixo).
- Botão **Adicionar momento** (evento, formação, bolsa, vaga ou notícia): a proposta entra como rascunho e só é publicada depois de aprovada por email (ver [`worker/README.md`](worker/README.md)). Há um campo opcional de mensagem para a equipa e um atalho para escrever por email.
- Cursos de bioinformática com respostas de estudantes, e um blog.
- Bloco de contacto por email e página de privacidade. Sem cookies, sem analítica, fontes auto-alojadas.
- Identidade visual: verde `#059669` e vermelho `#DC2626` sobre fundo claro; Inter e Newsreader.

## Estrutura

| Caminho | Para quê |
|---|---|
| `index.html`, `home.css`, `home.js` | Página inicial (CSS e JS em ficheiros próprios por causa da CSP; `home.js` lê `data/*.json` ao abrir; hero com a hélice de `helix.js`; imagens em `assets/home/`) |
| `scripts/base.html` | Modelo das páginas interiores; `gerar_paginas.py` gera as outras páginas a partir dele |
| `eventos.html`, `formacoes.html`, `noticias.html`, `bolsas.html`, `carreiras.html`, `blog.html`, `privacidade.html`, `blog/*.html`, `sitemap.xml`, `feed.xml`, `llms.txt` | Gerados por `scripts/gerar_paginas.py` (com `scripts/seo.py`); não editar à mão. `artigo.html` é só um redirecionamento dos links antigos |
| `app.js`, `styles.css`, `nav.js`, `helix.js` (hélice de ADN animada em canvas, usada no hero e nas páginas interiores), `config.js` | Lógica, estilos e configuração pública (endereço do Worker, chave do Turnstile) |
| `comum.js`, `comum.css` | Partilhados por todas as páginas, inicial incluída: janela «Adicionar momento», «Guardar no calendário» e pré-carregamento das páginas do menu |
| `data/items.json` | Agenda (fonte única). `data/blog.json`, `data/cursos.json` para blog e cursos |
| `worker/` | Serviço de submissões (Cloudflare Worker) e respetivos testes |
| `scripts/` | `gerar_paginas.py`, `seo.py` (JSON-LD, sitemap, RSS, llms.txt, artigos), `vagas.py` (recolha semanal), `limpar_expirados.py`, `verificar.py` |
| `data/fontes.json`, `data/vistos.json` | Fontes RSS da recolha de vagas e links já considerados |
| `_headers`, `404.html`, `robots.txt`, `sitemap.xml` | Configuração do alojamento e SEO |
| `.github/workflows/` | CI e bot de limpeza (ver [CI/CD](#cicd)) |
| `docs/` | Auditoria de lançamento e texto do questionário a estudantes |

## Correr localmente

```bash
python3 scripts/servidor.py
# abrir http://localhost:8000
```

A agenda é carregada de `data/items.json`, por isso usa um servidor local (abrir o ficheiro diretamente pode bloquear o carregamento). Não há dependências para o site; o Worker precisa de Node 20 ou superior.

Depois de mudar `scripts/base.html` ou `scripts/gerar_paginas.py`:

```bash
python3 scripts/gerar_paginas.py   # regenera as páginas
python3 scripts/verificar.py       # JSON, CSP e sitemap
(cd worker && node --test test/*.test.js)
```

As ligações internas não levam `.html` (o Cloudflare Pages redirecionaria cada clique); o `servidor.py` imita isso localmente. Páginas e dados ficam 5 minutos em cache.

Ao mudar `app.js`, `comum.js`, `comum.css` ou `styles.css`, aumenta também o `?v=` em `scripts/base.html` e em `index.html` (cache-busting) e volta a gerar as páginas.

## Publicar (Cloudflare Pages)

O Cloudflare Pages está ligado ao repositório: cada push para `main` publica o site (sem comando de build; diretório de saída: a raiz). Os cabeçalhos de segurança estão em [`_headers`](_headers) e o `404.html` é usado automaticamente.

Se mudares o domínio (hoje assume-se `https://www.bioinf.pt`), atualiza `BASE_URL` em `scripts/gerar_paginas.py`, o `sitemap.xml`, o canonical em `index.html` e `ALLOWED_ORIGINS` em `worker/wrangler.toml`; depois `wrangler deploy` no Worker. A CSP existe em dois sítios (meta de `index.html` e `_headers`); o `verificar.py` falha se divergirem.

## CI/CD

- **CI** ([`ci.yml`](.github/workflows/ci.yml)): em cada push e pull request corre os testes do Worker, confirma que o gerador corre, valida os JSON e compara a CSP e o sitemap. Não publica nada.
- **CD**: o Cloudflare Pages publica o `main` sozinho. O Worker publica-se à mão com `cd worker && npx wrangler deploy`.
- **Atualizar páginas** ([`atualizar-paginas.yml`](.github/workflows/atualizar-paginas.yml)): regenera as páginas estáticas quando `data/` ou o gerador mudam (por exemplo, quando aprovas algo no painel) e todos os dias às 03:30 UTC.
- **Vagas semanais** ([`vagas-semanal.yml`](.github/workflows/vagas-semanal.yml)): às segundas, `scripts/vagas.py` lê as fontes de `data/fontes.json` e cria **rascunhos** (`published: false`, `origin: "scraper"`). Antes de cada fonte confirma o `robots.txt`; só guarda título, entidade, local, data e ligação. Nada é publicado sem aprovação no painel. Para acrescentar uma fonte, usa um feed RSS oficial e confirma os termos de uso.
- **Bot diário** ([`limpar-expirados.yml`](.github/workflows/limpar-expirados.yml)): todos os dias às 03:00 UTC apaga de `data/items.json` as entradas terminadas e faz commit.
- **Dependabot** vigila as dependências do Worker e as Actions.

## Painel de aprovação e estatísticas

- **Painel**: `https://<worker>/admin`, servido pelo Worker e protegido pela Cloudflare Access com login Google (só as duas contas da equipa). Mostra os rascunhos (do formulário e da recolha automática) e aprova ou rejeita. Configuração em [`worker/README.md`](worker/README.md#painel-admin).
- **Estatísticas**: Cloudflare Web Analytics, sem cookies. Pages → o projeto → Metrics → Web Analytics → Enable (não precisa de alterar o código; a CSP já o permite). Os números veem-se no painel da Cloudflare, com a mesma conta Google.
- **SEO e GEO**: cada artigo tem página própria em `blog/`, JSON-LD (Organization, WebSite, BlogPosting, Event, BreadcrumbList), sitemap, RSS (`feed.xml`) e `llms.txt`; o `robots.txt` autoriza os rastreadores de IA de pesquisa.

## Editar a agenda

### Sem código (Pages CMS)

1. Entra em [app.pagescms.org](https://app.pagescms.org) com a conta GitHub `amarcos20` e instala a app só neste repositório.
2. Abre **Agenda** e usa **New entry**: título, categoria, data, local, resumo, fonte e link.
3. **Save** = um commit; o site atualiza em 1–2 minutos. Para guardar sem publicar, desativa **Publicado no site**.

A configuração do editor está em [`.pages.yml`](.pages.yml). Colaboradores podem ser convidados por email.

### Em código

`data/items.json` é um array de itens:

```js
{
  id: "slug-unico",
  category: "eventos" | "formacoes" | "novidades" | "bolsas" | "carreiras",
  title: "…", date: "2027-02-12", dateLabel: "12 fev 2027",
  endDate: "2027-02-14",         // opcional: último dia
  deadline: "2027-02-01",        // opcional: prazo de inscrição ou candidatura
  location: "Porto · Presencial", summary: "Resumo de 2 linhas.",
  details: "Texto completo do modal.",
  source: "Instituição / fonte", url: "https://…",
  image: "assets/…",             // opcional; sem imagem usa-se uma capa gerada
  evergreen: true,               // opcional: nunca expira
  published: true
}
```

### Ordem, avisos e expiração

- Ordena por **datas mais próximas primeiro** (prazo ou início ainda por vir; o que está em curso conta como hoje). Notícias e guias já passados vêm a seguir, do mais recente para o mais antigo. Também se pode ordenar por «adicionados há pouco» ou A–Z.
- Nos **7 dias antes** de um prazo ou início aparece um aviso («Faltam 3 dias», «Último dia», «Hoje») e a entrada sobe para «A terminar em breve» na página inicial. Em bolsas e carreiras, `date` conta como prazo.
- Expiram sozinhas: eventos, formações, bolsas e carreiras no fim da data (ou `endDate`); notícias 60 dias depois da data. A regra está em `app.js` e em `scripts/limpar_expirados.py`; mantém as duas iguais.
- Entradas sem imagem recebem uma capa gerada com a sigla da fonte. Logótipos oficiais só com autorização ou licença.

## Cursos e blog

- **Cursos**: a página Formações lê `data/cursos.json` (licenciaturas e mestrados, com ligação oficial e respostas de estudantes). Logótipos em `assets/universidades/`. O texto para enviar aos estudantes está em [`docs/questionario-estudantes.md`](docs/questionario-estudantes.md).
- **Blog**: artigos em `data/blog.json`, abertos em `artigo.html?p=<id>`, com Markdown simples (títulos, listas, negrito, itálico e ligações `https`). Quem não tem acesso ao CMS envia o texto para ola@bioinf.pt.

## Segurança e lançamento

Ver [`SECURITY.md`](SECURITY.md) e [`docs/auditoria-lancamento.md`](docs/auditoria-lancamento.md). No Worker, `SIGNING_SECRET` deve ter pelo menos 16 caracteres aleatórios (`openssl rand -hex 24`), e convém ativar o Turnstile (`TURNSTILE_SECRET` no Worker e `BIOINF_TURNSTILE_SITEKEY` em `config.js`).

## Licença e afiliações

Projeto comunitário independente, sem afiliação oficial às instituições referenciadas; confirma sempre os eventos nas fontes oficiais.
