const CATEGORY_LABELS = { eventos: "Evento", formacoes: "Formação", novidades: "Novidade", bolsas: "Bolsa", carreiras: "Carreira" };
const NEWSLETTER_KEY = "bioinf-pt-newsletter";

let seedItems = [];
let items = [];

function dateLabelOf(it) {
  if (it.dateLabel) return it.dateLabel;
  if (!it.date) return "";
  const d = new Date(it.date + "T12:00:00");
  return isNaN(d) ? it.date : d.toLocaleDateString("pt-PT", { day: "numeric", month: "short", year: "numeric" });
}
/* Fim de validade. Eventos, formações, bolsas e carreiras acabam na data (ou em «endDate»);
   notícias duram NEWS_DAYS dias a contar da data, salvo «endDate». «evergreen: true» nunca expira.
   Mesma regra em scripts/limpar_expirados.py. */
const DATED = ["eventos", "formacoes", "bolsas", "carreiras"];
const NEWS_DAYS = 60;
const DAY_MS = 86400000;
const todayStr = () => new Date().toLocaleDateString("sv-SE");
const dayNum = (s) => Math.floor(Date.parse(String(s).slice(0, 10) + "T12:00:00Z") / DAY_MS);
const daysFromToday = (s) => dayNum(s) - dayNum(todayStr());
function isExpired(it) {
  if (it.evergreen) return false;
  let end = it.endDate || (DATED.includes(it.category) ? it.date : "");
  if (!end && it.category === "novidades" && it.date) return daysFromToday(it.date) < -NEWS_DAYS;
  return !!end && String(end).slice(0, 10) < todayStr();
}

/* Destaque automático do que está a acabar (ou a começar) nos próximos 7 dias */
const URGENT_DAYS = 7;
function urgency(it) {
  if (it.category === "novidades") return null;
  const t = daysFromToday(todayStr());
  const left = (d) => (d ? daysFromToday(d) : null);
  const deadlineKind = it.category === "bolsas" || it.category === "carreiras";
  const dl = left(it.deadline || (deadlineKind ? it.date : ""));
  if (dl !== null && dl >= 0 && dl <= URGENT_DAYS) {
    return { days: dl, label: dl === 0 ? "Último dia" : dl === 1 ? "Termina amanhã" : `Faltam ${dl} dias` };
  }
  if (!deadlineKind) {
    const st = left(it.date);
    if (st !== null && st >= 0 && st <= URGENT_DAYS) return { days: st, label: st === 0 ? "Hoje" : st === 1 ? "Começa amanhã" : `Começa em ${st} dias` };
    const en = left(it.endDate);
    if (st !== null && st < 0 && en !== null && en >= 0 && en <= URGENT_DAYS) return { days: en, label: en === 0 ? "Último dia" : `Termina em ${en} dias` };
  }
  return null;
}
/* Data que manda na ordenação: a mais próxima ainda por vir; em curso conta como hoje */
function sortKey(it) {
  const today = todayStr();
  if (it.category === "novidades") return null;
  const cand = [it.deadline, it.date].filter((d) => d && String(d) >= today).sort();
  if (cand.length) return cand[0];
  if (it.endDate && String(it.endDate) >= today) return today;
  return null; // já passou (ex.: guias sempre atuais): fica com as notícias, do mais recente para o mais antigo
}
function normalize(list) {
  return (Array.isArray(list) ? list : [])
    .filter((it) => it && it.published !== false && !isExpired(it))
    .map((it) => ({ ...it, dateLabel: dateLabelOf(it), details: it.details || it.summary || "" }));
}

async function loadItems() {
  try {
    const res = await fetch("data/items.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(res.status);
    seedItems = normalize(await res.json());
  } catch {
    seedItems = [];
    grid.innerHTML = '<p class="empty">Não foi possível carregar a agenda. Recarrega a página.</p>';
  }
  items = [...seedItems];
  render();
}

const grid = document.getElementById("cardsGrid");
const emptyState = document.getElementById("emptyState");
const resultCount = document.getElementById("resultCount");
const searchInput = document.getElementById("searchInput");
const sortSelect = document.getElementById("sortSelect");
let activeView = document.body.dataset.view || "inicio";
const VIEWS = {
  inicio: { title: "Agenda", intro: "O que está a acabar ou a começar primeiro, de eventos, formações, notícias, bolsas e carreiras." },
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

/* Imagens que não carregam: sem handlers inline (compatível com a CSP) */
document.addEventListener("error", (e) => {
  const el = e.target;
  if (!(el instanceof HTMLImageElement)) return;
  if (el.dataset.fallback === "mono") el.outerHTML = el.dataset.fb || "";
  else if (el.dataset.fallback === "remove") el.remove();
}, true);

/* Capa editorial gerada: padrão geométrico determinístico a partir do id
   (motivo de blocos do logótipo, em verde/vermelho/cinzento sobre papel). */
function coverImg(item) {
  return `<img src="${esc(item.image)}" alt="" loading="lazy" data-fallback="remove" />`;
}
function cover(item) { return item.image ? coverImg(item) : coverSVG(item); }
/* Sigla da fonte para a capa gerada (ex.: «European Bioinformatics League / BioData.pt» → EBL) */
function monogram(source) {
  const first = String(source || "").split(/[\/·|]/)[0].trim();
  const words = first.split(/\s+/).filter((w) => /^\p{L}/u.test(w) && !/^(de|da|do|of|for|and|the|e)$/i.test(w));
  if (!words.length) return "";
  const head = words[0].split(/[-–]/)[0];
  if (/^[\p{Lu}&]{2,6}$/u.test(head)) return head;
  if (words.length === 1) return head.slice(0, 3).toUpperCase();
  return words.slice(0, 4).map((w) => w[0]).join("").toUpperCase();
}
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
  const mono = monogram(item.source);
  const label = mono ? `<rect x="24" y="214" width="${(mono.length * 36 + 28).toFixed(0)}" height="62" fill="#FAFAF8"/><text x="38" y="260" font-family="Newsreader, Georgia, serif" font-size="46" font-weight="600" fill="#141414">${esc(mono)}</text>` : "";
  return `<svg viewBox="0 0 400 300" role="img" aria-label="Ilustração geométrica de ${esc(item.title)}"><rect width="400" height="300" fill="#FAFAF8"/>${cells}${label}</svg>`;
}

function kickerHTML(it) {
  const label = CATEGORY_LABELS[it.category] || it.category;
  const u = urgency(it);
  const badge = u ? `<span class="badge-urgent is-soon">${esc(u.label)}</span>`
    : it.badge && norm(it.badge) !== norm(label) ? `<span class="badge-urgent">${esc(it.badge)}</span>` : "";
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
  /* Datas por vir primeiro (a mais próxima no topo), depois as notícias, das mais recentes para as mais antigas */
  const byDate = (a, b) => {
    const ka = sortKey(a), kb = sortKey(b);
    if (ka === null && kb === null) return String(b.date).localeCompare(String(a.date));
    if (ka === null) return 1;
    if (kb === null) return -1;
    return ka.localeCompare(kb) || a.title.localeCompare(b.title, "pt");
  };
  const byRecent = (a, b) => String(b.addedAt || b.date).localeCompare(String(a.addedAt || a.date)) || byDate(a, b);
  list = [...list].sort((a, b) => sortSelect.value === "title"
    ? a.title.localeCompare(b.title, "pt")
    : sortSelect.value === "date" ? byDate(a, b) : byRecent(a, b));
  return list;
}

const featuredEl = document.getElementById("featured");
const featuredSection = document.getElementById("featuredSection");

let firstRender = true;
function render() {
  if (!grid) return;
  document.body.classList.toggle("stagger", firstRender);
  firstRender = false;
  const list = filteredItems();
  resultCount.textContent = list.length === 1 ? "1 entrada" : `${list.length} entradas`;
  emptyState.hidden = list.length > 0;

  const showFeatured = activeView === "inicio" && featuredSection && !searchInput.value.trim() && list.length > 0;
  let rest = list;
  if (showFeatured) {
    const urgent = list.filter((it) => urgency(it)).sort((a, b) => urgency(a).days - urgency(b).days);
    const today = todayStr();
    const upcoming = list.filter((it) => sortKey(it) !== null && sortKey(it) >= today).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
    const f = urgent[0] || upcoming[0] || list[0];
    rest = list.filter((it) => it.id !== f.id);
    featuredSection.hidden = false;
    featuredEl.innerHTML = `
      <button class="featured" style="--i:0" type="button" data-id="${esc(f.id)}" aria-label="Em destaque: ${esc(f.title)}">
        <span>
          ${kickerHTML(f)}
          <h2>${esc(f.title)}</h2>
          <p>${esc(f.summary)}</p>
          <span class="entry-meta"><strong>${esc(f.dateLabel)}</strong> · ${esc(f.location)} · ${esc(f.source)}</span>
          <span class="readmore">Ler detalhes →</span>
        </span>
        <span class="featured-cover">${cover(f)}</span>
      </button>`;
    featuredEl.querySelector(".featured").addEventListener("click", () => openDetail(f.id));
  } else if (featuredSection) {
    featuredSection.hidden = true;
    featuredEl.innerHTML = "";
  }

  const soonSection = document.getElementById("soonSection");
  if (soonSection) {
    const featId = showFeatured ? featuredEl.querySelector(".featured")?.dataset.id : "";
    const soon = showFeatured ? list.filter((it) => urgency(it) && it.id !== featId).sort((a, b) => urgency(a).days - urgency(b).days).slice(0, 4) : [];
    soonSection.hidden = !soon.length;
    document.getElementById("soonList").innerHTML = soon.map((it) => `
      <li><button type="button" class="soon-item" data-id="${esc(it.id)}">
        <span class="soon-when">${esc(urgency(it).label)}</span>
        <span class="soon-title">${esc(it.title)}</span>
        <span class="soon-meta">${esc(CATEGORY_LABELS[it.category])} · ${esc(it.source)}</span>
      </button></li>`).join("");
    document.querySelectorAll("#soonList .soon-item").forEach((el) => el.addEventListener("click", () => openDetail(el.dataset.id)));
  }

  grid.innerHTML = rest.map((it, n) => `
    <button class="entry" style="--i:${n + 1}" type="button" data-id="${esc(it.id)}" aria-label="Ver detalhes: ${esc(it.title)}">
      <span class="entry-date"><span class="d">${esc(it.dateLabel)}</span>${esc(it.location)}</span>
      <span>
        ${kickerHTML(it)}
        <h3>${esc(it.title)}</h3>
        <p>${esc(it.summary)}</p>
        <span class="entry-meta">${esc(it.source)}${it.userSubmitted ? " · Submetido por ti" : ""}</span>
      </span>
      <span class="entry-thumb">${cover(it)}</span>
    </button>`).join("");
  grid.querySelectorAll(".entry").forEach((el) => el.addEventListener("click", () => openDetail(el.dataset.id)));
}

if (sortSelect) sortSelect.value = "date";

/* Menu: barra fixa no ecrã grande; no telemóvel um painel de ecrã inteiro */
const menuPanel = document.getElementById("menuPanel");
const menuOpenBtn = document.getElementById("menuOpen");
function setMenu(open) {
  menuPanel.classList.toggle("is-open", open);
  menuPanel.setAttribute("aria-hidden", String(!open));
  menuOpenBtn.setAttribute("aria-expanded", String(open));
  document.body.classList.toggle("menu-lock", open);
  if (open) document.getElementById("menuClose").focus({ preventScroll: true });
}
const closeMenu = () => setMenu(false);
menuOpenBtn.addEventListener("click", () => setMenu(true));
document.getElementById("menuClose").addEventListener("click", closeMenu);
menuPanel.addEventListener("click", (e) => { if (e.target.closest("a")) closeMenu(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && menuPanel.classList.contains("is-open")) closeMenu(); });
matchMedia("(min-width:1021px)").addEventListener("change", (e) => { if (e.matches) closeMenu(); });

/* Revelação suave ao fazer scroll */
const revealIO = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
  entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); revealIO.unobserve(en.target); } });
}, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }) : null;
function observeReveals(root = document) {
  root.querySelectorAll(".reveal:not(.in)").forEach((el) => (revealIO ? revealIO.observe(el) : el.classList.add("in")));
}
observeReveals();

/* Fechar diálogos com uma saída suave */
function closeDialog(d) {
  if (!d.open) return;
  if (matchMedia("(prefers-reduced-motion:reduce)").matches) return d.close();
  d.classList.add("is-closing");
  d.addEventListener("animationend", () => { d.classList.remove("is-closing"); d.close(); }, { once: true });
}
searchInput?.addEventListener("input", render);
searchInput?.addEventListener("keydown", (e) => { if (e.key === "Enter") document.getElementById("agenda")?.scrollIntoView({ behavior: "smooth" }); });
sortSelect?.addEventListener("change", render);

/* Detail modal */
const detailModal = document.getElementById("detailModal");
const detailBody = document.getElementById("detailBody");
function openDetail(id) {
  const it = items.find((x) => x.id === id);
  if (!it) return;
  detailBody.innerHTML = `
    ${kickerHTML(it)}
    <h2 id="detailTitle">${esc(it.title)}</h2>
    <div class="article-cover">${cover(it)}</div>
    <div class="article-meta"><span><strong>${esc(it.dateLabel)}</strong></span><span>${esc(it.location)}</span><span>Fonte: ${esc(it.source)}</span></div>
    <p class="article-body">${esc(it.details || it.summary)}</p>
    <div class="article-actions">
      ${/^https?:\/\//i.test(it.url || "") ? `<a class="btn-dark" href="${esc(it.url)}" target="_blank" rel="noopener">Abrir fonte / inscrição →</a>` : `<span class="entry-meta">Link oficial por anunciar</span>`}
      <button class="btn-ghost" type="button" id="detailShare">Copiar resumo</button>
    </div>`;
  document.getElementById("detailShare").addEventListener("click", async (e) => {
    const text = `${it.title}, ${it.dateLabel}, ${it.location}. ${it.summary}${it.url ? " " + it.url : ""} (via Bioinf.pt)`;
    try { await navigator.clipboard.writeText(text); e.target.textContent = "Copiado!"; } catch { e.target.textContent = "Não foi possível copiar"; }
  });
  detailModal.showModal();
}
document.getElementById("detailClose").addEventListener("click", () => closeDialog(detailModal));
detailModal.addEventListener("click", (e) => { if (e.target === detailModal) closeDialog(detailModal); });
detailModal.addEventListener("cancel", (e) => { e.preventDefault(); closeDialog(detailModal); });

/* Adicionar momento: envia para o serviço de revisão (worker/); nada é publicado sem aprovação */
const submitModal = document.getElementById("submitModal");
const submitForm = document.getElementById("submitForm");
const stepType = document.getElementById("stepType");
const stepDone = document.getElementById("stepDone");
const dynFields = document.getElementById("dynFields");
const formError = document.getElementById("formError");
const API = (window.BIOINF_API || "").replace(/\/+$/, "");

const MODES = [["presencial", "Presencial"], ["online", "Online"], ["hibrido", "Híbrido"]];
const MOMENTS = {
  evento: { label: "Evento", hint: "Conferência, encontro, hackathon", kinds: ["Conferência", "Encontro / meetup", "Seminário / webinar", "Hackathon / competição"], dates: "range", place: true },
  formacao: { label: "Formação", hint: "Workshop, curso, escola de verão", kinds: ["Workshop", "Curso", "Escola de verão", "Tutorial online"], dates: "range", place: true, price: true },
  bolsa: { label: "Bolsa", hint: "Bolsa de investigação, mestrado, doutoramento", kinds: ["Bolsa de iniciação (BI/BIC)", "Mestrado", "Doutoramento", "Pós-doutoramento", "Outra"], dates: "deadline", place: true },
  vaga: { label: "Vaga", hint: "Emprego, estágio, posição de investigação", kinds: ["Emprego", "Estágio", "Posição de investigação", "Concurso"], dates: "deadline", place: true, contract: true },
  noticia: { label: "Notícia", hint: "Novidade, preprint, ferramenta, comunidade", kinds: ["Notícia", "Publicação / preprint", "Ferramenta ou recurso", "Comunidade"], dates: "single", place: false },
};
const field = (name, label, control, extra = "") => `<label class="${extra}">${label}${control}<small class="err" data-err="${name}"></small></label>`;
const input = (name, attrs = "") => `<input name="${name}" ${attrs} />`;
const options = (list) => list.map((o) => (Array.isArray(o) ? `<option value="${o[0]}">${o[1]}</option>` : `<option>${o}</option>`)).join("");

let currentType = "";
let openedAt = 0;
let turnstileToken = "";

function buildFields(type) {
  const m = MOMENTS[type];
  const dateLabel = m.dates === "deadline" ? "Prazo de candidatura" : m.dates === "single" ? "Data de publicação" : "Data de início";
  let html = field("kind", "Tipo", `<select name="kind">${options(m.kinds)}</select>`);
  html += field("title", "Título", input("title", 'maxlength="140" placeholder="Ex.: Workshop de Nextflow e pipelines genómicos"'));
  html += field("organizer", m.dates === "deadline" ? "Instituição / empresa" : "Organização / fonte", input("organizer", 'maxlength="120" placeholder="Ex.: FCUP, BioData.pt"'));
  html += `<div class="form-row">${field("date", dateLabel, input("date", 'type="date"'))}${m.dates === "range" ? field("endDate", "Data de fim (opcional)", input("endDate", 'type="date"')) : ""}</div>`;
  if (m.dates === "range") html += field("deadline", "Inscrições até (opcional)", input("deadline", 'type="date"'));
  if (m.place) html += `<div class="form-row">${field("mode", "Modalidade", `<select name="mode">${options(MODES)}</select>`)}${field("city", "Cidade", input("city", 'maxlength="60" placeholder="Ex.: Porto"'))}</div>`;
  if (m.price) html += field("price", "Preço (opcional)", input("price", 'maxlength="60" placeholder="Ex.: Gratuito, 120 €"'));
  if (m.contract) html += field("contract", "Contrato (opcional)", input("contract", 'maxlength="60" placeholder="Ex.: Termo certo, 12 meses"'));
  html += field("url", "Link oficial (https)", input("url", 'type="url" maxlength="300" placeholder="https://…"'));
  html += field("summary", "Resumo (até 280 caracteres)", '<textarea name="summary" rows="3" maxlength="280" placeholder="O que é, para quem é, o que se ganha."></textarea>');
  html += field("details", "Detalhes (opcional)", '<textarea name="details" rows="4" maxlength="1500" placeholder="Programa, requisitos, como candidatar."></textarea>');
  html += field("contact", "O teu email (opcional, para te podermos responder)", input("contact", 'type="email" maxlength="120" autocomplete="email"'));
  html += field("notes", "Mensagem para a equipa (opcional, não é publicada)", '<textarea name="notes" rows="3" maxlength="1000" placeholder="Algo que ajude a rever: contexto, quem és, onde confirmar, o que mudou."></textarea>');
  html += `<p class="form-aside">Preferes explicar por email? Escreve para <a id="mailTeam" href="mailto:ola@bioinf.pt">ola@bioinf.pt</a>.</p>`;
  return html;
}

function teamMailto(subject, body = "") {
  return `mailto:ola@bioinf.pt?subject=${encodeURIComponent(subject)}${body ? "&body=" + encodeURIComponent(body) : ""}`;
}
function showStep(step) {
  stepType.hidden = step !== "type";
  submitForm.hidden = step !== "form";
  stepDone.hidden = step !== "done";
}
function pickType(type) {
  currentType = type;
  dynFields.innerHTML = buildFields(type);
  document.getElementById("typeChip").textContent = MOMENTS[type].label;
  formError.hidden = true;
  const city = submitForm.elements.city, mode = submitForm.elements.mode;
  if (mode && city) mode.addEventListener("change", () => { city.disabled = mode.value === "online"; if (city.disabled) city.value = ""; });
  showStep("form");
  const titleEl = submitForm.elements.title;
  const mail = document.getElementById("mailTeam");
  const refresh = () => { if (mail) mail.href = teamMailto(`Momento para o Bioinf.pt: ${MOMENTS[type].label}${titleEl.value ? " · " + titleEl.value : ""}`); };
  titleEl.addEventListener("input", refresh);
  refresh();
  titleEl.focus();
}
document.getElementById("typeGrid").innerHTML = Object.entries(MOMENTS).map(([k, m]) => `<button type="button" class="type-card" data-type="${k}"><strong>${m.label}</strong><span>${m.hint}</span></button>`).join("");
document.getElementById("typeGrid").addEventListener("click", (e) => { const b = e.target.closest("[data-type]"); if (b) pickType(b.dataset.type); });
document.getElementById("backToType").addEventListener("click", () => showStep("type"));

function renderTurnstile() {
  const key = window.BIOINF_TURNSTILE_SITEKEY;
  const box = document.getElementById("turnstileBox");
  if (!key || box.dataset.ready) return;
  box.dataset.ready = "1";
  const s = document.createElement("script");
  s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  s.onload = () => window.turnstile.render(box, { sitekey: key, callback: (t) => { turnstileToken = t; } });
  document.head.appendChild(s);
}

function openSubmit() {
  showStep("type");
  submitForm.reset();
  openedAt = Date.now();
  turnstileToken = "";
  renderTurnstile();
  submitModal.showModal();
}
["openSubmit", "emptySubmit", "footerSubmit"].forEach((id) => document.getElementById(id)?.addEventListener("click", openSubmit));
["submitClose", "submitCancel", "doneClose"].forEach((id) => document.getElementById(id).addEventListener("click", () => closeDialog(submitModal)));
submitModal.addEventListener("click", (e) => { if (e.target === submitModal) closeDialog(submitModal); });
submitModal.addEventListener("cancel", (e) => { e.preventDefault(); closeDialog(submitModal); });

function showErrors(errors) {
  submitForm.querySelectorAll("[data-err]").forEach((n) => { n.textContent = ""; });
  let first = true;
  for (const [k, msg] of Object.entries(errors || {})) {
    const n = submitForm.querySelector(`[data-err="${k}"]`);
    if (n) { n.textContent = msg; if (first) { n.closest("label")?.querySelector("input,select,textarea")?.focus(); first = false; } }
    else { formError.textContent = msg; formError.hidden = false; }
  }
}

submitForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = Object.fromEntries(new FormData(submitForm));
  const payload = { ...fd, type: currentType, consent: submitForm.elements.consent.checked, t: openedAt, turnstile: turnstileToken };
  formError.hidden = true;
  showErrors({});
  if (!API) {
    const miss = {};
    for (const k of ["title", "organizer", "url", "summary", "date"]) if (!String(fd[k] || "").trim()) miss[k] = "Campo obrigatório.";
    if (!payload.consent) miss.consent = "É preciso aceitar para submeter.";
    if (Object.keys(miss).length) { showErrors(miss); if (miss.consent) { formError.textContent = miss.consent; formError.hidden = false; } return; }
    // Sem serviço configurado: abre uma issue já preenchida para revisão manual.
    const lines = Object.entries(fd).filter(([k, v]) => v && !["website", "consent", "contact", "notes"].includes(k)).map(([k, v]) => `**${k}:** ${v}`).join("\n");
    const url = `https://github.com/amarcos20/bioinf-pt/issues/new?title=${encodeURIComponent("[" + MOMENTS[currentType].label + "] " + (fd.title || ""))}&body=${encodeURIComponent(lines)}`;
    window.open(url, "_blank", "noopener");
    document.getElementById("doneMsg").textContent = "Abrimos uma issue no GitHub já preenchida. Basta submetê-la para a proposta ficar em revisão.";
    showStep("done");
    return;
  }
  const btn = document.getElementById("submitBtn");
  btn.disabled = true; btn.textContent = "A enviar…";
  try {
    const res = await fetch(`${API}/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) {
      document.getElementById("doneMsg").textContent = "A tua proposta vai ser revista e, se estiver tudo certo, aparece na agenda nos próximos dias.";
      const more = document.getElementById("doneMail");
      if (more) more.href = teamMailto(`Mais informação sobre: ${fd.title || "a minha proposta"}`, "Olá, queria acrescentar o seguinte à proposta que enviei pelo site:\n\n");
      showStep("done");
    } else if (data.errors) showErrors(data.errors);
    else { formError.textContent = data.error || "Não foi possível enviar. Tenta mais tarde."; formError.hidden = false; }
  } catch {
    formError.textContent = "Sem ligação ao serviço. Tenta outra vez dentro de instantes."; formError.hidden = false;
  } finally {
    btn.disabled = false; btn.textContent = "Enviar para revisão";
    if (window.turnstile) try { window.turnstile.reset(); turnstileToken = ""; } catch {}
  }
});

/* Newsletter (demonstração local; ligar um serviço real, ver README) */
document.getElementById("newsletterForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const email = document.getElementById("newsletterEmail").value.trim();
  try { localStorage.setItem(NEWSLETTER_KEY, email); } catch {}
  document.getElementById("newsletterOk").hidden = false;
  e.target.reset();
});

/* Cursos de bioinformática (página Formações) */
const cursosGrid = document.getElementById("cursosGrid");
let cursosData = { perguntas: [], cursos: [] };
let cursoNivel = "todos";
const NIVEIS = [["todos", "Todos"], ["licenciatura", "Licenciaturas"], ["mestrado", "Mestrados"]];
const NIVEL_LABEL = { licenciatura: "Licenciatura", mestrado: "Mestrado" };

function monogram(c) {
  const tone = c.nivel === "licenciatura" ? "" : c.id === "misi" ? " red" : " alt";
  return `<span class="mono${tone}" aria-hidden="true">${esc(c.sigla)}</span>`;
}
function cursoImg(c) {
  return `<img src="${esc(c.imagem)}" alt="${esc(c.instituicao)}" loading="lazy" data-fallback="mono" data-fb="${esc(monogram(c))}" />`;
}
function renderCursos() {
  if (!cursosGrid) return;
  const filtros = document.getElementById("cursosFiltros");
  filtros.innerHTML = NIVEIS.map(([k, l]) => `<button type="button" class="pill${k === cursoNivel ? " is-active" : ""}" data-nivel="${k}" aria-pressed="${k === cursoNivel}">${l}</button>`).join("");
  const list = cursosData.cursos.filter((c) => cursoNivel === "todos" || c.nivel === cursoNivel);
  cursosGrid.innerHTML = list.map((c, n) => {
    const respostas = (c.qa || []).length;
    return `
    <article class="curso" style="--i:${n}">
      <div class="curso-img">${c.imagem ? cursoImg(c) : monogram(c)}</div>
      <div class="curso-body">
        <span class="curso-kicker">${esc(NIVEL_LABEL[c.nivel] || c.nivel)}</span>
        <h3>${esc(c.nome)}</h3>
        <p class="curso-inst">${esc(c.instituicao)}${c.unidade ? ", " + esc(c.unidade) : ""}</p>
        <p class="curso-meta">${esc(c.cidade)}${c.duracao ? " · " + esc(c.duracao) : ""}</p>
        <p class="curso-desc">${esc(c.descricao)}</p>
        <div class="curso-actions">
          <a class="btn-dark" href="${esc(c.url)}" target="_blank" rel="noopener">Página do curso ↗</a>
          <button class="btn-ghost" type="button" data-qa="${esc(c.id)}">Perguntas de estudantes${respostas ? ` <span class="qa-count">(${respostas})</span>` : ""}</button>
        </div>
      </div>
    </article>`;
  }).join("");
}
function openQA(id) {
  const c = cursosData.cursos.find((x) => x.id === id);
  if (!c) return;
  const qa = c.qa || [];
  const blocks = cursosData.perguntas.map((q) => {
    const answers = qa.map((s) => ({ quem: s.aluno, texto: (s.respostas || {})[q.id] })).filter((r) => r.texto && r.texto.trim());
    const body = answers.length
      ? answers.map((r) => `<blockquote class="qa-a">${esc(r.texto)}<small>${esc(r.quem)}</small></blockquote>`).join("")
      : `<div class="qa-empty">Resposta de estudante por preencher.</div>`;
    return `<section><h3 class="qa-q">${esc(q.texto)}</h3>${body}</section>`;
  }).join("");
  detailBody.innerHTML = `
    <span class="entry-kicker"><span class="cat">${esc(NIVEL_LABEL[c.nivel] || c.nivel)}</span></span>
    <h2 id="detailTitle">${esc(c.nome)}</h2>
    <p class="qa-intro">${esc(c.instituicao)}${c.unidade ? ", " + esc(c.unidade) : ""} · ${esc(c.cidade)}. Perguntas e respostas de quem frequenta ou frequentou o curso.</p>
    <div class="qa-list">${blocks}</div>
    <p class="qa-cta">És estudante deste curso? Escreve para <a href="mailto:ola@bioinf.pt?subject=${encodeURIComponent("Respostas sobre " + c.nome)}">ola@bioinf.pt</a> e enviamos-te as perguntas.</p>`;
  detailModal.showModal();
}
async function loadCursos() {
  if (!cursosGrid) return;
  try {
    const res = await fetch("data/cursos.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(res.status);
    cursosData = await res.json();
    cursosGrid.classList.add("enter");
    renderCursos();
  } catch {
    cursosGrid.innerHTML = '<p class="empty">Não foi possível carregar os cursos. Recarrega a página.</p>';
  }
}
document.getElementById("cursosFiltros")?.addEventListener("click", (e) => {
  const b = e.target.closest("[data-nivel]");
  if (!b) return;
  cursoNivel = b.dataset.nivel;
  cursosGrid.classList.remove("enter");
  renderCursos();
});
cursosGrid?.addEventListener("click", (e) => { const b = e.target.closest("[data-qa]"); if (b) openQA(b.dataset.qa); });

/* Blog */
const blogList = document.getElementById("blogList");
const artigoEl = document.getElementById("artigo");
let blogPosts = [];
let blogTag = "";
const fmtDate = (d) => { const x = new Date(d + "T12:00:00"); return isNaN(x) ? d : x.toLocaleDateString("pt-PT", { day: "numeric", month: "long", year: "numeric" }); };
function inlineMd(t) {
  return esc(t)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|mailto:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}
function mdToHtml(src) {
  const out = [];
  let list = null;
  const flush = () => { if (list) { out.push(`<ul>${list.map((l) => `<li>${inlineMd(l)}</li>`).join("")}</ul>`); list = null; } };
  for (const block of String(src || "").replace(/\r/g, "").split(/\n{2,}/)) {
    const lines = block.split("\n");
    if (lines.every((l) => /^[-*] /.test(l))) { flush(); out.push(`<ul>${lines.map((l) => `<li>${inlineMd(l.slice(2))}</li>`).join("")}</ul>`); continue; }
    flush();
    const t = block.trim();
    if (!t) continue;
    if (t.startsWith("### ")) out.push(`<h3>${inlineMd(t.slice(4))}</h3>`);
    else if (t.startsWith("## ")) out.push(`<h2>${inlineMd(t.slice(3))}</h2>`);
    else if (t.startsWith("> ")) out.push(`<blockquote>${inlineMd(t.replace(/^> ?/gm, ""))}</blockquote>`);
    else out.push(`<p>${inlineMd(t).replace(/\n/g, "<br>")}</p>`);
  }
  flush();
  return out.join("\n");
}
function renderBlog() {
  if (!blogList) return;
  const tags = [...new Set(blogPosts.flatMap((p) => p.tags || []))];
  const tagsEl = document.getElementById("blogTags");
  tagsEl.hidden = tags.length < 2;
  tagsEl.innerHTML = tags.length < 2 ? "" : ["", ...tags].map((t) => `<button type="button" class="pill${t === blogTag ? " is-active" : ""}" data-tag="${esc(t)}" aria-pressed="${t === blogTag}">${t ? esc(t) : "Todos"}</button>`).join("");
  const list = blogPosts.filter((p) => !blogTag || (p.tags || []).includes(blogTag));
  blogList.innerHTML = list.length ? list.map((p, n) => `
    <a class="post" style="--i:${n}" href="artigo.html?p=${encodeURIComponent(p.id)}">
      <span class="post-date">${esc(fmtDate(p.date))}</span>
      <span>
        <span class="entry-kicker"><span class="cat">${esc((p.tags || [])[0] || "Artigo")}</span></span>
        <h3>${esc(p.title)}</h3>
        <p>${esc(p.summary)}</p>
        <span class="entry-meta">Por ${esc(p.author)}</span>
      </span>
    </a>`).join("") : '<p class="empty">Ainda não há artigos neste tema.</p>';
}
function renderArtigo() {
  const id = new URLSearchParams(location.search).get("p");
  const p = blogPosts.find((x) => x.id === id);
  if (!p) { artigoEl.innerHTML = '<p class="empty">Artigo não encontrado.</p><p><a class="back-blog" href="blog.html">← Voltar ao blog</a></p>'; return; }
  document.title = `${p.title} | Bioinf.pt`;
  artigoEl.innerHTML = `
    <a class="back-blog" href="blog.html">← Blog</a>
    <span class="entry-kicker"><span class="cat">${esc((p.tags || []).join(" · ") || "Artigo")}</span></span>
    <h1>${esc(p.title)}</h1>
    <p class="artigo-meta">Por <strong>${esc(p.author)}</strong> · ${esc(fmtDate(p.date))}</p>
    <div class="artigo-body">${mdToHtml(p.body)}</div>
    <div class="article-actions"><button class="btn-ghost" type="button" id="copyLink">Copiar ligação</button></div>`;
  document.getElementById("copyLink").addEventListener("click", async (e) => {
    try { await navigator.clipboard.writeText(location.href); e.target.textContent = "Copiado!"; } catch { e.target.textContent = "Não foi possível copiar"; }
  });
}
async function loadBlog() {
  if (!blogList && !artigoEl) return;
  try {
    const res = await fetch("data/blog.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(res.status);
    blogPosts = (await res.json()).filter((p) => p && p.published !== false).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    blogList ? renderBlog() : renderArtigo();
  } catch {
    (blogList || artigoEl).innerHTML = '<p class="empty">Não foi possível carregar os artigos. Recarrega a página.</p>';
  }
}
document.getElementById("blogTags")?.addEventListener("click", (e) => {
  const b = e.target.closest("[data-tag]");
  if (b) { blogTag = b.dataset.tag; renderBlog(); }
});

loadItems();
loadCursos();
loadBlog();
