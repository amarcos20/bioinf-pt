# Bioinf.pt

Portal web leve e minimalista, em Português de Portugal, que agrega **eventos, formações, bolsas e novidades** de Bioinformática e Biologia Computacional em Portugal.

![Bioinf.pt](assets/logo-wordmark.png)

## O que inclui

- Página única responsiva (HTML/CSS/JS, sem framework nem build)
- Pesquisa em tempo real por cidade, tema ou instituição + filtros por categoria (Eventos, Formações, Novidades, Bolsas)
- Cartões com fonte e link oficial; modal de detalhes com botão «Copiar resumo»
- Modal «+ Submeter Evento»: adiciona o cartão de imediato (guardado no navegador) e gera uma issue do GitHub pré-preenchida para revisão editorial
- Secção de fontes (BioData.pt/ELIXIR Portugal, Observador, ELIXIR TeSS, BIOPOLIS/CIBIO)
- Banner de newsletter quinzenal (demonstração local — ver «Newsletter real»)
- Identidade visual: verde esmeralda `#059669`, vermelho `#DC2626`, fundo branco/`#F8FAF9`, Plus Jakarta Sans

## Correr localmente

```bash
python3 -m http.server 8000
# abrir http://localhost:8000
```

Também funciona abrindo `index.html` diretamente (os dados estão em `data/items.js`, sem fetch).

## Publicar (GitHub Pages)

O workflow `.github/workflows/pages.yml` publica o site automaticamente a cada push para `main`.
Ativa uma vez em **Settings → Pages → Source: GitHub Actions**.

## Editar a agenda

A fonte única de dados é [`data/items.js`](data/items.js) (`window.BIOINF_ITEMS`). Cada item:

```js
{
  id: "slug-unico",
  category: "eventos" | "formacoes" | "novidades" | "bolsas",
  title: "…", date: "2027-02-12", dateLabel: "12 fev 2027",
  location: "Porto · Presencial", summary: "Resumo de 2 linhas.",
  details: "Texto completo do modal.",
  source: "Instituição / fonte", url: "https://…",
  badge: "Últimos dias" // opcional
}
```

### Estado editorial dos dados iniciais (10 dez 2026)

- **Verificados na fonte:** 6.º BioData.pt All Hands 2026 (Lisboa, 10–11 dez 2026) e European Bioinformatics League 2027 (prazo 17 dez 2026; final em Braga), via BioData.pt.
- **Referência de imprensa:** Observador (https://observador.pt/).
- **Exemplos editoriais** (formato demonstrativo, marcados na fonte como tal): Workshop de Nextflow, Bolsa em Biologia de Sistemas e Escola de Verão em IA na Saúde. Substituir por editais/páginas oficiais antes de os divulgar como oportunidades reais.

## Newsletter real

O formulário guarda o e-mail apenas no navegador (demonstração). Para envios reais, liga um serviço (ex.: Buttondown, Mailchimp, Brevo) substituindo o handler em `app.js` pelo endpoint do serviço — nunca guardes listas de e-mails neste repositório.

## Submeter um evento

- No site: botão **+ Submeter Evento**.
- No GitHub: abre uma issue com o template «Submeter evento».

## Licença e afiliações

Projeto comunitário independente. Sem afiliação oficial às instituições referenciadas; todos os eventos devem ser confirmados nas fontes oficiais.
