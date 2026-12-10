const CATEGORY_LABELS = { eventos: "Evento", formacoes: "Formação", novidades: "Novidade", bolsas: "Bolsa" };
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
let activeFilter = "todos";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

function tagClass(item) {
  if (item.category === "novidades" || item.category === "bolsas") return "tag-red";
  return "tag-green";
}

function filteredItems() {
  const q = norm(searchInput.value.trim());
  let list = items.filter((it) => {
    const okCat = activeFilter === "todos" || it.category === activeFilter;
    if (!okCat) return false;
    if (!q) return true;
    const hay = norm([it.title, it.location, it.summary, it.source, it.dateLabel, CATEGORY_LABELS[it.category]].join(" "));
    return q.split(/\s+/).every((w) => hay.includes(w));
  });
  list = [...list].sort((a, b) => sortSelect.value === "title"
    ? a.title.localeCompare(b.title, "pt")
    : String(a.date).localeCompare(String(b.date)));
  return list;
}

function render() {
  const list = filteredItems();
  resultCount.textContent = list.length === 1 ? "1 resultado" : `${list.length} resultados`;
  emptyState.hidden = list.length > 0;
  grid.innerHTML = list.map((it) => `
    <button class="card" type="button" data-id="${esc(it.id)}" aria-label="Ver detalhes: ${esc(it.title)}">
      <span class="card-top">
        <span class="tag ${tagClass(it)}">${esc(CATEGORY_LABELS[it.category] || it.category)}</span>
        ${it.badge ? `<span class="tag tag-red">${esc(it.badge)}</span>` : ""}
        ${it.userSubmitted ? `<span class="tag tag-neutral">Submetido por ti</span>` : ""}
      </span>
      <span class="card-meta">
        <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
        ${esc(it.dateLabel)} · ${esc(it.location)}
      </span>
      <h3>${esc(it.title)}</h3>
      <p>${esc(it.summary)}</p>
      <span class="card-source">Fonte: <strong>${esc(it.source)}</strong></span>
      <span class="card-link">Ver detalhes →</span>
    </button>`).join("");
  grid.querySelectorAll(".card").forEach((card) => card.addEventListener("click", () => openDetail(card.dataset.id)));
}

function setFilter(f) {
  activeFilter = f;
  document.querySelectorAll("#filters .chip").forEach((c) => c.classList.toggle("is-active", c.dataset.filter === f));
  render();
}

document.querySelectorAll("#filters .chip").forEach((c) => c.addEventListener("click", () => setFilter(c.dataset.filter)));
document.querySelectorAll("[data-nav-filter]").forEach((a) => a.addEventListener("click", () => setFilter(a.dataset.navFilter)));
searchInput.addEventListener("input", render);
document.getElementById("searchBtn").addEventListener("click", () => { render(); document.getElementById("agenda").scrollIntoView({ behavior: "smooth" }); });
searchInput.addEventListener("keydown", (e) => { if (e.key === "Enter") document.getElementById("agenda").scrollIntoView({ behavior: "smooth" }); });
sortSelect.addEventListener("change", render);

/* Detail modal */
const detailModal = document.getElementById("detailModal");
const detailBody = document.getElementById("detailBody");
function openDetail(id) {
  const it = items.find((x) => x.id === id);
  if (!it) return;
  detailBody.innerHTML = `
    <span class="card-top">
      <span class="tag ${tagClass(it)}">${esc(CATEGORY_LABELS[it.category] || it.category)}</span>
      ${it.badge ? `<span class="tag tag-red">${esc(it.badge)}</span>` : ""}
    </span>
    <h2 id="detailTitle">${esc(it.title)}</h2>
    <div class="detail-meta"><span>${esc(it.dateLabel)}</span><span>${esc(it.location)}</span><span>Fonte: ${esc(it.source)}</span></div>
    <p>${esc(it.details || it.summary)}</p>
    <div class="detail-actions">
      ${it.url ? `<a class="btn btn-primary" href="${esc(it.url)}" target="_blank" rel="noopener">Abrir fonte / inscrição →</a>` : `<span class="tag tag-neutral">Link oficial por anunciar</span>`}
      <button class="btn btn-ghost" type="button" id="detailShare">Copiar resumo</button>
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
    userSubmitted: true,
  };
  submissions = [item, ...submissions];
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(submissions)); } catch {}
  items = [...submissions, ...seedItems];
  setFilter("todos");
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
