/* Comum a todas as páginas, inicial incluída: janelas, «Guardar no calendário», «Adicionar momento» e pré-carregamento.
   Expõe window.Bioinf = { abrir, fechar, guardarCalendario, adicionar }. Estilos em comum.css. */
window.Bioinf = (() => {
  /* Janelas. A classe «com-modal» pausa as animações de fundo (helix.js, home.js) enquanto há uma aberta. */
  const raiz = document.documentElement;
  function abrir(d) {
    if (d.open) return;
    d.showModal();
    raiz.classList.add("com-modal");
    d.addEventListener("close", () => raiz.classList.remove("com-modal"), { once: true });
  }
  function fechar(d) {
    if (!d.open) return;
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) return d.close();
    d.classList.add("is-closing");
    d.addEventListener("animationend", () => { d.classList.remove("is-closing"); d.close(); }, { once: true });
  }

  /* Ficheiro .ics de dia inteiro (o DTEND é exclusivo, por isso soma um dia) */
  function guardarCalendario(it) {
    const dia = (s) => String(s).slice(0, 10).replace(/-/g, "");
    const txt = (s) => String(s ?? "").replace(/([,;\\])/g, "\\$1").replace(/\r?\n/g, "\\n");
    const fim = new Date(Date.parse(String(it.endDate || it.date).slice(0, 10) + "T12:00Z") + 864e5).toISOString();
    const linhas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Bioinf.pt//PT", "BEGIN:VEVENT", `UID:${it.id}@bioinf.pt`,
      "DTSTAMP:" + new Date().toISOString().replace(/[-:]|\.\d+/g, ""), "DTSTART;VALUE=DATE:" + dia(it.date), "DTEND;VALUE=DATE:" + dia(fim),
      "SUMMARY:" + txt(it.title), "LOCATION:" + txt(it.location), ...(it.url ? ["URL:" + it.url] : []), "END:VEVENT", "END:VCALENDAR", ""];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([linhas.join("\r\n")], { type: "text/calendar" }));
    a.download = it.id + ".ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  /* «Adicionar momento» abre por cima da página em que se está; a janela só é criada na primeira vez */
  let abrirAdicionar;
  function adicionar() { (abrirAdicionar ||= criarAdicionar())(); }
  document.addEventListener("click", (e) => {
    if (!e.target.closest?.("[data-adicionar]")) return;
    e.preventDefault();
    adicionar();
  });

  /* Pré-carrega as páginas do menu, e o CSS, JS e dados de que precisam, quando o browser está livre.
     Ficam na cache HTTP (ver _headers), por isso mudar de página não espera pela rede. */
  async function preCarregar() {
    const rede = navigator.connection;
    if (rede && (rede.saveData || /2g/.test(rede.effectiveType || ""))) return;
    const vistos = new Set([location.pathname]);
    const buscar = async (u) => {
      const url = new URL(u, document.baseURI);
      if (url.origin !== location.origin || vistos.has(url.pathname)) return "";
      vistos.add(url.pathname);
      try { const r = await fetch(url.pathname + url.search, { priority: "low" }); return await r.text(); } catch { return ""; }
    };
    for (const a of document.querySelectorAll(".logo, #nav a[href]")) {
      const html = await buscar(a.getAttribute("href").split("#")[0] || location.pathname);
      await Promise.all([...html.matchAll(/(?:href|src)="([^":]+\?v=\d+|data\/[a-z]+\.json)"/g)].map((m) => buscar(m[1])));
    }
  }
  addEventListener("load", () => (window.requestIdleCallback || ((f) => setTimeout(f, 600)))(preCarregar));

  const MODAL = `
    <button class="modal-close" id="submitClose" type="button" aria-label="Fechar">×</button>
    <h2 id="submitTitle">Adicionar momento</h2>
    <div id="stepType">
      <p class="modal-sub">O que queres partilhar com a comunidade? Cada proposta é revista antes de aparecer no site.</p>
      <div class="type-grid" id="typeGrid"></div>
    </div>
    <form id="submitForm" class="submit-form" hidden novalidate>
      <button class="linklike back-link" type="button" id="backToType">← Mudar tipo</button>
      <p class="type-chip" id="typeChip"></p>
      <div id="dynFields"></div>
      <label class="hp" aria-hidden="true">Website <input name="website" tabindex="-1" autocomplete="off" /></label>
      <label class="check"><input type="checkbox" name="consent" /> <span>Confirmo que a informação é verdadeira e que posso partilhá-la. Percebo que será revista antes de ser publicada.</span></label>
      <div id="turnstileBox"></div>
      <p class="form-error" id="formError" role="alert" hidden></p>
      <div class="form-actions">
        <button class="btn-ghost" type="button" id="submitCancel">Cancelar</button>
        <button class="btn-dark" type="submit" id="submitBtn">Enviar para revisão</button>
      </div>
    </form>
    <div id="stepDone" hidden>
      <p class="done-title">Recebido. Obrigado!</p>
      <p class="modal-sub" id="doneMsg">A tua proposta vai ser revista e, se estiver tudo certo, aparece na agenda nos próximos dias.</p>
      <p class="modal-sub">Falta explicar alguma coisa? <a id="doneMail" href="mailto:ola@bioinf.pt">Escreve-nos por email</a> e juntamos à tua proposta.</p>
      <div class="form-actions"><button class="btn-dark" type="button" id="doneClose">Fechar</button></div>
    </div>
`;

  /* Envia para o serviço de revisão (worker/); nada é publicado sem aprovação */
  function criarAdicionar() {
    const submitModal = document.createElement("dialog");
    submitModal.className = "modal"; submitModal.id = "submitModal"; submitModal.setAttribute("aria-labelledby", "submitTitle");
    submitModal.innerHTML = MODAL;
    document.body.append(submitModal);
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
      abrir(submitModal);
    }
    ["submitClose", "submitCancel", "doneClose"].forEach((id) => document.getElementById(id).addEventListener("click", () => fechar(submitModal)));
    submitModal.addEventListener("click", (e) => { if (e.target === submitModal) fechar(submitModal); });
    submitModal.addEventListener("cancel", (e) => { e.preventDefault(); fechar(submitModal); });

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
    return openSubmit;
  }

  if (location.hash === "#adicionar") { history.replaceState(null, "", location.pathname + location.search); adicionar(); }
  return { abrir, fechar, guardarCalendario, adicionar };
})();
