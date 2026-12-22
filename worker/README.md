# Serviço de submissões (Cloudflare Worker)

Fluxo do botão «Adicionar momento»:

1. A pessoa escolhe o tipo (evento, formação, bolsa, vaga, notícia) e preenche o formulário.
2. O Worker valida o pedido e grava um **rascunho** (`published: false`) em `data/items.json`. Aparece no Pages CMS e **não** aparece no site.
3. Recebes um email com o resumo e dois botões, **Aprovar** e **Rejeitar**. O link abre uma página de confirmação; só o clique no botão dessa página executa a ação (os leitores de email não aprovam sozinhos).
4. Aprovar põe `published: true` e uma nova data de entrada (o Cloudflare Pages atualiza em 1 a 2 minutos). Rejeitar apaga o rascunho. Os links expiram aos 30 dias.

O email de quem submete (opcional) vai só no email para ti e nunca é gravado no repositório.

## Proteções

Origem permitida (CORS), campo isco (honeypot), tempo mínimo de preenchimento, limite por IP, no máximo 30 rascunhos pendentes, deteção de duplicados (link ou título+data), só links `https`, e Turnstile opcional.

## Publicar (uma vez)

Precisas de uma conta Cloudflare (gratuita) e de uma conta Resend (gratuita).

```bash
cd worker
npm install
npx wrangler login
npx wrangler secret put GITHUB_TOKEN      # token fine-grained, só este repositório, permissão Contents: read and write
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put OWNER_EMAIL       # o email que recebe os pedidos de aprovação
npx wrangler secret put SIGNING_SECRET    # texto aleatório longo, ex.: openssl rand -hex 32
npx wrangler deploy
```

Depois põe o endereço do Worker em `config.js` (`window.BIOINF_API = "https://....workers.dev"`) e faz commit. Enquanto `BIOINF_API` estiver vazio, o botão abre uma issue do GitHub já preenchida.

Notas:
- Sem domínio verificado no Resend, o remetente `onboarding@resend.dev` só consegue enviar para o email da tua conta Resend, o que basta aqui.
- Ajusta `GITHUB_BRANCH` e `ALLOWED_ORIGINS` em `wrangler.toml` se mudares de domínio.
- Para ativar o Turnstile: `npx wrangler secret put TURNSTILE_SECRET` e `window.BIOINF_TURNSTILE_SITEKEY` em `config.js`.

## Painel `/admin`

O painel lista os rascunhos de `data/items.json` e aprova ou rejeita (mesma lógica do link de email). Só responde a pedidos com um JWT válido da Cloudflare Access; sem `CF_ACCESS_TEAM_DOMAIN` e `CF_ACCESS_AUD` devolve sempre 403.

Configuração (uma vez, na conta Cloudflare; gratuito até 50 utilizadores):

1. **Zero Trust** → Settings → Authentication → Login methods → *Add new* → **Google**. Precisa de um cliente OAuth criado em Google Cloud Console (APIs e serviços → Credenciais → ID de cliente OAuth, aplicação web), com o URI de redirecionamento `https://<a-tua-equipa>.cloudflareaccess.com/cdn-cgi/access/callback`.
2. **Access** → Applications → *Add* → **Self-hosted**. Domínio: o do Worker (`<worker>.workers.dev`, ou uma rota própria) com o caminho `admin` (cria uma segunda entrada com `admin/*`). Política **Allow**, regra *Emails* com os dois emails Google. Define a política de sessão (por exemplo, 24 h).
3. Na aplicação Access copia o **Application Audience (AUD) Tag**. O domínio da equipa é `<a-tua-equipa>.cloudflareaccess.com`.
4. No Worker define as variáveis (`wrangler.toml` ou painel): `CF_ACCESS_TEAM_DOMAIN` e `CF_ACCESS_AUD`. Volta a fazer `npx wrangler deploy`.
5. Abre `https://<worker>/admin`. Se `/decide` e `/submit` continuarem a funcionar, a política só cobre `/admin`.

Se quiseres deixar de receber emails, apaga os segredos `RESEND_API_KEY` e `OWNER_EMAIL`: o Worker passa a guardar só o rascunho e a revisão faz-se no painel.

## Testes

```bash
npm test
```
