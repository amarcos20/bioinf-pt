# Auditoria antes do lançamento (2 de janeiro de 2027)

Estado a 21 dez 2026 (atualizado depois de passar para o Cloudflare Pages). «Feito» = já está no repositório. «Falta» = decisão ou configuração tua.

## Segurança

**Feito**
- Dados de terceiros escapados antes de entrarem no HTML; CSP por `<meta>`; sem handlers inline.
- Worker: origem obrigatória, limite de tamanho e por IP, honeypot, links de decisão assinados (HMAC), confirmação por POST, nada publicado sem aprovação, 13 testes.
- A «mensagem para a equipa» do formulário vai só no email ao dono e nunca para o `items.json` público (há teste).

**Falta (por ordem de importância)**
1. **Turnstile não está ativo** (`BIOINF_TURNSTILE_SITEKEY` vazio em `config.js`, sem `TURNSTILE_SECRET` no Worker). O limite por IP vive na memória de cada instância e não é fiável; sem captcha, um script pode encher os 30 rascunhos pendentes e bloquear submissões legítimas. Ativar antes do lançamento.
2. ~~Cabeçalhos HTTP~~ **Feito** em `_headers` (CSP com `frame-ancestors`, HSTS, `X-Frame-Options`, `Permissions-Policy`). Confirmar depois do deploy com `curl -I`. O HSTS está sem `includeSubDomains` nem `preload` de propósito.
3. **Token do Worker.** Confirmar que `GITHUB_TOKEN` é *fine-grained*, só neste repositório, só «Contents: read/write». Definir uma data de expiração e anotá-la.
4. **Branch protection** em `main`: o Worker e o bot de limpeza fazem push direto. Ativar proteção que bloqueie force-push e eliminação do ramo (sem exigir PR, para não bloquear os bots).
5. **Actions fixadas por tag** (`@v4`), não por SHA. Dependabot já as atualiza; fixar por SHA é opcional.
6. ~~Google Fonts~~ **Feito**: Inter e Newsreader estão em `assets/fonts/` e saíram do CSP.
7. **`ALLOWED_ORIGINS` do Worker** tem de incluir o domínio final e, enquanto o testares, o `*.pages.dev` do projeto (sem barra final). Sem isso o formulário devolve «Origem não permitida». Depois, `wrangler deploy`.

## Privacidade e legal

- ~~Newsletter~~ **Retirada**; no lugar há um bloco de contacto por email.
- **Página de privacidade** (`privacidade.html`) escrita a partir do que o código faz de facto. **Revê-la**: confirma quem é o responsável pelo tratamento, os prazos de conservação e se vais ativar o Turnstile (o texto já o prevê).
- Os emails nunca são gravados no repositório (há teste).

## Reprodutibilidade

**Feito**
- A CI (`ci.yml`) corre os testes do Worker, valida os JSON, falha se as páginas geradas não corresponderem a `index.html` + `scripts/gerar_paginas.py` e se a CSP do `_headers` divergir da do `index.html`. A publicação é feita pelo Cloudflare Pages.
- Regras de expiração iguais no site (`app.js`) e no bot diário (`limpar_expirados.py`).

**Falta**
- `worker/package-lock.json` não existe: o `wrangler` instala versões diferentes em máquinas diferentes. Correr `npm install` em `worker/` e fazer commit do lock.
- O `?v=` de cache-busting em `index.html` é manual (agora `20261221`); mudar sempre que `app.js` ou `styles.css` mudarem.

## Melhorias de produto

- **Domínio:** canonical, `og:url` e `sitemap.xml` assumem `https://www.bioinf.pt`. Se for outro, mudar `BASE_URL` em `scripts/gerar_paginas.py` e o sitemap. A imagem de partilha é o logótipo; uma imagem 1200×630 daria melhor pré-visualização.
- **RSS/Atom** do blog e da agenda: baixo custo, útil para a comunidade.
- **Exportar para calendário** (`.ics`) no detalhe de cada evento.
- **Verificação de links** semanal (Action que reporta 404): hoje ninguém sabe quando uma fonte oficial desaparece. Atenção: alguns sites devolvem 403/429 a robôs.
- **Dois avisos de calendário:** as datas de notícias expiram aos 60 dias; rever se é o intervalo certo depois de ver o site em uso.
- **Acessibilidade:** testar o site só com teclado e com leitor de ecrã (modais `<dialog>`, cartões que são botões); contraste do vermelho sobre branco nos avisos.
- **Imagens:** as capas geradas mostram a sigla da fonte. Logótipos oficiais devem ser acrescentados só com autorização ou licença (campo `image` no Pages CMS).
