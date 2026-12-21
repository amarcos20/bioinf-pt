# Segurança

## Reportar uma vulnerabilidade

Envia um email para ola@bioinf.pt com o assunto "Segurança", ou abre um aviso privado em Security > Report a vulnerability neste repositório. Não abras uma issue pública com detalhes de uma falha. Respondemos assim que possível.

## O que está implementado

- **Site estático** (Cloudflare Pages): sem base de dados, sem contas, sem segredos no código. Política de segurança de conteúdo (CSP) por `<meta>` e por cabeçalho (`_headers`, com `frame-ancestors`, HSTS e `X-Frame-Options`), sem scripts nem handlers inline além de um bloco com hash fixo.
- **Dados de terceiros** (agenda, cursos, blog) são sempre escapados antes de entrarem no HTML; as ligações externas usam `rel="noopener"`.
- **Submissões** (`worker/`): validação no servidor, só origens autorizadas, limite de tamanho e de pedidos por IP, honeypot, Turnstile opcional, e nada é publicado sem aprovação. Os links de aprovação são assinados (HMAC-SHA256), expiram em 30 dias e pedem confirmação por POST.
- **Segredos** (`GITHUB_TOKEN`, `RESEND_API_KEY`, `SIGNING_SECRET`, `OWNER_EMAIL`) vivem só no Cloudflare (`wrangler secret put`), nunca no repositório. O `SIGNING_SECRET` tem de ter pelo menos 16 caracteres.
- Dependabot vigila as dependências do Worker e as Actions.
