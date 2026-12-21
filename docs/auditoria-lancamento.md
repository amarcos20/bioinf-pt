# Auditoria antes do lançamento (2 de janeiro de 2027)

Estado a 21 dez 2026. «Feito» = já está no repositório. «Falta» = decisão ou configuração tua.

## Segurança

**Feito**
- Dados de terceiros escapados antes de entrarem no HTML; CSP por `<meta>`; sem handlers inline.
- Worker: origem obrigatória, limite de tamanho e por IP, honeypot, links de decisão assinados (HMAC), confirmação por POST, nada publicado sem aprovação, 13 testes.
- A «mensagem para a equipa» do formulário vai só no email ao dono e nunca para o `items.json` público (há teste).

**Falta (por ordem de importância)**
1. **Turnstile não está ativo** (`BIOINF_TURNSTILE_SITEKEY` vazio em `config.js`, sem `TURNSTILE_SECRET` no Worker). O limite por IP vive na memória de cada instância e não é fiável; sem captcha, um script pode encher os 30 rascunhos pendentes e bloquear submissões legítimas. Ativar antes do lançamento.
2. **Cabeçalhos HTTP.** O GitHub Pages não deixa definir cabeçalhos; `frame-ancestors` e `X-Frame-Options` não funcionam em `<meta>`. Sem clickjacking protection. Se o domínio passar por Cloudflare (proxy), adicionar HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` e `Permissions-Policy` por regra.
3. **Token do Worker.** Confirmar que `GITHUB_TOKEN` é *fine-grained*, só neste repositório, só «Contents: read/write». Definir uma data de expiração e anotá-la.
4. **Branch protection** em `main`: o Worker e o bot de limpeza fazem push direto. Ativar proteção que bloqueie force-push e eliminação do ramo (sem exigir PR, para não bloquear os bots).
5. **Actions fixadas por tag** (`@v4`), não por SHA. Dependabot já as atualiza; fixar por SHA é opcional.
6. **Google Fonts** carrega de terceiros e envia o IP do visitante à Google. Em tribunais alemães isto já foi considerado violação do RGPD; auto-hospedar Inter e Newsreader (ficheiros `woff2` em `assets/`) e retirar `fonts.googleapis.com` e `fonts.gstatic.com` do CSP.

## Privacidade e legal

- **Newsletter é uma demonstração**: o botão «Subscrever» guarda o email só no navegador e diz «(demonstração)». No lançamento isto engana quem subscreve. Ou se liga a um serviço real (com confirmação dupla), ou se retira o bloco até haver serviço. **Decisão tua.**
- **Falta uma página de privacidade.** O formulário recolhe um email opcional e o Worker envia-o por Resend; é preciso dizer quem é o responsável, a finalidade, o prazo e como pedir a remoção. Não escrevi o texto legal por ti.
- Os emails nunca são gravados no repositório (há teste).

## Reprodutibilidade

**Feito**
- A CI (`pages.yml`) passa a correr os testes do Worker, a validar os JSON de `data/` e a falhar se as páginas geradas (`eventos.html`, etc.) não corresponderem a `index.html` + `scripts/gerar_paginas.py`.
- Regras de expiração iguais no site (`app.js`) e no bot diário (`limpar_expirados.py`).

**Falta**
- `worker/package-lock.json` não existe: o `wrangler` instala versões diferentes em máquinas diferentes. Correr `npm install` em `worker/` e fazer commit do lock.
- O `?v=` de cache-busting em `index.html` é manual (agora `20261221`); mudar sempre que `app.js` ou `styles.css` mudarem.
- `404.html` usa caminhos absolutos (`/index.html`): correto se o site for servido na raiz de um domínio próprio; se ficar em `amarcos20.github.io/bioinf-pt/`, ajustar.

## Melhorias de produto

- **Domínio:** não há ficheiro `CNAME` no repositório. Se o site vai ser `www.bioinf.pt`, configurar em Settings → Pages e confirmar `ALLOWED_ORIGINS` no Worker. Só depois acrescentar `canonical`, `og:url`, `sitemap.xml` e uma imagem `og:image` (hoje não há; as partilhas em redes sociais saem sem pré-visualização).
- **RSS/Atom** do blog e da agenda: baixo custo, útil para a comunidade.
- **Exportar para calendário** (`.ics`) no detalhe de cada evento.
- **Verificação de links** semanal (Action que reporta 404): hoje ninguém sabe quando uma fonte oficial desaparece. Atenção: alguns sites devolvem 403/429 a robôs.
- **Dois avisos de calendário:** as datas de notícias expiram aos 60 dias; rever se é o intervalo certo depois de ver o site em uso.
- **Acessibilidade:** testar o site só com teclado e com leitor de ecrã (modais `<dialog>`, cartões que são botões); contraste do vermelho sobre branco nos avisos.
- **Imagens:** as capas geradas mostram a sigla da fonte. Logótipos oficiais devem ser acrescentados só com autorização ou licença (campo `image` no Pages CMS).
