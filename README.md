# Bioinf.pt

Portal web leve e minimalista, em Português de Portugal, que agrega **eventos, formações, bolsas, carreiras e novidades** de Bioinformática e Biologia Computacional em Portugal. O desenho segue um registo editorial (masthead, história em destaque e agenda em lista), com capas geométricas geradas a partir do motivo do logótipo.

![Bioinf.pt](assets/logo-wordmark.png)

## O que inclui

- Página única responsiva (HTML/CSS/JS, sem framework nem build)
- Pesquisa em tempo real por cidade, tema ou instituição + filtros por categoria (Eventos, Formações, Novidades, Bolsas)
- Cartões com fonte e link oficial; modal de detalhes com botão «Copiar resumo»
- Botão «Adicionar momento»: evento, formação, bolsa, vaga ou notícia. A proposta entra como rascunho e só é publicada depois de aprovada por email (ver `worker/README.md`)
- Bloco de contacto por email (ola@bioinf.pt) e página de privacidade; sem cookies, sem analítica, fontes auto-alojadas
- Identidade visual: verde esmeralda `#059669`, vermelho `#DC2626`, fundo branco/`#F8FAF9`, Plus Jakarta Sans

## Correr localmente

```bash
python3 -m http.server 8000
# abrir http://localhost:8000
```

A agenda é carregada de `data/items.json`, por isso usa um servidor local (abrir o ficheiro diretamente pode bloquear o carregamento).

## Publicar (Cloudflare Pages)

O site é estático e publica-se no Cloudflare Pages a partir do ramo `main` (sem comando de build, diretório de saída: a raiz). Os cabeçalhos de segurança estão em [`_headers`](_headers); `404.html` é usado automaticamente. O workflow `.github/workflows/ci.yml` só verifica (testes do Worker, páginas geradas, JSON, CSP, sitemap); não publica.

Ao mudar `app.js` ou `styles.css`, aumenta o `?v=` em `index.html` e corre `python3 scripts/gerar_paginas.py`. Se mudares o domínio, atualiza `BASE_URL` em `scripts/gerar_paginas.py`, o `sitemap.xml`, o `index.html` (canonical) e `ALLOWED_ORIGINS` em `worker/wrangler.toml`.

## Editar a agenda sem código (Pages CMS)

1. Entra em [app.pagescms.org](https://app.pagescms.org) e faz **Sign in with GitHub** (conta `amarcos20`).
2. Instala a app do Pages CMS **só neste repositório** (`bioinf-pt`).
3. Abre **Agenda** e usa **New entry**: preenche título, categoria, data, local, resumo, fonte e link — sem tocar em código.
4. **Save** = um commit automático; o Cloudflare Pages atualiza o site em 1–2 minutos.
5. Para guardar sem publicar, desativa **Publicado no site** (fica rascunho).

A configuração do editor está em [`.pages.yml`](.pages.yml). Colaboradores podem ser convidados por e-mail, sem conta GitHub.

Alternativas sem CMS: usar o botão **Adicionar momento** no site ou pedir ao Muse para adicionar o conteúdo.

### Editar a agenda em código

A fonte única de dados é [`data/items.json`](data/items.json). Cada item:

```js
{
  id: "slug-unico",
  category: "eventos" | "formacoes" | "novidades" | "bolsas" | "carreiras",
  title: "…", date: "2027-02-12", dateLabel: "12 fev 2027",
  location: "Porto · Presencial", summary: "Resumo de 2 linhas.",
  details: "Texto completo do modal.",
  source: "Instituição / fonte", url: "https://…",
  badge: "Últimos dias" // opcional
}
```

### Ordem, avisos e expiração (automáticos)

- A agenda ordena por **datas mais próximas primeiro** (prazo ou início ainda por vir; o que está em curso conta como hoje); notícias e guias já passados vêm a seguir, do mais recente para o mais antigo. Na lista também se pode ordenar por «adicionados há pouco» ou A–Z.
- Nos **7 dias antes** de um prazo ou de um início aparece um aviso («Faltam 3 dias», «Último dia», «Hoje») e a entrada sobe para «A terminar em breve» na página inicial. O prazo é o campo `deadline`; em bolsas e carreiras a própria `date` conta como prazo.
- Expiram sozinhas: eventos, formações, bolsas e carreiras no fim da data (ou `endDate`); notícias 60 dias depois da data. `evergreen: true` nunca expira. A regra está em `app.js` e em `scripts/limpar_expirados.py` (bot diário); mantém as duas iguais.
- Entradas sem imagem recebem uma capa gerada com a sigla da fonte.
- Antes do lançamento ver [docs/auditoria-lancamento.md](docs/auditoria-lancamento.md).

### Eventos e restante conteúdo

Não há eventos (nem outro conteúdo de agenda) escritos no HTML ou no JavaScript. Tudo o que aparece no site vem de `data/items.json`, que se edita no CMS (Agenda → **New entry**, categoria «Evento»). Sem entradas publicadas, as páginas mostram o estado vazio.

## Adicionar um momento

- No site: botão **Adicionar momento**.
- No GitHub: abre uma issue com o template «Submeter evento».

## Licença e afiliações

Projeto comunitário independente. Sem afiliação oficial às instituições referenciadas; todos os eventos devem ser confirmados nas fontes oficiais.

## Cursos e perguntas de estudantes

A página Formações lê `data/cursos.json`: cursos (licenciaturas e mestrados), com imagem, ligação para a página oficial e respostas de estudantes. Os logótipos estão em `assets/universidades/`; se uma imagem faltar, o cartão mostra a sigla da universidade. O texto para enviar aos estudantes e o formato das respostas estão em `docs/questionario-estudantes.md`.

## Blog

Os artigos estão em `data/blog.json` e abrem em `artigo.html?p=<id>`. Qualquer pessoa com acesso ao Pages CMS pode escrever em **Blog (artigos)**; quem não tiver acesso envia o texto para ola@bioinf.pt. O texto aceita um Markdown simples (ver o campo no CMS).

## Segurança

Ver `SECURITY.md`. Ao publicar o Worker, define `SIGNING_SECRET` com pelo menos 16 caracteres aleatórios (`openssl rand -hex 24`) e ativa o Turnstile (`TURNSTILE_SECRET` no Worker e `BIOINF_TURNSTILE_SITEKEY` em `config.js`) para travar bots.
