const CATEGORY_LABELS = { eventos: "Evento", formacoes: "Formação", novidades: "Novidade", bolsas: "Bolsa", carreiras: "Carreira" };
const STORAGE_KEY = "bioinf-pt-submissions";
const NEWSLETTER_KEY = "bioinf-pt-newsletter";

let seedItems = [];
let submissions = [];
try { submissions = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); } catch { submissions = []; }
let items = [...submissions];

function dateLabelOf(it) {
  if (it.dateLabel) return it.dateLabel;
  if (!it.date) return "";
  const d = new Date(it.date + "T12:00:00");
  return isNaN(d) ? it.date : d.toLocaleDateString("pt-PT", { day: "numeric", month: "short", year: "numeric" });
}
function normalize(list) {
  return (Array.isArray(list) ? list : [])
    .filter((it) => it && it.published !== false)
    .map((it) => ({ ...it, dateLabel: dateLabelOf(it), details: it.details || it.summary || "" }));
}

async function loadItems() {
  try {
    const res = await fetch("data/items.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(res.status);
    seedItems = normalize(await res.json());
  } catch {
    seedItems = [];
    grid.innerHTML = '<p class="empty">Não foi possível carregar a agenda. Recarrega a página ou vê o repositório no GitHub.</p>';
  }
  items = [...normalize(submissions), ...seedItems];
  render();
}

const grid = document.getElementById("cardsGrid");
const emptyState = document.getElementById("emptyState");
const resultCount = document.getElementById("resultCount");
const searchInput = document.getElementById("searchInput");
const sortSelect = document.getElementById("sortSelect");
let activeView = "inicio";
const VIEWS = {
  inicio: { title: "Novidades recentes", intro: "As entradas mais recentes de eventos, formações, notícias, bolsas e carreiras." },
  eventos: { title: "Eventos", intro: "Conferências, encontros e competições da comunidade em Portugal." },
  formacoes: { title: "Formações", intro: "Workshops, cursos e escolas sobre métodos e ferramentas da área." },
  novidades: { title: "Notícias", intro: "Novidades de ciência e tecnologia relevantes para a área." },
  bolsas: { title: "Bolsas", intro: "Bolsas de investigação e respetivos prazos de candidatura." },
  carreiras: { title: "Carreiras em Portugal", intro: "Vagas e oportunidades de investigação em bioinformática e biologia computacional." }
};

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

function tagClass(item) {
  if (item.category === "novidades" || item.category === "bolsas") return "cat-red";
  return "cat";
}

/* Capa editorial gerada: padrão geométrico determinístico a partir do id
   (motivo de blocos do logótipo, em verde/vermelho/cinzento sobre papel). */
function coverSVG(item) {
  let h = 2166136261;
  const s = String(item.id || item.title || "");
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; return ((h >>> 0) % 1000) / 1000; };
  const cols = 14, rows = 10, cw = 400 / cols, ch = 300 / rows;
  let cells = "";
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const r = rnd();
    const helix = Math.abs(x - (cols / 2 + Math.sin(y * 0.9) * 3.2)) < 1.6;
    let fill = null;
    if (helix && r > 0.25) fill = r > 0.82 ? "#C22F2F" : "#0B6B4F";
    else if (r > 0.93) fill = "#C22F2F";
    else if (r > 0.86) fill = "#0B6B4F";
    else if (r > 0.78) fill = "#D8D8D2";
    if (fill) cells += `<rect x="${(x * cw).toFixed(1)}" y="${(y * ch).toFixed(1)}" width="${(cw - 3).toFixed(1)}" height="${(ch - 3).toFixed(1)}" fill="${fill}"/>`;
  }
  return `<svg viewBox="0 0 400 300" role="img" aria-label="Ilustração geométrica de ${esc(item.title)}"><rect width="400" height="300" fill="#FAFAF8"/>${cells}</svg>`;
}

function kickerHTML(it) {
  const label = CATEGORY_LABELS[it.category] || it.category;
  const badge = it.badge && norm(it.badge) !== norm(label) ? `<span class="badge-urgent">${esc(it.badge)}</span>` : "";
  return `<span class="entry-kicker"><span class="${tagClass(it)}">${esc(label)}</span>${badge}</span>`;
}

function filteredItems() {
  const q = norm(searchInput.value.trim());
  let list = items.filter((it) => {
    const okCat = activeView === "inicio" || it.category === activeView;
    if (!okCat) return false;
    if (!q) return true;
    const hay = norm([it.title, it.location, it.summary, it.source, it.dateLabel, CATEGORY_LABELS[it.category]].join(" "));
    return q.split(/\s+/).every((w) => hay.includes(w));
  });
  const byDate = (a, b) => String(a.date).localeCompare(String(b.date));
  const byRecent = (a, b) => String(b.addedAt || b.date).localeCompare(String(a.addedAt || a.date)) || byDate(a, b);
  list = [...list].sort((a, b) => sortSelect.value === "title"
    ? a.title.localeCompare(b.title, "pt")
    : sortSelect.value === "date" ? byDate(a, b) : byRecent(a, b));
  return list;
}

const featuredEl = document.getElementById("featured");
const featuredSection = document.getElementById("featuredSection");

function render() {
  const list = filteredItems();
  resultCount.textContent = list.length === 1 ? "1 entrada" : `${list.length} entradas`;
  emptyState.hidden = list.length > 0;

  const showFeatured = activeView === "inicio" && !searchInput.value.trim() && list.length > 0;
  let rest = list;
  if (showFeatured) {
    const today = new Date().toISOString().slice(0, 10);
    const upcoming = [...items].filter((it) => it.date >= today).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const f = upcoming[0] || list[0];
    rest = list.filter((it) => it.id !== f.id);
    featuredSection.hidden = false;
    featuredEl.innerHTML = `
      <button class="featured" type="button" data-id="${esc(f.id)}" aria-label="Em destaque: ${esc(f.title)}">
        <span>
          ${kickerHTML(f)}
          <h2>${esc(f.title)}</h2>
          <p>${esc(f.summary)}</p>
          <span class="entry-meta"><strong>${esc(f.dateLabel)}</strong> · ${esc(f.location)} · ${esc(f.source)}</span>
          <span class="readmore">Ler detalhes →</span>
        </span>
        <span class="featured-cover">${coverSVG(f)}</span>
      </button>`;
    featuredEl.querySelector(".featured").addEventListener("click", () => openDetail(f.id));
  } else {
    featuredSection.hidden = true;
    featuredEl.innerHTML = "";
  }

  grid.innerHTML = rest.map((it) => `
    <button class="entry" type="button" data-id="${esc(it.id)}" aria-label="Ver detalhes: ${esc(it.title)}">
      <span class="entry-date"><span class="d">${esc(it.dateLabel)}</span>${esc(it.location)}</span>
      <span>
        ${kickerHTML(it)}
        <h3>${esc(it.title)}</h3>
        <p>${esc(it.summary)}</p>
        <span class="entry-meta">${esc(it.source)}${it.userSubmitted ? " · Submetido por ti" : ""}</span>
      </span>
      <span class="entry-thumb">${coverSVG(it)}</span>
    </button>`).join("");
  grid.querySelectorAll(".entry").forEach((el) => el.addEventListener("click", () => openDetail(el.dataset.id)));
}

function setView(view) {
  activeView = view;
  const v = VIEWS[view] || VIEWS.inicio;
  document.getElementById("sectionTitle").textContent = v.title;
  document.getElementById("sectionIntro").textContent = v.intro;
  sortSelect.value = view === "inicio" ? "recentes" : "date";
  document.querySelectorAll(".menu-item").forEach((c) => c.classList.toggle("is-active", c.dataset.view === view));
  render();
}

/* Menu hambúrguer */
const menuPanel = document.getElementById("menuPanel");
const menuBackdrop = document.getElementById("menuBackdrop");
const menuOpenBtn = document.getElementById("menuOpen");
function openMenu() { menuPanel.hidden = false; menuBackdrop.hidden = false; menuOpenBtn.setAttribute("aria-expanded", "true"); }
function closeMenu() { menuPanel.hidden = true; menuBackdrop.hidden = true; menuOpenBtn.setAttribute("aria-expanded", "false"); }
menuOpenBtn.addEventListener("click", openMenu);
document.getElementById("menuClose").addEventListener("click", closeMenu);
menuBackdrop.addEventListener("click", closeMenu);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menuPanel.hidden) closeMenu(); });
document.querySelectorAll(".menu-item").forEach((item) => item.addEventListener("click", () => {
  closeMenu();
  if (item.dataset.view === "fontes") { document.getElementById("fontes").scrollIntoView({ behavior: "smooth" }); return; }
  setView(item.dataset.view);
  document.getElementById("agenda").scrollIntoView({ behavior: "smooth" });
}));
searchInput.addEventListener("input", render);
searchInput.addEventListener("keydown", (e) => { if (e.key === "Enter") document.getElementById("agenda").scrollIntoView({ behavior: "smooth" }); });
sortSelect.addEventListener("change", render);

/* Detail modal */
const detailModal = document.getElementById("detailModal");
const detailBody = document.getElementById("detailBody");
function openDetail(id) {
  const it = items.find((x) => x.id === id);
  if (!it) return;
  detailBody.innerHTML = `
    ${kickerHTML(it)}
    <h2 id="detailTitle">${esc(it.title)}</h2>
    <div class="article-cover">${coverSVG(it)}</div>
    <div class="article-meta"><span><strong>${esc(it.dateLabel)}</strong></span><span>${esc(it.location)}</span><span>Fonte: ${esc(it.source)}</span></div>
    <p class="article-body">${esc(it.details || it.summary)}</p>
    <div class="article-actions">
      ${it.url ? `<a class="btn-dark" href="${esc(it.url)}" target="_blank" rel="noopener">Abrir fonte / inscrição →</a>` : `<span class="entry-meta">Link oficial por anunciar</span>`}
      <button class="btn-ghost" type="button" id="detailShare">Copiar resumo</button>
    </div>`;
  document.getElementById("detailShare").addEventListener("click", async (e) => {
    const text = `${it.title} — ${it.dateLabel}, ${it.location}. ${it.summary}${it.url ? " " + it.url : ""} (via Bioinf.pt)`;
    try { await navigator.clipboard.writeText(text); e.target.textContent = "Copiado!"; } catch { e.target.textContent = "Não foi possível copiar"; }
  });
  detailModal.showModal();
}
document.getElementById("detailClose").addEventListener("click", () => detailModal.close());
detailModal.addEventListener("click", (e) => { if (e.target === detailModal) detailModal.close(); });

/* Submit modal */
const submitModal = document.getElementById("submitModal");
const submitForm = document.getElementById("submitForm");
const openSubmit = () => { document.getElementById("submitNote").hidden = true; submitModal.showModal(); };
["openSubmit", "emptySubmit", "footerSubmit"].forEach((id) => document.getElementById(id)?.addEventListener("click", openSubmit));
document.getElementById("submitClose").addEventListener("click", () => submitModal.close());
document.getElementById("submitCancel").addEventListener("click", () => submitModal.close());
submitModal.addEventListener("click", (e) => { if (e.target === submitModal) submitModal.close(); });

submitForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const fd = new FormData(submitForm);
  const date = String(fd.get("date") || "");
  const dateLabel = date ? new Date(date + "T12:00:00").toLocaleDateString("pt-PT", { day: "numeric", month: "short", year: "numeric" }) : "";
  const item = {
    id: "sub-" + Date.now().toString(36),
    category: String(fd.get("category")),
    title: String(fd.get("title")).trim(),
    date, dateLabel,
    location: String(fd.get("location")).trim(),
    summary: String(fd.get("summary")).trim(),
    details: String(fd.get("summary")).trim(),
    source: String(fd.get("source")).trim(),
    url: String(fd.get("url") || "").trim(),
    badge: "Novo",
    addedAt: new Date().toISOString(),
    userSubmitted: true,
  };
  submissions = [item, ...submissions];
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(submissions)); } catch {}
  items = [...submissions, ...seedItems];
  setView("inicio");
  searchInput.value = "";
  render();
  const body = encodeURIComponent(`**Título:** ${item.title}\n**Categoria:** ${CATEGORY_LABELS[item.category]}\n**Data:** ${item.dateLabel} (${item.date})\n**Local:** ${item.location}\n**Fonte:** ${item.source}\n**Link:** ${item.url || "—"}\n\n${item.summary}`);
  document.getElementById("issueLink").href = `https://github.com/amarcos20/bioinf-pt/issues/new?title=${encodeURIComponent("[Evento] " + item.title)}&body=${body}`;
  document.getElementById("submitNote").hidden = false;
  submitForm.reset();
  setTimeout(() => { submitModal.close(); document.getElementById("agenda").scrollIntoView({ behavior: "smooth" }); }, 1400);
});

/* Newsletter (demonstração local — ligar serviço real no README) */
document.getElementById("newsletterForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const email = document.getElementById("newsletterEmail").value.trim();
  try { localStorage.setItem(NEWSLETTER_KEY, email); } catch {}
  document.getElementById("newsletterOk").hidden = false;
  e.target.reset();
});

loadItems();
